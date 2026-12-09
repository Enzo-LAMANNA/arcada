-- ============================================================================
-- ARCADA — RESET DU JOUEUR "ZEBI" + SÉCURISATION ZERO-TRUST V3 (CUMULATIF)
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % SÛR & IDEMPOTENT :
--   • Remet UNIQUEMENT les scores & stats de ZEBI à 0 (aucun autre joueur touché)
--   • Intègre tous les correctifs V2 (gros mots, ban/shadow-ban, suppression profil)
--   • Ajoute la Sécurité V3 : sessions signées anti-replay à usage unique,
--     vélocité par delta (anti-burst), seuils calibrés sur les vraies mécaniques
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- ÉTAPE 1 : REMISE À ZÉRO COMPLÈTE DU JOUEUR "ZEBI" (INSENSIBLE À LA CASSE)
-- ============================================================================
DO $$
DECLARE
  v_zebi_ids uuid[];
  v_del_scores int := 0;
  v_del_sessions int := 0;
  v_del_logs int := 0;
BEGIN
  SELECT array_agg(id) INTO v_zebi_ids
  FROM public.profiles
  WHERE lower(trim(username)) = 'zebi';

  IF v_zebi_ids IS NOT NULL AND array_length(v_zebi_ids, 1) > 0 THEN
    DELETE FROM public.scores WHERE user_id = ANY(v_zebi_ids);
    GET DIAGNOSTICS v_del_scores = ROW_COUNT;

    IF to_regclass('public.game_sessions') IS NOT NULL THEN
      DELETE FROM public.game_sessions WHERE user_id = ANY(v_zebi_ids);
      GET DIAGNOSTICS v_del_sessions = ROW_COUNT;
    END IF;

    IF to_regclass('public.score_rate_log') IS NOT NULL THEN
      DELETE FROM public.score_rate_log WHERE user_id = ANY(v_zebi_ids);
      GET DIAGNOSTICS v_del_logs = ROW_COUNT;
    END IF;

    RAISE NOTICE 'ZEBI remis à zéro : % score(s), % session(s), % log(s) supprimé(s).',
      v_del_scores, v_del_sessions, v_del_logs;
  ELSE
    RAISE NOTICE 'Aucun profil trouvé pour le pseudo ZEBI (déjà supprimé ou renommé).';
  END IF;
END;
$$;

