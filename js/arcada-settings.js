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
      sectionSocial: 'VILLAGE & CONFIDENTIALITÉ',
      hubVisibleLabel: 'VISIBLE DANS LE VILLAGE',
      hubHint: 'Affiche ton personnage aux autres joueurs dans le village Arcada.',
      villageRainLabel: 'PLUIE NOCTURNE (VILLAGE)',
      villageRainHint: 'Active ou coupe la météo pluie nocturne pixel art dans Arcada.',
      villageAmbienceLabel: 'AMBIANCE NUIT (VILLAGE)',
      villageAmbienceHint: 'Grillons, léger vent dans les feuilles et chouette lointaine.',
      on: 'ACTIF',
      off: 'INACTIF',
      enterFs: 'ACTIVER',
      exitFs: 'QUITTER',
      resetBtn: 'RÉINITIALISER',
      closeBtn: 'FERMER',
      loading: 'CHARGEMENT...',
      pcOptimal: 'Expérience optimale recommandée sur PC (clavier / manette).',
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
      sectionSocial: 'VILLAGE & PRIVACY',
      hubVisibleLabel: 'VISIBLE IN VILLAGE',
      hubHint: 'Show your character to other players in Arcada Village.',
      villageRainLabel: 'NIGHT RAIN (VILLAGE)',
      villageRainHint: 'Toggle pixel-art night rain weather in Arcada Village.',
      villageAmbienceLabel: 'NIGHT AMBIENCE (VILLAGE)',
      villageAmbienceHint: 'Crickets, gentle breeze and distant owl in the village.',
      on: 'ON',
      off: 'OFF',
      enterFs: 'ENTER',
      exitFs: 'EXIT',
      resetBtn: 'RESET',
      closeBtn: 'CLOSE',
      loading: 'LOADING...',
      pcOptimal: 'Best experience recommended on PC (keyboard / gamepad).',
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
        hubVisible: parsed.hubVisible !== false,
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
  function applyLanguage() {
    if (document.documentElement) {
      document.documentElement.lang = current.lang;
    }
    const mapHrefToKey = [
      { test: /index\.html$|\/$/, key: 'navLocal' },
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
      btn.title = t('settingsBtnTitle');
      btn.setAttribute('aria-label', t('settingsBtnTitle'));
    });
    const pcNote = document.getElementById('arcPcOptimalNote');
    if (pcNote) {
      const txt = pcNote.querySelector('.arc-pc-note-text');
      if (txt) txt.textContent = t('pcOptimal');
    }
    const transLbl = document.querySelector('#arcPageTransition .arc-trans-label');
    if (transLbl) transLbl.textContent = t('loading');
    if (modalBackdrop && !modalBackdrop.classList.contains('hidden')) {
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
  function notifyAll(syncHubCloud = false) {
    saveSettings();
    applyScanlines();
    applyFpsCounter();
    applyLanguage();
    if (window.ArcadaAudio && typeof window.ArcadaAudio.syncFromSettings === 'function') {
      window.ArcadaAudio.syncFromSettings(current);
    }
    const snap = { ...current };
    listeners.forEach((cb) => {
      try { cb(snap); } catch (_) {}
    });
    window.dispatchEvent(new CustomEvent('arcada-settings-change', { detail: snap }));

    if (syncHubCloud && window.ArcadaAuth && typeof window.ArcadaAuth.updateHubVisibility === 'function') {
      window.ArcadaAuth.updateHubVisibility(Boolean(current.hubVisible)).catch(() => {});
    }
  }

  function update(patch, options = {}) {
    if (!patch || typeof patch !== 'object') return { ...current };
    const hubChanged = Object.prototype.hasOwnProperty.call(patch, 'hubVisible') && Boolean(patch.hubVisible) !== current.hubVisible;
    current = { ...current, ...patch };
    notifyAll(Boolean(options.syncCloud || hubChanged));
    return { ...current };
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
    const row = document.createElement('div');
    row.className = 'arc-set-row arc-set-row-slider';

    const left = document.createElement('div');
    left.className = 'arc-set-label';
    left.appendChild(makeIcon(muted ? 'volume-mute' : iconName, 15));
    const sp = document.createElement('span');
    sp.textContent = label;
    left.appendChild(sp);

    const right = document.createElement('div');
    right.className = 'arc-set-slider-wrap';

    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '5';
    range.value = String(value);
    range.className = 'arc-set-range';
    range.disabled = current.globalMuted;

    const pct = document.createElement('span');
    pct.className = 'arc-set-pct';
    pct.textContent = muted || current.globalMuted ? '0%' : `${value}%`;

    range.addEventListener('input', () => {
      const v = Math.max(0, Math.min(100, Number(range.value) || 0));
      pct.textContent = `${v}%`;
      onRange(v);
    });

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'arc-set-mute-btn' + (muted ? ' is-muted' : '');
    muteBtn.title = muted ? 'Activer' : 'Couper';
    muteBtn.appendChild(makeIcon(muted ? 'volume-mute' : 'volume-on', 14));
    muteBtn.addEventListener('click', () => {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      onMute();
    });

    right.append(range, pct, muteBtn);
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

    // 4. VILLAGE & CONFIDENTIALITÉ
    modalBody.appendChild(makeSectionTitle(t('sectionSocial')));
    modalBody.appendChild(makeSwitchRow(
      current.hubVisible ? 'eye-on' : 'eye-off',
      t('hubVisibleLabel'),
      makeToggleBtn(current.hubVisible, t('on'), t('off'), () => {
        update({ hubVisible: !current.hubVisible }, { syncCloud: true });
        renderModalContent();
      }),
      t('hubHint')
    ));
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

    // Footer actions
    const foot = document.createElement('div');
    foot.className = 'arc-settings-foot';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'arc-set-btn-secondary';
    resetBtn.textContent = t('resetBtn');
    resetBtn.addEventListener('click', () => {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      update({ ...DEFAULTS }, { syncCloud: true });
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

  // ==================== INJECTION BOUTONS ENGRENAGE (NAVBAR + HUD EN JEU) ====================
  function createGearButton(extraClass = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = ('arc-settings-gear-btn ' + extraClass).trim();
    btn.title = t('settingsBtnTitle');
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

    // 1. Navbar (toutes les pages + jeux)
    const navRight = document.querySelector('.navbar .nav-right, .topbar .nav-right');
    if (navRight && !navRight.querySelector('.arc-settings-gear-nav')) {
      const gearNav = createGearButton('arc-settings-gear-nav');
      navRight.appendChild(gearNav);
    }

    // 2. HUD en jeu (.controls-bar ET bouton discret dans .game-stage pour le plein écran / HUD)
    const controlsBar = document.querySelector('.controls-bar');
    if (controlsBar && !controlsBar.querySelector('.arc-settings-gear-ctrl')) {
      const gearCtrl = createGearButton('ctrl-btn arc-settings-gear-ctrl');
      controlsBar.appendChild(gearCtrl);
    }

    const hudBar = document.querySelector('.hud-bar');
    if (hudBar && !hudBar.querySelector('.arc-settings-gear-hud')) {
      const gearHud = createGearButton('arc-settings-gear-hud');
      hudBar.appendChild(gearHud);
    }

    // 3. Mention discrète "Expérience optimale sur PC" (visible sur tablette/smartphone)
    if (!document.getElementById('arcPcOptimalNote')) {
      const note = document.createElement('div');
      note.id = 'arcPcOptimalNote';
      note.className = 'arc-pc-optimal-note';
      note.appendChild(makeIcon('pc-monitor', 13));
      const sp = document.createElement('span');
      sp.className = 'arc-pc-note-text';
      sp.textContent = t('pcOptimal');
      note.appendChild(sp);
      const anchor = document.querySelector('.game-wrapper') || document.querySelector('main') || document.body;
      if (anchor === document.body) document.body.appendChild(note);
      else anchor.appendChild(note);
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

    // Re-vérifie l'injection si la navbar jeu est construite dynamiquement par common.js
    const observer = new MutationObserver(() => {
      const navRight = document.querySelector('.navbar .nav-right, .topbar .nav-right');
      if (navRight && !navRight.querySelector('.arc-settings-gear-nav')) {
        injectGearButtons();
        applyLanguage();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 6000);

    // Synchro initiale de hub_visible depuis le profil Supabase si connecté
    if (window.ArcadaAuth && typeof window.ArcadaAuth.ready === 'function') {
      window.ArcadaAuth.ready().then((snap) => {
        if (snap && snap.profile && typeof snap.profile.hub_visible === 'boolean') {
          if (snap.profile.hub_visible !== current.hubVisible) {
            current.hubVisible = snap.profile.hub_visible;
            saveSettings();
          }
        }
      }).catch(() => {});
    }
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
