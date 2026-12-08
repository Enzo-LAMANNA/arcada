// Système des 8 rangs Arcada (Classement Général + paliers adaptés à chaque mini-jeu)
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

  // Seuils [Bronze, Argent, Or, Diamant, Émeraude, Champion, Arcadien]
  // Classement mondial cumulatif en PTS Arcada (jouer à plus de jeux ne fait JAMAIS baisser le score !)
  const GLOBAL_THRESHOLDS = [100, 500, 1200, 2500, 4500, 7500, 12000];
  const TIER_POINTS = [100, 200, 350, 500, 700, 900, 1200];

  const GAME_THRESHOLDS = {
    // Chronos RC Racing en centièmes (plus petit = meilleur !) — paliers adaptés aux 6 circuits
    'rc-racing':          { asc: true,  t: [12500, 10000,  8200,  6800,  5600,  4600,  3700] },
    'rc-racing-stade8':   { asc: true,  t: [11500,  9200,  7500,  6100,  5000,  4100,  3400] },
    'rc-racing-desert':   { asc: true,  t: [13000, 10600,  8800,  7200,  6000,  5000,  4200] },
    'rc-racing-neoncity': { asc: true,  t: [14500, 12000, 10000,  8400,  7000,  5900,  5000] },
    'rc-racing-forest':   { asc: true,  t: [15200, 12600, 10500,  8800,  7400,  6200,  5300] },
    'rc-racing-clover':   { asc: true,  t: [15500, 12900, 10800,  9000,  7600,  6400,  5500] },
    'rc-racing-rainbow':  { asc: true,  t: [18000, 15000, 12500, 10500,  8800,  7400,  6300] },
    'flappy-bird':     { asc: false, t: [1, 5, 12, 22, 35, 55, 80] },
    'snake':           { asc: false, t: [5, 15, 30, 50, 80, 120, 180] },
    'crossy-chicken':  { asc: false, t: [10, 25, 45, 75, 110, 160, 230] },
    'roboulon':        { asc: false, t: [1, 3, 6, 10, 15, 22, 30] },
    'platformer':      { asc: false, t: [1, 3, 5, 8, 12, 18, 25] },
    'hangman':         { asc: false, t: [1, 3, 6, 10, 15, 25, 40] },
    'pong':            { asc: false, t: [1, 3, 5, 7, 10, 15, 21] },
    'chess':           { asc: false, t: [1, 2, 4, 7, 12, 20, 35] },
    'checkers':        { asc: false, t: [1, 2, 4, 7, 12, 20, 35] },
    'sudoku':          { asc: false, t: [100, 300, 600, 1000, 1600, 2500, 4000] },
    '2048':            { asc: false, t: [500, 1500, 3500, 7000, 12000, 20000, 35000] },
    'dino-runner':     { asc: false, t: [150, 400, 750, 1200, 2000, 3200, 5000] },
    'jetpack-joyride': { asc: false, t: [250, 600, 1200, 2200, 3500, 5500, 8000] },
    'turbo-dash':      { asc: false, t: [300, 800, 1600, 3000, 5000, 8000, 12000] },
    'piano-tiles':     { asc: false, t: [100, 350, 800, 1500, 2600, 4200, 6500] },
    'dungeon-rpg':     { asc: false, t: [100, 300, 700, 1400, 2500, 4500, 8000] },
    'space-invaders':  { asc: false, t: [300, 1000, 2500, 5000, 9000, 15000, 25000] },
    'asteroids':       { asc: false, t: [500, 1500, 3500, 7000, 12000, 22000, 40000] },
    'pacman':          { asc: false, t: [500, 1800, 4000, 8000, 14000, 24000, 40000] },
    'tetris':          { asc: false, t: [400, 1500, 3500, 7500, 14000, 25000, 45000] },
    'breakout':        { asc: false, t: [300, 1000, 2500, 5500, 10000, 18000, 30000] },
    'dig-dug':         { asc: false, t: [800, 2500, 6000, 12000, 22000, 38000, 60000] },
    'qbert':           { asc: false, t: [800, 2500, 6000, 12000, 22000, 38000, 65000] },
    'burgertime':      { asc: false, t: [800, 2500, 6000, 12000, 22000, 38000, 65000] },
    'joust':           { asc: false, t: [1000, 3000, 7500, 15000, 28000, 48000, 80000] },
    'missile-command': { asc: false, t: [1000, 3000, 7500, 15000, 28000, 50000, 85000] },
    'tempest':         { asc: false, t: [1500, 4500, 10000, 20000, 38000, 65000, 110000] },
    'paperboy':        { asc: false, t: [800, 2500, 6000, 12000, 22000, 38000, 65000] },
    'tapper':          { asc: false, t: [800, 2500, 6000, 12000, 22000, 38000, 65000] },
    'bubble-bobble':   { asc: false, t: [1500, 5000, 12000, 25000, 45000, 80000, 140000] },
    'pang':            { asc: false, t: [1000, 3500, 8000, 16000, 30000, 52000, 90000] },
    'snow-bros':       { asc: false, t: [1500, 5000, 12000, 25000, 45000, 80000, 140000] },
    'magma-slam':      { asc: false, t: [1500, 5000, 12000, 25000, 45000, 80000, 140000] },
    'astro-vac':       { asc: false, t: [1500, 5000, 12000, 25000, 45000, 80000, 140000] },
    'douane-express':  { asc: false, t: [400, 1000, 2000, 3500, 5500, 8000, 12000] }
  };

  function getGlobalTier(globalScore, gamesPlayed) {
    const sc = Number(globalScore || 0);
    const gp = Number(gamesPlayed || 0);
    if (gp <= 0 || sc <= 0) return TIERS[0];
    let idx = 0;
    for (let i = 0; i < GLOBAL_THRESHOLDS.length; i++) {
      if (sc >= GLOBAL_THRESHOLDS[i]) idx = i + 1;
    }
    return TIERS[Math.min(idx, TIERS.length - 1)];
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
