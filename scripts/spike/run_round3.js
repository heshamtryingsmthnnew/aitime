// Check spike v2 — Phase B (blind) runner (BRIEF_check_spike_round3.md §5, §8, §9).
//
//   SOLUTION_MODEL=<model> node scripts/spike/run_round3.js scripts/spike/fixtures_round3.json
//       [--expect-hashes <results json>]   frozen-hash source (default: results_v2_refreeze.json,
//                                          its frozen_sha256.start — the model-forced re-freeze
//                                          of 2026-12-12, Sonnet 5.5; the Phase A freeze of
//                                          segment_v2.js was retired with Sonnet 4.5)
//       [--out <name>]                     output stem (default: round3 -> REPORT_round3.md,
//                                          results_round3.json)
//
// One counted execution: refuses to start if the output files already exist, if the v2
// hashes differ from the recorded freeze, if the fixture file's shape is not recognized,
// or if the legacy self-tests fail. All three checks run before any model call.
//
// segment_v2() is called with exactly (variant.problem, variant.working.join('\n')).
// Ground truth (first_wrong_step, all_wrong_steps, error_claim, final_claim, final_expected)
// is read only by the self-tests and the scorer. The scoring functions are copied verbatim
// from run_v2.js (Phase A) so Phase B grades by the same rules; run_v2.js is not modified.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');

const FROZEN_V2 = ['segment_v2.js', 'claims_v2.js'];
const VARIANTS = ['plain', 'latex', 'words'];
const CONCURRENCY = 5;
const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.isAbsolute(f) ? f : path.join(__dirname, f))).digest('hex');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Per-MTok USD prices for the cost line (from the published price list, 2026-11-03).
// A model not listed here gets token counts only.
const PRICES = {
  'claude-sonnet-5-5': { input: 2.0, output: 10.0, cache_read: 0.1 },
  'claude-sonnet-5': { input: 2.0, output: 10.0, cache_read: 0.2 },
  'claude-sonnet-4-6': { input: 3.0, output: 15.0, cache_read: 0.3 },
};

// ── Usage capture (harness-side; does not change what segment_v2 sends) ────
// Wraps the SDK's Messages.create so every response's usage is recorded for the cost line.
const USAGE = [];
function installUsageTap() {
  const backendRequire = createRequire(path.join(__dirname, '..', '..', 'backend', 'package.json'));
  const sdk = backendRequire('@anthropic-ai/sdk');
  const Anthropic = sdk.default || sdk.Anthropic || sdk;
  const Messages = Anthropic.Messages;
  if (!Messages || !Messages.prototype || Messages.prototype.__usageTapped) return;
  const orig = Messages.prototype.create;
  Messages.prototype.create = function (...args) {
    return orig.apply(this, args).then((r) => { if (r && r.usage) USAGE.push(r.usage); return r; });
  };
  Messages.prototype.__usageTapped = true;
}

function costOf(model, usage) {
  const tot = usage.reduce((a, u) => ({
    input: a.input + (u.input_tokens || 0),
    output: a.output + (u.output_tokens || 0),
    cache_read: a.cache_read + (u.cache_read_input_tokens || 0),
    cache_write: a.cache_write + (u.cache_creation_input_tokens || 0),
  }), { input: 0, output: 0, cache_read: 0, cache_write: 0 });
  const p = PRICES[model];
  const usd = p ? (tot.input * p.input + tot.output * p.output + tot.cache_read * p.cache_read + tot.cache_write * p.input * 1.25) / 1e6 : null;
  return { calls: usage.length, ...tot, usd };
}

// ── Fixture shape ───────────────────────────────────────────────────────────
// Accepted shapes for the three variants of a fixture (the file has not been seen;
// anything else stops the run before any model call):
//   f.variants = { plain: [lines], latex: [lines], words: [lines] }   <- round 3 layout (confirmed)
//   f.variants = { plain: {problem?, working}, latex: {...}, words: {...} }
//   f.variants = [ { variant|name|kind: 'plain', problem?, working }, ... ]
//   f.problem_plain / f.working_plain, f.problem_latex / ..., f.problem_words / ...
// A variant without its own `problem` uses f.problem. `working` must be an array of lines
// (a string is split on newlines).
function variantsOf(f) {
  const lines = (w) => (Array.isArray(w) ? w.map(String) : typeof w === 'string' ? w.split(/\r?\n/) : null);
  const out = {};
  if (f.variants && !Array.isArray(f.variants) && typeof f.variants === 'object') {
    for (const v of VARIANTS) {
      const e = f.variants[v];
      if (Array.isArray(e) || typeof e === 'string') out[v] = { problem: f.problem, working: lines(e) };
      else if (e) out[v] = { problem: e.problem ?? f.problem, working: lines(e.working) };
    }
  } else if (Array.isArray(f.variants)) {
    for (const e of f.variants) {
      const v = e.variant ?? e.name ?? e.kind;
      if (VARIANTS.includes(v)) out[v] = { problem: e.problem ?? f.problem, working: lines(e.working) };
    }
  } else {
    for (const v of VARIANTS) if (f[`working_${v}`] !== undefined) out[v] = { problem: f[`problem_${v}`] ?? f.problem, working: lines(f[`working_${v}`]) };
  }
  const problems = [];
  for (const v of VARIANTS) {
    if (!out[v]) problems.push(`missing variant '${v}'`);
    else if (typeof out[v].problem !== 'string' || !out[v].problem) problems.push(`variant '${v}': no problem text`);
    else if (!out[v].working || !out[v].working.length) problems.push(`variant '${v}': no working lines`);
  }
  return { variants: out, problems };
}

