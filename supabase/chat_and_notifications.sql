-- ============================================================================
-- ARCADA — TCHAT MONDIAL, MESSAGES PRIVÉS (@MENTIONS) & NOTIFICATIONS TEMPS RÉEL
-- À copier-coller intégralement dans Supabase > SQL Editor > New Query > Run
-- 100 % IDEMPOTENT & ZERO-TRUST :
--   • Tables protégées par RLS strict (aucune écriture directe depuis le navigateur)
--   • Confidentialité totale des MP (seuls expéditeur & destinataire peuvent les lire)
--   • Anti-spam (cooldown + limite/min), anti-liens, filtre anti-gros-mots, gestion des bans
--   • Mentions @pseudo automatiques -> notification temps réel + point lumineux sur le profil
--   • Blocage joueur + modération Admin (Intakk_II)
-- ============================================================================

-- 1. TABLE DES BLOCAGES ENTRE JOUEURS
CREATE TABLE IF NOT EXISTS public.chat_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT chat_blocks_not_self_chk CHECK (blocker_id <> blocked_id)
);

-- 2. TABLE DES MESSAGES (MONDIAL + PRIVÉS)
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id bigserial PRIMARY KEY,
  channel text NOT NULL CHECK (channel IN ('global', 'dm')),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  mentioned_user_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  is_read boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_messages_body_len_chk CHECK (char_length(body) >= 1 AND char_length(body) <= 300),
  CONSTRAINT chat_messages_channel_target_chk CHECK (
    (channel = 'global' AND recipient_id IS NULL)
    OR (channel = 'dm' AND recipient_id IS NOT NULL AND recipient_id <> sender_id)
  )
);

CREATE INDEX IF NOT EXISTS chat_messages_global_idx
  ON public.chat_messages (created_at DESC)
  WHERE channel = 'global' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS chat_messages_dm_pair_idx
  ON public.chat_messages (sender_id, recipient_id, created_at DESC)
  WHERE channel = 'dm' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS chat_messages_dm_unread_idx
  ON public.chat_messages (recipient_id, is_read, created_at DESC)
  WHERE channel = 'dm' AND deleted_at IS NULL;

-- 3. TABLE DES NOTIFICATIONS PROFIL (MP + @MENTIONS)
CREATE TABLE IF NOT EXISTS public.notifications (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('dm', 'mention', 'system')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  ref_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ref_message_id bigint REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_title_len_chk CHECK (char_length(title) <= 120),
  CONSTRAINT notifications_body_len_chk CHECK (char_length(body) <= 180)
);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON public.notifications (user_id, is_read, created_at DESC);

-- 4. VERROUILLAGE RLS & PRIVILÈGES (ZÉRO ÉCRITURE DIRECTE, LECTURE FILTRÉE POUR REALTIME)
ALTER TABLE public.chat_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.chat_blocks FROM anon, authenticated;
REVOKE ALL ON public.chat_messages FROM anon, authenticated;
REVOKE ALL ON public.notifications FROM anon, authenticated;

GRANT SELECT ON public.chat_blocks TO authenticated;
GRANT SELECT ON public.chat_messages TO authenticated;
GRANT SELECT ON public.notifications TO authenticated;

DROP POLICY IF EXISTS chat_blocks_select_own ON public.chat_blocks;
CREATE POLICY chat_blocks_select_own ON public.chat_blocks
  FOR SELECT TO authenticated
  USING (auth.uid() = blocker_id);

