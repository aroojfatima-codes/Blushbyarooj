import { useCallback, useState } from 'react';
import { readStore, writeStore } from '../utils/helpers';
import { STEPS } from '../utils/routine';

const today = () => new Date().toLocaleDateString('en-CA');
const readDone = () => {
  const saved = readStore('routineDone', {});
  return saved.date === today() ? saved : { date: today(), morning: [], night: [] };
};

// The routine a shopper saved, and what they have ticked off today. It stays on this device.
export const useMyRoutine = () => {
  const [routine, setRoutine] = useState(() => readStore('myRoutine', null));
  const [time, setTime] = useState(() => (new Date().getHours() >= 4 && new Date().getHours() < 16 ? 'morning' : 'night'));
  const [done, setDone] = useState(readDone);

  const save = useCallback((skin, picks) => {
    const next = { skin, picks: picks.map(({ step, product }) => ({ step, id: product._id, title: product.title, image: product.image })) };
    writeStore('myRoutine', next);
    setRoutine(next);
  }, []);

  const restore = useCallback((before) => {
    writeStore('myRoutine', before);
    setRoutine(before);
  }, []);

  const remove = useCallback(() => {
    writeStore('myRoutine', null);
    setRoutine(null);
  }, []);

  const toggle = (key) => {
    const now = readDone();
    const list = now[time].includes(key) ? now[time].filter((k) => k !== key) : [...now[time], key];
    const next = { ...now, [time]: list };
    writeStore('routineDone', next);
    setDone(next);
  };

  // Sunscreen is for the day, so nights have one step less
  const steps = (routine?.picks || [])
    .filter((p) => time === 'morning' || p.step !== 'protect')
    .map((p) => ({ ...STEPS.find((s) => s.key === p.step), title: p.title, image: p.image, done: done[time].includes(p.step) }));

  return { routine, save, restore, remove, time, setTime, steps, toggle };
};
