-- ============================================================================
-- ARCADA — DURCISSEMENT DE SÉCURITÉ SUPABASE (ANTI-PENTEST / ANTI-TRICHE)
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % SÛR : ne supprime ni ne modifie AUCUN joueur ni AUCUN score existant !
-- ============================================================================

-- 1. VERROUILLAGE STRICT DE avatar_url SUR TON DOMAINE SUPABASE UNIQUEMENT (anti IP-logger)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS avatar_url_safe_chk;
ALTER TABLE public.profiles
  ADD CONSTRAINT avatar_url_safe_chk CHECK (
    avatar_url IS NULL
    OR (
      char_length(avatar_url) <= 500
      AND avatar_url ~ '^https://gdbbytcliagphquojiyl\.supabase\.co/storage/v1/object/public/avatars/[0-9a-f-]{36}/avatar\.(png|jpeg|jpg)(\?t=[0-9]{1,16})?$'
    )
  );

-- 2. TRIGGER RENFORCÉ : protège id, username, created_at, domaine avatar et nettoie la bio
CREATE OR REPLACE FUNCTION public.protect_profile_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.username <> OLD.username OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Les champs id, username et created_at ne sont pas modifiables';
  END IF;

  IF NEW.avatar_url IS NOT NULL AND NEW.avatar_url !~ (
    '^https://gdbbytcliagphquojiyl\.supabase\.co/storage/v1/object/public/avatars/'
    || OLD.id::text
    || '/avatar\.(png|jpeg|jpg)(\?t=[0-9]{1,16})?$'
  ) THEN
    RAISE EXCEPTION 'URL d''avatar non autorisée pour ce compte';
  END IF;

  -- Nettoie les chevrons HTML et caractères de contrôle invisibles dans la bio
  NEW.bio := left(trim(regexp_replace(coalesce(NEW.bio, ''), '[<>\x00-\x1F\x7F]', '', 'g')), 160);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 3. COLONNES ANTI-TRICHE (DURÉE MINIMALE & VITESSE MAX DE SCORE) SUR games_meta
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS min_duration_sec int NOT NULL DEFAULT 3;
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS max_rate_per_sec numeric NOT NULL DEFAULT 2500;
ALTER TABLE public.games_meta ADD COLUMN IF NOT EXISTS burst_allowance bigint NOT NULL DEFAULT 500;

