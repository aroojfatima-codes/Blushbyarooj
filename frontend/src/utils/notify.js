import React from 'react';
import toast from 'react-hot-toast';

// A toast that can hold one action, such as "Undo" or "View cart"
export const notify = (message, { action, onAction, type = 'success', id } = {}) =>
  toast[type](
    (t) => (
      <span className="flex items-center gap-3">
        <span className="min-w-0">{message}</span>
        {action && (
          <button
            type="button"
            className="-my-2 shrink-0 rounded-lg px-2 py-2 font-semibold underline underline-offset-4"
            onClick={() => {
              toast.dismiss(t.id);
              onAction();
            }}
          >
            {action}
          </button>
        )}
      </span>
    ),
    { id, duration: action ? 7000 : 4000 }
  );
