const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function createServer(rows) {
    const properties = {};
    const context = {
        PropertiesService: {
            getScriptProperties: () => ({
                getProperty: key => properties[key] || null,
                setProperty: (key, value) => { properties[key] = value; }
            })
        },
        LockService: {
            getScriptLock: () => ({ waitLock() {}, releaseLock() {} })
        },
        Utilities: {
            formatDate(date, timezone) {
                const parts = new Intl.DateTimeFormat('en-CA', {
                    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit'
                }).formatToParts(date);
                const get = type => parts.find(part => part.type === type).value;
                return `${get('year')}-${get('month')}-${get('day')}`;
            }
        }
    };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(root, 'google-apps-script', 'Code.gs'), 'utf8'), context);
    context.getSessionAdminKey = token => token;
    const sheet = {
        getLastRow: () => rows.length + 1,
        appendRow: row => { rows.push(row); },
        getRange: (start, column, count = 1, width = 1) => ({
            getValues: () => rows.slice(start - 2, start - 2 + count).map(row => row.slice(column - 1, column - 1 + width)),
            getValue: () => rows[start - 2][column - 1],
            setValue: value => { rows[start - 2][column - 1] = value; },
            setValues: values => values.forEach((value, rowIndex) => value.forEach((item, columnIndex) => {
                rows[start - 2 + rowIndex][column - 1 + columnIndex] = item;
            }))
        })
    };
    context.getSalesSheet = () => sheet;
    context.fillMissingCompanyNames = () => {};
    return context;
}

function sale(id, admin, date, total) {
    return [id, admin, '12345678000190', new Date(date), total, total * 0.05, 'Pix', '[]', 'Empresa'];
}

test('periods include both boundary days and keep administrators and totals separate', () => {
    const server = createServer([
        sale('before', 'gabriel', '2026-11-11T02:59:59Z', 100),
        sale('start', 'gabriel', '2026-11-11T03:00:00Z', 200),
        sale('end', 'gabriel', '2026-12-11T02:59:59Z', 300),
        sale('after', 'gabriel', '2026-12-11T03:00:00Z', 400),
        sale('other', 'vanderson', '2026-11-12T12:00:00Z', 900)
    ]);
    const result = server.listSales({
        token: 'gabriel',
        filters: { periodStart: '2026-11-11', periodEnd: '2026-12-10' }
    });
    assert.deepEqual(Array.from(result.sales, row => row.id), ['end', 'start']);
    assert.equal(result.saleCount, 2);
    assert.equal(result.grossTotal, 500);
    assert.equal(result.overall.saleCount, 4);
    assert.equal(result.overall.grossTotal, 1000);
    assert.equal(result.overall.commissionTotal, 50);
    assert.deepEqual(Array.from(result.periods, row => [row.key, row.grossTotal]), [
        ['2027-01', 400], ['2026-12', 500], ['2026-11', 100]
    ]);

    const filtered = server.listSales({
        token: 'gabriel',
        filters: { periodStart: '2026-11-11', periodEnd: '2026-12-10', startDate: '2026-12-01' }
    });
    assert.deepEqual(Array.from(filtered.sales, row => row.id), ['end']);
    assert.equal(filtered.overall.grossTotal, 1000);
    assert.equal(filtered.periods.find(row => row.key === '2026-12').grossTotal, 500);
});

test('empty history returns empty period summaries', () => {
    const result = createServer([]).listSales({ token: 'gabriel' });
    assert.equal(result.overall.saleCount, 0);
    assert.equal(result.overall.grossTotal, 0);
    assert.equal(result.periods.length, 0);
    assert.equal(result.sales.length, 0);
});

test('period labels and ranges handle January and leap years', () => {
    const source = fs.readFileSync(path.join(root, 'assets', 'js', 'admin.js'), 'utf8');
    const start = source.indexOf('    function salesPeriodDetails(');
    const end = source.indexOf('    function appendCell(', start);
    assert.ok(start >= 0 && end > start);
    const context = {};
    vm.createContext(context);
    vm.runInContext(source.slice(start, end), context);
    const january = context.salesPeriodDetails('2027-01');
    assert.equal(january.startDate, '2026-12-11');
    assert.equal(january.endDate, '2027-01-10');
    assert.match(january.label, /2027/);
    const march = context.salesPeriodDetails('2024-03');
    assert.equal(march.startDate, '2024-02-11');
    assert.equal(march.endDate, '2024-03-10');
});

