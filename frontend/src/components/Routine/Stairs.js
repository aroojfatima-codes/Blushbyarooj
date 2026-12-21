import React from 'react';
import { Link } from 'react-router-dom';
import { FiCheck } from 'react-icons/fi';

// "Arooj" means ascent. The steps of a routine rise in the order they go on.
const HEIGHTS = ['h-24 lg:h-32', 'h-32 lg:h-44', 'h-40 lg:h-[15.5rem]', 'h-48 lg:h-80', 'h-56 lg:h-[24.5rem]'];

// Each item: { key, number, label, does, block, image } plus `to` for a link,
// or `onClick` and `done` for a step the shopper ticks off.
const Stairs = ({ items, label }) => (
  <ol className="flex items-end" aria-label={label}>
    {items.map((item, i) => {
      const ticks = Boolean(item.onClick);
      const filled = !ticks || item.done;
      const Tag = ticks ? 'button' : Link;
      const props = ticks
        ? { type: 'button', onClick: item.onClick, 'aria-pressed': item.done, 'aria-label': `Step ${item.number}, ${item.label}: ${item.title}` }
        : { to: item.to };
      return (
        <li key={item.key} className="min-w-0 flex-1 animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
          <Tag {...props} className="group block w-full text-left focus-visible:relative focus-visible:z-10">
            <img
              src={item.image}
              alt=""
              width="400"
              height="480"
              className="relative mx-auto -mb-[7.8%] w-[112%] max-w-none -translate-x-[5%] object-contain transition-transform duration-200 ease-out group-hover:-translate-x-[5%] group-hover:-translate-y-3 group-active:translate-y-0 sm:-mb-[5.6%] sm:w-4/5 sm:translate-x-0 sm:group-hover:translate-x-0 lg:-mb-3 lg:w-[68%] lg:max-w-[11rem]"
            />
            <span className={`flex flex-col px-2 pt-3 transition-colors duration-200 sm:px-4 sm:pt-4 lg:px-5 ${HEIGHTS[i]} ${filled ? item.block : 'bg-off text-off-ink'}`}>
              <span className="flex h-7 items-center font-display text-2xl font-bold leading-none sm:h-10 sm:text-4xl">
                {ticks && item.done ? <FiCheck className="h-7 w-7 animate-pop sm:h-9 sm:w-9" strokeWidth={3} aria-hidden="true" /> : item.number}
              </span>
              <span className="mt-0.5 text-[0.7rem] font-semibold leading-tight xs:text-xs sm:text-base lg:text-lg">{item.label}</span>
              {item.does && <span className="mt-0.5 hidden text-sm leading-snug lg:block">{item.does}</span>}
            </span>
          </Tag>
        </li>
      );
    })}
  </ol>
);

export default Stairs;
