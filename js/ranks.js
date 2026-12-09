// Système des rangs Arcada (7 rangs par jeu + rang mondial ultime « Légende puante » à 1 000 000 PTS)
(function () {
  const TIERS = [
    { id: 'unranked', name: 'Non classé', icon: '—',  color: '#94a3c4', bg: 'rgba(148,163,196,0.14)', border: '#475569' },
    { id: 'bronze',   name: 'Bronze',     icon: '🥉', color: '#e59866', bg: 'rgba(205,127,50,0.20)',  border: '#cd7f32' },
    { id: 'argent',   name: 'Argent',     icon: '🥈', color: '#e2e8f0', bg: 'rgba(203,213,225,0.20)', border: '#cbd5e1' },
    { id: 'or',       name: 'Or',         icon: '🥇', color: '#facc15', bg: 'rgba(250,204,21,0.22)',  border: '#facc15' },
    { id: 'diamant',  name: 'Diamant',    icon: '💎', color: '#38bdf8', bg: 'rgba(56,189,248,0.22)',  border: '#38bdf8' },
    { id: 'emeraude', name: 'Émeraude',   icon: '❇️', color: '#34d399', bg: 'rgba(16,185,129,0.24)',  border: '#10b981' },
    { id: 'champion', name: 'Champion',   icon: '🏆', color: '#f472b6', bg: 'rgba(217,70,239,0.24)',  border: '#d946ef' },
    { id: 'arcadien', name: 'Arcadien',   icon: '👑', color: '#fef08a', bg: 'linear-gradient(90deg, rgba(255,27,124,0.35), rgba(250,204,21,0.35), rgba(6,182,212,0.35))', border: '#facc15' }
  ];

  // Rang exclusif au Classement Mondial : Légende puante (1 000 000 PTS)
  const GLOBAL_TIERS = [
    ...TIERS,
    { id: 'legende-puante', name: 'Légende puante', icon: '☣️', color: '#bef264', bg: 'linear-gradient(90deg, rgba(132,204,22,0.42), rgba(168,85,247,0.4), rgba(250,204,21,0.42))', border: '#a3e635' }
  ];

  // Seuils Mondiaux par MOYENNE DES 5 MEILLEURES PLACES (plus petit = meilleur !)
  // [Bronze, Argent, Or, Diamant, Émeraude, Champion, Arcadien, Légende puante (1.00 + 10× 1er)]
  const GLOBAL_TOP_K = 5;
  const GLOBAL_THRESHOLDS = [99, 5.8, 4.2, 3.0, 2.2, 1.6, 1.2, 1.0];
  const GLOBAL_RANK_LABELS = ['1+ jeu', '≤ 5,80e', '≤ 4,20e', '≤ 3,00e', '≤ 2,20e', '≤ 1,60e', '≤ 1,20e', '1,00 + 10×🥇'];
  const TIER_POINTS = [100, 200, 350, 500, 700, 900, 1200];

  const GAME_THRESHOLDS = {
    // Chronos RC Racing en centièmes (plus petit = meilleur !) — rang Arcadien très difficile !
    'rc-racing':          { asc: true,  t: [11000,  9000,  7400,  6000,  4700,  3800,  3000] },
    'rc-racing-stade8':   { asc: true,  t: [10500,  8600,  7000,  5700,  4500,  3600,  2900] },
    'rc-racing-desert':   { asc: true,  t: [12000,  9800,  8100,  6600,  5200,  4200,  3400] },
    'rc-racing-neoncity': { asc: true,  t: [13500, 11000,  9200,  7600,  6100,  4900,  4000] },
    'rc-racing-forest':   { asc: true,  t: [14200, 11800,  9800,  8000,  6400,  5200,  4300] },
    'rc-racing-clover':   { asc: true,  t: [14500, 12000, 10000,  8200,  6600,  5400,  4500] },
    'rc-racing-rainbow':  { asc: true,  t: [17000, 14000, 11600,  9500,  7700,  6300,  5200] },
    'flappy-bird':     { asc: false, t: [3, 10, 25, 50, 100, 200, 400] },
    'snake':           { asc: false, t: [10, 25, 55, 100, 190, 350, 650] },
    'crossy-chicken':  { asc: false, t: [20, 45, 90, 160, 300, 550, 1000] },
    'roboulon':        { asc: false, t: [2, 5, 10, 18, 35, 60, 100] },
    'platformer':      { asc: false, t: [2, 5, 10, 16, 30, 55, 90] },
    'hangman':         { asc: false, t: [2, 5, 10, 20, 40, 80, 150] },
    'pong':            { asc: false, t: [2, 5, 8, 14, 25, 45, 80] },
    'chess':           { asc: false, t: [1, 3, 7, 14, 28, 55, 100] },
    'checkers':        { asc: false, t: [1, 3, 7, 14, 28, 55, 100] },
    'sudoku':          { asc: false, t: [200, 500, 1200, 2500, 5500, 11000, 22000] },
    '2048':            { asc: false, t: [1000, 3000, 8000, 18000, 45000, 100000, 250000] },
    'dino-runner':     { asc: false, t: [300, 800, 1600, 3200, 7000, 15000, 30000] },
    'jetpack-joyride': { asc: false, t: [500, 1200, 2800, 6000, 13000, 28000, 60000] },
    'turbo-dash':      { asc: false, t: [600, 1600, 3500, 7500, 16000, 35000, 75000] },
    'piano-tiles':     { asc: false, t: [250, 750, 1800, 4000, 9000, 20000, 45000] },
    'dungeon-rpg':     { asc: false, t: [250, 700, 1600, 3600, 8500, 19000, 42000] },
    'space-invaders':  { asc: false, t: [600, 1800, 4500, 11000, 28000, 65000, 150000] },
    'asteroids':       { asc: false, t: [1000, 3000, 7500, 17000, 42000, 95000, 220000] },
    'pacman':          { asc: false, t: [1000, 3200, 8000, 18000, 45000, 105000, 240000] },
    'tetris':          { asc: false, t: [800, 2800, 7500, 18000, 48000, 115000, 260000] },
    'breakout':        { asc: false, t: [600, 2000, 5000, 12000, 32000, 75000, 170000] },
    'dig-dug':         { asc: false, t: [1500, 4500, 11000, 26000, 65000, 150000, 350000] },
    'qbert':           { asc: false, t: [1500, 4500, 11000, 26000, 65000, 150000, 350000] },
    'burgertime':      { asc: false, t: [1500, 4500, 11000, 26000, 65000, 150000, 350000] },
    'joust':           { asc: false, t: [2000, 6000, 15000, 35000, 85000, 200000, 450000] },
    'missile-command': { asc: false, t: [2000, 6000, 15000, 35000, 85000, 200000, 450000] },
    'tempest':         { asc: false, t: [3000, 9000, 22000, 50000, 125000, 280000, 650000] },
    'paperboy':        { asc: false, t: [1500, 4500, 11000, 26000, 65000, 150000, 350000] },
    'tapper':          { asc: false, t: [1500, 4500, 11000, 26000, 65000, 150000, 350000] },
    'bubble-bobble':   { asc: false, t: [3000, 10000, 26000, 65000, 160000, 380000, 900000] },
    'pang':            { asc: false, t: [2000, 6500, 16000, 40000, 100000, 240000, 550000] },
    'snow-bros':       { asc: false, t: [3000, 10000, 26000, 65000, 160000, 380000, 900000] },
    'magma-slam':      { asc: false, t: [3000, 10000, 26000, 65000, 160000, 380000, 900000] },
    'astro-vac':       { asc: false, t: [3000, 10000, 26000, 65000, 160000, 380000, 900000] },
    'douane-express':  { asc: false, t: [800, 2200, 5000, 11000, 24000, 55000, 120000] }
  };

  function getGlobalTier(avgBestRank, gamesPlayed, firstPlaces = 0) {
    const avg = Number(avgBestRank || 0);
    const gp = Number(gamesPlayed || 0);
    const fp = Number(firstPlaces || 0);
    if (gp <= 0 || !Number.isFinite(avg) || avg <= 0) return GLOBAL_TIERS[0];
    if (avg <= 1.0 && fp >= 10) return GLOBAL_TIERS[8]; // Légende puante
    if (avg <= 1.2) return GLOBAL_TIERS[7];             // Arcadien
    if (avg <= 1.6) return GLOBAL_TIERS[6];             // Champion
    if (avg <= 2.2) return GLOBAL_TIERS[5];             // Émeraude
    if (avg <= 3.0) return GLOBAL_TIERS[4];             // Diamant
    if (avg <= 4.2) return GLOBAL_TIERS[3];             // Or
    if (avg <= 5.8) return GLOBAL_TIERS[2];             // Argent
    return GLOBAL_TIERS[1];                             // Bronze
  }

  function formatAvgPlace(avg) {
    const n = Number(avg);
    if (!Number.isFinite(n) || n <= 0) return '—';
    return `${n.toFixed(2).replace('.', ',')}e`;
  }

  function getGameTier(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return TIERS[0];
    const cfg = GAME_THRESHOLDS[gameId] || { asc: false, t: [500, 1500, 4000, 9000, 18000, 35000, 65000] };
    let idx = 0;
    if (cfg.asc) {
      // Plus le chrono est petit, plus le rang est élevé (tout chrono fini donne au moins Bronze)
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

  function createBadgeEl(tier) {
    const t = tier || TIERS[0];
    const el = document.createElement('span');
    el.className = `tier-badge tier-${t.id}`;
    el.title = `Rang ${t.name}`;
    el.textContent = t.id === 'unranked' ? t.name : `${t.icon} ${t.name}`;
    return el;
  }

  // Note de performance réelle d'un score sur un jeu (0..1000) selon les 7 paliers du jeu
  function computeGamePerfScore(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return 0;
    const cfg = GAME_THRESHOLDS[gameId] || { asc: false, t: [500, 1500, 4000, 9000, 18000, 35000, 65000] };
    const vals = [180, 320, 480, 640, 780, 900, 1000];
    const t = cfg.t;

    if (cfg.asc) {
      // Chrono décroissant (ex: RC Racing) : plus petit = meilleur
      if (sc <= t[6]) return 1000;
      if (sc >= t[0]) {
        const ratio = Math.max(0.15, Math.min(1, t[0] / sc));
        return Math.round(vals[0] * ratio);
      }
      for (let i = 0; i < 6; i++) {
        if (sc <= t[i] && sc >= t[i + 1]) {
          const frac = (t[i] - sc) / Math.max(1, t[i] - t[i + 1]);
          return Math.round(vals[i] + frac * (vals[i + 1] - vals[i]));
        }
      }
      return vals[0];
    }

    if (sc >= t[6]) return 1000;
    if (sc < t[0]) {
      return Math.max(20, Math.round((sc / Math.max(1, t[0])) * vals[0]));
    }
    for (let i = 0; i < 6; i++) {
      if (sc >= t[i] && sc < t[i + 1]) {
        const frac = (sc - t[i]) / Math.max(1, t[i + 1] - t[i]);
        return Math.round(vals[i] + frac * (vals[i + 1] - vals[i]));
      }
    }
    return vals[0];
  }

  // Points Arcada gagnés sur un jeu selon ton rang (25 à 1 200 pts, interpolation fluide entre les paliers)
  function computeGamePoints(gameId, score) {
    const sc = Number(score);
    if (!Number.isFinite(sc) || sc <= 0) return 0;
    const cfg = GAME_THRESHOLDS[gameId] || { asc: false, t: [500, 1500, 4000, 9000, 18000, 35000, 65000] };
    const t = cfg.t;
    const pts = TIER_POINTS; // [100, 200, 350, 500, 700, 900, 1200]

    if (cfg.asc) {
      if (sc <= t[6]) return pts[6];
      if (sc >= t[0]) {
        const ratio = Math.max(0.25, Math.min(1, t[0] / sc));
        return Math.round(pts[0] * ratio);
      }
      for (let i = 0; i < 6; i++) {
        if (sc <= t[i] && sc >= t[i + 1]) {
          const frac = (t[i] - sc) / Math.max(1, t[i] - t[i + 1]);
          return Math.round(pts[i] + frac * (pts[i + 1] - pts[i]));
        }
      }
      return pts[0];
    }

    if (sc >= t[6]) return pts[6];
    if (sc < t[0]) {
      return Math.max(25, Math.round((sc / Math.max(1, t[0])) * (pts[0] - 5)));
    }
    for (let i = 0; i < 6; i++) {
      if (sc >= t[i] && sc < t[i + 1]) {
        const frac = (sc - t[i]) / Math.max(1, t[i + 1] - t[i]);
        return Math.round(pts[i] + frac * (pts[i + 1] - pts[i]));
      }
    }
    return pts[0];
  }

  TIERS.forEach((t) => Object.freeze(t));
  Object.freeze(TIERS);
  GLOBAL_TIERS.forEach((t) => Object.freeze(t));
  Object.freeze(GLOBAL_TIERS);
  Object.freeze(TIER_POINTS);
  Object.freeze(GLOBAL_THRESHOLDS);
  Object.freeze(GLOBAL_RANK_LABELS);
  Object.values(GAME_THRESHOLDS).forEach((cfg) => { Object.freeze(cfg.t); Object.freeze(cfg); });
  Object.freeze(GAME_THRESHOLDS);

  window.ArcadaRanks = Object.freeze({
    TIERS,
    GLOBAL_TIERS,
    GLOBAL_TOP_K,
    GLOBAL_RANK_LABELS,
    TIER_POINTS,
    GAME_THRESHOLDS,
    GLOBAL_THRESHOLDS,
    getGlobalTier,
    formatAvgPlace,
    getGameTier,
    computeGamePerfScore,
    computeGamePoints,
    createBadgeEl
  });
})();