test('saved period boundaries are shared and move adjacent sales without overlaps', () => {
    const server = createServer([
        sale('previous', 'gabriel', '2026-11-11T12:00:00Z', 100),
        sale('dec-end', 'gabriel', '2026-12-09T12:00:00Z', 200),
        sale('next', 'gabriel', '2026-12-10T12:00:00Z', 300),
        sale('other', 'vanderson', '2026-12-10T12:00:00Z', 400)
    ]);
    server.saveSalesPeriod({ token: 'gabriel', periodKey: '2026-12', startDate: '2026-11-12', endDate: '2026-12-09' });
    const december = server.listSales({ token: 'gabriel', filters: { periodKey: '2026-12' } });
    assert.deepEqual(Array.from(december.sales, row => row.id), ['dec-end']);
    assert.equal(december.commissionTotal, 10);
    assert.deepEqual(Array.from(december.periods, row => [row.key, row.startDate, row.endDate, row.grossTotal]), [
        ['2027-01', '2026-12-10', '2027-01-10', 300],
        ['2026-12', '2026-11-12', '2026-12-09', 200],
        ['2026-11', '2026-10-11', '2026-11-11', 100]
    ]);
    const january = server.listSales({ token: 'vanderson', filters: { periodKey: '2027-01' } });
    assert.equal(january.saleCount, 1);
    assert.equal(january.selectedPeriod.startDate, '2026-12-10');
    assert.throws(() => server.saveSalesPeriod({
        token: 'gabriel', periodKey: '2026-12', startDate: '2026-11-12', endDate: '2027-01-01'
    }), /mês do período/);
    assert.throws(() => server.saveSalesPeriod({
        token: 'gabriel', periodKey: '2026-02', startDate: '2026-01-12', endDate: '2026-02-30'
    }), /Data do período inválida/);
    assert.equal(server.listSales({ token: 'gabriel', filters: { periodKey: '2026-12' } }).selectedPeriod.endDate, '2026-12-09');
    const filtered = server.listSales({
        token: 'gabriel', filters: { periodKey: '2026-12', startDate: '2026-12-10' }
    });
    assert.equal(filtered.saleCount, 0);
    assert.equal(filtered.commissionTotal, 0);
    assert.throws(() => server.listSales({
        token: 'gabriel', filters: { periodKey: '2026-12', startDate: '2026-12-10', endDate: '2026-12-09' }
    }), /data inicial/);
});

test('all designated clients receive 4% in new sales and other clients receive 5%', () => {
    const rows = [];
    const server = createServer(rows);
    server.lookupCompanyName = () => 'Empresa';
    server.Utilities.getUuid = () => 'sale-' + rows.length;
    for (const cnpj of [
        '66.584.034/0001-89', '04.373.548/0001-38', '21.683.190/0001-69',
        '11.966.891/0001-51', '18.312.883/0001-30', '08.965.339/0001-34'
    ]) {
        server.recordSale({
            seller_key: 'vanderson', cnpj, total: 375.25,
            payment_condition: 'Pix', items: [{ name: 'Produto' }]
        });
    }
    assert.deepEqual(rows.map(row => row[5]), [15.01, 15.01, 15.01, 15.01, 15.01, 18.76]);
});

test('date filters respect São Paulo daylight saving time', () => {
    const server = createServer([
        sale('start', 'gabriel', '2018-12-11T01:30:00Z', 100),
        sale('next', 'gabriel', '2018-12-11T02:30:00Z', 200)
    ]);
    const result = server.listSales({
        token: 'gabriel', filters: { startDate: '2018-12-10', endDate: '2018-12-10' }
    });
    assert.deepEqual(Array.from(result.sales, row => row.id), ['start']);
});

test('dashboard summaries use filtered period totals returned by the server', async () => {
    const source = fs.readFileSync(path.join(root, 'assets', 'js', 'admin.js'), 'utf8');
    const start = source.indexOf('    async function loadSales()');
    const end = source.indexOf('    function updatePagination()', start);
    assert.ok(start >= 0 && end > start);
    const elements = {};
    for (const id of ['filter-start-date', 'filter-end-date', 'filter-search', 'period-start-date',
        'period-end-date', 'summary-count', 'summary-total', 'summary-commission', 'next-page-button']) {
        elements[id] = { value: '', textContent: '' };
    }
    let sentFilters;
    const range = { key: '2026-12', startDate: '2026-11-11', endDate: '2026-12-09' };
    const context = {
        salesRequestId: 0, selectedPeriod: '2026-12', currentPage: 0, pageSize: 10, resultCount: 0,
        salesHistoryPeriod: {}, dataMessage: {}, tableBody: { replaceChildren() {} }, emptyState: {},
        document: { getElementById: id => elements[id] },
        appliedSalesFilters: null,
        setMessage() {}, formatMoney: value => String(value),
        salesPeriodDetails: () => ({ range: '11/11/2026 a 09/12/2026' }),
        renderSalesPeriods() {}, updatePagination() {}, updateSalesMirrorButton() {},
        sheets: { fetchSales: async filters => {
            sentFilters = filters;
            return {
                overall: { saleCount: 9, grossTotal: 900, commissionTotal: 45 },
                saleCount: 2, grossTotal: 300, commissionTotal: 12, sales: [],
                periods: [], currentPeriod: range, selectedPeriod: range
            };
        } }
    };
    vm.createContext(context);
    vm.runInContext(source.slice(start, end), context);
    await context.loadSales();
    assert.equal(sentFilters.periodKey, '2026-12');
    assert.equal(elements['summary-count'].textContent, '2');
    assert.equal(elements['summary-total'].textContent, '300');
    assert.equal(elements['summary-commission'].textContent, '12');
    assert.equal(elements['period-end-date'].value, '2026-12-09');
    assert.equal(context.appliedSalesFilters.periodKey, '2026-12');
});

