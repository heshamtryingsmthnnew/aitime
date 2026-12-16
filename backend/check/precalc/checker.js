// Precalculus, first half: working where every line equals the one before it
// (simplify, expand, factor, log and exponent rules, trig identities, exact
// values). Same split as calculus: the model transcribes and points to the line
// a line continues from; math.js alone decides.
//
// Never a false flag: a line is 'mismatch' only when it was compared with the
// right thing and clearly differs. Anything doubtful is 'unverifiable'.

'use strict';

const math = require('mathjs');
const { isRoundingOf } = require('../rounding');

const KINDS = ['simplify', 'expand', 'factor', 'evaluate', 'identity'];
const REL_TOL = 1e-6;
const ABS_TOL = 1e-9;
const MIN_VALID = 4;
const MIN_DISAGREE = 2;
const CONSTANTS = new Set(['e', 'pi', 'i']);

const POSITIVE = [0.37, 0.83, 1.13, 1.71, 2.29, 2.93, 3.41, 4.17, 5.39, 7.21, 9.83, 0.13, 0.61];
const NEGATIVE = [-0.31, -0.71, -1.53, -2.47, -3.89, -6.31, -0.17];

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Unverifiable extends Error {
  constructor(rule, message) {
    super(message);
    this.rule = rule;
  }
}

// ── Expressions ─────────────────────────────────────────────────────────────

function parse(text, what) {
  if (text === undefined || text === null || String(text).trim() === '') throw new Unverifiable('missing', `${what} missing`);
  let node;
  try {
    node = math.parse(String(text));
  } catch (e) {
    throw new Unverifiable('parse', `${what} doesn't parse: ${e.message}`);
  }
  const notAnExpression = node.filter((n) => n.isAssignmentNode || n.isFunctionAssignmentNode || n.isRelationalNode || n.isBlockNode || (n.isOperatorNode && /^(?:==|!=|<|>|<=|>=)$/.test(n.op)));
  if (notAnExpression.length) throw new Unverifiable('parse', `${what} is not an expression`);
  return node;
}

const isFunctionName = (path, parent) => Boolean(parent && parent.isFunctionNode && path === 'fn');

function symbols(node) {
  const names = new Set();
  node.traverse((n, path, parent) => {
    if (n.isSymbolNode && !isFunctionName(path, parent) && !CONSTANTS.has(n.name)) names.add(n.name);
  });
  return [...names];
}

const usesI = (node) => node.filter((n) => n.isSymbolNode && n.name === 'i').length > 0;

const substitute = (node, map) =>
  node.transform((n, path, parent) => (n.isSymbolNode && !isFunctionName(path, parent) && Object.hasOwn(map, n.name) ? new math.ParenthesisNode(map[n.name]) : n));

const canonical = (node) => {
  try {
    return math.simplify(node).toString();
  } catch {
    return node.toString();
  }
};

// -> (scope) => { re, im } | null. A non-real value counts only when the
// student is working with i; otherwise it means "outside the domain".
function evaluator(node) {
  const code = node.compile();
  const complexOk = usesI(node);
  return (scope) => {
    let v;
    try {
      v = code.evaluate({ ...scope });
    } catch {
      return null;
    }
    if (typeof v === 'number') return Number.isFinite(v) ? { re: v, im: 0 } : null;
    if (v && v.isComplex && Number.isFinite(v.re) && Number.isFinite(v.im)) return complexOk || Math.abs(v.im) < 1e-12 ? { re: v.re, im: v.im } : null;
    return null;
  };
}

// ── Comparison ──────────────────────────────────────────────────────────────

const size = (z) => Math.hypot(z.re, z.im);
const near = (a, b) => Math.hypot(a.re - b.re, a.im - b.im) <= Math.max(ABS_TOL, REL_TOL * Math.max(size(a), size(b)));
const isNegativeOf = (a, b) => near(a, { re: -b.re, im: -b.im });
const shown = (z) => (z.im ? `${z.re} + ${z.im}i` : z.re);

function pointsFor(vars, positive) {
  if (!vars.length) return [{}];
  if (vars.length === 1) return [...POSITIVE, ...(positive.has(vars[0]) ? [] : NEGATIVE)].map((v) => ({ [vars[0]]: v }));
  const rand = mulberry32(0x5eed2026);
  const draw = (signed) =>
    Object.fromEntries(
      vars.map((v) => {
        const n = Number((rand() * (signed ? 5 : 6) + 0.15).toFixed(4));
        return [v, signed && !positive.has(v) && rand() < 0.6 ? -n : n];
      }),
    );
  return [...Array.from({ length: 14 }, () => draw(false)), ...Array.from({ length: 12 }, () => draw(true))];
}

