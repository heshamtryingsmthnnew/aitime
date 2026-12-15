// The check-mode ports in backend/check/ must be the frozen spike files
// (BRIEF_check_mode.md §3). Each port has to equal its frozen file after the
// listed lines, and only those, are swapped. The prompt, the user message and
// the request are then compared for real, with the model call stubbed.
// A failure here reopens CLAUDE.md §6: stop, don't edit this list to pass.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');

let passed = 0, failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const PROMPT_SHA = '889d07d0ae4882a6b5c0999b25eeda28ecec26cf8dd4952a8e1e67f45934675d';

// file -> [first line, last line, replacement] (1-based, inclusive), bottom first
const ALLOWED = {
  'claims.js': [[11, 14, "const math = require('mathjs');"]],
  'claims_v2.js': [],
  'segment_v2.js': [
    [19, 19, "const MODEL = 'claude-sonnet-5-5';"],
    [13, 17, "const Anthropic = require('@anthropic-ai/sdk');"],
  ],
};
// What those frozen lines may contain: loading code and the model default only.
const HEADER = /^(\/\/.*|const path = require\('path'\);|const \{ createRequire \} = require\('module'\);|const backendRequire = .*|const requireBackend = .*|const math = .*|const Anthropic = .*|const MODEL = .*|.*dotenv.*|)$/;

console.log('\nPorts match the frozen spike files');
for (const [file, swaps] of Object.entries(ALLOWED)) {
  const expected = read('scripts', 'spike', file).split('\n');
  const swapped = [];
  for (const [from, to, line] of swaps) swapped.push(...expected.splice(from - 1, to - from + 1, line));
  assert(expected.join('\n') === read('backend', 'check', file), `${file}: identical outside the allowed lines`);
  const odd = swapped.filter((l) => !HEADER.test(l));
  assert(!odd.length, `${file}: the swapped lines are only loading code${odd.length ? ` — ${JSON.stringify(odd)}` : ''}`);
}

(async () => {
  // Keep backend/.env out of this process: the spike file loads dotenv itself.
  const backendRequire = createRequire(path.join(ROOT, 'backend', 'package.json'));
  const dotenv = backendRequire.resolve('dotenv');
  require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };
  delete process.env.SOLUTION_MODEL;
  process.env.ANTHROPIC_API_KEY = 'stub-no-call-is-made';

  const sdk = backendRequire('@anthropic-ai/sdk');
  const sent = [];
  (sdk.default || sdk.Anthropic || sdk).Messages.prototype.create = async (params) => {
    sent.push(params);
    return { content: [{ type: 'text', text: '{"steps":[]}' }], stop_reason: 'end_turn' };
  };
  const spike = require(path.join(ROOT, 'scripts', 'spike', 'segment_v2.js'));
  const port = require(path.join(ROOT, 'backend', 'check', 'segment_v2.js'));

  console.log('\nPrompt and request');
  assert(sha256(port.SYSTEM_PROMPT) === PROMPT_SHA, 'port prompt sha256 is the frozen one');
  assert(sha256(spike.SYSTEM_PROMPT) === PROMPT_SHA, 'spike prompt sha256 is the frozen one');
  const problem = 'Differentiate x^2 sin(x)';
  const working = "y' = 2x sin(x) + x^2 cos(x)\n= x(2 sin(x) + x cos(x))";
  assert(port.userPrompt(problem, working) === spike.userPrompt(problem, working), 'userPrompt() output is equal');

  await spike.segment(problem, working);
  await port.segment(problem, working);
  assert(sent.length === 2 && JSON.stringify(sent[0]) === JSON.stringify(sent[1]), 'whole request is equal');
  const r = sent[1];
  assert(r.model === 'claude-sonnet-5-5', 'model is pinned to claude-sonnet-5-5');
  assert(r.max_tokens === 8000, 'max_tokens is 8000');
  assert(JSON.stringify(r.thinking) === '{"type":"between_tools"}', 'thinking is off (between_tools)');

  process.env.SOLUTION_MODEL = 'some-other-model';
  delete require.cache[require.resolve(path.join(ROOT, 'backend', 'check', 'segment_v2.js'))];
  assert(require(path.join(ROOT, 'backend', 'check', 'segment_v2.js')).MODEL === 'claude-sonnet-5-5', 'SOLUTION_MODEL does not change the check model');

  console.log('\nThe production wrapper sends the same request');
  const { runCheck } = require(path.join(ROOT, 'backend', 'check', 'run.js'));
  await runCheck({ problem, working: `${working}\r\n\r\n` });
  assert(JSON.stringify(sent[sent.length - 1]) === JSON.stringify(sent[0]), 'run.js request equals the spike request');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
