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

  // Ambiance nocturne naturelle aléatoire du Village (sons variés à intervalles irréguliers)
  let ambienceDesired = false;
  let ambienceRunning = false;
  let windSource = null;
  let windLfo = null;
  let windGainNode = null;
  let ambienceEventTimer = null;
  let lastAmbienceSoundKey = '';
  let ambienceSecondaryTimer = null;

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

  // ==================== MOTEUR D'AMBIANCE NATURELLE ALÉATOIRE (VILLAGE) ====================
  function createSoftNoiseBuffer(c, seconds) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.032 * white) / 1.032;
      data[i] = lastOut * 2.1;
    }
    return buf;
  }

  function canPlayAmbienceNow() {
    if (!ambienceRunning || !ctx || !ambienceGain || document.hidden) return false;
    if (state.globalMuted || !state.villageAmbience || state.villageAmbienceVolume <= 0) return false;
    return ctx.state === 'running';
  }

  // 1. Brise / bruissement de feuillage ponctuel
  function playLeafGust() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.03;
    const dur = 1.6 + Math.random() * 2.2;
    const src = ctx.createBufferSource();
    src.buffer = createSoftNoiseBuffer(ctx, dur + 0.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320 + Math.random() * 260, now);
    bp.frequency.exponentialRampToValueAtTime(620 + Math.random() * 280, now + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(260, now + dur);
    bp.Q.setValueAtTime(1.1, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11 + Math.random() * 0.05, now + dur * 0.4);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp); bp.connect(env); env.connect(ambienceGain);
    src.start(now); src.stop(now + dur + 0.05);
  }

  // 2. Chouette lointaine (patterns et hauteurs variés)
  function playDistantOwl() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(580, now);
    lp.connect(ambienceGain);
    const pitch = 0.88 + Math.random() * 0.26;
    const patterns = [
      [{ t: 0.0, f1: 372, f2: 334, dur: 0.38, amp: 0.055 }, { t: 0.58, f1: 356, f2: 312, dur: 0.44, amp: 0.048 }],
      [{ t: 0.0, f1: 390, f2: 350, dur: 0.26, amp: 0.05 }, { t: 0.36, f1: 368, f2: 348, dur: 0.16, amp: 0.042 }, { t: 0.62, f1: 358, f2: 305, dur: 0.48, amp: 0.05 }],
      [{ t: 0.0, f1: 335, f2: 295, dur: 0.52, amp: 0.046 }]
    ];
    const seq = patterns[Math.floor(Math.random() * patterns.length)];
    seq.forEach((n) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f1 * pitch, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.f2 * pitch, now + n.t + n.dur);
      env.gain.setValueAtTime(0.0001, now + n.t);
      env.gain.linearRampToValueAtTime(n.amp, now + n.t + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(env); env.connect(lp);
      osc.start(now + n.t); osc.stop(now + n.t + n.dur + 0.04);
    });
  }

  // 3. Grenouille douce près de la rivière
  function playRiverFrog() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.03;
    const croaks = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < croaks; i++) {
      const t0 = now + i * (0.34 + Math.random() * 0.18);
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'sawtooth';
      const f0 = 135 + Math.random() * 45;
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.42, t0 + 0.09);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.88, t0 + 0.17);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, t0);
      bp.Q.setValueAtTime(3.2, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.052, t0 + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      osc.connect(bp); bp.connect(env); env.connect(ambienceGain);
      osc.start(t0); osc.stop(t0 + 0.2);
    }
  }

  // 4. Petit grillon discret et ponctuel (non répétitif)
  function playSoftCricket() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.02;
    const baseFreq = 3550 + Math.random() * 750;
    const pulses = 2 + Math.floor(Math.random() * 2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq, now);
    filter.Q.setValueAtTime(5.2, now);
    filter.connect(ambienceGain);
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.062;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.025, t0 + 0.022);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.038, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.044);
      osc.connect(env); env.connect(filter);
      osc.start(t0); osc.stop(t0 + 0.05);
    }
  }

  // 5. Clapotis / gouttes d'eau de rivière et fontaine
  function playWaterDrop() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.02;
    const drops = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < drops; i++) {
      const t0 = now + i * (0.14 + Math.random() * 0.22);
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      const fStart = 540 + Math.random() * 420;
      osc.frequency.setValueAtTime(fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(fStart * 1.75, t0 + 0.065);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.032, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
      osc.connect(env); env.connect(ambienceGain);
      osc.start(t0); osc.stop(t0 + 0.085);
    }
  }

  // 6. Trille d'oiseau nocturne très lointain (rossignol doux)
  function playNightBird() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.03;
    const base = 1480 + Math.random() * 420;
    const notes = [base, base * 1.18, base * 0.94, base * 1.24];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.04, t0 + 0.08);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.028, t0 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      osc.connect(env); env.connect(ambienceGain);
      osc.start(t0); osc.stop(t0 + 0.11);
    });
  }

  // 7. Crépitement doux de feu de camp lointain
  function playCampCrackle() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.02;
    const pops = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < pops; i++) {
      const t0 = now + Math.random() * 0.9;
      const osc = ctx.createOscillator();
      const hp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(900 + Math.random() * 1400, t0);
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(750, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.034, t0 + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.026);
      osc.connect(hp); hp.connect(env); env.connect(ambienceGain);
      osc.start(t0); osc.stop(t0 + 0.032);
    }
  }

  // 8. Note de guitare/harpe lo-fi lointaine venant des musiciens de la place
  function playDistantPlazaChord() {
    if (!canPlayAmbienceNow()) return;
    const now = ctx.currentTime + 0.04;
    const chords = [
      [261.6, 329.6, 392.0, 493.9],
      [220.0, 261.6, 329.6, 392.0],
      [293.7, 349.2, 440.0, 523.3],
      [196.0, 246.9, 293.7, 392.0]
    ];
    const chord = chords[Math.floor(Math.random() * chords.length)];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(780, now);
    lp.connect(ambienceGain);
    chord.forEach((f, idx) => {
      const t0 = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.022, t0 + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      osc.connect(env); env.connect(lp);
      osc.start(t0); osc.stop(t0 + 1.2);
    });
  }

  const AMBIENCE_POOL = [
    { key: 'gust',    weight: 22, fn: playLeafGust },
    { key: 'water',   weight: 18, fn: playWaterDrop },
    { key: 'owl',     weight: 14, fn: playDistantOwl },
    { key: 'frog',    weight: 15, fn: playRiverFrog },
    { key: 'bird',    weight: 14, fn: playNightBird },
    { key: 'crackle', weight: 14, fn: playCampCrackle },
    { key: 'cricket', weight: 10, fn: playSoftCricket },
    { key: 'plaza',   weight: 16, fn: playDistantPlazaChord }
  ];

  function pickRandomAmbienceSound() {
    const candidates = AMBIENCE_POOL.filter((item) => item.key !== lastAmbienceSoundKey);
    const totalW = candidates.reduce((acc, it) => acc + it.weight, 0);
    let r = Math.random() * totalW;
    for (const item of candidates) {
      r -= item.weight;
      if (r <= 0) {
        lastAmbienceSoundKey = item.key;
        return item;
      }
    }
    const chosen = candidates[0] || AMBIENCE_POOL[0];
    lastAmbienceSoundKey = chosen.key;
    return chosen;
  }

  function scheduleNextAmbienceEvent() {
    if (!ambienceRunning) return;
    // Intervalle vraiment aléatoire entre 3,5 s et 12,5 s pour éviter tout rythme mécanique
    const delay = 3500 + Math.random() * 9000;
    ambienceEventTimer = setTimeout(() => {
      if (!ambienceRunning) return;
      const picked = pickRandomAmbienceSound();
      try { picked.fn(); } catch (_) {}
      // Occasionnellement une seconde couche naturelle décalée
      if (Math.random() < 0.28) {
        ambienceSecondaryTimer = setTimeout(() => {
          if (!ambienceRunning) return;
          const second = pickRandomAmbienceSound();
          try { second.fn(); } catch (_) {}
        }, 1200 + Math.random() * 2400);
      }
      scheduleNextAmbienceEvent();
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

    // Brise nocturne très douce et organique en tapis discret
    try {
      const noiseBuf = createSoftNoiseBuffer(c, 4.0);
      windSource = c.createBufferSource();
      windSource.buffer = noiseBuf;
      windSource.loop = true;

      const windFilter = c.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(310, c.currentTime);
      windFilter.Q.setValueAtTime(0.65, c.currentTime);

      windGainNode = c.createGain();
      windGainNode.gain.setValueAtTime(0.085, c.currentTime);

      windLfo = c.createOscillator();
      const lfoDepth = c.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.07, c.currentTime);
      lfoDepth.gain.setValueAtTime(85, c.currentTime);
      windLfo.connect(lfoDepth);
      lfoDepth.connect(windFilter.frequency);

      windSource.connect(windFilter);
      windFilter.connect(windGainNode);
      windGainNode.connect(ambienceGain);

      windSource.start();
      windLfo.start();
    } catch (_) {}

    ambienceEventTimer = setTimeout(() => {
      if (!ambienceRunning) return;
      const first = pickRandomAmbienceSound();
      try { first.fn(); } catch (_) {}
      scheduleNextAmbienceEvent();
    }, 1600 + Math.random() * 2200);
  }

  function stopVillageAmbience() {
    ambienceDesired = false;
    ambienceRunning = false;
    if (ambienceEventTimer) { clearTimeout(ambienceEventTimer); ambienceEventTimer = null; }
    if (ambienceSecondaryTimer) { clearTimeout(ambienceSecondaryTimer); ambienceSecondaryTimer = null; }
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
