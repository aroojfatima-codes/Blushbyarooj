import React, { createContext, Fragment, useCallback, useContext, useRef, useState } from 'react';
import { Dialog as Base, Transition } from '@headlessui/react';
import { FiX } from 'react-icons/fi';
import Button from './Button';

const Backdrop = () => (
  <Transition.Child
    as={Fragment}
    enter="transition-opacity duration-200" enterFrom="opacity-0" enterTo="opacity-100"
    leave="transition-opacity duration-150" leaveFrom="opacity-100" leaveTo="opacity-0"
  >
    <div className="fixed inset-0 bg-[#1c0814]/60" aria-hidden="true" />
  </Transition.Child>
);

export const CloseButton = ({ onClick, label = 'Close' }) => (
  <button type="button" onClick={onClick} aria-label={label} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-subtle">
    <FiX className="h-6 w-6" aria-hidden="true" />
  </button>
);

// Sits in the middle on larger screens and slides up from the bottom on phones
export const Modal = ({ open, onClose, title, children, footer, initialFocus, wide }) => (
  <Transition show={open} as={Fragment}>
    <Base onClose={onClose} className="relative z-50" initialFocus={initialFocus}>
      <Backdrop />
      <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-6">
        <Transition.Child
          as={Fragment}
          enter="transition duration-200 ease-out" enterFrom="translate-y-8 opacity-0 sm:translate-y-2" enterTo="translate-y-0 opacity-100"
          leave="transition duration-150" leaveFrom="opacity-100" leaveTo="translate-y-8 opacity-0 sm:translate-y-2"
        >
          <Base.Panel className={`flex max-h-[90dvh] w-full flex-col rounded-t-[2rem] bg-surface shadow-2xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}>
            <div className="flex items-start justify-between gap-4 px-6 pt-5">
              <Base.Title className="pt-2 font-display text-2xl font-bold leading-tight">{title}</Base.Title>
              <CloseButton onClick={onClose} />
            </div>
            <div className="overflow-y-auto px-6 pb-6 pt-2">{children}</div>
            {footer && <div className="flex flex-col-reverse gap-3 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">{footer}</div>}
          </Base.Panel>
        </Transition.Child>
      </div>
    </Base>
  </Transition>
);

export const Drawer = ({ open, onClose, title, children, footer, side = 'right' }) => {
  const sheet = side === 'bottom';
  const away = sheet ? 'translate-y-full' : side === 'left' ? '-translate-x-full' : 'translate-x-full';
  return (
    <Transition show={open} as={Fragment}>
      <Base onClose={onClose} className="relative z-50">
        <Backdrop />
        <div className={`fixed flex w-full ${sheet ? 'inset-x-0 bottom-0 mx-auto max-w-2xl' : `inset-y-0 max-w-lg ${side === 'left' ? 'left-0 pr-12' : 'right-0 sm:pl-12'}`}`}>
          <Transition.Child
            as={Fragment}
            enter="transition-transform duration-300 ease-out" enterFrom={away} enterTo="translate-x-0 translate-y-0"
            leave="transition-transform duration-200 ease-in" leaveFrom="translate-x-0 translate-y-0" leaveTo={away}
          >
            <Base.Panel className={`flex w-full flex-col bg-surface shadow-2xl ${sheet ? 'max-h-[88dvh] rounded-t-[2rem]' : 'h-full'}`}>
              {sheet && <span aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-line" />}
              <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
                <Base.Title className="font-display text-2xl font-bold">{title}</Base.Title>
                <CloseButton onClick={onClose} />
              </div>
              <div className="flex-1 overflow-y-auto p-5">{children}</div>
              {footer && <div className="flex gap-3 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
            </Base.Panel>
          </Transition.Child>
        </div>
      </Base>
    </Transition>
  );
};

const ConfirmContext = createContext();

// const confirm = useConfirm();
// if (await confirm({ title, body, confirm: 'Delete product', cancel: 'Keep it' })) ...
export const useConfirm = () => useContext(ConfirmContext);

export const ConfirmProvider = ({ children }) => {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState({});
  const answer = useRef(() => {});
  const safeButton = useRef(null);

  const confirm = useCallback(
    (next) =>
      new Promise((resolve) => {
        answer.current = resolve;
        setOptions(next);
        setOpen(true);
      }),
    []
  );

  const close = (result) => {
    setOpen(false);
    answer.current(result);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {/* Focus starts on the safe choice, so pressing Enter by habit does no harm */}
      <Modal
        open={open}
        onClose={() => close(false)}
        title={options.title}
        initialFocus={safeButton}
        footer={
          <>
            <Button ref={safeButton} variant="secondary" onClick={() => close(false)}>{options.cancel || 'Go back'}</Button>
            <Button variant={options.safe ? 'primary' : 'dangerSolid'} onClick={() => close(true)}>{options.confirm}</Button>
          </>
        }
      >
        <p className="text-muted">{options.body}</p>
      </Modal>
    </ConfirmContext.Provider>
  );
};
