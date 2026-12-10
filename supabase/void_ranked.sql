-- ============================================================================
-- ARCADA — SCRIPT COMPLET : CLASSEMENT MONDIAL V2 (42 CLASSEMENTS DONT VOID.EXE)
--          + FAVORIS SYNCHRONISÉS + SAUVEGARDE CUMULATIVE DES CODES VOID.EXE
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % IDEMPOTENT & ZERO-TRUST (SECURITY DEFINER + RLS STRICT)
-- ============================================================================

-- 0. Compteur de parties (requis par le Classement Mondial V2)
ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS plays_count int NOT NULL DEFAULT 1;

-- 1. Active VOID.EXE comme jeu classé (score = nombre de codes trouvés de 1 à 25)
INSERT INTO public.games_meta (
  game_id, is_ranked, sort_order, score_unit,
  min_plausible_score, max_plausible_score,
  min_duration_sec, max_rate_per_sec, burst_allowance, max_step_jump
)
VALUES
  ('horror-terminal', true, 'desc', 'codes', 1, 25, 0, 25, 25, 25)
ON CONFLICT (game_id) DO UPDATE SET
  is_ranked           = EXCLUDED.is_ranked,
  sort_order          = EXCLUDED.sort_order,
  score_unit          = EXCLUDED.score_unit,
  min_plausible_score = EXCLUDED.min_plausible_score,
  max_plausible_score = EXCLUDED.max_plausible_score,
  min_duration_sec    = EXCLUDED.min_duration_sec,
  max_rate_per_sec    = EXCLUDED.max_rate_per_sec,
  burst_allowance     = EXCLUDED.burst_allowance,
  max_step_jump       = EXCLUDED.max_step_jump;

-- 2. Crée et remplit la table des 8 rangs pour les 42 classements (dont VOID.EXE)
CREATE TABLE IF NOT EXISTS public.game_rank_thresholds (
  game_id text PRIMARY KEY,
  is_asc boolean NOT NULL DEFAULT false,
  t_bronze   bigint NOT NULL,
  t_argent   bigint NOT NULL,
  t_or       bigint NOT NULL,
  t_diamant  bigint NOT NULL,
  t_emeraude bigint NOT NULL,
  t_champion bigint NOT NULL,
  t_apex     bigint NOT NULL,
  t_arcadien bigint NOT NULL
);

ALTER TABLE public.game_rank_thresholds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_rank_thresholds FROM anon, authenticated;
GRANT SELECT ON public.game_rank_thresholds TO anon, authenticated;

DROP POLICY IF EXISTS game_rank_thresholds_select_all ON public.game_rank_thresholds;
CREATE POLICY game_rank_thresholds_select_all ON public.game_rank_thresholds
  FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.game_rank_thresholds
  (game_id, is_asc, t_bronze, t_argent, t_or, t_diamant, t_emeraude, t_champion, t_apex, t_arcadien)
