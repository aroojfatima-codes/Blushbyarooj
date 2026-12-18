import React from 'react';
import { CITIES, PROVINCES } from '../../utils/constants';
import { SelectField, TextField } from '../UI/Field';

// Used at checkout and in account details, so an address always looks the same
const AddressFields = ({ field, withEmail }) => (
  <div className="grid gap-5 sm:grid-cols-2">
    <TextField label="Full name" autoComplete="name" {...field('fullName')} />
    <TextField label="Mobile number" hint="The courier calls before arriving" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" {...field('phone')} />
    {withEmail && (
      <TextField className="sm:col-span-2" label="Email" hint="We send your order details and updates here" type="email" inputMode="email" autoComplete="email" {...field('email')} />
    )}
    <TextField className="sm:col-span-2" label="Street address" hint="House or flat number, street and area" autoComplete="street-address" placeholder="House 12, Street 4, Gulberg III" {...field('street')} />
    <TextField label="City" autoComplete="address-level2" list="cities" {...field('city')} />
    <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    <SelectField label="Province" autoComplete="address-level1" placeholder="Choose a province" options={PROVINCES} {...field('state')} />
    <TextField label="Postal code" hint="5 digits, like 54000" inputMode="numeric" maxLength={5} autoComplete="postal-code" {...field('zipCode')} />
  </div>
);

export default AddressFields;
