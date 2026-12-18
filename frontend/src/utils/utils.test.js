import { address, email, normalisePhone, password, validate } from './validators';
import { cardCharge, discountOf, formatCharge, formatPrice, imageUrl, orderNumber, plural } from './helpers';
import { pickFor, stepOf, STEPS } from './routine';

test('phone numbers are accepted in the ways people write them', () => {
  ['03001234567', '0300 1234567', '0300-1234567', '+92 300 1234567', '00923001234567', '923001234567'].forEach((n) =>
    expect(normalisePhone(n)).toBe('0300 1234567')
  );
  ['0300123456', '12345', 'abc', ''].forEach((n) => expect(normalisePhone(n)).toBeNull());
});

test('validators say how to fix the problem', () => {
  expect(email('someone@')).toMatch(/name@example.com/);
  expect(password('1234567')).toBe('Add 1 more character');
  expect(password('12345678')).toBe('');
  expect(Object.keys(validate({}, address))).toEqual(['fullName', 'phone', 'street', 'city', 'state', 'zipCode']);
});

test('prices, discounts and labels read well', () => {
  expect(formatPrice(2499)).toBe('Rs 2,499');
  expect(discountOf({ price: 80, originalPrice: 100 })).toBe(20);
  expect(discountOf({ price: 80, originalPrice: null })).toBe(0);
  expect(plural(1, 'item')).toBe('1 item');
  expect(orderNumber('6b24ea8c4fae8a2a1790a663')).toBe('1790A663');
  expect(imageUrl('/uploads/a.png')).toBe('http://localhost:5000/uploads/a.png');
  expect(imageUrl('/images/a.svg')).toBe('/images/a.svg');
});

test('the routine finder prefers products made for the skin type and skips sold-out ones', () => {
  const make = (title, skinType, countInStock = 5) => ({ title, skinType, countInStock, subCategory: 'Toners', category: 'Face Care', rating: 4 });
  const picks = pickFor([make('All', ['All']), make('Dry', ['Dry']), make('Oily', ['Oily']), make('Gone', ['Dry'], 0)], STEPS[1], 'Dry');
  expect(picks.map((p) => p.title)).toEqual(['Dry', 'All']);
  expect(stepOf(picks[0]).label).toBe('Tone');
  expect(stepOf({ subCategory: 'Shampoo' })).toBeUndefined();
});

test('the card charge shown matches the sum the backend sends to Stripe', () => {
  const items = [{ price: 1599, quantity: 1 }, { price: 2499, quantity: 1 }];
  expect(cardCharge(items, 0, { pkrPerUnit: 277 })).toBe(577 + 902);
  expect(cardCharge([{ price: 850, quantity: 2 }], 200, { pkrPerUnit: 1 })).toBe(190000);
  expect(formatCharge(1479, 'usd')).toBe('US$14.79');
  expect(formatCharge(190000, 'pkr')).toBe('Rs 1,900');
});
