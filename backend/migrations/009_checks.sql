-- BRIEF_check_mode.md — Section 5: check mode storage
--
-- (B — GATED) Three changes, in one transaction:
--   1. public.checks: one row per completed check, self-sufficient (reload and
--      public pages re-render from the row; neither the model nor math.js runs
--      again).
--   2. sessions.kind: 'solve' | 'check'. Separate from `source`, which tracks
--      naming (auto/renamed/reopened/batch).
--   3. get_or_create_active_session gains p_kind (7th parameter, default
--      'solve'). Clustering, activation and the prior-session signal only look
--      at sessions of the same kind. The body is otherwise migration 005's.
--
-- ORDER: apply this BEFORE deploying v5.3.0-check. GET /sessions and POST /check
-- in that version need it. The backend already live keeps working after it is
-- applied: it sends the six old arguments by name, and p_kind defaults.
--
-- STATUS: APPLIED by the founder 2026-12-15. Checks (a) to (d) below passed in
-- the SQL editor, and a real insert + select passed through the backend's own
-- service-role client.

BEGIN;

-- ── 1. sessions.kind ───────────────────────────────────────────────────────

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'solve'
  CONSTRAINT sessions_kind_check CHECK (kind IN ('solve', 'check'));

-- ── 2. checks ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.checks (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  anon_session_id    text,
  cluster_session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  problem_text       text NOT NULL,          -- as typed
  working_text       text NOT NULL,          -- as typed
  problem_kind       text NOT NULL,
  transcription      jsonb NOT NULL,         -- the model's transcription, untouched
  checker            jsonb NOT NULL,         -- { output, display, lines }: every verdict, its LaTeX, step -> typed line
  final_verdict      text NOT NULL CONSTRAINT checks_final_verdict_check CHECK (final_verdict IN ('correct', 'incorrect', 'couldnt_verify')),
  first_break_line   integer,                -- typed line of the first mismatch; null when there is none
  port_hashes        jsonb NOT NULL,         -- sha256 of each ported checker file
  prompt_sha256      text NOT NULL,
  model              text NOT NULL,
  build_version      text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  share_hash         varchar(8) UNIQUE,
  is_public          boolean NOT NULL DEFAULT false,
  -- Owned by an account or an anonymous session, never both.
  CONSTRAINT checks_one_owner CHECK (num_nonnulls(user_id, anon_session_id) = 1)
);