-- Bornes plausibles resserrées + ajout des 6 cartes RC Racing & Douane Express
INSERT INTO public.games_meta (
  game_id, is_ranked, sort_order, score_unit,
  min_plausible_score, max_plausible_score,
  min_duration_sec, max_rate_per_sec, burst_allowance
) VALUES
  ('rc-racing',          true,  'asc',  'cs',    2200,  360000, 18, 1000,   0),
  ('rc-racing-stade8',   true,  'asc',  'cs',    2200,  360000, 18, 1000,   0),
  ('rc-racing-desert',   true,  'asc',  'cs',    2500,  360000, 20, 1000,   0),
  ('rc-racing-neoncity', true,  'asc',  'cs',    2800,  360000, 22, 1000,   0),
  ('rc-racing-forest',   true,  'asc',  'cs',    3000,  360000, 24, 1000,   0),
  ('rc-racing-clover',   true,  'asc',  'cs',    3100,  360000, 25, 1000,   0),
  ('rc-racing-rainbow',  true,  'asc',  'cs',    3600,  480000, 30, 1000,   0),
  ('space-invaders',     true,  'desc', 'pts',   1,     350000, 3,  800,    400),
  ('crossy-chicken',     true,  'desc', 'pts',   1,     3000,   2,  12,     15),
  ('asteroids',          true,  'desc', 'pts',   1,     500000, 3,  1200,   600),
  ('piano-tiles',        true,  'desc', 'pts',   1,     120000, 2,  450,    300),
  ('jetpack-joyride',    true,  'desc', 'm',     1,     150000, 3,  350,    250),
  ('joust',              true,  'desc', 'pts',   1,     1000000,3,  2500,   1500),
  ('missile-command',    true,  'desc', 'pts',   1,     1000000,3,  2500,   1500),
  ('tempest',            true,  'desc', 'pts',   1,     1500000,3,  3500,   2000),
  ('tapper',             true,  'desc', 'pts',   1,     800000, 3,  2200,   1200),
  ('pang',               true,  'desc', 'pts',   1,     1200000,3,  3000,   1800),
  ('dig-dug',            true,  'desc', 'pts',   1,     800000, 3,  2200,   1200),
  ('horror-terminal',    false, 'desc', 'pts',   0,     0,      0,  0,      0),
  ('pacman',             true,  'desc', 'pts',   1,     500000, 3,  1400,   800),
  ('snake',              true,  'desc', 'pts',   1,     1500,   2,  10,     15),
  ('qbert',              true,  'desc', 'pts',   1,     800000, 3,  2200,   1200),
  ('roboulon',           true,  'desc', 'niv',   1,     250,    3,  2,      4),
  ('tetris',             true,  'desc', 'pts',   1,     600000, 3,  1800,   1000),
  ('sudoku',             true,  'desc', 'pts',   1,     60000,  5,  300,    600),
  ('hangman',            true,  'desc', 'série', 1,     300,    3,  2,      3),
  ('chess',              true,  'desc', 'vict',  1,     300,    8,  1,      2),
  ('checkers',           true,  'desc', 'vict',  1,     300,    8,  1,      2),
  ('2048',               true,  'desc', 'pts',   2,     600000, 3,  1500,   800),
  ('burgertime',         true,  'desc', 'pts',   1,     800000, 3,  2200,   1200),
  ('bubble-bobble',      true,  'desc', 'pts',   1,     2000000,3,  6000,   4000),
  ('snow-bros',          true,  'desc', 'pts',   1,     2000000,3,  6000,   4000),
  ('magma-slam',         true,  'desc', 'pts',   1,     2000000,3,  6000,   4000),
  ('astro-vac',          true,  'desc', 'pts',   1,     2000000,3,  6000,   4000),
  ('flappy-bird',        true,  'desc', 'pts',   1,     1200,   2,  6,      6),
  ('platformer',         true,  'desc', 'niv',   1,     200,    3,  2,      4),
  ('dino-runner',        true,  'desc', 'pts',   1,     80000,  2,  250,    200),
  ('dungeon-rpg',        true,  'desc', 'pts',   1,     120000, 3,  600,    400),
  ('pong',               true,  'desc', 'pts',   1,     150,    3,  3,      5),
  ('breakout',           true,  'desc', 'pts',   1,     400000, 3,  1200,   600),
  ('paperboy',           true,  'desc', 'pts',   1,     800000, 3,  2200,   1200),
  ('turbo-dash',         true,  'desc', 'pts',   1,     200000, 2,  550,    350),
  ('douane-express',     true,  'desc', 'pts',   1,     300000, 3,  900,    500)
ON CONFLICT (game_id) DO UPDATE SET
  is_ranked           = EXCLUDED.is_ranked,
  sort_order          = EXCLUDED.sort_order,
  score_unit          = EXCLUDED.score_unit,
  min_plausible_score = EXCLUDED.min_plausible_score,
  max_plausible_score = EXCLUDED.max_plausible_score,
  min_duration_sec    = EXCLUDED.min_duration_sec,
  max_rate_per_sec    = EXCLUDED.max_rate_per_sec,
  burst_allowance     = EXCLUDED.burst_allowance;