DROP POLICY IF EXISTS chat_messages_select_policy ON public.chat_messages;
CREATE POLICY chat_messages_select_policy ON public.chat_messages
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      (
        channel = 'global'
        AND NOT EXISTS (
          SELECT 1 FROM public.chat_blocks b
          WHERE b.blocker_id = auth.uid() AND b.blocked_id = sender_id
        )
      )
      OR (
        channel = 'dm'
        AND (auth.uid() = sender_id OR auth.uid() = recipient_id)
      )
    )
  );

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Active Supabase Realtime sur les messages et notifications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 5. FILTRE ANTI-GROS-MOTS POUR LES MESSAGES (MOT PAR MOT, ZÉRO FAUX POSITIF ENTRE 2 MOTS)
CREATE OR REPLACE FUNCTION public.is_chat_text_profane(p_text text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_tok text;
BEGIN
  IF p_text IS NULL THEN
    RETURN false;
  END IF;
  FOREACH v_tok IN ARRAY regexp_split_to_array(trim(p_text), '[^a-zA-Z0-9À-ÿ@$_-]+') LOOP
    IF char_length(v_tok) >= 2 AND public.is_username_profane(v_tok) THEN
      RETURN true;
    END IF;
  END LOOP;
  RETURN false;
END;
$$;

-- 6. RPC : ENVOYER UN MESSAGE (MONDIAL OU PRIVÉ) + PARSING @MENTIONS + NOTIFICATIONS
CREATE OR REPLACE FUNCTION public.send_chat_message(
  p_channel text,
  p_body text,
  p_recipient_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_chan text := lower(trim(coalesce(p_channel, '')));
  v_clean text;
  v_last_at timestamptz;
  v_recent_cnt int := 0;
  v_mentions uuid[] := '{}'::uuid[];
  v_msg_id bigint;
  v_created timestamptz;
  v_rec record;
  v_m_uid uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connecte-toi pour envoyer un message';
  END IF;

  IF v_chan NOT IN ('global', 'dm') THEN
    RAISE EXCEPTION 'Canal invalide';
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable';
  END IF;

  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    IF v_prof.ban_type = 'shadow' THEN
      RETURN jsonb_build_object('ok', true, 'shadow', true, 'id', 0, 'created_at', now());
    END IF;
    RAISE EXCEPTION 'Compte banni : accès au tchat refusé';
  END IF;

  -- Nettoyage anti-XSS / contrôle (aucun HTML ni retour malveillant)
  v_clean := regexp_replace(coalesce(p_body, ''), '[<>\x00-\x1F\x7F]', '', 'g');
  v_clean := regexp_replace(trim(v_clean), '\s+', ' ', 'g');

  IF char_length(v_clean) < 1 THEN
    RAISE EXCEPTION 'Message vide';
  END IF;
  IF char_length(v_clean) > 300 THEN
    RAISE EXCEPTION 'Message trop long (300 caractères maximum)';
  END IF;

  IF v_clean ~* '(https?://|www\.|discord\.gg/|t\.me/|bit\.ly/)' THEN
    RAISE EXCEPTION 'Les liens externes sont interdits dans le tchat';
  END IF;

  IF public.is_chat_text_profane(v_clean) THEN
    RAISE EXCEPTION 'Message refusé : les insultes et gros mots sont interdits sur Arcada';
  END IF;

  -- Anti-spam : 1,2s de cooldown et max 20 messages / minute
  SELECT max(created_at) INTO v_last_at
  FROM public.chat_messages
  WHERE sender_id = v_uid AND created_at > now() - interval '10 seconds';

  IF v_last_at IS NOT NULL AND v_last_at > now() - interval '1.2 seconds' THEN
    RAISE EXCEPTION 'Doucement ! Attends un instant avant le prochain message.';
  END IF;

  SELECT count(*)::int INTO v_recent_cnt
  FROM public.chat_messages
  WHERE sender_id = v_uid AND created_at > now() - interval '1 minute';

  IF v_recent_cnt >= 20 THEN
    RAISE EXCEPTION 'Trop de messages envoyés (limite : 20 par minute).';
  END IF;

  IF v_chan = 'dm' THEN
    IF p_recipient_id IS NULL OR p_recipient_id = v_uid THEN
      RAISE EXCEPTION 'Destinataire invalide';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_recipient_id) THEN
      RAISE EXCEPTION 'Joueur introuvable';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.chat_blocks
      WHERE (blocker_id = p_recipient_id AND blocked_id = v_uid)
         OR (blocker_id = v_uid AND blocked_id = p_recipient_id)
    ) THEN
      RAISE EXCEPTION 'Impossible d''envoyer un message privé à ce joueur (blocage actif)';
    END IF;
  END IF;

  -- Extraction sécurisée des mentions @pseudo (max 5 joueurs mentionnés par message)
  IF v_chan = 'global' THEN
    FOR v_rec IN
      SELECT DISTINCT p.id
      FROM regexp_matches(v_clean, '(?:^|\s)@([a-zA-Z0-9_-]{3,20})', 'g') AS m(arr)
      JOIN public.profiles p ON lower(p.username) = lower(m.arr[1])
      WHERE p.id <> v_uid
        AND NOT EXISTS (
          SELECT 1 FROM public.chat_blocks b
          WHERE b.blocker_id = p.id AND b.blocked_id = v_uid
        )
      LIMIT 5
    LOOP
      v_mentions := array_append(v_mentions, v_rec.id);
    END LOOP;
  END IF;

  INSERT INTO public.chat_messages (channel, sender_id, recipient_id, body, mentioned_user_ids)
  VALUES (v_chan, v_uid, CASE WHEN v_chan = 'dm' THEN p_recipient_id ELSE NULL END, v_clean, v_mentions)
  RETURNING id, created_at INTO v_msg_id, v_created;

  -- Création automatique des notifications profil (MP ou @mention)
  IF v_chan = 'dm' THEN
    INSERT INTO public.notifications (user_id, actor_id, kind, title, body, ref_user_id, ref_message_id)
    VALUES (
      p_recipient_id,
      v_uid,
      'dm',
      left('MP de ' || v_prof.username, 120),
      left(v_clean, 160),
      v_uid,
      v_msg_id
    );
  ELSIF array_length(v_mentions, 1) > 0 THEN
    FOREACH v_m_uid IN ARRAY v_mentions LOOP
      INSERT INTO public.notifications (user_id, actor_id, kind, title, body, ref_user_id, ref_message_id)
      VALUES (
        v_m_uid,
        v_uid,
        'mention',
        left(v_prof.username || ' t''a mentionné (@)', 120),
        left(v_clean, 160),
        v_uid,
        v_msg_id
      );
    END LOOP;
  END IF;

  -- Purge douce des anciennes notifications (> 30 jours) pour garder la base légère
  DELETE FROM public.notifications
  WHERE user_id = v_uid AND created_at < now() - interval '30 days';

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_msg_id,
    'channel', v_chan,
    'body', v_clean,
    'mentioned_user_ids', v_mentions,
    'created_at', v_created
  );
