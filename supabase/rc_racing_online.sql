BEGIN;

CREATE TABLE IF NOT EXISTS public.rc_friendships (
  requester uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  accepted boolean NOT NULL DEFAULT false,
  CHECK (requester <> recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS rc_friend_pair_idx ON public.rc_friendships
  (LEAST(requester, recipient), GREATEST(requester, recipient));
CREATE INDEX IF NOT EXISTS rc_friend_recipient_idx ON public.rc_friendships (recipient);

CREATE TABLE IF NOT EXISTS public.rc_lobbies (
  code text PRIMARY KEY DEFAULT upper(left(replace(gen_random_uuid()::text, '-', ''), 10)),
  leader uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track text NOT NULL DEFAULT 'stade8' CHECK (track IN ('stade8', 'desert', 'neoncity', 'forest', 'clover', 'rainbow')),
  start_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 hours'
);
CREATE TABLE IF NOT EXISTS public.rc_lobby_players (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL REFERENCES public.rc_lobbies(code) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  x real, y real, angle real,
  last_seen timestamptz,
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS rc_lobby_players_code_idx ON public.rc_lobby_players (code);
CREATE INDEX IF NOT EXISTS rc_lobby_expiry_idx ON public.rc_lobbies (expires_at);

ALTER TABLE public.rc_friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rc_lobbies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rc_lobby_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rc_friendships, public.rc_lobbies, public.rc_lobby_players FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.rc_online_friends(p_action text DEFAULT 'list', p_username text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  me uuid := auth.uid();
  other_id uuid;
BEGIN
  IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT public.is_ban_active(ban_type, ban_until)) THEN
    RAISE EXCEPTION 'Connexion à un compte actif requise.';
  END IF;
  IF p_action IN ('add', 'accept', 'remove') THEN
    SELECT id INTO other_id FROM public.profiles
    WHERE lower(username) = lower(trim(p_username));
    IF other_id IS NULL OR other_id = me THEN RAISE EXCEPTION 'Joueur introuvable.'; END IF;
    IF p_action <> 'remove' AND (EXISTS (SELECT 1 FROM public.chat_blocks
      WHERE (blocker_id, blocked_id) IN ((me, other_id), (other_id, me)))
      OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = other_id AND NOT public.is_ban_active(ban_type, ban_until))) THEN
      RAISE EXCEPTION 'Joueur indisponible.';
    END IF;
    IF p_action = 'add' THEN
      INSERT INTO public.rc_friendships (requester, recipient) VALUES (me, other_id) ON CONFLICT DO NOTHING;
    ELSIF p_action = 'accept' THEN
      UPDATE public.rc_friendships SET accepted = true WHERE requester = other_id AND recipient = me;
    ELSE
      DELETE FROM public.rc_friendships WHERE (requester, recipient) IN ((me, other_id), (other_id, me));
    END IF;
  ELSIF p_action IS DISTINCT FROM 'list' THEN RAISE EXCEPTION 'Action inconnue.';
  END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('username', p.username, 'accepted', f.accepted,
    'incoming', f.recipient = me) ORDER BY lower(p.username))
    FROM public.rc_friendships f
    JOIN public.profiles p ON p.id = CASE WHEN f.requester = me THEN f.recipient ELSE f.requester END
    WHERE (f.requester = me OR f.recipient = me) AND NOT public.is_ban_active(p.ban_type, p.ban_until)
      AND NOT EXISTS (SELECT 1 FROM public.chat_blocks b
        WHERE (b.blocker_id, b.blocked_id) IN ((me, p.id), (p.id, me)))), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.rc_online_lobby(p_action text DEFAULT 'status', p_code text DEFAULT NULL, p_track text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  me uuid := auth.uid();
  room public.rc_lobbies%ROWTYPE;
  my_code text;
  requested_code text := upper(trim(p_code));
  new_leader uuid;
BEGIN
  IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT public.is_ban_active(ban_type, ban_until)) THEN
    RAISE EXCEPTION 'Connexion à un compte actif requise.';
  END IF;
  IF p_action IS DISTINCT FROM 'status' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('arcada:rc-player:' || me::text, 0));
  END IF;
  SELECT code INTO my_code FROM public.rc_lobby_players WHERE user_id = me;
  IF p_action = 'status' THEN
    SELECT * INTO room FROM public.rc_lobbies WHERE code = my_code AND expires_at > clock_timestamp();
    IF p_code IS NOT NULL AND room.code IS DISTINCT FROM requested_code THEN RETURN NULL; END IF;
  ELSIF p_action IN ('create', 'join') THEN
    DELETE FROM public.rc_lobby_players lp USING public.rc_lobbies l
    WHERE lp.user_id = me AND lp.code = l.code AND l.expires_at <= clock_timestamp();
    IF EXISTS (SELECT 1 FROM public.rc_lobby_players WHERE user_id = me) THEN RAISE EXCEPTION 'Quitte ton salon actuel d’abord.'; END IF;
    IF p_action = 'create' THEN
      DELETE FROM public.rc_lobbies WHERE expires_at <= clock_timestamp();
      INSERT INTO public.rc_lobbies (leader) VALUES (me) RETURNING * INTO room;
    ELSE
      SELECT * INTO room FROM public.rc_lobbies WHERE code = requested_code AND expires_at > clock_timestamp() FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Salon introuvable ou expiré.'; END IF;
      IF room.start_at IS NOT NULL THEN RAISE EXCEPTION 'La course a déjà été lancée.'; END IF;
      IF (SELECT count(*) FROM public.rc_lobby_players WHERE code = room.code) >= 8 THEN RAISE EXCEPTION 'Salon complet.'; END IF;
      IF EXISTS (SELECT 1 FROM public.chat_blocks b JOIN public.rc_lobby_players lp ON lp.code = room.code
        WHERE (b.blocker_id, b.blocked_id) IN ((me, lp.user_id), (lp.user_id, me))) THEN
        RAISE EXCEPTION 'Salon indisponible.';
      END IF;
    END IF;
    INSERT INTO public.rc_lobby_players (user_id, code) VALUES (me, room.code);
  ELSE
    SELECT * INTO room FROM public.rc_lobbies WHERE code = my_code AND expires_at > clock_timestamp() FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Salon indisponible.'; END IF;
    IF p_action = 'leave' THEN
      DELETE FROM public.rc_lobby_players WHERE code = room.code AND user_id = me;
      IF room.leader = me THEN
        SELECT user_id INTO new_leader FROM public.rc_lobby_players WHERE code = room.code ORDER BY joined_at, user_id LIMIT 1;
        IF new_leader IS NULL THEN DELETE FROM public.rc_lobbies WHERE code = room.code;
        ELSE UPDATE public.rc_lobbies SET leader = new_leader WHERE code = room.code;
        END IF;
      END IF;
      RETURN NULL;
    END IF;
    IF room.leader <> me THEN RAISE EXCEPTION 'Action réservée au chef du salon.'; END IF;
    IF p_action = 'reopen' THEN
      IF room.start_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.rc_lobby_players
        WHERE code = room.code AND finished_at IS NULL)
        AND clock_timestamp() < room.start_at + interval '10 minutes' THEN
        RAISE EXCEPTION 'La course est encore en cours.';
      END IF;
      UPDATE public.rc_lobbies SET start_at = NULL WHERE code = room.code RETURNING * INTO room;
      UPDATE public.rc_lobby_players SET x = NULL, y = NULL, angle = NULL, last_seen = NULL, finished_at = NULL WHERE code = room.code;
    ELSE
      IF room.start_at IS NOT NULL THEN RAISE EXCEPTION 'La course a déjà été lancée.'; END IF;
      IF p_action = 'map' THEN
        IF p_track IS NULL OR p_track NOT IN ('stade8', 'desert', 'neoncity', 'forest', 'clover', 'rainbow') THEN
          RAISE EXCEPTION 'Circuit inconnu.';
        END IF;
        UPDATE public.rc_lobbies SET track = p_track WHERE code = room.code RETURNING * INTO room;
      ELSIF p_action = 'start' THEN
        IF (SELECT count(*) FROM public.rc_lobby_players WHERE code = room.code) < 2 THEN RAISE EXCEPTION 'Deux joueurs minimum.'; END IF;
        UPDATE public.rc_lobbies SET start_at = clock_timestamp() + interval '8 seconds'
          WHERE code = room.code AND expires_at > clock_timestamp() + interval '11 minutes' RETURNING * INTO room;
        IF NOT FOUND THEN RAISE EXCEPTION 'Ce salon expire bientôt. Crée un nouveau salon.'; END IF;
      ELSE RAISE EXCEPTION 'Action inconnue.';
      END IF;
    END IF;
  END IF;
  IF room.code IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('code', room.code, 'track', room.track, 'start_at', room.start_at,
    'server_time', clock_timestamp(), 'leader', room.leader = me, 'players',
    (SELECT jsonb_agg(jsonb_build_object('username', p.username, 'leader', lp.user_id = room.leader,
      'self', lp.user_id = me, 'finished', lp.finished_at IS NOT NULL) ORDER BY lp.joined_at, lp.user_id)
    FROM public.rc_lobby_players lp JOIN public.profiles p ON p.id = lp.user_id WHERE lp.code = room.code));
