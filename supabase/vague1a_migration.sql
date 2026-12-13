-- ============================================================================
-- ARCADA — VAGUE 1A : SAUVEGARDE SCORES, ARCOINS, PSEUDOS UNIQUES,
--          SUGGESTIONS (3H / 3 PAR JOUR RAZ 00H00), VOID EX-AEQUO & CORRECTIONS
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % IDEMPOTENT & ZERO-TRUST :
--   • Crée OBLIGATOIREMENT public.scores_backup AVANT toute modification
--   • Ne supprime aucun compte, trophée ou historique existant
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- ÉTAPE 1 : SAUVEGARDE OBLIGATOIRE DES SCORES (public.scores_backup)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.scores_backup (
  backup_id         bigserial PRIMARY KEY,
  backup_tag        text NOT NULL,
  backed_up_at      timestamptz NOT NULL DEFAULT now(),
  user_id           uuid NOT NULL,
  game_id           text NOT NULL,
  best_score        bigint NOT NULL,
  submissions_count int NOT NULL DEFAULT 1,
  plays_count       int NOT NULL DEFAULT 1,
  updated_at        timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS scores_backup_tag_idx
  ON public.scores_backup (backup_tag, backed_up_at DESC);

ALTER TABLE public.scores_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.scores_backup FROM anon, authenticated;

-- S'assure que plays_count existe sur public.scores avant la copie
ALTER TABLE public.scores
  ADD COLUMN IF NOT EXISTS plays_count int NOT NULL DEFAULT 1;

-- Copie intégrale de public.scores AVANT toute modification
INSERT INTO public.scores_backup (
  backup_tag, backed_up_at, user_id, game_id, best_score, submissions_count, plays_count, updated_at
)
SELECT
  'pre_vague1a_' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD_HH24MISS'),
  now(),
  s.user_id,
  s.game_id,
  s.best_score,
  coalesce(s.submissions_count, 1),
  coalesce(s.plays_count, 1),
  s.updated_at
FROM public.scores s;

-- ============================================================================
-- ÉTAPE 2 : UNICITÉ STRICTE DES PSEUDOS (LOWER(username)) & COLONNE ARCOINS
-- ============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS arcoins bigint NOT NULL DEFAULT 0;

UPDATE public.profiles
SET arcoins = 0
WHERE arcoins IS NULL OR arcoins < 0;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_arcoins_nonneg_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_arcoins_nonneg_chk CHECK (arcoins >= 0);

-- Lecture autorisée sur arcoins, écriture directe STRICTEMENT bloquée côté client
REVOKE SELECT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, username, avatar_url, bio, country_code, arcoins, created_at, updated_at)
  ON public.profiles TO anon, authenticated;
GRANT UPDATE (avatar_url, bio, country_code)
  ON public.profiles TO authenticated;