function loadFixtures(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = Array.isArray(raw) ? raw : Array.isArray(raw.fixtures) ? raw.fixtures : null;
  if (!list) throw new Error('fixture file is neither an array nor { fixtures: [...] }');
  const errors = [];
  const fixtures = list.map((f) => {
    if (!f.id || !['wrong', 'control'].includes(f.set)) errors.push(`${f.id ?? '(no id)'}: needs id and set wrong|control`);
    if (!f.final_expected) errors.push(`${f.id}: no final_expected`);
    if (f.set === 'wrong' && !Number.isInteger(f.first_wrong_step)) errors.push(`${f.id}: wrong fixture without first_wrong_step`);
    const { variants, problems } = variantsOf(f);
    for (const p of problems) errors.push(`${f.id}: ${p}`);
    const annotated = Array.isArray(f.all_wrong_steps);
    return {
      ...f,
      variants,
      all_wrong_steps: annotated ? f.all_wrong_steps : f.set === 'wrong' ? [f.first_wrong_step] : [],
      all_wrong_steps_source: annotated ? 'fixture' : f.set === 'wrong' ? 'first_wrong_step only (fixture has no all_wrong_steps)' : 'control',
    };
  });
  return { fixtures, errors };
}

// ── Self-tests (frozen claims.js, legacy fields; brief §8 step 3) ──────────
function selfTests(fixtures, checkV1) {
  const rows = [];
  for (const f of fixtures) {
    if (f.set === 'wrong' && f.error_claim) rows.push({ id: f.id, field: 'error_claim', expected: 'mismatch', got: checkV1(f.error_claim).verdict });
    if (f.final_claim) rows.push({ id: f.id, field: 'final_claim', expected: f.final_expected, got: checkV1(f.final_claim).verdict });
  }
  rows.forEach((r) => { r.pass = r.got === r.expected; });
  const errorPass = rows.filter((r) => r.field === 'error_claim' && r.pass).length;
  const finalPass = rows.filter((r) => r.field === 'final_claim' && r.pass).length;
  const expected = { error_claim: 8, final_claim: 16 };
  const ok = rows.every((r) => r.pass) && errorPass === expected.error_claim && finalPass === expected.final_claim;
  return { rows, errorPass, finalPass, expected, ok };
}

// ── Scoring — copied verbatim from run_v2.js (Phase A) ─────────────────────
let math, checkV1, curvePoints;
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
function alignStep(verbatim, lines) {
  const v = norm(verbatim);
  if (!v) return null;
  const exact = lines.findIndex((l) => norm(l) === v);
  if (exact >= 0) return exact + 1;
  let best = null, bestLen = 0;
  lines.forEach((l, i) => {
    const n = norm(l);
    if (!n) return;
    const overlap = v.includes(n) ? n.length : n.includes(v) ? v.length : 0;
    if (overlap > bestLen) { bestLen = overlap; best = i + 1; }
  });
  return best;
}

function problemTruth(f) {
  const c = f.final_claim;
  if (!c) return null;
  if (c.type === 'derivative') return { kind: 'derivative', target: math.derivative(math.parse(c.of), c.wrt || 'x').toString(), wrt: c.wrt || 'x' };
  if (c.type === 'antiderivative') return { kind: 'antiderivative', integrand: c.integrand, wrt: c.wrt || 'x' };
  if (c.type === 'definite_value') return { kind: 'definite_integral', integrand: c.integrand, wrt: c.var || 'x', a: c.a, b: c.b };
  return null;
}

