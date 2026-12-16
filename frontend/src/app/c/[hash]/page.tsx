import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import CheckResult, { ProblemMath, ProblemMeta } from '../../check/CheckResult';
import SharedPageShell, { CheckYours } from '../../check/SharedPageShell';
import { LOCKED, isPrecalculus, shareTitle, type CheckData } from '../../check/model';
import { LABEL, MATH_ROW } from '../../check/styles';

// A shared check (/c/:hash): rendered on the server, never indexed. The API
// returns only what is drawn here, with nothing about who ran the check.
// proxy.ts answers 410 before this runs when the link was turned off.

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
type Props = { params: Promise<{ hash: string }> };

const loadCheck = cache(async (hash: string): Promise<CheckData | null> => {
  const res = await fetch(`${API_URL}/c/${encodeURIComponent(hash)}`, { cache: 'no-store' });
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new Error(`Could not load this check (${res.status})`);
  return (await res.json()).check;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const check = await loadCheck((await params).hash);
  const title = check ? `${shareTitle(check)} · Ergo.` : 'Ergo.';
  const description = `A line-by-line check of ${check && isPrecalculus(check) ? 'precalculus' : 'calculus'} working. ${LOCKED.deterministic}`;
  return { title, description, robots: { index: false, follow: false }, openGraph: { title, description, images: ['/og-image.svg'] } };
}

const HOW = [
  ['Line by line', 'Each line is checked against the line before it, so one mistake is flagged once, where it happens.'],
  ['Final answer', 'The final answer is checked against the original problem, separately.'],
  ['Honest states', 'A line Ergo can’t check is marked couldn’t verify. It is never shown as wrong.'],
];

export default async function SharedCheck({ params }: Props) {
  const check = await loadCheck((await params).hash);
  if (!check) notFound();
  return (
    <SharedPageShell>
      <div className="flex flex-col gap-3 sm:gap-4">
        <p className={LABEL}>Shared check</p>
        <h1 className={`${MATH_ROW} text-[24px] font-medium leading-[1.35] text-zinc-50 sm:text-[32px]`}>
          {shareTitle(check)}: <ProblemMath check={check} />
        </h1>
        <p className="text-[15px] leading-[1.75] text-zinc-300 sm:text-[16px]">
          {check.first_break_line ? `The working breaks at line ${check.first_break_line}. ` : ''}{LOCKED.deterministic}
        </p>
        <ProblemMeta check={check} />
      </div>

      <CheckResult check={check} />

      <section className="mt-4 border-t border-white/[0.06] pt-7">
        <h2 className={LABEL}>How Ergo checks</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-3 sm:gap-7">
          {HOW.map(([title, text]) => (
            <div key={title}>
              <h3 className="text-[14px] font-medium text-zinc-100">{title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.7] text-zinc-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-2 flex flex-wrap items-center justify-between gap-5 rounded-[18px] border border-white/[0.08] bg-white/[0.04] p-5 sm:rounded-[24px] sm:p-6">
        <div className="min-w-0 flex-[1_1_300px]">
          <h2 className="text-[17px] font-medium text-zinc-50">Not sure about your own working?</h2>
          <p className="mt-1.5 text-[14px] leading-[1.7] text-zinc-400">Paste the problem and your lines. Ergo shows the exact line where it breaks.</p>
        </div>
        <CheckYours />
      </section>
    </SharedPageShell>
  );
}
