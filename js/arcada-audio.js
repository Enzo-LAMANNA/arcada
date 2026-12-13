// Arcada — Gestionnaire Audio Modulaire 16-bit (Web Audio API + Catalogue extensible par jeu)
(function () {
  if (window.ArcadaAudio) return;

  // ==================== CATALOGUE DE PISTES PAR JEU ====================
  // Pour remplacer plus tard une boucle synthétique par un vrai fichier audio (.mp3/.ogg/.wav),
  // il suffit de renseigner `url: 'assets/audio/<slug>.ogg'` sur l'entrée correspondante !
  const PRESET_PATTERNS = {
    hub: {
      bpm: 122,
      leadWave: 'square',
      bassWave: 'triangle',
      lead: [523, 0, 659, 784, 659, 0, 587, 523, 440, 0, 523, 659, 587, 0, 494, 0],
      bass: [131, 131, 165, 165, 147, 147, 196, 196, 110, 110, 131, 131, 147, 147, 196, 147]
    },
    action: {
      bpm: 144,
      leadWave: 'square',
      bassWave: 'sawtooth',
      lead: [330, 392, 440, 0, 494, 440, 392, 330, 294, 330, 392, 0, 440, 392, 330, 262],
      bass: [110, 110, 110, 131, 147, 147, 131, 110, 98, 98, 110, 131, 147, 131, 110, 98]
    },
    course: {
      bpm: 156,
      leadWave: 'sawtooth',
      bassWave: 'square',
      lead: [587, 0, 659, 784, 880, 784, 659, 587, 523, 587, 659, 784, 659, 587, 523, 440],
      bass: [147, 147, 196, 147, 220, 220, 196, 147, 131, 131, 165, 131, 147, 165, 196, 147]
    },
    aventure: {
      bpm: 126,
      leadWave: 'square',
      bassWave: 'triangle',
      lead: [392, 440, 494, 587, 523, 494, 440, 0, 392, 330, 392, 440, 494, 440, 392, 0],
      bass: [196, 147, 196, 147, 131, 165, 147, 196, 165, 131, 147, 196, 131, 147, 196, 147]
    },
    puzzle: {
      bpm: 112,
      leadWave: 'triangle',
      bassWave: 'triangle',
      lead: [523, 659, 784, 659, 587, 698, 880, 698, 494, 587, 784, 587, 523, 0, 659, 0],
      bass: [131, 196, 165, 196, 147, 220, 175, 220, 123, 196, 147, 196, 131, 165, 196, 131]
    },
    plateforme: {
      bpm: 138,
      leadWave: 'square',
      bassWave: 'triangle',
      lead: [523, 659, 784, 1047, 0, 784, 659, 523, 587, 698, 880, 784, 659, 587, 523, 0],
      bass: [131, 196, 131, 196, 165, 196, 131, 165, 147, 220, 147, 220, 196, 147, 131, 196]
    },
    rpg: {
      bpm: 108,
      leadWave: 'square',
      bassWave: 'triangle',
      lead: [294, 349, 440, 523, 494, 440, 392, 349, 330, 392, 440, 0, 349, 330, 294, 0],
      bass: [147, 147, 110, 110, 131, 131, 98, 98, 110, 110, 131, 147, 110, 98, 147, 110]
    },
    sport: {
      bpm: 136,
      leadWave: 'square',
      bassWave: 'square',
      lead: [440, 0, 523, 587, 659, 0, 587, 523, 440, 523, 659, 784, 659, 523, 440, 0],
      bass: [110, 165, 110, 165, 131, 196, 131, 196, 147, 220, 147, 220, 165, 131, 110, 165]
    },
    dark: {
      bpm: 84,
      leadWave: 'triangle',
      bassWave: 'sine',
      lead: [220, 0, 0, 207, 0, 0, 196, 0, 185, 0, 0, 196, 0, 0, 165, 0],
      bass: [55, 0, 55, 0, 52, 0, 52, 0, 49, 0, 49, 0, 55, 0, 49, 0]
    },
    chicken: {
      bpm: 142,
      leadWave: 'square',
      bassWave: 'triangle',
      lead: [587, 659, 784, 659, 880, 0, 784, 659, 587, 523, 587, 659, 784, 659, 587, 0],
      bass: [147, 220, 147, 220, 196, 220, 147, 196, 131, 196, 147, 220, 196, 165, 147, 220]
    }
  };

  // Dictionnaire complet par jeu (url: null => synthétiseur Web Audio API; remplacer url pour une vraie piste)
  const TRACK_CATALOG = {
    'hub':             { title: 'Arcada Theme',     preset: 'hub',        url: null, transpose: 0 },
    'rc-racing':       { title: 'Turbo Circuit',    preset: 'course',     url: null, transpose: 0 },
    'space-invaders':  { title: 'Galactic Defense', preset: 'action',     url: null, transpose: 2 },
    'crossy-chicken':  { title: 'Poulet Road Rag',  preset: 'chicken',    url: null, transpose: 0 },
    'asteroids':       { title: 'Jupiter Drift',    preset: 'action',     url: null, transpose: -2 },
    'piano-tiles':     { title: 'Rhythm Keys',      preset: 'puzzle',     url: null, transpose: 3, silentMusicByDefault: true },
    'jetpack-joyride': { title: 'Lab Breakout',     preset: 'course',     url: null, transpose: 2 },
    'joust':           { title: 'Lava Knights',     preset: 'action',     url: null, transpose: 1 },
    'missile-command': { title: 'Sky Alert',        preset: 'action',     url: null, transpose: -3 },
    'tempest':         { title: 'Neon Tunnel',      preset: 'course',     url: null, transpose: 3 },
    'tapper':          { title: 'Arcade Saloon',    preset: 'plateforme', url: null, transpose: 2 },
    'pang':            { title: 'Bubble Pop',       preset: 'plateforme', url: null, transpose: 4 },
    'douane-express':  { title: 'Border Control',   preset: 'aventure',   url: null, transpose: -2 },
    'dig-dug':         { title: 'Underground',      preset: 'aventure',   url: null, transpose: 1 },
    'horror-terminal': { title: 'VOID Signal',      preset: 'dark',       url: null, transpose: 0 },
    'pacman':          { title: 'Maze Chase',       preset: 'aventure',   url: null, transpose: 3 },
    'snake':           { title: 'Pixel Serpent',    preset: 'aventure',   url: null, transpose: 0 },
    'qbert':           { title: 'Pyramid Hop',      preset: 'puzzle',     url: null, transpose: 2 },
    'roboulon':        { title: 'Bot Logic',        preset: 'puzzle',     url: null, transpose: -1 },
    'tetris':          { title: 'Block Stacker',    preset: 'puzzle',     url: null, transpose: 4 },
    'sudoku':          { title: 'Calm Grid',        preset: 'puzzle',     url: null, transpose: -4 },
    'hangman':         { title: 'Word Mystery',     preset: 'puzzle',     url: null, transpose: -2 },
    'chess':           { title: 'Royal Board',      preset: 'rpg',        url: null, transpose: 2 },
    'checkers':        { title: 'Board Tactics',    preset: 'rpg',        url: null, transpose: 0 },
    '2048':            { title: 'Power Tiles',      preset: 'puzzle',     url: null, transpose: 1 },
    'burgertime':      { title: 'Chef Rush',        preset: 'plateforme', url: null, transpose: 1 },
    'bubble-bobble':   { title: 'Bubble Melody',    preset: 'plateforme', url: null, transpose: 3 },
    'snow-bros':       { title: 'Frost Bounce',     preset: 'plateforme', url: null, transpose: 5 },
    'magma-slam':      { title: 'Forge Hammer',     preset: 'action',     url: null, transpose: -1 },
    'astro-vac':       { title: 'Plasma Sweep',     preset: 'plateforme', url: null, transpose: -2 },
    'flappy-bird':     { title: 'Sky Flap',         preset: 'plateforme', url: null, transpose: 0 },
    'platformer':      { title: 'Pixel Jump',       preset: 'plateforme', url: null, transpose: 2 },
    'dino-runner':     { title: 'Desert Sprint',    preset: 'course',     url: null, transpose: -1 },
    'dungeon-rpg':     { title: 'Dungeon Quest',    preset: 'rpg',        url: null, transpose: 0 },
    'pong':            { title: 'Paddle Duel',      preset: 'sport',      url: null, transpose: 0 },
    'breakout':        { title: 'Brick Breaker',    preset: 'sport',      url: null, transpose: 2 },
    'paperboy':        { title: 'Morning Route',    preset: 'course',     url: null, transpose: 1 },
    'turbo-dash':      { title: 'Neon Highway',     preset: 'course',     url: null, transpose: -2 }
  };

  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;

  let currentTrackId = null;
  let desiredTrackId = null;
  let isPlayingMusic = false;
  let stepIndex = 0;
  let seqTimer = null;
  let htmlAudioEl = null;
  let unlocked = false;

  const state = {
    musicVolume: 0.45,
    musicMuted: false,
    sfxVolume: 0.70,
    sfxMuted: false,
    globalMuted: false
  };

  function clamp01(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      applyGains();
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function effectiveMusicGain() {
    if (state.globalMuted || state.musicMuted) return 0;
    return state.musicVolume * 0.22; // Niveau doux pour ne jamais saturer
  }

  function effectiveSfxGain() {
    if (state.globalMuted || state.sfxMuted) return 0;
    return state.sfxVolume * 0.36;
  }

  function applyGains() {
    const mVol = effectiveMusicGain();
    const sVol = effectiveSfxGain();
    if (ctx && masterGain && musicGain && sfxGain) {
      const now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(state.globalMuted ? 0 : 1, now, 0.015);
      musicGain.gain.setTargetAtTime(mVol, now, 0.02);
      sfxGain.gain.setTargetAtTime(sVol, now, 0.015);
    }
    if (htmlAudioEl) {
      htmlAudioEl.muted = state.globalMuted || state.musicMuted;
      htmlAudioEl.volume = state.globalMuted || state.musicMuted ? 0 : state.musicVolume;
    }
  }

  function stopMusicLoop() {
    isPlayingMusic = false;
    if (seqTimer) {
      clearInterval(seqTimer);
      seqTimer = null;
    }
    if (htmlAudioEl) {
      try {
        htmlAudioEl.pause();
        htmlAudioEl.currentTime = 0;
      } catch (_) {}
    }
  }

  function scheduleSynthNote(freq, durSec, wave, dest, volMul = 1) {
    if (!ctx || !dest || !freq || freq <= 0) return;
    if (state.globalMuted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = wave || 'square';
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.42 * volMul, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.04, durSec));
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + Math.max(0.05, durSec + 0.02));
  }

  function startTrack(trackId) {
    const id = TRACK_CATALOG[trackId] ? trackId : 'hub';
    desiredTrackId = id;
    const entry = TRACK_CATALOG[id];
    if (!entry) return;
    if (entry.silentMusicByDefault) {
      stopMusicLoop();
      currentTrackId = id;
      return;
    }

    if (!unlocked) return; // Sera démarré au premier geste utilisateur

    if (isPlayingMusic && currentTrackId === id) return;
    stopMusicLoop();
    currentTrackId = id;

    // Piste fichier dédiée si définie dans TRACK_CATALOG
    if (entry.url) {
      try {
        if (!htmlAudioEl) {
          htmlAudioEl = new Audio();
          htmlAudioEl.loop = true;
          htmlAudioEl.preload = 'auto';
        }
        if (htmlAudioEl.src !== new URL(entry.url, window.location.href).href) {
          htmlAudioEl.src = entry.url;
        }
        applyGains();
        const p = htmlAudioEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        isPlayingMusic = true;
        return;
      } catch (_) {}
    }

    // Boucle chiptune 16-bit Web Audio API
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }

    const pat = PRESET_PATTERNS[entry.preset] || PRESET_PATTERNS.hub;
    const transposeMult = Math.pow(2, (Number(entry.transpose) || 0) / 12);
    const stepMs = Math.max(95, Math.round((60000 / pat.bpm) / 2));
    stepIndex = 0;
    isPlayingMusic = true;

    const tick = () => {
      if (!isPlayingMusic || document.hidden) return;
      if (state.globalMuted || state.musicMuted || state.musicVolume <= 0) return;
      if (!ctx || ctx.state !== 'running') return;
      const i = stepIndex % pat.lead.length;
      const lf = pat.lead[i];
      const bf = pat.bass[i % pat.bass.length];
      if (lf > 0) scheduleSynthNote(lf * transposeMult, (stepMs / 1000) * 0.82, pat.leadWave, musicGain, 0.55);
      if (bf > 0) scheduleSynthNote(bf * transposeMult, (stepMs / 1000) * 0.90, pat.bassWave, musicGain, 0.45);
      stepIndex = (stepIndex + 1) % pat.lead.length;
    };

    tick();
    seqTimer = setInterval(tick, stepMs);
  }

  function playToneSeq(notes) {
    if (state.globalMuted || state.sfxMuted || state.sfxVolume <= 0) return;
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    let offset = 0;
    const baseNow = c.currentTime;
    for (const n of notes) {
      const freq = n[0];
      const dur = n[1] || 0.06;
      const wave = n[2] || 'square';
      const vol = n[3] || 0.5;
      const slideTo = n[4] || null;
      if (freq > 0) {
        const osc = c.createOscillator();
        const env = c.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, baseNow + offset);
        if (slideTo && slideTo > 0) {
          osc.frequency.exponentialRampToValueAtTime(slideTo, baseNow + offset + dur);
        }
        env.gain.setValueAtTime(0.0001, baseNow + offset);
        env.gain.linearRampToValueAtTime(vol, baseNow + offset + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, baseNow + offset + dur);
        osc.connect(env);
        env.connect(sfxGain);
        osc.start(baseNow + offset);
        osc.stop(baseNow + offset + dur + 0.015);
      }
      offset += dur * 0.88;
    }
  }

  const SFX_RECIPES = {
    ui_click:   [[520, 0.04, 'square', 0.35, 680]],
    ui_hover:   [[420, 0.025, 'triangle', 0.2]],
    toggle_on:  [[440, 0.04, 'square', 0.35], [660, 0.055, 'square', 0.4]],
    toggle_off: [[520, 0.04, 'square', 0.35], [330, 0.055, 'square', 0.35]],
    start:      [[392, 0.06, 'square', 0.45], [523, 0.06, 'square', 0.45], [659, 0.08, 'square', 0.5], [784, 0.14, 'square', 0.5]],
    hop:        [[280, 0.055, 'square', 0.35, 520]],
    coin:       [[988, 0.055, 'square', 0.42], [1319, 0.13, 'square', 0.46]],
    hit:        [[180, 0.08, 'sawtooth', 0.55, 70], [110, 0.14, 'square', 0.5, 48]],
    pause:      [[659, 0.05, 'square', 0.38], [523, 0.07, 'square', 0.38]],
    resume:     [[523, 0.05, 'square', 0.38], [659, 0.07, 'square', 0.38]],
    record:     [[523, 0.07, 'square', 0.45], [659, 0.07, 'square', 0.45], [784, 0.07, 'square', 0.5], [1047, 0.18, 'square', 0.55]],
    gameover:   [[392, 0.10, 'sawtooth', 0.45], [349, 0.10, 'sawtooth', 0.45], [311, 0.12, 'sawtooth', 0.45], [262, 0.24, 'square', 0.5]],
    gamepad:    [[440, 0.05, 'triangle', 0.45], [659, 0.05, 'triangle', 0.45], [880, 0.10, 'square', 0.45]]
  };

  function playSfx(name) {
    const recipe = SFX_RECIPES[name];
    if (!recipe) return;
    playToneSeq(recipe);
  }

  function unlockAudio() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    unlocked = true;
    const c = ensureContext();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    if (desiredTrackId && !isPlayingMusic) {
      startTrack(desiredTrackId);
    }
  }

  function syncFromSettings(settings) {
    if (!settings || typeof settings !== 'object') return;
    state.musicVolume = clamp01((settings.musicVolume ?? 45) / 100, 0.45);
    state.sfxVolume = clamp01((settings.sfxVolume ?? 70) / 100, 0.70);
    state.musicMuted = Boolean(settings.musicMuted);
    state.sfxMuted = Boolean(settings.sfxMuted);
    state.globalMuted = Boolean(settings.globalMuted);
    applyGains();
  }

  function registerTrack(gameId, trackConfig) {
    if (!gameId || !trackConfig) return;
    TRACK_CATALOG[String(gameId)] = {
      title: trackConfig.title || gameId,
      preset: trackConfig.preset || 'action',
      url: trackConfig.url || null,
      transpose: Number(trackConfig.transpose || 0),
      silentMusicByDefault: Boolean(trackConfig.silentMusicByDefault)
    };
  }

  // Déverrouillage propre au premier geste utilisateur
  ['pointerdown', 'keydown', 'touchstart'].forEach((evName) => {
    window.addEventListener(evName, unlockAudio, { capture: true, passive: true, once: true });
  });

  // Pause silencieuse si onglet masqué
  document.addEventListener('visibilitychange', () => {
    if (!htmlAudioEl) return;
    if (document.hidden) {
      try { htmlAudioEl.pause(); } catch (_) {}
    } else if (isPlayingMusic && !state.globalMuted && !state.musicMuted) {
      htmlAudioEl.play().catch(() => {});
    }
  });

  // Synchronisation automatique avec ArcadaSettings s'il est déjà chargé ou plus tard
  window.addEventListener('arcada-settings-change', (ev) => {
    if (ev && ev.detail) syncFromSettings(ev.detail);
  });
  if (window.ArcadaSettings && typeof window.ArcadaSettings.get === 'function') {
    syncFromSettings(window.ArcadaSettings.get());
  }

  window.ArcadaAudio = Object.freeze({
    TRACK_CATALOG,
    registerTrack,
    startTrack,
    stopMusic: stopMusicLoop,
    playSfx,
    unlock: unlockAudio,
    syncFromSettings,
    getCurrentTrack: () => currentTrackId,
    getTrackInfo: (id) => TRACK_CATALOG[id] || TRACK_CATALOG.hub
  });
})();
