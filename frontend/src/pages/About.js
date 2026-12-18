import React from 'react';
import { usePageTitle } from '../hooks/usePageTitle';
import { STEPS } from '../utils/routine';
import Button from '../components/UI/Button';
import { Mark } from '../components/Layout/Logo';

const About = () => {
  usePageTitle('Our story');
  return (
    <>
      <section className="bg-rose-soft">
        <div className="wrap grid items-center gap-8 py-12 sm:py-16 lg:grid-cols-2 lg:py-20">
          <div>
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-6xl">Blush is the glow. Arooj is the climb.</h1>
            <p className="mt-4 max-w-lg text-lg">In Urdu, عروج (arooj) is the rise to your highest point. Blush by Arooj is the colour that comes to your skin on the way there, one step at a time.</p>
          </div>
          <Mark className="mx-auto w-full max-w-sm text-rose lg:max-w-md" />
        </div>
      </section>
      <section className="wrap mt-14 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="heading">How it started</h2>
          <p className="mt-3 max-w-prose text-lg">Arooj Fatima started Blush by Arooj from home in 2024. Friends kept asking her the same thing: not which serum is best, but which one goes on first.</p>
          <p className="mt-4 max-w-prose text-lg">So the shop is arranged around that question. Every face product carries a step number, and the routine finder fills in the rest.</p>
        </div>
        <div>
          <h2 className="heading">What we promise</h2>
          <ul className="mt-3 space-y-4 text-lg">
            {[['Clear labels.', 'Key ingredients, skin type and directions are on every product page.'], ['Honest reviews.', 'Ratings come only from reviews left by signed-in shoppers.'], ['No pressure.', 'No countdown timers, no pre-ticked extras, and you can cancel until we ship.']].map(([t, b]) => <li key={t} className="max-w-prose"><strong className="font-semibold">{t}</strong> {b}</li>)}
          </ul>
        </div>
      </section>
      <section className="wrap mt-16">
        <h2 className="heading">The five steps</h2>
        <ol className="mt-6 flex items-end overflow-hidden rounded-b-3xl">
          {STEPS.map((s, i) => (
            <li key={s.key} className={`min-w-0 flex-1 px-2 pt-3 sm:px-4 ${s.block}`} style={{ height: `${6 + i * 2}rem` }}>
              <span className="block font-display text-2xl font-bold sm:text-4xl">{s.number}</span><span className="text-[0.7rem] font-semibold xs:text-xs sm:text-base">{s.label}</span><span className="hidden text-sm md:block">{s.does}</span>
            </li>
          ))}
        </ol>
        <Button to="/routine" size="lg" className="mt-8">Find my routine</Button>
      </section>
    </>
  );
};

export default About;
