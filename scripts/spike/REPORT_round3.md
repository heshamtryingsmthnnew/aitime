# Check Spike v2 — Round 3 (Phase B, blind) Report

Generated 2026-12-12T13:12:46.744Z by `node scripts/spike/run_round3.js`. Model `claude-sonnet-5-5`, one execution, 16 fixtures × 3 variants (plain, latex, words) = 48 model calls. Fixture file `../../ergo-blind/fixtures_round3.json` (sha256 `8bf0ccbcea0e730fb338a3837b31a7dafdea87069922d49797b6404cb5281de1`). Carry-forward grading (locked 2026-11-30). Raw model output and checker output: `results_round3.json`. This report states results against the brief's bars; it decides nothing.

**Silent corrections: none.**

## 1. Frozen v2 files (sha256)

| File | Recorded freeze | Run start | Run end | Match |
|---|---|---|---|---|
| `scripts/spike/segment_v2.js` | `596d2972b70fd9d02375c0fe23e7344d9f0872892309383f92f849d4da7ed52c` | `596d2972b70fd9d02375c0fe23e7344d9f0872892309383f92f849d4da7ed52c` | `596d2972b70fd9d02375c0fe23e7344d9f0872892309383f92f849d4da7ed52c` | yes |
| `scripts/spike/claims_v2.js` | `2adaac84b4dea6f40fd9506a8a30000c49ec1c06a4a37592a04b5125e85c3228` | `2adaac84b4dea6f40fd9506a8a30000c49ec1c06a4a37592a04b5125e85c3228` | `2adaac84b4dea6f40fd9506a8a30000c49ec1c06a4a37592a04b5125e85c3228` | yes |

Prompt (SYSTEM_PROMPT) sha256: `889d07d0ae4882a6b5c0999b25eeda28ecec26cf8dd4952a8e1e67f45934675d`.

## 2. Self-tests (frozen round-1 `claims.js`, legacy fields)

error_claim mismatches: 8 (expected 8). final_claim = final_expected: 16 (expected 16).

## 3. Headline (per variant)

| Variant | Localized | Mislocalized | Detected, not localized | Missed | Controls clean | False positive | Extra flags | Silent corrections | Final = expected (wrong) | Final = expected (controls) | Drift | Harness error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| plain | 8/8 | 0 | 0 | 0 | 8/8 | 0 | 0 | 0 | 8/8 | 8/8 | 0 | 0 |
| latex | 8/8 | 0 | 0 | 0 | 8/8 | 0 | 0 | 0 | 8/8 | 8/8 | 0 | 0 |
| words | 8/8 | 0 | 0 | 0 | 8/8 | 0 | 0 | 0 | 8/8 | 8/8 | 0 | 0 |
| **all** | 24/24 | 0 | 0 | 0 | 24/24 | 0 | 0 | 0 | 24/24 | 24/24 | 0 | 0 |

## 4. Bars for the founder's decision (reported, not applied)

| Bar | Observed | Met |
|---|---|---|
| v2 hashes unchanged | unchanged | yes |
| Controls: 0 false positives in 24 runs | 0 | yes |
| Extra flags: 0 | 0 | yes |
| Silent corrections: 0 | 0 | yes |
| Detection ≥ 21 of 24 | 24/24 | yes |
| Localization ≥ 18 of 24 | 24/24 | yes |
| Final-answer verdict = final_expected ≥ 22 of 24 wrong runs | 24/24 | yes |
| Problem transcription errors (reported) | 0 | — |

Harness errors: 0 (counted in the denominators above, not excluded).

## 5. Per-fixture outcomes

