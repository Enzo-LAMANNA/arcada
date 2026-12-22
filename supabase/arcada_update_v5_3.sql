-- ============================================================================
-- ARCADA — MISE À JOUR V5.3 (100 % IDEMPOTENTE & PROTECTION TOTALE DES DONNÉES)
--   • ZÉRO suppression, réinitialisation ou altération des comptes, scores,
--     global_score, cumulative_points, arcoins ou statistiques existants.
--   • Enregistrement complet des 4 nouveaux jeux dans games_meta et
--     game_rank_thresholds :
--       1. brick-duel (+ easy / medium / hard) — Casse-Briques 1v1 Vertical
--       2. flappy-dunk                         — Basket Ailé Infini
--       3. suika-merge                         — Pastèque Merge (rang = nb pastèques)
--       4. parking-jam                         — Parking Puzzle (rang = nb casse-têtes)
--   • Mise à jour des helpers 1v1 (normalize_1v1_game_id, is_1v1_ranked_game,
--     award_1v1_match_points) pour inclure brick-duel (Local & Online).
--   • Ajout des 16 nouveaux skins exclusifs en Boutique (4 skins par jeu).
--   • Enrichissement du pool de quêtes horaires (get_my_hourly_quests) avec
--     les 4 nouveaux jeux.
-- À exécuter intégralement dans Supabase > SQL Editor > New Query > Run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. MÉTADONNÉES ANTI-TRICHE & CLASSEMENT DES 4 NOUVEAUX JEUX (games_meta)
-- ----------------------------------------------------------------------------
INSERT INTO public.games_meta (
  game_id, sort_order, score_unit, is_ranked,
  min_plausible_score, max_plausible_score, min_duration_sec,
  max_rate_per_sec, max_step_jump, burst_allowance
)
VALUES
  ('brick-duel',        'desc', 'vict', true, 1, 10000, 3,  2,   20,  20),
  ('brick-duel-easy',   'desc', 'vict', true, 1, 10000, 3,  2,   20,  20),
  ('brick-duel-medium', 'desc', 'vict', true, 1, 10000, 3,  2,   20,  20),
  ('brick-duel-hard',   'desc', 'vict', true, 1, 10000, 3,  2,   20,  20),
  ('flappy-dunk',       'desc', 'pts',  true, 1, 10000, 3, 12,  100,  50),
  ('suika-merge',       'desc', 'past', true, 1,   500, 3,  1,    5,   5),
  ('parking-jam',       'desc', 'puz',  true, 1,   500, 3,  2,    5,   5)
ON CONFLICT (game_id) DO UPDATE SET
  sort_order          = EXCLUDED.sort_order,
  score_unit          = EXCLUDED.score_unit,
  is_ranked           = EXCLUDED.is_ranked,
  min_plausible_score = EXCLUDED.min_plausible_score,
  max_plausible_score = GREATEST(public.games_meta.max_plausible_score, EXCLUDED.max_plausible_score),
  min_duration_sec    = EXCLUDED.min_duration_sec,
  max_rate_per_sec    = GREATEST(public.games_meta.max_rate_per_sec, EXCLUDED.max_rate_per_sec),
  max_step_jump       = GREATEST(public.games_meta.max_step_jump, EXCLUDED.max_step_jump),
  burst_allowance     = GREATEST(public.games_meta.burst_allowance, EXCLUDED.burst_allowance);

-- ----------------------------------------------------------------------------
-- 2. SEUILS DES 8 RANGS (BRONZE -> ARCADIEN) — 100 % SYNCHRONISÉS AVEC js/ranks.js
--    • brick-duel : 1v1 victoires (1 .. 50)
--    • flappy-dunk : points / paniers (8 .. 280)
--    • suika-merge : nombre de pastèques réalisées (1 .. 15)
--    • parking-jam : nombre de casse-têtes résolus (2 .. 60)
-- ----------------------------------------------------------------------------
INSERT INTO public.game_rank_thresholds
  (game_id, is_asc, t_bronze, t_argent, t_or, t_diamant, t_emeraude, t_champion, t_apex, t_arcadien)
