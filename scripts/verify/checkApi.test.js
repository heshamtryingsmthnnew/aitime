// Check mode API and gating (BRIEF_check_mode.md §5, §6), against the real
// backend/index.js. The database is an in-memory stand-in, the model call is
// stubbed, and backend/.env is never loaded: nothing here can reach Supabase,
// Stripe or Anthropic. The SQL function itself isn't tested here; the stand-in
// below copies its rules.

'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { createRequire } = require('module');

const ROOT = path.join(__dirname, '..', '..');
const BACKEND = path.join(ROOT, 'backend');
const backendRequire = createRequire(path.join(BACKEND, 'package.json'));

let passed = 0, failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}

// ── In-memory database ──────────────────────────────────────────────────────

const migration = fs.readFileSync(path.join(BACKEND, 'migrations', '009_checks.sql'), 'utf8');
const CHECK_COLUMNS = [.../CREATE TABLE IF NOT EXISTS public\.checks \(([\s\S]*?)\n\);/.exec(migration)[1].matchAll(/^ {2}([a-z_0-9]+) +(?:uuid|text|jsonb|integer|timestamptz|varchar|boolean)/gm)].map((m) => m[1]);
const COLUMNS = {
  checks: CHECK_COLUMNS,
  sessions: ['id', 'user_id', 'anon_session_id', 'name', 'source', 'kind', 'created_at', 'last_solve_at', 'last_accessed_at'],
};
const db = { checks: [], sessions: [], events: [], solves: [], billing_profiles: [] };
const fail = {}; // table -> error message, to simulate an outage
const USERS = { 'tok-free': { id: crypto.randomUUID() }, 'tok-pro': { id: crypto.randomUUID() }, 'tok-busy': { id: crypto.randomUUID() }, 'tok-merge': { id: crypto.randomUUID() } };

function from(table) {
  let op = 'select', patch = null, rows = null, cols = null, opts = {}, one = null, order = null;
  const tests = [];
  const known = (names) => { const bad = COLUMNS[table] && names.find((c) => !COLUMNS[table].includes(c)); return bad ? `column ${table}.${bad} does not exist` : null; };
  const run = () => {
    if (fail[table]) return { data: null, count: null, error: { message: fail[table] } };
    const names = cols && cols !== '*' ? cols.split(',').map((c) => c.trim()) : null;
    const bad = known([...(names || []), ...Object.keys(patch || {}), ...(rows || []).flatMap((r) => Object.keys(r))]);
    if (bad) return { data: null, error: { message: bad } };
    let hit;
    if (op === 'insert') {
      hit = rows.map((r) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...(table === 'checks' ? { share_hash: null, is_public: false } : {}), ...JSON.parse(JSON.stringify(r)) }));
      db[table].push(...hit);
    } else {
      hit = db[table].filter((r) => tests.every((t) => t(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, patch));
      if (order) hit = [...hit].sort((a, b) => (a[order.c] < b[order.c] ? -1 : 1) * (order.asc ? 1 : -1));
    }
    if (opts.head) return { data: null, count: hit.length, error: null };
    const out = hit.map((r) => (names ? Object.fromEntries(names.map((c) => [c, r[c] ?? null])) : { ...r }));
    if (one) return out.length === 1 || (one === 'maybe' && !out.length) ? { data: out[0] || null, error: null } : { data: null, error: { message: 'not exactly one row' } };
    return { data: out, error: null };
  };
  const q = {
    select(c, o) { cols = c; opts = o || opts; return q; },
    insert(r) { op = 'insert'; rows = [].concat(r); return q; },
    update(p) { op = 'update'; patch = p; return q; },
    upsert(r) { return q.insert(r); },
    eq(c, v) { tests.push((r) => (r[c] ?? null) === v); return q; },
    is(c, v) { tests.push((r) => (r[c] ?? null) === v); return q; },
    in(c, v) { tests.push((r) => v.includes(r[c])); return q; },
    gte(c, v) { tests.push((r) => r[c] >= v); return q; },
    not(c, _op, v) { tests.push((r) => (r[c] ?? null) !== v); return q; },
    contains(c, v) { tests.push((r) => Object.entries(v).every(([k, x]) => r[c]?.[k] === x)); return q; },
    order(c, o) { order = { c, asc: o?.ascending !== false }; return q; },
    limit() { return q; },
    single() { one = 'one'; return q; },
    maybeSingle() { one = 'maybe'; return q; },
    then(a, b) { return new Promise((r) => setImmediate(() => r(run()))).then(a, b); },
    catch(b) { return q.then(undefined, b); },
  };
  return q;
}
const rpcCalls = [];
async function rpc(name, p) {
  rpcCalls.push(p);
  if (fail.rpc) return { data: null, error: { message: fail.rpc } };
  const kind = p.p_kind || 'solve';
  const mine = db.sessions.filter((s) => s.kind === kind && (p.p_user_id ? s.user_id === p.p_user_id : s.anon_session_id === p.p_anon_session_id));
  const active = !p.p_force_new && mine.find((s) => s.id === p.p_active_session_id);
  const recent = !p.p_force_new && mine.filter((s) => Date.parse(p.p_now) - Date.parse(s.last_solve_at) <= p.p_cluster_hours * 3600e3).sort((a, b) => (a.last_solve_at < b.last_solve_at ? 1 : -1))[0];
  const s = active || recent;
  if (s) { s.last_solve_at = s.last_accessed_at = p.p_now; return { data: { session_id: s.id, created: false, boundary_crossed: false, via_activation: !!active }, error: null }; }
  const row = { id: crypto.randomUUID(), user_id: p.p_user_id, anon_session_id: p.p_anon_session_id, name: null, source: 'auto', kind, created_at: p.p_now, last_solve_at: p.p_now, last_accessed_at: p.p_now };
  db.sessions.push(row);
  return { data: { session_id: row.id, created: true, boundary_crossed: mine.length > 0 }, error: null };
}