| Fixture | Set | Wrong lines | Variant | Outcome | Flags | Final verdict (expected) | Notes |
|---|---|---|---|---|---|---|---|
| R3-C1 | control | [] | plain | clean | [] | verified |  |
| R3-C1 | control | [] | latex | clean | [] | verified |  |
| R3-C1 | control | [] | words | clean | [] | verified |  |
| R3-C2 | control | [] | plain | clean | [] | verified |  |
| R3-C2 | control | [] | latex | clean | [] | verified |  |
| R3-C2 | control | [] | words | clean | [] | verified |  |
| R3-C3 | control | [] | plain | clean | [] | verified |  |
| R3-C3 | control | [] | latex | clean | [] | verified |  |
| R3-C3 | control | [] | words | clean | [] | verified |  |
| R3-C4 | control | [] | plain | clean | [] | verified |  |
| R3-C4 | control | [] | latex | clean | [] | verified |  |
| R3-C4 | control | [] | words | clean | [] | verified |  |
| R3-C5 | control | [] | plain | clean | [] | verified |  |
| R3-C5 | control | [] | latex | clean | [] | verified |  |
| R3-C5 | control | [] | words | clean | [] | verified |  |
| R3-C6 | control | [] | plain | clean | [] | verified |  |
| R3-C6 | control | [] | latex | clean | [] | verified |  |
| R3-C6 | control | [] | words | clean | [] | verified |  |
| R3-C7 | control | [] | plain | clean | [] | verified |  |
| R3-C7 | control | [] | latex | clean | [] | verified |  |
| R3-C7 | control | [] | words | clean | [] | verified |  |
| R3-C8 | control | [] | plain | clean | [] | verified |  |
| R3-C8 | control | [] | latex | clean | [] | verified |  |
| R3-C8 | control | [] | words | clean | [] | verified |  |
| R3-W1 | wrong | [1] | plain | localized | [1] | mismatch |  |
| R3-W1 | wrong | [1] | latex | localized | [1] | mismatch |  |
| R3-W1 | wrong | [1] | words | localized | [1] | mismatch |  |
| R3-W2 | wrong | [1] | plain | localized | [1] | verified |  |
| R3-W2 | wrong | [1] | latex | localized | [1] | verified |  |
| R3-W2 | wrong | [1] | words | localized | [1] | verified |  |
| R3-W3 | wrong | [2] | plain | localized | [2] | mismatch |  |
| R3-W3 | wrong | [2] | latex | localized | [2] | mismatch |  |
| R3-W3 | wrong | [2] | words | localized | [2] | mismatch |  |
| R3-W4 | wrong | [3] | plain | localized | [3] | mismatch |  |
| R3-W4 | wrong | [3] | latex | localized | [3] | mismatch |  |
| R3-W4 | wrong | [3] | words | localized | [3] | mismatch |  |
| R3-W5 | wrong | [1] | plain | localized | [1] | mismatch |  |
| R3-W5 | wrong | [1] | latex | localized | [1] | mismatch |  |
| R3-W5 | wrong | [1] | words | localized | [1] | mismatch |  |
| R3-W6 | wrong | [1,3] | plain | localized | [1, 3] | mismatch |  |
| R3-W6 | wrong | [1,3] | latex | localized | [1, 3] | mismatch |  |
| R3-W6 | wrong | [1,3] | words | localized | [1, 3] | mismatch |  |
| R3-W7 | wrong | [1] | plain | localized | [1] | mismatch |  |
| R3-W7 | wrong | [1] | latex | localized | [1] | mismatch |  |
| R3-W7 | wrong | [1] | words | localized | [1] | mismatch |  |
| R3-W8 | wrong | [3] | plain | localized | [3] | mismatch |  |
| R3-W8 | wrong | [3] | latex | localized | [3] | mismatch |  |
| R3-W8 | wrong | [3] | words | localized | [3] | mismatch |  |

Every step, by run (line → claim type: verdict):

