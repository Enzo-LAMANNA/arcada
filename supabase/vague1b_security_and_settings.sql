-- ============================================================================
-- ARCADA — VAGUE 1B : PARAMÈTRE VISIBILITÉ HUB SOCIAL & ANTI-BOT TÉLÉMÉTRIE SQL
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % IDEMPOTENT & ZERO-TRUST :
--   • Ajoute profiles.hub_visible (visibilité dans le futur hub social)
--   • Ajoute la télémétrie humaine sur game_sessions + journal d'audit anticheat_flags
--   • Renforce submit_score (SECURITY DEFINER) : cohérence temps réel / entrées humaines / score
--   • Ne supprime aucun compte, trophée ou score existant
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- ÉTAPE 1 : VISIBILITÉ HUB SOCIAL SUR public.profiles
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hub_visible boolean NOT NULL DEFAULT true;

-- Conserve le verrouillage colonne par colonne (arcoins & ban_* toujours interdits en écriture client)
REVOKE SELECT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, username, avatar_url, bio, country_code, arcoins, hub_visible, created_at, updated_at)
  ON public.profiles TO anon, authenticated;
GRANT UPDATE (avatar_url, bio, country_code, hub_visible)
  ON public.profiles TO authenticated;

-- ============================================================================
-- ÉTAPE 2 : COLONNES TÉLÉMÉTRIE SUR game_sessions & TABLE D'AUDIT anticheat_flags
-- ============================================================================
ALTER TABLE public.game_sessions
  ADD COLUMN IF NOT EXISTS human_inputs_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS zero_hold_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS avg_hold_ms numeric,
  ADD COLUMN IF NOT EXISTS interval_stddev_ms numeric,
  ADD COLUMN IF NOT EXISTS telemetry_flags text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.anticheat_flags (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  submitted_score bigint NOT NULL,
  reason text NOT NULL,
  telemetry jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS anticheat_flags_user_time_idx
  ON public.anticheat_flags (user_id, created_at DESC);

ALTER TABLE public.anticheat_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.anticheat_flags FROM anon, authenticated;

-- ============================================================================
-- ÉTAPE 3 : RPC submit_score (SECURITY DEFINER) — COHÉRENCE TEMPS RÉEL & ANTI-BOT
-- ============================================================================
-- Remplace proprement l'ancienne signature à 5 arguments par la signature étendue (p_telemetry optionnel)
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid, text, boolean);

