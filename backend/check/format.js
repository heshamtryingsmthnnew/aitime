// Check mode — display LaTeX for checker output (BRIEF_check_mode.md §4).
//
// Presentation only. Nothing here changes a verdict, and nothing here calls a
// model. Two paths share one printer:
//   - what the student wrote: printed with its structure kept, never simplified;
//   - what the checker compared it with: recomputed with irrational constants
//     kept exact, folding integer and fraction arithmetic only.
// An exact form is shown only after guard() has compared it with the checker's
// own string at the checker's sample points. Otherwise the checker's own string
// is shown, decimals rounded to 6 significant figures.

'use strict';

const { math, SINGLE_VAR_POINTS } = require('./claims');
const { curvePoints } = require('./claims_v2');
const { classify } = require('./shape');

// Same values as claims_v2.js, which does not export them.
const MIN_VALID_POINTS = 4;
const REL_TOL = 1e-6;
const ABS_TOL = 1e-9;
const CONSTANT_SYMBOLS = new Set(['e', 'E', 'pi', 'PI', 'i', 'Infinity', 'NaN', 'true', 'false', 'tau', 'phi']);

// ── Node helpers ────────────────────────────────────────────────────────────

function strip(node) {
  let n = node;
  while (n.isParenthesisNode) n = n.content;
  return n;
}
const isOp = (n, fn) => n.isOperatorNode && n.fn === fn;
const isAdd = (n) => isOp(n, 'add') || isOp(n, 'subtract');
const isFn = (n, name) => n.isFunctionNode && n.fn && n.fn.name === name;

function freeSymbols(node) {
  const names = new Set();
  node.traverse((n, p, parent) => {
    if (!n.isSymbolNode || (parent && parent.isFunctionNode && p === 'fn') || CONSTANT_SYMBOLS.has(n.name)) return;
    names.add(n.name);
  });
  return [...names];
}

const stripC = (s) => String(s).replace(/\s*\+\s*C\s*$/, '');
const parse = (s) => math.parse(stripC(s));

// ── Printer: math.js tree -> LaTeX ──────────────────────────────────────────

