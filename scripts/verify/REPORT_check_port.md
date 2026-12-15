# Check port — development-set regression

Generated 2026-12-15T09:46:26.650Z by `node scripts/verify/checkPortRegression.js`: the 29 development fixtures (rounds 1 and 2), one run each, through `backend/check/run.js`. Scored as `scripts/spike/run_v2.js` scores.

These fixtures were used to tune v2, so this shows the port behaves like the spike. It isn't new evidence of accuracy. The blind round 3 set was not re-run.

**All targets met.**

| Target | Expected | Observed | Met |
|---|---|---|---|
| Controls clean | 11/11 | 11/11 | yes |
| Wrong, localized on the right line | 18/18 | 18/18 | yes |
| H6 also flags line 5 | yes | flags [1, 5] | yes |
| Extra flags | 0 | 0 | yes |
| Silent corrections | 0 | 0 | yes |
| Final verdicts as expected | 29/29 | 29/29 | yes |

## Latency and cost

| Per check | Median | p90 | Max |
|---|---|---|---|
| Whole check | 3.9 s | 4.6 s | 4.8 s |
| Model call only | 2.7 s | 3.4 s | 3.5 s |

Five checks ran at a time, from a local machine. 29 model calls, 165981 input and 11549 output tokens: $0.4475 at list price ($2 / $10 per million), $0.0154 a check.

## Ported files (sha256, line endings normalised)

| File | sha256 |
|---|---|
| `backend/check/claims.js` | `930f23c0e9ab23e1fcc9688f93f0fecff1b397097e20b1e10fd1c2dffa6a9ce6` |
| `backend/check/claims_v2.js` | `2adaac84b4dea6f40fd9506a8a30000c49ec1c06a4a37592a04b5125e85c3228` |
| `backend/check/segment_v2.js` | `900d74a9d33b765ac6e1f96fabd4a5fa2c70acf95928fd668bea7996d51e2c20` |

## Per fixture

"Page line" is the line the page would name in "Breaks at line N".

| Fixture | Set | Wrong lines | Outcome | Flagged | Page line | Final (expected) | Unread lines | Time |
|---|---|---|---|---|---|---|---|---|
| W1 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 4.4 s |
| W2 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 4.6 s |
| W3 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 3.4 s |
| W4 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 4.1 s |
| W5 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 4.0 s |
| W6 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 4.2 s |
| W7 | wrong | [3] | localized | [3] | 3 | mismatch (mismatch) | — | 4.6 s |
| W8 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 3.2 s |
| W9 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 4.2 s |
| W10 | wrong | [3] | localized | [3] | 3 | mismatch (mismatch) | — | 3.5 s |
| C1 | control | [] | clean | [] | — | verified (verified) | — | 3.3 s |
| C2 | control | [] | clean | [] | — | verified (verified) | — | 4.8 s |
| C3 | control | [] | clean | [] | — | verified (verified) | — | 3.8 s |
| C4 | control | [] | clean | [] | — | verified (verified) | — | 4.2 s |
| C5 | control | [] | clean | [] | — | verified (verified) | — | 4.4 s |
| H1 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 3.2 s |
| H2 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 3.4 s |
| H3 | control | [] | clean | [] | — | verified (verified) | — | 3.9 s |
| H4 | control | [] | clean | [] | — | verified (verified) | — | 3.2 s |
| H5 | control | [] | clean | [] | — | verified (verified) | — | 4.1 s |
| H6 | wrong | [1, 5] | localized | [1, 5] | 1 | verified (verified) | — | 4.5 s |
| H7 | wrong | [3] | localized | [3] | 3 | mismatch (mismatch) | — | 4.7 s |
| H8 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 3.5 s |
| H9 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 3.4 s |
| H10 | wrong | [2] | localized | [2] | 2 | mismatch (mismatch) | — | 3.6 s |
| H11 | control | [] | clean | [] | — | verified (verified) | — | 3.3 s |
| H12 | control | [] | clean | [] | — | verified (verified) | — | 3.1 s |
| H13 | control | [] | clean | [] | — | verified (verified) | — | 4.2 s |
| H14 | wrong | [1] | localized | [1] | 1 | mismatch (mismatch) | — | 3.8 s |

Extra flags: none. Wrong lines not flagged: none.
Display: 0 expressions without LaTeX, 0 references shown in decimals instead of exactly.
