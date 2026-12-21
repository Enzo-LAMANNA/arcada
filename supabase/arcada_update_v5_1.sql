-- ============================================================================
-- ARCADA — MISE À JOUR V5.1 (100 % IDEMPOTENTE & PROTECTION TOTALE DES DONNÉES)
--   • ZÉRO suppression / réinitialisation des comptes, scores, global_score,
--     cumulative_points ou arcoins existants.
--   • Nouvelle catégorie Boutique : Auras pixel art (8 auras) + titre `larper`.
--   • Sauvegarde de l'aura équipée dans save_equipped_cosmetics (visible partout).
--   • Correction fiable de claim_hourly_quest + ajout de claim_all_hourly_quests.
--   • Ajout de claim_all_achievements pour le bouton « Tout réclamer » des Succès.
--   • Attribution sécurisée du score d'EdGWER sur flappy-bird (remplacer la
--     variable v_edgwer_score ci-dessous par le score voulu avant exécution).
-- À exécuter intégralement dans Supabase > SQL Editor > New Query > Run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. BOUTIQUE : NOUVELLE ÉTIQUETTE `larper` + 8 AURAS PIXEL ART
-- ----------------------------------------------------------------------------
INSERT INTO public.shop_items (item_id, category, game_id, name, rarity, price_ac, is_starter)
VALUES
  ('tt_larper',         'title', NULL, 'larper',                'rare',       2200,  false),
  ('au_cyan_halo',      'aura',  NULL, 'Halo Cyber Cyan',       'commun',     900,   false),
  ('au_emerald_sparks', 'aura',  NULL, 'Orbes Matrix Émeraude', 'commun',     1000,  false),
  ('au_flame_crimson',  'aura',  NULL, 'Flammes Cramoisies',    'rare',       2400,  false),
  ('au_frost_orbit',    'aura',  NULL, 'Orbite Polaire',        'rare',       3200,  false),
  ('au_plasma_orbs',    'aura',  NULL, 'Orbes Plasma Néon',     'epique',     6200,  false),
  ('au_solar_crown',    'aura',  NULL, 'Halo Solaire Impérial', 'epique',     8800,  false),
  ('au_void_pulse',     'aura',  NULL, 'Impulsion Néant X',     'legendaire', 18000, false),
  ('au_prism_nova',     'aura',  NULL, 'Nova Prismatique',      'legendaire', 28000, false)
ON CONFLICT (item_id) DO UPDATE SET
  category   = EXCLUDED.category,
  game_id    = EXCLUDED.game_id,
  name       = EXCLUDED.name,
  rarity     = EXCLUDED.rarity,
  price_ac   = EXCLUDED.price_ac,
  is_starter = EXCLUDED.is_starter;

