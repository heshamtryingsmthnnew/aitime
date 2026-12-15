'use client';

import { useState, type KeyboardEvent } from 'react';
import CheckResult, { ProblemMath, ProblemMeta } from './CheckResult';
import { LIMITS, LOCKED, countLines } from './model';
import { LABEL, MATH_ROW, MONO, PRIMARY_BUTTON, SECONDARY_BUTTON, SERIF } from './styles';
import type { CheckMode, ShownCheck } from './useCheckMode';

type Props = { mode: CheckMode; signedIn: boolean; onRun: () => void; onAnother: () => void; onSignIn: () => void; onUpgrade: () => void };

export default function CheckSurface({ mode, signedIn, onRun, onAnother, onSignIn, onUpgrade }: Props) {
  const { check } = mode;
  if (!check) return <CheckInput mode={mode} onRun={onRun} signedIn={signedIn} onSignIn={onSignIn} onUpgrade={onUpgrade} />;
  return (
    <div className="mx-auto flex w-full max-w-[800px] flex-col gap-5 sm:gap-6">
      <section className="flex flex-col gap-2.5">
        <h2 className={LABEL}>Problem</h2>
        <div className={`${MATH_ROW} text-[19px] text-zinc-50 sm:text-[22px]`}><ProblemMath check={check} /></div>
        <ProblemMeta check={check} />
      </section>
      <CheckResult check={check} />
      <div className="flex flex-wrap gap-2.5">
        {check.id && <Share key={check.id} check={check} setShared={mode.setShared} />}
        <button type="button" onClick={onAnother} className={SECONDARY_BUTTON}>{LOCKED.another}</button>
      </div>
    </div>
  );
}

// ── Input ───────────────────────────────────────────────────────────────────

const FIELD = 'field-sizing-content w-full resize-none bg-transparent text-[14px] leading-[1.75] text-zinc-50 outline-none placeholder:text-zinc-600 disabled:opacity-50 sm:text-[15px]';
// The character count only shows once it starts to matter.
const nearLimit = (n: number, max: number) => (n > max * 0.8 ? `${n.toLocaleString('en-US')} of ${max.toLocaleString('en-US')} characters` : null);

function CheckInput({ mode, signedIn, onRun, onSignIn, onUpgrade }: Omit<Props, 'onAnother'>) {
  const { problem, setProblem, working, setWorking, checking, error } = mode;
  const lines = countLines(working);
  const counts = [`${lines} of ${LIMITS.workingLines} lines`, nearLimit(working.length, LIMITS.workingChars)].filter(Boolean).join(' · ');
  const problemCount = nearLimit(problem.length, LIMITS.problemChars);
  const submitOnEnter = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); }
  };
  return (
    <div className="mx-auto w-full max-w-[720px] pt-[6vh] sm:pt-[12vh]">
      <p className={`${SERIF} mb-7 text-center text-[24px] text-zinc-300 sm:mb-9 sm:text-[30px]`}>The answer, and the proof.</p>
      <form onSubmit={(e) => { e.preventDefault(); onRun(); }} className="overflow-hidden rounded-2xl border border-white/[0.10] bg-white/[0.04] sm:rounded-[20px]">
        <div className="px-3.5 pb-3 pt-3.5 sm:px-5 sm:pb-3.5 sm:pt-[18px]">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <label htmlFor="check-problem" className={LABEL}>Problem</label>
            <span className="text-right text-[12px] text-[#8b8b94]">{problemCount || 'what you were asked'}</span>
          </div>
          <textarea id="check-problem" rows={1} value={problem} onChange={(e) => setProblem(e.target.value)} onKeyDown={submitOnEnter} disabled={checking} placeholder="Differentiate x^2 ln(x)" className={`${FIELD} max-h-[30vh]`} />
        </div>
        <div className="border-t border-white/[0.08] px-3.5 pb-3 pt-3.5 sm:px-5 sm:pb-3.5 sm:pt-[18px]">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <label htmlFor="check-working" className={LABEL}>Your working</label>
            <span className="text-right text-[12px] text-[#8b8b94]">plain text, LaTeX or words</span>
          </div>
          <textarea id="check-working" rows={5} value={working} onChange={(e) => setWorking(e.target.value)} onKeyDown={submitOnEnter} disabled={checking} placeholder={'f\'(x) = 2x ln(x) + x^2 * 1/x\n= 2x ln(x) + x'} className={`${FIELD} max-h-[45vh] min-h-[8.75em]`} />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-3.5 py-2.5 sm:px-5 sm:py-3">
          <span className={`${MONO} min-w-0 text-[12px] text-[#8b8b94]`}>{counts}</span>
          <button type="submit" disabled={checking} className={`${PRIMARY_BUTTON} shrink-0`}>
            {checking ? <span className="animate-pulse">{LOCKED.checking}</span> : 'Check →'}
          </button>
        </div>
      </form>

      {error ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 text-[14px] leading-6 text-zinc-300">
          <p className="min-w-0">{error.text}</p>
          {error.reason === 'signed_out_check_used' && !signedIn && <button type="button" onClick={onSignIn} className={SECONDARY_BUTTON}>Sign in</button>}
          {error.reason === 'free_checks_used' && <button type="button" onClick={onUpgrade} className={SECONDARY_BUTTON}>Upgrade to Pro</button>}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-1 text-[13px] leading-6 text-[#8b8b94]">
          <p>Paste working from anywhere: your notes, ChatGPT, a classmate.</p>
          <p>{LOCKED.hint}</p>
        </div>
      )}
    </div>
  );
}

// ── Share ───────────────────────────────────────────────────────────────────

function Share({ check, setShared }: { check: ShownCheck; setShared: CheckMode['setShared'] }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const linkTo = (hash: string) => `${window.location.origin}/c/${hash}`;

  const copy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(linkTo(hash));
      setNote('Link copied.');
    } catch { setNote(null); } // the link itself is on screen to copy by hand
  };
  const toggle = async (on: boolean) => {
    setBusy(true);
    setNote(null);
    try {
      const hash = await setShared(on);
      if (hash) await copy(hash); else setNote('Link turned off.');
    } catch (e) {
      console.warn('[check] share failed', e);
      setNote('That didn’t work. Try again.');
    } finally { setBusy(false); }
  };

  return (
    <>
      {check.share_hash && (
        <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#8b8b94]">
          <a href={`/c/${check.share_hash}`} target="_blank" rel="noreferrer" className={`${MONO} text-zinc-300 underline decoration-white/20 underline-offset-4 [overflow-wrap:anywhere]`}>{linkTo(check.share_hash).replace(/^https?:\/\//, '')}</a>
          <span>Anyone with the link can see this check. {LOCKED.notListed}</span>
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => (check.share_hash ? copy(check.share_hash) : toggle(true))} className={SECONDARY_BUTTON}>
        {check.share_hash ? 'Copy link' : 'Share this check'}
      </button>
      {check.share_hash && <button type="button" disabled={busy} onClick={() => toggle(false)} className={SECONDARY_BUTTON}>Stop sharing</button>}
      <span role="status" className={note ? 'self-center text-[13px] text-zinc-400' : 'sr-only'}>{note}</span>
    </>
  );
}
