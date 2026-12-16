// Precalculus inside check mode: which prompt reads a problem, the real runner,
// and the real components rendered to HTML, from saved transcriptions. No
// browser, no model call, no database.

'use strict';

const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = path.join(__dirname, '..', '..');
const CHECK = path.join(ROOT, 'backend', 'check');
const APP = path.join(ROOT, 'frontend', 'src', 'app');
const webRequire = createRequire(path.join(ROOT, 'frontend', 'package.json'));

let passed = 0, failed = 0;
const same = (got, want, message) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

const ts = webRequire('typescript');
for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
}
const fontFile = webRequire.resolve('next/font/google');
require.cache[fontFile] = { id: fontFile, filename: fontFile, loaded: true, exports: { DM_Serif_Display: () => ({ className: 'serif' }), JetBrains_Mono: () => ({ className: 'mono' }) } };

process.env.ANTHROPIC_API_KEY = 'stub'; // nothing here calls the model
const { createElement } = webRequire('react');
const { renderToStaticMarkup } = webRequire('react-dom/server');
const katex = webRequire('katex');
const M = require(path.join(APP, 'check', 'model.ts'));
const CheckResult = require(path.join(APP, 'check', 'CheckResult.tsx')).default;
const { runCheck, renderCheck } = require(path.join(CHECK, 'run.js'));
const { route } = require(path.join(CHECK, 'route.js'));
const { print } = require(path.join(CHECK, 'precalc', 'display.js'));