function compare(student, reference, vars, positive) {
  const s = evaluator(student);
  const r = evaluator(reference);
  const points = pointsFor(vars, positive);
  const seen = [];
  for (const point of points) {
    const a = s(point);
    const b = r(point);
    if (a && b) seen.push({ point, a, b, ok: near(a, b), positive: Object.values(point).every((v) => v > 0) });
  }
  const off = seen.filter((p) => !p.ok);
  const out = {
    valid: seen.length,
    disagree: off.length,
    points: points.length,
    single: !vars.length,
    firstDisagreement: off[0] ? { point: off[0].point, student: shown(off[0].a), reference: shown(off[0].b) } : null,
  };
  if (out.single) return { verdict: seen.length ? (off.length ? 'mismatch' : 'verified') : 'unverifiable', ...out };
  if (seen.length < MIN_VALID) return { verdict: 'unverifiable', rule: 'few_points', ...out };
  if (!off.length) return { verdict: 'verified', ...out };
  if (off.length < MIN_DISAGREE) return { verdict: 'unverifiable', rule: 'inconclusive', ...out };
  // sqrt(x^2) = x and its relatives: right under the usual "assume positive",
  // wrong without it. Left unmarked instead of flagged.
  const agree = seen.length - off.length;
  const onlyNegatives = seen.filter((p) => p.positive).length >= MIN_VALID && off.every((p) => !p.positive);
  const onlySigns = agree >= MIN_DISAGREE && off.every((p) => isNegativeOf(p.a, p.b));
  if (onlyNegatives || onlySigns) return { verdict: 'unverifiable', rule: 'depends_on_sign', ...out };
  return { verdict: 'mismatch', ...out };
}

// ── Problem ─────────────────────────────────────────────────────────────────

