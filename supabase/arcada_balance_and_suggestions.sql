-- À exécuter après suggestions_and_chat_v2.sql et void_ranked.sql.
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx ON public.profiles (lower(username));

CREATE TABLE IF NOT EXISTS public.suggestion_submissions (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, sent_at)
);
ALTER TABLE public.suggestion_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.suggestion_submissions FROM PUBLIC, anon, authenticated;

INSERT INTO public.suggestion_submissions (user_id, sent_at)
SELECT user_id, created_at FROM public.suggestions WHERE created_at >= now() - interval '2 days'
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_suggestion(p_title text, p_body text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_title      text := btrim(regexp_replace(COALESCE(p_title, ''), '\s+', ' ', 'g'));
  v_body       text := btrim(regexp_replace(COALESCE(p_body, ''), E'\r\n', E'\n', 'g'));
  v_last_at    timestamptz;
  v_daily_cnt  int;
  v_now        timestamptz;
  v_day_start  timestamptz;
  v_ban        text;
  v_ban_until  timestamptz;
  v_new_id     bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise pour publier une suggestion.';
  END IF;

  SELECT COALESCE(ban_type, 'none'), ban_until INTO v_ban, v_ban_until
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable.';
  END IF;

  IF v_ban IN ('permanent', 'temporary') AND public.is_ban_active(v_ban, v_ban_until) THEN
    RAISE EXCEPTION 'Action impossible : ton compte est suspendu.';
  END IF;

  IF char_length(v_title) < 4 OR char_length(v_title) > 80 THEN
    RAISE EXCEPTION 'Le titre est obligatoire (entre 4 et 80 caractères).';
  END IF;

  IF char_length(v_body) < 15 OR char_length(v_body) > 500 THEN
    RAISE EXCEPTION 'L''explication est obligatoire (entre 15 et 500 caractères).';
  END IF;

  -- Les envois concurrents du même compte sont traités l’un après l’autre.
  PERFORM pg_advisory_xact_lock(hashtextextended('arcada:suggestions:' || v_uid::text, 0));
  v_now := clock_timestamp();
  v_day_start := date_trunc('day', v_now AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris';

  SELECT MAX(sent_at), COUNT(*) FILTER (WHERE sent_at >= v_day_start)
    INTO v_last_at, v_daily_cnt
  FROM public.suggestion_submissions
  WHERE user_id = v_uid;

  IF v_daily_cnt >= 3 THEN
    RAISE EXCEPTION 'Limite atteinte : maximum 3 suggestions par jour (remise à zéro à minuit, heure de Paris).';
  END IF;
  IF v_last_at > v_now - interval '3 hours' THEN
    RAISE EXCEPTION 'Patiente 3 heures entre deux suggestions.';
  END IF;

  -- Conserve les envois récents même si la suggestion est ensuite supprimée.
  DELETE FROM public.suggestion_submissions
  WHERE user_id = v_uid AND sent_at < v_now - interval '2 days';
  INSERT INTO public.suggestion_submissions (user_id, sent_at) VALUES (v_uid, v_now);

  INSERT INTO public.suggestions (user_id, title, body, created_at)
  VALUES (v_uid, v_title, v_body, v_now)
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_suggestion(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_suggestion(text, text) TO authenticated;

INSERT INTO public.game_rank_thresholds
  (game_id, is_asc, t_bronze, t_argent, t_or, t_diamant, t_emeraude, t_champion, t_apex, t_arcadien)
VALUES
  ('pong', false, 1, 2, 3, 4, 5, 7, 9, 10),
  ('pacman', false, 800, 2000, 4200, 8500, 15000, 25000, 38000, 50000),
  ('pang', false, 12500, 35000, 80000, 160000, 300000, 500000, 780000, 1000000)
ON CONFLICT (game_id) DO UPDATE SET
  t_bronze = EXCLUDED.t_bronze, t_argent = EXCLUDED.t_argent, t_or = EXCLUDED.t_or,
  t_diamant = EXCLUDED.t_diamant, t_emeraude = EXCLUDED.t_emeraude,
  t_champion = EXCLUDED.t_champion, t_apex = EXCLUDED.t_apex, t_arcadien = EXCLUDED.t_arcadien;

UPDATE public.games_meta SET score_unit = 'pts' WHERE game_id = 'jetpack-joyride';

COMMIT;
