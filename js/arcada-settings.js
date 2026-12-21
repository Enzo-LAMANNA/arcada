// Arcada — Paramètres Pixel Art (Icône Engrenage), Langue FR/EN, Scanlines CRT, FPS & Transitions
(function () {
  if (window.ArcadaSettings) return;

  const STORAGE_KEY = 'arcada_settings_v1';
  const DEFAULTS = {
    musicVolume: 45,       // 0..100
    musicMuted: false,
    sfxVolume: 70,         // 0..100
    sfxMuted: false,
    globalMuted: false,
    lang: 'fr',            // 'fr' | 'en'
    scanlines: false,
    touchPad: 'auto',      // 'auto' | 'on' | 'off'
    keyScheme: 'arrows',   // 'arrows' | 'zqsd'
    showFps: false,
    hubVisible: true,
    villageRain: true,
    villageAmbience: true,
    villageAmbienceVolume: 55
  };

  const I18N = {
    fr: {
      settingsTitle: 'PARAMÈTRES ARCADA',
      settingsBtnTitle: 'Paramètres (Audio, Manette, Affichage)',
      sectionAudio: 'AUDIO 16-BIT',
      musicVol: 'MUSIQUE',
      sfxVol: 'EFFETS SONORES',
      globalMute: 'MODE MUET GLOBAL',
      sectionDisplay: 'AFFICHAGE & LANGUE',
      langLabel: 'LANGUE',
      scanlinesLabel: 'FILTRE SCANLINES RÉTRO',
      fullscreenLabel: 'PLEIN ÉCRAN',
      fpsLabel: 'COMPTEUR FPS',
      sectionControls: 'CONTRÔLES & MANETTE',
      keySchemeLabel: 'CLAVIER PRÉFÉRÉ',
      schemeArrows: 'FLÈCHES',
      schemeZqsd: 'ZQSD',
      touchPadLabel: 'MANETTE TACTILE',
      touchAuto: 'AUTO',
      touchOn: 'TOUJOURS',
      touchOff: 'MASQUER',
      sectionSocial: 'VILLAGE NOCTURNE',
      villageRainLabel: 'MÉTÉO ALÉATOIRE (PLUIE & NEIGE)',
      villageRainHint: 'Alterne aléatoirement entre nuit étoilée, pluie douce et neige.',
      villageAmbienceLabel: 'AMBIANCE NUIT (VILLAGE)',
      villageAmbienceHint: 'Sons naturels aléatoires : vent, rivière, chouette, feu et place.',
      sectionAdmin: 'ADMINISTRATION (INTAKK_II)',
      adminModeLabel: 'MODE ACTIF',
      adminModeAdmin: 'MODE ADMIN',
      adminModePlayer: 'MODE JOUEUR',
      adminModeHint: 'Bascule entre les outils Admin et l\'affichage Joueur normal.',
      adminNotesBtn: 'OUVRIR MON BLOC-NOTES PRIVÉ ADMIN',
      sectionSupport: 'BOÎTE À IDÉES & SUPPORT',
      suggestBtnLabel: 'Faire remonter une suggestion ou un problème',
      on: 'ACTIF',
      off: 'INACTIF',
      enterFs: 'ACTIVER',
      exitFs: 'QUITTER',
      resetBtn: 'RÉINITIALISER',
      closeBtn: 'FERMER',
      loading: 'CHARGEMENT...',
      gamepadConnected: 'MANETTE OK',
      gamepadDisconnected: 'MANETTE DÉBRANCHÉE',
      controlsHintTitle: 'COMMANDES',
      navLocal: 'LOCAL',
      navVillage: 'VILLAGE',
      navOnline: 'ONLINE',
      navShop: 'BOUTIQUE',
      navRanking: 'CLASSEMENT',
      navAchievements: 'SUCCÈS',
      navSuggestions: 'SUGGESTIONS',
      navProfile: 'PROFIL'
    },
    en: {
      settingsTitle: 'ARCADA SETTINGS',
      settingsBtnTitle: 'Settings (Audio, Gamepad, Display)',
      sectionAudio: '16-BIT AUDIO',
      musicVol: 'MUSIC',
      sfxVol: 'SOUND FX',
      globalMute: 'GLOBAL MUTE',
      sectionDisplay: 'DISPLAY & LANGUAGE',
      langLabel: 'LANGUAGE',
      scanlinesLabel: 'RETRO SCANLINES CRT',
      fullscreenLabel: 'FULLSCREEN',
      fpsLabel: 'FPS COUNTER',
      sectionControls: 'CONTROLS & GAMEPAD',
      keySchemeLabel: 'PREFERRED KEYS',
      schemeArrows: 'ARROWS',
      schemeZqsd: 'WASD / ZQSD',
      touchPadLabel: 'TOUCH GAMEPAD',
      touchAuto: 'AUTO',
      touchOn: 'ALWAYS',
      touchOff: 'HIDE',
      sectionSocial: 'NIGHT VILLAGE',
      villageRainLabel: 'RANDOM WEATHER (RAIN & SNOW)',
      villageRainHint: 'Randomly alternates between starry night, rain, and snowfall.',
      villageAmbienceLabel: 'NIGHT AMBIENCE (VILLAGE)',
      villageAmbienceHint: 'Varied natural night sounds at random intervals.',
      sectionAdmin: 'ADMINISTRATION (INTAKK_II)',
      adminModeLabel: 'ACTIVE MODE',
      adminModeAdmin: 'ADMIN MODE',
      adminModePlayer: 'PLAYER MODE',
      adminModeHint: 'Switch between full Admin controls and regular Player view.',
      adminNotesBtn: 'OPEN PRIVATE ADMIN NOTEPAD',
      sectionSupport: 'IDEAS & SUPPORT',
      suggestBtnLabel: 'Submit a suggestion or report a bug',
      on: 'ON',
      off: 'OFF',
      enterFs: 'ENTER',
      exitFs: 'EXIT',
      resetBtn: 'RESET',
      closeBtn: 'CLOSE',
      loading: 'LOADING...',
      gamepadConnected: 'GAMEPAD OK',
      gamepadDisconnected: 'GAMEPAD REMOVED',
      controlsHintTitle: 'CONTROLS',
      navLocal: 'LOCAL',
      navVillage: 'VILLAGE',
      navOnline: 'ONLINE',
      navShop: 'SHOP',
      navRanking: 'RANKING',
      navAchievements: 'TROPHIES',
      navSuggestions: 'IDEAS',
      navProfile: 'PROFILE'
    }
  };

  function isDuoChild() {
    try {
      return new URLSearchParams(window.location.search).has('duo');
    } catch (_) {
      return false;
    }
  }

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      return {
        musicVolume: Number.isFinite(Number(parsed.musicVolume)) ? Math.max(0, Math.min(100, Math.round(Number(parsed.musicVolume)))) : DEFAULTS.musicVolume,
        musicMuted: Boolean(parsed.musicMuted),
        sfxVolume: Number.isFinite(Number(parsed.sfxVolume)) ? Math.max(0, Math.min(100, Math.round(Number(parsed.sfxVolume)))) : DEFAULTS.sfxVolume,
        sfxMuted: Boolean(parsed.sfxMuted),
        globalMuted: Boolean(parsed.globalMuted),
        lang: parsed.lang === 'en' ? 'en' : 'fr',
        scanlines: Boolean(parsed.scanlines),
        touchPad: ['auto', 'on', 'off'].includes(parsed.touchPad) ? parsed.touchPad : 'auto',
        keyScheme: parsed.keyScheme === 'zqsd' ? 'zqsd' : 'arrows',
        showFps: Boolean(parsed.showFps),
        hubVisible: true,
        villageRain: parsed.villageRain !== false,
        villageAmbience: parsed.villageAmbience !== false,
        villageAmbienceVolume: Number.isFinite(Number(parsed.villageAmbienceVolume))
          ? Math.max(0, Math.min(100, Math.round(Number(parsed.villageAmbienceVolume))))
          : DEFAULTS.villageAmbienceVolume
      };
    } catch (_) {
      return { ...DEFAULTS };
    }
  }

  let current = loadSettings();
  const listeners = new Set();

  function t(key) {
    const dict = I18N[current.lang] || I18N.fr;
    return dict[key] || I18N.fr[key] || key;
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (_) {}
  }

  function makeIcon(name, size = 16) {
    if (window.ArcadaIcons && window.ArcadaIcons.has(name)) {
      return window.ArcadaIcons.create(name, size);
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('arc-px-icon');
    // Fallback engrenage crisp 16x16
    const rects = [
      [6, 1, 4, 2], [6, 13, 4, 2], [1, 6, 2, 4], [13, 6, 2, 4],
      [3, 3, 2, 2], [11, 3, 2, 2], [3, 11, 2, 2], [11, 11, 2, 2],
      [5, 3, 6, 2], [5, 11, 6, 2], [3, 5, 2, 6], [11, 5, 2, 6],
      [5, 5, 6, 1], [5, 10, 6, 1], [5, 6, 1, 4], [10, 6, 1, 4]
    ];
    for (const r of rects) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      el.setAttribute('x', String(r[0]));
      el.setAttribute('y', String(r[1]));
      el.setAttribute('width', String(r[2]));
      el.setAttribute('height', String(r[3]));
      el.setAttribute('fill', 'currentColor');
      svg.appendChild(el);
    }
    return svg;
  }

  // ==================== SCANLINES CRT & COMPTEUR FPS ====================
  let fpsEl = null;
  let fpsRaf = null;
  let fpsFrames = 0;
  let fpsLastTs = 0;

  function applyScanlines() {
    if (!document.body) return;
    document.body.classList.toggle('arc-scanlines-on', Boolean(current.scanlines));
    let overlay = document.getElementById('arcScanlinesLayer');
    if (current.scanlines) {
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'arcScanlinesLayer';
        overlay.className = 'arc-scanlines-layer';
        overlay.setAttribute('aria-hidden', 'true');
        document.body.appendChild(overlay);
      }
    } else if (overlay) {
      overlay.remove();
    }
  }

  function stopFpsLoop() {
    if (fpsRaf) {
      cancelAnimationFrame(fpsRaf);
      fpsRaf = null;
    }
    if (fpsEl) {
      fpsEl.remove();
      fpsEl = null;
    }
  }

  function applyFpsCounter() {
    if (!document.body || isDuoChild()) return;
    if (!current.showFps) {
      stopFpsLoop();
      return;
    }
    if (!fpsEl) {
      fpsEl = document.createElement('div');
      fpsEl.id = 'arcFpsCounter';
      fpsEl.className = 'arc-fps-counter';
      fpsEl.setAttribute('aria-hidden', 'true');
      fpsEl.textContent = '60 FPS';
      document.body.appendChild(fpsEl);
    }
    if (!fpsRaf) {
      fpsFrames = 0;
      fpsLastTs = performance.now();
      const tick = (now) => {
        if (!current.showFps) {
          stopFpsLoop();
          return;
        }
        fpsFrames++;
        const dt = now - fpsLastTs;
        if (dt >= 500) {
          const fps = Math.round((fpsFrames * 1000) / dt);
          if (fpsEl) {
            fpsEl.textContent = `${fps} FPS`;
            fpsEl.classList.toggle('is-low', fps < 45);
          }
          fpsFrames = 0;
          fpsLastTs = now;
        }
        fpsRaf = requestAnimationFrame(tick);
      };
      fpsRaf = requestAnimationFrame(tick);
    }
  }

  // ==================== LANGUE FR / EN ====================
  function applyLanguage(rerenderModal = false) {
    if (document.documentElement) {
      document.documentElement.lang = current.lang;
    }
    const mapHrefToKey = [
      { test: /village\.html/, key: 'navVillage' },
      { test: /online\.html/, key: 'navOnline' },
      { test: /boutique\.html/, key: 'navShop' },
      { test: /leaderboard\.html/, key: 'navRanking' },
      { test: /succes\.html/, key: 'navAchievements' },
      { test: /suggestions\.html/, key: 'navSuggestions' },
      { test: /profile\.html/, key: 'navProfile' }
    ];
    document.querySelectorAll('a.nav-link').forEach((a) => {
      const href = String(a.getAttribute('href') || '');
      for (const item of mapHrefToKey) {
        if (item.test.test(href)) {
          const notifDot = a.querySelector('.arc-nav-notif-dot');
          a.textContent = t(item.key);
          if (notifDot) a.appendChild(notifDot);
          break;
        }
      }
    });
    document.querySelectorAll('.arc-settings-gear-btn').forEach((btn) => {
      btn.removeAttribute('title');
      btn.setAttribute('data-tooltip', t('settingsBtnTitle'));
      btn.setAttribute('aria-label', t('settingsBtnTitle'));
    });
    const transLbl = document.querySelector('#arcPageTransition .arc-trans-label');
    if (transLbl) transLbl.textContent = t('loading');
    if (rerenderModal && modalBackdrop && !modalBackdrop.classList.contains('hidden')) {
      renderModalContent();
    }
  }

  // ==================== PLEIN ÉCRAN (SITE + JEU) ====================
  function isFullscreenNow() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.body.classList.contains('arc-fullscreen')
    );
  }

  function toggleFullscreenGlobal() {
    if (typeof window.__arcToggleGameFullscreen === 'function') {
      window.__arcToggleGameFullscreen();
      return;
    }
    if (isFullscreenNow()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof ex === 'function') {
        try { ex.call(document).catch(() => {}); } catch (_) {}
      }
    } else {
      const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
      if (typeof req === 'function') {
        try { req.call(document.documentElement).catch(() => {}); } catch (_) {}
      }
    }
  }

  // ==================== DISPATCH & SYNC ====================
  function notifyAll(langChanged = false) {
    saveSettings();
    applyScanlines();
    applyFpsCounter();
    if (langChanged) {
      applyLanguage(true);
    }
    if (window.ArcadaAudio && typeof window.ArcadaAudio.syncFromSettings === 'function') {
      window.ArcadaAudio.syncFromSettings(current);
    }
    const snap = { ...current };
    listeners.forEach((cb) => {
      try { cb(snap); } catch (_) {}
    });
    window.dispatchEvent(new CustomEvent('arcada-settings-change', { detail: snap }));
  }

  function update(patch) {
    if (!patch || typeof patch !== 'object') return { ...current };
    const prevLang = current.lang;
    current = { ...current, ...patch, hubVisible: true };
    notifyAll(current.lang !== prevLang);
    return { ...current };
  }

  // ==================== STYLES SLIDERS 100 % PIXEL ART ====================
  function ensurePixelSliderStyles() {
    if (document.getElementById('arcPxSliderStyles')) return;
    const style = document.createElement('style');
    style.id = 'arcPxSliderStyles';
    style.textContent = `
      .arc-px-slider {
        position: relative;
        width: 148px;
        height: 24px;
        display: flex;
        align-items: center;
        cursor: ew-resize;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        flex-shrink: 0;
        outline: none;
      }
      .arc-px-slider.is-disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .arc-px-slider-track {
        position: relative;
        width: 100%;
        height: 14px;
        background: #0a1026;
        border: 2px solid #2b3d75;
        box-shadow: 0 2px 0 #040712, inset 0 2px 0 #050816;
        border-radius: 0;
        overflow: hidden;
      }
      .arc-px-slider:focus-visible .arc-px-slider-track {
        border-color: #facc15;
      }
      .arc-px-slider-fill {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        background: linear-gradient(180deg, #7dd3fc 0%, #38bdf8 35%, #0284c7 100%);
        border-radius: 0;
        pointer-events: none;
      }
      .arc-px-slider.is-muted .arc-px-slider-fill {
        background: linear-gradient(180deg, #64748b 0%, #475569 50%, #334155 100%);
      }
      .arc-px-slider-notches {
        position: absolute;
        inset: 0;
        background: repeating-linear-gradient(
          90deg,
          transparent 0px,
          transparent 12px,
          rgba(5, 8, 22, 0.85) 12px,
          rgba(5, 8, 22, 0.85) 14px
        );
        pointer-events: none;
      }
      .arc-px-slider-thumb {
        position: absolute;
        top: 1px;
        width: 14px;
        height: 22px;
        margin-left: -7px;
        background: #facc15;
        border: 2px solid #050814;
        box-shadow:
          inset 2px 2px 0 #fef9c3,
          inset -2px -2px 0 #b45309,
          0 2px 0 #040712;
        border-radius: 0;
        pointer-events: none;
        image-rendering: pixelated;
      }
      .arc-px-slider-thumb::after {
        content: "";
        position: absolute;
        left: 3px;
        top: 5px;
        width: 4px;
        height: 8px;
        background: repeating-linear-gradient(180deg, #713f12 0 2px, transparent 2px 4px);
      }
      .arc-px-slider:hover .arc-px-slider-thumb,
      .arc-px-slider.is-dragging .arc-px-slider-thumb {
        background: #fde047;
        box-shadow:
          inset 2px 2px 0 #ffffff,
          inset -2px -2px 0 #ca8a04,
          0 0 0 1px #38bdf8,
          0 2px 0 #040712;
      }
      @media (max-width: 520px) {
        .arc-px-slider {
          width: 118px;
        }
      }
      .arc-set-suggest-wrap {
        margin-top: 12px;
        padding-top: 10px;
        border-top: 2px dashed #243063;
      }
      .arc-set-suggest-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        width: 100%;
        padding: 10px 12px;
        font-family: 'Silkscreen', monospace;
        font-size: 0.62rem;
        font-weight: 700;
        line-height: 1.35;
        text-align: center;
        text-decoration: none;
        color: #0b1024;
        background: linear-gradient(180deg, #fde047 0%, #facc15 60%, #eab308 100%);
        border: 2px solid #050814;
        box-shadow:
          inset 2px 2px 0 #fef9c3,
          inset -2px -2px 0 #a16207,
          0 3px 0 #050814,
          0 0 14px rgba(250, 204, 21, 0.25);
        border-radius: 0;
        image-rendering: pixelated;
        cursor: pointer;
        transition: transform 0.1s steps(2), filter 0.12s ease, box-shadow 0.12s ease;
      }
      .arc-set-suggest-btn:hover {
        filter: brightness(1.08);
        transform: translateY(-1px);
        box-shadow:
          inset 2px 2px 0 #ffffff,
          inset -2px -2px 0 #b45309,
          0 4px 0 #050814,
          0 0 18px rgba(250, 204, 21, 0.42);
      }
      .arc-set-suggest-btn:active {
        transform: translateY(2px);
        box-shadow:
          inset 2px 2px 0 #ca8a04,
          inset -2px -2px 0 #fef08a,
          0 1px 0 #050814;
      }
    `;
    document.head.appendChild(style);
  }

  // ==================== MODALE PARAMÈTRES PIXEL ART ====================
  let modalBackdrop = null;
  let modalBody = null;
  let modalTitleEl = null;

  function ensureSettingsModal() {
    if (modalBackdrop) return modalBackdrop;

    modalBackdrop = document.createElement('div');
    modalBackdrop.id = 'arcSettingsModal';
    modalBackdrop.className = 'arc-settings-backdrop hidden';
    modalBackdrop.setAttribute('role', 'dialog');
    modalBackdrop.setAttribute('aria-modal', 'true');
    modalBackdrop.setAttribute('aria-labelledby', 'arcSettingsModalTitle');

    const card = document.createElement('div');
    card.className = 'arc-settings-card';
    card.addEventListener('click', (e) => e.stopPropagation());

    const head = document.createElement('div');
    head.className = 'arc-settings-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'arc-settings-title-wrap';
    titleWrap.appendChild(makeIcon('gear', 18));

    modalTitleEl = document.createElement('h2');
    modalTitleEl.id = 'arcSettingsModalTitle';
    modalTitleEl.className = 'arc-settings-title';
    titleWrap.appendChild(modalTitleEl);

    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.className = 'arc-settings-close-x';
    closeX.setAttribute('aria-label', 'Fermer');
    closeX.textContent = 'X';
    closeX.addEventListener('click', closeSettingsModal);

    head.append(titleWrap, closeX);

    modalBody = document.createElement('div');
    modalBody.className = 'arc-settings-body';

    card.append(head, modalBody);
    modalBackdrop.appendChild(card);
    modalBackdrop.addEventListener('click', closeSettingsModal);
    document.body.appendChild(modalBackdrop);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalBackdrop && !modalBackdrop.classList.contains('hidden')) {
        e.stopPropagation();
        closeSettingsModal();
      }
    });

    return modalBackdrop;
  }

  function makeToggleBtn(isOn, labelOn, labelOff, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'arc-set-toggle' + (isOn ? ' is-on' : '');
    btn.textContent = isOn ? labelOn : labelOff;
    btn.addEventListener('click', () => {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx(isOn ? 'toggle_off' : 'toggle_on');
      onClick();
    });
    return btn;
  }

  function makeSectionTitle(text) {
    const h = document.createElement('div');
    h.className = 'arc-set-section-title';
    h.textContent = text;
    return h;
  }

  function makeVolumeRow(iconName, label, value, muted, onRange, onMute) {
    ensurePixelSliderStyles();
    const row = document.createElement('div');
    row.className = 'arc-set-row arc-set-row-slider';

    let currentVal = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    let isMuted = Boolean(muted);

    const left = document.createElement('div');
    left.className = 'arc-set-label';
    const iconSlot = document.createElement('span');
    iconSlot.style.display = 'inline-flex';
    iconSlot.appendChild(makeIcon(isMuted ? 'volume-mute' : iconName, 15));
    const sp = document.createElement('span');
    sp.textContent = label;
    left.append(iconSlot, sp);

    const right = document.createElement('div');
    right.className = 'arc-set-slider-wrap';

    // Slider 100 % Pixel Art (cranté carré + curseur pixelisé, glissement fluide souris & tactile)
    const slider = document.createElement('div');
    slider.className = 'arc-px-slider' + (isMuted ? ' is-muted' : '') + (current.globalMuted ? ' is-disabled' : '');
    slider.setAttribute('role', 'slider');
    slider.setAttribute('tabindex', current.globalMuted ? '-1' : '0');
    slider.setAttribute('aria-label', label);
    slider.setAttribute('aria-valuemin', '0');
    slider.setAttribute('aria-valuemax', '100');
    slider.setAttribute('aria-valuenow', String(currentVal));

    const track = document.createElement('div');
    track.className = 'arc-px-slider-track';

    const fill = document.createElement('div');
    fill.className = 'arc-px-slider-fill';

    const notches = document.createElement('div');
    notches.className = 'arc-px-slider-notches';

    track.append(fill, notches);

    const thumb = document.createElement('div');
    thumb.className = 'arc-px-slider-thumb';

    slider.append(track, thumb);

    const pct = document.createElement('span');
    pct.className = 'arc-set-pct';

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'arc-set-mute-btn' + (isMuted ? ' is-muted' : '');
    muteBtn.setAttribute('data-tooltip', isMuted ? 'Activer' : 'Couper');
    muteBtn.appendChild(makeIcon(isMuted ? 'volume-mute' : 'volume-on', 14));

    function syncVisual(v, mutedNow) {
      const clamped = Math.max(0, Math.min(100, Math.round(v)));
      currentVal = clamped;
      isMuted = Boolean(mutedNow);
      const displayPct = isMuted || current.globalMuted ? 0 : clamped;
      fill.style.width = `${clamped}%`;
      thumb.style.left = `${clamped}%`;
      slider.setAttribute('aria-valuenow', String(clamped));
      slider.classList.toggle('is-muted', isMuted);
      pct.textContent = `${displayPct}%`;
      muteBtn.classList.toggle('is-muted', isMuted);
      muteBtn.setAttribute('data-tooltip', isMuted ? 'Activer' : 'Couper');
      iconSlot.innerHTML = '';
      iconSlot.appendChild(makeIcon(isMuted ? 'volume-mute' : iconName, 15));
      muteBtn.innerHTML = '';
      muteBtn.appendChild(makeIcon(isMuted ? 'volume-mute' : 'volume-on', 14));
    }
    syncVisual(currentVal, isMuted);

    function applyClientX(clientX) {
      if (current.globalMuted) return;
      const rect = track.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const nextVal = Math.round(ratio * 100);
      if (nextVal !== currentVal || (nextVal > 0 && isMuted)) {
        syncVisual(nextVal, nextVal === 0);
        onRange(nextVal);
      }
    }

    let dragging = false;
    slider.addEventListener('pointerdown', (e) => {
      if (current.globalMuted) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      slider.classList.add('is-dragging');
      try { slider.setPointerCapture(e.pointerId); } catch (_) {}
      applyClientX(e.clientX);
    });

    slider.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      e.preventDefault();
      applyClientX(e.clientX);
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      slider.classList.remove('is-dragging');
      try { slider.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    slider.addEventListener('pointerup', endDrag);
    slider.addEventListener('pointercancel', endDrag);

    slider.addEventListener('keydown', (e) => {
      if (current.globalMuted) return;
      let delta = 0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -5;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = 5;
      else return;
      e.preventDefault();
      const nextVal = Math.max(0, Math.min(100, currentVal + delta));
      syncVisual(nextVal, nextVal === 0);
      onRange(nextVal);
    });

    muteBtn.addEventListener('click', () => {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      onMute();
    });

    right.append(slider, pct, muteBtn);
    row.append(left, right);
    return row;
  }

  function makeSwitchRow(iconName, label, rightEl, hintText = '') {
    const row = document.createElement('div');
    row.className = 'arc-set-row';

    const leftWrap = document.createElement('div');
    leftWrap.className = 'arc-set-label-col';

    const left = document.createElement('div');
    left.className = 'arc-set-label';
    left.appendChild(makeIcon(iconName, 15));
    const sp = document.createElement('span');
    sp.textContent = label;
    left.appendChild(sp);
    leftWrap.appendChild(left);

    if (hintText) {
      const hint = document.createElement('span');
      hint.className = 'arc-set-hint';
      hint.textContent = hintText;
      leftWrap.appendChild(hint);
    }

    row.append(leftWrap, rightEl);
    return row;
  }

  function makeSegmented(options, activeValue, onSelect) {
    const seg = document.createElement('div');
    seg.className = 'arc-set-seg';
    options.forEach(([val, lbl]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'arc-set-seg-btn' + (activeValue === val ? ' is-active' : '');
      b.textContent = lbl;
      b.addEventListener('click', () => {
        if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
        onSelect(val);
      });
      seg.appendChild(b);
    });
    return seg;
  }

  function renderModalContent() {
    if (!modalBody || !modalTitleEl) return;
    modalTitleEl.textContent = t('settingsTitle');
    modalBody.innerHTML = '';

    // 1. AUDIO
    modalBody.appendChild(makeSectionTitle(t('sectionAudio')));
    modalBody.appendChild(makeVolumeRow(
      'music-note',
      t('musicVol'),
      current.musicVolume,
      current.musicMuted,
      (v) => update({ musicVolume: v, musicMuted: v === 0 ? true : false }),
      () => { update({ musicMuted: !current.musicMuted }); renderModalContent(); }
    ));
    modalBody.appendChild(makeVolumeRow(
      'volume-on',
      t('sfxVol'),
      current.sfxVolume,
      current.sfxMuted,
      (v) => update({ sfxVolume: v, sfxMuted: v === 0 ? true : false }),
      () => { update({ sfxMuted: !current.sfxMuted }); renderModalContent(); }
    ));
    modalBody.appendChild(makeSwitchRow(
      current.globalMuted ? 'volume-mute' : 'volume-on',
      t('globalMute'),
      makeToggleBtn(current.globalMuted, t('on'), t('off'), () => {
        update({ globalMuted: !current.globalMuted });
        renderModalContent();
      })
    ));

    // 2. AFFICHAGE & LANGUE
    modalBody.appendChild(makeSectionTitle(t('sectionDisplay')));
    modalBody.appendChild(makeSwitchRow(
      'chat-globe',
      t('langLabel'),
      makeSegmented([['fr', 'FR'], ['en', 'EN']], current.lang, (val) => {
        update({ lang: val });
        renderModalContent();
      })
    ));
    modalBody.appendChild(makeSwitchRow(
      'scanlines',
      t('scanlinesLabel'),
      makeToggleBtn(current.scanlines, t('on'), t('off'), () => {
        update({ scanlines: !current.scanlines });
        renderModalContent();
      })
    ));
    modalBody.appendChild(makeSwitchRow(
      'fullscreen-px',
      t('fullscreenLabel'),
      makeToggleBtn(isFullscreenNow(), t('exitFs'), t('enterFs'), () => {
        toggleFullscreenGlobal();
        setTimeout(renderModalContent, 120);
      })
    ));
    modalBody.appendChild(makeSwitchRow(
      'fps-gauge',
      t('fpsLabel'),
      makeToggleBtn(current.showFps, t('on'), t('off'), () => {
        update({ showFps: !current.showFps });
        renderModalContent();
      })
    ));

    // 3. CONTRÔLES & MANETTE
    modalBody.appendChild(makeSectionTitle(t('sectionControls')));
    modalBody.appendChild(makeSwitchRow(
      'keyboard',
      t('keySchemeLabel'),
      makeSegmented(
        [['arrows', t('schemeArrows')], ['zqsd', t('schemeZqsd')]],
        current.keyScheme,
        (val) => {
          update({ keyScheme: val });
          renderModalContent();
        }
      )
    ));
    modalBody.appendChild(makeSwitchRow(
      'gamepad',
      t('touchPadLabel'),
      makeSegmented(
        [['auto', t('touchAuto')], ['on', t('touchOn')], ['off', t('touchOff')]],
        current.touchPad,
        (val) => {
          update({ touchPad: val });
          renderModalContent();
        }
      )
    ));

    // 4. VILLAGE NOCTURNE (présence toujours visible, ambiance & météo aléatoire)
    modalBody.appendChild(makeSectionTitle(t('sectionSocial')));
    modalBody.appendChild(makeSwitchRow(
      'sparkle',
      t('villageRainLabel'),
      makeToggleBtn(current.villageRain !== false, t('on'), t('off'), () => {
        update({ villageRain: current.villageRain === false });
        renderModalContent();
      }),
      t('villageRainHint')
    ));
    modalBody.appendChild(makeVolumeRow(
      'music-note',
      t('villageAmbienceLabel'),
      current.villageAmbienceVolume,
      current.villageAmbience === false,
      (v) => update({ villageAmbienceVolume: v, villageAmbience: v > 0 }),
      () => { update({ villageAmbience: current.villageAmbience === false }); renderModalContent(); }
    ));

    // 4B. MODE ADMIN / JOUEUR + BLOC-NOTES PRIVÉ (STRICTEMENT RÉSERVÉ À INTAKK_II)
    if (window.ArcadaAuth && typeof window.ArcadaAuth.isRealAdminAccount === 'function' && window.ArcadaAuth.isRealAdminAccount()) {
      modalBody.appendChild(makeSectionTitle(t('sectionAdmin')));
      const adminActive = window.ArcadaAuth.isAdminModeEnabled ? window.ArcadaAuth.isAdminModeEnabled() : true;
      modalBody.appendChild(makeSwitchRow(
        'mod-shield',
        t('adminModeLabel'),
        makeSegmented(
          [['admin', t('adminModeAdmin')], ['player', t('adminModePlayer')]],
          adminActive ? 'admin' : 'player',
          (val) => {
            if (window.ArcadaAuth && window.ArcadaAuth.setAdminModeEnabled) {
              window.ArcadaAuth.setAdminModeEnabled(val === 'admin');
            }
            renderModalContent();
          }
        ),
        t('adminModeHint')
      ));

      const notesBtn = document.createElement('button');
      notesBtn.type = 'button';
      notesBtn.className = 'arc-set-admin-notes-btn';
      notesBtn.appendChild(makeIcon('notepad', 15));
      const notesTxt = document.createElement('span');
      notesTxt.textContent = t('adminNotesBtn');
      notesBtn.appendChild(notesTxt);
      notesBtn.addEventListener('click', () => {
        if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
        closeSettingsModal();
        if (window.ArcadaAuth && window.ArcadaAuth.openAdminNotepad) {
          window.ArcadaAuth.openAdminNotepad();
        }
      });
      modalBody.appendChild(notesBtn);
    }

    // 5. BOÎTE À IDÉES & SUPPORT (bouton pixel art vers suggestions.html)
    const suggestWrap = document.createElement('div');
    suggestWrap.className = 'arc-set-suggest-wrap';
    const suggestBtn = document.createElement('a');
    const inGamesDir = /\/games\//i.test(window.location.pathname || '');
    suggestBtn.href = inGamesDir ? '../../suggestions.html' : 'suggestions.html';
    suggestBtn.className = 'arc-set-suggest-btn';
    suggestBtn.appendChild(makeIcon('sparkle', 15));
    const suggestTxt = document.createElement('span');
    suggestTxt.textContent = t('suggestBtnLabel');
    suggestBtn.appendChild(suggestTxt);
    suggestBtn.addEventListener('click', () => {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      closeSettingsModal();
    });
    suggestWrap.appendChild(suggestBtn);
    modalBody.appendChild(suggestWrap);

    // Footer actions
    const foot = document.createElement('div');
    foot.className = 'arc-settings-foot';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'arc-set-btn-secondary';
    resetBtn.textContent = t('resetBtn');
    resetBtn.addEventListener('click', () => {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      update({ ...DEFAULTS });
      renderModalContent();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-set-btn-primary';
    closeBtn.textContent = t('closeBtn');
    closeBtn.addEventListener('click', closeSettingsModal);

    foot.append(resetBtn, closeBtn);
    modalBody.appendChild(foot);
  }

  function openSettingsModal() {
    if (isDuoChild()) return;
    if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
    const m = ensureSettingsModal();
    renderModalContent();
    m.classList.remove('hidden');
  }

  function closeSettingsModal() {
    if (modalBackdrop) {
      modalBackdrop.classList.add('hidden');
    }
  }

  // ==================== INJECTION BOUTON ENGRENAGE (TOUJOURS AVANT LE BOUTON ROUGE DÉCONNEXION) ====================
  function createGearButton(extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = ('arc-settings-gear-btn ' + extraClass).trim();
    btn.setAttribute('data-tooltip', t('settingsBtnTitle'));
    btn.setAttribute('aria-label', t('settingsBtnTitle'));
    btn.appendChild(makeIcon('gear', 16));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openSettingsModal();
    });
    return btn;
  }

  function injectGearButtons() {
    if (isDuoChild() || !document.body) return;

    const navRight = document.querySelector('.navbar .nav-right, .topbar .nav-right');
    if (!navRight) return;

    const accountSlot = navRight.querySelector('.nav-account-slot');
    const logoutBtn = accountSlot ? accountSlot.querySelector('.arc-btn-logout') : navRight.querySelector('.arc-btn-logout');
    let gearNav = navRight.querySelector('.arc-settings-gear-nav');
    if (!gearNav) {
      gearNav = createGearButton('arc-settings-gear-nav');
    }

    // Place STRICTEMENT le bouton Paramètres AVANT le bouton rouge Déconnexion (qui reste tout à droite)
    if (logoutBtn && logoutBtn.parentNode) {
      if (gearNav.nextSibling !== logoutBtn) {
        logoutBtn.parentNode.insertBefore(gearNav, logoutBtn);
      }
    } else if (accountSlot) {
      if (gearNav.parentNode !== accountSlot) {
        accountSlot.appendChild(gearNav);
      }
    } else if (gearNav.parentNode !== navRight) {
      navRight.appendChild(gearNav);
    }
  }

  // ==================== TRANSITIONS PIXEL ART ENTRE PAGES / JEUX ====================
  let transitionEl = null;
  let transitionNavigating = false;

  function ensureTransitionOverlay() {
    if (transitionEl) return transitionEl;
    transitionEl = document.createElement('div');
    transitionEl.id = 'arcPageTransition';
    transitionEl.className = 'arc-page-transition';
    transitionEl.setAttribute('aria-hidden', 'true');

    const inner = document.createElement('div');
    inner.className = 'arc-trans-box';

    const blocks = document.createElement('div');
    blocks.className = 'arc-trans-pixels';
    for (let i = 0; i < 6; i++) {
      const b = document.createElement('span');
      b.className = 'arc-trans-px';
      b.style.animationDelay = `${i * 40}ms`;
      blocks.appendChild(b);
    }

    const lbl = document.createElement('div');
    lbl.className = 'arc-trans-label';
    lbl.textContent = t('loading');

    inner.append(blocks, lbl);
    transitionEl.appendChild(inner);
    document.body.appendChild(transitionEl);
    return transitionEl;
  }

  function initPageTransitions() {
    if (isDuoChild() || !document.body) return;
    const ov = ensureTransitionOverlay();

    // Courte animation d'entrée pixel art si on vient d'une autre page Arcada
    try {
      if (window.sessionStorage.getItem('arc_nav_trans') === '1') {
        window.sessionStorage.removeItem('arc_nav_trans');
        ov.classList.add('is-active');
        requestAnimationFrame(() => {
          setTimeout(() => {
            ov.classList.remove('is-active');
          }, 110);
        });
      }
    } catch (_) {}

    // Assure la disparition sur retour arrière navigateur (bfcache)
    window.addEventListener('pageshow', () => {
      transitionNavigating = false;
      if (transitionEl) transitionEl.classList.remove('is-active');
    });

    document.addEventListener('click', (e) => {
      if (transitionNavigating || e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!link) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;
      const rawHref = link.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:')) return;

      let dest;
      try {
        dest = new URL(link.href, window.location.href);
      } catch (_) {
        return;
      }
      if (dest.origin !== window.location.origin) return;
      if (dest.pathname === window.location.pathname && dest.search === window.location.search && dest.hash) return;

      e.preventDefault();
      transitionNavigating = true;
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      try { window.sessionStorage.setItem('arc_nav_trans', '1'); } catch (_) {}
      ov.classList.add('is-active');
      setTimeout(() => {
        window.location.href = dest.href;
      }, 175);
    }, false);
  }

  // ==================== INITIALISATION DOM ====================
  function boot() {
    applyScanlines();
    applyFpsCounter();
    injectGearButtons();
    applyLanguage();
    initPageTransitions();
    if (window.ArcadaAudio && typeof window.ArcadaAudio.syncFromSettings === 'function') {
      window.ArcadaAudio.syncFromSettings(current);
    }

    // Garde en permanence l'ordre Paramètres -> Déconnexion (rouge tout à droite) même après re-render du compte
    const observer = new MutationObserver(() => {
      injectGearButtons();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Présence village toujours active
    current.hubVisible = true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.ArcadaSettings = Object.freeze({
    get: () => ({ ...current }),
    update,
    t,
    open: openSettingsModal,
    close: closeSettingsModal,
    onChange(cb) {
      if (typeof cb !== 'function') return () => {};
      listeners.add(cb);
      try { cb({ ...current }); } catch (_) {}
      return () => listeners.delete(cb);
    }
  });
})();
