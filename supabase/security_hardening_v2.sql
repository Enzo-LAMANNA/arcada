-- ============================================================================
-- ARCADA — SÉCURITÉ V2 : ANTI-TRICHE AVANCÉ, FILTRE GROS MOTS, BAN / SHADOW-BAN
-- ADMIN (Intakk_II), SUPPRESSION DE PROFIL & PROTECTION MAXIMALE DE LA BD
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % SÛR : ne supprime ni ne modifie AUCUN joueur ni AUCUN score existant !
-- ============================================================================

-- 1. COLONNES DE MODÉRATION (BAN / BAN TEMPORAIRE / SHADOW BAN) SUR public.profiles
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

-- Protection colonne-par-colonne : révoque SELECT/UPDATE globaux et autorise UNIQUEMENT les colonnes publiques !
-- Aucun client (ni même un joueur shadow-banni) ne peut lire ou modifier ban_type / ban_until / ban_reason / banned_at directement.
REVOKE SELECT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, username, avatar_url, bio, country_code, created_at, updated_at) ON public.profiles TO anon, authenticated;
GRANT UPDATE (avatar_url, bio, country_code) ON public.profiles TO authenticated;

-- 2. FONCTIONS UTILITAIRES : ADMIN & STATUT BAN ACTIF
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

-- 3. FILTRE ANTI-GROS-MOTS / INSULTES SUR LES PSEUDOS (FR + EN + LEETSPEAK)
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
    -- Français (insultes, grossièretés, propos haineux)
    'connard', 'connasse', 'salope', 'salopard', 'putain', 'pute', 'encule', 'enculer',
    'fdp', 'filsdepute', 'ntm', 'niquetamere', 'nique', 'niker', 'batard', 'batar',
    'merde', 'merdeux', 'couille', 'couillon', 'bite', 'bites', 'chatte', 'chier',
    'chiant', 'branleur', 'branleuse', 'branlette', 'pd', 'pede', 'pedale', 'tapette',
    'gouine', 'negre', 'negro', 'bougnoule', 'bicot', 'youpin', 'feuj', 'chintok',
    'bamboula', 'raton', 'salejuif', 'salearabe', 'salenoir', 'hitler', 'nazi', 'nazie',
    'shoah', 'gestapo', 'ku klux', 'kkk', 'viol', 'violeur', 'pedophile', 'pedo',
    'suceur', 'suceuse', 'sodomie', 'sodomite', 'tarlouze', 'fiotte', 'bouffon',
    'trouduc', 'trouducul', 'cul', 'bordel', 'foutre', 'fouteur', 'grossepute',
    'petasse', 'pouffiasse', 'garce', 'clochard', 'mongolien', 'triso', 'attarde',
    'debile', 'cretin', 'imbe', 'enfoire', 'ordure', 'fumier', 'crevard', 'raclure',
    'zob', 'zobi', 'zebi', 'zizi', 'teub', 'teube', 'chibre', 'quequette', 'nichon',
    'seins', 'porn', 'porno', 'xnxx', 'xvideos', 'onlyfans', 'sex', 'sexe',
    -- Anglais (insultes & slurs)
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

  -- Normalisation leetspeak (0->o, 1->i, 3->e, 4->a, 5->s, 7->t, 8->b) + minuscules
  v_norm := lower(trim(p_username));
  v_norm := translate(v_norm, '0134578@$', 'oieastbas');
  -- Version sans séparateurs (_ et -) pour bloquer "f_d_p" ou "p-u-t-e"
  v_compact := regexp_replace(v_norm, '[^a-z]', '', 'g');

  -- Réduit les lettres répétées 3+ fois ("puuuute" -> "pute")
  v_compact := regexp_replace(v_compact, '(.)\1{2,}', '\1', 'g');

  FOREACH v_bad IN ARRAY v_words LOOP
    v_bad := regexp_replace(v_bad, '[^a-z]', '', 'g');
    IF char_length(v_bad) <= 3 THEN
      -- Pour les mots très courts (fdp, ntm, pd, cul, sex, kkk, kys, fag), correspondance exacte ou délimitée par _ / - / chiffres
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

