// Development set: used while writing the prompt and checker, so passing it
// proves little by itself.
//   wrong: typed lines where a mistake is made
//   final: 'correct' | 'incorrect' | 'open' (no finished answer)
//   loose: lines that may go without a verdict
module.exports = [
  { id: 'D1', problem: 'Simplify (x^2 - 9)/(x - 3)', lines: ['= (x - 3)(x + 3)/(x - 3)', '= x + 3'], wrong: [], final: 'correct' },
  { id: 'D2', problem: 'Simplify (x + 2)^2 - (x - 2)^2', lines: ['= x^2 + 4 - (x^2 - 4)', '= 8'], wrong: [1], final: 'incorrect' },
  { id: 'D3', problem: 'Expand (2x - 3)^2', lines: ['(2x - 3)(2x - 3)', '4x^2 - 6x - 6x + 9', '4x^2 - 12x + 9'], wrong: [], final: 'correct' },
  { id: 'D4', problem: 'Expand (x + 4)(x - 1)(x + 2)', lines: ['= (x^2 + 3x - 4)(x + 2)', '= x^3 + 2x^2 + 3x^2 + 6x - 4x - 8', '= x^3 + 5x^2 - 2x - 8'], wrong: [3], final: 'incorrect' },
  { id: 'D5', problem: 'Factor 6x^2 + 11x - 10', lines: ['need two numbers: multiply to -60, add to 11', '15 and -4', '6x^2 + 15x - 4x - 10', '3x(2x + 5) - 2(2x + 5)', '(3x - 2)(2x + 5)'], wrong: [], final: 'correct', loose: [1, 2] },
  { id: 'D6', problem: 'Factor completely: 2x^3 - 18x', lines: ['2x(x^2 - 9)'], wrong: [], final: 'open' },
  { id: 'D7', problem: 'Simplify ln(x^3) + 2 ln(x) - ln(x^4)', lines: ['3 ln x + 2 ln x - 4 ln x', 'ln x'], wrong: [], final: 'correct' },
  { id: 'D8', problem: 'Write as a single logarithm: log(x) + log(x + 1)', lines: ['= log(x + x + 1)', '= log(2x + 1)'], wrong: [1], final: 'incorrect' },
  { id: 'D9', problem: 'Find the exact value of sin(75°)', lines: ['sin(45 + 30) = sin 45 cos 30 + cos 45 sin 30', '= (√2/2)(√3/2) + (√2/2)(1/2)', '= (√6 + √2)/4'], wrong: [], final: 'correct' },
  { id: 'D10', problem: 'Find the exact value of cos(2π/3) + tan(π/4)', lines: ['cos(2π/3) = 1/2', 'tan(π/4) = 1', '1/2 + 1 = 3/2'], wrong: [1], final: 'incorrect', loose: [3] },
  { id: 'D11', problem: 'Prove that tan(x) + cot(x) = sec(x) csc(x)', lines: ['LHS = sin x/cos x + cos x/sin x', '= (sin^2 x + cos^2 x)/(sin x cos x)', '= 1/(sin x cos x)', '= sec x csc x'], wrong: [], final: 'correct' },
  { id: 'D12', problem: 'Prove that (1 - cos^2 x)/sin x = sin x', lines: ['1 - cos^2 x = sin^2 x', 'LHS = sin^2 x / sin x', '= sin x = RHS'], wrong: [], final: 'correct' },
  { id: 'D13', problem: 'Simplify sqrt(50x^4 y). Assume all variables are positive.', lines: ['sqrt(25 * 2 * x^4 * y)', '5x^2 sqrt(2y)'], wrong: [], final: 'correct' },
  { id: 'D14', problem: 'Simplify sqrt(x^2) + x', lines: ['= x + x', '= 2x'], wrong: [], final: 'open', loose: [1] },
  { id: 'D15', problem: 'Simplify (2x^3 y^-2)^2 / (4x y^3)', lines: ['= 4x^6 y^-4 / (4x y^3)', '= x^5 y^-7', '= x^5 / y^7'], wrong: [], final: 'correct' },
  { id: 'D16', problem: 'Simplify (3 + 2i)(1 - 4i)', lines: ['= 3 - 12i + 2i - 8i^2', '= 3 - 10i - 8', '= -5 - 10i'], wrong: [2], final: 'incorrect' },
  { id: 'D17', problem: 'Simplify 1/(x+1) + 1/(x-1)', lines: ['common denominator', '(x - 1) + (x + 1) over (x+1)(x-1)', 'stuck'], wrong: [], final: 'any', loose: [1, 3] },
  { id: 'D18', problem: 'Evaluate log_2(48) - log_2(3)', lines: ['log_2(16)', '4'], wrong: [], final: 'correct' },
  { id: 'D19', problem: 'Use a calculator to evaluate 5 ln(3)', lines: ['5 * 1.0986', '5.493'], wrong: [], final: 'correct' },
  { id: 'D20', problem: 'Factor x^4 - 5x^2 + 4', lines: ['let u = x^2', 'u^2 - 5u + 4', '(u - 1)(u - 4)', '(x^2 - 1)(x^2 - 4)', '(x - 1)(x + 1)(x - 2)(x + 2)'], wrong: [], final: 'correct', loose: [1] },
];