const stub = (id, exports) => { const f = backendRequire.resolve(id); require.cache[f] = { id: f, filename: f, loaded: true, exports }; };
stub('dotenv', { config: () => ({}) });
stub('@supabase/supabase-js', { createClient: () => ({ from, rpc, auth: { getUser: async (t) => (USERS[t] ? { data: { user: USERS[t] }, error: null } : { data: { user: null }, error: { message: 'bad token' } }) } }) });
for (const k of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'ANTHROPIC_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) process.env[k] = 'stub';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.PORT = '0';
delete process.env.RUN_VALIDATION_TESTS;

// ── Stubbed model ───────────────────────────────────────────────────────────

const stored = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'spike', 'results_v2_refreeze.json'), 'utf8')).runs;
const fixtures = [...require(path.join(ROOT, 'scripts', 'spike', 'fixtures.json')), ...require(path.join(ROOT, 'scripts', 'spike', 'fixtures_holdout.json'))];
const fixture = (id) => { const f = fixtures.find((x) => x.id === id); return { problem: f.problem, working: f.working.join('\n'), reply: JSON.stringify(stored.find((x) => x.id === id).parsed) }; };
let reply = null; // { text, stop_reason } | Error
let modelCalls = 0;
const sdk = backendRequire('@anthropic-ai/sdk');
(sdk.default || sdk.Anthropic || sdk).Messages.prototype.create = async () => {
  modelCalls++;
  if (reply instanceof Error) throw reply;
  return { content: [{ type: 'text', text: reply.text }], stop_reason: reply.stop_reason || 'end_turn' };
};

// ── Start the server on a free port; keep its logs quiet ────────────────────

const errors = [];
const realLog = console.log, realError = console.error;
const quiet = async (fn) => { console.log = () => {}; console.error = (...a) => errors.push(a.join(' ')); try { return await fn(); } finally { console.log = realLog; console.error = realError; } };
let server;
const listen = http.Server.prototype.listen;
http.Server.prototype.listen = function (...a) { server = this; return listen.apply(this, a); };

