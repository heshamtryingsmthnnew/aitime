// Check mode — how a wrong line differs from what it should be.
//
// Port of the equivalence branch of scripts/spike/shape.js: the checker hands
// every comparison over as { from: reference, to: student, vars }. Same sample
// points, same tolerances. Report-only: it never changes a verdict.

'use strict';

const { math, SINGLE_VAR_POINTS, multiVarTuples } = require('./claims');

const MIN_VALID_POINTS = 4;
const REL_TOL = 1e-6;
const ABS_TOL = 1e-9;
const RESERVED = new Set(['e', 'E', 'pi', 'PI', 'i', 'Infinity', 'NaN', 'true', 'false', 'tau', 'phi']);

const agrees = (a, b) => Math.abs(a - b) <= Math.max(ABS_TOL, REL_TOL * Math.max(Math.abs(a), Math.abs(b)));

function freeSymbols(node) {
  const names = new Set();
  node.traverse((n, p, parent) => {
    if (n.isSymbolNode && !(parent && parent.isFunctionNode && p === 'fn') && !RESERVED.has(n.name)) names.add(n.name);
  });
  return [...names];
}

function evaluator(node) {
  const compiled = node.compile();
  return (scope) => {
    try {
      const v = compiled.evaluate({ ...scope });
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    } catch { return null; }
  };
}

function pointsFor(vars) {
  if (vars.length === 1) return SINGLE_VAR_POINTS.map((p) => ({ [vars[0]]: p }));
  return multiVarTuples(vars.length).map((t) => Object.fromEntries(vars.map((v, i) => [v, t[i]])));
}

// -> { shape: 'sign_flipped' | 'constant_factor' | 'constant_offset' |
//      'no_simple_shape', constant }, or null when there is nothing to classify.
function classify(claim) {
  if (!claim || claim.from == null || claim.to == null) return null;
  let from, to;
  try { from = math.parse(String(claim.from)); to = math.parse(String(claim.to)); } catch { return null; }
  const vars = [...new Set([...(claim.vars || []), ...freeSymbols(from), ...freeSymbols(to)])];
  if (!vars.length) return null;

  const reference = evaluator(from), student = evaluator(to);
  const pairs = [];
  for (const scope of pointsFor(vars)) {
    const S = student(scope), R = reference(scope);
    if (S !== null && R !== null && Math.abs(R) > ABS_TOL) pairs.push({ S, R });
  }
  if (pairs.length < MIN_VALID_POINTS) return null;

  const sig4 = (v) => Number(v.toPrecision(4));
  const ratios = pairs.map((p) => p.S / p.R);
  const diffs = pairs.map((p) => p.S - p.R);
  if (ratios.every((k) => agrees(k, -1))) return { shape: 'sign_flipped', constant: -1 };
  if (ratios.every((k) => agrees(k, ratios[0])) && !agrees(ratios[0], 1)) return { shape: 'constant_factor', constant: sig4(ratios[0]) };
  if (diffs.every((c) => agrees(c, diffs[0]))) return { shape: 'constant_offset', constant: sig4(diffs[0]) };
  return { shape: 'no_simple_shape', constant: null };
}

module.exports = { classify };
