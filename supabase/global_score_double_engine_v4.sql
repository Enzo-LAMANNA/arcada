-- ============================================================================
-- ARCADA — SCORE MONDIAL DOUBLE MOTEUR V4 (CAPITAL RECORD + CUMUL PARTIES)
--          + REMISE À ZÉRO TURBO DASH UNIQUEMENT (AUCUN AUTRE SCORE SUPPRIMÉ)
--          + ARCADIEN MONDIAL UNIQUEMENT À 1 000 000+ PTS (SANS 10x #1)
--          + PALIERS PAC-MAN & 2048 À 25 000 + PALIERS 1V1 PAR VICTOIRES
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % IDEMPOTENT & ZERO-TRUST — NE SUPPRIME AUCUN JOUEUR NI AUTRE RECORD.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. COLONNES cumulative_points & global_score SUR public.profiles + VERROUILLAGE STRICT
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS arcoins bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hub_visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS avatar_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS global_score bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cumulative_points bigint NOT NULL DEFAULT 0;

UPDATE public.profiles
SET cumulative_points = 0
WHERE cumulative_points IS NULL OR cumulative_points < 0;

UPDATE public.profiles
SET global_score = 0
WHERE global_score IS NULL OR global_score < 0;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_global_score_nonneg_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_global_score_nonneg_chk CHECK (global_score >= 0);

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_cumulative_points_nonneg_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_cumulative_points_nonneg_chk CHECK (cumulative_points >= 0);

REVOKE SELECT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, username, avatar_url, bio, country_code, arcoins, hub_visible, avatar_config, global_score, cumulative_points, created_at, updated_at)
  ON public.profiles TO anon, authenticated;
GRANT UPDATE (avatar_url, bio, country_code, hub_visible)
  ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_profile_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_is_admin_op boolean := (current_setting('arcada.admin_bypass', true) = '1');
BEGIN
  IF NEW.id <> OLD.id OR NEW.username <> OLD.username OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Les champs id, username et created_at ne sont pas modifiables';
  END IF;

  IF NOT v_is_admin_op THEN
    IF NEW.arcoins IS DISTINCT FROM OLD.arcoins THEN
      RAISE EXCEPTION 'Modification directe des Arcoins interdite';
    END IF;

    IF NEW.global_score IS DISTINCT FROM OLD.global_score
       OR NEW.cumulative_points IS DISTINCT FROM OLD.cumulative_points THEN
      RAISE EXCEPTION 'Modification directe du Score Mondial interdite';
    END IF;

    IF NEW.ban_type IS DISTINCT FROM OLD.ban_type
       OR NEW.ban_until IS DISTINCT FROM OLD.ban_until
       OR NEW.ban_reason IS DISTINCT FROM OLD.ban_reason
       OR NEW.banned_at IS DISTINCT FROM OLD.banned_at THEN
      RAISE EXCEPTION 'Modification des champs de modération interdite';
    END IF;

    IF OLD.ban_type IN ('permanent', 'temporary') AND public.is_ban_active(OLD.ban_type, OLD.ban_until) THEN
      RAISE EXCEPTION 'Compte banni';
    END IF;
  END IF;

  IF NEW.avatar_url IS NOT NULL AND NEW.avatar_url !~ (
    '^https://gdbbytcliagphquojiyl\.supabase\.co/storage/v1/object/public/avatars/'
    || OLD.id::text
    || '/avatar\.(png|jpeg|jpg)(\?t=[0-9]{1,16})?$'
  ) THEN
    RAISE EXCEPTION 'URL d''avatar non autorisée pour ce compte';
  END IF;

  NEW.bio := left(trim(regexp_replace(coalesce(NEW.bio, ''), '[<>\x00-\x1F\x7F]', '', 'g')), 160);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 2. REMISE À ZÉRO DE TURBO DASH UNIQUEMENT + EXCLUSION REWORK (SANS TOUCHER AUX AUTRES SCORES)
DELETE FROM public.scores WHERE game_id = 'turbo-dash';
DELETE FROM public.game_sessions WHERE game_id = 'turbo-dash';

UPDATE public.games_meta
SET is_ranked = false
WHERE game_id IN ('turbo-dash', 'dungeon-rpg', 'dungeon-quest');

-- 3. SUIVI DES SESSIONS & TABLES 1V1 / ÉVÉNEMENTS
ALTER TABLE public.game_sessions
  ADD COLUMN IF NOT EXISTS global_awarded boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS initial_best_score bigint;

CREATE TABLE IF NOT EXISTS public.user_1v1_stats (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  matches_played int NOT NULL DEFAULT 0,
  wins int NOT NULL DEFAULT 0,
  draws int NOT NULL DEFAULT 0,
  losses int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id),
  CONSTRAINT user_1v1_stats_game_chk CHECK (game_id ~ '^[a-z0-9-]{2,40}$'),
  CONSTRAINT user_1v1_stats_nonneg_chk CHECK (matches_played >= 0 AND wins >= 0 AND draws >= 0 AND losses >= 0)
);

ALTER TABLE public.user_1v1_stats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_1v1_stats FROM anon, authenticated;
GRANT SELECT ON public.user_1v1_stats TO anon, authenticated;

DROP POLICY IF EXISTS user_1v1_stats_select_all ON public.user_1v1_stats;
CREATE POLICY user_1v1_stats_select_all ON public.user_1v1_stats
  FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.global_score_events (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('solo', '1v1_local', '1v1_online', 'migration')),
  event_key text NOT NULL,
  points_added int NOT NULL CHECK (points_added >= 0),
  tier_name text NOT NULL DEFAULT '',
  duration_sec int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_global_score_events_user_time
  ON public.global_score_events (user_id, created_at DESC);

ALTER TABLE public.global_score_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.global_score_events FROM anon, authenticated;
GRANT SELECT ON public.global_score_events TO authenticated;