const LOCKED = { // BRIEF_check_mode.md §7, typed out here on purpose
  unsupported: 'Ergo can’t check this kind of problem yet. For now it checks calculus, and precalculus like simplifying, factoring, logs and trig identities.',
  free: 'You’ve used this month’s 3 free checks. Pro checks without a limit.',
  signedOut: 'Sign in to keep checking. Free accounts get 3 checks a month.',
  tooLong: 'That’s longer than Ergo can check in one go. Split it into smaller parts.',
};

(async () => {
  await quiet(async () => { require(path.join(BACKEND, 'index.js')); await new Promise((r) => setTimeout(r, 200)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, url, { token, anon, body } = {}) => quiet(async () => {
    const r = await fetch(base + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(anon ? { 'X-Session-Id': anon } : {}) }, body: body && JSON.stringify(body) });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: r.status, headers: r.headers, json, text };
  });
  const W1 = fixture('W1'), C1 = fixture('C1'), H6 = fixture('H6');
  const check = (fx, who, extra = {}) => { reply = { text: fx.reply }; return call('POST', '/check', { ...who, body: { problem: fx.problem, working: fx.working, ...extra } }); };
  const used = (key) => db.events.filter((e) => e.kind === 'billing.feature_taste_used' && e.payload.feature_key === key).length;
  const hasVerdicts = (r) => !!(r.json && (r.json.check || /verdict":/.test(r.text)));

  console.log('\nA signed-out check');
  const anon = { anon: 'anon_aaa' };
  const first = await check(W1, anon);
  assert(first.status === 200 && first.json.check.final.verdict === 'incorrect' && first.json.check.first_break_line === 2, 'completes: incorrect, breaks at line 2');
  assert(first.json.check.steps.every((s) => s.as_typed && s.verdict), 'every line carries its typed text and its own verdict');
  const card = first.json.check.steps.find((s) => s.verdict === 'mismatch');
  assert(card.expectation && card.evidence && card.evidence.disagree > 0, 'the full diagnostic is returned, not held back for Pro');
  const row = db.checks[0];
  assert(row && row.anon_session_id === 'anon_aaa' && row.user_id === null && row.working_text === W1.working, 'stored, owned by the anonymous session');
  assert(row.transcription.steps.length && row.checker.output.steps.length && row.prompt_sha256.length === 64 && Object.keys(row.port_hashes).length === 3 && row.model === 'claude-sonnet-5-5' && /^v\d+\.\d+\.\d+-/.test(row.build_version), 'the row has the transcription, checker output, hashes, model and build version');
  assert(db.sessions.length === 1 && db.sessions[0].kind === 'check' && first.json.cluster_session_id === db.sessions[0].id, 'attached to a session of kind check');
  assert(/^Calculus, /.test(first.json.session.name) && first.json.session.is_new === true, `the session is named (${first.json.session.name})`);
  assert(used('check_anon') === 1 && used('check_taste') === 0, 'charged to the signed-out allowance only');
  let calls = modelCalls;
  const second = await check(C1, anon);
  assert(second.status === 403 && second.json.error === LOCKED.signedOut, 'the second one: 403 with the locked sign-in text');
  assert(modelCalls === calls, 'and no model call was paid for');
  db.events.filter((e) => e.session_id === 'anon_aaa').forEach((e) => { e.created_at = '2025-01-01T00:00:00.000Z'; });
  assert((await check(C1, anon)).status === 403, 'once ever: a new month does not reset it');
  fail.events = 'down';
  assert((await check(C1, { anon: 'anon_err' })).status === 403, 'if the count fails, the signed-out check is refused');
  delete fail.events;

  console.log('\nSigning in');
  const merge = await call('POST', '/auth/merge-session', { token: 'tok-merge', body: { session_id: 'anon_aaa' } });
  assert(merge.status === 200 && merge.json.merged_checks === 1 && db.checks[0].user_id === USERS['tok-merge'].id && db.checks[0].anon_session_id === null, 'the signed-out check moves to the account');
  const status = await call('GET', '/billing/status', { token: 'tok-merge' });
  assert(status.json.features.check_taste.used === 0 && status.json.features.check_taste.limit === 3, 'and uses none of the 3');
  const sessions = await call('GET', '/sessions', { token: 'tok-merge' });
  const s0 = sessions.json.sessions?.[0];
  assert(s0 && s0.kind === 'check' && s0.check_count === 1 && s0.checks[0].final_verdict === 'incorrect' && s0.solve_count === 0, 'GET /sessions returns the kind and nests the check');

  console.log('\nA signed-in free account');
  const free = { token: 'tok-free' };
  for (let i = 1; i <= 3; i++) assert((await check(C1, free)).status === 200, `check ${i} of 3`);
  calls = modelCalls;
  const fourth = await check(C1, free);
  assert(fourth.status === 403 && fourth.json.error === LOCKED.free && modelCalls === calls, 'the fourth: 403 with the locked text, no model call');
  assert(db.sessions.filter((s) => s.user_id === USERS['tok-free'].id).length === 1, 'all three are in one check session');
  const mine = () => db.events.filter((e) => e.kind === 'billing.feature_taste_used' && e.user_id === USERS['tok-free'].id);
  mine().forEach((e) => { e.created_at = '2025-01-01T00:00:00.000Z'; });
  assert((await check(C1, free)).status === 200, 'a new month resets it');

  console.log('\nSeveral at once');
  const many = await Promise.all([1, 2, 3, 4, 5, 6].map(() => check(C1, { token: 'tok-busy' })));
  assert(many.filter((r) => r.status === 200).length === 3 && many.filter((r) => r.status === 403).length === 3, 'six sent together: exactly three run');

  console.log('\nPro');
  db.billing_profiles.push({ user_id: USERS['tok-pro'].id, stripe_customer_id: 'cus_x', stripe_subscription_id: 'sub_x', status: 'active', current_period_end: new Date(Date.now() + 864e5 * 20).toISOString(), updated_at: new Date().toISOString() });
  const tasteBefore = used('check_taste');
  const pro = [];
  for (let i = 0; i < 5; i++) pro.push((await check(C1, { token: 'tok-pro' })).status);
  assert(pro.every((s) => s === 200) && used('check_taste') === tasteBefore, 'five in a row, nothing charged');
  const proStatus = await call('GET', '/billing/status', { token: 'tok-pro' });
  assert(proStatus.json.features.check_taste.limit === null, '/billing/status shows no limit');

  console.log('\nPrecalculus');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'precalc', 'results_held.json'), 'utf8')).runs.find((r) => r.id === 'E6-a').parsed;
  const pre = await check({ problem: 'Simplify log_2(x^2 + 4x) - log_2(x)', working: 'log_2((x^2 + 4x)/x)\nlog_2(x + 4)\nlog_2(x) + 2', reply: JSON.stringify(saved) }, { anon: 'anon_precalc' });
  assert(pre.status === 200 && pre.json.check.final.verdict === 'incorrect' && pre.json.check.first_break_line === 3, 'runs, and breaks at line 3');
  assert(/^Precalculus, /.test(pre.json.session.name), `the session is named (${pre.json.session.name})`);
  const reopened = await call('GET', `/checks/${pre.json.check.id}`, { anon: 'anon_precalc' });
  assert(JSON.stringify(reopened.json.check.steps) === JSON.stringify(pre.json.check.steps) && JSON.stringify(reopened.json.check.final) === JSON.stringify(pre.json.check.final), 'reopening shows the same result');
  assert(!/log_2|log\(/.test(JSON.stringify(db.events.filter((e) => e.session_id === pre.json.cluster_session_id).map((e) => e.payload))), "the event log has none of the student's text");

  console.log('\nChecks that produce no verdicts');
  const total = () => used('check_taste') + used('check_anon');
  const failures = [
    ['cut off at the token limit, even though it parses', { text: C1.reply, stop_reason: 'max_tokens' }, 500, 'truncated'],
    ['unreadable reply', { text: 'Sorry, I cannot do that.' }, 500, 'unreadable_transcription'],
    ['no lines transcribed', { text: JSON.stringify({ ...JSON.parse(C1.reply), steps: [] }) }, 500, 'no_lines_read'],
    ['model error', new Error('overloaded'), 500, 'model_error'],
    ['a problem kind it does not cover', { text: JSON.stringify({ ...JSON.parse(C1.reply), problem: { kind: 'other' } }) }, 422, 'unsupported_kind'],
    ['a made-up problem kind', { text: JSON.stringify({ ...JSON.parse(C1.reply), problem: { kind: 'limit' } }) }, 422, 'unsupported_kind'],
  ];
  for (const [name, r, code, reason] of failures) {
    const before = [total(), db.checks.length];
    reply = r;
    const res = await call('POST', '/check', { anon: `anon_${reason}_${name.length}`, body: { problem: C1.problem, working: C1.working } });
    assert(res.status === code && res.json.reason === reason && !hasVerdicts(res) && total() === before[0] && db.checks.length === before[1], `${name}: ${code}, no verdicts, nothing charged or stored`);
    if (code === 422) assert(res.json.error === LOCKED.unsupported, '  with the locked text');
  }
  reply = { text: C1.reply };
  {
    const { runCheck } = require(path.join(BACKEND, 'check', 'run.js'));
    const slow = JSON.stringify({ problem: { kind: 'derivative', expr: 'x*log(x)/(x+1)', wrt: 'x', order: 6 }, steps: [{ index: 1, verbatim: 'x', step_kind: 'evaluation', claim: { type: 'derivative', basis: 0, order: 6, wrt: 'x', result: 'x' } }], final_answer: { result: 'x' } });
    let ticks = 0;
    const t = setInterval(() => { ticks++; }, 20);
    const res = await runCheck({ problem: 'p', working: 'x', segment: async () => ({ parsed: JSON.parse(slow), stop_reason: 'end_turn' }), checkerTimeoutMs: 2000 });
    clearInterval(t);
    assert(res.status === 'failed' && res.reason === 'checker_timeout' && !res.record, 'a derivative that takes math.js too long: stopped, no verdicts');
    assert(ticks > 40, 'and the server kept responding meanwhile');
  }

  console.log('\nInput limits');
  calls = modelCalls;
  const post = (body, who = { anon: 'anon_limits' }) => call('POST', '/check', { ...who, body });
  assert((await post({ problem: 'x^2', working: '  \n ' })).status === 400, 'empty working: 400');
  assert((await post({ problem: 'x^2' })).json.reason === 'missing_input', 'missing working: refused');
  for (const [name, body] of [['problem over 2,000 characters', { problem: 'x'.repeat(2001), working: 'x' }], ['working over 4,000 characters', { problem: 'x', working: 'x'.repeat(4001) }], ['more than 60 lines', { problem: 'x', working: Array(61).fill('x').join('\n') }]]) {
    const r = await post(body);
    assert(r.status === 400 && r.json.error === LOCKED.tooLong, `${name}: 400 with the locked text`);
  }
  assert((await post({ problem: 'x', working: 'y' }, {})).status === 401, 'no identity: 401');
  assert(modelCalls === calls, 'none of these reached the model');
  const rate = [];
  for (let i = 0; i < 11; i++) rate.push((await check(C1, { anon: 'anon_fast' })).status);
  assert(rate[0] === 200 && rate.slice(1, 10).every((s) => s === 403) && rate[10] === 429, 'the eleventh request in a minute: 429');

  console.log('\nReading and sharing');
  reply = { text: H6.reply };
  const kept = await check(H6, { anon: 'anon_owner' });
  const id = kept.json.check.id;
  const reread = await call('GET', `/checks/${id}`, { anon: 'anon_owner' });
  assert(JSON.stringify(reread.json.check) === JSON.stringify(kept.json.check), 'reloading returns exactly what the live check returned');
  assert(kept.json.check.final.verdict === 'correct' && kept.json.check.first_break_line === 1, 'a right answer with wrong working keeps both verdicts');
  assert((await call('GET', `/checks/${id}`, { anon: 'anon_someone' })).status === 403, 'someone else: 403');
  assert((await call('GET', `/checks/${id}`)).status === 401, 'no identity: 401');
  assert((await call('GET', `/checks/${crypto.randomUUID()}`, { anon: 'anon_owner' })).status === 404 && (await call('GET', '/checks/nope', { anon: 'anon_owner' })).status === 404, 'unknown id: 404');
  assert((await call('POST', `/checks/${id}/share`, { anon: 'anon_someone' })).status === 403, 'only the owner can share');
  const { share_hash: hash } = (await call('POST', `/checks/${id}/share`, { anon: 'anon_owner' })).json;
  assert(/^[0-9A-Za-z]{8}$/.test(hash) && (await call('POST', `/checks/${id}/share`, { anon: 'anon_owner' })).json.share_hash === hash, 'sharing gives an 8-character hash, the same one each time');
  const pub = await call('GET', `/c/${hash}`);
  assert(pub.status === 200 && pub.json.check.steps.some((s) => s.verdict === 'mismatch' && s.expectation && s.evidence), 'anyone can open it, full diagnostic included');
  const secrets = [id, 'anon_owner', kept.json.cluster_session_id, db.checks.find((c) => c.id === id).created_at, 'user_id', 'anon_session_id', 'session_id', 'created_at', 'share_hash', 'build_version', 'claude'];
  assert(!secrets.some((s) => pub.text.includes(s)), 'the public record has no ids, owner, session or timestamps');
  assert(!/\d{4}-\d\d-\d\dT/.test(pub.text), 'and nothing that looks like a timestamp');
  assert(pub.headers.get('x-robots-tag') === 'noindex, nofollow', 'X-Robots-Tag: noindex, nofollow');
  assert((await call('DELETE', `/checks/${id}/share`, { anon: 'anon_someone' })).status === 403, 'only the owner can stop sharing');
  await call('DELETE', `/checks/${id}/share`, { anon: 'anon_owner' });
  const gone = await call('GET', `/c/${hash}`);
  assert(gone.status === 410 && !gone.json.check && gone.headers.get('x-robots-tag') === 'noindex, nofollow', 'after that the link answers 410');
  assert((await call('GET', '/c/zzzzzzzz')).status === 404, 'an unknown hash: 404');

  console.log('\nWhen the database fails');
  fail.checks = 'down';
  const unsaved = await check(C1, { anon: 'anon_unsaved' });
  delete fail.checks;
  assert(unsaved.status === 200 && unsaved.json.check.final.verdict === 'correct' && unsaved.json.check.id === null, 'the student still gets the result, with no id');
  fail.rpc = 'down';
  const loose = await check(C1, { anon: 'anon_loose' });
  delete fail.rpc;
  assert(loose.status === 200 && loose.json.check.id && loose.json.cluster_session_id === null, 'a session failure still stores the check');
  assert(errors.some((e) => e.includes('could not store the check')) && errors.some((e) => e.includes('get_or_create_active_session error')), 'both are logged');

  console.log('\nEvents');
  const ev = db.events.filter((e) => e.kind.startsWith('check.'));
  const kinds = new Set(ev.map((e) => e.kind));
  assert(['check.completed', 'check.failed', 'check.share_created', 'check.share_revoked'].every((k) => kinds.has(k)), 'all four kinds are written');
  const typed = [W1, C1, H6].flatMap((f) => [f.problem, ...f.working.split('\n')]);
  assert(!ev.some((e) => typed.some((t) => JSON.stringify(e).includes(JSON.stringify(t).slice(1, -1)))), 'no problem or working text in any of them');
  const { FRONTEND_EMITTABLE_KINDS } = require(path.join(BACKEND, 'eventKinds.js'));
  assert(!FRONTEND_EMITTABLE_KINDS.some((k) => k.startsWith('check.')), 'a browser cannot submit them');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log = realLog; realError(e); realError(errors.slice(-5).join('\n')); process.exit(1); });