-- ----------------------------------------------------------------------------
-- 2. CASIER : PRISE EN CHARGE DE LA CATÉGORIE `aura` DANS save_equipped_cosmetics
-- ----------------------------------------------------------------------------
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
-- 3. QUÊTES HORAIRES : CORRECTION CRÉDIT ARCOINS + RPC « TOUT RÉCLAMER »
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_hourly_quest(p_slot int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_bucket bigint := floor(extract(epoch from now()))::bigint / 3600;
  v_slot   int := coalesce(p_slot, 0);
  v_q      public.user_hourly_quests%ROWTYPE;
  v_ac     bigint;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  END IF;
  IF v_slot < 1 OR v_slot > 3 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Emplacement de quête invalide.');
  END IF;

  -- Recherche d'abord sur le créneau horaire courant
  SELECT * INTO v_q
  FROM public.user_hourly_quests
  WHERE user_id = v_uid
    AND hour_bucket = v_bucket
    AND slot = v_slot
  FOR UPDATE;

  -- Tolérance de transition d'heure (si la quête vient d'être finie juste avant HH:00)
  IF NOT FOUND OR (NOT v_q.claimed AND v_q.progress < v_q.target_value) THEN
    DECLARE
      v_prev public.user_hourly_quests%ROWTYPE;
    BEGIN
      SELECT * INTO v_prev
      FROM public.user_hourly_quests
      WHERE user_id = v_uid
        AND hour_bucket = v_bucket - 1
        AND slot = v_slot
        AND NOT claimed
        AND progress >= target_value
      FOR UPDATE;
      IF FOUND THEN
        v_q := v_prev;
      END IF;
    END;
  END IF;

  IF v_q.user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Quête introuvable.');
  END IF;
  IF v_q.claimed THEN
    SELECT coalesce(arcoins, 0) INTO v_ac FROM public.profiles WHERE id = v_uid;
    RETURN jsonb_build_object('ok', false, 'error', 'Récompense déjà récupérée.', 'arcoins', coalesce(v_ac, 0));
  END IF;
  IF v_q.progress < v_q.target_value THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Quête non terminée (' || v_q.progress::text || '/' || v_q.target_value::text || ').'
    );
  END IF;

  UPDATE public.user_hourly_quests
  SET claimed = true, updated_at = now()
  WHERE user_id = v_uid
    AND hour_bucket = v_q.hour_bucket
    AND slot = v_q.slot;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET arcoins = coalesce(arcoins, 0) + v_q.reward_ac
  WHERE id = v_uid
  RETURNING arcoins INTO v_ac;

  RETURN jsonb_build_object(
    'ok', true,
    'slot', v_q.slot,
    'reward_ac', v_q.reward_ac,
    'added', v_q.reward_ac,
    'arcoins', coalesce(v_ac, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_all_hourly_quests()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_bucket   bigint := floor(extract(epoch from now()))::bigint / 3600;
  v_q        RECORD;
  v_count    int := 0;
  v_total_ac int := 0;
  v_slots    int[] := ARRAY[]::int[];
  v_ac       bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  END IF;

  FOR v_q IN
    SELECT hour_bucket, slot, reward_ac
    FROM public.user_hourly_quests
    WHERE user_id = v_uid
      AND hour_bucket IN (v_bucket, v_bucket - 1)
      AND NOT claimed
      AND progress >= target_value
    ORDER BY hour_bucket DESC, slot ASC
    FOR UPDATE
  LOOP
    UPDATE public.user_hourly_quests
    SET claimed = true, updated_at = now()
    WHERE user_id = v_uid
      AND hour_bucket = v_q.hour_bucket
      AND slot = v_q.slot;

    v_count := v_count + 1;
    v_total_ac := v_total_ac + coalesce(v_q.reward_ac, 0);
    v_slots := array_append(v_slots, v_q.slot);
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
    'ok', v_count > 0,
    'claimed_count', v_count,
    'claimed_slots', to_jsonb(v_slots),
    'total_reward_ac', v_total_ac,
    'arcoins', coalesce(v_ac, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_hourly_quest(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_all_hourly_quests() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_hourly_quest(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_all_hourly_quests() TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. SUCCÈS : RPC « TOUT RÉCLAMER » EN UN CLIC (claim_all_achievements)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_all_achievements(p_claims jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid         uuid := auth.uid();
  v_elem        jsonb;
  v_clean_id    text;
  v_amt         int;
  v_total_ac    int := 0;
  v_claimed_ids text[] := ARRAY[]::text[];
  v_ac          bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  END IF;
  IF p_claims IS NULL OR jsonb_typeof(p_claims) <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Liste de succès invalide.');
  END IF;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_claims) LOOP
    v_clean_id := left(trim(coalesce(v_elem->>'ach_id', v_elem->>'id', '')), 64);
    v_amt := LEAST(3000, GREATEST(50, coalesce((v_elem->>'amount_ac')::int, (v_elem->>'amountAc')::int, 150)));
    IF v_clean_id <> '' THEN
      INSERT INTO public.user_achievement_claims (user_id, ach_id, reward_ac)
      VALUES (v_uid, v_clean_id, v_amt)
      ON CONFLICT (user_id, ach_id) DO NOTHING;

      IF FOUND THEN
        v_total_ac := v_total_ac + v_amt;
        v_claimed_ids := array_append(v_claimed_ids, v_clean_id);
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

REVOKE ALL ON FUNCTION public.claim_all_achievements(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_all_achievements(jsonb) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. SCORE D'EdGWER SUR flappy-bird (SANS TOUCHER AUX AUTRES JOUEURS)
--    IMPORTANT : remplace `0` par le score exact souhaité avant d'exécuter !
--    Tant que v_edgwer_score = 0, aucune modification n'est appliquée.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_edgwer_id    uuid;
  v_edgwer_score bigint := 0; -- REMPLACER 0 PAR LE SCORE EXACT D'EdGWER SUR flappy-bird
BEGIN
  SELECT id INTO v_edgwer_id
  FROM public.profiles
  WHERE lower(trim(username)) = 'edgwer'
  LIMIT 1;

  IF v_edgwer_id IS NOT NULL AND v_edgwer_score > 0 THEN
    INSERT INTO public.scores (user_id, game_id, best_score, submissions_count, plays_count, updated_at)
    VALUES (v_edgwer_id, 'flappy-bird', v_edgwer_score, 1, 1, now())
    ON CONFLICT (user_id, game_id) DO UPDATE SET
      best_score = GREATEST(public.scores.best_score, v_edgwer_score),
      updated_at = now();

    PERFORM set_config('arcada.admin_bypass', '1', true);
    UPDATE public.profiles p
    SET global_score = GREATEST(
      coalesce(p.global_score, 0),
      public.compute_user_record_capital(p.id) + coalesce(p.cumulative_points, 0)
    )
    WHERE p.id = v_edgwer_id;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. RECHARGEMENT DU SCHÉMA POSTGREST
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