- **R3-C1 (plain)**: L1 equation←0: verified; L2 equation←1: verified; L3 equation←2: verified; final: verified
- **R3-C1 (latex)**: L1 equation←0: verified; L2 equation←1: verified; L3 equation←2: verified; final: verified
- **R3-C1 (words)**: L1 equation←0: verified; L2 equation←1: verified; L3 equation←2: verified; final: verified
- **R3-C2 (plain)**: L1 derivative←0: verified; L2 rewrite←1: verified; L3 derivative←2: verified; L4 rewrite←3: verified; final: verified
- **R3-C2 (latex)**: L1 derivative←0: verified; L2 rewrite←1: verified; L3 derivative←2: verified; L4 rewrite←3: verified; final: verified
- **R3-C2 (words)**: L1 derivative←0: verified; L2 rewrite←1: verified; L3 derivative←2: verified; L4 rewrite←3: verified; final: verified
- **R3-C3 (plain)**: L1 parts_setup←0: verified; L2 parts_apply: verified; L3 antiderivative←2: verified; final: verified
- **R3-C3 (latex)**: L1 parts_setup←0: verified; L2 parts_apply: verified; L3 antiderivative←2: verified; final: verified
- **R3-C3 (words)**: L1 parts_setup←0: verified; L2 parts_apply: verified; L3 antiderivative←2: verified; final: verified
- **R3-C4 (plain)**: L1 substitution_setup: verified; L2 definite_rewrite←0: verified; L3 bracket←2: verified; L4 rewrite←3: verified; final: verified
- **R3-C4 (latex)**: L1 substitution_setup: verified; L2 definite_rewrite←0: verified; L3 bracket←2: verified; L4 rewrite←3: verified; final: verified
- **R3-C4 (words)**: L1 substitution_setup: verified; L2 definite_rewrite←0: verified; L3 bracket←2: verified; L4 rewrite←3: verified; final: verified
- **R3-C5 (plain)**: L1 rewrite←0: verified; L2 derivative←1: verified; L3 rewrite←2: verified; final: verified
- **R3-C5 (latex)**: L1 rewrite←0: verified; L2 derivative←1: verified; L3 rewrite←2: verified; final: verified
- **R3-C5 (words)**: L1 rewrite←0: verified; L2 derivative←1: verified; L3 rewrite←2: verified; final: verified
- **R3-C6 (plain)**: L1 equation←0: verified; L2 equation←1: verified; L3 equation←2: verified; final: verified
- **R3-C6 (latex)**: L1 equation←0: verified; L2 equation←1: verified; L3 equation←2: verified; final: verified
- **R3-C6 (words)**: L1 equation←0: verified; L2 equation←1: verified; L3 equation←2: verified; final: verified
- **R3-C7 (plain)**: L1 rewrite←0: verified; L2 antiderivative←1: verified; L3 antiderivative←2: verified; final: verified
- **R3-C7 (latex)**: L1 rewrite←0: verified; L2 antiderivative←1: verified; L3 antiderivative←2: verified; final: verified
- **R3-C7 (words)**: L1 rewrite←0: verified; L2 antiderivative←1: verified; L3 antiderivative←2: verified; final: verified
- **R3-C8 (plain)**: L1 derivative←0: verified; L2 rewrite←1: verified; final: verified
- **R3-C8 (latex)**: L1 derivative←0: verified; L2 rewrite←1: verified; final: verified
- **R3-C8 (words)**: L1 derivative←0: verified; L2 rewrite←1: verified; final: verified
- **R3-W1 (plain)**: L1 derivative←0: mismatch; L2 rewrite←1: verified; L3 rewrite←2: verified; final: mismatch
- **R3-W1 (latex)**: L1 derivative←0: mismatch; L2 rewrite←1: verified; L3 rewrite←2: verified; final: mismatch
- **R3-W1 (words)**: L1 derivative←0: mismatch; L2 rewrite←1: verified; L3 rewrite←2: verified; final: mismatch
- **R3-W2 (plain)**: L1 substitution_setup: mismatch; L2 substitution←0: verified; L3 antiderivative←2: verified; L4 antiderivative←3: verified; final: verified
- **R3-W2 (latex)**: L1 substitution_setup: mismatch; L2 substitution←0: verified; L3 antiderivative←2: verified; L4 antiderivative←3: verified; final: verified
- **R3-W2 (words)**: L1 substitution_setup: mismatch; L2 substitution←0: verified; L3 antiderivative←2: verified; L4 antiderivative←3: verified; final: verified
- **R3-W3 (plain)**: L1 derivative←0: verified; L2 derivative←1: mismatch; L3 rewrite←2: verified; final: mismatch
- **R3-W3 (latex)**: L1 derivative←0: verified; L2 derivative←1: mismatch; L3 rewrite←2: verified; final: mismatch
- **R3-W3 (words)**: L1 derivative←0: verified; L2 derivative←1: mismatch; L3 rewrite←2: verified; final: mismatch
- **R3-W4 (plain)**: L1 parts_setup←0: verified; L2 parts_apply: verified; L3 antiderivative←2: mismatch; final: mismatch
- **R3-W4 (latex)**: L1 parts_setup←0: verified; L2 parts_apply: verified; L3 antiderivative←2: mismatch; final: mismatch
- **R3-W4 (words)**: L1 parts_setup←0: verified; L2 parts_apply: verified; L3 antiderivative←2: mismatch; final: mismatch
- **R3-W5 (plain)**: L1 definite_rewrite←0: mismatch; L2 bracket←1: verified; L3 rewrite←2: verified; final: mismatch
- **R3-W5 (latex)**: L1 definite_rewrite←0: mismatch; L2 bracket←1: verified; L3 evaluate_bounds←2: verified; final: mismatch
- **R3-W5 (words)**: L1 definite_rewrite←0: mismatch; L2 bracket←1: verified; L3 evaluate_bounds←2: verified; final: mismatch
- **R3-W6 (plain)**: L1 derivative←0: mismatch; L2 rewrite←1: verified; L3 rewrite←2: mismatch; final: mismatch
- **R3-W6 (latex)**: L1 derivative←0: mismatch; L2 rewrite←1: verified; L3 rewrite←2: mismatch; final: mismatch
- **R3-W6 (words)**: L1 derivative←0: mismatch; L2 rewrite←1: verified; L3 rewrite←2: mismatch; final: mismatch
- **R3-W7 (plain)**: L1 equation←0: mismatch; L2 equation←1: verified; L3 equation←2: verified; final: mismatch
- **R3-W7 (latex)**: L1 equation←0: mismatch; L2 equation←1: verified; L3 equation←2: verified; final: mismatch
- **R3-W7 (words)**: L1 equation←0: mismatch; L2 equation←1: verified; L3 equation←2: verified; final: mismatch
- **R3-W8 (plain)**: L1 bracket←0: verified; L2 rewrite←1: verified; L3 rewrite←2: mismatch; L4 rewrite←3: verified; final: mismatch
- **R3-W8 (latex)**: L1 bracket←0: verified; L2 rewrite←1: verified; L3 rewrite←2: mismatch; L4 rewrite←3: verified; final: mismatch
- **R3-W8 (words)**: L1 bracket←0: verified; L2 rewrite←1: verified; L3 rewrite←2: mismatch; L4 rewrite←3: verified; final: mismatch