const textOf = (html) => html.replace(/<math[\s\S]*?<\/math>/g, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const draw = (check) => textOf(renderToStaticMarkup(createElement(CheckResult, { check })));

const saved = new Map();
for (const set of ['dev', 'held', 'held2']) {
  const fixtures = require(path.join(ROOT, 'scripts', 'precalc', `${set}.js`)).flatMap((f) => (f.variants ? Object.entries(f.variants).map(([v, [problem, ...lines]]) => ({ id: `${f.id}-${v}`, problem, lines })) : [f]));
  for (const r of require(path.join(ROOT, 'scripts', 'precalc', `results_${set}.json`)).runs) saved.set(r.id, { ...fixtures.find((f) => f.id === r.id), parsed: r.parsed });
}
const reply = (parsed) => async () => ({ parsed: structuredClone(parsed), stop_reason: 'end_turn' });
const OTHER = { problem: { kind: 'other' }, steps: [] };

async function checkOf({ problem, lines, parsed }, calculus = OTHER) {
  const r = await runCheck({ problem, working: lines.join('\n'), segmentPrecalc: reply(parsed), segment: reply(calculus) });
  return { ...r, check: r.record && JSON.parse(JSON.stringify(renderCheck(JSON.parse(JSON.stringify(r.record))))) };
}
const states = (check) => M.rowsOf(check).map((r) => (r.state === 'follows' ? `follows ${r.follows}${r.note ? ' carrying' : ''}` : r.state));

(async () => {
  console.log('\nWhich prompt reads it');
  const spike = [...require(path.join(ROOT, 'scripts', 'spike', 'fixtures.json')), ...require(path.join(ROOT, 'scripts', 'spike', 'fixtures_holdout.json'))];
  same(spike.filter((f) => route(f.problem, f.working.join('\n')).subjects.join() !== 'calculus').map((f) => f.id), [], `all ${spike.length} calculus development problems go straight to the calculus prompt`);
  const first = (p, w = '') => route(p, w).subjects[0];
  same([...saved.values()].filter((f) => !/^O/.test(f.id) && first(f.problem, f.lines.join('\n')) !== 'precalculus').map((f) => f.id), [], 'every precalculus test problem goes to the precalculus prompt');
  for (const p of ['Find dy/dx if x^2 + y^2 = 25', String.raw`$\frac{dy}{dx}$ of $xy = 1$`, "If f(x) = x^3, find f'(2)", "y = x sin x, y' = ?", 'd/dx (x^2)', 'd²y/dx² of x^4', '∫ x dx', String.raw`\int_0^1 x\,dx`, 'Differentiate x^2', 'Integrate x^2']) same(first(p), 'calculus', `calculus: ${p}`);
  for (const p of ["Simplify (x^2 - 1)/(x - 1), don't expand", 'Factor the integer 12x + 18', 'Derive the identity sin^2 x + cos^2 x = 1', 'Verify (1 - cos^2 x)/sin x = sin x']) same(first(p), 'precalculus', `precalculus: ${p}`);
  same(first('x^2 sin x', 'd/dx = 2x sin x + x^2 cos x'), 'calculus', 'calculus notation in the working counts too');
  same([route('x^2 sin x', '').unsure, route('√75 - √12', '').unsure, route('Simplify x + x', '').unsure], [true, true, false], 'a problem with no instruction is marked unsure');

  console.log('\nWhat the student sees');
  const get = async (id, calculus) => checkOf(saved.get(id), calculus);
  const clean = await get('C1-a');
  same([clean.status, states(clean.check), M.finalAnswer(clean.check).pill.label, M.problemMeta(clean.check), M.shareTitle(clean.check)], ['completed', ['checked', 'follows 1'], 'Correct', 'precalculus · 2 lines read', 'This working, checked line by line'], 'correct simplifying');
  same([Object.keys(clean.record.port_hashes), clean.record.problem_kind, clean.record.prompt_sha256.length], [['precalc/checker.js', 'precalc/segment.js'], 'simplify', 64], 'the stored row says which checker and prompt ran');
  const broken = await get('E6-a');
  same([states(broken.check), broken.check.first_break_line, M.finalAnswer(broken.check).pill.label], [['checked', 'follows 1', 'breaks'], 3, 'Incorrect'], 'log(x + 4) split into two logs: breaks at line 3');
  const text = draw(broken.check);
  same(['What this line should be', 'This line should equal', 'Evidence', 'disagrees at', 'Breaks at line 3', '1 error, at line 3.'].filter((s) => !text.includes(s)), [], 'with what it should equal and the evidence');
  const sign = await get('E12-a');
  same(draw(sign.check).includes('Sign flipped. Your line is exactly the negative of it.'), true, 'cos 2x for -cos 2x: says the sign is flipped');
  same(states((await get('E7-c')).check), ['checked', 'breaks', 'follows 2 carrying'], "a line built on the student's own wrong value carries it, and isn't flagged");
  const open = await get('D6');
  same([states(open.check), M.finalAnswer(open.check).pill.label], [['checked'], 'No final answer yet'], '2x(x² - 9): right so far, not finished factoring');
  same([(await get('D14')).check].map((c) => [states(c)[0], c.final.verdict, c.first_break_line]), [['unverified', 'couldnt_verify', null]], '√(x²) = x: no verdict, not a mistake');

  console.log('\nProofs');
  const proof = await get('C9-a');
  same([M.finalAnswer(proof.check).pill.label, draw(proof.check).includes('not against your working')], ['Correct', false], "a good proof: correct, without claiming the working didn't count");
  const bad = await get('E9-a');
  same([states(bad.check).filter((s) => s === 'breaks').length, M.finalAnswer(bad.check).pill.label, draw(bad.check).includes('This doesn’t prove it yet, because a line above doesn’t hold.')], [2, 'Couldn’t verify', true], 'a proof with wrong lines: the approved wording');
  const unsure = structuredClone(saved.get('C9-a'));
  unsure.parsed.steps[1].claim.result = 'q';
  const u = await checkOf(unsure);
  same([M.finalAnswer(u.check).pill.label, draw(u.check).includes('doesn’t hold')], ['Couldn’t verify', false], "a line that couldn't be read is not called wrong");

  console.log('\nFalling back');
  const derivative = { problem: { kind: 'derivative', expr: 'x^2*sin(x)', wrt: 'x', order: 1 }, steps: [{ index: 1, verbatim: '2x sin x + x^2 cos x', claim: { type: 'derivative', basis: 0, order: 1, wrt: 'x', result: '2*x*sin(x) + x^2*cos(x)' } }], final_answer: { result: '2*x*sin(x) + x^2*cos(x)' } };
  const asSimplify = { problem: { kind: 'simplify', expr: 'x^2*sin(x)', positive: [] }, steps: [{ index: 1, verbatim: '2x sin x + x^2 cos x', claim: { type: 'rewrite', basis: 0, result: '2*x*sin(x) + x^2*cos(x)' } }], final_answer: { result: '2*x*sin(x) + x^2*cos(x)' } };
  const lines = ['2x sin x + x^2 cos x'];
  const bare = await checkOf({ problem: 'x^2 sin x', lines, parsed: asSimplify }, derivative);
  same([bare.stats.subject, bare.check.final.verdict, bare.check.first_break_line], ['calculus', 'correct', null], 'no instruction, right as a derivative: not flagged as bad simplifying');
  const told = await checkOf({ problem: 'Simplify x^2 sin x', lines, parsed: asSimplify }, derivative);
  same([told.stats.subject, told.check.final.verdict], ['precalculus', 'incorrect'], 'with "Simplify" written, it is wrong');
  const slope = await checkOf({ problem: 'Find the slope of y = x^2 sin x', lines, parsed: OTHER }, derivative);
  same([slope.stats.subject, slope.check.final.verdict], ['calculus', 'correct'], 'a calculus problem in other words still reaches the calculus checker');
  same((await checkOf({ problem: 'Solve x^2 = 4', lines: ['x = 2'], parsed: OTHER })).status, 'unsupported', 'an equation to solve: not supported yet, no verdict');

  console.log('\nMath on the page');
  same(['sin(30*pi/180)', 'cos(60*pi/180 + 45*pi/180)', 'log(x^2, 2)', 'cbrt(x)', '(x - 2)*(x - 3)/((x - 2)*(x + 2))'].map(print), ['\\sin(30^{\\circ})', '\\cos(60^{\\circ}+45^{\\circ})', '\\log_{2}(x^{2})', '\\sqrt[3]{x}', '\\frac{(x-2)(x-3)}{(x-2)(x+2)}'], 'degrees, log bases and roots read as written');
  const zero = await get('E7-a');
  same(M.evidenceText(zero.check.final.evidence), 'yours −1 · expected 0', 'a value that should be 0 shows as 0, not as 3.9e-16');
  let printed = 0;
  const unreadable = [];
  for (const f of saved.values()) {
    for (const s of f.parsed.steps) {
      for (const e of [s.claim.result, s.claim.lhs, s.claim.rhs, s.claim.expr]) {
        if (!e) continue;
        printed++;
        try { katex.renderToString(print(e), { throwOnError: true }); } catch (err) { unreadable.push(`${f.id} ${e}: ${err.message}`); }
      }
    }
  }
  same(unreadable, [], `all ${printed} saved expressions print`);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
