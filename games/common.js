(function () {
  const params = new URLSearchParams(window.location.search);
  const duoPlayer = params.get('duo'); // 'p1' | 'p2' | null
  const duoTheme = params.get('theme'); // 'blue' | 'red' | null
  const isDuoChild = Boolean(duoPlayer);

  const normPath = window.location.pathname.replace(/\\/g, '/');
  const slugMatch = normPath.match(/\/games\/([a-z0-9-]+)(?:\/|$)/i);
  const pathParts = normPath.split('/');
  const gameSlug = slugMatch ? slugMatch[1].toLowerCase() : (pathParts.length >= 2 ? pathParts[pathParts.length - 2] : '');

  const isOnlineRc = gameSlug === 'rc-racing' && params.has('salon');
  const isOnlineMatch = Boolean(params.get('match'));
  const onlineLobbyCode = String(params.get('lobby') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const backLink = document.querySelector('[data-home-link]');
  const homeUrl = (isOnlineMatch && onlineLobbyCode)
    ? `../../village.html?lobby=${encodeURIComponent(onlineLobbyCode)}&return=1`
    : (backLink ? backLink.getAttribute('href') : '../../index.html');
  const disableH = document.body && document.body.dataset.disableHShortcut === 'true';
  const allowDuo = false; // Recalculé ci-dessous uniquement pour les jeux 1v1 prévus pour le mode 2J

  // ==================== MODE INVITÉ & MODE 2J STRICTEMENT NON CLASSÉS ====================
  // Exécuté AVANT le script inline du jeu :
  // - En Mode Invité : aucun score n'est persisté.
  // - En Mode 2 Joueurs (Mode Duo OU mode 2J intégré via #btnMode2P.active) : aucun score n'est enregistré.
  // - Seul le Mode Solo d'un joueur connecté enregistre ses meilleurs scores au classement mondial.
  const rawGetItem = Storage.prototype.getItem;
  const rawSetItem = Storage.prototype.setItem;

  function isSystemStorageKey(k) {
    return typeof k === 'string' && (k.startsWith('sb-') || k.startsWith('supabase.') || k === 'arcada_void_found' || k === 'arcada_settings_v1');
  }

  function isTwoPlayerActive() {
    if (isDuoChild || isOnlineRc || isOnlineMatch) return true;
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
  const trackCloudBest = new Map();     // gameId -> meilleur score cloud par carte/difficulté (ex: rc-racing-desert, chess-hard)
  const pendingByGameId = new Map();    // file d'envoi par carte/difficulté indépendante
  const pendingFinalByGameId = new Set(); // gameId en attente d'envoi final (fin de partie)
  const sessionByGameId = new Map();    // gameId -> session_id anti-triche côté serveur
  const sessionRetryCounts = new Map(); // anti-boucle infinie si le RPC rejette un jeu
  let pendingFinalFlag = false;
  let endSaveToastShownThisRun = false;
  let lastSubmittedFinalSig = '';
  let lastRewardMsgThisRun = '';
  let runStartedAtMs = Date.now();
  let runHasActivePlay = false;
  let oneVOneMatchAwardedThisRun = false;
  let oneVOneWinsCount = 0;
  let onDiffChangeUiHook = null;
  let onRcTrackChangeUiHook = null;
  let activeRcTrackName = 'GRAND STADE (EN 8)';
  const DIFF_RANKED_GAMES = new Set(['chess', 'checkers', 'sudoku', 'pong', 'air-hockey', 'brick-duel']);
  const ONE_V_ONE_GAMES = new Set(['chess', 'checkers', 'pong', 'air-hockey', 'brick-duel']);
  const VALID_DIFF_KEYS = new Set(['easy', 'medium', 'hard']);
  const VALID_RC_TRACKS = new Set(['stade8', 'desert', 'neoncity', 'forest', 'clover', 'rainbow']);
  const DIFF_LABELS = { easy: 'FACILE', medium: 'MOYEN', hard: 'DIFFICILE' };
  const initDiffParam = String(params.get('diff') || '').toLowerCase();
  let activeDiffKey = VALID_DIFF_KEYS.has(initDiffParam) ? initDiffParam : 'medium';

  function markNewRunStarted() {
    runStartedAtMs = Date.now();
    runHasActivePlay = true;
    oneVOneMatchAwardedThisRun = false;
    lastRewardMsgThisRun = '';
  }

  function getCurrentRunDurationSec() {
    return Math.max(0, Math.floor((Date.now() - runStartedAtMs) / 1000));
  }

  function formatSoloGlobalRewardText(res, targetGid = null) {
    if (!res) return '';
    const runPts = res.global_awarded ? Math.max(0, Math.round(Number(res.global_pts_added || 0))) : 0;
    let recPts = Math.max(0, Math.round(Number(res.record_pts_added || 0)));
    const gid = targetGid || getEffectiveRankGameId();
    if (recPts === 0 && res.is_new_best && typeof res.best_score === 'number' && window.ArcadaRanks && typeof window.ArcadaRanks.getRecordCapital === 'function') {
      const prevCap = window.ArcadaRanks.getRecordCapital(gid, runBaselineBest);
      const nextCap = window.ArcadaRanks.getRecordCapital(gid, res.best_score);
      if (nextCap > prevCap) recPts = nextCap - prevCap;
    }
    const tierName = String(res.record_tier_name || res.global_tier_name || '').toUpperCase() || (() => {
      if (window.ArcadaRanks && typeof window.ArcadaRanks.getGameTier === 'function' && typeof res.best_score === 'number') {
        const t = window.ArcadaRanks.getGameTier(gid, res.best_score);
        if (t && t.name) return String(t.name).toUpperCase();
      }
      return 'BRONZE';
    })();
    if (recPts > 0 && runPts > 0) {
      return `NOUVEAU RECORD ${tierName} ! +${recPts.toLocaleString('fr-FR')} PTS RECORD + ${runPts.toLocaleString('fr-FR')} PTS PARTIE`;
    }
    if (recPts > 0) {
      return `NOUVEAU RECORD ${tierName} ! +${recPts.toLocaleString('fr-FR')} PTS RECORD`;
    }
    if (runPts > 0) {
      const runTier = String(res.global_tier_name || tierName || 'BRONZE').toUpperCase();
      return `PALIER ${runTier} -> +${runPts.toLocaleString('fr-FR')} PTS AU MONDIAL`;
    }
    return '';
  }

  function format1v1GlobalRewardText(res) {
    if (window.ArcadaAuth && typeof window.ArcadaAuth.format1v1RewardMessage === 'function') {
      return window.ArcadaAuth.format1v1RewardMessage(res);
    }
    if (!res || !res.ok) return '';
    const outcome = String(res.outcome || 'loss').toLowerCase();
    if (outcome === 'loss') return 'DEFAITE : 0 PT AU MONDIAL';
    const runPts = Math.max(0, Math.round(Number(res.points_added || 0)));
    const recPts = Math.max(0, Math.round(Number(res.record_pts_added || 0)));
    if (recPts > 0) {
      const newTier = String(res.new_tier_name || res.tier_name || 'BRONZE').toUpperCase();
      if (runPts > 0) {
        return `NOUVEAU RECORD ${newTier} ! +${recPts.toLocaleString('fr-FR')} PTS RECORD + ${runPts.toLocaleString('fr-FR')} PTS PARTIE`;
      }
      return `NOUVEAU RECORD ${newTier} ! +${recPts.toLocaleString('fr-FR')} PTS RECORD`;
    }
    if (runPts <= 0) return '';
    const head = outcome === 'win' ? 'VICTOIRE !' : 'EGALITE !';
    const basePts = Number(res.base_pts || (outcome === 'win' ? 200 : 100));
    const mult = Number(res.multiplier || 0.5);
    const multTxt = Number.isInteger(mult) ? `${mult}.0` : String(mult);
    const tierName = String(res.tier_name || 'BRONZE').toUpperCase();
    return `${head} ${basePts} x ${multTxt} (RANG ${tierName}) = +${runPts.toLocaleString('fr-FR')} PTS AU MONDIAL`;
  }

  function getEffectiveRankGameId() {
    if (gameSlug === 'rc-racing') {
      return (activeRankGameId && activeRankGameId.startsWith('rc-racing-')) ? activeRankGameId : 'rc-racing-stade8';
    }
    if (DIFF_RANKED_GAMES.has(gameSlug)) {
      return `${gameSlug}-${activeDiffKey}`;
    }
    return gameSlug;
  }

  function resolveIncomingDiffOrGameId(detail) {
    if (!detail || typeof detail !== 'object') return getEffectiveRankGameId();
    if (DIFF_RANKED_GAMES.has(gameSlug)) {
      let nextDiff = String(detail.diff || '').toLowerCase();
      if (!VALID_DIFF_KEYS.has(nextDiff) && typeof detail.gameId === 'string' && detail.gameId.startsWith(`${gameSlug}-`)) {
        nextDiff = detail.gameId.slice(gameSlug.length + 1).toLowerCase();
      }
      if (VALID_DIFF_KEYS.has(nextDiff)) {
        activeDiffKey = nextDiff;
        activeRankGameId = `${gameSlug}-${nextDiff}`;
      }
      return `${gameSlug}-${activeDiffKey}`;
    }
    return getEffectiveRankGameId();
  }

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

  // ==================== ANTI-INJECTION DOM, ANTI-BOT & TÉLÉMÉTRIE HUMAINE ====================
  let lastTrustedInputAt = 0;
  let trustedInputCount = 0;
  let lastObservedScore = 0;
  let hasHudObserver = false;
  let domTamperLocked = false;
  let botSilentInvalidated = false;
  let blockedSyntheticCount = 0;
  let duoRelayInProgress = false;

  // Ensemble privé non forgeable pour les événements issus de nos manettes vérifiées (Gamepad API / Tactile isTrusted)
  const verifiedControllerEvents = new WeakSet();
  try {
    Object.defineProperty(window, '__arcVerifyInput', {
      configurable: false,
      enumerable: false,
      writable: false,
      value: (ev) => Boolean(ev && verifiedControllerEvents.has(ev))
    });
  } catch (_) {}

  // Télémétrie humaine par partie (durée d'appui keyup - keydown & régularité des intervalles)
  const keyDownTimes = new Map();
  let holdDurationsMs = [];
  let pressIntervalsMs = [];
  let lastPressPerfMs = 0;
  let zeroHoldCount = 0;
  let runHumanPressCount = 0;

  function resetRunTelemetry() {
    keyDownTimes.clear();
    holdDurationsMs = [];
    pressIntervalsMs = [];
    lastPressPerfMs = 0;
    zeroHoldCount = 0;
    runHumanPressCount = 0;
    blockedSyntheticCount = 0;
    botSilentInvalidated = false;
  }

  function recordHumanPressDown(keyId) {
    const now = performance.now();
    lastTrustedInputAt = Date.now();
    trustedInputCount++;
    runHumanPressCount++;
    if (lastPressPerfMs > 0) {
      const gap = now - lastPressPerfMs;
      if (gap >= 0 && gap <= 8000) {
        pressIntervalsMs.push(gap);
        if (pressIntervalsMs.length > 48) pressIntervalsMs.shift();
      }
    }
    lastPressPerfMs = now;
    if (!keyDownTimes.has(keyId)) {
      keyDownTimes.set(keyId, now);
    }
  }

  function recordHumanPressUp(keyId) {
    const now = performance.now();
    lastTrustedInputAt = Date.now();
    const startTs = keyDownTimes.get(keyId);
    if (startTs !== undefined) {
      keyDownTimes.delete(keyId);
      const hold = Math.max(0, now - startTs);
      if (hold <= 3.5) {
        zeroHoldCount++;
      }
      if (hold <= 15000) {
        holdDurationsMs.push(hold);
        if (holdDurationsMs.length > 48) holdDurationsMs.shift();
      }
    }
  }

  function computeStdDev(arr) {
    if (!arr || arr.length < 2) return null;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    const mean = sum / arr.length;
    let sq = 0;
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - mean;
      sq += d * d;
    }
    return Math.sqrt(sq / arr.length);
  }

  function getTelemetrySnapshot() {
    const holdsLen = holdDurationsMs.length;
    let avgHold = null;
    let minHold = null;
    if (holdsLen > 0) {
      let s = 0;
      minHold = holdDurationsMs[0];
      for (let i = 0; i < holdsLen; i++) {
        s += holdDurationsMs[i];
        if (holdDurationsMs[i] < minHold) minHold = holdDurationsMs[i];
      }
      avgHold = Math.round((s / holdsLen) * 10) / 10;
      minHold = Math.round(minHold * 10) / 10;
    }
    const intervalStd = computeStdDev(pressIntervalsMs);
    const holdStd = computeStdDev(holdDurationsMs);

    // Détection anti-bot prudente (uniquement sur flood massif d'événements synthétiques bloqués — zéro faux positif sur clics/taps rapides)
    const syntheticFloodBot = blockedSyntheticCount >= 25;

    if (syntheticFloodBot) {
      botSilentInvalidated = true;
    }

    return {
      inputs: runHumanPressCount,
      holds: holdsLen,
      zero_holds: zeroHoldCount,
      avg_hold_ms: avgHold,
      min_hold_ms: minHold,
      interval_stddev_ms: intervalStd !== null ? Math.round(intervalStd * 10) / 10 : null,
      synthetic_blocked: blockedSyntheticCount,
      suspected_bot: Boolean(botSilentInvalidated)
    };
  }

  // Pont privé pour js/arcada-gamepad.js (émet uniquement depuis Web Gamepad API ou pointer isTrusted)
  const CTRL_BRIDGE_TOKEN = '__arc_c_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  try {
    Object.defineProperty(window, CTRL_BRIDGE_TOKEN, {
      configurable: true,
      enumerable: false,
      value: function () {
        try { delete window[CTRL_BRIDGE_TOKEN]; } catch (_) {}
        return Object.freeze({
          dispatchKey(eventType, code, key, source) {
            if (eventType !== 'keydown' && eventType !== 'keyup') return;
            const kId = `${source || 'ctrl'}_${code}`;
            if (eventType === 'keydown') recordHumanPressDown(kId);
            else recordHumanPressUp(kId);
            const ev = new KeyboardEvent(eventType, {
              code,
              key: key || code,
              bubbles: true,
              cancelable: true
            });
            verifiedControllerEvents.add(ev);
            window.dispatchEvent(ev);
          }
        });
      }
    });
  } catch (_) {}

  // Calibré sur les vraies mécaniques de chaque jeu (avec marge pour les combos/bonus légitimes)
  const MAX_SINGLE_JUMP = {
    'crossy-chicken': 50,
    'snake': 150,
    'flappy-bird': 6,
    'pong': 20,
    'hangman': 6,
    'chess': 20,
    'checkers': 20,
    'platformer': 6,
    'roboulon': 6,
    'piano-tiles': 800,
    'dino-runner': 500,
    'jetpack-joyride': 1000,
    'turbo-dash': 1000,
    'sudoku': 100000,
    'space-invaders': 3000,
    'asteroids': 4000,
    'breakout': 3500,
    'pacman': 8000,
    'tetris': 25000,
    'dungeon-rpg': 8000,
    'douane-express': 8000,
    'tapper': 18000,
    'paperboy': 18000,
    'qbert': 18000,
    'dig-dug': 18000,
    'burgertime': 18000,
    'joust': 18000,
    'missile-command': 18000,
    'pang': 20000,
    'tempest': 20000,
    'bubble-bobble': 30000,
    'snow-bros': 30000,
    'magma-slam': 30000,
    'astro-vac': 30000,
    '2048': 65536,
    'horror-terminal': 25,
    'air-hockey': 20,
    'color-splash': 25000,
    'critter-clash': 15000,
    'ring-rush': 15000,
    'steel-commando': 15000,
    'jet-blitz': 15000,
    'last-slash': 15000,
    'no-more': 15000,
    'pord-shift': 15000,
    'brick-duel': 20,
    'flappy-dunk': 250,
    'suika-merge': 5,
    'parking-jam': 5
  };

  // Blocage strict en phase capture de tout événement clavier/souris/tactile synthétique (!ev.isTrusted)
  // (Autorise uniquement nos événements internes vérifiés Duo / Gamepad / Manette tactile)
  function guardAndTrackInput(ev) {
    if (!ev) return;
    const isVerifiedInternal = verifiedControllerEvents.has(ev) || duoRelayInProgress;
    if (ev.isTrusted !== true && !isVerifiedInternal) {
      // Laisse passer les clics programmatiques internes UI sur boutons (ex: btnPause/btnStart depuis common.js)
      if (ev.type === 'click' && ev.target && ev.target.tagName === 'BUTTON') return;
      blockedSyntheticCount++;
      if (blockedSyntheticCount >= 25) botSilentInvalidated = true;
      ev.stopImmediatePropagation();
      if (ev.cancelable) ev.preventDefault();
      return;
    }

    if (isVerifiedInternal) return; // Déjà comptabilisé par dispatchKey

    if (ev.type === 'keydown') {
      if (!ev.repeat) recordHumanPressDown(`kb_${ev.code || ev.key}`);
    } else if (ev.type === 'keyup') {
      recordHumanPressUp(`kb_${ev.code || ev.key}`);
    } else if (ev.type === 'pointerdown' || ev.type === 'mousedown' || ev.type === 'touchstart') {
      recordHumanPressDown(`pt_${ev.pointerId ?? ev.button ?? 0}`);
    } else if (ev.type === 'pointerup' || ev.type === 'mouseup' || ev.type === 'touchend') {
      recordHumanPressUp(`pt_${ev.pointerId ?? ev.button ?? 0}`);
    } else if (ev.type === 'click') {
      lastTrustedInputAt = Date.now();
      trustedInputCount++;
    }
  }
  window.addEventListener('keydown', guardAndTrackInput, { capture: true });
  window.addEventListener('keyup', guardAndTrackInput, { capture: true });
  if (typeof window.PointerEvent === 'function') {
    window.addEventListener('pointerdown', guardAndTrackInput, { capture: true });
    window.addEventListener('pointerup', guardAndTrackInput, { capture: true });
  } else {
    window.addEventListener('mousedown', guardAndTrackInput, { capture: true });
    window.addEventListener('mouseup', guardAndTrackInput, { capture: true });
    window.addEventListener('touchstart', guardAndTrackInput, { capture: true });
    window.addEventListener('touchend', guardAndTrackInput, { capture: true });
  }
  window.addEventListener('click', guardAndTrackInput, { capture: true });
  // Rafraîchit la présence humaine sur mouvement souris réel (ex: Air Hockey / Pointer Lock)
  let lastPointerMovePing = 0;
  function pingTrustedMouseMove(ev) {
    if (!ev || ev.isTrusted !== true) return;
    const now = Date.now();
    if (now - lastPointerMovePing >= 500) {
      lastPointerMovePing = now;
      lastTrustedInputAt = now;
      if (trustedInputCount < 1) trustedInputCount = 1;
    }
  }
  window.addEventListener('pointermove', pingTrustedMouseMove, { capture: true, passive: true });
  document.addEventListener('mousemove', pingTrustedMouseMove, { capture: true, passive: true });

  // Empêche globalement tout défilement/latence navigateur sur les 4 flèches directionnelles dans tous les jeux
  window.addEventListener('keydown', (ev) => {
    if (ev.code !== 'ArrowUp' && ev.code !== 'ArrowDown' && ev.code !== 'ArrowLeft' && ev.code !== 'ArrowRight') return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const modal = document.getElementById('arcAuthModal');
    if (modal && !modal.classList.contains('hidden')) return;
    const setModal = document.getElementById('arcSettingsModal');
    if (setModal && !setModal.classList.contains('hidden')) return;
    const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    ev.preventDefault();
  }, { capture: true });

  function hasRecentHumanInput() {
    return trustedInputCount >= 1 && (Date.now() - lastTrustedInputAt) <= 600000;
  }

  const sessionInitPromises = new Map();
  async function ensureServerSession(gid, forceNew = false) {
    if (!gid || UNRANKED_GAMES.has(gid) || UNRANKED_GAMES.has(gameSlug) || !privateScoreBridge || !privateScoreBridge.startGameSession) return null;
    if (forceNew) {
      sessionByGameId.delete(gid);
      sessionInitPromises.delete(gid);
    }
    if (sessionByGameId.has(gid)) return sessionByGameId.get(gid);
    if (sessionInitPromises.has(gid)) return sessionInitPromises.get(gid);
    const p = privateScoreBridge.startGameSession(gid).then((sess) => {
      if (sessionInitPromises.get(gid) !== p) return null;
      sessionInitPromises.delete(gid);
      if (sess && sess.session_id) {
        sessionByGameId.set(gid, sess);
        return sess;
      }
      return null;
    }).catch(() => {
      if (sessionInitPromises.get(gid) === p) sessionInitPromises.delete(gid);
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
  let activeRankGameId = DIFF_RANKED_GAMES.has(gameSlug) ? `${gameSlug}-${activeDiffKey}` : gameSlug;
  let scoreSubmitTimer = null;
  let rankPanelUpdater = null;
  let inGameLbRefresher = null;
  let rankRafPending = false;
  let runBaselineBest = 0;
  let runAccumRecordPts = 0;
  let runAccumRecordArcoins = 0;
  let runHadNewRecord = false;
  let runPendingAchievementsCheck = false;
  let newRecordToastShownThisRun = false;
  let newRecordToastEl = null;
  let newRecordToastTimer = null;
  let endSaveStatusEl = null;

  function resetRunQuietAccumulators(setPlaying = true) {
    runAccumRecordPts = 0;
    runAccumRecordArcoins = 0;
    runHadNewRecord = false;
    runPendingAchievementsCheck = false;
    newRecordToastShownThisRun = false;
    endSaveToastShownThisRun = false;
    const oldPop = typeof document !== 'undefined' ? document.getElementById('arcEndGamePopup') : null;
    if (oldPop) oldPop.remove();
    if (setPlaying) {
      window.__arcadaGameActive = true;
      if (window.ArcadaAchievements && typeof window.ArcadaAchievements.setDeferred === 'function') {
        window.ArcadaAchievements.setDeferred(true);
      }
    }
  }

  function releaseEndGameNotifications() {
    window.__arcadaGameActive = false;
    if (window.ArcadaAchievements && typeof window.ArcadaAchievements.setDeferred === 'function') {
      window.ArcadaAchievements.setDeferred(false);
    }
  }
  const UNRANKED_GAMES = new Set([
    'dungeon-rpg',
    'dungeon-quest',
    'sketch-rush',
    'cluck-dash',
    'crown-scramble',
    ...(isOnlineRc ? ['rc-racing'] : []),
    ...(isOnlineMatch && gameSlug ? [gameSlug] : [])
  ]);

  function createMiniPxIcon(kind, size = 13) {
    if (window.ArcadaIcons && window.ArcadaIcons.has(kind)) {
      return window.ArcadaIcons.create(kind, size);
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    const rects = kind === 'record-star'
      ? [[5, 0, 2, 2, '#f59e0b'], [4, 2, 4, 2, '#facc15'], [0, 4, 12, 2, '#facc15'], [2, 6, 8, 2, '#fde047'], [3, 8, 2, 2, '#f59e0b'], [7, 8, 2, 2, '#f59e0b'], [5, 4, 2, 2, '#ffffff']]
      : (kind === 'error-alert'
        ? [[5, 1, 2, 2, '#ef4444'], [4, 3, 4, 2, '#ef4444'], [3, 5, 6, 2, '#dc2626'], [2, 7, 8, 2, '#b91c1c'], [1, 9, 10, 2, '#991b1b'], [5, 4, 2, 3, '#ffffff'], [5, 8, 2, 2, '#ffffff']]
        : [[1, 1, 9, 1, '#0f172a'], [2, 2, 8, 8, '#38bdf8'], [3, 2, 5, 3, '#e2e8f0'], [3, 6, 6, 4, '#f8fafc']]);
    rects.forEach(([x, y, w, h, c]) => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
      r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
      r.setAttribute('fill', c);
      svg.appendChild(r);
    });
    return svg;
  }

  function ensureScoreToastStyle() {
    if (typeof document === 'undefined' || document.getElementById('arcScoreToastStyle')) return;
    const st = document.createElement('style');
    st.id = 'arcScoreToastStyle';
    st.textContent = `
      .arc-new-record-toast.is-saved {
        border-color: #22c55e;
        background: rgba(7, 24, 22, 0.94);
        color: #bbf7d0;
        box-shadow: 0 0 0 2px #050714, 0 4px 0 #050714;
      }
      .arc-new-record-toast.is-error {
        border-color: #ef4444;
        background: rgba(48, 8, 18, 0.96);
        color: #fecaca;
        box-shadow: 0 0 0 2px #050714, 0 4px 0 #050714;
      }
      .arc-new-record-toast.is-fixed {
        position: fixed;
        top: 72px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 9990;
      }
    `;
    document.head.appendChild(st);
  }

  let lastEndGamePopupAt = 0;

  function showEndGameSummaryPopup({
    score = 0,
    scoreText = null,
    targetGid = null,
    mondialPts = 0,
    recordPts = 0,
    arcoinsEarned = 0,
    recordArcoins = 0,
    isNewRecord = false,
    isRankUp = false,
    newTier = null,
    isGuest = false,
    outcomeLabel = null,
    fromEndGame = true
  } = {}) {
    if (isDuoChild || gameSlug === 'horror-terminal' || typeof document === 'undefined' || !document.body) return;
    if (!fromEndGame && window.__arcadaGameActive === true) return;
    releaseEndGameNotifications();
    const now = Date.now();
    if (now - lastEndGamePopupAt < 1200) return;
    lastEndGamePopupAt = now;

    const existing = document.getElementById('arcEndGamePopup');
    if (existing) existing.remove();

    const gid = targetGid || getEffectiveRankGameId();
    const isOneVOne = ONE_V_ONE_GAMES.has(gameSlug);
    const tier = newTier || (window.ArcadaRanks
      ? (isOneVOne && window.ArcadaRanks.get1v1RankInfo
          ? window.ArcadaRanks.get1v1RankInfo(oneVOneWinsCount).tier
          : window.ArcadaRanks.getGameTier(gid, score))
      : null);

    // Calcule une estimation propre des Arcoins & points si la RPC serveur ne les a pas encore renvoyés
    let totalPts = Math.max(0, Math.round(Number(mondialPts || 0) + Number(recordPts || 0)));
    let totalAc = Math.max(0, Math.round(Number(arcoinsEarned || 0) + Number(recordArcoins || 0)));

    const backdrop = document.createElement('div');
    backdrop.id = 'arcEndGamePopup';
    backdrop.className = 'arc-endgame-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');

    const card = document.createElement('div');
    card.className = 'arc-endgame-card' + (isNewRecord ? ' is-record' : '') + (isRankUp ? ' is-rankup' : '');

    const head = document.createElement('div');
    head.className = 'arc-endgame-head';
    const title = document.createElement('h2');
    title.className = 'arc-endgame-title';
    title.textContent = outcomeLabel || (isRankUp ? 'PASSAGE DE RANG !' : (isNewRecord ? 'NOUVEAU RECORD PERSO !' : 'FIN DE PARTIE'));
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-modal-close';
    closeBtn.textContent = 'X';
    closeBtn.setAttribute('aria-label', 'Fermer');
    head.append(title, closeBtn);
    card.appendChild(head);

    if (isNewRecord || isRankUp) {
      const ribbons = document.createElement('div');
      ribbons.className = 'arc-endgame-ribbons';
      if (isNewRecord) {
        const rb = document.createElement('span');
        rb.className = 'arc-endgame-ribbon is-record';
        rb.textContent = 'NOUVEAU RECORD PERSO !';
        ribbons.appendChild(rb);
      }
      if (isRankUp && tier && tier.name) {
        const ru = document.createElement('span');
        ru.className = 'arc-endgame-ribbon is-rankup';
        ru.textContent = `PASSAGE AU RANG ${tier.name.toUpperCase()} !`;
        ribbons.appendChild(ru);
      }
      card.appendChild(ribbons);
    }

    const metrics = document.createElement('div');
    metrics.className = 'arc-endgame-metrics';

    const mScore = document.createElement('div');
    mScore.className = 'arc-endgame-metric';
    const mScoreLbl = document.createElement('span');
    mScoreLbl.textContent = gameSlug === 'rc-racing' ? 'CHRONO' : 'SCORE';
    const mScoreVal = document.createElement('strong');
    mScoreVal.style.color = '#facc15';
    mScoreVal.textContent = scoreText || (gameSlug === 'rc-racing' && window.ArcadaAuth
      ? window.ArcadaAuth.formatScore(score, 'cs', 'asc')
      : Number(score || 0).toLocaleString('fr-FR'));
    mScore.append(mScoreLbl, mScoreVal);

    const mPts = document.createElement('div');
    mPts.className = 'arc-endgame-metric';
    const mPtsLbl = document.createElement('span');
    mPtsLbl.textContent = 'SCORE MONDIAL';
    const mPtsVal = document.createElement('strong');
    mPtsVal.style.color = '#38bdf8';
    mPtsVal.textContent = isGuest ? 'INVITÉ' : `+${totalPts.toLocaleString('fr-FR')} PTS`;
    mPts.append(mPtsLbl, mPtsVal);

    const mAc = document.createElement('div');
    mAc.className = 'arc-endgame-metric';
    const mAcLbl = document.createElement('span');
    mAcLbl.textContent = 'ARCOINS GAGNÉS';
    const mAcVal = document.createElement('strong');
    mAcVal.style.color = '#4ade80';
    mAcVal.style.display = 'inline-flex';
    mAcVal.style.alignItems = 'center';
    mAcVal.style.justifyContent = 'center';
    mAcVal.style.gap = '5px';
    if (!isGuest && window.ArcadaIcons && window.ArcadaIcons.has('arcoin')) {
      mAcVal.appendChild(window.ArcadaIcons.create('arcoin', 14));
    }
    mAcVal.appendChild(document.createTextNode(isGuest ? 'INVITÉ' : `+${totalAc.toLocaleString('fr-FR')} AC`));
    mAc.append(mAcLbl, mAcVal);

    metrics.append(mScore, mPts, mAc);
    card.appendChild(metrics);

    if (tier && tier.id && tier.id !== 'unranked' && window.ArcadaRanks) {
      const tierRow = document.createElement('div');
      tierRow.className = 'arc-endgame-tier-row';
      const tLbl = document.createElement('span');
      tLbl.textContent = 'RANG ATTEINT :';
      tierRow.append(tLbl, window.ArcadaRanks.createBadgeEl(tier));
      card.appendChild(tierRow);
    }

    if (recordArcoins > 0 || recordPts > 0) {
      const primeNote = document.createElement('div');
      primeNote.className = 'arc-endgame-prime';
      const parts = [];
      if (recordPts > 0) parts.push(`+${Number(recordPts).toLocaleString('fr-FR')} PTS Capital Record`);
      if (recordArcoins > 0) parts.push(`+${Number(recordArcoins).toLocaleString('fr-FR')} AC Prime Nouveau Record`);
      primeNote.textContent = `PRIME DÉBLOQUÉE : ${parts.join(' • ')}`;
      card.appendChild(primeNote);
    }

    const actions = document.createElement('div');
    actions.className = 'arc-endgame-actions';
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'arc-btn arc-btn-green';
    replayBtn.textContent = 'REJOUER';
    const closeActionBtn = document.createElement('button');
    closeActionBtn.type = 'button';
    closeActionBtn.className = 'arc-btn';
    closeActionBtn.textContent = 'FERMER';
    actions.append(replayBtn, closeActionBtn);
    card.appendChild(actions);

    backdrop.appendChild(card);
    document.body.appendChild(backdrop);

    const dismiss = () => backdrop.remove();
    closeBtn.addEventListener('click', dismiss);
    closeActionBtn.addEventListener('click', dismiss);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) dismiss(); });
    replayBtn.addEventListener('click', () => {
      dismiss();
      const sBtn = document.getElementById('btnStart');
      const rBtn = document.getElementById('btnRestart');
      if (sBtn && window.getComputedStyle(sBtn).display !== 'none') sBtn.click();
      else if (rBtn) rBtn.click();
    });
  }

  function showScoreSavedToast(kind = 'record', labelText = null) {
    if (isDuoChild || isTwoPlayerActive()) return;
    ensureScoreToastStyle();
    const stageHost = document.querySelector('.game-stage');
    const host = stageHost || document.body;
    if (!host) return;
    const isRecord = kind === 'record';
    const isError = kind === 'error';
    const text = labelText || (isRecord ? 'NOUVEAU RECORD' : (isError ? 'ERREUR SCORE' : 'SCORE ENREGISTRE'));
    if (!newRecordToastEl || !host.contains(newRecordToastEl)) {
      if (newRecordToastEl) newRecordToastEl.remove();
      newRecordToastEl = document.createElement('div');
      newRecordToastEl.className = 'arc-new-record-toast';
      newRecordToastEl.setAttribute('role', 'status');
      newRecordToastEl.setAttribute('aria-live', 'polite');
      host.appendChild(newRecordToastEl);
    }
    newRecordToastEl.classList.toggle('is-saved', !isRecord && !isError);
    newRecordToastEl.classList.toggle('is-error', isError);
    newRecordToastEl.classList.toggle('is-fixed', !stageHost);
    newRecordToastEl.textContent = '';
    newRecordToastEl.appendChild(createMiniPxIcon(isRecord ? 'record-star' : (isError ? 'error-alert' : 'save-disk'), 14));
    const txt = document.createElement('span');
    txt.textContent = text;
    newRecordToastEl.appendChild(txt);
    newRecordToastEl.classList.add('is-visible');
    if (isRecord && window.ArcadaAudio) window.ArcadaAudio.playSfx('record');
    clearTimeout(newRecordToastTimer);
    const isLongReward = typeof text === 'string' && (text.includes('MONDIAL') || text.includes('PTS RECORD'));
    newRecordToastTimer = setTimeout(() => {
      if (newRecordToastEl) newRecordToastEl.classList.remove('is-visible');
    }, isLongReward ? 4600 : (isError ? 3400 : 2600));
  }

  function showNewRecordToast(labelText = 'NOUVEAU RECORD') {
    showScoreSavedToast('record', labelText);
  }

  function setEndGameSaveStatus(statusType, text) {
    if (isDuoChild) return;
    const ov = document.getElementById('overlay');
    const ovTarget = document.getElementById('overlayBox') || ov;
    if (!ov || !ovTarget) return;
    if (!endSaveStatusEl || !ovTarget.contains(endSaveStatusEl)) {
      if (endSaveStatusEl) endSaveStatusEl.remove();
      endSaveStatusEl = document.createElement('div');
      endSaveStatusEl.id = 'arcSaveStatusPill';
      endSaveStatusEl.className = 'arc-save-status-pill hidden';
      endSaveStatusEl.setAttribute('role', 'status');
      const startBtn = ovTarget.querySelector('#btnStart');
      if (startBtn && startBtn.parentNode === ovTarget) {
        startBtn.insertAdjacentElement('beforebegin', endSaveStatusEl);
      } else {
        ovTarget.appendChild(endSaveStatusEl);
      }
    }
    if (!statusType) {
      endSaveStatusEl.classList.add('hidden');
      return;
    }
    endSaveStatusEl.className = `arc-save-status-pill is-${statusType}`;
    endSaveStatusEl.textContent = '';
    const iconName = statusType === 'record' ? 'record-star' : (statusType === 'error' ? 'error-alert' : 'save-disk');
    endSaveStatusEl.appendChild(createMiniPxIcon(iconName, 13));
    const sp = document.createElement('span');
    sp.textContent = text;
    endSaveStatusEl.appendChild(sp);
  }

  function syncBestHudEl(numericVal) {
    if (gameSlug === 'rc-racing' || !Number.isFinite(numericVal) || numericVal <= 0) return;
    const bestEl = document.getElementById('bestEl');
    if (!bestEl) return;
    const rawCur = String(bestEl.textContent || '');
    if (rawCur.includes(':')) return; // Format chrono géré séparément
    const curVal = parseInt(rawCur.replace(/[^0-9]/g, ''), 10) || 0;
    if (numericVal > curVal) {
      bestEl.textContent = String(numericVal);
    }
  }

  function updateLiveRankScore(numericVal) {
    if (!Number.isFinite(numericVal) || numericVal <= 0) return;
    let changed = false;
    if (gameSlug === 'rc-racing') {
      if (liveBestDisplayScore <= 0 || numericVal < liveBestDisplayScore) {
        liveBestDisplayScore = numericVal;
        changed = true;
      }
    } else {
      syncBestHudEl(numericVal);
      // Enregistrement 100 % silencieux pendant la partie : aucune interruption ni toast mid-game !
      if (runBaselineBest > 0 && numericVal > runBaselineBest) {
        runHadNewRecord = true;
      }
      if (numericVal > liveBestDisplayScore) {
        liveBestDisplayScore = numericVal;
        changed = true;
      }
    }
    if (changed && typeof rankPanelUpdater === 'function' && !rankRafPending) {
      rankRafPending = true;
      requestAnimationFrame(() => {
        rankRafPending = false;
        if (typeof rankPanelUpdater === 'function') rankPanelUpdater(liveBestDisplayScore);
      });
    }
  }

  function scheduleFlush(immediate = false, delayOverride = null) {
    if (immediate) {
      clearTimeout(scoreSubmitTimer);
      scoreSubmitTimer = setTimeout(() => {
        scoreSubmitTimer = null;
        flushCloudScoreSubmit();
      }, delayOverride !== null ? delayOverride : 60);
    } else if (!scoreSubmitTimer) {
      // Throttle strict : évite la famine du timer sur les jeux à score continu (Dino Runner, Piano Tiles, etc.)
      scoreSubmitTimer = setTimeout(() => {
        scoreSubmitTimer = null;
        flushCloudScoreSubmit();
      }, delayOverride !== null ? delayOverride : 1250);
    }
  }

  async function flushCloudScoreSubmit() {
    clearTimeout(scoreSubmitTimer);
    scoreSubmitTimer = null;
    if (domTamperLocked || isSubmittingNow || isTwoPlayerActive() || !gameSlug || UNRANKED_GAMES.has(gameSlug)) return;
    if (!window.ArcadaAuth || !privateScoreBridge) return;

    const hasTrackQueue = (gameSlug === 'rc-racing' || DIFF_RANKED_GAMES.has(gameSlug)) && pendingByGameId.size > 0;
    if (!hasTrackQueue && (pendingCloudScore === null || !Number.isFinite(pendingCloudScore) || pendingCloudScore <= 0)) return;

    const snap = window.ArcadaAuth.getState();
    if (!snap.user) return;
    if (isTwoPlayerActive()) return;

    const elapsed = Date.now() - lastSubmitTimestamp;
    if (elapsed < 1250) {
      scheduleFlush(true, 1300 - elapsed);
      return;
    }

    const telemetry = getTelemetrySnapshot();
    // Bloque uniquement un flood massif d'événements synthétiques forgés
    if (telemetry.suspected_bot) {
      console.error('[Arcada Score]', getEffectiveRankGameId(), pendingCloudScore || 0, 'blocked_synthetic_input');
      pendingCloudScore = null;
      pendingFinalFlag = false;
      pendingByGameId.clear();
      pendingFinalByGameId.clear();
      showScoreSavedToast('error', 'ERREUR SCORE');
      if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
      return;
    }

    const showEndStatus = isGameOverlayVisible() && !isOverlayInTitleMode();
    if (showEndStatus) {
      setEndGameSaveStatus('saving', 'SAUVEGARDE DU SCORE...');
    }

    isSubmittingNow = true;
    try {
      lastSubmitTimestamp = Date.now();
      if (gameSlug === 'rc-racing' && pendingByGameId.size > 0) {
        const [targetGid, targetScore] = pendingByGameId.entries().next().value;
        const sess = await ensureServerSession(targetGid);
        const durSec = getCurrentRunDurationSec();
        const res = await privateScoreBridge.submitScore(targetGid, targetScore, sess, true, telemetry, durSec);
        if (res && res.reason === 'cooldown') {
          scheduleFlush(true, 1350);
          return;
        }
        if (res && (res.reason === 'session_consumed' || res.reason === 'session_expired' || res.reason === 'invalid_session' || res.reason === 'signed_session_required' || res.reason === 'invalid_token')) {
          const tries = (sessionRetryCounts.get(targetGid) || 0) + 1;
          sessionRetryCounts.set(targetGid, tries);
          sessionByGameId.delete(targetGid);
          if (tries <= 3) {
            ensureServerSession(targetGid, true).then((fresh) => {
              if (fresh && pendingByGameId.size > 0) {
                scheduleFlush(true, 1400);
              }
            });
          } else {
            console.error('[Arcada Score]', targetGid, targetScore, res);
            if (pendingByGameId.get(targetGid) === targetScore) pendingByGameId.delete(targetGid);
            pendingFinalByGameId.delete(targetGid);
            sessionRetryCounts.delete(targetGid);
            showScoreSavedToast('error', 'ERREUR SCORE');
            if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
          }
          return;
        }
        sessionRetryCounts.delete(targetGid);
        if (pendingByGameId.get(targetGid) === targetScore) {
          pendingByGameId.delete(targetGid);
        }
        pendingFinalByGameId.delete(targetGid);
        if (res && (res.saved || res.checkpoint || res.global_awarded || (typeof res.best_score === 'number' && res.best_score > 0 && res.best_score <= targetScore))) {
          const savedBest = (typeof res.best_score === 'number' && res.best_score > 0) ? res.best_score : targetScore;
          trackCloudBest.set(targetGid, savedBest);
          ensureServerSession(targetGid, true);
          const rewardMsg = formatSoloGlobalRewardText(res, targetGid);
          if (rewardMsg) lastRewardMsgThisRun = rewardMsg;
          if (res.is_new_best) {
            endSaveToastShownThisRun = true;
            const label = rewardMsg || 'NOUVEAU RECORD';
            showScoreSavedToast('record', label);
            if (showEndStatus) setEndGameSaveStatus('record', label);
            const b = document.getElementById('arcCloudBestText');
            if (b) b.textContent = `NOUVEAU RECORD MONDIAL ENREGISTRE SUR ${activeRcTrackName} (${window.ArcadaAuth.formatScore(savedBest, 'cs', 'asc')})`;
          } else {
            const label = rewardMsg || 'SCORE ENREGISTRE';
            if (!endSaveToastShownThisRun || rewardMsg) {
              endSaveToastShownThisRun = true;
              showScoreSavedToast('saved', label);
            }
            if (showEndStatus) setEndGameSaveStatus('saved', label);
          }
          {
            const prevTierObj = window.ArcadaRanks ? window.ArcadaRanks.getGameTier(targetGid, runBaselineBest) : null;
            const nextTierObj = window.ArcadaRanks ? window.ArcadaRanks.getGameTier(targetGid, targetScore) : null;
            const rankedUp = Boolean(res.is_new_best && prevTierObj && nextTierObj && prevTierObj.id !== nextTierObj.id && nextTierObj.id !== 'unranked');
            const acRun = Math.max(0, Number(res.arcoins_added || 0));
            const acRec = Math.max(0, Number(res.arcoins_record_bonus || 0));
            const ptsRun = res.global_awarded ? Math.max(0, Number(res.global_pts_added || 0)) : 0;
            const ptsRec = Math.max(0, Number(res.record_pts_added || 0));
            if (window.ArcadaAuth && typeof window.ArcadaAuth.reportQuestProgress === 'function') {
              window.ArcadaAuth.reportQuestProgress('play', gameSlug, targetScore).catch(() => {});
            }
            showEndGameSummaryPopup({
              score: targetScore,
              targetGid,
              mondialPts: ptsRun,
              recordPts: ptsRec,
              arcoinsEarned: acRun,
              recordArcoins: acRec,
              isNewRecord: Boolean(res.is_new_best),
              isRankUp: rankedUp,
              newTier: nextTierObj
            });
          }
          if (res.saved && window.ArcadaAchievements) {
            setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 450);
          }
        } else if (res && res.reason) {
          console.error('[Arcada Score]', targetGid, targetScore, res);
          showScoreSavedToast('error', 'ERREUR SCORE');
          if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
        }
        if (pendingByGameId.size > 0) {
          scheduleFlush(true, 1350);
        }
      } else if (DIFF_RANKED_GAMES.has(gameSlug) && pendingByGameId.size > 0) {
        const [targetGid, targetScore] = pendingByGameId.entries().next().value;
        const wasFinal = pendingFinalByGameId.has(targetGid);
        const sess = await ensureServerSession(targetGid);
        const durSec = wasFinal ? getCurrentRunDurationSec() : null;
        const res = await privateScoreBridge.submitScore(targetGid, targetScore, sess, wasFinal, telemetry, durSec);
        if (res && res.reason === 'cooldown') {
          scheduleFlush(true, 1350);
          return;
        }
        if (res && res.reason === 'too_fast') {
          scheduleFlush(true, 2100);
          return;
        }
        if (res && (res.reason === 'session_consumed' || res.reason === 'session_expired' || res.reason === 'invalid_session' || res.reason === 'signed_session_required' || res.reason === 'invalid_token')) {
          const tries = (sessionRetryCounts.get(targetGid) || 0) + 1;
          sessionRetryCounts.set(targetGid, tries);
          sessionByGameId.delete(targetGid);
          if (tries <= 3) {
            ensureServerSession(targetGid, true).then((fresh) => {
              if (fresh && pendingByGameId.size > 0) {
                scheduleFlush(true, 1400);
              }
            });
          } else {
            console.error('[Arcada Score]', targetGid, targetScore, res);
            if (pendingByGameId.get(targetGid) === targetScore) pendingByGameId.delete(targetGid);
            pendingFinalByGameId.delete(targetGid);
            sessionRetryCounts.delete(targetGid);
            showScoreSavedToast('error', 'ERREUR SCORE');
            if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
          }
          return;
        }
        sessionRetryCounts.delete(targetGid);
        if (res && (res.saved || res.checkpoint || res.global_awarded || (typeof res.best_score === 'number' && res.best_score >= targetScore))) {
          const savedBest = (typeof res.best_score === 'number' && res.best_score > 0) ? res.best_score : targetScore;
          trackCloudBest.set(targetGid, savedBest);
          if (targetGid === getEffectiveRankGameId()) {
            confirmedCloudScore = savedBest;
          }
          if (pendingByGameId.get(targetGid) === targetScore) pendingByGameId.delete(targetGid);
          if (wasFinal) {
            pendingFinalByGameId.delete(targetGid);
            ensureServerSession(targetGid, true);
          }
          const rewardMsg = !ONE_V_ONE_GAMES.has(gameSlug) ? formatSoloGlobalRewardText(res, targetGid) : lastRewardMsgThisRun;
          if (rewardMsg) lastRewardMsgThisRun = rewardMsg;
          // Accumulation silencieuse des récompenses en cours de partie (zéro pop-up / toast mid-game)
          if (res.is_new_best) {
            runHadNewRecord = true;
            if (targetGid === getEffectiveRankGameId()) syncBestHudEl(savedBest);
            const b = document.getElementById('arcCloudBestText');
            const dPart = targetGid.slice(gameSlug.length + 1);
            const dLbl = DIFF_LABELS[dPart] || dPart.toUpperCase();
            const fmtBest = ONE_V_ONE_GAMES.has(gameSlug)
              ? window.ArcadaAuth.formatScore(savedBest, 'vict', 'desc')
              : Number(savedBest).toLocaleString('fr-FR');
            if (b) b.textContent = `NOUVEAU RECORD (${dLbl}) ENREGISTRE (${fmtBest})`;
          }
          if (Number(res.record_pts_added || 0) > 0) {
            runAccumRecordPts = Math.max(runAccumRecordPts, Number(res.record_pts_added || 0));
          }
          if (Number(res.arcoins_record_bonus || 0) > 0) {
            runAccumRecordArcoins += Math.max(0, Number(res.arcoins_record_bonus || 0));
          }
          if (res.saved) runPendingAchievementsCheck = true;
          if (typeof inGameLbRefresher === 'function') {
            inGameLbRefresher(targetGid);
          }
          if (wasFinal) {
            releaseEndGameNotifications();
            const finalIsRecord = Boolean(res.is_new_best || runHadNewRecord);
            const label = rewardMsg || (finalIsRecord ? 'NOUVEAU RECORD' : 'SCORE ENREGISTRE');
            if (!ONE_V_ONE_GAMES.has(gameSlug) || !lastRewardMsgThisRun) {
              endSaveToastShownThisRun = true;
              if (showEndStatus) setEndGameSaveStatus(finalIsRecord ? 'record' : 'saved', label);
            }
            const bestRunVal = Math.max(targetScore, savedBest || 0);
            const prevTierObj = window.ArcadaRanks ? window.ArcadaRanks.getGameTier(targetGid, runBaselineBest) : null;
            const nextTierObj = window.ArcadaRanks ? window.ArcadaRanks.getGameTier(targetGid, bestRunVal) : null;
            const rankedUp = Boolean(finalIsRecord && prevTierObj && nextTierObj && prevTierObj.id !== nextTierObj.id && nextTierObj.id !== 'unranked');
            const acRun = Math.max(0, Number(res.arcoins_added || 0));
            const acRec = Math.max(Math.max(0, Number(res.arcoins_record_bonus || 0)), runAccumRecordArcoins);
            const ptsRun = res.global_awarded ? Math.max(0, Number(res.global_pts_added || 0)) : 0;
            const ptsRec = Math.max(Math.max(0, Number(res.record_pts_added || 0)), runAccumRecordPts);
            if (window.ArcadaAuth && typeof window.ArcadaAuth.reportQuestProgress === 'function') {
              window.ArcadaAuth.reportQuestProgress('play', gameSlug, targetScore).catch(() => {});
            }
            if (!ONE_V_ONE_GAMES.has(gameSlug)) {
              showEndGameSummaryPopup({
                score: targetScore,
                targetGid,
                mondialPts: ptsRun,
                recordPts: ptsRec,
                arcoinsEarned: acRun,
                recordArcoins: acRec,
                isNewRecord: finalIsRecord,
                isRankUp: rankedUp,
                newTier: nextTierObj,
                fromEndGame: true
              });
            }
            if ((res.saved || runPendingAchievementsCheck) && window.ArcadaAchievements) {
              runPendingAchievementsCheck = false;
              setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 450);
            }
          }
        } else if (res && res.reason) {
          if (res.isRpcError || ['rate_limited', 'implausible_jump', 'implausible_rate', 'implausible_step_rate', 'unknown_game', 'unranked_game', 'out_of_bounds', 'invalid', 'guest', 'banned', 'no_profile'].includes(res.reason)) {
            if (pendingByGameId.get(targetGid) === targetScore) pendingByGameId.delete(targetGid);
            pendingFinalByGameId.delete(targetGid);
          }
          console.error('[Arcada Score]', targetGid, targetScore, res);
          showScoreSavedToast('error', 'ERREUR SCORE');
          if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
        }
        if (pendingByGameId.size > 0) {
          scheduleFlush(true, 1350);
        }
      } else {
        const targetScore = pendingCloudScore;
        const wasFinal = pendingFinalFlag;
        const sess = await ensureServerSession(gameSlug);
        const durSec = wasFinal ? getCurrentRunDurationSec() : null;
        const res = await privateScoreBridge.submitScore(gameSlug, targetScore, sess, wasFinal, telemetry, durSec);
        if (res && res.reason === 'cooldown') {
          scheduleFlush(true, 1350);
          return;
        }
        if (res && res.reason === 'too_fast') {
          scheduleFlush(true, 2100);
          return;
        }
        if (res && (res.reason === 'session_consumed' || res.reason === 'session_expired' || res.reason === 'invalid_session' || res.reason === 'signed_session_required' || res.reason === 'invalid_token')) {
          const tries = (sessionRetryCounts.get(gameSlug) || 0) + 1;
          sessionRetryCounts.set(gameSlug, tries);
          sessionByGameId.delete(gameSlug);
          if (tries <= 3) {
            ensureServerSession(gameSlug, true).then((fresh) => {
              if (fresh && pendingCloudScore !== null) {
                scheduleFlush(true, 1400);
              }
            });
          } else {
            console.error('[Arcada Score]', gameSlug, targetScore, res);
            if (pendingCloudScore === targetScore) {
              pendingCloudScore = null;
              pendingFinalFlag = false;
            }
            sessionRetryCounts.delete(gameSlug);
            showScoreSavedToast('error', 'ERREUR SCORE');
            if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
          }
          return;
        }
        sessionRetryCounts.delete(gameSlug);
        if (res && (res.saved || res.checkpoint || res.global_awarded || (typeof res.best_score === 'number' && res.best_score >= targetScore))) {
          if (typeof res.best_score === 'number') confirmedCloudScore = res.best_score;
          else if (res.saved) confirmedCloudScore = targetScore;
          if (pendingCloudScore === targetScore) {
            pendingCloudScore = null;
            pendingFinalFlag = false;
          }
          if (wasFinal) {
            ensureServerSession(gameSlug, true);
          }
          const rewardMsg = formatSoloGlobalRewardText(res, gameSlug);
          if (rewardMsg) lastRewardMsgThisRun = rewardMsg;
          // En cours de partie (!wasFinal), accumulation 100 % silencieuse : zéro pop-up, zéro toast, zéro pause !
          if (res.is_new_best) {
            runHadNewRecord = true;
            syncBestHudEl(confirmedCloudScore);
            const b = document.getElementById('arcCloudBestText');
            if (b) b.textContent = `NOUVEAU RECORD MONDIAL PERSO ENREGISTRE (${Number(confirmedCloudScore).toLocaleString('fr-FR')})`;
          }
          if (Number(res.record_pts_added || 0) > 0) {
            runAccumRecordPts = Math.max(runAccumRecordPts, Number(res.record_pts_added || 0));
          }
          if (Number(res.arcoins_record_bonus || 0) > 0) {
            runAccumRecordArcoins += Math.max(0, Number(res.arcoins_record_bonus || 0));
          }
          if (res.saved) runPendingAchievementsCheck = true;

          if (wasFinal) {
            releaseEndGameNotifications();
            const finalIsRecord = Boolean(res.is_new_best || runHadNewRecord);
            const label = rewardMsg || (finalIsRecord ? 'NOUVEAU RECORD' : 'SCORE ENREGISTRE');
            endSaveToastShownThisRun = true;
            if (showEndStatus) setEndGameSaveStatus(finalIsRecord ? 'record' : 'saved', label);

            const bestRunVal = Math.max(targetScore, confirmedCloudScore || 0);
            const prevTierObj = window.ArcadaRanks ? window.ArcadaRanks.getGameTier(gameSlug, runBaselineBest) : null;
            const nextTierObj = window.ArcadaRanks ? window.ArcadaRanks.getGameTier(gameSlug, bestRunVal) : null;
            const rankedUp = Boolean(finalIsRecord && prevTierObj && nextTierObj && prevTierObj.id !== nextTierObj.id && nextTierObj.id !== 'unranked');
            const acRun = Math.max(0, Number(res.arcoins_added || 0));
            const acRec = Math.max(Math.max(0, Number(res.arcoins_record_bonus || 0)), runAccumRecordArcoins);
            const ptsRun = res.global_awarded ? Math.max(0, Number(res.global_pts_added || 0)) : 0;
            const ptsRec = Math.max(Math.max(0, Number(res.record_pts_added || 0)), runAccumRecordPts);
            if (window.ArcadaAuth && typeof window.ArcadaAuth.reportQuestProgress === 'function') {
              window.ArcadaAuth.reportQuestProgress('play', gameSlug, targetScore).catch(() => {});
            }
            showEndGameSummaryPopup({
              score: targetScore,
              targetGid: gameSlug,
              mondialPts: ptsRun,
              recordPts: ptsRec,
              arcoinsEarned: acRun,
              recordArcoins: acRec,
              isNewRecord: finalIsRecord,
              isRankUp: rankedUp,
              newTier: nextTierObj,
              fromEndGame: true
            });
            if ((res.saved || runPendingAchievementsCheck) && window.ArcadaAchievements) {
              runPendingAchievementsCheck = false;
              setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 450);
            }
          }
        } else if (res && res.reason) {
          if (res.isRpcError || ['rate_limited', 'implausible_jump', 'implausible_rate', 'implausible_step_rate', 'unknown_game', 'unranked_game', 'out_of_bounds', 'invalid', 'guest', 'banned', 'no_profile'].includes(res.reason)) {
            if (pendingCloudScore === targetScore) {
              pendingCloudScore = null;
              pendingFinalFlag = false;
            }
          }
          console.error('[Arcada Score]', gameSlug, targetScore, res);
          showScoreSavedToast('error', 'ERREUR SCORE');
          if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
        }
      }
    } catch (err) {
      console.error('[Arcada Score]', getEffectiveRankGameId(), pendingCloudScore || 0, err);
      showScoreSavedToast('error', 'ERREUR SCORE');
      if (showEndStatus) setEndGameSaveStatus('error', 'ERREUR SCORE');
    } finally {
      isSubmittingNow = false;
      if (pendingByGameId.size > 0 || (pendingCloudScore !== null && (pendingFinalFlag || confirmedCloudScore === null || (gameSlug !== 'rc-racing' && pendingCloudScore > confirmedCloudScore)))) {
        scheduleFlush(true, 1350);
      }
    }
  }

  function queueCloudScoreSubmit(rawVal, keyHint, fromDomObserver = false, immediate = false, isFinal = false) {
    if (domTamperLocked || botSilentInvalidated || isTwoPlayerActive() || !gameSlug || UNRANKED_GAMES.has(gameSlug)) return;
    let numeric = Number(rawVal);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    // Empêche l'injection de score via console / mod menu sans vraie action clavier/souris humaine
    if (!hasRecentHumanInput()) return;

    if (gameSlug === 'rc-racing') {
      const hint = String(keyHint || '');
      if (hint && !hint.includes('arcada_rc_best_') && !hint.includes('arcada_rc_run_')) return;
      numeric = Math.round(numeric * 100);
      if (numeric < 1000) return;
      updateLiveRankScore(numeric);
      if (!isLoggedInSync) return;

      // Enregistre UNIQUEMENT sur le circuit joué (plus de classement global RC Racing)
      const trackMatch = hint.match(/^arcada_rc_(?:best|run)_([a-z0-9]+)(?:_|$)/i);
      const trackGid = trackMatch ? `rc-racing-${trackMatch[1].toLowerCase()}` : (activeRankGameId && activeRankGameId.startsWith('rc-racing-') ? activeRankGameId : 'rc-racing-stade8');
      const prevTrackCloud = trackCloudBest.get(trackGid);
      const prevTrackPend = pendingByGameId.get(trackGid);
      if (immediate || ((prevTrackCloud === undefined || numeric < prevTrackCloud) && (prevTrackPend === undefined || numeric < prevTrackPend))) {
        pendingByGameId.set(trackGid, numeric);
        if (isFinal) pendingFinalByGameId.add(trackGid);
      }
    } else {
      numeric = Math.round(numeric);
      // Pour les jeux 1v1 (victoires cumulées), seul l'événement officiel de victoire déclenche une soumission cloud
      if (fromDomObserver && ONE_V_ONE_GAMES.has(gameSlug)) {
        lastObservedScore = numeric;
        updateLiveRankScore(numeric);
        return;
      }
      const maxJump = MAX_SINGLE_JUMP[gameSlug] || 5000;
      if (fromDomObserver) {
        const delta = numeric - lastObservedScore;
        if (delta > maxJump) {
          // Saut de score DOM impossible en une seule étape (ex: 0 -> 3000 via extension/DOM edit)
          domTamperLocked = true;
          pendingCloudScore = null;
          pendingFinalFlag = false;
          return;
        }
        lastObservedScore = numeric;
      } else if (hasHudObserver && numeric > lastObservedScore + maxJump) {
        // Bloque TOUTE écriture localStorage directe falsifiée ne correspondant pas au score HUD observé
        return;
      }

      updateLiveRankScore(numeric);
      if (!isLoggedInSync) return;
      if (DIFF_RANKED_GAMES.has(gameSlug)) {
        const diffGid = getEffectiveRankGameId();
        const prevCloud = trackCloudBest.get(diffGid);
        const prevPend = pendingByGameId.get(diffGid);
        const needCheckpoint = (Date.now() - lastCheckpointTimestamp >= 5000) && (numeric > lastCheckpointValue);
        if (!immediate && !isFinal && !needCheckpoint && prevCloud !== undefined && numeric <= prevCloud && (prevPend === undefined || numeric <= prevPend)) {
          return;
        }
        if (needCheckpoint) {
          lastCheckpointTimestamp = Date.now();
          lastCheckpointValue = numeric;
        }
        if (prevPend === undefined || numeric > prevPend || isFinal) {
          pendingByGameId.set(diffGid, prevPend !== undefined ? Math.max(prevPend, numeric) : numeric);
        }
        if (isFinal) pendingFinalByGameId.add(diffGid);
      } else {
        const needCheckpoint = (Date.now() - lastCheckpointTimestamp >= 5000) && (numeric > lastCheckpointValue);
        if (!immediate && !isFinal && !needCheckpoint && confirmedCloudScore !== null && numeric <= confirmedCloudScore && (pendingCloudScore === null || numeric <= pendingCloudScore)) {
          return;
        }
        if (needCheckpoint) {
          lastCheckpointTimestamp = Date.now();
          lastCheckpointValue = numeric;
          if (pendingCloudScore === null || numeric > pendingCloudScore) {
            pendingCloudScore = numeric;
          }
        } else if (pendingCloudScore === null || numeric > pendingCloudScore || isFinal) {
          pendingCloudScore = pendingCloudScore !== null ? Math.max(pendingCloudScore, numeric) : numeric;
        }
        if (isFinal) pendingFinalFlag = true;
      }
    }

    scheduleFlush(immediate || isFinal);
  }

  // ==================== ÉCOUTEURS DE SCORE IMMÉDIATS (ACTIFS AVANT LE SCRIPT DU JEU) ====================
  if (!isDuoChild && gameSlug && !UNRANKED_GAMES.has(gameSlug)) {
    if (gameSlug === 'rc-racing' && !isOnlineRc) {
      window.addEventListener('arcada-rc-track-change', (ev) => {
        const d = ev && ev.detail ? ev.detail : {};
        if (!d.trackId) return;
        const cleanTrack = String(d.trackId).toLowerCase();
        if (VALID_RC_TRACKS.has(cleanTrack)) {
          activeRankGameId = `rc-racing-${cleanTrack}`;
        }
        if (typeof onRcTrackChangeUiHook === 'function') onRcTrackChangeUiHook(d);
      });
      window.addEventListener('arcada-rc-finish', (ev) => {
        const d = ev && ev.detail ? ev.detail : {};
        if (!d.trackId || !Number.isFinite(Number(d.finishSec)) || Number(d.finishSec) <= 0) return;
        endSaveToastShownThisRun = false;
        queueCloudScoreSubmit(Number(d.finishSec), `arcada_rc_run_${d.trackId}_3L`, false, true, true);
      });
    } else {
      if (DIFF_RANKED_GAMES.has(gameSlug) && !isOnlineMatch) {
        window.addEventListener('arcada-diff-change', (ev) => {
          const d = ev && ev.detail ? ev.detail : {};
          const nextDiff = String(d.diff || '').toLowerCase();
          if (!VALID_DIFF_KEYS.has(nextDiff)) return;
          const prevGid = getEffectiveRankGameId();
          activeDiffKey = nextDiff;
          activeRankGameId = `${gameSlug}-${activeDiffKey}`;
          domTamperLocked = false;
          if (Number.isFinite(Number(d.best))) {
            lastObservedScore = Math.max(0, Math.round(Number(d.best)));
          }
          lastSubmittedFinalSig = '';
          endSaveToastShownThisRun = false;
          if (typeof onDiffChangeUiHook === 'function') onDiffChangeUiHook(d, prevGid);
        });
      }

      window.addEventListener('arcada-score-update', (ev) => {
        const detail = (ev && ev.detail) || {};
        resolveIncomingDiffOrGameId(detail);
        const sc = Math.round(Number(detail.score));
        if (!Number.isFinite(sc) || sc <= 0) return;
        if (sc > lastObservedScore) lastObservedScore = sc;
        queueCloudScoreSubmit(sc, 'direct_score', false, Boolean(detail.immediate), false);
      });

  async function submitLocal1v1Outcome(outcome, opts = {}) {
    if (!ONE_V_ONE_GAMES.has(gameSlug) || isDuoChild || isOnlineMatch || isTwoPlayerActive()) return null;
    if (oneVOneMatchAwardedThisRun && !opts.force) return null;
    if (!isLoggedInSync || !privateScoreBridge || typeof privateScoreBridge.submit1v1Match !== 'function') return null;
    const durSec = Number.isFinite(Number(opts.durationSec)) ? Math.floor(Number(opts.durationSec)) : getCurrentRunDurationSec();
    if (durSec < 15) return null;
    oneVOneMatchAwardedThisRun = true;
    try {
      const res = await privateScoreBridge.submit1v1Match({
        gameId: gameSlug,
        outcome,
        durationSec: durSec,
        matchId: opts.matchId || `local_${gameSlug}_${Date.now()}`,
        mode: '1v1_local'
      });
      if (res && res.ok) {
        if (typeof res.wins === 'number') {
          oneVOneWinsCount = Math.max(oneVOneWinsCount, Number(res.wins));
          if (typeof rankPanelUpdater === 'function') rankPanelUpdater(oneVOneWinsCount);
        }
        const msg = format1v1GlobalRewardText(res);
        if (msg) {
          lastRewardMsgThisRun = msg;
          endSaveToastShownThisRun = true;
          const statusKind = outcome === 'win' ? 'record' : 'saved';
          showScoreSavedToast(statusKind, msg);
          setEndGameSaveStatus(statusKind, msg);
        }
        if (window.ArcadaAuth && typeof window.ArcadaAuth.reportQuestProgress === 'function') {
          window.ArcadaAuth.reportQuestProgress(outcome === 'win' ? 'win' : 'play', gameSlug, outcome === 'win' ? 1 : 0).catch(() => {});
        }
        const outLbl = outcome === 'win' ? 'VICTOIRE !' : (outcome === 'draw' ? 'ÉGALITÉ' : 'DÉFAITE');
        showEndGameSummaryPopup({
          score: oneVOneWinsCount,
          scoreText: `${oneVOneWinsCount} VICTOIRE${oneVOneWinsCount > 1 ? 'S' : ''}`,
          targetGid: getEffectiveRankGameId(),
          mondialPts: Number(res.points_added || 0),
          recordPts: Number(res.record_pts_added || 0),
          arcoinsEarned: Number(res.arcoins_added || 0),
          recordArcoins: Number(res.arcoins_record_bonus || 0),
          isNewRecord: Number(res.record_pts_added || 0) > 0,
          isRankUp: Number(res.record_pts_added || 0) > 0,
          outcomeLabel: outLbl
        });
      }
      return res;
    } catch (_) {
      return null;
    }
  }

  window.addEventListener('arcada-global-points-awarded', (ev) => {
    const d = (ev && ev.detail) || {};
    if (d.message) {
      lastRewardMsgThisRun = String(d.message);
      setEndGameSaveStatus(d.outcome === 'win' ? 'record' : 'saved', String(d.message));
    }
  });

      window.addEventListener('arcada-game-over', (ev) => {
        const detail = (ev && ev.detail) || {};
        const targetGid = resolveIncomingDiffOrGameId(detail);
        const sc = Math.round(Number(detail.score));
        if (ONE_V_ONE_GAMES.has(gameSlug) && !isOnlineMatch) {
          const outcome = ['win', 'draw', 'loss'].includes(String(detail.outcome || '').toLowerCase())
            ? String(detail.outcome).toLowerCase()
            : (sc > 0 ? 'win' : 'loss');
          submitLocal1v1Outcome(outcome, { durationSec: detail.durationSec, force: Boolean(detail.force) });
        }
        if (Number.isFinite(sc) && sc > 0) {
          const sig = `${targetGid}:${sc}`;
          if (!detail.force && lastSubmittedFinalSig === sig && endSaveToastShownThisRun) {
            return;
          }
          lastSubmittedFinalSig = sig;
          endSaveToastShownThisRun = false;
          if (sc > lastObservedScore) lastObservedScore = sc;
          queueCloudScoreSubmit(sc, 'game_over', false, true, true);
        } else if (pendingCloudScore !== null || pendingByGameId.size > 0) {
          pendingFinalFlag = true;
          scheduleFlush(true, 40);
        }
      });

      if (gameSlug === 'horror-terminal') {
        window.addEventListener('arcada-void-sync', (ev) => {
          const cnt = Number(ev && ev.detail && ev.detail.count);
          if (!Number.isFinite(cnt) || cnt <= 0) return;
          lastObservedScore = Math.max(lastObservedScore, cnt);
          updateLiveRankScore(cnt);
          const pushVoid = () => {
            if (!isLoggedInSync) return;
            if (confirmedCloudScore !== null && cnt <= confirmedCloudScore) return;
            if (trustedInputCount < 1) trustedInputCount = 1;
            lastTrustedInputAt = Date.now();
            queueCloudScoreSubmit(cnt, 'void_sync', false, true, true);
          };
          if (window.ArcadaAuth && window.ArcadaAuth.ready) {
            window.ArcadaAuth.ready().then(() => setTimeout(pushVoid, 1200));
          } else {
            setTimeout(pushVoid, 1600);
          }
        });
      }
    }
  }

  window.ArcadaScore = Object.freeze({
    getGameId: getEffectiveRankGameId,
    update(score, opts = {}) {
      window.dispatchEvent(new CustomEvent('arcada-score-update', {
        detail: { score, immediate: Boolean(opts && opts.immediate), diff: opts && opts.diff, gameId: opts && opts.gameId }
      }));
    },
    submit(score, opts = {}) {
      window.dispatchEvent(new CustomEvent('arcada-game-over', {
        detail: { score, diff: opts && opts.diff, gameId: opts && opts.gameId, outcome: opts && opts.outcome, force: Boolean(opts && opts.force) }
      }));
    },
    submit1v1(outcome, opts = {}) {
      return submitLocal1v1Outcome(outcome, opts);
    }
  });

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
  // Les jeux chess, checkers, sudoku et pong exposent un sélecteur de difficulté 3 niveaux au démarrage.
  const DIFF_SELECTOR_GAMES = new Set(['chess', 'checkers', 'sudoku', 'pong', 'air-hockey', 'brick-duel']);
  const allowDiffSelector = DIFF_SELECTOR_GAMES.has(gameSlug) || Boolean(document.body && document.body.dataset.allowDiff === 'true');
  if (allowDiffSelector && document.body) {
    document.body.classList.add('arc-allow-diff');
  }

  function lockMaxDifficulty() {
    if (allowDiffSelector) {
      if (document.body) document.body.classList.add('arc-allow-diff');
      return;
    }
    const diffBtns = Array.from(document.querySelectorAll('[data-diff]'));
    diffBtns.forEach((b) => {
      b.disabled = true;
      const grp = b.closest('.ctrl-group');
      if (grp) grp.classList.add('arc-diff-hidden');
      else b.style.display = 'none';
    });
  }

  window.addEventListener('DOMContentLoaded', lockMaxDifficulty);

  // Unifier le logo Planète Terre + Anneau Saturne "ARCADA / GAME ARCADE" et le favicon sur toutes les pages de jeux
  const arcadaFaviconHref = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' shape-rendering='crispEdges'><rect width='16' height='16' fill='%23070919'/><rect x='2' y='2' width='1' height='1' fill='%2367e8f9'/><rect x='13' y='2' width='1' height='1' fill='%23facc15'/><rect x='12' y='3' width='3' height='2' fill='%23a855f7'/><rect x='5' y='4' width='6' height='7' fill='%230284c7'/><rect x='3' y='6' width='10' height='5' fill='%230369a1'/><rect x='5' y='4' width='3' height='2' fill='%2338bdf8'/><rect x='4' y='6' width='3' height='3' fill='%2322c55e'/><rect x='9' y='5' width='3' height='3' fill='%2322c55e'/><rect x='7' y='9' width='2' height='2' fill='%2316a34a'/><rect x='3' y='11' width='10' height='1' fill='%2322d3ee'/><rect x='0' y='10' width='3' height='2' fill='%23a855f7'/><rect x='2' y='9' width='3' height='2' fill='%2322d3ee'/><rect x='5' y='8' width='3' height='2' fill='%2367e8f9'/><rect x='8' y='7' width='3' height='2' fill='%2322d3ee'/><rect x='11' y='6' width='3' height='2' fill='%23a855f7'/><rect x='13' y='5' width='3' height='2' fill='%23ff2a85'/></svg>";
  const favLink = document.querySelector('link[rel="icon"]');
  if (favLink) favLink.setAttribute('href', arcadaFaviconHref);

  const topbarHeader = document.querySelector('header.topbar');
  if (topbarHeader && !isDuoChild) {
    topbarHeader.classList.add('navbar');
  }
  const topbarInnerInit = document.querySelector('.topbar-inner');
  if (topbarInnerInit && !isDuoChild) {
    topbarInnerInit.classList.add('navbar-inner');
  }
  const brandMini = document.querySelector('.brand-mini');
  if (brandMini && !isDuoChild) {
    const arcadeLogoSvg = `
      <svg class="brand-icon" viewBox="0 0 28 24" fill="none" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="3" y="3" width="1" height="1" fill="#67e8f9"/><rect x="24" y="3" width="1" height="1" fill="#facc15"/><rect x="25" y="16" width="1" height="1" fill="#e879f9"/>
        <rect x="2" y="13" width="3" height="1" fill="#7c3aed"/><rect x="1" y="14" width="3" height="2" fill="#6d28d9"/><rect x="3" y="12" width="3" height="1" fill="#a855f7"/>
        <rect x="21" y="5" width="4" height="1" fill="#a855f7"/><rect x="23" y="4" width="3" height="2" fill="#c084fc"/><rect x="24" y="6" width="3" height="2" fill="#7c3aed"/>
        <rect x="10" y="4" width="8" height="1" fill="#090d24"/><rect x="8" y="5" width="2" height="1" fill="#090d24"/><rect x="18" y="5" width="2" height="1" fill="#090d24"/><rect x="7" y="6" width="1" height="2" fill="#090d24"/><rect x="20" y="6" width="1" height="2" fill="#090d24"/><rect x="6" y="8" width="1" height="4" fill="#090d24"/><rect x="21" y="8" width="1" height="4" fill="#090d24"/><rect x="5" y="12" width="1" height="5" fill="#090d24"/><rect x="22" y="12" width="1" height="5" fill="#090d24"/><rect x="5" y="17" width="18" height="1" fill="#090d24"/>
        <rect x="10" y="5" width="8" height="12" fill="#0284c7"/><rect x="8" y="6" width="12" height="11" fill="#0284c7"/><rect x="7" y="8" width="14" height="9" fill="#0369a1"/><rect x="6" y="12" width="16" height="5" fill="#1d4ed8"/>
        <rect x="10" y="5" width="5" height="2" fill="#38bdf8"/><rect x="8" y="6" width="4" height="3" fill="#38bdf8"/><rect x="9" y="6" width="2" height="1" fill="#7dd3fc"/>
        <rect x="18" y="7" width="2" height="10" fill="#1e3a8a"/><rect x="19" y="9" width="2" height="8" fill="#172554"/>
        <rect x="8" y="8" width="3" height="2" fill="#22c55e"/><rect x="7" y="10" width="4" height="3" fill="#16a34a"/><rect x="9" y="13" width="3" height="2" fill="#15803d"/><rect x="8" y="8" width="2" height="1" fill="#4ade80"/>
        <rect x="14" y="6" width="4" height="2" fill="#22c55e"/><rect x="15" y="8" width="4" height="3" fill="#16a34a"/><rect x="16" y="11" width="3" height="2" fill="#15803d"/><rect x="14" y="6" width="2" height="1" fill="#86efac"/>
        <rect x="13" y="14" width="3" height="2" fill="#22c55e"/>
        <rect x="6" y="16" width="16" height="1" fill="#22d3ee"/><rect x="9" y="16" width="10" height="1" fill="#a5f3fc"/>
        <rect x="6" y="15" width="4" height="1" fill="#090d24"/><rect x="10" y="14" width="4" height="1" fill="#090d24"/><rect x="14" y="13" width="4" height="1" fill="#090d24"/>
        <rect x="1" y="16" width="3" height="2" fill="#a855f7"/><rect x="2" y="15" width="3" height="2" fill="#22d3ee"/><rect x="4" y="14" width="3" height="2" fill="#22d3ee"/><rect x="6" y="13" width="4" height="2" fill="#06b6d4"/><rect x="9" y="12" width="4" height="2" fill="#22d3ee"/><rect x="12" y="11" width="4" height="2" fill="#67e8f9"/><rect x="15" y="10" width="4" height="2" fill="#22d3ee"/><rect x="18" y="9" width="4" height="2" fill="#a855f7"/><rect x="21" y="8" width="4" height="2" fill="#c084fc"/><rect x="24" y="7" width="3" height="2" fill="#f43f8e"/>
        <rect x="3" y="15" width="2" height="1" fill="#67e8f9"/><rect x="7" y="13" width="3" height="1" fill="#cffafe"/><rect x="13" y="11" width="3" height="1" fill="#ffffff"/><rect x="19" y="9" width="2" height="1" fill="#e879f9"/>
      </svg>`;
    const link = document.createElement('a');
    link.href = '../../index.html';
    link.className = 'brand';
    link.setAttribute('aria-label', 'Arcada');
    link.setAttribute('data-tooltip', 'Retour à l\'accueil Local Arcada');
    link.innerHTML = arcadeLogoSvg + '<div class="brand-text"><span class="brand-name">ARCADA</span><span class="brand-sub">GAME ARCADE</span></div>';
    brandMini.replaceWith(link);
  }

  // ==================== MOTEUR UNIVERSEL DE SAUVEGARDE / REPRISE DE SESSION (CLOUD + LOCAL) ====================
  // Survit à la fermeture d'onglet, changement de page, actualisation ET déconnexion !
  const SAVE_DEVICE_PREFIX = 'arc_save_v1_device_';
  const SAVE_USER_PREFIX = 'arc_save_v1_u_';
  const SAVE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours

  let saveHandler = null; // { capture: () => ({ state, summary, score }), restore: (state, meta) => void, isPlaying: () => boolean }
  let cachedSaveEntry = null;
  let lastSerializedSave = '';
  let lastCloudSaveAt = 0;
  let saveUiResumeWrap = null;
  let saveUiBanner = null;
  let saveUiCtrlBtn = null;
  let saveAlreadyResumedOrStarted = false;

  function readLocalSaveRaw(key) {
    try {
      const raw = rawGetItem.call(window.localStorage, key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.state) return null;
      if (parsed.savedAt && (Date.now() - Number(parsed.savedAt)) > SAVE_MAX_AGE_MS) {
        try { window.localStorage.removeItem(key); } catch (_) {}
        return null;
      }
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function writeLocalSaveRaw(key, entry) {
    try {
      const str = JSON.stringify(entry);
      if (str.length > 65536) return false;
      rawSetItem.call(window.localStorage, key, str);
      return true;
    } catch (_) {
      return false;
    }
  }

  function removeLocalSaveRaw(key) {
    try { window.localStorage.removeItem(key); } catch (_) {}
  }

  function getBestLocalSave() {
    if (!gameSlug || isDuoChild || gameSlug === 'horror-terminal') return null;
    const uSave = activeUserId ? readLocalSaveRaw(`${SAVE_USER_PREFIX}${activeUserId}_${gameSlug}`) : null;
    const dSave = readLocalSaveRaw(`${SAVE_DEVICE_PREFIX}${gameSlug}`);
    if (uSave && dSave) {
      return (Number(uSave.savedAt || 0) >= Number(dSave.savedAt || 0)) ? uSave : dSave;
    }
    return uSave || dSave || null;
  }

  function formatSaveAge(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function syncRestoredScoreForAntiCheat(restoredScore) {
    const n = Math.max(0, Math.round(Number(restoredScore) || 0));
    domTamperLocked = false;
    if (n > 0) {
      lastObservedScore = n;
      lastCheckpointValue = n;
      lastCheckpointTimestamp = Date.now();
      updateLiveRankScore(n);
    }
  }

  function persistSaveEntry(entry, forceCloud = false) {
    if (!entry || !entry.state || !gameSlug || isDuoChild || isTwoPlayerActive() || gameSlug === 'horror-terminal') {
      return Promise.resolve(false);
    }
    const serialized = JSON.stringify(entry.state);
    if (!forceCloud && serialized === lastSerializedSave) {
      return Promise.resolve(false);
    }
    lastSerializedSave = serialized;
    cachedSaveEntry = entry;

    // Toujours miroir local persistant (survit au changement d'onglet, fermeture ET déconnexion !)
    writeLocalSaveRaw(`${SAVE_DEVICE_PREFIX}${gameSlug}`, entry);
    if (activeUserId) {
      writeLocalSaveRaw(`${SAVE_USER_PREFIX}${activeUserId}_${gameSlug}`, entry);
    }

    // Sauvegarde cloud Supabase si connecté (throttlée toutes les 5s sauf forceCloud sur pause/quit/déconnexion)
    const now = Date.now();
    if (isLoggedInSync && privateScoreBridge && typeof privateScoreBridge.saveGameState === 'function' && (forceCloud || now - lastCloudSaveAt >= 5000)) {
      lastCloudSaveAt = now;
      return privateScoreBridge.saveGameState(gameSlug, entry.state, entry.summary || '', entry.score || 0)
        .then(() => true)
        .catch(() => false);
    }
    return Promise.resolve(true);
  }

  function captureAndSaveNow(forceCloud = false) {
    if (!saveHandler || isDuoChild || isTwoPlayerActive() || gameSlug === 'horror-terminal') {
      return Promise.resolve(false);
    }
    try {
      if (typeof saveHandler.isPlaying === 'function' && !saveHandler.isPlaying()) {
        return Promise.resolve(false);
      }
      const captured = typeof saveHandler.capture === 'function' ? saveHandler.capture() : null;
      if (!captured || !captured.state) return Promise.resolve(false);
      const entry = {
        v: 1,
        gameId: gameSlug,
        savedAt: Date.now(),
        score: Math.max(0, Math.round(Number(captured.score) || 0)),
        summary: String(captured.summary || '').trim().slice(0, 110),
        ownerId: activeUserId || null,
        state: captured.state
      };
      return persistSaveEntry(entry, forceCloud);
    } catch (_) {
      return Promise.resolve(false);
    }
  }

  function clearSavedProgress() {
    cachedSaveEntry = null;
    lastSerializedSave = '';
    if (!gameSlug || isDuoChild) return;
    removeLocalSaveRaw(`${SAVE_DEVICE_PREFIX}${gameSlug}`);
    if (activeUserId) {
      removeLocalSaveRaw(`${SAVE_USER_PREFIX}${activeUserId}_${gameSlug}`);
    }
    if (isLoggedInSync && privateScoreBridge && typeof privateScoreBridge.clearGameState === 'function') {
      privateScoreBridge.clearGameState(gameSlug).catch(() => {});
    }
    renderResumeControls();
  }

  function isOverlayInTitleMode() {
    const ov = document.getElementById('overlay');
    if (!ov || ov.classList.contains('hidden')) return false;
    const titleEl = document.getElementById('overlayTitle') || ov.querySelector('.overlay-title');
    const titleTxt = titleEl ? String(titleEl.textContent || '').toUpperCase() : '';
    if (/GAME OVER|PAUSE|VICTOIRE|DÉFAITE|PERDU|MORT|FIN DU JOUR|VIRÉ|CHAUFFARD|ARRIVÉE|INVASION|TERM/.test(titleTxt)) {
      return false;
    }
    const startBtn = document.getElementById('btnStart');
    const startTxt = startBtn ? String(startBtn.textContent || '').toUpperCase() : '';
    if (/REJOUER|REPRENDRE|POSTULER|JOUR \d+/.test(startTxt)) return false;
    return true;
  }

  function renderResumeControls() {
    if (isDuoChild || !saveHandler) return;
    const hasValidSave = Boolean(cachedSaveEntry && cachedSaveEntry.state);
    const shouldOffer = hasValidSave && !saveAlreadyResumedOrStarted;

    // 1. Bouton dans #overlay (écran titre)
    const ov = document.getElementById('overlay');
    const ovTarget = document.getElementById('overlayBox') || ov;
    if (ov && ovTarget) {
      if (!saveUiResumeWrap || !ovTarget.contains(saveUiResumeWrap)) {
        if (saveUiResumeWrap) saveUiResumeWrap.remove();
        saveUiResumeWrap = document.createElement('div');
        saveUiResumeWrap.className = 'arc-resume-wrap hidden';
        const btnRow = document.createElement('div');
        btnRow.className = 'arc-resume-btn-row';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'arc-btn-resume-save';
        btn.textContent = '▶ REPRENDRE LA PARTIE';
        btn.addEventListener('click', () => resumeSavedProgressNow());
        const btnReset = document.createElement('button');
        btnReset.type = 'button';
        btnReset.className = 'arc-btn-reset-save';
        btnReset.textContent = '↻ RESET LA PARTIE';
        btnReset.addEventListener('click', () => {
          saveAlreadyResumedOrStarted = true;
          clearSavedProgress();
          const rBtn = document.getElementById('btnRestart');
          if (rBtn) rBtn.click();
          else {
            const sBtn = document.getElementById('btnStart');
            if (sBtn) sBtn.click();
          }
        });
        btnRow.append(btn, btnReset);
        const meta = document.createElement('span');
        meta.className = 'arc-resume-meta';
        saveUiResumeWrap.append(btnRow, meta);
        const startBtn = ovTarget.querySelector('#btnStart');
        if (startBtn && startBtn.parentNode === ovTarget) {
          startBtn.insertAdjacentElement('afterend', saveUiResumeWrap);
        } else {
          ovTarget.appendChild(saveUiResumeWrap);
        }
      }
      const showInOverlay = shouldOffer && isOverlayInTitleMode();
      saveUiResumeWrap.classList.toggle('hidden', !showInOverlay);
      if (showInOverlay) {
        const metaEl = saveUiResumeWrap.querySelector('.arc-resume-meta');
        const infoParts = [];
        if (cachedSaveEntry.summary) infoParts.push(cachedSaveEntry.summary);
        const ageTxt = formatSaveAge(cachedSaveEntry.savedAt);
        if (ageTxt) infoParts.push(`Sauvegardé le ${ageTxt}`);
        metaEl.textContent = infoParts.join(' • ');
      }
    }

    // 2. Bannière de reprise au-dessus du terrain pour les jeux SANS overlay de départ (Sudoku, Pendu, RoBoulon...)
    const hasTitleOverlay = Boolean(ov && isOverlayInTitleMode());
    const stageEl = document.querySelector('.game-stage');
    if (stageEl) {
      if (!saveUiBanner) {
        saveUiBanner = document.createElement('div');
        saveUiBanner.className = 'arc-resume-banner hidden';
        const txtWrap = document.createElement('div');
        txtWrap.className = 'arc-resume-banner-text';
        const tStrong = document.createElement('strong');
        tStrong.textContent = 'PARTIE SAUVEGARDÉE DISPONIBLE';
        const tSub = document.createElement('span');
        txtWrap.append(tStrong, tSub);

        const act = document.createElement('div');
        act.className = 'arc-resume-banner-actions';
        const bRes = document.createElement('button');
        bRes.type = 'button';
        bRes.className = 'arc-btn-resume-save';
        bRes.style.padding = '8px 14px';
        bRes.style.fontSize = '0.68rem';
        bRes.textContent = '▶ REPRENDRE';
        bRes.addEventListener('click', () => resumeSavedProgressNow());

        const bDis = document.createElement('button');
        bDis.type = 'button';
        bDis.className = 'arc-btn-reset-save';
        bDis.style.padding = '8px 12px';
        bDis.style.fontSize = '0.64rem';
        bDis.textContent = '↻ RESET LA PARTIE';
        bDis.addEventListener('click', () => {
          saveAlreadyResumedOrStarted = true;
          clearSavedProgress();
          const rBtn = document.getElementById('btnRestart');
          if (rBtn) rBtn.click();
        });
        act.append(bRes, bDis);
        saveUiBanner.append(txtWrap, act);
        stageEl.insertAdjacentElement('beforebegin', saveUiBanner);
      }
      const showBanner = shouldOffer && !hasTitleOverlay;
      saveUiBanner.classList.toggle('hidden', !showBanner);
      if (showBanner) {
        const sub = saveUiBanner.querySelector('.arc-resume-banner-text span');
        const parts = [];
        if (cachedSaveEntry.summary) parts.push(cachedSaveEntry.summary);
        const ageTxt = formatSaveAge(cachedSaveEntry.savedAt);
        if (ageTxt) parts.push(`le ${ageTxt}`);
        sub.textContent = parts.join(' • ') || 'Reprends exactement où tu t\'étais arrêté !';
      }
    }

    // 3. Bouton rapide "REPRENDRE" dans .controls-bar tant que la sauvegarde n'a pas encore été reprise
    const cBar = document.querySelector('.controls-bar');
    if (cBar) {
      if (!saveUiCtrlBtn) {
        saveUiCtrlBtn = document.createElement('button');
        saveUiCtrlBtn.type = 'button';
        saveUiCtrlBtn.className = 'ctrl-btn arc-ctrl-resume hidden';
        saveUiCtrlBtn.textContent = '▶ REPRENDRE';
        saveUiCtrlBtn.setAttribute('data-tooltip', 'Reprendre ta partie sauvegardée');
        saveUiCtrlBtn.addEventListener('click', () => resumeSavedProgressNow());
        cBar.prepend(saveUiCtrlBtn);
      }
      saveUiCtrlBtn.classList.toggle('hidden', !shouldOffer);
    }
  }

  function resumeSavedProgressNow() {
    if (!saveHandler || !cachedSaveEntry || !cachedSaveEntry.state) return false;
    try {
      saveAlreadyResumedOrStarted = true;
      closeSmartPause(false);
      syncRestoredScoreForAntiCheat(cachedSaveEntry.score);
      lastTrustedInputAt = Date.now();
      trustedInputCount = Math.max(1, trustedInputCount + 1);
      saveHandler.restore(cachedSaveEntry.state, cachedSaveEntry);
      renderResumeControls();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function refreshCloudAndLocalSave() {
    if (isDuoChild || isOnlineRc || !gameSlug || gameSlug === 'horror-terminal') return;
    let best = getBestLocalSave();
    if (isLoggedInSync && privateScoreBridge && typeof privateScoreBridge.loadGameState === 'function') {
      try {
        const cloud = await privateScoreBridge.loadGameState(gameSlug);
        if (cloud && cloud.found && cloud.state_json) {
          const cloudTs = cloud.updated_at ? new Date(cloud.updated_at).getTime() : Date.now();
          const cloudEntry = {
            v: 1,
            gameId: gameSlug,
            savedAt: Number.isFinite(cloudTs) ? cloudTs : Date.now(),
            score: Number(cloud.score || 0),
            summary: String(cloud.summary || ''),
            ownerId: activeUserId || null,
            state: cloud.state_json
          };
          if (!best || cloudEntry.savedAt >= Number(best.savedAt || 0) - 2000) {
            best = cloudEntry;
            writeLocalSaveRaw(`${SAVE_DEVICE_PREFIX}${gameSlug}`, cloudEntry);
            if (activeUserId) writeLocalSaveRaw(`${SAVE_USER_PREFIX}${activeUserId}_${gameSlug}`, cloudEntry);
          }
        }
      } catch (_) {}
    }
    cachedSaveEntry = best;
    renderResumeControls();
  }

  window.ArcadaSave = Object.freeze({
    register(handler) {
      if (isDuoChild || !handler || typeof handler.capture !== 'function' || typeof handler.restore !== 'function') return;
      saveHandler = handler;
      cachedSaveEntry = getBestLocalSave();
      renderResumeControls();
      refreshCloudAndLocalSave();

      // Observer les réapparitions de #overlay (ex. retour écran titre ou Game Over auto-clear)
      const ov = document.getElementById('overlay');
      if (ov) {
        new MutationObserver(() => {
          if (ov.classList.contains('hidden')) {
            setEndGameSaveStatus(null, '');
            renderResumeControls();
            return;
          }
          const titleEl = document.getElementById('overlayTitle') || ov.querySelector('.overlay-title');
          const titleTxt = titleEl ? String(titleEl.textContent || '').toUpperCase() : '';
          if (/GAME OVER|ÉVASION STOPPÉE|PARTIE TERMIN|MORT AU COMBAT|VIRÉ|CHAUFFARD|INVASION|BLOQUÉ|ARRIVÉE|VICTOIRE|DÉFAITE|PERDU|MAT|PLACE :/.test(titleTxt)) {
            clearSavedProgress();
            if (!isLoggedInSync || isTwoPlayerActive()) {
              setEndGameSaveStatus('guest', isTwoPlayerActive() ? 'MODE 2J NON CLASSÉ' : 'MODE INVITÉ (NON SAUVEGARDÉ)');
            } else if (pendingCloudScore !== null || pendingByGameId.size > 0) {
              setEndGameSaveStatus('saving', 'SAUVEGARDE DU SCORE...');
              clearTimeout(scoreSubmitTimer);
              scoreSubmitTimer = null;
              flushCloudScoreSubmit();
            } else if (lastRewardMsgThisRun || endSaveToastShownThisRun || newRecordToastShownThisRun) {
              setEndGameSaveStatus(
                newRecordToastShownThisRun ? 'record' : 'saved',
                lastRewardMsgThisRun || (newRecordToastShownThisRun ? 'NOUVEAU RECORD' : 'SCORE ENREGISTRE')
              );
            }
            return;
          }
          renderResumeControls();
        }).observe(ov, { attributes: true, attributeFilter: ['class'] });
      }
    },
    save(stateObj, meta = {}) {
      if (isDuoChild || isTwoPlayerActive() || !stateObj) return;
      saveAlreadyResumedOrStarted = true;
      const entry = {
        v: 1,
        gameId: gameSlug,
        savedAt: Date.now(),
        score: Math.max(0, Math.round(Number(meta.score) || 0)),
        summary: String(meta.summary || '').trim().slice(0, 110),
        ownerId: activeUserId || null,
        state: stateObj
      };
      persistSaveEntry(entry, Boolean(meta.force));
      renderResumeControls();
    },
    clear() {
      clearSavedProgress();
    },
    captureNow(forceCloud = false) {
      return captureAndSaveNow(forceCloud);
    },
    hasSave() {
      return Boolean(cachedSaveEntry && cachedSaveEntry.state);
    },
    resumeNow: resumeSavedProgressNow
  });

  // Sauvegarde automatique périodique (3,5 s) + à la fermeture / changement d'onglet / déconnexion !
  if (!isDuoChild && gameSlug && gameSlug !== 'horror-terminal') {
    setInterval(() => {
      if (!document.hidden) captureAndSaveNow(false);
    }, 3500);
    window.addEventListener('beforeunload', () => { captureAndSaveNow(true); });
    window.addEventListener('pagehide', () => { captureAndSaveNow(true); });
    window.addEventListener('arcada-before-signout', (ev) => {
      const p = captureAndSaveNow(true);
      if (ev && ev.detail && Array.isArray(ev.detail.promises)) {
        ev.detail.promises.push(p);
      }
    });
  }

  // ==================== MENU PAUSE UNIVERSEL (ENTRÉE EN SOLO / J2, R EN DUO J1) ====================
  let smartPauseEl = null;
  let smartPauseOpen = false;
  let smartPauseGuard = false;
  const DUO_PARENT_ORIGIN = window.location.origin === 'null' ? '*' : window.location.origin;

  function isNativeGamePaused() {
    const bp = document.getElementById('btnPause');
    return Boolean(bp && /REPRENDRE/i.test(String(bp.textContent || '')));
  }

  function isGameOverlayVisible() {
    const ov = document.getElementById('overlay');
    if (!ov) return false;
    if (ov.classList.contains('hidden')) return false;
    return window.getComputedStyle(ov).display !== 'none';
  }

  function ensureSmartPauseUI() {
    if (smartPauseEl) return smartPauseEl;
    const host = document.querySelector('.game-stage') || document.body;
    const wrap = document.createElement('div');
    wrap.id = 'arcSmartPause';
    wrap.className = 'arc-smart-pause hidden';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');

    const keyLabel = (isDuoChild && duoPlayer === 'p1') ? 'R' : 'ENTRÉE';
    const card = document.createElement('div');
    card.className = 'arc-smart-pause-card';

    const title = document.createElement('h2');
    title.className = 'arc-smart-pause-title';
    title.textContent = isDuoChild
      ? (duoPlayer === 'p1' ? 'PAUSE — JOUEUR 1' : 'PAUSE — JOUEUR 2')
      : 'PAUSE';

    const sub = document.createElement('p');
    sub.className = 'arc-smart-pause-sub';
    sub.textContent = isDuoChild
      ? `Appuie sur ${keyLabel} pour reprendre ta partie, ou choisis une action ci-dessous.`
      : 'Ta partie est mise en pause et ta progression est sauvegardée automatiquement.';

    const actions = document.createElement('div');
    actions.className = 'arc-smart-pause-actions';

    const btnRes = document.createElement('button');
    btnRes.type = 'button';
    btnRes.className = 'arc-pause-btn arc-pause-btn-resume';
    btnRes.textContent = isOnlineMatch ? `REPRENDRE [${keyLabel}]` : `▶ REPRENDRE [${keyLabel}]`;
    btnRes.addEventListener('click', () => closeSmartPause(true));

    const btnRej = document.createElement('button');
    btnRej.type = 'button';
    btnRej.className = 'arc-pause-btn arc-pause-btn-restart';
    btnRej.textContent = '↻ RESET LA PARTIE';
    if (isOnlineMatch) btnRej.style.display = 'none';
    btnRej.addEventListener('click', () => {
      closeSmartPause(false);
      if (!isDuoChild) {
        saveAlreadyResumedOrStarted = true;
        clearSavedProgress();
      }
      const rBtn = document.getElementById('btnRestart');
      if (rBtn) rBtn.click();
    });

    // Controles exclusifs Chef de groupe en partie Online
    let btnHostRestart = null;
    let btnHostStop = null;
    let btnHostVillage = null;
    if (isOnlineMatch) {
      btnHostRestart = document.createElement('button');
      btnHostRestart.type = 'button';
      btnHostRestart.className = 'arc-pause-btn arc-pause-btn-resume';
      btnHostRestart.textContent = 'RELANCER LA PARTIE';
      btnHostRestart.style.display = 'none';
      btnHostRestart.addEventListener('click', () => {
        closeSmartPause(false);
        const sess = window.__arcActiveOnlineSession;
        if (sess && typeof sess.requestRematch === 'function') sess.requestRematch();
      });

      btnHostStop = document.createElement('button');
      btnHostStop.type = 'button';
      btnHostStop.className = 'arc-pause-btn arc-pause-btn-quit';
      btnHostStop.textContent = 'ARRETER LA PARTIE';
      btnHostStop.style.display = 'none';
      btnHostStop.addEventListener('click', () => {
        closeSmartPause(false);
        const sess = window.__arcActiveOnlineSession;
        if (sess && typeof sess.stopMatchForAll === 'function') sess.stopMatchForAll();
      });

      btnHostVillage = document.createElement('button');
      btnHostVillage.type = 'button';
      btnHostVillage.className = 'arc-pause-btn arc-pause-btn-restart';
      btnHostVillage.textContent = 'RETOURNER AU VILLAGE';
      btnHostVillage.style.display = 'none';
      btnHostVillage.addEventListener('click', () => {
        closeSmartPause(false);
        const sess = window.__arcActiveOnlineSession;
        if (sess && typeof sess.returnAllToLobby === 'function') sess.returnAllToLobby();
      });
    }

    const btnQuit = document.createElement('button');
    btnQuit.type = 'button';
    btnQuit.className = 'arc-pause-btn arc-pause-btn-quit';
    btnQuit.textContent = isOnlineMatch
      ? 'QUITTER'
      : 'QUITTER LA PARTIE';
    btnQuit.addEventListener('click', async () => {
      if (isDuoChild) {
        window.parent.postMessage({ type: 'arcada-duo-quit' }, DUO_PARENT_ORIGIN);
        return;
      }
      if (isOnlineMatch) {
        closeSmartPause(false);
        const sess = window.__arcActiveOnlineSession;
        if (sess && typeof sess.leaveMatchIndividually === 'function') {
          sess.leaveMatchIndividually();
          return;
        }
        if (onlineLobbyCode && window.ArcadaOnline && window.ArcadaOnline.markLobbyReturning) {
          window.ArcadaOnline.markLobbyReturning(onlineLobbyCode);
          window.location.href = `../../village.html?lobby=${encodeURIComponent(onlineLobbyCode)}&return=1`;
          return;
        }
        window.location.href = '../../online.html';
        return;
      }
      btnQuit.disabled = true;
      btnQuit.textContent = 'SAUVEGARDE...';
      try {
        await Promise.race([
          captureAndSaveNow(true),
          new Promise((r) => setTimeout(r, 600))
        ]);
      } catch (_) {}
      window.location.href = homeUrl;
    });

    function syncPauseHostControls() {
      if (!isOnlineMatch) return;
      const sess = window.__arcActiveOnlineSession;
      const amHost = Boolean(sess && typeof sess.getContext === 'function' && sess.getContext().isHost);
      if (btnHostRestart) btnHostRestart.style.display = amHost ? '' : 'none';
      if (btnHostStop) btnHostStop.style.display = amHost ? '' : 'none';
      if (btnHostVillage) btnHostVillage.style.display = amHost ? '' : 'none';
    }
    wrap._syncHostControls = syncPauseHostControls;
    if (isOnlineMatch) {
      window.addEventListener('arcada-online-role-sync', syncPauseHostControls);
    }

    if (isOnlineMatch) {
      actions.append(btnRes, btnHostRestart, btnHostStop, btnHostVillage, btnQuit);
    } else {
      actions.append(btnRes, btnRej, btnQuit);
    }
    syncPauseHostControls();
    card.append(title, sub, actions);
    wrap.appendChild(card);
    host.appendChild(wrap);
    smartPauseEl = wrap;
    return wrap;
  }

  function openSmartPause() {
    if (smartPauseOpen || gameSlug === 'horror-terminal') return;
    if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
      try { document.exitPointerLock(); } catch (_) {}
    }
    if (window.ArcadaAudio) window.ArcadaAudio.playSfx('pause');
    if (!isDuoChild) captureAndSaveNow(true);
    const bp = document.getElementById('btnPause');
    if (bp && !isNativeGamePaused() && !isOnlineMatch) {
      smartPauseGuard = true;
      try { bp.click(); } finally { smartPauseGuard = false; }
    }
    const ui = ensureSmartPauseUI();
    if (typeof ui._syncHostControls === 'function') ui._syncHostControls();
    ui.classList.remove('hidden');
    smartPauseOpen = true;
    try { window.dispatchEvent(new CustomEvent('arcada-pause-change', { detail: { paused: true } })); } catch (_) {}
  }

  function closeSmartPause(shouldResumeGame = true) {
    if (smartPauseOpen && shouldResumeGame && window.ArcadaAudio) window.ArcadaAudio.playSfx('resume');
    if (smartPauseEl) smartPauseEl.classList.add('hidden');
    smartPauseOpen = false;
    try { window.dispatchEvent(new CustomEvent('arcada-pause-change', { detail: { paused: false } })); } catch (_) {}
    if (shouldResumeGame) {
      const bp = document.getElementById('btnPause');
      if (bp && isNativeGamePaused()) {
        smartPauseGuard = true;
        try { bp.click(); } finally { smartPauseGuard = false; }
      }
    }
  }

  function handleStartPauseKey() {
    if (gameSlug === 'horror-terminal') return;
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    const endPop = document.getElementById('arcEndGamePopup');
    if (endPop) {
      endPop.remove();
      const sBtn = document.getElementById('btnStart');
      const rBtn = document.getElementById('btnRestart');
      if (sBtn && window.getComputedStyle(sBtn).display !== 'none') sBtn.click();
      else if (rBtn) rBtn.click();
      return;
    }
    if (smartPauseOpen) {
      closeSmartPause(true);
      return;
    }
    if (isNativeGamePaused()) {
      closeSmartPause(true);
      return;
    }
    if (isGameOverlayVisible()) {
      const startBtn = document.getElementById('btnStart');
      if (startBtn && window.getComputedStyle(startBtn).display !== 'none') {
        saveAlreadyResumedOrStarted = true;
        startBtn.click();
        return;
      }
      const restartBtn = document.getElementById('btnRestart');
      if (restartBtn) {
        saveAlreadyResumedOrStarted = true;
        restartBtn.click();
      }
      return;
    }
    // En pleine partie -> PAUSE avec menu Reprendre / Rejouer / Quitter
    openSmartPause();
  }

  // Synchronise automatiquement le menu Pause universel quand le joueur clique #btnPause ou appuie sur P
  window.addEventListener('DOMContentLoaded', () => {
    const bp = document.getElementById('btnPause');
    if (bp) {
      new MutationObserver(() => {
        if (smartPauseGuard) return;
        if (isNativeGamePaused()) {
          if (!smartPauseOpen) {
            if (!isDuoChild) captureAndSaveNow(true);
            ensureSmartPauseUI().classList.remove('hidden');
            smartPauseOpen = true;
          }
        } else if (smartPauseOpen) {
          if (smartPauseEl) smartPauseEl.classList.add('hidden');
          smartPauseOpen = false;
        }
      }).observe(bp, { childList: true, characterData: true, subtree: true });
    }

    // Met à jour automatiquement le texte d'aide "ENTRÉE : Rejouer" -> "ENTRÉE : Lancer / Pause"
    if (!isDuoChild) {
      document.querySelectorAll('.keys-help span').forEach((sp) => {
        if (/ENTR[ÉE]E/i.test(sp.textContent) && /Rejouer/i.test(sp.textContent)) {
          sp.innerHTML = '<strong>ENTRÉE :</strong> Lancer / Pause';
        }
      });
    }

    // Si le joueur démarre ou relance une nouvelle partie manuellement, cacher la bannière de reprise
    const startBtn = document.getElementById('btnStart');
    if (startBtn && !isDuoChild) {
      startBtn.addEventListener('click', () => {
        saveAlreadyResumedOrStarted = true;
        renderResumeControls();
      });
    }
    const restartBtn = document.getElementById('btnRestart');
    if (restartBtn && !isDuoChild) {
      restartBtn.addEventListener('click', () => {
        saveAlreadyResumedOrStarted = true;
        clearSavedProgress();
      });
    }
  });

  // Bloque TOUTES les touches de jeu pendant que le menu Pause est ouvert (même sur les jeux sans togglePause natif)
  window.addEventListener('keydown', (e) => {
    if (!smartPauseOpen) return;
    const isOwnResume = isDuoChild
      ? ((duoPlayer === 'p1' && e.code === 'KeyR') || (duoPlayer === 'p2' && (e.code === 'Enter' || e.code === 'NumpadEnter')))
      : (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape' || e.code === 'KeyP');
    if (isOwnResume) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea') return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true });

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
    const DUO_START_PAUSE_CODES = new Set(['KeyR', 'Enter', 'NumpadEnter']);

    function interceptForDuo(e) {
      if (isSynthetic) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;

      // Touche START / PAUSE propre à cette iframe (J1 = R, J2 = Entrée)
      const isOwnStartPause = (duoPlayer === 'p1' && e.code === 'KeyR') ||
        (duoPlayer === 'p2' && (e.code === 'Enter' || e.code === 'NumpadEnter'));
      if (isOwnStartPause) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.type === 'keydown' && !e.repeat) handleStartPauseKey();
        return;
      }

      // Touche directe appartenant à CETTE iframe (sans alias spécial) : 0 ms de latence !
      const isOwnDirectP1 = duoPlayer === 'p1' && P1_CODES.has(e.code) && e.code !== 'KeyE';
      const isOwnDirectP2 = duoPlayer === 'p2' && P2_CODES.has(e.code) && !['ShiftRight', 'Numpad0', 'KeyM', 'ControlRight'].includes(e.code);
      if (isOwnDirectP1 || isOwnDirectP2) {
        return;
      }

      if (P1_CODES.has(e.code) || P2_CODES.has(e.code) || DUO_START_PAUSE_CODES.has(e.code) || (!disableH && (e.key === 'h' || e.key === 'H'))) {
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
      if (e.data.type === 'arcada-duo-start-pause') {
        handleStartPauseKey();
        return;
      }
      if (e.data.type === 'arcada-duo-restart') {
        closeSmartPause(false);
        const restartBtn = document.getElementById('btnRestart');
        if (restartBtn) restartBtn.click();
        return;
      }
      if (e.data.type === 'arcada-duo-key') {
        isSynthetic = true;
        duoRelayInProgress = true;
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
          duoRelayInProgress = false;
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

  // ==================== MODE SOLO : CASIER SKINS, DUO (1v1 UNIQUEMENT), PLEIN ÉCRAN, RANGS & COMPTES ====================
  const controlsBar = document.querySelector('.controls-bar');
  const isNative1v1Game = ONE_V_ONE_GAMES.has(gameSlug) && !(document.body && document.body.dataset.noDuo === 'true');
  if (isNative1v1Game && controlsBar && !document.getElementById('btnMode2P')) {
    const duoLink = document.createElement('a');
    duoLink.href = `../duo.html?game=${encodeURIComponent(gameSlug)}`;
    duoLink.className = 'ctrl-btn btn-duo-mode';
    duoLink.textContent = 'DUO 2J (VS)';
    controlsBar.appendChild(duoLink);
  }

  // Modale Casier Skins du jeu (accessible sur CHAQUE page de jeu, Local & Online)
  function openGameSkinLockerModal() {
    if (!window.ArcadaShop || !gameSlug) return;
    const existing = document.getElementById('arcGameLockerModal');
    if (existing) existing.remove();

    const skins = window.ArcadaShop.getSkinsForGame(gameSlug);
    const backdrop = document.createElement('div');
    backdrop.id = 'arcGameLockerModal';
    backdrop.className = 'arc-modal-backdrop';

    const modal = document.createElement('div');
    modal.className = 'arc-modal arc-locker-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const head = document.createElement('div');
    head.className = 'arc-modal-head';
    const title = document.createElement('h2');
    title.className = 'arc-modal-title';
    title.textContent = `CASIER SKINS — ${gameSlug.toUpperCase()}`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-modal-close';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', () => backdrop.remove());
    head.append(title, closeBtn);

    const msgBox = document.createElement('div');
    const grid = document.createElement('div');
    grid.className = 'arc-locker-grid';

    function drawLocker() {
      grid.textContent = '';
      const owned = window.ArcadaShop.getOwnedSet();
      const eq = window.ArcadaShop.getEquipped();
      const curSkinId = (eq.game_skins && eq.game_skins[gameSlug]) || null;

      // Option skin par défaut
      const defCard = document.createElement('div');
      defCard.className = 'arc-locker-card' + (!curSkinId ? ' is-equipped' : '');
      const defNm = document.createElement('strong');
      defNm.textContent = 'CLASSIQUE (DÉFAUT)';
      const defDesc = document.createElement('span');
      defDesc.className = 'arc-locker-desc';
      defDesc.textContent = 'Apparence originale du jeu.';
      const defBtn = document.createElement('button');
      defBtn.type = 'button';
      defBtn.className = 'arc-btn arc-btn-xs ' + (!curSkinId ? '' : 'arc-btn-cyan');
      defBtn.textContent = !curSkinId ? 'ÉQUIPÉ' : 'ÉQUIPER';
      defBtn.disabled = !curSkinId;
      defBtn.addEventListener('click', async () => {
        await window.ArcadaShop.unequipCategory('game_skin', gameSlug);
        if (window.ArcadaSkinEngine) window.ArcadaSkinEngine.applyStageSkinAccent(gameSlug);
        drawLocker();
      });
      defCard.append(defNm, defDesc, defBtn);
      grid.appendChild(defCard);

      skins.forEach((sk) => {
        const isOwned = owned.has(sk.id);
        const isEq = curSkinId === sk.id;
        const rar = (window.ArcadaShop.RARITIES && window.ArcadaShop.RARITIES[sk.rarity]) || { label: 'COMMUN', color: '#94a3b8' };
        const card = document.createElement('div');
        card.className = 'arc-locker-card' + (isOwned ? ' is-owned' : '') + (isEq ? ' is-equipped' : '');
        card.style.setProperty('--rarity-color', rar.color);

        const cv = document.createElement('canvas');
        cv.className = 'arc-locker-cv';
        cv.width = 72;
        cv.height = 72;
        window.ArcadaShop.drawItemPreviewCanvas(cv, sk);

        const nm = document.createElement('strong');
        nm.textContent = sk.name;
        const rTag = document.createElement('span');
        rTag.className = 'arc-locker-rar';
        rTag.style.color = rar.color;
        rTag.textContent = isOwned ? `${rar.label} · POSSÉDÉ` : `${rar.label} · ${Number(sk.price).toLocaleString('fr-FR')} AC`;

        const btn = document.createElement('button');
        btn.type = 'button';
        if (isOwned) {
          btn.className = 'arc-btn arc-btn-xs ' + (isEq ? '' : 'arc-btn-cyan');
          btn.textContent = isEq ? 'ÉQUIPÉ' : 'ÉQUIPER';
          btn.disabled = isEq;
          btn.addEventListener('click', async () => {
            await window.ArcadaShop.equipItem(sk.id);
            if (window.ArcadaSkinEngine) window.ArcadaSkinEngine.applyStageSkinAccent(gameSlug);
            drawLocker();
          });
        } else {
          btn.className = 'arc-btn arc-btn-xs arc-btn-green';
          btn.textContent = `ACHETER ${Number(sk.price).toLocaleString('fr-FR')} AC`;
          btn.addEventListener('click', async () => {
            if (!window.ArcadaAuth || !window.ArcadaAuth.getState().user) {
              window.ArcadaAuth.openAuthModal('login');
              return;
            }
            const ok = await window.ArcadaAuth.confirmPixelModal({
              title: 'ACHAT SKIN',
              message: `Acheter "${sk.name}" pour ${Number(sk.price).toLocaleString('fr-FR')} AC ?`,
              confirmLabel: 'ACHETER',
              danger: false
            });
            if (!ok) return;
            try {
              await window.ArcadaShop.buyItem(sk.id);
              await window.ArcadaShop.equipItem(sk.id);
              if (window.ArcadaSkinEngine) window.ArcadaSkinEngine.applyStageSkinAccent(gameSlug);
              msgBox.innerHTML = `<div class="arc-alert arc-alert-success">${sk.name} acheté et équipé !</div>`;
              drawLocker();
            } catch (err) {
              msgBox.innerHTML = `<div class="arc-alert arc-alert-error">${String(err.message || 'Solde insuffisant')}</div>`;
            }
          });
        }
        card.append(cv, nm, rTag, btn);
        grid.appendChild(card);
      });
    }

    const foot = document.createElement('div');
    foot.className = 'arc-row-actions';
    foot.style.marginTop = '12px';
    const shopBtn = document.createElement('a');
    shopBtn.href = `../../boutique.html?game=${encodeURIComponent(gameSlug)}`;
    shopBtn.className = 'arc-btn arc-btn-cyan';
    shopBtn.textContent = 'OUVRIR TOUTE LA BOUTIQUE';
    foot.appendChild(shopBtn);

    modal.append(head, msgBox, grid, foot);
    backdrop.appendChild(modal);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
    document.body.appendChild(backdrop);
    drawLocker();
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

  function fitFullscreenCanvas() {
    const st = document.querySelector('.game-stage');
    if (!st) return;
    if (st.classList.contains('hangman-stage') || st.classList.contains('douane-stage') || st.classList.contains('sudoku-stage') || st.classList.contains('sr-stage')) {
      return;
    }
    const cv = st.querySelector(':scope > canvas');
    if (!cv) return;
    if (!isFullscreenActive()) {
      cv.style.width = '';
      cv.style.height = '';
      return;
    }
    const rect = st.getBoundingClientRect();
    const natW = Number(cv.width) || 800;
    const natH = Number(cv.height) || 600;
    if (rect.width < 20 || rect.height < 20 || natW <= 0 || natH <= 0) return;
    const scale = Math.min(rect.width / natW, rect.height / natH);
    cv.style.width = `${Math.max(1, Math.floor(natW * scale))}px`;
    cv.style.height = `${Math.max(1, Math.floor(natH * scale))}px`;
  }

  function syncFullscreenUI() {
    const active = isFullscreenActive();
    document.body.classList.toggle('is-fullscreen', active);
    if (fsStageBtn) {
      fsStageBtn.innerHTML = active ? exitIcon : enterIcon;
      fsStageBtn.setAttribute('data-tooltip', active ? 'Quitter le plein écran (Échap)' : 'Plein écran (F)');
    }
    if (fsCtrlBtn) {
      fsCtrlBtn.textContent = active ? 'QUITTER PLEIN ÉCRAN' : 'PLEIN ÉCRAN';
    }
    fitFullscreenCanvas();
    requestAnimationFrame(fitFullscreenCanvas);
    setTimeout(fitFullscreenCanvas, 120);
    try { window.dispatchEvent(new Event('resize')); } catch (_) {}
  }

  window.addEventListener('resize', fitFullscreenCanvas);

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
  window.__arcToggleGameFullscreen = toggleFullscreen;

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
    // Bouton RETOUR vers le choix des jeux directement à côté de PAUSE
    if (!isDuoChild && !controlsBar.querySelector('.btn-back-catalog')) {
      const backCatBtn = document.createElement('a');
      backCatBtn.href = homeUrl;
      backCatBtn.className = 'ctrl-btn btn-back-catalog';
      backCatBtn.textContent = '← RETOUR';
      backCatBtn.setAttribute('data-tooltip', 'Retour au choix des jeux (H)');
      const pauseBtnEl = controlsBar.querySelector('#btnPause');
      if (pauseBtnEl && pauseBtnEl.parentNode === controlsBar) {
        controlsBar.insertBefore(backCatBtn, pauseBtnEl);
      } else {
        controlsBar.insertBefore(backCatBtn, controlsBar.firstChild);
      }
    }
    if (!isDuoChild && gameSlug && gameSlug !== 'horror-terminal' && !controlsBar.querySelector('.btn-locker-ctrl')) {
      const lockerBtn = document.createElement('button');
      lockerBtn.type = 'button';
      lockerBtn.className = 'ctrl-btn btn-locker-ctrl';
      lockerBtn.textContent = 'CASIER';
      lockerBtn.setAttribute('data-tooltip', 'Choisir un skin pour ce jeu (Local & Online)');
      lockerBtn.addEventListener('click', openGameSkinLockerModal);
      controlsBar.appendChild(lockerBtn);
    }
    fsCtrlBtn = document.createElement('button');
    fsCtrlBtn.type = 'button';
    fsCtrlBtn.className = 'ctrl-btn btn-fs-ctrl';
    fsCtrlBtn.textContent = 'PLEIN ÉCRAN';
    fsCtrlBtn.setAttribute('data-tooltip', 'Activer le plein écran (F)');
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
  accCss.href = '../../css/account.css?v=36';
  document.head.appendChild(accCss);

  // Chargement des modules (Audio, Paramètres, Boutique/Skins, Amis & Manette Gamepad API + Tactile)
  if (!isDuoChild) {
    const audioSc = document.createElement('script');
    audioSc.src = '../../js/arcada-audio.js?v=3';
    audioSc.async = false;
    document.head.appendChild(audioSc);

    const shopSc = document.createElement('script');
    shopSc.src = '../../js/arcada-shop.js?v=4';
    shopSc.async = false;
    document.head.appendChild(shopSc);

    const friendsSc = document.createElement('script');
    friendsSc.src = '../../js/friends.js?v=4';
    friendsSc.async = false;
    document.head.appendChild(friendsSc);

    const setSc = document.createElement('script');
    setSc.src = '../../js/arcada-settings.js?v=5';
    setSc.async = false;
    document.head.appendChild(setSc);

    const gpSc = document.createElement('script');
    gpSc.src = `../../js/arcada-gamepad.js?v=2&ct=${encodeURIComponent(CTRL_BRIDGE_TOKEN)}`;
    gpSc.async = false;
    document.head.appendChild(gpSc);
  }

  // Construire immédiatement la barre de navigation unifiée (6 onglets : LOCAL + VILLAGE + ONLINE + BOUTIQUE + CLASSEMENT + SUCCÈS)
  let topbarStatusSlot = null;
  let topbarAccSlot = null;
  let topbarLbLink = null;
  const topbarInner = document.querySelector('.topbar-inner');
  const existingNav = topbarInner && topbarInner.querySelector('.topbar-nav');
  if (topbarInner && existingNav) {
    const navWrap = document.createElement('div');
    navWrap.className = 'nav-right';

    const navBar = document.createElement('nav');
    navBar.className = 'nav-links';
    navBar.setAttribute('aria-label', 'Navigation principale');

    const localLink = document.createElement('a');
    localLink.href = '../../index.html';
    localLink.className = 'nav-link' + (isOnlineMatch ? '' : ' active');
    localLink.textContent = 'LOCAL';

    const villageLink = document.createElement('a');
    villageLink.href = '../../village.html';
    villageLink.className = 'nav-link';
    villageLink.textContent = 'VILLAGE';

    const onlineLink = document.createElement('a');
    onlineLink.href = '../../online.html';
    onlineLink.className = 'nav-link' + (isOnlineMatch ? ' active' : '');
    onlineLink.textContent = 'ONLINE';

    const shopLink = document.createElement('a');
    shopLink.href = '../../boutique.html';
    shopLink.className = 'nav-link';
    shopLink.textContent = 'BOUTIQUE';

    const lbLink = document.createElement('a');
    const initRcTrackForNav = gameSlug === 'rc-racing' ? String(params.get('track') || '').toLowerCase() : '';
    const validRcNavTracks = new Set(['stade8', 'desert', 'neoncity', 'forest', 'clover', 'rainbow']);
    const navLbGame = gameSlug === 'rc-racing'
      ? (validRcNavTracks.has(initRcTrackForNav) ? `rc-racing-${initRcTrackForNav}` : 'rc-racing-stade8')
      : (DIFF_RANKED_GAMES.has(gameSlug) ? `${gameSlug}-${activeDiffKey}` : gameSlug);
    lbLink.href = `../../leaderboard.html?game=${encodeURIComponent(navLbGame)}`;
    lbLink.className = 'nav-link';
    lbLink.textContent = 'CLASSEMENT';
    topbarLbLink = lbLink;

    const succesLink = document.createElement('a');
    succesLink.href = '../../succes.html';
    succesLink.className = 'nav-link';
    succesLink.textContent = 'SUCCÈS';

    navBar.append(villageLink, localLink, onlineLink, shopLink, lbLink, succesLink);

    topbarStatusSlot = document.createElement('div');
    topbarStatusSlot.className = 'arc-status-group';

    topbarAccSlot = document.createElement('div');
    topbarAccSlot.className = 'nav-account-slot';

    navWrap.append(navBar, topbarStatusSlot, topbarAccSlot);
    existingNav.replaceWith(navWrap);
  }

  // Rappel Duo uniquement sur les jeux 1v1
  if (controlsBar && !UNRANKED_GAMES.has(gameSlug) && isNative1v1Game) {
    const duoNote = document.createElement('p');
    duoNote.className = 'duo-note-strip';
    duoNote.textContent = 'Mode 1v1 : les victoires classées contre l\'IA ou en Online font progresser ton rang et tes Arcoins.';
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
    titleLabel.textContent = DIFF_RANKED_GAMES.has(gameSlug)
      ? `RANGS DU JEU (${DIFF_LABELS[activeDiffKey] || 'MOYEN'}) :`
      : 'RANGS DU JEU :';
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

    const tiers = window.ArcadaRanks.TIERS.slice(1); // Bronze .. Apex .. Arcadien
    const isOneVOnePanel = ONE_V_ONE_GAMES.has(gameSlug);
    const capitalPts = window.ArcadaRanks.RECORD_CAPITAL_POINTS || [1000, 2500, 4500, 7000, 10000, 13000, 16000, 20000];
    const runPts = window.ArcadaRanks.SOLO_TIER_POINTS || [50, 100, 175, 250, 325, 400, 500, 600];
    const oneVOneMults = window.ArcadaRanks.ONE_V_ONE_MULTIPLIERS || [0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.8, 2.0];
    const cardRefs = tiers.map((t, idx) => {
      const thr = cfg.t[idx];
      const card = document.createElement('div');
      card.className = `rank-target-card tier-${t.id}`;

      const iconEl = document.createElement('span');
      iconEl.className = 'rank-target-icon';
      if (window.ArcadaRanks.createTierIconEl) {
        iconEl.appendChild(window.ArcadaRanks.createTierIconEl(t, 16));
      } else {
        iconEl.textContent = t.icon;
      }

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
        : (rankId === 'horror-terminal'
          ? (thr === 25 ? '25 / 25' : `${thr} ${thr > 1 ? 'codes' : 'code'}`)
          : (rankId === 'suika-merge'
            ? `${thr} ${thr > 1 ? 'pastèques' : 'pastèque'}`
            : (rankId === 'parking-jam'
              ? `${thr} ${thr > 1 ? 'casse-têtes' : 'casse-tête'}`
              : (isOneVOnePanel
                ? `${thr} ${thr > 1 ? 'victoires' : 'victoire'}`
                : `${Number(thr).toLocaleString('fr-FR')}+`))));

      const ptsEl = document.createElement('span');
      ptsEl.className = 'rank-target-pts';
      const acEl = document.createElement('span');
      acEl.className = 'rank-target-ac';
      const capStr = Number(capitalPts[idx] || 0).toLocaleString('fr-FR');
      const soloAcArr = (window.ArcadaRanks && window.ArcadaRanks.SOLO_ARCOINS_PER_GAME) || [50, 100, 150, 225, 300, 400, 500, 600];
      const soloRecAcArr = (window.ArcadaRanks && window.ArcadaRanks.SOLO_ARCOINS_NEW_RECORD) || [150, 300, 500, 800, 1200, 1800, 2500, 4000];
      if (isOneVOnePanel) {
        const m = Number(oneVOneMults[idx] || 0.5);
        const mStr = Number.isInteger(m) ? `${m}.0` : String(m);
        const winAc = Math.round(200 * m);
        const drawAc = Math.round(100 * m);
        ptsEl.textContent = `+${winAc} PTS / VICT (×${mStr})`;
        acEl.textContent = `+${winAc} AC / VICT`;
        card.setAttribute('data-tooltip', `Capital Record : ${capStr} PTS • Victoire : +${winAc} PTS & +${winAc} AC • Égalité : +${drawAc} PTS & +${drawAc} AC • Prime Nouveau Rang : +${Number(soloRecAcArr[idx] || 0).toLocaleString('fr-FR')} AC`);
      } else {
        const rStr = Number(runPts[idx] || 0).toLocaleString('fr-FR');
        const acRunVal = Number(soloAcArr[idx] || 50);
        const acRecVal = Number(soloRecAcArr[idx] || 150);
        ptsEl.textContent = `+${rStr} PTS / PARTIE`;
        acEl.textContent = `+${acRunVal} AC / PARTIE`;
        card.setAttribute('data-tooltip', `Capital Record : ${capStr} PTS • Par partie (≥15s) : +${rStr} PTS & +${acRunVal} AC • Prime Nouveau Record : +${acRecVal.toLocaleString('fr-FR')} AC`);
      }

      const chkEl = document.createElement('span');
      chkEl.className = 'rank-target-check';
      card.append(iconEl, nameEl, divEl, scEl, ptsEl, acEl, chkEl);
      grid.appendChild(card);
      return { tier: t, thr, card, chkEl };
    });

    panel.append(head, track, grid);
    // Si la scène est dans un conteneur multi-colonnes (ex. .robo-layout de RoBoulon),
    // placer les rangs EN BAS du conteneur pour garder les commandes bien à droite !
    const layoutWrap = stage.closest('.robo-layout');
    const anchorTarget = layoutWrap || stage;
    anchorTarget.insertAdjacentElement('afterend', panel);

    let lastRenderedTierId = null;
    let lastRenderedPct = -1;
    let lastRenderedUnlocked = -1;
    rankPanelUpdater = function (scoreVal) {
      const effectiveVal = isOneVOnePanel ? oneVOneWinsCount : scoreVal;
      const tier = isOneVOnePanel && window.ArcadaRanks.get1v1RankInfo
        ? window.ArcadaRanks.get1v1RankInfo(effectiveVal).tier
        : window.ArcadaRanks.getGameTier(activeRankGameId, effectiveVal);

      let unlockedCount = 0;
      let nextTarget = null;
      cardRefs.forEach((ref) => {
        const achieved = isOneVOnePanel
          ? (effectiveVal >= ref.thr)
          : (effectiveVal > 0 && (cfg.asc ? effectiveVal <= ref.thr : effectiveVal >= ref.thr));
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
        if (effectiveVal > 0) {
          stepFrac = cfg.asc
            ? Math.max(0, Math.min(1, (prevThr - effectiveVal) / Math.max(1, prevThr - nxtThr)))
            : Math.max(0, Math.min(1, (effectiveVal - prevThr) / Math.max(1, nxtThr - prevThr)));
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
          const achieved = isOneVOnePanel
            ? (effectiveVal >= ref.thr)
            : (effectiveVal > 0 && (cfg.asc ? effectiveVal <= ref.thr : effectiveVal >= ref.thr));
          ref.card.classList.toggle('unlocked', achieved);
          ref.card.classList.toggle('current', tier.id === ref.tier.id);
          ref.chkEl.textContent = achieved ? 'ATTEINT' : '';
        });

        nextSlot.innerHTML = '';
        if (unlockedCount >= cardRefs.length) {
          const doneTxt = document.createElement('span');
          doneTxt.style.color = '#facc15';
          doneTxt.textContent = 'RANG MAXIMUM ARCADIEN ATTEINT !';
          nextSlot.appendChild(doneTxt);
        } else {
          const nxtThr = nextTarget.thr;
          const lbl = document.createElement('span');
          lbl.textContent = 'PROCHAIN :';
          const val = document.createElement('span');
          val.style.color = '#facc15';
          val.textContent = cfg.asc
            ? `≤ ${window.ArcadaAuth.formatScore(nxtThr, 'cs', 'asc')}`
            : (activeRankGameId === 'horror-terminal'
              ? (nxtThr === 25 ? '25 / 25' : `${nxtThr} ${nxtThr > 1 ? 'codes' : 'code'}`)
              : (activeRankGameId === 'suika-merge'
                ? `${nxtThr} ${nxtThr > 1 ? 'pastèques' : 'pastèque'}`
                : (activeRankGameId === 'parking-jam'
                  ? `${nxtThr} ${nxtThr > 1 ? 'casse-têtes' : 'casse-tête'}`
                  : (isOneVOnePanel
                    ? `${nxtThr} ${nxtThr > 1 ? 'victoires' : 'victoire'}`
                    : `${Number(nxtThr).toLocaleString('fr-FR')}`))));
          nextSlot.append(lbl, window.ArcadaRanks.createBadgeEl(nextTarget.tier), val);
        }
      }
    };

    rankPanelUpdater(isOneVOnePanel ? oneVOneWinsCount : liveBestDisplayScore);
  }

  function buildInGameLeaderboardPanel(initialGameId) {
    if (!DIFF_RANKED_GAMES.has(gameSlug) || UNRANKED_GAMES.has(gameSlug) || isOnlineMatch || isDuoChild || !stage) return;
    const oldPanel = document.getElementById('arcInGameLbPanel');
    if (oldPanel) oldPanel.remove();

    if (!document.getElementById('arcInGameLbStyle')) {
      const st = document.createElement('style');
      st.id = 'arcInGameLbStyle';
      st.textContent = `
        .arc-ingame-lb {
          width: 100%;
          max-width: 960px;
          margin: 14px auto 0;
          padding: 14px 16px;
          background: #0d122b;
          border: 3px solid #2b3468;
          box-shadow: 0 5px 0 #050714;
          font-family: 'Silkscreen', monospace;
          color: #e2e8f0;
        }
        .arc-ingame-lb-head {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 10px;
          padding-bottom: 8px;
          border-bottom: 2px solid #222954;
        }
        .arc-ingame-lb-title {
          font-size: 0.72rem;
          color: #38bdf8;
          letter-spacing: 0.04em;
        }
        .arc-ingame-lb-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          align-items: center;
        }
        .arc-ingame-lb-tab {
          font-family: 'Silkscreen', monospace;
          font-size: 0.58rem;
          padding: 5px 10px;
          border: 2px solid #394485;
          background: #12183b;
          color: #cbd5e1;
          cursor: pointer;
          box-shadow: 2px 2px 0 #050714;
        }
        .arc-ingame-lb-tab:hover { border-color: #60a5fa; color: #fff; }
        .arc-ingame-lb-tab.active[data-diff="easy"] { background: #14532d; border-color: #4ade80; color: #bbf7d0; }
        .arc-ingame-lb-tab.active[data-diff="medium"] { background: #713f12; border-color: #facc15; color: #fef08a; }
        .arc-ingame-lb-tab.active[data-diff="hard"] { background: #831843; border-color: #ff1b7c; color: #fbcfe8; }
        .arc-ingame-lb-link {
          font-size: 0.56rem;
          color: #facc15;
          text-decoration: none;
          border: 2px solid #713f12;
          background: #1a1428;
          padding: 5px 9px;
          box-shadow: 2px 2px 0 #050714;
        }
        .arc-ingame-lb-link:hover { border-color: #facc15; color: #fef08a; }
        .arc-ingame-lb-rows {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .arc-ingame-lb-row {
          display: grid;
          grid-template-columns: 44px 1fr auto auto;
          align-items: center;
          gap: 10px;
          padding: 6px 10px;
          background: #121736;
          border: 2px solid #222954;
          font-size: 0.62rem;
        }
        .arc-ingame-lb-row.is-me {
          border-color: #38bdf8;
          background: #13254a;
        }
        .arc-ingame-lb-pos { color: #facc15; font-weight: 700; }
        .arc-ingame-lb-user {
          display: flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .arc-ingame-lb-score { color: #4ade80; font-weight: 700; }
        .arc-ingame-lb-empty {
          font-size: 0.6rem;
          color: #94a3c4;
          padding: 10px 4px;
          text-align: center;
        }
      `;
      document.head.appendChild(st);
    }

    const panel = document.createElement('section');
    panel.id = 'arcInGameLbPanel';
    panel.className = 'arc-ingame-lb';

    const head = document.createElement('div');
    head.className = 'arc-ingame-lb-head';

    const title = document.createElement('div');
    title.className = 'arc-ingame-lb-title';
    title.textContent = 'CLASSEMENT EN JEU PAR DIFFICULTÉ';

    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'arc-ingame-lb-tabs';

    let currentTabDiff = activeDiffKey;
    const fullLink = document.createElement('a');
    fullLink.className = 'arc-ingame-lb-link';
    fullLink.textContent = 'TOP COMPLET ›';

    const rowsBox = document.createElement('div');
    rowsBox.className = 'arc-ingame-lb-rows';

    const tabButtons = ['easy', 'medium', 'hard'].map((dKey) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arc-ingame-lb-tab' + (dKey === currentTabDiff ? ' active' : '');
      btn.dataset.diff = dKey;
      btn.textContent = DIFF_LABELS[dKey];
      btn.addEventListener('click', () => loadTab(dKey));
      tabsWrap.appendChild(btn);
      return btn;
    });
    tabsWrap.appendChild(fullLink);

    head.append(title, tabsWrap);
    panel.append(head, rowsBox);

    const anchor = document.getElementById('arcGameRanksPanel') || stage;
    anchor.insertAdjacentElement('afterend', panel);

    let reqSeq = 0;
    async function loadTab(dKey) {
      if (!VALID_DIFF_KEYS.has(dKey)) dKey = 'medium';
      currentTabDiff = dKey;
      const targetGid = `${gameSlug}-${dKey}`;
      tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.diff === dKey));
      title.textContent = `TOP 10 EN JEU — ${DIFF_LABELS[dKey]}`;
      fullLink.href = `../../leaderboard.html?game=${encodeURIComponent(targetGid)}`;
      rowsBox.innerHTML = '<div class="arc-ingame-lb-empty">Chargement du classement...</div>';

      const mySeq = ++reqSeq;
      if (!window.ArcadaAuth || typeof window.ArcadaAuth.getGameLeaderboard !== 'function') {
        rowsBox.innerHTML = '<div class="arc-ingame-lb-empty">Classement indisponible.</div>';
        return;
      }
      const rows = await window.ArcadaAuth.getGameLeaderboard(targetGid, 10);
      if (mySeq !== reqSeq) return;
      rowsBox.innerHTML = '';
      if (!rows || !rows.length) {
        const emp = document.createElement('div');
        emp.className = 'arc-ingame-lb-empty';
        emp.textContent = `Aucun record enregistré en difficulté ${DIFF_LABELS[dKey]} pour le moment.`;
        rowsBox.appendChild(emp);
        return;
      }
      const snap = window.ArcadaAuth.getState();
      const myUid = snap && snap.user ? snap.user.id : null;
      rows.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'arc-ingame-lb-row' + (myUid && r.user_id === myUid ? ' is-me' : '');

        const pos = document.createElement('span');
        pos.className = 'arc-ingame-lb-pos';
        const rk = Number(r.rank);
        pos.textContent = rk === 1 ? '1ER' : `${rk}E`;

        const user = document.createElement('div');
        user.className = 'arc-ingame-lb-user';
        if (window.ArcadaAuth.createFlagEl) user.appendChild(window.ArcadaAuth.createFlagEl(r.country_code, 'sm'));
        const nm = document.createElement('span');
        nm.textContent = r.username || 'JOUEUR';
        user.appendChild(nm);

        const tierWrap = document.createElement('div');
        if (window.ArcadaRanks) {
          const tier = window.ArcadaRanks.getGameTier(targetGid, r.best_score);
          tierWrap.appendChild(window.ArcadaRanks.createBadgeEl(tier));
        }

        const sc = document.createElement('span');
        sc.className = 'arc-ingame-lb-score';
        sc.textContent = window.ArcadaAuth.formatScore(r.best_score, r.score_unit, r.sort_order);

        row.append(pos, user, tierWrap, sc);
        rowsBox.appendChild(row);
      });
    }

    inGameLbRefresher = (gid) => {
      if (gid && gid.startsWith(`${gameSlug}-`)) {
        const dKey = gid.slice(gameSlug.length + 1);
        if (VALID_DIFF_KEYS.has(dKey)) {
          loadTab(dKey);
          return;
        }
      }
      loadTab(currentTabDiff);
    };

    const startDiff = (initialGameId && initialGameId.startsWith(`${gameSlug}-`))
      ? initialGameId.slice(gameSlug.length + 1)
      : activeDiffKey;
    loadTab(startDiff);
  }

  if (!window.__arcadaSpaceBgInit && !/[?&]duo=/.test(window.location.search || '') && !document.querySelector('script[src*="space-bg.js"]')) {
    const spaceBgScript = document.createElement('script');
    spaceBgScript.src = '../../js/space-bg.js?v=1';
    spaceBgScript.async = false;
    (document.head || document.documentElement).appendChild(spaceBgScript);
  }

  const authScript = document.createElement('script');
  authScript.src = `../../js/arcada-auth.js?v=54&bt=${encodeURIComponent(BRIDGE_TOKEN)}`;
  authScript.onload = () => {
    if (!window.ArcadaAuth) return;
    if (window.ArcadaSkinEngine && gameSlug) {
      setTimeout(() => window.ArcadaSkinEngine.applyStageSkinAccent(gameSlug), 120);
    }
    if (isOnlineRc || isOnlineMatch) window.dispatchEvent(new Event('arcada-online-auth-loaded'));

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
        pendingFinalFlag = false;
        trackCloudBest.clear();
        pendingByGameId.clear();
        pendingFinalByGameId.clear();
        sessionByGameId.clear();
        sessionInitPromises.clear();
        sessionRetryCounts.clear();
        lastSubmittedFinalSig = '';
        endSaveToastShownThisRun = false;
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
        const targetGid = getEffectiveRankGameId();
        ensureServerSession(targetGid);
        const txt = document.createElement('span');
        txt.id = 'arcCloudBestText';
        const diffSuffix = DIFF_RANKED_GAMES.has(gameSlug) ? ` [${DIFF_LABELS[activeDiffKey] || 'MOYEN'}]` : '';
        txt.textContent = `MODE SOLO CLASSÉ${diffSuffix} (${snap.profile.username}) — Tes meilleurs scores sont sauvegardés.`;
        const lbBtn = document.createElement('a');
        lbBtn.href = `../../leaderboard.html?game=${encodeURIComponent(targetGid)}`;
        lbBtn.className = 'arc-btn';
        lbBtn.textContent = 'VOIR LE TOP';
        banner.append(txt, lbBtn);

        if (ONE_V_ONE_GAMES.has(gameSlug) && typeof window.ArcadaAuth.getMy1v1Wins === 'function') {
          window.ArcadaAuth.getMy1v1Wins(gameSlug).then((cnt) => {
            oneVOneWinsCount = Math.max(0, Number(cnt || 0));
            if (typeof rankPanelUpdater === 'function') rankPanelUpdater(oneVOneWinsCount);
          }).catch(() => {});
        }

        window.ArcadaAuth.getMyBestScore(targetGid).then((bestVal) => {
          if (targetGid !== getEffectiveRankGameId()) return;
          const normalizedBest = (bestVal !== null && Number(bestVal) > 0) ? Number(bestVal) : null;
          if (normalizedBest !== null) {
            if (gameSlug === 'rc-racing') {
              trackCloudBest.set(targetGid, normalizedBest);
            } else if (DIFF_RANKED_GAMES.has(gameSlug)) {
              trackCloudBest.set(targetGid, normalizedBest);
              confirmedCloudScore = normalizedBest;
              runBaselineBest = Math.max(runBaselineBest, normalizedBest);
              syncBestHudEl(normalizedBest);
              if (ONE_V_ONE_GAMES.has(gameSlug)) {
                lastObservedScore = Math.max(lastObservedScore, normalizedBest);
                lastCheckpointValue = Math.max(lastCheckpointValue, normalizedBest);
              }
            } else {
              confirmedCloudScore = normalizedBest;
              runBaselineBest = Math.max(runBaselineBest, normalizedBest);
              syncBestHudEl(normalizedBest);
              if (gameSlug === 'horror-terminal') {
                lastObservedScore = Math.max(lastObservedScore, normalizedBest);
                lastCheckpointValue = Math.max(lastCheckpointValue, normalizedBest);
              }
            }
            window.dispatchEvent(new CustomEvent('arcada-cloud-best', {
              detail: { gameId: targetGid, diff: DIFF_RANKED_GAMES.has(gameSlug) ? activeDiffKey : null, best: normalizedBest }
            }));
            updateLiveRankScore(normalizedBest);
            const unit = gameSlug === 'rc-racing' ? 'cs'
              : (gameSlug === 'horror-terminal' ? 'codes'
                : (gameSlug === 'suika-merge' ? 'past'
                  : (gameSlug === 'parking-jam' ? 'puz'
                    : (ONE_V_ONE_GAMES.has(gameSlug) ? 'vict'
                      : (gameSlug === 'jetpack-joyride' ? 'pts'
                        : ((gameSlug === 'platformer' || gameSlug === 'roboulon') ? 'niv'
                          : (gameSlug === 'hangman' ? 'série' : 'pts')))))));
            const sort = gameSlug === 'rc-racing' ? 'asc' : 'desc';
            const labelScope = gameSlug === 'rc-racing'
              ? `CIRCUIT (${activeRcTrackName})`
              : (DIFF_RANKED_GAMES.has(gameSlug) ? `RECORD (${DIFF_LABELS[activeDiffKey] || 'MOYEN'})` : 'RECORD MONDIAL PERSO');
            txt.textContent = `${labelScope} — ${snap.profile.username} : ${window.ArcadaAuth.formatScore(normalizedBest, unit, sort)}`;
          } else {
            if (gameSlug === 'platformer' || DIFF_RANKED_GAMES.has(gameSlug)) {
              confirmedCloudScore = 0;
              runBaselineBest = 0;
              if (DIFF_RANKED_GAMES.has(gameSlug)) trackCloudBest.set(targetGid, 0);
            }
            window.dispatchEvent(new CustomEvent('arcada-cloud-best', {
              detail: { gameId: targetGid, diff: DIFF_RANKED_GAMES.has(gameSlug) ? activeDiffKey : null, best: 0 }
            }));
            if (gameSlug === 'rc-racing') {
              txt.textContent = `CIRCUIT (${activeRcTrackName}) — Aucun chrono mondial enregistré sur ce circuit.`;
            } else if (DIFF_RANKED_GAMES.has(gameSlug)) {
              txt.textContent = `DIFFICULTÉ (${DIFF_LABELS[activeDiffKey] || 'MOYEN'}) — Aucun record mondial enregistré sur ce niveau.`;
            }
          }
          if (gameSlug === 'horror-terminal') {
            const scEl = document.getElementById('scoreEl');
            const localCnt = scEl ? parseInt(String(scEl.textContent || '').replace(/[^0-9]/g, ''), 10) : 0;
            if (Number.isFinite(localCnt) && localCnt > 0 && (bestVal === null || localCnt > bestVal)) {
              lastObservedScore = Math.max(lastObservedScore, localCnt);
              updateLiveRankScore(localCnt);
              if (trustedInputCount < 1) trustedInputCount = 1;
              lastTrustedInputAt = Date.now();
              queueCloudScoreSubmit(localCnt, 'void_sync', false, true);
            }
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

    const RC_TRACK_LABELS = {
      stade8: 'GRAND STADE (EN 8)',
      desert: 'DÉSERT CANYON',
      neoncity: 'NÉON CITY',
      forest: 'FORÊT RALLYE',
      clover: 'ARÈNE TRÈFLE',
      rainbow: 'ROUTE ARC-EN-CIEL'
    };

    window.ArcadaAuth.onChange((snap) => {
      updateBanner(snap);
      refreshCloudAndLocalSave();
    });
    window.ArcadaAuth.ready().then((snap) => {
      const initTrackParam = (gameSlug === 'rc-racing') ? String(params.get('track') || '').toLowerCase() : '';
      const validTracks = new Set(['stade8', 'desert', 'neoncity', 'forest', 'clover', 'rainbow']);
      const initRcKey = validTracks.has(initTrackParam) ? initTrackParam : 'stade8';
      const initRcGid = `rc-racing-${initRcKey}`;
      if (gameSlug === 'rc-racing') {
        activeRcTrackName = RC_TRACK_LABELS[initRcKey] || 'GRAND STADE (EN 8)';
        if (topbarLbLink) topbarLbLink.href = `../../leaderboard.html?game=${encodeURIComponent(initRcGid)}`;
      } else if (DIFF_RANKED_GAMES.has(gameSlug)) {
        const initDiffGid = `${gameSlug}-${activeDiffKey}`;
        activeRankGameId = initDiffGid;
        if (topbarLbLink) topbarLbLink.href = `../../leaderboard.html?game=${encodeURIComponent(initDiffGid)}`;
      }
      if (!isOnlineRc && !isOnlineMatch) {
        const initPanelGid = gameSlug === 'rc-racing'
          ? initRcGid
          : (DIFF_RANKED_GAMES.has(gameSlug) ? `${gameSlug}-${activeDiffKey}` : gameSlug);
        buildGameRanksPanel(initPanelGid);
        if (DIFF_RANKED_GAMES.has(gameSlug)) {
          buildInGameLeaderboardPanel(initPanelGid);
        }
      }
      updateBanner(snap);
      refreshCloudAndLocalSave();
      if (pendingCloudScore !== null || pendingByGameId.size > 0) flushCloudScoreSubmit();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        captureAndSaveNow(true);
        if (pendingCloudScore !== null || pendingByGameId.size > 0) {
          flushCloudScoreSubmit();
        }
        // Mise en pause automatique si le joueur change d'onglet en pleine partie (zéro mort par surprise !)
        if (!isOnlineMatch && !isGameOverlayVisible() && !smartPauseOpen && !isNativeGamePaused() && document.getElementById('btnPause')) {
          openSmartPause();
        }
      }
    });
    window.addEventListener('pagehide', () => {
      if (pendingCloudScore !== null || pendingByGameId.size > 0) flushCloudScoreSubmit();
    });

    if (gameSlug === 'rc-racing' && !isOnlineRc) {
      onRcTrackChangeUiHook = (d) => {
        activeRcTrackName = RC_TRACK_LABELS[d.trackId] || d.trackId.toUpperCase();
        liveBestDisplayScore = Number(d.bestCs || 0);
        const trackGid = `rc-racing-${d.trackId}`;
        if (topbarLbLink) topbarLbLink.href = `../../leaderboard.html?game=${encodeURIComponent(trackGid)}`;
        buildGameRanksPanel(trackGid);
        if (d.training && banner) {
          banner.classList.remove('connected');
          banner.innerHTML = '';
          const txt = document.createElement('span');
          txt.textContent = 'MODE ENTRAÎNEMENT (∞) — Compte les tours à l\'infini sans comptabiliser dans le score/classement mondial.';
          banner.appendChild(txt);
        } else {
          updateBanner(window.ArcadaAuth.getState());
        }
      };
    }

    if (DIFF_RANKED_GAMES.has(gameSlug) && !isOnlineMatch && !isDuoChild) {
      onDiffChangeUiHook = (d, prevGid) => {
        const nextGid = `${gameSlug}-${activeDiffKey}`;
        const cachedBest = trackCloudBest.has(nextGid) ? Number(trackCloudBest.get(nextGid) || 0) : 0;
        const localBest = Math.max(0, Math.round(Number(d.best) || 0));
        const baseBest = Math.max(cachedBest, localBest);
        liveBestDisplayScore = baseBest;
        confirmedCloudScore = trackCloudBest.has(nextGid) ? cachedBest : null;
        runBaselineBest = baseBest;
        lastObservedScore = ONE_V_ONE_GAMES.has(gameSlug) ? baseBest : 0;
        lastCheckpointValue = lastObservedScore;
        lastCheckpointTimestamp = 0;
        newRecordToastShownThisRun = false;
        domTamperLocked = false;
        if (topbarLbLink) topbarLbLink.href = `../../leaderboard.html?game=${encodeURIComponent(nextGid)}`;
        if (prevGid !== nextGid && pendingByGameId.size > 0) {
          flushCloudScoreSubmit();
        }
        buildGameRanksPanel(nextGid);
        if (typeof inGameLbRefresher === 'function') {
          inGameLbRefresher(nextGid);
        } else {
          buildInGameLeaderboardPanel(nextGid);
        }
        updateBanner(window.ArcadaAuth.getState());
      };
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
        (gameSlug === 'pong' || gameSlug === 'air-hockey') ? ['rankedScoreEl'] :
        ['scoreEl'];

      let obsDebounce = null;
      let rotateSessionPending = false;
      function rotateRoundSessionSafely() {
        if (!isLoggedInSync || rotateSessionPending) return;
        rotateSessionPending = true;
        const doRotate = () => {
          rotateSessionPending = false;
          if (pendingCloudScore === null && pendingByGameId.size === 0) {
            ensureServerSession(getEffectiveRankGameId(), true);
          }
        };
        if ((pendingCloudScore !== null || pendingByGameId.size > 0) && !domTamperLocked) {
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
            domTamperLocked = false;
            markNewRunStarted();
            lastObservedScore = val === 1 ? 1 : 0;
            lastCheckpointValue = 0;
            lastCheckpointTimestamp = 0;
            resetRunTelemetry();
            runBaselineBest = Math.max(confirmedCloudScore || 0, liveBestDisplayScore || 0);
            newRecordToastShownThisRun = false;
            endSaveToastShownThisRun = false;
            lastSubmittedFinalSig = '';
            setEndGameSaveStatus(null, '');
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
          if (gameSlug === 'horror-terminal') {
            const initVal = parseInt(String(el.textContent || '').replace(/[^0-9]/g, ''), 10);
            if (Number.isFinite(initVal) && initVal > 0) {
              lastObservedScore = Math.max(lastObservedScore, initVal);
              updateLiveRankScore(initVal);
            }
          }
          new MutationObserver(scheduleRead).observe(el, { childList: true, characterData: true, subtree: true });
        }
      });

      const restartEl = document.getElementById('btnRestart');
      if (restartEl && gameSlug !== 'horror-terminal') {
        restartEl.addEventListener('click', () => {
          domTamperLocked = false;
          markNewRunStarted();
          resetRunTelemetry();
          runBaselineBest = Math.max(confirmedCloudScore || 0, liveBestDisplayScore || 0);
          resetRunQuietAccumulators(true);
          pendingFinalFlag = false;
          pendingFinalByGameId.clear();
          lastSubmittedFinalSig = '';
          setEndGameSaveStatus(null, '');
          if (lastObservedScore > 0 && !ONE_V_ONE_GAMES.has(gameSlug)) {
            lastObservedScore = 0;
            lastCheckpointValue = 0;
            lastCheckpointTimestamp = 0;
            rotateRoundSessionSafely();
          }
        });
      }

      const startElHook = document.getElementById('btnStart');
      if (startElHook && gameSlug !== 'horror-terminal') {
        startElHook.addEventListener('click', () => {
          domTamperLocked = false;
          markNewRunStarted();
          resetRunTelemetry();
          runBaselineBest = Math.max(confirmedCloudScore || 0, liveBestDisplayScore || 0);
          resetRunQuietAccumulators(true);
          pendingFinalFlag = false;
          pendingFinalByGameId.clear();
          lastSubmittedFinalSig = '';
          setEndGameSaveStatus(null, '');
          if (pendingCloudScore === null && pendingByGameId.size === 0) {
            ensureServerSession(getEffectiveRankGameId(), true);
          }
        });
      }

      // Observateur universel de fin de partie sur #overlay (garantit le crédit Score Mondial cumulatif Solo & 1v1 Local)
      const overlayEndObs = document.getElementById('overlay');
      if (overlayEndObs && gameSlug !== 'horror-terminal') {
        let wasOverlayHidden = overlayEndObs.classList.contains('hidden');
        new MutationObserver(() => {
          const isNowHidden = overlayEndObs.classList.contains('hidden');
          if (isNowHidden && !wasOverlayHidden) {
            wasOverlayHidden = true;
            markNewRunStarted();
            resetRunQuietAccumulators(true);
            pendingFinalFlag = false;
            pendingFinalByGameId.clear();
            setEndGameSaveStatus(null, '');
            return;
          }
          if (!isNowHidden && wasOverlayHidden) {
            wasOverlayHidden = false;
            const titleEl = document.getElementById('overlayTitle') || overlayEndObs.querySelector('.overlay-title');
            const subEl = document.getElementById('overlaySub') || overlayEndObs.querySelector('.overlay-sub');
            const fullTxt = `${titleEl ? titleEl.textContent : ''} ${subEl ? subEl.textContent : ''}`.toUpperCase();
            if (isTwoPlayerActive()) return;
            if (!isLoggedInSync) {
              if (/GAME OVER|ÉVASION STOPPÉE|PARTIE TERMIN|MORT AU COMBAT|VIRÉ|CHAUFFARD|INVASION|BLOQUÉ|ARRIVÉE|VICTOIRE|DÉFAITE|PERDU|MISSION ÉCHOUÉE|FIN DE PARTIE/.test(fullTxt)) {
                showEndGameSummaryPopup({ score: lastObservedScore, isGuest: true });
              }
              return;
            }

            if (ONE_V_ONE_GAMES.has(gameSlug) && !isOnlineMatch) {
              if (!oneVOneMatchAwardedThisRun) {
                if (/ÉGALIT|EGALIT|MATCH NUL|NULLE|\bPAT\b/.test(fullTxt)) {
                  submitLocal1v1Outcome('draw');
                } else if (/VICTOIRE|GAGN[ÉE]|CHAMPION|TU AS GAGN/.test(fullTxt)) {
                  submitLocal1v1Outcome('win');
                } else if (/DÉFAITE|DEFAITE|PERDU|GAME OVER|IA GAGNE|ORDINATEUR GAGNE/.test(fullTxt)) {
                  submitLocal1v1Outcome('loss');
                }
              }
            } else if (/GAME OVER|ÉVASION STOPPÉE|PARTIE TERMIN|MORT AU COMBAT|VIRÉ|CHAUFFARD|INVASION|BLOQUÉ|ARRIVÉE|VICTOIRE|DÉFAITE|PERDU|MISSION ÉCHOUÉE|FIN DE PARTIE/.test(fullTxt)) {
              if (lastObservedScore > 0 && !lastSubmittedFinalSig) {
                const targetGid = getEffectiveRankGameId();
                lastSubmittedFinalSig = `${targetGid}:${lastObservedScore}`;
                queueCloudScoreSubmit(lastObservedScore, 'overlay_game_over', false, true, true);
              } else if (lastRewardMsgThisRun) {
                setEndGameSaveStatus(newRecordToastShownThisRun ? 'record' : 'saved', lastRewardMsgThisRun);
              }
            }
          }
        }).observe(overlayEndObs, { attributes: true, attributeFilter: ['class'] });
      }
    }
  };
  document.head.appendChild(authScript);

  // Raccourcis globaux en mode solo : H = retour, F = plein écran, Échap = quitter plein écran, Entrée = rejouer
  window.addEventListener('keydown', (e) => {
    const modal = document.getElementById('arcAuthModal');
    if (modal && !modal.classList.contains('hidden')) return;
    const setModal = document.getElementById('arcSettingsModal');
    if (setModal && !setModal.classList.contains('hidden')) return;

    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    if (e.key === 'Escape') {
      if (smartPauseOpen) {
        e.preventDefault();
        closeSmartPause(true);
        return;
      }
      if (isFullscreenActive()) {
        exitFullscreen();
        return;
      }
      if (!isGameOverlayVisible() && document.getElementById('btnPause')) {
        e.preventDefault();
        openSmartPause();
        return;
      }
    }

    if (!disableH && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      toggleFullscreen();
      return;
    }

    if (!disableH && (e.key === 'h' || e.key === 'H')) {
      captureAndSaveNow(true);
      window.location.href = homeUrl;
      return;
    }

    if (disableH && e.key === 'Escape' && !isFullscreenActive()) {
      captureAndSaveNow(true);
      window.location.href = homeUrl;
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      handleStartPauseKey();
    }
  });

  // ==================== CONFINEMENT SOURIS (POINTER LOCK + FALLBACK CLAMPÉ) ====================
  (function initArcadaPointerLock() {
    const BLOCKED_SLUGS = new Set(['sketch-rush', 'chess']);
    const NO_AUTO_LOCK_SLUGS = new Set([
      'sketch-rush', 'chess', 'checkers', 'sudoku', 'hangman',
      '2048', 'douane-express', 'piano-tiles', 'horror-terminal'
    ]);
    let hasExplicitAttach = false;

    function safeExitPointerLock() {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        try { document.exitPointerLock(); } catch (_) {}
      }
    }

    function isAnyModalOpen() {
      if (smartPauseOpen) return true;
      const ids = ['arcAuthModal', 'arcSettingsModal', 'arcGameLockerModal', 'arcEndGamePopup', 'arcFriendsModal', 'arcAdminModal', 'arcConfirmModal'];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) return true;
      }
      return false;
    }

    window.addEventListener('arcada-pause-change', (ev) => {
      if (ev && ev.detail && ev.detail.paused) safeExitPointerLock();
    });

    function createPixelCursorEl(accentColor) {
      const wrap = document.createElement('div');
      wrap.className = 'arc-px-virtual-cursor';
      wrap.style.cssText = 'position:fixed;left:0;top:0;width:16px;height:16px;margin:-8px 0 0 -8px;pointer-events:none;z-index:9999;display:none;image-rendering:pixelated;';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '16');
      svg.setAttribute('height', '16');
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('shape-rendering', 'crispEdges');
      svg.setAttribute('aria-hidden', 'true');
      const col = accentColor || '#38bdf8';
      const rects = [
        [6, 0, 4, 6, '#050816'], [6, 10, 4, 6, '#050816'],
        [0, 6, 6, 4, '#050816'], [10, 6, 6, 4, '#050816'],
        [6, 6, 4, 4, '#050816'],
        [7, 1, 2, 4, '#ffffff'], [7, 11, 2, 4, '#ffffff'],
        [1, 7, 4, 2, '#ffffff'], [11, 7, 4, 2, '#ffffff'],
        [7, 7, 2, 2, col]
      ];
      rects.forEach(([rx, ry, rw, rh, fill]) => {
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        r.setAttribute('x', String(rx));
        r.setAttribute('y', String(ry));
        r.setAttribute('width', String(rw));
        r.setAttribute('height', String(rh));
        r.setAttribute('fill', fill);
        svg.appendChild(r);
      });
      wrap.appendChild(svg);
      document.body.appendChild(wrap);
      return wrap;
    }

    function getCanvasContentRect(canvas) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { left: rect.left, top: rect.top, width: 0, height: 0 };
      const cw = Number(canvas.width) || rect.width;
      const ch = Number(canvas.height) || rect.height;
      const fit = window.getComputedStyle(canvas).objectFit;
      if (fit === 'contain') {
        const canvasRatio = cw / ch;
        const boxRatio = rect.width / rect.height;
        if (boxRatio > canvasRatio) {
          const drawW = rect.height * canvasRatio;
          const offsetX = (rect.width - drawW) * 0.5;
          return { left: rect.left + offsetX, top: rect.top, width: drawW, height: rect.height };
        }
        const drawH = rect.width / canvasRatio;
        const offsetY = (rect.height - drawH) * 0.5;
        return { left: rect.left, top: rect.top + offsetY, width: rect.width, height: drawH };
      }
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    }

    window.ArcadaPointerLock = {
      exit: safeExitPointerLock,
      getContentRect: getCanvasContentRect,
      attach(canvas, opts = {}) {
        if (!canvas) return null;
        if (!opts.__autoFallback) hasExplicitAttach = true;
        const allowLock = !BLOCKED_SLUGS.has(gameSlug) && opts.lockOnClick !== false;
        const isActiveFn = typeof opts.isActive === 'function'
          ? opts.isActive
          : () => !isGameOverlayVisible();
        const onMove = typeof opts.onMove === 'function' ? opts.onMove : null;
        const onDown = typeof opts.onDown === 'function' ? opts.onDown : null;
        const onUp = typeof opts.onUp === 'function' ? opts.onUp : null;
        const onLockChange = typeof opts.onLockChange === 'function' ? opts.onLockChange : null;
        const showCursor = Boolean(opts.showCursor);
        const cursorColor = opts.cursorColor || '#38bdf8';
        const clampRect = opts.clampRect || null;

        let vx = canvas.width * 0.5;
        let vy = canvas.height * 0.5;
        let locked = false;
        let watchRaf = 0;
        let cursorEl = showCursor ? createPixelCursorEl(cursorColor) : null;

        function clampPos(nx, ny) {
          const minX = clampRect && Number.isFinite(clampRect.minX) ? clampRect.minX : 0;
          const maxX = clampRect && Number.isFinite(clampRect.maxX) ? clampRect.maxX : canvas.width;
          const minY = clampRect && Number.isFinite(clampRect.minY) ? clampRect.minY : 0;
          const maxY = clampRect && Number.isFinite(clampRect.maxY) ? clampRect.maxY : canvas.height;
          vx = Math.max(minX, Math.min(maxX, nx));
          vy = Math.max(minY, Math.min(maxY, ny));
        }

        function isGameActive() {
          if (isAnyModalOpen()) return false;
          try { return Boolean(isActiveFn()); } catch (_) { return false; }
        }

        function updateCursorOverlay() {
          if (!cursorEl) return;
          if (!locked || !isGameActive()) {
            cursorEl.style.display = 'none';
            return;
          }
          const rect = getCanvasContentRect(canvas);
          if (!rect.width || !rect.height) {
            cursorEl.style.display = 'none';
            return;
          }
          const sx = rect.left + (vx / canvas.width) * rect.width;
          const sy = rect.top + (vy / canvas.height) * rect.height;
          cursorEl.style.left = `${Math.round(sx)}px`;
          cursorEl.style.top = `${Math.round(sy)}px`;
          cursorEl.style.display = 'block';
        }

        function clientToCanvas(clientX, clientY) {
          const rect = getCanvasContentRect(canvas);
          if (!rect.width || !rect.height) return null;
          const sx = canvas.width / rect.width;
          const sy = canvas.height / rect.height;
          return {
            x: Math.max(0, Math.min(canvas.width, (clientX - rect.left) * sx)),
            y: Math.max(0, Math.min(canvas.height, (clientY - rect.top) * sy))
          };
        }

        function stopWatcher() {
          if (watchRaf) {
            cancelAnimationFrame(watchRaf);
            watchRaf = 0;
          }
        }

        function startWatcher() {
          if (watchRaf) return;
          const step = () => {
            if (!locked) {
              watchRaf = 0;
              return;
            }
            if (!isGameActive() || document.hidden) {
              safeExitPointerLock();
              watchRaf = 0;
              return;
            }
            updateCursorOverlay();
            watchRaf = requestAnimationFrame(step);
          };
          watchRaf = requestAnimationFrame(step);
        }

        function requestLock() {
          if (!allowLock || !isGameActive() || document.pointerLockElement === canvas) return;
          if (typeof canvas.requestPointerLock !== 'function') return;
          try {
            const res = canvas.requestPointerLock();
            if (res && typeof res.catch === 'function') res.catch(() => {});
          } catch (_) {}
        }

        function handleLockChange() {
          const nowLocked = document.pointerLockElement === canvas;
          if (nowLocked === locked) return;
          locked = nowLocked;
          if (locked) {
            if (!isGameActive()) {
              safeExitPointerLock();
              locked = false;
            } else {
              startWatcher();
              updateCursorOverlay();
            }
          } else {
            stopWatcher();
            if (cursorEl) cursorEl.style.display = 'none';
          }
          if (onLockChange) onLockChange(locked);
        }

        function handleLockedMouseMove(e) {
          if (!locked || document.pointerLockElement !== canvas) return;
          if (!isGameActive()) {
            safeExitPointerLock();
            return;
          }
          const rect = getCanvasContentRect(canvas);
          const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
          const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
          const rawDx = Math.max(-240, Math.min(240, Number(e.movementX) || 0));
          const rawDy = Math.max(-240, Math.min(240, Number(e.movementY) || 0));
          const dx = rawDx * scaleX;
          const dy = rawDy * scaleY;
          clampPos(vx + dx, vy + dy);
          updateCursorOverlay();
          if (onMove) onMove(vx, vy, { locked: true, dx, dy, event: e });
        }

        function handleWindowPointerMove(e) {
          if (locked) return;
          if (!isGameActive()) return;
          const pt = clientToCanvas(e.clientX, e.clientY);
          if (!pt) return;
          const dx = pt.x - vx;
          const dy = pt.y - vy;
          clampPos(pt.x, pt.y);
          if (onMove) onMove(vx, vy, { locked: false, dx, dy, event: e });
        }

        function handleCanvasPointerDown(e) {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (!isGameActive()) return;
          if (!locked) {
            const pt = clientToCanvas(e.clientX, e.clientY);
            if (pt) {
              clampPos(pt.x, pt.y);
              if (onMove) onMove(vx, vy, { locked: false, dx: 0, dy: 0, event: e });
            }
            if (e.pointerType === 'mouse' && allowLock) {
              requestLock();
            }
          }
          if (onDown) onDown(vx, vy, e);
        }

        function handleWindowPointerUp(e) {
          if (onUp) onUp(vx, vy, e);
        }

        function handleGameOverOrBlur() {
          if (locked) safeExitPointerLock();
        }

        document.addEventListener('pointerlockchange', handleLockChange);
        document.addEventListener('mousemove', handleLockedMouseMove);
        window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
        canvas.addEventListener('pointerdown', handleCanvasPointerDown);
        window.addEventListener('pointerup', handleWindowPointerUp);
        window.addEventListener('arcada-game-over', handleGameOverOrBlur);
        window.addEventListener('blur', handleGameOverOrBlur);
        document.addEventListener('visibilitychange', () => {
          if (document.hidden && locked) safeExitPointerLock();
        });

        return {
          getPos: () => ({ x: vx, y: vy }),
          setPos: (nx, ny) => { clampPos(nx, ny); updateCursorOverlay(); },
          isLocked: () => locked,
          lock: requestLock,
          unlock: safeExitPointerLock,
          sync: () => {
            if (locked && !isGameActive()) safeExitPointerLock();
            updateCursorOverlay();
          },
          drawCursor(ctx) {
            if (!ctx || !locked || !isGameActive()) return;
            const cx = Math.round(vx);
            const cy = Math.round(vy);
            ctx.fillStyle = '#050816';
            ctx.fillRect(cx - 2, cy - 9, 4, 6);
            ctx.fillRect(cx - 2, cy + 3, 4, 6);
            ctx.fillRect(cx - 9, cy - 2, 6, 4);
            ctx.fillRect(cx + 3, cy - 2, 6, 4);
            ctx.fillRect(cx - 2, cy - 2, 4, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx - 1, cy - 8, 2, 4);
            ctx.fillRect(cx - 1, cy + 4, 2, 4);
            ctx.fillRect(cx - 8, cy - 1, 4, 2);
            ctx.fillRect(cx + 4, cy - 1, 4, 2);
            ctx.fillStyle = cursorColor;
            ctx.fillRect(cx - 1, cy - 1, 2, 2);
          },
          destroy() {
            stopWatcher();
            if (locked) safeExitPointerLock();
            document.removeEventListener('pointerlockchange', handleLockChange);
            document.removeEventListener('mousemove', handleLockedMouseMove);
            window.removeEventListener('pointermove', handleWindowPointerMove);
            canvas.removeEventListener('pointerdown', handleCanvasPointerDown);
            window.removeEventListener('pointerup', handleWindowPointerUp);
            window.removeEventListener('arcada-game-over', handleGameOverOrBlur);
            window.removeEventListener('blur', handleGameOverOrBlur);
            if (cursorEl) {
              cursorEl.remove();
              cursorEl = null;
            }
          }
        };
      }
    };

    // Confinement automatique de la souris pour les jeux d'action canvas qui n'ont pas déjà un attach dédié
    if (!isDuoChild && gameSlug && !NO_AUTO_LOCK_SLUGS.has(gameSlug)) {
      window.setTimeout(() => {
        if (hasExplicitAttach) return;
        const cv = document.getElementById('gameCanvas') || document.querySelector('.game-stage canvas');
        if (!cv) return;
        window.ArcadaPointerLock.attach(cv, {
          __autoFallback: true,
          showCursor: false,
          lockOnClick: true
        });
      }, 650);
    }
  })();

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
