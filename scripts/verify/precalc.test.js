// Precalculus checker. Replays the real transcriptions saved by
// scripts/precalc/run.js, then the rules that must never flag correct work.
// No model calls.

'use strict';

const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
process.env.ANTHROPIC_API_KEY ||= 'unused'; // run.js builds a client on load; nothing here calls it
const { checkWork } = require(path.join(ROOT, 'backend', 'check', 'precalc', 'checker.js'));
const { alignSteps } = require(path.join(ROOT, 'backend', 'check', 'run.js'));

let passed = 0, failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}

console.log('\nSaved transcriptions');
for (const set of ['dev', 'held', 'held2']) {
  const fixtures = new Map(
    require(path.join(ROOT, 'scripts', 'precalc', `${set}.js`)).flatMap((f) =>
      f.variants ? Object.entries(f.variants).map(([v, [problem, ...lines]]) => [`${f.id}-${v}`, { ...f, problem, lines }]) : [[f.id, f]],
    ),
  );
  const { runs } = require(path.join(ROOT, 'scripts', 'precalc', `results_${set}.json`));
  let caught = 0, planted = 0;
  const bad = [];
  for (const run of runs) {
    const f = fixtures.get(run.id);
    const c = checkWork(run.parsed, f.problem);
    const at = alignSteps(run.parsed.steps, f.lines);
    const flagged = c.steps.flatMap((s, k) => (s.verdict === 'mismatch' ? [at[k]] : []));
    planted += f.wrong.length;
    caught += f.wrong.filter((n) => flagged.includes(n)).length;
    if (flagged.some((n) => !f.wrong.includes(n))) bad.push(`${run.id} false flag`);
    const final = { verified: 'correct', mismatch: 'incorrect', unverifiable: 'none' }[c.final.verdict];
    const want = ['open', 'unverified'].includes(f.final) ? 'none' : f.final;
    if (f.final !== 'any' && final !== want) bad.push(`${run.id} final ${final}`);
  }
  assert(runs.length === fixtures.size && caught === planted && !bad.length, `${set}: ${runs.length} runs, ${caught}/${planted} planted mistakes caught, nothing else flagged, final answers right ${bad.join('; ')}`);
}

const step = (index, claim) => ({ index, verbatim: String(index), claim });
const rewrite = (index, basis, result) => step(index, { type: 'rewrite', basis, result });
const check = (problem, steps, answer, text) => checkWork({ problem, steps, final_answer: { result: answer } }, text);
const one = (kind, expr, result, more = {}) => check({ kind, expr, ...more }, [rewrite(1, 0, result)], result);
const DOUBLE = { kind: 'simplify', expr: 'x + x' };

console.log('\nNever a false flag');
for (const [expr, result] of [
  ['sqrt(x^2)', 'x'],
  ['log(x^2)', '2*log(x)'],
  ['sqrt(x^2*y)', 'x*sqrt(y)'],
  ['sqrt(1 - sin(x)^2)', 'cos(x)'],
  ['sqrt(x^2 - 6*x + 9)', 'x - 3'],
  ['nthRoot(x^4, 4)', 'x'],
]) {
  assert(one('simplify', expr, result).steps[0].verdict !== 'mismatch', `${expr} = ${result} isn't flagged`);
}
assert(one('simplify', 'sqrt(x^2)', 'x', { positive: ['x'] }).final.verdict === 'verified', 'right once the problem says x is positive');
assert(one('simplify', 'cbrt(x^3)', 'x').final.verdict === 'verified', 'odd roots of negative numbers work');
assert(one('evaluate', 'log(2)', '0.693').final.verdict === 'verified', 'a rounded answer is right');
assert(one('evaluate', 'log(2)', '0.639').final.verdict === 'mismatch', 'a mistyped one is wrong');
assert(check(DOUBLE, [rewrite(1, 0, '3*x')], '3*x').steps[0].verdict === 'mismatch', 'a plain mistake is flagged');
for (const [basis, what] of [[1, 'itself'], [5, 'a later line'], [null, 'nothing'], ['0', 'text']]) {
  assert(check(DOUBLE, [rewrite(1, basis, '3*x')], '3*x').steps[0].verdict === 'unverifiable', `a line pointing to ${what} isn't judged`);
}
assert(check(DOUBLE, [rewrite(1, 0, '2*q')], '2*q').steps[0].verdict === 'unverifiable', "a letter the problem doesn't have isn't judged");
assert(check(DOUBLE, [rewrite(1, 0, '2*x +* 1')], null).steps[0].verdict === 'unverifiable', "a line that can't be read isn't judged");

