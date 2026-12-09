-- ============================================================================
-- ARCADA — MISE À JOUR TCHAT (FIN BLOCAGE GROS MOTS) & ONGLET SUGGESTIONS
-- Script 100 % idempotent à exécuter dans Supabase > SQL Editor
-- ============================================================================

-- 1. DÉSACTIVER LE BLOCAGE DES GROS MOTS (PSEUDOS + TCHAT)
CREATE OR REPLACE FUNCTION public.is_username_profane(p_username text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT false;
$$;

CREATE OR REPLACE FUNCTION public.is_chat_text_profane(p_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT false;
$$;

-- 2. TABLE DES SUGGESTIONS D'AMÉLIORATION
CREATE TABLE IF NOT EXISTS public.suggestions (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title           text NOT NULL CHECK (char_length(title) BETWEEN 4 AND 80),
  body            text NOT NULL CHECK (char_length(body) BETWEEN 15 AND 500),
  admin_reply     text NULL CHECK (admin_reply IS NULL OR char_length(admin_reply) <= 600),
  admin_replied_at timestamptz NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suggestions_created ON public.suggestions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_suggestions_user_created ON public.suggestions (user_id, created_at DESC);

ALTER TABLE public.suggestions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS suggestions_select_public ON public.suggestions;
CREATE POLICY suggestions_select_public
  ON public.suggestions FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON public.suggestions FROM anon, authenticated;

-- 3. LECTURE DES SUGGESTIONS (PUBLIC + PROFIL AUTEUR)
CREATE OR REPLACE FUNCTION public.get_suggestions(p_limit int DEFAULT 60)
RETURNS TABLE (
  id               bigint,
  user_id          uuid,
  username         text,
  avatar_url       text,
  country_code     text,
  title            text,
  body             text,
  admin_reply      text,
  admin_replied_at timestamptz,
  created_at       timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.user_id,
    p.username,
    p.avatar_url,
    p.country_code,
    s.title,
    s.body,
    s.admin_reply,
    s.admin_replied_at,
    s.created_at
  FROM public.suggestions s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE COALESCE(p.ban_type, 'none') <> 'shadow'
  ORDER BY s.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 60), 1), 150);
$$;

-- 4. CRÉER UNE SUGGESTION (TITRE + EXPLICATION OBLIGATOIRES + ANTI-SPAM STRICT)
CREATE OR REPLACE FUNCTION public.create_suggestion(p_title text, p_body text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_title      text := btrim(regexp_replace(COALESCE(p_title, ''), '\s+', ' ', 'g'));
  v_body       text := btrim(regexp_replace(COALESCE(p_body, ''), E'\r\n', E'\n', 'g'));
  v_last_at    timestamptz;
  v_daily_cnt  int;
  v_is_adm     boolean := false;
  v_ban        text;
  v_new_id     bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise pour publier une suggestion.';
  END IF;

  SELECT COALESCE(ban_type, 'none'), (lower(username) = 'intakk_ii')
    INTO v_ban, v_is_adm
  FROM public.profiles
  WHERE id = v_uid;

  IF v_ban IN ('permanent', 'temporary') THEN
    RAISE EXCEPTION 'Action impossible : ton compte est suspendu.';
  END IF;

  IF char_length(v_title) < 4 OR char_length(v_title) > 80 THEN
    RAISE EXCEPTION 'Le titre est obligatoire (entre 4 et 80 caractères).';
  END IF;

  IF char_length(v_body) < 15 OR char_length(v_body) > 500 THEN
    RAISE EXCEPTION 'L''explication est obligatoire (entre 15 et 500 caractères).';
  END IF;

  -- Anti-spam strict pour les joueurs (10 min de délai + max 3 suggestions / 24h)
  IF NOT COALESCE(v_is_adm, false) THEN
    SELECT MAX(created_at) INTO v_last_at
    FROM public.suggestions
    WHERE user_id = v_uid;

    IF v_last_at IS NOT NULL AND v_last_at > now() - interval '10 minutes' THEN
      RAISE EXCEPTION 'Anti-spam : attends 10 minutes avant de publier une nouvelle suggestion.';
    END IF;

    SELECT COUNT(*) INTO v_daily_cnt
    FROM public.suggestions
    WHERE user_id = v_uid
      AND created_at > now() - interval '24 hours';

    IF v_daily_cnt >= 3 THEN
      RAISE EXCEPTION 'Limite atteinte : maximum 3 suggestions toutes les 24 heures.';
    END IF;
  END IF;

  INSERT INTO public.suggestions (user_id, title, body)
  VALUES (v_uid, v_title, v_body)
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

-- 5. SUPPRIMER SA PROPRE SUGGESTION (OU ADMIN)
CREATE OR REPLACE FUNCTION public.delete_suggestion(p_id bigint)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_is_adm boolean := false;
  v_owner  uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise.';
  END IF;

  SELECT (lower(username) = 'intakk_ii') INTO v_is_adm
  FROM public.profiles
  WHERE id = v_uid;

  SELECT user_id INTO v_owner
  FROM public.suggestions
  WHERE id = p_id;

  IF v_owner IS NULL THEN
    RETURN false;
  END IF;

  IF v_owner <> v_uid AND NOT COALESCE(v_is_adm, false) THEN
    RAISE EXCEPTION 'Tu ne peux supprimer que tes propres suggestions.';
  END IF;

  DELETE FROM public.suggestions WHERE id = p_id;
  RETURN true;
END;
$$;

-- 6. RÉPONSE OFFICIELLE ADMIN UNIQUEMENT (INTAKK_II)
CREATE OR REPLACE FUNCTION public.admin_reply_suggestion(p_id bigint, p_reply text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_is_adm boolean := false;
  v_clean  text := btrim(COALESCE(p_reply, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise.';
  END IF;

  SELECT (lower(username) = 'intakk_ii') INTO v_is_adm
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT COALESCE(v_is_adm, false) THEN
    RAISE EXCEPTION 'Seul l''administrateur Arcada peut répondre aux suggestions.';
  END IF;

  IF char_length(v_clean) > 600 THEN
    RAISE EXCEPTION 'La réponse ne peut pas dépasser 600 caractères.';
  END IF;

  UPDATE public.suggestions
  SET
    admin_reply = NULLIF(v_clean, ''),
    admin_replied_at = CASE WHEN v_clean = '' THEN NULL ELSE now() END
  WHERE id = p_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_suggestions(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_suggestion(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_suggestion(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reply_suggestion(bigint, text) TO authenticated;