DROP POLICY IF EXISTS global_score_events_select_own ON public.global_score_events;
CREATE POLICY global_score_events_select_own ON public.global_score_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- 4. MISE À JOUR DES PALIERS (PAC-MAN 25 000, 2048 25 000, 1V1 VICTOIRES 1..50 + JEUX RÉCENTS)
INSERT INTO public.game_rank_thresholds
  (game_id, is_asc, t_bronze, t_argent, t_or, t_diamant, t_emeraude, t_champion, t_apex, t_arcadien)
VALUES
  ('pacman',            false, 1500, 3500, 6000, 9500, 13500, 17500, 21500, 25000),
  ('2048',              false, 1000, 2500, 5000, 8500, 12500, 16500, 20500, 25000),
  ('chess',             false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('chess-easy',        false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('chess-medium',      false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('chess-hard',        false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('checkers',          false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('checkers-easy',     false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('checkers-medium',   false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('checkers-hard',     false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('pong',              false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('pong-easy',         false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('pong-medium',       false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('pong-hard',         false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('air-hockey',        false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('air-hockey-easy',   false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('air-hockey-medium', false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('air-hockey-hard',   false, 1,    3,    6,    10,   15,    22,    35,    50),
  ('sudoku-easy',       false, 800,  2000, 4200, 7200, 11000, 15500, 20500, 25500),
  ('sudoku-medium',     false, 800,  2000, 4200, 7200, 11000, 15500, 20500, 25500),
  ('sudoku-hard',       false, 800,  2000, 4200, 7200, 11000, 15500, 20500, 25500),
  ('color-splash',      false, 1000, 2500, 5000, 9000, 14000, 21000, 30000, 42000),
  ('critter-clash',     false, 800,  2000, 4500, 8500, 14000, 22000, 32000, 45000),
  ('ring-rush',         false, 800,  2000, 4500, 8000, 13000, 20000, 29000, 40000),
  ('steel-commando',    false, 800,  2000, 4500, 8500, 14000, 22000, 32000, 45000),
  ('jet-blitz',         false, 1000, 2800, 6000, 11000, 18000, 28000, 42000, 60000),
  ('last-slash',        false, 800,  2000, 4500, 8500, 14000, 22000, 32000, 45000),
  ('no-more',           false, 800,  2000, 4500, 8500, 14000, 22000, 32000, 45000),
  ('pord-shift',        false, 600,  1500, 3200, 6000, 10000, 15500, 22000, 30000)
ON CONFLICT (game_id) DO UPDATE SET
  is_asc     = EXCLUDED.is_asc,
  t_bronze   = EXCLUDED.t_bronze,
  t_argent   = EXCLUDED.t_argent,
  t_or       = EXCLUDED.t_or,
  t_diamant  = EXCLUDED.t_diamant,
  t_emeraude = EXCLUDED.t_emeraude,
  t_champion = EXCLUDED.t_champion,
  t_apex     = EXCLUDED.t_apex,
  t_arcadien = EXCLUDED.t_arcadien;

-- 5. HELPERS DOUBLE MOTEUR : CAPITAL RECORD (MOTEUR 1) + GAIN CUMULATIF (MOTEUR 2)
CREATE OR REPLACE FUNCTION public.is_rework_excluded_game(p_game_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(trim(coalesce(p_game_id, ''))) IN ('turbo-dash', 'dungeon-rpg', 'dungeon-quest', 'rc-racing');
$$;

CREATE OR REPLACE FUNCTION public.normalize_1v1_game_id(p_game_id text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^chess(?:-(?:easy|medium|hard))?$' THEN 'chess'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^checkers(?:-(?:easy|medium|hard))?$' THEN 'checkers'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^pong(?:-(?:easy|medium|hard))?$' THEN 'pong'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^air-hockey(?:-(?:easy|medium|hard))?$' THEN 'air-hockey'
    WHEN lower(trim(coalesce(p_game_id, ''))) = 'snake' THEN 'snake'
    ELSE lower(trim(coalesce(p_game_id, '')))
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_1v1_ranked_game(p_game_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT public.normalize_1v1_game_id(p_game_id) IN ('chess', 'checkers', 'pong', 'air-hockey');
$$;

DROP FUNCTION IF EXISTS public.get_solo_tier_reward(text, bigint);
CREATE OR REPLACE FUNCTION public.get_solo_tier_reward(p_game_id text, p_score bigint)
RETURNS TABLE (tier_id text, tier_name text, record_capital int, reward_pts int)
LANGUAGE sql
STABLE
AS $$
  WITH resolved AS (
    SELECT
      CASE
        WHEN p_score IS NULL OR p_score <= 0 OR public.is_rework_excluded_game(p_game_id) THEN 'unranked'
        WHEN t.game_id IS NULL THEN 'bronze'
        WHEN t.is_asc THEN
          CASE
            WHEN p_score <= t.t_arcadien THEN 'arcadien'
            WHEN p_score <= t.t_apex     THEN 'apex'
            WHEN p_score <= t.t_champion THEN 'champion'
            WHEN p_score <= t.t_emeraude THEN 'emeraude'
            WHEN p_score <= t.t_diamant  THEN 'diamant'
            WHEN p_score <= t.t_or       THEN 'or'
            WHEN p_score <= t.t_argent   THEN 'argent'
            ELSE 'bronze'
          END
        ELSE
          CASE
            WHEN p_score >= t.t_arcadien THEN 'arcadien'
            WHEN p_score >= t.t_apex     THEN 'apex'
            WHEN p_score >= t.t_champion THEN 'champion'
            WHEN p_score >= t.t_emeraude THEN 'emeraude'
            WHEN p_score >= t.t_diamant  THEN 'diamant'
            WHEN p_score >= t.t_or       THEN 'or'
            WHEN p_score >= t.t_argent   THEN 'argent'
            WHEN p_score >= t.t_bronze   THEN 'bronze'
            ELSE 'unranked'
          END
      END AS tid
    FROM (SELECT lower(trim(coalesce(p_game_id, ''))) AS gid) g
    LEFT JOIN public.game_rank_thresholds t ON t.game_id = g.gid
  )
  SELECT
    tid AS tier_id,
    CASE tid
      WHEN 'arcadien' THEN 'ARCADIEN'
      WHEN 'apex'     THEN 'APEX'
      WHEN 'champion' THEN 'CHAMPION'
      WHEN 'emeraude' THEN 'EMERAUDE'
      WHEN 'diamant'  THEN 'DIAMANT'
      WHEN 'or'       THEN 'OR'
      WHEN 'argent'   THEN 'ARGENT'
      WHEN 'bronze'   THEN 'BRONZE'
      ELSE 'NON CLASSE'
    END AS tier_name,
    CASE tid
      WHEN 'arcadien' THEN 20000
      WHEN 'apex'     THEN 16000
      WHEN 'champion' THEN 13000
      WHEN 'emeraude' THEN 10000
      WHEN 'diamant'  THEN 7000
      WHEN 'or'       THEN 4500
      WHEN 'argent'   THEN 2500
      WHEN 'bronze'   THEN 1000
      ELSE 0
    END AS record_capital,
    CASE tid
      WHEN 'arcadien' THEN 600
      WHEN 'apex'     THEN 500
      WHEN 'champion' THEN 400
      WHEN 'emeraude' THEN 325
      WHEN 'diamant'  THEN 250
      WHEN 'or'       THEN 175
      WHEN 'argent'   THEN 100
      WHEN 'bronze'   THEN 50
      ELSE 0
    END AS reward_pts
  FROM resolved;
$$;

DROP FUNCTION IF EXISTS public.get_1v1_rank_info(int);
CREATE OR REPLACE FUNCTION public.get_1v1_rank_info(p_wins int)
RETURNS TABLE (tier_id text, tier_name text, record_capital int, mult numeric)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    CASE
      WHEN coalesce(p_wins, 0) >= 50 THEN 'arcadien'
      WHEN coalesce(p_wins, 0) >= 35 THEN 'apex'
      WHEN coalesce(p_wins, 0) >= 22 THEN 'champion'
      WHEN coalesce(p_wins, 0) >= 15 THEN 'emeraude'
      WHEN coalesce(p_wins, 0) >= 10 THEN 'diamant'
      WHEN coalesce(p_wins, 0) >= 6  THEN 'or'
      WHEN coalesce(p_wins, 0) >= 3  THEN 'argent'
      WHEN coalesce(p_wins, 0) >= 1  THEN 'bronze'
      ELSE 'unranked'
    END AS tier_id,
    CASE
      WHEN coalesce(p_wins, 0) >= 50 THEN 'ARCADIEN'
      WHEN coalesce(p_wins, 0) >= 35 THEN 'APEX'
      WHEN coalesce(p_wins, 0) >= 22 THEN 'CHAMPION'
      WHEN coalesce(p_wins, 0) >= 15 THEN 'EMERAUDE'
      WHEN coalesce(p_wins, 0) >= 10 THEN 'DIAMANT'
      WHEN coalesce(p_wins, 0) >= 6  THEN 'OR'
      WHEN coalesce(p_wins, 0) >= 3  THEN 'ARGENT'
      ELSE 'BRONZE'
    END AS tier_name,
    CASE
      WHEN coalesce(p_wins, 0) >= 50 THEN 20000
      WHEN coalesce(p_wins, 0) >= 35 THEN 16000
      WHEN coalesce(p_wins, 0) >= 22 THEN 13000
      WHEN coalesce(p_wins, 0) >= 15 THEN 10000
      WHEN coalesce(p_wins, 0) >= 10 THEN 7000
      WHEN coalesce(p_wins, 0) >= 6  THEN 4500
      WHEN coalesce(p_wins, 0) >= 3  THEN 2500
      WHEN coalesce(p_wins, 0) >= 1  THEN 1000
      ELSE 0
    END AS record_capital,
    CASE
      WHEN coalesce(p_wins, 0) >= 50 THEN 2.0
      WHEN coalesce(p_wins, 0) >= 35 THEN 1.8
      WHEN coalesce(p_wins, 0) >= 22 THEN 1.5
      WHEN coalesce(p_wins, 0) >= 15 THEN 1.3
      WHEN coalesce(p_wins, 0) >= 10 THEN 1.1
      WHEN coalesce(p_wins, 0) >= 6  THEN 0.9
      WHEN coalesce(p_wins, 0) >= 3  THEN 0.7
      ELSE 0.5
    END AS mult;
$$;

CREATE OR REPLACE FUNCTION public.compute_user_record_capital(p_user_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
AS $$
  WITH solo_cap AS (
    SELECT coalesce(SUM((SELECT r.record_capital FROM public.get_solo_tier_reward(s.game_id, s.best_score) r)), 0)::bigint AS pts
    FROM public.scores s
    JOIN public.games_meta gm ON gm.game_id = s.game_id
    WHERE s.user_id = p_user_id
      AND gm.is_ranked = true
      AND NOT public.is_rework_excluded_game(s.game_id)
      AND NOT public.is_1v1_ranked_game(s.game_id)
      AND s.best_score > 0
  ),
  onevone_bases AS (
    SELECT unnest(ARRAY['chess', 'checkers', 'pong', 'air-hockey']) AS base_game
  ),
  onevone_cap AS (
    SELECT coalesce(SUM(
      (SELECT r.record_capital FROM public.get_1v1_rank_info(
        GREATEST(
          coalesce((SELECT u.wins FROM public.user_1v1_stats u WHERE u.user_id = p_user_id AND u.game_id = b.base_game), 0),
          coalesce((SELECT SUM(GREATEST(s.best_score, 0))::int FROM public.scores s WHERE s.user_id = p_user_id AND public.normalize_1v1_game_id(s.game_id) = b.base_game AND s.best_score > 0), 0)
        )
      ) r)
    ), 0)::bigint AS pts
    FROM onevone_bases b
  )
  SELECT (SELECT pts FROM solo_cap) + (SELECT pts FROM onevone_cap);
$$;

-- 6. SYNCHRO DES VICTOIRES 1V1 EXISTANTES & RECALCUL DU SCORE MONDIAL DOUBLE MOTEUR
INSERT INTO public.user_1v1_stats (user_id, game_id, matches_played, wins, draws, losses, updated_at)
SELECT
  s.user_id,
  public.normalize_1v1_game_id(s.game_id) AS base_game,
  SUM(GREATEST(coalesce(s.plays_count, 1), coalesce(s.best_score, 0), 1))::int AS matches_played,
  SUM(GREATEST(coalesce(s.best_score, 0), 0))::int AS wins,
  0 AS draws,
  0 AS losses,
  MAX(s.updated_at) AS updated_at
FROM public.scores s
WHERE public.is_1v1_ranked_game(s.game_id)
  AND s.best_score > 0
GROUP BY s.user_id, public.normalize_1v1_game_id(s.game_id)
ON CONFLICT (user_id, game_id) DO UPDATE SET
  wins = GREATEST(public.user_1v1_stats.wins, EXCLUDED.wins),
  matches_played = GREATEST(public.user_1v1_stats.matches_played, EXCLUDED.matches_played, GREATEST(public.user_1v1_stats.wins, EXCLUDED.wins)),
  updated_at = GREATEST(public.user_1v1_stats.updated_at, EXCLUDED.updated_at);

DO $$
BEGIN
  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles p
  SET global_score = public.compute_user_record_capital(p.id) + coalesce(p.cumulative_points, 0);
END;
$$;

-- 7. RPC submit_score — DOUBLE MOTEUR (CAPITAL RECORD MOTEUR 1 + GAIN PARTIE >= 15 S MOTEUR 2)
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid, text, boolean);
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid, text, boolean, jsonb);

CREATE OR REPLACE FUNCTION public.submit_score(
  p_game_id text,
  p_score bigint,
  p_session_id uuid DEFAULT NULL,
  p_session_token text DEFAULT NULL,
  p_is_final boolean DEFAULT false,
  p_telemetry jsonb DEFAULT NULL,
  p_duration_sec int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_meta public.games_meta%ROWTYPE;
  v_existing public.scores%ROWTYPE;
  v_session public.game_sessions%ROWTYPE;
  v_elapsed numeric := 0;
  v_effective_dur numeric := 0;
  v_step_elapsed numeric := 0;
  v_delta bigint := 0;
  v_net_score bigint := 0;
  v_max_allowed numeric := 0;
  v_max_step_allowed numeric := 0;
  v_recent_writes int := 0;
  v_has_existing boolean := false;
  v_is_better boolean := false;
  v_is_new_play boolean := false;
  v_expected_hash text;

  -- Télémétrie anti-bot
  v_inputs int := 0;
  v_holds int := 0;
  v_zero_holds int := 0;
  v_avg_hold numeric := NULL;
  v_interval_std numeric := NULL;
  v_synth_blocked int := 0;
  v_suspected_bot boolean := false;
  v_bot_reason text := NULL;

  -- Double Moteur (Capital Record + Cumul Parties)
  v_initial_best bigint := 0;
  v_final_best bigint := 0;
  v_start_capital int := 0;
  v_end_capital int := 0;
  v_record_pts_added int := 0;
  v_record_tier_name text := '';
  v_global_awarded boolean := false;
  v_global_pts int := 0;
  v_global_tier_id text := 'unranked';
  v_global_tier_name text := '';
  v_new_cumulative bigint := 0;
  v_new_global_score bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connecte-toi pour sauvegarder tes scores';
  END IF;

  IF public.is_rework_excluded_game(p_game_id) THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'rework_game');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'no_profile');
  END IF;
  v_new_cumulative := coalesce(v_prof.cumulative_points, 0);
  v_new_global_score := coalesce(v_prof.global_score, 0);

  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    IF v_prof.ban_type = 'shadow' THEN
      RETURN jsonb_build_object('saved', true, 'is_new_best', false, 'best_score', p_score);
    ELSE
      RETURN jsonb_build_object('saved', false, 'reason', 'banned');
    END IF;
  END IF;

  SELECT * INTO v_meta FROM public.games_meta WHERE game_id = p_game_id;
  IF NOT FOUND OR NOT v_meta.is_ranked THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'unranked_game');
  END IF;

  IF p_score IS NULL OR p_score < v_meta.min_plausible_score OR p_score > v_meta.max_plausible_score THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'out_of_bounds');
  END IF;

  IF p_session_id IS NULL OR p_session_token IS NULL OR char_length(p_session_token) < 32 THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'signed_session_required');
  END IF;

  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = p_session_id
    AND user_id = v_uid
    AND game_id = p_game_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'invalid_session');
  END IF;

  IF v_session.consumed_at IS NOT NULL THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'session_consumed');
  END IF;

  IF v_session.expires_at <= now() THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'session_expired');
  END IF;

  v_expected_hash := encode(digest(p_session_token, 'sha256'), 'hex');
  IF v_session.token_hash IS NULL OR v_session.token_hash <> v_expected_hash THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'invalid_token');
  END IF;

  v_elapsed := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_session.started_at)));
  v_net_score := GREATEST(0, p_score - coalesce(v_session.base_score, 0));

  IF v_meta.sort_order = 'asc' THEN
    IF v_elapsed < GREATEST(v_meta.min_duration_sec, (p_score::numeric / 100.0) * 0.80) THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_duration');
    END IF;
  ELSE
    IF v_elapsed < v_meta.min_duration_sec THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'too_fast');
    END IF;

    v_max_allowed := (v_elapsed * v_meta.max_rate_per_sec) + v_meta.burst_allowance;
    IF v_net_score::numeric > v_max_allowed THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_rate');
    END IF;

    v_delta := p_score - v_session.last_score;
    IF v_delta > v_meta.max_step_jump THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_jump');
    END IF;

    IF v_session.last_update_at IS NOT NULL AND v_delta > 0 THEN
      v_step_elapsed := GREATEST(0.25, EXTRACT(EPOCH FROM (now() - v_session.last_update_at)));
      v_max_step_allowed := (v_step_elapsed * v_meta.max_rate_per_sec * 1.35) + v_meta.burst_allowance;
      IF v_delta::numeric > v_max_step_allowed THEN
        RETURN jsonb_build_object('saved', false, 'reason', 'implausible_step_rate');
      END IF;
    END IF;
  END IF;

  -- Validation télémétrie anti-bot prudente (zéro faux positif sur clics/taps rapides)
  IF p_telemetry IS NOT NULL AND jsonb_typeof(p_telemetry) = 'object' THEN
    v_inputs        := GREATEST(0, coalesce((p_telemetry->>'inputs')::int, 0));
    v_holds         := GREATEST(0, coalesce((p_telemetry->>'holds')::int, 0));
    v_zero_holds    := GREATEST(0, coalesce((p_telemetry->>'zero_holds')::int, 0));
    v_avg_hold      := CASE WHEN p_telemetry ? 'avg_hold_ms' AND p_telemetry->>'avg_hold_ms' IS NOT NULL THEN (p_telemetry->>'avg_hold_ms')::numeric ELSE NULL END;
    v_interval_std  := CASE WHEN p_telemetry ? 'interval_stddev_ms' AND p_telemetry->>'interval_stddev_ms' IS NOT NULL THEN (p_telemetry->>'interval_stddev_ms')::numeric ELSE NULL END;
    v_synth_blocked := GREATEST(0, coalesce((p_telemetry->>'synthetic_blocked')::int, 0));
    v_suspected_bot := coalesce((p_telemetry->>'suspected_bot')::boolean, false);

    IF v_suspected_bot OR v_synth_blocked >= 25 THEN
      v_bot_reason := 'synthetic_events_flood';
    END IF;
  END IF;

  IF v_bot_reason IS NOT NULL THEN
    INSERT INTO public.anticheat_flags (user_id, game_id, submitted_score, reason, telemetry)
    VALUES (v_uid, p_game_id, p_score, v_bot_reason, p_telemetry);

    UPDATE public.game_sessions
    SET telemetry_flags = left(v_bot_reason, 80),
        last_update_at = now()
    WHERE id = v_session.id;

    RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'checkpoint', true);
  END IF;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;
  v_has_existing := FOUND;
  v_initial_best := coalesce(v_session.initial_best_score, CASE WHEN v_has_existing THEN coalesce(v_existing.best_score, 0) ELSE 0 END);

  -- Moteur 2 : Crédit cumulatif Solo en fin de partie valide (durée >= 15 s)
  IF coalesce(p_is_final, false)
     AND NOT coalesce(v_session.global_awarded, false)
     AND NOT public.is_1v1_ranked_game(p_game_id) THEN
    v_effective_dur := CASE
      WHEN p_duration_sec IS NOT NULL AND p_duration_sec >= 0 THEN LEAST(v_elapsed, p_duration_sec::numeric)
      ELSE v_elapsed
    END;

    IF v_effective_dur >= 15 THEN
      SELECT r.tier_id, r.tier_name, r.reward_pts
        INTO v_global_tier_id, v_global_tier_name, v_global_pts
      FROM public.get_solo_tier_reward(p_game_id, p_score) r;

      IF coalesce(v_global_pts, 0) > 0 THEN
        INSERT INTO public.global_score_events (
          user_id, game_id, mode, event_key, points_added, tier_name, duration_sec
        ) VALUES (
          v_uid, p_game_id, 'solo', 'sess_' || v_session.id::text, v_global_pts, v_global_tier_name, FLOOR(v_effective_dur)::int
        )
        ON CONFLICT (user_id, event_key) DO NOTHING;

        IF FOUND THEN
          PERFORM set_config('arcada.admin_bypass', '1', true);
          UPDATE public.profiles
          SET cumulative_points = coalesce(cumulative_points, 0) + v_global_pts
          WHERE id = v_uid
          RETURNING cumulative_points INTO v_new_cumulative;
          v_global_awarded := true;
        END IF;
      END IF;
    END IF;
  END IF;

  v_is_new_play := NOT coalesce(v_session.counted_play, false);

  UPDATE public.game_sessions
  SET initial_best_score = coalesce(initial_best_score, v_initial_best),
      last_score = GREATEST(last_score, p_score),
      last_update_at = now(),
      updates_count = updates_count + 1,
      counted_play = true,
      global_awarded = coalesce(global_awarded, false) OR v_global_awarded,
      human_inputs_count = GREATEST(human_inputs_count, v_inputs),
      zero_hold_count = GREATEST(zero_hold_count, v_zero_holds),
      avg_hold_ms = coalesce(v_avg_hold, avg_hold_ms),
      interval_stddev_ms = coalesce(v_interval_std, interval_stddev_ms),
      expires_at = GREATEST(expires_at, now() + interval '4 hours'),
      consumed_at = CASE WHEN coalesce(p_is_final, false) THEN now() ELSE consumed_at END
  WHERE id = v_session.id;

  IF v_has_existing THEN
    IF v_meta.sort_order = 'asc' THEN
      v_is_better := (v_existing.best_score <= 0) OR (p_score < v_existing.best_score);
    ELSE
      v_is_better := p_score > v_existing.best_score;
    END IF;

    IF NOT v_is_better THEN
      IF v_is_new_play THEN
        UPDATE public.scores
        SET plays_count = coalesce(plays_count, 1) + 1
        WHERE user_id = v_uid AND game_id = p_game_id;
      END IF;

      v_final_best := v_existing.best_score;
      IF NOT public.is_1v1_ranked_game(p_game_id) THEN
        SELECT r.record_capital INTO v_start_capital FROM public.get_solo_tier_reward(p_game_id, v_initial_best) r;
        SELECT r.record_capital, r.tier_name INTO v_end_capital, v_record_tier_name FROM public.get_solo_tier_reward(p_game_id, v_final_best) r;
        v_record_pts_added := CASE WHEN coalesce(p_is_final, false) THEN GREATEST(0, coalesce(v_end_capital, 0) - coalesce(v_start_capital, 0)) ELSE 0 END;
      END IF;

      IF v_global_awarded OR v_record_pts_added > 0 THEN
        PERFORM set_config('arcada.admin_bypass', '1', true);
        UPDATE public.profiles
        SET global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0)
        WHERE id = v_uid
        RETURNING global_score, cumulative_points INTO v_new_global_score, v_new_cumulative;
      END IF;

      RETURN jsonb_build_object(
        'saved', false,
        'is_new_best', false,
        'best_score', v_existing.best_score,
        'checkpoint', true,
        'play_counted', v_is_new_play,
        'global_awarded', v_global_awarded,
        'global_pts_added', CASE WHEN v_global_awarded THEN v_global_pts ELSE 0 END,
        'record_pts_added', v_record_pts_added,
        'record_capital', coalesce(v_end_capital, 0),
        'record_tier_name', coalesce(v_record_tier_name, ''),
        'global_tier_name', CASE WHEN v_global_awarded THEN v_global_tier_name ELSE '' END,
        'cumulative_points', v_new_cumulative,
        'global_score', v_new_global_score
      );
    END IF;

    IF v_existing.best_score > 0 AND v_existing.updated_at > now() - interval '1.2 seconds' AND NOT coalesce(p_is_final, false) THEN
      IF v_is_new_play THEN
        UPDATE public.scores
        SET plays_count = coalesce(plays_count, 1) + 1
        WHERE user_id = v_uid AND game_id = p_game_id;
      END IF;
      RETURN jsonb_build_object(
        'saved', false,
        'is_new_best', false,
        'best_score', v_existing.best_score,
        'reason', 'cooldown'
      );
    END IF;
  END IF;

  DELETE FROM public.score_rate_log WHERE user_id = v_uid AND created_at < now() - interval '20 minutes';
  SELECT count(*)::int INTO v_recent_writes
  FROM public.score_rate_log
  WHERE user_id = v_uid AND created_at > now() - interval '10 minutes';

  IF v_recent_writes >= 250 THEN
    IF v_global_awarded THEN
      PERFORM set_config('arcada.admin_bypass', '1', true);
      UPDATE public.profiles
      SET global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0)
      WHERE id = v_uid
      RETURNING global_score, cumulative_points INTO v_new_global_score, v_new_cumulative;
    END IF;
    RETURN jsonb_build_object(
      'saved', false,
      'reason', 'rate_limited',
      'global_awarded', v_global_awarded,
      'global_pts_added', CASE WHEN v_global_awarded THEN v_global_pts ELSE 0 END,
      'global_tier_name', CASE WHEN v_global_awarded THEN v_global_tier_name ELSE '' END,
      'cumulative_points', v_new_cumulative,
      'global_score', v_new_global_score
    );
  END IF;

  IF NOT v_has_existing THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
    VALUES (v_uid, p_game_id, p_score, 1, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = CASE
        WHEN v_meta.sort_order = 'asc' THEN
          CASE WHEN public.scores.best_score <= 0 THEN EXCLUDED.best_score ELSE LEAST(public.scores.best_score, EXCLUDED.best_score) END
        ELSE GREATEST(public.scores.best_score, EXCLUDED.best_score)
      END,
      submissions_count = public.scores.submissions_count + 1,
      plays_count = coalesce(public.scores.plays_count, 1) + (CASE WHEN v_is_new_play THEN 1 ELSE 0 END),
      updated_at = now();
  ELSE
    UPDATE public.scores
    SET best_score = p_score,
        submissions_count = submissions_count + 1,
        plays_count = coalesce(plays_count, 1) + (CASE WHEN v_is_new_play THEN 1 ELSE 0 END),
        updated_at = now()
    WHERE user_id = v_uid AND game_id = p_game_id;
  END IF;

  INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);

  v_final_best := p_score;
  IF NOT public.is_1v1_ranked_game(p_game_id) THEN
    SELECT r.record_capital INTO v_start_capital FROM public.get_solo_tier_reward(p_game_id, v_initial_best) r;
    SELECT r.record_capital, r.tier_name INTO v_end_capital, v_record_tier_name FROM public.get_solo_tier_reward(p_game_id, v_final_best) r;
    v_record_pts_added := GREATEST(0, coalesce(v_end_capital, 0) - coalesce(v_start_capital, 0));
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0)
  WHERE id = v_uid
  RETURNING global_score, cumulative_points INTO v_new_global_score, v_new_cumulative;

  RETURN jsonb_build_object(
    'saved', true,
    'is_new_best', true,
    'best_score', p_score,
    'play_counted', CASE WHEN NOT v_has_existing THEN true ELSE v_is_new_play END,
    'global_awarded', v_global_awarded,
    'global_pts_added', CASE WHEN v_global_awarded THEN v_global_pts ELSE 0 END,
    'record_pts_added', v_record_pts_added,
    'record_capital', coalesce(v_end_capital, 0),
    'record_tier_name', coalesce(v_record_tier_name, ''),
    'global_tier_name', CASE WHEN v_global_awarded THEN v_global_tier_name ELSE '' END,
    'cumulative_points', v_new_cumulative,
    'global_score', v_new_global_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean, jsonb, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean, jsonb, int) TO authenticated;

-- 8. RPC award_1v1_match_points — DOUBLE MOTEUR 1V1 (VICTOIRES UNIQUEMENT, 0 PT SI DÉFAITE, >= 15 S)
CREATE OR REPLACE FUNCTION public.award_1v1_match_points(
  p_game_id text,
  p_outcome text,
  p_duration_sec int DEFAULT 0,
  p_match_id text DEFAULT NULL,
  p_mode text DEFAULT '1v1_local'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_base_game text := public.normalize_1v1_game_id(p_game_id);
  v_outcome text := lower(trim(coalesce(p_outcome, 'loss')));
  v_dur int := greatest(0, coalesce(p_duration_sec, 0));
  v_mode text := CASE WHEN lower(trim(coalesce(p_mode, ''))) = '1v1_online' THEN '1v1_online' ELSE '1v1_local' END;
  v_event_key text;
  v_last_at timestamptz;
  v_wins_before int := 0;
  v_local_wins int := 0;
  v_wins_after int := 0;
  v_new_matches int := 0;
  v_tier_id text := 'unranked';
  v_tier_name text := 'BRONZE';
  v_cap_before int := 0;
  v_mult numeric := 0.5;
  v_new_tier_id text := 'unranked';
  v_new_tier_name text := 'BRONZE';
  v_cap_after int := 0;
  v_record_pts_added int := 0;
  v_base_pts int := 0;
  v_total_pts int := 0;
  v_new_cumulative bigint := 0;
  v_new_global_score bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth_required', 'points_added', 0);
  END IF;

  IF v_base_game NOT IN ('chess', 'checkers', 'pong', 'air-hockey', 'snake') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_1v1_game', 'points_added', 0);
  END IF;

  IF v_outcome NOT IN ('win', 'draw', 'loss') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_outcome', 'points_added', 0);
  END IF;

  IF v_dur < 15 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_short', 'points_added', 0);
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_profile', 'points_added', 0);
  END IF;
  v_new_cumulative := coalesce(v_prof.cumulative_points, 0);
  v_new_global_score := coalesce(v_prof.global_score, 0);

  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    IF v_prof.ban_type = 'shadow' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'shadow', 'points_added', 0);
    ELSE
      RETURN jsonb_build_object('ok', false, 'reason', 'banned', 'points_added', 0);
    END IF;
  END IF;

  INSERT INTO public.user_1v1_stats (user_id, game_id, matches_played, wins, draws, losses, updated_at)
  VALUES (v_uid, v_base_game, 0, 0, 0, 0, now())
  ON CONFLICT (user_id, game_id) DO NOTHING;

  SELECT wins, matches_played INTO v_wins_before, v_new_matches
  FROM public.user_1v1_stats
  WHERE user_id = v_uid AND game_id = v_base_game
  FOR UPDATE;

  IF public.is_1v1_ranked_game(v_base_game) THEN
    SELECT coalesce(SUM(GREATEST(s.best_score, 0))::int, 0) INTO v_local_wins
    FROM public.scores s
    WHERE s.user_id = v_uid
      AND public.normalize_1v1_game_id(s.game_id) = v_base_game
      AND s.best_score > 0;
    v_wins_before := GREATEST(coalesce(v_wins_before, 0), coalesce(v_local_wins, 0));
  END IF;

  SELECT r.tier_id, r.tier_name, r.record_capital, r.mult
    INTO v_tier_id, v_tier_name, v_cap_before, v_mult
  FROM public.get_1v1_rank_info(v_wins_before) r;

  -- Défaite : 0 pt, ne fait pas monter les victoires ni le rang 1v1
  IF v_outcome = 'loss' THEN
    UPDATE public.user_1v1_stats
    SET matches_played = matches_played + 1,
        losses = losses + 1,
        updated_at = now()
    WHERE user_id = v_uid AND game_id = v_base_game
    RETURNING matches_played INTO v_new_matches;

    RETURN jsonb_build_object(
      'ok', true,
      'game_id', v_base_game,
      'outcome', 'loss',
      'base_pts', 0,
      'multiplier', v_mult,
      'tier_id', v_tier_id,
      'tier_name', v_tier_name,
      'new_tier_name', v_tier_name,
      'points_added', 0,
      'record_pts_added', 0,
      'wins', v_wins_before,
      'matches_played', v_new_matches,
      'cumulative_points', v_new_cumulative,
      'global_score', v_new_global_score
    );
  END IF;

  -- Anti-spam : au moins 14 secondes entre deux crédits 1v1
  SELECT created_at INTO v_last_at
  FROM public.global_score_events
  WHERE user_id = v_uid
    AND mode IN ('1v1_local', '1v1_online')
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_last_at IS NOT NULL AND (now() - v_last_at) < interval '14 seconds' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'cooldown', 'points_added', 0, 'global_score', v_new_global_score);
  END IF;

  v_event_key := CASE
    WHEN p_match_id IS NOT NULL AND length(trim(p_match_id)) >= 4 THEN 'm1v1_' || left(trim(p_match_id), 80)
    ELSE 'm1v1_' || v_base_game || '_' || floor(extract(epoch from now()) / 15)::bigint::text
  END;

  v_base_pts := CASE WHEN v_outcome = 'win' THEN 200 ELSE 100 END;
  v_total_pts := ROUND(v_base_pts::numeric * v_mult)::int;

  INSERT INTO public.global_score_events (
    user_id, game_id, mode, event_key, points_added, tier_name, duration_sec
  ) VALUES (
    v_uid, v_base_game, v_mode, v_event_key, v_total_pts, v_tier_name, v_dur
  )
  ON CONFLICT (user_id, event_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_awarded', 'points_added', 0, 'global_score', v_new_global_score);
  END IF;

  v_wins_after := v_wins_before + CASE WHEN v_outcome = 'win' THEN 1 ELSE 0 END;

  UPDATE public.user_1v1_stats
  SET matches_played = matches_played + 1,
      wins = GREATEST(wins + CASE WHEN v_outcome = 'win' THEN 1 ELSE 0 END, v_wins_after),
      draws = draws + CASE WHEN v_outcome = 'draw' THEN 1 ELSE 0 END,
      updated_at = now()
  WHERE user_id = v_uid AND game_id = v_base_game
  RETURNING matches_played, wins INTO v_new_matches, v_wins_after;

  SELECT r.tier_id, r.tier_name, r.record_capital
    INTO v_new_tier_id, v_new_tier_name, v_cap_after
  FROM public.get_1v1_rank_info(v_wins_after) r;

  IF v_outcome = 'win' AND public.is_1v1_ranked_game(v_base_game) THEN
    v_record_pts_added := GREATEST(0, coalesce(v_cap_after, 0) - coalesce(v_cap_before, 0));
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET cumulative_points = coalesce(cumulative_points, 0) + v_total_pts,
      global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0) + v_total_pts
  WHERE id = v_uid
  RETURNING cumulative_points, global_score INTO v_new_cumulative, v_new_global_score;

  RETURN jsonb_build_object(
    'ok', true,
    'game_id', v_base_game,
    'outcome', v_outcome,
    'base_pts', v_base_pts,
    'multiplier', v_mult,
    'tier_id', v_tier_id,
    'tier_name', v_tier_name,
    'new_tier_id', v_new_tier_id,
    'new_tier_name', v_new_tier_name,
    'points_added', v_total_pts,
    'record_pts_added', v_record_pts_added,
    'wins', v_wins_after,
    'matches_played', v_new_matches,
    'cumulative_points', v_new_cumulative,
    'global_score', v_new_global_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.award_1v1_match_points(text, text, int, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_1v1_match_points(text, text, int, text, text) TO authenticated;

-- 9. CLASSEMENT MONDIAL RPC (MOTEUR 1 + MOTEUR 2, ARCADIEN = 1 000 000+ PTS SANS 10x #1)
CREATE OR REPLACE FUNCTION public.get_global_leaderboard_v2(p_limit int DEFAULT 200)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  bio text,
  created_at timestamptz,
  global_score bigint,
  global_tier text,
  games_played int,
  first_places int,
  total_plays int,
  last_record_date timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH visible_profiles AS (
    SELECT
      p.id,
      p.username,
      p.avatar_url,
      p.country_code,
      p.bio,
      p.created_at,
      coalesce(p.cumulative_points, 0)::bigint AS cumulative_points
    FROM public.profiles p
    WHERE public.is_arcada_admin()
       OR NOT public.is_ban_active(p.ban_type, p.ban_until)
       OR (p.ban_type = 'shadow' AND p.id = auth.uid())
  ),
  score_agg AS (
    SELECT
      s.user_id,
      COUNT(*)::int AS games_played,
      coalesce(SUM(GREATEST(1, coalesce(s.plays_count, s.submissions_count, 1)))::int, 0) AS total_plays,
      MAX(s.updated_at) AS last_record_date
    FROM public.scores s
    JOIN public.games_meta gm ON gm.game_id = s.game_id
    WHERE gm.is_ranked = true
      AND NOT public.is_rework_excluded_game(s.game_id)
      AND s.best_score > 0
    GROUP BY s.user_id
  ),
  m1v1_agg AS (
    SELECT
      u.user_id,
      coalesce(SUM(u.matches_played)::int, 0) AS total_1v1_matches,
      MAX(u.updated_at) AS last_1v1_date
    FROM public.user_1v1_stats u
    GROUP BY u.user_id
  ),
  player_totals AS (
    SELECT
      vp.id AS user_id,
      vp.username,
      vp.avatar_url,
      vp.country_code,
      vp.bio,
      vp.created_at,
      (public.compute_user_record_capital(vp.id) + vp.cumulative_points)::bigint AS global_score,
      coalesce(sa.games_played, 0) AS games_played,
      0::int AS first_places,
      GREATEST(coalesce(sa.total_plays, 0), coalesce(m1.total_1v1_matches, 0)) AS total_plays,
      GREATEST(sa.last_record_date, m1.last_1v1_date) AS last_record_date
    FROM visible_profiles vp
    LEFT JOIN score_agg sa ON sa.user_id = vp.id
    LEFT JOIN m1v1_agg m1 ON m1.user_id = vp.id
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY pt.global_score DESC, pt.games_played DESC, pt.created_at ASC
    ) AS rank,
    pt.user_id,
    pt.username,
    pt.avatar_url,
    pt.country_code,
    pt.bio,
    pt.created_at,
    pt.global_score,
    CASE
      WHEN pt.global_score <= 0 THEN 'unranked'
      WHEN pt.global_score >= 1000000 THEN 'arcadien'
      WHEN pt.global_score >= 520000  THEN 'apex'
      WHEN pt.global_score >= 420000  THEN 'champion'
      WHEN pt.global_score >= 300000  THEN 'emeraude'
      WHEN pt.global_score >= 200000  THEN 'diamant'
      WHEN pt.global_score >= 120000  THEN 'or'
      WHEN pt.global_score >= 50000   THEN 'argent'
      WHEN pt.global_score >= 5000    THEN 'bronze'
      ELSE 'unranked'
    END AS global_tier,
    pt.games_played,
    pt.first_places,
    pt.total_plays,
    pt.last_record_date
  FROM player_totals pt
  ORDER BY pt.global_score DESC, pt.games_played DESC, pt.created_at ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500);
$$;

REVOKE ALL ON FUNCTION public.is_rework_excluded_game(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_solo_tier_reward(text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_1v1_rank_info(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.compute_user_record_capital(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_global_leaderboard_v2(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_rework_excluded_game(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_solo_tier_reward(text, bigint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_1v1_rank_info(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_user_record_capital(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard_v2(int) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
