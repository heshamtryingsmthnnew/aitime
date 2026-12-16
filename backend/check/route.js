// Check mode — which transcription prompt reads a check: calculus or precalculus.
// Decided from the typed text, not by a model.

'use strict';

const { usesNamedFunction } = require('./precalc/checker');

// Anything that says derivative or integral, in words or in notation.
const CALCULUS = [
  /derivativ|differentia|integra[lt]|\blimits?\b|\blim\b|\\lim/i,
  /∫|\\int(?![a-z])/,
  /\bd(?:\^?[23]|[²³])?\s*[a-z]?\s*\/\s*d\s*[a-z]/i,
  /\\frac\s*\{\s*d[^{}]*\}\s*\{\s*d\s*[a-z]/i,
  /(?:^|[^a-z])[a-z]\s*(?:['′’]{1,3}|\\prime)\s*(?:\(|=|$)/im,
];

// Text with no instruction in it ("x^2 sin x") doesn't say what was asked.
const MATH_NAMES = /\\[a-z]+|arc(?:sin|cos|tan)|a?(?:sin|cos|tan|sec|csc|cot)h?|sqrt|root|log|exp|theta|alpha|beta/gi;
const hasInstruction = (text) => /[a-z]{3,}/i.test(String(text).replace(MATH_NAMES, ' '));

// -> { subjects, unsure }: which to try, in order. The next one is tried only
// when the one before says the problem isn't its kind. unsure: no instruction,
// so a mistake found by the first reading gets a second reading.
function route(problem, working) {
  if (CALCULUS.some((r) => r.test(problem) || r.test(working)) || usesNamedFunction(problem)) return { subjects: ['calculus'], unsure: false };
  return { subjects: ['precalculus', 'calculus'], unsure: !hasInstruction(problem) };
}

module.exports = { route };
