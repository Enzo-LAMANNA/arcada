(function () {
  const params = new URLSearchParams(window.location.search);
  const duoPlayer = params.get('duo'); // 'p1' | 'p2' | null
  const duoTheme = params.get('theme'); // 'blue' | 'red' | null
  const isDuoChild = Boolean(duoPlayer);

  const normPath = window.location.pathname.replace(/\\/g, '/');
  const slugMatch = normPath.match(/\/games\/([a-z0-9-]+)(?:\/|$)/i);
  const pathParts = normPath.split('/');
  const gameSlug = slugMatch ? slugMatch[1].toLowerCase() : (pathParts.length >= 2 ? pathParts[pathParts.length - 2] : '');

  const backLink = document.querySelector('[data-home-link]');
  const homeUrl = backLink ? backLink.getAttribute('href') : '../../index.html';
  const disableH = document.body && document.body.dataset.disableHShortcut === 'true';
  const allowDuo = !(document.body && document.body.dataset.noDuo === 'true');

  // ==================== MODE INVITÉ & MODE 2J STRICTEMENT NON CLASSÉS ====================
  // Exécuté AVANT le script inline du jeu :
  // - En Mode Invité : aucun score n'est persisté.
  // - En Mode 2 Joueurs (Mode Duo OU mode 2J intégré via #btnMode2P.active) : aucun score n'est enregistré.
  // - Seul le Mode Solo d'un joueur connecté enregistre ses meilleurs scores au classement mondial.
  const rawGetItem = Storage.prototype.getItem;
  const rawSetItem = Storage.prototype.setItem;

  function isSystemStorageKey(k) {
    return typeof k === 'string' && (k.startsWith('sb-') || k.startsWith('supabase.'));
  }

  function isTwoPlayerActive() {
    if (isDuoChild) return true;
    const btn2p = document.getElementById('btnMode2P');
    return Boolean(btn2p && btn2p.classList.contains('active'));
  }

  function getActiveSupabaseUserIdSync() {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
          const val = rawGetItem.call(window.localStorage, k);
          if (!val || !val.includes('access_token')) continue;
          try {
            const parsed = JSON.parse(val);
            if (parsed && parsed.user && parsed.user.id) return String(parsed.user.id);
            if (parsed && parsed.currentSession && parsed.currentSession.user && parsed.currentSession.user.id) {
              return String(parsed.currentSession.user.id);
            }
          } catch (_) {}
          return 'session';
        }
      }
    } catch (_) {}
    return null;
  }

  function namespacedStorageKey(key) {
    if (!activeUserId) return key;
    return `arc_u_${activeUserId}_${key}`;
  }

  const sessionMemoryStore = new Map();
  let activeUserId = getActiveSupabaseUserIdSync();
  let isLoggedInSync = Boolean(activeUserId);
  let confirmedCloudScore = null;
  let pendingCloudScore = null;
  const trackCloudBest = new Map();     // gameId -> meilleur score cloud par carte (ex: rc-racing-desert)
  const pendingByGameId = new Map();    // file d'envoi par carte indépendante
  const sessionByGameId = new Map();    // gameId -> session_id anti-triche côté serveur
  let activeRcTrackName = 'GRAND STADE (EN 8)';

  // ==================== PONT SÉCURISÉ PRIVÉ (INVISIBLE AUX EXTENSIONS / CONSOLE) ====================
  // Empêche un mod menu externe d'appeler directement window.ArcadaAuth.submitScore(...)
  let privateScoreBridge = null;
  const BRIDGE_TOKEN = '__arc_b_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  try {
    Object.defineProperty(window, BRIDGE_TOKEN, {
      configurable: true,
      enumerable: false,
      value: function (bridge) {
        if (!privateScoreBridge && bridge && typeof bridge.submitScore === 'function') {
          privateScoreBridge = bridge;
        }
        try { delete window[BRIDGE_TOKEN]; } catch (_) {}
      }
    });
  } catch (_) {}

  // ==================== ANTI-INJECTION DOM & VALIDATION D'ENTRÉE HUMAINE ====================
  let lastTrustedInputAt = 0;
  let trustedInputCount = 0;
  let lastObservedScore = 0;
  let hasHudObserver = false;
  let domTamperLocked = false;

  // Calibré sur les vraies mécaniques de chaque jeu (avec marge pour les combos/bonus légitimes)
  const MAX_SINGLE_JUMP = {
    'crossy-chicken': 35,
    'snake': 100,
    'flappy-bird': 4,
    'pong': 4,
    'hangman': 4,
    'chess': 5,
    'checkers': 5,
    'platformer': 4,
    'roboulon': 4,
    'piano-tiles': 400,
    'dino-runner': 350,
    'jetpack-joyride': 650,
    'turbo-dash': 600,
    'sudoku': 60000,
    'space-invaders': 2500,
    'asteroids': 3000,
    'breakout': 2500,
    'pacman': 4500,
    'tetris': 20000,
    'dungeon-rpg': 2500,
    'douane-express': 6000,
    'tapper': 15000,
    'paperboy': 15000,
    'qbert': 15000,
    'dig-dug': 15000,
    'burgertime': 15000,
    'joust': 15000,
    'missile-command': 15000,
    'pang': 15000,
    'tempest': 15000,
    'bubble-bobble': 25000,
    'snow-bros': 25000,
    'magma-slam': 25000,
    'astro-vac': 25000,
    '2048': 32768
  };

  function markTrustedInput(ev) {
    if (ev && ev.isTrusted === true) {
      lastTrustedInputAt = Date.now();
      trustedInputCount++;
    }
  }
  window.addEventListener('keydown', markTrustedInput, { capture: true, passive: true });
  window.addEventListener('pointerdown', markTrustedInput, { capture: true, passive: true });
  window.addEventListener('mousedown', markTrustedInput, { capture: true, passive: true });
  window.addEventListener('touchstart', markTrustedInput, { capture: true, passive: true });
  window.addEventListener('click', markTrustedInput, { capture: true, passive: true });

  // Empêche globalement tout défilement/latence navigateur sur les 4 flèches directionnelles dans tous les jeux
  window.addEventListener('keydown', (ev) => {
    if (ev.code !== 'ArrowUp' && ev.code !== 'ArrowDown' && ev.code !== 'ArrowLeft' && ev.code !== 'ArrowRight') return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const modal = document.getElementById('arcAuthModal');
    if (modal && !modal.classList.contains('hidden')) return;
    const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    ev.preventDefault();
  }, { capture: true });

  function hasRecentHumanInput() {
    return trustedInputCount >= 1 && (Date.now() - lastTrustedInputAt) <= 45000;
  }

  const sessionInitPromises = new Map();
  async function ensureServerSession(gid, forceNew = false) {
    if (!gid || UNRANKED_GAMES.has(gid) || !privateScoreBridge || !privateScoreBridge.startGameSession) return null;
    if (forceNew) {
      sessionByGameId.delete(gid);
      sessionInitPromises.delete(gid);
    }
    if (sessionByGameId.has(gid)) return sessionByGameId.get(gid);
    if (sessionInitPromises.has(gid)) return sessionInitPromises.get(gid);
    const p = privateScoreBridge.startGameSession(gid).then((sess) => {
      sessionInitPromises.delete(gid);
      if (sess && sess.session_id) {
        sessionByGameId.set(gid, sess);
        return sess;
      }
      return null;
    }).catch(() => {
      sessionInitPromises.delete(gid);
      return null;
    });
    sessionInitPromises.set(gid, p);
    return p;
  }
  let lastSubmitTimestamp = 0;
  let lastCheckpointTimestamp = 0;
  let lastCheckpointValue = 0;
  let isSubmittingNow = false;
  let liveBestDisplayScore = 0;
  let activeRankGameId = gameSlug;
  let scoreSubmitTimer = null;
  let rankPanelUpdater = null;
  let rankRafPending = false;
  const UNRANKED_GAMES = new Set(['horror-terminal']);

  function updateLiveRankScore(numericVal) {
    if (!Number.isFinite(numericVal) || numericVal <= 0) return;
    let changed = false;
    if (gameSlug === 'rc-racing') {
      if (liveBestDisplayScore <= 0 || numericVal < liveBestDisplayScore) {
        liveBestDisplayScore = numericVal;
        changed = true;
      }
    } else if (numericVal > liveBestDisplayScore) {
      liveBestDisplayScore = numericVal;
      changed = true;
    }
    if (changed && typeof rankPanelUpdater === 'function' && !rankRafPending) {
      rankRafPending = true;
      requestAnimationFrame(() => {
        rankRafPending = false;
        if (typeof rankPanelUpdater === 'function') rankPanelUpdater(liveBestDisplayScore);
      });
    }
  }

  async function flushCloudScoreSubmit() {
    if (domTamperLocked || isSubmittingNow || isTwoPlayerActive() || !gameSlug || UNRANKED_GAMES.has(gameSlug)) return;
    if (!window.ArcadaAuth || !privateScoreBridge) return;

    const hasTrackQueue = gameSlug === 'rc-racing' && pendingByGameId.size > 0;
    if (!hasTrackQueue && (pendingCloudScore === null || !Number.isFinite(pendingCloudScore) || pendingCloudScore <= 0)) return;

    const snap = await window.ArcadaAuth.ready();
    if (!snap || snap.isGuest || !snap.user) return;
    if (isTwoPlayerActive()) return;

    const elapsed = Date.now() - lastSubmitTimestamp;
    if (elapsed < 1250) {
      clearTimeout(scoreSubmitTimer);
      scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 1300 - elapsed);
      return;
    }

    isSubmittingNow = true;
    try {
      lastSubmitTimestamp = Date.now();
      if (gameSlug === 'rc-racing' && pendingByGameId.size > 0) {
        const [targetGid, targetScore] = pendingByGameId.entries().next().value;
        const sess = await ensureServerSession(targetGid);
        const res = await privateScoreBridge.submitScore(targetGid, targetScore, sess, true);
        if (res && res.reason === 'cooldown') {
          clearTimeout(scoreSubmitTimer);
          scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 1350);
          return;
        }
        if (res && (res.reason === 'session_consumed' || res.reason === 'session_expired' || res.reason === 'invalid_session')) {
          sessionByGameId.delete(targetGid);
        }
        if (pendingByGameId.get(targetGid) === targetScore) {
          pendingByGameId.delete(targetGid);
        }
        if (res && (res.saved || (typeof res.best_score === 'number' && res.best_score <= targetScore))) {
          const savedBest = typeof res.best_score === 'number' ? res.best_score : targetScore;
          trackCloudBest.set(targetGid, savedBest);
          if (targetGid === 'rc-racing') confirmedCloudScore = savedBest;
          // Consomme l'ancienne session course et ouvre aussitôt une session fraîche pour la course suivante
          ensureServerSession(targetGid, true);
          if (res.is_new_best) {
            const b = document.getElementById('arcCloudBestText');
            if (b) b.textContent = '★ NOUVEAU RECORD MONDIAL PERSO ENREGISTRÉ SUR CETTE CARTE !';
          }
          if (res.saved && window.ArcadaAchievements) {
            setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 450);
          }
        }
        if (pendingByGameId.size > 0) {
          clearTimeout(scoreSubmitTimer);
          scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 1350);
        }
      } else {
        const targetScore = pendingCloudScore;
        const sess = await ensureServerSession(gameSlug);
        const res = await privateScoreBridge.submitScore(gameSlug, targetScore, sess, false);
        if (res && res.reason === 'cooldown') {
          clearTimeout(scoreSubmitTimer);
          scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 1350);
          return;
        }
        if (res && res.reason === 'too_fast') {
          clearTimeout(scoreSubmitTimer);
          scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 2100);
          return;
        }
        if (res && (res.reason === 'session_consumed' || res.reason === 'session_expired' || res.reason === 'invalid_session' || res.reason === 'signed_session_required' || res.reason === 'invalid_token')) {
          sessionByGameId.delete(gameSlug);
          ensureServerSession(gameSlug, true).then((fresh) => {
            if (fresh && pendingCloudScore !== null) {
              clearTimeout(scoreSubmitTimer);
              scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 1400);
            }
          });
          return;
        }
        if (res && (res.saved || res.checkpoint || (typeof res.best_score === 'number' && res.best_score >= targetScore))) {
          if (typeof res.best_score === 'number') confirmedCloudScore = res.best_score;
          else if (res.saved) confirmedCloudScore = targetScore;
          if (pendingCloudScore === targetScore) pendingCloudScore = null;
          if (res.is_new_best) {
            const b = document.getElementById('arcCloudBestText');
            if (b) b.textContent = '★ NOUVEAU RECORD MONDIAL PERSO ENREGISTRÉ !';
          }
          if (res.saved && window.ArcadaAchievements) {
            setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 450);
          }
        }
      }
    } catch (_) {
    } finally {
      isSubmittingNow = false;
      if (pendingByGameId.size > 0 || (pendingCloudScore !== null && confirmedCloudScore !== null && gameSlug !== 'rc-racing' && pendingCloudScore > confirmedCloudScore)) {
        clearTimeout(scoreSubmitTimer);
        scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 1350);
      }
    }
  }

  function queueCloudScoreSubmit(rawVal, keyHint, fromDomObserver = false) {
    if (domTamperLocked || isTwoPlayerActive() || !gameSlug || UNRANKED_GAMES.has(gameSlug)) return;
    let numeric = Number(rawVal);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    // Empêche l'injection de score via console / mod menu sans vraie action clavier/souris humaine
    if (!hasRecentHumanInput()) return;

    if (gameSlug === 'rc-racing') {
      if (keyHint && !String(keyHint).includes('arcada_rc_best_')) return;
      numeric = Math.round(numeric * 100);
      if (numeric < 1500) return;
      updateLiveRankScore(numeric);
      if (!isLoggedInSync) return;

      const trackMatch = String(keyHint || '').match(/^arcada_rc_best_([a-z0-9]+)_/i);
      const trackGid = trackMatch ? `rc-racing-${trackMatch[1]}` : null;
      if (trackGid) {
        const prevTrackCloud = trackCloudBest.get(trackGid);
        const prevTrackPend = pendingByGameId.get(trackGid);
        if ((prevTrackCloud === undefined || numeric < prevTrackCloud) && (prevTrackPend === undefined || numeric < prevTrackPend)) {
          pendingByGameId.set(trackGid, numeric);
        }
      }
      const prevGlobalCloud = trackCloudBest.get('rc-racing');
      const prevGlobalPend = pendingByGameId.get('rc-racing');
      if ((prevGlobalCloud === undefined || numeric < prevGlobalCloud) && (prevGlobalPend === undefined || numeric < prevGlobalPend)) {
        pendingByGameId.set('rc-racing', numeric);
      }
    } else {
      numeric = Math.round(numeric);
      const maxJump = MAX_SINGLE_JUMP[gameSlug] || 5000;
      if (fromDomObserver) {
        const delta = numeric - lastObservedScore;
        if (delta > maxJump) {
          // Saut de score DOM impossible en une seule étape (ex: 0 -> 3000 via extension/DOM edit)
          domTamperLocked = true;
          pendingCloudScore = null;
          return;
        }
        lastObservedScore = numeric;
      } else if (hasHudObserver && numeric > lastObservedScore + maxJump) {
        // Bloque TOUTE écriture localStorage directe falsifiée ne correspondant pas au score HUD observé
        return;
      }

      updateLiveRankScore(numeric);
      if (!isLoggedInSync) return;
      // Envoie aussi un point de passage toutes les ~6s pour prouver la progression continue côté serveur
      const needCheckpoint = (Date.now() - lastCheckpointTimestamp >= 6000) && (numeric > lastCheckpointValue);
      if (!needCheckpoint && confirmedCloudScore !== null && numeric <= confirmedCloudScore && (pendingCloudScore === null || numeric <= pendingCloudScore)) {
        return;
      }
      if (needCheckpoint) {
        lastCheckpointTimestamp = Date.now();
        lastCheckpointValue = numeric;
        if (pendingCloudScore === null || numeric > pendingCloudScore) {
          pendingCloudScore = numeric;
        }
      } else if (pendingCloudScore === null || numeric > pendingCloudScore) {
        pendingCloudScore = numeric;
      }
    }

    clearTimeout(scoreSubmitTimer);
    scoreSubmitTimer = setTimeout(flushCloudScoreSubmit, 850);
  }

  Storage.prototype.getItem = function (key) {
    if (this === window.localStorage && !isSystemStorageKey(key)) {
      if (!isLoggedInSync || isTwoPlayerActive()) {
        return sessionMemoryStore.has(key) ? sessionMemoryStore.get(key) : null;
      }
      const scoped = rawGetItem.call(this, namespacedStorageKey(key));
      return scoped !== null ? scoped : null;
    }
    return rawGetItem.call(this, key);
  };

  Storage.prototype.setItem = function (key, value) {
    if (this === window.localStorage && !isSystemStorageKey(key)) {
      const strVal = String(value);
      if (!isLoggedInSync || isTwoPlayerActive()) {
        sessionMemoryStore.set(key, strVal);
        if (!isTwoPlayerActive() && /best|record|score/i.test(String(key))) {
          const n = Number(strVal);
          if (Number.isFinite(n) && n > 0) {
            updateLiveRankScore(gameSlug === 'rc-racing' ? Math.round(n * 100) : Math.round(n));
          }
        }
        return;
      }
      rawSetItem.call(this, namespacedStorageKey(key), strVal);
      if (/best|record|score/i.test(String(key))) {
        queueCloudScoreSubmit(strVal, key);
      }
      return;
    }
    return rawSetItem.call(this, key, value);
  };

  // ==================== VERROUILLAGE DIFFICULTÉ MAX (SANS LANCEMENT AUTO) ====================
  // Chaque jeu démarre nativement en difficulté MAX ('hard' / 'impossible') dans son code,
  // et les boutons de difficulté sont simplement masqués/désactivés sans jamais auto-lancer la partie.
  function lockMaxDifficulty() {
    const diffBtns = Array.from(document.querySelectorAll('[data-diff]'));
    diffBtns.forEach((b) => {
      b.disabled = true;
      const grp = b.closest('.ctrl-group');
      if (grp) grp.classList.add('arc-diff-hidden');
      else b.style.display = 'none';
    });
  }

  window.addEventListener('DOMContentLoaded', lockMaxDifficulty);

  // Injecter le logo Borne d'Arcade + rendre "ARCADA" cliquable vers le Tableau de jeu en haut de chaque jeu
  const brandMini = document.querySelector('.brand-mini');
  if (brandMini && !isDuoChild) {
    const arcadeLogoSvg = `
      <svg class="brand-mini-icon" viewBox="0 0 20 22" fill="none" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="3" y="1" width="14" height="20" fill="#13193B"/>
        <rect x="2" y="2" width="1" height="18" fill="#3B82F6"/>
        <rect x="17" y="2" width="1" height="18" fill="#3B82F6"/>
        <rect x="3" y="1" width="14" height="1" fill="#3B82F6"/>
        <rect x="3" y="20" width="14" height="1" fill="#3B82F6"/>
        <rect x="4" y="2" width="12" height="3" fill="#1E295E"/>
        <rect x="6" y="3" width="8" height="1" fill="#FF1B7C"/>
        <rect x="4" y="6" width="12" height="7" fill="#070A1D"/>
        <rect x="5" y="7" width="10" height="5" fill="#0B1330"/>
        <rect x="6" y="8" width="3" height="3" fill="#38BDF8"/>
        <rect x="11" y="9" width="3" height="2" fill="#FACC15"/>
        <rect x="3" y="14" width="14" height="2" fill="#2563EB"/>
        <rect x="5" y="12" width="1" height="3" fill="#FF1B7C"/>
        <rect x="4" y="11" width="3" height="2" fill="#FF1B7C"/>
        <rect x="11" y="14" width="2" height="1" fill="#6EE71B"/>
        <rect x="14" y="14" width="2" height="1" fill="#FACC15"/>
        <rect x="7" y="17" width="6" height="3" fill="#070A1D"/>
        <rect x="9" y="18" width="2" height="1" fill="#FF1B7C"/>
      </svg>`;
    const link = document.createElement('a');
    link.href = homeUrl;
    link.className = 'brand-mini';
    link.title = 'Retour au Tableau de jeu Arcada';
    link.innerHTML = arcadeLogoSvg + '<div>' + brandMini.innerHTML + '</div>';
    brandMini.replaceWith(link);
  }

  // ==================== MODE DUO : COULEURS ALÉATOIRES HARMONIEUSES & ROUTAGE CLAVIER ====================
  if (isDuoChild) {
    const rawCol = params.get('col') || '';
    const duoCol = /^#[0-9a-f]{6}$/i.test(rawCol) ? rawCol : (duoTheme === 'red' ? '#ff1b7c' : '#06b6d4');
    const DUO_ORIGIN = window.location.origin === 'null' ? '*' : window.location.origin;
    document.body.classList.add('duo-child', 'duo-dynamic');
    document.documentElement.style.setProperty('--duo-accent', duoCol);

    let isSynthetic = false;
    const P1_CODES = new Set(['KeyZ', 'KeyW', 'KeyQ', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyL']);
    const P2_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftRight', 'Numpad0', 'KeyM', 'ControlRight']);
    const DUO_RESTART_CODES = new Set(['KeyR', 'Enter', 'NumpadEnter']);

    function interceptForDuo(e) {
      if (isSynthetic) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;

      // Touche directe appartenant à CETTE iframe (sans alias spécial) : 0 ms de latence !
      const isOwnDirectP1 = duoPlayer === 'p1' && P1_CODES.has(e.code) && e.code !== 'KeyE';
      const isOwnDirectP2 = duoPlayer === 'p2' && P2_CODES.has(e.code) && !['ShiftRight', 'Numpad0', 'KeyM', 'ControlRight'].includes(e.code);
      if (isOwnDirectP1 || isOwnDirectP2) {
        return;
      }

      if (P1_CODES.has(e.code) || P2_CODES.has(e.code) || DUO_RESTART_CODES.has(e.code) || (!disableH && (e.key === 'h' || e.key === 'H'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.parent.postMessage({
          type: 'arcada-duo-relay',
          eventType: e.type,
          code: e.code,
          key: e.key,
          repeat: e.repeat
        }, DUO_ORIGIN);
      }
    }

    window.addEventListener('keydown', interceptForDuo, true);
    window.addEventListener('keyup', interceptForDuo, true);

    window.addEventListener('message', (e) => {
      if (DUO_ORIGIN !== '*' && e.origin !== DUO_ORIGIN) return;
      if (!e.data) return;
      if (e.data.type === 'arcada-duo-restart') {
        const restartBtn = document.getElementById('btnRestart');
        if (restartBtn) restartBtn.click();
        return;
      }
      if (e.data.type === 'arcada-duo-key') {
        isSynthetic = true;
        try {
          const ev = new KeyboardEvent(e.data.eventType, {
            code: e.data.code,
            key: e.data.key,
            repeat: Boolean(e.data.repeat),
            bubbles: true,
            cancelable: true
          });
          window.dispatchEvent(ev);
        } finally {
          isSynthetic = false;
        }
      }
    });

    window.addEventListener('load', () => {
      setTimeout(() => {
        const startBtn = document.getElementById('btnStart');
        if (startBtn) startBtn.click();
      }, 150);
    });
    return;
  }

  // ==================== MODE SOLO : BOUTONS DUO, PLEIN ÉCRAN, RANGS & COMPTES ====================
  const controlsBar = document.querySelector('.controls-bar');
  if (allowDuo && controlsBar && gameSlug) {
    const duoLink = document.createElement('a');
    duoLink.href = `../duo.html?game=${encodeURIComponent(gameSlug)}`;
    duoLink.className = 'ctrl-btn btn-duo-mode';
    duoLink.textContent = 'DUO 2J (VS)';
    controlsBar.appendChild(duoLink);
  }

  // ---- VRAI PLEIN ÉCRAN FIABLE + FALLBACK IMMERSIF ----
  let fsCtrlBtn = null;
  let fsStageBtn = null;

  function isNativeFullscreen() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  }

  function isFullscreenActive() {
    return isNativeFullscreen() || document.body.classList.contains('arc-fullscreen');
  }

  const enterIcon = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="1" y="1" width="5" height="2" fill="currentColor"/>
      <rect x="1" y="1" width="2" height="5" fill="currentColor"/>
      <rect x="10" y="1" width="5" height="2" fill="currentColor"/>
      <rect x="13" y="1" width="2" height="5" fill="currentColor"/>
      <rect x="1" y="13" width="5" height="2" fill="currentColor"/>
      <rect x="1" y="10" width="2" height="5" fill="currentColor"/>
      <rect x="10" y="13" width="5" height="2" fill="currentColor"/>
      <rect x="13" y="10" width="2" height="5" fill="currentColor"/>
    </svg>`;

  const exitIcon = `
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="4" y="4" width="2" height="3" fill="currentColor"/>
      <rect x="1" y="5" width="5" height="2" fill="currentColor"/>
      <rect x="10" y="4" width="2" height="3" fill="currentColor"/>
      <rect x="10" y="5" width="5" height="2" fill="currentColor"/>
      <rect x="4" y="9" width="2" height="3" fill="currentColor"/>
      <rect x="1" y="9" width="5" height="2" fill="currentColor"/>
      <rect x="10" y="9" width="2" height="3" fill="currentColor"/>
      <rect x="10" y="9" width="5" height="2" fill="currentColor"/>
    </svg>`;

  function syncFullscreenUI() {
    const active = isFullscreenActive();
    if (fsStageBtn) {
      fsStageBtn.innerHTML = active ? exitIcon : enterIcon;
      fsStageBtn.title = active ? 'Quitter le plein écran (Échap)' : 'Plein écran (F)';
    }
    if (fsCtrlBtn) {
      fsCtrlBtn.textContent = active ? '✕ QUITTER PLEIN ÉCRAN' : '⛶ PLEIN ÉCRAN';
    }
  }

  function enterFullscreen() {
    document.body.classList.add('arc-fullscreen');
    const target = document.documentElement;
    const req =
      target.requestFullscreen ||
      target.webkitRequestFullscreen ||
      target.mozRequestFullScreen ||
      target.msRequestFullscreen;
    if (typeof req === 'function') {
      try {
        const res = req.call(target);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
    syncFullscreenUI();
  }

  function exitFullscreen() {
    document.body.classList.remove('arc-fullscreen');
    if (isNativeFullscreen()) {
      const ex =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.mozCancelFullScreen ||
        document.msExitFullscreen;
      if (typeof ex === 'function') {
        try {
          const res = ex.call(document);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch (_) {}
      }
    }
    syncFullscreenUI();
  }

  function toggleFullscreen(e) {
    if (e) e.stopPropagation();
    if (isFullscreenActive()) exitFullscreen();
    else enterFullscreen();
  }

  document.addEventListener('fullscreenchange', () => {
    if (!isNativeFullscreen()) {
      document.body.classList.remove('arc-fullscreen');
    }
    syncFullscreenUI();
  });
  document.addEventListener('webkitfullscreenchange', () => {
    if (!isNativeFullscreen()) {
      document.body.classList.remove('arc-fullscreen');
    }
    syncFullscreenUI();
  });

  if (controlsBar) {
    fsCtrlBtn = document.createElement('button');
    fsCtrlBtn.type = 'button';
    fsCtrlBtn.className = 'ctrl-btn btn-fs-ctrl';
    fsCtrlBtn.textContent = '⛶ PLEIN ÉCRAN';
    fsCtrlBtn.title = 'Activer le plein écran (F)';
    fsCtrlBtn.addEventListener('click', toggleFullscreen);
    controlsBar.appendChild(fsCtrlBtn);
  }

  const stage = document.querySelector('.game-stage');
  if (stage) {
    fsStageBtn = document.createElement('button');
    fsStageBtn.type = 'button';
    fsStageBtn.className = 'fullscreen-btn';
    fsStageBtn.setAttribute('aria-label', 'Basculer en plein écran');
    fsStageBtn.addEventListener('click', toggleFullscreen);
    stage.appendChild(fsStageBtn);
    syncFullscreenUI();

    // Masquage automatique de la souris en jeu (sans aucun reflow DOM sur chaque frappe clavier)
    let cursorHideTimer = null;
    let cursorHidden = false;
    let lastMouseX = -1;
    let lastMouseY = -1;
    const cachedOverlay = stage.querySelector('.overlay');
    const GAME_KEYS_HIDE_CURSOR = new Set([
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'Space'
    ]);

    function isOverlayOpen() {
      return Boolean(cachedOverlay && !cachedOverlay.classList.contains('hidden'));
    }

    function hideCursorNow() {
      if (cursorHidden || isOverlayOpen()) return;
      cursorHidden = true;
      stage.classList.add('arc-hide-cursor');
      if (isFullscreenActive()) document.body.classList.add('arc-hide-cursor');
    }

    function showCursorAndArmTimer() {
      if (cursorHidden) {
        cursorHidden = false;
        stage.classList.remove('arc-hide-cursor');
        document.body.classList.remove('arc-hide-cursor');
      }
      clearTimeout(cursorHideTimer);
      cursorHideTimer = setTimeout(hideCursorNow, 1500);
    }

    window.addEventListener('mousemove', (ev) => {
      if (lastMouseX >= 0 && Math.abs(ev.clientX - lastMouseX) < 3 && Math.abs(ev.clientY - lastMouseY) < 3) {
        return;
      }
      lastMouseX = ev.clientX;
      lastMouseY = ev.clientY;
      showCursorAndArmTimer();
    }, { passive: true });

    window.addEventListener('mousedown', showCursorAndArmTimer, { passive: true });
    window.addEventListener('keydown', (ev) => {
      if (!cursorHidden && GAME_KEYS_HIDE_CURSOR.has(ev.code) && !isOverlayOpen()) {
        clearTimeout(cursorHideTimer);
        hideCursorNow();
      }
    }, { passive: true });

    const startBtnEl = document.getElementById('btnStart');
    if (startBtnEl) {
      startBtnEl.addEventListener('click', () => {
        clearTimeout(cursorHideTimer);
        cursorHideTimer = setTimeout(hideCursorNow, 650);
      });
    }
    showCursorAndArmTimer();
  }

  // ---- CHARGEMENT COMPTE, NAVBAR UNIFIÉE, BANDEAU SOLO/2J ET OBJECTIFS DE RANG DU JEU ----
  const accCss = document.createElement('link');
  accCss.rel = 'stylesheet';
  accCss.href = '../../css/account.css?v=13';
  document.head.appendChild(accCss);

  // Construire immédiatement la barre de navigation unifiée (zéro clignotement avant chargement auth)
  let topbarStatusSlot = null;
  let topbarAccSlot = null;
  const topbarInner = document.querySelector('.topbar-inner');
  const existingNav = topbarInner && topbarInner.querySelector('.topbar-nav');
  if (topbarInner && existingNav) {
    const navWrap = document.createElement('div');
    navWrap.className = 'nav-right';

    const navBar = document.createElement('nav');
    navBar.className = 'nav-links';
    navBar.setAttribute('aria-label', 'Navigation principale');

    const homeLink = document.createElement('a');
    homeLink.href = homeUrl;
    homeLink.className = 'nav-link active';
    homeLink.textContent = 'TABLEAU DE JEU';

    const lbLink = document.createElement('a');
    lbLink.href = `../../leaderboard.html?game=${encodeURIComponent(gameSlug)}`;
    lbLink.className = 'nav-link';
    lbLink.textContent = 'CLASSEMENT';

    const playersLink = document.createElement('a');
    playersLink.href = '../../leaderboard.html?tab=players';
    playersLink.className = 'nav-link';
    playersLink.textContent = 'JOUEURS';

    const succesLink = document.createElement('a');
    succesLink.href = '../../succes.html';
    succesLink.className = 'nav-link';
    succesLink.textContent = 'SUCCÈS';

    const profileLink = document.createElement('a');
    profileLink.href = '../../profile.html';
    profileLink.className = 'nav-link';
    profileLink.textContent = 'PROFIL';

    navBar.append(homeLink, lbLink, playersLink, succesLink, profileLink);

    topbarStatusSlot = document.createElement('div');
    topbarStatusSlot.className = 'arc-status-group';

    topbarAccSlot = document.createElement('div');
    topbarAccSlot.className = 'nav-account-slot';

    navWrap.append(navBar, topbarStatusSlot, topbarAccSlot);
    existingNav.replaceWith(navWrap);
  }

  // Rappel clair : en Mode Duo, les scores ne sont pas comptabilisés
  if (controlsBar && !UNRANKED_GAMES.has(gameSlug)) {
    const duoNote = document.createElement('p');
    duoNote.className = 'duo-note-strip';
    duoNote.textContent = 'ℹ Les scores sont comptabilisés uniquement en Mode Solo (en Mode Duo / 2 joueurs, les scores ne sont pas enregistrés).';
    controlsBar.insertAdjacentElement('afterend', duoNote);
  }

  function buildGameRanksPanel(targetGameId) {
    const rankId = targetGameId || activeRankGameId || gameSlug;
    if (UNRANKED_GAMES.has(gameSlug) || !window.ArcadaRanks || !stage) return;
    const oldPanel = document.getElementById('arcGameRanksPanel');
    if (oldPanel) oldPanel.remove();

    const cfg = window.ArcadaRanks.GAME_THRESHOLDS[rankId] || window.ArcadaRanks.GAME_THRESHOLDS[gameSlug];
    if (!cfg) return;
    activeRankGameId = rankId;

    const panel = document.createElement('section');
    panel.id = 'arcGameRanksPanel';
    panel.className = 'game-ranks-panel';

    const head = document.createElement('div');
    head.className = 'game-ranks-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'game-ranks-title';
    const titleLabel = document.createElement('span');
    titleLabel.textContent = 'RANGS DU JEU :';
    const currentBadgeSlot = document.createElement('span');
    titleWrap.append(titleLabel, currentBadgeSlot);

    const nextSlot = document.createElement('div');
    nextSlot.className = 'game-ranks-next';
    head.append(titleWrap, nextSlot);

    const track = document.createElement('div');
    track.className = 'rank-progress-track';
    const fill = document.createElement('div');
    fill.className = 'rank-progress-fill';
    track.appendChild(fill);

    const grid = document.createElement('div');
    grid.className = 'rank-targets-grid';

    const tiers = window.ArcadaRanks.TIERS.slice(1); // Bronze .. Arcadien
    const tierPts = window.ArcadaRanks.TIER_POINTS || [100, 200, 350, 500, 700, 900, 1200];
    const cardRefs = tiers.map((t, idx) => {
      const thr = cfg.t[idx];
      const card = document.createElement('div');
      card.className = `rank-target-card tier-${t.id}`;

      const iconEl = document.createElement('span');
      iconEl.className = 'rank-target-icon';
      iconEl.textContent = t.icon;

      const nameEl = document.createElement('span');
      nameEl.className = 'rank-target-name';
      nameEl.style.color = t.color;
      nameEl.textContent = t.name;

      const divEl = document.createElement('span');
      divEl.className = 'rank-target-divider';

      const scEl = document.createElement('span');
      scEl.className = 'rank-target-score';
      scEl.textContent = cfg.asc
        ? `≤ ${window.ArcadaAuth.formatScore(thr, 'cs', 'asc')}`
        : `${Number(thr).toLocaleString('fr-FR')}+`;

      const ptsEl = document.createElement('span');
      ptsEl.className = 'rank-target-pts';
      ptsEl.textContent = `+${Number(tierPts[idx]).toLocaleString('fr-FR')} PTS`;

      const chkEl = document.createElement('span');
      chkEl.className = 'rank-target-check';
      card.append(iconEl, nameEl, divEl, scEl, ptsEl, chkEl);
      grid.appendChild(card);
      return { tier: t, thr, card, chkEl };
    });

    panel.append(head, track, grid);
    stage.insertAdjacentElement('afterend', panel);

    let lastRenderedTierId = null;
    let lastRenderedPct = -1;
    let lastRenderedUnlocked = -1;
    rankPanelUpdater = function (scoreVal) {
      const tier = window.ArcadaRanks.getGameTier(activeRankGameId, scoreVal);

      let unlockedCount = 0;
      let nextTarget = null;
      cardRefs.forEach((ref) => {
        const achieved = scoreVal > 0 && (cfg.asc ? scoreVal <= ref.thr : scoreVal >= ref.thr);
        if (achieved) unlockedCount++;
        else if (!nextTarget) nextTarget = ref;
      });

      let pct = 0;
      if (unlockedCount >= cardRefs.length) {
        pct = 100;
      } else {
        const prevThr = unlockedCount > 0 ? cardRefs[unlockedCount - 1].thr : (cfg.asc ? cfg.t[0] * 1.4 : 0);
        const nxtThr = nextTarget.thr;
        let stepFrac = 0;
        if (scoreVal > 0) {
          stepFrac = cfg.asc
            ? Math.max(0, Math.min(1, (prevThr - scoreVal) / Math.max(1, prevThr - nxtThr)))
            : Math.max(0, Math.min(1, (scoreVal - prevThr) / Math.max(1, nxtThr - prevThr)));
        }
        pct = Math.round(((unlockedCount + stepFrac) / cardRefs.length) * 100);
      }

      if (tier.id === lastRenderedTierId && unlockedCount === lastRenderedUnlocked && pct === lastRenderedPct) {
        return;
      }

      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      lastRenderedPct = pct;

      if (tier.id !== lastRenderedTierId || unlockedCount !== lastRenderedUnlocked) {
        lastRenderedTierId = tier.id;
        lastRenderedUnlocked = unlockedCount;
        currentBadgeSlot.innerHTML = '';
        currentBadgeSlot.appendChild(window.ArcadaRanks.createBadgeEl(tier));

        cardRefs.forEach((ref) => {
          const achieved = scoreVal > 0 && (cfg.asc ? scoreVal <= ref.thr : scoreVal >= ref.thr);
          ref.card.classList.toggle('unlocked', achieved);
          ref.card.classList.toggle('current', tier.id === ref.tier.id);
          ref.chkEl.textContent = achieved ? '✓ ATTEINT' : '';
        });

        nextSlot.innerHTML = '';
        if (unlockedCount >= cardRefs.length) {
          const doneTxt = document.createElement('span');
          doneTxt.style.color = '#facc15';
          doneTxt.textContent = '👑 RANG MAXIMUM ARCADIEN ATTEINT !';
          nextSlot.appendChild(doneTxt);
        } else {
          const nxtThr = nextTarget.thr;
          const lbl = document.createElement('span');
          lbl.textContent = 'PROCHAIN :';
          const val = document.createElement('span');
          val.style.color = '#facc15';
          val.textContent = cfg.asc
            ? `≤ ${window.ArcadaAuth.formatScore(nxtThr, 'cs', 'asc')}`
            : `${Number(nxtThr).toLocaleString('fr-FR')}`;
          nextSlot.append(lbl, window.ArcadaRanks.createBadgeEl(nextTarget.tier), val);
        }
      }
    };

    rankPanelUpdater(liveBestDisplayScore);
  }

  const authScript = document.createElement('script');
  authScript.src = `../../js/arcada-auth.js?v=19&bt=${encodeURIComponent(BRIDGE_TOKEN)}`;
  authScript.onload = () => {
    if (!window.ArcadaAuth) return;

    if (topbarStatusSlot && window.ArcadaAuth.renderStatusPills) {
      window.ArcadaAuth.renderStatusPills(topbarStatusSlot, { rootPrefix: '../../' });
    }
    if (topbarAccSlot) {
      window.ArcadaAuth.renderNavbarAccount(topbarAccSlot, { rootPrefix: '../../' });
    }

    const gameHeader = document.querySelector('.game-header');
    let banner = null;
    if (gameHeader && !UNRANKED_GAMES.has(gameSlug)) {
      banner = document.createElement('div');
      banner.className = 'guest-game-banner';
      gameHeader.insertAdjacentElement('afterend', banner);
    }

    function updateBanner(snap) {
      const nextUid = snap && snap.user ? String(snap.user.id) : null;
      if (nextUid !== activeUserId) {
        activeUserId = nextUid;
        confirmedCloudScore = null;
        pendingCloudScore = null;
        trackCloudBest.clear();
        pendingByGameId.clear();
        sessionByGameId.clear();
      }
      isLoggedInSync = Boolean(nextUid);
      if (!banner) return;
      banner.innerHTML = '';

      if (isTwoPlayerActive()) {
        banner.classList.remove('connected');
        const txt = document.createElement('span');
        txt.textContent = 'MODE 2 JOUEURS — Partie fun non classée : les scores ne sont enregistrés qu\'en Mode Solo.';
        banner.appendChild(txt);
        return;
      }

      if (snap.user && snap.profile) {
        banner.classList.add('connected');
        const targetGid = gameSlug === 'rc-racing' ? (activeRankGameId || 'rc-racing-stade8') : gameSlug;
        ensureServerSession(targetGid);
        if (gameSlug === 'rc-racing') ensureServerSession('rc-racing');
        const txt = document.createElement('span');
        txt.id = 'arcCloudBestText';
        txt.textContent = `MODE SOLO CLASSÉ (${snap.profile.username}) — Tes meilleurs scores sont sauvegardés.`;
        const lbBtn = document.createElement('a');
        lbBtn.href = `../../leaderboard.html?game=${encodeURIComponent(targetGid)}`;
        lbBtn.className = 'arc-btn';
        lbBtn.textContent = 'VOIR LE TOP';
        banner.append(txt, lbBtn);

        const fetches = gameSlug === 'rc-racing'
          ? Promise.all([window.ArcadaAuth.getMyBestScore(targetGid), window.ArcadaAuth.getMyBestScore('rc-racing')])
          : window.ArcadaAuth.getMyBestScore(gameSlug).then((v) => [v, v]);

        fetches.then(([trackBest, globalBest]) => {
          if (globalBest !== null) {
            confirmedCloudScore = globalBest;
            trackCloudBest.set('rc-racing', globalBest);
          }
          if (trackBest !== null) {
            trackCloudBest.set(targetGid, trackBest);
            updateLiveRankScore(trackBest);
            const unit = gameSlug === 'rc-racing' ? 'cs' : 'pts';
            const sort = gameSlug === 'rc-racing' ? 'asc' : 'desc';
            const labelScope = gameSlug === 'rc-racing' ? `CARTE (${activeRcTrackName})` : 'RECORD MONDIAL PERSO';
            txt.textContent = `${labelScope} — ${snap.profile.username} : ${window.ArcadaAuth.formatScore(trackBest, unit, sort)}`;
          } else if (gameSlug === 'rc-racing') {
            txt.textContent = `CARTE (${activeRcTrackName}) — Aucun chrono mondial enregistré sur ce circuit.`;
          }
          if (pendingCloudScore !== null || pendingByGameId.size > 0) flushCloudScoreSubmit();
        });
      } else {
        banner.classList.remove('connected');
        const txt = document.createElement('span');
        txt.textContent = 'MODE INVITÉ — Tu peux jouer librement, mais tes scores ne sont pas sauvegardés.';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'arc-btn arc-btn-primary';
        btn.textContent = 'SE CONNECTER';
        btn.addEventListener('click', () => window.ArcadaAuth.openAuthModal('login'));
        banner.append(txt, btn);
      }
    }

    window.ArcadaAuth.onChange(updateBanner);
    window.ArcadaAuth.ready().then((snap) => {
      buildGameRanksPanel(gameSlug === 'rc-racing' ? 'rc-racing-stade8' : gameSlug);
      updateBanner(snap);
      if (pendingCloudScore !== null || pendingByGameId.size > 0) flushCloudScoreSubmit();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && (pendingCloudScore !== null || pendingByGameId.size > 0)) {
        flushCloudScoreSubmit();
      }
    });
    window.addEventListener('pagehide', () => {
      if (pendingCloudScore !== null || pendingByGameId.size > 0) flushCloudScoreSubmit();
    });

    if (gameSlug === 'rc-racing') {
      const RC_TRACK_LABELS = {
        stade8: 'GRAND STADE (EN 8)',
        desert: 'DÉSERT CANYON',
        neoncity: 'NÉON CITY',
        forest: 'FORÊT RALLYE',
        clover: 'ARÈNE TRÈFLE',
        rainbow: 'ROUTE ARC-EN-CIEL'
      };
      window.addEventListener('arcada-rc-track-change', (ev) => {
        const d = ev.detail || {};
        if (!d.trackId) return;
        activeRcTrackName = RC_TRACK_LABELS[d.trackId] || d.trackId.toUpperCase();
        liveBestDisplayScore = Number(d.bestCs || 0);
        buildGameRanksPanel(`rc-racing-${d.trackId}`);
        if (d.training && banner) {
          banner.classList.remove('connected');
          banner.innerHTML = '';
          const txt = document.createElement('span');
          txt.textContent = 'MODE ENTRAÎNEMENT (∞) — Compte les tours à l\'infini sans comptabiliser dans le score/classement mondial.';
          banner.appendChild(txt);
        } else {
          updateBanner(window.ArcadaAuth.getState());
        }
      });
    }

    // Surveiller le basculement vers le mode 2J natif (#btnMode2P)
    const btn2p = document.getElementById('btnMode2P');
    if (btn2p) {
      new MutationObserver(() => updateBanner(window.ArcadaAuth.getState()))
        .observe(btn2p, { attributes: true, attributeFilter: ['class'] });
    }

    // Observateur universel des éléments HUD de score actif (sans observer #bestEl pour éviter les faux records)
    if (!UNRANKED_GAMES.has(gameSlug) && gameSlug !== 'rc-racing') {
      const watchedIds =
        gameSlug === 'hangman' ? ['streakEl'] :
        gameSlug === 'platformer' ? ['levelEl'] :
        gameSlug === 'pong' ? ['scoreP1'] :
        ['scoreEl'];

      let obsDebounce = null;
      let rotateSessionPending = false;
      function rotateRoundSessionSafely() {
        if (!isLoggedInSync || rotateSessionPending) return;
        rotateSessionPending = true;
        const doRotate = () => {
          rotateSessionPending = false;
          ensureServerSession(gameSlug, true);
        };
        if (pendingCloudScore !== null && !domTamperLocked) {
          clearTimeout(scoreSubmitTimer);
          Promise.resolve(flushCloudScoreSubmit()).finally(doRotate);
        } else {
          doRotate();
        }
      }

      const readAndSubmit = () => {
        if (isTwoPlayerActive() || domTamperLocked) return;
        for (const id of watchedIds) {
          const el = document.getElementById(id);
          if (!el) continue;
          const raw = String(el.textContent || '').replace(/[^0-9]/g, '');
          const val = parseInt(raw, 10);
          if (!Number.isFinite(val)) continue;
          const isResetToStart = (val === 0 && lastObservedScore > 0) ||
            (gameSlug === 'platformer' && val === 1 && lastObservedScore > 1);
          if (isResetToStart) {
            // Nouvelle partie démarrée : envoie d'abord l'éventuel score final en attente puis ouvre une session fraîche
            lastObservedScore = val === 1 ? 1 : 0;
            lastCheckpointValue = 0;
            lastCheckpointTimestamp = 0;
            rotateRoundSessionSafely();
            continue;
          }
          if (val === 0) continue;
          if (val > 0) {
            queueCloudScoreSubmit(val, id, true);
          }
        }
      };

      const scheduleRead = () => {
        if (obsDebounce) return;
        obsDebounce = setTimeout(() => {
          obsDebounce = null;
          readAndSubmit();
        }, 80);
      };

      watchedIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
          hasHudObserver = true;
          new MutationObserver(scheduleRead).observe(el, { childList: true, characterData: true, subtree: true });
        }
      });

      const restartEl = document.getElementById('btnRestart');
      if (restartEl) {
        restartEl.addEventListener('click', () => {
          if (lastObservedScore > 0 && !domTamperLocked) {
            lastObservedScore = 0;
            lastCheckpointValue = 0;
            lastCheckpointTimestamp = 0;
            rotateRoundSessionSafely();
          }
        });
      }
    }
  };
  document.head.appendChild(authScript);

  // Raccourcis globaux en mode solo : H = retour, F = plein écran, Échap = quitter plein écran, Entrée = rejouer
  window.addEventListener('keydown', (e) => {
    const modal = document.getElementById('arcAuthModal');
    if (modal && !modal.classList.contains('hidden')) return;

    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    if (e.key === 'Escape' && isFullscreenActive()) {
      exitFullscreen();
      return;
    }

    if (!disableH && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      toggleFullscreen();
      return;
    }

    if (!disableH && (e.key === 'h' || e.key === 'H')) {
      window.location.href = homeUrl;
      return;
    }

    if (disableH && e.key === 'Escape' && !isFullscreenActive()) {
      window.location.href = homeUrl;
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      const restartBtn = document.getElementById('btnRestart');
      if (restartBtn) {
        restartBtn.click();
      }
    }
  });

  // Empêcher un bouton cliqué de capturer Espace / Entrée (zéro perte de touche après LANCER / REJOUER)
  document.addEventListener('click', (e) => {
    if (e.target && e.target.tagName === 'BUTTON') {
      e.target.blur();
    }
  });
  document.addEventListener('mouseup', (e) => {
    if (e.target && e.target.tagName === 'BUTTON') {
      e.target.blur();
    }
  }, { passive: true });
})();
