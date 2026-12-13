-- ============================================================================
-- ARCADA — Vague 4B : Scores séparés par difficulté (Solo) + Arcoins Online
-- Migration idempotente — NE SUPPRIME AUCUN COMPTE, TROPHÉE NI SCORE EXISTANT.
-- ============================================================================

-- 1. Ajout des 12 game_id par difficulté dans games_meta (Échecs, Dames, Sudoku, Pong)
-- Les anciens scores (chess, checkers, sudoku, pong) restent intacts en base.
INSERT INTO public.games_meta (game_id, name, sort_order, score_unit, is_ranked)
VALUES
  ('chess-easy',      'Les Échecs — Facile',     'desc', 'vict', true),
  ('chess-medium',    'Les Échecs — Moyen',      'desc', 'vict', true),
  ('chess-hard',      'Les Échecs — Difficile',  'desc', 'vict', true),
  ('checkers-easy',   'Les Dames — Facile',      'desc', 'vict', true),
  ('checkers-medium', 'Les Dames — Moyen',       'desc', 'vict', true),
  ('checkers-hard',   'Les Dames — Difficile',   'desc', 'vict', true),
  ('sudoku-easy',     'Sudoku — Facile',         'desc', 'pts',  true),
  ('sudoku-medium',   'Sudoku — Moyen',          'desc', 'pts',  true),
  ('sudoku-hard',     'Sudoku — Difficile',      'desc', 'pts',  true),
  ('pong-easy',       'Pong — Facile',           'desc', 'pts',  true),
  ('pong-medium',     'Pong — Moyen',            'desc', 'pts',  true),
  ('pong-hard',       'Pong — Difficile',        'desc', 'pts',  true)
ON CONFLICT (game_id) DO UPDATE
SET
  name = EXCLUDED.name,
  sort_order = EXCLUDED.sort_order,
  score_unit = EXCLUDED.score_unit,
  is_ranked = EXCLUDED.is_ranked;

-- 2. Table de déduplication / anti-spam pour les récompenses Arcoins en Mode Online
CREATE TABLE IF NOT EXISTS public.online_arcoin_claims (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  match_id text NOT NULL,
  duration_sec integer NOT NULL,
  awarded integer NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, match_id)
);

CREATE INDEX IF NOT EXISTS idx_online_arcoin_claims_user_time
  ON public.online_arcoin_claims (user_id, claimed_at DESC);

ALTER TABLE public.online_arcoin_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own online arcoin claims" ON public.online_arcoin_claims;
CREATE POLICY "Users view own online arcoin claims"
  ON public.online_arcoin_claims
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 3. RPC sécurisé : crédite des Arcoins de participation pour un match Online (>= 15 s)
-- Ne touche JAMAIS à la table scores ni aux classements !
CREATE OR REPLACE FUNCTION public.award_online_arcoins(
  p_game_id text,
  p_match_id text,
  p_duration_sec integer,
  p_amount integer DEFAULT 15
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_game text := lower(trim(coalesce(p_game_id, '')));
  v_match text := trim(coalesce(p_match_id, ''));
  v_dur integer := coalesce(p_duration_sec, 0);
  v_amt integer := greatest(5, least(35, coalesce(p_amount, 15)));
  v_last timestamptz;
  v_new_balance integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth_required', 'awarded', 0);
  END IF;

  IF v_dur < 15 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'duration_too_short', 'awarded', 0);
  END IF;

  IF v_game !~ '^[a-z0-9-]{2,40}$' OR length(v_match) < 4 OR length(v_match) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_params', 'awarded', 0);
  END IF;

  -- Cooldown anti-spam de 12 secondes entre deux crédits Online pour un même joueur
  SELECT claimed_at INTO v_last
  FROM public.online_arcoin_claims
  WHERE user_id = v_uid
  ORDER BY claimed_at DESC
  LIMIT 1;

  IF v_last IS NOT NULL AND (now() - v_last) < interval '12 seconds' THEN
    SELECT coalesce(arcoins, 0) INTO v_new_balance FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('ok', false, 'reason', 'cooldown', 'awarded', 0, 'arcoins', v_new_balance);
  END IF;

  -- Déduplication par (user_id, match_id) : un seul crédit par manche/match
  INSERT INTO public.online_arcoin_claims (user_id, game_id, match_id, duration_sec, awarded)
  VALUES (v_uid, v_game, v_match, v_dur, v_amt)
  ON CONFLICT (user_id, match_id) DO NOTHING;

  IF NOT FOUND THEN
    SELECT coalesce(arcoins, 0) INTO v_new_balance FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('ok', false, 'reason', 'already_claimed', 'awarded', 0, 'arcoins', v_new_balance);
  END IF;

  UPDATE public.profiles
  SET arcoins = coalesce(arcoins, 0) + v_amt
  WHERE id = v_uid
  RETURNING arcoins INTO v_new_balance;

  RETURN jsonb_build_object(
    'ok', true,
    'awarded', v_amt,
    'arcoins', coalesce(v_new_balance, v_amt)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.award_online_arcoins(text, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.award_online_arcoins(text, text, integer, integer) TO authenticated;
