// The order skincare goes on. This drives the home staircase, the routine
// finder, the "step" filter and the step label on every product.
export const STEPS = [
  {
    key: 'cleanse', noun: 'cleanser', number: 1, label: 'Cleanse', does: 'Wash off oil, dust and sunscreen', when: 'Morning and night',
    subs: ['Cleansers'], image: '/images/products/rosewater-gel-cleanser.svg', block: 'bg-step-1 text-white',
  },
  {
    key: 'tone', noun: 'toner', number: 2, label: 'Tone', does: 'Freshen skin and add water', when: 'Morning and night',
    subs: ['Toners'], image: '/images/products/gulab-toner.svg', block: 'bg-step-2 text-white',
  },
  {
    key: 'treat', noun: 'serum or treatment', number: 3, label: 'Treat', does: 'Care for one concern at a time', when: 'See the directions for how often',
    subs: ['Serums', 'Acne Treatment', 'Anti-Aging', 'Brightening', 'Eye Care', 'Face Masks', 'Exfoliators'],
    image: '/images/products/vitamin-c-serum.svg', block: 'bg-step-3 text-white',
  },
  {
    key: 'moisturise', noun: 'moisturiser', number: 4, label: 'Moisturise', does: 'Lock it in and keep skin soft', when: 'Morning and night',
    subs: ['Moisturizers'], image: '/images/products/ceramide-rich-cream.svg', block: 'bg-step-4 text-[#2A1020]',
  },
  {
    key: 'protect', noun: 'sunscreen', number: 5, label: 'Protect', does: 'Finish with sunscreen', when: 'Every morning',
    subs: ['Sunscreen'], image: '/images/products/gel-sunscreen-spf-50.svg', block: 'bg-step-5 text-[#2A1020]',
  },
];

export const stepOf = (product) =>
  product?.category === "Men's Grooming" ? undefined : STEPS.find((step) => step.subs.includes(product?.subCategory));

export const suits = (product, skinType) =>
  Boolean(product.skinType?.includes(skinType) || product.skinType?.includes('All'));

// A product made for this skin type first, then in-stock best sellers
export const pickFor = (products, step, skinType) =>
  products
    .filter((p) => step.subs.includes(p.subCategory) && stepOf(p) && p.countInStock > 0 && suits(p, skinType))
    .sort(
      (a, b) =>
        b.skinType.includes(skinType) - a.skinType.includes(skinType) ||
        b.isBestSeller - a.isBestSeller ||
        b.rating - a.rating
    );