CREATE OR REPLACE FUNCTION public.submit_score(
  p_game_id text,
  p_score bigint,
  p_session_id uuid DEFAULT NULL,
  p_session_token text DEFAULT NULL,
  p_is_final boolean DEFAULT false,
  p_telemetry jsonb DEFAULT NULL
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

  -- Variables télémétrie humaine anti-bot
  v_inputs int := 0;
  v_holds int := 0;
  v_zero_holds int := 0;
  v_avg_hold numeric := NULL;
  v_min_hold numeric := NULL;
  v_interval_std numeric := NULL;
  v_synth_blocked int := 0;
  v_suspected_bot boolean := false;
  v_bot_reason text := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connecte-toi pour sauvegarder tes scores';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'no_profile');
  END IF;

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

  -- ==================== VALIDATION TÉLÉMÉTRIE HUMAINE ANTI-BOT ====================
  IF p_telemetry IS NOT NULL AND jsonb_typeof(p_telemetry) = 'object' THEN
    v_inputs        := GREATEST(0, coalesce((p_telemetry->>'inputs')::int, 0));
    v_holds         := GREATEST(0, coalesce((p_telemetry->>'holds')::int, 0));
    v_zero_holds    := GREATEST(0, coalesce((p_telemetry->>'zero_holds')::int, 0));
    v_avg_hold      := CASE WHEN p_telemetry ? 'avg_hold_ms' AND p_telemetry->>'avg_hold_ms' IS NOT NULL THEN (p_telemetry->>'avg_hold_ms')::numeric ELSE NULL END;
    v_min_hold      := CASE WHEN p_telemetry ? 'min_hold_ms' AND p_telemetry->>'min_hold_ms' IS NOT NULL THEN (p_telemetry->>'min_hold_ms')::numeric ELSE NULL END;
    v_interval_std  := CASE WHEN p_telemetry ? 'interval_stddev_ms' AND p_telemetry->>'interval_stddev_ms' IS NOT NULL THEN (p_telemetry->>'interval_stddev_ms')::numeric ELSE NULL END;
    v_synth_blocked := GREATEST(0, coalesce((p_telemetry->>'synthetic_blocked')::int, 0));
    v_suspected_bot := coalesce((p_telemetry->>'suspected_bot')::boolean, false);

    IF v_suspected_bot THEN
      v_bot_reason := 'client_telemetry_bot';
    ELSIF v_synth_blocked >= 5 THEN
      v_bot_reason := 'synthetic_events_flood';
    ELSIF v_zero_holds >= 3 OR (v_holds >= 6 AND (v_zero_holds::numeric / v_holds::numeric) >= 0.45) THEN
      v_bot_reason := 'zero_ms_hold_duration';
    ELSIF v_holds >= 12 AND v_avg_hold IS NOT NULL AND v_avg_hold <= 4.0 THEN
      v_bot_reason := 'inhuman_avg_hold';
    ELSIF v_inputs >= 14 AND v_interval_std IS NOT NULL AND v_interval_std < 3.0 THEN
      v_bot_reason := 'robotic_cadence';
    ELSIF p_game_id = 'crossy-chicken' AND v_net_score >= 40 AND v_inputs < GREATEST(3, FLOOR(v_net_score::numeric / 14.0)::int) THEN
      v_bot_reason := 'crossy_input_score_mismatch';
    END IF;
  END IF;

  IF v_bot_reason IS NOT NULL THEN
    INSERT INTO public.anticheat_flags (user_id, game_id, submitted_score, reason, telemetry)
    VALUES (v_uid, p_game_id, p_score, v_bot_reason, p_telemetry);

    UPDATE public.game_sessions
    SET telemetry_flags = left(v_bot_reason, 80),
        last_update_at = now()
    WHERE id = v_session.id;

    -- Rejet discret côté serveur (aucun score enregistré, réponse neutre sans indice technique pour un bot)
    RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'checkpoint', true);
  END IF;

  v_is_new_play := NOT coalesce(v_session.counted_play, false);

  UPDATE public.game_sessions
  SET last_score = GREATEST(last_score, p_score),
      last_update_at = now(),
      updates_count = updates_count + 1,
      counted_play = true,
      human_inputs_count = GREATEST(human_inputs_count, v_inputs),
      zero_hold_count = GREATEST(zero_hold_count, v_zero_holds),
      avg_hold_ms = coalesce(v_avg_hold, avg_hold_ms),
      interval_stddev_ms = coalesce(v_interval_std, interval_stddev_ms),
      expires_at = GREATEST(expires_at, now() + interval '4 hours'),
      consumed_at = CASE WHEN coalesce(p_is_final, false) THEN now() ELSE consumed_at END
  WHERE id = v_session.id;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;
  v_has_existing := FOUND;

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
      RETURN jsonb_build_object(
        'saved', false,
        'is_new_best', false,
        'best_score', v_existing.best_score,
        'checkpoint', true,
        'play_counted', v_is_new_play
      );
    END IF;

    IF v_existing.best_score > 0 AND v_existing.updated_at > now() - interval '1.2 seconds' THEN
      IF v_is_new_play THEN
        UPDATE public.scores
        SET plays_count = coalesce(plays_count, 1) + 1
        WHERE user_id = v_uid AND game_id = p_game_id;
      END IF;
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'reason', 'cooldown');
    END IF;
  END IF;

  DELETE FROM public.score_rate_log WHERE user_id = v_uid AND created_at < now() - interval '20 minutes';
  SELECT count(*)::int INTO v_recent_writes
  FROM public.score_rate_log
  WHERE user_id = v_uid AND created_at > now() - interval '10 minutes';

  IF v_recent_writes >= 250 THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'rate_limited');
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
    INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
    RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score, 'play_counted', true);
  END IF;

  UPDATE public.scores
  SET best_score = p_score,
      submissions_count = submissions_count + 1,
      plays_count = coalesce(public.scores.plays_count, 1) + (CASE WHEN v_is_new_play THEN 1 ELSE 0 END),
      updated_at = now()
  WHERE user_id = v_uid AND game_id = p_game_id;

  INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
  RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score, 'play_counted', v_is_new_play);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean, jsonb) TO authenticated;

-- RPC admin de consultation des alertes anti-bot
CREATE OR REPLACE FUNCTION public.admin_list_anticheat_flags(p_limit int DEFAULT 50)
RETURNS TABLE (
  id bigint,
  user_id uuid,
  username text,
  game_id text,
  submitted_score bigint,
  reason text,
  telemetry jsonb,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT f.id, f.user_id, p.username, f.game_id, f.submitted_score, f.reason, f.telemetry, f.created_at
  FROM public.anticheat_flags f
  JOIN public.profiles p ON p.id = f.user_id
  ORDER BY f.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 200);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_anticheat_flags(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_anticheat_flags(int) TO authenticated;