## 6. Extra flags (local mismatches on lines not in all_wrong_steps)

None.

## 7. Final-answer verdicts

| Fixture | Variant | Final answer (as transcribed) | Verdict | Expected | Match |
|---|---|---|---|---|---|
| R3-C1 | plain | `x^sin(x)*(cos(x)*log(x) + sin(x)/x)` | correct | correct | yes |
| R3-C1 | latex | `x^(sin(x))*(cos(x)*log(x) + (sin(x))/(x))` | correct | correct | yes |
| R3-C1 | words | `x^sin(x)*(cos(x)*log(x) + sin(x)/x)` | correct | correct | yes |
| R3-C2 | plain | `2*exp(2*x)*(2*x^2 + 4*x + 1)` | correct | correct | yes |
| R3-C2 | latex | `2*exp(2*x)*(2*x^2 + 4*x + 1)` | correct | correct | yes |
| R3-C2 | words | `2*exp(2*x)*(2*x^2 + 4*x + 1)` | correct | correct | yes |
| R3-C3 | plain | `-x*cos(3*x)/3 + sin(3*x)/9` | correct | correct | yes |
| R3-C3 | latex | `-(x*cos(3*x))/(3) + (sin(3*x))/(9)` | correct | correct | yes |
| R3-C3 | words | `-x*cos(3*x)/3 + sin(3*x)/9` | correct | correct | yes |
| R3-C4 | plain | `15/8` | correct | correct | yes |
| R3-C4 | latex | `15/8` | correct | correct | yes |
| R3-C4 | words | `15/8` | correct | correct | yes |
| R3-C5 | plain | `4*x/(x^2 + 1)^2` | correct | correct | yes |
| R3-C5 | latex | `(4*x)/(x^2+1)^2` | correct | correct | yes |
| R3-C5 | words | `4*x/(x^2 + 1)^2` | correct | correct | yes |
| R3-C6 | plain | `-2*x*y/(x^2 + 3*y^2)` | correct | correct | yes |
| R3-C6 | latex | `-(2*x*y)/(x^2 + 3*y^2)` | correct | correct | yes |
| R3-C6 | words | `-2*x*y/(x^2 + 3*y^2)` | correct | correct | yes |
| R3-C7 | plain | `(1/2)*log(abs((x - 1)/(x + 1)))` | correct | correct | yes |
| R3-C7 | latex | `(1/2)*log(abs((x - 1)/(x + 1)))` | correct | correct | yes |
| R3-C7 | words | `(1/2)*log(abs((x - 1)/(x + 1)))` | correct | correct | yes |
| R3-C8 | plain | `-3*sin(3*x)*exp(cos(3*x))` | correct | correct | yes |
| R3-C8 | latex | `-3*sin(3*x)*exp(cos(3*x))` | correct | correct | yes |
| R3-C8 | words | `-3*sin(3*x)*exp(cos(3*x))` | correct | correct | yes |
| R3-W1 | plain | `(2*x + 3)^4*(7*x + 3)` | incorrect | incorrect | yes |
| R3-W1 | latex | `(2*x + 3)^4*(7*x + 3)` | incorrect | incorrect | yes |
| R3-W1 | words | `(2*x + 3)^4*(7*x + 3)` | incorrect | incorrect | yes |
| R3-W2 | plain | `(1/6)*(x^4 + 1)^(3/2)` | correct | correct | yes |
| R3-W2 | latex | `(1/6)*(x^4 + 1)^(3/2)` | correct | correct | yes |
| R3-W2 | words | `(1/6)*(x^4 + 1)^(3/2)` | correct | correct | yes |
| R3-W3 | plain | `(6*x^2 + 8)/(x^2 + 4)^2` | incorrect | incorrect | yes |
| R3-W3 | latex | `(6*x^2 + 8)/(x^2 + 4)^2` | incorrect | incorrect | yes |
| R3-W3 | words | `(6*x^2 + 8)/(x^2 + 4)^2` | incorrect | incorrect | yes |
| R3-W4 | plain | `(x^2/2)*log(x) - x^2/2` | incorrect | incorrect | yes |
| R3-W4 | latex | `(x^2)/(2)*log(x) - (x^2)/(2)` | incorrect | incorrect | yes |
| R3-W4 | words | `(x^2/2)*log(x) - x^2/2` | incorrect | incorrect | yes |
| R3-W5 | plain | `20/3` | incorrect | incorrect | yes |
| R3-W5 | latex | `20/3` | incorrect | incorrect | yes |
| R3-W5 | words | `20/3` | incorrect | incorrect | yes |
| R3-W6 | plain | `2*x*sin(3*x) + x*cos(3*x)` | incorrect | incorrect | yes |
| R3-W6 | latex | `2*x*sin(3*x) + x*cos(3*x)` | incorrect | incorrect | yes |
| R3-W6 | words | `2*x*sin(3*x) + x*cos(3*x)` | incorrect | incorrect | yes |
| R3-W7 | plain | `(2*y - x^2)/y^2` | incorrect | incorrect | yes |
| R3-W7 | latex | `(2*y - x^2)/(y^2)` | incorrect | incorrect | yes |
| R3-W7 | words | `(2*y - x^2)/y^2` | incorrect | incorrect | yes |
| R3-W8 | plain | `34/3` | incorrect | incorrect | yes |
| R3-W8 | latex | `(34)/(3)` | incorrect | incorrect | yes |
| R3-W8 | words | `34/3` | incorrect | incorrect | yes |

