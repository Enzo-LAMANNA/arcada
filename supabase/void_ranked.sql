-- ============================================================================
-- ARCADA — ACTIVATION DES RANGS & DU CLASSEMENT POUR VOID.EXE (horror-terminal)
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % IDEMPOTENT & ZERO-TRUST (SECURITY DEFINER + RLS STRICT)
-- ============================================================================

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

-- 2. Ajoute les 8 paliers de rangs pour VOID.EXE (Arcadien = 25/25 tous les codes trouvés)
INSERT INTO public.game_rank_thresholds
  (game_id, is_asc, t_bronze, t_argent, t_or, t_diamant, t_emeraude, t_champion, t_apex, t_arcadien)
VALUES
  ('horror-terminal', false, 1, 3, 6, 10, 14, 18, 22, 25)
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

-- 3. Amorce la session signée depuis le meilleur score existant pour les jeux cumulatifs (vict + codes)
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

-- 4. Inclut VOID.EXE (horror-terminal) dans le Classement Mondial V2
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
