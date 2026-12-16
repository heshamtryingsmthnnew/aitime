'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import LinesEditor from './LinesEditor';
import { LIMITS, LOCKED, PHOTO } from './model';
import { PHOTO_ACCEPT, PHOTO_ENABLED, imageFrom } from './photo';
import { LABEL, MONO, PRIMARY_BUTTON, SECONDARY_BUTTON, SERIF } from './styles';
import type { CheckMode } from './useCheckMode';

type Props = { mode: CheckMode; signedIn: boolean; onRun: () => void; onSignIn: () => void; onUpgrade: () => void };

const LINK_BUTTON = 'min-h-[44px] px-1 text-[13px] text-zinc-400 underline decoration-white/25 underline-offset-4 transition-colors hover:text-zinc-200 disabled:opacity-50';
const TYPED_EXAMPLE = ['f\'(x) = 2x ln(x) + x^2 * 1/x', '= 2x ln(x) + x'];

// The check page before a check: the numbered page, with a photo or typed
// (STRATEGIC_DECISIONS.md, "Check input, photos and unfinished work").
export default function CheckInput({ mode, signedIn, onRun, onSignIn, onUpgrade }: Props) {
  const { tab, setTab, photoUrl, reading, read, readPhoto, checking, error, blocked } = mode;
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = checking || reading;
  const choosePhoto = () => fileInput.current?.click();

  // A photo dropped anywhere on the page, or pasted, is read like a chosen one.
  const latest = useRef({ readPhoto, setTab, busy });
  useEffect(() => { latest.current = { readPhoto, setTab, busy }; });
  useEffect(() => {
    if (!PHOTO_ENABLED) return;
    const take = (file: File | null, e: Event) => {
      if (!file) return;
      e.preventDefault();
      if (latest.current.busy) return;
      latest.current.setTab('photo');
      latest.current.readPhoto(file);
    };
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');
    const onPaste = (e: ClipboardEvent) => take(imageFrom(e.clipboardData?.items), e);
    const onDragOver = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const onDrop = (e: DragEvent) => { if (hasFiles(e)) { e.preventDefault(); take(imageFrom(e.dataTransfer?.items, e.dataTransfer?.files), e); } };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const empty = tab === 'photo' && !photoUrl && !reading;
  const hint = blocked ?? (read ? PHOTO.matchPhoto : LOCKED.hint);
  const filled = mode.lines.filter((l) => l.trim()).length;

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col pt-2 sm:pt-6">
      <input ref={fileInput} type="file" accept={PHOTO_ACCEPT} className="hidden" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // the same photo can be chosen again
        if (file) readPhoto(file);
      }} />

      {PHOTO_ENABLED && (
        <div role="tablist" aria-label="How to add your working" className="flex gap-[26px] border-b border-white/[0.08]">
          <Tab active={tab === 'photo'} onClick={() => setTab('photo')} disabled={busy}><CameraIcon />{PHOTO.photoTab}</Tab>
          <Tab active={tab === 'type'} onClick={() => setTab('type')} disabled={busy}>{PHOTO.typeTab}</Tab>
        </div>
      )}

      {empty ? (
        <PhotoStart onChoose={choosePhoto} />
      ) : (
        <div className="mt-6 flex flex-col gap-6 sm:mt-7 md:flex-row md:gap-12">
          {tab === 'photo' && photoUrl && (
            <aside className="flex w-full shrink-0 flex-col items-start gap-1.5 md:order-2 md:w-[270px]">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, never uploaded */}
              <img src={photoUrl} alt={PHOTO.photoAlt} className={`max-h-[220px] w-auto max-w-full rounded-md object-contain md:max-h-[420px] ${reading ? 'animate-pulse opacity-70' : ''}`} />
              <button type="button" onClick={choosePhoto} disabled={busy} className={LINK_BUTTON}>{PHOTO.replace}</button>
            </aside>
          )}
          <div className="min-w-0 flex-1">
            {reading ? (
              <p role="status" className="animate-pulse py-10 text-[15px] text-zinc-400">{PHOTO.reading}</p>
            ) : (
              <>
                <ProblemBlock key={photoUrl ?? 'typed'} mode={mode} />
                {read?.moreOnPage && <p className="mt-4 text-[13px] leading-6 text-zinc-400">{PHOTO.moreOnPage}</p>}
                <h2 className={`${LABEL} mt-[30px] border-b border-white/[0.12] pb-3`}>Your working</h2>
                <LinesEditor lines={mode.lines} onChange={mode.setLines} onSubmit={onRun} disabled={busy} placeholder={read ? [] : TYPED_EXAMPLE} />
              </>
            )}
          </div>
        </div>
      )}

      {!empty && (
        <div className="sticky bottom-0 z-10 mt-6 flex items-center justify-between gap-3.5 border-t border-white/[0.08] bg-zinc-950/95 py-3.5 backdrop-blur-sm">
          <div className="min-w-0 text-[13px] leading-[1.5] text-zinc-400">
            {!reading && <p>{hint}</p>}
            {filled > LIMITS.workingLines * 0.8 && <p className={`${MONO} text-[12px] text-[#8b8b94]`}>{filled} of {LIMITS.workingLines} lines</p>}
          </div>
          <button type="button" onClick={onRun} disabled={busy || !!blocked} className={`${PRIMARY_BUTTON} shrink-0`}>
            {checking ? <span className="animate-pulse">{LOCKED.checking}</span> : 'Check →'}
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 text-[14px] leading-6 text-zinc-300">
          <p className="min-w-0">{error.text}</p>
          {error.reason === 'signed_out_check_used' && !signedIn && <button type="button" onClick={onSignIn} className={SECONDARY_BUTTON}>Sign in</button>}
          {error.reason === 'free_checks_used' && <button type="button" onClick={onUpgrade} className={SECONDARY_BUTTON}>Upgrade to Pro</button>}
        </div>
      )}
    </div>
  );
}

