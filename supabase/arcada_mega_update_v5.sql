-- ============================================================================
-- ARCADA — MEGA MISE À JOUR V5 (100 % IDEMPOTENTE & PROTECTION TOTALE DES DONNÉES)
--   • ZÉRO suppression / réinitialisation des comptes, scores, global_score,
--     cumulative_points ou arcoins existants.
--   • Réactivation de turbo-dash + ajout des scores BBT (10 001) & LARPMANNA (27 500).
--   • Nouveau Rang Mondial Ultime X à 5 000 000 PTS (Noir Néon).
--   • Barème complet Arcoins (Solo & 1v1 + primes uniques Nouveau Record).
--   • Boutique & Casier complets (199 articles dont skins Homme/Femme offerts).
--   • Quêtes Horaires (toutes les 1 h : 2 courtes + 1 longue aléatoires / joueur).
--   • Succès permanents récompensés en Arcoins + Temps de jeu cumulé.
--   • Suggestions illimitées (zéro cooldown, zéro quota journalier).
--   • Suite Admin complète strictement réservée à INTAKK_II (scores, étiquettes,
--     pop-up ciblé unique à la connexion, cadeaux boutique, bloc-notes privé).
-- À exécuter intégralement dans Supabase > SQL Editor > New Query > Run.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. COLONNES SUPPLÉMENTAIRES SUR public.profiles + PROTECTION STRICTE
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS arcoins bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hub_visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS avatar_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS global_score bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cumulative_points bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS playtime_seconds bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS admin_custom_tag text NULL,
  ADD COLUMN IF NOT EXISTS admin_custom_tag_color text NULL,
  ADD COLUMN IF NOT EXISTS equipped_cosmetics jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_playtime_nonneg_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_playtime_nonneg_chk CHECK (playtime_seconds >= 0);

REVOKE SELECT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT SELECT (
  id, username, avatar_url, bio, country_code, arcoins, hub_visible,
  avatar_config, global_score, cumulative_points, playtime_seconds,
  admin_custom_tag, admin_custom_tag_color, equipped_cosmetics,
  created_at, updated_at
) ON public.profiles TO anon, authenticated;
GRANT UPDATE (avatar_url, bio, country_code, hub_visible)
  ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.is_arcada_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND lower(trim(username)) = 'intakk_ii'
  );
$$;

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

    IF NEW.playtime_seconds IS DISTINCT FROM OLD.playtime_seconds THEN
      RAISE EXCEPTION 'Modification directe du temps de jeu interdite';
    END IF;

    IF NEW.admin_custom_tag IS DISTINCT FROM OLD.admin_custom_tag
       OR NEW.admin_custom_tag_color IS DISTINCT FROM OLD.admin_custom_tag_color THEN
      RAISE EXCEPTION 'Modification directe de l''étiquette admin interdite';
    END IF;

    IF NEW.equipped_cosmetics IS DISTINCT FROM OLD.equipped_cosmetics THEN
      RAISE EXCEPTION 'Modification directe du casier interdite';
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

-- ----------------------------------------------------------------------------
-- 2. RÉACTIVATION DE turbo-dash + NOUVEAUX SEUILS DE RANGS + SCORES BBT & LARPMANNA
--    (ZÉRO suppression ou altération des autres scores existants)
-- ----------------------------------------------------------------------------
INSERT INTO public.games_meta (
  game_id, sort_order, score_unit, is_ranked,
  min_plausible_score, max_plausible_score, min_duration_sec,
  max_rate_per_sec, max_step_jump, burst_allowance
)
VALUES (
  'turbo-dash', 'desc', 'pts', true,
  1, 500000, 3,
  800, 2500, 1500
)
ON CONFLICT (game_id) DO UPDATE SET
  is_ranked           = true,
  sort_order          = 'desc',
  score_unit          = 'pts',
  min_plausible_score = LEAST(public.games_meta.min_plausible_score, 1),
  max_plausible_score = GREATEST(public.games_meta.max_plausible_score, 500000),
  max_rate_per_sec    = GREATEST(public.games_meta.max_rate_per_sec, 800),
  max_step_jump       = GREATEST(public.games_meta.max_step_jump, 2500),
  burst_allowance     = GREATEST(public.games_meta.burst_allowance, 1500);