CREATE INDEX IF NOT EXISTS idx_checks_cluster_session ON public.checks (cluster_session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checks_user            ON public.checks (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_checks_anon_session    ON public.checks (anon_session_id) WHERE anon_session_id IS NOT NULL;

-- RLS with no policy: nobody but service_role reaches this table. Every read,
-- public pages included, goes through the backend. GRANTs are a separate layer
-- (CLAUDE.md Principle 18), so both are stated.
ALTER TABLE public.checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checks FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.checks TO service_role;

-- ── 3. get_or_create_active_session(…, p_kind) ─────────────────────────────

-- The old signature has to go, or the six-argument call becomes ambiguous.
DROP FUNCTION IF EXISTS public.get_or_create_active_session(uuid, text, timestamptz, numeric, uuid, boolean);

CREATE OR REPLACE FUNCTION public.get_or_create_active_session(
  p_user_id          uuid,
  p_anon_session_id  text,
  p_now              timestamptz,
  p_cluster_hours    numeric,
  p_active_session_id uuid DEFAULT NULL,
  p_force_new        boolean DEFAULT false,
  p_kind             text DEFAULT 'solve')
RETURNS jsonb LANGUAGE plpgsql AS $function$
declare
  v_owner_key   text;
  v_session_id  uuid;
  v_has_prior   boolean := false;
begin
  v_owner_key := coalesce(p_user_id::text, 'anon:' || coalesce(p_anon_session_id, ''));
  perform pg_advisory_xact_lock(hashtextextended(v_owner_key, 0));

  -- Activation branch: attach to the requested session directly.
  -- Guarded by NOT p_force_new — force-new takes precedence over everything.
  -- A session of the other kind is a miss, and falls through.
  if p_active_session_id is not null and not p_force_new then
    select id into v_session_id from sessions
    where id = p_active_session_id
      and kind = p_kind
      and ( (p_user_id is not null and user_id = p_user_id)
         or (p_user_id is null and anon_session_id = p_anon_session_id) )
    for update;
    if v_session_id is not null then
      update sessions
        set last_solve_at = p_now, last_accessed_at = p_now
        where id = v_session_id;
      return jsonb_build_object(
        'session_id',       v_session_id,
        'created',          false,
        'boundary_crossed', false,
        'via_activation',   true
      );
    end if;
  end if;

  -- In-window clustering: skip entirely when p_force_new = true.
  if not p_force_new then
    select id into v_session_id from sessions
    where ( (p_user_id is not null and user_id = p_user_id)
         or (p_user_id is null and anon_session_id = p_anon_session_id) )
      and kind = p_kind
      and last_solve_at >= p_now - make_interval(hours => p_cluster_hours::integer)
    order by last_solve_at desc limit 1 for update;

    if v_session_id is not null then
      update sessions
        set last_solve_at = p_now, last_accessed_at = p_now
        where id = v_session_id;
      return jsonb_build_object(
        'session_id',       v_session_id,
        'created',          false,
        'boundary_crossed', false
      );
    end if;
  end if;

  -- Check whether any prior session of this kind exists (for boundary_crossed signal).
  select exists(
    select 1 from sessions
    where kind = p_kind
      and ( (p_user_id is not null and user_id = p_user_id)
         or (p_user_id is null and anon_session_id = p_anon_session_id) )
  ) into v_has_prior;

  -- Always insert a fresh session (reached for: force-new, expired window, first of this kind).
  insert into sessions (user_id, anon_session_id, name, source, kind, created_at, last_solve_at, last_accessed_at)
  values (p_user_id, p_anon_session_id, null, 'auto', p_kind, p_now, p_now, p_now)
  returning id into v_session_id;

  return jsonb_build_object(
    'session_id',       v_session_id,
    'created',          true,
    'boundary_crossed', v_has_prior
  );
end; $function$;

-- Dropping the old function dropped any grant made on it.
GRANT EXECUTE ON FUNCTION public.get_or_create_active_session(uuid, text, timestamptz, numeric, uuid, boolean, text) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ---------------------------------------------------------------------------
-- POST-APPLY VERIFICATION — run after applying and paste the output. The step
-- isn't done until these show the change live.
--
-- (a) Exactly ONE row, seven arguments, ending in "p_kind text":
--   SELECT pg_get_function_identity_arguments(p.oid) AS args
--   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
--   WHERE n.nspname = 'public' AND p.proname = 'get_or_create_active_session';
--
-- (b) 18 columns on checks, and sessions.kind text NOT NULL DEFAULT 'solve':
--   SELECT table_name, column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns
--   WHERE table_schema = 'public'
--     AND (table_name = 'checks' OR (table_name = 'sessions' AND column_name = 'kind'))
--   ORDER BY table_name, ordinal_position;
--
-- (c) service_role only, four privileges; relrowsecurity true:
--   SELECT grantee, privilege_type FROM information_schema.role_table_grants
--   WHERE table_schema = 'public' AND table_name = 'checks' AND grantee IN ('anon', 'authenticated', 'service_role')
--   ORDER BY 1, 2;
--   SELECT relrowsecurity FROM pg_class WHERE oid = 'public.checks'::regclass;
--
-- (d) The real operations, as the role the backend uses (Principle 18).
--     Rolled back: leaves nothing behind.
--   BEGIN;
--   SET LOCAL ROLE service_role;
--   SELECT public.get_or_create_active_session(p_user_id => NULL, p_anon_session_id => 'verify_009',
--     p_now => now(), p_cluster_hours => 4, p_active_session_id => NULL, p_force_new => false);                 -- old six-argument call
--   SELECT public.get_or_create_active_session(p_user_id => NULL, p_anon_session_id => 'verify_009',
--     p_now => now(), p_cluster_hours => 4, p_active_session_id => NULL, p_force_new => false, p_kind => 'check'); -- created: true
--   INSERT INTO public.checks (anon_session_id, problem_text, working_text, problem_kind, transcription, checker, final_verdict, port_hashes, prompt_sha256, model, build_version)
--     VALUES ('verify_009', 'p', 'w', 'derivative', '{}', '{}', 'correct', '{}', 'x', 'x', 'x') RETURNING id;
--   UPDATE public.checks SET is_public = true WHERE anon_session_id = 'verify_009' RETURNING is_public;
--   ROLLBACK;
-- ---------------------------------------------------------------------------
