// Check mode — what a check result says, as data. No React, no math: the server
// decides every verdict, and this file only maps them to the words on the page.
// scripts/verify/checkUi.test.js runs this file directly.

// ── What the API returns (backend/check/run.js renderCheck) ─────────────────

export type Verdict = 'verified' | 'mismatch' | 'unverifiable' | 'none';
export type FinalVerdict = 'correct' | 'incorrect' | 'couldnt_verify';

type Tex = { latex: string; exact: boolean };
type Expectation = {
  claim?: string;
  template: 'derivative_of' | 'differentiating_line' | 'antiderivative' | null;
  basis_line?: number | null;
  integrand_from?: 'problem' | 'line' | 'derivative_of_line' | 'this_line';
  f?: string | null;
  got?: Tex | string | null;
  expected?: Tex | null;
  shown?: string | null;
};
type Evidence = {
  disagree: number;
  valid: number;
  single: boolean;
  point: { name: string; value: string }[];
  yours: string;
  expected: string;
};
export type CheckStep = {
  index: number;
  line: number | null;
  as_typed: string;
  latex: string | null;
  claim: string | null;
  basis: number | string | null;
  verdict: Verdict;
  expectation: Expectation | null;
  shape: { shape: string; constant: number | null } | null;
  evidence: Evidence | null;
};
export type CheckData = {
  problem: { kind: string; order: number; latex: string | null; definition: string | null; text: string | null };
  lines: { typed: number; unread: { line: number; text: string }[] };
  steps: CheckStep[];
  final: {
    verdict: FinalVerdict;
    // The working stops before a final answer, so there is none to mark.
    open?: { reason: 'no_answer' | 'integral_left' | 'not_solved' | 'lower_order' | 'unfinished'; line: number | null } | null;
    // A proof with a wrong line in it (precalculus identities).
    proof_breaks?: boolean;
    as_transcribed: string | null;
    latex: string | null;
    expectation: Expectation | null;
    evidence: Evidence | null;
  };
  first_break_line: number | null;
};

// ── Text with math in it ────────────────────────────────────────────────────

export type Part = string | { tex: string };
const join = (n: number[]) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);

// LOCKED copy (founder, BRIEF_check_mode.md §7 and the STOP 1 review), word for
// word, curly apostrophes. Any change goes back to the founder first.
export const LOCKED = {
  correct: 'Correct',
  incorrect: 'Incorrect',
  couldntVerify: 'Couldn’t verify',
  againstProblem: 'Checked against the original problem, not against your working.',
  checked: 'Checked',
  breaksHere: 'Breaks here',
  follows: (n: number) => `Follows from line ${n}`,
  carries: (n: number) => `Follows validly from line ${n}, so it carries line ${n}’s error.`,
  statement: 'This line is a statement about the function, not an expression Ergo can compare. It wasn’t judged right or wrong.',
  noReference: 'Ergo couldn’t build what this line should be compared with. It wasn’t judged right or wrong.',
  breaksAt: (n: number) => `Breaks at line ${n}`,
  noErrors: (n: number, m: number) => `No errors in ${n} of ${m} checked lines`,
  someChecked: (n: number, m: number) => `${n} of ${m} lines checked`,
  whatItShouldBe: 'What this line should be',
  whyItDiffers: 'Why it differs',
  evidence: 'Evidence',
  signFlipped: 'Sign flipped.',
  factorOf2: 'Off by a factor of 2.',
  negativeOfIt: 'Your line is exactly the negative of it.',
  twiceIt: 'Your line is twice it.',
  halfOfIt: 'Your line is half of it.',
  judges: 'AI transcribes · math.js judges',
  deterministic: 'Every verdict comes from deterministic math, not from an AI.',
  notListed: 'Not listed in search engines.',
  cta: 'Check your own working →',
  checking: 'Checking…',
  another: 'Check another',
  hint: 'Just checking an answer? Put it on one line.',
  failed: 'This check didn’t finish, so there’s no verdict. Try again.',
} as const;

// Not in the brief's locked set; proposed, then approved by the founder at
// STOP 2 (2026-12-15). Any change goes back to the founder first.
export const PROPOSED = {
  skippedLine: 'Ergo didn’t read this line, so it wasn’t judged right or wrong.',
  finalUnverified: 'Ergo couldn’t compare this answer with the problem. It wasn’t judged right or wrong.',
  oneLineChecked: 'This line was checked against the problem.',
} as const;