-- Mise à jour de check_username_available pour refuser les gros mots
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

-- Mise à jour du trigger handle_new_user pour bloquer les gros mots côté serveur même si le client est contourné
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

-- 4. TRIGGER PROFILES ULTRA-VERROUILLÉ (protège aussi les colonnes ban_*)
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
    -- Un joueur normal ne peut JAMAIS modifier son statut de ban !
    IF NEW.ban_type IS DISTINCT FROM OLD.ban_type
       OR NEW.ban_until IS DISTINCT FROM OLD.ban_until
       OR NEW.ban_reason IS DISTINCT FROM OLD.ban_reason
       OR NEW.banned_at IS DISTINCT FROM OLD.banned_at THEN
      RAISE EXCEPTION 'Modification des champs de modération interdite';
    END IF;

    -- Un joueur banni (ban visible actif) ne peut plus modifier son profil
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

-- 5. ANTI-TRICHE SERVEUR V2 : SAUT MAXIMUM PAR ÉTAPE + VÉLOCITÉ RESSERRÉE
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS max_step_jump bigint NOT NULL DEFAULT 3000;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS last_score bigint NOT NULL DEFAULT 0;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS last_update_at timestamptz;
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS updates_count int NOT NULL DEFAULT 0;

-- Bornes strictes & réalistes (empêche l'injection 0 -> 3000 en 1 clic sur Crossy Chicken ou tout autre jeu !)
INSERT INTO public.games_meta (
  game_id, is_ranked, sort_order, score_unit,
  min_plausible_score, max_plausible_score,
  min_duration_sec, max_rate_per_sec, burst_allowance, max_step_jump
) VALUES
  ('rc-racing',          true,  'asc',  'cs',    2200,  360000, 18, 1000,   0,    500000),
  ('rc-racing-stade8',   true,  'asc',  'cs',    2200,  360000, 18, 1000,   0,    500000),
  ('rc-racing-desert',   true,  'asc',  'cs',    2500,  360000, 20, 1000,   0,    500000),
  ('rc-racing-neoncity', true,  'asc',  'cs',    2800,  360000, 22, 1000,   0,    500000),
  ('rc-racing-forest',   true,  'asc',  'cs',    3000,  360000, 24, 1000,   0,    500000),
  ('rc-racing-clover',   true,  'asc',  'cs',    3100,  360000, 25, 1000,   0,    500000),
  ('rc-racing-rainbow',  true,  'asc',  'cs',    3600,  480000, 30, 1000,   0,    500000),
  ('crossy-chicken',     true,  'desc', 'pts',   1,     2500,   3,  4.2,    12,   140),
  ('snake',              true,  'desc', 'pts',   1,     1200,   3,  2.8,    8,    90),
  ('flappy-bird',        true,  'desc', 'pts',   1,     800,    3,  1.5,    3,    35),
  ('pong',               true,  'desc', 'pts',   1,     50,     5,  0.8,    3,    12),
  ('piano-tiles',        true,  'desc', 'pts',   1,     100000, 3,  240,    180,  3200),
  ('jetpack-joyride',    true,  'desc', 'm',     1,     120000, 3,  110,    150,  2400),
  ('dino-runner',        true,  'desc', 'pts',   1,     80000,  3,  140,    120,  2500),
  ('turbo-dash',         true,  'desc', 'pts',   1,     150000, 3,  280,    200,  4500),
  ('space-invaders',     true,  'desc', 'pts',   1,     300000, 3,  650,    350,  10000),
  ('asteroids',          true,  'desc', 'pts',   1,     400000, 3,  900,    500,  14000),
  ('breakout',           true,  'desc', 'pts',   1,     350000, 3,  900,    500,  14000),
  ('pacman',             true,  'desc', 'pts',   1,     400000, 3,  1100,   600,  16000),
  ('tetris',             true,  'desc', 'pts',   1,     500000, 3,  1400,   1000, 22000),
  ('2048',               true,  'desc', 'pts',   2,     500000, 3,  1200,   800,  35000),
  ('sudoku',             true,  'desc', 'pts',   1,     60000,  8,  300,    1500, 60000),
  ('hangman',            true,  'desc', 'série', 1,     200,    3,  1.2,    3,    15),
  ('chess',              true,  'desc', 'vict',  1,     200,    10, 0.5,    2,    5),
  ('checkers',           true,  'desc', 'vict',  1,     200,    10, 0.5,    2,    5),
  ('roboulon',           true,  'desc', 'niv',   1,     200,    3,  1.2,    3,    12),
  ('platformer',         true,  'desc', 'niv',   1,     150,    3,  1.2,    3,    12),
  ('dungeon-rpg',        true,  'desc', 'pts',   1,     120000, 3,  450,    300,  8000),
  ('douane-express',     true,  'desc', 'pts',   1,     250000, 3,  700,    400,  12000),
  ('tapper',             true,  'desc', 'pts',   1,     600000, 3,  1600,   1000, 25000),
  ('paperboy',           true,  'desc', 'pts',   1,     600000, 3,  1600,   1000, 25000),
  ('qbert',              true,  'desc', 'pts',   1,     600000, 3,  1600,   1000, 25000),
  ('dig-dug',            true,  'desc', 'pts',   1,     600000, 3,  1600,   1000, 25000),
  ('burgertime',         true,  'desc', 'pts',   1,     600000, 3,  1600,   1000, 25000),
  ('joust',              true,  'desc', 'pts',   1,     800000, 3,  2000,   1200, 30000),
  ('missile-command',    true,  'desc', 'pts',   1,     800000, 3,  2000,   1200, 30000),
  ('pang',               true,  'desc', 'pts',   1,     900000, 3,  2400,   1500, 35000),
  ('tempest',            true,  'desc', 'pts',   1,     1200000,3,  2800,   1800, 45000),
  ('bubble-bobble',      true,  'desc', 'pts',   1,     1500000,3,  4500,   3000, 65000),
  ('snow-bros',          true,  'desc', 'pts',   1,     1500000,3,  4500,   3000, 65000),
  ('magma-slam',         true,  'desc', 'pts',   1,     1500000,3,  4500,   3000, 65000),
  ('astro-vac',          true,  'desc', 'pts',   1,     1500000,3,  4500,   3000, 65000),
  ('horror-terminal',    false, 'desc', 'pts',   0,     0,      0,  0,      0,    0)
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

-- 6. RPC submit_score V2 (BAN + SHADOW BAN + SESSION + VÉLOCITÉ + PROGRESSION CONTINUE)
DROP FUNCTION IF EXISTS public.submit_score(text, bigint);

CREATE OR REPLACE FUNCTION public.submit_score(
  p_game_id text,
  p_score bigint,
  p_session_id uuid DEFAULT NULL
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
  v_existing public.scores%ROWTYPE;
  v_session public.game_sessions%ROWTYPE;
  v_elapsed numeric := 0;
  v_max_allowed numeric := 0;
  v_recent_writes int := 0;
  v_is_better boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connecte-toi pour sauvegarder tes scores';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'no_profile');
  END IF;

  -- Gestion des joueurs bannis & shadow-bannis
  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    IF v_prof.ban_type = 'shadow' THEN
      -- Shadow ban : fait croire que la sauvegarde a réussi mais n'écrit RIEN en base !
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

  IF p_session_id IS NULL THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'session_required');
  END IF;

  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = p_session_id
    AND user_id = v_uid
    AND game_id = p_game_id
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'invalid_session');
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
    IF p_score::numeric > v_max_allowed THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_rate');
    END IF;

    -- Anti-injection directe : impossible de passer de 0 à 3000 d'un seul coup sans checkpoints progressifs !
    IF (p_score - v_session.last_score) > v_meta.max_step_jump THEN
      RETURN jsonb_build_object('saved', false, 'reason', 'implausible_jump');
    END IF;
  END IF;

  -- Met à jour le point de passage progressif de la session
  UPDATE public.game_sessions
  SET last_score = GREATEST(last_score, p_score),
      last_update_at = now(),
      updates_count = updates_count + 1
  WHERE id = v_session.id;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;

  IF FOUND THEN
    IF v_meta.sort_order = 'asc' THEN
      v_is_better := p_score < v_existing.best_score;
    ELSE
      v_is_better := p_score > v_existing.best_score;
    END IF;

    -- Si ce n'est qu'un checkpoint intermédiaire (pas encore un nouveau record), on valide sans toucher à public.scores
    IF NOT v_is_better THEN
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'checkpoint', true);
    END IF;

    IF v_existing.updated_at > now() - interval '1.5 seconds' THEN
      RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'reason', 'cooldown');
    END IF;
  END IF;

  -- Rate-limit global anti-bot : max 25 nouveaux records enregistrés sur 5 minutes
  DELETE FROM public.score_rate_log WHERE user_id = v_uid AND created_at < now() - interval '15 minutes';
  SELECT count(*)::int INTO v_recent_writes
  FROM public.score_rate_log
  WHERE user_id = v_uid AND created_at > now() - interval '5 minutes';

  IF v_recent_writes >= 25 THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'rate_limited');
  END IF;

  IF NOT FOUND THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, updated_at)
    VALUES (v_uid, p_game_id, p_score, 1, now());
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

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid) TO authenticated;

