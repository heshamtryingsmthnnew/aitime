// Development-set regression through the production check path
// (BRIEF_check_mode.md §3). 29 real model calls, about $0.45, so this is NOT
// part of scripts/verify/run.js.
//   node scripts/verify/checkPortRegression.js
// Scored exactly as scripts/spike/run_v2.js scores (alignStep and score are
// copied from it), against the §7 targets of BRIEF_check_spike_round3.md.
// Writes REPORT_check_port.md. A missed target reopens CLAUDE.md §6: stop.

'use strict';

const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const ROOT = path.join(__dirname, '..', '..');
const SPIKE = path.join(ROOT, 'scripts', 'spike');
const backendRequire = createRequire(path.join(ROOT, 'backend', 'package.json'));

// Only the model key enters this process: no database credentials.
{
  const env = {};
  backendRequire('dotenv').config({ path: path.join(ROOT, 'backend', '.env'), processEnv: env, quiet: true });
  process.env.ANTHROPIC_API_KEY = env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY || '';
}

const USAGE = [];
{
  const sdk = backendRequire('@anthropic-ai/sdk');
  const Messages = (sdk.default || sdk.Anthropic || sdk).Messages;
  const orig = Messages.prototype.create;
  Messages.prototype.create = function (...args) { return orig.apply(this, args).then((r) => { if (r && r.usage) USAGE.push(r.usage); return r; }); };
}

const { runCheck, renderCheck, PORT_HASHES } = require(path.join(ROOT, 'backend', 'check', 'run.js'));
const ANNOT = require(path.join(SPIKE, 'regression_annotations.json')).all_wrong_steps;
const FIXTURES = [...require(path.join(SPIKE, 'fixtures.json')), ...require(path.join(SPIKE, 'fixtures_holdout.json'))].map((f) => ({
  ...f,
  all_wrong_steps: ANNOT[f.id],
  final_expected: f.final_expected ?? (f.set === 'wrong' ? 'mismatch' : 'verified'),
}));