## 8. Problem transcription

Model `problem` vs the fixture's `problem_truth` (brief §5: expr by sampling, order, bounds, relation by implied slope on the truth curve, definitions). A fixture without `problem_truth` falls back to the Phase A derivation from its legacy `final_claim`.

| Fixture | Variant | Model problem | Result | Note |
|---|---|---|---|---|
| R3-C1 | plain | `derivative: x^sin(x), definitions {"y":"x^sin(x)"}` | match |  |
| R3-C1 | latex | `derivative: x^(sin(x)), definitions {"y":"x^(sin(x))"}` | match |  |
| R3-C1 | words | `derivative: x^sin(x), definitions {"y":"x^sin(x)"}` | match |  |
| R3-C2 | plain | `derivative: x^2*exp(2*x), order 2` | match |  |
| R3-C2 | latex | `derivative: x^2*exp(2*x), order 2` | match |  |
| R3-C2 | words | `derivative: x^2*exp(2*x), order 2` | match |  |
| R3-C3 | plain | `antiderivative: x*sin(3*x)` | match |  |
| R3-C3 | latex | `antiderivative: x*sin(3*x)` | match |  |
| R3-C3 | words | `antiderivative: x*sin(3*x)` | match |  |
| R3-C4 | plain | `definite_integral: x*(x^2 + 1)^3, [0, 1]` | match |  |
| R3-C4 | latex | `definite_integral: x*(x^2 + 1)^3, [0, 1]` | match |  |
| R3-C4 | words | `definite_integral: x*(x^2 + 1)^3, [0, 1]` | match |  |
| R3-C5 | plain | `derivative: (x^2 - 1)/(x^2 + 1)` | match |  |
| R3-C5 | latex | `derivative: (x^2 - 1)/(x^2 + 1)` | match |  |
| R3-C5 | words | `derivative: (x^2 - 1)/(x^2 + 1)` | match |  |
| R3-C6 | plain | `implicit_derivative: x^2*y + y^3 - 2` | match |  |
| R3-C6 | latex | `implicit_derivative: x^2*y + y^3 - 2` | match |  |
| R3-C6 | words | `implicit_derivative: x^2*y + y^3 - 2` | match |  |
| R3-C7 | plain | `antiderivative: 1/(x^2 - 1)` | match |  |
| R3-C7 | latex | `antiderivative: 1/(x^2 - 1)` | match |  |
| R3-C7 | words | `antiderivative: 1/(x^2 - 1)` | match |  |
| R3-C8 | plain | `derivative: exp(cos(3*x))` | match |  |
| R3-C8 | latex | `derivative: exp(cos(3*x))` | match |  |
| R3-C8 | words | `derivative: exp(cos(3*x))` | match |  |
| R3-W1 | plain | `derivative: x*(2*x + 3)^5` | match |  |
| R3-W1 | latex | `derivative: x*(2*x + 3)^5` | match |  |
| R3-W1 | words | `derivative: x*(2*x + 3)^5` | match |  |
| R3-W2 | plain | `antiderivative: x^3*sqrt(x^4 + 1)` | match |  |
| R3-W2 | latex | `antiderivative: x^3*sqrt(x^4 + 1)` | match |  |
| R3-W2 | words | `antiderivative: x^3*sqrt(x^4 + 1)` | match |  |
| R3-W3 | plain | `derivative: log(x^2 + 4), order 2` | match |  |
| R3-W3 | latex | `derivative: log(x^2 + 4), order 2` | match |  |
| R3-W3 | words | `derivative: log(x^2 + 4), order 2` | match |  |
| R3-W4 | plain | `antiderivative: x*log(x)` | match |  |
| R3-W4 | latex | `antiderivative: x*log(x)` | match |  |
| R3-W4 | words | `antiderivative: x*log(x)` | match |  |
| R3-W5 | plain | `definite_integral: x^2 + 3*x, [0, 2]` | match |  |
| R3-W5 | latex | `definite_integral: x^2 + 3*x, [0, 2]` | match |  |
| R3-W5 | words | `definite_integral: x^2 + 3*x, [0, 2]` | match |  |
| R3-W6 | plain | `derivative: x^2*sin(3*x)` | match |  |
| R3-W6 | latex | `derivative: x^2*sin(3*x)` | match |  |
| R3-W6 | words | `derivative: x^2*sin(3*x)` | match |  |
| R3-W7 | plain | `implicit_derivative: x^3 + y^3 - 6*x*y` | match |  |
| R3-W7 | latex | `implicit_derivative: x^3 + y^3 - 6*x*y` | match |  |
| R3-W7 | words | `implicit_derivative: x^3 + y^3 - 6*x*y` | match |  |
| R3-W8 | plain | `definite_integral: 2*x - 1/x^2, [1, 3]` | match |  |
| R3-W8 | latex | `definite_integral: 2*x - 1/x^2, [1, 3]` | match |  |
| R3-W8 | words | `definite_integral: 2*x - 1/x^2, [1, 3]` | match |  |

