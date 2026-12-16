'use client';

import { useState } from 'react';
import CheckResult, { ProblemMath, ProblemMeta } from './CheckResult';
import CheckInput from './CheckInput';
import { LOCKED, PHOTO } from './model';
import { LABEL, MATH_ROW, MONO, SECONDARY_BUTTON } from './styles';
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
      {mode.photoUrl && <PhotoToggle url={mode.photoUrl} />}
      <CheckResult check={check} />
      <div className="flex flex-wrap gap-2.5">
        {check.id && <Share key={check.id} check={check} setShared={mode.setShared} />}
        <button type="button" onClick={onAnother} className={SECONDARY_BUTTON}>{LOCKED.another}</button>
      </div>
    </div>
  );
}

// The photo this check was read from, in this tab only. Never on a shared page.
function PhotoToggle({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="-mt-2 flex flex-col items-start gap-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="min-h-[44px] text-[13px] text-zinc-400 underline decoration-white/25 underline-offset-4 hover:text-zinc-200">
        {open ? PHOTO.hidePhoto : PHOTO.viewPhoto}
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, never uploaded */}
      {open && <img src={url} alt={PHOTO.photoAlt} className="max-h-[420px] w-auto max-w-full rounded-md object-contain" />}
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