-- 4. TABLES PRIVÉES DE SESSIONS DE JEU & RATE-LIMIT ANTI-SPAM (INACCESSIBLES AU CLIENT)
CREATE TABLE IF NOT EXISTS public.game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL REFERENCES public.games_meta(game_id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '4 hours')
);
CREATE INDEX IF NOT EXISTS game_sessions_user_game_idx ON public.game_sessions (user_id, game_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.score_rate_log (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  submitted_score bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS score_rate_log_user_time_idx ON public.score_rate_log (user_id, created_at DESC);

ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_rate_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_sessions FROM anon, authenticated;
REVOKE ALL ON public.score_rate_log FROM anon, authenticated;

-- 5. RPC : DÉMARRER UNE SESSION HORODATÉE CÔTÉ SERVEUR AVANT DE JOUER
CREATE OR REPLACE FUNCTION public.start_game_session(p_game_id text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_recent int;
  v_sid uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.games_meta WHERE game_id = p_game_id AND is_ranked = true) THEN
    RETURN NULL;
  END IF;

  -- Nettoyage des vieilles sessions expirées de ce joueur
  DELETE FROM public.game_sessions WHERE user_id = v_uid AND expires_at < now();

  -- Anti-flood : max 60 nouvelles sessions par heure par joueur
  SELECT count(*)::int INTO v_recent
  FROM public.game_sessions
  WHERE user_id = v_uid AND started_at > now() - interval '1 hour';

  IF v_recent >= 60 THEN
    -- Réutilise la dernière session valide pour ce jeu si elle existe
    SELECT id INTO v_sid
    FROM public.game_sessions
    WHERE user_id = v_uid AND game_id = p_game_id AND expires_at > now()
    ORDER BY started_at DESC
    LIMIT 1;
    RETURN v_sid;
  END IF;

  INSERT INTO public.game_sessions (user_id, game_id)
  VALUES (v_uid, p_game_id)
  RETURNING id INTO v_sid;

  RETURN v_sid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.start_game_session(text) TO authenticated;

-- 6. RPC : submit_score DURCIE (SESSION SERVEUR + VÉLOCITÉ + ANTI-SPAM GLOBAL)
-- Supprime l'ancienne surcharge 2 paramètres pour empêcher tout contournement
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

  SELECT * INTO v_meta FROM public.games_meta WHERE game_id = p_game_id;
  IF NOT FOUND OR NOT v_meta.is_ranked THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'unranked_game');
  END IF;

  IF p_score IS NULL OR p_score < v_meta.min_plausible_score OR p_score > v_meta.max_plausible_score THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'out_of_bounds');
  END IF;

  -- Vérification obligatoire d'une session serveur authentique pour ce joueur et ce jeu
  IF p_session_id IS NULL THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'session_required');
  END IF;

  SELECT * INTO v_session
  FROM public.game_sessions
  WHERE id = p_session_id
    AND user_id = v_uid
    AND game_id = p_game_id
    AND expires_at > now();

  IF NOT FOUND THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'invalid_session');
  END IF;

  v_elapsed := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_session.started_at)));

  -- Vérification de plausibilité temporelle (empêche les scores instantanés via script)
  IF v_meta.sort_order = 'asc' THEN
    -- Chrono course (en centièmes) : impossible de finir plus vite que le temps réellement écoulé !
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
  END IF;

  -- Rate-limit global anti-bot : max 25 nouveaux records sauvegardés sur 5 minutes
  DELETE FROM public.score_rate_log WHERE user_id = v_uid AND created_at < now() - interval '15 minutes';
  SELECT count(*)::int INTO v_recent_writes
  FROM public.score_rate_log
  WHERE user_id = v_uid AND created_at > now() - interval '5 minutes';

  IF v_recent_writes >= 25 THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'rate_limited');
  END IF;

  SELECT * INTO v_existing FROM public.scores WHERE user_id = v_uid AND game_id = p_game_id FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, updated_at)
    VALUES (v_uid, p_game_id, p_score, 1, now());
    INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
    RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score);
  END IF;

  -- Cooldown par jeu : 1,5 seconde entre 2 écritures
  IF v_existing.updated_at > now() - interval '1.5 seconds' THEN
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
    INSERT INTO public.score_rate_log (user_id, game_id, submitted_score) VALUES (v_uid, p_game_id, p_score);
    RETURN jsonb_build_object('saved', true, 'is_new_best', true, 'best_score', p_score);
  END IF;

  RETURN jsonb_build_object('saved', false, 'is_new_best', false, 'best_score', v_existing.best_score);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, bigint, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, bigint, uuid) TO authenticated;
