// Each validator returns '' when the value is fine, or a message that says how to fix it.
const text = (value) => String(value ?? '').trim();

export const required = (label) => (value) => (text(value) ? '' : `Enter ${label}`);

export const email = (value) => {
  if (!text(value)) return 'Enter your email address';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(value)) ? '' : 'Use the format name@example.com';
};

// Accepts 03001234567, 0300 1234567, +92 300 1234567 and 0092...
export const normalisePhone = (value) => {
  const digits = text(value).replace(/[^\d+]/g, '').replace(/^(\+92|0092|92(?=3\d{9}$))/, '0');
  return /^03\d{9}$/.test(digits) ? `${digits.slice(0, 4)} ${digits.slice(4)}` : null;
};

export const phone = (value) => {
  if (!text(value)) return 'Enter a mobile number for the courier';
  return normalisePhone(value) ? '' : 'Enter an 11-digit mobile number, like 0300 1234567';
};

export const optionalPhone = (value) => (text(value) ? phone(value) : '');

export const postalCode = (value) => {
  if (!text(value)) return 'Enter the postal code';
  return /^\d{5}$/.test(text(value)) ? '' : 'Postal codes have 5 digits, like 54000';
};

export const password = (value = '') => {
  if (!value) return 'Enter a password';
  return value.length >= 8 ? '' : `Add ${8 - value.length} more ${value.length === 7 ? 'character' : 'characters'}`;
};

export const address = {
  fullName: required('the name of the person receiving the order'),
  phone,
  street: required('the house number, street and area'),
  city: required('the city'),
  state: (value) => (value ? '' : 'Choose a province'),
  zipCode: postalCode,
};

export const validate = (values, rules) =>
  Object.fromEntries(
    Object.entries(rules)
      .map(([name, rule]) => [name, rule(values[name], values)])
      .filter(([, message]) => message)
  );
