-- ============================================================================
-- ARCADA — MISE À JOUR V5.5 (100 % IDEMPOTENTE & PROTECTION TOTALE DES DONNÉES)
--   • ZÉRO suppression / réinitialisation des comptes, scores, global_score,
--     cumulative_points ou arcoins existants.
--   • Nouveau succès permanent « X » : débloqué au rang mondial X
--     (global_score >= 5 000 000), récompense sécurisée côté serveur :
--     +1 000 000 AC (réclamable 1 seule fois par joueur, compatible avec
--     « Tout réclamer » via claim_achievement_reward et claim_all_achievements).
--   • Synchronisation publique complète de equipped_cosmetics (auras / halos)
--     sur Profil, Classement, Tchat, Village et mode Online.
-- À exécuter intégralement dans Supabase > SQL Editor > New Query > Run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLE DES RÉCLAMATIONS DE SUCCÈS & COLONNE equipped_cosmetics (IDEMPOTENT)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_achievement_claims (
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ach_id     text NOT NULL,
  reward_ac  int  NOT NULL DEFAULT 150,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ach_id)
);

ALTER TABLE public.user_achievement_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_achievement_claims FROM anon, authenticated;
GRANT SELECT ON public.user_achievement_claims TO authenticated;

DROP POLICY IF EXISTS user_ach_claims_select_own ON public.user_achievement_claims;
CREATE POLICY user_ach_claims_select_own ON public.user_achievement_claims
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS equipped_cosmetics jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Lecture publique de equipped_cosmetics pour afficher les auras partout (Village, Online, Tchat, Classement, Profil)
GRANT SELECT (equipped_cosmetics, avatar_config, admin_custom_tag, admin_custom_tag_color)
  ON public.profiles TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. ASSURANCE DES 8 AURAS EN BOUTIQUE & SAUVEGARDE CASIER (`aura` AUTORISÉE)
-- ----------------------------------------------------------------------------
INSERT INTO public.shop_items (item_id, category, game_id, name, rarity, price_ac, is_starter)
VALUES
  ('au_cyan_halo',      'aura', NULL, 'Halo Cyber Cyan',       'commun',     900,   false),
  ('au_emerald_sparks', 'aura', NULL, 'Orbes Matrix Émeraude', 'commun',     1000,  false),
  ('au_flame_crimson',  'aura', NULL, 'Flammes Cramoisies',    'rare',       2400,  false),
  ('au_frost_orbit',    'aura', NULL, 'Orbite Polaire',        'rare',       3200,  false),
  ('au_plasma_orbs',    'aura', NULL, 'Orbes Plasma Néon',     'epique',     6200,  false),
  ('au_solar_crown',    'aura', NULL, 'Halo Solaire Impérial', 'epique',     8800,  false),
  ('au_void_pulse',     'aura', NULL, 'Impulsion Néant X',     'legendaire', 18000, false),
  ('au_prism_nova',     'aura', NULL, 'Nova Prismatique',      'legendaire', 28000, false)
ON CONFLICT (item_id) DO UPDATE SET
  category   = EXCLUDED.category,
  game_id    = EXCLUDED.game_id,
  name       = EXCLUDED.name,
  rarity     = EXCLUDED.rarity,
  price_ac   = EXCLUDED.price_ac,
  is_starter = EXCLUDED.is_starter;

CREATE OR REPLACE FUNCTION public.save_equipped_cosmetics(p_equipped jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_clean jsonb := '{}'::jsonb;
  v_games jsonb := '{}'::jsonb;
  v_key   text;
  v_val   text;
  v_gkey  text;
  v_gval  text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise';
  END IF;
  IF p_equipped IS NULL OR jsonb_typeof(p_equipped) <> 'object' THEN
    RAISE EXCEPTION 'Payload casier invalide';
  END IF;

  FOREACH v_key IN ARRAY ARRAY['village', 'aura', 'name_color', 'avatar', 'title', 'banner', 'theme'] LOOP
    v_val := nullif(trim(coalesce(p_equipped->>v_key, '')), '');
    IF v_val IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.user_inventory ui
      JOIN public.shop_items si ON si.item_id = ui.item_id
      WHERE ui.user_id = v_uid
        AND ui.item_id = v_val
        AND si.category = v_key
    ) THEN
      v_clean := jsonb_set(v_clean, ARRAY[v_key], to_jsonb(v_val));
    END IF;
  END LOOP;

  IF p_equipped ? 'game_skins' AND jsonb_typeof(p_equipped->'game_skins') = 'object' THEN
    FOR v_gkey, v_gval IN SELECT key, value FROM jsonb_each_text(p_equipped->'game_skins') LOOP
      IF v_gval IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.user_inventory ui
        JOIN public.shop_items si ON si.item_id = ui.item_id
        WHERE ui.user_id = v_uid
          AND ui.item_id = v_gval
          AND si.category = 'game_skin'
          AND si.game_id = v_gkey
      ) THEN
        v_games := jsonb_set(v_games, ARRAY[v_gkey], to_jsonb(v_gval));
      END IF;
    END LOOP;
  END IF;
  v_clean := jsonb_set(v_clean, ARRAY['game_skins'], v_games);

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET equipped_cosmetics = v_clean
  WHERE id = v_uid;

  RETURN jsonb_build_object('ok', true, 'equipped', v_clean);
END;
$$;

