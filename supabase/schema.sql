-- ============================================================================
-- ARCADA — SCHÉMA POSTGRESQL, RLS, RPC ANTI-TRICHE & STORAGE SÉCURISÉ (SUPABASE)
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- ============================================================================

-- 1. Extension cryptographique (hachage bcrypt des codes de secours côté serveur)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Table des profils publics (1 ligne par joueur inscrit)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  avatar_url text,
  bio text NOT NULL DEFAULT '',
  country_code text NOT NULL DEFAULT 'FR',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT username_format_chk CHECK (username ~ '^[a-zA-Z0-9_-]{3,20}$'),
  CONSTRAINT bio_length_chk CHECK (char_length(bio) <= 160),
  CONSTRAINT country_code_chk CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT avatar_url_safe_chk CHECK (
    avatar_url IS NULL
    OR (
      char_length(avatar_url) <= 500
      AND avatar_url ~ '^https://gdbbytcliagphquojiyl\.supabase\.co/storage/v1/object/public/avatars/[0-9a-f-]{36}/avatar\.(png|jpeg|jpg)(\?t=[0-9]{1,16})?$'
    )
  )
);

-- Unicité stricte du pseudo insensible à la casse (empêche "Enzo" et "enzo")
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(username));

-- 3. Table privée des codes de secours (TOTALEMENT INACCESSIBLE au client)
CREATE TABLE IF NOT EXISTS public.account_recovery (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  recovery_code_hash text NOT NULL,
  failed_attempts int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Référentiel des mini-jeux classés (règles de tri + bornes anti-abus)
CREATE TABLE IF NOT EXISTS public.games_meta (
  game_id text PRIMARY KEY,
  is_ranked boolean NOT NULL DEFAULT true,
  sort_order text NOT NULL DEFAULT 'desc' CHECK (sort_order IN ('desc', 'asc')),
  score_unit text NOT NULL DEFAULT 'pts',
  min_plausible_score bigint NOT NULL DEFAULT 1,
  max_plausible_score bigint NOT NULL DEFAULT 10000000
);

INSERT INTO public.games_meta (game_id, is_ranked, sort_order, score_unit, min_plausible_score, max_plausible_score) VALUES
  ('rc-racing',          true,  'asc',  'cs',    500,  360000),
  ('rc-racing-stade8',   true,  'asc',  'cs',    500,  360000),
  ('rc-racing-desert',   true,  'asc',  'cs',    500,  360000),
  ('rc-racing-neoncity', true,  'asc',  'cs',    500,  360000),
  ('rc-racing-forest',   true,  'asc',  'cs',    500,  360000),
  ('rc-racing-clover',   true,  'asc',  'cs',    500,  360000),
  ('rc-racing-rainbow',  true,  'asc',  'cs',    500,  480000),
  ('space-invaders',  true,  'desc', 'pts',   1,    5000000),
  ('crossy-chicken',  true,  'desc', 'pts',   1,    100000),
  ('asteroids',       true,  'desc', 'pts',   1,    5000000),
  ('piano-tiles',     true,  'desc', 'pts',   1,    500000),
  ('jetpack-joyride', true,  'desc', 'm',     1,    1000000),
  ('joust',           true,  'desc', 'pts',   1,    5000000),
  ('missile-command', true,  'desc', 'pts',   1,    5000000),
  ('tempest',         true,  'desc', 'pts',   1,    5000000),
  ('tapper',          true,  'desc', 'pts',   1,    5000000),
  ('pang',            true,  'desc', 'pts',   1,    5000000),
  ('dig-dug',         true,  'desc', 'pts',   1,    5000000),
  ('horror-terminal', false, 'desc', 'pts',   0,    0),
  ('pacman',          true,  'desc', 'pts',   1,    5000000),
  ('snake',           true,  'desc', 'pts',   1,    50000),
  ('qbert',           true,  'desc', 'pts',   1,    5000000),
  ('roboulon',        true,  'desc', 'niv',   1,    10000),
  ('tetris',          true,  'desc', 'pts',   1,    5000000),
  ('sudoku',          true,  'desc', 'pts',   1,    100000),
  ('hangman',         true,  'desc', 'série', 1,    10000),
  ('chess',           true,  'desc', 'vict',  1,    10000),
  ('checkers',        true,  'desc', 'vict',  1,    10000),
  ('2048',            true,  'desc', 'pts',   2,    5000000),
  ('burgertime',      true,  'desc', 'pts',   1,    5000000),
  ('bubble-bobble',   true,  'desc', 'pts',   1,    5000000),
  ('snow-bros',       true,  'desc', 'pts',   1,    5000000),
  ('magma-slam',      true,  'desc', 'pts',   1,    5000000),
  ('astro-vac',       true,  'desc', 'pts',   1,    5000000),
  ('flappy-bird',     true,  'desc', 'pts',   1,    50000),
  ('platformer',      true,  'desc', 'niv',   1,    10000),
  ('dino-runner',     true,  'desc', 'pts',   1,    1000000),
  ('dungeon-rpg',     true,  'desc', 'pts',   1,    1000000),
  ('pong',            true,  'desc', 'pts',   1,    1000),
  ('breakout',        true,  'desc', 'pts',   1,    5000000),
  ('paperboy',        true,  'desc', 'pts',   1,    5000000),
  ('turbo-dash',      true,  'desc', 'pts',   1,    1000000),
  ('douane-express',  true,  'desc', 'pts',   1,    500000)
ON CONFLICT (game_id) DO UPDATE SET
  is_ranked = EXCLUDED.is_ranked,
  sort_order = EXCLUDED.sort_order,
  score_unit = EXCLUDED.score_unit,
  min_plausible_score = EXCLUDED.min_plausible_score,
  max_plausible_score = EXCLUDED.max_plausible_score;

-- 5. Table des meilleurs scores (1 ligne par joueur et par jeu)
CREATE TABLE IF NOT EXISTS public.scores (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL REFERENCES public.games_meta(game_id) ON DELETE CASCADE,
  best_score bigint NOT NULL CHECK (best_score >= 0),
  submissions_count int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id)
);