-- ============================================================================
-- ÉTAPE 2 : MODÉRATION (BAN / SHADOW BAN) & VERROUILLAGE COLONNE-PAR-COLONNE
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ban_type text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS ban_until timestamptz,
  ADD COLUMN IF NOT EXISTS ban_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS banned_at timestamptz;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_ban_type_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_ban_type_chk CHECK (ban_type IN ('none', 'permanent', 'temporary', 'shadow'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_ban_reason_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_ban_reason_chk CHECK (char_length(ban_reason) <= 200);

-- Verrouillage RLS & privilèges stricts (zéro écriture directe sur scores/sessions/logs)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_recovery ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.account_recovery FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.scores FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.games_meta FROM anon, authenticated;
REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;
REVOKE SELECT, UPDATE ON public.profiles FROM anon, authenticated;

GRANT SELECT (id, username, avatar_url, bio, country_code, created_at, updated_at)
  ON public.profiles TO anon, authenticated;
GRANT UPDATE (avatar_url, bio, country_code)
  ON public.profiles TO authenticated;

-- ============================================================================
-- ÉTAPE 3 : FONCTIONS ADMIN, BAN ACTIF & FILTRE ANTI-GROS-MOTS
-- ============================================================================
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
      AND lower(username) = 'intakk_ii'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_ban_active(p_ban_type text, p_ban_until timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN p_ban_type = 'permanent' THEN true
    WHEN p_ban_type IN ('temporary', 'shadow') THEN (p_ban_until IS NULL OR p_ban_until > now())
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_username_profane(p_username text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_norm text;
  v_compact text;
  v_bad text;
  v_words text[] := ARRAY[
    'connard', 'connasse', 'salope', 'salopard', 'putain', 'pute', 'encule', 'enculer',
    'fdp', 'filsdepute', 'ntm', 'niquetamere', 'nique', 'niker', 'batard', 'batar',
    'merde', 'merdeux', 'couille', 'couillon', 'bite', 'bites', 'chatte', 'chier',
    'chiant', 'branleur', 'branleuse', 'branlette', 'pd', 'pede', 'pedale', 'tapette',
    'gouine', 'negre', 'negro', 'bougnoule', 'bicot', 'youpin', 'feuj', 'chintok',
    'bamboula', 'raton', 'salejuif', 'salearabe', 'salenoir', 'hitler', 'nazi', 'nazie',
    'shoah', 'gestapo', 'kuklux', 'kkk', 'viol', 'violeur', 'pedophile', 'pedo',
    'suceur', 'suceuse', 'sodomie', 'sodomite', 'tarlouze', 'fiotte', 'bouffon',
    'trouduc', 'trouducul', 'cul', 'bordel', 'foutre', 'fouteur', 'grossepute',
    'petasse', 'pouffiasse', 'garce', 'clochard', 'mongolien', 'triso', 'attarde',
    'debile', 'cretin', 'imbe', 'enfoire', 'ordure', 'fumier', 'crevard', 'raclure',
    'zob', 'zobi', 'zebi', 'zizi', 'teub', 'teube', 'chibre', 'quequette', 'nichon',
    'seins', 'porn', 'porno', 'xnxx', 'xvideos', 'onlyfans', 'sex', 'sexe',
    'fuck', 'fucker', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'asshole',
    'bastard', 'dick', 'cock', 'pussy', 'cunt', 'whore', 'slut', 'faggot', 'fag',
    'nigger', 'nigga', 'retard', 'retarded', 'rape', 'rapist', 'penis', 'vagina',
    'boobs', 'tits', 'blowjob', 'handjob', 'cum', 'jizz', 'wanker', 'twat', 'prick',
    'kys', 'killurself', 'suicide'
  ];
BEGIN
  IF p_username IS NULL THEN
    RETURN false;
  END IF;

  v_norm := lower(trim(p_username));
  v_norm := translate(v_norm, '0134578@$', 'oieastbas');
  v_compact := regexp_replace(v_norm, '[^a-z]', '', 'g');
  v_compact := regexp_replace(v_compact, '(.)\1{2,}', '\1', 'g');

  FOREACH v_bad IN ARRAY v_words LOOP
    v_bad := regexp_replace(v_bad, '[^a-z]', '', 'g');
    IF char_length(v_bad) <= 3 THEN
      IF v_compact = v_bad
         OR v_norm ~ ('(^|[^a-z])' || v_bad || '([^a-z]|$)') THEN
        RETURN true;
      END IF;
    ELSE
      IF position(v_bad in v_compact) > 0 THEN
        RETURN true;
      END IF;
    END IF;
  END LOOP;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_username_available(p_username text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_username ~ '^[a-zA-Z0-9_-]{3,20}$'
     AND NOT public.is_username_profane(p_username)
     AND NOT EXISTS (
       SELECT 1 FROM public.profiles WHERE lower(username) = lower(trim(p_username))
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

  IF public.is_username_profane(v_username) THEN
    RAISE EXCEPTION 'Pseudo refusé : les insultes et gros mots sont interdits sur Arcada';
  END IF;

  IF v_country !~ '^[A-Z]{2}$' THEN
    v_country := 'FR';
  END IF;

  INSERT INTO public.profiles (id, username, country_code)
  VALUES (NEW.id, v_username, v_country);

  RETURN NEW;
END;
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
-- ÉTAPE 4 : SESSIONS SIGNÉES ANTI-REPLAY & SEUILS CALIBRÉS SUR LES VRAIS JEUX
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL REFERENCES public.games_meta(game_id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '60 minutes'),
  last_score bigint NOT NULL DEFAULT 0,
  last_update_at timestamptz,
  updates_count int NOT NULL DEFAULT 0,
  token_hash text,
  consumed_at timestamptz
);

ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS last_score bigint NOT NULL DEFAULT 0;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS base_score bigint NOT NULL DEFAULT 0;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS last_update_at timestamptz;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS updates_count int NOT NULL DEFAULT 0;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS token_hash text;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS consumed_at timestamptz;

CREATE INDEX IF NOT EXISTS game_sessions_user_game_idx
  ON public.game_sessions (user_id, game_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.score_rate_log (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  submitted_score bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS score_rate_log_user_time_idx
  ON public.score_rate_log (user_id, created_at DESC);

ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_rate_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_sessions FROM anon, authenticated;
REVOKE ALL ON public.score_rate_log FROM anon, authenticated;

-- Colonnes anti-triche calibrées sur games_meta (avec marge de sécurité pour les vrais joueurs)
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS min_duration_sec int NOT NULL DEFAULT 3;
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS max_rate_per_sec numeric NOT NULL DEFAULT 2500;
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS burst_allowance bigint NOT NULL DEFAULT 500;
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS max_step_jump bigint NOT NULL DEFAULT 3000;

INSERT INTO public.games_meta (
  game_id, is_ranked, sort_order, score_unit,
  min_plausible_score, max_plausible_score,
  min_duration_sec, max_rate_per_sec, burst_allowance, max_step_jump
) VALUES
  -- RC Racing : classement UNIQUEMENT par circuit (rc-racing global désactivé ; temps réel écoulé >= 80 % du chrono annoncé)
  ('rc-racing',          false, 'asc',  'cs',    1200,  600000,   10, 1000,   0,     500000),
  ('rc-racing-stade8',   true,  'asc',  'cs',    1200,  600000,   10, 1000,   0,     500000),
  ('rc-racing-desert',   true,  'asc',  'cs',    1400,  600000,   11, 1000,   0,     500000),
  ('rc-racing-neoncity', true,  'asc',  'cs',    1500,  600000,   12, 1000,   0,     500000),
  ('rc-racing-forest',   true,  'asc',  'cs',    1600,  600000,   13, 1000,   0,     500000),
  ('rc-racing-clover',   true,  'asc',  'cs',    1600,  600000,   13, 1000,   0,     500000),
  ('rc-racing-rainbow',  true,  'asc',  'cs',    2000,  900000,   16, 1000,   0,     500000),

  -- Adresse & Score discret (plafonds très larges pour ne jamais brider un vrai joueur ; anti-triche assuré par vélocité + delta + session signée)
  ('crossy-chicken',     true,  'desc', 'pts',   1,     25000,    3,  6.5,    35,    180),
  ('snake',              true,  'desc', 'pts',   1,     50000,    3,  24.0,   90,    400),
  ('flappy-bird',        true,  'desc', 'pts',   1,     10000,    3,  1.8,    5,     40),
  ('pong',               true,  'desc', 'pts',   1,     500,      5,  1.5,    5,     20),
  ('piano-tiles',        true,  'desc', 'pts',   1,     2000000,  3,  500,    300,   6500),
  ('jetpack-joyride',    true,  'desc', 'm',     1,     1000000,  3,  200,    400,   3500),
  ('dino-runner',        true,  'desc', 'pts',   1,     1000000,  3,  160,    180,   3000),
  ('turbo-dash',         true,  'desc', 'pts',   1,     2000000,  3,  320,    280,   5000),

  -- Arcade / Réflexion / Plateforme (plafonds ultra-larges, zéro bridage des gros scores légitimes)
  ('space-invaders',     true,  'desc', 'pts',   1,     5000000,  3,  750,    450,   12000),
  ('asteroids',          true,  'desc', 'pts',   1,     5000000,  3,  1000,   600,   16000),
  ('breakout',           true,  'desc', 'pts',   1,     5000000,  3,  1000,   600,   16000),
  ('pacman',             true,  'desc', 'pts',   1,     5000000,  3,  1200,   800,   18000),
  ('tetris',             true,  'desc', 'pts',   1,     5000000,  3,  1600,   1500,  28000),
  ('2048',               true,  'desc', 'pts',   2,     5000000,  3,  1800,   2500,  40000),
  ('sudoku',             true,  'desc', 'pts',   1,     250000,   3,  500,    30000, 100000),
  ('hangman',            true,  'desc', 'série', 1,     5000,     3,  1.5,    4,     20),
  ('chess',              true,  'desc', 'vict',  1,     5000,     10, 0.8,    4,     20),
  ('checkers',           true,  'desc', 'vict',  1,     5000,     10, 0.8,    4,     20),
  ('roboulon',           true,  'desc', 'niv',   1,     5000,     3,  1.5,    4,     15),
  ('platformer',         true,  'desc', 'niv',   1,     5000,     3,  1.5,    4,     15),
  ('dungeon-rpg',        true,  'desc', 'pts',   1,     1000000,  3,  500,    400,   10000),
  ('douane-express',     true,  'desc', 'pts',   1,     2000000,  2,  850,    700,   14000),
  ('tapper',             true,  'desc', 'pts',   1,     10000000, 3,  2000,   1800,  28000),
  ('paperboy',           true,  'desc', 'pts',   1,     10000000, 3,  2000,   1800,  28000),
  ('qbert',              true,  'desc', 'pts',   1,     10000000, 3,  2000,   1800,  28000),
  ('dig-dug',            true,  'desc', 'pts',   1,     10000000, 3,  2000,   1800,  28000),
  ('burgertime',         true,  'desc', 'pts',   1,     10000000, 3,  2000,   1800,  28000),
  ('joust',              true,  'desc', 'pts',   1,     10000000, 3,  2500,   2000,  35000),
  ('missile-command',    true,  'desc', 'pts',   1,     10000000, 3,  2500,   3000,  35000),
  ('pang',               true,  'desc', 'pts',   1,     10000000, 3,  2800,   2800,  40000),
  ('tempest',            true,  'desc', 'pts',   1,     15000000, 3,  3200,   2500,  50000),
  ('bubble-bobble',      true,  'desc', 'pts',   1,     20000000, 3,  5000,   4500,  75000),
  ('snow-bros',          true,  'desc', 'pts',   1,     20000000, 3,  5000,   4500,  75000),
  ('magma-slam',         true,  'desc', 'pts',   1,     20000000, 3,  5000,   4500,  75000),
  ('astro-vac',          true,  'desc', 'pts',   1,     20000000, 3,  5000,   4500,  75000),
  ('horror-terminal',    false, 'desc', 'pts',   0,     0,        0,  0,      0,     0)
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

-- Désactive l'ancienne fonction non signée (rend les anciens mod menus inopérants)
DROP FUNCTION IF EXISTS public.start_game_session(text);

-- Nouvelle RPC : démarre une session de partie unique avec jeton cryptographique SHA-256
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
  v_existing_vict bigint := 0;
  v_score_unit text := 'pts';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Empêche un joueur banni visible d'ouvrir des sessions
  IF v_prof.ban_type IN ('permanent', 'temporary') AND public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.games_meta WHERE game_id = p_game_id AND is_ranked = true) THEN
    RETURN NULL;
  END IF;

  -- Nettoyage des sessions expirées ou consommées anciennes
  DELETE FROM public.game_sessions
  WHERE user_id = v_uid
    AND (expires_at < now() OR (consumed_at IS NOT NULL AND consumed_at < now() - interval '30 minutes'));

  -- Ferme toute ancienne session ouverte sur le même jeu (anti-farming de sessions parallèles)
  UPDATE public.game_sessions
  SET consumed_at = now()
  WHERE user_id = v_uid
    AND game_id = p_game_id
    AND consumed_at IS NULL;

  -- Anti-flood souple : max 90 nouvelles parties par heure par compte (n'affecte jamais un vrai joueur ni un Wi-Fi partagé)
  SELECT count(*)::int INTO v_recent
  FROM public.game_sessions
  WHERE user_id = v_uid AND started_at > now() - interval '1 hour';

  IF v_recent >= 90 THEN
    RETURN jsonb_build_object('error', 'too_many_sessions');
  END IF;

  v_token := encode(gen_random_bytes(24), 'hex');
  v_hash  := encode(digest(v_token, 'sha256'), 'hex');

  -- Si le joueur a une sauvegarde vérifiée en cours sur ce jeu (< 30 jours), amorce base_score / last_score pour éviter tout faux positif anti-triche à la reprise
  IF to_regclass('public.game_saves') IS NOT NULL THEN
    SELECT coalesce(verified_score, 0) INTO v_saved_base
    FROM public.game_saves
    WHERE user_id = v_uid
      AND game_id = p_game_id
      AND updated_at > now() - interval '30 days';
    v_saved_base := coalesce(v_saved_base, 0);
  END IF;

  -- Pour les jeux à victoires cumulées (Échecs, Dames), amorce aussi depuis le meilleur score existant du joueur
  SELECT score_unit INTO v_score_unit FROM public.games_meta WHERE game_id = p_game_id;
  IF v_score_unit = 'vict' THEN
    SELECT coalesce(best_score, 0) INTO v_existing_vict
    FROM public.scores
    WHERE user_id = v_uid AND game_id = p_game_id;
    v_saved_base := GREATEST(v_saved_base, coalesce(v_existing_vict, 0));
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

-- Supprime les anciennes surcharges vulnérables de submit_score
DROP FUNCTION IF EXISTS public.submit_score(text, bigint);
DROP FUNCTION IF EXISTS public.submit_score(text, bigint, uuid);

-- Nouvelle RPC submit_score V3 : Session signée + Anti-Replay + Vélocité Globale & par Delta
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

    -- 1) Vélocité globale depuis le début de la partie (relative à base_score si reprise d'une sauvegarde vérifiée)
    v_max_allowed := (v_elapsed * v_meta.max_rate_per_sec) + v_meta.burst_allowance;
    IF GREATEST(0, p_score - coalesce(v_session.base_score, 0))::numeric > v_max_allowed THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_rate');
    END IF;

    -- 2) Saut maximal par étape (empêche 0 -> 2500 en un seul appel)
    v_delta := p_score - v_session.last_score;
    IF v_delta > v_meta.max_step_jump THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_jump');
    END IF;

    -- 3) Vélocité par DELTA entre deux checkpoints consécutifs (bouche le contournement par rafale !)
    IF v_session.last_update_at IS NOT NULL AND v_delta > 0 THEN
      v_step_elapsed := GREATEST(0.25, EXTRACT(EPOCH FROM (now() - v_session.last_update_at)));
      v_max_step_allowed := (v_step_elapsed * v_meta.max_rate_per_sec * 1.35) + v_meta.burst_allowance;
      IF v_delta::numeric > v_max_step_allowed THEN
        RETURN jsonb_build_object('saved', false, 'reason', 'implausible_step_rate');
      END IF;
    END IF;
  END IF;

  -- Met à jour la progression de la session (+ prolongation glissante pour ne jamais couper une longue partie légitime !)
  UPDATE public.game_sessions
  SET last_score = GREATEST(last_score, p_score),
      last_update_at = now(),
      updates_count = updates_count + 1,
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
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'checkpoint', true);
    END IF;

    IF v_existing.updated_at > now() - interval '1.2 seconds' THEN
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'reason', 'cooldown');
    END IF;
  END IF;

  -- Rate-limit intelligent par compte (250 nouveaux records / 10 min : souple pour un vrai joueur qui progresse en continu, bloque le spam)
  DELETE FROM public.score_rate_log WHERE user_id = v_uid AND created_at < now() - interval '20 minutes';
  SELECT count(*)::int INTO v_recent_writes
  FROM public.score_rate_log
  WHERE user_id = v_uid AND created_at > now() - interval '10 minutes';

  IF v_recent_writes >= 250 THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'rate_limited');
  END IF;

  IF NOT v_has_existing THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, updated_at)
    VALUES (v_uid, p_game_id, p_score, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = CASE
        WHEN v_meta.sort_order = 'asc' THEN LEAST(public.scores.best_score, EXCLUDED.best_score)
        ELSE GREATEST(public.scores.best_score, EXCLUDED.best_score)
      END,
      submissions_count = public.scores.submissions_count + 1,
      updated_at = now();
    INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
    RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score);
  END IF;

  UPDATE public.scores
  SET best_score = p_score,
      submissions_count = submissions_count + 1,
      updated_at = now()
  WHERE user_id = v_uid AND game_id = p_game_id;

  INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
  RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid, text, boolean) TO authenticated;