test('history mirror returns filtered sales with each commission and total for the authenticated seller', () => {
    const rows = Array.from({ length: 130 }, (_, index) => {
        const row = sale(`sale-${index}`, 'gabriel', '2026-12-09T12:00:00Z', 100);
        row[7] = 'not needed';
        row[8] = index < 120 ? 'Cliente escolhido' : 'Outro cliente';
        return row;
    });
    rows[0][2] = '66.584.034/0001-89';
    rows.push(sale('other-seller', 'vanderson', '2026-12-09T12:00:00Z', 500));
    rows.push(sale('other-period', 'gabriel', '2026-12-11T12:00:00Z', 500));
    const server = createServer(rows);
    server.getSessionAdminKey = token => {
        if (!token) throw new Error('Sessão inválida');
        return token;
    };
    const filters = { periodKey: '2026-12', search: 'Cliente escolhido', startDate: '2026-12-01' };
    const result = server.handleRequest('salesMirror', { token: 'gabriel', filters });
    assert.equal(result.saleCount, 120);
    assert.equal(result.sales.length, 120);
    assert.equal(result.grossTotal, 12000);
    assert.deepEqual(Object.keys(result.sales[0]).sort(), ['cnpj', 'commission', 'companyName', 'soldAt', 'total']);
    assert.equal(result.sales[0].commission, 4);
    assert.equal(result.sales[1].commission, 5);
    assert.equal(result.commissionTotal, 599);
    assert.throws(() => server.handleRequest('salesMirror', { filters }), /Sessão inválida/);
    assert.throws(() => server.handleRequest('salesMirror', { token: 'gabriel' }), /Selecione um período/);
    const empty = createServer([]).handleRequest('salesMirror', { token: 'gabriel', filters });
    assert.equal(empty.sales.length, 0);
    assert.equal(empty.grossTotal, 0);
    assert.equal(empty.commissionTotal, 0);
    const noMatches = server.handleRequest('salesMirror', {
        token: 'gabriel', filters: { periodKey: '2026-12', search: 'Sem correspondência' }
    });
    assert.equal(noMatches.commissionTotal, 0);
});

test('history mirror renders commissions, totals and escaped filtered sales for printing', () => {
    const source = fs.readFileSync(path.join(root, 'assets', 'js', 'admin.js'), 'utf8');
    const formatStart = source.indexOf('    function formatMoney(');
    const formatEnd = source.indexOf('    function renderSalesPeriods(', formatStart);
    const htmlStart = source.indexOf('    function escapeHtml(');
    const htmlEnd = source.indexOf('    async function openSalesMirror()', htmlStart);
    assert.ok(formatStart >= 0 && formatEnd > formatStart && htmlStart >= 0 && htmlEnd > htmlStart);
    const context = {};
    vm.createContext(context);
    vm.runInContext(source.slice(formatStart, formatEnd) + source.slice(htmlStart, htmlEnd), context);
    const html = context.buildSalesMirrorHtml({
        selectedPeriod: { key: '2026-12', startDate: '2026-11-11', endDate: '2026-12-09' },
        saleCount: 1, grossTotal: 350, commissionTotal: 14,
        sales: [{ soldAt: '2026-12-09T12:00:00Z', companyName: '<Cliente>', cnpj: '12<&', total: 350, commission: 14 }]
    }, { startDate: '2026-12-01', endDate: '', search: '<teste>' });
    assert.match(html, /11\/11\/2026 a 09\/12\/2026/);
    assert.match(html, /Data inicial: 01\/12\/2026/);
    assert.match(html, /&lt;Cliente&gt;/);
    assert.match(html, /12&lt;&amp;/);
    assert.match(html, /&lt;teste&gt;/);
    assert.match(html, /350,00/);
    assert.match(html, /window\.print\(\)/);
    assert.match(html, /<th class="number">Comissão<\/th>/);
    assert.equal((html.match(/14,00/g) || []).length, 2);
});