CREATE OR REPLACE FUNCTION public.is_rework_excluded_game(p_game_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(trim(coalesce(p_game_id, ''))) IN ('dungeon-rpg', 'dungeon-quest', 'rc-racing');
$$;

INSERT INTO public.game_rank_thresholds
  (game_id, is_asc, t_bronze, t_argent, t_or, t_diamant, t_emeraude, t_champion, t_apex, t_arcadien)
VALUES
  ('pacman',            false, 1000, 2500, 4500, 7500,  10500, 14000, 17500, 21000),
  ('qbert',             false, 600,  1600, 3200, 5800,  9500,  14500, 21500, 30000),
  ('ring-rush',         false, 800,  2000, 4000, 7000,  11500, 17500, 25500, 35000),
  ('steel-commando',    false, 800,  2000, 4200, 7800,  12500, 19500, 28500, 40000),
  ('no-more',           false, 750,  1800, 3800, 7200,  12000, 18500, 27000, 38000),
  ('turbo-dash',        false, 1500, 3500, 6500, 10000, 15000, 21000, 27000, 35000),
  ('2048',              false, 1000, 2500, 5000, 8500,  12500, 16500, 20500, 25000),
  ('chess',             false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('chess-easy',        false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('chess-medium',      false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('chess-hard',        false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('checkers',          false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('checkers-easy',     false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('checkers-medium',   false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('checkers-hard',     false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('pong',              false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('pong-easy',         false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('pong-medium',       false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('pong-hard',         false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('air-hockey',        false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('air-hockey-easy',   false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('air-hockey-medium', false, 1,    3,    6,    10,    15,    22,    35,    50),
  ('air-hockey-hard',   false, 1,    3,    6,    10,    15,    22,    35,    50)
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

-- Ajout idempotent des scores turbo-dash pour BBT (10 001) et LARPMANNA (27 500)
-- Recherche insensible à la casse (LOWER(username)), sans jamais baisser un score existant.
DO $$
DECLARE
  v_bbt_id uuid;
  v_larp_id uuid;
BEGIN
  SELECT id INTO v_bbt_id  FROM public.profiles WHERE lower(trim(username)) = 'bbt' LIMIT 1;
  SELECT id INTO v_larp_id FROM public.profiles WHERE lower(trim(username)) = 'larpmanna' LIMIT 1;

  IF v_bbt_id IS NOT NULL THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
    VALUES (v_bbt_id, 'turbo-dash', 10001, 1, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = GREATEST(public.scores.best_score, 10001),
      updated_at = now();
  END IF;

  IF v_larp_id IS NOT NULL THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
    VALUES (v_larp_id, 'turbo-dash', 27500, 1, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = GREATEST(public.scores.best_score, 27500),
      updated_at = now();
  END IF;

  -- Recalcule proprement global_score sans JAMAIS faire baisser le score existant d'un joueur
  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles p
  SET global_score = GREATEST(
    coalesce(p.global_score, 0),
    public.compute_user_record_capital(p.id) + coalesce(p.cumulative_points, 0)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. ÉCONOMIE ARCOINS (SOLO & 1V1 + PRIMES UNIQUES DE NOUVEAU RECORD / PALIER)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_game_tier_bonuses (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  tier_id text NOT NULL,
  bonus_ac int NOT NULL CHECK (bonus_ac >= 0),
  awarded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id, tier_id)
);

ALTER TABLE public.user_game_tier_bonuses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_game_tier_bonuses FROM anon, authenticated;
GRANT SELECT ON public.user_game_tier_bonuses TO authenticated;

DROP POLICY IF EXISTS user_game_tier_bonuses_select_own ON public.user_game_tier_bonuses;
CREATE POLICY user_game_tier_bonuses_select_own ON public.user_game_tier_bonuses
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_solo_arcoins_for_tier(p_tier_id text)
RETURNS TABLE (per_game_ac int, record_bonus_ac int)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    CASE lower(trim(coalesce(p_tier_id, '')))
      WHEN 'arcadien' THEN 600
      WHEN 'apex'     THEN 500
      WHEN 'champion' THEN 400
      WHEN 'emeraude' THEN 300
      WHEN 'diamant'  THEN 225
      WHEN 'or'       THEN 150
      WHEN 'argent'   THEN 100
      WHEN 'bronze'   THEN 50
      ELSE 0
    END AS per_game_ac,
    CASE lower(trim(coalesce(p_tier_id, '')))
      WHEN 'arcadien' THEN 4000
      WHEN 'apex'     THEN 2500
      WHEN 'champion' THEN 1800
      WHEN 'emeraude' THEN 1200
      WHEN 'diamant'  THEN 800
      WHEN 'or'       THEN 500
      WHEN 'argent'   THEN 300
      WHEN 'bronze'   THEN 150
      ELSE 0
    END AS record_bonus_ac;
$$;

-- Supprime proprement les anciennes surcharges de submit_score pour éviter toute ambiguïté PostgREST (PGRST203)
DROP FUNCTION IF EXISTS public.submit_score(text, bigint);
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid);
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid, text, boolean);
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid, text, boolean, jsonb);

-- Mise à jour submit_score : conserve toute la sécurité anti-triche + crédite les Arcoins Solo & prime unique Nouveau Record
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

  v_inputs int := 0;
  v_holds int := 0;
  v_zero_holds int := 0;
  v_avg_hold numeric := NULL;
  v_interval_std numeric := NULL;
  v_synth_blocked int := 0;
  v_suspected_bot boolean := false;
  v_bot_reason text := NULL;

  v_initial_best bigint := 0;
  v_final_best bigint := 0;
  v_start_capital int := 0;
  v_end_capital int := 0;
  v_record_pts_added int := 0;
  v_record_tier_id text := 'unranked';
  v_record_tier_name text := '';
  v_global_awarded boolean := false;
  v_global_pts int := 0;
  v_global_tier_id text := 'unranked';
  v_global_tier_name text := '';
  v_ac_per_game int := 0;
  v_ac_record_bonus int := 0;
  v_new_cumulative bigint := 0;
  v_new_global_score bigint := 0;
  v_new_arcoins bigint := 0;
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
  v_new_arcoins := coalesce(v_prof.arcoins, 0);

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
  WHERE id = p_session_id AND user_id = v_uid AND game_id = p_game_id
  FOR UPDATE;

  IF NOT FOUND THEN RETURN jsonb_build_object('saved', false, 'reason', 'invalid_session'); END IF;
  IF v_session.consumed_at IS NOT NULL THEN RETURN jsonb_build_object('saved', false, 'reason', 'session_consumed'); END IF;
  IF v_session.expires_at <= now() THEN RETURN jsonb_build_object('saved', false, 'reason', 'session_expired'); END IF;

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
    SET telemetry_flags = left(v_bot_reason, 80), last_update_at = now()
    WHERE id = v_session.id;
    RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'checkpoint', true);
  END IF;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;
  v_has_existing := FOUND;
  v_initial_best := coalesce(v_session.initial_best_score, CASE WHEN v_has_existing THEN coalesce(v_existing.best_score, 0) ELSE 0 END);

  -- Moteur 2 + Arcoins Solo en fin de partie valide (>= 15 s)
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

      SELECT a.per_game_ac INTO v_ac_per_game
      FROM public.get_solo_arcoins_for_tier(v_global_tier_id) a;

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
          SET cumulative_points = coalesce(cumulative_points, 0) + v_global_pts,
              arcoins = coalesce(arcoins, 0) + coalesce(v_ac_per_game, 0)
          WHERE id = v_uid
          RETURNING cumulative_points, arcoins INTO v_new_cumulative, v_new_arcoins;
          v_global_awarded := true;
        ELSE
          v_ac_per_game := 0;
        END IF;
      ELSE
        v_ac_per_game := 0;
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
        UPDATE public.scores SET plays_count = coalesce(plays_count, 1) + 1
        WHERE user_id = v_uid AND game_id = p_game_id;
      END IF;

      v_final_best := v_existing.best_score;
      IF NOT public.is_1v1_ranked_game(p_game_id) THEN
        SELECT r.record_capital INTO v_start_capital FROM public.get_solo_tier_reward(p_game_id, v_initial_best) r;
        SELECT r.tier_id, r.record_capital, r.tier_name INTO v_record_tier_id, v_end_capital, v_record_tier_name FROM public.get_solo_tier_reward(p_game_id, v_final_best) r;
        v_record_pts_added := CASE WHEN coalesce(p_is_final, false) THEN GREATEST(0, coalesce(v_end_capital, 0) - coalesce(v_start_capital, 0)) ELSE 0 END;
      END IF;

      IF v_global_awarded OR v_record_pts_added > 0 THEN
        PERFORM set_config('arcada.admin_bypass', '1', true);
        UPDATE public.profiles
        SET global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0)
        WHERE id = v_uid
        RETURNING global_score, cumulative_points, arcoins INTO v_new_global_score, v_new_cumulative, v_new_arcoins;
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
        'arcoins_added', coalesce(v_ac_per_game, 0),
        'arcoins_record_bonus', 0,
        'arcoins', v_new_arcoins,
        'cumulative_points', v_new_cumulative,
        'global_score', v_new_global_score
      );
    END IF;

    IF v_existing.best_score > 0 AND v_existing.updated_at > now() - interval '1.2 seconds' AND NOT coalesce(p_is_final, false) THEN
      IF v_is_new_play THEN
        UPDATE public.scores SET plays_count = coalesce(plays_count, 1) + 1
        WHERE user_id = v_uid AND game_id = p_game_id;
      END IF;
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'reason', 'cooldown');
    END IF;
  END IF;

  DELETE FROM public.score_rate_log WHERE user_id = v_uid AND created_at < now() - interval '20 minutes';
  SELECT count(*)::int INTO v_recent_writes FROM public.score_rate_log WHERE user_id = v_uid AND created_at > now() - interval '10 minutes';

  IF v_recent_writes >= 250 THEN
    IF v_global_awarded THEN
      PERFORM set_config('arcada.admin_bypass', '1', true);
      UPDATE public.profiles
      SET global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0)
      WHERE id = v_uid
      RETURNING global_score, cumulative_points, arcoins INTO v_new_global_score, v_new_cumulative, v_new_arcoins;
    END IF;
    RETURN jsonb_build_object(
      'saved', false, 'reason', 'rate_limited',
      'global_awarded', v_global_awarded,
      'global_pts_added', CASE WHEN v_global_awarded THEN v_global_pts ELSE 0 END,
      'arcoins_added', coalesce(v_ac_per_game, 0),
      'arcoins', v_new_arcoins,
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
    SELECT r.tier_id, r.record_capital, r.tier_name INTO v_record_tier_id, v_end_capital, v_record_tier_name FROM public.get_solo_tier_reward(p_game_id, v_final_best) r;
    v_record_pts_added := GREATEST(0, coalesce(v_end_capital, 0) - coalesce(v_start_capital, 0));

    -- Prime unique Nouveau Record en Arcoins pour le rang atteint (1 seule fois par rang par jeu)
    IF v_record_tier_id IS NOT NULL AND v_record_tier_id <> 'unranked' THEN
      SELECT a.record_bonus_ac INTO v_ac_record_bonus FROM public.get_solo_arcoins_for_tier(v_record_tier_id) a;
      IF coalesce(v_ac_record_bonus, 0) > 0 THEN
        INSERT INTO public.user_game_tier_bonuses (user_id, game_id, tier_id, bonus_ac)
        VALUES (v_uid, p_game_id, v_record_tier_id, v_ac_record_bonus)
        ON CONFLICT (user_id, game_id, tier_id) DO NOTHING;
        IF NOT FOUND THEN
          v_ac_record_bonus := 0;
        END IF;
      END IF;
    END IF;
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0),
      arcoins = coalesce(arcoins, 0) + coalesce(v_ac_record_bonus, 0)
  WHERE id = v_uid
  RETURNING global_score, cumulative_points, arcoins INTO v_new_global_score, v_new_cumulative, v_new_arcoins;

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
    'arcoins_added', coalesce(v_ac_per_game, 0),
    'arcoins_record_bonus', coalesce(v_ac_record_bonus, 0),
    'arcoins', v_new_arcoins,
    'cumulative_points', v_new_cumulative,
    'global_score', v_new_global_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean, jsonb, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean, jsonb, int) TO authenticated;

-- Mise à jour award_1v1_match_points : crédite les Arcoins 1v1 (Victoire 200*mult / Égalité 100*mult / Défaite 0) + prime unique nouveau rang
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
  v_ac_added int := 0;
  v_ac_record_bonus int := 0;
  v_new_cumulative bigint := 0;
  v_new_global_score bigint := 0;
  v_new_arcoins bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth_required', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  IF v_base_game NOT IN ('chess', 'checkers', 'pong', 'air-hockey', 'snake') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_1v1_game', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  IF v_outcome NOT IN ('win', 'draw', 'loss') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_outcome', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  IF v_dur < 15 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_short', 'points_added', 0, 'arcoins_added', 0);
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_profile', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  v_new_cumulative := coalesce(v_prof.cumulative_points, 0);
  v_new_global_score := coalesce(v_prof.global_score, 0);
  v_new_arcoins := coalesce(v_prof.arcoins, 0);

  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN jsonb_build_object('ok', false, 'reason', CASE WHEN v_prof.ban_type = 'shadow' THEN 'shadow' ELSE 'banned' END, 'points_added', 0, 'arcoins_added', 0);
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
    WHERE s.user_id = v_uid AND public.normalize_1v1_game_id(s.game_id) = v_base_game AND s.best_score > 0;
    v_wins_before := GREATEST(coalesce(v_wins_before, 0), coalesce(v_local_wins, 0));
  END IF;

  SELECT r.tier_id, r.tier_name, r.record_capital, r.mult
    INTO v_tier_id, v_tier_name, v_cap_before, v_mult
  FROM public.get_1v1_rank_info(v_wins_before) r;

  IF v_outcome = 'loss' THEN
    UPDATE public.user_1v1_stats
    SET matches_played = matches_played + 1, losses = losses + 1, updated_at = now()
    WHERE user_id = v_uid AND game_id = v_base_game
    RETURNING matches_played INTO v_new_matches;

    RETURN jsonb_build_object(
      'ok', true, 'game_id', v_base_game, 'outcome', 'loss',
      'base_pts', 0, 'multiplier', v_mult, 'tier_id', v_tier_id, 'tier_name', v_tier_name, 'new_tier_name', v_tier_name,
      'points_added', 0, 'record_pts_added', 0, 'arcoins_added', 0, 'arcoins_record_bonus', 0, 'arcoins', v_new_arcoins,
      'wins', v_wins_before, 'matches_played', v_new_matches,
      'cumulative_points', v_new_cumulative, 'global_score', v_new_global_score
    );
  END IF;

  SELECT created_at INTO v_last_at
  FROM public.global_score_events
  WHERE user_id = v_uid AND mode IN ('1v1_local', '1v1_online')
  ORDER BY created_at DESC LIMIT 1;

  IF v_last_at IS NOT NULL AND (now() - v_last_at) < interval '14 seconds' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'cooldown', 'points_added', 0, 'arcoins_added', 0, 'global_score', v_new_global_score);
  END IF;

  v_event_key := CASE
    WHEN p_match_id IS NOT NULL AND length(trim(p_match_id)) >= 4 THEN 'm1v1_' || left(trim(p_match_id), 80)
    ELSE 'm1v1_' || v_base_game || '_' || floor(extract(epoch from now()) / 15)::bigint::text
  END;

  v_base_pts := CASE WHEN v_outcome = 'win' THEN 200 ELSE 100 END;
  v_total_pts := ROUND(v_base_pts::numeric * v_mult)::int;
  v_ac_added := v_total_pts; -- Victoire = 200 * mult (100 Bronze -> 400 Arcadien), Égalité = 100 * mult

  INSERT INTO public.global_score_events (
    user_id, game_id, mode, event_key, points_added, tier_name, duration_sec
  ) VALUES (
    v_uid, v_base_game, v_mode, v_event_key, v_total_pts, v_tier_name, v_dur
  )
  ON CONFLICT (user_id, event_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_awarded', 'points_added', 0, 'arcoins_added', 0, 'global_score', v_new_global_score);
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
    IF v_new_tier_id IS NOT NULL AND v_new_tier_id <> 'unranked' THEN
      SELECT a.record_bonus_ac INTO v_ac_record_bonus FROM public.get_solo_arcoins_for_tier(v_new_tier_id) a;
      IF coalesce(v_ac_record_bonus, 0) > 0 THEN
        INSERT INTO public.user_game_tier_bonuses (user_id, game_id, tier_id, bonus_ac)
        VALUES (v_uid, v_base_game, v_new_tier_id, v_ac_record_bonus)
        ON CONFLICT (user_id, game_id, tier_id) DO NOTHING;
        IF NOT FOUND THEN
          v_ac_record_bonus := 0;
        END IF;
      END IF;
    END IF;
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET cumulative_points = coalesce(cumulative_points, 0) + v_total_pts,
      global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0) + v_total_pts,
      arcoins = coalesce(arcoins, 0) + coalesce(v_ac_added, 0) + coalesce(v_ac_record_bonus, 0)
  WHERE id = v_uid
  RETURNING cumulative_points, global_score, arcoins INTO v_new_cumulative, v_new_global_score, v_new_arcoins;

  RETURN jsonb_build_object(
    'ok', true, 'game_id', v_base_game, 'outcome', v_outcome,
    'base_pts', v_base_pts, 'multiplier', v_mult,
    'tier_id', v_tier_id, 'tier_name', v_tier_name,
    'new_tier_id', v_new_tier_id, 'new_tier_name', v_new_tier_name,
    'points_added', v_total_pts, 'record_pts_added', v_record_pts_added,
    'arcoins_added', v_ac_added, 'arcoins_record_bonus', v_ac_record_bonus, 'arcoins', v_new_arcoins,
    'wins', v_wins_after, 'matches_played', v_new_matches,
    'cumulative_points', v_new_cumulative, 'global_score', v_new_global_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.award_1v1_match_points(text, text, int, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_1v1_match_points(text, text, int, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. BOUTIQUE & CASIER (199 ARTICLES + SKINS HOMME/FEMME OFFERTS DÈS CRÉATION)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_items (
  item_id text PRIMARY KEY,
  category text NOT NULL,
  game_id text NULL,
  name text NOT NULL,
  rarity text NOT NULL,
  price_ac int NOT NULL CHECK (price_ac >= 0),
  is_starter boolean NOT NULL DEFAULT false
);

ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_items FROM anon, authenticated;
GRANT SELECT ON public.shop_items TO anon, authenticated;

DROP POLICY IF EXISTS shop_items_select_all ON public.shop_items;
CREATE POLICY shop_items_select_all ON public.shop_items
  FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.shop_items (item_id, category, game_id, name, rarity, price_ac, is_starter)
VALUES
  ('village_starter_male', 'village', NULL, 'Explorateur (Homme)', 'starter', 0, true),
  ('village_starter_female', 'village', NULL, 'Exploratrice (Femme)', 'starter', 0, true),
  ('village_cyber_runner', 'village', NULL, 'Coureur Cybernétique', 'rare', 2200, false),
  ('village_neon_mage', 'village', NULL, 'Mage Stellaire', 'epique', 6500, false),
  ('village_obsidian_knight', 'village', NULL, 'Chevalier Noir Néon', 'legendaire', 18500, false),
  ('nc_cyan', 'name_color', NULL, 'Cyan Électrique', 'commun', 600, false),
  ('nc_emerald', 'name_color', NULL, 'Vert Matrix', 'commun', 750, false),
  ('nc_pink', 'name_color', NULL, 'Rose Synthwave', 'commun', 900, false),
  ('nc_gold', 'name_color', NULL, 'Or Solaire', 'rare', 2000, false),
  ('nc_ice', 'name_color', NULL, 'Glace Polaire', 'rare', 2600, false),
  ('nc_sunset', 'name_color', NULL, 'Crépuscule Néon', 'rare', 3200, false),
  ('nc_plasma', 'name_color', NULL, 'Plasma Cosmique', 'epique', 6000, false),
  ('nc_crimson', 'name_color', NULL, 'Flamme Rubis', 'epique', 8500, false),
  ('nc_aurora', 'name_color', NULL, 'Aurore Boréale', 'legendaire', 18000, false),
  ('nc_noir_neon', 'name_color', NULL, 'Éclipse Noir Néon', 'legendaire', 28000, false),
  ('av_astro', 'avatar', NULL, 'Cosmonaute 16-bit', 'commun', 650, false),
  ('av_cat_lofi', 'avatar', NULL, 'Chat Lo-Fi Casque', 'commun', 900, false),
  ('av_cyber_bot', 'avatar', NULL, 'Droïde Borne', 'rare', 1800, false),
  ('av_ninja', 'avatar', NULL, 'Ninja de Minuit', 'rare', 2500, false),
  ('av_knight', 'avatar', NULL, 'Paladin Pixel', 'rare', 3200, false),
  ('av_dragon', 'avatar', NULL, 'Dragon Néon', 'epique', 5800, false),
  ('av_fox', 'avatar', NULL, 'Kitsune Cyber', 'epique', 7500, false),
  ('av_phantom', 'avatar', NULL, 'Spectre Galactique', 'epique', 9500, false),
  ('av_emperor', 'avatar', NULL, 'Souverain Arcadien', 'legendaire', 19000, false),
  ('av_void_king', 'avatar', NULL, 'Entité Rang X', 'legendaire', 29000, false),
  ('tt_noctambule', 'title', NULL, 'NOCTAMBULE', 'commun', 500, false),
  ('tt_retro_fan', 'title', NULL, '16-BIT LOVER', 'commun', 750, false),
  ('tt_speedrunner', 'title', NULL, 'SPEEDRUNNER', 'rare', 1600, false),
  ('tt_pilote', 'title', NULL, 'PILOTE NÉON', 'rare', 2400, false),
  ('tt_chasseur', 'title', NULL, 'CHASSEUR DE WR', 'rare', 3400, false),
  ('tt_ombre', 'title', NULL, 'OMBRE CYBER', 'epique', 5500, false),
  ('tt_maitre_px', 'title', NULL, 'MAÎTRE PIXEL', 'epique', 8500, false),
  ('tt_legende', 'title', NULL, 'LÉGENDE ARCADA', 'legendaire', 16000, false),
  ('tt_roi_borne', 'title', NULL, 'ROI DE LA BORNE', 'legendaire', 25000, false),
  ('bn_skyline', 'banner', NULL, 'Skyline Minuit', 'commun', 800, false),
  ('bn_grid_cyan', 'banner', NULL, 'Grille Synthwave', 'rare', 1900, false),
  ('bn_sakura', 'banner', NULL, 'Nuit Sakura', 'rare', 2800, false),
  ('bn_matrix', 'banner', NULL, 'Flux Binaire', 'epique', 5400, false),
  ('bn_volcano', 'banner', NULL, 'Forge Magmatique', 'epique', 7800, false),
  ('bn_nebula', 'banner', NULL, 'Nébuleuse Arcadienne', 'legendaire', 16500, false),
  ('bn_obsidian_x', 'banner', NULL, 'Horizon Noir Néon', 'legendaire', 27000, false),
  ('th_cyber_pink', 'theme', NULL, 'Thème Cyber Magenta', 'rare', 2500, false),
  ('th_matrix', 'theme', NULL, 'Thème Terminal Vert', 'rare', 3200, false),
  ('th_arctic', 'theme', NULL, 'Thème Glace Astrale', 'epique', 6200, false),
  ('th_solar', 'theme', NULL, 'Thème Or Impérial', 'epique', 9000, false),
  ('th_crimson', 'theme', NULL, 'Thème Apex Cramoisi', 'legendaire', 17500, false),
  ('th_obsidian_x', 'theme', NULL, 'Thème Noir Néon X', 'legendaire', 29500, false),
  ('skin_rc-racing_gt_rouge', 'game_skin', 'rc-racing', 'Bolide Ferrari Pixel', 'commun', 850, false),
  ('skin_rc-racing_cyber_cyan', 'game_skin', 'rc-racing', 'F1 Cyber Néon', 'rare', 2400, false),
  ('skin_rc-racing_drift_gold', 'game_skin', 'rc-racing', 'Hypercar Or Solaire', 'epique', 7200, false),
  ('skin_rc-racing_phantom_x', 'game_skin', 'rc-racing', 'Prototype Noir Néon', 'legendaire', 22000, false),
  ('skin_space-invaders_cobalt_ship', 'game_skin', 'space-invaders', 'Canon Cobalt 16-bit', 'commun', 700, false),
  ('skin_space-invaders_crimson_def', 'game_skin', 'space-invaders', 'Défenseur Cramoisi', 'rare', 2200, false),
  ('skin_space-invaders_omega_canon', 'game_skin', 'space-invaders', 'Vaisseau Oméga Or', 'epique', 7400, false),
  ('skin_crossy-chicken_cyber_chick', 'game_skin', 'crossy-chicken', 'Poulet Cyber Casque', 'commun', 700, false),
  ('skin_crossy-chicken_gold_chick', 'game_skin', 'crossy-chicken', 'Poulet aux Œufs d''Or', 'rare', 2500, false),
  ('skin_crossy-chicken_ninja_chick', 'game_skin', 'crossy-chicken', 'Poulet Ninja Noir', 'epique', 6800, false),
  ('skin_asteroids_nova_ship', 'game_skin', 'asteroids', 'Navette Nova Rose', 'commun', 700, false),
  ('skin_asteroids_emerald_jet', 'game_skin', 'asteroids', 'Intercepteur Émeraude', 'rare', 2300, false),
  ('skin_asteroids_galaxy_x', 'game_skin', 'asteroids', 'Croiseur Galactique', 'epique', 7800, false),
  ('skin_piano-tiles_neon_cyan', 'game_skin', 'piano-tiles', 'Piano Tiles — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_piano-tiles_synth_pink', 'game_skin', 'piano-tiles', 'Piano Tiles — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_piano-tiles_prestige_or', 'game_skin', 'piano-tiles', 'Piano Tiles — Édition Or Royal', 'epique', 6500, false),
  ('skin_jetpack-joyride_neon_cyan', 'game_skin', 'jetpack-joyride', 'Jetpack Évasion — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_jetpack-joyride_synth_pink', 'game_skin', 'jetpack-joyride', 'Jetpack Évasion — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_jetpack-joyride_prestige_or', 'game_skin', 'jetpack-joyride', 'Jetpack Évasion — Édition Or Royal', 'epique', 6500, false),
  ('skin_joust_neon_cyan', 'game_skin', 'joust', 'Joust — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_joust_synth_pink', 'game_skin', 'joust', 'Joust — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_joust_prestige_or', 'game_skin', 'joust', 'Joust — Édition Or Royal', 'epique', 6500, false),
  ('skin_missile-command_neon_cyan', 'game_skin', 'missile-command', 'Missile Command — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_missile-command_synth_pink', 'game_skin', 'missile-command', 'Missile Command — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_missile-command_prestige_or', 'game_skin', 'missile-command', 'Missile Command — Édition Or Royal', 'epique', 6500, false),
  ('skin_tempest_neon_cyan', 'game_skin', 'tempest', 'Tempest — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_tempest_synth_pink', 'game_skin', 'tempest', 'Tempest — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_tempest_prestige_or', 'game_skin', 'tempest', 'Tempest — Édition Or Royal', 'epique', 6500, false),
  ('skin_tapper_neon_cyan', 'game_skin', 'tapper', 'Tapper — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_tapper_synth_pink', 'game_skin', 'tapper', 'Tapper — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_tapper_prestige_or', 'game_skin', 'tapper', 'Tapper — Édition Or Royal', 'epique', 6500, false),
  ('skin_pang_neon_cyan', 'game_skin', 'pang', 'Pang — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_pang_synth_pink', 'game_skin', 'pang', 'Pang — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_pang_prestige_or', 'game_skin', 'pang', 'Pang — Édition Or Royal', 'epique', 6500, false),
  ('skin_color-splash_neon_cyan', 'game_skin', 'color-splash', 'Color Splash — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_color-splash_synth_pink', 'game_skin', 'color-splash', 'Color Splash — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_color-splash_prestige_or', 'game_skin', 'color-splash', 'Color Splash — Édition Or Royal', 'epique', 6500, false),
  ('skin_critter-clash_neon_cyan', 'game_skin', 'critter-clash', 'Critter Clash — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_critter-clash_synth_pink', 'game_skin', 'critter-clash', 'Critter Clash — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_critter-clash_prestige_or', 'game_skin', 'critter-clash', 'Critter Clash — Édition Or Royal', 'epique', 6500, false),
  ('skin_steel-commando_spec_ops', 'game_skin', 'steel-commando', 'Armure Spec-Ops Cyan', 'commun', 800, false),
  ('skin_steel-commando_crimson_cmd', 'game_skin', 'steel-commando', 'Commando Écarlate', 'rare', 2600, false),
  ('skin_steel-commando_titan_gold', 'game_skin', 'steel-commando', 'Exosquelette Titan Or', 'epique', 8200, false),
  ('skin_jet-blitz_falcon_cyan', 'game_skin', 'jet-blitz', 'Chasseur Faucon Cyan', 'commun', 800, false),
  ('skin_jet-blitz_crimson_ace', 'game_skin', 'jet-blitz', 'As Écarlate', 'rare', 2500, false),
  ('skin_jet-blitz_stealth_v', 'game_skin', 'jet-blitz', 'Furtif Violet Plasma', 'epique', 7500, false),
  ('skin_jet-blitz_star_king', 'game_skin', 'jet-blitz', 'Vaisseau Solaire Or', 'legendaire', 24000, false),
  ('skin_last-slash_neon_cyan', 'game_skin', 'last-slash', 'Last Slash — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_last-slash_synth_pink', 'game_skin', 'last-slash', 'Last Slash — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_last-slash_prestige_or', 'game_skin', 'last-slash', 'Last Slash — Édition Or Royal', 'epique', 6500, false),
  ('skin_no-more_neon_det', 'game_skin', 'no-more', 'Détective Néon Cyan', 'commun', 750, false),
  ('skin_no-more_blood_noir', 'game_skin', 'no-more', 'Ombre Pourpre', 'rare', 2500, false),
  ('skin_no-more_ghost_x', 'game_skin', 'no-more', 'Chasseur Fantôme', 'epique', 7500, false),
  ('skin_douane-express_neon_cyan', 'game_skin', 'douane-express', 'Douane Express — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_douane-express_synth_pink', 'game_skin', 'douane-express', 'Douane Express — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_douane-express_prestige_or', 'game_skin', 'douane-express', 'Douane Express — Édition Or Royal', 'epique', 6500, false),
  ('skin_dig-dug_neon_cyan', 'game_skin', 'dig-dug', 'Dig Dug — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_dig-dug_synth_pink', 'game_skin', 'dig-dug', 'Dig Dug — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_dig-dug_prestige_or', 'game_skin', 'dig-dug', 'Dig Dug — Édition Or Royal', 'epique', 6500, false),
  ('skin_horror-terminal_neon_cyan', 'game_skin', 'horror-terminal', 'VOID.EXE — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_horror-terminal_synth_pink', 'game_skin', 'horror-terminal', 'VOID.EXE — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_horror-terminal_prestige_or', 'game_skin', 'horror-terminal', 'VOID.EXE — Édition Or Royal', 'epique', 6500, false),
  ('skin_pacman_neon_pac', 'game_skin', 'pacman', 'Pac Néon Cyan', 'commun', 700, false),
  ('skin_pacman_ruby_pac', 'game_skin', 'pacman', 'Pac Rubis Royal', 'rare', 2200, false),
  ('skin_pacman_prism_pac', 'game_skin', 'pacman', 'Pac Galactique', 'epique', 6900, false),
  ('skin_snake_cyber_viper', 'game_skin', 'snake', 'Vipère Cyber Cyan', 'commun', 650, false),
  ('skin_snake_magma_boa', 'game_skin', 'snake', 'Boa de Magma', 'rare', 2100, false),
  ('skin_snake_amethyst', 'game_skin', 'snake', 'Python Améthyste', 'epique', 6400, false),
  ('skin_snake_prism_cobra', 'game_skin', 'snake', 'Cobra Prismatique', 'legendaire', 21000, false),
  ('skin_qbert_neon_cyan', 'game_skin', 'qbert', 'Q*bert — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_qbert_synth_pink', 'game_skin', 'qbert', 'Q*bert — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_qbert_prestige_or', 'game_skin', 'qbert', 'Q*bert — Édition Or Royal', 'epique', 6500, false),
  ('skin_roboulon_copper_bot', 'game_skin', 'roboulon', 'RoBoulon Cuivre Rétro', 'commun', 650, false),
  ('skin_roboulon_plasma_bot', 'game_skin', 'roboulon', 'RoBoulon Plasma Violet', 'rare', 2200, false),
  ('skin_roboulon_chrome_bot', 'game_skin', 'roboulon', 'RoBoulon Titane Or', 'epique', 6600, false),
  ('skin_tetris_neon_cyan', 'game_skin', 'tetris', 'Tetris — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_tetris_synth_pink', 'game_skin', 'tetris', 'Tetris — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_tetris_prestige_or', 'game_skin', 'tetris', 'Tetris — Édition Or Royal', 'epique', 6500, false),
  ('skin_sudoku_neon_cyan', 'game_skin', 'sudoku', 'Sudoku — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_sudoku_synth_pink', 'game_skin', 'sudoku', 'Sudoku — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_sudoku_prestige_or', 'game_skin', 'sudoku', 'Sudoku — Édition Or Royal', 'epique', 6500, false),
  ('skin_hangman_neon_cyan', 'game_skin', 'hangman', 'Pendu — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_hangman_synth_pink', 'game_skin', 'hangman', 'Pendu — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_hangman_prestige_or', 'game_skin', 'hangman', 'Pendu — Édition Or Royal', 'epique', 6500, false),
  ('skin_chess_neon_cyan', 'game_skin', 'chess', 'Échecs — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_chess_synth_pink', 'game_skin', 'chess', 'Échecs — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_chess_prestige_or', 'game_skin', 'chess', 'Échecs — Édition Or Royal', 'epique', 6500, false),
  ('skin_checkers_neon_cyan', 'game_skin', 'checkers', 'Dames — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_checkers_synth_pink', 'game_skin', 'checkers', 'Dames — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_checkers_prestige_or', 'game_skin', 'checkers', 'Dames — Édition Or Royal', 'epique', 6500, false),
  ('skin_2048_neon_cyan', 'game_skin', '2048', '2048 — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_2048_synth_pink', 'game_skin', '2048', '2048 — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_2048_prestige_or', 'game_skin', '2048', '2048 — Édition Or Royal', 'epique', 6500, false),
  ('skin_burgertime_neon_cyan', 'game_skin', 'burgertime', 'BurgerTime — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_burgertime_synth_pink', 'game_skin', 'burgertime', 'BurgerTime — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_burgertime_prestige_or', 'game_skin', 'burgertime', 'BurgerTime — Édition Or Royal', 'epique', 6500, false),
  ('skin_bubble-bobble_neon_cyan', 'game_skin', 'bubble-bobble', 'Bubble Bobble — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_bubble-bobble_synth_pink', 'game_skin', 'bubble-bobble', 'Bubble Bobble — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_bubble-bobble_prestige_or', 'game_skin', 'bubble-bobble', 'Bubble Bobble — Édition Or Royal', 'epique', 6500, false),
  ('skin_snow-bros_neon_cyan', 'game_skin', 'snow-bros', 'Snow Bros — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_snow-bros_synth_pink', 'game_skin', 'snow-bros', 'Snow Bros — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_snow-bros_prestige_or', 'game_skin', 'snow-bros', 'Snow Bros — Édition Or Royal', 'epique', 6500, false),
  ('skin_magma-slam_neon_cyan', 'game_skin', 'magma-slam', 'Magma Slam — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_magma-slam_synth_pink', 'game_skin', 'magma-slam', 'Magma Slam — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_magma-slam_prestige_or', 'game_skin', 'magma-slam', 'Magma Slam — Édition Or Royal', 'epique', 6500, false),
  ('skin_astro-vac_neon_cyan', 'game_skin', 'astro-vac', 'Astro Vac — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_astro-vac_synth_pink', 'game_skin', 'astro-vac', 'Astro Vac — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_astro-vac_prestige_or', 'game_skin', 'astro-vac', 'Astro Vac — Édition Or Royal', 'epique', 6500, false),
  ('skin_flappy-bird_neon_cyan', 'game_skin', 'flappy-bird', 'Flappy Bird — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_flappy-bird_synth_pink', 'game_skin', 'flappy-bird', 'Flappy Bird — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_flappy-bird_prestige_or', 'game_skin', 'flappy-bird', 'Flappy Bird — Édition Or Royal', 'epique', 6500, false),
  ('skin_platformer_neon_cyan', 'game_skin', 'platformer', 'Pixel Jump — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_platformer_synth_pink', 'game_skin', 'platformer', 'Pixel Jump — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_platformer_prestige_or', 'game_skin', 'platformer', 'Pixel Jump — Édition Or Royal', 'epique', 6500, false),
  ('skin_dino-runner_cyber_rex', 'game_skin', 'dino-runner', 'Cyber T-Rex Cyan', 'commun', 750, false),
  ('skin_dino-runner_magma_rex', 'game_skin', 'dino-runner', 'T-Rex Volcanique', 'rare', 2400, false),
  ('skin_dino-runner_gold_rex', 'game_skin', 'dino-runner', 'T-Rex Doré Fossile', 'epique', 7600, false),
  ('skin_dino-runner_shadow_rex', 'game_skin', 'dino-runner', 'T-Rex Ombre Néon', 'legendaire', 18500, false),
  ('skin_pord-shift_prism_core', 'game_skin', 'pord-shift', 'Noyau Prisme Cyber', 'commun', 700, false),
  ('skin_pord-shift_quantum_suit', 'game_skin', 'pord-shift', 'Combinaison Quantique', 'rare', 2400, false),
  ('skin_pord-shift_zenith_x', 'game_skin', 'pord-shift', 'Armure Zénith Or', 'epique', 7200, false),
  ('skin_dungeon-rpg_neon_cyan', 'game_skin', 'dungeon-rpg', 'Dungeon Quest — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_dungeon-rpg_synth_pink', 'game_skin', 'dungeon-rpg', 'Dungeon Quest — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_dungeon-rpg_prestige_or', 'game_skin', 'dungeon-rpg', 'Dungeon Quest — Édition Or Royal', 'epique', 6500, false),
  ('skin_air-hockey_frost_disc', 'game_skin', 'air-hockey', 'Maillet Glace Cyan', 'commun', 700, false),
  ('skin_air-hockey_ruby_strike', 'game_skin', 'air-hockey', 'Maillet Rubis Feu', 'rare', 2300, false),
  ('skin_air-hockey_royal_neon', 'game_skin', 'air-hockey', 'Maillet Impérial Or', 'epique', 7000, false),
  ('skin_pong_laser_pink', 'game_skin', 'pong', 'Raquette Laser Rose', 'commun', 600, false),
  ('skin_pong_gold_bar', 'game_skin', 'pong', 'Raquette Lingot Or', 'rare', 1900, false),
  ('skin_pong_plasma_x', 'game_skin', 'pong', 'Raquette Plasma X', 'epique', 6200, false),
  ('skin_breakout_neon_bar', 'game_skin', 'breakout', 'Raquette Néon Émeraude', 'commun', 650, false),
  ('skin_breakout_cyber_blade', 'game_skin', 'breakout', 'Lame Cyber Magenta', 'rare', 2100, false),
  ('skin_breakout_obsidian_bar', 'game_skin', 'breakout', 'Propulseur Noir Néon', 'epique', 6800, false),
  ('skin_ring-rush_emerald_dash', 'game_skin', 'ring-rush', 'Coureur Émeraude', 'commun', 750, false),
  ('skin_ring-rush_shadow_volt', 'game_skin', 'ring-rush', 'Éclair Sombre Rubis', 'rare', 2400, false),
  ('skin_ring-rush_super_gold', 'game_skin', 'ring-rush', 'Mode Super Solaire', 'epique', 7900, false),
  ('skin_paperboy_neon_cyan', 'game_skin', 'paperboy', 'Paperboy — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_paperboy_synth_pink', 'game_skin', 'paperboy', 'Paperboy — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_paperboy_prestige_or', 'game_skin', 'paperboy', 'Paperboy — Édition Or Royal', 'epique', 6500, false),
  ('skin_turbo-dash_interceptor', 'game_skin', 'turbo-dash', 'Intercepteur Azur', 'commun', 750, false),
  ('skin_turbo-dash_nitro_pink', 'game_skin', 'turbo-dash', 'Coupé Nitro Magenta', 'rare', 2200, false),
  ('skin_turbo-dash_emerald_gt', 'game_skin', 'turbo-dash', 'Supercar Émeraude', 'epique', 6800, false),
  ('skin_turbo-dash_eclipse_x', 'game_skin', 'turbo-dash', 'Bolide Éclipse X', 'legendaire', 19500, false),
  ('skin_sketch-rush_neon_cyan', 'game_skin', 'sketch-rush', 'Sketch Rush (Online) — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_sketch-rush_synth_pink', 'game_skin', 'sketch-rush', 'Sketch Rush (Online) — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_sketch-rush_prestige_or', 'game_skin', 'sketch-rush', 'Sketch Rush (Online) — Édition Or Royal', 'epique', 6500, false),
  ('skin_cluck-dash_neon_cyan', 'game_skin', 'cluck-dash', 'Poulet Road (Online) — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_cluck-dash_synth_pink', 'game_skin', 'cluck-dash', 'Poulet Road (Online) — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_cluck-dash_prestige_or', 'game_skin', 'cluck-dash', 'Poulet Road (Online) — Édition Or Royal', 'epique', 6500, false),
  ('skin_crown-scramble_neon_cyan', 'game_skin', 'crown-scramble', 'Crown Scramble (Online) — Édition Cyber Cyan', 'commun', 700, false),
  ('skin_crown-scramble_synth_pink', 'game_skin', 'crown-scramble', 'Crown Scramble (Online) — Édition Synth Magenta', 'rare', 2100, false),
  ('skin_crown-scramble_prestige_or', 'game_skin', 'crown-scramble', 'Crown Scramble (Online) — Édition Or Royal', 'epique', 6500, false)
ON CONFLICT (item_id) DO UPDATE SET
  category   = EXCLUDED.category,
  game_id    = EXCLUDED.game_id,
  name       = EXCLUDED.name,
  rarity     = EXCLUDED.rarity,
  price_ac   = EXCLUDED.price_ac,
  is_starter = EXCLUDED.is_starter;

CREATE TABLE IF NOT EXISTS public.user_inventory (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.shop_items(item_id) ON DELETE CASCADE,
  acquired_via text NOT NULL DEFAULT 'shop',
  acquired_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_inventory FROM anon, authenticated;
GRANT SELECT ON public.user_inventory TO authenticated;

DROP POLICY IF EXISTS user_inventory_select_own ON public.user_inventory;
CREATE POLICY user_inventory_select_own ON public.user_inventory
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Offre gratuitement les skins de départ Homme & Femme à TOUS les comptes existants (sans toucher au reste)
INSERT INTO public.user_inventory (user_id, item_id, acquired_via)
SELECT p.id, s.item_id, 'starter'
FROM public.profiles p
CROSS JOIN (VALUES ('village_starter_male'), ('village_starter_female')) AS s(item_id)
ON CONFLICT (user_id, item_id) DO NOTHING;

-- Met à jour handle_new_user() pour offrir les skins Homme & Femme à chaque futur compte
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username text;
  v_country  text;
BEGIN
  v_username := trim(coalesce(NEW.raw_user_meta_data->>'username', ''));
  v_country  := upper(trim(coalesce(NEW.raw_user_meta_data->>'country_code', 'FR')));

  IF v_username !~ '^[a-zA-Z0-9_-]{3,20}$' THEN
    RAISE EXCEPTION 'Pseudo invalide (3 à 20 caractères alphanumériques, _ ou -)';
  END IF;
  IF v_country !~ '^[A-Z]{2}$' THEN
    v_country := 'FR';
  END IF;

  INSERT INTO public.profiles (id, username, country_code)
  VALUES (NEW.id, v_username, v_country);

  INSERT INTO public.user_inventory (user_id, item_id, acquired_via)
  VALUES
    (NEW.id, 'village_starter_male', 'starter'),
    (NEW.id, 'village_starter_female', 'starter')
  ON CONFLICT (user_id, item_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Avatar config Village : autorise aussi 'gender' ('male' | 'female')
CREATE OR REPLACE FUNCTION public.update_my_avatar_config(p_config jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentification requise'; END IF;
  IF p_config IS NULL OR jsonb_typeof(p_config) <> 'object' THEN
    RAISE EXCEPTION 'Configuration avatar invalide';
  END IF;

  v_clean := jsonb_build_object(
    'gender',      CASE WHEN lower(coalesce(p_config->>'gender', 'male')) = 'female' THEN 'female' ELSE 'male' END,
    'skin',        LEAST(GREATEST(COALESCE((p_config->>'skin')::int, 0), 0), 5),
    'hairStyle',   LEAST(GREATEST(COALESCE((p_config->>'hairStyle')::int, 0), 0), 5),
    'hairColor',   LEAST(GREATEST(COALESCE((p_config->>'hairColor')::int, 0), 0), 7),
    'outfit',      LEAST(GREATEST(COALESCE((p_config->>'outfit')::int, 0), 0), 5),
    'outfitColor', LEAST(GREATEST(COALESCE((p_config->>'outfitColor')::int, 0), 0), 7),
    'accessory',   LEAST(GREATEST(COALESCE((p_config->>'accessory')::int, 0), 0), 5)
  );

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles SET avatar_config = v_clean WHERE id = v_uid;
  RETURN v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_inventory_and_equipped()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_items text[];
  v_eq jsonb;
  v_ac bigint;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('owned', '[]'::jsonb, 'equipped', '{}'::jsonb, 'arcoins', 0); END IF;

  INSERT INTO public.user_inventory (user_id, item_id, acquired_via)
  VALUES (v_uid, 'village_starter_male', 'starter'), (v_uid, 'village_starter_female', 'starter')
  ON CONFLICT (user_id, item_id) DO NOTHING;

  SELECT coalesce(array_agg(item_id), ARRAY[]::text[]) INTO v_items
  FROM public.user_inventory WHERE user_id = v_uid;

  SELECT coalesce(equipped_cosmetics, '{}'::jsonb), coalesce(arcoins, 0)
    INTO v_eq, v_ac
  FROM public.profiles WHERE id = v_uid;

  RETURN jsonb_build_object(
    'owned', to_jsonb(coalesce(v_items, ARRAY[]::text[])),
    'equipped', coalesce(v_eq, '{}'::jsonb),
    'arcoins', coalesce(v_ac, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.purchase_shop_item(p_item_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_item public.shop_items%ROWTYPE;
  v_ac bigint;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.'); END IF;

  SELECT * INTO v_item FROM public.shop_items WHERE item_id = trim(coalesce(p_item_id, ''));
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Article introuvable dans la Boutique.');
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_inventory WHERE user_id = v_uid AND item_id = v_item.item_id) THEN
    SELECT coalesce(arcoins, 0) INTO v_ac FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('ok', true, 'already_owned', true, 'item_id', v_item.item_id, 'arcoins', v_ac);
  END IF;

  SELECT coalesce(arcoins, 0) INTO v_ac FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_ac < v_item.price_ac THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Solde insuffisant (' || v_ac::text || ' / ' || v_item.price_ac::text || ' AC).');
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET arcoins = arcoins - v_item.price_ac
  WHERE id = v_uid
  RETURNING arcoins INTO v_ac;

  INSERT INTO public.user_inventory (user_id, item_id, acquired_via)
  VALUES (v_uid, v_item.item_id, 'shop')
  ON CONFLICT (user_id, item_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'item_id', v_item.item_id, 'arcoins', v_ac);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_equipped_cosmetics(p_equipped jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean jsonb := '{}'::jsonb;
  v_games jsonb := '{}'::jsonb;
  v_key text;
  v_val text;
  v_gkey text;
  v_gval text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  IF p_equipped IS NULL OR jsonb_typeof(p_equipped) <> 'object' THEN
    RAISE EXCEPTION 'Payload casier invalide';
  END IF;

  FOREACH v_key IN ARRAY ARRAY['village', 'name_color', 'avatar', 'title', 'banner', 'theme'] LOOP
    v_val := nullif(trim(coalesce(p_equipped->>v_key, '')), '');
    IF v_val IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.user_inventory ui
      JOIN public.shop_items si ON si.item_id = ui.item_id
      WHERE ui.user_id = v_uid AND ui.item_id = v_val AND si.category = v_key
    ) THEN
      v_clean := jsonb_set(v_clean, ARRAY[v_key], to_jsonb(v_val));
    END IF;
  END LOOP;

  IF p_equipped ? 'game_skins' AND jsonb_typeof(p_equipped->'game_skins') = 'object' THEN
    FOR v_gkey, v_gval IN SELECT key, value FROM jsonb_each_text(p_equipped->'game_skins') LOOP
      IF v_gval IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.user_inventory ui
        JOIN public.shop_items si ON si.item_id = ui.item_id
        WHERE ui.user_id = v_uid AND ui.item_id = v_gval AND si.category = 'game_skin' AND si.game_id = v_gkey
      ) THEN
        v_games := jsonb_set(v_games, ARRAY[v_gkey], to_jsonb(v_gval));
      END IF;
    END LOOP;
  END IF;
  v_clean := jsonb_set(v_clean, ARRAY['game_skins'], v_games);

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles SET equipped_cosmetics = v_clean WHERE id = v_uid;

  RETURN jsonb_build_object('ok', true, 'equipped', v_clean);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_inventory_and_equipped() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purchase_shop_item(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_equipped_cosmetics(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_my_avatar_config(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_inventory_and_equipped() TO authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_shop_item(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_equipped_cosmetics(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_my_avatar_config(jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. QUÊTES HORAIRES (TOUTES LES 1 H : 2 COURTES + 1 LONGUE ALÉATOIRES / JOUEUR)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_hourly_quests (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  hour_bucket bigint NOT NULL,
  slot int NOT NULL CHECK (slot BETWEEN 1 AND 3),
  quest_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('short', 'long')),
  event_type text NOT NULL,
  title text NOT NULL,
  target_game_id text NULL,
  target_value int NOT NULL CHECK (target_value >= 1),
  progress int NOT NULL DEFAULT 0 CHECK (progress >= 0),
  reward_ac int NOT NULL CHECK (reward_ac > 0),
  claimed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, hour_bucket, slot)
);

ALTER TABLE public.user_hourly_quests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_hourly_quests FROM anon, authenticated;
GRANT SELECT ON public.user_hourly_quests TO authenticated;

DROP POLICY IF EXISTS user_hourly_quests_select_own ON public.user_hourly_quests;
CREATE POLICY user_hourly_quests_select_own ON public.user_hourly_quests
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_my_hourly_quests()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_epoch bigint := floor(extract(epoch from now()))::bigint;
  v_bucket bigint := v_epoch / 3600;
  v_rem int := 3600 - (v_epoch % 3600)::int;
  v_cnt int := 0;
  v_seed1 bigint;
  v_seed2 bigint;
  v_seed3 bigint;
  v_short_pool jsonb := '[
    {"id":"sh_play_2","ev":"play","g":null,"t":2,"ac":300,"title":"Jouer 2 parties sur n''importe quel jeu"},
    {"id":"sh_snake_1","ev":"play","g":"snake","t":1,"ac":280,"title":"Jouer 1 partie de Snake"},
    {"id":"sh_pacman_1","ev":"play","g":"pacman","t":1,"ac":280,"title":"Jouer 1 partie de Pac-Man"},
    {"id":"sh_tetris_1","ev":"play","g":"tetris","t":1,"ac":300,"title":"Jouer 1 partie de Tetris"},
    {"id":"sh_dino_1","ev":"play","g":"dino-runner","t":1,"ac":260,"title":"Faire 1 course sur Dino Run"},
    {"id":"sh_rc_1","ev":"play","g":"rc-racing","t":1,"ac":320,"title":"Terminer 1 course sur RC Racing"},
    {"id":"sh_turbo_1","ev":"play","g":"turbo-dash","t":1,"ac":320,"title":"Rouler 1 partie sur Turbo Dash"},
    {"id":"sh_space_1","ev":"play","g":"space-invaders","t":1,"ac":280,"title":"Repousser une vague sur Space Invaders"},
    {"id":"sh_ring_1","ev":"play","g":"ring-rush","t":1,"ac":300,"title":"Courir 1 partie sur Ring Rush"},
    {"id":"sh_jet_1","ev":"play","g":"jet-blitz","t":1,"ac":300,"title":"Piloter 1 sortie sur Jet Blitz"},
    {"id":"sh_pendu_1","ev":"play","g":"hangman","t":1,"ac":260,"title":"Jouer 1 partie au Pendu"},
    {"id":"sh_score_1500","ev":"score","g":null,"t":1500,"ac":350,"title":"Atteindre 1 500 pts sur une partie"},
    {"id":"sh_win_1v1","ev":"win","g":null,"t":1,"ac":380,"title":"Gagner 1 manche en 1v1 (Pong, Échecs, Dames, Air Hockey)"},
    {"id":"sh_steel_1","ev":"play","g":"steel-commando","t":1,"ac":320,"title":"Lancer 1 mission Steel Commando"}
  ]'::jsonb;
  v_long_pool jsonb := '[
    {"id":"lg_play_5","ev":"play","g":null,"t":5,"ac":900,"title":"Jouer 5 parties complètes dans l''heure"},
    {"id":"lg_score_8000","ev":"score","g":null,"t":8000,"ac":1000,"title":"Dépasser 8 000 pts sur un jeu d''arcade"},
    {"id":"lg_score_15000","ev":"score","g":null,"t":15000,"ac":1200,"title":"Réaliser un score de 15 000+ pts"},
    {"id":"lg_win_3","ev":"win","g":null,"t":3,"ac":1100,"title":"Remporter 3 victoires en 1v1"},
    {"id":"lg_play_3_nomore","ev":"play","g":"no-more","t":3,"ac":950,"title":"Survie : jouer 3 parties de NO MORE"},
    {"id":"lg_play_3_turbo","ev":"play","g":"turbo-dash","t":3,"ac":950,"title":"Enchaîner 3 courses sur Turbo Dash"},
    {"id":"lg_play_3_snake","ev":"play","g":"snake","t":3,"ac":850,"title":"Faire 3 parties de Snake"},
    {"id":"lg_play_3_pord","ev":"play","g":"pord-shift","t":3,"ac":950,"title":"Explorer 3 runs sur Pord Shift"}
  ]'::jsonb;
  v_len_s int;
  v_len_l int;
  v_idx1 int;
  v_idx2 int;
  v_idx3 int;
  v_q jsonb;
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('hour_bucket', v_bucket, 'seconds_remaining', v_rem, 'quests', '[]'::jsonb);
  END IF;

  SELECT count(*)::int INTO v_cnt
  FROM public.user_hourly_quests
  WHERE user_id = v_uid AND hour_bucket = v_bucket;

  IF v_cnt < 3 THEN
    v_len_s := jsonb_array_length(v_short_pool);
    v_len_l := jsonb_array_length(v_long_pool);
    v_seed1 := abs(('x' || substr(md5(v_uid::text || ':' || v_bucket::text || ':s1'), 1, 8))::bit(32)::int);
    v_seed2 := abs(('x' || substr(md5(v_uid::text || ':' || v_bucket::text || ':s2'), 1, 8))::bit(32)::int);
    v_seed3 := abs(('x' || substr(md5(v_uid::text || ':' || v_bucket::text || ':l1'), 1, 8))::bit(32)::int);

    v_idx1 := (v_seed1 % v_len_s)::int;
    v_idx2 := (v_seed2 % v_len_s)::int;
    IF v_idx2 = v_idx1 THEN v_idx2 := (v_idx1 + 1) % v_len_s; END IF;
    v_idx3 := (v_seed3 % v_len_l)::int;

    v_q := v_short_pool->v_idx1;
    INSERT INTO public.user_hourly_quests (user_id, hour_bucket, slot, quest_id, kind, event_type, title, target_game_id, target_value, reward_ac)
    VALUES (v_uid, v_bucket, 1, v_q->>'id', 'short', v_q->>'ev', v_q->>'title', nullif(v_q->>'g', ''), (v_q->>'t')::int, (v_q->>'ac')::int)
    ON CONFLICT (user_id, hour_bucket, slot) DO NOTHING;

    v_q := v_short_pool->v_idx2;
    INSERT INTO public.user_hourly_quests (user_id, hour_bucket, slot, quest_id, kind, event_type, title, target_game_id, target_value, reward_ac)
    VALUES (v_uid, v_bucket, 2, v_q->>'id', 'short', v_q->>'ev', v_q->>'title', nullif(v_q->>'g', ''), (v_q->>'t')::int, (v_q->>'ac')::int)
    ON CONFLICT (user_id, hour_bucket, slot) DO NOTHING;

    v_q := v_long_pool->v_idx3;
    INSERT INTO public.user_hourly_quests (user_id, hour_bucket, slot, quest_id, kind, event_type, title, target_game_id, target_value, reward_ac)
    VALUES (v_uid, v_bucket, 3, v_q->>'id', 'long', v_q->>'ev', v_q->>'title', nullif(v_q->>'g', ''), (v_q->>'t')::int, (v_q->>'ac')::int)
    ON CONFLICT (user_id, hour_bucket, slot) DO NOTHING;
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(q.*) ORDER BY q.slot), '[]'::jsonb) INTO v_rows
  FROM public.user_hourly_quests q
  WHERE q.user_id = v_uid AND q.hour_bucket = v_bucket;

  RETURN jsonb_build_object(
    'hour_bucket', v_bucket,
    'seconds_remaining', v_rem,
    'quests', v_rows
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.report_quest_progress(
  p_event_type text,
  p_game_id text DEFAULT NULL,
  p_value int DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_bucket bigint := floor(extract(epoch from now()))::bigint / 3600;
  v_ev text := lower(trim(coalesce(p_event_type, 'play')));
  v_gid text := lower(trim(coalesce(p_game_id, '')));
  v_val int := GREATEST(0, coalesce(p_value, 0));
  v_updated int := 0;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false); END IF;
  PERFORM public.get_my_hourly_quests();

  -- Incrémente les quêtes de type 'play' ou 'win'
  UPDATE public.user_hourly_quests
  SET progress = LEAST(target_value, progress + 1), updated_at = now()
  WHERE user_id = v_uid
    AND hour_bucket = v_bucket
    AND NOT claimed
    AND event_type IN (v_ev, CASE WHEN v_ev = 'win' THEN 'play' ELSE v_ev END)
    AND (target_game_id IS NULL OR target_game_id = v_gid OR v_gid LIKE target_game_id || '-%');
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- Met à jour les quêtes de type 'score' si v_val > 0
  IF v_val > 0 THEN
    UPDATE public.user_hourly_quests
    SET progress = LEAST(target_value, GREATEST(progress, v_val)), updated_at = now()
    WHERE user_id = v_uid
      AND hour_bucket = v_bucket
      AND NOT claimed
      AND event_type = 'score'
      AND (target_game_id IS NULL OR target_game_id = v_gid OR v_gid LIKE target_game_id || '-%');
  END IF;

  RETURN jsonb_build_object('ok', true, 'updated', v_updated);
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_hourly_quest(p_slot int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_bucket bigint := floor(extract(epoch from now()))::bigint / 3600;
  v_q public.user_hourly_quests%ROWTYPE;
  v_ac bigint;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.'); END IF;

  SELECT * INTO v_q
  FROM public.user_hourly_quests
  WHERE user_id = v_uid AND hour_bucket = v_bucket AND slot = p_slot
  FOR UPDATE;

  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'Quête introuvable.'); END IF;
  IF v_q.claimed THEN RETURN jsonb_build_object('ok', false, 'error', 'Récompense déjà récupérée.'); END IF;
  IF v_q.progress < v_q.target_value THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Quête non terminée (' || v_q.progress::text || '/' || v_q.target_value::text || ').');
  END IF;

  UPDATE public.user_hourly_quests
  SET claimed = true, updated_at = now()
  WHERE user_id = v_uid AND hour_bucket = v_bucket AND slot = p_slot;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET arcoins = coalesce(arcoins, 0) + v_q.reward_ac
  WHERE id = v_uid
  RETURNING arcoins INTO v_ac;

  RETURN jsonb_build_object('ok', true, 'reward_ac', v_q.reward_ac, 'arcoins', v_ac);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_hourly_quests() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.report_quest_progress(text, text, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_hourly_quest(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_hourly_quests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_quest_progress(text, text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_hourly_quest(int) TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. SUCCÈS PERMANENTS (ARCOINS) & TEMPS DE JEU TOTAL
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_achievement_claims (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ach_id text NOT NULL,
  reward_ac int NOT NULL CHECK (reward_ac >= 0 AND reward_ac <= 5000),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ach_id)
);

ALTER TABLE public.user_achievement_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_achievement_claims FROM anon, authenticated;
GRANT SELECT ON public.user_achievement_claims TO authenticated;

DROP POLICY IF EXISTS user_ach_claims_select_own ON public.user_achievement_claims;
CREATE POLICY user_ach_claims_select_own ON public.user_achievement_claims
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.claim_achievement_reward(p_ach_id text, p_amount_ac int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_id text := left(trim(coalesce(p_ach_id, '')), 64);
  v_amt int := LEAST(3000, GREATEST(50, coalesce(p_amount_ac, 150)));
  v_ac bigint;
BEGIN
  IF v_uid IS NULL OR v_clean_id = '' THEN RETURN jsonb_build_object('ok', false); END IF;

  INSERT INTO public.user_achievement_claims (user_id, ach_id, reward_ac)
  VALUES (v_uid, v_clean_id, v_amt)
  ON CONFLICT (user_id, ach_id) DO NOTHING;

  IF NOT FOUND THEN
    SELECT coalesce(arcoins, 0) INTO v_ac FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('ok', true, 'already_claimed', true, 'arcoins', v_ac);
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET arcoins = coalesce(arcoins, 0) + v_amt
  WHERE id = v_uid
  RETURNING arcoins INTO v_ac;

  RETURN jsonb_build_object('ok', true, 'awarded', v_amt, 'arcoins', v_ac);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_claimed_achievements()
RETURNS TABLE (ach_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.ach_id FROM public.user_achievement_claims c WHERE c.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.record_playtime(p_delta_seconds int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_delta int := LEAST(300, GREATEST(0, coalesce(p_delta_seconds, 0)));
  v_total bigint;
BEGIN
  IF v_uid IS NULL OR v_delta < 10 THEN RETURN jsonb_build_object('ok', false); END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET playtime_seconds = coalesce(playtime_seconds, 0) + v_delta
  WHERE id = v_uid
  RETURNING playtime_seconds INTO v_total;

  RETURN jsonb_build_object('ok', true, 'playtime_seconds', coalesce(v_total, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.claim_achievement_reward(text, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_claimed_achievements() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_playtime(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_achievement_reward(text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_claimed_achievements() TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_playtime(int) TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. SUGGESTIONS ILLIMITÉES (ZÉRO COOLDOWN, ZÉRO QUOTA JOURNALIER)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_suggestion(p_title text, p_body text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_title  text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_body   text := btrim(regexp_replace(coalesce(p_body, ''), E'\r\n', E'\n', 'g'));
  v_ban    text;
  v_new_id bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise pour publier une suggestion.';
  END IF;

  SELECT coalesce(ban_type, 'none') INTO v_ban FROM public.profiles WHERE id = v_uid;
  IF v_ban IN ('permanent', 'temporary') THEN
    RAISE EXCEPTION 'Action impossible : ton compte est suspendu.';
  END IF;

  IF char_length(v_title) < 4 OR char_length(v_title) > 80 THEN
    RAISE EXCEPTION 'Le titre est obligatoire (entre 4 et 80 caractères).';
  END IF;
  IF char_length(v_body) < 15 OR char_length(v_body) > 500 THEN
    RAISE EXCEPTION 'L''explication est obligatoire (entre 15 et 500 caractères).';
  END IF;

  INSERT INTO public.suggestions (user_id, title, body)
  VALUES (v_uid, v_title, v_body)
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_suggestion_quota()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'authenticated', auth.uid() IS NOT NULL,
    'unlimited', true,
    'used_today', 0,
    'max_per_day', 999999,
    'cooldown_seconds', 0
  );
$$;

GRANT EXECUTE ON FUNCTION public.create_suggestion(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_suggestion_quota() TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. CLASSEMENT MONDIAL (NOUVEAU RANG X À 5 000 000) & FICHE JOUEUR PUBLIQUE
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_global_leaderboard_v2(int);
CREATE OR REPLACE FUNCTION public.get_global_leaderboard_v2(p_limit int DEFAULT 200)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  bio text,
  arcoins bigint,
  playtime_seconds bigint,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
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
      p.id, p.username, p.avatar_url, p.country_code, p.bio,
      coalesce(p.arcoins, 0)::bigint AS arcoins,
      coalesce(p.playtime_seconds, 0)::bigint AS playtime_seconds,
      p.admin_custom_tag,
      p.admin_custom_tag_color,
      coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
      p.created_at,
      coalesce(p.global_score, 0)::bigint AS stored_global_score,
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
    SELECT u.user_id, coalesce(SUM(u.matches_played)::int, 0) AS total_1v1_matches, MAX(u.updated_at) AS last_1v1_date
    FROM public.user_1v1_stats u
    GROUP BY u.user_id
  ),
  player_totals AS (
    SELECT
      vp.id AS user_id, vp.username, vp.avatar_url, vp.country_code, vp.bio,
      vp.arcoins, vp.playtime_seconds, vp.admin_custom_tag, vp.admin_custom_tag_color, vp.equipped_cosmetics,
      vp.created_at,
      GREATEST(
        vp.stored_global_score,
        (public.compute_user_record_capital(vp.id) + vp.cumulative_points)::bigint
      ) AS global_score,
      coalesce(sa.games_played, 0) AS games_played,
      0::int AS first_places,
      GREATEST(coalesce(sa.total_plays, 0), coalesce(m1.total_1v1_matches, 0)) AS total_plays,
      GREATEST(sa.last_record_date, m1.last_1v1_date) AS last_record_date
    FROM visible_profiles vp
    LEFT JOIN score_agg sa ON sa.user_id = vp.id
    LEFT JOIN m1v1_agg m1 ON m1.user_id = vp.id
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY pt.global_score DESC, pt.games_played DESC, pt.created_at ASC) AS rank,
    pt.user_id, pt.username, pt.avatar_url, pt.country_code, pt.bio,
    pt.arcoins, pt.playtime_seconds, pt.admin_custom_tag, pt.admin_custom_tag_color, pt.equipped_cosmetics,
    pt.created_at,
    pt.global_score,
    CASE
      WHEN pt.global_score <= 0       THEN 'unranked'
      WHEN pt.global_score >= 5000000 THEN 'x'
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
    pt.games_played, pt.first_places, pt.total_plays, pt.last_record_date
  FROM player_totals pt
  ORDER BY pt.global_score DESC, pt.games_played DESC, pt.created_at ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500);
$$;

CREATE OR REPLACE FUNCTION public.get_player_public_card(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH g AS (
    SELECT * FROM public.get_global_leaderboard_v2(1000) WHERE user_id = p_user_id
  ),
  sc AS (
    SELECT s.game_id, s.best_score, m.score_unit, m.sort_order, s.updated_at
    FROM public.scores s
    JOIN public.games_meta m ON m.game_id = s.game_id
    WHERE s.user_id = p_user_id AND m.is_ranked = true
    ORDER BY s.updated_at DESC
  )
  SELECT jsonb_build_object(
    'profile', (
      SELECT jsonb_build_object(
        'id', p.id,
        'username', p.username,
        'avatar_url', p.avatar_url,
        'bio', p.bio,
        'country_code', p.country_code,
        'arcoins', coalesce(p.arcoins, 0),
        'playtime_seconds', coalesce(p.playtime_seconds, 0),
        'admin_custom_tag', p.admin_custom_tag,
        'admin_custom_tag_color', p.admin_custom_tag_color,
        'equipped_cosmetics', coalesce(p.equipped_cosmetics, '{}'::jsonb),
        'created_at', p.created_at
      ) || CASE WHEN public.is_arcada_admin() THEN jsonb_build_object(
        'ban_type', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.ban_type ELSE 'none' END,
        'ban_until', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.ban_until ELSE NULL END,
        'ban_reason', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.ban_reason ELSE '' END,
        'banned_at', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.banned_at ELSE NULL END
      ) ELSE '{}'::jsonb END
      FROM public.profiles p WHERE p.id = p_user_id
    ),
    'global', (SELECT to_jsonb(g.*) FROM g),
    'scores', coalesce((SELECT jsonb_agg(to_jsonb(sc.*)) FROM sc), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_global_leaderboard_v2(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_public_card(uuid) TO anon, authenticated;

-- Mise à jour des classements par jeu, tchat, MP, suggestions & amis pour exposer
-- les cosmétiques boutique (couleurs pseudo, avatars, titres) + étiquettes admin
-- et supprimer toute place / 1er ex-aequo sur void.exe (horror-terminal).
DROP FUNCTION IF EXISTS public.get_game_leaderboard(text, int);
CREATE OR REPLACE FUNCTION public.get_game_leaderboard(p_game_id text, p_limit int DEFAULT 50)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  bio text,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
  best_score bigint,
  score_unit text,
  sort_order text,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH meta AS (
    SELECT gm.game_id, gm.sort_order, gm.score_unit
    FROM public.games_meta gm
    WHERE gm.game_id = p_game_id AND gm.is_ranked = true
  ),
  ordered AS (
    SELECT
      ROW_NUMBER() OVER (
        ORDER BY
          CASE WHEN m.sort_order = 'asc'  THEN s.best_score END ASC,
          CASE WHEN m.sort_order = 'desc' THEN s.best_score END DESC,
          s.updated_at ASC
      ) AS seq_rank,
      p.id AS user_id,
      p.username,
      p.avatar_url,
      p.country_code,
      p.bio,
      p.admin_custom_tag,
      p.admin_custom_tag_color,
      coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
      s.best_score,
      m.score_unit,
      m.sort_order,
      s.updated_at,
      m.game_id
    FROM public.scores s
    JOIN meta m ON m.game_id = s.game_id
    JOIN public.profiles p ON p.id = s.user_id
    WHERE s.best_score > 0
      AND (
        public.is_arcada_admin()
        OR NOT public.is_ban_active(p.ban_type, p.ban_until)
        OR (p.ban_type = 'shadow' AND p.id = auth.uid())
      )
  )
  SELECT
    CASE
      WHEN o.game_id = 'horror-terminal' THEN NULL::bigint
      ELSE o.seq_rank
    END AS rank,
    o.user_id, o.username, o.avatar_url, o.country_code, o.bio,
    o.admin_custom_tag, o.admin_custom_tag_color, o.equipped_cosmetics,
    o.best_score, o.score_unit, o.sort_order, o.updated_at
  FROM ordered o
  ORDER BY o.seq_rank ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100);
$$;

DROP FUNCTION IF EXISTS public.get_global_chat(int);
CREATE OR REPLACE FUNCTION public.get_global_chat(p_limit int DEFAULT 60)
RETURNS TABLE (
  id bigint,
  sender_id uuid,
  username text,
  avatar_url text,
  country_code text,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
  body text,
  mentioned_user_ids uuid[],
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH recent AS (
    SELECT
      m.id, m.sender_id, p.username, p.avatar_url, p.country_code,
      p.admin_custom_tag, p.admin_custom_tag_color,
      coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
      m.body, m.mentioned_user_ids, m.created_at
    FROM public.chat_messages m
    JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.channel = 'global'
      AND m.deleted_at IS NULL
      AND (
        public.is_arcada_admin()
        OR NOT public.is_ban_active(p.ban_type, p.ban_until)
        OR (p.ban_type = 'shadow' AND p.id = auth.uid())
      )
      AND (
        auth.uid() IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM public.chat_blocks b
          WHERE b.blocker_id = auth.uid() AND b.blocked_id = m.sender_id
        )
      )
    ORDER BY m.created_at DESC
    LIMIT LEAST(GREATEST(coalesce(p_limit, 60), 1), 100)
  )
  SELECT * FROM recent ORDER BY created_at ASC;
$$;

DROP FUNCTION IF EXISTS public.get_dm_conversations();
CREATE OR REPLACE FUNCTION public.get_dm_conversations()
RETURNS TABLE (
  other_user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
  last_body text,
  last_at timestamptz,
  last_sender_id uuid,
  unread_count int
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH my_dms AS (
    SELECT
      m.id,
      CASE WHEN m.sender_id = auth.uid() THEN m.recipient_id ELSE m.sender_id END AS partner_id,
      m.sender_id, m.body, m.is_read, m.created_at
    FROM public.chat_messages m
    WHERE auth.uid() IS NOT NULL
      AND m.channel = 'dm'
      AND m.deleted_at IS NULL
      AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid())
  ),
  latest AS (
    SELECT DISTINCT ON (partner_id)
      partner_id, body AS last_body, created_at AS last_at, sender_id AS last_sender_id
    FROM my_dms
    ORDER BY partner_id, created_at DESC
  ),
  unreads AS (
    SELECT partner_id, count(*)::int AS unread_count
    FROM my_dms
    WHERE sender_id <> auth.uid() AND is_read = false
    GROUP BY partner_id
  )
  SELECT
    p.id AS other_user_id, p.username, p.avatar_url, p.country_code,
    p.admin_custom_tag, p.admin_custom_tag_color,
    coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
    l.last_body, l.last_at, l.last_sender_id, coalesce(u.unread_count, 0) AS unread_count
  FROM latest l
  JOIN public.profiles p ON p.id = l.partner_id
  LEFT JOIN unreads u ON u.partner_id = l.partner_id
  ORDER BY l.last_at DESC;
$$;

DROP FUNCTION IF EXISTS public.get_dm_messages(uuid, int);
CREATE OR REPLACE FUNCTION public.get_dm_messages(p_other_user_id uuid, p_limit int DEFAULT 80)
RETURNS TABLE (
  id bigint,
  sender_id uuid,
  recipient_id uuid,
  username text,
  avatar_url text,
  country_code text,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
  body text,
  is_read boolean,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_other_user_id IS NULL THEN RETURN; END IF;

  UPDATE public.chat_messages cm
  SET is_read = true
  WHERE cm.channel = 'dm' AND cm.sender_id = p_other_user_id AND cm.recipient_id = v_uid AND cm.is_read = false;

  UPDATE public.notifications n
  SET is_read = true
  WHERE n.user_id = v_uid AND n.kind = 'dm' AND n.ref_user_id = p_other_user_id AND n.is_read = false;

  RETURN QUERY
  WITH recent AS (
    SELECT
      m.id, m.sender_id, m.recipient_id, p.username, p.avatar_url, p.country_code,
      p.admin_custom_tag, p.admin_custom_tag_color,
      coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
      m.body, m.is_read, m.created_at
    FROM public.chat_messages m
    JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.channel = 'dm'
      AND m.deleted_at IS NULL
      AND ((m.sender_id = v_uid AND m.recipient_id = p_other_user_id)
        OR (m.sender_id = p_other_user_id AND m.recipient_id = v_uid))
    ORDER BY m.created_at DESC
    LIMIT LEAST(GREATEST(coalesce(p_limit, 80), 1), 150)
  )
  SELECT r.id, r.sender_id, r.recipient_id, r.username, r.avatar_url, r.country_code,
         r.admin_custom_tag, r.admin_custom_tag_color, r.equipped_cosmetics,
         r.body, r.is_read, r.created_at
  FROM recent r
  ORDER BY r.created_at ASC;
END;
$$;

DROP FUNCTION IF EXISTS public.get_suggestions(int);
CREATE OR REPLACE FUNCTION public.get_suggestions(p_limit int DEFAULT 60)
RETURNS TABLE (
  id bigint,
  user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
  title text,
  body text,
  admin_reply text,
  admin_replied_at timestamptz,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id, s.user_id, p.username, p.avatar_url, p.country_code,
    p.admin_custom_tag, p.admin_custom_tag_color,
    coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
    s.title, s.body, s.admin_reply, s.admin_replied_at, s.created_at
  FROM public.suggestions s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE coalesce(p.ban_type, 'none') <> 'shadow'
  ORDER BY s.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 60), 1), 150);
$$;

DROP FUNCTION IF EXISTS public.get_my_friends();
CREATE OR REPLACE FUNCTION public.get_my_friends()
RETURNS TABLE (
  friendship_id uuid,
  friend_id uuid,
  username text,
  avatar_url text,
  country_code text,
  avatar_config jsonb,
  admin_custom_tag text,
  admin_custom_tag_color text,
  equipped_cosmetics jsonb,
  status text,
  direction text,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    f.id AS friendship_id,
    CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END AS friend_id,
    p.username, p.avatar_url, p.country_code,
    coalesce(p.avatar_config, '{}'::jsonb) AS avatar_config,
    p.admin_custom_tag, p.admin_custom_tag_color,
    coalesce(p.equipped_cosmetics, '{}'::jsonb) AS equipped_cosmetics,
    f.status,
    CASE WHEN f.requester_id = auth.uid() THEN 'outgoing' ELSE 'incoming' END AS direction,
    f.created_at
  FROM public.friendships f
  JOIN public.profiles p
    ON p.id = CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END
  WHERE (f.requester_id = auth.uid() OR f.addressee_id = auth.uid())
    AND f.status IN ('pending', 'accepted')
  ORDER BY
    CASE WHEN f.status = 'pending' AND f.addressee_id = auth.uid() THEN 0
         WHEN f.status = 'accepted' THEN 1
         ELSE 2 END,
    f.updated_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_game_leaderboard(text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_chat(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dm_conversations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dm_messages(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_suggestions(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_friends() TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. SUITE ADMIN COMPLÈTE (STRICTEMENT RÉSERVÉE À INTAKK_II)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_reset_user_password(
  p_target_username text,
  p_new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_clean_target text := lower(trim(coalesce(p_target_username, '')));
  v_target_id uuid;
  v_target_username text;
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur strictement réservé à INTAKK_II';
  END IF;
  IF char_length(v_clean_target) < 1 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Pseudo cible requis.');
  END IF;
  IF char_length(coalesce(p_new_password, '')) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mot de passe trop court (8 caractères minimum).');
  END IF;

  SELECT id, username INTO v_target_id, v_target_username
  FROM public.profiles WHERE lower(username) = v_clean_target;

  IF v_target_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Joueur introuvable.');
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = now()
  WHERE id = v_target_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Compte d''authentification introuvable.');
  END IF;

  RETURN jsonb_build_object('ok', true, 'username', v_target_username);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_score(
  p_target_user_id uuid,
  p_game_id text,
  p_score bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gid text := lower(trim(coalesce(p_game_id, '')));
  v_sc bigint := GREATEST(1, coalesce(p_score, 0));
  v_new_global bigint;
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur strictement réservé à INTAKK_II';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_user_id) THEN
    RAISE EXCEPTION 'Joueur cible introuvable';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.games_meta WHERE game_id = v_gid) THEN
    RAISE EXCEPTION 'Jeu inconnu dans games_meta : %', v_gid;
  END IF;

  INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
  VALUES (p_target_user_id, v_gid, v_sc, 1, 1, now())
  ON CONFLICT (user_id, game_id) DO UPDATE SET
    best_score = v_sc,
    updated_at = now();

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET global_score = public.compute_user_record_capital(p_target_user_id) + coalesce(cumulative_points, 0)
  WHERE id = p_target_user_id
  RETURNING global_score INTO v_new_global;

  RETURN jsonb_build_object('ok', true, 'game_id', v_gid, 'best_score', v_sc, 'global_score', v_new_global);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_player_tag(
  p_target_user_id uuid,
  p_tag_text text,
  p_tag_color text DEFAULT '#a855f7'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tag text := nullif(left(trim(coalesce(p_tag_text, '')), 24), '');
  v_col text := CASE WHEN coalesce(p_tag_color, '') ~ '^#[0-9a-fA-F]{6}$' THEN p_tag_color ELSE '#a855f7' END;
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur strictement réservé à INTAKK_II';
  END IF;
  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET admin_custom_tag = v_tag,
      admin_custom_tag_color = CASE WHEN v_tag IS NULL THEN NULL ELSE v_col END
  WHERE id = p_target_user_id;
  RETURN jsonb_build_object('ok', FOUND, 'tag', v_tag, 'color', v_col);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_gift_shop_item(
  p_target_user_id uuid,
  p_item_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur strictement réservé à INTAKK_II';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_user_id) THEN
    RAISE EXCEPTION 'Joueur cible introuvable';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.shop_items WHERE item_id = p_item_id) THEN
    RAISE EXCEPTION 'Article boutique introuvable';
  END IF;

  INSERT INTO public.user_inventory (user_id, item_id, acquired_via)
  VALUES (p_target_user_id, p_item_id, 'admin_gift')
  ON CONFLICT (user_id, item_id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'item_id', p_item_id);
END;
$$;

-- Pop-ups ciblés Admin (affichés une seule fois à la prochaine connexion du joueur)
CREATE TABLE IF NOT EXISTS public.admin_popup_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'MESSAGE DE L''ADMIN',
  message text NOT NULL,
  seen_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_popups_target_unseen
  ON public.admin_popup_messages (target_user_id, created_at) WHERE seen_at IS NULL;

ALTER TABLE public.admin_popup_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_popup_messages FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_send_popup_message(
  p_target_user_id uuid,
  p_title text,
  p_message text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur strictement réservé à INTAKK_II';
  END IF;
  INSERT INTO public.admin_popup_messages (target_user_id, title, message)
  VALUES (
    p_target_user_id,
    left(coalesce(nullif(trim(p_title), ''), 'MESSAGE DE L''ADMIN'), 80),
    left(trim(coalesce(p_message, '')), 500)
  )
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_unseen_admin_popups()
RETURNS TABLE (id uuid, title text, message text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.id, m.title, m.message, m.created_at
  FROM public.admin_popup_messages m
  WHERE m.target_user_id = auth.uid() AND m.seen_at IS NULL
  ORDER BY m.created_at ASC
  LIMIT 10;
$$;

CREATE OR REPLACE FUNCTION public.mark_admin_popup_seen(p_popup_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.admin_popup_messages
  SET seen_at = now()
  WHERE id = p_popup_id AND target_user_id = auth.uid() AND seen_at IS NULL;
  RETURN FOUND;
END;
$$;

-- Bloc-notes privé Admin (strictement réservé à INTAKK_II, invisible pour tous les autres comptes)
CREATE TABLE IF NOT EXISTS public.admin_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT 'Note',
  content text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_notes FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_notes()
RETURNS TABLE (id uuid, title text, content text, created_at timestamptz, updated_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Réservé à INTAKK_II';
  END IF;
  RETURN QUERY
    SELECT n.id, n.title, n.content, n.created_at, n.updated_at
    FROM public.admin_notes n
    ORDER BY n.updated_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_note(
  p_note_id uuid DEFAULT NULL,
  p_title text DEFAULT 'Note',
  p_content text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_t text := left(coalesce(nullif(trim(p_title), ''), 'Note sans titre'), 100);
  v_c text := left(coalesce(p_content, ''), 4000);
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Réservé à INTAKK_II';
  END IF;
  IF p_note_id IS NOT NULL THEN
    UPDATE public.admin_notes
    SET title = v_t, content = v_c, updated_at = now()
    WHERE id = p_note_id
    RETURNING id INTO v_id;
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO public.admin_notes (title, content)
    VALUES (v_t, v_c)
    RETURNING id INTO v_id;
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_note(p_note_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Réservé à INTAKK_II';
  END IF;
  DELETE FROM public.admin_notes WHERE id = p_note_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_user_password(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_upsert_score(uuid, text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_player_tag(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_gift_shop_item(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_send_popup_message(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_unseen_admin_popups() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_admin_popup_seen(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_notes() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_save_note(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_delete_note(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_score(uuid, text, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_player_tag(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_gift_shop_item(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_send_popup_message(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_unseen_admin_popups() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_admin_popup_seen(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_notes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_note(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_note(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