-- ============================================================================
-- ÉTAPE 5 : RPC STATUT BAN, MODÉRATION ADMIN, SUPPRESSION PROFIL & CLASSEMENTS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_my_ban_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('banned', false, 'ban_type', 'none');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_prof.ban_type = 'shadow' THEN
    RETURN jsonb_build_object('banned', false, 'ban_type', 'none');
  END IF;

  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN jsonb_build_object(
      'banned', true,
      'ban_type', v_prof.ban_type,
      'ban_until', v_prof.ban_until,
      'ban_reason', v_prof.ban_reason
    );
  END IF;

  RETURN jsonb_build_object('banned', false, 'ban_type', 'none');
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_ban_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_ban_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_ban(
  p_target_user_id uuid,
  p_ban_type text,
  p_duration_hours int DEFAULT NULL,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_type text := lower(trim(coalesce(p_ban_type, 'none')));
  v_until timestamptz := NULL;
  v_reason text := left(trim(regexp_replace(coalesce(p_reason, ''), '[<>\x00-\x1F\x7F]', '', 'g')), 200);
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis';
  END IF;
  IF p_target_user_id IS NULL OR p_target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Impossible de bannir le compte administrateur';
  END IF;
  IF v_clean_type NOT IN ('none', 'permanent', 'temporary', 'shadow') THEN
    RAISE EXCEPTION 'Type de ban invalide';
  END IF;

  IF v_clean_type = 'temporary' THEN
    IF p_duration_hours IS NULL OR p_duration_hours < 1 OR p_duration_hours > 87600 THEN
      RAISE EXCEPTION 'Durée de ban temporaire invalide (1 à 87600 heures)';
    END IF;
    v_until := now() + make_interval(hours => p_duration_hours);
  ELSIF v_clean_type = 'shadow' AND p_duration_hours IS NOT NULL AND p_duration_hours > 0 THEN
    v_until := now() + make_interval(hours => LEAST(p_duration_hours, 87600));
  ELSE
    v_until := NULL;
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);

  IF v_clean_type = 'none' THEN
    UPDATE public.profiles
    SET ban_type = 'none', ban_until = NULL, ban_reason = '', banned_at = NULL
    WHERE id = p_target_user_id;
  ELSE
    UPDATE public.profiles
    SET ban_type = v_clean_type, ban_until = v_until, ban_reason = v_reason, banned_at = now()
    WHERE id = p_target_user_id;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Joueur introuvable';
  END IF;

  RETURN jsonb_build_object('ok', true, 'user_id', p_target_user_id, 'ban_type', v_clean_type, 'ban_until', v_until, 'ban_reason', v_reason);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_bans()