-- Désactive le filtre gros mots (conformément au choix admin) + unicité LOWER(username)
CREATE OR REPLACE FUNCTION public.is_username_profane(p_username text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT false;
$$;

CREATE OR REPLACE FUNCTION public.check_username_available(p_username text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT trim(coalesce(p_username, '')) ~ '^[a-zA-Z0-9_-]{3,20}$'
     AND NOT EXISTS (
       SELECT 1
       FROM public.profiles
       WHERE lower(trim(username)) = lower(trim(coalesce(p_username, '')))
     );
$$;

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

  IF EXISTS (
    SELECT 1 FROM public.profiles WHERE lower(trim(username)) = lower(v_username)
  ) THEN
    RAISE EXCEPTION 'Ce pseudo est déjà utilisé (insensible à la casse)';
  END IF;

  IF v_country !~ '^[A-Z]{2}$' THEN
    v_country := 'FR';
  END IF;

  INSERT INTO public.profiles (id, username, country_code, arcoins)
  VALUES (NEW.id, v_username, v_country, 0);

  RETURN NEW;
END;
$$;

-- Protège arcoins contre toute modification client directe (seul admin_bypass / RPC serveur autorisé)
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

-- ============================================================================
-- ÉTAPE 3 : SUGGESTIONS — DÉLAI 3H + MAX 3 PAR JOUR (RAZ À 00H00 EUROPE/PARIS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_suggestion(p_title text, p_body text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid         uuid := auth.uid();
  v_title       text := btrim(regexp_replace(COALESCE(p_title, ''), '\s+', ' ', 'g'));
  v_body        text := btrim(regexp_replace(COALESCE(p_body, ''), E'\r\n', E'\n', 'g'));
  v_last_at     timestamptz;
  v_day_start   timestamptz;
  v_daily_cnt   int;
  v_rem_sec     int;
  v_rem_hrs     int;
  v_rem_mins    int;
  v_is_adm      boolean := false;
  v_ban         text;
  v_new_id      bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise pour publier une suggestion.';
  END IF;

  SELECT COALESCE(ban_type, 'none'), (lower(username) = 'intakk_ii')
    INTO v_ban, v_is_adm
  FROM public.profiles
  WHERE id = v_uid;

  IF v_ban IN ('permanent', 'temporary') THEN
    RAISE EXCEPTION 'Action impossible : ton compte est suspendu.';
  END IF;

  IF char_length(v_title) < 4 OR char_length(v_title) > 80 THEN
    RAISE EXCEPTION 'Le titre est obligatoire (entre 4 et 80 caractères).';
  END IF;

  IF char_length(v_body) < 15 OR char_length(v_body) > 500 THEN
    RAISE EXCEPTION 'L''explication est obligatoire (entre 15 et 500 caractères).';
  END IF;

  -- Anti-spam : 3 heures entre deux suggestions + max 3 par jour (remise à zéro à 00h00)
  IF NOT COALESCE(v_is_adm, false) THEN
    v_day_start := (date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris');

    SELECT COUNT(*)::int INTO v_daily_cnt
    FROM public.suggestions
    WHERE user_id = v_uid
      AND created_at >= v_day_start;

    IF v_daily_cnt >= 3 THEN
      RAISE EXCEPTION 'Limite atteinte : maximum 3 suggestions par jour (remise à zéro à 00h00).';
    END IF;

    SELECT MAX(created_at) INTO v_last_at
    FROM public.suggestions
    WHERE user_id = v_uid;

    IF v_last_at IS NOT NULL AND v_last_at > now() - interval '3 hours' THEN
      v_rem_sec := GREATEST(60, CEIL(EXTRACT(EPOCH FROM ((v_last_at + interval '3 hours') - now())))::int);
      v_rem_hrs := v_rem_sec / 3600;
      v_rem_mins := CEIL((v_rem_sec % 3600) / 60.0)::int;
      IF v_rem_mins = 60 THEN
        v_rem_hrs := v_rem_hrs + 1;
        v_rem_mins := 0;
      END IF;
      IF v_rem_hrs > 0 THEN
        RAISE EXCEPTION 'Anti-spam : attends encore %h% avant de publier une nouvelle suggestion (délai de 3 heures).',
          v_rem_hrs, lpad(v_rem_mins::text, 2, '0');
      ELSE
        RAISE EXCEPTION 'Anti-spam : attends encore % minute(s) avant de publier une nouvelle suggestion (délai de 3 heures).',
          GREATEST(1, v_rem_mins);
      END IF;
    END IF;
  END IF;

  INSERT INTO public.suggestions (user_id, title, body)
  VALUES (v_uid, v_title, v_body)
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_suggestion_quota()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_is_adm    boolean := false;
  v_day_start timestamptz;
  v_daily_cnt int := 0;
  v_last_at   timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('authenticated', false, 'used_today', 0, 'max_per_day', 3, 'next_allowed_at', null);
  END IF;

  SELECT (lower(username) = 'intakk_ii') INTO v_is_adm
  FROM public.profiles WHERE id = v_uid;

  v_day_start := (date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris');

  SELECT COUNT(*)::int, MAX(created_at)
    INTO v_daily_cnt, v_last_at
  FROM public.suggestions
  WHERE user_id = v_uid
    AND created_at >= v_day_start;

  IF v_last_at IS NULL THEN
    SELECT MAX(created_at) INTO v_last_at
    FROM public.suggestions
    WHERE user_id = v_uid;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'is_admin', coalesce(v_is_adm, false),
    'used_today', coalesce(v_daily_cnt, 0),
    'max_per_day', 3,
    'last_at', v_last_at,
    'next_allowed_at', CASE
      WHEN v_last_at IS NOT NULL AND v_last_at + interval '3 hours' > now()
        THEN v_last_at + interval '3 hours'
      ELSE NULL
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_suggestion_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_suggestion_quota() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_suggestion(text, text) TO authenticated;

-- ============================================================================
-- ÉTAPE 4 : PARAMÈTRES GAMES_META (PIXEL JUMP, DINO RUNNER, PIANO TILES, VOID)
-- ============================================================================
INSERT INTO public.games_meta (
  game_id, is_ranked, sort_order, score_unit,
  min_plausible_score, max_plausible_score,
  min_duration_sec, max_rate_per_sec, burst_allowance, max_step_jump
) VALUES
  ('platformer',      true, 'desc', 'niv',   1, 5000,    1, 2.0,  5,   15),
  ('dino-runner',     true, 'desc', 'pts',   1, 1000000, 2, 180,  220, 5000),
  ('piano-tiles',     true, 'desc', 'pts',   1, 2000000, 2, 550,  400, 8500),
  ('horror-terminal', true, 'desc', 'codes', 1, 25,      0, 25,   25,  25)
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

-- ============================================================================
-- ÉTAPE 5 : CORRECTIONS MANUELLES DES SCORES (APRÈS SAUVEGARDE scores_backup)
-- ============================================================================
DO $$
DECLARE
  v_zebi_ids    uuid[];
  v_bxstien_id  uuid;
  v_bbt_id      uuid;
  v_cnt_zebi    int := 0;
  v_cnt_turbo   int := 0;
  v_cnt_plat    int := 0;
BEGIN
  -- 5.1 zebi : remettre tous ses scores à 0 sur tous les jeux (sans supprimer le compte)
  SELECT array_agg(id) INTO v_zebi_ids
  FROM public.profiles
  WHERE lower(trim(username)) = 'zebi';

  IF v_zebi_ids IS NOT NULL AND array_length(v_zebi_ids, 1) > 0 THEN
    UPDATE public.scores
    SET best_score = 0,
        updated_at = now()
    WHERE user_id = ANY(v_zebi_ids);
    GET DIAGNOSTICS v_cnt_zebi = ROW_COUNT;

    IF to_regclass('public.game_saves') IS NOT NULL THEN
      DELETE FROM public.game_saves WHERE user_id = ANY(v_zebi_ids);
    END IF;
    RAISE NOTICE 'zebi : % score(s) remis à 0.', v_cnt_zebi;
  ELSE
    RAISE NOTICE 'zebi : aucun profil trouvé.';
  END IF;

  -- 5.2 bxstien sur Dino Runner (dino-runner) : fixer son record à 6 862 points
  SELECT id INTO v_bxstien_id
  FROM public.profiles
  WHERE lower(trim(username)) = 'bxstien'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_bxstien_id IS NOT NULL THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
    VALUES (v_bxstien_id, 'dino-runner', 6862, 1, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = 6862,
      updated_at = now();
    RAISE NOTICE 'bxstien sur dino-runner fixé à 6862.';
  ELSE
    RAISE NOTICE 'bxstien : profil non trouvé.';
  END IF;

  -- 5.3 BBT sur Dino Runner (dino-runner) : fixer son record à 4 780 points
  SELECT id INTO v_bbt_id
  FROM public.profiles
  WHERE lower(trim(username)) = 'bbt'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_bbt_id IS NOT NULL THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
    VALUES (v_bbt_id, 'dino-runner', 4780, 1, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = 4780,
      updated_at = now();
    RAISE NOTICE 'BBT sur dino-runner fixé à 4780.';
  ELSE
    RAISE NOTICE 'BBT : profil non trouvé.';
  END IF;

  -- 5.4 Turbo Dash (turbo-dash) : tous les scores existants (> 0) fixés à 67 points
  UPDATE public.scores
  SET best_score = 67,
      updated_at = now()
  WHERE game_id = 'turbo-dash'
    AND best_score > 0;
  GET DIAGNOSTICS v_cnt_turbo = ROW_COUNT;
  RAISE NOTICE 'turbo-dash : % score(s) fixé(s) à 67.', v_cnt_turbo;

  -- 5.5 Pixel Jump (platformer) : remettre tous les scores à 0 et nettoyer les sauvegardes périmées
  UPDATE public.scores
  SET best_score = 0,
      updated_at = now()
  WHERE game_id = 'platformer';
  GET DIAGNOSTICS v_cnt_plat = ROW_COUNT;

  IF to_regclass('public.game_saves') IS NOT NULL THEN
    DELETE FROM public.game_saves WHERE game_id = 'platformer';
  END IF;
  RAISE NOTICE 'platformer : % score(s) remis à 0.', v_cnt_plat;
END;
$$;

-- ============================================================================
-- ÉTAPE 6 : SUBMIT_SCORE ROBUSTE (GÈRE AUSSI LES SCORES REMIS À 0 EN ASC/DESC)
-- ============================================================================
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

  IF v_meta.sort_order = 'asc' THEN
    IF v_elapsed < GREATEST(v_meta.min_duration_sec, (p_score::numeric / 100.0) * 0.80) THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_duration');
    END IF;
  ELSE
    IF v_elapsed < v_meta.min_duration_sec THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'too_fast');
    END IF;

    v_max_allowed := (v_elapsed * v_meta.max_rate_per_sec) + v_meta.burst_allowance;
    IF GREATEST(0, p_score - coalesce(v_session.base_score, 0))::numeric > v_max_allowed THEN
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

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean) TO authenticated;

-- ============================================================================
-- ÉTAPE 7 : CLASSEMENT PAR JEU & MONDIAL — VOID.EXE 25/25 = 1ER EX-AEQUO
--           + EXCLUSION DES SCORES À 0 + ARCOINS DANS LA FICHE PUBLIQUE
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_game_leaderboard(p_game_id text, p_limit int DEFAULT 50)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  bio text,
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
      WHEN o.game_id = 'horror-terminal' AND o.best_score >= 25 THEN 1::bigint
      ELSE o.seq_rank
    END AS rank,
    o.user_id,
    o.username,
    o.avatar_url,
    o.country_code,
    o.bio,
    o.best_score,
    o.score_unit,
    o.sort_order,
    o.updated_at
  FROM ordered o
  ORDER BY rank ASC, o.seq_rank ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100);
$$;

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
      CASE
        WHEN vs.game_id = 'horror-terminal' AND vs.best_score >= 25 THEN 1::bigint
        ELSE ROW_NUMBER() OVER (
          PARTITION BY vs.game_id
          ORDER BY
            CASE WHEN vs.is_asc THEN vs.best_score ELSE -vs.best_score END ASC,
            vs.updated_at ASC
        )
      END AS game_pos,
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
    WHERE s.user_id = p_user_id AND m.is_ranked = true AND s.best_score > 0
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

GRANT EXECUTE ON FUNCTION public.get_game_leaderboard(text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard_v2(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_public_card(uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
