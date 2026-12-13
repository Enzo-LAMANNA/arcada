// Arcada — Support Manettes Physiques (Web Gamepad API) & Manette Virtuelle Tactile Pixel Art
(function () {
  if (window.ArcadaGamepad) return;

  // Récupération immédiate du pont sécurisé privé (fourni uniquement par games/common.js)
  let ctrlBridge = null;
  try {
    const cs = document.currentScript;
    if (cs && cs.src) {
      const u = new URL(cs.src, window.location.href);
      const token = u.searchParams.get('ct');
      if (token && typeof window[token] === 'function') {
        ctrlBridge = window[token]();
      }
    }
  } catch (_) {}

  const normPath = window.location.pathname.replace(/\\/g, '/');
  const slugMatch = normPath.match(/\/games\/([a-z0-9-]+)(?:\/|$)/i);
  const gameSlug = slugMatch ? slugMatch[1].toLowerCase() : '';
  const isDuoChild = new URLSearchParams(window.location.search).has('duo');
  if (isDuoChild || !gameSlug) return;

  // ==================== MAPPING LOGIQUE PAR JEU ====================
  const DEFAULT_MAP = {
    labelFr: 'STICK/CROIX : Bouger  |  A : Action/Saut  |  START : Pause',
    labelEn: 'STICK/DPAD : Move  |  A : Action/Jump  |  START : Pause',
    touchA: 'ACT',
    touchB: 'B',
    buttons: {
      0: { code: 'Space', key: ' ' },        // A / Croix
      1: { code: 'KeyX', key: 'x' },         // B / Rond
      2: { code: 'Space', key: ' ' },        // X / Carré
      3: { code: 'ArrowUp', key: 'ArrowUp' },// Y / Triangle
      6: { code: 'ArrowDown', key: 'ArrowDown' },
      7: { code: 'Space', key: ' ' },
      9: { code: 'Enter', key: 'Enter' },    // Start
      12: { code: 'ArrowUp', key: 'ArrowUp' },
      13: { code: 'ArrowDown', key: 'ArrowDown' },
      14: { code: 'ArrowLeft', key: 'ArrowLeft' },
      15: { code: 'ArrowRight', key: 'ArrowRight' }
    }
  };

  const GAME_MAPPINGS = {
    'crossy-chicken': {
      labelFr: 'STICK/CROIX : Sauter  |  A : Avancer  |  START : Pause',
      labelEn: 'STICK/DPAD : Hop  |  A : Forward  |  START : Pause',
      touchA: 'SAUT',
      touchB: 'REC',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'Space', key: ' ' },
        1: { code: 'ArrowDown', key: 'ArrowDown' }
      }
    },
    'rc-racing': {
      labelFr: 'STICK : Diriger  |  R2/A : Gaz  |  L2/B : Frein  |  X : Nitro',
      labelEn: 'STICK : Steer  |  R2/A : Gas  |  L2/B : Brake  |  X : Boost',
      touchA: 'GAZ',
      touchB: 'FREIN',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'ArrowUp', key: 'ArrowUp' },
        7: { code: 'ArrowUp', key: 'ArrowUp' },
        1: { code: 'ArrowDown', key: 'ArrowDown' },
        6: { code: 'ArrowDown', key: 'ArrowDown' },
        2: { code: 'Space', key: ' ' }
      }
    },
    'piano-tiles': {
      labelFr: 'CROIX / X-A-Y-B / L1-L2-R1-R2 : 4 Colonnes (← ↓ ↑ →)',
      labelEn: 'DPAD / X-A-Y-B / L1-L2-R1-R2 : 4 Lanes (← ↓ ↑ →)',
      touchA: '↑',
      touchB: '↓',
      buttons: {
        ...DEFAULT_MAP.buttons,
        2: { code: 'ArrowLeft', key: 'ArrowLeft' },
        0: { code: 'ArrowDown', key: 'ArrowDown' },
        3: { code: 'ArrowUp', key: 'ArrowUp' },
        1: { code: 'ArrowRight', key: 'ArrowRight' },
        4: { code: 'ArrowLeft', key: 'ArrowLeft' },
        6: { code: 'ArrowDown', key: 'ArrowDown' },
        5: { code: 'ArrowUp', key: 'ArrowUp' },
        7: { code: 'ArrowRight', key: 'ArrowRight' }
      }
    },
    'tetris': {
      labelFr: 'CROIX : Déplacer  |  A/HAUT : Pivoter  |  Y/X : Chute',
      labelEn: 'DPAD : Move  |  A/UP : Rotate  |  Y/X : Hard Drop',
      touchA: 'ROT',
      touchB: 'DROP',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'ArrowUp', key: 'ArrowUp' },
        1: { code: 'Space', key: ' ' },
        2: { code: 'Space', key: ' ' },
        3: { code: 'Space', key: ' ' }
      }
    },
    'flappy-bird': {
      labelFr: 'A / HAUT / R2 : Battre des ailes  |  START : Pause',
      labelEn: 'A / UP / R2 : Flap  |  START : Pause',
      touchA: 'VOL',
      touchB: 'PAUSE',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'Space', key: ' ' },
        1: { code: 'Space', key: ' ' },
        7: { code: 'Space', key: ' ' }
      }
    },
    'dino-runner': {
      labelFr: 'A / HAUT : Sauter  |  B / BAS : Se baisser  |  START : Pause',
      labelEn: 'A / UP : Jump  |  B / DOWN : Duck  |  START : Pause',
      touchA: 'SAUT',
      touchB: 'BAS',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'Space', key: ' ' },
        1: { code: 'ArrowDown', key: 'ArrowDown' }
      }
    },
    'jetpack-joyride': {
      labelFr: 'A / R2 (maintenir) : Jetpack  |  START : Pause',
      labelEn: 'A / R2 (hold) : Jetpack  |  START : Pause',
      touchA: 'JET',
      touchB: 'PAUSE',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'Space', key: ' ' },
        7: { code: 'Space', key: ' ' }
      }
    },
    'turbo-dash': {
      labelFr: 'STICK/CROIX : Voies  |  A/R2 : Turbo  |  START : Pause',
      labelEn: 'STICK/DPAD : Lanes  |  A/R2 : Turbo  |  START : Pause',
      touchA: 'TURBO',
      touchB: 'FREIN',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'Space', key: ' ' },
        7: { code: 'Space', key: ' ' },
        1: { code: 'ArrowDown', key: 'ArrowDown' }
      }
    },
    'space-invaders': {
      labelFr: 'STICK/CROIX : Déplacer  |  A / R2 : Tirer  |  START : Pause',
      labelEn: 'STICK/DPAD : Move  |  A / R2 : Fire  |  START : Pause',
      touchA: 'TIR',
      touchB: 'B',
      buttons: DEFAULT_MAP.buttons
    },
    'asteroids': {
      labelFr: 'STICK : Pivoter/Pousser  |  A/R2 : Tirer  |  START : Pause',
      labelEn: 'STICK : Turn/Thrust  |  A/R2 : Fire  |  START : Pause',
      touchA: 'TIR',
      touchB: 'PROP',
      buttons: {
        ...DEFAULT_MAP.buttons,
        0: { code: 'Space', key: ' ' },
        1: { code: 'ArrowUp', key: 'ArrowUp' },
        7: { code: 'Space', key: ' ' }
      }
    }
  };

  const activeMap = GAME_MAPPINGS[gameSlug] || DEFAULT_MAP;

  function emitKey(eventType, code, key, source) {
    if (!code) return;
    if (ctrlBridge && typeof ctrlBridge.dispatchKey === 'function') {
      ctrlBridge.dispatchKey(eventType, code, key || code, source);
      return;
    }
    try {
      window.dispatchEvent(new KeyboardEvent(eventType, {
        code,
        key: key || code,
        bubbles: true,
        cancelable: true
      }));
    } catch (_) {}
  }

  // ==================== VOYANT MANETTE DANS LE HUD ====================
  let hudBadgeEl = null;
  let connectedPadCount = 0;
  let connectedPadName = '';

  function makeGamepadIcon(size = 14) {
    if (window.ArcadaIcons && window.ArcadaIcons.has('gamepad')) {
      return window.ArcadaIcons.create('gamepad', size);
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('arc-px-icon');
    [[3,4,10,1],[2,5,12,6],[2,11,3,2],[11,11,3,2]].forEach(([x,y,w,h]) => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
      r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
      r.setAttribute('fill', 'currentColor');
      svg.appendChild(r);
    });
    return svg;
  }

  function ensureHudBadge() {
    if (hudBadgeEl && document.body.contains(hudBadgeEl)) return hudBadgeEl;
    const host = document.querySelector('.hud-bar') || document.querySelector('.controls-bar');
    if (!host) return null;
    hudBadgeEl = document.createElement('div');
    hudBadgeEl.id = 'arcGamepadHudPill';
    hudBadgeEl.className = 'arc-gamepad-hud-pill';
    hudBadgeEl.setAttribute('role', 'status');

    const led = document.createElement('span');
    led.className = 'arc-gp-led';

    const txt = document.createElement('span');
    txt.className = 'arc-gp-text';

    hudBadgeEl.append(led, makeGamepadIcon(14), txt);
    host.appendChild(hudBadgeEl);
    updateHudBadge();
    return hudBadgeEl;
  }

  function updateHudBadge() {
    const el = ensureHudBadge();
    if (!el) return;
    const isEn = window.ArcadaSettings && window.ArcadaSettings.get().lang === 'en';
    const connected = connectedPadCount > 0;
    el.classList.toggle('is-connected', connected);
    const txt = el.querySelector('.arc-gp-text');
    if (txt) {
      txt.textContent = connected
        ? (isEn ? 'PAD OK' : 'MANETTE OK')
        : (isEn ? 'NO PAD' : 'MANETTE');
    }
    el.title = connected
      ? (connectedPadName || (isEn ? 'Gamepad connected' : 'Manette connectée'))
      : (isEn ? 'Connect a controller (Web Gamepad API)' : 'Branche une manette pour jouer (Web Gamepad API)');
  }

  // ==================== RAPPEL DES TOUCHES (3 SECONDES AU LANCEMENT) ====================
  let reminderEl = null;
  let reminderTimer = null;

  function showControlsReminder() {
    const stage = document.querySelector('.game-stage');
    if (!stage) return;
    if (!reminderEl || !stage.contains(reminderEl)) {
      if (reminderEl) reminderEl.remove();
      reminderEl = document.createElement('div');
      reminderEl.id = 'arcControlsReminder';
      reminderEl.className = 'arc-controls-reminder';
      reminderEl.setAttribute('role', 'status');
      stage.appendChild(reminderEl);
    }

    const cfg = window.ArcadaSettings ? window.ArcadaSettings.get() : { lang: 'fr', keyScheme: 'arrows' };
    const isEn = cfg.lang === 'en';
    const schemeTxt = cfg.keyScheme === 'zqsd'
      ? (isEn ? 'WASD / ZQSD + SPACE' : 'ZQSD + ESPACE')
      : (isEn ? 'ARROWS + SPACE' : 'FLÈCHES + ESPACE');

    reminderEl.innerHTML = '';
    const line1 = document.createElement('div');
    line1.className = 'arc-rem-row';
    const icon = makeGamepadIcon(13);
    const lbl = document.createElement('strong');
    lbl.textContent = connectedPadCount > 0
      ? (isEn ? 'GAMEPAD :' : 'MANETTE :')
      : (isEn ? 'CONTROLS :' : 'TOUCHES :');
    const txt = document.createElement('span');
    txt.textContent = connectedPadCount > 0
      ? (isEn ? activeMap.labelEn : activeMap.labelFr)
      : `${schemeTxt}  |  ${isEn ? 'ENTER : Pause' : 'ENTRÉE : Pause'}`;
    line1.append(icon, lbl, txt);
    reminderEl.appendChild(line1);

    reminderEl.classList.add('is-visible');
    clearTimeout(reminderTimer);
    reminderTimer = setTimeout(() => {
      if (reminderEl) reminderEl.classList.remove('is-visible');
    }, 3000);
  }

  // ==================== BOUCLE POLLING WEB GAMEPAD API ====================
  const activeLogicalCodes = new Map(); // code -> Set(sourceTag)
  const DEADZONE = 0.36;
  let pollRaf = null;

  function setLogicalState(code, key, pressed, sourceTag) {
    if (!code) return;
    let set = activeLogicalCodes.get(code);
    const wasPressed = Boolean(set && set.size > 0);
    if (pressed) {
      if (!set) {
        set = new Set();
        activeLogicalCodes.set(code, set);
      }
      set.add(sourceTag);
      if (!wasPressed) {
        if (window.ArcadaAudio) window.ArcadaAudio.unlock();
        emitKey('keydown', code, key, 'gamepad');
      }
    } else if (set && set.has(sourceTag)) {
      set.delete(sourceTag);
      if (set.size === 0) {
        activeLogicalCodes.delete(code);
        emitKey('keyup', code, key, 'gamepad');
      }
    }
  }

  function scanGamepads() {
    if (!navigator.getGamepads) return [];
    try {
      const raw = navigator.getGamepads();
      const list = [];
      for (let i = 0; i < raw.length; i++) {
        if (raw[i] && raw[i].connected) list.push(raw[i]);
      }
      return list;
    } catch (_) {
      return [];
    }
  }

  function releaseAllGamepadKeys() {
    for (const [code, set] of Array.from(activeLogicalCodes.entries())) {
      for (const tag of Array.from(set)) {
        if (tag.startsWith('gp_')) {
          setLogicalState(code, code, false, tag);
        }
      }
    }
  }

  function pollLoop() {
    const pads = scanGamepads();
    if (pads.length !== connectedPadCount) {
      connectedPadCount = pads.length;
      connectedPadName = pads[0] ? String(pads[0].id || '').slice(0, 48) : '';
      updateHudBadge();
      if (connectedPadCount > 0) {
        if (window.ArcadaAudio) window.ArcadaAudio.playSfx('gamepad');
        showControlsReminder();
      } else {
        releaseAllGamepadKeys();
      }
    }

    if (pads.length > 0 && !document.hidden) {
      const gp = pads[0];
      const btns = gp.buttons || [];
      const axes = gp.axes || [];

      // Stick gauche -> 4 directions
      const axX = Number(axes[0] || 0);
      const axY = Number(axes[1] || 0);
      setLogicalState('ArrowLeft', 'ArrowLeft', axX < -DEADZONE, 'gp_ax_l');
      setLogicalState('ArrowRight', 'ArrowRight', axX > DEADZONE, 'gp_ax_r');
      setLogicalState('ArrowUp', 'ArrowUp', axY < -DEADZONE, 'gp_ax_u');
      setLogicalState('ArrowDown', 'ArrowDown', axY > DEADZONE, 'gp_ax_d');

      // Boutons mappés selon le jeu
      for (const [idxStr, spec] of Object.entries(activeMap.buttons)) {
        const idx = Number(idxStr);
        const b = btns[idx];
        const isDown = Boolean(b && (b.pressed || Number(b.value) > 0.5));
        setLogicalState(spec.code, spec.key, isDown, `gp_b_${idx}`);
      }
    }

    pollRaf = requestAnimationFrame(pollLoop);
  }

  window.addEventListener('gamepadconnected', (ev) => {
    const pads = scanGamepads();
    connectedPadCount = Math.max(1, pads.length);
    connectedPadName = (ev && ev.gamepad && ev.gamepad.id) ? String(ev.gamepad.id).slice(0, 48) : '';
    updateHudBadge();
    if (window.ArcadaAudio) window.ArcadaAudio.playSfx('gamepad');
    showControlsReminder();
  });

  window.addEventListener('gamepaddisconnected', () => {
    const pads = scanGamepads();
    connectedPadCount = pads.length;
    connectedPadName = pads[0] ? String(pads[0].id || '').slice(0, 48) : '';
    releaseAllGamepadKeys();
    updateHudBadge();
  });

  // ==================== MANETTE VIRTUELLE TACTILE PIXEL ART ====================
  let touchPadEl = null;

  function isTouchCapableDevice() {
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
      return ('ontouchstart' in window) && (window.innerWidth <= 1024);
    } catch (_) {
      return false;
    }
  }

  function makeTouchBtn(label, code, key, cls) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `arc-tpad-btn ${cls}`;
    btn.textContent = label;
    btn.setAttribute('aria-label', label);

    const activePointers = new Set();
    const down = (e) => {
      if (!e || e.isTrusted !== true) return; // Anti-bot strict sur boutons tactiles !
      e.preventDefault();
      if (window.ArcadaAudio) window.ArcadaAudio.unlock();
      activePointers.add(e.pointerId ?? 1);
      btn.classList.add('is-pressed');
      if (activePointers.size === 1) {
        emitKey('keydown', code, key, 'touch');
      }
    };
    const up = (e) => {
      if (!e || e.isTrusted !== true) return;
      e.preventDefault();
      const pid = e.pointerId ?? 1;
      if (!activePointers.has(pid)) return;
      activePointers.delete(pid);
      if (activePointers.size === 0) {
        btn.classList.remove('is-pressed');
        emitKey('keyup', code, key, 'touch');
      }
    };

    btn.addEventListener('pointerdown', down, { passive: false });
    btn.addEventListener('pointerup', up, { passive: false });
    btn.addEventListener('pointercancel', up, { passive: false });
    btn.addEventListener('pointerleave', up, { passive: false });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    return btn;
  }

  function ensureTouchPad() {
    if (touchPadEl) return touchPadEl;
    const wrapper = document.querySelector('.game-wrapper');
    const stage = document.querySelector('.game-stage');
    if (!wrapper || !stage) return null;

    touchPadEl = document.createElement('div');
    touchPadEl.id = 'arcTouchGamepad';
    touchPadEl.className = 'arc-touch-gamepad hidden';
    touchPadEl.setAttribute('aria-label', 'Manette virtuelle tactile');

    // Croix directionnelle 16-bit (D-Pad)
    const dpad = document.createElement('div');
    dpad.className = 'arc-tpad-dpad';
    const bUp = makeTouchBtn('▲', 'ArrowUp', 'ArrowUp', 'tpad-up');
    const bLeft = makeTouchBtn('◄', 'ArrowLeft', 'ArrowLeft', 'tpad-left');
    const bCenter = document.createElement('div');
    bCenter.className = 'arc-tpad-center';
    const bRight = makeTouchBtn('►', 'ArrowRight', 'ArrowRight', 'tpad-right');
    const bDown = makeTouchBtn('▼', 'ArrowDown', 'ArrowDown', 'tpad-down');
    dpad.append(bUp, bLeft, bCenter, bRight, bDown);

    // Centre : Pause / Start
    const mid = document.createElement('div');
    mid.className = 'arc-tpad-mid';
    const bPause = makeTouchBtn('PAUSE', 'Enter', 'Enter', 'tpad-pause');
    mid.appendChild(bPause);

    // Boutons d'action A & B
    const acts = document.createElement('div');
    acts.className = 'arc-tpad-actions';
    const specA = activeMap.buttons[0] || { code: 'Space', key: ' ' };
    const specB = activeMap.buttons[1] || { code: 'KeyX', key: 'x' };
    const bB = makeTouchBtn(activeMap.touchB || 'B', specB.code, specB.key, 'tpad-act-b');
    const bA = makeTouchBtn(activeMap.touchA || 'A', specA.code, specA.key, 'tpad-act-a');
    acts.append(bB, bA);

    touchPadEl.append(dpad, mid, acts);
    stage.insertAdjacentElement('afterend', touchPadEl);
    return touchPadEl;
  }

  function syncTouchPadVisibility() {
    const pad = ensureTouchPad();
    if (!pad) return;
    const mode = window.ArcadaSettings ? window.ArcadaSettings.get().touchPad : 'auto';
    const shouldShow = mode === 'on' || (mode === 'auto' && isTouchCapableDevice());
    pad.classList.toggle('hidden', !shouldShow);
  }

  // ==================== INITIALISATION ====================
  function boot() {
    ensureHudBadge();
    syncTouchPadVisibility();

    // Rappel des touches pendant 3s au lancement de partie
    const startBtn = document.getElementById('btnStart');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        showControlsReminder();
        if (window.ArcadaAudio) {
          window.ArcadaAudio.playSfx('start');
          window.ArcadaAudio.startTrack(gameSlug);
        }
      });
    } else {
      // Jeux sans overlay #btnStart (ex: Sudoku, Pendu, RoBoulon)
      setTimeout(showControlsReminder, 350);
    }

    // Écoute les changements de paramètres (langue, ZQSD/Flèches, manette tactile)
    window.addEventListener('arcada-settings-change', () => {
      updateHudBadge();
      syncTouchPadVisibility();
    });
    window.addEventListener('resize', syncTouchPadVisibility, { passive: true });

    if (!pollRaf) {
      pollRaf = requestAnimationFrame(pollLoop);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.ArcadaGamepad = Object.freeze({
    isConnected: () => connectedPadCount > 0,
    getConnectedCount: () => connectedPadCount,
    showControlsReminder,
    getMapping: () => ({ ...activeMap })
  });
})();