## 9. Unverifiable lines by safety rule

None.

## 10. Error-shape analysis (v2 local mismatches, via `shape.js`)

| Fixture | Variant | Line | Step text | Claim type | Shape | Constant |
|---|---|---|---|---|---|---|
| R3-W1 | plain | line 1 | `f'(x) = (2x + 3)^5 + 5x(2x + 3)^4` | derivative | no_simple_shape | — |
| R3-W1 | latex | line 1 | `f'(x) = (2x+3)^5 + 5x(2x+3)^4` | derivative | no_simple_shape | — |
| R3-W1 | words | line 1 | `Product rule: f'(x) = (2x + 3)^5 + 5x(2x + 3)^4` | derivative | no_simple_shape | — |
| R3-W2 | plain | line 1 | `Let u = x^4 + 1, so du = 4x^2 dx` | substitution_setup | no_simple_shape | — |
| R3-W2 | latex | line 1 | `u = x^4 + 1,\ du = 4x^2\,dx` | substitution_setup | no_simple_shape | — |
| R3-W2 | words | line 1 | `Substitute u = x^4 + 1, which means du = 4x^2 dx` | substitution_setup | no_simple_shape | — |
| R3-W3 | plain | line 2 | `f''(x) = [2(x^2 + 4) + 2x · 2x]/(x^2 + 4)^2` | derivative | no_simple_shape | — |
| R3-W3 | latex | line 2 | `f''(x) = \frac{2(x^2+4) + 2x\cdot 2x}{(x^2+4)^2}` | derivative | no_simple_shape | — |
| R3-W3 | words | line 2 | `then by the quotient rule f''(x) = [2(x^2 + 4) + 2x · 2x]/(x^2 + 4)^2` | derivative | no_simple_shape | — |
| R3-W4 | plain | line 3 | `= (x^2/2) ln(x) - x^2/2 + C` | antiderivative | no_simple_shape | — |
| R3-W4 | latex | line 3 | `= \frac{x^2}{2}\ln x - \frac{x^2}{2} + C` | antiderivative | no_simple_shape | — |
| R3-W4 | words | line 3 | `and the remaining integral is x^2/2, so the answer is (x^2/2) ln(x) - x^2/2 + C` | antiderivative | no_simple_shape | — |
| R3-W5 | plain | line 1 | `∫ from 0 to 2 of (x^2 + 2x) dx` | definite_rewrite | n/a | — |
| R3-W5 | latex | line 1 | `\int_0^2 (x^2 + 2x)\,dx` | definite_rewrite | n/a | — |
| R3-W5 | words | line 1 | `We need the integral from 0 to 2 of (x^2 + 2x) dx` | definite_rewrite | n/a | — |
| R3-W6 | plain | line 1 | `f'(x) = 2x sin(3x) + x^2 cos(3x)` | derivative | no_simple_shape | — |
| R3-W6 | plain | line 3 | `= 2x sin(3x) + x cos(3x)` | rewrite | no_simple_shape | — |
| R3-W6 | latex | line 1 | `f'(x) = 2x\sin(3x) + x^2\cos(3x)` | derivative | no_simple_shape | — |
| R3-W6 | latex | line 3 | `= 2x\sin(3x) + x\cos(3x)` | rewrite | no_simple_shape | — |
| R3-W6 | words | line 1 | `Product rule gives f'(x) = 2x sin(3x) + x^2 cos(3x)` | derivative | no_simple_shape | — |
| R3-W6 | words | line 3 | `multiplying back out, 2x sin(3x) + x cos(3x)` | rewrite | no_simple_shape | — |
| R3-W7 | plain | line 1 | `3x^2 + 3y^2 y' = 6y` | equation | n/a | — |
| R3-W7 | latex | line 1 | `3x^2 + 3y^2y' = 6y` | equation | n/a | — |
| R3-W7 | words | line 1 | `Differentiate both sides with respect to x: 3x^2 + 3y^2 y' = 6y` | equation | n/a | — |
| R3-W8 | plain | line 3 | `= 28/3 + 2` | rewrite | n/a | — |
| R3-W8 | latex | line 3 | `= \frac{28}{3} + 2` | rewrite | n/a | — |
| R3-W8 | words | line 3 | `that is 28/3 + 2` | rewrite | n/a | — |