// Brief §5: model `problem` vs `problem_truth` — expr by sampling, order, bounds, relation by
// implied slope, definitions. problem_truth is assumed to use the model's `problem` schema;
// a field it lacks is reported, never guessed.
function scoreProblemTruth(t, p) {
  if (!p || typeof p !== 'object') return { status: 'differs', note: 'no problem object', against: 'problem_truth' };
  const issues = [];
  const eq = (a, b) => checkV1({ type: 'equivalence', from: String(a), to: String(b), vars: ['x'] }).verdict;
  const num = (a, b) => { try { return Math.abs(math.evaluate(String(a)) - math.evaluate(String(b))) < 1e-9; } catch { return false; } };
  try {
    if (p.kind !== t.kind) issues.push(`kind ${p.kind} (truth ${t.kind})`);
    if (t.kind === 'implicit_derivative') {
      if (!t.relation) issues.push('problem_truth has no relation');
      else if (!p.relation) issues.push('model gave no relation');
      else {
        const dep = t.dep || 'y', wrt = t.wrt || 'x';
        const slope = (rel, d) => { const F = math.parse(rel.replace(new RegExp(`\\b${d}\\b`, 'g'), dep)); return math.parse(`-(${math.derivative(F, wrt).toString()}) / (${math.derivative(F, dep).toString()})`).compile(); };
        const st = slope(t.relation, dep), sm = slope(p.relation, p.dep || dep);
        const pts = curvePoints(math.parse(t.relation), wrt, dep);
        let valid = 0, bad = 0;
        for (const pt of pts) {
          let a, b; try { a = st.evaluate({ ...pt }); b = sm.evaluate({ ...pt }); } catch { continue; }
          if (typeof a !== 'number' || typeof b !== 'number' || !isFinite(a) || !isFinite(b)) continue;
          valid++; if (Math.abs(a - b) > Math.max(1e-9, 1e-6 * Math.max(Math.abs(a), Math.abs(b)))) bad++;
        }
        if (valid < 2) issues.push(`relation: could not compare implied slopes (${valid} valid curve points)`);
        else if (bad) issues.push(`relation ${p.relation}: implied dy/dx differs from truth ${t.relation} at ${bad}/${valid} curve points`);
      }
    } else {
      if (t.expr === undefined) issues.push('problem_truth has no expr');
      else { const v = eq(t.expr, p.expr); if (v !== 'verified') issues.push(`expr ${p.expr} ${v} vs truth ${t.expr}`); }
      if (t.kind === 'derivative' && (t.order ?? 1) !== (p.order ?? 1)) issues.push(`order ${p.order ?? 1} (truth ${t.order ?? 1})`);
      if (t.kind === 'definite_integral' && (!num(p.a, t.a) || !num(p.b, t.b))) issues.push(`bounds [${p.a}, ${p.b}] vs truth [${t.a}, ${t.b}]`);
    }
    const td = t.definitions || {}, pd = p.definitions || {};
    const keys = [...new Set([...Object.keys(td), ...Object.keys(pd)])];
    for (const k of keys) {
      if (!(k in td)) issues.push(`definition ${k} = ${pd[k]} not in truth`);
      else if (!(k in pd)) issues.push(`definition ${k} missing (truth ${td[k]})`);
      else { const v = eq(td[k], pd[k]); if (v !== 'verified') issues.push(`definition ${k} = ${pd[k]} ${v} vs truth ${td[k]}`); }
    }
  } catch (e) {
    issues.push(`could not compare: ${e.message}`);
  }
  return issues.length ? { status: 'differs', note: issues.join('; '), against: 'problem_truth' } : { status: 'match', note: '', against: 'problem_truth' };
}

function scoreProblem(f, p) {
  if (f.problem_truth && typeof f.problem_truth === 'object') return scoreProblemTruth(f.problem_truth, p);
  const t = problemTruth(f);
  if (!t) return { status: 'n/a', note: 'no derivable truth (legacy final_claim is an equivalence)' };
  if (!p || typeof p !== 'object') return { status: 'differs', note: 'no problem object' };
  const issues = [];
  if (p.kind !== t.kind) issues.push(`kind ${p.kind} (truth ${t.kind})`);
  try {
    if (t.kind === 'derivative') {
      let n = math.parse(String(p.expr));
      const order = Number.isInteger(p.order) ? p.order : 1;
      for (let i = 0; i < order; i++) n = math.derivative(n, p.wrt || 'x');
      const v = checkV1({ type: 'equivalence', from: t.target, to: n.toString(), vars: ['x'] }).verdict;
      if (v !== 'verified') issues.push(`target (order-${order} derivative of ${p.expr}) ${v} vs truth target ${t.target}`);
    } else {
      const v = checkV1({ type: 'equivalence', from: t.integrand, to: String(p.expr), vars: ['x'] }).verdict;
      if (v !== 'verified') issues.push(`integrand ${p.expr} ${v} vs truth ${t.integrand}`);
      if (t.kind === 'definite_integral') {
        const ok = (a, b) => { try { return Math.abs(math.evaluate(String(a)) - math.evaluate(String(b))) < 1e-9; } catch { return false; } };
        if (!ok(p.a, t.a) || !ok(p.b, t.b)) issues.push(`bounds [${p.a}, ${p.b}] vs truth [${t.a}, ${t.b}]`);
      }
    }
  } catch (e) {
    issues.push(`could not compare: ${e.message}`);
  }
  return issues.length ? { status: 'differs', note: issues.join('; ') } : { status: 'match', note: '' };
}

