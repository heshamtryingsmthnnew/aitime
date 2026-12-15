'use client';

import { useState, type ReactNode } from 'react';
import { LABEL } from './styles';

// The "Your working" card. Every row carries both forms of its line; this only
// switches which one shows, so the rows themselves stay server-rendered.
export default function TypedToggle({ children }: { children: ReactNode }) {
  const [typed, setTyped] = useState(false);
  return (
    <section aria-label="Your working" data-typed={typed} className="group/typed overflow-hidden rounded-[18px] border border-white/[0.08] bg-white/[0.04] sm:rounded-[24px]">
      <div className="flex items-center justify-between px-4 py-3 sm:px-[22px] sm:py-4">
        <h2 className={LABEL}>Your working</h2>
        <button type="button" onClick={() => setTyped((t) => !t)} className="py-1.5 text-[12.5px] text-zinc-400 transition-colors hover:text-zinc-200">
          {typed ? 'Show as math' : 'Show as typed'}
        </button>
      </div>
      {children}
    </section>
  );
}