// Working that stops before a final answer. One message for every case, so it
// holds for any topic (founder, 2026-12-15).
export const OPEN = {
  pill: 'No final answer yet',
  text: 'Your working stops before a final answer, so there’s nothing to mark yet.',
} as const;

// Approved by the founder 2026-12-16.
export const PROOF_BREAKS = 'This doesn’t prove it yet, because a line above doesn’t hold.';

// ── Lines ───────────────────────────────────────────────────────────────────

export type Card = { should: Part[] | null; why: string | null; evidence: string | null; typed: string };
export type Row = {
  line: number;
  texts: { latex: string | null; typed: string }[];
  state: 'checked' | 'follows' | 'breaks' | 'unverified';
  follows: number | null;
  note: string | null;
  cards: Card[];
};

const texOf = (t: Tex | string | null | undefined): Part | null =>
  t ? { tex: typeof t === 'string' ? t : t.latex } : null;

// "What this line should be", or null when there is nothing honest to show.
function shouldBe(e: Expectation | null): Part[] | null {
  if (!e) return null;
  const f = texOf(e.f), got = texOf(e.got), expected = texOf(e.expected);
  if (e.template === 'derivative_of' && f && expected) return ['The derivative of ', f, ' is ', expected, '.'];
  if (e.template === 'differentiating_line' && f && expected) return [`Differentiating line ${e.basis_line}, `, f, ', gives ', expected, '.'];
  if (e.template === 'antiderivative' && got && expected) {
    return e.integrand_from === 'derivative_of_line'
      ? ['Differentiating it gives ', got, `, but line ${e.basis_line} differentiates to `, expected, '.']
      : ['Differentiating it gives ', got, ', but the integrand is ', expected, '.'];
  }
  const shown = e.shown || e.expected?.latex;
  return shown ? ['This line should equal ', { tex: shown }, '.'] : null;
}

function whyItDiffers(shape: CheckStep['shape']): string | null {
  if (shape?.shape === 'sign_flipped') return `${LOCKED.signFlipped} ${LOCKED.negativeOfIt}`;
  if (shape?.shape === 'constant_factor' && shape.constant === 2) return `${LOCKED.factorOf2} ${LOCKED.twiceIt}`;
  if (shape?.shape === 'constant_factor' && shape.constant === 0.5) return `${LOCKED.factorOf2} ${LOCKED.halfOfIt}`;
  return null;
}

// One number on each side has no sample points to count.
export function evidenceText(e: Evidence | null): string | null {
  if (!e) return null;
  const values = `yours ${e.yours} · expected ${e.expected}`;
  if (e.single) return values;
  const at = e.point.map((p) => `${p.name} = ${p.value}`).join(', ');
  return `disagrees at ${e.disagree} of ${e.valid} sample points · ${at} · ${values}`;
}

const SETUP = ['parts_setup', 'substitution_setup'];

