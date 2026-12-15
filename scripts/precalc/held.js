// Held-out set. Written after the prompt and checker were settled on dev.js and
// run once against them frozen. Same author as the prompt and checker, so it is
// held out, not blind. C = correct working, E = one or more planted mistakes.
// Each problem appears typed plainly (a), in LaTeX (b) and loosely (c).
// wrong / final / loose: see dev.js. 'unverified' = no verdict on the answer.
const R = String.raw;
module.exports = [
  { id: 'C1', wrong: [], final: 'correct', variants: {
    a: ['Simplify (x^2 - 5x + 6)/(x^2 - 4)', '(x-2)(x-3) / ((x-2)(x+2))', '(x-3)/(x+2)'],
    b: [R`Simplify $\frac{x^2-5x+6}{x^2-4}$`, R`= \frac{(x-2)(x-3)}{(x-2)(x+2)}`, R`= \frac{x-3}{x+2}`],
    c: ['reduce x squared minus 5x plus 6 over x squared minus 4', 'top: x² - 5x + 6 = (x - 2)(x - 3)', 'bottom: x² - 4 = (x - 2)(x + 2)', 'cancel x - 2 so (x - 3)/(x + 2)'] } },
  { id: 'C2', wrong: [], final: 'correct', variants: {
    a: ['Rationalize the denominator: 6/(sqrt(7) - 1)', '= 6(sqrt(7) + 1)/((sqrt(7) - 1)(sqrt(7) + 1))', '= 6(sqrt(7) + 1)/6', '= sqrt(7) + 1'],
    b: [R`Rationalize $\frac{6}{\sqrt{7}-1}$`, R`\frac{6}{\sqrt7-1}\cdot\frac{\sqrt7+1}{\sqrt7+1}`, R`= \frac{6(\sqrt7+1)}{7-1}`, R`= \sqrt7+1`],
    c: ['get rid of the root on the bottom of 6/(√7 - 1)', 'times by the conjugate', '6(√7 + 1)/(7 - 1)', '√7 + 1'] } },
  { id: 'C3', wrong: [], final: 'correct', variants: {
    a: ['Simplify (1/x - 1/3)/(x - 3)', '= ((3 - x)/(3x))/(x - 3)', '= (3 - x)/(3x(x - 3))', '= -1/(3x)'],
    b: [R`Simplify $\dfrac{\frac1x-\frac13}{x-3}$`, R`\frac{\frac{3-x}{3x}}{x-3}`, R`\frac{3-x}{3x(x-3)}`, R`-\frac{1}{3x}`],
    c: ['simplify (1/x - 1/3) ÷ (x - 3)', '1/x - 1/3 = (3 - x)/3x', '(3 - x)/3x ÷ (x - 3) = (3 - x)/(3x(x - 3))', '3 - x is -(x - 3)', 'so -1/(3x)'] } },
  { id: 'C4', wrong: [], final: 'correct', variants: {
    a: ['Expand (a - 2b)^3', '(a - 2b)(a^2 - 4ab + 4b^2)', 'a^3 - 4a^2 b + 4ab^2 - 2a^2 b + 8ab^2 - 8b^3', 'a^3 - 6a^2 b + 12ab^2 - 8b^3'],
    b: [R`Expand $(a-2b)^3$`, R`(a-2b)^2 = a^2-4ab+4b^2`, R`(a-2b)(a^2-4ab+4b^2) = a^3-4a^2b+4ab^2-2a^2b+8ab^2-8b^3`, R`= a^3-6a^2b+12ab^2-8b^3`],
    c: ['multiply out (a - 2b) cubed', 'a³ + 3a²(-2b) + 3a(-2b)² + (-2b)³', 'a³ - 6a²b + 12ab² - 8b³'] } },
  { id: 'C5', wrong: [], final: 'correct', variants: {
    a: ['Factor 8x^3 + 27', '(2x)^3 + 3^3', '(2x + 3)(4x^2 - 6x + 9)'],
    b: [R`Factor completely: $8x^3+27$`, R`= (2x)^3+3^3`, R`= (2x+3)\left((2x)^2-(2x)(3)+3^2\right)`, R`= (2x+3)(4x^2-6x+9)`],
    c: ['factorise 8x³ + 27', 'sum of cubes a³ + b³ = (a + b)(a² - ab + b²)', 'a = 2x, b = 3', '(2x + 3)(4x² - 6x + 9)'] }, loose: [] },
  { id: 'C6', wrong: [], final: 'correct', variants: {
    a: ['Condense 2 ln(x) - (1/2) ln(y) + 3 ln(z)', 'ln(x^2) - ln(y^(1/2)) + ln(z^3)', 'ln(x^2 z^3 / sqrt(y))'],
    b: [R`Write as a single logarithm: $2\ln x-\tfrac12\ln y+3\ln z$`, R`= \ln x^2-\ln\sqrt{y}+\ln z^3`, R`= \ln\frac{x^2}{\sqrt y}+\ln z^3`, R`= \ln\frac{x^2z^3}{\sqrt y}`],
    c: ['make it one log: 2lnx - ½lny + 3lnz', 'lnx² - ln√y + lnz³', 'ln(x²z³/√y)'] } },
  { id: 'C7', wrong: [], final: 'correct', variants: {
    a: ['Evaluate log_9(27)', '= log_3(27)/log_3(9)', '= 3/2'],
    b: [R`Find the exact value of $\log_9 27$`, R`\frac{\log_3 27}{\log_3 9}`, R`= \frac{3}{2}`],
    c: ['what is log base 9 of 27', 'change of base: ln 27 / ln 9', '3 ln 3 / 2 ln 3', '3/2'] } },
  { id: 'C8', wrong: [], final: 'correct', variants: {
    a: ['Find the exact value of tan(15°)', 'tan(45° - 30°) = (tan 45° - tan 30°)/(1 + tan 45° tan 30°)', '= (1 - 1/sqrt(3))/(1 + 1/sqrt(3))', '= (sqrt(3) - 1)/(sqrt(3) + 1)', '= (4 - 2 sqrt(3))/2', '= 2 - sqrt(3)'],
    b: [R`Find the exact value of $\tan\frac{\pi}{12}$`, R`\tan\left(\frac{\pi}{4}-\frac{\pi}{6}\right)`, R`= \frac{1-\frac{\sqrt3}{3}}{1+\frac{\sqrt3}{3}}`, R`= \frac{3-\sqrt3}{3+\sqrt3}`, R`= 2-\sqrt3`],
    c: ['tan 15 degrees exactly', '15 = 45 - 30', '(1 - √3/3)/(1 + √3/3)', '(3 - √3)/(3 + √3)', '(3 - √3)²/6 = (12 - 6√3)/6', '2 - √3'] }, loose: [1] },
  { id: 'C9', wrong: [], final: 'correct', variants: {
    a: ['Prove that sin(2x)/(1 + cos(2x)) = tan(x)', 'LHS = 2 sin x cos x/(1 + 2cos^2 x - 1)', '= 2 sin x cos x/(2 cos^2 x)', '= sin x/cos x', '= tan x'],
    b: [R`Verify the identity $\frac{\sin 2x}{1+\cos 2x}=\tan x$`, R`\frac{\sin 2x}{1+\cos 2x} = \frac{2\sin x\cos x}{2\cos^2 x}`, R`= \frac{\sin x}{\cos x} = \tan x`],
    c: ['show sin2x over 1 + cos2x equals tanx', 'sin2x = 2sinxcosx', '1 + cos2x = 2cos²x', '2sinxcosx / 2cos²x', 'sinx/cosx = tanx'] } },
  { id: 'C10', wrong: [], final: 'correct', variants: {
    a: ['Prove 1/(1 - sin x) + 1/(1 + sin x) = 2 sec^2 x', '((1 + sin x) + (1 - sin x))/((1 - sin x)(1 + sin x))', '2/(1 - sin^2 x)', '2/cos^2 x', '2 sec^2 x'],
    b: [R`Prove that $\frac{1}{1-\sin\theta}+\frac{1}{1+\sin\theta}=2\sec^2\theta$`, R`\text{LHS}=\frac{1+\sin\theta+1-\sin\theta}{1-\sin^2\theta}`, R`=\frac{2}{\cos^2\theta}`, R`=2\sec^2\theta=\text{RHS}`],
    c: ['show that 1/(1 - sinA) + 1/(1 + sinA) = 2sec²A', 'common denominator 1 - sin²A', '2/(1 - sin²A)', '1 - sin²A = cos²A', '2/cos²A = 2sec²A done'] }, loose: [] },
  { id: 'C11', wrong: [], final: 'correct', variants: {
    a: ['Simplify e^(2 ln x + ln 3)', '= e^(ln x^2) * e^(ln 3)', '= 3x^2'],
    b: [R`Simplify $e^{2\ln x+\ln 3}$`, R`= e^{\ln x^2}\cdot e^{\ln 3}`, R`= x^2\cdot 3`, R`= 3x^2`],
    c: ['simplify e to the (2lnx + ln3)', '2lnx + ln3 = ln(3x²)', 'e^ln(3x²) = 3x²'] } },
  { id: 'C12', wrong: [], final: 'correct', variants: {
    a: ['Simplify (16x^8)^(3/4) / x^2', '16^(3/4) x^6 / x^2', '8x^6/x^2', '8x^4'],
    b: [R`Simplify $\frac{(16x^8)^{3/4}}{x^2}$`, R`\frac{16^{3/4}x^{6}}{x^2}`, R`\frac{(\sqrt[4]{16})^3x^6}{x^2}`, R`8x^4`],
    c: ['simplify (16x⁸)^¾ ÷ x²', '16^¾ = 8', '8x⁶ ÷ x²', '8x⁴'] } },
  { id: 'C13', wrong: [], final: 'correct', variants: {
    a: ['Prove sec^2 x - 1 = sin^2 x sec^2 x', 'LHS = tan^2 x', 'RHS = sin^2 x / cos^2 x', 'RHS = tan^2 x', 'LHS = RHS'],
    b: [R`Show that $\sec^2x-1=\sin^2x\sec^2x$`, R`\text{RHS}=\sin^2x\cdot\frac{1}{\cos^2x}`, R`=\tan^2x`, R`=\sec^2x-1=\text{LHS}`],
    c: ['prove sec²x - 1 = sin²x sec²x', 'left side: sec²x - 1 = tan²x', 'right side: sin²x sec²x = sin²x/cos²x = tan²x', 'same'] } },

  { id: 'E1', wrong: [3], final: 'incorrect', variants: {
    a: ['Simplify (x^2 + 3x + 2)/(x^2 + 2x)', '(x+1)(x+2)/(x(x+2))', '(x+1)/x', '1'],
    b: [R`Simplify $\frac{x^2+3x+2}{x^2+2x}$`, R`= \frac{(x+1)(x+2)}{x(x+2)}`, R`= \frac{x+1}{x}`, R`= 1+1 = 2`],
    c: ['simplify x² + 3x + 2 over x² + 2x', '(x + 1)(x + 2) / x(x + 2)', '(x + 1)/x', 'cancel the x: 1'] } },
  { id: 'E2', wrong: [2], final: 'incorrect', variants: {
    a: ['Simplify 3/(x - 2) - 2/(x + 1)', '= (3(x + 1) - 2(x - 2))/((x - 2)(x + 1))', '= (3x + 3 - 2x - 4)/((x - 2)(x + 1))', '= (x - 1)/((x - 2)(x + 1))'],
    b: [R`Write as one fraction: $\frac{3}{x-2}-\frac{2}{x+1}$`, R`\frac{3(x+1)-2(x-2)}{(x-2)(x+1)}`, R`\frac{3x+3-2x-4}{(x-2)(x+1)}`, R`\frac{x-1}{(x-2)(x+1)}`],
    c: ['3/(x - 2) take away 2/(x + 1) as a single fraction', '[3(x + 1) - 2(x - 2)] / (x - 2)(x + 1)', '[3x + 3 - 2x - 4] / (x - 2)(x + 1)', '(x - 1) / (x - 2)(x + 1)'] } },
  { id: 'E3', wrong: [1], final: 'incorrect', variants: {
    a: ['Expand and simplify (3x + 2y)^2 - (x - y)^2', '9x^2 + 12xy + 4y^2 - x^2 + 2xy + y^2', '8x^2 + 14xy + 5y^2'],
    b: [R`Expand $(3x+2y)^2-(x-y)^2$`, R`= 9x^2+12xy+4y^2-x^2-2xy+y^2`, R`= 8x^2+10xy+5y^2`],
    c: ['multiply out (3x + 2y)² - (x - y)²', '9x² + 4y² - (x² - 2xy + y²)', '8x² + 2xy + 3y²'] } },
  { id: 'E4', wrong: [3], final: 'incorrect', variants: {
    a: ['Factor 12x^2 - 5x - 2', '12x^2 - 8x + 3x - 2', '4x(3x - 2) + 1(3x - 2)', '(4x - 1)(3x - 2)'],
    b: [R`Factor $12x^2-5x-2$`, R`12x^2-8x+3x-2`, R`4x(3x-2)+(3x-2)`, R`4x(3x-2)`],
    c: ['factorise 12x² - 5x - 2', '12x² + 3x - 8x - 2', '3x(4x + 1) - 2(4x + 1)', '(3x + 2)(4x + 1)'] } },
  { id: 'E5', wrong: [1], final: 'incorrect', variants: {
    a: ['Simplify (x^-2 y^3)^-2', 'x^-4 y^1', 'y/x^4'],
    b: [R`Simplify $(x^{-2}y^3)^{-2}$ with positive exponents`, R`= x^{4}y^{6}`, R`= (x^2y^3)^2`],
    c: ['simplify (x⁻²y³)⁻²', 'x⁴y³', 'that is the answer'] }, loose: [] },
  { id: 'E6', wrong: [3], final: 'incorrect', variants: {
    a: ['Simplify log_2(x^2 + 4x) - log_2(x)', 'log_2((x^2 + 4x)/x)', 'log_2(x + 4)', 'log_2(x) + 2'],
    b: [R`Simplify $\log_2(x^2+4x)-\log_2 x$`, R`= \log_2\frac{x^2+4x}{x}`, R`= \log_2(x+4)`, R`= \log_2 x+\log_2 4`],
    c: ['write log₂(x² + 4x) - log₂(x) as simply as possible', 'log₂ of (x² + 4x)/x', 'log₂(x + 4)', 'log₂x · log₂4'] } },
  { id: 'E7', wrong: [2], final: 'incorrect', variants: {
    a: ['Find the exact value of sin(7π/6) + cos(5π/3)', 'sin(7π/6) = -1/2', 'cos(5π/3) = -1/2', '-1/2 + (-1/2) = -1'],
    b: [R`Evaluate $\sin\frac{7\pi}{6}+\cos\frac{5\pi}{3}$`, R`= -\frac12+\cos\frac{5\pi}{3}`, R`= -\frac12+\frac{\sqrt3}{2}`, R`= \frac{\sqrt3-1}{2}`],
    c: ['sin 210° + cos 300°', 'sin 210° = -½', 'cos 300° = -½', 'total = -1'] }, loose: [3] },
  { id: 'E8', wrong: [1], final: 'incorrect', variants: {
    a: ['Find the exact value of cos(105°)', 'cos(60° + 45°) = cos 60° cos 45° + sin 60° sin 45°', '= (1/2)(sqrt(2)/2) + (sqrt(3)/2)(sqrt(2)/2)', '= (sqrt(2) + sqrt(6))/4'],
    b: [R`Find $\cos 105^\circ$ exactly`, R`\cos(60^\circ+45^\circ)=\cos60^\circ+\cos45^\circ`, R`=\frac12+\frac{\sqrt2}{2}`, R`=\frac{1+\sqrt2}{2}`],
    c: ['cos 105 degrees exact value', 'cos(60 + 45) = cos60cos45 + sin60sin45', '√2/4 + √6/4', '(√2 + √6)/4'] } },
  { id: 'E9', wrong: [1, 3], final: 'unverified', variants: {
    a: ['Prove that (sin x + cos x)^2 = 1 + sin(2x)', '= sin^2 x + cos^2 x + sin x cos x', '= 1 + sin x cos x', '= 1 + sin 2x'],
    b: [R`Prove $(\sin x+\cos x)^2=1+\sin 2x$`, R`\text{LHS}=\sin^2x+\sin x\cos x+\cos^2x`, R`=1+\sin x\cos x`, R`=1+\sin 2x`],
    c: ['show (sinx + cosx)² = 1 + sin2x', 'sin²x + cos²x + sinxcosx', '1 + sinxcosx', '1 + sin2x'] } },
  { id: 'E10', wrong: [3], final: 'incorrect', variants: {
    a: ['Simplify sqrt(4x^2 + 36)', 'sqrt(4(x^2 + 9))', '2 sqrt(x^2 + 9)', '2(x + 3)'],
    b: [R`Simplify $\sqrt{4x^2+36}$`, R`= \sqrt{4(x^2+9)}`, R`= 2\sqrt{x^2+9}`, R`= 2x+3`],
    c: ['simplify root of 4x² + 36', '√4 · √(x² + 9)', '2√(x² + 9)', '2(x + 3)'] } },
  { id: 'E11', wrong: [1], final: 'incorrect', variants: {
    a: ['Evaluate 8^(-2/3)', '= -(8^(2/3))', '= -4'],
    b: [R`Evaluate $8^{-2/3}$`, R`= \frac{1}{8^{3/2}}`, R`= \frac{1}{16\sqrt2}`],
    c: ['8 to the power -⅔', '-(∛8)²', '-4'] } },
  { id: 'E12', wrong: [3], final: 'incorrect', variants: {
    a: ['Simplify sin^4 x - cos^4 x', '(sin^2 x - cos^2 x)(sin^2 x + cos^2 x)', 'sin^2 x - cos^2 x', 'cos 2x'],
    b: [R`Simplify $\sin^4x-\cos^4x$`, R`= (\sin^2x-\cos^2x)(\sin^2x+\cos^2x)`, R`= \sin^2x-\cos^2x`, R`= -1`],
    c: ['simplify sin⁴x - cos⁴x', '(sin²x + cos²x)(sin²x - cos²x)', '1 · (sin²x - cos²x)', 'cos2x'] } },
  { id: 'E13', wrong: [1], final: 'incorrect', variants: {
    a: ['Expand ln(x^3/(yz))', '3 ln x - ln y + ln z'],
    b: [R`Expand using log laws: $\ln\frac{x^3}{yz}$`, R`= \frac{3\ln x}{\ln y+\ln z}`],
    c: ['expand ln of x³ over yz', '3lnx - lny · lnz'] } },
];
