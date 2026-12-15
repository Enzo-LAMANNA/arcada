// Système des 8 Rangs Arcada (Jeux + Classement Mondial 100 000 PTS max/jeu & pondération 0,85)
(function () {
  const TIERS = [
    { id: 'unranked', name: 'Non classé', icon: '—',  iconId: 'tier-unranked', color: '#94a3c4', bg: 'rgba(148,163,196,0.14)', border: '#475569' },
    { id: 'bronze',   name: 'Bronze',     icon: 'I',  iconId: 'tier-bronze',   color: '#C47B47', bg: 'rgba(154,91,50,0.22)',   border: '#9A5B32' },
    { id: 'argent',   name: 'Argent',     icon: 'II', iconId: 'tier-argent',   color: '#CBD5E1', bg: 'rgba(148,163,184,0.20)', border: '#94A3B8' },
    { id: 'or',       name: 'Or',         icon: 'III',iconId: 'tier-or',       color: '#FDE047', bg: 'rgba(245,158,11,0.22)',  border: '#F59E0B' },
    { id: 'diamant',  name: 'Diamant',    icon: 'IV', iconId: 'tier-diamant',  color: '#7DD3FC', bg: 'rgba(14,165,233,0.22)',  border: '#0EA5E9' },
    { id: 'emeraude', name: 'Émeraude',   icon: 'V',  iconId: 'tier-emeraude', color: '#6EE7B7', bg: 'rgba(16,185,129,0.22)',  border: '#10B981' },
    { id: 'champion', name: 'Champion',   icon: 'VI', iconId: 'tier-champion', color: '#C4B5FD', bg: 'rgba(139,92,246,0.24)',  border: '#8B5CF6' },
    { id: 'apex',     name: 'Apex',       icon: 'VII',iconId: 'tier-apex',     color: '#FCA5A5', bg: 'rgba(239,68,68,0.24)',   border: '#EF4444' },
    { id: 'arcadien', name: 'Arcadien',   icon: 'VIII',iconId: 'tier-arcadien',color: '#FFFFFF', bg: 'linear-gradient(90deg, #22d3ee, #ff2a85, #facc15, #10b981, #8b5cf6, #22d3ee)', border: '#67e8f9' }
  ];

  // Même ordre de 8 rangs pour le Classement Mondial (Arcadien = rang ultime à 1 000 000+ PTS & 10x #1)
  const GLOBAL_TIERS = TIERS;

  // Barème Mondial : 100 000 PTS max par jeu (60 000 Performance vs WR + 40 000 Rang) × Coeff. Popularité (N/5)
  const MAX_PERF_POINTS = 60000;
  const PARTICIPATION_POINTS = 2000;
  const TIER_POINTS = [5000, 9000, 14000, 19000, 25000, 30000, 35000, 40000];
  const POP_MIN_PLAYERS = 5;
  const DECAY_FACTOR = 0.85;

  // Seuils des 8 Rangs Mondiaux [Bronze, Argent, Or, Diamant, Émeraude, Champion, Apex, Arcadien (+10x #1)]
  const GLOBAL_THRESHOLDS = [5000, 50000, 120000, 200000, 300000, 420000, 520000, 1000000];
  const GLOBAL_RANK_LABELS = [
    '5 000+ pts',
    '50 000+ pts',
    '120 000+ pts',
    '200 000+ pts',
    '300 000+ pts',
    '420 000+ pts',
    '520 000+ pts',
    '1 000 000+ & 10× #1'
  ];

  // 42 classements recalibrés selon la mécanique réelle de chaque jeu (8 paliers : Bronze -> Arcadien)
  const GAME_THRESHOLDS = {
    // 6 Circuits RC Racing (chronos 3 tours en centièmes — calibrés sur les vrais chronos en jeu)
    'rc-racing':          { asc: true,  t: [8600,  7800,  7200,  6700,  6250,  5900,  5650,  5400] },
    'rc-racing-stade8':   { asc: true,  t: [8600,  7800,  7200,  6700,  6250,  5900,  5650,  5400] },
    'rc-racing-desert':   { asc: true,  t: [10000, 9100,  8400,  7800,  7300,  6900,  6600,  6350] },
    'rc-racing-neoncity': { asc: true,  t: [9100,  8300,  7650,  7100,  6650,  6250,  5950,  5700] },
    'rc-racing-forest':   { asc: true,  t: [9200,  8400,  7750,  7200,  6750,  6350,  6000,  5750] },
    'rc-racing-clover':   { asc: true,  t: [9000,  8200,  7550,  7000,  6550,  6200,  5900,  5650] },
    'rc-racing-rainbow':  { asc: true,  t: [11000, 10000, 9200,  8600,  8100,  7700,  7400,  7100] },

    // 36 Mini-jeux classés (score le plus élevé gagne)
    'horror-terminal': { asc: false, t: [1,     3,     6,     10,    14,     18,     22,     25] },
    'flappy-bird':     { asc: false, t: [3,     8,     16,    30,    50,     80,     120,    155] },
    'snake':           { asc: false, t: [50,    120,   240,   420,   680,    1050,   1500,   1950] },
    'crossy-chicken':  { asc: false, t: [30,    70,    130,   220,   340,    500,    700,    900] },
    'roboulon':        { asc: false, t: [1,     3,     6,     10,    16,     24,     34,     44] },
    'platformer':      { asc: false, t: [2,     4,     7,     12,    18,     26,     36,     46] },
    'hangman':         { asc: false, t: [2,     4,     7,     12,    18,     28,     40,     52] },
    'pong':            { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'pong-easy':       { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'pong-medium':     { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'pong-hard':       { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'chess':           { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'chess-easy':      { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'chess-medium':    { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'chess-hard':      { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'checkers':        { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'checkers-easy':   { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'checkers-medium': { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'checkers-hard':   { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'sudoku':          { asc: false, t: [800,   2000,  4200,  7200,  11000,  15500,  20500,  25500] },
    '2048':            { asc: false, t: [1000,  2800,  6500,  14000, 26000,  48000,  75000,  100000] },
    'dino-runner':     { asc: false, t: [250,   600,   1200,  2200,  3800,   6000,   8800,   11500] },
    'jetpack-joyride': { asc: false, t: [400,   1000,  2200,  4200,  7500,   12000,  18000,  23500] },
    'turbo-dash':      { asc: false, t: [500,   1300,  2800,  5200,  9000,   14500,  21000,  27000] },
    'piano-tiles':     { asc: false, t: [300,   900,   2200,  4800,  9000,   15500,  24000,  31000] },
    'dungeon-rpg':     { asc: false, t: [300,   800,   1800,  3500,  6500,   11000,  17000,  22000] },
    'space-invaders':  { asc: false, t: [400,   1000,  2200,  4200,  7000,   10500,  15000,  20000] },
    'asteroids':       { asc: false, t: [800,   2200,  5000,  10000, 18000,  30000,  46000,  60000] },
    'pacman':          { asc: false, t: [800,   2000,  4500,  8000,  13000,  20000,  28000,  38000] },
    'tetris':          { asc: false, t: [800,   2400,  6000,  13000, 25000,  45000,  72000,  95000] },
    'breakout':        { asc: false, t: [600,   1600,  3800,  7500,  13500,  22000,  34000,  44000] },
    'dig-dug':         { asc: false, t: [1500,  4200,  9500,  19000, 34000,  56000,  85000,  110000] },
    'qbert':           { asc: false, t: [1200,  3200,  7000,  14000, 25000,  42000,  64000,  82000] },
    'burgertime':      { asc: false, t: [1200,  3500,  8000,  16000, 28000,  46000,  70000,  90000] },
    'joust':           { asc: false, t: [1800,  5000,  11000, 22000, 40000,  68000,  105000, 135000] },
    'missile-command': { asc: false, t: [1500,  4500,  10000, 20000, 38000,  65000,  100000, 130000] },
    'tempest':         { asc: false, t: [2500,  7000,  16000, 32000, 58000,  95000,  145000, 185000] },
    'paperboy':        { asc: false, t: [1500,  4200,  9500,  19000, 34000,  56000,  85000,  110000] },
    'tapper':          { asc: false, t: [1200,  3500,  8000,  16000, 29000,  48000,  74000,  95000] },
    'bubble-bobble':   { asc: false, t: [4000,  12000, 28000, 60000, 115000, 200000, 320000, 410000] },
    'pang':            { asc: false, t: [12500, 35000, 80000, 160000, 300000, 500000, 780000, 1000000] },
    'snow-bros':       { asc: false, t: [3500,  10000, 24000, 50000, 95000,  165000, 260000, 335000] },
    'magma-slam':      { asc: false, t: [3500,  10000, 24000, 50000, 95000,  165000, 260000, 335000] },
    'astro-vac':       { asc: false, t: [3000,  8500,  20000, 42000, 80000,  140000, 220000, 285000] },
    'douane-express':     { asc: false, t: [800,   2200,  5000,  10000, 18000,  30000,  46000,  60000] },
    'air-hockey':         { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'air-hockey-easy':    { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'air-hockey-medium':  { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'air-hockey-hard':    { asc: false, t: [1,     2,     4,     8,     14,     22,     34,     45] },
    'color-splash':       { asc: false, t: [1500,  4000,  9000,  18000, 32000,  52000,  80000,  110000] },
    'critter-clash':      { asc: false, t: [1200,  3200,  7500,  15000, 27000,  45000,  70000,  95000] },
    'ring-rush':          { asc: false, t: [1500,  4000,  9000,  18000, 32000,  52000,  80000,  110000] },
    'steel-commando':     { asc: false, t: [1500,  4200,  9500,  19000, 34000,  56000,  85000,  115000] },
    'jet-blitz':          { asc: false, t: [1500,  4200,  9500,  19000, 34000,  56000,  85000,  115000] },
    'last-slash':         { asc: false, t: [1500,  4000,  9000,  18000, 32000,  52000,  80000,  110000] },
    'no-more':            { asc: false, t: [1500,  4200,  9500,  19000, 34000,  56000,  85000,  115000] },
    'pord-shift':         { asc: false, t: [1200,  3200,  7500,  15000, 27000,  45000,  70000,  95000] }
  };

  function getGameTier(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return TIERS[0];
    const cfg = GAME_THRESHOLDS[gameId] || { asc: false, t: [500, 1500, 4000, 9000, 18000, 32000, 50000, 65000] };
    let idx = 0;
    if (cfg.asc) {
      // Chronos (plus petit = meilleur) : tout chrono fini donne au moins Bronze
      idx = 1;
      for (let i = 0; i < cfg.t.length; i++) {
        if (sc <= cfg.t[i]) idx = i + 1;
      }
    } else {
      for (let i = 0; i < cfg.t.length; i++) {
        if (sc >= cfg.t[i]) idx = i + 1;
      }
    }
    return TIERS[Math.min(idx, TIERS.length - 1)];
  }

  // Points de RANG sur un jeu (2 000 participation, puis 5 000 -> 40 000)
  function computeGamePoints(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return 0;
    const tier = getGameTier(gameId, sc);
    const idx = TIERS.findIndex((t) => t.id === tier.id);
    if (idx <= 0) return PARTICIPATION_POINTS;
    return TIER_POINTS[Math.min(idx - 1, TIER_POINTS.length - 1)];
  }

  // Points de PERFORMANCE vs WR actuel du jeu (jusqu'à 60 000 PTS)
  function computePerfPoints(gameId, playerScore, wrScore, isAscOverride = null) {
    const p = Number(playerScore);
    const wr = Number(wrScore);
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(wr) || wr <= 0) return 0;
    const cfg = GAME_THRESHOLDS[gameId];
    const isAsc = isAscOverride !== null ? Boolean(isAscOverride) : Boolean(cfg && cfg.asc);
    const rawRatio = isAsc ? (wr / p) : (p / wr);
    const ratio = Math.max(0, Math.min(1, rawRatio));
    return Math.pow(ratio, 2) * MAX_PERF_POINTS;
  }

  // Coefficient de popularité anti-jeux déserts : LEAST(1.0, N / 5.0)
  function computePopCoeff(playersCount) {
    const n = Number(playersCount || 0);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(1, n / POP_MIN_PLAYERS);
  }

  // Score final d'un joueur sur un jeu donné (0..100 000 PTS)
  function computeGameWeightedPoints(gameId, playerScore, wrScore, playersCount, isAscOverride = null) {
    const perfPts = computePerfPoints(gameId, playerScore, wrScore, isAscOverride);
    const rankPts = computeGamePoints(gameId, playerScore);
    const popCoeff = computePopCoeff(playersCount);
    const total = Math.round((perfPts + rankPts) * popCoeff);
    return {
      pts: total,
      perfPts: Math.round(perfPts),
      rankPts,
      popCoeff
    };
  }

  // Score Mondial Total avec pondération décroissante 0,85^(i-1)
  function computeGlobalScoreFromGamePoints(pointsList) {
    if (!Array.isArray(pointsList) || !pointsList.length) return 0;
    const sorted = pointsList.map((v) => Math.max(0, Number(v) || 0)).sort((a, b) => b - a);
    let sum = 0;
    for (let i = 0; i < sorted.length; i++) {
      sum += sorted[i] * Math.pow(DECAY_FACTOR, i);
    }
    return Math.round(sum);
  }

  // Rang Mondial parmi les 8 rangs (Arcadien = 1 000 000+ PTS ET 10x #1)
  function getGlobalTier(globalScore, gamesPlayed = 1, firstPlaces = 0) {
    const sc = Number(globalScore || 0);
    const gp = Number(gamesPlayed || 0);
    const fp = Number(firstPlaces || 0);
    if (gp <= 0 || !Number.isFinite(sc) || sc < GLOBAL_THRESHOLDS[0]) return GLOBAL_TIERS[0];
    if (sc >= GLOBAL_THRESHOLDS[7] && fp >= 10) return GLOBAL_TIERS[8]; // Arcadien (ultime)
    for (let i = 6; i >= 0; i--) {
      if (sc >= GLOBAL_THRESHOLDS[i]) return GLOBAL_TIERS[i + 1];
    }
    return GLOBAL_TIERS[0];
  }

  function createTierIconEl(tier, size = 14) {
    const t = tier || TIERS[0];
    if (window.ArcadaIcons && t.iconId && window.ArcadaIcons.has(t.iconId)) {
      return window.ArcadaIcons.create(t.iconId, size, `tier-px-ico tier-px-${t.id}`);
    }
    const span = document.createElement('span');
    span.textContent = t.icon || '—';
    return span;
  }

  function createBadgeEl(tier) {
    const t = tier || TIERS[0];
    const el = document.createElement('span');
    el.className = `tier-badge tier-${t.id}`;
    el.title = `Rang ${t.name}`;
    if (t.id === 'unranked') {
      el.textContent = t.name;
      return el;
    }
    el.appendChild(createTierIconEl(t, 16));
    const lbl = document.createElement('span');
    lbl.textContent = t.name;
    el.appendChild(lbl);
    return el;
  }

  TIERS.forEach((t) => Object.freeze(t));
  Object.freeze(TIERS);
  Object.freeze(TIER_POINTS);
  Object.freeze(GLOBAL_THRESHOLDS);
  Object.freeze(GLOBAL_RANK_LABELS);
  Object.values(GAME_THRESHOLDS).forEach((cfg) => { Object.freeze(cfg.t); Object.freeze(cfg); });
  Object.freeze(GAME_THRESHOLDS);

  window.ArcadaRanks = Object.freeze({
    TIERS,
    GLOBAL_TIERS,
    GLOBAL_THRESHOLDS,
    GLOBAL_RANK_LABELS,
    MAX_PERF_POINTS,
    PARTICIPATION_POINTS,
    TIER_POINTS,
    POP_MIN_PLAYERS,
    DECAY_FACTOR,
    GAME_THRESHOLDS,
    getGameTier,
    getGlobalTier,
    computeGamePoints,
    computePerfPoints,
    computePopCoeff,
    computeGameWeightedPoints,
    computeGlobalScoreFromGamePoints,
    createTierIconEl,
    createBadgeEl
  });
})();