function Tab({ active, onClick, disabled, children }: { active: boolean; onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} disabled={disabled}
      className={`-mb-px inline-flex min-h-[44px] items-center gap-2 border-b-2 text-[14px] font-medium transition-colors disabled:opacity-50 ${active ? 'border-zinc-50 text-zinc-50' : 'border-transparent text-[#8b8b94] hover:text-zinc-300'}`}>
      {children}
    </button>
  );
}

function CameraIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

// Photo tab, nothing chosen yet: the empty numbered page with one way in.
function PhotoStart({ onChoose }: { onChoose: () => void }) {
  return (
    <div className="relative">
      <ol aria-hidden="true" className="pointer-events-none mt-7 flex flex-col opacity-60">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <li key={n} className="flex min-h-[54px] items-center gap-[18px] border-b border-white/[0.05]">
            <span className={`${MONO} w-5 text-right text-[12px] text-zinc-700`}>{n}</span>
          </li>
        ))}
      </ol>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <p className={`${SERIF} text-[22px] text-zinc-300 sm:text-[26px]`}>The answer, and the proof.</p>
        <p className="mt-5 text-[17px] font-medium text-zinc-50">{PHOTO.addPhoto}</p>
        <p className="mt-2 max-w-[440px] text-[14px] leading-6 text-zinc-400">{PHOTO.howItWorks}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <button type="button" onClick={onChoose} className={PRIMARY_BUTTON}>
            <span className="sm:hidden">{PHOTO.chooseOnPhone}</span>
            <span className="hidden sm:inline">{PHOTO.choose}</span>
          </button>
          <span className="hidden text-[13px] text-[#8b8b94] sm:inline">{PHOTO.dropOrPaste}</span>
        </div>
      </div>
    </div>
  );
}

// The question: found in the photo, worked out from the lines (confirm or
// edit before checking), not found (type it), or typed.
function ProblemBlock({ mode }: { mode: CheckMode }) {
  const { problem, setProblem, read, confirmQuestion, tab, checking } = mode;
  const [editing, setEditing] = useState(false); // keyed by the photo, so a new one starts read-only

  const fromPhoto = !!read?.source && !read.questionEdited;
  const editable = !read || !read.source || editing || tab === 'type';
  const askConfirm = read?.source === 'inferred' && !read.confirmed;

  return (
    <section aria-label="Problem">
      <div className="flex min-h-[44px] items-center justify-between gap-3">
        <h2 className={LABEL}>
          {editable ? <label htmlFor="check-problem">Problem</label> : 'Problem'}
          {fromPhoto && read?.source === 'written' && <span className="ml-2 text-[13px] font-normal normal-case tracking-normal">{PHOTO.foundInPhoto}</span>}
        </h2>
        <div className="flex items-center gap-2">
          {read?.source === 'inferred' && read.confirmed && !read.questionEdited && (
            <span className="inline-flex min-h-[44px] items-center text-[13px] text-zinc-400">{PHOTO.confirmed}</span>
          )}
          {askConfirm && <button type="button" onClick={confirmQuestion} disabled={checking} className={SECONDARY_BUTTON}>{PHOTO.confirm}</button>}
          {read?.source && !editable && <button type="button" onClick={() => setEditing(true)} disabled={checking} className={LINK_BUTTON}>{PHOTO.edit}</button>}
        </div>
      </div>
      {read && !read.source && <p className="mb-2 text-[14px] leading-6 text-zinc-200">{PHOTO.notFound}</p>}
      {editable ? (
        <textarea id="check-problem" rows={1} value={problem} onChange={(e) => setProblem(e.target.value)} disabled={checking} autoFocus={editing || (!!read && !read.source)}
          placeholder={read ? '' : 'Differentiate x^2 ln(x)'}
          className="field-sizing-content max-h-[30vh] w-full resize-none bg-transparent text-[20px] leading-[1.5] text-zinc-50 outline-none placeholder:text-zinc-700 disabled:opacity-50 sm:text-[24px]" />
      ) : (
        <p id="check-problem" className="text-[20px] leading-[1.5] text-zinc-50 [overflow-wrap:anywhere] sm:text-[24px]">{problem}</p>
      )}
      {askConfirm && <p className="mt-2 text-[14px] leading-6 text-zinc-400">{PHOTO.workedOut}</p>}
    </section>
  );
}
