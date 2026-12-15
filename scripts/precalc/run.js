// node scripts/precalc/run.js dev|held
// Calls the real model, so run it by hand. Touches no database.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const B = path.join(__dirname, '..', '..', 'backend');
require(path.join(B, 'node_modules', 'dotenv')).config({ path: path.join(B, '.env'), quiet: true });
const { segment, SYSTEM_PROMPT } = require(path.join(B, 'check', 'precalc', 'segment.js'));
const { checkWork } = require(path.join(B, 'check', 'precalc', 'checker.js'));
const { alignSteps } = require(path.join(B, 'check', 'run.js'));

const set = process.argv[2] || 'dev';
const hash = (s) => crypto.createHash('sha256').update(s.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);

// A fixture has either its own problem + lines, or per phrasing [problem, ...lines].
const jobs = require(`./${set}.js`).flatMap((f) => (f.variants ? Object.entries(f.variants).map(([v, [problem, ...lines]]) => ({ ...f, problem, lines, id: `${f.id}-${v}` })) : [f]));

async function runOne(f) {
  const r = await segment(f.problem, f.lines.join('\n'));
  if (!r.parsed) return { f, usage: r.usage, error: r.parseError || r.stop_reason };
  const checked = checkWork(r.parsed, f.problem);
  const at = alignSteps(r.parsed.steps, f.lines);
  const linesWith = (v) => [...new Set(checked.steps.flatMap((s, k) => (s.verdict === v ? [at[k]] : [])))];
  const flagged = linesWith('mismatch');
  const unread = f.lines.map((_, k) => k + 1).filter((n) => !at.includes(n));
  const silent = [...new Set([...linesWith('unverifiable'), ...unread])].filter((n) => !flagged.includes(n) && !(f.loose || []).includes(n));
  const final = checked.final.verdict === 'verified' ? 'correct' : checked.final.verdict === 'mismatch' ? 'incorrect' : checked.final.rule === 'unfinished' ? 'open' : 'unverified';
  return { f, usage: r.usage, parsed: r.parsed, checked, false_flags: flagged.filter((n) => !f.wrong.includes(n)), missed: f.wrong.filter((n) => !flagged.includes(n)), silent, final };
}

(async () => {
  const out = [];
  for (let i = 0; i < jobs.length; i += 6) out.push(...(await Promise.all(jobs.slice(i, i + 6).map(runOne))));

  const t = { runs: out.length, errors: 0, planted: 0, caught: 0, false_flags: 0, lines_without_verdict: 0, final_right: 0, final_wrong: 0, final_silent: 0 };
  for (const o of out) {
    if (o.error) {
      t.errors++;
      console.log('ERROR', o.f.id, o.error);
      continue;
    }
    t.planted += o.f.wrong.length;
    t.caught += o.f.wrong.length - o.missed.length;
    t.false_flags += o.false_flags.length;
    t.lines_without_verdict += o.silent.length;
    const quiet = o.final === 'open' || o.final === 'unverified';
    const right = o.f.final === 'any' || o.final === o.f.final || (o.f.final === 'open' && quiet);
    if (right) t.final_right++;
    else if (quiet) t.final_silent++;
    else t.final_wrong++;
    if (right && !o.false_flags.length && !o.missed.length && !o.silent.length) continue;
    console.log(`\n${o.f.id} ${o.f.problem}\n  false flags [${o.false_flags}]  missed [${o.missed}]  no verdict [${o.silent}]  final ${o.final} (want ${o.f.final}) ${o.checked.final.rule || ''} ${o.checked.problem_reason || ''}`);
    for (const s of o.checked.steps) console.log(`   ${s.verdict} ${s.rule || ''} | ${s.verbatim} | ${JSON.stringify(s.claim)} ${s.reason || ''}`);
  }
  const tokens = out.reduce((a, o) => [a[0] + (o.usage?.input_tokens || 0), a[1] + (o.usage?.output_tokens || 0)], [0, 0]);
  const hashes = { prompt: hash(SYSTEM_PROMPT), checker: hash(fs.readFileSync(path.join(B, 'check', 'precalc', 'checker.js'), 'utf8')) };
  console.log('\n' + JSON.stringify(t), 'tokens', tokens, hashes);
  fs.writeFileSync(
    path.join(__dirname, `results_${set}.json`),
    JSON.stringify({ totals: t, tokens, hashes, runs: out.map((o) => ({ id: o.f.id, error: o.error, want: o.f.final, final: o.final, false_flags: o.false_flags, missed: o.missed, silent: o.silent, parsed: o.parsed })) }, null, 1),
  );
})();