console.log('\nWrong side facts carry forward');
const fact = step(1, { type: 'equality', lhs: 'cos(pi/3)', rhs: 'sqrt(3)/2' });
const value = { kind: 'evaluate', expr: 'cos(pi/3) + 1' };
const carried = check(value, [fact, rewrite(2, 0, 'sqrt(3)/2 + 1'), rewrite(3, 2, 'sqrt(3)/2 + 2')], 'sqrt(3)/2 + 2');
assert(carried.steps.map((s) => s.verdict).join() === 'mismatch,verified,mismatch', 'the fact is flagged, the line using it is not, a new mistake is');
assert(carried.final.verdict === 'mismatch', 'the final answer is still wrong');
assert(check(value, [fact, rewrite(2, 0, '9')], '9').steps[1].verdict === 'unverifiable', "a line the fact doesn't explain isn't flagged");

console.log('\nFinished or not');
for (const [kind, expr, result, done] of [
  ['factor', 'x^2 - 9', '(x - 3)*(x + 3)', true],
  ['factor', 'x^4 - 16', '(x^2 - 4)*(x^2 + 4)', false],
  ['factor', '2*x^2 - 8', '2*(x^2 - 4)', false],
  ['factor', 'x^2 - 9', 'x*x - 9', false],
  ['factor', '4*x^2 + 8*x', '(2*x + 4)*(2*x)', false],
  ['expand', '(x + 1)^2', 'x^2 + 2*x + 1', true],
  ['expand', '(x + 1)^2', '(x + 1)*(x + 1)', false],
  ['expand', 'x*(x + 1)^2', 'x*(x^2 + 2*x + 1)', false],
  ['evaluate', 'sin(pi/6)', '1/2', true],
  ['evaluate', 'sin(pi/6)', 'cos(pi/3)', false],
  ['simplify', 'x + x', 'x + x', false],
  ['simplify', 'x + x', '2*x', true],
]) {
  assert((one(kind, expr, result).final.verdict === 'verified') === done, `${kind} ${expr}: ${result} is ${done ? 'finished' : 'not finished'}`);
}

console.log('\nProofs');
const id = { kind: 'identity', lhs: 'tan(x)*cos(x)', rhs: 'sin(x)' };
assert(check(id, [rewrite(1, 0, '(sin(x)/cos(x))*cos(x)'), rewrite(2, 1, 'sin(x)')], 'sin(x)').final.verdict === 'verified', 'a proof that reaches the other side is right');
assert(check(id, [rewrite(1, 0, 'sin(x)')], 'sin(x)').final.verdict === 'unverifiable', 'restating the other side proves nothing');
assert(check(id, [rewrite(1, 0, 'sin(x)*cos(x)'), rewrite(2, 1, 'sin(x)')], 'sin(x)').final.verdict === 'unverifiable', "a proof with a wrong line isn't right");
assert(check({ kind: 'identity', lhs: 'sin(2*x)', rhs: '2*sin(x)' }, [rewrite(1, 0, '2*sin(x)')], '2*sin(x)').steps[0].verdict === 'unverifiable', 'a false identity judges nothing');

console.log('\nOutside scope');
const finalFor = (text) => check(DOUBLE, [rewrite(1, 0, '2*x')], '2*x', text).final.verdict;
for (const text of ['Find f(g(x)) if f(x) = x^2 + 1 and g(x) = 2x', 'Simplify (f(x+h) - f(x))/h', 'If f(x) = x^2, find f (3)', String.raw`Find $(f \circ g)(x)$`, '(f∘g)(2)']) {
  assert(finalFor(text) === 'unverifiable', `not judged: ${text}`);
}
for (const text of [String.raw`Find $\cos 105^\circ$ exactly`, String.raw`$\sin 30^{\circ}$`, 'Simplify log(x) + x', 'Factor 2(x + 1)^2']) {
  assert(finalFor(text) === 'verified', `judged: ${text}`);
}
for (const kind of ['other', 'calculus', undefined]) assert(one(kind, 'x + x', '3*x').steps[0].verdict === 'unverifiable', `kind ${kind} judges nothing`);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