const GREEK = new Set(['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'theta', 'lambda', 'mu', 'nu', 'rho', 'sigma', 'tau', 'phi', 'omega', 'pi']);
const FUNCTIONS = {
  log: '\\ln', sin: '\\sin', cos: '\\cos', tan: '\\tan', sec: '\\sec', csc: '\\csc', cot: '\\cot',
  asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh',
};

const parens = (s) => (/\\frac|\\int/.test(s) ? `\\left(${s}\\right)` : `(${s})`);
const bars = (s) => (/\\frac/.test(s) ? `\\left|${s}\\right|` : `|${s}|`);

function texNumber(v, opts) {
  let x = v;
  if (opts.sig && typeof v === 'number' && !Number.isInteger(v)) {
    x = Number(v.toPrecision(opts.sig));
    if (Math.abs(x) < 0.1) return sci(x.toExponential());
  }
  return sci(String(x));
}
function sci(s) {
  const m = /^(-?[\d.]+)e([+-]?\d+)$/.exec(s);
  return m ? `${m[1]}\\times 10^{${Number(m[2])}}` : s;
}

function texSymbol(name) {
  if (name === 'yp') return "y'";
  if (GREEK.has(name)) return `\\${name}`;
  if (name === 'Infinity') return '\\infty';
  return name.length === 1 ? name : `\\mathrm{${name.replace(/_/g, '\\_')}}`;
}

// A logarithm printed without parentheses: ln 2, ln x, ln|u|.
const bareLogArg = (n) => (isFn(n, 'log') && n.args.length === 1 ? strip(n.args[0]) : null);
const isBareLog = (n) => { const a = bareLogArg(n); return !!a && (a.isConstantNode || a.isSymbolNode || isFn(a, 'abs')); };

function texFunction(n, opts) {
  const name = n.fn.name;
  const args = n.args.map((a) => tex(a, { ...opts, inline: false }));
  const first = n.args.length ? strip(n.args[0]) : null;
  if (name === 'sqrt' && args.length === 1) return `\\sqrt{${args[0]}}`;
  if (name === 'cbrt' && args.length === 1) return `\\sqrt[3]{${args[0]}}`;
  if (name === 'nthRoot' && args.length === 2) return `\\sqrt[${args[1]}]{${args[0]}}`;
  if (name === 'abs' && args.length === 1) return bars(args[0]);
  if (name === 'exp' && args.length === 1) {
    return first.isConstantNode && first.value === 1 ? 'e' : `e^{${tex(n.args[0], { ...opts, inline: true })}}`;
  }
  if (name === 'log' && args.length === 2) return `\\log_{${args[1]}}${parens(args[0])}`;
  if (name === 'log10' || name === 'log2') return `\\log_{${name.slice(3)}}${parens(args[0])}`;
  if (isBareLog(n)) return first.isConstantNode || first.isSymbolNode ? `\\ln ${args[0]}` : `\\ln${args[0]}`;
  return `${FUNCTIONS[name] || `\\operatorname{${name}}`}${parens(args.join(', '))}`;
}

function texPow(n, opts) {
  const base = strip(n.args[0]);
  const exp = strip(n.args[1]);
  const e = tex(exp, { ...opts, inline: true });
  const up = exp.isConstantNode && Number.isInteger(exp.value) && exp.value > 0;
  if (up && base.isFunctionNode && base.args.length === 1 && FUNCTIONS[base.fn.name]) {
    return `${FUNCTIONS[base.fn.name]}^{${e}}${parens(tex(base.args[0], { ...opts, inline: false }))}`;
  }
  const b = tex(base, { ...opts, inline: false });
  const plain = (base.isSymbolNode && base.name !== 'yp') || (base.isConstantNode && !/times/.test(b)) || isFn(base, 'abs')
    || (isFn(base, 'exp') && b === 'e');
  return `${plain ? b : parens(b)}^{${e}}`;
}

function factorsOf(node, out = []) {
  const n = strip(node);
  if (isOp(n, 'multiply')) { factorsOf(n.args[0], out); factorsOf(n.args[1], out); } else out.push(n);
  return out;
}

function texMul(node, opts) {
  const items = factorsOf(node).map((n, i) => {
    const s = tex(n, opts);
    return { n, s: isAdd(n) || (i > 0 && s.startsWith('-')) ? parens(s) : s };
  });
  return items.reduce((acc, b, i) => (i === 0 ? b.s : acc + between(items[i - 1], b) + b.s), '');
}

// What to put between two neighbouring factors. A dot only where leaving it
// out would be misread.
function between(a, b) {
  const dot = '\\cdot ';
  if (/^\d/.test(b.s) || /^-?1$/.test(a.s)) return dot;
  if (/^\\frac/.test(b.s)) return dot;
  if (isBareLog(a.n)) {
    const arg = bareLogArg(a.n);
    if (arg.isSymbolNode || (arg.isConstantNode && /^(\(|\\left\()/.test(b.s))) return dot;
    return '\\,';
  }
  if (isFn(a.n, 'sqrt') || isFn(a.n, 'cbrt') || isFn(a.n, 'nthRoot')) return '\\,';
  return /\\[a-zA-Z]+$/.test(a.s) && /^[a-zA-Z]/.test(b.s) ? ' ' : '';
}

function texAdd(n, opts) {
  const minus = n.fn === 'subtract';
  const side = (arg, right) => {
    const inner = strip(arg);
    const s = tex(arg, opts);
    // Brackets the student put around a sum stay; the rest are structural.
    const keep = isAdd(inner) && (arg.isParenthesisNode || (right && minus));
    return keep || (right && s.startsWith('-')) ? parens(s) : s;
  };
  return `${side(n.args[0], false)}${minus ? '-' : '+'}${side(n.args[1], true)}`;
}

function texDiv(n, opts) {
  const simple = (x) => x.isConstantNode || x.isSymbolNode;
  if (opts.inline) {
    const top = strip(n.args[0]);
    const topCore = isOp(top, 'unaryMinus') ? strip(top.args[0]) : top;
    if (simple(topCore) && simple(strip(n.args[1]))) return `${tex(top, opts)}/${tex(n.args[1], opts)}`;
  }
  const o = { ...opts, inline: false };
  // math.js reads -x/y as (-x)/y; write the sign in front, as it was typed.
  if (isOp(n.args[0], 'unaryMinus') && !isAdd(strip(n.args[0].args[0]))) {
    return `-\\frac{${tex(n.args[0].args[0], o)}}{${tex(n.args[1], o)}}`;
  }
  return `\\frac{${tex(n.args[0], o)}}{${tex(n.args[1], o)}}`;
}

// Throws on a node it does not know; callers fall back (see studentTex).
function tex(node, opts = {}) {
  const n = strip(node);
  if (n.isConstantNode) return texNumber(n.value, opts);
  if (n.isSymbolNode) return texSymbol(n.name);
  if (n.isFunctionNode) return texFunction(n, opts);
  if (n.isOperatorNode) {
    switch (n.fn) {
      case 'add': case 'subtract': return texAdd(n, opts);
      case 'multiply': return texMul(n, opts);
      case 'divide': return texDiv(n, opts);
      case 'pow': return texPow(n, opts);
      case 'unaryPlus': return tex(n.args[0], opts);
      case 'unaryMinus': {
        const s = tex(n.args[0], opts);
        return `-${isAdd(strip(n.args[0])) || s.startsWith('-') ? parens(s) : s}`;
      }
      default:
    }
  }
  throw new Error(`no display form for ${n.type} ${n.fn || ''}`);
}

// An expression as the student wrote it. null when it can't be printed: the
// caller then shows the line as typed.
function studentTex(s, opts = {}) {
  if (s === undefined || s === null || String(s).trim() === '') return null;
  let node;
  try { node = parse(s); } catch { return null; }
  try { return tex(node, opts); } catch { /* fall through to math.js's own printer */ }
  try { return node.toTex(); } catch { return null; }
}

// ── Exact arithmetic on fractions ───────────────────────────────────────────

const abs = (n) => (n < 0n ? -n : n);
function gcd(a, b) { let x = abs(a), y = abs(b); while (y) [x, y] = [y, x % y]; return x; }
function rat(n, d = 1n) {
  if (d === 0n) throw new Error('division by zero');
  const g = gcd(n, d) || 1n;
  const s = d < 0n ? -1n : 1n;
  return { n: (s * n) / g, d: (s * d) / g };
}
const ONE = rat(1n);
const rAdd = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
const rMul = (a, b) => rat(a.n * b.n, a.d * b.d);
const rEq = (a, b) => a.n === b.n && a.d === b.d;
const rNeg = (a) => ({ n: -a.n, d: a.d });
function rPow(a, k) {
  if (abs(k) > 64n) throw new Error('power too large to fold');
  return k >= 0n ? rat(a.n ** k, a.d ** k) : rat(a.d ** -k, a.n ** -k);
}
function rOf(value) {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(String(value));
  if (!m) throw new Error(`constant ${value} is not a plain decimal`);
  const frac = m[2] || '';
  return rat(BigInt(m[1] + frac), 10n ** BigInt(frac.length));
}

// ── Folding: sums of { c: fraction, f: [{ b: base, e: sum }] } ──────────────
// Bases: sym, num (a number under a power that isn't a whole number), fn, and
// sum (a bracketed sum). sqrt, log, exp, trig and pi are opaque: never evaluated.

const constSum = (r) => (r.n === 0n ? [] : [{ c: r, f: [] }]);
const ratOf = (sum) => (sum.length === 0 ? rat(0n) : sum.length === 1 && !sum[0].f.length ? sum[0].c : null);
const isWhole = (r) => !!r && r.d === 1n;

function baseKey(b) {
  switch (b.k) {
    case 'sym': return b.name;
    case 'num': return `#${b.v.n}/${b.v.d}`;
    case 'fn': return `${b.name}[${b.args.map(sumKey).join(';')}]`;
    default: return `(${sumKey(b.s)})`;
  }
}
const factorsKey = (f) => f.map((x) => `${baseKey(x.b)}^{${sumKey(x.e)}}`).sort().join('*');
const sumKey = (s) => s.map((t) => `${t.c.n}/${t.c.d}*${factorsKey(t.f)}`).sort().join('+');

function addSums(a, b) {
  const out = [];
  const at = new Map();
  for (const t of [...a, ...b]) {
    const k = factorsKey(t.f);
    if (at.has(k)) { const i = at.get(k); out[i] = { c: rAdd(out[i].c, t.c), f: out[i].f }; } else { at.set(k, out.length); out.push(t); }
  }
  return out.filter((t) => t.c.n !== 0n);
}
const scale = (s, r) => (r.n === 0n ? [] : s.map((t) => ({ c: rMul(t.c, r), f: t.f })));

const asTerm = (s) => (s.length === 1 ? s[0] : { c: ONE, f: [{ b: { k: 'sum', s }, e: constSum(ONE) }] });

function mulTerms(a, b) {
  let c = rMul(a.c, b.c);
  let f = [];
  for (const x of [...a.f, ...b.f]) {
    const k = baseKey(x.b);
    const i = f.findIndex((y) => baseKey(y.b) === k);
    if (i < 0) f.push(x); else f[i] = { b: x.b, e: addSums(f[i].e, x.e) };
  }
  const unwrap = [];
  f = f.filter((x) => {
    const e = ratOf(x.e);
    if (!e) return true;
    if (e.n === 0n) return false;
    if (x.b.k === 'num' && isWhole(e)) { c = rMul(c, rPow(x.b.v, e.n)); return false; }
    if (x.b.k === 'sum' && rEq(e, ONE) && x.b.s.length === 1) { unwrap.push(x.b.s[0]); return false; }
    return true;
  });
  return unwrap.reduce((t, u) => mulTerms(t, u), { c, f });
}

// ±(a + b) opens up; k·(a + b) stays bracketed.
function termToSum(t) {
  if (t.c.n === 0n) return [];
  if (t.f.length === 1 && t.f[0].b.k === 'sum' && rEq(ratOf(t.f[0].e) || rat(0n), ONE) && abs(t.c.n) === 1n && t.c.d === 1n) return scale(t.f[0].b.s, t.c);
  return [t];
}
const mulSums = (a, b) => (!a.length || !b.length ? [] : termToSum(mulTerms(asTerm(a), asTerm(b))));

function powSums(base, exp) {
  const e = ratOf(exp);
  if (e && e.n === 0n) { if (!base.length) throw new Error('0^0'); return constSum(ONE); }
  if (!base.length) { if (e && e.n > 0n) return []; throw new Error('power of zero'); }
  const t = asTerm(base);
  if (isWhole(e)) {
    return termToSum(mulTerms({ c: rPow(t.c, e.n), f: [] }, { c: ONE, f: t.f.map((x) => ({ b: x.b, e: scale(x.e, e) })) }));
  }
  if (!t.f.length) return rEq(t.c, ONE) ? constSum(ONE) : [{ c: ONE, f: [{ b: { k: 'num', v: t.c }, e: exp }] }];
  const single = rEq(t.c, ONE) && t.f.length === 1 && rEq(ratOf(t.f[0].e) || rat(0n), ONE);
  return [{ c: ONE, f: [{ b: single ? t.f[0].b : { k: 'sum', s: base }, e: exp }] }];
}

function fold(node) {
  const n = strip(node);
  if (n.isConstantNode) return constSum(rOf(n.value));
  if (n.isSymbolNode) return [{ c: ONE, f: [{ b: { k: 'sym', name: n.name }, e: constSum(ONE) }] }];
  if (n.isFunctionNode) return [{ c: ONE, f: [{ b: { k: 'fn', name: n.fn.name, args: n.args.map(fold) }, e: constSum(ONE) }] }];
  if (n.isOperatorNode) {
    const a = fold(n.args[0]);
    if (n.fn === 'unaryPlus') return a;
    if (n.fn === 'unaryMinus') return scale(a, rNeg(ONE));
    const b = fold(n.args[1]);
    switch (n.fn) {
      case 'add': return addSums(a, b);
      case 'subtract': return addSums(a, scale(b, rNeg(ONE)));
      case 'multiply': return mulSums(a, b);
      case 'divide': return mulSums(a, powSums(b, constSum(rNeg(ONE))));
      case 'pow': return powSums(a, b);
      default:
    }
  }
  throw new Error(`cannot fold ${n.type} ${n.fn || ''}`);
}

// Back to a math.js tree, in reading order: constants, variables, 2^x with its
// ln 2, bracketed sums, then functions.
const op = (sym, fn, ...args) => new math.OperatorNode(sym, fn, args);
const num = (big) => {
  if (abs(big) > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('integer too large to show exactly');
  return new math.ConstantNode(Number(big));
};

function unfoldRat(r) {
  const top = num(abs(r.n));
  const v = r.d === 1n ? top : op('/', 'divide', top, num(r.d));
  return r.n < 0n ? op('-', 'unaryMinus', v) : v;
}

function unfoldBase(b) {
  switch (b.k) {
    case 'sym': return new math.SymbolNode(b.name);
    case 'num': return unfoldRat(b.v);
    case 'fn': return new math.FunctionNode(new math.SymbolNode(b.name), b.args.map(unfold));
    default: return unfold(b.s);
  }
}

function rank(x, hasNumberPower) {
  const isConst = freeSymbols(unfoldBase(x.b)).length === 0 && freeSymbols(unfold(x.e)).length === 0;
  if (isConst) return hasNumberPower && x.b.k === 'fn' && x.b.name === 'log' ? 4 : 1;
  if (x.b.k === 'sym') return x.b.name === 'yp' ? 2.5 : 2;
  if (x.b.k === 'num') return 3;
  if (x.b.k === 'sum') return 5;
  return x.b.name === 'exp' ? 6 : x.b.name === 'log' ? 8 : 7;
}

function product(coef, factors) {
  const hasNumberPower = factors.some((x) => x.b.k === 'num' && !ratOf(x.e));
  const nodes = factors
    .map((x) => ({ x, r: rank(x, hasNumberPower) }))
    .sort((p, q) => p.r - q.r)
    .map(({ x }) => {
      const e = ratOf(x.e);
      return e && rEq(e, ONE) ? unfoldBase(x.b) : op('^', 'pow', unfoldBase(x.b), e ? unfoldRat(e) : unfold(x.e));
    });
  if (coef !== 1n || !nodes.length) nodes.unshift(num(coef));
  return nodes.reduce((a, b) => op('*', 'multiply', a, b));
}

function unfoldTerm(t) { // absolute value; the sign is written by unfold()
  const below = (x) => { const e = ratOf(x.e); return !!e && e.n < 0n; };
  const top = product(abs(t.c.n), t.f.filter((x) => !below(x)));
  const under = t.f.filter(below).map((x) => ({ b: x.b, e: scale(x.e, rNeg(ONE)) }));
  return t.c.d === 1n && !under.length ? top : op('/', 'divide', top, product(t.c.d, under));
}

function unfold(sum) {
  if (!sum.length) return new math.ConstantNode(0);
  return sum.reduce((acc, t) => {
    const v = unfoldTerm(t);
    const negative = t.c.n < 0n;
    if (!acc) return negative ? op('-', 'unaryMinus', v) : v;
    return negative ? op('-', 'subtract', acc, v) : op('+', 'add', acc, v);
  }, null);
}

const foldRational = (node) => unfold(fold(node));

function exactDerivative(node, wrt, order = 1) {
  let cur = node;
  for (let i = 0; i < order; i++) cur = foldRational(math.derivative(cur, wrt, { simplify: false }));
  return cur;
}

// ── The guard ───────────────────────────────────────────────────────────────

const linePoints = (v) => SINGLE_VAR_POINTS.map((p) => ({ [v]: p }));

function evaluator(node) {
  const compiled = node.compile();
  return (scope) => {
    try { const v = compiled.evaluate({ ...scope }); return typeof v === 'number' && Number.isFinite(v) ? v : null; } catch { return null; }
  };
}

// true only if `node` agrees with the checker's own string everywhere the
// checker's string has a value, at 4 or more of its sample points.
function guard(node, checkerString, points) {
  if (!checkerString || !Array.isArray(points)) return false;
  try {
    const shown = evaluator(node);
    const own = evaluator(math.parse(checkerString));
    let valid = 0;
    for (const p of points) {
      const r = own(p);
      if (r === null) continue;
      const s = shown(p);
      if (s === null || Math.abs(s - r) > Math.max(ABS_TOL, REL_TOL * Math.max(Math.abs(s), Math.abs(r)))) return false;
      valid++;
    }
    return valid >= MIN_VALID_POINTS;
  } catch { return false; }
}

// What the checker compared a line with, as display LaTeX.
//   build()        returns the exact tree (may throw)
//   checkerString  the checker's own string for the same thing, or null
// Returns { latex, exact } or null when the checker has no expression for it.
function referenceTex(build, checkerString, points) {
  if (!checkerString) return null;
  try {
    const node = build();
    if (node && guard(node, checkerString, points)) return { latex: tex(node), exact: true };
  } catch { /* fall back to the checker's own string */ }
  try { return { latex: tex(math.parse(checkerString), { sig: 6 }), exact: false }; } catch { return null; }
}

// A value that only exists as a number: 6 significant figures, true minus sign.
function formatNumber(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return String(Number(v.toPrecision(6))).replace(/-/g, '−');
}

// The same number as LaTeX.
function numberTex(v) {
  const t = formatNumber(v);
  return t && t.replace(/−/g, '-').replace(/e([+-]?)(\d+)$/, (_, sign, n) => `\\times 10^{${sign === '-' ? '-' : ''}${n}}`);
}

// Does this LaTeX need parentheses before something multiplies it?
function hasTopLevelSign(l) {
  let depth = 0, bars = false;
  for (const ch of l) {
    if (ch === '|') { bars = !bars; depth += bars ? 1 : -1; } else if ('{(['.includes(ch)) depth++;
    else if ('})]'.includes(ch)) depth--;
    else if (depth === 0 && (ch === '+' || ch === '-')) return true;
  }
  return false;
}

// ── Display record for one check ────────────────────────────────────────────
// Built once, when the check runs, and stored. Reading a stored check never
// runs math.js again.

const POINT_NAMES = { yp: 'dy/dx' };

// cos(pi/2) evaluates to 6e-17; show it as 0.
const settled = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
function evidence(cmp) {
  const d = cmp && cmp.firstDisagreement;
  if (!d) return null;
  return {
    disagree: cmp.disagree,
    valid: cmp.valid,
    single: !!cmp.single,
    point: Object.entries(d.point).map(([name, v]) => ({ name: POINT_NAMES[name] || name, value: formatNumber(v) })),
    yours: formatNumber(settled(d.student)),
    expected: formatNumber(settled(d.reference)),
  };
}

const present = (v) => v !== undefined && v !== null && String(v).trim() !== '';

function buildDisplay(parsed, checked, lineOfStep) {
  const P = (parsed && parsed.problem) || {};
  const x = P.wrt || 'x';
  const dep = P.dep || 'y';
  const steps = new Map(checked.steps.map((s) => [s.index, s]));
  const points = linePoints(x);
  let curve; // sampled only if an implicit line needs it
  const onCurve = () => {
    if (curve === undefined) { try { curve = curvePoints(parse(P.relation), x, dep); } catch { curve = null; } }
    return curve;
  };

  // "the derivative of R is ..." — R as the checker prepared it (substitutions
  // already mapped back to x). Expressions never contain " is ".
  const differentiated = (compared) => {
    const m = /^the derivative of (.+?) is /.exec(compared || '');
    return m && m[1] !== 'your answer' ? m[1] : null;
  };

  // Exact d/dx of an antiderivative line plus the integrals still left on it.
  function antiderivativeSlope(R, remaining, v) {
    const d = math.derivative(parse(R), v, { simplify: false });
    const rest = (Array.isArray(remaining) ? remaining : []).map((t) => op('*', 'multiply', parse(t.coef ?? '1'), parse(t.integrand)));
    return foldRational(rest.reduce((a, b) => op('+', 'add', a, b), d));
  }

  // The expression a step stands for, as an exact tree: what later lines answer to.
  function standsFor(k) {
    if (Number(k) === 0) return P.kind === 'implicit_derivative' ? null : parse(P.expr);
    const s = steps.get(Number(k));
    const c = s && s.claim;
    if (!c) throw new Error(`no step ${k}`);
    if (s.value_class === 'antider' && c.type === 'parts_apply') return antiderivativeSlope(c.uv, c.remaining, x);
    if (s.value_class === 'antider') return antiderivativeSlope(differentiated(s.compared) || c.result, c.remaining, x);
    if (c.type === 'definite_rewrite') return parse(c.integrand);
    if (present(c.result)) return parse(c.result);
    if (s.shape_claim) return foldRational(parse(s.shape_claim.to));
    throw new Error(`step ${k} has no expression`);
  }

  // ── What the line says ──
  const integral = (g, v) => `\\int ${differential(g, v)}`;
  const differential = (s, v) => { const t = wrapSum(s); return t === '1' ? `d${v}` : `${t}\\,d${v}`; };
  const bound = (s) => studentTex(s, { inline: true });
  const wrapSum = (s) => { const n = parse(s); const t = studentTex(s); return t && isAdd(strip(n)) ? parens(t) : t; };
  const variableOf = (s) => {
    let names = [];
    try { names = freeSymbols(parse(s)); } catch { /* fall through */ }
    return names.length && !names.includes(x) ? names[0] : x;
  };
  function lead(verbatim, order) {
    const t = String(verbatim || '').replace(/[′’]/g, "'");
    const prime = /([A-Za-z])\s*('{1,3})\s*\(\s*([a-z])\s*\)\s*=/.exec(t);
    if (prime) return `${prime[1]}${prime[2]}(${prime[3]})=`;
    if (/(^|[^a-z])y\s*'\s*=/.test(t)) return "y'=";
    if (/dy\s*\/\s*dx\s*=|\\frac\{dy\}\{dx\}\s*=/.test(t)) return '\\frac{dy}{dx}=';
    const fn = order ? null : /(^|[^A-Za-z\\])([fghFGH])\s*\(\s*([a-z])\s*\)\s*=/.exec(t);
    return fn ? `${fn[2]}(${fn[3]})=` : '=';
  }
  const plusC = (verbatim) => (/\+\s*C\b/.test(String(verbatim)) ? '+C' : '');
  function remainingTex(list, first) {
    return (Array.isArray(list) ? list : []).map((t, i) => {
      const g = integral(t.integrand, variableOf(t.integrand));
      const c = studentTex(t.coef ?? '1');
      const body = c === '1' ? g : c === '-1' ? `-${g}` : `${c}${g}`;
      return body.startsWith('-') || (first && i === 0) ? body : `+${body}`;
    }).join('');
  }

  function lineTex(s) {
    const c = s.claim || {};
    const T = (v) => { const t = studentTex(v); if (t === null) throw new Error('unprintable'); return t; };
    switch (c.type) {
      case 'rewrite':
        return s.value_class === 'integrand' ? `=${integral(c.result, variableOf(c.result))}`
          : `${lead(s.verbatim, null)}${T(c.result)}${s.value_class === 'antider' ? plusC(s.verbatim) : ''}`;
      case 'derivative':
        return present(c.of) ? `\\frac{d}{d${c.wrt || x}}\\left[${T(c.of)}\\right]=${T(c.result)}` : `${lead(s.verbatim, 1)}${T(c.result)}`;
      case 'equation': return `${T(c.lhs)}=${T(c.rhs)}`;
      case 'antiderivative':
        return `${present(c.integrand) ? integral(c.integrand, variableOf(c.integrand)) : ''}=${T(c.result)}${remainingTex(c.remaining)}${plusC(s.verbatim)}`;
      case 'parts_setup':
        return `u=${T(c.u)},\\quad dv=${differential(c.dv, x)},\\quad du=${differential(c.du, x)},\\quad v=${T(c.v)}`;
      case 'parts_apply': return `=${T(c.uv)}${remainingTex(c.remaining)}`;
      case 'substitution_setup': {
        const name = c.var || 'u';
        const parts = [`${name}=${T(c.u)}`];
        if (present(c.du)) parts.push(`d${name}=${differential(c.du, x)}`);
        if (Array.isArray(c.x_bounds) && Array.isArray(c.u_bounds) && c.x_bounds.length === 2 && c.u_bounds.length === 2) {
          for (let i = 0; i < 2; i++) parts.push(`${x}=${T(c.x_bounds[i])}\\Rightarrow ${name}=${T(c.u_bounds[i])}`);
        }
        return parts.join(',\\quad ');
      }
      case 'substitution': return `=${integral(c.integrand_u, (steps.get(Number(c.setup))?.claim?.var) || 'u')}`;
      case 'definite_rewrite': return `=\\int_{${bound(c.a)}}^{${bound(c.b)}} ${differential(c.integrand, c.var || x)}`;
      case 'bracket': return `=\\left[${T(c.F)}\\right]_{${bound(c.a)}}^{${bound(c.b)}}`;
      case 'evaluate_bounds': return `=${T(c.result)}`;
      default: return null;
    }
  }

  // ── What the line was compared with (mismatch lines only) ──
  // `template` names a locked §7 sentence when one fits; otherwise null, and
  // the expressions are still here for whatever copy is decided.
  function expectation(s) {
    const c = s.claim || {};
    const sc = s.shape_claim;
    const basis = present(c.basis) ? Number(c.basis) : null;
    const base = { claim: c.type, template: null, basis_line: basis ? lineOfStep(basis) : basis };
    const ref = (build, str, pts = points) => referenceTex(build, str, pts);

    if (c.type === 'derivative') {
      const v = c.wrt || x;
      const pts = linePoints(v);
      if (present(c.of)) {
        const of = differentiated(s.compared);
        return { ...base, basis_line: null, template: 'derivative_of', order: 1, f: studentTex(c.of), expected: ref(() => exactDerivative(parse(of), v), s.reference_expr, pts) };
      }
      if (basis === 0) {
        const order = Number.isInteger(c.order) ? c.order : 1;
        return { ...base, template: 'derivative_of', order, f: studentTex(P.expr), expected: ref(() => exactDerivative(parse(P.expr), v, order), s.reference_expr, pts) };
      }
      const from = steps.get(basis);
      return { ...base, template: 'differentiating_line', order: 1, f: studentTex(from?.claim?.result), expected: ref(() => exactDerivative(parse(from.shape_claim ? from.shape_claim.to : from.claim.result), v), s.reference_expr, pts) };
    }

    const failed = s.subchecks ? s.subchecks.findIndex((q) => q.verdict === 'mismatch') : -1;
    const answersTo = () => {
      const k = steps.get(basis);
      return basis === 0 ? 'problem' : k && k.value_class === 'antider' ? 'derivative_of_line' : 'line';
    };
    if ((c.type === 'antiderivative' || (c.type === 'rewrite' && s.value_class === 'antider')) && sc) {
      if (failed === 1) { // the integral written on the line isn't the one it continues
        return { ...base, part: 'integrand', got: studentTex(c.integrand), expected: ref(() => standsFor(basis), sc.from) };
      }
      return {
        ...base, template: 'antiderivative', integrand_from: present(c.integrand) ? 'this_line' : answersTo(),
        got: ref(() => antiderivativeSlope(differentiated(s.compared) || c.result, c.remaining, sc.vars[0]), sc.to, linePoints(sc.vars[0])),
        expected: ref(() => (present(c.integrand) ? parse(c.integrand) : standsFor(basis)), sc.from, linePoints(sc.vars[0])),
      };
    }
    if (c.type === 'bracket' && sc) {
      const v = sc.vars[0];
      return {
        ...base, template: 'antiderivative', integrand_from: answersTo(),
        got: ref(() => exactDerivative(parse(c.F), v), sc.to, linePoints(v)),
        expected: ref(() => standsFor(basis), sc.from, linePoints(v)),
      };
    }
    if (c.type === 'parts_setup' && sc) {
      const part = ['du', 'dv', 'u_dv'][failed] || null;
      const build = { du: () => exactDerivative(parse(c.u), x), dv: () => parse(c.dv), u_dv: () => standsFor(basis) }[part];
      const got = { du: () => parse(c.du), dv: () => exactDerivative(parse(c.v), x), u_dv: () => foldRational(op('*', 'multiply', parse(c.u), parse(c.dv))) }[part];
      return { ...base, part, got: ref(got, sc.to), expected: ref(build, sc.from) };
    }
    if (c.type === 'parts_apply' && sc) {
      const setup = steps.get(Number(c.setup))?.claim || {};
      const part = failed === 0 ? 'uv' : 'remaining';
      const build = part === 'uv' ? () => op('*', 'multiply', parse(setup.u), parse(setup.v))
        : () => op('-', 'unaryMinus', op('*', 'multiply', parse(setup.v), parse(setup.du)));
      return { ...base, basis_line: lineOfStep(Number(c.setup)), part, expected: ref(() => foldRational(build()), sc.from) };
    }
    if (c.type === 'substitution_setup') {
      const isDu = failed === 0 && present(c.du);
      return { ...base, part: isDu ? 'du' : 'bounds', expected: isDu && sc ? ref(() => exactDerivative(parse(c.u), x), sc.from) : null };
    }
    if (c.type === 'substitution' && sc) {
      return { ...base, got: ref(() => foldRational(parse(sc.to)), sc.to), expected: ref(() => standsFor(basis), sc.from) };
    }
    if (c.type === 'rewrite' && sc) {
      return { ...base, expected: ref(() => standsFor(basis), sc.from, linePoints(sc.vars[0])) };
    }
    if (c.type === 'equation' && P.kind === 'implicit_derivative') {
      const m = /^this line gives dy\/dx = (.+); .+ gives dy\/dx = (.+)$/.exec(s.compared || '');
      const own = (str) => (str && str !== '(numeric)' ? ref(() => foldRational(parse(str)), str, onCurve()) : null);
      return { ...base, part: 'slope', got: m ? own(m[1]) : null, expected: m ? own(m[2]) : null };
    }
    // Numeric comparisons (definite integrals, bounds) and y = ... equations
    // have no expression to show; the evidence carries the values.
    return base;
  }

  function finalExpectation(f) {
    const order = Number.isInteger(P.order) && P.order >= 1 ? P.order : 1;
    const result = f.result;
    switch (P.kind) {
      case 'derivative':
        return { template: null, kind: P.kind, order, f: studentTex(P.expr), expected: f.shape_claim ? referenceTex(() => exactDerivative(parse(P.expr), x, order), f.shape_claim.from, points) : null };
      case 'antiderivative':
        return {
          template: 'antiderivative', kind: P.kind,
          got: f.shape_claim ? referenceTex(() => exactDerivative(parse(result), x), f.shape_claim.to, points) : null,
          expected: f.shape_claim ? referenceTex(() => parse(P.expr), f.shape_claim.from, points) : null,
        };
      case 'implicit_derivative': {
        const m = /dy\/dx = −F_x\/F_y = (.+)$/.exec(f.compared || '');
        return { template: null, kind: P.kind, expected: m && m[1] !== '(numeric)' ? referenceTex(() => foldRational(parse(m[1])), m[1], onCurve()) : null };
      }
      case 'definite_integral':
        return { template: null, kind: P.kind, value: f.firstDisagreement ? formatNumber(f.firstDisagreement.reference) : null };
      default: return null;
    }
  }

  function problemTex() {
    const e = studentTex(P.expr);
    switch (P.kind) {
      case 'derivative': {
        const n = Number.isInteger(P.order) && P.order > 1 ? `^{${P.order}}` : '';
        return e && `\\frac{d${n}}{d${x}${n}}\\left[${e}\\right]`;
      }
      case 'antiderivative': return e && integral(P.expr, x);
      case 'definite_integral': return e && `\\int_{${bound(P.a)}}^{${bound(P.b)}} ${differential(P.expr, x)}`;
      case 'implicit_derivative': { const r = studentTex(P.relation); return r && `${r}=0`; }
      default: return null;
    }
  }

  // ── "This line should equal …" ──
  // Used when no other sentence fits. The expression is shown the way the line
  // writes it: as an integral, as du = …, and so on.
  function shown(e, s) {
    const l = e.expected && e.expected.latex;
    const c = s.claim || {};
    const u = c.var || 'u';
    if (!l) {
      const d = s.firstDisagreement;
      if (!d || !s.single) return null;
      const n = numberTex(d.reference);
      return n && e.part === 'bounds' ? `${u}=${n}` : n;
    }
    const g = hasTopLevelSign(l) ? parens(l) : l;
    const diff = g === '1' ? `d${x}` : `${g}\\,d${x}`;
    if (c.type === 'parts_setup') return e.part === 'u_dv' ? `u\\,dv=${diff}` : e.part === 'dv' ? `\\frac{dv}{d${x}}=${l}` : `du=${diff}`;
    if (c.type === 'parts_apply') return e.part === 'uv' ? `uv=${l}` : `\\int ${diff}`;
    if (c.type === 'substitution_setup') return `d${u}=${diff}`;
    if (c.type === 'substitution' || e.part === 'integrand' || (c.type === 'rewrite' && s.value_class === 'integrand')) return `\\int ${diff}`;
    if (e.part === 'slope') return `\\frac{d${dep}}{d${x}}=${l}`;
    return l;
  }
  function describe(build, s) {
    const e = build(s);
    return e && (e.template ? e : { ...e, shown: shown(e, s) });
  }

  // Display must never cost a student their verdict: anything that can't be
  // printed becomes null, and the UI shows the line as typed.
  const safe = (fn) => { try { return fn() ?? null; } catch { return null; } };
  const definition = P.definitions && present(P.definitions.y) ? safe(() => `y=${studentTex(P.definitions.y)}`) : null;

  return {
    problem: { kind: P.kind, order: Number.isInteger(P.order) ? P.order : 1, latex: safe(problemTex), definition, text: String(P.relation ?? P.expr ?? '') || null },
    steps: checked.steps.map((s) => ({
      index: s.index,
      latex: safe(() => lineTex(s)),
      expectation: s.verdict === 'mismatch' ? safe(() => describe(expectation, s)) : null,
      shape: s.verdict === 'mismatch' ? safe(() => classify(s.shape_claim)) : null,
      evidence: s.verdict === 'mismatch' ? safe(() => evidence(s)) : null,
    })),
    final: {
      latex: safe(() => studentTex(checked.final.result)),
      expectation: checked.final.verdict === 'mismatch' ? safe(() => describe(finalExpectation, checked.final)) : null,
      evidence: checked.final.verdict === 'mismatch' ? safe(() => evidence(checked.final)) : null,
    },
  };
}

module.exports = { buildDisplay, evidence, studentTex, referenceTex, exactDerivative, foldRational, guard, formatNumber, linePoints, tex };
