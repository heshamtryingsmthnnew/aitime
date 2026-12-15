import Link from 'next/link';
import type { ReactNode } from 'react';
import { LOCKED } from './model';
import { PRIMARY_BUTTON, SERIF } from './styles';

// Header and footer of every /c/ page: a shared check, one turned off, one that
// never existed.
export default function SharedPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex min-h-16 max-w-[1120px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <Link href="/" className={`${SERIF} text-[21px] text-zinc-50 sm:text-[24px]`}>Ergo.</Link>
          <CheckYours />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[868px] flex-1 flex-col gap-5 px-4 pb-12 pt-6 sm:gap-6 sm:px-6 sm:pb-[72px] sm:pt-11">{children}</main>
      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-5 text-[13px] text-[#8b8b94] sm:px-6">
          <span><span className={`${SERIF} text-[15px] text-zinc-300`}>Ergo.</span> The answer, and the proof.</span>
          <span>{LOCKED.notListed}</span>
        </div>
      </footer>
    </div>
  );
}

// A plain link, not <Link>: the app reads ?view=check when it first loads.
export function CheckYours() {
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a href="/?view=check" className={`${PRIMARY_BUTTON} text-center text-[13.5px] sm:text-[14px]`}>{LOCKED.cta}</a>;
}
