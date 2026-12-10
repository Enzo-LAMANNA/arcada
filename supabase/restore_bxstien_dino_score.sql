-- Après vérification du record historique par le propriétaire du classement.
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT id INTO STRICT v_user_id FROM public.profiles WHERE lower(username) = 'bxstien';
  INSERT INTO public.scores (user_id, game_id, best_score)
  VALUES (v_user_id, 'dino-runner', 6862)
  ON CONFLICT (user_id, game_id) DO UPDATE
    SET best_score = EXCLUDED.best_score, updated_at = now()
    WHERE public.scores.best_score < EXCLUDED.best_score;
END;
$$;