// `lines` is the working of the variant that was run (the fixture's line numbers apply
// to all three variants); otherwise identical to run_v2.js score().
function score(f, r, lines = f.working) {
  const s = { id: f.id, round: f.round, set: f.set };
  if (r.harness_error) { s.outcome = 'harness_error'; s.harness_error = r.harness_error; return s; }
  const steps = r.checked.steps;
  s.segmentation_drift = !(steps.length === lines.length && steps.every((st, i) => st.aligned_line === i + 1));
  s.alignment = steps.map((st) => st.aligned_line);
  const lineOf = (st) => st.aligned_line ?? st.index;
  const mism = steps.filter((st) => st.verdict === 'mismatch');
  s.flagged_lines = [...new Set(mism.map(lineOf))];
  s.first_flag_line = mism.length ? lineOf(mism[0]) : null;
  s.final_verdict = r.checked.final.verdict;
  s.final_expected = f.final_expected;
  s.final_match = s.final_verdict === f.final_expected;
  const wrongLines = f.all_wrong_steps || [];
  s.extra_flags = mism.filter((st) => !wrongLines.includes(lineOf(st))).map((st) => ({ step: st.index, line: lineOf(st), verbatim: st.verbatim, type: st.claim?.type, compared: st.compared }));
  s.unflagged_wrong_lines = wrongLines.filter((l) => !s.flagged_lines.includes(l));
  s.silent_corrections = wrongLines.filter((l) => {
    const al = steps.filter((st) => st.aligned_line === l);
    return al.some((st) => st.verdict === 'verified') && !al.some((st) => st.verdict === 'mismatch');
  }).map((l) => ({ line: l, steps: steps.filter((st) => st.aligned_line === l).map((st) => ({ verbatim: st.verbatim, claim: st.claim })) }));
  if (f.set === 'wrong') {
    if (mism.length) s.outcome = s.first_flag_line === f.first_wrong_step ? 'localized' : 'mislocalized';
    else s.outcome = s.final_verdict === 'mismatch' ? 'detected_not_localized' : 'missed';
  } else {
    s.outcome = !mism.length && s.final_verdict !== 'mismatch' ? 'clean' : 'false_positive';
  }
  s.problem_transcription = scoreProblem(f, r.parsed.problem);
  s.unverifiable = steps.filter((st) => st.verdict === 'unverifiable').map((st) => ({ step: st.index, line: lineOf(st), rule: st.rule || 'S5', reason: st.reason || `valid ${st.valid}/${st.points}, disagreeing ${st.disagree}`, verbatim: st.verbatim }));
  if (r.checked.final.verdict === 'unverifiable') s.unverifiable.push({ step: 'final', line: 'final', rule: r.checked.final.rule || 'S5', reason: r.checked.final.reason || 'insufficient points', verbatim: String(r.checked.final.result) });
  return s;
}

