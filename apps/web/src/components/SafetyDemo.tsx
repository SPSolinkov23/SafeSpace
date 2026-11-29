'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

type Phase = 'idle' | 'typing' | 'sending' | 'stopped';

/** The phone number inside the example message, so it can be marked when it is stopped. */
const NUMBER = /(\+?\d[\d\s-]{5,}\d)/;

/**
 * The home page's safety moment, shown rather than told: when it scrolls into view someone types a
 * message with a phone number, presses send, and the filter stops it before it reaches the other
 * person. It plays once (with a control to play it again). The server renders the finished state,
 * which is also what reduced motion and no-JS visitors see.
 */
export function SafetyDemo({
  label,
  message,
  blocked,
  caption,
  replay,
}: {
  label: string;
  message: string;
  blocked: string;
  caption: string;
  replay: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const timers = useRef<number[]>([]);
  const [phase, setPhase] = useState<Phase>('stopped');
  const [typed, setTyped] = useState(message.length);

  const clear = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  const play = useCallback(() => {
    clear();
    setPhase('typing');
    setTyped(0);
    const step = 42;
    for (let i = 1; i <= message.length; i++) {
      timers.current.push(window.setTimeout(() => setTyped(i), 260 + i * step));
    }
    const typedAt = 260 + message.length * step;
    timers.current.push(window.setTimeout(() => setPhase('sending'), typedAt + 420));
    timers.current.push(window.setTimeout(() => setPhase('stopped'), typedAt + 720));
  }, [message]);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    // Start empty, and play the first time most of the demo is on screen.
    setPhase('idle');
    setTyped(0);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clear();
    };
  }, [play]);

  const shown = message.slice(0, typed);
  const parts = shown.split(NUMBER);
  const stopped = phase === 'stopped';
  const active = phase === 'typing' || phase === 'sending';

  return (
    <figure ref={ref} aria-label={label}>
      {/* The notice keeps its space while hidden, so nothing below it jumps. */}
      <div
        className={`notice notice-urgent flex gap-3 text-[0.95rem] ${stopped ? 'notice-in' : 'invisible'}`}
        aria-hidden={!stopped}
      >
        <Icon name="shield" size={20} className="mt-0.5 text-ember" />
        <p className="font-semibold">{blocked}</p>
      </div>
      <div
        className={`mt-3 flex items-center gap-2 rounded-[1.5rem] border-[1.5px] bg-paper p-1.5 pl-4 transition-colors duration-300 ${
          active ? 'border-lagoon' : 'border-line'
        }`}
      >
        <span className="min-h-[1.375em] flex-1 py-2 leading-snug">
          {parts.map((part, i) =>
            NUMBER.test(part) ? (
              <span key={i} className="pii-mark px-0.5" data-on={stopped}>
                {part}
              </span>
            ) : (
              <span key={i}>{part}</span>
            ),
          )}
          {phase === 'typing' && <span aria-hidden="true" className="caret" />}
        </span>
        <span
          aria-hidden="true"
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition-[background-color,color,transform,box-shadow] duration-200 ${
            phase === 'sending'
              ? 'scale-90 bg-lagoon text-on-lagoon'
              : phase === 'typing' && typed === message.length
                ? 'bg-lagoon text-on-lagoon'
                : 'text-slate ring-[1.5px] ring-line'
          }`}
        >
          <Icon name="send" size={19} />
        </span>
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-slate">
        {caption}
        <button
          type="button"
          onClick={play}
          tabIndex={stopped ? 0 : -1}
          disabled={active}
          className={`link-draw tap-target inline-flex min-h-9 items-center gap-1.5 font-medium text-ink transition-opacity ${
            stopped ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <Icon name="refresh" size={15} />
          {replay}
        </button>
      </figcaption>
    </figure>
  );
}
