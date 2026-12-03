(function () {
  const params = new URLSearchParams(window.location.search);
  const duoPlayer = params.get('duo'); // 'p1' | 'p2' | null
  const duoTheme = params.get('theme'); // 'blue' | 'red' | null
  const isDuoChild = Boolean(duoPlayer);

  const pathParts = window.location.pathname.replace(/\\/g, '/').split('/');
  const gameSlug = pathParts.length >= 2 ? pathParts[pathParts.length - 2] : '';

  const backLink = document.querySelector('[data-home-link]');
  const homeUrl = backLink ? backLink.getAttribute('href') : '../../index.html';
  const disableH = document.body && document.body.dataset.disableHShortcut === 'true';
  const allowDuo = !(document.body && document.body.dataset.noDuo === 'true');

  // ==================== MODE INVITÉ STRICT & INTERCEPTION DES SCORES ====================
  // Exécuté AVANT le script inline du jeu : en Mode Invité (sans session Supabase),
  // aucun score n'est persisté dans localStorage. Une fois connecté (Solo uniquement),
  // les meilleurs scores sont synchronisés de façon sécurisée vers Supabase via RPC.
  const rawGetItem = Storage.prototype.getItem;
  const rawSetItem = Storage.prototype.setItem;

  function isSystemStorageKey(k) {
    return typeof k === 'string' && (k.startsWith('sb-') || k.startsWith('supabase.'));
  }

  function hasActiveSupabaseSessionSync() {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
          const val = rawGetItem.call(window.localStorage, k);
          if (val && val.includes('access_token')) return true;
        }
      }
    } catch (_) {}
    return false;
  }

  const sessionMemoryStore = new Map();
  let isLoggedInSync = hasActiveSupabaseSessionSync();
  let lastSubmittedScore = null;
  let scoreSubmitTimer = null;
  const UNRANKED_GAMES = new Set(['horror-terminal']);

  function queueCloudScoreSubmit(rawVal, keyHint) {
    if (isDuoChild || !gameSlug || UNRANKED_GAMES.has(gameSlug) || !isLoggedInSync) return;
    let numeric = Number(rawVal);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    // RC Racing stocke un chrono en secondes décimales -> converti en centièmes (plus petit = meilleur)
    if (gameSlug === 'rc-racing') {
      if (keyHint && !String(keyHint).includes('arcada_rc_best_')) return;
      numeric = Math.round(numeric * 100);
      if (numeric < 500) return;
      if (lastSubmittedScore !== null && numeric >= lastSubmittedScore) return;
    } else {
      numeric = Math.round(numeric);
      if (lastSubmittedScore !== null && numeric <= lastSubmittedScore) return;
    }

    lastSubmittedScore = numeric;
    clearTimeout(scoreSubmitTimer);
    scoreSubmitTimer = setTimeout(() => {
      if (window.ArcadaAuth && !window.ArcadaAuth.getState().isGuest) {
        window.ArcadaAuth.submitScore(gameSlug, lastSubmittedScore).then((res) => {
          if (res && res.is_new_best) {
            const b = document.getElementById('arcCloudBestText');
            if (b) b.textContent = `NOUVEAU RECORD MONDIAL PERSO ENREGISTRÉ !`;
          }
        }).catch(() => {});
      }
    }, 650);
  }

  Storage.prototype.getItem = function (key) {
    if (this === window.localStorage && !isSystemStorageKey(key)) {
      if (!isLoggedInSync || isDuoChild) {
        return sessionMemoryStore.has(key) ? sessionMemoryStore.get(key) : null;
      }
    }
    return rawGetItem.call(this, key);
  };

  Storage.prototype.setItem = function (key, value) {
    if (this === window.localStorage && !isSystemStorageKey(key)) {
      const strVal = String(value);
      if (!isLoggedInSync || isDuoChild) {
        // Mode Invité (ou Duo) : aucune persistance sur disque
        sessionMemoryStore.set(key, strVal);
        return;
      }
      rawSetItem.call(this, key, strVal);
      if (/best|record|score/i.test(String(key))) {
        queueCloudScoreSubmit(strVal, key);
      }
      return;
    }
    return rawSetItem.call(this, key, value);
  };

  // Injecter le logo Borne d'Arcade + rendre "ARCADA" cliquable vers le Dashboard en haut de chaque jeu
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

  // ==================== MODE DUO : THÈME BLEU / ROUGE & ROUTAGE CLAVIER ====================
  if (isDuoChild) {
    document.body.classList.add('duo-child', duoTheme === 'red' ? 'duo-red' : 'duo-blue');

    let isSynthetic = false;
    const P1_CODES = new Set(['KeyZ', 'KeyW', 'KeyQ', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyL']);
    const P2_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftRight', 'Numpad0', 'KeyM', 'ControlRight']);
    const DUO_RESTART_CODES = new Set(['KeyR', 'Enter', 'NumpadEnter']);

    function interceptForDuo(e) {
      if (isSynthetic) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;

      // Toujours relayer les touches vers la fenêtre Duo parente pour gérer les 2 joueurs simultanément
      if (P1_CODES.has(e.code) || P2_CODES.has(e.code) || DUO_RESTART_CODES.has(e.code) || (!disableH && (e.key === 'h' || e.key === 'H'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.parent.postMessage({
          type: 'arcada-duo-relay',
          eventType: e.type,
          code: e.code,
          key: e.key,
          repeat: e.repeat
        }, '*');
      }
    }

    window.addEventListener('keydown', interceptForDuo, true);
    window.addEventListener('keyup', interceptForDuo, true);

    window.addEventListener('message', (e) => {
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
            bubbles: true,
            cancelable: true
          });
          window.dispatchEvent(ev);
        } finally {
          isSynthetic = false;
        }
      }
    });

    // Lancer automatiquement le jeu si un bouton Start d'overlay est présent
    window.addEventListener('load', () => {
      setTimeout(() => {
        const startBtn = document.getElementById('btnStart');
        if (startBtn) startBtn.click();
      }, 150);
    });
  } else {
    // Mode Solo normal : ajouter automatiquement le bouton MODE DUO si le jeu le supporte
    if (allowDuo) {
      const controlsBar = document.querySelector('.controls-bar');
      if (controlsBar && gameSlug) {
        const duoLink = document.createElement('a');
        duoLink.href = `../duo.html?game=${encodeURIComponent(gameSlug)}`;
        duoLink.className = 'ctrl-btn btn-duo-mode';
        duoLink.textContent = 'DUO 2J (BLEU/ROUGE)';
        controlsBar.appendChild(duoLink);
      }
    }

    // Charger la couche Compte & Classement sur les pages de jeu Solo
    const accCss = document.createElement('link');
    accCss.rel = 'stylesheet';
    accCss.href = '../../css/account.css?v=3';
    document.head.appendChild(accCss);

    const authScript = document.createElement('script');
    authScript.src = '../../js/arcada-auth.js?v=3';
    authScript.onload = () => {
      if (!window.ArcadaAuth) return;

      // Ajouter lien CLASSEMENT + slot compte dans la topbar du jeu
      const topbarInner = document.querySelector('.topbar-inner');
      const existingNav = topbarInner && topbarInner.querySelector('.topbar-nav');
      if (topbarInner && existingNav) {
        const navWrap = document.createElement('div');
        navWrap.className = 'nav-right';
        const lbLink = document.createElement('a');
        lbLink.href = `../../leaderboard.html?game=${encodeURIComponent(gameSlug)}`;
        lbLink.className = 'topbar-nav';
        lbLink.textContent = 'CLASSEMENT';
        const accSlot = document.createElement('div');
        accSlot.className = 'nav-account-slot';
        existingNav.parentNode.insertBefore(navWrap, existingNav);
        navWrap.append(existingNav, lbLink, accSlot);
        window.ArcadaAuth.renderNavbarAccount(accSlot, { rootPrefix: '../../' });
      }

      // Bandeau discret Mode Invité / Connecté sous l'en-tête du jeu
      const gameHeader = document.querySelector('.game-header');
      let banner = null;
      if (gameHeader && !UNRANKED_GAMES.has(gameSlug)) {
        banner = document.createElement('div');
        banner.className = 'guest-game-banner';
        gameHeader.insertAdjacentElement('afterend', banner);
      }

      function updateBanner(snap) {
        isLoggedInSync = Boolean(snap.user);
        if (!banner) return;
        banner.innerHTML = '';
        if (snap.user && snap.profile) {
          banner.classList.add('connected');
          const txt = document.createElement('span');
          txt.id = 'arcCloudBestText';
          txt.textContent = `CONNECTÉ EN TANT QUE ${snap.profile.username.toUpperCase()} — Tes meilleurs scores sont enregistrés au classement mondial.`;
          const lbBtn = document.createElement('a');
          lbBtn.href = `../../leaderboard.html?game=${encodeURIComponent(gameSlug)}`;
          lbBtn.className = 'arc-btn';
          lbBtn.textContent = 'VOIR LE TOP';
          banner.append(txt, lbBtn);

          window.ArcadaAuth.getMyBestScore(gameSlug).then((cloudBest) => {
            if (cloudBest !== null) {
              lastSubmittedScore = cloudBest;
              const unit = gameSlug === 'rc-racing' ? 'cs' : 'pts';
              const sort = gameSlug === 'rc-racing' ? 'asc' : 'desc';
              txt.textContent = `RECORD MONDIAL PERSO (${snap.profile.username}) : ${window.ArcadaAuth.formatScore(cloudBest, unit, sort)}`;
            }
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
      window.ArcadaAuth.ready().then(updateBanner);

      // Observateur universel des éléments HUD de score pour les jeux qui n'écrivent pas dans localStorage
      if (!UNRANKED_GAMES.has(gameSlug) && gameSlug !== 'rc-racing') {
        const watchedIds =
          gameSlug === 'hangman' ? ['streakEl'] :
          gameSlug === 'platformer' ? ['levelEl'] :
          gameSlug === 'pong' ? ['scoreP1'] :
          ['scoreEl', 'bestEl'];

        const readAndSubmit = () => {
          if (!isLoggedInSync) return;
          for (const id of watchedIds) {
            const el = document.getElementById(id);
            if (!el) continue;
            const raw = String(el.textContent || '').replace(/[^0-9]/g, '');
            const val = parseInt(raw, 10);
            if (Number.isFinite(val) && val > 0) {
              queueCloudScoreSubmit(val, id);
            }
          }
        };

        watchedIds.forEach((id) => {
          const el = document.getElementById(id);
          if (el) {
            new MutationObserver(readAndSubmit).observe(el, { childList: true, characterData: true, subtree: true });
          }
        });
      }
    };
    document.head.appendChild(authScript);

    // Raccourcis globaux en mode solo : H = retour, Entrée = rejouer
    window.addEventListener('keydown', (e) => {
      const modal = document.getElementById('arcAuthModal');
      if (modal && !modal.classList.contains('hidden')) return;

      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (!disableH && (e.key === 'h' || e.key === 'H')) {
        window.location.href = homeUrl;
        return;
      }

      if (disableH && e.key === 'Escape' && !document.fullscreenElement) {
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
  }

  // Empêcher la barre Espace d'activer le dernier bouton cliqué
  document.addEventListener('click', (e) => {
    if (e.target && e.target.tagName === 'BUTTON') {
      e.target.blur();
    }
  });

  // Bouton plein écran discret sur la zone de jeu (en mode solo)
  const stage = document.querySelector('.game-stage');
  if (!stage || isDuoChild) return;

  const fsBtn = document.createElement('button');
  fsBtn.type = 'button';
  fsBtn.className = 'fullscreen-btn';
  fsBtn.title = 'Plein écran';
  fsBtn.setAttribute('aria-label', 'Basculer en plein écran');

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

  function updateFsIcon() {
    const active = document.fullscreenElement === stage;
    fsBtn.innerHTML = active ? exitIcon : enterIcon;
    fsBtn.title = active ? 'Quitter le plein écran' : 'Plein écran';
  }

  fsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (document.fullscreenElement === stage) {
      document.exitFullscreen().catch(() => {});
    } else if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    }
  });

  document.addEventListener('fullscreenchange', updateFsIcon);
  updateFsIcon();
  stage.appendChild(fsBtn);
})();