CREATE INDEX IF NOT EXISTS scores_game_desc_idx ON public.scores (game_id, best_score DESC, updated_at ASC);
CREATE INDEX IF NOT EXISTS scores_game_asc_idx  ON public.scores (game_id, best_score ASC, updated_at ASC);

-- ============================================================================
-- TRIGGERS DE PROTECTION & CRÉATION AUTOMATIQUE DU PROFIL
-- ============================================================================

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

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Empêche toute modification de id, username ou created_at via UPDATE direct
CREATE OR REPLACE FUNCTION public.protect_profile_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.username <> OLD.username OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Les champs id, username et created_at ne sont pas modifiables';
  END IF;
  -- Vérifie que l'avatar appartient strictement au bucket Supabase du projet et au dossier de cet utilisateur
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

DROP TRIGGER IF EXISTS trg_protect_profile_immutable ON public.profiles;
CREATE TRIGGER trg_protect_profile_immutable
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_immutable_fields();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — ZERO CONFIANCE CÔTÉ CLIENT
-- ============================================================================

ALTER TABLE public.profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games_meta       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scores           ENABLE ROW LEVEL SECURITY;

-- Révoquer les droits d'écriture dangereux par défaut
REVOKE ALL ON public.account_recovery FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.scores FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.games_meta FROM anon, authenticated;
REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;

-- Politiques PROFILES
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
CREATE POLICY "profiles_select_public"
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Politiques GAMES_META (lecture publique uniquement)
DROP POLICY IF EXISTS "games_meta_select_public" ON public.games_meta;
CREATE POLICY "games_meta_select_public"
  ON public.games_meta FOR SELECT
  USING (true);

-- Politiques SCORES (lecture publique uniquement — écriture UNIQUEMENT via RPC submit_score)
DROP POLICY IF EXISTS "scores_select_public" ON public.scores;
CREATE POLICY "scores_select_public"
  ON public.scores FOR SELECT
  USING (true);