END;
$$;

-- 7. RPC : LIRE LE TCHAT MONDIAL
CREATE OR REPLACE FUNCTION public.get_global_chat(p_limit int DEFAULT 60)
RETURNS TABLE (
  id bigint,
  sender_id uuid,
  username text,
  avatar_url text,
  country_code text,
  body text,
  mentioned_user_ids uuid[],
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH recent AS (
    SELECT m.id, m.sender_id, p.username, p.avatar_url, p.country_code, m.body, m.mentioned_user_ids, m.created_at
    FROM public.chat_messages m
    JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.channel = 'global'
      AND m.deleted_at IS NULL
      AND (
        public.is_arcada_admin()
        OR NOT public.is_ban_active(p.ban_type, p.ban_until)
        OR (p.ban_type = 'shadow' AND p.id = auth.uid())
      )
      AND (
        auth.uid() IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM public.chat_blocks b
          WHERE b.blocker_id = auth.uid() AND b.blocked_id = m.sender_id
        )
      )
    ORDER BY m.created_at DESC
    LIMIT LEAST(GREATEST(coalesce(p_limit, 60), 1), 100)
  )
  SELECT * FROM recent ORDER BY created_at ASC;
$$;

-- 8. RPC : LISTE DES CONVERSATIONS PRIVÉES DU JOUEUR CONNECTÉ
CREATE OR REPLACE FUNCTION public.get_dm_conversations()
RETURNS TABLE (
  other_user_id uuid,
  username text,
  avatar_url text,
  country_code text,
  last_body text,
  last_at timestamptz,
  last_sender_id uuid,
  unread_count int
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH my_dms AS (
    SELECT
      m.id,
      CASE WHEN m.sender_id = auth.uid() THEN m.recipient_id ELSE m.sender_id END AS partner_id,
      m.sender_id,
      m.body,
      m.is_read,
      m.created_at
    FROM public.chat_messages m
    WHERE auth.uid() IS NOT NULL
      AND m.channel = 'dm'
      AND m.deleted_at IS NULL
      AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid())
  ),
  latest AS (
    SELECT DISTINCT ON (partner_id)
      partner_id,
      body AS last_body,
      created_at AS last_at,
      sender_id AS last_sender_id
    FROM my_dms
    ORDER BY partner_id, created_at DESC
  ),
  unreads AS (
    SELECT partner_id, count(*)::int AS unread_count
    FROM my_dms
    WHERE sender_id <> auth.uid() AND is_read = false
    GROUP BY partner_id
  )
  SELECT
    p.id AS other_user_id,
    p.username,
    p.avatar_url,
    p.country_code,
    l.last_body,
    l.last_at,
    l.last_sender_id,
    coalesce(u.unread_count, 0) AS unread_count
  FROM latest l
  JOIN public.profiles p ON p.id = l.partner_id
  LEFT JOIN unreads u ON u.partner_id = l.partner_id
  ORDER BY l.last_at DESC;