VALUES
  -- 6 Circuits RC Racing (chronos 3 tours en centièmes)
  ('rc-racing-stade8',   true,  8600,  7800,  7200,  6700,  6250,  5900,  5650,  5400),
  ('rc-racing-desert',   true,  10000, 9100,  8400,  7800,  7300,  6900,  6600,  6350),
  ('rc-racing-neoncity', true,  9100,  8300,  7650,  7100,  6650,  6250,  5950,  5700),
  ('rc-racing-forest',   true,  9200,  8400,  7750,  7200,  6750,  6350,  6000,  5750),
  ('rc-racing-clover',   true,  9000,  8200,  7550,  7000,  6550,  6200,  5900,  5650),
  ('rc-racing-rainbow',  true,  11000, 10000, 9200,  8600,  8100,  7700,  7400,  7100),
  -- 36 Mini-jeux classés (dont VOID.EXE)
  ('flappy-bird',     false, 3,     8,     16,    30,    50,     80,     120,    155),
  ('snake',           false, 50,    120,   240,   420,   680,    1050,   1500,   1950),
  ('crossy-chicken',  false, 30,    70,    130,   220,   340,    500,    700,    900),
  ('roboulon',        false, 1,     3,     6,     10,    16,     24,     34,     44),
  ('platformer',      false, 2,     4,     7,     12,    18,     26,     36,     46),
  ('hangman',         false, 2,     4,     7,     12,    18,     28,     40,     52),
  ('pong',            false, 1,     2,     3,     5,     6,      7,      9,      10),
  ('chess',           false, 1,     2,     4,     8,     14,     22,     34,     45),
  ('checkers',        false, 1,     2,     4,     8,     14,     22,     34,     45),
  ('sudoku',          false, 800,   2000,  4200,  7200,  11000,  15500,  20500,  25500),
  ('2048',            false, 1000,  2800,  6500,  14000, 26000,  48000,  75000,  100000),
  ('dino-runner',     false, 250,   600,   1200,  2200,  3800,   6000,   8800,   11500),
  ('jetpack-joyride', false, 400,   1000,  2200,  4200,  7500,   12000,  18000,  23500),
  ('turbo-dash',      false, 500,   1300,  2800,  5200,  9000,   14500,  21000,  27000),
  ('piano-tiles',     false, 300,   900,   2200,  4800,  9000,   15500,  24000,  31000),
  ('dungeon-rpg',     false, 300,   800,   1800,  3500,  6500,   11000,  17000,  22000),
  ('space-invaders',  false, 600,   1500,  3500,  6500,  11000,  17000,  24000,  32000),
  ('asteroids',       false, 800,   2200,  5000,  10000, 18000,  30000,  46000,  60000),
  ('pacman',          false, 1200,  3200,  7000,  14000, 25000,  42000,  64000,  82000),
  ('tetris',          false, 800,   2400,  6000,  13000, 25000,  45000,  72000,  95000),
  ('breakout',        false, 600,   1600,  3800,  7500,  13500,  22000,  34000,  44000),
  ('dig-dug',         false, 1500,  4200,  9500,  19000, 34000,  56000,  85000,  110000),
  ('qbert',           false, 1200,  3200,  7000,  14000, 25000,  42000,  64000,  82000),
  ('burgertime',      false, 1200,  3500,  8000,  16000, 28000,  46000,  70000,  90000),
  ('joust',           false, 1800,  5000,  11000, 22000, 40000,  68000,  105000, 135000),
  ('missile-command', false, 1500,  4500,  10000, 20000, 38000,  65000,  100000, 130000),
  ('tempest',         false, 2500,  7000,  16000, 32000, 58000,  95000,  145000, 185000),
  ('paperboy',        false, 1500,  4200,  9500,  19000, 34000,  56000,  85000,  110000),
  ('tapper',          false, 1200,  3500,  8000,  16000, 29000,  48000,  74000,  95000),
  ('bubble-bobble',   false, 4000,  12000, 28000, 60000, 115000, 200000, 320000, 410000),
  ('pang',            false, 2000,  5500,  13000, 26000, 48000,  80000,  125000, 160000),
  ('snow-bros',       false, 3500,  10000, 24000, 50000, 95000,  165000, 260000, 335000),
  ('magma-slam',      false, 3500,  10000, 24000, 50000, 95000,  165000, 260000, 335000),
  ('astro-vac',       false, 3000,  8500,  20000, 42000, 80000,  140000, 220000, 285000),
  ('douane-express',  false, 800,   2200,  5000,  10000, 18000,  30000,  46000,  60000),
  ('horror-terminal', false, 1,     3,     6,     10,    14,     18,     22,     25)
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

-- 3. Fonction helper : points de rang d'un score sur un jeu (2 000 .. 40 000 PTS)
CREATE OR REPLACE FUNCTION public.get_game_rank_points_v2(p_game_id text, p_score bigint)
RETURNS int
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN p_score IS NULL OR p_score <= 0 THEN 0
    WHEN t.game_id IS NULL THEN 2000
    WHEN t.is_asc THEN
      CASE
        WHEN p_score <= t.t_arcadien THEN 40000
        WHEN p_score <= t.t_apex     THEN 35000
        WHEN p_score <= t.t_champion THEN 30000
        WHEN p_score <= t.t_emeraude THEN 25000
        WHEN p_score <= t.t_diamant  THEN 19000
        WHEN p_score <= t.t_or       THEN 14000
        WHEN p_score <= t.t_argent   THEN 9000
        ELSE 5000
      END
    ELSE
      CASE
        WHEN p_score >= t.t_arcadien THEN 40000
        WHEN p_score >= t.t_apex     THEN 35000
        WHEN p_score >= t.t_champion THEN 30000
        WHEN p_score >= t.t_emeraude THEN 25000
        WHEN p_score >= t.t_diamant  THEN 19000
        WHEN p_score >= t.t_or       THEN 14000
        WHEN p_score >= t.t_argent   THEN 9000
        WHEN p_score >= t.t_bronze   THEN 5000
        ELSE 2000
      END
  END
  FROM (SELECT p_game_id AS gid) g
  LEFT JOIN public.game_rank_thresholds t ON t.game_id = g.gid;
$$;

