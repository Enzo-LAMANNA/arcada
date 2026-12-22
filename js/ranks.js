// Système des Rangs Arcada (8 Rangs par Jeu + Rang Mondial Ultime X à 5 000 000 PTS + Barèmes Arcoins & Double Moteur)
(function () {
  const TIERS = [
    { id: 'unranked', name: 'Non classé', icon: '—', iconId: 'tier-unranked', color: '#94a3c4', bg: 'rgba(148,163,196,0.14)', border: '#475569' },
    { id: 'bronze',   name: 'Bronze',     icon: '',  iconId: 'tier-bronze',   color: '#C47B47', bg: 'rgba(154,91,50,0.22)',   border: '#9A5B32' },
    { id: 'argent',   name: 'Argent',     icon: '',  iconId: 'tier-argent',   color: '#CBD5E1', bg: 'rgba(148,163,184,0.20)', border: '#94A3B8' },
    { id: 'or',       name: 'Or',         icon: '',  iconId: 'tier-or',       color: '#FDE047', bg: 'rgba(245,158,11,0.22)',  border: '#F59E0B' },
    { id: 'diamant',  name: 'Diamant',    icon: '',  iconId: 'tier-diamant',  color: '#7DD3FC', bg: 'rgba(14,165,233,0.22)',  border: '#0EA5E9' },
    { id: 'emeraude', name: 'Émeraude',   icon: '',  iconId: 'tier-emeraude', color: '#6EE7B7', bg: 'rgba(16,185,129,0.22)',  border: '#10B981' },
    { id: 'champion', name: 'Champion',   icon: '',  iconId: 'tier-champion', color: '#C4B5FD', bg: 'rgba(139,92,246,0.24)',  border: '#8B5CF6' },
    { id: 'apex',     name: 'Apex',       icon: '',  iconId: 'tier-apex',     color: '#FCA5A5', bg: 'rgba(239,68,68,0.24)',   border: '#EF4444' },
    { id: 'arcadien', name: 'Arcadien',   icon: '',  iconId: 'tier-arcadien', color: '#FFFFFF', bg: 'linear-gradient(90deg, #22d3ee, #ff2a85, #facc15, #10b981, #8b5cf6, #22d3ee)', border: '#67e8f9' }
  ];

  const RANK_X_TIER = Object.freeze({
    id: 'x',
    name: 'X',
    icon: '',
    iconId: 'tier-x',
    color: '#ffffff',
    bg: '#05060d',
    border: '#22d3ee'
  });

  // 9 Rangs Mondiaux : Bronze -> Arcadien (1 000 000) -> X (5 000 000 Noir Néon)
  const GLOBAL_TIERS = [...TIERS, RANK_X_TIER];

  // Double Moteur V4 + Économie Arcoins V5
  const RECORD_CAPITAL_POINTS = [1000, 2500, 4500, 7000, 10000, 13000, 16000, 20000];
  const SOLO_TIER_POINTS = [50, 100, 175, 250, 325, 400, 500, 600];
  const SOLO_ARCOINS_PER_GAME = [50, 100, 150, 225, 300, 400, 500, 600];
  const SOLO_ARCOINS_NEW_RECORD = [150, 300, 500, 800, 1200, 1800, 2500, 4000];
  const ONE_V_ONE_THRESHOLDS = [1, 3, 6, 10, 15, 22, 35, 50];
  const ONE_V_ONE_MULTIPLIERS = [0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.8, 2.0];
  const ONE_V_ONE_BASE_POINTS = { win: 200, draw: 100, loss: 0 };
  const ONE_V_ONE_ARCOINS_BASE = { win: 200, draw: 100, loss: 0 };

  // Compat héritée
  const MAX_PERF_POINTS = 60000;
  const PARTICIPATION_POINTS = 2000;
  const TIER_POINTS = RECORD_CAPITAL_POINTS;
  const POP_MIN_PLAYERS = 5;
  const DECAY_FACTOR = 0.85;

  // Seuils des 9 Rangs Mondiaux [Bronze .. Arcadien (1M) .. X (5M)]
  const GLOBAL_THRESHOLDS = [5000, 50000, 120000, 200000, 300000, 420000, 520000, 1000000, 5000000];
  const GLOBAL_RANK_LABELS = [
    '5 000+ PTS',
    '50 000+ PTS',
    '120 000+ PTS',
    '200 000+ PTS',
    '300 000+ PTS',
    '420 000+ PTS',
    '520 000+ PTS',
    '1 000 000+ PTS',
    '5 000 000+ PTS'
  ];

  // Paliers calibrés pour tous les jeux actifs (8 paliers : Bronze -> Arcadien)
  const GAME_THRESHOLDS = {
    // 6 Circuits RC Racing (chronos 3 tours en centièmes)
    'rc-racing':          { asc: true,  t: [8600,  7800,  7200,  6700,  6250,  5900,  5650,  5400] },
    'rc-racing-stade8':   { asc: true,  t: [8600,  7800,  7200,  6700,  6250,  5900,  5650,  5400] },
    'rc-racing-desert':   { asc: true,  t: [10000, 9100,  8400,  7800,  7300,  6900,  6600,  6350] },
    'rc-racing-neoncity': { asc: true,  t: [9100,  8300,  7650,  7100,  6650,  6250,  5950,  5700] },
    'rc-racing-forest':   { asc: true,  t: [9200,  8400,  7750,  7200,  6750,  6350,  6000,  5750] },
    'rc-racing-clover':   { asc: true,  t: [9000,  8200,  7550,  7000,  6550,  6200,  5900,  5650] },
    'rc-racing-rainbow':  { asc: true,  t: [11000, 10000, 9200,  8600,  8100,  7700,  7400,  7100] },

    // Mini-jeux classés
    'horror-terminal': { asc: false, t: [1,     3,     6,     10,    14,     18,     22,     25] },
    'flappy-bird':     { asc: false, t: [3,     8,     16,    30,    50,     80,     120,    155] },
    'snake':           { asc: false, t: [50,    120,   240,   420,   680,    1050,   1500,   1950] },
    'crossy-chicken':  { asc: false, t: [30,    70,    130,   220,   340,    500,    700,    900] },
    'roboulon':        { asc: false, t: [1,     3,     6,     10,    16,     24,     34,     44] },
    'platformer':      { asc: false, t: [2,     4,     7,     12,    18,     26,     36,     46] },
    'hangman':         { asc: false, t: [2,     4,     7,     12,    18,     28,     40,     52] },
    'pong':            { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'pong-easy':       { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'pong-medium':     { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'pong-hard':       { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'chess':           { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'chess-easy':      { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'chess-medium':    { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'chess-hard':      { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'checkers':        { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'checkers-easy':   { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'checkers-medium': { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'checkers-hard':   { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'sudoku':          { asc: false, t: [800,   2000,  4200,  7200,  11000,  15500,  20500,  25500] },
    'sudoku-easy':     { asc: false, t: [800,   2000,  4200,  7200,  11000,  15500,  20500,  25500] },
    'sudoku-medium':   { asc: false, t: [800,   2000,  4200,  7200,  11000,  15500,  20500,  25500] },
    'sudoku-hard':     { asc: false, t: [800,   2000,  4200,  7200,  11000,  15500,  20500,  25500] },
    '2048':            { asc: false, t: [1000,  2500,  5000,  8500,  12500,  16500,  20500,  25000] },
    'dino-runner':     { asc: false, t: [250,   600,   1200,  2200,  3800,   6000,   8800,   11500] },
    'jetpack-joyride': { asc: false, t: [400,   1000,  2200,  4200,  7500,   12000,  18000,  23500] },
    'turbo-dash':      { asc: false, t: [500,   1300,  2800,  5200,  9000,   14500,  21000,  27000] },
    'piano-tiles':     { asc: false, t: [300,   900,   2200,  4800,  9000,   15500,  24000,  31000] },
    'dungeon-rpg':     { asc: false, t: [300,   800,   1800,  3500,  6500,   11000,  17000,  22000] },
    'space-invaders':  { asc: false, t: [400,   1000,  2200,  4200,  7000,   10500,  15000,  20000] },
    'asteroids':       { asc: false, t: [800,   2200,  5000,  10000, 18000,  30000,  46000,  60000] },
    // Pac-Man abaissé légèrement (Arcadien 21 000)
    'pacman':          { asc: false, t: [1000,  2500,  4500,  7500,  11000,  14500,  18000,  21000] },
    'tetris':          { asc: false, t: [800,   2400,  6000,  13000, 25000,  45000,  72000,  95000] },
    'breakout':        { asc: false, t: [600,   1600,  3800,  7500,  13500,  22000,  34000,  44000] },
    'dig-dug':         { asc: false, t: [1500,  4200,  9500,  19000, 34000,  56000,  85000,  110000] },
    // Q*bert abaissé nettement (Arcadien 30 000)
    'qbert':           { asc: false, t: [600,   1500,  3200,  6000,  10000,  15500,  22000,  30000] },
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
    'air-hockey':         { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'air-hockey-easy':    { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'air-hockey-medium':  { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'air-hockey-hard':    { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'color-splash':       { asc: false, t: [1000,  2500,  5000,  9000,  14000,  21000,  30000,  42000] },
    'critter-clash':      { asc: false, t: [800,   2000,  4500,  8500,  14000,  22000,  32000,  45000] },
    // Ring Rush abaissé
    'ring-rush':          { asc: false, t: [800,   2000,  4200,  7500,  12000,  18000,  26000,  35000] },
    // Steel Commando abaissé
    'steel-commando':     { asc: false, t: [800,   2000,  4200,  8000,  13000,  20000,  29000,  40000] },
    'jet-blitz':          { asc: false, t: [1000,  2800,  6000,  11000, 18000,  28000,  42000,  60000] },
    'last-slash':         { asc: false, t: [800,   2000,  4500,  8500,  14000,  22000,  32000,  45000] },
    // NO MORE abaissé légèrement
    'no-more':            { asc: false, t: [750,   1800,  3800,  7200,  12000,  18500,  27000,  38000] },
    'pord-shift':         { asc: false, t: [600,   1500,  3200,  6000,  10000,  15500,  22000,  30000] },
    // Nouveaux jeux V5.3
    'brick-duel':         { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'brick-duel-easy':    { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'brick-duel-medium':  { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'brick-duel-hard':    { asc: false, is1v1: true, t: [1, 3, 6, 10, 15, 22, 35, 50] },
    'flappy-dunk':        { asc: false, t: [8,    18,    35,    60,    95,    140,    200,    280] },
    'suika-merge':        { asc: false, t: [1,    2,     3,     4,     6,     8,      11,     15] },
    'parking-jam':        { asc: false, t: [2,    5,     10,    16,    24,    34,     46,     60] }
  };

  function getGameTier(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return TIERS[0];
    const cfg = GAME_THRESHOLDS[gameId] || { asc: false, t: [500, 1500, 4000, 9000, 18000, 32000, 50000, 65000] };
    let idx = 0;
    if (cfg.asc) {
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

  function computeGamePoints(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return 0;
    const tier = getGameTier(gameId, sc);
    const idx = TIERS.findIndex((t) => t.id === tier.id);
    if (idx <= 0) return 0;
    return RECORD_CAPITAL_POINTS[Math.min(idx - 1, RECORD_CAPITAL_POINTS.length - 1)];
  }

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

  function computePopCoeff(playersCount) {
    const n = Number(playersCount || 0);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(1, n / POP_MIN_PLAYERS);
  }

  function computeGameWeightedPoints(gameId, playerScore, wrScore, playersCount, isAscOverride = null) {
    const perfPts = computePerfPoints(gameId, playerScore, wrScore, isAscOverride);
    const rankPts = computeGamePoints(gameId, playerScore);
    const popCoeff = computePopCoeff(playersCount);
    const total = Math.round((perfPts + rankPts) * popCoeff);
    return { pts: total, perfPts: Math.round(perfPts), rankPts, popCoeff };
  }

  function computeGlobalScoreFromGamePoints(pointsList) {
    if (!Array.isArray(pointsList) || !pointsList.length) return 0;
    const sorted = pointsList.map((v) => Math.max(0, Number(v) || 0)).sort((a, b) => b - a);
    let sum = 0;
    for (let i = 0; i < sorted.length; i++) {
      sum += sorted[i] * Math.pow(DECAY_FACTOR, i);
    }
    return Math.round(sum);
  }

  // Rang Mondial parmi les 9 rangs (Arcadien = 1 000 000+, X = 5 000 000+ Noir Néon)
  function getGlobalTier(globalScore) {
    const sc = Number(globalScore || 0);
    if (!Number.isFinite(sc) || sc < GLOBAL_THRESHOLDS[0]) return GLOBAL_TIERS[0];
    for (let i = GLOBAL_THRESHOLDS.length - 1; i >= 0; i--) {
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
    span.textContent = t.name ? t.name[0] : '—';
    return span;
  }

  function createBadgeEl(tier, opts = {}) {
    const t = tier || TIERS[0];
    const el = document.createElement('span');
    el.className = `tier-badge tier-${t.id}` + (opts.iconOnly ? ' is-icon-only' : '');
    el.setAttribute('data-tooltip', `Rang ${t.name}`);
    if (t.id === 'unranked') {
      el.textContent = opts.iconOnly ? '—' : t.name;
      return el;
    }
    el.appendChild(createTierIconEl(t, opts.size || 16));
    if (!opts.iconOnly) {
      const lbl = document.createElement('span');
      lbl.textContent = t.name;
      el.appendChild(lbl);
    }
    return el;
  }

  TIERS.forEach((t) => Object.freeze(t));
  Object.freeze(TIERS);
  Object.freeze(GLOBAL_TIERS);
  Object.freeze(RECORD_CAPITAL_POINTS);
  Object.freeze(SOLO_TIER_POINTS);
  Object.freeze(SOLO_ARCOINS_PER_GAME);
  Object.freeze(SOLO_ARCOINS_NEW_RECORD);
  Object.freeze(ONE_V_ONE_THRESHOLDS);
  Object.freeze(ONE_V_ONE_MULTIPLIERS);
  Object.freeze(ONE_V_ONE_BASE_POINTS);
  Object.freeze(ONE_V_ONE_ARCOINS_BASE);
  Object.freeze(GLOBAL_THRESHOLDS);
  Object.freeze(GLOBAL_RANK_LABELS);
  Object.values(GAME_THRESHOLDS).forEach((cfg) => { Object.freeze(cfg.t); Object.freeze(cfg); });
  Object.freeze(GAME_THRESHOLDS);

  window.ArcadaRanks = Object.freeze({
    TIERS,
    RANK_X_TIER,
    GLOBAL_TIERS,
    GLOBAL_THRESHOLDS,
    GLOBAL_RANK_LABELS,
    RECORD_CAPITAL_POINTS,
    SOLO_TIER_POINTS,
    SOLO_ARCOINS_PER_GAME,
    SOLO_ARCOINS_NEW_RECORD,
    ONE_V_ONE_THRESHOLDS,
    ONE_V_ONE_MULTIPLIERS,
    ONE_V_ONE_BASE_POINTS,
    ONE_V_ONE_ARCOINS_BASE,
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
