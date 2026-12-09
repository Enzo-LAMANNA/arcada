-- ============================================================================
-- ARCADA — COMPTEUR PERMANENT DE PARTIES EFFECTUÉES (plays_count) + ANTI-SPAM
-- À copier-coller dans Supabase > SQL Editor > New Query > Run
-- 100 % SÛR & IDEMPOTENT :
--   • Ajoute plays_count sur public.scores (nombre réel de parties jouées par jeu)
--   • Ajoute counted_play sur public.game_sessions (1 session validée = 1 partie max)
--   • Met à jour submit_score en conservant 100 % de la sécurité Zero-Trust V3
--   • Incrémente plays_count même si le joueur ne bat pas son record perso
-- ============================================================================

ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS plays_count int NOT NULL DEFAULT 1;

ALTER TABLE public.game_sessions
  ADD COLUMN IF NOT EXISTS counted_play boolean NOT NULL DEFAULT false;

-- Initialise proprement plays_count pour les scores déjà existants (minimum 1)
UPDATE public.scores
SET plays_count = GREATEST(1, coalesce(plays_count, 1))
WHERE plays_count IS NULL OR plays_count < 1;

CREATE OR REPLACE FUNCTION public.submit_score(
  p_game_id text,
  p_score bigint,
  p_session_id uuid DEFAULT NULL,
  p_session_token text DEFAULT NULL,
  p_is_final boolean DEFAULT false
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
  v_max_allowed numeric := 0;
  v_max_step_allowed numeric := 0;
  v_recent_writes int := 0;
  v_has_existing boolean := false;
  v_is_better boolean := false;
  v_is_new_play boolean := false;
  v_expected_hash text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connecte-toi pour sauvegarder tes scores';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'no_profile');
  END IF;

  -- Gestion des bans et shadow bans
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

  -- Vérification stricte de la session signée (anti-replay + anti-forge)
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

  IF v_meta.sort_order = 'asc' THEN
    -- Chrono course (en centièmes) : temps réel écoulé obligatoire
    IF v_elapsed < GREATEST(v_meta.min_duration_sec, (p_score::numeric / 100.0) * 0.80) THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_duration');
    END IF;
  ELSE
    IF v_elapsed < v_meta.min_duration_sec THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'too_fast');
    END IF;

    -- 1) Vélocité globale depuis le début de la partie
    v_max_allowed := (v_elapsed * v_meta.max_rate_per_sec) + v_meta.burst_allowance;
    IF GREATEST(0, p_score - coalesce(v_session.base_score, 0))::numeric > v_max_allowed THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_rate');
    END IF;

    -- 2) Saut maximal par étape
    v_delta := p_score - v_session.last_score;
    IF v_delta > v_meta.max_step_jump THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_jump');
    END IF;

    -- 3) Vélocité par DELTA entre deux checkpoints consécutifs
    IF v_session.last_update_at IS NOT NULL AND v_delta > 0 THEN
      v_step_elapsed := GREATEST(0.25, EXTRACT(EPOCH FROM (now() - v_session.last_update_at)));
      v_max_step_allowed := (v_step_elapsed * v_meta.max_rate_per_sec * 1.35) + v_meta.burst_allowance;
      IF v_delta::numeric > v_max_step_allowed THEN
        RETURN jsonb_build_object('saved', false, 'reason', 'implausible_step_rate');
      END IF;
    END IF;
  END IF;

  -- Une vraie partie validée = comptée EXACTEMENT UNE SEULE FOIS par session
  v_is_new_play := NOT coalesce(v_session.counted_play, false);

  UPDATE public.game_sessions
  SET last_score = GREATEST(last_score, p_score),
      last_update_at = now(),
      updates_count = updates_count + 1,
      counted_play = true,
      expires_at = GREATEST(expires_at, now() + interval '4 hours'),
      consumed_at = CASE WHEN coalesce(p_is_final, false) THEN now() ELSE consumed_at END
  WHERE id = v_session.id;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;
  v_has_existing := FOUND;

  IF v_has_existing THEN
    IF v_meta.sort_order = 'asc' THEN
      v_is_better := p_score < v_existing.best_score;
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

    IF v_existing.updated_at > now() - interval '1.2 seconds' THEN
      IF v_is_new_play THEN
        UPDATE public.scores
        SET plays_count = coalesce(plays_count, 1) + 1
        WHERE user_id = v_uid AND game_id = p_game_id;
      END IF;
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'reason', 'cooldown');
    END IF;
  END IF;

  -- Rate-limit intelligent par compte (250 nouveaux records / 10 min)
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
        WHEN v_meta.sort_order = 'asc' THEN LEAST(public.scores.best_score, EXCLUDED.best_score)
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
      plays_count = coalesce(plays_count, 1) + (CASE WHEN v_is_new_play THEN 1 ELSE 0 END),
      updated_at = now()
  WHERE user_id = v_uid AND game_id = p_game_id;

  INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
  RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score, 'play_counted', v_is_new_play);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean) TO authenticated;
