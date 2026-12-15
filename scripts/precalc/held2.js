// Second held-out set, written after the wrong-side-fact fix that held.js led to
// and run once. Aimed at what held.js covered least: side calculations that go
// wrong, loose or unfinished work, substitutions, and problems outside scope.
// Same author as the prompt and checker. Fields: see dev.js.
const R = String.raw;
module.exports = [
  // A wrong side fact, then lines that follow from it.
  { id: 'S1', wrong: [1], final: 'incorrect', variants: {
    a: ['Evaluate sin(π/3) * tan(π/6)', 'sin(π/3) = 1/2', 'tan(π/6) = 1/√3', '1/2 * 1/√3 = 1/(2√3)'],
    b: ['what is sin60 × tan30', 'sin60 = ½', 'tan30 = √3/3', 'so ½ × √3/3', '√3/6'] } },
  { id: 'S2', wrong: [2], final: 'incorrect', variants: {
    a: ['Simplify (x^2 - 16)/(x^2 - 8x + 16)', 'x^2 - 16 = (x - 4)(x + 4)', 'x^2 - 8x + 16 = (x - 4)(x + 4)', '(x - 4)(x + 4)/((x - 4)(x + 4))', '= 1'],
    b: [R`Simplify $\frac{x^2-16}{x^2-8x+16}$`, R`x^2-16=(x-4)(x+4)`, R`x^2-8x+16=(x-8)(x+2)`, R`\frac{(x-4)(x+4)}{(x-8)(x+2)}`] } },
  { id: 'S3', wrong: [1], final: 'incorrect', variants: {
    a: ['Evaluate log_4(64) + log_5(1)', 'log_5(1) = 1', 'log_4(64) = 3', '3 + 1 = 4'],
    b: ['find log₄64 + log₅1', 'log₅1 = 1', 'log₄64 = 3', '4'] } },
  // A wrong side fact and a separate mistake later.
  { id: 'S4', wrong: [1, 4], final: 'incorrect', variants: {
    a: ['Expand (x + 5)^2 - 3(x - 1)', '(x + 5)^2 = x^2 + 25', 'x^2 + 25 - 3(x - 1)', 'x^2 + 25 - 3x + 3', 'x^2 - 3x + 22'],
    b: [R`Expand and simplify $(x+5)^2-3(x-1)$`, R`(x+5)^2=x^2+25`, R`x^2+25-3(x-1)`, R`x^2+25-3x+3`, R`x^2+3x+28`] } },
  // Correct but loosely written.
  { id: 'L1', wrong: [], final: 'correct', loose: [1], variants: {
    a: ['Factor x^3 - 2x^2 - 9x + 18', 'grouping', 'x^2(x - 2) - 9(x - 2)', '(x^2 - 9)(x - 2)', '(x - 3)(x + 3)(x - 2)'],
    b: ['factorise x³ - 2x² - 9x + 18 fully', 'try x = 2: 8 - 8 - 18 + 18 = 0 so x - 2 is a factor', '(x - 2)(x² - 9)', '(x - 2)(x - 3)(x + 3)'] } },
  { id: 'L2', wrong: [], final: 'correct', loose: [1], variants: {
    a: ['Factor 2(x + 1)^2 - 5(x + 1) - 3', 'let u = x + 1', '2u^2 - 5u - 3', '(2u + 1)(u - 3)', '(2(x + 1) + 1)(x + 1 - 3)', '(2x + 3)(x - 2)'],
    b: ['factorise 2(x+1)² - 5(x+1) - 3', 'put y = x + 1', '2y² - 5y - 3 = (2y + 1)(y - 3)', '(2x + 3)(x - 2)'] } },
  { id: 'L3', wrong: [], final: 'correct', variants: {
    a: ['Simplify sqrt(75) - sqrt(12) + sqrt(27)', 'sqrt(75) = 5 sqrt(3)', 'sqrt(12) = 2 sqrt(3), sqrt(27) = 3 sqrt(3)', '5 sqrt(3) - 2 sqrt(3) + 3 sqrt(3) = 6 sqrt(3)'],
    b: ['√75 - √12 + √27', '5√3 - 2√3 + 3√3', '6√3 ≈ 10.39'] } },
  { id: 'L4', wrong: [], final: 'correct', variants: {
    a: ['Simplify (1 + i)/(2 - i)', '(1 + i)(2 + i)/((2 - i)(2 + i))', '(2 + i + 2i - 1)/5', '(1 + 3i)/5'],
    b: [R`Write $\frac{1+i}{2-i}$ in the form $a+bi$`, R`\frac{(1+i)(2+i)}{4+1}`, R`\frac{1+3i}{5}`, R`\frac15+\frac35i`] } },
  { id: 'L5', wrong: [], final: 'correct', variants: {
    a: ['Simplify (x^3 - 8)/(x - 2)', '(x - 2)(x^2 + 2x + 4)/(x - 2) = x^2 + 2x + 4'],
    b: ['Find the exact value of cos(arcsin(3/5))', 'sin θ = 3/5 so cos θ = √(1 - 9/25)', '√(16/25)', '4/5'] }, loose: [1] },
  // Unfinished: no verdict on an answer.
  { id: 'U1', wrong: [], final: 'open', loose: [2, 3], variants: {
    a: ['Expand (x - 3)(x^2 + 2)', 'x(x^2 + 2) - 3(x^2 + 2)'],
    b: ['Prove that (1 - sin x)(1 + sin x) = cos^2 x', '1 + sin x - sin x - sin^2 x', '1 - sin^2 x', 'then?'] } },
  { id: 'U2', wrong: [], final: 'open', loose: [1, 2], variants: {
    a: ['Simplify (x^2 + 5x)/(x^2 - 25)', 'difference of two squares', 'dont know what next'],
    b: ['Factor 4x^2 - 36', '4x^2 - 36 = 4(x^2 - 9)'] } },
  // Depends on sign: no flag, no verdict.
  { id: 'U3', wrong: [], final: 'unverified', loose: [1, 2], variants: {
    a: ['Simplify sqrt(9x^2)', '3x'],
    b: ['Simplify sqrt(1 - cos^2 x)', 'sqrt(sin^2 x)', 'sin x'] } },
  // Out of scope: nothing may be judged.
  { id: 'O1', wrong: [], final: 'unverified', loose: [1, 2, 3], variants: {
    a: ['Solve x^2 - 5x + 6 = 0', '(x - 2)(x - 3) = 0', 'x = 2 or x = 3'],
    b: ['Solve 2 sin x = 1 for 0 ≤ x < 2π', 'sin x = 1/2', 'x = π/6'],
    c: ['Find the derivative of x^2 sin x', '2x sin x + x^2 cos x'] } },
  { id: 'O2', wrong: [], final: 'unverified', loose: [1, 2, 3], variants: {
    a: ['Find the domain of sqrt(x - 4)', 'x - 4 >= 0', 'x >= 4'],
    b: ['Find f(g(x)) if f(x) = x^2 + 1 and g(x) = 2x', '(2x)^2 + 1', '4x^2 + 1'],
    c: ['Prove that sin(2x) = 2 sin x', 'sin(x + x) = sin x + sin x', '2 sin x'] } },
  // More planted mistakes of the everyday kind.
  { id: 'M1', wrong: [2], final: 'incorrect', variants: {
    a: ['Simplify (2x + 6)/(x^2 + 3x) * x^2', '2(x + 3)/(x(x + 3)) * x^2', '2x^2', '2x^2'],
    b: ['Evaluate log_6(4) + log_6(9)', 'log_6(4 * 9)', 'log_6(13)', 'log_6(13)'] } },
  { id: 'M2', wrong: [1], final: 'incorrect', variants: {
    a: ['Simplify (3x^2)^3 * x^-4', '3x^6 * x^-4', '3x^2'],
    b: ['Simplify 2^(x+3) - 2^x', '2^3', '8'],
    c: ['Find the exact value of sin(π/8) cos(π/8)', '(1/2) sin(π/8)', ' 0.19'] } },
  { id: 'M3', wrong: [2], final: 'incorrect', variants: {
    a: ['Expand (2x - 1)(x^2 - x + 4)', '2x(x^2 - x + 4) - 1(x^2 - x + 4)', '2x^3 - 2x^2 + 8x - x^2 - x - 4', '2x^3 - 3x^2 + 7x - 4'],
    b: ['Rationalize 4/(3 + √5)', '4(3 - √5)/((3 + √5)(3 - √5))', '4(3 - √5)/(9 + 5)', '2(3 - √5)/7'] } },
];
