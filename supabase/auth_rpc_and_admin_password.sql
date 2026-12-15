-- ============================================================================
-- ARCADA — RPC SÉCURISÉES MOT DE PASSE (CODE DE SECOURS + ADMIN INTAKK_II)
-- À exécuter dans Supabase -> SQL Editor
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Réinitialisation de mot de passe par code de secours (sans Edge Function)
CREATE OR REPLACE FUNCTION public.reset_password_with_recovery_code(
  p_username text,
  p_recovery_code text,
  p_new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_clean_user    text := lower(trim(coalesce(p_username, '')));
  v_clean_code    text := upper(regexp_replace(trim(coalesce(p_recovery_code, '')), '\s+', '', 'g'));
  v_alt_code      text := NULL;
  v_uid           uuid;
  v_real_username text;
  v_rec           public.account_recovery%ROWTYPE;
  v_matched       boolean := false;
  v_alphabet      text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes         bytea;
  v_raw           text := '';
  v_new_code      text;
  i               int;
BEGIN
  IF char_length(v_clean_user) < 3 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid', 'error', 'Pseudo invalide.');
  END IF;

  IF char_length(coalesce(p_new_password, '')) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'password_too_short', 'error', 'Mot de passe trop court (8 caractères minimum).');
  END IF;

  IF char_length(v_clean_code) < 12 OR char_length(v_clean_code) > 40 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid', 'error', 'Code de secours invalide.');
  END IF;

  -- Tolère la saisie sans tirets (ex: ARCXXXXXXXXXXXX -> ARC-XXXX-XXXX-XXXX)
  IF v_clean_code ~ '^ARC[A-Z0-9]{12}$' THEN
    v_alt_code := 'ARC-' || substr(v_clean_code, 4, 4) || '-' || substr(v_clean_code, 8, 4) || '-' || substr(v_clean_code, 12, 4);
  END IF;

  SELECT id, username
    INTO v_uid, v_real_username
  FROM public.profiles
  WHERE lower(username) = v_clean_user;

  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid', 'error', 'Code de secours invalide.');
  END IF;

  SELECT *
    INTO v_rec
  FROM public.account_recovery
  WHERE user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid', 'error', 'Code de secours invalide.');
  END IF;

  IF v_rec.locked_until IS NOT NULL AND v_rec.locked_until > now() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'locked',
      'error', 'Trop de tentatives. Réessaie dans 15 minutes.'
    );
  END IF;

  v_matched := (v_rec.recovery_code_hash = crypt(v_clean_code, v_rec.recovery_code_hash));
  IF NOT v_matched AND v_alt_code IS NOT NULL THEN
    v_matched := (v_rec.recovery_code_hash = crypt(v_alt_code, v_rec.recovery_code_hash));
  END IF;

  IF NOT v_matched THEN
    UPDATE public.account_recovery
    SET failed_attempts = failed_attempts + 1,
        locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
        updated_at = now()
    WHERE user_id = v_uid;

    RETURN jsonb_build_object('ok', false, 'reason', 'invalid', 'error', 'Code de secours invalide.');
  END IF;

  -- Mise à jour du hash bcrypt dans auth.users
  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = now()
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid', 'error', 'Compte introuvable.');
  END IF;

  -- Rotation immédiate vers un nouveau code de secours à usage unique
  v_bytes := gen_random_bytes(12);
  FOR i IN 0..11 LOOP
    v_raw := v_raw || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  END LOOP;
  v_new_code := 'ARC-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4);

  UPDATE public.account_recovery
  SET recovery_code_hash = crypt(v_new_code, gen_salt('bf', 10)),
      failed_attempts = 0,
      locked_until = NULL,
      updated_at = now()
  WHERE user_id = v_uid;

  RETURN jsonb_build_object(
    'ok', true,
    'username', v_real_username,
    'new_recovery_code', v_new_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reset_password_with_recovery_code(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_password_with_recovery_code(text, text, text) TO anon, authenticated;

-- 2. Modification de mot de passe d'un joueur réservée STRICTEMENT à l'admin intakk_ii
CREATE OR REPLACE FUNCTION public.admin_reset_user_password(
  p_target_username text,
  p_new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id       uuid := auth.uid();
  v_is_admin        boolean := false;
  v_clean_target    text := lower(trim(coalesce(p_target_username, '')));
  v_target_id       uuid;
  v_target_username text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT (lower(username) = 'intakk_ii')
    INTO v_is_admin
  FROM public.profiles
  WHERE id = v_caller_id;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Accès refusé : action réservée au compte administrateur intakk_ii.';
  END IF;

  IF char_length(v_clean_target) < 1 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Pseudo cible requis.');
  END IF;

  IF char_length(coalesce(p_new_password, '')) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Mot de passe trop court (8 caractères minimum).');
  END IF;

  SELECT id, username
    INTO v_target_id, v_target_username
  FROM public.profiles
  WHERE lower(username) = v_clean_target;

  IF v_target_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Joueur introuvable.');
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = now()
  WHERE id = v_target_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Compte d''authentification introuvable.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'username', v_target_username
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_user_password(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
