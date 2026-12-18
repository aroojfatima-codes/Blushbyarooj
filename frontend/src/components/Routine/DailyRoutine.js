import React from 'react';
import { FiCheck, FiMoon, FiSun } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { imageUrl } from '../../utils/helpers';
import Button from '../UI/Button';
import Stairs from './Stairs';

const TIMES = [['morning', 'Morning', FiSun], ['night', 'Night', FiMoon]];

// The shopper's own products on the staircase. Tap a step when it is on your face.
const DailyRoutine = ({ daily }) => {
  const { user } = useAuth();
  const { time, setTime, steps, toggle } = daily;
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const name = user?.name.split(' ')[0];

  return (
    <section className="relative overflow-hidden bg-rose-soft">
      <div className="wrap relative lg:min-h-[48rem] lg:pt-10">
        <div className="relative z-10 pb-2 pt-7 sm:pt-12 lg:w-[52%] lg:py-0">
          <h1 className="font-display text-[2.25rem] font-bold leading-[1.05] sm:text-6xl">
            {time === 'morning' ? 'Good morning' : 'Good evening'}{name && `, ${name}`}
          </h1>
          <div role="group" aria-label="Time of day" className="mt-5 inline-grid grid-cols-2 rounded-full bg-surface/70 p-1">
            {TIMES.map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={time === value}
                onClick={() => setTime(value)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 font-semibold transition-colors ${time === value ? 'bg-ink text-page' : 'hover:text-rose'}`}
              >
                <Icon aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          <p className="mt-5 text-lg font-semibold" role="status">
            {next ? `${done} of ${steps.length} steps done` : time === 'morning' ? 'All done. Have a good day' : 'All done. Sleep well'}
          </p>
          <div className="mt-3 flex flex-col gap-3 xs:flex-row">
            {next ? (
              <Button size="lg" icon={FiCheck} onClick={() => toggle(next.key)}>Mark step {next.number} done</Button>
            ) : (
              <Button size="lg" to="/products">Shop all</Button>
            )}
            <Button size="lg" variant="secondary" to="/routine?change=1">Change routine</Button>
          </div>
        </div>
      </div>
      <div className="lg:absolute lg:inset-x-0 lg:bottom-0">
        <div className="lg:mx-auto lg:max-w-[96rem]">
          <Stairs label="Your routine. Press a step to mark it done" items={steps.map((s) => ({ ...s, image: imageUrl(s.image), onClick: () => toggle(s.key) }))} />
        </div>
      </div>
    </section>
  );
};

export default DailyRoutine;