$$;

-- 9. RPC : LIRE UN FIL PRIVÉ (ET MARQUER AUTOMATIQUEMENT COMME LU)
CREATE OR REPLACE FUNCTION public.get_dm_messages(p_other_user_id uuid, p_limit int DEFAULT 80)
RETURNS TABLE (
  id bigint,
  sender_id uuid,
  recipient_id uuid,
  username text,
  avatar_url text,
  country_code text,
  body text,
  is_read boolean,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_other_user_id IS NULL THEN
    RETURN;
  END IF;

  -- Marque comme lus les MP reçus de ce joueur + les notifs MP associées
  UPDATE public.chat_messages cm
  SET is_read = true
  WHERE cm.channel = 'dm'
    AND cm.sender_id = p_other_user_id
    AND cm.recipient_id = v_uid
    AND cm.is_read = false;

  UPDATE public.notifications n
  SET is_read = true
  WHERE n.user_id = v_uid
    AND n.kind = 'dm'
    AND n.ref_user_id = p_other_user_id
    AND n.is_read = false;

  RETURN QUERY
  WITH recent AS (
    SELECT m.id, m.sender_id, m.recipient_id, p.username, p.avatar_url, p.country_code, m.body, m.is_read, m.created_at
    FROM public.chat_messages m
    JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.channel = 'dm'
      AND m.deleted_at IS NULL
      AND (
        (m.sender_id = v_uid AND m.recipient_id = p_other_user_id)
        OR (m.sender_id = p_other_user_id AND m.recipient_id = v_uid)
      )
    ORDER BY m.created_at DESC
    LIMIT LEAST(GREATEST(coalesce(p_limit, 80), 1), 150)
  )
  SELECT r.id, r.sender_id, r.recipient_id, r.username, r.avatar_url, r.country_code, r.body, r.is_read, r.created_at
  FROM recent r
  ORDER BY r.created_at ASC;
END;
$$;

-- 10. RPC : NOTIFICATIONS PROFIL & COMPTEUR NON-LUS
CREATE OR REPLACE FUNCTION public.get_unread_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN
      jsonb_build_object('total_unread', 0, 'unread_dms', 0, 'unread_mentions', 0)
    ELSE (
      SELECT jsonb_build_object(
        'total_unread', count(*)::int,
        'unread_dms', count(*) FILTER (WHERE kind = 'dm')::int,
        'unread_mentions', count(*) FILTER (WHERE kind = 'mention')::int
      )
      FROM public.notifications
      WHERE user_id = auth.uid() AND is_read = false
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_notifications(p_limit int DEFAULT 30)
RETURNS TABLE (
  id bigint,
  kind text,
  title text,
  body text,
  ref_user_id uuid,
  actor_username text,
  actor_avatar_url text,
  actor_country_code text,
  is_read boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    n.id,
    n.kind,
    n.title,
    n.body,
    n.ref_user_id,
    p.username AS actor_username,
    p.avatar_url AS actor_avatar_url,
    p.country_code AS actor_country_code,
    n.is_read,
    n.created_at
  FROM public.notifications n
  LEFT JOIN public.profiles p ON p.id = n.actor_id
  WHERE auth.uid() IS NOT NULL AND n.user_id = auth.uid()
  ORDER BY n.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 30), 1), 60);
