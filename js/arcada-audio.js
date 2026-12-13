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
  let ambienceGain = null;

  let currentTrackId = null;
  let desiredTrackId = null;
  let isPlayingMusic = false;
  let stepIndex = 0;
  let seqTimer = null;
  let htmlAudioEl = null;
  let unlocked = false;

  // Ambiance nocturne du Village (grillons/cigales, léger vent/feuilles, chouette lointaine)
  let ambienceDesired = false;
  let ambienceRunning = false;
  let windSource = null;
  let windLfo = null;
  let windGainNode = null;
  let cricketTimer = null;
  let owlTimer = null;

  const state = {
    musicVolume: 0.45,
    musicMuted: false,
    sfxVolume: 0.70,
    sfxMuted: false,
    globalMuted: false,
    villageAmbience: true,
    villageAmbienceVolume: 0.55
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
      ambienceGain = ctx.createGain();
      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      ambienceGain.connect(masterGain);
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

  function effectiveAmbienceGain() {
    if (state.globalMuted || !state.villageAmbience) return 0;
    return state.villageAmbienceVolume * 0.42;
  }

  function applyGains() {
    const mVol = effectiveMusicGain();
    const sVol = effectiveSfxGain();
    const aVol = effectiveAmbienceGain();
    if (ctx && masterGain && musicGain && sfxGain) {
      const now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(state.globalMuted ? 0 : 1, now, 0.015);
      musicGain.gain.setTargetAtTime(mVol, now, 0.02);
      sfxGain.gain.setTargetAtTime(sVol, now, 0.015);
      if (ambienceGain) {
        ambienceGain.gain.setTargetAtTime(aVol, now, 0.08);
      }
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
    gamepad:    [[440, 0.05, 'triangle', 0.45], [659, 0.05, 'triangle', 0.45], [880, 0.10, 'square', 0.45]],
    fountain:   [[587, 0.05, 'triangle', 0.28, 784], [880, 0.07, 'sine', 0.25, 1175], [1047, 0.09, 'sine', 0.2]],
    campfire:   [[180, 0.04, 'triangle', 0.28, 120], [320, 0.03, 'square', 0.16, 220]],
    signpost:   [[330, 0.035, 'triangle', 0.3, 440]],
    mailbox:    [[440, 0.04, 'square', 0.26], [587, 0.05, 'triangle', 0.28], [784, 0.08, 'triangle', 0.24]]
  };

  // ==================== AMBIANCE SONORE NOCTURNE CHALEUREUSE (VILLAGE) ====================
  function createSoftNoiseBuffer(c, seconds) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Bruit rose/brun très doux (bruissement de vent et feuillage)
      lastOut = (lastOut + 0.035 * white) / 1.035;
      data[i] = lastOut * 2.2;
    }
    return buf;
  }

  function triggerCricketChirp() {
    if (!ambienceRunning || !ctx || !ambienceGain || document.hidden) return;
    if (state.globalMuted || !state.villageAmbience || state.villageAmbienceVolume <= 0) return;
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.02;
    const baseFreq = 3750 + Math.random() * 520;
    const pulses = 3 + Math.floor(Math.random() * 2); // 3 ou 4 petits battements doux
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq, now);
    filter.Q.setValueAtTime(4.5, now);
    filter.connect(ambienceGain);

    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.058;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.03, t0 + 0.022);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.98, t0 + 0.044);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.065, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.046);

      osc.connect(env);
      env.connect(filter);
      osc.start(t0);
      osc.stop(t0 + 0.052);
    }
  }

  function triggerDistantOwl() {
    if (!ambienceRunning || !ctx || !ambienceGain || document.hidden) return;
    if (state.globalMuted || !state.villageAmbience || state.villageAmbienceVolume <= 0) return;
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime + 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.connect(ambienceGain);

    // Motif doux « houuu ... hou-houuu » très lointain
    const notes = [
      { t: 0.0, f1: 372, f2: 336, dur: 0.36, amp: 0.065 },
      { t: 0.56, f1: 360, f2: 344, dur: 0.16, amp: 0.048 },
      { t: 0.78, f1: 356, f2: 312, dur: 0.44, amp: 0.055 }
    ];
    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f1, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.f2, now + n.t + n.dur);
      env.gain.setValueAtTime(0.0001, now + n.t);
      env.gain.linearRampToValueAtTime(n.amp, now + n.t + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(env);
      env.connect(lp);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.04);
    });
  }

  function scheduleNextCricket() {
    if (!ambienceRunning) return;
    const delay = 900 + Math.random() * 1900;
    cricketTimer = setTimeout(() => {
      triggerCricketChirp();
      // Parfois un second grillon répond doucement en écho
      if (Math.random() < 0.38) {
        setTimeout(() => { if (ambienceRunning) triggerCricketChirp(); }, 280 + Math.random() * 240);
      }
      scheduleNextCricket();
    }, delay);
  }

  function scheduleNextOwl() {
    if (!ambienceRunning) return;
    const delay = 14000 + Math.random() * 18000;
    owlTimer = setTimeout(() => {
      triggerDistantOwl();
      scheduleNextOwl();
    }, delay);
  }

  function startAmbienceEngine() {
    if (ambienceRunning || !unlocked) return;
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }

    ambienceRunning = true;
    applyGains();

    // Brise légère & bruissement de feuilles (bruit doux filtré + LFO lent)
    try {
      const noiseBuf = createSoftNoiseBuffer(c, 3.5);
      windSource = c.createBufferSource();
      windSource.buffer = noiseBuf;
      windSource.loop = true;

      const windFilter = c.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(380, c.currentTime);
      windFilter.Q.setValueAtTime(0.75, c.currentTime);

      windGainNode = c.createGain();
      windGainNode.gain.setValueAtTime(0.14, c.currentTime);

      windLfo = c.createOscillator();
      const lfoDepth = c.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.11, c.currentTime);
      lfoDepth.gain.setValueAtTime(110, c.currentTime);
      windLfo.connect(lfoDepth);
      lfoDepth.connect(windFilter.frequency);

      windSource.connect(windFilter);
      windFilter.connect(windGainNode);
      windGainNode.connect(ambienceGain);

      windSource.start();
      windLfo.start();
    } catch (_) {}

    // Premiers grillons après 450 ms, puis boucle continue + chouette lointaine
    cricketTimer = setTimeout(() => {
      triggerCricketChirp();
      scheduleNextCricket();
    }, 450);
    owlTimer = setTimeout(() => {
      triggerDistantOwl();
      scheduleNextOwl();
    }, 8500);
  }

  function stopVillageAmbience() {
    ambienceDesired = false;
    ambienceRunning = false;
    if (cricketTimer) { clearTimeout(cricketTimer); cricketTimer = null; }
    if (owlTimer) { clearTimeout(owlTimer); owlTimer = null; }
    if (windSource) {
      try { windSource.stop(); windSource.disconnect(); } catch (_) {}
      windSource = null;
    }
    if (windLfo) {
      try { windLfo.stop(); windLfo.disconnect(); } catch (_) {}
      windLfo = null;
    }
    if (windGainNode) {
      try { windGainNode.disconnect(); } catch (_) {}
      windGainNode = null;
    }
  }

  function startVillageAmbience() {
    ambienceDesired = true;
    if (unlocked && !ambienceRunning) {
      startAmbienceEngine();
    }
  }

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
    if (ambienceDesired && !ambienceRunning) {
      startAmbienceEngine();
    }
  }

  function syncFromSettings(settings) {
    if (!settings || typeof settings !== 'object') return;
    state.musicVolume = clamp01((settings.musicVolume ?? 45) / 100, 0.45);
    state.sfxVolume = clamp01((settings.sfxVolume ?? 70) / 100, 0.70);
    state.musicMuted = Boolean(settings.musicMuted);
    state.sfxMuted = Boolean(settings.sfxMuted);
    state.globalMuted = Boolean(settings.globalMuted);
    state.villageAmbience = settings.villageAmbience !== false;
    state.villageAmbienceVolume = clamp01((settings.villageAmbienceVolume ?? 55) / 100, 0.55);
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
    if (ctx && ambienceGain) {
      const target = document.hidden ? 0 : effectiveAmbienceGain();
      ambienceGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    }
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
    startVillageAmbience,
    stopVillageAmbience,
    isAmbienceRunning: () => ambienceRunning,
    playSfx,
    unlock: unlockAudio,
    syncFromSettings,
    getCurrentTrack: () => currentTrackId,
    getTrackInfo: (id) => TRACK_CATALOG[id] || TRACK_CATALOG.hub
  });
})();
