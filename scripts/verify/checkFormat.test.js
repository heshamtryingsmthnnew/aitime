// Display LaTeX for check mode (BRIEF_check_mode.md §4): constants stay exact,
// nothing is shown that the checker didn't compare, and the LaTeX printed means
// what the expression means (read back by a small LaTeX reader written here,
// independent of the printer).

'use strict';

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const { checkWork, math } = require(path.join(ROOT, 'backend', 'check', 'claims_v2.js'));
const F = require(path.join(ROOT, 'backend', 'check', 'format.js'));

let passed = 0, failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}
const flat = (s) => String(s).replace(/\\[,;! ]/g, '').replace(/\s+/g, '');

// ── LaTeX reader: evaluates the subset the printer writes ───────────────────
function evalTex(src, scope) {
  const toks = src.match(/\\[a-zA-Z]+|\\[,;! ]|\d+(?:\.\d+)?|[a-zA-Z]'?|[^\s]/g).filter((t) => !/^\\[,;! ]$|^\\left$|^\\right$/.test(t));
  let i = 0;
  const peek = () => toks[i];
  const need = (t) => { if (toks[i] !== t) throw new Error(`expected ${t}, got ${toks[i]} in ${src}`); i++; };
  const group = () => { need('{'); const v = sum(); need('}'); return v; };
  const FN = { '\\sin': Math.sin, '\\cos': Math.cos, '\\tan': Math.tan, '\\sec': (v) => 1 / Math.cos(v), '\\csc': (v) => 1 / Math.sin(v), '\\cot': (v) => 1 / Math.tan(v), '\\arcsin': Math.asin, '\\arccos': Math.acos, '\\arctan': Math.atan, '\\sinh': Math.sinh, '\\cosh': Math.cosh, '\\tanh': Math.tanh };
  let bars = 0;
  function sum() {
    let v = product();
    while (peek() === '+' || peek() === '-') v = toks[i++] === '+' ? v + product() : v - product();
    return v;
  }
  function product() {
    let sign = 1;
    while (peek() === '-' || peek() === '+') if (toks[i++] === '-') sign = -sign;
    let v = power();
    for (;;) {
      const t = peek();
      if (t === '\\cdot' || t === '\\times') { i++; v *= power(); } else if (t === '/') { i++; v /= power(); } else if (t === undefined || ['+', '-', ')', '}', ']', ','].includes(t) || (t === '|' && bars > 0)) return sign * v;
      else v *= power();
    }
  }
  function power() {
    const b = atom();
    if (peek() !== '^') return b;
    i++;
    return b ** group();
  }
  function atom() {
    const t = toks[i++];
    if (/^\d/.test(t)) return Number(t);
    if (t === '(') { const b = bars; bars = 0; const v = sum(); need(')'); bars = b; return v; }
    if (t === '|') { bars++; const v = sum(); need('|'); bars--; return Math.abs(v); }
    if (t === '\\frac') { const b = bars; bars = 0; const n = group(); const d = group(); bars = b; return n / d; }
    if (t === '\\sqrt') {
      let n = 2;
      if (peek() === '[') { i++; n = sum(); need(']'); }
      const v = group();
      return n === 2 ? Math.sqrt(v) : n % 2 && v < 0 ? -((-v) ** (1 / n)) : v ** (1 / n);
    }
    if (t === '\\pi') return Math.PI;
    if (t === '\\ln' || FN[t]) {
      let p = 1;
      if (peek() === '^') { i++; p = group(); }
      return (t === '\\ln' ? Math.log(atom()) : FN[t](atom())) ** p;
    }
    if (t === 'e') return Math.E;
    if (t === "y'") return scope.yp;
    if (/^[a-zA-Z]$/.test(t) && t in scope) return scope[t];
    throw new Error(`can't read ${t} in ${src}`);
  }
  const v = sum();
  if (i !== toks.length) throw new Error(`stopped at ${toks[i]} in ${src}`);
  return v;
}

const SCOPES = [0.37, 0.83, 1.29, 2.17, 3.41].map((v, k) => Object.fromEntries(['x', 'y', 'u', 'v', 't', 'yp', 'C', 'a', 'b', 'w', 'z', 's', 'r'].map((n, j) => [n, v + 0.113 * j * (k + 1)])));
// -> null when the LaTeX means the expression, else why not
function roundTrip(latex, expr) {
  const own = math.compile(String(expr).replace(/\s*\+\s*C\s*$/, ''));
  let valid = 0;
  for (const s of SCOPES) {
    let r;
    try { r = own.evaluate({ ...s }); } catch (e) { return e.message; }
    if (typeof r !== 'number' || !Number.isFinite(r)) continue;
    let got;
    try { got = evalTex(latex, s); } catch (e) { return e.message; }
    if (!(Math.abs(got - r) <= 1e-5 * Math.max(1, Math.abs(r)))) return `${latex} reads as ${got}, not ${r}`;
    valid++;
  }
  return valid ? null : 'no valid point';
}

const derivative = (expr, order = 1) => {
  let own = math.parse(expr);
  for (let i = 0; i < order; i++) own = math.derivative(own, 'x');
  return { own: own.toString(), ref: F.referenceTex(() => F.exactDerivative(math.parse(expr), 'x', order), own.toString(), F.linePoints('x')) };
};

console.log('\nExact references');
for (const [expr, want] of [
  ['sqrt(2)*x^2', '2\\sqrt{2}\\,x'],
  ['2^x', '2^{x}\\ln 2'],
  ['sin(pi*x)', '\\pi\\cos(\\pi x)'],
  ['log(2)*x^2', '2\\ln 2\\,x'],
]) {
  const { ref } = derivative(expr);
  assert(ref.exact && flat(ref.latex) === flat(want), `d/dx ${expr} -> ${ref.latex}`);
}
{
  const { ref } = derivative('x*(2*x+3)^5');
  const s = flat(ref.latex);
  assert(ref.exact && s.includes('(2x+3)^{5}') && s.includes('10x(2x+3)^{4}') && !s.includes('.'), `d/dx x*(2*x+3)^5 -> ${ref.latex}`);
}

console.log("\nThe student's own expressions keep their form");
for (const [expr, want] of [
  ['pi/4', '\\frac{\\pi}{4}'], ['2/3', '\\frac{2}{3}'], ['exp(1)', 'e'], ['x*exp(x)', 'xe^{x}'], ['2*x', '2x'],
  ['(8 + 2) - (0 + 0)', '(8+2)-(0+0)'], ['2*x + 3*x', '2x+3x'], ['sqrt(2)*x', '\\sqrt{2}\\,x'],
]) assert(flat(F.studentTex(expr)) === flat(want), `${expr} -> ${F.studentTex(expr)}`);
assert(F.studentTex('2 +* x') === null, 'unreadable text prints nothing (the page shows the line as typed)');

console.log('\nThe guard');
{
  const points = F.linePoints('x');
  const wrong = F.referenceTex(() => math.parse('3*x'), '2.8284271247461903 * x', points);
  assert(!wrong.exact && flat(wrong.latex) === '2.82843x', `an exact form that disagrees is dropped -> ${wrong.latex}`);
  const threw = F.referenceTex(() => { throw new Error('no'); }, '2 * x', points);
  assert(!threw.exact && flat(threw.latex) === '2x', "an exact form that can't be built falls back to the checker's string");
  assert(F.referenceTex(() => math.parse('2*x'), null, points) === null, "no checker string: nothing is shown");
  assert(!F.referenceTex(() => math.parse('log(x)'), 'log(abs(x))', [-1, -2, 1, 2, 3, 4].map((x) => ({ x }))).exact, "an exact form with no value where the checker's has one is dropped");
  assert(F.formatNumber(-0.4672071) === '−0.467207', 'evidence numbers: 6 significant figures, true minus sign');
}

console.log('\nPrinted LaTeX means the same as the expression');
{
  const hard = ['-x^2', '(-x)^2', '(x+1)^2*(x-1)', 'x-(x+1)', 'x-(x-1)', '-(x+1)', '2*(-x)', 'x/(y/u)', '(x/y)/u', 'x*(1/x)', '2^3*x', '2*3*x', '(2*x)^3', '2^(x+1)',
    'x^(1/2)', 'x^(-2)', '(x^2)^3', 'x^2^u', 'e^x', 'e^(-x^2/2)', 'exp(x)^2', 'sin(x)^2', 'sin(x)^(-1)', 'sin(x^2)', 'log(x)^2', 'log(x)*x', 'log(2)*(x+1)', 'log(2)*3', 'log(x)*log(x)',
    'log(abs(x))*x', 'abs(x)*abs(y)', 'abs(x-3)^3', 'x*sqrt(x)*y', 'sqrt(x+1)/x', 'cbrt(x)*x', 'nthRoot(x,5)', 'pi*x', '2*pi', 'pi^2*x', '1/(2*sqrt(x))', '-1/x^2', '-(x/y)', '(-x)/y',
    'x^(2/3)*2', '-x*-y', 'x*y^2*yp', 'yp^2', '1e-7*x', '2.5*10^3*x', 'sec(x)*tan(x)', 'atan(x)/(1+x^2)', 'sinh(x)*cosh(x)', 'x^x*(log(x)+1)', '-2^x', '(x-1)/(x+1)*x', 'x*5', '(1/2)*(4*x+1)^(-1/2)*4'];
  const bad = hard.map((e) => [e, roundTrip(F.studentTex(e), e)]).filter(([, why]) => why);
  assert(!bad.length, `${hard.length} awkward expressions${bad.length ? ` — ${JSON.stringify(bad)}` : ''}`);

  const funcs = ['x^3-2*x', 'sqrt(2)*x^2', '2^x', '3^(2*x)', 'x^x', 'sin(pi*x)', 'x^2*sin(x)', 'exp(x)*cos(x)', 'exp(-x^2/2)', 'x*exp(-x)', 'log(x)/x', 'log(x^2+1)', 'log(abs(2*x+1))', 'x^2/(x+1)', '(2*x+1)/(3*x-2)',
    'sqrt(4*x+1)', 'x*sqrt(1-x^2/100)', 'atan(x)', 'asin(x/9)', 'tan(3*x)', 'sec(x)', 'cot(x)', 'x^(1/3)', 'x^(-5/2)', '(x^2+1)^10', 'x*(2*x+3)^5', 'sin(cos(x))', 'sin(x)^3', 'log(log(x+3))', 'exp(exp(x/4))', 'pi^x', 'e^x*x^2', 'x*log(2)+sqrt(3)/x', 'cosh(2*x)', '7'];
  const refs = [];
  for (const f of funcs) for (const n of [1, 2]) refs.push({ name: `${f} (order ${n})`, ...derivative(f, n) });
  const wrong = refs.map((r) => [r.name, r.ref ? roundTrip(r.ref.latex, r.own) : 'nothing shown']).filter(([, why]) => why);
  assert(!wrong.length, `${refs.length} derivatives${wrong.length ? ` — ${JSON.stringify(wrong)}` : ''}`);
  const inexact = refs.filter((r) => r.ref && !r.ref.exact).map((r) => r.name);
  assert(!inexact.length, `all ${refs.length} are shown exactly${inexact.length ? ` — ${inexact.join('; ')}` : ''}`);
  const long = refs.filter((r) => r.ref && /\d{7,}/.test(r.ref.latex.replace('.', ''))).map((r) => r.name);
  assert(!long.length, `no digit run of 7 or more${long.length ? ` — ${long.join('; ')}` : ''}`);
}

console.log('\nThe stored development transcriptions, end to end');
{
  const runs = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'spike', 'results_v2_refreeze.json'), 'utf8')).runs;
  const bad = [], unprinted = [], inexact = [], longRuns = [];
  let lines = 0, cards = 0;
  for (const run of runs) {
    const checked = checkWork(run.parsed);
    const display = F.buildDisplay(run.parsed, checked, (i) => i);
    const rows = [...display.steps.map((s, i) => ({ s, name: `${run.id} step ${i + 1}`, verdict: checked.steps[i].verdict, typed: checked.steps[i].claim })), { s: display.final, name: `${run.id} final`, verdict: checked.final.verdict, typed: checked.final }];
    for (const { s, name, verdict, typed } of rows) {
      // Statements ("Product rule: …") carry no expression: shown as typed.
      if (typed && typed.type !== 'none') { lines++; if (!s.latex) unprinted.push(name); }
      if (verdict !== 'mismatch') continue;
      cards++;
      if (!s.expectation || !s.evidence) { bad.push(`${name}: no card`); continue; }
      const texts = [s.expectation.f, s.expectation.got, s.expectation.expected].filter(Boolean);
      for (const t of texts) {
        if (typeof t === 'object' && t.exact === false) inexact.push(name);
        if (/\d{7,}/.test((t.latex ?? String(t)).replace('.', ''))) longRuns.push(name);
      }
    }
  }
  assert(runs.length === 29 && cards > 0, `${runs.length} transcriptions, ${lines} lines, ${cards} mismatches`);
  assert(!unprinted.length, `every line with an expression has LaTeX${unprinted.length ? ` — ${unprinted.join('; ')}` : ''}`);
  assert(!bad.length, `every mismatch has an expectation and evidence${bad.length ? ` — ${bad.join('; ')}` : ''}`);
  assert(!inexact.length, `every reference is exact${inexact.length ? ` — ${inexact.join('; ')}` : ''}`);
  assert(!longRuns.length, `no digit run of 7 or more${longRuns.length ? ` — ${longRuns.join('; ')}` : ''}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