REVOKE ALL ON FUNCTION public.get_game_rank_points_v2(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_game_rank_points_v2(text, bigint) TO anon, authenticated;

-- 4. Amorce la session signée depuis le meilleur score existant pour les jeux cumulatifs (vict + codes)
CREATE OR REPLACE FUNCTION public.start_signed_game_session(p_game_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_recent int;
  v_sid uuid;
  v_token text;
  v_hash text;
  v_saved_base bigint := 0;
  v_existing_cumul bigint := 0;
  v_score_unit text := 'pts';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_prof.ban_type IN ('permanent', 'temporary') AND public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.games_meta WHERE game_id = p_game_id AND is_ranked = true) THEN
    RETURN NULL;
  END IF;

  DELETE FROM public.game_sessions
  WHERE user_id = v_uid
    AND (expires_at < now() OR (consumed_at IS NOT NULL AND consumed_at < now() - interval '30 minutes'));

  UPDATE public.game_sessions
  SET consumed_at = now()
  WHERE user_id = v_uid
    AND game_id = p_game_id
    AND consumed_at IS NULL;

  SELECT count(*)::int INTO v_recent
  FROM public.game_sessions
  WHERE user_id = v_uid AND started_at > now() - interval '1 hour';

  IF v_recent >= 90 THEN
    RETURN jsonb_build_object('error', 'too_many_sessions');
  END IF;

  v_token := encode(gen_random_bytes(24), 'hex');
  v_hash  := encode(digest(v_token, 'sha256'), 'hex');

  IF to_regclass('public.game_saves') IS NOT NULL THEN
    SELECT coalesce(verified_score, 0) INTO v_saved_base
    FROM public.game_saves
    WHERE user_id = v_uid
      AND game_id = p_game_id
      AND updated_at > now() - interval '30 days';
    v_saved_base := coalesce(v_saved_base, 0);
  END IF;

  SELECT score_unit INTO v_score_unit FROM public.games_meta WHERE game_id = p_game_id;
  IF v_score_unit IN ('vict', 'codes') THEN
    SELECT coalesce(best_score, 0) INTO v_existing_cumul
    FROM public.scores
    WHERE user_id = v_uid AND game_id = p_game_id;
    v_saved_base := GREATEST(v_saved_base, coalesce(v_existing_cumul, 0));
  END IF;

  INSERT INTO public.game_sessions (user_id, game_id, started_at, expires_at, token_hash, base_score, last_score)
  VALUES (v_uid, p_game_id, now(), now() + interval '4 hours', v_hash, v_saved_base, v_saved_base)
  RETURNING id INTO v_sid;

  RETURN jsonb_build_object(
    'session_id', v_sid,
    'session_token', v_token,
    'started_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.start_signed_game_session(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_signed_game_session(text) TO authenticated;

-- 5. Classement Mondial V2 (incluant VOID.EXE)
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
    SELECT p.id, p.username, p.avatar_url, p.country_code, p.bio, p.created_at
    FROM public.profiles p
    WHERE public.is_arcada_admin()
       OR NOT public.is_ban_active(p.ban_type, p.ban_until)
       OR (p.ban_type = 'shadow' AND p.id = auth.uid())
  ),
  valid_scores AS (
    SELECT
      s.user_id,
      s.game_id,
      s.best_score,
      GREATEST(1, coalesce(s.plays_count, s.submissions_count, 1)) AS plays_cnt,
      s.updated_at,
      (gm.sort_order = 'asc') AS is_asc
    FROM public.scores s
    JOIN visible_profiles vp ON vp.id = s.user_id
    JOIN public.games_meta gm ON gm.game_id = s.game_id
    WHERE gm.is_ranked = true
      AND s.game_id <> 'rc-racing'
      AND s.best_score > 0
  ),
  game_stats AS (
    SELECT
      game_id,
      is_asc,
      count(*)::int AS players_count,
      CASE WHEN bool_or(is_asc) THEN min(best_score) ELSE max(best_score) END AS wr_score
    FROM valid_scores
    GROUP BY game_id, is_asc
  ),
  scored_games AS (
    SELECT
      vs.user_id,
      vs.game_id,
      vs.plays_cnt,
      vs.updated_at,
      ROW_NUMBER() OVER (
        PARTITION BY vs.game_id
        ORDER BY
          CASE WHEN vs.is_asc THEN vs.best_score ELSE -vs.best_score END ASC,
          vs.updated_at ASC
      ) AS game_pos,
      gs.players_count,
      ROUND(
        (
          (
            POWER(
              LEAST(
                1.0,
                GREATEST(
                  0.0,
                  CASE
                    WHEN vs.is_asc THEN gs.wr_score::numeric / NULLIF(vs.best_score::numeric, 0)
                    ELSE vs.best_score::numeric / NULLIF(gs.wr_score::numeric, 0)
                  END
                )
              ),
              2
            ) * 60000.0
          )
          + public.get_game_rank_points_v2(vs.game_id, vs.best_score)::numeric
        )
        * LEAST(1.0, gs.players_count::numeric / 5.0)
      )::bigint AS game_points
    FROM valid_scores vs
    JOIN game_stats gs ON gs.game_id = vs.game_id
  ),
  weighted_games AS (
    SELECT
      sg.*,
      ROW_NUMBER() OVER (
        PARTITION BY sg.user_id
        ORDER BY sg.game_points DESC, sg.game_pos ASC, sg.game_id ASC
      ) AS weight_idx
    FROM scored_games sg
  ),
  player_totals AS (
    SELECT
      vp.id AS user_id,
      vp.username,
      vp.avatar_url,
      vp.country_code,
      vp.bio,
      vp.created_at,
      coalesce(ROUND(SUM(wg.game_points::numeric * POWER(0.85, wg.weight_idx - 1)))::bigint, 0) AS global_score,
      coalesce(COUNT(wg.game_id)::int, 0) AS games_played,
      coalesce(COUNT(*) FILTER (WHERE wg.game_pos = 1 AND wg.players_count >= 2)::int, 0) AS first_places,
      coalesce(SUM(wg.plays_cnt)::int, 0) AS total_plays,
      MAX(wg.updated_at) AS last_record_date
    FROM visible_profiles vp
    LEFT JOIN weighted_games wg ON wg.user_id = vp.id
    GROUP BY vp.id, vp.username, vp.avatar_url, vp.country_code, vp.bio, vp.created_at
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY pt.global_score DESC, pt.first_places DESC, pt.created_at ASC
    ) AS rank,
    pt.user_id,
    pt.username,
    pt.avatar_url,
    pt.country_code,
    pt.bio,
    pt.created_at,
    pt.global_score,
    CASE
      WHEN pt.games_played <= 0 OR pt.global_score < 5000 THEN 'unranked'
      WHEN pt.global_score >= 600000 AND pt.first_places >= 10 THEN 'arcadien'
      WHEN pt.global_score >= 520000 THEN 'apex'
      WHEN pt.global_score >= 420000 THEN 'champion'
      WHEN pt.global_score >= 300000 THEN 'emeraude'
      WHEN pt.global_score >= 200000 THEN 'diamant'
      WHEN pt.global_score >= 120000 THEN 'or'
      WHEN pt.global_score >= 50000  THEN 'argent'
      ELSE 'bronze'
    END AS global_tier,
    pt.games_played,
    pt.first_places,
    pt.total_plays,
    pt.last_record_date
  FROM player_totals pt
  ORDER BY pt.global_score DESC, pt.first_places DESC, pt.created_at ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500);
