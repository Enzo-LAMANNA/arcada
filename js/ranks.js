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

  // Seuils Mondiaux [Bronze, Argent, Or, Diamant, Émeraude, Champion, Arcadien, Légende puante]
  const GLOBAL_THRESHOLDS = [600, 2500, 6000, 12000, 22000, 35000, 50000, 1000000];
  const TIER_POINTS = [100, 200, 350, 500, 700, 900, 1200];

  const GAME_THRESHOLDS = {
    // Chronos RC Racing en centièmes (plus petit = meilleur !) — paliers exigeants sur Émeraude / Champion / Arcadien
    'rc-racing':          { asc: true,  t: [12500, 10000,  8200,  6600,  5100,  4100,  3300] },
    'rc-racing-stade8':   { asc: true,  t: [11500,  9200,  7500,  6000,  4700,  3800,  3100] },
    'rc-racing-desert':   { asc: true,  t: [13000, 10600,  8800,  7000,  5600,  4500,  3700] },
    'rc-racing-neoncity': { asc: true,  t: [14500, 12000, 10000,  8200,  6500,  5300,  4400] },
    'rc-racing-forest':   { asc: true,  t: [15200, 12600, 10500,  8600,  6900,  5600,  4700] },
    'rc-racing-clover':   { asc: true,  t: [15500, 12900, 10800,  8800,  7100,  5800,  4900] },
    'rc-racing-rainbow':  { asc: true,  t: [18000, 15000, 12500, 10200,  8200,  6700,  5600] },
    'flappy-bird':     { asc: false, t: [1, 5, 14, 28, 60, 120, 220] },
    'snake':           { asc: false, t: [5, 15, 35, 65, 130, 240, 420] },
    'crossy-chicken':  { asc: false, t: [10, 25, 50, 90, 180, 340, 600] },
    'roboulon':        { asc: false, t: [1, 3, 6, 12, 24, 42, 70] },
    'platformer':      { asc: false, t: [1, 3, 6, 10, 20, 35, 60] },
    'hangman':         { asc: false, t: [1, 3, 6, 12, 25, 50, 90] },
    'pong':            { asc: false, t: [1, 3, 5, 8, 16, 30, 55] },
    'chess':           { asc: false, t: [1, 2, 4, 8, 18, 35, 70] },
    'checkers':        { asc: false, t: [1, 2, 4, 8, 18, 35, 70] },
    'sudoku':          { asc: false, t: [100, 300, 700, 1400, 3000, 6000, 12000] },
    '2048':            { asc: false, t: [500, 1500, 4000, 9000, 22000, 50000, 110000] },
    'dino-runner':     { asc: false, t: [150, 400, 800, 1500, 3500, 7500, 15000] },
    'jetpack-joyride': { asc: false, t: [250, 650, 1400, 2800, 6500, 14000, 28000] },
    'turbo-dash':      { asc: false, t: [300, 850, 1800, 3600, 8500, 18000, 35000] },
    'piano-tiles':     { asc: false, t: [100, 350, 900, 1800, 4500, 9500, 18000] },
    'dungeon-rpg':     { asc: false, t: [100, 350, 800, 1800, 4500, 10000, 22000] },
    'space-invaders':  { asc: false, t: [300, 1000, 2800, 6500, 16000, 35000, 75000] },
    'asteroids':       { asc: false, t: [500, 1600, 4000, 9000, 24000, 55000, 120000] },
    'pacman':          { asc: false, t: [500, 1800, 4500, 10000, 25000, 60000, 125000] },
    'tetris':          { asc: false, t: [400, 1500, 4000, 9500, 26000, 60000, 140000] },
    'breakout':        { asc: false, t: [300, 1000, 2800, 6500, 18000, 42000, 90000] },
    'dig-dug':         { asc: false, t: [800, 2500, 6500, 15000, 38000, 85000, 180000] },
    'qbert':           { asc: false, t: [800, 2500, 6500, 15000, 38000, 85000, 180000] },
    'burgertime':      { asc: false, t: [800, 2500, 6500, 15000, 38000, 85000, 180000] },
    'joust':           { asc: false, t: [1000, 3000, 8000, 18000, 48000, 110000, 240000] },
    'missile-command': { asc: false, t: [1000, 3000, 8000, 18000, 48000, 115000, 250000] },
    'tempest':         { asc: false, t: [1500, 4500, 11000, 25000, 65000, 150000, 320000] },
    'paperboy':        { asc: false, t: [800, 2500, 6500, 15000, 38000, 85000, 180000] },
    'tapper':          { asc: false, t: [800, 2500, 6500, 15000, 38000, 85000, 180000] },
    'bubble-bobble':   { asc: false, t: [1500, 5000, 14000, 32000, 85000, 200000, 450000] },
    'pang':            { asc: false, t: [1000, 3500, 9000, 20000, 55000, 130000, 280000] },
    'snow-bros':       { asc: false, t: [1500, 5000, 14000, 32000, 85000, 200000, 450000] },
    'magma-slam':      { asc: false, t: [1500, 5000, 14000, 32000, 85000, 200000, 450000] },
    'astro-vac':       { asc: false, t: [1500, 5000, 14000, 32000, 85000, 200000, 450000] },
    'douane-express':  { asc: false, t: [400, 1000, 2200, 4500, 10000, 22000, 45000] }
  };

  function getGlobalTier(globalScore, gamesPlayed) {
    const sc = Number(globalScore || 0);
    const gp = Number(gamesPlayed || 0);
    if (gp <= 0 || sc <= 0) return GLOBAL_TIERS[0];
    let idx = 0;
    for (let i = 0; i < GLOBAL_THRESHOLDS.length; i++) {
      if (sc >= GLOBAL_THRESHOLDS[i]) idx = i + 1;
    }
    return GLOBAL_TIERS[Math.min(idx, GLOBAL_TIERS.length - 1)];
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

  window.ArcadaRanks = {
    TIERS,
    GLOBAL_TIERS,
    TIER_POINTS,
    GAME_THRESHOLDS,
    GLOBAL_THRESHOLDS,
    getGlobalTier,
    getGameTier,
    computeGamePerfScore,
    computeGamePoints,
    createBadgeEl
  };
})();