// One row per typed line. A line the transcription split in two is one row; a
// line it skipped still gets its row.
export function rowsOf(check: CheckData): Row[] {
  const byIndex = new Map(check.steps.map((s) => [s.index, s]));
  const lineOf = (s: CheckStep) => s.line ?? Math.min(s.index, check.lines.typed); // as first_break_line numbers it
  const basisOf = (s: CheckStep) => (s.basis ? byIndex.get(Number(s.basis)) : undefined);

  // Does this step rest on an error further up? Steps only ever point back, so
  // the walk ends.
  const carries = (s: CheckStep): boolean => {
    const b = basisOf(s);
    return s.verdict === 'verified' && !!b && b.index < s.index && (b.verdict === 'mismatch' || carries(b));
  };

  const groups = new Map<number, CheckStep[]>();
  for (const s of check.steps) groups.set(lineOf(s), [...(groups.get(lineOf(s)) || []), s]);

  const rows = [...groups].map(([line, steps]): Row => {
    const row: Row = { line, texts: steps.map((s) => ({ latex: s.latex, typed: s.as_typed })), state: 'unverified', follows: null, note: null, cards: [] };
    const broken = steps.filter((s) => s.verdict === 'mismatch');
    if (broken.length) {
      row.state = 'breaks';
      row.cards = broken.map((s) => ({ should: shouldBe(s.expectation), why: whyItDiffers(s.shape), evidence: evidenceText(s.evidence), typed: s.as_typed }));
      return row;
    }
    if (steps.some((s) => s.verdict === 'unverifiable')) return { ...row, note: LOCKED.noReference };
    if (steps.every((s) => s.verdict === 'none')) return { ...row, note: LOCKED.statement };

    const fromElsewhere = steps.filter((s) => { const b = basisOf(s); return s.verdict === 'verified' && b && lineOf(b) !== line; });
    const carrier = fromElsewhere.find(carries);
    const source = carrier || fromElsewhere.find((s) => !SETUP.includes(basisOf(s)!.claim || ''));
    if (!source) return { ...row, state: 'checked' };
    const n = lineOf(basisOf(source)!);
    return { ...row, state: 'follows', follows: n, note: carrier ? LOCKED.carries(n) : null };
  });

  for (const u of check.lines.unread) {
    if (!groups.has(u.line)) rows.push({ line: u.line, texts: [{ latex: null, typed: u.text }], state: 'unverified', follows: null, note: PROPOSED.skippedLine, cards: [] });
  }
  return rows.sort((a, b) => a.line - b.line);
}

// ── Summary ─────────────────────────────────────────────────────────────────

export type Tone = 'emerald' | 'amber' | 'zinc';
export type Pill = { tone: Tone; label: string };

export function workingSummary(rows: Row[]): { pill: Pill; sentence: string } {
  const lines = (f: (r: Row) => boolean) => rows.filter(f).map((r) => r.line);
  const breaks = lines((r) => r.state === 'breaks');
  const carried = lines((r) => r.state === 'follows' && !!r.note);
  const open = lines((r) => r.state === 'unverified');
  const checked = rows.length - open.length;
  const plural = (n: number[], one: string, many: string) => (n.length === 1 ? `Line ${n[0]} ${one}` : `Lines ${join(n)} ${many}`);
  const unverified = open.length ? plural(open, 'couldn’t be verified, so it has no verdict.', 'couldn’t be verified, so they have no verdict.') : '';

  if (breaks.length) {
    const it = breaks.length === 1 ? 'it' : 'an earlier error';
    return {
      pill: { tone: 'amber', label: LOCKED.breaksAt(breaks[0]) },
      sentence: [
        breaks.length === 1 ? `1 error, at line ${breaks[0]}.` : `${breaks.length} errors, at lines ${join(breaks)}.`,
        carried.length ? plural(carried, `follows validly from ${it}, so it isn’t flagged again.`, `follow validly from ${it}, so they aren’t flagged again.`) : '',
        unverified,
      ].filter(Boolean).join(' '),
    };
  }
  if (!open.length) {
    return {
      pill: { tone: 'emerald', label: LOCKED.noErrors(checked, rows.length) },
      sentence: rows.length === 1 ? PROPOSED.oneLineChecked : `All ${rows.length} lines checked. Each one follows from the line before it.`,
    };
  }
  return {
    pill: { tone: 'zinc', label: LOCKED.someChecked(checked, rows.length) },
    sentence: [checked ? 'No errors in the lines Ergo could check.' : '', unverified].filter(Boolean).join(' '),
  };
}

const KIND_LABELS: Record<string, string> = {
  derivative: 'derivative',
  antiderivative: 'antiderivative',
  definite_integral: 'definite integral',
  implicit_derivative: 'implicit derivative',
};

export const isPrecalculus = (check: CheckData) => ['simplify', 'expand', 'factor', 'evaluate', 'identity'].includes(check.problem.kind);

export const problemMeta = (check: CheckData) => {
  const read = check.lines.typed - check.lines.unread.length;
  const subject = isPrecalculus(check) ? 'precalculus' : `calculus · ${KIND_LABELS[check.problem.kind] || check.problem.kind}`;
  return `${subject} · ${read} ${read === 1 ? 'line' : 'lines'} read`;
};