-- 7. RPC : STATUT DE BAN DU JOUEUR CONNECTÉ (NE RÉVÈLE JAMAIS LE SHADOW BAN !)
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
  IF NOT FOUND THEN
    RETURN jsonb_build_object('banned', false, 'ban_type', 'none');
  END IF;

  -- Shadow ban totalement invisible pour le joueur concerné
  IF v_prof.ban_type = 'shadow' THEN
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

-- 8. RPC ADMIN UNIQUEMENT (Intakk_II) : BANNIR / SHADOW-BAN / DÉBANNIR / EFFACER SCORES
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
    SET ban_type = 'none',
        ban_until = NULL,
        ban_reason = '',
        banned_at = NULL
    WHERE id = p_target_user_id;
  ELSE
    UPDATE public.profiles
    SET ban_type = v_clean_type,
        ban_until = v_until,
        ban_reason = v_reason,
        banned_at = now()
    WHERE id = p_target_user_id;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Joueur introuvable';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', p_target_user_id,
    'ban_type', v_clean_type,
    'ban_until', v_until,
    'ban_reason', v_reason
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_bans()
RETURNS TABLE (
  user_id uuid,
  ban_type text,
  ban_until timestamptz,
  ban_reason text,
  banned_at timestamptz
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

  DELETE FROM public.scores
  WHERE user_id = p_target_user_id AND game_id = p_game_id;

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

-- 9. RPC SUPPRESSION DÉFINITIVE DE SON PROPRE PROFIL (EXIGE LA PHRASE EXACTE)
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

  -- Supprime l'utilisateur dans auth.users (cascade automatique sur profiles, scores, account_recovery, game_sessions, score_rate_log)
  DELETE FROM auth.users WHERE id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte introuvable';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account(text) TO authenticated;

-- 10. MASQUER LES JOUEURS BANNIS & SHADOW-BANNIS DES CLASSEMENTS PUBLICS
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
    -- Un joueur shadow-banni se voit encore lui-même (pour ne pas deviner son shadow ban), mais personne d'autre ne le voit !
    AND NOT (p.ban_type = 'shadow' AND p.id = auth.uid())
    -- L'Admin voit tous les comptes pour pouvoir gérer & débannir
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

-- Mise à jour de get_player_public_card : inclut les infos de ban UNIQUEMENT si l'appelant est l'Admin (Intakk_II)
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
    SELECT
      s.game_id,
      s.best_score,
      m.score_unit,
      m.sort_order,
      s.updated_at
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