REVOKE ALL ON FUNCTION public.save_equipped_cosmetics(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_equipped_cosmetics(jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. SUCCÈS PERMANENT « X » (RANG MONDIAL X >= 5 000 000 PTS -> +1 000 000 AC)
--    Validation 100 % côté serveur dans claim_achievement_reward ET claim_all_achievements
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_achievement_reward(p_ach_id text, p_amount_ac int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid          uuid := auth.uid();
  v_clean_id     text := lower(left(trim(coalesce(p_ach_id, '')), 64));
  v_amt          int;
  v_global_score bigint := 0;
  v_username     text := '';
  v_ac           bigint := 0;
BEGIN
  IF v_uid IS NULL OR v_clean_id = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  END IF;

  -- Normalisation et vérification stricte côté serveur pour le succès ultime « X »
  IF v_clean_id IN ('arc_global_rank_x', 'x', 'rank_x') THEN
    v_clean_id := 'arc_global_rank_x';
    SELECT coalesce(global_score, 0), coalesce(username, 'JOUEUR')
    INTO v_global_score, v_username
    FROM public.profiles
    WHERE id = v_uid;

    IF v_global_score < 5000000 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Rang mondial X (5 000 000+ PTS) requis pour débloquer ce succès.'
      );
    END IF;
    v_amt := 1000000;
  ELSE
    v_amt := LEAST(3000, GREATEST(50, coalesce(p_amount_ac, 150)));
  END IF;

  INSERT INTO public.user_achievement_claims (user_id, ach_id, reward_ac)
  VALUES (v_uid, v_clean_id, v_amt)
  ON CONFLICT (user_id, ach_id) DO NOTHING;

  IF NOT FOUND THEN
    SELECT coalesce(arcoins, 0) INTO v_ac FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('ok', true, 'already_claimed', true, 'arcoins', coalesce(v_ac, 0));
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET arcoins = coalesce(arcoins, 0) + v_amt
  WHERE id = v_uid
  RETURNING arcoins INTO v_ac;

  -- Annonce automatique dans le Fil d'Actu du Village si le succès X vient d'être réclamé
  IF v_clean_id = 'arc_global_rank_x' AND to_regclass('public.village_news') IS NOT NULL THEN
    INSERT INTO public.village_news (kind, user_id, username, message)
    VALUES (
      'rank_up',
      v_uid,
      v_username,
      v_username || ' a débloqué le succès ultime X (+1 000 000 AC) !'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'awarded', v_amt,
    'added', v_amt,
    'arcoins', coalesce(v_ac, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_all_achievements(p_claims jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid          uuid := auth.uid();
  v_elem         jsonb;
  v_clean_id     text;
  v_amt          int;
  v_global_score bigint := 0;
  v_username     text := '';
  v_total_ac     bigint := 0;
  v_claimed_ids  text[] := ARRAY[]::text[];
  v_ac           bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  END IF;
  IF p_claims IS NULL OR jsonb_typeof(p_claims) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Liste de succès invalide.');
  END IF;

  SELECT coalesce(global_score, 0), coalesce(username, 'JOUEUR')
  INTO v_global_score, v_username
  FROM public.profiles
  WHERE id = v_uid;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_claims) LOOP
    v_clean_id := lower(left(trim(coalesce(v_elem->>'ach_id', v_elem->>'id', '')), 64));
    IF v_clean_id = '' THEN
      CONTINUE;
    END IF;

    IF v_clean_id IN ('arc_global_rank_x', 'x', 'rank_x') THEN
      v_clean_id := 'arc_global_rank_x';
      IF v_global_score < 5000000 THEN
        CONTINUE;
      END IF;
      v_amt := 1000000;
    ELSE
      v_amt := LEAST(3000, GREATEST(50, coalesce((v_elem->>'amount_ac')::int, (v_elem->>'amountAc')::int, 150)));
    END IF;

    INSERT INTO public.user_achievement_claims (user_id, ach_id, reward_ac)
    VALUES (v_uid, v_clean_id, v_amt)
    ON CONFLICT (user_id, ach_id) DO NOTHING;

    IF FOUND THEN
      v_total_ac := v_total_ac + v_amt;
      v_claimed_ids := array_append(v_claimed_ids, v_clean_id);

      IF v_clean_id = 'arc_global_rank_x' AND to_regclass('public.village_news') IS NOT NULL THEN
        INSERT INTO public.village_news (kind, user_id, username, message)
        VALUES (
          'rank_up',
          v_uid,
          v_username,
          v_username || ' a débloqué le succès ultime X (+1 000 000 AC) !'
        );
      END IF;
    END IF;
  END LOOP;

  IF v_total_ac > 0 THEN
    PERFORM set_config('arcada.admin_bypass', '1', true);
    UPDATE public.profiles
    SET arcoins = coalesce(arcoins, 0) + v_total_ac
    WHERE id = v_uid
    RETURNING arcoins INTO v_ac;
  ELSE
    SELECT coalesce(arcoins, 0) INTO v_ac FROM public.profiles WHERE id = v_uid;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'claimed_count', coalesce(array_length(v_claimed_ids, 1), 0),
    'claimed_ids', to_jsonb(v_claimed_ids),
    'total_reward_ac', v_total_ac,
    'arcoins', coalesce(v_ac, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_achievement_reward(text, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_all_achievements(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_achievement_reward(text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_all_achievements(jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. RECHARGEMENT DU SCHÉMA POSTGREST
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