test('history mirror opens immediately and uses the applied filters throughout the request', async () => {
    const source = fs.readFileSync(path.join(root, 'assets', 'js', 'admin.js'), 'utf8');
    const start = source.indexOf('    async function openSalesMirror()');
    const end = source.indexOf('    function openOrderMirror(', start);
    assert.ok(start >= 0 && end > start);
    let resolveRequest;
    let requestedFilters;
    let printedFilters;
    let destination;
    const popup = {
        document: { body: {} },
        location: { replace: url => { destination = url; } },
        addEventListener() {},
        close() { this.closed = true; }
    };
    const context = {
        appliedSalesFilters: { periodKey: '2026-12', search: 'Cliente aplicado' },
        salesMirrorPending: false, salesMirrorRequestId: 0, dataMessage: {},
        window: { open: () => popup, setTimeout() {} },
        URL: { createObjectURL: () => 'blob:mirror', revokeObjectURL() {} },
        Blob,
        sheets: { fetchSalesMirror: filters => {
            requestedFilters = filters;
            return new Promise(resolve => { resolveRequest = resolve; });
        } },
        updateSalesMirrorButton() {}, setMessage() {},
        buildSalesMirrorHtml: (result, filters) => { printedFilters = filters; return 'html'; }
    };
    vm.createContext(context);
    vm.runInContext(source.slice(start, end), context);
    const pending = context.openSalesMirror();
    assert.equal(popup.document.body.textContent, 'Carregando o histórico de pedidos...');
    context.appliedSalesFilters.search = 'Alteração posterior';
    resolveRequest({ selectedPeriod: { key: '2026-12' }, sales: [], saleCount: 0, grossTotal: 0, commissionTotal: 0 });
    await pending;
    assert.equal(requestedFilters.search, 'Cliente aplicado');
    assert.equal(printedFilters.search, 'Cliente aplicado');
    assert.equal(destination, 'blob:mirror');
    assert.equal(context.salesMirrorPending, false);
});

test('history mirror refuses incomplete data and closes the popup', async () => {
    const source = fs.readFileSync(path.join(root, 'assets', 'js', 'admin.js'), 'utf8');
    const start = source.indexOf('    async function openSalesMirror()');
    const end = source.indexOf('    function openOrderMirror(', start);
    const popup = {
        document: { body: {} },
        close() { this.closed = true; }
    };
    let message;
    let response;
    const context = {
        appliedSalesFilters: { periodKey: '2026-12' },
        salesMirrorPending: false, salesMirrorRequestId: 0, dataMessage: {},
        window: { open: () => popup },
        sheets: { fetchSalesMirror: async () => response },
        updateSalesMirrorButton() {}, setMessage: (element, text) => { message = text; }
    };
    vm.createContext(context);
    vm.runInContext(source.slice(start, end), context);
    for (response of [
        { selectedPeriod: {}, saleCount: 2, grossTotal: 100, commissionTotal: 5, sales: [] },
        { selectedPeriod: {}, saleCount: 1, grossTotal: 100, sales: [{ commission: 5 }] },
        { selectedPeriod: {}, saleCount: 1, grossTotal: 100, commissionTotal: 5, sales: [{}] }
    ]) {
        popup.closed = false;
        await context.openSalesMirror();
        assert.equal(popup.closed, true);
        assert.match(message, /histórico incompleto/);
    }
});

test('reduced CNPJs recalculate both sellers and persisted historical commissions', () => {
    const specialGabriel = sale('special-g', 'gabriel', '2026-12-09T12:00:00Z', 1000);
    const specialVanderson = sale('special-v', 'vanderson', '2026-12-09T12:00:00Z', 500);
    const formerClient = sale('former', 'gabriel', '2026-12-09T12:00:00Z', 1000);
    specialGabriel[2] = '66.584.034/0001-89';
    specialVanderson[2] = '04.373.548/0001-38';
    formerClient[2] = '08.965.339/0001-34';
    const rows = [specialGabriel, specialVanderson, formerClient];
    const server = createServer(rows);
    const result = server.listSales({ token: 'gabriel', filters: { periodKey: '2026-12' } });
    assert.equal(result.saleCount, 2);
    assert.equal(result.commissionTotal, 90);
    assert.equal(rows[0][5], 40);
    assert.equal(rows[1][5], 20);
    assert.equal(rows[2][5], 50);
    assert.equal(server.listSales({ token: 'vanderson', filters: { periodKey: '2026-12' } }).commissionTotal, 20);

    const updated = server.updateSale({
        token: 'gabriel', saleId: 'special-g',
        items: [{ name: 'Produto', quantity: 1, unit_price: 350 }]
    });
    assert.equal(updated.commission, 14);
    assert.equal(rows[0][5], 14);
    server.updateSaleTotal({ token: 'gabriel', saleId: 'special-g', total: 400 });
    assert.equal(rows[0][5], 16);
});