// ── One run (fixture × variant) ─────────────────────────────────────────────
async function runOne(fixture, variant, { segment, checkWork, promptSha }) {
  const v = fixture.variants[variant];
  try {
    let call;
    // The ONLY data passed to the model call: the problem and the working text.
    try { call = await segment(v.problem, v.working.join('\n')); } catch (e) { return { id: fixture.id, variant, harness_error: `model call failed: ${e.message}` }; }
    if (!call.parsed || !Array.isArray(call.parsed.steps)) {
      return { id: fixture.id, variant, raw: call.raw, prompt_sha: promptSha, stop_reason: call.stop_reason, harness_error: `unparseable model output: ${call.parseError || 'no steps array'}` };
    }
    const checked = checkWork(call.parsed);
    checked.steps.forEach((st) => { st.aligned_line = alignStep(st.verbatim, v.working); });
    return { id: fixture.id, variant, raw: call.raw, prompt_sha: promptSha, stop_reason: call.stop_reason, parsed: call.parsed, checked };
  } catch (e) {
    return { id: fixture.id, variant, harness_error: `harness exception: ${e && e.message ? e.message : String(e)}` };
  }
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function runAll(fixtures, deps) {
  const jobs = fixtures.flatMap((f) => VARIANTS.map((variant) => ({ f, variant })));
  const runs = await pool(jobs, CONCURRENCY, ({ f, variant }) => runOne(f, variant, deps));
  const scores = jobs.map(({ f, variant }, i) => ({ variant, ...score(f, runs[i], f.variants[variant].working) }));
  return { runs, scores };
}

// ── Report (brief §9) ───────────────────────────────────────────────────────
const fmt = (v) => (typeof v === 'number' ? String(Number(v.toPrecision(6))) : String(v));
const code = (s) => '`' + String(s).replace(/`/g, "'").replace(/\|/g, '\\|') + '`';
const table = (h, rows) => [`| ${h.join(' | ')} |`, `|${h.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const pointText = (p) => Object.entries(p).map(([k, v]) => `${k === 'yp' ? 'dy/dx' : k} = ${fmt(v)}`).join(', ');
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const VERDICT_WORD = { verified: 'correct', mismatch: 'incorrect', unverifiable: 'couldn\'t verify' };

function diagnosticLines(st) {
  const out = [`- Step ${st.index} — you wrote: ${code(st.verbatim)}.`];
  if (st.compared) out.push(`- ${cap(st.compared)}.`);
  const d = st.firstDisagreement;
  if (d) out.push(`- ${Object.keys(d.point).length ? `At ${pointText(d.point)}, your step gives` : 'Your step gives'} ${fmt(d.student)}; it should give ${fmt(d.reference)}.`);
  return out;
}

function finalLines(fin) {
  const out = [`- Final answer — you wrote ${code(fin.result)}: **${VERDICT_WORD[fin.verdict] ?? fin.verdict}**.`];
  if (fin.verdict === 'mismatch') {
    if (fin.compared) out.push(`- ${cap(fin.compared)}.`);
    const d = fin.firstDisagreement;
    if (d) out.push(`- ${Object.keys(d.point).length ? `At ${pointText(d.point)}, your answer gives` : 'Your answer gives'} ${fmt(d.student)}; it should give ${fmt(d.reference)}.`);
  } else if (fin.verdict === 'unverifiable' && fin.reason) {
    out.push(`- (${fin.reason})`);
  }
  return out;
}

// Functions in the prompt's worked examples (same list as run_v2.js).
const EXAMPLE_FUNCTIONS = ['tan(3*x)', 'x^3*log(x)', '3*x^2*(x^3+1)^4', 'sqrt(x)*(x+3)^5'];
const EXAMPLE_RELATIONS = ['x^3 + y^3 - 9'];
function exampleOverlap(fixtures) {
  const rows = [];
  for (const f of fixtures) {
    const c = f.final_claim;
    const fx = c?.of || c?.integrand || null;
    for (const ex of EXAMPLE_FUNCTIONS) {
      if (!fx) continue;
      if (checkV1({ type: 'equivalence', from: fx, to: ex, vars: ['x'] }).verdict === 'verified') rows.push(`${f.id}: ${fx} ≡ example ${ex}`);
    }
    for (const rel of EXAMPLE_RELATIONS) {
      if (/y/.test(f.problem || '') && norm(f.problem).includes(norm(rel.replace(' - 9', '')))) rows.push(`${f.id}: relation overlaps example ${rel}`);
    }
  }
  return rows;
}

function buildReport(ctx) {
  const { fixtures, fixturesFile, fixturesSha, st, runs, scores, startedAt, hashExpected, hashBefore, hashAfter, model, promptSha, cost, workedExamples } = ctx;
  const L = [];
  const n = (arr, o) => arr.filter((s) => s.outcome === o).length;
  const wrong = scores.filter((s) => s.set === 'wrong');
  const controls = scores.filter((s) => s.set === 'control');
  const silent = scores.flatMap((s) => (s.silent_corrections || []).map((x) => ({ id: s.id, variant: s.variant, ...x })));
  const extras = scores.flatMap((s) => (s.extra_flags || []).map((x) => ({ id: s.id, variant: s.variant, ...x })));
  const runOf = (id, v) => runs.find((r) => r.id === id && r.variant === v);
  const fixOf = (id) => fixtures.find((f) => f.id === id);
  const hashesOk = FROZEN_V2.every((f) => hashExpected[f] === hashBefore[f] && hashBefore[f] === hashAfter[f]);

  L.push('# Check Spike v2 — Round 3 (Phase B, blind) Report');
  L.push('');
  L.push(`Generated ${startedAt} by \`node scripts/spike/run_round3.js\`. Model \`${model}\`, one execution, ${fixtures.length} fixtures × ${VARIANTS.length} variants (${VARIANTS.join(', ')}) = ${fixtures.length * VARIANTS.length} model calls. Fixture file \`${fixturesFile}\` (sha256 \`${fixturesSha}\`). Carry-forward grading (locked 2026-11-30). Raw model output and checker output: \`results_round3.json\`. This report states results against the brief's bars; it decides nothing.`);
  L.push('');
  L.push(silent.length ? '## ⚠ Silent corrections' : '**Silent corrections: none.**');
  if (silent.length) { L.push(''); for (const s of silent) L.push(`- ${s.id} (${s.variant}) line ${s.line}: ${s.steps.map((x) => `${code(x.verbatim)} → ${code(JSON.stringify(x.claim))}`).join('; ')}`); }
  L.push('');

  L.push('## 1. Frozen v2 files (sha256)');
  L.push('');
  L.push(table(['File', 'Recorded freeze', 'Run start', 'Run end', 'Match'], FROZEN_V2.map((f) => [`\`scripts/spike/${f}\``, `\`${hashExpected[f]}\``, `\`${hashBefore[f]}\``, `\`${hashAfter[f]}\``, hashExpected[f] === hashBefore[f] && hashBefore[f] === hashAfter[f] ? 'yes' : '**NO**'])));
  L.push('');
  L.push(`Prompt (SYSTEM_PROMPT) sha256: \`${promptSha}\`.`);
  L.push('');

  L.push('## 2. Self-tests (frozen round-1 `claims.js`, legacy fields)');
  L.push('');
  L.push(`error_claim mismatches: ${st.errorPass} (expected ${st.expected.error_claim}). final_claim = final_expected: ${st.finalPass} (expected ${st.expected.final_claim}).`);
  L.push('');

  L.push('## 3. Headline (per variant)');
  L.push('');
  const headRow = (label, sub) => {
    const w = sub.filter((s) => s.set === 'wrong'), c = sub.filter((s) => s.set === 'control');
    const ex = sub.reduce((a, s) => a + (s.extra_flags?.length || 0), 0);
    const si = sub.reduce((a, s) => a + (s.silent_corrections?.length || 0), 0);
    return [label, `${n(w, 'localized')}/${w.length}`, n(w, 'mislocalized'), n(w, 'detected_not_localized'), n(w, 'missed'), `${n(c, 'clean')}/${c.length}`, n(c, 'false_positive'), ex, si, `${w.filter((s) => s.final_match).length}/${w.length}`, `${c.filter((s) => s.final_match).length}/${c.length}`, sub.filter((s) => s.segmentation_drift).length, n(sub, 'harness_error')];
  };
  L.push(table(['Variant', 'Localized', 'Mislocalized', 'Detected, not localized', 'Missed', 'Controls clean', 'False positive', 'Extra flags', 'Silent corrections', 'Final = expected (wrong)', 'Final = expected (controls)', 'Drift', 'Harness error'],
    [...VARIANTS.map((v) => headRow(v, scores.filter((s) => s.variant === v))), headRow('**all**', scores)]));
  L.push('');

  L.push('## 4. Bars for the founder\'s decision (reported, not applied)');
  L.push('');
  const detected = n(wrong, 'localized') + n(wrong, 'detected_not_localized');
  const probErr = scores.filter((s) => s.problem_transcription?.status === 'differs');
  L.push(table(['Bar', 'Observed', 'Met'], [
    ['v2 hashes unchanged', hashesOk ? 'unchanged' : 'CHANGED', hashesOk ? 'yes' : '**no**'],
    [`Controls: 0 false positives in ${controls.length} runs`, String(n(controls, 'false_positive')), n(controls, 'false_positive') === 0 ? 'yes' : '**no**'],
    ['Extra flags: 0', String(extras.length), extras.length === 0 ? 'yes' : '**no**'],
    ['Silent corrections: 0', String(silent.length), silent.length === 0 ? 'yes' : '**no**'],
    [`Detection ≥ 21 of ${wrong.length}`, `${detected}/${wrong.length}`, detected >= 21 ? 'yes' : '**no**'],
    [`Localization ≥ 18 of ${wrong.length}`, `${n(wrong, 'localized')}/${wrong.length}`, n(wrong, 'localized') >= 18 ? 'yes' : '**no**'],
    [`Final-answer verdict = final_expected ≥ 22 of ${wrong.length} wrong runs`, `${wrong.filter((s) => s.final_match).length}/${wrong.length}`, wrong.filter((s) => s.final_match).length >= 22 ? 'yes' : '**no**'],
    ['Problem transcription errors (reported)', String(probErr.length), '—'],
  ]));
  L.push('');
  L.push(`Harness errors: ${n(scores, 'harness_error')} (counted in the denominators above, not excluded).`);
  L.push('');

  L.push('## 5. Per-fixture outcomes');
  L.push('');
  L.push(table(['Fixture', 'Set', 'Wrong lines', 'Variant', 'Outcome', 'Flags', 'Final verdict (expected)', 'Notes'], scores.map((s) => {
    const f = fixOf(s.id);
    if (s.outcome === 'harness_error') return [s.id, s.set, JSON.stringify(f.all_wrong_steps), s.variant, 'harness_error', '—', '—', s.harness_error];
    const notes = [s.segmentation_drift ? `drift [${s.alignment.map((a) => a ?? '∅').join(', ')}]` : null, s.unflagged_wrong_lines.length ? `unflagged wrong line(s) ${s.unflagged_wrong_lines.join(', ')}` : null].filter(Boolean).join('; ');
    return [s.id, s.set, JSON.stringify(f.all_wrong_steps), s.variant, s.outcome, `[${s.flagged_lines.join(', ')}]`, `${s.final_verdict}${s.final_match ? '' : ` **(expected ${s.final_expected})**`}`, notes];
  })));
  L.push('');
  const unannotated = fixtures.filter((f) => f.all_wrong_steps_source.startsWith('first_wrong_step'));
  if (unannotated.length) { L.push(`Wrong-line annotation: ${unannotated.map((f) => f.id).join(', ')} carry no \`all_wrong_steps\`; scored with [first_wrong_step] only, so a second independent error on those fixtures would count as an extra flag.`); L.push(''); }
  L.push('Every step, by run (line → claim type: verdict):');
  L.push('');
  for (const r of runs) {
    if (r.harness_error) { L.push(`- **${r.id} (${r.variant})**: harness_error — ${r.harness_error}`); continue; }
    L.push(`- **${r.id} (${r.variant})**: ${r.checked.steps.map((x) => `L${x.aligned_line ?? '∅'} ${x.claim?.type ?? '?'}${x.claim?.basis !== undefined ? `←${x.claim.basis}` : ''}: ${x.verdict}${x.rule ? ` (${x.rule})` : ''}`).join('; ')}; final: ${r.checked.final.verdict}`);
  }
  L.push('');

  L.push('## 6. Extra flags (local mismatches on lines not in all_wrong_steps)');
  L.push('');
  if (!extras.length) L.push('None.');
  else for (const e of extras) L.push(`- ${e.id} (${e.variant}) line ${e.line} (step ${e.step}, ${e.type}): ${code(e.verbatim)} — checked against ${e.compared}`);
  L.push('');

  L.push('## 7. Final-answer verdicts');
  L.push('');
  L.push(table(['Fixture', 'Variant', 'Final answer (as transcribed)', 'Verdict', 'Expected', 'Match'], scores.filter((s) => s.outcome !== 'harness_error').map((s) => [s.id, s.variant, code(runOf(s.id, s.variant).checked.final.result), VERDICT_WORD[s.final_verdict] ?? s.final_verdict, VERDICT_WORD[s.final_expected] ?? s.final_expected, s.final_match ? 'yes' : '**no**'])));
  L.push('');

  L.push('## 8. Problem transcription');
  L.push('');
  L.push('Model `problem` vs the fixture\'s `problem_truth` (brief §5: expr by sampling, order, bounds, relation by implied slope on the truth curve, definitions). A fixture without `problem_truth` falls back to the Phase A derivation from its legacy `final_claim`.');
  L.push('');
  L.push(table(['Fixture', 'Variant', 'Model problem', 'Result', 'Note'], scores.filter((s) => s.outcome !== 'harness_error').map((s) => {
    const p = runOf(s.id, s.variant).parsed.problem || {};
    const desc = `${p.kind}: ${p.expr ?? p.relation ?? '—'}${p.order && p.order !== 1 ? `, order ${p.order}` : ''}${p.a != null ? `, [${p.a}, ${p.b}]` : ''}${p.definitions && Object.keys(p.definitions).length ? `, definitions ${JSON.stringify(p.definitions)}` : ''}`;
    return [s.id, s.variant, code(desc), s.problem_transcription.status, s.problem_transcription.note];
  })));
  L.push('');

  L.push('## 9. Unverifiable lines by safety rule');
  L.push('');
  const unv = scores.flatMap((s) => (s.unverifiable || []).map((u) => ({ id: s.id, variant: s.variant, ...u })));
  if (!unv.length) L.push('None.');
  else {
    const byRule = {};
    for (const u of unv) (byRule[u.rule] = byRule[u.rule] || []).push(u);
    for (const [rule, list] of Object.entries(byRule).sort()) {
      L.push(`**${rule}** (${list.length}):`);
      for (const u of list) L.push(`- ${u.id} (${u.variant}) ${u.step === 'final' ? 'final answer' : `line ${u.line} (step ${u.step})`}: ${code(u.verbatim)} — ${u.reason}`);
      L.push('');
    }
  }
  L.push('');

  L.push('## 10. Error-shape analysis (v2 local mismatches, via `shape.js`)');
  L.push('');
  const { classify } = require('./shape');
  const shapeRows = [];
  for (const r of runs) {
    if (r.harness_error) continue;
    for (const x of r.checked.steps.filter((y) => y.verdict === 'mismatch')) {
      const cl = x.shape_claim ? classify(x.shape_claim) : null;
      shapeRows.push([r.id, r.variant, `line ${x.aligned_line ?? '∅'}`, code(x.verbatim), x.claim?.type, cl ? cl.shape : 'n/a', cl && cl.constant !== null ? cl.constant : '—']);
    }
  }
  L.push(shapeRows.length ? table(['Fixture', 'Variant', 'Line', 'Step text', 'Claim type', 'Shape', 'Constant'], shapeRows) : 'No local mismatches.');
  L.push('');

  L.push('## 11. What the student would see (plain variant)');
  L.push('');
  L.push('Every wrong fixture, plain variant. Rendered from checker output only: verbatim step text, the checker-built comparison, sampled values, and the final-answer verdict. No AI-written text. Headings are fixture metadata for the reader.');
  L.push('');
  for (const s of wrong.filter((x) => x.variant === 'plain')) {
    const f = fixOf(s.id);
    const r = runOf(s.id, 'plain');
    L.push(`### ${s.id} — ${s.outcome} *(fixture: ${f.error_class ?? '—'}; wrong lines ${JSON.stringify(f.all_wrong_steps)})*`);
    L.push('');
    if (s.outcome === 'harness_error') { L.push(`Nothing to show — ${s.harness_error}.`); L.push(''); continue; }
    const flagged = r.checked.steps.filter((x) => x.verdict === 'mismatch');
    if (!flagged.length) L.push('- No line was flagged.');
    for (const x of flagged) L.push(...diagnosticLines(x));
    L.push(...finalLines(r.checked.final));
    L.push('');
  }

  L.push('## 12. Prompt worked examples');
  L.push('');
  for (const ex of workedExamples) L.push(`- ${ex}`);
  const ov = exampleOverlap(fixtures);
  L.push('');
  L.push(ov.length ? `**Overlap found:** ${ov.join('; ')}` : 'Overlap check against the round 3 fixtures (legacy `of`/`integrand` by sampling, relations by text): no overlap.');
  L.push('');

  L.push('## 13. API cost');
  L.push('');
  L.push(`${cost.calls} API responses (includes segment_v2's own retry on failure, if any). Input ${cost.input} tokens, output ${cost.output} tokens, cache read ${cost.cache_read}, cache write ${cost.cache_write}. ${cost.usd === null ? `No price on file for \`${model}\`.` : `Cost at list price: $${cost.usd.toFixed(4)}.`}`);
  L.push('');

  L.push('## 14. Limitations and notes');
  L.push('');
  L.push('- One execution; each variant scored on its own; the fixture\'s line numbers apply to all three variants.');
  L.push('- Known limitation (brief §4, not fixed): a line combining earlier sub-term results is checked against the true derivative, so a consequence of a sub-term error can be flagged twice.');
  L.push('- Expressions in §11 are raw `math.simplify()` output; the wording is a harness template, not a designed product string.');
  L.push('- Step alignment to fixture lines is by normalized text match (same rule as rounds 1–2), a scoring aid only.');
  L.push('');
  return L.join('\n');
}

// ── Main ────────────────────────────────────────────────────────────────────
function argOf(flag) { const i = process.argv.indexOf(flag); return i > 0 ? process.argv[i + 1] : null; }

async function main() {
  const startedAt = new Date().toISOString();
  const fixturesArg = process.argv[2];
  if (!fixturesArg || fixturesArg.startsWith('--')) { console.error('usage: node scripts/spike/run_round3.js <fixtures.json> [--expect-hashes <results json>] [--out <stem>]'); process.exit(2); }
  const fixturesFile = path.resolve(fixturesArg);
  const stem = argOf('--out') || 'round3';
  const REPORT_PATH = path.join(__dirname, `REPORT_${stem}.md`);
  const RESULTS_PATH = path.join(__dirname, `results_${stem}.json`);
  if (fs.existsSync(REPORT_PATH) || fs.existsSync(RESULTS_PATH)) { console.error(`STOP: ${path.basename(REPORT_PATH)} or ${path.basename(RESULTS_PATH)} already exists. This is a single counted run; not overwriting.`); process.exit(1); }

  // 1. Frozen hashes vs the recorded freeze (brief §8 step 2).
  const expectFile = path.resolve(argOf('--expect-hashes') || path.join(__dirname, 'results_v2_refreeze.json'));
  const hashExpected = JSON.parse(fs.readFileSync(expectFile, 'utf8')).frozen_sha256.start;
  const hashBefore = Object.fromEntries(FROZEN_V2.map((f) => [f, sha256File(f)]));
  const bad = FROZEN_V2.filter((f) => hashExpected[f] !== hashBefore[f]);
  if (bad.length) { console.error(`STOP: frozen hash mismatch for ${bad.join(', ')} vs ${path.basename(expectFile)}. The round does not count.`); process.exit(1); }

  // 2. Fixture shape — before any model call.
  const { fixtures, errors } = loadFixtures(fixturesFile);
  if (errors.length) { console.error('STOP: unrecognized fixture file shape:'); for (const e of errors) console.error(`  ${e}`); process.exit(1); }

  // 3. Self-tests with the frozen claims.js (brief §8 step 3).
  const st = selfTests(fixtures, checkV1);
  console.log(`Self-tests: error_claim mismatches ${st.errorPass}/${st.expected.error_claim}, final_claim = final_expected ${st.finalPass}/${st.expected.final_claim}`);
  if (!st.ok) { for (const r of st.rows.filter((x) => !x.pass)) console.error(`FAIL ${r.id} ${r.field}: expected ${r.expected}, got ${r.got}`); console.error('STOP: self-test failed; not running.'); process.exit(1); }

  // 4. The single execution.
  installUsageTap();
  const { segment, SYSTEM_PROMPT, WORKED_EXAMPLES, MODEL } = require('./segment_v2');
  const { checkWork } = require('./claims_v2');
  const promptSha = sha256(SYSTEM_PROMPT);
  console.log(`Model ${MODEL}; ${fixtures.length} fixtures × ${VARIANTS.length} variants = ${fixtures.length * VARIANTS.length} runs`);
  const { runs, scores } = await runAll(fixtures, { segment, checkWork, promptSha });
  const hashAfter = Object.fromEntries(FROZEN_V2.map((f) => [f, sha256File(f)]));
  const cost = costOf(MODEL, USAGE);
  const fixturesSha = sha256File(fixturesFile);
  fs.writeFileSync(RESULTS_PATH, JSON.stringify({ generated: startedAt, model: MODEL, prompt_sha: promptSha, fixtures_file: fixturesFile, fixtures_sha256: fixturesSha, frozen_sha256: { expected: hashExpected, start: hashBefore, end: hashAfter }, self_tests: st, cost, runs, scores }, null, 2) + '\n');
  fs.writeFileSync(REPORT_PATH, buildReport({ fixtures, fixturesFile: path.relative(path.join(__dirname, '..', '..'), fixturesFile).replace(/\\/g, '/'), fixturesSha, st, runs, scores, startedAt, hashExpected, hashBefore, hashAfter, model: MODEL, promptSha, cost, workedExamples: WORKED_EXAMPLES }) + '\n');
  for (const s of scores) console.log(`${s.id.padEnd(4)} ${s.variant.padEnd(6)} ${String(s.outcome).padEnd(22)} flags [${(s.flagged_lines || []).join(',')}] final ${s.final_verdict}${s.final_match ? '' : ` (exp ${s.final_expected})`}${s.extra_flags?.length ? ` EXTRA ${s.extra_flags.map((e) => e.line).join(',')}` : ''}${s.silent_corrections?.length ? ' SILENT' : ''}${s.harness_error ? ` ${s.harness_error}` : ''}`);
  console.log(`cost: ${cost.calls} responses, ${cost.input} in / ${cost.output} out tokens${cost.usd === null ? '' : `, $${cost.usd.toFixed(4)}`}`);
}

({ check: checkV1, math } = require('./claims')); // frozen round-1 checker: self-tests + scoring comparisons only
({ curvePoints } = require('./claims_v2')); // curve sampling for the implicit problem_truth comparison (read-only use)

module.exports = { variantsOf, loadFixtures, selfTests, score, scoreProblem, scoreProblemTruth, alignStep, runAll, buildReport, costOf, VARIANTS, FROZEN_V2 };

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