RETURNS TABLE (user_id uuid, ban_type text, ban_until timestamptz, ban_reason text, banned_at timestamptz)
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
  SELECT p.id, p.ban_type, p.ban_until, p.ban_reason, p.banned_at
  FROM public.profiles p
  WHERE public.is_ban_active(p.ban_type, p.ban_until);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_score(p_target_user_id uuid, p_game_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis';
  END IF;
  DELETE FROM public.scores WHERE user_id = p_target_user_id AND game_id = p_game_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reset_user_scores(p_target_user_id uuid)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted int;
BEGIN
  IF NOT public.is_arcada_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis';
  END IF;
  DELETE FROM public.scores WHERE user_id = p_target_user_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_ban(uuid, text, int, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_bans() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_score(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reset_user_scores(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_ban(uuid, text, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_bans() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_score(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_scores(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_own_account(p_confirm_phrase text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;
  IF trim(coalesce(p_confirm_phrase, '')) <> 'Je suis en train de supprimer mon profil et je suis ok.' THEN
    RAISE EXCEPTION 'La phrase de confirmation ne correspond pas exactement';
  END IF;
  DELETE FROM auth.users WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte introuvable';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_visible_user_ids_excluded()
RETURNS TABLE (user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id AS user_id
  FROM public.profiles p
  WHERE public.is_ban_active(p.ban_type, p.ban_until)
    AND NOT (p.ban_type = 'shadow' AND p.id = auth.uid())
    AND NOT public.is_arcada_admin();
$$;

GRANT EXECUTE ON FUNCTION public.get_visible_user_ids_excluded() TO anon, authenticated;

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
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY
        CASE WHEN m.sort_order = 'asc'  THEN s.best_score END ASC,
        CASE WHEN m.sort_order = 'desc' THEN s.best_score END DESC,
        s.updated_at ASC
    ) AS rank,
    p.id AS user_id,
    p.username,
    p.avatar_url,
    p.country_code,
    p.bio,
    s.best_score,
    m.score_unit,
    m.sort_order,
    s.updated_at
  FROM public.scores s
  JOIN meta m ON m.game_id = s.game_id
  JOIN public.profiles p ON p.id = s.user_id
  WHERE (
    public.is_arcada_admin()
    OR NOT public.is_ban_active(p.ban_type, p.ban_until)
    OR (p.ban_type = 'shadow' AND p.id = auth.uid())
  )
  ORDER BY rank ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100);
$$;

CREATE OR REPLACE FUNCTION public.get_total_players()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::bigint
  FROM public.profiles p
  WHERE NOT public.is_ban_active(p.ban_type, p.ban_until)
     OR (p.ban_type = 'shadow' AND p.id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.get_player_public_card(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH g AS (
    SELECT * FROM public.get_global_leaderboard(1000) WHERE user_id = p_user_id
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

-- ============================================================================
-- ÉTAPE 5B : SAUVEGARDE PERSISTANTE DE PROGRESSION PAR JEU (CLOUD + ANTI-TRICHE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.game_saves (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL REFERENCES public.games_meta(game_id) ON DELETE CASCADE,
  state_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary text NOT NULL DEFAULT '',
  score bigint NOT NULL DEFAULT 0,
  verified_score bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id),
  CONSTRAINT game_saves_state_size_chk CHECK (octet_length(state_json::text) <= 65536),
  CONSTRAINT game_saves_summary_len_chk CHECK (char_length(summary) <= 120),
  CONSTRAINT game_saves_score_nonneg_chk CHECK (score >= 0 AND verified_score >= 0)
);

CREATE INDEX IF NOT EXISTS game_saves_updated_idx
  ON public.game_saves (user_id, updated_at DESC);

ALTER TABLE public.game_saves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_saves FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_game_state(
  p_game_id text,
  p_state_json jsonb,
  p_summary text DEFAULT '',
  p_score bigint DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_meta public.games_meta%ROWTYPE;
  v_sess public.game_sessions%ROWTYPE;
  v_prev_verified bigint := 0;
  v_clean_score bigint := GREATEST(0, coalesce(p_score, 0));
  v_verified bigint := 0;
  v_elapsed numeric := 0;
  v_max_allowed numeric := 0;
  v_clean_summary text := left(trim(regexp_replace(coalesce(p_summary, ''), '[<>\x00-\x1F\x7F]', '', 'g')), 120);
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth_required');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_profile');
  END IF;
  IF v_prof.ban_type IN ('permanent', 'temporary') AND public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'banned');
  END IF;

  SELECT * INTO v_meta FROM public.games_meta WHERE game_id = p_game_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_game');
  END IF;

  IF p_state_json IS NULL OR octet_length(p_state_json::text) > 65536 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'payload_too_large');
  END IF;

  SELECT coalesce(verified_score, 0) INTO v_prev_verified
  FROM public.game_saves
  WHERE user_id = v_uid AND game_id = p_game_id;
  v_prev_verified := coalesce(v_prev_verified, 0);

  -- Anti-triche : un joueur ne peut JAMAIS injecter un score arbitraire via save_game_state pour contourner submit_score !
  IF v_meta.is_ranked AND v_meta.sort_order = 'desc' AND v_clean_score > 0 THEN
    v_clean_score := LEAST(v_clean_score, v_meta.max_plausible_score);

    SELECT * INTO v_sess
    FROM public.game_sessions
    WHERE user_id = v_uid
      AND game_id = p_game_id
      AND consumed_at IS NULL
      AND expires_at > now()
    ORDER BY started_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_elapsed := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_sess.started_at)));
      v_max_allowed := coalesce(v_sess.base_score, 0)::numeric
        + (v_elapsed * v_meta.max_rate_per_sec)
        + v_meta.burst_allowance;
      v_verified := LEAST(
        v_clean_score,
        GREATEST(v_prev_verified, v_sess.last_score, FLOOR(v_max_allowed)::bigint),
        v_meta.max_plausible_score
      );
    ELSE
      -- Sans session active ouverte, on ne peut pas augmenter verified_score au-delà de ce qui était déjà vérifié
      v_verified := LEAST(v_clean_score, v_prev_verified);
    END IF;
  ELSE
    v_verified := 0;
  END IF;

  INSERT INTO public.game_saves (user_id, game_id, state_json, summary, score, verified_score, updated_at)
  VALUES (v_uid, p_game_id, p_state_json, v_clean_summary, v_clean_score, v_verified, now())
  ON CONFLICT (user_id, game_id) DO UPDATE SET
    state_json     = EXCLUDED.state_json,
    summary        = EXCLUDED.summary,
    score          = EXCLUDED.score,
    verified_score = EXCLUDED.verified_score,
    updated_at     = now();

  RETURN jsonb_build_object('ok', true, 'verified_score', v_verified, 'updated_at', now());
END;
$$;

CREATE OR REPLACE FUNCTION public.load_game_state(p_game_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.game_saves%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT * INTO v_row
  FROM public.game_saves
  WHERE user_id = v_uid
    AND game_id = p_game_id
    AND updated_at > now() - interval '30 days';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  -- Amorce aussi toute session déjà ouverte sur ce jeu avec le score vérifié de la sauvegarde
  IF v_row.verified_score > 0 THEN
    UPDATE public.game_sessions
    SET base_score = GREATEST(base_score, v_row.verified_score),
        last_score = GREATEST(last_score, v_row.verified_score)
    WHERE user_id = v_uid
      AND game_id = p_game_id
      AND consumed_at IS NULL
      AND expires_at > now();
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'state_json', v_row.state_json,
    'summary', v_row.summary,
    'score', v_row.score,
    'updated_at', v_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_game_state(p_game_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  DELETE FROM public.game_saves
  WHERE user_id = v_uid AND game_id = p_game_id;

  -- Si une session vierge venait d'être amorcée avec base_score sans aucun point soumis, la remet à 0
  UPDATE public.game_sessions
  SET base_score = 0, last_score = 0
  WHERE user_id = v_uid
    AND game_id = p_game_id
    AND consumed_at IS NULL
    AND updates_count = 0;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.save_game_state(text, jsonb, text, bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.load_game_state(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clear_game_state(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_game_state(text, jsonb, text, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.load_game_state(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clear_game_state(text) TO authenticated;

-- Recharge immédiatement le cache d'API PostgREST pour que les nouveaux boutons Admin et sauvegardes marchent aussitôt !
NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- ÉTAPE 6 : RAPPORT DE CONTRÔLE (AFFICHE LES ÉVENTUELS AUTRES SCORES ABERRANTS)
-- ============================================================================
SELECT
  p.username,
  s.game_id,
  s.best_score,
  gm.min_plausible_score,
  gm.max_plausible_score,
  s.updated_at
FROM public.scores s
JOIN public.profiles p ON p.id = s.user_id
JOIN public.games_meta gm ON gm.game_id = s.game_id
WHERE s.best_score < gm.min_plausible_score
   OR s.best_score > gm.max_plausible_score
ORDER BY s.updated_at DESC;
