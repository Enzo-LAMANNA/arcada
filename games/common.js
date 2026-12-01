(function () {
  const params = new URLSearchParams(window.location.search);
  const duoPlayer = params.get('duo'); // 'p1' | 'p2' | null
  const duoTheme = params.get('theme'); // 'blue' | 'red' | null
  const isDuoChild = Boolean(duoPlayer);

  const backLink = document.querySelector('[data-home-link]');
  const homeUrl = backLink ? backLink.getAttribute('href') : '../../index.html';
  const disableH = document.body && document.body.dataset.disableHShortcut === 'true';
  const allowDuo = !(document.body && document.body.dataset.noDuo === 'true');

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
    link.title = 'Retour au Dashboard Arcada';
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
      const parts = window.location.pathname.replace(/\\/g, '/').split('/');
      const slug = parts.length >= 2 ? parts[parts.length - 2] : '';
      if (controlsBar && slug) {
        const duoLink = document.createElement('a');
        duoLink.href = `../duo.html?game=${encodeURIComponent(slug)}`;
        duoLink.className = 'ctrl-btn btn-duo-mode';
        duoLink.textContent = 'DUO 2J (BLEU/ROUGE)';
        controlsBar.appendChild(duoLink);
      }
    }

    // Raccourcis globaux en mode solo : H = retour, Entrée = rejouer
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) {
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
