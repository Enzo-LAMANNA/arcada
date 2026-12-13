-- ============================================================================
-- ARCADA — VAGUE 2 : SOCIAL HUB « ARCADA » (AVATAR VILLAGE + SYSTÈME D'AMIS)
-- Compatible avec Vague 1A & 1B. Aucune donnée existante n'est supprimée.
-- À exécuter dans Supabase > SQL Editor.
-- ============================================================================

-- 1) Personnalisation de l'avatar pixel art du Village (Cabine / Inventaire)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_config JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.update_my_avatar_config(p_config JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_clean JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;

  IF p_config IS NULL OR jsonb_typeof(p_config) <> 'object' THEN
    RAISE EXCEPTION 'Configuration avatar invalide';
  END IF;

  -- Whitelist stricte des clés autorisées pour l'avatar 16-bit
  v_clean := jsonb_build_object(
    'skin',       LEAST(GREATEST(COALESCE((p_config->>'skin')::int, 0), 0), 5),
    'hairStyle',  LEAST(GREATEST(COALESCE((p_config->>'hairStyle')::int, 0), 0), 5),
    'hairColor',  LEAST(GREATEST(COALESCE((p_config->>'hairColor')::int, 0), 0), 7),
    'outfit',     LEAST(GREATEST(COALESCE((p_config->>'outfit')::int, 0), 0), 5),
    'outfitColor',LEAST(GREATEST(COALESCE((p_config->>'outfitColor')::int, 0), 0), 7),
    'accessory',  LEAST(GREATEST(COALESCE((p_config->>'accessory')::int, 0), 0), 5)
  );

  UPDATE public.profiles
     SET avatar_config = v_clean
   WHERE id = v_uid;

  RETURN v_clean;
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_avatar_config(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_avatar_config(JSONB) TO authenticated;

-- 2) Table des Amis (demande, acceptation, refus, retrait)
CREATE TABLE IF NOT EXISTS public.friendships (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT friendships_no_self CHECK (requester_id <> addressee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_unique_pair
  ON public.friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

CREATE INDEX IF NOT EXISTS idx_friendships_requester ON public.friendships (requester_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON public.friendships (addressee_id, status);

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "friendships_select_own" ON public.friendships;
CREATE POLICY "friendships_select_own"
  ON public.friendships FOR SELECT
  TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

DROP POLICY IF EXISTS "friendships_insert_own" ON public.friendships;
CREATE POLICY "friendships_insert_own"
  ON public.friendships FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = requester_id AND status = 'pending');

DROP POLICY IF EXISTS "friendships_update_own" ON public.friendships;
CREATE POLICY "friendships_update_own"
  ON public.friendships FOR UPDATE
  TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id)
  WITH CHECK (auth.uid() = requester_id OR auth.uid() = addressee_id);

DROP POLICY IF EXISTS "friendships_delete_own" ON public.friendships;
CREATE POLICY "friendships_delete_own"
  ON public.friendships FOR DELETE
  TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- 3) RPC : Récupérer ma liste d'amis + demandes entrantes/sortantes
CREATE OR REPLACE FUNCTION public.get_my_friends()
RETURNS TABLE (
  friendship_id UUID,
  friend_id     UUID,
  username      TEXT,
  avatar_url    TEXT,
  country_code  TEXT,
  avatar_config JSONB,
  status        TEXT,
  direction     TEXT,
  created_at    TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    f.id AS friendship_id,
    CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END AS friend_id,
    p.username,
    p.avatar_url,
    p.country_code,
    COALESCE(p.avatar_config, '{}'::jsonb) AS avatar_config,
    f.status,
    CASE WHEN f.requester_id = auth.uid() THEN 'outgoing' ELSE 'incoming' END AS direction,
    f.created_at
  FROM public.friendships f
  JOIN public.profiles p
    ON p.id = CASE WHEN f.requester_id = auth.uid() THEN f.addressee_id ELSE f.requester_id END
  WHERE (f.requester_id = auth.uid() OR f.addressee_id = auth.uid())
    AND f.status IN ('pending', 'accepted')
  ORDER BY
    CASE WHEN f.status = 'pending' AND f.addressee_id = auth.uid() THEN 0
         WHEN f.status = 'accepted' THEN 1
         ELSE 2 END,
    f.updated_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_friends() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_friends() TO authenticated;

-- 4) RPC : Envoyer une demande d'ami (auto-accepte si l'autre avait déjà demandé)
CREATE OR REPLACE FUNCTION public.send_friend_request(p_target_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.friendships%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise';
  END IF;
  IF p_target_id IS NULL OR p_target_id = v_uid THEN
    RAISE EXCEPTION 'Joueur cible invalide';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_id) THEN
    RAISE EXCEPTION 'Joueur introuvable';
  END IF;

  SELECT * INTO v_existing
  FROM public.friendships
  WHERE LEAST(requester_id, addressee_id) = LEAST(v_uid, p_target_id)
    AND GREATEST(requester_id, addressee_id) = GREATEST(v_uid, p_target_id)
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.status = 'accepted' THEN
      RETURN jsonb_build_object('status', 'accepted', 'friendship_id', v_existing.id);
    ELSIF v_existing.status = 'pending' AND v_existing.addressee_id = v_uid THEN
      UPDATE public.friendships
         SET status = 'accepted', updated_at = now()
       WHERE id = v_existing.id;
      RETURN jsonb_build_object('status', 'accepted', 'friendship_id', v_existing.id);
    ELSIF v_existing.status = 'pending' AND v_existing.requester_id = v_uid THEN
      RETURN jsonb_build_object('status', 'pending', 'friendship_id', v_existing.id);
    ELSE
      UPDATE public.friendships
         SET requester_id = v_uid, addressee_id = p_target_id, status = 'pending', updated_at = now()
       WHERE id = v_existing.id;
      RETURN jsonb_build_object('status', 'pending', 'friendship_id', v_existing.id);
    END IF;
  END IF;

  INSERT INTO public.friendships (requester_id, addressee_id, status)
  VALUES (v_uid, p_target_id, 'pending')
  RETURNING * INTO v_existing;

  RETURN jsonb_build_object('status', 'pending', 'friendship_id', v_existing.id);
END;
$$;

REVOKE ALL ON FUNCTION public.send_friend_request(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_friend_request(UUID) TO authenticated;

-- 5) RPC : Accepter / Refuser / Retirer un ami
CREATE OR REPLACE FUNCTION public.respond_friend_request(p_friendship_id UUID, p_action TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.friendships%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise';
  END IF;

  SELECT * INTO v_row
  FROM public.friendships
  WHERE id = p_friendship_id
    AND (requester_id = v_uid OR addressee_id = v_uid);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relation introuvable';
  END IF;

  IF p_action = 'accept' THEN
    IF v_row.addressee_id <> v_uid THEN
      RAISE EXCEPTION 'Seul le destinataire peut accepter la demande';
    END IF;
    UPDATE public.friendships
       SET status = 'accepted', updated_at = now()
     WHERE id = p_friendship_id;
    RETURN jsonb_build_object('status', 'accepted', 'friendship_id', p_friendship_id);

  ELSIF p_action IN ('decline', 'remove', 'cancel') THEN
    DELETE FROM public.friendships WHERE id = p_friendship_id;
    RETURN jsonb_build_object('status', 'removed', 'friendship_id', p_friendship_id);

  ELSE
    RAISE EXCEPTION 'Action inconnue';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_friend_request(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_friend_request(UUID, TEXT) TO authenticated;

-- 6) Activation Realtime sur friendships (sans erreur si déjà présent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.friendships;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
