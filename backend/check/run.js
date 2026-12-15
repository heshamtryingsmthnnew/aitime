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

const CHECKABLE_KINDS = ['derivative', 'antiderivative', 'definite_integral', 'implicit_derivative'];
const CHECKER_TIMEOUT_MS = 20 * 1000;
const FINAL_VERDICTS = { verified: 'correct', mismatch: 'incorrect', unverifiable: 'couldnt_verify' };

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const PORT_FILES = ['claims.js', 'claims_v2.js', 'segment_v2.js'];
const PORT_HASHES = Object.fromEntries(PORT_FILES.map((f) => [f, sha256(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'))]));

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

function runChecker(parsed, lineOfStep, timeoutMs = CHECKER_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'worker.js'), {
      workerData: { parsed, lineOfStep },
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

// ── One check ───────────────────────────────────────────────────────────────

// Resolves to one of:
//   { status: 'completed', record, stats }
//   { status: 'unsupported', stats }           problem kind the checker doesn't cover
//   { status: 'failed', reason, error, stats } no verdicts, ever
async function runCheck({ problem, working, buildVersion, segment, checkerTimeoutMs }) {
  // Loaded on first use: the SDK client reads its key when the file loads.
  const transcriber = require('./segment_v2');
  const started = Date.now();
  const lines = typedLines(working);
  const stats = { line_count: lines.length, stop_reason: null, model_ms: null, latency_ms: null };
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
  if (!CHECKABLE_KINDS.includes(kind)) return done({ status: 'unsupported' });
  if (!parsed.steps.length) return fail('no_lines_read');

  const aligned = alignSteps(parsed.steps, lines);
  const indexOf = (i) => (Number.isInteger(parsed.steps[i]?.index) ? parsed.steps[i].index : i + 1); // as checkWork numbers them
  const lineOfStep = Object.fromEntries(aligned.map((line, i) => [indexOf(i), line]));

  let checked;
  try {
    checked = await runChecker(parsed, lineOfStep, checkerTimeoutMs);
  } catch (e) {
    return fail(e.reason || 'checker_error', e.message);
  }

  const { output, display } = checked;
  const breaks = output.steps.flatMap((s, i) => (s.verdict === 'mismatch' ? [aligned[i] ?? Math.min(s.index, lines.length)] : []));
  const count = (v) => output.steps.filter((s) => s.verdict === v).length;
  // Typed lines the transcription left out: shown to the student, never judged.
  const unread = lines.map((text, i) => ({ line: i + 1, text })).filter((u) => !aligned.includes(u.line));
  Object.assign(stats, {
    step_count: output.steps.length,
    unread_line_count: unread.length,
    verdicts: { verified: count('verified'), mismatch: count('mismatch'), unverifiable: count('unverifiable'), none: count('none') },
    final_verdict: FINAL_VERDICTS[output.final.verdict],
  });

  return done({
    status: 'completed',
    record: {
      problem_text: problem,
      working_text: working,
      problem_kind: kind,
      transcription: parsed,
      checker: { output, display, lines: { typed: lines.length, of_step: aligned, unread } },
      final_verdict: FINAL_VERDICTS[output.final.verdict],
      first_break_line: breaks.length ? Math.min(...breaks) : null,
      port_hashes: PORT_HASHES,
      prompt_sha256: sha256(transcriber.SYSTEM_PROMPT),
      model: call.model || transcriber.MODEL,
      build_version: buildVersion || '',
    },
  });
}

// ── Stored row -> what a page needs to draw it ──────────────────────────────
// Pure reshaping: never runs math.js or the model. Safe for anyone to see. The
// caller adds the owner-only fields (id, created_at) on owner routes.
function renderCheck(row) {
  const { output, display, lines } = row.checker;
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
      basis: s.claim ? s.claim.basis ?? s.claim.setup ?? null : null,
      verdict: s.verdict,
      expectation: display.steps[i].expectation,
      shape: display.steps[i].shape,
      evidence: display.steps[i].evidence,
    })),
    final: {
      verdict: row.final_verdict,
      as_transcribed: output.final.result,
      latex: display.final.latex,
      expectation: display.final.expectation,
      evidence: display.final.evidence,
    },
    first_break_line: row.first_break_line,
  };
}

module.exports = { runCheck, renderCheck, alignSteps, typedLines, normalizeText, runChecker, CHECKABLE_KINDS, PORT_HASHES, PORT_FILES };