// Problems about named functions, like f(g(x)) or f(x + h): writing them as one
// expression means doing the student's first step for them, and the model did
// exactly that in testing. Decided here from the typed text, not by the model.
function usesNamedFunction(text) {
  const t = String(text || '').replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°');
  return /(?:^|[^a-zA-Z\\])[fgh]\s*(?:\\left\s*)?\(|\\circ|∘/.test(t);
}

function readProblem(p, text) {
  const P = { ok: false, summary: p || null, kind: p && p.kind, positive: new Set(Array.isArray(p && p.positive) ? p.positive.map(String) : []) };
  try {
    if (usesNamedFunction(text)) throw new Unverifiable('kind', 'problem is about a named function');
    if (!KINDS.includes(P.kind)) throw new Unverifiable('kind', `problem kind "${P.kind}" is not checkable here`);
    if (P.kind === 'identity') {
      P.expr = parse(p.lhs, 'left side');
      P.other = parse(p.rhs, 'right side');
    } else {
      P.expr = parse(p.expr, 'problem expression');
    }
    P.vars = [...new Set([...symbols(P.expr), ...(P.other ? symbols(P.other) : [])])];
    if (P.kind === 'evaluate' && P.vars.length) throw new Unverifiable('scope', `value problem contains ${P.vars.join(', ')}`);
    // A misread or false identity has no reliable reference.
    if (P.other && compare(P.other, P.expr, P.vars, P.positive).verdict === 'mismatch') throw new Unverifiable('identity', 'the two sides of the problem differ as transcribed');
    P.ok = true;
  } catch (e) {
    if (!(e instanceof Unverifiable)) throw e;
    P.reason = e.message;
  }
  return P;
}

// ── Lines ───────────────────────────────────────────────────────────────────

function prep(text, what, ctx) {
  const node = substitute(parse(text, what), ctx.lets);
  const extra = symbols(node).filter((v) => !ctx.P.vars.includes(v));
  if (extra.length) throw new Unverifiable('scope', `${what} uses ${extra.join(', ')}, which the problem doesn't have`);
  return node;
}

function judge(text, student, reference, ctx) {
  const cmp = compare(student, reference, ctx.P.vars, ctx.P.positive);
  if (cmp.verdict !== 'mismatch') return cmp;
  const { student: a, reference: b } = cmp.firstDisagreement;
  if (cmp.single && typeof a === 'number' && typeof b === 'number' && isRoundingOf(text, a, b)) return { ...cmp, verdict: 'verified', disagree: 0, firstDisagreement: null, rounded: true };
  // Working carried on from a rounded number drifts a little. That isn't a mistake.
  if (/\.\d{2}/.test(text) && Math.abs(a - b) <= 0.01 * Math.max(Math.abs(a), Math.abs(b))) return { ...cmp, verdict: 'unverifiable', rule: 'rounding' };
  return cmp;
}

// The student wrote a wrong side fact (already flagged) and then used it. Put
// their own fact into the reference: if the line follows from it, it is right.
// If that doesn't explain the line, it may still be a consequence, so no flag.
function afterWrongFact(text, student, from, cmp, ctx) {
  const key = (n) => bare(n).toString({ parenthesis: 'auto' });
  const replaced = from.transform((n) => {
    const fact = ctx.wrongFacts.find((w) => key(w.lhs) === key(n));
    return fact ? new math.ParenthesisNode(fact.rhs) : n;
  });
  const carried = judge(text, student, replaced, ctx);
  if (carried.verdict !== 'verified') return { ...cmp, verdict: 'unverifiable', rule: 'after_wrong_fact' };
  const follows = ctx.wrongFacts.map((w) => w.index);
  ctx.wrongFacts = [];
  return { ...carried, compared: 'rewrite', reference_expr: replaced.toString(), follows };
}

function checkClaim(c, index, ctx) {
  if (!c || !c.type) throw new Unverifiable('claim', 'missing claim');
  const { P } = ctx;
  if (c.type === 'none') return { verdict: 'none' };
  if (!P.ok) throw new Unverifiable('problem', `problem unusable: ${P.reason}`);

  if (c.type === 'let') {
    if (!/^[a-zA-Z]\w*$/.test(String(c.var)) || P.vars.includes(c.var) || CONSTANTS.has(c.var)) throw new Unverifiable('let', `"${c.var}" can't be introduced`);
    ctx.lets[c.var] = prep(c.expr, 'definition', ctx);
    return { verdict: 'none', reason: 'definition' };
  }

  if (c.type === 'equality') {
    const lhs = prep(c.lhs, 'left side', ctx);
    const rhs = prep(c.rhs, 'right side', ctx);
    const own = judge(c.rhs, rhs, lhs, ctx);
    if (own.verdict === 'mismatch') ctx.wrongFacts.push({ index, lhs, rhs });
    return { ...own, compared: 'equality', reference_expr: lhs.toString(), student_expr: rhs.toString() };
  }

  if (c.type === 'rewrite') {
    const k = c.basis;
    if (!Number.isInteger(k) || k < 0 || k >= index) throw new Unverifiable('basis', `basis ${c.basis} is not an earlier line`);
    const s = prep(c.result, 'result', ctx);
    const from = k === 0 ? P.expr : ctx.values.get(k);
    const wroteLhs = c.lhs !== undefined && c.lhs !== null && String(c.lhs).trim() !== '';
    const lhs = wroteLhs ? prep(c.lhs, 'left side', ctx) : null;
    // "x^2 - 1 = (x - 1)(x + 1)" may be about a part of the expression only. If
    // the line's own left side isn't what it was said to continue, judge the
    // line by itself and let nothing be compared with it.
    if (lhs && (!from || compare(lhs, from, P.vars, P.positive).verdict !== 'verified')) {
      return { ...judge(c.result, s, lhs, ctx), compared: 'equality', reference_expr: lhs.toString(), student_expr: s.toString() };
    }
    ctx.values.set(index, s);
    if (!from) throw new Unverifiable('basis', `line ${k} has no expression`);
    const cmp = { ...judge(c.result, s, from, ctx), compared: 'rewrite', reference_expr: from.toString(), student_expr: s.toString() };
    return cmp.verdict === 'mismatch' && ctx.wrongFacts.length ? afterWrongFact(c.result, s, from, cmp, ctx) : cmp;
  }
  throw new Unverifiable('claim', `unknown claim "${c.type}"`);
}

// ── Final answer ────────────────────────────────────────────────────────────

const bare = (n) => (n.isParenthesisNode ? bare(n.content) : n);
const isSum = (n) => {
  const b = bare(n);
  return Boolean(b.isOperatorNode && b.args.length === 2 && (b.op === '+' || b.op === '-'));
};
const factorsOf = (n) => {
  const b = bare(n);
  if (b.isOperatorNode && b.op === '*') return b.args.flatMap(factorsOf);
  if (b.isOperatorNode && (b.fn === 'unaryMinus' || b.op === '^')) return factorsOf(b.args[0]);
  return [b];
};

// Can a one-variable polynomial with whole-number coefficients still be split
// by a common factor or a rational root?
function splitsFurther(node) {
  if (symbols(node).length !== 1) return false;
  let c;
  try {
    c = math.rationalize(node, {}, true).coefficients;
  } catch {
    return false;
  }
  if (!Array.isArray(c) || c.length < 2 || c.length > 7 || c.some((v) => !Number.isInteger(v) || Math.abs(v) > 1e4)) return false;
  if (Math.abs(c.reduce((g, v) => math.gcd(g, v), 0)) > 1) return true;
  if (c.length === 2) return false;
  if (c[0] === 0) return true;
  const divisors = (n) => {
    const out = [];
    for (let d = 1; d <= Math.abs(n); d++) if (n % d === 0) out.push(d);
    return out;
  };
  const at = (x) => c.reduceRight((sum, v) => sum * x + v, 0);
  return divisors(c[0]).some((p) => divisors(c[c.length - 1]).some((q) => [p / q, -p / q].some((x) => Math.abs(at(x)) < 1e-9)));
}

// Equal to the problem, but not yet in the form that was asked for.
function unfinished(P, node) {
  const plain = (n) => n.toString({ parenthesis: 'auto' });
  if (plain(node) === plain(P.expr)) return true;
  if (P.kind === 'expand') {
    return (
      node.filter(
        (n) =>
          n.isOperatorNode &&
          ((n.op === '*' && n.args.some(isSum)) || (n.op === '^' && isSum(n.args[0]) && Number(bare(n.args[1]).value) >= 2) || (n.fn === 'unaryMinus' && isSum(n.args[0]))),
      ).length > 0
    );
  }
  if (P.kind === 'factor') return isSum(node) || factorsOf(node).some((f) => isSum(f) && splitsFurther(f));
  if (P.kind === 'evaluate') return node.filter((n) => n.isFunctionNode && /^a?(?:sin|cos|tan|sec|csc|cot)$/.test(n.fn.name)).length > 0;
  return false;
}

function checkFinal(fa, ctx, steps) {
  const { P } = ctx;
  if (!P.ok) throw new Unverifiable('problem', P.reason);
  const text = fa && fa.result;
  const s = prep(text, 'final answer', ctx);
  const cmp = { ...judge(text, s, P.expr, ctx), reference_expr: P.expr.toString() };
  if (cmp.verdict !== 'verified') return cmp;
  if (P.kind === 'identity') {
    // Every true line equals both sides, so equality alone proves nothing. The
    // working is the answer: it has to hold, and to connect the two sides.
    const chain = steps.filter((x) => x.claim && x.claim.type === 'rewrite');
    if (steps.some((x) => x.verdict === 'mismatch')) return { ...cmp, verdict: 'unverifiable', rule: 'proof_breaks' };
    if (chain.some((x) => x.verdict === 'unverifiable')) return { ...cmp, verdict: 'unverifiable', rule: 'proof_unverified' };
    const end = canonical(s);
    const reached = end === canonical(P.other) || end === canonical(P.expr);
    // Both sides worked separately to the same expression.
    const ends = chain.filter((x) => ctx.values.has(x.index) && !chain.some((y) => y.claim.basis === x.index)).map((x) => canonical(ctx.values.get(x.index)));
    const met = ends.length > 1 && new Set(ends).size < ends.length;
    const shownWork = steps.filter((x) => x.verdict === 'verified').length > 1;
    return shownWork && (reached || met) ? cmp : { ...cmp, verdict: 'unverifiable', rule: 'unfinished' };
  }
  return unfinished(P, s) ? { ...cmp, verdict: 'unverifiable', rule: 'unfinished' } : cmp;
}

// checkWork(parsed, problemText) -> { problem, steps, final }, the shape
// claims_v2.js returns. problemText is the problem as the student typed it.
function checkWork(parsed, problemText) {
  const P = readProblem(parsed && parsed.problem, problemText);
  const ctx = { P, values: new Map(), lets: {}, wrongFacts: [] };
  const attempt = (fn) => {
    try {
      return fn();
    } catch (e) {
      return { verdict: 'unverifiable', rule: e instanceof Unverifiable ? e.rule : 'internal', reason: e.message };
    }
  };
  const steps = (Array.isArray(parsed && parsed.steps) ? parsed.steps : []).map((s, i) => {
    const index = Number.isInteger(s && s.index) ? s.index : i + 1;
    const claim = (s && s.claim) || null;
    return { index, verbatim: (s && s.verbatim) ?? '', claim, ...attempt(() => checkClaim(claim, index, ctx)) };
  });
  // The transcriber fills in an answer even when the student gave none.
  const answered = steps.some((s) => s.claim && s.claim.type === 'rewrite');
  const final = answered || !P.ok ? attempt(() => checkFinal(parsed.final_answer, ctx, steps)) : { verdict: 'unverifiable', rule: 'unfinished' };
  final.result = (parsed && parsed.final_answer && parsed.final_answer.result) ?? null;
  return { problem: P.summary, problem_ok: P.ok, problem_reason: P.reason || null, steps, final };
}

module.exports = { checkWork, usesNamedFunction, KINDS };