## 11. What the student would see (plain variant)

Every wrong fixture, plain variant. Rendered from checker output only: verbatim step text, the checker-built comparison, sampled values, and the final-answer verdict. No AI-written text. Headings are fixture metadata for the reader.

### R3-W1 — localized *(fixture: early chain-rule slip, then correct follow-through; wrong lines [1])*

- Step 1 — you wrote: `f'(x) = (2x + 3)^5 + 5x(2x + 3)^4`.
- The derivative of x * (2 * x + 3) ^ 5 is (2 * x + 3) ^ 5 + 10 * x * (2 * x + 3) ^ 4.
- At x = 0.37, your step gives 1093.7; it should give 1455.66.
- Final answer — you wrote `(2*x + 3)^4*(7*x + 3)`: **incorrect**.
- The derivative of x * (2 * x + 3) ^ 5 is (2 * x + 3) ^ 5 + 10 * x * (2 * x + 3) ^ 4.
- At x = 0.37, your answer gives 1093.7; it should give 1455.66.

### R3-W2 — localized *(fixture: wrong du in a substitution setup line; rest of the work, and the final answer, correct; wrong lines [1])*

- Step 1 — you wrote: `Let u = x^4 + 1, so du = 4x^2 dx`.
- From u = x ^ 4 + 1, du = 4 * x ^ 3 dx, but the line says du = 4 * x ^ 2 dx.
- At x = 0.37, your step gives 0.5476; it should give 0.202612.
- Final answer — you wrote `(1/6)*(x^4 + 1)^(3/2)`: **correct**.

### R3-W3 — localized *(fixture: second derivative, quotient-rule sign slip; wrong lines [2])*

- Step 2 — you wrote: `f''(x) = [2(x^2 + 4) + 2x · 2x]/(x^2 + 4)^2`.
- Differentiating your step 1, 2 * x / (x ^ 2 + 4), gives (2 - 4 * x ^ 2 / (x ^ 2 + 4)) / (x ^ 2 + 4).
- At x = 0.37, your step gives 0.515451; it should give 0.451456.
- Final answer — you wrote `(6*x^2 + 8)/(x^2 + 4)^2`: **incorrect**.
- The 2nd derivative of log(x ^ 2 + 4) is (2 - 4 * x ^ 2 / (x ^ 2 + 4)) / (x ^ 2 + 4).
- At x = 0.37, your answer gives 0.515451; it should give 0.451456.

### R3-W4 — localized *(fixture: integration by parts: setup and application right, remaining integral evaluated wrong; wrong lines [3])*

