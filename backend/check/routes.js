// Check mode — HTTP API (BRIEF_check_mode.md §5, §6).
//
//   POST   /check              run one check
//   GET    /checks/:id         a stored check, owner only
//   POST   /checks/:id/share   owner only -> { share_hash }
//   DELETE /checks/:id/share   owner only; the link then answers 410
//   GET    /c/:hash            public, never indexed
//
// Everything outside this file is passed in, so scripts/verify can run the real
// routes with a stubbed database and a stubbed model.

'use strict';

const express = require('express');
const crypto = require('crypto');
const { renderCheck, typedLines, normalizeText } = require('./run');
const { LOCKED } = require('./copy');

const MAX_PROBLEM_CHARS = 2000;
const MAX_WORKING_CHARS = 4000;
const MAX_WORKING_LINES = 60;
const CHECKS_PER_MINUTE = 10;
const WINDOW_MS = 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9A-Za-z]{8}$/;
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const newHash = () => Array.from({ length: 8 }, () => BASE62[crypto.randomInt(62)]).join('');

// What a stored check needs to be drawn, plus ownership.
const ROW_FIELDS = 'id, user_id, anon_session_id, cluster_session_id, created_at, checker, final_verdict, first_break_line, share_hash, is_public';

function createCheckRouter({ supabase, getUserFromToken, isProForUser, featureLimits, checkFeatureTaste, checkFeatureOnce, consumeFeatureTaste, insertCheck, runCheck, logEvent, newCorrelationId, buildVersion }) {
  const router = express.Router();

  // ── Identity and limits ───────────────────────────────────────────────────
  // Always from the verified token or the X-Session-Id header, never the body.
  async function identify(req) {
    const header = req.headers['authorization'] || '';
    const user = header.startsWith('Bearer ') ? await getUserFromToken(header.slice(7)) : null;
    const anonSessionId = user ? null : req.headers['x-session-id'] || null;
    if (!user && !anonSessionId) return null;
    return { userId: user ? user.id : null, anonSessionId, key: user ? `user:${user.id}` : `anon:${anonSessionId}` };
  }

  // In-memory and per-process, like the /events limiter: resets on redeploy,
  // isn't shared between instances.
  const windows = new Map();
  function withinRate(key) {
    const now = Date.now();
    for (const [k, w] of windows) if (now - w.start >= WINDOW_MS) windows.delete(k);
    const w = windows.get(key) || { start: now, count: 0 };
    windows.set(key, w);
    w.count += 1;
    return w.count <= CHECKS_PER_MINUTE;
  }

  // ── The gate ──────────────────────────────────────────────────────────────
  // Usage is written only after a check completes, so checks still running are
  // counted too. Otherwise several sent at once would all see a free slot.
  // Same per-process assumption as the rate limiter.
  const running = new Map();
  function reserve(key) {
    const before = running.get(key) || 0;
    running.set(key, before + 1);
    let held = true;
    return {
      before,
      release() {
        if (!held) return;
        held = false;
        const left = running.get(key) - 1;
        if (left > 0) running.set(key, left); else running.delete(key);
      },
    };
  }

  // -> { allowed, featureKey, refusal }. featureKey is what a completed check
  // is charged to; null for Pro.
  async function gate(who, alreadyRunning) {
    if (who.userId && await isProForUser(who.userId)) return { allowed: true, featureKey: null };
    if (who.userId) {
      const t = await checkFeatureTaste('check_taste', who);
      if (t.used + alreadyRunning < t.limit) return { allowed: true, featureKey: 'check_taste' };
      return { allowed: false, refusal: { reason: 'free_checks_used', error: LOCKED.freeChecksUsed(t.limit) } };
    }
    const t = await checkFeatureOnce('check_anon', who);
    if (t.used + alreadyRunning < t.limit) return { allowed: true, featureKey: 'check_anon' };
    return { allowed: false, refusal: { reason: 'signed_out_check_used', error: LOCKED.signedOutCheckUsed(featureLimits.check_taste) } };
  }

  // ── POST /check ───────────────────────────────────────────────────────────

  function readInput(body) {
    const { problem, working } = body || {};
    if (typeof problem !== 'string' || typeof working !== 'string' || !problem.trim() || !typedLines(working).length) {
      return { refusal: { reason: 'missing_input', error: LOCKED.missingInput } };
    }
    const p = normalizeText(problem);
    const w = normalizeText(working);
    if (p.length > MAX_PROBLEM_CHARS || w.length > MAX_WORKING_CHARS || typedLines(w).length > MAX_WORKING_LINES) {
      return { refusal: { reason: 'over_limit', error: LOCKED.overLimit } };
    }
    return { problem: p, working: w };
  }

  router.post('/check', async (req, res) => {
    const input = readInput(req.body);
    if (input.refusal) return res.status(400).json(input.refusal);

    let slot = null;
    try {
      const who = await identify(req);
      if (!who) return res.status(401).json({ error: 'Unauthorized' });
      if (!withinRate(who.key)) return res.status(429).json({ reason: 'too_fast', error: LOCKED.tooFast });

      slot = reserve(who.key);
      const pass = await gate(who, slot.before);
      if (!pass.allowed) return res.status(403).json(pass.refusal);

      const correlationId = newCorrelationId();
      const result = await runCheck({ problem: input.problem, working: input.working, buildVersion });
      const event = (kind, severity, message, extra = {}, sessionId = who.anonSessionId) => logEvent({
        kind, severity, message, correlationId, userId: who.userId, sessionId, buildVersion,
        payload: { ...result.stats, ...extra }, // counts and timings only, never the student's text
      });

      if (result.status === 'unsupported') {
        event('check.failed', 'info', 'Problem kind not covered by the checker', { reason: 'unsupported_kind' });
        return res.status(422).json({ reason: 'unsupported_kind', error: LOCKED.unsupported });
      }
      if (result.status === 'failed') {
        console.error(`[check] failed: ${result.reason}`, result.error || '');
        event('check.failed', 'error', 'Check produced no verdicts', { reason: result.reason });
        return res.status(500).json({ reason: result.reason, error: LOCKED.failed });
      }

      // Completed: charge it, then store it. The slot stays held until the
      // charge is written, without holding up the response.
      if (pass.featureKey) {
        const held = slot;
        slot = null;
        Promise.resolve(consumeFeatureTaste({ featureKey: pass.featureKey, userId: who.userId, anonSessionId: who.anonSessionId, correlationId, buildVersion }))
          .catch((e) => console.error('[check] allowance write failed:', e.message))
          .finally(held.release);
      }

      // If storing fails the student still gets their result, with no id: it
      // can't be reopened or shared.
      let stored = null;
      try {
        stored = await insertCheck({
          userId: who.userId, anonSessionId: who.anonSessionId, record: result.record,
          activeSessionId: req.body.active_session_id, forceNew: req.body.force_new === true,
        });
      } catch (e) {
        console.error('[check] could not store the check:', e.message);
      }
      event('check.completed', 'info', 'Check completed', { stored: !!stored }, stored?.cluster_session_id || who.anonSessionId);

      res.json({
        check: { id: stored?.id ?? null, created_at: stored?.created_at ?? null, share_hash: null, ...renderCheck(result.record) },
        cluster_session_id: stored?.cluster_session_id ?? null,
        session: stored?.session ?? null,
        correlation_id: correlationId,
      });
    } catch (e) {
      console.error('[check] error:', e.message);
      if (!res.headersSent) res.status(500).json({ reason: 'internal', error: LOCKED.failed });
    } finally {
      if (slot) slot.release();
    }
  });

  // ── Stored checks, owner only ─────────────────────────────────────────────

  // Answers 401/404/403 itself and returns null, like /sessions/:id/access.
  async function ownedCheck(req, res) {
    const who = await identify(req);
    if (!who) { res.status(401).json({ error: 'Unauthorized' }); return null; }
    if (!UUID.test(req.params.id)) { res.status(404).json({ error: 'Check not found' }); return null; }
    const { data: row, error } = await supabase.from('checks').select(ROW_FIELDS).eq('id', req.params.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) { res.status(404).json({ error: 'Check not found' }); return null; }
    const owner = who.userId ? row.user_id === who.userId : row.anon_session_id === who.anonSessionId;
    if (!owner) { res.status(403).json({ error: 'Forbidden' }); return null; }
    return { row, who };
  }

  const handle = (name, message, fn) => async (req, res) => {
    try { await fn(req, res); } catch (e) {
      console.error(`[${name}] error:`, e.message);
      if (!res.headersSent) res.status(500).json({ error: message });
    }
  };

  router.get('/checks/:id', handle('checks/get', 'Could not load this check', async (req, res) => {
    const found = await ownedCheck(req, res);
    if (!found) return;
    const { row } = found;
    res.json({
      check: { id: row.id, created_at: row.created_at, share_hash: row.is_public ? row.share_hash : null, ...renderCheck(row) },
      cluster_session_id: row.cluster_session_id,
    });
  }));

  router.post('/checks/:id/share', handle('checks/share', 'Could not share this check', async (req, res) => {
    const found = await ownedCheck(req, res);
    if (!found) return;
    const { row, who } = found;
    if (row.is_public && row.share_hash) return res.json({ share_hash: row.share_hash });

    // Sharing again after a revoke brings the same link back.
    let hash = row.share_hash;
    for (let attempt = 0; ; attempt++) {
      const next = hash || newHash();
      const { error } = await supabase.from('checks').update({ share_hash: next, is_public: true }).eq('id', row.id);
      if (!error) { hash = next; break; }
      if (error.code !== '23505' || hash || attempt >= 4) throw new Error(error.message); // 23505: hash already taken
    }
    logEvent({ kind: 'check.share_created', severity: 'info', userId: who.userId, sessionId: row.cluster_session_id || who.anonSessionId, buildVersion, payload: { check_id: row.id, final_verdict: row.final_verdict }, message: 'Check shared' });
    res.json({ share_hash: hash });
  }));

  router.delete('/checks/:id/share', handle('checks/unshare', 'Could not stop sharing this check', async (req, res) => {
    const found = await ownedCheck(req, res);
    if (!found) return;
    const { row, who } = found;
    if (row.is_public) {
      const { error } = await supabase.from('checks').update({ is_public: false }).eq('id', row.id); // the hash stays, so the old link answers 410
      if (error) throw new Error(error.message);
      logEvent({ kind: 'check.share_revoked', severity: 'info', userId: who.userId, sessionId: row.cluster_session_id || who.anonSessionId, buildVersion, payload: { check_id: row.id }, message: 'Check share revoked' });
    }
    res.json({ ok: true });
  }));

  // ── GET /c/:hash — public ─────────────────────────────────────────────────
  // Only the render record: no ids, no timestamps, nothing about who ran it.

  router.get('/c/:hash', handle('c', 'Could not load this page', async (req, res) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'no-store'); // a revoked link must stop working at once
    const notFound = () => res.status(404).json({ error: 'Not found' });
    if (!HASH.test(req.params.hash)) return notFound();
    const { data: row, error } = await supabase.from('checks').select('checker, final_verdict, first_break_line, is_public').eq('share_hash', req.params.hash).maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return notFound();
    if (!row.is_public) return res.status(410).json({ error: 'Gone' });
    res.json({ check: renderCheck(row) });
  }));

  return router;
}

module.exports = { createCheckRouter, MAX_PROBLEM_CHARS, MAX_WORKING_CHARS, MAX_WORKING_LINES, CHECKS_PER_MINUTE };
