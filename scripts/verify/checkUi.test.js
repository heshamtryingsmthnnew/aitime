// Check mode UI (BRIEF_check_mode.md §7, §8, §9, §12; criteria 7, 8, 10, 11).
// Renders the real components to HTML from stored dev-set output. No browser,
// no model call, no database, no network: fetch is replaced below.

'use strict';

const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = path.join(__dirname, '..', '..');
const BACKEND = path.join(ROOT, 'backend');
const APP = path.join(ROOT, 'frontend', 'src', 'app');
const webRequire = createRequire(path.join(ROOT, 'frontend', 'package.json'));
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');

let passed = 0, failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}
const same = (got, want, message) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  assert(ok, ok ? message : `${message}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`);
};

// ── Load the app's .ts and .tsx as they are ─────────────────────────────────

const ts = webRequire('typescript');
for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
}
const fontFile = webRequire.resolve('next/font/google'); // a build-time loader, not a module
require.cache[fontFile] = { id: fontFile, filename: fontFile, loaded: true, exports: { DM_Serif_Display: () => ({ className: 'serif' }), JetBrains_Mono: () => ({ className: 'mono' }) } };

const { createElement } = webRequire('react');
const { renderToStaticMarkup } = webRequire('react-dom/server');
const M = require(path.join(APP, 'check', 'model.ts'));
const R = require(path.join(APP, 'state', 'sessionReducer.ts'));
const CheckResult = require(path.join(APP, 'check', 'CheckResult.tsx')).default;
const SharedCheck = require(path.join(APP, 'c', '[hash]', 'page.tsx'));
const { runCheck, renderCheck } = require(path.join(BACKEND, 'check', 'run.js'));
const { classify } = require(path.join(BACKEND, 'check', 'shape.js'));
const spike = require(path.join(ROOT, 'scripts', 'spike', 'shape.js'));

