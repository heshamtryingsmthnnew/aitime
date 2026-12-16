import { InlineTex, RichText } from './Math';
import TypedToggle from './TypedToggle';
import { LABEL, MATH_ROW, MONO } from './styles';
import { LOCKED, evidenceText, finalAnswer, problemMeta, rowsOf, workingSummary, type CheckData, type Pill, type Row } from './model';

// The result of one check, on the check surface and on a shared page alike.
// No hooks and no browser APIs here: the shared page renders it on the server.

const PILL = {
  emerald: ['border-emerald-500/30 bg-emerald-500/10 text-emerald-300', 'bg-emerald-400'],
  amber: ['border-amber-500/30 bg-amber-500/10 text-amber-300', 'bg-amber-400'],
  zinc: ['border-white/10 bg-white/[0.04] text-zinc-400', 'bg-zinc-500'],
} as const;

function StatePill({ pill }: { pill: Pill }) {
  const [box, dot] = PILL[pill.tone];
  return (
    <span className={`inline-flex items-center gap-[7px] whitespace-nowrap rounded-full border px-[11px] py-1 text-[11px] font-medium uppercase tracking-[0.08em] ${box}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {pill.label}
    </span>
  );
}

function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-emerald-300">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function LineChip({ row }: { row: Row }) {
  if (row.state === 'breaks') return <StatePill pill={{ tone: 'amber', label: LOCKED.breaksHere }} />;
  const base = 'inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]';
  if (row.state === 'unverified') {
    return (
      <span className={`${base} text-zinc-400`}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-zinc-500" />
        {LOCKED.couldntVerify}
      </span>
    );
  }
  const carries = row.state === 'follows' && !!row.note;
  return (
    <span className={`${base} ${carries ? 'text-zinc-400' : 'text-emerald-300'}`}>
      <Tick />
      {row.state === 'follows' ? LOCKED.follows(row.follows!) : LOCKED.checked}
    </span>
  );
}

function WorkingRow({ row }: { row: Row }) {
  const broken = row.state === 'breaks';
  return (
    <div data-line={row.line} data-state={row.state} className={broken ? 'm-1.5 rounded-[14px] pb-2.5 sm:pb-4 bg-amber-500/[0.035] ring-1 ring-inset ring-amber-500/30' : 'border-t border-white/[0.06]'}>
      <div className={`flex items-start gap-3 sm:gap-4 ${broken ? 'px-2.5 py-3.5 sm:px-4' : 'px-4 py-3.5 sm:px-[22px] sm:py-4'}`}>
        <span className={`${MONO} w-[18px] shrink-0 pt-[5px] text-[12px] text-[#8b8b94]`}>{row.line}</span>
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4">
          <div className="flex min-w-0 flex-col gap-2">
            {row.texts.map((t, i) => (
              <div key={i}>
                {t.latex && (
                  <div className={`${MATH_ROW} text-[16px] text-zinc-50 group-data-[typed=true]/typed:hidden sm:text-[17px]`}>
                    <InlineTex tex={t.latex} />
                  </div>
                )}
                <div className={`${MONO} whitespace-pre-wrap py-1 text-[13.5px] leading-6 text-zinc-200 [overflow-wrap:anywhere] ${t.latex ? 'hidden group-data-[typed=true]/typed:block' : ''}`}>{t.typed}</div>
              </div>
            ))}
          </div>
          <div className="sm:pt-1"><LineChip row={row} /></div>
          {row.note && <p className="text-[13px] leading-[1.7] text-[#8b8b94]">{row.note}</p>}
        </div>
      </div>
      {row.cards.map((card, i) => (
        <div key={i} className="mx-2.5 mb-2.5 overflow-hidden rounded-[14px] border border-white/[0.08] bg-zinc-950/40 last:mb-0 sm:mx-4">
          {card.should && (
            <div className="px-4 py-3.5 sm:px-[18px] sm:py-4">
              <h3 className={LABEL}>{LOCKED.whatItShouldBe}</h3>
              <p className={`${MATH_ROW} mt-1.5 text-[15px] leading-[1.9] text-zinc-200`}><RichText parts={card.should} /></p>
            </div>
          )}
          {card.why && (
            <div className="border-t border-white/[0.06] px-4 py-3.5 first:border-t-0 sm:px-[18px] sm:py-4">
              <h3 className={LABEL}>{LOCKED.whyItDiffers}</h3>
              <p className="mt-2 text-[15px] leading-[1.9] text-zinc-200">{card.why}</p>
            </div>
          )}
          {card.evidence && (
            <div className="border-t border-white/[0.06] px-4 py-3.5 first:border-t-0 sm:px-[18px] sm:py-4">
              <h3 className={LABEL}>{LOCKED.evidence}</h3>
              <p className={`${MONO} mt-2 text-[12.5px] leading-[1.8] text-zinc-400 [overflow-wrap:anywhere]`}>{card.evidence}</p>
            </div>
          )}
          <div className={`${MONO} flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-white/[0.06] px-4 py-3 text-[11.5px] text-[#8b8b94] sm:px-[18px]`}>
            <span>{LOCKED.judges}</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">as typed: {card.typed}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CheckResult({ check }: { check: CheckData }) {
  const rows = rowsOf(check);
  const working = workingSummary(rows);
  const final = finalAnswer(check);
  const finalEvidence = evidenceText(check.final.evidence);
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section aria-label="Verdict" className="flex flex-wrap gap-x-10 gap-y-5 rounded-[18px] border border-white/[0.08] bg-white/[0.04] p-4 sm:rounded-[24px] sm:px-6 sm:py-5">
        {[{ label: 'Final answer', pill: final.pill, text: final.explanation.length ? <RichText parts={final.explanation} /> : null }, { label: 'Working', pill: working.pill, text: working.sentence }].map((v) => (
          <div key={v.label} className="flex min-w-0 flex-[1_1_230px] flex-col gap-2.5">
            <h2 className={LABEL}>{v.label}</h2>
            <div><StatePill pill={v.pill} /></div>
            {v.text && <p className={`${MATH_ROW} text-[14px] leading-[1.8] text-zinc-300`}>{v.text}</p>}
          </div>
        ))}
      </section>

      <TypedToggle>
        {rows.map((r) => <WorkingRow key={r.line} row={r} />)}
        <div className="flex flex-col gap-2.5 border-t border-white/[0.08] bg-white/[0.025] px-4 py-4 sm:px-[22px] sm:py-[18px]">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className={LABEL}>Final answer</h2>
            <StatePill pill={final.pill} />
          </div>
          {!check.final.open && (
            <div className={`${MATH_ROW} text-[18px] text-zinc-50 sm:text-[20px]`}>
              {check.final.latex ? <InlineTex tex={check.final.latex} /> : check.final.as_transcribed}
            </div>
          )}
          {finalEvidence && <p className={`${MONO} text-[12.5px] leading-[1.8] text-zinc-400 [overflow-wrap:anywhere]`}>{finalEvidence}</p>}
          {/* A proof is judged by its working, so "not against your working" would be untrue. */}
          {(check.final.open || check.final.proof_breaks) ? <p className="text-[12.5px] text-[#8b8b94]"><RichText parts={final.explanation} /></p>
            : check.problem.kind !== 'identity' && <p className="text-[12.5px] text-[#8b8b94]">{LOCKED.againstProblem}</p>}
        </div>
      </TypedToggle>
    </div>
  );
}

// The problem as transcribed: if it was misread, this is where it shows. One
// that can't be printed as math is shown as the model wrote it.
export function ProblemMath({ check }: { check: CheckData }) {
  const { latex, definition, text } = check.problem;
  if (!latex) return <span className={`${MONO} text-[0.8em] [overflow-wrap:anywhere]`}>{text}</span>;
  return (
    <>
      <InlineTex tex={latex} />
      {definition && <span className="ml-6"><InlineTex tex={definition} /></span>}
    </>
  );
}

export function ProblemMeta({ check }: { check: CheckData }) {
  return <p className={`${MONO} text-[12px] text-[#8b8b94]`}>{problemMeta(check)}</p>;
}