END;
$$;

CREATE OR REPLACE FUNCTION public.rc_online_tick(p_code text, p_start_at timestamptz, p_x real, p_y real, p_angle real, p_finished boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  me uuid := auth.uid();
  room public.rc_lobbies%ROWTYPE;
  t timestamptz := clock_timestamp();
BEGIN
  IF me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND NOT public.is_ban_active(ban_type, ban_until)) THEN RETURN NULL; END IF;
  SELECT l.* INTO room FROM public.rc_lobbies l JOIN public.rc_lobby_players lp ON lp.code = l.code
  WHERE lp.user_id = me AND l.code = p_code AND l.expires_at > t AND l.start_at = p_start_at FOR SHARE OF l;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF t >= room.start_at AND t < room.start_at + interval '10 minutes'
    AND p_x BETWEEN -100 AND 4500 AND p_y BETWEEN -100 AND 3100 AND p_angle BETWEEN -100000 AND 100000 THEN
    UPDATE public.rc_lobby_players SET x = p_x, y = p_y, angle = p_angle, last_seen = t,
      finished_at = CASE WHEN p_finished AND t >= room.start_at + interval '12 seconds' THEN t END
    WHERE code = room.code AND user_id = me AND finished_at IS NULL
      AND (last_seen IS NULL OR last_seen < t - interval '100 milliseconds');
  END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('username', p.username, 'self', lp.user_id = me,
    'x', lp.x, 'y', lp.y, 'angle', lp.angle, 'finished_at', lp.finished_at,
    'connected', coalesce(lp.last_seen > t - interval '3 seconds', false))
    ORDER BY lp.finished_at NULLS LAST, lp.joined_at, lp.user_id)
    FROM public.rc_lobby_players lp JOIN public.profiles p ON p.id = lp.user_id
    WHERE lp.code = room.code), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.rc_online_friends(text, text), public.rc_online_lobby(text, text, text),
  public.rc_online_tick(text, timestamptz, real, real, real, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rc_online_friends(text, text), public.rc_online_lobby(text, text, text),
  public.rc_online_tick(text, timestamptz, real, real, real, boolean) TO authenticated;
COMMIT;
