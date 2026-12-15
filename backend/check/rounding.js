// Rounded decimals. The checker compares to six significant figures, so a
// correct "ln 2 = 0.693" came out as a mismatch. This runs after it and looks
// only at mismatches: a number the reference rounds to is right, and a function
// with rounded decimals in it that is nearly equal can't be told from an error.
// It never creates a mismatch.

'use strict';

const DECIMAL = /(?<![\w.])\d*\.(\d+)(?![\w.])/g;
const PLAIN = /^\s*[-−]?\s*\d*\.(\d+)\s*$/;
const NEARLY = 0.01;

// Half a unit in the last place; a whole unit from two decimals on, because
// students also cut decimals off instead of rounding.
function isRoundingOf(text, value, reference) {
  const m = PLAIN.exec(String(text ?? ''));
  if (!m) return false;
  const places = m[1].length;
  return Math.abs(value - reference) <= (places >= 2 ? 1 : 0.5) * 10 ** -places * (1 + 1e-9);
}

function forgive(out, text) {
  const first = out.verdict === 'mismatch' && !out.subchecks && out.firstDisagreement;
  if (!first) return;
  const { student, reference } = first;
  if (out.single) {
    if (isRoundingOf(text, student, reference)) Object.assign(out, { verdict: 'verified', disagree: 0, firstDisagreement: null, rounded: true });
    return;
  }
  const decimals = [...String(text ?? '').matchAll(DECIMAL)].some((m) => m[1].length >= 2);
  if (decimals && Math.abs(student - reference) <= NEARLY * Math.max(Math.abs(student), Math.abs(reference))) {
    Object.assign(out, { verdict: 'unverifiable', rule: 'rounding', reason: 'nearly equal, with rounded decimals in the line' });
  }
}

function forgiveRounding(checked) {
  for (const s of checked.steps) forgive(s, s.claim && s.claim.result);
  forgive(checked.final, checked.final.result);
  return checked;
}

module.exports = { forgiveRounding, isRoundingOf };
