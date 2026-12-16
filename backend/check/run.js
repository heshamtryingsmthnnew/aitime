// Check mode — the production wrapper around the frozen v2 prompt and checker
// (BRIEF_check_mode.md §3). segment() and checkWork() run unchanged; everything
// here is outside them: refusing cut-off transcriptions, refusing problem kinds
// the checker doesn't cover, matching steps to typed lines, and building the
// record to store.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { math } = require('./claims_v2');
const { route } = require('./route');
const { KINDS: PRECALC_KINDS } = require('./precalc/checker');

const CHECKABLE_KINDS = ['derivative', 'antiderivative', 'definite_integral', 'implicit_derivative'];
const CHECKER_TIMEOUT_MS = 20 * 1000;
const FINAL_VERDICTS = { verified: 'correct', mismatch: 'incorrect', unverifiable: 'couldnt_verify' };

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hashFiles = (files) => Object.fromEntries(files.map((f) => [f, sha256(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'))]));
const PORT_FILES = ['claims.js', 'claims_v2.js', 'segment_v2.js'];
const PORT_HASHES = hashFiles(PORT_FILES);

// Transcribers load on first use: the SDK client reads its key when the file loads.
const SUBJECTS = {
  calculus: { kinds: CHECKABLE_KINDS, transcriber: () => require('./segment_v2'), hashes: PORT_HASHES },
  precalculus: { kinds: PRECALC_KINDS, transcriber: () => require('./precalc/segment'), hashes: hashFiles(['precalc/checker.js', 'precalc/segment.js']) },
};

const normalizeText = (s) => String(s).replace(/\r\n?/g, '\n');
const typedLines = (working) => normalizeText(working).split('\n').map((l) => l.trim()).filter(Boolean);

// ── Steps -> typed lines ────────────────────────────────────────────────────
// The model may split one typed line into two steps with the same text, so a
// step's index isn't always its line number. Returns a 1-based line per step,
// or null when a step's text matches no line.
function alignSteps(steps, lines) {
  const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
  const typed = lines.map(norm);
  const texts = steps.map((s) => norm(s && s.verbatim));
  const seen = new Map();
  let last = 0;
  return texts.map((v) => {
    if (!v) return null;
    const exact = typed.flatMap((l, i) => (l === v ? [i + 1] : []));
    let line = null;
    if (exact.length) {
      // k-th of m steps with this text -> matching one of the n lines with it.
      const k = seen.get(v) || 0;
      seen.set(v, k + 1);
      const m = texts.filter((t) => t === v).length;
      line = exact[Math.min(exact.length - 1, Math.floor((k * exact.length) / m))];
    } else {
      let best = 0;
      const consider = (from) => typed.forEach((l, i) => {
        if (i + 1 < from) return;
        const overlap = v.includes(l) ? l.length : l.includes(v) ? v.length : 0;
        if (overlap > best) { best = overlap; line = i + 1; }
      });
      consider(Math.max(1, last));
      if (line === null) consider(1);
    }
    if (line !== null) last = line;
    return line;
  });
}

// ── Checker, off the main thread ────────────────────────────────────────────

function runChecker(parsed, lineOfStep, timeoutMs = CHECKER_TIMEOUT_MS, more = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'worker.js'), {
      workerData: { parsed, lineOfStep, ...more },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      fn(value);
    };
    const timer = setTimeout(() => settle(reject, Object.assign(new Error('checker ran past its time limit'), { reason: 'checker_timeout' })), timeoutMs);
    worker.on('message', (m) => settle(resolve, JSON.parse(m)));
    worker.on('error', (e) => settle(reject, Object.assign(e, { reason: 'checker_error' })));
    worker.on('exit', (code) => settle(reject, Object.assign(new Error(`checker stopped (exit ${code})`), { reason: 'checker_error' })));
  });
}

// ── Lines the claim format can't hold ───────────────────────────────────────
// A claim lists the integrals still left as a sum of number × integral. A
// product of two integrals, an integral inside another, or x·∫ has no place in
// it, so the transcriber writes a different expression down, and the checker
// would then judge something the student didn't write. Such a claim is withheld:
// its line, and any line compared with it, can't be verified.
const INTEGRAL_SIGN = /∫|\\int(?![a-z])|\bint(?:egral)?\b/i;

function multipliesIntegrals(text) {
  const plain = String(text ?? '').replace(/\\(?:cdot|times)(?![a-z])/g, '*');
  return plain.split('=').some((side) => {
    const parts = side.split(new RegExp(INTEGRAL_SIGN.source, 'gi'));
    // What joins two integrals: everything after the first one's dx.
    return parts.slice(1, -1).some((p) => !/[+\-−–,;]/.test(p.replace(/^[\s\S]*d\s*[a-z]/i, '')));
  });
}

const CONSTANT = /^(?:pi|e)$/;
function variesWithX(coef) {
  try {
    return math.parse(String(coef ?? '1')).filter((n, path) => n.isSymbolNode && path !== 'fn' && !CONSTANT.test(n.name)).length > 0;
  } catch { return false; } // the checker refuses it by itself
}

function withholdMisread(parsed) {
  const misread = (s) => s && s.claim && !['none', 'parts_setup', 'substitution_setup'].includes(s.claim.type)
    && (multipliesIntegrals(s.verbatim) || (Array.isArray(s.claim.remaining) && s.claim.remaining.some((r) => variesWithX(r && r.coef))));
  return { ...parsed, steps: parsed.steps.map((s) => (misread(s) ? { ...s, claim: { type: 'unreadable', basis: s.claim.basis ?? null } } : s)) };
}

// ── Has the student given a final answer? ───────────────────────────────────
// The transcriber always fills in a final answer, even for working that stops
// half way, and sometimes finishes the problem itself. Neither "incorrect" nor
// "correct" belongs on an answer the student never gave, so this reads what
// their own lines are and says when there is nothing to mark. It can only take
// a final verdict away, never add one.
// -> null, or { reason, line } with the line the working stopped at.

function openEnding(parsed, { steps, final }, lineOf) {
  const at = steps.map((s, i) => ({ claim: s.claim || {}, verdict: s.verdict, text: String(s.verbatim ?? ''), line: lineOf[i] ?? null })).filter((s) => s.claim.type && s.claim.type !== 'none');
  const last = at[at.length - 1];
  if (!last) return { reason: 'no_answer', line: null };
  const open = (reason) => ({ reason, line: last.line });
  const { kind, order } = parsed.problem;

  if (kind === 'antiderivative' || kind === 'definite_integral') {
    if (last.claim.type === 'parts_setup' || last.claim.type === 'substitution_setup') return open('integral_left');
    return INTEGRAL_SIGN.test(last.text.split('=').pop()) ? open('integral_left') : null;
  }
  if (kind === 'implicit_derivative') {
    const solved = last.claim.type !== 'equation' || [last.claim.lhs, last.claim.rhs].some((side) => String(side).trim() === 'yp');
    return solved ? null : open('not_solved');
  }
  const reached = Math.max(0, ...at.filter((s) => s.claim.type === 'derivative').map((s) => Number(s.claim.order) || 1));
  if (reached > 0 && reached < (Number(order) || 1)) return open('lower_order');
  // Only the problem's own function written out again. If that also answers the
  // problem (e^x), it is an answer.
  return final.verdict !== 'verified' && at.every((s) => s.claim.type === 'rewrite' && s.verdict === 'verified') ? open('no_answer') : null;
}

// ── One check, read as one subject ──────────────────────────────────────────

// Resolves to one of:
//   { status: 'completed', record, stats }
//   { status: 'unsupported', stats }           problem kind the checker doesn't cover
//   { status: 'failed', reason, error, stats } no verdicts, ever
async function runAs(subject, { problem, working, buildVersion, segment, checkerTimeoutMs }) {
  const { kinds, hashes, transcriber: load } = SUBJECTS[subject];
  const transcriber = load();
  const started = Date.now();
  const lines = typedLines(working);
  const stats = { subject, line_count: lines.length, stop_reason: null, model_ms: null, latency_ms: null };
  const done = (result) => { stats.latency_ms = Date.now() - started; return { ...result, stats }; };
  const fail = (reason, error) => done({ status: 'failed', reason, error: error || null });

  let call;
  try {
    call = await (segment || transcriber.segment)(normalizeText(problem).trim(), lines.join('\n'));
  } catch (e) {
    return fail('model_error', e.message);
  }
  stats.model_ms = Date.now() - started;
  stats.stop_reason = call.stop_reason || null;

  // Never judge a partial transcription, even one that happens to parse.
  if (call.stop_reason === 'max_tokens') return fail('truncated');
  const parsed = call.parsed;
  if (call.parseError || !parsed || typeof parsed !== 'object' || !Array.isArray(parsed.steps)) return fail('unreadable_transcription', call.parseError);
  const kind = parsed.problem && parsed.problem.kind;
  stats.problem_kind = kind || null;
  if (!kinds.includes(kind)) return done({ status: 'unsupported' });
  if (!parsed.steps.length) return fail('no_lines_read');

  const aligned = alignSteps(parsed.steps, lines);
  const indexOf = (i) => (Number.isInteger(parsed.steps[i]?.index) ? parsed.steps[i].index : i + 1); // as checkWork numbers them
  const lineOfStep = Object.fromEntries(aligned.map((line, i) => [indexOf(i), line]));

  let checked;
  try {
    checked = await runChecker(subject === 'calculus' ? withholdMisread(parsed) : parsed, lineOfStep, checkerTimeoutMs, { subject, problem });
  } catch (e) {
    return fail(e.reason || 'checker_error', e.message);
  }

  const { output, display } = checked;
  const breaks = output.steps.flatMap((s, i) => (s.verdict === 'mismatch' ? [aligned[i] ?? Math.min(s.index, lines.length)] : []));
  const open = subject === 'calculus' ? openEnding(parsed, output, aligned)
    : output.final.rule === 'unfinished' ? { reason: 'unfinished', line: aligned[aligned.length - 1] ?? null } : null;
  const finalVerdict = open ? 'couldnt_verify' : FINAL_VERDICTS[output.final.verdict];
  const count = (v) => output.steps.filter((s) => s.verdict === v).length;
  // Typed lines the transcription left out: shown to the student, never judged.
  const unread = lines.map((text, i) => ({ line: i + 1, text })).filter((u) => !aligned.includes(u.line));
  Object.assign(stats, {
    step_count: output.steps.length,
    unread_line_count: unread.length,
    verdicts: { verified: count('verified'), mismatch: count('mismatch'), unverifiable: count('unverifiable'), none: count('none') },
    final_verdict: finalVerdict,
    open_ending: open ? open.reason : null,
  });

  return done({
    status: 'completed',
    record: {
      problem_text: problem,
      working_text: working,
      problem_kind: kind,
      transcription: parsed,
      checker: { output, display, open, lines: { typed: lines.length, of_step: aligned, unread } },
      final_verdict: finalVerdict,
      first_break_line: breaks.length ? Math.min(...breaks) : null,
      port_hashes: hashes,
      prompt_sha256: sha256(transcriber.SYSTEM_PROMPT),
      model: call.model || transcriber.MODEL,
      build_version: buildVersion || '',
    },
  });
}

// ── One check ───────────────────────────────────────────────────────────────
// Same results as runAs. segment and segmentPrecalc replace the model in tests;
// with segment alone, only the calculus reading runs.
async function runCheck({ segment, segmentPrecalc, ...args }) {
  const stubs = { calculus: segment, precalculus: segmentPrecalc };
  const stubbed = segment || segmentPrecalc;
  const { subjects, unsure } = route(args.problem, args.working);
  const usable = stubbed ? (['precalculus', 'calculus'].filter((s) => stubs[s] && (subjects.includes(s) || !segmentPrecalc))) : subjects;
  const started = Date.now();
  let modelMs = 0;
  const read = async (subject) => {
    const r = await runAs(subject, { ...args, segment: stubs[subject] });
    modelMs += r.stats.model_ms || 0;
    return r;
  };

  let result;
  for (const subject of usable) {
    result = await read(subject);
    if (result.status !== 'unsupported') break;
  }
  // "x^2 sin x" with no instruction, then 2x sin x + x^2 cos x: wrong as
  // simplifying, right as differentiating. Don't flag what may be the wrong question.
  if (unsure && usable.includes('calculus') && result.stats.subject === 'precalculus' && result.status === 'completed'
    && (result.record.first_break_line || result.record.final_verdict === 'incorrect')) {
    const second = await read('calculus');
    if (second.status === 'completed' && second.record.final_verdict === 'correct' && !second.record.first_break_line) result = second;
  }
  Object.assign(result.stats, { model_ms: modelMs, latency_ms: Date.now() - started });
  return result;
}

// ── Stored row -> what a page needs to draw it ──────────────────────────────
// Pure reshaping: never runs math.js or the model. Safe for anyone to see. The
// caller adds the owner-only fields (id, created_at) on owner routes.
function renderCheck(row) {
  const { output, display, lines } = row.checker;
  const open = row.checker.open || null; // absent on checks stored before v5.3.2
  return {
    problem: display.problem,
    lines: { typed: lines.typed, unread: lines.unread },
    steps: output.steps.map((s, i) => ({
      index: s.index,
      line: lines.of_step[i] ?? null,
      as_typed: s.verbatim,
      latex: display.steps[i].latex,
      claim: s.claim ? s.claim.type : null,
      // The step this one is checked against; 0 is the problem itself.
      // A line built on the student's own wrong fact answers to that fact.
      basis: s.follows ? s.follows[0] : s.claim ? s.claim.basis ?? s.claim.setup ?? null : null,
      verdict: s.verdict,
      expectation: display.steps[i].expectation,
      shape: display.steps[i].shape,
      evidence: display.steps[i].evidence,
    })),
    final: {
      verdict: row.final_verdict,
      open,
      proof_breaks: output.final.rule === 'proof_breaks',
      as_transcribed: open ? null : output.final.result,
      latex: open ? null : display.final.latex,
      expectation: open ? null : display.final.expectation,
      evidence: open ? null : display.final.evidence,
    },
    first_break_line: row.first_break_line,
  };
}

module.exports = { runCheck, runAs, renderCheck, alignSteps, typedLines, normalizeText, runChecker, openEnding, withholdMisread, multipliesIntegrals, CHECKABLE_KINDS, PORT_HASHES, PORT_FILES };