-- ============================================================================
-- FONCTIONS RPC SÉCURISÉES
-- ============================================================================

-- A. Vérifier la disponibilité d'un pseudo (insensible à la casse)
CREATE OR REPLACE FUNCTION public.check_username_available(p_username text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_username ~ '^[a-zA-Z0-9_-]{3,20}$'
     AND NOT EXISTS (
       SELECT 1 FROM public.profiles WHERE lower(username) = lower(trim(p_username))
     );
$$;

-- B. Nombre total de joueurs inscrits
CREATE OR REPLACE FUNCTION public.get_total_players()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::bigint FROM public.profiles;
$$;

-- C. Enregistrer ou renouveler son code de secours (haché bcrypt côté serveur)
CREATE OR REPLACE FUNCTION public.set_recovery_code(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean text := upper(trim(coalesce(p_code, '')));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;
  IF char_length(v_clean) < 16 OR char_length(v_clean) > 40 THEN
    RAISE EXCEPTION 'Code de secours invalide';
  END IF;

  INSERT INTO public.account_recovery (user_id, recovery_code_hash, failed_attempts, locked_until, updated_at)
  VALUES (v_uid, crypt(v_clean, gen_salt('bf', 10)), 0, NULL, now())
  ON CONFLICT (user_id) DO UPDATE SET
    recovery_code_hash = EXCLUDED.recovery_code_hash,
    failed_attempts = 0,
    locked_until = NULL,
    updated_at = now();

  RETURN true;
END;
$$;

-- D. Vérifier un code de secours (UNIQUEMENT réservé au rôle service_role / Edge Function !)
CREATE OR REPLACE FUNCTION public.verify_and_rotate_recovery_code(
  p_username text,
  p_code text,
  p_new_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid;
  v_rec public.account_recovery%ROWTYPE;
  v_clean text := upper(trim(coalesce(p_code, '')));
  v_new   text := upper(trim(coalesce(p_new_code, '')));
BEGIN
  SELECT id INTO v_uid
  FROM public.profiles
  WHERE lower(username) = lower(trim(coalesce(p_username, '')));

  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  SELECT * INTO v_rec FROM public.account_recovery WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  IF v_rec.locked_until IS NOT NULL AND v_rec.locked_until > now() THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', v_rec.locked_until);
  END IF;

  IF v_rec.recovery_code_hash <> crypt(v_clean, v_rec.recovery_code_hash) THEN
    UPDATE public.account_recovery
    SET failed_attempts = failed_attempts + 1,
        locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
        updated_at = now()
    WHERE user_id = v_uid;
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  -- Code valide : rotation immédiate vers le nouveau code de secours à usage unique
  UPDATE public.account_recovery
  SET recovery_code_hash = crypt(v_new, gen_salt('bf', 10)),
      failed_attempts = 0,
      locked_until = NULL,
      updated_at = now()
  WHERE user_id = v_uid;

  RETURN jsonb_build_object('ok', true, 'user_id', v_uid);
END;
$$;

REVOKE ALL ON FUNCTION public.verify_and_rotate_recovery_code(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_rotate_recovery_code(text, text, text) TO service_role;

-- E. Soumission sécurisée d'un score (identifie l'utilisateur via auth.uid() côté serveur)
CREATE OR REPLACE FUNCTION public.submit_score(p_game_id text, p_score bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_meta public.games_meta%ROWTYPE;
  v_existing public.scores%ROWTYPE;
  v_is_better boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connecte-toi pour sauvegarder tes scores';
  END IF;

  SELECT * INTO v_meta FROM public.games_meta WHERE game_id = p_game_id;
  IF NOT FOUND OR NOT v_meta.is_ranked THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'unranked_game');
  END IF;

  IF p_score IS NULL OR p_score < v_meta.min_plausible_score OR p_score > v_meta.max_plausible_score THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'out_of_bounds');
  END IF;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, updated_at)
    VALUES (v_uid, p_game_id, p_score, 1, now());
    RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score);
  END IF;

  -- Anti-spam léger (cooldown 1 seconde entre 2 écritures)
  IF v_existing.updated_at > now() - interval '1 second' THEN
    RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score, 'reason', 'cooldown');
  END IF;

  IF v_meta.sort_order = 'asc' THEN
    v_is_better := p_score < v_existing.best_score;
  ELSE
    v_is_better := p_score > v_existing.best_score;
  END IF;

  IF v_is_better THEN
    UPDATE public.scores
    SET best_score = p_score,
        submissions_count = submissions_count + 1,
        updated_at = now()
    WHERE user_id = v_uid AND game_id = p_game_id;
    RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score);
  END IF;

  RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score);