$$;

REVOKE ALL ON FUNCTION public.get_global_leaderboard_v2(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard_v2(int) TO anon, authenticated;

-- 6. Table & RPC pour les jeux favoris synchronisés
CREATE TABLE IF NOT EXISTS public.user_favorites (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id),
  CONSTRAINT user_favorites_game_id_chk CHECK (game_id ~ '^[a-z0-9-]{2,40}$')
);

ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_favorites FROM anon, authenticated;
GRANT SELECT ON public.user_favorites TO authenticated;

DROP POLICY IF EXISTS user_favorites_select_own ON public.user_favorites;
CREATE POLICY user_favorites_select_own ON public.user_favorites
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_my_favorites()
RETURNS TABLE (game_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.game_id
  FROM public.user_favorites f
  WHERE auth.uid() IS NOT NULL AND f.user_id = auth.uid()
  ORDER BY f.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION public.toggle_favorite_game(p_game_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_gid text := lower(trim(coalesce(p_game_id, '')));
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth_required');
  END IF;
  IF v_gid !~ '^[a-z0-9-]{2,40}$' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_game');
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_favorites WHERE user_id = v_uid AND game_id = v_gid) THEN
    DELETE FROM public.user_favorites WHERE user_id = v_uid AND game_id = v_gid;
    RETURN jsonb_build_object('ok', true, 'favorited', false, 'game_id', v_gid);
  END IF;

  INSERT INTO public.user_favorites (user_id, game_id) VALUES (v_uid, v_gid);
  RETURN jsonb_build_object('ok', true, 'favorited', true, 'game_id', v_gid);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_favorites() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_favorite_game(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_favorites() TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_favorite_game(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
