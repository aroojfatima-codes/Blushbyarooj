import React, { useId, useState } from 'react';
import { FiAlertCircle, FiEye, FiEyeOff } from 'react-icons/fi';

// Label, hint, control and error, wired together for screen readers.
// Optional fields say so; everything else is needed.
const Field = ({ label, hint, error, optional, className = '', children }) => {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
        {optional && <span className="ml-1.5 text-sm font-normal text-muted">(optional)</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 mb-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
      {children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': described })}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
          <FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
};

const split = ({ label, hint, error, optional, className, ...control }) => [{ label, hint, error, optional, className }, control];

export const TextField = (props) => {
  const [field, control] = split(props);
  return <Field {...field}>{(aria) => <input type="text" className="control" {...aria} {...control} />}</Field>;
};

export const TextArea = (props) => {
  const [field, control] = split(props);
  return <Field {...field}>{(aria) => <textarea rows={4} className="control" {...aria} {...control} />}</Field>;
};

export const SelectField = ({ options, placeholder, ...props }) => {
  const [field, control] = split(props);
  return (
    <Field {...field}>
      {(aria) => (
        <select className="select" {...aria} {...control}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value ?? o} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
};

export const PasswordField = (props) => {
  const [field, control] = split(props);
  const [shown, setShown] = useState(false);
  const Icon = shown ? FiEyeOff : FiEye;
  return (
    <Field {...field}>
      {(aria) => (
        <div className="relative">
          <input type={shown ? 'text' : 'password'} className="control pr-24" {...aria} {...control} />
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            className="absolute inset-y-1 right-1 flex items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted hover:text-ink"
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {shown ? 'Hide' : 'Show'}
          </button>
        </div>
      )}
    </Field>
  );
};

export default Field;