// ── From run_v2.js ──────────────────────────────────────────────────────────
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
function alignStep(verbatim, lines) {
  const v = norm(verbatim);
  if (!v) return null;
  const exact = lines.findIndex((l) => norm(l) === v);
  if (exact >= 0) return exact + 1;
  let best = null, bestLen = 0;
  lines.forEach((l, i) => {
    const n = norm(l);
    if (!n) return;
    const overlap = v.includes(n) ? n.length : n.includes(v) ? v.length : 0;
    if (overlap > bestLen) { bestLen = overlap; best = i + 1; }
  });
  return best;
}
function score(f, r) {
  const s = { id: f.id, set: f.set, ms: r.stats.latency_ms, model_ms: r.stats.model_ms };
  if (r.status !== 'completed') return { ...s, outcome: 'not_completed', why: `${r.status} ${r.reason || ''} ${r.error || ''}`, flagged: [], extra: [], silent: [] };
  const { output } = r.record.checker;
  const steps = output.steps.map((st) => ({ ...st, aligned_line: alignStep(st.verbatim, f.working) }));
  const lineOf = (st) => st.aligned_line ?? st.index;
  const mism = steps.filter((st) => st.verdict === 'mismatch');
  const wrongLines = f.all_wrong_steps || [];
  s.flagged = [...new Set(mism.map(lineOf))];
  s.final = output.final.verdict;
  s.final_expected = f.final_expected;
  s.final_match = s.final === f.final_expected;
  s.extra = mism.filter((st) => !wrongLines.includes(lineOf(st))).map((st) => ({ line: lineOf(st), verbatim: st.verbatim, compared: st.compared }));
  s.unflagged = wrongLines.filter((l) => !s.flagged.includes(l));
  s.silent = wrongLines.filter((l) => {
    const al = steps.filter((st) => st.aligned_line === l);
    return al.some((st) => st.verdict === 'verified') && !al.some((st) => st.verdict === 'mismatch');
  });
  if (f.set === 'wrong') {
    if (mism.length) s.outcome = lineOf(mism[0]) === f.first_wrong_step ? 'localized' : 'mislocalized';
    else s.outcome = s.final === 'mismatch' ? 'detected_not_localized' : 'missed';
  } else {
    s.outcome = !mism.length && s.final !== 'mismatch' ? 'clean' : 'false_positive';
  }
  // Production-only: the line the page would name, and the display record.
  s.first_break_line = r.record.first_break_line;
  s.unread = r.record.checker.lines.unread.map((u) => u.line);
  const view = renderCheck(r.record);
  s.no_latex = view.steps.filter((x) => !x.latex && x.claim !== 'none').length + (view.final.latex ? 0 : 1);
  s.inexact = JSON.stringify(view).split('"exact":false').length - 1;
  return s;
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

(async () => {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('No ANTHROPIC_API_KEY.'); process.exit(1); }
  const startedAt = new Date().toISOString();
  const runs = await pool(FIXTURES, 5, (f) => runCheck({ problem: f.problem, working: f.working.join('\n'), buildVersion: 'regression' }));
  const scores = FIXTURES.map((f, i) => score(f, runs[i]));

  const wrong = scores.filter((s) => s.set === 'wrong'), controls = scores.filter((s) => s.set === 'control');
  const n = (a, o) => a.filter((s) => s.outcome === o).length;
  const extras = scores.flatMap((s) => s.extra.map((x) => ({ id: s.id, ...x })));
  const silent = scores.flatMap((s) => s.silent.map((line) => ({ id: s.id, line })));
  const finals = scores.filter((s) => s.final_match).length;
  const h6 = scores.find((s) => s.id === 'H6');
  const quantile = (key, p) => { const v = scores.map((s) => s[key]).filter(Number.isFinite).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.ceil(p * v.length) - 1)]; };
  const sec = (ms) => `${(ms / 1000).toFixed(1)} s`;
  const tok = (k) => USAGE.reduce((a, u) => a + (u[k] || 0), 0);
  const usd = (tok('input_tokens') * 2 + tok('output_tokens') * 10 + tok('cache_read_input_tokens') * 0.2 + tok('cache_creation_input_tokens') * 2.5) / 1e6;

  const targets = [
    ['Controls clean', '11/11', `${n(controls, 'clean')}/${controls.length}`, n(controls, 'clean') === 11 && controls.length === 11],
    ['Wrong, localized on the right line', '18/18', `${n(wrong, 'localized')}/${wrong.length}`, n(wrong, 'localized') === 18 && wrong.length === 18],
    ['H6 also flags line 5', 'yes', `flags [${h6.flagged.join(', ')}]`, h6.flagged.includes(5)],
    ['Extra flags', '0', String(extras.length), extras.length === 0],
    ['Silent corrections', '0', String(silent.length), silent.length === 0],
    ['Final verdicts as expected', '29/29', `${finals}/${scores.length}`, finals === 29],
  ];
  const met = targets.every((t) => t[3]);
  const table = (h, rows) => [`| ${h.join(' | ')} |`, `|${h.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
  const report = `# Check port — development-set regression

Generated ${startedAt} by \`node scripts/verify/checkPortRegression.js\`: the 29 development fixtures (rounds 1 and 2), one run each, through \`backend/check/run.js\`. Scored as \`scripts/spike/run_v2.js\` scores.

These fixtures were used to tune v2, so this shows the port behaves like the spike. It isn't new evidence of accuracy. The blind round 3 set was not re-run.

**${met ? 'All targets met.' : 'TARGET MISSED: stop, this reopens CLAUDE.md §6.'}**

${table(['Target', 'Expected', 'Observed', 'Met'], targets.map((t) => [t[0], t[1], t[2], t[3] ? 'yes' : '**NO**']))}

## Latency and cost

${table(['Per check', 'Median', 'p90', 'Max'], [['Whole check', sec(quantile('ms', 0.5)), sec(quantile('ms', 0.9)), sec(quantile('ms', 1))], ['Model call only', sec(quantile('model_ms', 0.5)), sec(quantile('model_ms', 0.9)), sec(quantile('model_ms', 1))]])}

Five checks ran at a time, from a local machine. ${USAGE.length} model calls, ${tok('input_tokens') + tok('cache_read_input_tokens') + tok('cache_creation_input_tokens')} input and ${tok('output_tokens')} output tokens: $${usd.toFixed(4)} at list price ($2 / $10 per million), $${(usd / scores.length).toFixed(4)} a check.

## Ported files (sha256, line endings normalised)

${table(['File', 'sha256'], Object.entries(PORT_HASHES).map(([f, h]) => [`\`backend/check/${f}\``, `\`${h}\``]))}

## Per fixture

"Page line" is the line the page would name in "Breaks at line N".

${table(['Fixture', 'Set', 'Wrong lines', 'Outcome', 'Flagged', 'Page line', 'Final (expected)', 'Unread lines', 'Time'], scores.map((s, i) => [s.id, s.set, `[${(FIXTURES[i].all_wrong_steps || []).join(', ')}]`, s.outcome + (s.why ? ` (${s.why})` : ''), `[${s.flagged.join(', ')}]`, s.first_break_line ?? '—', `${s.final} (${s.final_expected})`, (s.unread || []).join(', ') || '—', sec(s.ms)]))}

Extra flags: ${extras.length ? JSON.stringify(extras) : 'none'}. Wrong lines not flagged: ${scores.filter((s) => s.unflagged?.length).map((s) => `${s.id} [${s.unflagged.join(', ')}]`).join('; ') || 'none'}.
Display: ${scores.reduce((a, s) => a + (s.no_latex || 0), 0)} expressions without LaTeX, ${scores.reduce((a, s) => a + (s.inexact || 0), 0)} references shown in decimals instead of exactly.
`;
  fs.writeFileSync(path.join(__dirname, 'REPORT_check_port.md'), report);
  console.log(report);
  process.exit(met ? 0 : 2);
})();