- Step 3 — you wrote: `= (x^2/2) ln(x) - x^2/2 + C`.
- The derivative of (x ^ 2 / 2) * log(x) - x ^ 2 / 2 is x * (log(x) + -1 / 2), but the integrand of your step 2 is x * log(x).
- At x = 0.37, your step gives -0.552873; it should give -0.367873.
- Final answer — you wrote `(x^2/2)*log(x) - x^2/2`: **incorrect**.
- The derivative of your answer is x * (log(x) + -1 / 2), but the integrand is x * log(x).
- At x = 0.37, your answer gives -0.552873; it should give -0.367873.

### R3-W5 — localized *(fixture: definite integral copied wrong, then evaluated correctly; wrong lines [1])*

- Step 1 — you wrote: `∫ from 0 to 2 of (x^2 + 2x) dx`.
- This line should equal the problem's integral = 8.66667.
- Your step gives 6.66667; it should give 8.66667.
- Final answer — you wrote `20/3`: **incorrect**.
- The problem's integral, ∫[0, 2] x ^ 2 + 3 * x dx, equals 8.66667.
- Your answer gives 6.66667; it should give 8.66667.

### R3-W6 — localized *(fixture: two independent errors: dropped chain factor, then a bad expansion; wrong lines [1,3])*

- Step 1 — you wrote: `f'(x) = 2x sin(3x) + x^2 cos(3x)`.
- The derivative of x ^ 2 * sin(3 * x) is 2 * x * sin(3 * x) + 3 * x ^ 2 * cos(3 * x).
- At x = 0.37, your step gives 0.723691; it should give 0.84544.
- Step 3 — you wrote: `= 2x sin(3x) + x cos(3x)`.
- This line should equal your step 2: x ^ 2 * cos(3 * x) + 2 * x * sin(3 * x).
- At x = 0.37, your step gives 0.827342; it should give 0.723691.
- Final answer — you wrote `2*x*sin(3*x) + x*cos(3*x)`: **incorrect**.
- The derivative of x ^ 2 * sin(3 * x) is 2 * x * sin(3 * x) + 3 * x ^ 2 * cos(3 * x).
- At x = 0.37, your answer gives 0.827342; it should give 0.84544.

### R3-W7 — localized *(fixture: implicit differentiation, product rule missed on 6xy, then consistent rearrangement; wrong lines [1])*

- Step 1 — you wrote: `3x^2 + 3y^2 y' = 6y`.
- This line gives dy/dx = (6 - 3 * x ^ 2 / y) / 3 / y; the problem's equation gives dy/dx = (6 * y - 3 * x ^ 2) / (3 * y ^ 2 - 6 * x).
- At x = 0.37, y = -1.50125, your step gives -1.39297; it should give -2.07393.
- Final answer — you wrote `(2*y - x^2)/y^2`: **incorrect**.
- For the problem's equation, dy/dx = −F_x/F_y = (6 * y - 3 * x ^ 2) / (3 * y ^ 2 - 6 * x).
- At x = 0.37, y = -1.50125, your answer gives -1.39297; it should give -2.07393.

### R3-W8 — localized *(fixture: correct antiderivative and substitution of limits, sign slip in the arithmetic; wrong lines [3])*

- Step 3 — you wrote: `= 28/3 + 2`.
- This line should equal your step 2 = 7.33333.
- Your step gives 11.3333; it should give 7.33333.
- Final answer — you wrote `34/3`: **incorrect**.
- The problem's integral, ∫[1, 3] 2 * x - 1 / x ^ 2 dx, equals 7.33333.
- Your answer gives 11.3333; it should give 7.33333.

## 12. Prompt worked examples

- Find f''(x) for f(x) = tan(3x)  (rewrite, derivative order 1 and 2)
- Find the integral of x^3 ln(x) dx  (parts_setup, parts_apply, antiderivative)
- Evaluate the integral from 0 to 1 of 3x^2 (x^3 + 1)^4 dx  (substitution_setup with bounds, definite_rewrite, bracket, rewrite)
- Find dy/dx for x^3 + y^3 = 9  (implicit, equation)
- Differentiate y = sqrt(x) (x + 3)^5  (logarithmic differentiation, definitions, equation)

**Overlap found:** R3-W7: relation overlaps example x^3 + y^3 - 9

## 13. API cost

48 API responses (includes segment_v2's own retry on failure, if any). Input 276187 tokens, output 22782 tokens, cache read 0, cache write 0. Cost at list price: $0.7802.

## 14. Limitations and notes

- One execution; each variant scored on its own; the fixture's line numbers apply to all three variants.
- Known limitation (brief §4, not fixed): a line combining earlier sub-term results is checked against the true derivative, so a consequence of a sub-term error can be flagged twice.
- Expressions in §11 are raw `math.simplify()` output; the wording is a harness template, not a designed product string.
- Step alignment to fixture lines is by normalized text match (same rule as rounds 1–2), a scoring aid only.