VALUES
  ('brick-duel',        false, 1,  3,   6,  10,  15,  22,  35,  50),
  ('brick-duel-easy',   false, 1,  3,   6,  10,  15,  22,  35,  50),
  ('brick-duel-medium', false, 1,  3,   6,  10,  15,  22,  35,  50),
  ('brick-duel-hard',   false, 1,  3,   6,  10,  15,  22,  35,  50),
  ('flappy-dunk',       false, 8,  18,  35, 60,  95,  140, 200, 280),
  ('suika-merge',       false, 1,  2,   3,  4,   6,   8,   11,  15),
  ('parking-jam',       false, 2,  5,   10, 16,  24,  34,  46,  60)
ON CONFLICT (game_id) DO UPDATE SET
  is_asc     = EXCLUDED.is_asc,
  t_bronze   = EXCLUDED.t_bronze,
  t_argent   = EXCLUDED.t_argent,
  t_or       = EXCLUDED.t_or,
  t_diamant  = EXCLUDED.t_diamant,
  t_emeraude = EXCLUDED.t_emeraude,
  t_champion = EXCLUDED.t_champion,
  t_apex     = EXCLUDED.t_apex,
  t_arcadien = EXCLUDED.t_arcadien;

-- ----------------------------------------------------------------------------
-- 3. SYSTÈME 1v1 (LOCAL & ONLINE) : PRISE EN CHARGE DE brick-duel
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_1v1_game_id(p_game_id text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^chess(?:-(?:easy|medium|hard))?$'      THEN 'chess'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^checkers(?:-(?:easy|medium|hard))?$'   THEN 'checkers'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^pong(?:-(?:easy|medium|hard))?$'       THEN 'pong'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^air-hockey(?:-(?:easy|medium|hard))?$' THEN 'air-hockey'
    WHEN lower(trim(coalesce(p_game_id, ''))) ~ '^brick-duel(?:-(?:easy|medium|hard))?$' THEN 'brick-duel'
    WHEN lower(trim(coalesce(p_game_id, ''))) = 'snake' THEN 'snake'
    ELSE lower(trim(coalesce(p_game_id, '')))
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_1v1_ranked_game(p_game_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT public.normalize_1v1_game_id(p_game_id) IN ('chess', 'checkers', 'pong', 'air-hockey', 'brick-duel');
$$;

CREATE OR REPLACE FUNCTION public.award_1v1_match_points(
  p_game_id text,
  p_outcome text,
  p_duration_sec int DEFAULT 0,
  p_match_id text DEFAULT NULL,
  p_mode text DEFAULT '1v1_local'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prof public.profiles%ROWTYPE;
  v_base_game text := public.normalize_1v1_game_id(p_game_id);
  v_outcome text := lower(trim(coalesce(p_outcome, 'loss')));
  v_dur int := greatest(0, coalesce(p_duration_sec, 0));
  v_mode text := CASE WHEN lower(trim(coalesce(p_mode, ''))) = '1v1_online' THEN '1v1_online' ELSE '1v1_local' END;
  v_event_key text;
  v_last_at timestamptz;
  v_wins_before int := 0;
  v_local_wins int := 0;
  v_wins_after int := 0;
  v_new_matches int := 0;
  v_tier_id text := 'unranked';
  v_tier_name text := 'BRONZE';
  v_cap_before int := 0;
  v_mult numeric := 0.5;
  v_new_tier_id text := 'unranked';
  v_new_tier_name text := 'BRONZE';
  v_cap_after int := 0;
  v_record_pts_added int := 0;
  v_base_pts int := 0;
  v_total_pts int := 0;
  v_ac_added int := 0;
  v_ac_record_bonus int := 0;
  v_new_cumulative bigint := 0;
  v_new_global_score bigint := 0;
  v_new_arcoins bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'auth_required', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  IF v_base_game NOT IN ('chess', 'checkers', 'pong', 'air-hockey', 'brick-duel', 'snake') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_1v1_game', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  IF v_outcome NOT IN ('win', 'draw', 'loss') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_outcome', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  IF v_dur < 15 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_short', 'points_added', 0, 'arcoins_added', 0);
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_profile', 'points_added', 0, 'arcoins_added', 0);
  END IF;
  v_new_cumulative := coalesce(v_prof.cumulative_points, 0);
  v_new_global_score := coalesce(v_prof.global_score, 0);
  v_new_arcoins := coalesce(v_prof.arcoins, 0);

  IF public.is_ban_active(v_prof.ban_type, v_prof.ban_until) THEN
    RETURN jsonb_build_object('ok', false, 'reason', CASE WHEN v_prof.ban_type = 'shadow' THEN 'shadow' ELSE 'banned' END, 'points_added', 0, 'arcoins_added', 0);
  END IF;

  INSERT INTO public.user_1v1_stats (user_id, game_id, matches_played, wins, draws, losses, updated_at)
  VALUES (v_uid, v_base_game, 0, 0, 0, 0, now())
  ON CONFLICT (user_id, game_id) DO NOTHING;

  SELECT wins, matches_played INTO v_wins_before, v_new_matches
  FROM public.user_1v1_stats
  WHERE user_id = v_uid AND game_id = v_base_game
  FOR UPDATE;

  IF public.is_1v1_ranked_game(v_base_game) THEN
    SELECT coalesce(SUM(GREATEST(s.best_score, 0))::int, 0) INTO v_local_wins
    FROM public.scores s
    WHERE s.user_id = v_uid AND public.normalize_1v1_game_id(s.game_id) = v_base_game AND s.best_score > 0;
    v_wins_before := GREATEST(coalesce(v_wins_before, 0), coalesce(v_local_wins, 0));
  END IF;

  SELECT r.tier_id, r.tier_name, r.record_capital, r.mult
    INTO v_tier_id, v_tier_name, v_cap_before, v_mult
  FROM public.get_1v1_rank_info(v_wins_before) r;

  IF v_outcome = 'loss' THEN
    UPDATE public.user_1v1_stats
    SET matches_played = matches_played + 1, losses = losses + 1, updated_at = now()
    WHERE user_id = v_uid AND game_id = v_base_game
    RETURNING matches_played INTO v_new_matches;

    RETURN jsonb_build_object(
      'ok', true, 'game_id', v_base_game, 'outcome', 'loss',
      'base_pts', 0, 'multiplier', v_mult, 'tier_id', v_tier_id, 'tier_name', v_tier_name, 'new_tier_name', v_tier_name,
      'points_added', 0, 'record_pts_added', 0, 'arcoins_added', 0, 'arcoins_record_bonus', 0, 'arcoins', v_new_arcoins,
      'wins', v_wins_before, 'matches_played', v_new_matches,
      'cumulative_points', v_new_cumulative, 'global_score', v_new_global_score
    );
  END IF;

  SELECT created_at INTO v_last_at
  FROM public.global_score_events
  WHERE user_id = v_uid AND mode IN ('1v1_local', '1v1_online')
  ORDER BY created_at DESC LIMIT 1;

  IF v_last_at IS NOT NULL AND (now() - v_last_at) < interval '14 seconds' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'cooldown', 'points_added', 0, 'arcoins_added', 0, 'global_score', v_new_global_score);
  END IF;

  v_event_key := CASE
    WHEN p_match_id IS NOT NULL AND length(trim(p_match_id)) >= 4 THEN 'm1v1_' || left(trim(p_match_id), 80)
    ELSE 'm1v1_' || v_base_game || '_' || floor(extract(epoch from now()) / 15)::bigint::text
  END;

  v_base_pts := CASE WHEN v_outcome = 'win' THEN 200 ELSE 100 END;
  v_total_pts := ROUND(v_base_pts::numeric * v_mult)::int;
  v_ac_added := v_total_pts;

  INSERT INTO public.global_score_events (
    user_id, game_id, mode, event_key, points_added, tier_name, duration_sec
  ) VALUES (
    v_uid, v_base_game, v_mode, v_event_key, v_total_pts, v_tier_name, v_dur
  )
  ON CONFLICT (user_id, event_key) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_awarded', 'points_added', 0, 'arcoins_added', 0, 'global_score', v_new_global_score);
  END IF;

  v_wins_after := v_wins_before + CASE WHEN v_outcome = 'win' THEN 1 ELSE 0 END;

  UPDATE public.user_1v1_stats
  SET matches_played = matches_played + 1,
      wins = GREATEST(wins + CASE WHEN v_outcome = 'win' THEN 1 ELSE 0 END, v_wins_after),
      draws = draws + CASE WHEN v_outcome = 'draw' THEN 1 ELSE 0 END,
      updated_at = now()
  WHERE user_id = v_uid AND game_id = v_base_game
  RETURNING matches_played, wins INTO v_new_matches, v_wins_after;

  SELECT r.tier_id, r.tier_name, r.record_capital
    INTO v_new_tier_id, v_new_tier_name, v_cap_after
  FROM public.get_1v1_rank_info(v_wins_after) r;

  IF v_outcome = 'win' AND public.is_1v1_ranked_game(v_base_game) THEN
    v_record_pts_added := GREATEST(0, coalesce(v_cap_after, 0) - coalesce(v_cap_before, 0));
    IF v_new_tier_id IS NOT NULL AND v_new_tier_id <> 'unranked' THEN
      SELECT a.record_bonus_ac INTO v_ac_record_bonus FROM public.get_solo_arcoins_for_tier(v_new_tier_id) a;
      IF coalesce(v_ac_record_bonus, 0) > 0 THEN
        INSERT INTO public.user_game_tier_bonuses (user_id, game_id, tier_id, bonus_ac)
        VALUES (v_uid, v_base_game, v_new_tier_id, v_ac_record_bonus)
        ON CONFLICT (user_id, game_id, tier_id) DO NOTHING;
        IF NOT FOUND THEN
          v_ac_record_bonus := 0;
        END IF;
      END IF;
    END IF;
  END IF;

  PERFORM set_config('arcada.admin_bypass', '1', true);
  UPDATE public.profiles
  SET cumulative_points = coalesce(cumulative_points, 0) + v_total_pts,
      global_score = public.compute_user_record_capital(v_uid) + coalesce(cumulative_points, 0) + v_total_pts,
      arcoins = coalesce(arcoins, 0) + coalesce(v_ac_added, 0) + coalesce(v_ac_record_bonus, 0)
  WHERE id = v_uid
  RETURNING cumulative_points, global_score, arcoins INTO v_new_cumulative, v_new_global_score, v_new_arcoins;

  RETURN jsonb_build_object(
    'ok', true, 'game_id', v_base_game, 'outcome', v_outcome,
    'base_pts', v_base_pts, 'multiplier', v_mult,
    'tier_id', v_tier_id, 'tier_name', v_tier_name,
    'new_tier_id', v_new_tier_id, 'new_tier_name', v_new_tier_name,
    'points_added', v_total_pts, 'record_pts_added', v_record_pts_added,
    'arcoins_added', v_ac_added, 'arcoins_record_bonus', v_ac_record_bonus, 'arcoins', v_new_arcoins,
    'wins', v_wins_after, 'matches_played', v_new_matches,
    'cumulative_points', v_new_cumulative, 'global_score', v_new_global_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.award_1v1_match_points(text, text, int, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_1v1_match_points(text, text, int, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. BOUTIQUE & CASIER : 16 NOUVEAUX SKINS EXCLUSIFS (4 PAR NOUVEAU JEU)
-- ----------------------------------------------------------------------------
INSERT INTO public.shop_items (item_id, category, game_id, name, rarity, price_ac, is_starter)
VALUES
  ('skin_brick-duel_cyan_bar',    'game_skin', 'brick-duel',  'Raquette Duel Cyan',     'commun',     700,   false),
  ('skin_brick-duel_magma_bar',   'game_skin', 'brick-duel',  'Raquette Duel Magma',    'rare',       2300,  false),
  ('skin_brick-duel_violet_bar',  'game_skin', 'brick-duel',  'Raquette Duel Plasma',   'epique',     6800,  false),
  ('skin_brick-duel_prism_bar',   'game_skin', 'brick-duel',  'Raquette Prisme X',      'legendaire', 19500, false),
  ('skin_flappy-dunk_cyber_ball', 'game_skin', 'flappy-dunk', 'Ballon Cyber Cyan',      'commun',     750,   false),
  ('skin_flappy-dunk_street_pink','game_skin', 'flappy-dunk', 'Ballon Street Magenta',  'rare',       2400,  false),
  ('skin_flappy-dunk_solar_dunk', 'game_skin', 'flappy-dunk', 'Ballon Or Ailé',         'epique',     7200,  false),
  ('skin_flappy-dunk_galaxy_dunk','game_skin', 'flappy-dunk', 'Ballon Galaxie X',       'legendaire', 21000, false),
  ('skin_suika-merge_neon_jar',   'game_skin', 'suika-merge', 'Bocal Néon Émeraude',    'commun',     700,   false),
  ('skin_suika-merge_sakura_jar', 'game_skin', 'suika-merge', 'Bocal Nuit Sakura',      'rare',       2200,  false),
  ('skin_suika-merge_royal_melon','game_skin', 'suika-merge', 'Bocal Pastèque Or',      'epique',     6900,  false),
  ('skin_suika-merge_cosmic_jar', 'game_skin', 'suika-merge', 'Bocal Cosmique X',       'legendaire', 18500, false),
  ('skin_parking-jam_taxi_neon',  'game_skin', 'parking-jam', 'Taxi Cyber Jaune',       'commun',     750,   false),
  ('skin_parking-jam_police_unit','game_skin', 'parking-jam', 'Intercepteur Police',    'rare',       2500,  false),
  ('skin_parking-jam_hyper_pink', 'game_skin', 'parking-jam', 'Coupé Night Magenta',    'epique',     7400,  false),
  ('skin_parking-jam_stealth_x',  'game_skin', 'parking-jam', 'Supercar Noir Néon',     'legendaire', 20500, false)
ON CONFLICT (item_id) DO UPDATE SET
  category   = EXCLUDED.category,
  game_id    = EXCLUDED.game_id,
  name       = EXCLUDED.name,
  rarity     = EXCLUDED.rarity,
  price_ac   = EXCLUDED.price_ac,
  is_starter = EXCLUDED.is_starter;

-- ----------------------------------------------------------------------------
-- 5. QUÊTES HORAIRES : AJOUT DES 4 NOUVEAUX JEUX DANS LE POOL ALÉATOIRE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_hourly_quests()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_epoch bigint := floor(extract(epoch from now()))::bigint;
  v_bucket bigint := v_epoch / 3600;
  v_rem int := 3600 - (v_epoch % 3600)::int;
  v_cnt int := 0;
  v_seed1 bigint;
  v_seed2 bigint;
  v_seed3 bigint;
  v_short_pool jsonb := '[
    {"id":"sh_play_2","ev":"play","g":null,"t":2,"ac":300,"title":"Jouer 2 parties sur n''importe quel jeu"},
    {"id":"sh_snake_1","ev":"play","g":"snake","t":1,"ac":280,"title":"Jouer 1 partie de Snake"},
    {"id":"sh_pacman_1","ev":"play","g":"pacman","t":1,"ac":280,"title":"Jouer 1 partie de Pac-Man"},
    {"id":"sh_tetris_1","ev":"play","g":"tetris","t":1,"ac":300,"title":"Jouer 1 partie de Tetris"},
    {"id":"sh_dino_1","ev":"play","g":"dino-runner","t":1,"ac":260,"title":"Faire 1 course sur Dino Run"},
    {"id":"sh_rc_1","ev":"play","g":"rc-racing","t":1,"ac":320,"title":"Terminer 1 course sur RC Racing"},
    {"id":"sh_turbo_1","ev":"play","g":"turbo-dash","t":1,"ac":320,"title":"Rouler 1 partie sur Turbo Dash"},
    {"id":"sh_space_1","ev":"play","g":"space-invaders","t":1,"ac":280,"title":"Repousser une vague sur Space Invaders"},
    {"id":"sh_ring_1","ev":"play","g":"ring-rush","t":1,"ac":300,"title":"Courir 1 partie sur Ring Rush"},
    {"id":"sh_jet_1","ev":"play","g":"jet-blitz","t":1,"ac":300,"title":"Piloter 1 sortie sur Jet Blitz"},
    {"id":"sh_pendu_1","ev":"play","g":"hangman","t":1,"ac":260,"title":"Jouer 1 partie au Pendu"},
    {"id":"sh_score_1500","ev":"score","g":null,"t":1500,"ac":350,"title":"Atteindre 1 500 pts sur une partie"},
    {"id":"sh_win_1v1","ev":"win","g":null,"t":1,"ac":380,"title":"Gagner 1 manche en 1v1 (Pong, Brick Duel, Échecs, Dames, Air Hockey)"},
    {"id":"sh_steel_1","ev":"play","g":"steel-commando","t":1,"ac":320,"title":"Lancer 1 mission Steel Commando"},
    {"id":"sh_brickduel_1","ev":"play","g":"brick-duel","t":1,"ac":340,"title":"Disputer 1 duel sur Brick Duel 1v1"},
    {"id":"sh_flappydunk_1","ev":"play","g":"flappy-dunk","t":1,"ac":320,"title":"Enchaîner 1 run sur Basket Ailé"},
    {"id":"sh_suika_1","ev":"play","g":"suika-merge","t":1,"ac":340,"title":"Jouer 1 partie de Pastèque Merge"},
    {"id":"sh_parking_1","ev":"play","g":"parking-jam","t":1,"ac":320,"title":"Lancer 1 session de Parking Puzzle"}
  ]'::jsonb;
  v_long_pool jsonb := '[
    {"id":"lg_play_5","ev":"play","g":null,"t":5,"ac":900,"title":"Jouer 5 parties complètes dans l''heure"},
    {"id":"lg_score_8000","ev":"score","g":null,"t":8000,"ac":1000,"title":"Dépasser 8 000 pts sur un jeu d''arcade"},
    {"id":"lg_score_15000","ev":"score","g":null,"t":15000,"ac":1200,"title":"Réaliser un score de 15 000+ pts"},
    {"id":"lg_win_3","ev":"win","g":null,"t":3,"ac":1100,"title":"Remporter 3 victoires en 1v1"},
    {"id":"lg_play_3_nomore","ev":"play","g":"no-more","t":3,"ac":950,"title":"Survie : jouer 3 parties de NO MORE"},
    {"id":"lg_play_3_turbo","ev":"play","g":"turbo-dash","t":3,"ac":950,"title":"Enchaîner 3 courses sur Turbo Dash"},
    {"id":"lg_play_3_snake","ev":"play","g":"snake","t":3,"ac":850,"title":"Faire 3 parties de Snake"},
    {"id":"lg_play_3_pord","ev":"play","g":"pord-shift","t":3,"ac":950,"title":"Explorer 3 runs sur Pord Shift"},
    {"id":"lg_play_3_flappydunk","ev":"play","g":"flappy-dunk","t":3,"ac":950,"title":"Faire 3 parties de Basket Ailé"},
    {"id":"lg_play_3_suika","ev":"play","g":"suika-merge","t":3,"ac":1000,"title":"Jouer 3 parties de Pastèque Merge"},
    {"id":"lg_play_3_parking","ev":"play","g":"parking-jam","t":3,"ac":950,"title":"Enchaîner 3 sessions de Parking Puzzle"}
  ]'::jsonb;
  v_len_s int;
  v_len_l int;
  v_idx1 int;
  v_idx2 int;
  v_idx3 int;
  v_q jsonb;
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('hour_bucket', v_bucket, 'seconds_remaining', v_rem, 'quests', '[]'::jsonb);
  END IF;

  SELECT count(*)::int INTO v_cnt
  FROM public.user_hourly_quests
  WHERE user_id = v_uid AND hour_bucket = v_bucket;

  IF v_cnt < 3 THEN
    v_len_s := jsonb_array_length(v_short_pool);
    v_len_l := jsonb_array_length(v_long_pool);
    v_seed1 := abs(('x' || substr(md5(v_uid::text || ':' || v_bucket::text || ':s1'), 1, 8))::bit(32)::int);
    v_seed2 := abs(('x' || substr(md5(v_uid::text || ':' || v_bucket::text || ':s2'), 1, 8))::bit(32)::int);
    v_seed3 := abs(('x' || substr(md5(v_uid::text || ':' || v_bucket::text || ':l1'), 1, 8))::bit(32)::int);

    v_idx1 := (v_seed1 % v_len_s)::int;
    v_idx2 := (v_seed2 % v_len_s)::int;
    IF v_idx2 = v_idx1 THEN v_idx2 := (v_idx1 + 1) % v_len_s; END IF;
    v_idx3 := (v_seed3 % v_len_l)::int;

    v_q := v_short_pool->v_idx1;
    INSERT INTO public.user_hourly_quests (user_id, hour_bucket, slot, quest_id, kind, event_type, title, target_game_id, target_value, reward_ac)
    VALUES (v_uid, v_bucket, 1, v_q->>'id', 'short', v_q->>'ev', v_q->>'title', nullif(v_q->>'g', ''), (v_q->>'t')::int, (v_q->>'ac')::int)
    ON CONFLICT (user_id, hour_bucket, slot) DO NOTHING;

    v_q := v_short_pool->v_idx2;
    INSERT INTO public.user_hourly_quests (user_id, hour_bucket, slot, quest_id, kind, event_type, title, target_game_id, target_value, reward_ac)
    VALUES (v_uid, v_bucket, 2, v_q->>'id', 'short', v_q->>'ev', v_q->>'title', nullif(v_q->>'g', ''), (v_q->>'t')::int, (v_q->>'ac')::int)
    ON CONFLICT (user_id, hour_bucket, slot) DO NOTHING;

    v_q := v_long_pool->v_idx3;
    INSERT INTO public.user_hourly_quests (user_id, hour_bucket, slot, quest_id, kind, event_type, title, target_game_id, target_value, reward_ac)
    VALUES (v_uid, v_bucket, 3, v_q->>'id', 'long', v_q->>'ev', v_q->>'title', nullif(v_q->>'g', ''), (v_q->>'t')::int, (v_q->>'ac')::int)
    ON CONFLICT (user_id, hour_bucket, slot) DO NOTHING;
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(q.*) ORDER BY q.slot), '[]'::jsonb) INTO v_rows
  FROM public.user_hourly_quests q
  WHERE q.user_id = v_uid AND q.hour_bucket = v_bucket;

  RETURN jsonb_build_object(
    'hour_bucket', v_bucket,
    'seconds_remaining', v_rem,
    'quests', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_hourly_quests() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_hourly_quests() TO authenticated;

NOTIFY pgrst, 'reload schema';
