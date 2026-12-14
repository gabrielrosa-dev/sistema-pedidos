const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'app.js'), 'utf8');
const start = source.indexOf('function formatMoney(');
const end = source.indexOf('\nfunction renderPromotionCarousel()', start);
assert.ok(start >= 0 && end > start);

function createCarousel() {
    const element = () => ({
        textContent: '',
        setAttribute(name, value) { this[name] = value; }
    });
    const context = {
        promotionCarouselEl: element(),
        promotionCarouselImageEl: element(),
        promotionCarouselNameEl: element(),
        promotionCarouselPriceEl: element(),
        promotionCarouselQuantityEl: element(),
        promotionCarouselIndex: 0,
        promotionCarouselProductId: null
    };
    vm.createContext(context);
    vm.runInContext(source.slice(start, end), context);
    return context;
}

test('banner destaca preço final e mantém a quantidade mínima apenas quando necessária', () => {
    const carousel = createCarousel();
    const items = [
        { product: { id: 284, name: 'Pomada', price: 20, promoPrice: 15, image: 'pomada.jpg' }, promotion: {} },
        { product: { id: 1, name: 'Produto', price: 109.90, promoPrice: 99.90, image: 'produto.jpg' }, promotion: { name: 'Produto em oferta' } }
    ];

    carousel.showPromotionCarouselSlide(items, 0);
    assert.equal(carousel.promotionCarouselNameEl.textContent, 'Pomada');
    assert.equal(carousel.promotionCarouselPriceEl.textContent, 'R$\u00a015,00');
    assert.equal(carousel.promotionCarouselQuantityEl.textContent, 'A partir de 12 unidades');
    assert.match(carousel.promotionCarouselEl['aria-label'], /15,00, A partir de 12 unidades/);

    carousel.showPromotionCarouselSlide(items, 1);
    assert.equal(carousel.promotionCarouselNameEl.textContent, 'Produto em oferta');
    assert.equal(carousel.promotionCarouselPriceEl.textContent, 'R$\u00a099,90');
    assert.equal(carousel.promotionCarouselQuantityEl.textContent, '');
    assert.doesNotMatch(carousel.promotionCarouselEl['aria-label'], /A partir de/);
});

test('banner usa o preço final específico do ômega na quantidade promocional', () => {
    const carousel = createCarousel();
    carousel.showPromotionCarouselSlide([{
        product: { id: 306, name: 'Ômega', price: 33.99, promoPrice: 31.99, image: 'omega.jpg' },
        promotion: {}
    }], 0);
    assert.equal(carousel.promotionCarouselPriceEl.textContent, 'R$\u00a031,99');
    assert.equal(carousel.promotionCarouselQuantityEl.textContent, 'A partir de 24 unidades');
});
