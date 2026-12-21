import { useRef, useState } from 'react';
import { validate } from '../utils/validators';

// Checks a field when you leave it, clears its message as you fix it, and on
// submit moves the cursor to the first field that needs attention.
export const useForm = (initial, rules) => {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const formRef = useRef(null);

  const setValue = (name, value) => {
    const next = { ...values, [name]: value };
    setValues(next);
    setFormError('');
    if (errors[name]) setErrors((e) => ({ ...e, [name]: rules[name]?.(value, next) || '' }));
  };

  const focusFirst = (found) => {
    requestAnimationFrame(() => {
      const first = [...(formRef.current?.elements || [])].find((el) => found[el.name]);
      first?.focus();
      first?.scrollIntoView({ block: 'center' });
    });
  };

  const field = (name) => {
    const value = values[name];
    const rule = rules[name];
    const plain = typeof value === 'string' || typeof value === 'number';
    const ok =
      Boolean(touched[name]) && plain && String(value ?? '').trim() !== '' && !(rule && rule(value, values));
    return {
      name,
      value: value ?? '',
      error: errors[name],
      valid: ok,
      onChange: (e) => setValue(name, e.target.type === 'checkbox' ? e.target.checked : e.target.value),
      onBlur: () => {
        setTouched((t) => ({ ...t, [name]: true }));
        // An untouched empty field is not a mistake yet
        if (values[name]) setErrors((e) => ({ ...e, [name]: rules[name]?.(values[name], values) || '' }));
      },
    };
  };

  const submit = (save) => async (event) => {
    event?.preventDefault();
    if (saving) return;
    const found = validate(values, rules);
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) {
      focusFirst(found);
      return;
    }
    setSaving(true);
    try {
      await save(values);
    } catch (error) {
      if (error.field && error.field in values) {
        setErrors({ [error.field]: error.message });
        focusFirst({ [error.field]: true });
      } else {
        setFormError(error.message);
      }
    } finally {
      setSaving(false);
    }
  };

  return { values, setValues, setValue, errors, field, submit, saving, formError, setFormError, formRef };
};