export function finalAnswer(check: CheckData): { pill: Pill; explanation: Part[] } {
  const { verdict, expectation, open, proof_breaks: proofBreaks } = check.final;
  if (open) return { pill: { tone: 'zinc', label: OPEN.pill }, explanation: [OPEN.text] };
  if (proofBreaks) return { pill: { tone: 'zinc', label: LOCKED.couldntVerify }, explanation: [PROOF_BREAKS] };
  if (verdict === 'correct' && isPrecalculus(check)) return { pill: { tone: 'emerald', label: LOCKED.correct }, explanation: [] };
  if (verdict === 'correct') {
    const integral = check.problem.kind === 'antiderivative' || check.problem.kind === 'definite_integral';
    return { pill: { tone: 'emerald', label: LOCKED.correct }, explanation: [integral ? 'It equals the value of the problem’s integral.' : 'It equals the derivative.'] };
  }
  if (verdict === 'incorrect') return { pill: { tone: 'amber', label: LOCKED.incorrect }, explanation: shouldBe(expectation) || [] };
  return { pill: { tone: 'zinc', label: LOCKED.couldntVerify }, explanation: [PROPOSED.finalUnverified] };
}

// ── Shared page ─────────────────────────────────────────────────────────────

// Approved at STOP 2. "Where this u-substitution goes wrong", without the math.
export function shareTitle(check: CheckData): string {
  const uses = (c: string) => check.steps.some((s) => s.claim === c);
  const what = uses('substitution_setup') ? 'u-substitution' : uses('parts_setup') ? 'integration by parts' : KIND_LABELS[check.problem.kind] || 'working';
  return check.first_break_line ? `Where this ${what} goes wrong` : `This ${what}, checked line by line`;
}

// ── Sidebar ─────────────────────────────────────────────────────────────────

export function checkDot(finalVerdict: FinalVerdict | null, firstBreakLine: number | null): Tone {
  if (firstBreakLine || finalVerdict === 'incorrect') return 'amber';
  return finalVerdict === 'correct' ? 'emerald' : 'zinc';
}

// ── Input limits ────────────────────────────────────────────────────────────
// Shown next to the fields. The server enforces its own copy (backend/check/
// routes.js); checkUi.test.js fails if the two ever differ.

export const LIMITS = { problemChars: 2000, workingChars: 4000, workingLines: 60 } as const;
export const countLines = (text: string) => text.split(/\r\n|\r|\n/).filter((l) => l.trim()).length;

// ── Photo input (v5.5.0) ────────────────────────────────────────────────────
// NOT yet approved. Most of these are the words on the mockup the founder locked
// the directions from (STRATEGIC_DECISIONS.md, "Check input, photos and
// unfinished work"), which says new wording still needs the founder's word,
// string by string. The ones marked "new" are not on the mockup at all.
export const PHOTO = {
  photoTab: 'Photo',
  typeTab: 'Type',
  addPhoto: 'Add a photo of your working.',
  howItWorks: 'Ergo reads the question and every line from it. You see what it read before anything is checked.',
  choose: 'Choose photo',
  chooseOnPhone: 'Take or choose a photo',
  dropOrPaste: 'or drop it anywhere on this page, or paste it',
  reading: 'Reading your photo…', // new
  foundInPhoto: 'found in your photo',
  edit: 'Edit',
  confirm: 'Confirm',
  confirmed: 'Confirmed by you',
  workedOut: 'The question isn’t written in your photo. Ergo worked this out from your lines. Is it right?',
  notFound: 'Ergo couldn’t find the question in your photo. Type it here.',
  replace: 'Replace photo',
  matchPhoto: 'Make sure each line matches your photo. Click a line to fix it.',
  confirmFirst: 'Confirm the question first.',
  typeFirst: 'Type the question first.',
  fixUnclear: 'Fix the lines marked [?] first. Ergo couldn’t make them out.', // new
  moreOnPage: 'This photo has working for more than one problem. Ergo read the first one.', // new
  viewPhoto: 'View photo',
  hidePhoto: 'Hide photo', // new
  photoAlt: 'Your photo of your working', // new, screen readers only
  notAnImage: 'Ergo reads photos saved as JPEG, PNG, WebP or GIF.', // same as the server's
  failed: 'Ergo couldn’t read this photo. Try again, or type it instead.', // same as the server's
} as const;

export const UNCLEAR = '[?]';
export const hasUnclear = (line: string) => line.includes(UNCLEAR);
