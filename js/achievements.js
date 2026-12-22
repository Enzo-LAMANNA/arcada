// Arcada — Système complet de Succès & Trophées (Bronze, Argent, Or, Arcadien + Pop-up Toast)
(function () {
  if (window.ArcadaAchievements) return;

  const TIERS = [
    { id: 'bronze',   name: 'Bronze',   iconId: 'tier-bronze',   color: '#C47B47', rewardAc: 150 },
    { id: 'argent',   name: 'Argent',   iconId: 'tier-argent',   color: '#CBD5E1', rewardAc: 350 },
    { id: 'or',       name: 'Or',       iconId: 'tier-or',       color: '#FDE047', rewardAc: 750 },
    { id: 'arcadien', name: 'Arcadien', iconId: 'tier-arcadien', color: '#FFFFFF', rewardAc: 1500 }
  ];
  const TIER_MAP = new Map(TIERS.map((t) => [t.id, t]));

  const RANKED_BASE_GAMES = [
    'rc-racing', 'space-invaders', 'crossy-chicken', 'asteroids', 'piano-tiles',
    'jetpack-joyride', 'joust', 'missile-command', 'tempest', 'tapper',
    'pang', 'dig-dug', 'pacman', 'snake', 'qbert',
    'roboulon', 'tetris', 'sudoku', 'hangman', 'chess',
    'checkers', '2048', 'burgertime', 'bubble-bobble', 'snow-bros',
    'magma-slam', 'astro-vac', 'flappy-bird', 'platformer', 'dino-runner',
    'dungeon-rpg', 'pong', 'breakout', 'paperboy', 'turbo-dash',
    'douane-express', 'horror-terminal', 'air-hockey', 'color-splash', 'critter-clash',
    'ring-rush', 'steel-commando', 'jet-blitz', 'last-slash', 'no-more', 'pord-shift',
    'brick-duel', 'flappy-dunk', 'suika-merge', 'parking-jam'
  ];

  const GENRE_GROUPS = {
    action:     ['space-invaders', 'asteroids', 'joust', 'missile-command', 'tempest', 'pang', 'dig-dug', 'dungeon-rpg', 'breakout', 'color-splash', 'critter-clash', 'steel-commando', 'jet-blitz', 'last-slash', 'no-more'],
    classique:  ['pacman', 'snake', 'qbert', 'burgertime', 'paperboy', 'tapper'],
    reflexion:  ['tetris', 'sudoku', 'hangman', 'chess', 'checkers', '2048', 'roboulon', 'douane-express', 'suika-merge', 'parking-jam'],
    plateforme: ['bubble-bobble', 'snow-bros', 'magma-slam', 'astro-vac', 'platformer', 'pord-shift'],
    adresse:    ['flappy-bird', 'crossy-chicken', 'dino-runner', 'jetpack-joyride', 'piano-tiles', 'flappy-dunk'],
    course:     ['rc-racing', 'turbo-dash', 'ring-rush'],
    sport:      ['pong', 'air-hockey', 'brick-duel', 'flappy-dunk']
  };

  const TIER_ORDER = { unranked: 0, bronze: 1, argent: 2, or: 3, diamant: 4, emeraude: 5, champion: 6, apex: 7, arcadien: 8, x: 9 };

  function normalizeBaseGameId(gid) {
    if (!gid) return '';
    if (gid.startsWith('rc-racing-')) return 'rc-racing';
    return String(gid).replace(/-(easy|medium|hard)$/, '');
  }

  function buildContext(playerData) {
    const profile = (playerData && playerData.profile) || null;
    const globalRow = (playerData && playerData.global) || null;
    const rawScores = (playerData && playerData.scores) || [];
    const totalRankedPlayers = Number((playerData && playerData.total_ranked) || (globalRow && globalRow.total_ranked) || 0);
    const founderRank = Number(
      (playerData && playerData.founder_rank) ||
      (globalRow && globalRow.founder_rank) ||
      (profile && window.ArcadaAuth && window.ArcadaAuth.getFounderRank ? window.ArcadaAuth.getFounderRank(profile.id) : 0) ||
      0
    );

    const scoreMap = new Map();
    const baseGamesSet = new Set();
    let maxDescScore = 0;
    let hasUnrankedScore = false;
    const gameTierCounts = { bronze: 0, argent: 0, or: 0, diamant: 0, emeraude: 0, champion: 0, apex: 0, arcadien: 0 };

    rawScores.forEach((s) => {
      if (!s || !s.game_id) return;
      const val = Number(s.best_score || 0);
      if (!Number.isFinite(val) || val <= 0) return;
      scoreMap.set(s.game_id, val);
      const base = normalizeBaseGameId(s.game_id);
      if (RANKED_BASE_GAMES.includes(base)) {
        baseGamesSet.add(base);
        if (base === 'rc-racing') {
          const prev = scoreMap.get('rc-racing');
          if (prev === undefined || val < prev) scoreMap.set('rc-racing', val);
        }
      }
      if (s.sort_order !== 'asc' && s.score_unit !== 'cs' && val > maxDescScore) {
        maxDescScore = val;
      }
      if (window.ArcadaRanks && window.ArcadaRanks.getGameTier) {
        const tier = window.ArcadaRanks.getGameTier(s.game_id, val);
        const ord = TIER_ORDER[tier.id] || 0;
        if (ord === 0) hasUnrankedScore = true;
        if (ord >= 1) gameTierCounts.bronze++;
        if (ord >= 2) gameTierCounts.argent++;
        if (ord >= 3) gameTierCounts.or++;
        if (ord >= 4) gameTierCounts.diamant++;
        if (ord >= 5) gameTierCounts.emeraude++;
        if (ord >= 6) gameTierCounts.champion++;
        if (ord >= 7) gameTierCounts.apex++;
        if (ord >= 8) gameTierCounts.arcadien++;
      }
    });

    const perGamePts = (globalRow && globalRow.per_game_pts) || {};
    let firstPlaces = Number((globalRow && globalRow.first_places) || 0);
    let podiums = Number((globalRow && globalRow.podiums) || 0);
    if (!firstPlaces && !podiums && Object.keys(perGamePts).length) {
      Object.values(perGamePts).forEach((info) => {
        if (info && info.players >= 2) {
          if (info.pos === 1) firstPlaces++;
          if (info.pos <= 3) podiums++;
        }
      });
    }

    const globalScore = Number((globalRow && globalRow.global_score) || 0);
    const totalPlays = Number((globalRow && globalRow.total_plays) || 0);
    const globalTier = (window.ArcadaRanks && window.ArcadaRanks.getGlobalTier && globalRow)
      ? window.ArcadaRanks.getGlobalTier(globalScore, globalRow.games_played, firstPlaces)
      : { id: 'unranked' };
    const globalTierOrder = TIER_ORDER[globalTier.id] || 0;
    const globalRank = Number((globalRow && globalRow.rank) || 0);
    const bio = profile && profile.bio ? String(profile.bio).trim() : '';
    const hasAvatar = Boolean(profile && profile.avatar_url && /^https:\/\//.test(profile.avatar_url));
    const country = profile && profile.country_code ? String(profile.country_code).toUpperCase() : 'FR';
    const playtimeSec = Number((profile && profile.playtime_seconds) || 0);
    const arcoins = Number((profile && profile.arcoins) || 0);
    let ciscoLocal = false;
    try {
      if (profile && profile.id) ciscoLocal = window.localStorage.getItem('arcada_cisco_found_' + profile.id) === '1';
    } catch (_) {}
    const ciscoSecretFound = Boolean((profile && profile.cisco_secret_found) || ciscoLocal);

    let genresPlayedCount = 0;
    Object.values(GENRE_GROUPS).forEach((arr) => {
      if (arr.some((gid) => baseGamesSet.has(gid))) genresPlayedCount++;
    });

    return {
      hasProfile: Boolean(profile && profile.id),
      bio,
      hasAvatar,
      country,
      playtimeSec,
      arcoins,
      ciscoSecretFound,
      founderRank,
      scoreMap,
      baseGamesCount: baseGamesSet.size,
      maxDescScore,
      hasUnrankedScore,
      gameTierCounts,
      firstPlaces,
      podiums,
      globalScore,
      totalPlays,
      globalTierOrder,
      globalRank,
      totalRankedPlayers,
      genresPlayedCount
    };
  }

  // ==================== DÉFINITION DES 72 TROPHÉES (100 % ICÔNES PIXEL ART SVG) ====================
  const GENERAL_TROPHIES = [
    // ---- ARCADIEN (Ultimes & Mythiques) ----
    {
      id: 'arc_all_games',
      tier: 'arcadien',
      category: 'general',
      iconId: 'ach-globe',
      title: 'Tour du Monde Arcade',
      desc: 'Vous avez joué à tous les jeux au moins une fois (score sur les 37 jeux classés).',
      check: (c) => c.baseGamesCount >= RANKED_BASE_GAMES.length
    },
    {
      id: 'arc_top1_game',
      tier: 'arcadien',
      category: 'general',
      iconId: 'tier-or',
      title: 'Numéro Un Mondial',
      desc: 'Vous avez été Top 1 dans un jeu sur le classement mondial (au moins 2 joueurs classés).',
      check: (c) => c.firstPlaces >= 1
    },
    {
      id: 'arc_first_arcadien',
      tier: 'arcadien',
      category: 'general',
      iconId: 'tier-arcadien',
      title: 'L\'Élu d\'Arcada',
      desc: 'Atteindre le rang ultime Arcadien sur au moins 1 mini-jeu.',
      check: (c) => c.gameTierCounts.arcadien >= 1
    },
    {
      id: 'arc_global_top1',
      tier: 'arcadien',
      category: 'general',
      iconId: 'ach-temple',
      title: 'Empereur du Classement',
      desc: 'Occuper la 1ère place du Classement Mondial (au moins 2 joueurs classés).',
      check: (c) => c.globalRank === 1 && c.globalScore > 0 && c.totalRankedPlayers >= 2
    },
    {
      id: 'arc_five_top1',
      tier: 'arcadien',
      category: 'general',
      iconId: 'tier-argent',
      title: 'Hégémonie Totale',
      desc: 'Être Top 1 mondial sur 5 mini-jeux différents (≥ 2 joueurs).',
      check: (c) => c.firstPlaces >= 5
    },
    {
      id: 'arc_three_champion',
      tier: 'arcadien',
      category: 'general',
      iconId: 'tier-apex',
      title: 'Cœur de Champion',
      desc: 'Atteindre le rang Champion (ou plus) sur 3 mini-jeux différents.',
      check: (c) => c.gameTierCounts.champion >= 3
    },
    {
      id: 'arc_global_champion',
      tier: 'arcadien',
      category: 'general',
      iconId: 'tier-champion',
      title: 'Légende Vivante',
      desc: 'Atteindre le rang Champion au Classement Mondial (420 000+ PTS).',
      check: (c) => c.globalTierOrder >= 6
    },
    {
      id: 'arc_global_arcadien',
      tier: 'arcadien',
      category: 'general',
      iconId: 'ach-bolt',
      title: 'Dieu de la Borne',
      desc: 'Atteindre le rang Arcadien au Classement Mondial (1 000 000+ PTS).',
      check: (c) => c.globalTierOrder >= 8
    },
    {
      id: 'arc_global_rank_x',
      tier: 'arcadien',
      category: 'general',
      iconId: 'tier-x',
      title: 'X',
      desc: 'Atteindre le rang mondial ultime X (5 000 000+ PTS au Score Mondial).',
      rewardAc: 1000000,
      check: (c) => c.globalTierOrder >= 9 || c.globalScore >= 5000000
    },
    {
      id: 'arc_playtime_25h',
      tier: 'arcadien',
      category: 'general',
      iconId: 'clock',
      title: 'Gardien de Night City',
      desc: 'Cumuler 25 heures de jeu au total sur Arcada.',
      check: (c) => c.playtimeSec >= 25 * 3600
    },
    {
      id: 'or_playtime_5h',
      tier: 'or',
      category: 'general',
      iconId: 'clock',
      title: 'Noctambule Assidu',
      desc: 'Cumuler 5 heures de jeu au total sur Arcada.',
      check: (c) => c.playtimeSec >= 5 * 3600
    },
    {
      id: 'or_plays_100',
      tier: 'or',
      category: 'general',
      iconId: 'ach-joystick',
      title: 'Centurion de l\'Arcade',
      desc: 'Cumuler 100 parties jouées sur la plateforme.',
      check: (c) => c.totalPlays >= 100
    },
    {
      id: 'arg_playtime_1h',
      tier: 'argent',
      category: 'general',
      iconId: 'clock',
      title: 'Une Heure au Compteur',
      desc: 'Cumuler 1 heure de jeu au total sur Arcada.',
      check: (c) => c.playtimeSec >= 3600
    },
    {
      id: 'arg_plays_25',
      tier: 'argent',
      category: 'general',
      iconId: 'ach-dice',
      title: 'Habitué des Bornes',
      desc: 'Jouer au moins 25 parties sur Arcada.',
      check: (c) => c.totalPlays >= 25
    },
    {
      id: 'brz_playtime_10m',
      tier: 'bronze',
      category: 'fun',
      iconId: 'clock',
      title: 'Première Session',
      desc: 'Cumuler 10 minutes de temps de jeu sur Arcada.',
      check: (c) => c.playtimeSec >= 600
    },
    {
      id: 'brz_rich_1000',
      tier: 'bronze',
      category: 'fun',
      iconId: 'arcoin',
      title: 'Bourse Bien Garnie',
      desc: 'Posséder au moins 1 000 Arcoins sur son compte.',
      check: (c) => c.arcoins >= 1000
    },
    {
      id: 'or_rich_10000',
      tier: 'or',
      category: 'general',
      iconId: 'arcoin',
      title: 'Magnat des Pièces Néons',
      desc: 'Posséder au moins 10 000 Arcoins sur son compte.',
      check: (c) => c.arcoins >= 10000
    },

    // ---- OR (Gros exploits) ----
    {
      id: 'or_twenty_games',
      tier: 'or',
      category: 'general',
      iconId: 'ach-joystick',
      title: 'Vétéran de la Borne',
      desc: 'Enregistrer un score sur au moins 20 mini-jeux différents.',
      check: (c) => c.baseGamesCount >= 20
    },
    {
      id: 'or_three_top1',
      tier: 'or',
      category: 'general',
      iconId: 'ach-medal',
      title: 'Roi des Records',
      desc: 'Être Top 1 mondial sur 3 mini-jeux différents (≥ 2 joueurs).',
      check: (c) => c.firstPlaces >= 3
    },
    {
      id: 'or_first_diamond',
      tier: 'or',
      category: 'general',
      iconId: 'tier-diamant',
      title: 'Éclat de Diamant',
      desc: 'Atteindre le rang Diamant (ou plus) sur au moins 1 mini-jeu.',
      check: (c) => c.gameTierCounts.diamant >= 1
    },
    {
      id: 'or_first_emerald',
      tier: 'or',
      category: 'general',
      iconId: 'tier-emeraude',
      title: 'Maître Émeraude',
      desc: 'Atteindre le rang Émeraude (ou plus) sur au moins 1 mini-jeu.',
      check: (c) => c.gameTierCounts.emeraude >= 1
    },
    {
      id: 'or_five_gold',
      tier: 'or',
      category: 'general',
      iconId: 'arcoin',
      title: 'Chasseur d\'Or',
      desc: 'Atteindre le rang Or (ou plus) sur 5 mini-jeux différents.',
      check: (c) => c.gameTierCounts.or >= 5
    },
    {
      id: 'or_global_diamant',
      tier: 'or',
      category: 'general',
      iconId: 'tier-diamant',
      title: 'Élite Diamant',
      desc: 'Atteindre le rang Diamant au Classement Mondial (200 000+ PTS).',
      check: (c) => c.globalTierOrder >= 4
    },
    {
      id: 'or_fifty_k',
      tier: 'or',
      category: 'general',
      iconId: 'ach-burst',
      title: 'Machine à Points',
      desc: 'Dépasser 50 000 points sur un seul mini-jeu.',
      check: (c) => c.maxDescScore >= 50000
    },
    {
      id: 'or_all_genres',
      tier: 'or',
      category: 'general',
      iconId: 'ach-masks',
      title: 'Polyvalent Absolu',
      desc: 'Enregistrer un score dans chacune des 7 catégories de jeux.',
      check: (c) => c.genresPlayedCount >= 7
    },

    // ---- ARGENT (Progression solide) ----
    {
      id: 'arg_ten_games',
      tier: 'argent',
      category: 'general',
      iconId: 'ach-dice',
      title: 'Touche-à-Tout',
      desc: 'Enregistrer un score sur au moins 10 mini-jeux différents.',
      check: (c) => c.baseGamesCount >= 10
    },
    {
      id: 'arg_five_silver',
      tier: 'argent',
      category: 'general',
      iconId: 'arcoin',
      title: 'Collectionneur d\'Argent',
      desc: 'Atteindre le rang Argent (ou plus) sur 5 mini-jeux différents.',
      check: (c) => c.gameTierCounts.argent >= 5
    },
    {
      id: 'arg_first_gold',
      tier: 'argent',
      category: 'general',
      iconId: 'ach-sparkle',
      title: 'Premier Lingot',
      desc: 'Atteindre le rang Or (ou plus) sur au moins 1 mini-jeu.',
      check: (c) => c.gameTierCounts.or >= 1
    },
    {
      id: 'arg_first_podium',
      tier: 'argent',
      category: 'general',
      iconId: 'trophy',
      title: 'Sur la Boîte',
      desc: 'Finir sur le podium (Top 3) d\'un jeu avec au moins 2 joueurs classés.',
      check: (c) => c.podiums >= 1
    },
    {
      id: 'arg_three_podiums',
      tier: 'argent',
      category: 'general',
      iconId: 'ach-target',
      title: 'Habitué du Podium',
      desc: 'Cumuler au moins 3 podiums (Top 3) sur des mini-jeux différents.',
      check: (c) => c.podiums >= 3
    },
    {
      id: 'arg_global_argent',
      tier: 'argent',
      category: 'general',
      iconId: 'ach-chart',
      title: 'Joueur Confirmé',
      desc: 'Atteindre le rang Argent au Classement Mondial (50 000+ PTS).',
      check: (c) => c.globalTierOrder >= 2
    },
    {
      id: 'arg_global_or',
      tier: 'argent',
      category: 'general',
      iconId: 'tier-or',
      title: 'Pilier d\'Arcada',
      desc: 'Atteindre le rang Or au Classement Mondial (120 000+ PTS).',
      check: (c) => c.globalTierOrder >= 3
    },
    {
      id: 'arg_ten_k',
      tier: 'argent',
      category: 'general',
      iconId: 'ach-bolt',
      title: 'Club des 10 000',
      desc: 'Réaliser au moins 10 000 points sur n\'importe quel mini-jeu.',
      check: (c) => c.maxDescScore >= 10000
    },

    // ---- BRONZE (Découvertes & Trucs Bêtes / Fun !) ----
    {
      id: 'brz_welcome',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-ticket',
      title: 'Bienvenue dans l\'Arcade',
      desc: 'Créer un compte joueur sur Arcada. Facile, non ?',
      check: (c) => c.hasProfile
    },
    {
      id: 'brz_bio',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-pen',
      title: 'Poète du Dimanche',
      desc: 'Ajouter une biographie sur son profil (même trois petits mots !).',
      check: (c) => c.bio.length >= 1
    },
    {
      id: 'brz_bio_long',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-book',
      title: 'Raconte ta Vie',
      desc: 'Écrire une biographie d\'au moins 40 caractères sur son profil.',
      check: (c) => c.bio.length >= 40
    },
    {
      id: 'brz_avatar',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-frame',
      title: 'Tête d\'Affiche',
      desc: 'Ajouter sa propre photo de profil (.PNG ou .JPEG).',
      check: (c) => c.hasAvatar
    },
    {
      id: 'brz_full_profile',
      tier: 'bronze',
      category: 'fun',
      iconId: 'record-star',
      title: 'Profil 5 Étoiles',
      desc: 'Avoir à la fois une photo de profil ET une biographie remplie.',
      check: (c) => c.hasAvatar && c.bio.length >= 1
    },
    {
      id: 'brz_flag',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-plane',
      title: 'Passeport Exotique',
      desc: 'Choisir un autre drapeau que la France sur son profil.',
      check: (c) => c.hasProfile && c.country !== 'FR'
    },
    {
      id: 'brz_pioneer',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-fleur',
      title: 'Membre Fondateur',
      desc: 'Faire partie des 10 premiers joueurs à avoir créé un compte sur Arcada.',
      check: (c) => c.founderRank >= 1 && c.founderRank <= 10
    },
    {
      id: 'brz_first_score',
      tier: 'bronze',
      category: 'general',
      iconId: 'arcoin',
      title: 'Premier Crédit',
      desc: 'Enregistrer son tout premier score classé en Mode Solo.',
      check: (c) => c.baseGamesCount >= 1
    },
    {
      id: 'brz_three_games',
      tier: 'bronze',
      category: 'general',
      iconId: 'gamepad',
      title: 'Petit Curieux',
      desc: 'Enregistrer un score sur au moins 3 mini-jeux différents.',
      check: (c) => c.baseGamesCount >= 3
    },
    {
      id: 'brz_first_medal',
      tier: 'bronze',
      category: 'general',
      iconId: 'tier-bronze',
      title: 'Première Médaille',
      desc: 'Atteindre au moins le rang Bronze sur 1 mini-jeu.',
      check: (c) => c.gameTierCounts.bronze >= 1
    },
    {
      id: 'brz_tiny_score',
      tier: 'bronze',
      category: 'fun',
      iconId: 'ach-smile',
      title: 'L\'Important c\'est de Participer',
      desc: 'Enregistrer un tout petit score (sous le seuil Bronze) sur un mini-jeu.',
      check: (c) => c.hasUnrankedScore
    },
    {
      id: 'brz_global_bronze',
      tier: 'bronze',
      category: 'general',
      iconId: 'tier-bronze',
      title: 'Entrée au Panthéon',
      desc: 'Apparaître au Classement Mondial (au moins 1 score classé — rang Bronze).',
      check: (c) => c.globalTierOrder >= 1
    },
    {
      id: 'secret_cisco_cert',
      tier: 'or',
      category: 'fun',
      iconId: 'ach-passport',
      title: 'Certifié Cisco',
      desc: 'Retrouver la certification Cisco cachée dans le Village et la rapporter au PNJ perdu.',
      check: (c) => Boolean(c.ciscoSecretFound)
    }
  ];

  // ---- 1 TROPHÉE DÉDIÉ POUR CHACUN DES 37 MINI-JEUX CLASSÉS ----
  const GAME_TROPHY_SPECS = [
    ['rc-racing',       'argent', 'ach-car',      'Pilote Officiel',         'Terminer une course RC Racing sous 01:30.00.',           9000,  true],
    ['space-invaders',  'argent', 'ach-alien',    'Défenseur Galactique',    'Atteindre 2 500 pts dans Space Invaders.',               2500,  false],
    ['crossy-chicken',  'bronze', 'ach-chicken',  'Pourquoi le Poulet ?',    'Traverser 45 lignes dans Poulet Road.',                  45,    false],
    ['asteroids',       'argent', 'ach-rocket',   'Bricoleur Spatial',       'Marquer 4 000 pts dans Jupiter 2011.',                   4000,  false],
    ['piano-tiles',     'argent', 'ach-piano',    'Mozart en Pixels',        'Enchaîner jusqu\'à 1 000 pts sur Piano Tiles.',          1000,  false],
    ['jetpack-joyride', 'argent', 'ach-jetpack',  'À Fond la Caisse',        'Parcourir 1 500 m dans Jetpack Évasion.',                1500,  false],
    ['joust',           'argent', 'ach-bird',     'Chevalier Volant',        'Atteindre 6 000 pts dans Joust.',                        6000,  false],
    ['missile-command', 'argent', 'ach-rocket',   'Bouclier Urbain',         'Défendre vos villes jusqu\'à 6 000 pts.',                6000,  false],
    ['tempest',         'argent', 'ach-vortex',   'Maître du Vortex',        'Atteindre 9 000 pts dans Tempest.',                      9000,  false],
    ['tapper',          'argent', 'ach-mug',      'Barman Express',          'Servir les clients jusqu\'à 6 000 pts dans Tapper.',     6000,  false],
    ['pang',            'argent', 'ach-bubble',   'Bulle-Buster',            'Éclater les bulles jusqu\'à 8 000 pts dans Pang.',       8000,  false],
    ['dig-dug',         'argent', 'ach-pickaxe',  'Taupe Professionnelle',   'Atteindre 5 000 pts dans Dig Dug.',                      5000,  false],
    ['pacman',          'argent', 'ach-pacman',   'Gobe-Fantômes',           'Engloutir 3 500 pts dans Pac-Man.',                      3500,  false],
    ['snake',           'bronze', 'ach-snake',    'Anaconda Pixel',          'Atteindre 40 pts dans Snake.',                           40,    false],
    ['qbert',           'argent', 'ach-cube',     'Sauteur de Pyramide',     'Marquer 5 000 pts dans Q*bert.',                         5000,  false],
    ['roboulon',        'argent', 'ach-robot',    'Mécanicien Génial',       'Atteindre le niveau 6 dans Roboulon.',                   6,     false],
    ['tetris',          'argent', 'ach-bricks',   'Architecte des Blocs',    'Empiler les briques jusqu\'à 3 000 pts dans Tetris.',    3000,  false],
    ['sudoku',          'bronze', 'ach-grid',     'Cerveau en Béton',        'Marquer 500 pts au Sudoku.',                             500,   false],
    ['hangman',         'bronze', 'ach-pen',      'Maître du Dictionnaire',  'Enchaîner une série de 5 mots au Pendu.',                5,     false],
    ['chess',           'or',     'ach-chess',    'Petit Grand-Maître',      'Cumuler 5 victoires aux Échecs.',                        5,     false],
    ['checkers',        'or',     'ach-disc',     'Roi du Damier',           'Cumuler 5 victoires aux Dames.',                         5,     false],
    ['2048',            'argent', 'ach-grid',     'Fusion Ultime',           'Atteindre 4 000 pts sur 2048.',                          4000,  false],
    ['burgertime',      'argent', 'ach-burger',   'Chef Étoilé',             'Préparer des burgers jusqu\'à 5 000 pts.',               5000,  false],
    ['bubble-bobble',   'or',     'ach-dragon',   'Chasseur de Bulles',      'Atteindre 35 000 pts dans Bubble Bobble.',               35000, false],
    ['snow-bros',       'or',     'ach-snowman',  'Roi des Neiges',          'Rouler les ennemis jusqu\'à 35 000 pts dans Snow Bros.', 35000, false],
    ['magma-slam',      'or',     'ach-volcano',  'Cœur de Volcan',          'Dompter la lave jusqu\'à 35 000 pts dans Magma Slam.',   35000, false],
    ['astro-vac',       'or',     'ach-vac',      'Aspirateur Cosmique',     'Nettoyer la galaxie jusqu\'à 35 000 pts dans Astro Vac.',35000, false],
    ['flappy-bird',     'bronze', 'ach-bird',     'Battement d\'Ailes',      'Passer 15 tuyaux dans Flappy Bird.',                     15,    false],
    ['platformer',      'bronze', 'ach-runner',   'Aventurier 2D',           'Atteindre le niveau 5 dans Plateformer.',                5,     false],
    ['dino-runner',     'bronze', 'ach-dino',     'Sans Wi-Fi, Tranquille',  'Courir jusqu\'à 800 pts dans Dino Runner.',              800,   false],
    ['dungeon-rpg',     'argent', 'tier-argent',  'Pourfendeur de Monstres', 'Atteindre 1 000 pts dans Donjon RPG.',                   1000,  false],
    ['pong',            'bronze', 'ach-paddle',   'Raquette de Feu',         'Marquer 5 points contre l\'IA dans Pong.',               5,     false],
    ['breakout',        'argent', 'ach-bricks',   'Démolisseur',             'Casser les briques jusqu\'à 2 500 pts.',                 2500,  false],
    ['paperboy',        'argent', 'ach-news',     'Livreur Turbo',           'Distribuer les journaux jusqu\'à 5 000 pts.',            5000,  false],
    ['turbo-dash',      'argent', 'ach-wind',     'Vitesse Lumière',         'Filer dans le trafic jusqu\'à 2 000 pts.',               2000,  false],
    ['douane-express',  'argent', 'ach-passport', 'Inspecteur Impitoyable',  'Contrôler la frontière jusqu\'à 2 500 pts.',             2500,  false],
    ['horror-terminal', 'or',     'eye-on',       'Explorateur du Vide',     'Découvrir 15 codes secrets dans VOID.EXE.',              15,    false],
    ['air-hockey',      'argent', 'ach-paddle',   'Maître de la Glace',      'Remporter 3 victoires en Air Hockey.',                   3,     false],
    ['color-splash',    'argent', 'ach-sparkle',  'Artiste Urbain',          'Atteindre 5 000 pts dans Color Splash.',                 5000,  false],
    ['critter-clash',   'argent', 'ach-burst',    'Champion des Mascottes',  'Atteindre 4 500 pts dans Critter Clash.',                4500,  false],
    ['ring-rush',       'argent', 'ach-wind',     'Sprinteur Supersonique',  'Atteindre 4 200 pts dans Ring Rush.',                    4200,  false],
    ['steel-commando',  'argent', 'ach-target',   'Commando d\'Acier',       'Atteindre 4 200 pts dans Steel Commando.',               4200,  false],
    ['jet-blitz',       'or',     'ach-plane',    'As du Ciel',              'Atteindre 6 000 pts dans Jet Blitz.',                    6000,  false],
    ['last-slash',      'argent', 'tier-argent',  'Lame Silencieuse',        'Atteindre 4 500 pts dans Last Slash.',                   4500,  false],
    ['no-more',         'argent', 'ach-target',   'Sang-Froid Nocturne',     'Atteindre 3 800 pts dans NO MORE.',                      3800,  false],
    ['pord-shift',      'argent', 'ach-bolt',     'Maître des Phases',       'Atteindre 3 200 pts dans Pord Shift.',                   3200,  false],
    ['brick-duel',      'argent', 'ach-bricks',   'Briseur de Duel',         'Remporter 3 victoires dans Brick Duel 1v1.',             3,     false],
    ['flappy-dunk',     'argent', 'ach-bird',     'Dunk Céleste',            'Marquer 35 pts dans Basket Ailé.',                       35,    false],
    ['suika-merge',     'or',     'ach-sparkle',  'Maître de la Pastèque',   'Réaliser 3 pastèques en une partie de Pastèque Merge.',  3,     false],
    ['parking-jam',     'argent', 'ach-car',      'Voiturier de Minuit',     'Résoudre 10 casse-têtes dans Parking Puzzle.',           10,    false]
  ];

  const GAME_TROPHIES = GAME_TROPHY_SPECS.map(([gameId, tier, iconId, title, desc, target, isAsc]) => ({
    id: `game_${gameId}`,
    tier,
    category: 'game',
    gameId,
    iconId,
    title,
    desc,
    check: (c) => {
      const val = c.scoreMap.get(gameId);
      if (val === undefined || val <= 0) return false;
      return isAsc ? val <= target : val >= target;
    }
  }));

  function createTrophyIconEl(trophy, size = 24) {
    const iconId = (trophy && trophy.iconId) || 'trophy';
    if (window.ArcadaIcons && window.ArcadaIcons.has(iconId)) {
      return window.ArcadaIcons.create(iconId, size, 'trophy-px-ico');
    }
    if (window.ArcadaIcons && window.ArcadaIcons.has('trophy')) {
      return window.ArcadaIcons.create('trophy', size, 'trophy-px-ico');
    }
    const span = document.createElement('span');
    span.textContent = '*';
    return span;
  }

  const LIST = [...GENERAL_TROPHIES, ...GAME_TROPHIES];

  function evaluatePlayer(playerData) {
    const ctx = buildContext(playerData);
    const byTier = {
      bronze:   { unlocked: 0, total: 0 },
      argent:   { unlocked: 0, total: 0 },
      or:       { unlocked: 0, total: 0 },
      arcadien: { unlocked: 0, total: 0 }
    };
    let unlockedCount = 0;

    const items = LIST.map((t) => {
      let ok = false;
      try { ok = Boolean(ctx.hasProfile && t.check(ctx)); } catch (_) { ok = false; }
      byTier[t.tier].total += 1;
      if (ok) {
        unlockedCount += 1;
        byTier[t.tier].unlocked += 1;
      }
      const tierInfo = TIER_MAP.get(t.tier) || TIERS[0];
      const rewardAc = Number(t.rewardAc || tierInfo.rewardAc || 150);
      return { ...t, rewardAc, unlocked: ok };
    });

    return {
      total: LIST.length,
      unlockedCount,
      byTier,
      items
    };
  }

  // ==================== POP-UP TOAST LÉGER « VOUS AVEZ EU UN TROPHÉE » ====================
  const toastQueue = [];
  let toastActive = false;

  function ensureToastContainer() {
    let host = document.getElementById('arcTrophyToastHost');
    if (host) return host;
    host = document.createElement('div');
    host.id = 'arcTrophyToastHost';
    host.className = 'arc-trophy-toast-host';
    document.body.appendChild(host);
    return host;
  }

  function pumpToastQueue() {
    if (toastActive || !toastQueue.length) return;
    toastActive = true;
    const trophy = toastQueue.shift();
    const tierInfo = TIER_MAP.get(trophy.tier) || TIERS[0];
    const host = ensureToastContainer();

    const el = document.createElement('div');
    el.className = `arc-trophy-toast trophy-tier-${trophy.tier}`;
    el.setAttribute('role', 'status');

    const iconWrap = document.createElement('div');
    iconWrap.className = 'arc-trophy-toast-icon';
    iconWrap.appendChild(createTrophyIconEl(trophy, 26));

    const textWrap = document.createElement('div');
    textWrap.className = 'arc-trophy-toast-body';

    const head = document.createElement('div');
    head.className = 'arc-trophy-toast-head';
    if (window.ArcadaIcons && window.ArcadaIcons.has('trophy')) {
      head.appendChild(window.ArcadaIcons.create('trophy', 13));
    }
    const headTxt = document.createElement('span');
    const acTxt = trophy.rewardAc ? ` • +${Number(trophy.rewardAc).toLocaleString('fr-FR')} AC` : '';
    headTxt.textContent = `SUCCÈS DÉBLOQUÉ (${tierInfo.name.toUpperCase()})${acTxt}`;
    head.appendChild(headTxt);

    const title = document.createElement('div');
    title.className = 'arc-trophy-toast-title';
    title.textContent = trophy.title;

    const desc = document.createElement('div');
    desc.className = 'arc-trophy-toast-desc';
    desc.textContent = trophy.desc;

    textWrap.append(head, title, desc);
    el.append(iconWrap, textWrap);
    host.appendChild(el);

    let closed = false;
    const closeNow = () => {
      if (closed) return;
      closed = true;
      el.classList.add('leaving');
      setTimeout(() => {
        el.remove();
        toastActive = false;
        setTimeout(pumpToastQueue, 240);
      }, 280);
    };

    el.addEventListener('click', closeNow);
    setTimeout(closeNow, 4400);
  }

  const deferredToastQueue = [];
  let deferredMode = false;

  function isGameCurrentlyRunning() {
    return deferredMode || Boolean(typeof window !== 'undefined' && window.__arcadaGameActive === true);
  }

  function showToast(trophy) {
    if (!trophy) return;
    if (isGameCurrentlyRunning()) {
      if (!deferredToastQueue.some((t) => t && t.id === trophy.id)) {
        deferredToastQueue.push(trophy);
      }
      return;
    }
    toastQueue.push(trophy);
    pumpToastQueue();
  }

  function setDeferred(flag) {
    deferredMode = Boolean(flag);
    if (!deferredMode && deferredToastQueue.length > 0 && !(typeof window !== 'undefined' && window.__arcadaGameActive === true)) {
      while (deferredToastQueue.length > 0) {
        toastQueue.push(deferredToastQueue.shift());
      }
      pumpToastQueue();
    }
  }

  function getSeenKey(uid) {
    return `arcada_seen_trophies_v1_${uid}`;
  }

  function readSeenSet(uid) {
    try {
      const raw = window.localStorage.getItem(getSeenKey(uid));
      if (!raw) return null;
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? new Set(arr) : null;
    } catch (_) {
      return null;
    }
  }

  function writeSeenSet(uid, ids) {
    try {
      window.localStorage.setItem(getSeenKey(uid), JSON.stringify(Array.from(ids)));
    } catch (_) {}
  }

  let checkRunning = false;
  async function checkAndNotifyCurrentUser(preloadedCard = null) {
    if (checkRunning || !window.ArcadaAuth) return null;
    const snap = window.ArcadaAuth.getState ? window.ArcadaAuth.getState() : null;
    if (!snap || !snap.user || !snap.profile) return null;

    checkRunning = true;
    try {
      const card = preloadedCard || await window.ArcadaAuth.getPlayerPublicCard(snap.user.id);
      if (!card || !card.profile) return null;
      const result = evaluatePlayer(card);
      const unlockedIds = result.items.filter((t) => t.unlocked).map((t) => t.id);

      const seen = readSeenSet(snap.user.id);
      if (seen === null) {
        // Première initialisation sur ce navigateur : mémorise les trophées déjà acquis sans spammer
        writeSeenSet(snap.user.id, new Set(unlockedIds));
        return result;
      }

      const newlyUnlocked = result.items.filter((t) => t.unlocked && !seen.has(t.id));
      if (newlyUnlocked.length > 0) {
        newlyUnlocked.forEach((t) => {
          seen.add(t.id);
          showToast(t);
          if (window.ArcadaAuth && typeof window.ArcadaAuth.claimAchievementReward === 'function') {
            window.ArcadaAuth.claimAchievementReward(t.id, t.tier, t.rewardAc).catch(() => {});
          }
        });
        writeSeenSet(snap.user.id, seen);
      }
      return result;
    } catch (_) {
      return null;
    } finally {
      checkRunning = false;
    }
  }

  window.ArcadaAchievements = Object.freeze({
    TIERS: Object.freeze(TIERS),
    LIST: Object.freeze(LIST),
    createTrophyIconEl,
    evaluatePlayer,
    showToast,
    setDeferred,
    checkAndNotifyCurrentUser
  });
})();
