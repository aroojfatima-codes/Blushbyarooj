import React from 'react';
import { RadioGroup } from '@headlessui/react';
import { useSettings } from '../../context/SettingsContext';
import { Modal } from '../UI/Dialog';

const Choice = ({ label, value, onChange, options }) => (
  <RadioGroup value={value} onChange={onChange} className="mb-6">
    <RadioGroup.Label className="mb-2 block font-medium">{label}</RadioGroup.Label>
    <div className="grid grid-cols-3 gap-2">
      {options.map(([key, text]) => (
        <RadioGroup.Option
          key={key}
          value={key}
          className="flex min-h-[48px] min-w-0 cursor-pointer items-center justify-center rounded-xl border border-field px-1.5 text-center text-sm transition-colors duration-150 aria-checked:border-rose aria-checked:bg-rose-soft aria-checked:font-semibold"
        >
          {text}
        </RadioGroup.Option>
      ))}
    </div>
  </RadioGroup>
);

export const SHORTCUTS = [
  ['/', 'Search'],
  ['C', 'Open your cart'],
  ['W', 'Open your wishlist'],
  ['O', 'Open your orders'],
  ['?', 'Show this window'],
];

const SettingsDialog = ({ open, onClose }) => {
  const { theme, textSize, shortcuts = true, change } = useSettings();
  return (
    <Modal open={open} onClose={onClose} title="Display and shortcuts">
      <p className="mb-5 text-muted">Changes apply straight away and are saved on this device.</p>
      <Choice label="Colours" value={theme} onChange={(v) => change({ theme: v })} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Match device']]} />
      <Choice label="Text size" value={textSize} onChange={(v) => change({ textSize: v })} options={[['standard', 'Standard'], ['large', 'Large']]} />
      <div className="hidden md:block">
        <label className="flex min-h-[44px] items-center gap-3 font-medium">
          <input type="checkbox" className="check" checked={shortcuts} onChange={(e) => change({ shortcuts: e.target.checked })} />
          Keyboard shortcuts
        </label>
        <dl className={`mt-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 ${shortcuts ? '' : 'opacity-50'}`}>
          {SHORTCUTS.map(([key, action]) => (
            <React.Fragment key={key}>
              <dt><kbd className="inline-grid h-8 min-w-[2rem] place-items-center rounded-lg border border-field bg-subtle px-2 font-sans font-semibold">{key}</kbd></dt>
              <dd className="text-muted">{action}</dd>
            </React.Fragment>
          ))}
        </dl>
      </div>
    </Modal>
  );
};

export default SettingsDialog;
