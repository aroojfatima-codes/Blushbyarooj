import React, { useId, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiEye, FiEyeOff } from 'react-icons/fi';

const NEAR_LIMIT = 300;

// Label, hint, control and error, wired together for screen readers.
// Optional fields say so; everything else is needed. A tick shows when the field is valid.
const Field = ({ label, hint, error, optional, valid, className = '', children }) => {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`min-w-0 ${className}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block font-medium">
          {label}
          {optional && <span className="ml-1.5 text-sm font-normal text-muted">(optional)</span>}
        </label>
        {valid && !error && (
          <span className="inline-flex shrink-0 items-center text-pista-ink" title="Looks good">
            <FiCheckCircle className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Looks good</span>
          </span>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
      {children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': described })}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 break-words text-sm font-medium text-danger">
          <FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{error}</span>
        </p>
      )}
    </div>
  );
};

const split = ({ label, hint, error, optional, className, valid, ...control }) => [
  { label, hint, error, optional, className, valid },
  control,
];

export const TextField = (props) => {
  const [field, control] = split(props);
  return <Field {...field}>{(aria) => <input type="text" className="control" {...aria} {...control} />}</Field>;
};

export const TextArea = (props) => {
  const { rows = 4, maxLength, ...rest } = props;
  const [field, control] = split(rest);
  const length = String(control.value ?? '').length;
  const left = maxLength ? maxLength - length : null;
  const near = left !== null && left <= Math.min(NEAR_LIMIT, maxLength);
  return (
    <Field {...field}>
      {(aria) => (
        <>
          <textarea
            rows={rows}
            maxLength={maxLength}
            className="control min-h-[7.5rem] max-w-full resize-y overflow-x-hidden"
            {...aria}
            {...control}
          />
          {near && (
            <p
              className={`mt-1 text-right text-sm ${left <= 0 ? 'font-medium text-danger' : 'text-muted'}`}
              aria-live="polite"
            >
              {left} characters left
            </p>
          )}
        </>
      )}
    </Field>
  );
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
        <div className="relative w-full">
          <input type={shown ? 'text' : 'password'} className="control !pr-28" {...aria} {...control} />
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-pressed={shown}
            className="absolute right-1 top-1/2 flex h-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{shown ? 'Hide' : 'Show'}</span>
          </button>
        </div>
      )}
    </Field>
  );
};

export default Field;
