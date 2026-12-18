import React from 'react';
import { FiAlertCircle, FiAlertTriangle, FiCheckCircle, FiInfo } from 'react-icons/fi';
import Button from './Button';

const TONES = {
  error: ['border-danger/40 bg-danger-soft', 'text-danger', FiAlertCircle],
  warning: ['border-warn/40 bg-warn-soft', 'text-warn', FiAlertTriangle],
  success: ['border-pista-ink/30 bg-pista', 'text-pista-ink', FiCheckCircle],
  info: ['border-line bg-subtle', 'text-rose', FiInfo],
};

const Alert = ({ tone = 'error', title, children, action, className = '' }) => {
  const [box, iconColor, Icon] = TONES[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-xl border p-4 ${box} ${className}`}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-ink">{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
};

// What went wrong, and one way forward
export const LoadError = ({ error, onRetry, title = 'This did not load' }) => (
  <Alert
    title={title}
    action={onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}
  >
    {error?.message}
  </Alert>
);

export default Alert;