// What a reader sees: KaTeX's MathML copy dropped, tags dropped, entities read.
const textOf = (html) => html.replace(/<math[\s\S]*?<\/math>/g, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const draw = (check) => textOf(renderToStaticMarkup(createElement(CheckResult, { check })));

// ── Stored dev-set transcriptions through the real runner ───────────────────

process.env.ANTHROPIC_API_KEY = 'stub'; // the SDK client wants one when it loads; nothing calls it
const runs = JSON.parse(read(ROOT, 'scripts', 'spike', 'results_v2_refreeze.json')).runs;
const fixtures = [...require(path.join(ROOT, 'scripts', 'spike', 'fixtures.json')), ...require(path.join(ROOT, 'scripts', 'spike', 'fixtures_holdout.json'))];

async function checkOf(problem, working, parsed) {
  const r = await runCheck({ problem, working, segment: async () => ({ parsed, stop_reason: 'end_turn' }) });
  if (r.status !== 'completed') throw new Error(`${problem}: ${r.status} ${r.reason || ''}`);
  return { record: r.record, check: JSON.parse(JSON.stringify(renderCheck(JSON.parse(JSON.stringify(r.record))))) };
}
const made = (problem, steps, final) => checkOf(`${problem.kind} ${problem.expr}`, steps.map((s) => s[0]).join('\n'), {
  problem: { order: 1, wrt: 'x', a: null, b: null, relation: null, dep: null, definitions: {}, ...problem },
  steps: steps.map(([verbatim, claim], i) => ({ index: i + 1, verbatim, step_kind: 'transformation', claim })),
  final_answer: { result: final },
});

(async () => {
  global.fetch = async (url) => { throw new Error(`unexpected request: ${url}`); };
  const dev = [];
  for (let i = 0; i < runs.length; i += 5) { // each check starts its own worker
    dev.push(...await Promise.all(runs.slice(i, i + 5).map(async (run) => {
      const f = fixtures.find((x) => x.id === run.id);
      return { id: run.id, ...(await checkOf(f.problem, f.working.join('\n'), structuredClone(run.parsed))) };
    })));
  }
  const get = (id) => dev.find((d) => d.id === id).check;
  const states = (check) => M.rowsOf(check).map((r) => (r.state === 'follows' ? `follows ${r.follows}${r.note ? ' carrying' : ''}` : r.state));

  console.log('\nLine states, stored dev-set output (criterion 8)');
  same(states(get('C1')), ['checked', 'follows 1', 'follows 2'], 'C1: all correct');
  same(states(get('W4')), ['checked', 'breaks', 'follows 2 carrying', 'follows 3 carrying'], 'W4: one break, then two lines that carry it');
  same(states(get('H6')), ['breaks', 'follows 1 carrying', 'follows 2 carrying', 'follows 3 carrying', 'breaks'], 'H6: two breaks, each flagged where it happens');
  same(states(get('W9')), ['breaks', 'follows 1 carrying', 'follows 2 carrying'], 'W9: an implicit derivative');
  same(states(get('W1')), ['unverified', 'breaks', 'follows 2 carrying'], 'W1: a statement, a break, a carried line');
  assert(dev.every(({ check }) => M.rowsOf(check).every((row) => {
    const onLine = check.steps.filter((s) => s.line === row.line);
    return !onLine.length || (row.state === 'breaks') === onLine.some((s) => s.verdict === 'mismatch');
  })), `all ${dev.length} runs: "Breaks here" exactly where math.js found a mismatch, so never on a carried line`);
  assert(dev.every(({ check }) => M.rowsOf(check).every((r) => r.state !== 'breaks' || r.cards.every((c) => c.should && c.evidence && c.typed))), 'every break says what the line should be and shows its evidence');
  assert(dev.every(({ check }) => M.rowsOf(check).length === check.lines.typed), 'one row per typed line, always');
  const badge = { correct: 'Correct', incorrect: 'Incorrect', couldnt_verify: 'Couldn’t verify' };
  assert(dev.every(({ check }) => M.finalAnswer(check).pill.label === badge[check.final.verdict]), 'the final verdict is shown as the checker gave it');
  const h6 = draw(get('H6'));
  assert(h6.includes('Correct') && h6.includes('Breaks at line 1') && h6.includes('2 errors, at lines 1 and 5.'), 'H6: a right final answer and broken working both show');

  console.log('\nLines without a verdict');
  const none = (await made({ kind: 'derivative', expr: 'x^2' }, [['Power rule', { type: 'none' }], ["f'(x) = 2x", { type: 'derivative', basis: 0, result: '2*x' }]], '2*x')).check;
  same([states(none), M.workingSummary(M.rowsOf(none)).pill], [['unverified', 'checked'], { tone: 'zinc', label: '1 of 2 lines checked' }], 'a statement is zinc, and so is the summary');
  const lost = (await made({ kind: 'derivative', expr: 'x^2' }, [["f'(x) = 2x", { type: 'derivative', basis: 0, result: '2*x' }], ['= 2x + q', { type: 'rewrite', basis: 1, result: '2*x + q' }]], '2*x')).check;
  same([lost.steps[1].verdict, states(lost)[1], M.rowsOf(lost)[1].note], ['unverifiable', 'unverified', 'Ergo couldn’t build what this line should be compared with. It wasn’t judged right or wrong.'], 'a line the checker can’t compare is never "Breaks here"');
  const skipped = structuredClone(get('C1'));
  skipped.steps = skipped.steps.filter((s) => s.line !== 3);
  skipped.lines.unread = [{ line: 3, text: '= something' }];
  same(states(skipped), ['checked', 'follows 1', 'unverified'], 'a line the transcription skipped still gets a row, with no verdict');

  console.log('\nWorking that stops before a final answer');
  const ending = ({ check }) => [check.final.verdict, check.final.open?.reason ?? null, M.finalAnswer(check).pill.label];
  const OPEN = (reason) => ['couldnt_verify', reason, 'No final answer yet'];
  const derivative = { kind: 'derivative', expr: 'x^2*log(x)' }, integral = { kind: 'antiderivative', expr: 'x*exp(x)' }, implicit = { kind: 'implicit_derivative', expr: null, relation: 'x^3 + y^3 - 9', dep: 'y' };
  const setup = [['u = x, dv = e^x dx, du = dx, v = e^x', { type: 'parts_setup', basis: 0, u: 'x', dv: 'exp(x)', du: '1', v: 'exp(x)' }], ['= x e^x - ∫ e^x dx', { type: 'parts_apply', setup: 1, uv: 'x*exp(x)', remaining: [{ coef: '-1', integrand: 'exp(x)' }] }]];
  const scattered = await made(derivative, [['product rule?', { type: 'none' }], ['so 2x ln x', { type: 'none' }]], '2*x*log(x)');
  same([scattered.record.checker.output.final.verdict, ...ending(scattered)], ['mismatch', ...OPEN('no_answer')], 'loose notes: an answer the student never gave is not called incorrect');
  const stuck = await made(integral, setup, 'x*exp(x)');
  same([ending(stuck), states(stuck.check)], [OPEN('integral_left'), ['checked', 'checked']], 'stopped with an integral left: no verdict, and the lines so far still pass');
  same(ending(await made(implicit, [["3x^2 + 3y^2 y' = 0", { type: 'equation', basis: 0, lhs: '3*x^2 + 3*y^2*yp', rhs: '0' }]], 'x^2/y^2')), OPEN('not_solved'), 'an implicit derivative not solved for dy/dx');
  same(ending(await made({ kind: 'derivative', expr: 'x^3', order: 2 }, [["f'(x) = 3x^2", { type: 'derivative', basis: 0, order: 1, result: '3*x^2' }]], '3*x^2')), OPEN('lower_order'), 'a first derivative where the second was asked for');
  same(ending(await made(derivative, [['f(x) = x^2 ln x', { type: 'rewrite', basis: 0, result: 'x^2*log(x)' }]], 'x^2*log(x)')), OPEN('no_answer'), 'only the problem written out again');
  const finished = [
    await made(integral, setup, 'x*exp(x) - exp(x)'),
    await made(derivative, [['product rule?', { type: 'none' }]], '2*x*log(x) + x'),
    await made(implicit, [["3x^2 + 3y^2 y' = 0", { type: 'equation', basis: 0, lhs: '3*x^2 + 3*y^2*yp', rhs: '0' }]], '-x^2/y^2'),
  ];
  same(finished.map((f) => [f.record.checker.output.final.verdict, f.check.final.verdict, M.finalAnswer(f.check).pill.label]), finished.map(() => ['verified', 'couldnt_verify', 'No final answer yet']), 'an answer the AI finished for the student is never called correct');
  same(ending(await made({ kind: 'derivative', expr: 'exp(x)' }, [['e^x', { type: 'rewrite', basis: 0, result: 'exp(x)' }]], 'exp(x)')).slice(0, 2), ['correct', null], 'e^x, its own derivative, still counts as an answer');
  const wrong = [
    await made(derivative, [["f'(x) = 2", { type: 'derivative', basis: 0, order: 1, result: '2' }]], '2'),
    await made(derivative, [['2x ln x', { type: 'rewrite', basis: 0, result: '2*x*log(x)' }]], '2*x*log(x)'),
    await made(integral, [...setup, ['= x e^x + e^x + C', { type: 'antiderivative', basis: 2, result: 'x*exp(x) + exp(x)' }]], 'x*exp(x) + exp(x)'),
    await made(integral, [['∫ x e^x dx = x e^x', { type: 'antiderivative', basis: 0, integrand: 'x*exp(x)', result: 'x*exp(x)' }]], 'x*exp(x)'),
    await made(implicit, [["y' = x^2/y^2", { type: 'equation', basis: 0, lhs: 'yp', rhs: 'x^2/y^2' }]], 'x^2/y^2'),
  ];
  same(wrong.map((w) => ending(w).slice(0, 2)), wrong.map(() => ['incorrect', null]), 'a wrong final answer that was given is still incorrect');
  assert(dev.every(({ check, record }) => !check.final.open && check.final.verdict === { verified: 'correct', mismatch: 'incorrect', unverifiable: 'couldnt_verify' }[record.checker.output.final.verdict]), `all ${dev.length} finished dev-set runs keep the checker's verdict`);
  const stuckText = draw(stuck.check);
  assert(stuckText.includes('Your working stops before a final answer, so there’s nothing to mark yet.') && !/Incorrect|Correct|Checked against the original problem/.test(stuckText), 'the result says the working stops early and marks nothing');
  const older = structuredClone(scattered.record);
  delete older.checker.open;
  assert(renderCheck(older).final.open === null, 'checks stored before this still open');

  console.log('\nLines the claim format can’t hold');
  const { multipliesIntegrals, withholdMisread } = require(path.join(BACKEND, 'check', 'run.js'));
  const product = await made(integral, [['= ∫ x dx * ∫ e^x dx', { type: 'antiderivative', basis: 0, result: '0', remaining: [{ coef: '1', integrand: 'x' }, { coef: '1', integrand: 'exp(x)' }] }], ['= (x^2/2) e^x + C', { type: 'antiderivative', basis: 1, result: '(x^2/2)*exp(x)' }]], '(x^2/2)*exp(x)');
  same([states(product.check), ending(product)], [['unverified', 'unverified'], ['incorrect', null, 'Incorrect']], 'a product of two integrals: neither line is flagged, and the wrong final answer still is');
  same(product.check.steps[0].latex, null, 'and the misread expression is never shown: the line appears as typed');
  const outside = await made(integral, [['= x ∫ e^x dx - ∫ (∫ e^x dx) dx', { type: 'antiderivative', basis: 0, result: '0', remaining: [{ coef: 'x', integrand: 'exp(x)' }, { coef: '-1', integrand: 'exp(x)' }] }], ['= x e^x - e^x + C', { type: 'antiderivative', basis: 1, result: 'x*exp(x) - exp(x)' }]], 'x*exp(x) - exp(x)');
  same([states(outside.check), outside.check.final.verdict], [['unverified', 'unverified'], 'correct'], 'x ∫ e^x dx − ∫(∫ e^x dx) dx, which is right, is not flagged');
  same(['∫ x dx * ∫ e^x dx', '(∫ x dx)(∫ e^x dx)', '∫x dx ∫e^x dx', '∫ x dx · ∫ e^x dx', '\\int x\\,dx \\cdot \\int e^x dx', '∫ x dx / ∫ e^x dx', '∫ (∫ e^x dx) dx'].map(multipliesIntegrals), Array(7).fill(true), 'products, quotients and nested integrals are recognised');
  same(['∫ x dx + ∫ e^x dx', '∫ x dx - 2∫ e^x dx', '∫ x dx − (1/2) ∫ e^x dx', '∫ 3x^2 dx = 3 ∫ x^2 dx', 'x e^x - ∫ e^x dx', '\\int x dx - 2 \\cdot \\int x^2 dx', "f'(x) = 2x"].map(multipliesIntegrals), Array(7).fill(false), 'sums, number multiples and rewritten integrals are left alone');
  assert(runs.every((r) => JSON.stringify(withholdMisread(r.parsed)) === JSON.stringify(r.parsed)), `none of the ${runs.length} dev-set transcriptions is changed`);

  console.log('\nRounded decimals');
  const area = { kind: 'definite_integral', expr: '1/x', a: '1', b: '2' };
  const valued = (value) => made(area, [['[ln x] from 1 to 2', { type: 'bracket', basis: 0, var: 'x', a: '1', b: '2', F: 'log(x)' }], ['= ln 2', { type: 'rewrite', basis: 1, result: 'log(2)' }], [`= ${value}`, { type: 'rewrite', basis: 2, result: value }]], value);
  const rounding = async (value) => { const c = (await valued(value)).check; return [states(c)[2], c.final.verdict]; };
  for (const v of ['0.693', '0.69', '0.7', '0.6931472']) same(await rounding(v), ['follows 2', 'correct'], `ln 2 = ${v} is right`);
  for (const v of ['0.695', '0.5', '0.639', '1', '2/3']) same(await rounding(v), ['breaks', 'incorrect'], `ln 2 = ${v} is wrong`);
  const coefficient = async (r) => { const c = (await made({ kind: 'derivative', expr: '2^x' }, [['line', { type: 'derivative', basis: 0, result: r }]], r)).check; return [states(c)[0], c.final.verdict]; };
  same([await coefficient('0.693*2^x'), await coefficient('0.5*2^x'), await coefficient('0.75*2^x')], [['unverified', 'couldnt_verify'], ['breaks', 'incorrect'], ['breaks', 'incorrect']], 'a rounded coefficient is not flagged; a wrong one is');

  console.log('\nLocked copy in the rendered result (criterion 7)');
  const pages = dev.map((d) => draw(d.check)).concat(draw(none), draw(lost));
  const all = pages.join('\n');
  for (const s of [
    'Correct', 'Incorrect', 'Couldn’t verify', 'Checked against the original problem, not against your working.',
    'Checked', 'Breaks here', 'Follows from line 1', 'Follows validly from line 2, so it carries line 2’s error.',
    'This line is a statement about the function, not an expression Ergo can compare. It wasn’t judged right or wrong.',
    'Ergo couldn’t build what this line should be compared with. It wasn’t judged right or wrong.',
    'Breaks at line 2', 'No errors in 3 of 3 checked lines', '1 of 2 lines checked',
    'What this line should be', 'Why it differs', 'Evidence', 'Sign flipped. Your line is exactly the negative of it.',
    'Off by a factor of 2. Your line is twice it.', 'AI transcribes · math.js judges', 'as typed: ', 'Show as typed',
    '1 error, at line 2. Line 3 follows validly from it, so it isn’t flagged again.',
    'All 3 lines checked. Each one follows from the line before it.',
    'No errors in the lines Ergo could check. Line 1 couldn’t be verified, so it has no verdict.',
    'The derivative of ', 'Differentiating it gives ', ', but the integrand is ', 'This line should equal ',
    'It equals the derivative.', 'It equals the value of the problem’s integral.',
  ]) assert(all.includes(s), s);
  assert(/disagrees at \d+ of \d+ sample points · x = 0\.37 · yours -?[\d.]+ · expected -?[\d.]+/.test(all), 'evidence: "disagrees at D of V sample points · x = … · yours … · expected …"');
  const half = (await made({ kind: 'derivative', expr: 'x^2' }, [["f'(x) = x", { type: 'derivative', basis: 0, result: 'x' }]], 'x')).check;
  assert(draw(half).includes('Off by a factor of 2. Your line is half of it.'), 'Off by a factor of 2. Your line is half of it.');
  const differ = (await made({ kind: 'derivative', expr: 'x^3', order: 2 }, [["f'(x) = 3x^2", { type: 'derivative', basis: 0, result: '3*x^2' }], ["f''(x) = 5x", { type: 'derivative', basis: 1, order: 2, result: '5*x' }]], '5*x')).check;
  assert(/Differentiating line 1, .+, gives .+\./.test(draw(differ)), 'Differentiating line N, {g}, gives {g′}.');
  assert(!draw(differ).includes('Why it differs'), 'no "Why it differs" for any other shape (here 5x for 6x)');
  same([M.problemMeta(get('C1')), M.problemMeta(get('W4')), M.problemMeta(get('H6'))], ['calculus · derivative · 3 lines read', 'calculus · antiderivative · 4 lines read', 'calculus · definite integral · 5 lines read'], 'calculus · {kind} · {M} lines read');
  assert(!/undefined|NaN|\[object|null/.test(all) && !renderToStaticMarkup(createElement(CheckResult, { check: get('W4') })).includes('katex-error'), 'nothing unprintable reaches the page');

  console.log('\nCopy around the result');
  const surface = read(APP, 'check', 'CheckSurface.tsx') + read(APP, 'check', 'CheckInput.tsx'); // the input moved to its own file (v5.5.0)
  same([M.LOCKED.checking, M.LOCKED.another, M.LOCKED.hint, M.LOCKED.cta, M.LOCKED.notListed, M.LOCKED.deterministic],
    ['Checking…', 'Check another', 'Just checking an answer? Put it on one line.', 'Check your own working →', 'Not listed in search engines.', 'Every verdict comes from deterministic math, not from an AI.'], 'locked strings on the input, buttons and share page');
  assert(['checking', 'another', 'hint'].every((k) => surface.includes(`LOCKED.${k}`)) && surface.includes('Share this check'), 'and the input and buttons use them');
  same(M.LOCKED.failed, require(path.join(BACKEND, 'check', 'copy.js')).LOCKED.failed, 'the browser’s own failure message equals the server’s');
  const limits = /MAX_PROBLEM_CHARS = (\d+)[\s\S]*MAX_WORKING_CHARS = (\d+)[\s\S]*MAX_WORKING_LINES = (\d+)/.exec(read(BACKEND, 'check', 'routes.js'));
  same(M.LIMITS, { problemChars: +limits[1], workingChars: +limits[2], workingLines: +limits[3] }, 'the limits shown are the limits enforced');

  console.log('\nLanding pricing (§12)');
  const page = read(APP, 'page.tsx');
  for (const s of ['statSuffix="solving"', 'statWord="Unlimited"', 'statSuffix="checking"', '} problems a day, full step-by-step proofs', 'A verification state on every solve — always on the record', '} checks of your own working a month', '}/month independent CAS confirmations', 'Solving, checking your working and the independent CAS check all have free monthly or daily limits.', "'Everything in Free'", "'Unlimited solving'", "'Unlimited checks of your own working'", "'Unlimited independent CAS confirmations'", "'Batch solve, up to 50 problems at a time'", 'Pro lifts every limit. Shared checks stay open to everyone.']) assert(page.includes(s), s);
  assert(!/Free is the whole product|lift the meter|Unmetered/i.test(page), 'the old wording is gone');
  const proCard = /<PricingCard\s+name="Pro"[\s\S]*?\/>/.exec(page)?.[0] || '';
  assert(proCard.includes("'Everything in Free'") && !/step diagnostics|history/i.test(proCard), 'the Pro card lists only what is live and Pro-only (founder, 2026-12-15)');

  console.log('\nBatch solve without Pro');
  const BatchUpsell = require(path.join(APP, 'BatchUpsell.tsx')).default;
  const upsell = renderToStaticMarkup(createElement(BatchUpsell, { loading: false, onUpgrade() {}, onClose() {} }));
  assert(upsell.includes('Batch solve is part of Pro') && upsell.includes('Upgrade to Pro — $12/month'), 'the prompt says it is part of Pro and offers the upgrade');
  const entry = page.slice(0, page.indexOf('aria-label="Batch solve"')).split('\n').slice(-6).join('\n');
  assert(page.includes('aria-label="Batch solve"') && !entry.includes('showBatchUI &&'), 'the sidebar entry is not behind the Pro check');
  assert(/billingStatus && !showBatchUI && batchStage === 'input' && \(\s*<BatchUpsell/.test(page) && /showBatchUI && \(batchStage === 'input' \|\| batchStage === 'review'\)/.test(page), 'the prompt opens without Pro, the batch window only with it');
  const server = read(BACKEND, 'index.js');
  assert(/post\('\/batch\/extract', requirePro,/.test(server) && /post\('\/batch\/solve', requirePro,/.test(server), 'the server still refuses batch without Pro');

  console.log('\nError shapes match the spike');
  const claims = dev.flatMap((d) => [...d.record.checker.output.steps, d.record.checker.output.final]).filter((s) => s.verdict === 'mismatch' && s.shape_claim).map((s) => s.shape_claim);
  for (const [from, to] of [['x^2', '-x^2'], ['x', '2*x'], ['x', 'x/2'], ['x', '3*x'], ['x^2', 'x^2 + 4'], ['sin(x)', 'cos(x)'], ['x*y', '-x*y'], ['2', '3'], ['x', 'x +* 2']]) claims.push({ type: 'equivalence', from, to, vars: [] });
  const off = claims.filter((c) => { const a = classify(c), b = spike.classify(c); return (a ? a.shape : 'insufficient_points') !== b.shape || (a ? a.constant : null) !== b.constant; });
  assert(claims.length > 15 && !off.length, `${claims.length} comparisons, same shape and constant${off.length ? `; differs: ${JSON.stringify(off[0])}` : ''}`);

  console.log('\nShared page (criterion 10)');
  const shared = get('W4');
  global.fetch = async () => ({ status: 200, ok: true, json: async () => ({ check: shared }) });
  const props = { params: Promise.resolve({ hash: 'abcd1234' }) };
  const meta = await SharedCheck.generateMetadata(props);
  same(meta.robots, { index: false, follow: false }, 'robots meta: noindex, nofollow');
  const html = renderToStaticMarkup(await SharedCheck.default(props));
  const text = textOf(html);
  assert(['Where this u-substitution goes wrong: ', 'The working breaks at line 2. ', M.LOCKED.deterministic, M.LOCKED.notListed].every((s) => text.includes(s)) && html.split(M.LOCKED.cta).length === 3, 'title, trust line, footer, and the call to action twice');
  assert(text.includes(draw(shared)), 'the full result, the same as its owner sees');
  assert(!/Share this check|Stop sharing|Check another/.test(text), 'no owner controls');
  const config = require(path.join(ROOT, 'frontend', 'next.config.ts')).default;
  const rules = await config.headers();
  assert(['/c/:path*', '/check-gone'].every((s) => rules.some((r) => r.source === s && r.headers.some((h) => h.key === 'X-Robots-Tag' && h.value === 'noindex, nofollow'))), 'X-Robots-Tag on the shared page and the gone page');
  const { proxy } = require(path.join(ROOT, 'frontend', 'src', 'proxy.ts'));
  const { NextRequest } = webRequire('next/server');
  const visit = async (status) => { global.fetch = async () => { if (!status) throw new Error('down'); return { status }; }; return proxy(new NextRequest('http://localhost/c/abcd1234')); };
  const gone = await visit(410);
  assert(gone.status === 410 && new URL(gone.headers.get('x-middleware-rewrite')).pathname === '/check-gone', 'a link turned off: 410 and the gone page');
  assert((await visit(200)).status === 200 && (await visit(0)).status === 200, 'anything else goes through to the page');

  console.log('\nSidebar and sessions (criterion 11)');
  const now = '2026-12-15T10:00:00.000Z';
  const solveSession = { id: 's1', name: 'Equation, Dec 15', source: 'auto', created_at: now, last_solve_at: now, last_accessed_at: now, solve_count: 1 };
  const reduce = (s, ...actions) => actions.reduce(R.sessionReducer, s);
  let st = reduce(R.initialState, { type: 'SESSIONS_FETCH_SUCCESS', sessions: [solveSession], solves: [] }, { type: 'ACTIVATE_SESSION', sessionId: 's1' }, { type: 'CHECK_INITIATED', nonce: 'n', problemPreview: 'p' });
  same([st.pendingSolves.n.kind, st.pendingSolves.n.optimisticSessionId, R.activeSessionOfKind(st, 'check')], ['check', null, null], 'a check never attaches to an active solve session');
  const saved = (id, over = {}) => ({ type: 'CHECK_RECONCILED', nonce: 'n', display: true, check: { id, cluster_session_id: 'k1', problem_text: 'p', final_verdict: 'correct', first_break_line: null, created_at: now }, session: { id: 'k1', name: 'Calculus, Dec 15', created_at: now, is_new: true }, ...over });
  st = reduce(st, saved('c1'));
  same([Object.keys(st.pendingSolves), st.activeSessionId, st.displayedCheckId, st.displayedSolveId, R.sessionKind(st.sessionsById.k1), R.activeSessionOfKind(st, 'solve')], [[], 'k1', 'c1', null, 'check', null], 'a finished check opens its own session, which no solve attaches to');
  st = reduce(st, { type: 'CHECK_INITIATED', nonce: 'n2', problemPreview: 'q' });
  same(st.pendingSolves.n2.optimisticSessionId, 'k1', 'the next check joins it');
  const second = saved('c2', { nonce: 'n2', session: { id: 'k1', name: 'Calculus, Dec 15', created_at: now, is_new: false } });
  same([R.sessionReducer(st, second).sessionsById.k1.check_count, R.getSessionChecks(R.sessionReducer(st, second), 'k1').length], [2, 2], 'and is counted');
  const left = R.sessionReducer(st, { ...second, display: false });
  same([left.displayedCheckId, Object.keys(left.checksById).length], ['c1', 2], 'one that finishes after you moved on is listed, not opened');
  same(Object.keys(R.sessionReducer(st, { type: 'CHECK_FAILED', nonce: 'n2' }).pendingSolves), [], 'a failed check leaves no row');
  const viewed = reduce(st, { type: 'ACTIVATE_SESSION', sessionId: 's1' }, { type: 'DISPLAY_CHECK', checkId: 'c1' });
  same([viewed.displayedCheckId, viewed.displayedSessionId, viewed.activeSessionId], ['c1', 'k1', 's1'], 'opening an old check is view-only');
  same([M.checkDot('correct', null), M.checkDot('correct', 1), M.checkDot('incorrect', null), M.checkDot('couldnt_verify', null), M.checkDot(null, null)], ['emerald', 'amber', 'amber', 'zinc', 'zinc'], 'verdict dots');
  const colored = fs.readdirSync(path.join(APP, 'check')).filter((f) => /emerald|amber/.test(read(APP, 'check', f).replace(/^\s*\/\/.*$/gm, '')));
  same(colored.sort(), ['CheckResult.tsx', 'model.ts'], 'emerald and amber only where verdicts are drawn');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
