// Precalculus, first half — display LaTeX, in the shape format.js builds for
// calculus. Presentation only: nothing here changes a verdict.

'use strict';

const { math } = require('../claims');
const { tex, evidence } = require('../format');
const { classify } = require('../shape');

// 30*pi/180 is how degrees are transcribed; show them as degrees again.
const strip = (n) => (n.isParenthesisNode ? strip(n.content) : n);
const degreesOf = (node) => {
  if (!node.isOperatorNode || node.op !== '/' || strip(node.args[1]).value !== 180) return null;
  const top = strip(node.args[0]);
  if (!top.isOperatorNode || top.op !== '*' || strip(top.args[1]).name !== 'pi') return null;
  const k = strip(top.args[0]);
  return k.isConstantNode ? k.value : null;
};

function print(text) {
  if (text === undefined || text === null || String(text).trim() === '') return null;
  const node = math.parse(String(text)).transform((n) => {
    const k = degreesOf(n);
    return k === null ? n : new math.SymbolNode(`deg${k}`);
  });
  return tex(node).replace(/\\mathrm\{deg([\d.]+)\}/g, '$1^{\\circ}');
}

const safe = (fn) => {
  try {
    return fn() ?? null;
  } catch {
    return null; // the page then shows the line as typed
  }
};
const both = (a, b) => {
  const l = print(a);
  const r = print(b);
  return l && r ? `${l}=${r}` : null;
};

function lineTex(c) {
  if (c.type === 'equality') return both(c.lhs, c.rhs);
  if (c.type === 'let') return both(c.var, c.expr);
  if (c.type !== 'rewrite') return null;
  return c.lhs ? both(c.lhs, c.result) : `=${print(c.result)}`;
}

// "This line should equal …": the expression math.js compared the line with.
function expectation(cmp, extra) {
  const latex = print(cmp.reference_expr);
  return latex ? { template: null, ...extra, expected: { latex, exact: true }, shown: latex } : null;
}

// Complex values have no plain number to show.
function numbers(cmp) {
  const d = cmp.firstDisagreement;
  return d && typeof d.student === 'number' && typeof d.reference === 'number' ? evidence(cmp) : null;
}

function buildDisplay(checked, lineOfStep) {
  const P = checked.problem || {};
  const wrong = (cmp, fn) => (cmp.verdict === 'mismatch' ? safe(fn) : null);
  return {
    problem: {
      kind: P.kind,
      order: 1,
      latex: safe(() => (P.kind === 'identity' ? both(P.lhs, P.rhs) : print(P.expr))),
      definition: null,
      text: P.kind === 'identity' ? `${P.lhs} = ${P.rhs}` : P.expr || null,
    },
    steps: checked.steps.map((s) => ({
      index: s.index,
      latex: safe(() => lineTex(s.claim || {})),
      expectation: wrong(s, () => expectation(s, { claim: s.claim.type, basis_line: s.claim.basis ? lineOfStep(s.claim.basis) : s.claim.basis ?? null })),
      shape: wrong(s, () => classify({ from: s.reference_expr, to: s.student_expr })),
      evidence: wrong(s, () => numbers(s)),
    })),
    final: {
      latex: safe(() => print(checked.final.result)),
      expectation: wrong(checked.final, () => expectation(checked.final, { kind: P.kind })),
      evidence: wrong(checked.final, () => numbers(checked.final)),
    },
  };
}

module.exports = { buildDisplay, print };
