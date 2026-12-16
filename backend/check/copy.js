// Check mode — user-facing strings the API returns.

'use strict';

// LOCKED by the founder 2026-12-15 (BRIEF_check_mode.md §7; the last three at
// the STOP 1 review), word for word, with curly apostrophes (U+2019). Any
// change goes back to the founder first.
// The number always comes from billing.js FEATURE_LIMITS.
const LOCKED = {
  // Reworded for precalculus, approved by the founder 2026-12-16.
  unsupported: 'Ergo can\u2019t check this kind of problem yet. For now it checks calculus, and precalculus like simplifying, factoring, logs and trig identities.',
  freeChecksUsed: (limit) => `You\u2019ve used this month\u2019s ${limit} free checks. Pro checks without a limit.`,
  signedOutCheckUsed: (limit) => `Sign in to keep checking. Free accounts get ${limit} checks a month.`,
  overLimit: 'That\u2019s longer than Ergo can check in one go. Split it into smaller parts.',
  missingInput: 'Add the problem and your working to check it.',
  tooFast: 'That\u2019s a lot of checks at once. Wait a minute and try again.',
  failed: 'This check didn\u2019t finish, so there\u2019s no verdict. Try again.',
};

module.exports = { LOCKED };