$$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(
  p_notif_id bigint DEFAULT NULL,
  p_kind text DEFAULT NULL,
  p_ref_user_id uuid DEFAULT NULL
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cnt int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.notifications
  SET is_read = true
  WHERE user_id = v_uid
    AND is_read = false
    AND (p_notif_id IS NULL OR id = p_notif_id)
    AND (p_kind IS NULL OR kind = p_kind)
    AND (p_ref_user_id IS NULL OR ref_user_id = p_ref_user_id);

  GET DIAGNOSTICS v_cnt = ROW_COUNT;

  IF p_notif_id IS NULL AND (p_kind IS NULL OR p_kind = 'dm') THEN
    UPDATE public.chat_messages
    SET is_read = true
    WHERE channel = 'dm'
      AND recipient_id = v_uid
      AND is_read = false
      AND (p_ref_user_id IS NULL OR sender_id = p_ref_user_id);
  END IF;

  RETURN v_cnt;
END;
$$;

-- 11. RPC : SUPPRESSION MESSAGE (AUTEUR OU ADMIN) & BLOCAGE JOUEUR
CREATE OR REPLACE FUNCTION public.delete_chat_message(p_message_id bigint)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_message_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.chat_messages
  SET deleted_at = now()
  WHERE id = p_message_id
    AND deleted_at IS NULL
    AND (sender_id = v_uid OR public.is_arcada_admin());

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_block_user(p_target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR p_target_user_id IS NULL OR p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'Action non autorisée';
  END IF;

  IF EXISTS (SELECT 1 FROM public.chat_blocks WHERE blocker_id = v_uid AND blocked_id = p_target_user_id) THEN
    DELETE FROM public.chat_blocks WHERE blocker_id = v_uid AND blocked_id = p_target_user_id;
    RETURN jsonb_build_object('blocked', false);
  END IF;

  INSERT INTO public.chat_blocks (blocker_id, blocked_id) VALUES (v_uid, p_target_user_id);
  RETURN jsonb_build_object('blocked', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_blocked_users()
RETURNS TABLE (blocked_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.blocked_id
  FROM public.chat_blocks b
  WHERE auth.uid() IS NOT NULL AND b.blocker_id = auth.uid();
$$;

-- 12. PERMISSIONS STRICTES
REVOKE ALL ON FUNCTION public.send_chat_message(text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_global_chat(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_dm_conversations() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_dm_messages(uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_unread_summary() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_notifications(int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_notifications_read(bigint, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_chat_message(bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_block_user(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_blocked_users() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.send_chat_message(text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_chat(int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dm_conversations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dm_messages(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_notifications(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(bigint, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_chat_message(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_block_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_blocked_users() TO authenticated;

NOTIFY pgrst, 'reload schema';
