-- ============================================================================
-- ARCADA — MISE À JOUR V5.4 (100 % IDEMPOTENTE & PROTECTION TOTALE DES DONNÉES)
--   • ZÉRO suppression, réinitialisation ou altération des comptes, scores,
--     global_score, cumulative_points, arcoins ou statistiques existants.
--   • Fil d'actualités du Village (public.village_news + triggers automatiques
--     sur passage de rang, nouveau record & prise de la 1re place mondiale +
--     RPC get_village_news).
--   • Mur de Post-it & Graffitis éphémères 24h (public.village_wall_posts +
--     reset automatique toutes les 24 h UTC + RPC get_village_wall_posts &
--     create_village_wall_post).
--   • Chasse au secret Certification Cisco (profiles.cisco_secret_found +
--     exposition dans get_player_public_card + RPC get_cisco_secret_status &
--     claim_cisco_secret avec récompense unique +1 500 AC & trophée).
-- À exécuter intégralement dans Supabase > SQL Editor > New Query > Run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COLONNE SECRET CISCO SUR PROFILES + EXPOSITION DANS get_player_public_card
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cisco_secret_found boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_player_public_card(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH g AS (
    SELECT * FROM public.get_global_leaderboard_v2(1000) WHERE user_id = p_user_id
  ),
  sc AS (
    SELECT s.game_id, s.best_score, m.score_unit, m.sort_order, s.updated_at
    FROM public.scores s
    JOIN public.games_meta m ON m.game_id = s.game_id
    WHERE s.user_id = p_user_id AND m.is_ranked = true
    ORDER BY s.updated_at DESC
  )
  SELECT jsonb_build_object(
    'profile', (
      SELECT jsonb_build_object(
        'id', p.id,
        'username', p.username,
        'avatar_url', p.avatar_url,
        'bio', p.bio,
        'country_code', p.country_code,
        'arcoins', coalesce(p.arcoins, 0),
        'playtime_seconds', coalesce(p.playtime_seconds, 0),
        'cisco_secret_found', coalesce(p.cisco_secret_found, false),
        'admin_custom_tag', p.admin_custom_tag,
        'admin_custom_tag_color', p.admin_custom_tag_color,
        'equipped_cosmetics', coalesce(p.equipped_cosmetics, '{}'::jsonb),
        'created_at', p.created_at
      ) || CASE WHEN public.is_arcada_admin() THEN jsonb_build_object(
        'ban_type', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.ban_type ELSE 'none' END,
        'ban_until', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.ban_until ELSE NULL END,
        'ban_reason', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.ban_reason ELSE '' END,
        'banned_at', CASE WHEN public.is_ban_active(p.ban_type, p.ban_until) THEN p.banned_at ELSE NULL END
      ) ELSE '{}'::jsonb END
      FROM public.profiles p WHERE p.id = p_user_id
    ),
    'global', (SELECT to_jsonb(g.*) FROM g),
    'scores', coalesce((SELECT jsonb_agg(to_jsonb(sc.*)) FROM sc), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_player_public_card(uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. FIL D'ACTUALITÉS DU VILLAGE (EXPLOITS RÉCENTS DE TOUS LES JOUEURS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.village_news (
  id bigserial PRIMARY KEY,
  user_id uuid NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  username text NOT NULL,
  event_type text NOT NULL,
  game_id text NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_village_news_created_at ON public.village_news (created_at DESC);

ALTER TABLE public.village_news ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.village_news FROM anon, authenticated;
GRANT SELECT ON public.village_news TO anon, authenticated;

DROP POLICY IF EXISTS village_news_select_all ON public.village_news;
CREATE POLICY village_news_select_all ON public.village_news
  FOR SELECT TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.get_village_news(p_limit int DEFAULT 40)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(n.*) ORDER BY n.created_at DESC), '[]'::jsonb)
  FROM (
    SELECT id, user_id, username, event_type, game_id, message, created_at
    FROM public.village_news
    ORDER BY created_at DESC
    LIMIT LEAST(GREATEST(coalesce(p_limit, 40), 5), 80)
  ) n;
$$;

REVOKE ALL ON FUNCTION public.get_village_news(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_village_news(int) TO anon, authenticated;

-- Helper d'affichage lisible du nom de jeu pour les actualités serveur
CREATE OR REPLACE FUNCTION public.pretty_game_label(p_game_id text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE lower(trim(coalesce(p_game_id, '')))
    WHEN 'pacman'          THEN 'Pac-Man'
    WHEN '2048'            THEN '2048'
    WHEN 'tetris'          THEN 'Tetris'
    WHEN 'snake'           THEN 'Snake'
    WHEN 'flappy-bird'     THEN 'Flappy Bird'
    WHEN 'flappy-dunk'     THEN 'Basket Ailé'
    WHEN 'suika-merge'     THEN 'Pastèque Merge'
    WHEN 'parking-jam'     THEN 'Parking Puzzle'
    WHEN 'brick-duel'      THEN 'Brick Duel 1v1'
    WHEN 'brick-duel-easy'   THEN 'Brick Duel 1v1 (Facile)'
    WHEN 'brick-duel-medium' THEN 'Brick Duel 1v1 (Moyen)'
    WHEN 'brick-duel-hard'   THEN 'Brick Duel 1v1 (Difficile)'
    WHEN 'turbo-dash'      THEN 'Turbo Dash'
    WHEN 'dino-runner'     THEN 'Dino Runner'
    WHEN 'space-invaders'  THEN 'Space Invaders'
    WHEN 'ring-rush'       THEN 'Ring Rush'
    WHEN 'steel-commando'  THEN 'Steel Commando'
    WHEN 'jet-blitz'       THEN 'Jet Blitz'
    WHEN 'no-more'         THEN 'NO MORE'
    WHEN 'last-slash'      THEN 'Last Slash'
    WHEN 'pord-shift'      THEN 'Pord Shift'
    WHEN 'roboulon'        THEN 'RoBoulon'
    WHEN 'hangman'         THEN 'Pendu'
    WHEN 'paperboy'        THEN 'Paperboy'
    WHEN 'horror-terminal' THEN 'VOID.EXE'
    ELSE initcap(replace(coalesce(p_game_id, ''), '-', ' '))
  END;
$$;

-- Trigger non destructif sur public.scores : publie automatiquement passage de rang & nouveau record
CREATE OR REPLACE FUNCTION public.trg_village_news_on_score_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username text;
  v_ban_type text;
  v_ban_until timestamptz;
  v_old_score bigint := 0;
  v_old_tier text := 'unranked';
  v_new_tier text := 'unranked';
  v_new_tier_name text := '';
  v_game_label text;
  v_msg text;
  v_ev text;
BEGIN
  IF NEW.best_score IS NULL OR NEW.best_score <= 0 THEN
    RETURN NEW;
  END IF;
  IF public.is_rework_excluded_game(NEW.game_id) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.best_score = OLD.best_score THEN
    RETURN NEW;
  END IF;

  SELECT username, ban_type, ban_until INTO v_username, v_ban_type, v_ban_until
  FROM public.profiles WHERE id = NEW.user_id;
  IF v_username IS NULL OR public.is_ban_active(v_ban_type, v_ban_until) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_old_score := coalesce(OLD.best_score, 0);
  END IF;

  v_game_label := public.pretty_game_label(NEW.game_id);

  IF NOT public.is_1v1_ranked_game(NEW.game_id) THEN
    SELECT r.tier_id INTO v_old_tier FROM public.get_solo_tier_reward(NEW.game_id, v_old_score) r;
    SELECT r.tier_id, r.tier_name INTO v_new_tier, v_new_tier_name FROM public.get_solo_tier_reward(NEW.game_id, NEW.best_score) r;
  END IF;

  IF coalesce(v_new_tier, 'unranked') <> 'unranked' AND coalesce(v_new_tier, 'unranked') <> coalesce(v_old_tier, 'unranked') THEN
    v_ev := 'rank_up';
    v_msg := v_username || ' est passé rang ' || initcap(v_new_tier_name) || ' sur ' || v_game_label || ' !';
  ELSE
    v_ev := 'record';
    v_msg := v_username || ' a battu son record sur ' || v_game_label || ' (' || NEW.best_score::text || ') !';
  END IF;

  -- Anti-spam doux : pas de doublon identique dans les 20 dernières secondes
  IF NOT EXISTS (
    SELECT 1 FROM public.village_news
    WHERE user_id = NEW.user_id AND game_id = NEW.game_id AND event_type = v_ev
      AND created_at > now() - interval '20 seconds'
  ) THEN
    INSERT INTO public.village_news (user_id, username, event_type, game_id, message)
    VALUES (NEW.user_id, v_username, v_ev, NEW.game_id, v_msg);

    -- Garde un historique propre (~150 dernières actualités max)
    DELETE FROM public.village_news
    WHERE id IN (
      SELECT id FROM public.village_news ORDER BY created_at DESC OFFSET 150
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_village_news_on_score ON public.scores;
CREATE TRIGGER trg_village_news_on_score
  AFTER INSERT OR UPDATE OF best_score ON public.scores
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_village_news_on_score_fn();

-- Trigger non destructif sur public.profiles : publie la prise de la 1re place mondiale
CREATE OR REPLACE FUNCTION public.trg_village_news_on_top1_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_other_max bigint := 0;
  v_last_top1_uid uuid;
BEGIN
  IF coalesce(NEW.global_score, 0) <= coalesce(OLD.global_score, 0) OR coalesce(NEW.global_score, 0) <= 0 THEN
    RETURN NEW;
  END IF;
  IF public.is_ban_active(NEW.ban_type, NEW.ban_until) THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(MAX(global_score), 0) INTO v_other_max
  FROM public.profiles
  WHERE id <> NEW.id AND NOT public.is_ban_active(ban_type, ban_until);

  IF NEW.global_score > v_other_max AND v_other_max > 0 THEN
    SELECT user_id INTO v_last_top1_uid
    FROM public.village_news
    WHERE event_type = 'rank_1'
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_last_top1_uid IS DISTINCT FROM NEW.id THEN
      INSERT INTO public.village_news (user_id, username, event_type, game_id, message)
      VALUES (NEW.id, NEW.username, 'rank_1', NULL, NEW.username || ' a pris la 1re place mondiale !');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_village_news_on_top1 ON public.profiles;
CREATE TRIGGER trg_village_news_on_top1
  AFTER UPDATE OF global_score ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_village_news_on_top1_fn();

-- ----------------------------------------------------------------------------
-- 3. MUR DE POST-IT & GRAFFITIS ÉPHÉMÈRES (RESET AUTOMATIQUE TOUTES LES 24H)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.village_wall_posts (
  id bigserial PRIMARY KEY,
  day_bucket bigint NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  username text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('note', 'graffiti')),
  content text NOT NULL DEFAULT '',
  pixel_data text NULL,
  color text NOT NULL DEFAULT '#fef08a',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_village_wall_day ON public.village_wall_posts (day_bucket, created_at DESC);

ALTER TABLE public.village_wall_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.village_wall_posts FROM anon, authenticated;
GRANT SELECT ON public.village_wall_posts TO anon, authenticated;

DROP POLICY IF EXISTS village_wall_posts_select_all ON public.village_wall_posts;
CREATE POLICY village_wall_posts_select_all ON public.village_wall_posts
  FOR SELECT TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.get_village_wall_posts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_epoch bigint := floor(extract(epoch from now()))::bigint;
  v_day bigint := v_epoch / 86400;
  v_rem int := 86400 - (v_epoch % 86400)::int;
  v_rows jsonb;
BEGIN
  -- Reset automatique 24h : supprime uniquement les post-it/graffitis des jours expirés
  DELETE FROM public.village_wall_posts WHERE day_bucket < v_day;

  SELECT coalesce(jsonb_agg(to_jsonb(w.*) ORDER BY w.created_at DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT id, user_id, username, kind, content, pixel_data, color, created_at
    FROM public.village_wall_posts
    WHERE day_bucket = v_day
    ORDER BY created_at DESC
    LIMIT 60
  ) w;

  RETURN jsonb_build_object(
    'day_bucket', v_day,
    'reset_in_sec', v_rem,
    'posts', v_rows
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_village_wall_post(
  p_kind text,
  p_text text DEFAULT '',
  p_pixel_data text DEFAULT NULL,
  p_color text DEFAULT '#fef08a'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_epoch bigint := floor(extract(epoch from now()))::bigint;
  v_day bigint := v_epoch / 86400;
  v_kind text := CASE WHEN lower(trim(coalesce(p_kind, ''))) = 'graffiti' THEN 'graffiti' ELSE 'note' END;
  v_text text := left(trim(regexp_replace(coalesce(p_text, ''), '[<>\x00-\x1F\x7F]', '', 'g')), 120);
  v_pixels text := NULL;
  v_color text := CASE WHEN coalesce(p_color, '') ~ '^#[0-9a-fA-F]{6}$' THEN p_color ELSE '#fef08a' END;
  v_recent int := 0;
  v_today_cnt int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connecte-toi pour publier sur le mur.');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profil introuvable.');
  END IF;
  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Publication non autorisée.');
  END IF;

  IF v_kind = 'note' THEN
    IF length(v_text) < 2 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Écris au moins 2 caractères pour ton post-it.');
    END IF;
  ELSE
    v_pixels := trim(coalesce(p_pixel_data, ''));
    IF v_pixels !~ '^[0-9a-z]{256}$' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Données de graffiti invalides.');
    END IF;
    v_text := left(v_text, 60);
  END IF;

  -- Purge douce des jours expirés
  DELETE FROM public.village_wall_posts WHERE day_bucket < v_day;

  SELECT count(*)::int INTO v_recent
  FROM public.village_wall_posts
  WHERE user_id = v_uid AND created_at > now() - interval '10 seconds';
  IF v_recent > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Attends quelques secondes avant de publier à nouveau.');
  END IF;

  SELECT count(*)::int INTO v_today_cnt
  FROM public.village_wall_posts
  WHERE user_id = v_uid AND day_bucket = v_day;
  IF v_today_cnt >= 12 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Limite atteinte (12 publications par 24 h).');
  END IF;

  INSERT INTO public.village_wall_posts (day_bucket, user_id, username, kind, content, pixel_data, color)
  VALUES (v_day, v_uid, v_prof.username, v_kind, v_text, v_pixels, v_color);

  RETURN jsonb_build_object('ok', true, 'day_bucket', v_day);
END;
$$;

REVOKE ALL ON FUNCTION public.get_village_wall_posts() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_village_wall_post(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_village_wall_posts() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_village_wall_post(text, text, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. CHASSE AU SECRET : CERTIFICATION CISCO (1 SEULE FOIS / JOUEUR, +1 500 AC)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_cisco_secret_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'found', coalesce((SELECT cisco_secret_found FROM public.profiles WHERE id = auth.uid()), false)
  );
$$;

CREATE OR REPLACE FUNCTION public.claim_cisco_secret()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_reward int := 1500;
  v_new_ac bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Connexion requise pour valider le secret Cisco.');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Profil introuvable.');
  END IF;
  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Action non autorisée.');
  END IF;

  IF coalesce(v_prof.cisco_secret_found, false) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'already_found', true,
      'arcoins', coalesce(v_prof.arcoins, 0)
    );
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET cisco_secret_found = true,
      arcoins = coalesce(arcoins, 0) + v_reward
  WHERE id = v_uid
  RETURNING arcoins INTO v_new_ac;

  -- Enregistre aussi le trophée dans user_achievement_claims pour empêcher tout double gain
  INSERT INTO public.user_achievement_claims (user_id, ach_id, reward_ac)
  VALUES (v_uid, 'secret_cisco_cert', v_reward)
  ON CONFLICT (user_id, ach_id) DO NOTHING;

  -- Publie l'exploit dans le Fil d'Actualités du Village
  INSERT INTO public.village_news (user_id, username, event_type, game_id, message)
  VALUES (v_uid, v_prof.username, 'cisco_secret', NULL, v_prof.username || ' a retrouvé la certification Cisco cachée dans le Village !');

  RETURN jsonb_build_object(
    'ok', true,
    'reward_ac', v_reward,
    'arcoins', coalesce(v_new_ac, 0),
    'achievement_id', 'secret_cisco_cert'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_cisco_secret_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_cisco_secret() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cisco_secret_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_cisco_secret() TO authenticated;

NOTIFY pgrst, 'reload schema';