END;
$$;

-- F. Classement mondial par mini-jeu (gère automatiquement DESC et ASC pour RC Racing)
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
  ORDER BY rank ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 50), 1), 100);
$$;

-- G. Classement général mondial (Score normalisé 0..1000 par jeu + moyenne lissée K = 5)
CREATE OR REPLACE FUNCTION public.get_global_leaderboard(p_limit int DEFAULT 100)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  bio text,
  games_played int,
  raw_avg int,
  global_score int
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH ranked_per_game AS (
    SELECT
      s.user_id,
      s.game_id,
      RANK() OVER (
        PARTITION BY s.game_id
        ORDER BY
          CASE WHEN m.sort_order = 'asc'  THEN s.best_score END ASC,
          CASE WHEN m.sort_order = 'desc' THEN s.best_score END DESC
      ) AS game_rank,
      COUNT(*) OVER (PARTITION BY s.game_id) AS game_players
    FROM public.scores s
    JOIN public.games_meta m ON m.game_id = s.game_id
    WHERE m.is_ranked = true
  ),
  normalized AS (
    SELECT
      user_id,
      game_id,
      ROUND(1000.0 * (game_players - game_rank + 1)::numeric / GREATEST(game_players, 1)) AS game_points
    FROM ranked_per_game
  ),
  aggregated AS (
    SELECT
      n.user_id,
      COUNT(*)::int AS games_played,
      ROUND(AVG(n.game_points))::int AS raw_avg,
      ROUND(SUM(n.game_points) / GREATEST(COUNT(*), 5))::int AS global_score
    FROM normalized n
    GROUP BY n.user_id
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY a.global_score DESC, a.games_played DESC, p.created_at ASC) AS rank,
    p.id AS user_id,
    p.username,
    p.avatar_url,
    p.country_code,
    p.bio,
    a.games_played,
    a.raw_avg,
    a.global_score
  FROM aggregated a
  JOIN public.profiles p ON p.id = a.user_id
  ORDER BY rank ASC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 100), 1), 200);
$$;

-- H. Fiche publique détaillée d'un joueur (profil + rang global + scores par jeu)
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
      )
      FROM public.profiles p WHERE p.id = p_user_id
    ),
    'global', (SELECT to_jsonb(g.*) FROM g),
    'scores', coalesce((SELECT jsonb_agg(to_jsonb(sc.*)) FROM sc), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.check_username_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_total_players() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_recovery_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_game_leaderboard(text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_public_card(uuid) TO anon, authenticated;

-- ============================================================================
-- STORAGE SÉCURISÉ POUR LES AVATARS (.PNG / .JPEG UNIQUEMENT, 512 Ko MAX)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  524288,
  ARRAY['image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 524288,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg'];

-- Lecture publique des avatars
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

-- Upload strictement isolé au dossier de l'utilisateur connecté (<uid>/avatar.png ou .jpeg)
DROP POLICY IF EXISTS "avatars_user_insert" ON storage.objects;
CREATE POLICY "avatars_user_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND name ~ ('^' || auth.uid()::text || '/avatar\.(png|jpeg|jpg)$')
  );

DROP POLICY IF EXISTS "avatars_user_update" ON storage.objects;
CREATE POLICY "avatars_user_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND name ~ ('^' || auth.uid()::text || '/avatar\.(png|jpeg|jpg)$')
  );

DROP POLICY IF EXISTS "avatars_user_delete" ON storage.objects;
CREATE POLICY "avatars_user_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
