# Precalculus check, first half: results

2026-12-16. Model: claude-sonnet-5-5. These runs were made before the checker was
connected to the product (v5.4.0-precalculus).

Scope: simplify, expand, factor, log and exponent rules, trig identities, exact
values. The model transcribes; `backend/check/precalc/checker.js` (math.js)
decides every verdict.

| Set | Runs | Planted mistakes caught | Correct lines flagged | Final answers right |
|---|---|---|---|---|
| Development (`dev.js`) | 20 | 5 / 5 | 0 | 20 / 20 |
| Held out 1 (`held.js`) | 78 | 42 / 42 | 1 | 78 / 78 |
| Held out 2 (`held2.js`) | 37 | 17 / 17 | 0 | 36 / 37 |

"Planted" counts mistakes across all runs. Set 1 is 26 problems in three writing
styles (plain, LaTeX, loose), so the same mistake can appear up to three times.

## The two failures, both fixed afterwards

1. **E7-c, a correct line flagged.** `cos 300° = -½` is wrong and was flagged.
   `total = -1` follows from it and was flagged too. The checker now puts the
   student's own fact into the problem and asks whether the line follows. If
   that doesn't explain the line, it gets no verdict.
2. **O2-b, an out-of-scope problem judged.** For `f(g(x))` the model wrote the
   composed function itself, which is the student's first step. Problems with
   named functions are now refused by code, from the typed text.

Fix 1 was made between the two sets, so set 2 tested it on unseen problems. Fix 2
came after set 2 and has only been tested on that problem and in
`scripts/verify/precalc.test.js`.

## What this does not show

- The same author wrote the prompt, the checker and every problem. The sets were
  held out, not blind, unlike calculus round 3.
- The mistakes were planted, not made by real students.
- Each set ran once against the model.
- `results_*.json` holds the transcriptions and the results as first run.
  `precalc.test.js` replays them through the current checker.

Cost: about 2,650 tokens in and 300 out per check, roughly the same as or less
than a calculus check.
