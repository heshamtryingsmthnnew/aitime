// Check mode — storing a completed check (BRIEF_check_mode.md §5).

'use strict';

const { SESSION_CLUSTER_HOURS } = require('../sessionConfig');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Attaches the check to a check session (same 4-hour clustering and activation
// rules as solves, but only among check sessions) and inserts the row. Throws
// if the row can't be written. A session failure only leaves it unattached.
async function insertCheck({ supabase, recomputeSessionName }, { userId, anonSessionId, record, activeSessionId, forceNew = false }) {
  const anon = userId ? null : anonSessionId || null;
  let session = null;
  const { data: attached, error: sessionError } = await supabase.rpc('get_or_create_active_session', {
    p_user_id: userId || null,
    p_anon_session_id: anon,
    p_now: new Date().toISOString(),
    p_cluster_hours: SESSION_CLUSTER_HOURS,
    p_active_session_id: UUID.test(activeSessionId || '') ? activeSessionId : null, // ownership and kind are checked in the function
    p_force_new: forceNew,
    p_kind: 'check',
  });
  if (sessionError) console.error('[insertCheck] get_or_create_active_session error:', sessionError.message);
  const clusterSessionId = attached?.session_id || null;

  const { data, error } = await supabase
    .from('checks')
    .insert({ user_id: userId || null, anon_session_id: anon, cluster_session_id: clusterSessionId, ...record })
    .select('id, created_at')
    .single();
  if (error) throw new Error(error.message);

  if (clusterSessionId) {
    try {
      const meta = await recomputeSessionName(clusterSessionId, attached.via_activation || false, 'checks');
      if (meta) session = { name: meta.name, created_at: meta.created_at, is_new: attached.created || false, kind: 'check' };
    } catch (e) {
      console.error('[insertCheck] session naming error (non-fatal):', e.message);
    }
  }
  return { id: data.id, created_at: data.created_at, cluster_session_id: clusterSessionId, session };
}

module.exports = { insertCheck };
