// Photo input (v5.5.0): reading a photo of working into text the student
// reviews before checking. backend/check/photo.js with a stubbed model, then
// POST /check/read-photo against the real backend/index.js with the same
// in-memory database as checkApi.test.js. backend/.env is never loaded: nothing
// here can reach Supabase, Stripe or Anthropic.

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
const same = (a, b, message) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` (got ${JSON.stringify(a)})`}`);

// ── In-memory database (copied from checkApi.test.js) ───────────────────────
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
process.env.CHECK_PHOTO_ENABLED = 'true'; // off by default; tests below cover the switch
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

// Every model call lands here, with what was sent.
let sent = [];
(sdk.default || sdk.Anthropic || sdk).Messages.prototype.create = async (body) => {
  modelCalls++;
  sent.push(body);
  if (reply instanceof Error) throw reply;
  return { content: [{ type: 'text', text: reply.text }], stop_reason: reply.stop_reason || 'end_turn', usage: { input_tokens: 1500, output_tokens: 90 } };
};
const photoReply = (o) => ({ text: JSON.stringify({ question_written: null, question_inferred: null, lines: [], more_on_page: false, ...o }) });

(async () => {
  const { readPhoto, SYSTEM_PROMPT, MAX_PHOTO_BYTES } = require(path.join(BACKEND, 'check', 'photo.js'));
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...crypto.randomBytes(200), 0xff, 0xd9]);

  console.log('\nReading a photo (photo.js)');
  reply = photoReply({ question_written: 'Differentiate x^2 ln x', lines: ["f'(x) = 2x ln x + x^2 * 1/x", '= 2x ln x + x', '= 3x ln x'] });
  let r = await readPhoto(JPEG, 'image/jpeg');
  same([r.status, r.question, r.lines.length, r.unclear, r.more_on_page], ['read', { text: 'Differentiate x^2 ln x', source: 'written' }, 3, [], false], 'a written question and three lines');
  const body = sent[sent.length - 1];
  const image = body.messages[0].content.find((b) => b.type === 'image');
  assert(image && image.source.type === 'base64' && image.source.media_type === 'image/jpeg' && image.source.data === JPEG.toString('base64'), 'the photo goes to the model as base64 with its media type');
  assert(body.model === 'claude-sonnet-5-5' && body.thinking?.type === 'between_tools' && !('temperature' in body), 'Sonnet 5.5, thinking off, no temperature (CLAUDE.md §7)');
  assert(/never fix, finish, simplify or improve/i.test(SYSTEM_PROMPT) && /\[\?\]/.test(SYSTEM_PROMPT) && /never from their answer/.test(SYSTEM_PROMPT), 'the prompt says: copy, never fix; [?] for what it can’t read; never take the question from the answer');
  assert(!JSON.stringify(r.stats).includes('ln x'), 'the stats carry counts, not the text');

  reply = photoReply({ question_inferred: 'Integrate x e^x dx', lines: ['u = x, dv = e^x dx', 'du = dx, v = e^x'] });
  same((await readPhoto(JPEG, 'image/png')).question, { text: 'Integrate x e^x dx', source: 'inferred' }, 'a question worked out from the lines is marked inferred');
  reply = photoReply({ question_written: 'Simplify 12 - 8', question_inferred: 'something else', lines: ['= 4'] });
  same((await readPhoto(JPEG, 'image/png')).question.source, 'written', 'a written question always wins over an inferred one');
  reply = photoReply({ lines: ['= 12 - 8', '= 4'] });
  same((await readPhoto(JPEG, 'image/png')).question, { text: '', source: null }, 'no question at all: empty, to be typed');
  reply = photoReply({ question_written: 'x', lines: ['a = b', 'c = [?] + 1', '  ', 'd'], more_on_page: true });
  r = await readPhoto(JPEG, 'image/png');
  same([r.lines, r.unclear, r.more_on_page], [['a = b', 'c = [?] + 1', 'd'], [2], true], 'blank lines dropped, [?] lines listed, more on the page flagged');
  reply = photoReply({ lines: [] });
  same((await readPhoto(JPEG, 'image/png')).status, 'unreadable', 'no working: unreadable');
  for (const [rep, reason] of [[{ text: '{}', stop_reason: 'refusal' }, 'refused'], [{ text: '{"lines": ["a', stop_reason: 'max_tokens' }, 'truncated'], [{ text: 'I can see a page.' }, 'unparseable'], [new Error('overloaded'), 'model_error']]) {
    reply = rep;
    const out = await readPhoto(JPEG, 'image/png');
    same([out.status, out.reason], ['failed', reason], `${reason}: failed, never a guess`);
  }

  console.log('\nPOST /check/read-photo');
  await quiet(async () => { require(path.join(BACKEND, 'index.js')); await new Promise((res) => setTimeout(res, 200)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const settle = () => new Promise((res) => setTimeout(res, 30));
  const upload = (who, { bytes = JPEG, type = 'image/jpeg', field = 'photo' } = {}) => quiet(async () => {
    const form = new FormData();
    form.append(field, new Blob([bytes], { type }), 'photo.jpg');
    const res = await fetch(`${base}/check/read-photo`, { method: 'POST', headers: { ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}), ...(who.anon ? { 'X-Session-Id': who.anon } : {}) }, body: form });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    await settle(); // events are written in the background
    return { status: res.status, json };
  });
  const runCheck = (who, fx, extra = {}) => quiet(async () => {
    reply = { text: fx.reply };
    const res = await fetch(`${base}/check`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(who.anon ? { 'X-Session-Id': who.anon } : {}), ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) }, body: JSON.stringify({ problem: fx.problem, working: fx.working, ...extra }) });
    const json = await res.json();
    await settle();
    return { status: res.status, json };
  });
  const used = (key) => db.events.filter((e) => e.kind === 'billing.feature_taste_used' && e.payload.feature_key === key).length;
  const photoEvents = () => db.events.filter((e) => e.kind === 'check.photo_read');
  const W1 = fixture('W1');

  let calls = modelCalls;
  same((await upload({})).status, 401, 'no identity: 401');
  assert(modelCalls === calls, 'and no model call');

  const anon = { anon: 'anon_photo' };
  reply = photoReply({ question_inferred: 'Differentiate x^2 ln(x)', lines: ["f'(x) = 2x ln x + x", '= 3x ln x'] });
  r = await upload(anon);
  same([r.status, r.json.question, r.json.lines, r.json.unclear, r.json.more_on_page], [200, { text: 'Differentiate x^2 ln(x)', source: 'inferred' }, ["f'(x) = 2x ln x + x", '= 3x ln x'], [], false], 'reads the question and lines');
  assert(db.checks.length === 0 && used('check_anon') === 0, 'nothing stored and no check charged for reading');
  const ev = photoEvents().at(-1);
  assert(ev && ev.payload.outcome === 'read' && ev.payload.lines === 2 && ev.payload.question_source === 'inferred' && typeof ev.payload.photo_bytes === 'number', 'a check.photo_read event with counts');
  const everything = JSON.stringify(db);
  assert(!everything.includes('3x ln x') && !everything.includes(JPEG.toString('base64').slice(0, 40)), 'neither the photo nor its text is anywhere in the database');

  console.log('\nThe check it leads to');
  const ran = await runCheck(anon, W1, { input: { source: 'photo', question: 'inferred', question_edited: false, lines_edited: 1 } });
  assert(ran.status === 200 && ran.json.check.final.verdict, 'reading did not use the signed-out check: it still runs');
  const done = db.events.filter((e) => e.kind === 'check.completed').at(-1);
  same([done.payload.input_source, done.payload.question_source, done.payload.question_edited, done.payload.lines_edited], ['photo', 'inferred', false, 1], 'the check event records how the text came in');
  await runCheck({ anon: 'anon_bogus' }, W1, { input: { source: 'scanner', question: 'model', lines_edited: -4, question_edited: 'yes' } });
  const bogus = db.events.filter((e) => e.kind === 'check.completed').at(-1);
  same([bogus.payload.input_source, bogus.payload.question_source, bogus.payload.question_edited, bogus.payload.lines_edited], ['typed', null, false, null], 'unknown labels are dropped, not stored');
  await runCheck({ anon: 'anon_plain' }, W1);
  same(db.events.filter((e) => e.kind === 'check.completed').at(-1).payload.input_source, 'typed', 'no label: typed');

  calls = modelCalls;
  r = await upload(anon);
  same([r.status, r.json.reason], [403, 'signed_out_check_used'], 'signed-out check used: refused before reading');
  assert(modelCalls === calls, 'without a model call');

  console.log('\nBad photos and failures');
  const fresh = () => ({ anon: `anon_${crypto.randomUUID().slice(0, 8)}` });
  calls = modelCalls;
  r = await upload(fresh(), { type: 'text/plain' });
  same([r.status, r.json.error], [400, 'Ergo reads photos saved as JPEG, PNG, WebP or GIF.'], 'not an image: 400 with the type message');
  r = await upload(fresh(), { bytes: Buffer.alloc(MAX_PHOTO_BYTES + 1, 1) });
  same([r.status, r.json.reason], [413, 'photo_too_large'], 'over 3.75 MB: 413');
  r = await upload(fresh(), { field: 'image' });
  same(r.status, 400, 'wrong field name: 400');
  assert(modelCalls === calls, 'none of these reach the model');
  reply = photoReply({ lines: [] });
  r = await upload(fresh());
  same([r.status, r.json.reason], [422, 'photo_unreadable'], 'no working found: 422');
  reply = new Error('overloaded');
  r = await upload(fresh());
  same([r.status, r.json.reason, photoEvents().at(-1).severity], [500, 'photo_failed', 'error'], 'model error: 500, logged as an error');
  reply = photoReply({ question_written: 'q', lines: Array.from({ length: 61 }, (_, i) => `= ${i}`) });
  r = await upload(fresh());
  same([r.status, r.json.error], [400, 'That’s longer than Ergo can check in one go. Split it into smaller parts.'], 'more than 60 lines: the locked over-limit message');

  console.log('\nRate limit');
  const busy = fresh();
  reply = photoReply({ question_written: 'q', lines: ['= 1'] });
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await upload(busy)).status);
  same([statuses.slice(0, 10).every((s) => s === 200), statuses[10]], [true, 429], '10 a minute, then 429');

  console.log('\nCopy and wiring');
  const copy = require(path.join(BACKEND, 'check', 'copy.js'));
  assert(copy.PROPOSED && Object.values(copy.PROPOSED).every((s) => !/'/.test(s)), 'the new server strings are marked PROPOSED and use curly apostrophes');
  const { EVENT_KINDS } = require(path.join(BACKEND, 'eventKinds.js'));
  assert(EVENT_KINDS && 'check.photo_read' in EVENT_KINDS, 'check.photo_read is a registered event kind');
  assert(/check\.photo_read/.test(fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8')), 'and documented in CLAUDE.md');

  console.log('\nOff unless switched on');
  const express = backendRequire('express');
  const { createCheckRouter } = require(path.join(BACKEND, 'check', 'routes.js'));
  const offApp = express(); offApp.use(createCheckRouter({ readPhoto: async () => { throw new Error('called'); }, logEvent: () => {}, newCorrelationId: () => 'x' }));
  const offServer = await new Promise((r) => { const s2 = offApp.listen(0, () => r(s2)); });
  const offRes = await fetch(`http://127.0.0.1:${offServer.address().port}/check/read-photo`, { method: 'POST' });
  offServer.close();
  same(offRes.status, 404, 'without photoEnabled the route answers 404');
  assert(/photoEnabled: process\.env\.CHECK_PHOTO_ENABLED === 'true'/.test(fs.readFileSync(path.join(BACKEND, 'index.js'), 'utf8')), 'the server turns it on only with CHECK_PHOTO_ENABLED=true');
  const photoTs = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'app', 'check', 'photo.ts'), 'utf8');
  assert(/PHOTO_ENABLED = process\.env\.NEXT_PUBLIC_CHECK_PHOTO === 'true'/.test(photoTs), 'the page shows it only with NEXT_PUBLIC_CHECK_PHOTO=true');
  const inputTsx = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'app', 'check', 'CheckInput.tsx'), 'utf8');
  assert(/\{PHOTO_ENABLED && \(\s*<div role="tablist"/.test(inputTsx) && /if \(!PHOTO_ENABLED\) return;/.test(inputTsx), 'off: no tabs, and paste or drop does nothing');

  server.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
