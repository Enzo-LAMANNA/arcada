// Arcada — Vague 4A : Mode Online, Lobby Village Privé à code & Synchronisation Matchs (Supabase Realtime Presence + Broadcast)
(function () {
  if (window.ArcadaOnline) return;

  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const CODE_LENGTH = 5;

  const RC_TRACKS = [
    { id: 'stade8', name: 'GRAND STADE (EN 8)' },
    { id: 'desert', name: 'DÉSERT CANYON' },
    { id: 'neoncity', name: 'NÉON CITY' },
    { id: 'forest', name: 'FORÊT RALLYE' },
    { id: 'clover', name: 'ARÈNE TRÈFLE' },
    { id: 'rainbow', name: 'ROUTE ARC-EN-CIEL' }
  ];

  const ONLINE_GAMES = [
    {
      id: 'chess',
      name: 'LES ÉCHECS',
      minPlayers: 2,
      maxPlayers: 2,
      playersLabel: '2 JOUEURS',
      tag: 'STRATÉGIE',
      desc: 'Duel tour par tour sur échiquier pixel art, roque, échec et mat synchronisés.',
      path: 'games/chess/index.html'
    },
    {
      id: 'checkers',
      name: 'LES DAMES',
      minPlayers: 2,
      maxPlayers: 2,
      playersLabel: '2 JOUEURS',
      tag: 'STRATÉGIE',
      desc: 'Prises obligatoires, rafales et Dames couronnées en duel temps réel.',
      path: 'games/checkers/index.html'
    },
    {
      id: 'pong',
      name: 'PONG',
      minPlayers: 2,
      maxPlayers: 2,
      playersLabel: '2 JOUEURS',
      tag: 'ARCADE VS',
      desc: 'Duel de raquettes en temps réel (Classique ou Super Pong, premier à 7 points).',
      path: 'games/pong/index.html',
      hasVariant: true
    },
    {
      id: 'snake',
      name: 'SNAKE DUEL',
      minPlayers: 2,
      maxPlayers: 2,
      playersLabel: '2 JOUEURS',
      tag: 'ARÈNE VS',
      desc: 'Affrontement dans l\'arène aux rochers : coupe la route à ton adversaire !',
      path: 'games/snake/index.html'
    },
    {
      id: 'rc-racing',
      name: 'RC RACING',
      minPlayers: 2,
      maxPlayers: 8,
      playersLabel: '2 À 8 JOUEURS',
      tag: 'COURSE',
      desc: 'Course arcade 3 tours en temps réel sur le circuit choisi par le Chef.',
      path: 'games/rc-racing/index.html',
      hasTrack: true
    }
  ];

  function getGameDef(gameId) {
    return ONLINE_GAMES.find((g) => g.id === String(gameId || '').toLowerCase()) || null;
  }

  function normalizeLobbyCode(raw) {
    return String(raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, CODE_LENGTH);
  }

  function isValidLobbyCode(code) {
    return /^[A-Z0-9]{5}$/.test(String(code || ''));
  }

  function generateLobbyCode() {
    let out = '';
    try {
      const bytes = new Uint8Array(CODE_LENGTH);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < CODE_LENGTH; i++) {
        out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      }
      return out;
    } catch (_) {
      for (let i = 0; i < CODE_LENGTH; i++) {
        out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      return out;
    }
  }

  function generateMatchId(lobbyCode) {
    const cleanLobby = normalizeLobbyCode(lobbyCode) || 'ARCDA';
    let suffix = '';
    try {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < 6; i++) suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    } catch (_) {
      suffix = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    }
    return `${cleanLobby}_${suffix}`;
  }

  function getStableGuestKey() {
    try {
      let key = window.sessionStorage.getItem('arcada_lobby_guest_id');
      if (!key || !/^g_[a-z0-9]{6,16}$/i.test(key)) {
        key = 'g_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
        window.sessionStorage.setItem('arcada_lobby_guest_id', key);
      }
      return key;
    } catch (_) {
      return 'g_' + Math.random().toString(36).slice(2, 10);
    }
  }

  function getSelfIdentity() {
    const st = (window.ArcadaAuth && typeof window.ArcadaAuth.getState === 'function')
      ? window.ArcadaAuth.getState()
      : { user: null, profile: null };
    if (st && st.user && st.user.id) {
      const uid = String(st.user.id);
      const prof = st.profile || {};
      const meta = st.user.user_metadata || {};
      const uname = prof.username || meta.username || (st.user.email ? String(st.user.email).split('@')[0] : 'JOUEUR');
      return {
        key: 'u_' + uid,
        userId: uid,
        username: String(uname || 'JOUEUR').slice(0, 20),
        avatarUrl: prof.avatar_url || null
      };
    }
    const gKey = getStableGuestKey();
    const shortTag = gKey.slice(-4).toUpperCase();
    return {
      key: gKey,
      userId: null,
      username: `INVITÉ_${shortTag}`,
      avatarUrl: null
    };
  }

  function markLobbyCreator(code) {
    try {
      window.sessionStorage.setItem(`arcada_lobby_creator_${normalizeLobbyCode(code)}`, String(Date.now()));
    } catch (_) {}
  }

  function isLobbyCreator(code) {
    try {
      return Boolean(window.sessionStorage.getItem(`arcada_lobby_creator_${normalizeLobbyCode(code)}`));
    } catch (_) {
      return false;
    }
  }

  function markLobbyReturning(code) {
    try {
      window.sessionStorage.setItem(`arcada_lobby_returning_${normalizeLobbyCode(code)}`, String(Date.now()));
    } catch (_) {}
  }

  function isLobbyReturning(code) {
    try {
      const ts = Number(window.sessionStorage.getItem(`arcada_lobby_returning_${normalizeLobbyCode(code)}`) || 0);
      return ts > 0 && (Date.now() - ts) < 10 * 60 * 1000;
    } catch (_) {
      return false;
    }
  }

  function saveMatchPayload(payload) {
    if (!payload || !payload.matchId) return;
    try {
      window.sessionStorage.setItem(`arcada_match_${payload.matchId}`, JSON.stringify(payload));
      if (payload.lobbyCode) {
        markLobbyReturning(payload.lobbyCode);
      }
    } catch (_) {}
  }

  function loadMatchPayload(matchId) {
    if (!matchId) return null;
    try {
      const raw = window.sessionStorage.getItem(`arcada_match_${matchId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || 'arc');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function createCrownSvg(size = 14) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 12 10');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('arc-crown-px');
    const rects = [
      [1, 1, 2, 2, '#facc15'], [5, 0, 2, 3, '#facc15'], [9, 1, 2, 2, '#facc15'],
      [1, 3, 10, 4, '#facc15'], [2, 3, 2, 2, '#fef08a'], [5, 1, 1, 2, '#fef9c3'],
      [1, 7, 10, 2, '#ca8a04'], [5, 4, 2, 2, '#ff1b7c'], [2, 5, 1, 1, '#38bdf8'],
      [9, 5, 1, 1, '#38bdf8']
    ];
    rects.forEach(([x, y, w, h, fill]) => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.appendChild(r);
    });
    return svg;
  }

  // Vérifie si un salon lobby:<CODE> existe (au moins 1 joueur présent dans la Presence)
  async function probeLobbyExists(rawCode, timeoutMs = 1500) {
    const code = normalizeLobbyCode(rawCode);
    if (!isValidLobbyCode(code)) {
      return { exists: false, count: 0, error: 'Code invalide : 5 caractères alphanumériques requis.' };
    }
    if (!window.ArcadaAuth) {
      return { exists: false, count: 0, error: 'Service Realtime indisponible.' };
    }
    try {
      await window.ArcadaAuth.ready();
    } catch (_) {}
    if (!window.ArcadaAuth.isConfigured || !window.ArcadaAuth.isConfigured()) {
      return { exists: false, count: 0, error: 'Connexion Supabase indisponible.' };
    }

    const probeKey = 'probe_' + Math.random().toString(36).slice(2, 10);
    const ch = window.ArcadaAuth.createRealtimeChannel(`lobby:${code}`, {
      config: { presence: { key: probeKey }, broadcast: { self: false } }
    });
    if (!ch) {
      return { exists: false, count: 0, error: 'Impossible d\'ouvrir le canal Realtime.' };
    }

    return new Promise((resolve) => {
      let settled = false;
      let timer = null;

      function finish(res) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try { window.ArcadaAuth.removeRealtimeChannel(ch); } catch (_) {}
        resolve(res);
      }

      function inspectPresence() {
        try {
          const st = ch.presenceState() || {};
          const realKeys = Object.keys(st).filter((k) => k !== probeKey && !k.startsWith('probe_'));
          if (realKeys.length > 0) {
            finish({ exists: true, count: realKeys.length, code });
            return true;
          }
        } catch (_) {}
        return false;
      }

      ch.on('presence', { event: 'sync' }, () => {
        inspectPresence();
      });

      timer = setTimeout(() => {
        if (!inspectPresence()) {
          finish({ exists: false, count: 0, code, error: `Le salon "${code}" est vide ou n'existe pas.` });
        }
      }, timeoutMs);

      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          inspectPresence();
          // Garde un court délai après SUBSCRIBED pour laisser arriver le snapshot Presence initial
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            if (!inspectPresence()) {
              finish({ exists: false, count: 0, code, error: `Le salon "${code}" est vide ou n'existe pas.` });
            }
          }, 950);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          finish({ exists: false, count: 0, code, error: 'Erreur de connexion au serveur temps réel.' });
        }
      });
    });
  }

  // ==================== GESTIONNAIRE DE MATCH EN LIGNE (match:<matchId>) ====================
  function getMatchParamsFromUrl() {
    const sp = new URLSearchParams(window.location.search);
    const matchId = String(sp.get('match') || '').trim();
    const lobbyCode = normalizeLobbyCode(sp.get('lobby') || '');
    if (!matchId) return null;
    return {
      matchId,
      lobbyCode,
      hostId: String(sp.get('host') || '').trim() || null,
      optVariant: sp.get('variant') || null,
      optTrack: sp.get('track') || null
    };
  }

  function injectMatchBarStylesOnce() {
    if (document.getElementById('arcOnlineMatchCss')) return;
    const st = document.createElement('style');
    st.id = 'arcOnlineMatchCss';
    st.textContent = `
      .arc-online-bar {
        width: 100%;
        max-width: 840px;
        margin: 0 auto 10px;
        padding: 9px 12px;
        background: #0c122d;
        border: 3px solid #38bdf8;
        box-shadow: 0 0 0 2px #050814, 0 5px 0 #050814;
        font-family: 'Silkscreen', monospace;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 12px;
        color: #f8fafc;
      }
      .arc-online-bar-left {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .arc-online-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 8px;
        font-size: 0.56rem;
        background: #141d45;
        border: 2px solid #2b3c78;
        color: #facc15;
      }
      .arc-online-dot {
        width: 8px;
        height: 8px;
        display: inline-block;
        background: #facc15;
        box-shadow: 0 0 0 1px #050814;
      }
      .arc-online-dot.is-ok { background: #4ade80; }
      .arc-online-dot.is-warn { background: #facc15; }
      .arc-online-dot.is-err { background: #f43f5e; }
      .arc-online-status {
        font-size: 0.58rem;
        color: #bae6fd;
      }
      .arc-online-status.is-err {
        color: #fda4af;
      }
      .arc-online-roster {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .arc-online-player-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 7px;
        font-size: 0.52rem;
        background: #090e24;
        border: 2px solid #334155;
        color: #e2e8f0;
      }
      .arc-online-player-chip.is-self {
        border-color: #4ade80;
        color: #bbf7d0;
      }
      .arc-online-player-chip.is-offline {
        border-color: #f43f5e;
        color: #fda4af;
        opacity: 0.72;
      }
      .arc-online-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .arc-online-btn {
        font-family: 'Silkscreen', monospace;
        font-size: 0.54rem;
        font-weight: 700;
        padding: 6px 10px;
        border: 2px solid #38bdf8;
        background: #13204d;
        color: #e0f2fe;
        cursor: pointer;
        box-shadow: 0 2px 0 #050814;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .arc-online-btn:hover {
        border-color: #facc15;
        color: #facc15;
        transform: translateY(-1px);
      }
      .arc-online-btn.is-gold {
        border-color: #facc15;
        background: #3d2c0b;
        color: #fef08a;
      }
      .arc-online-btn.is-green {
        border-color: #4ade80;
        background: #14432a;
        color: #dcfce7;
      }
      .arc-online-btn.is-pink {
        border-color: #ff1b7c;
        background: #42112b;
        color: #fbcfe8;
      }
      .arc-online-end-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
        margin-top: 8px;
      }
      .arc-online-end-actions.hidden {
        display: none;
      }
      .arc-online-end-btn {
        font-family: 'Silkscreen', monospace;
        font-size: 0.68rem;
        font-weight: 700;
        padding: 10px 14px;
        border: 3px solid #facc15;
        background: #1b2554;
        color: #fef08a;
        cursor: pointer;
        box-shadow: 3px 3px 0 #050814;
      }
      .arc-online-end-btn:hover {
        border-color: #ffffff;
        color: #ffffff;
        transform: translate(-1px, -1px);
      }
      .arc-online-end-btn.is-rematch {
        border-color: #4ade80;
        background: #14532d;
        color: #dcfce7;
      }
    `;
    document.head.appendChild(st);
  }

  function createMatchSession(options = {}) {
    const urlInfo = getMatchParamsFromUrl();
    if (!urlInfo) return null;

    injectMatchBarStylesOnce();

    const stored = loadMatchPayload(urlInfo.matchId) || {};
    const lobbyCode = urlInfo.lobbyCode || normalizeLobbyCode(stored.lobbyCode || '');
    const gameId = String(options.gameId || stored.gameId || '').toLowerCase();
    const minPlayers = Number(options.minPlayers || 2);
    const maxPlayers = Number(options.maxPlayers || 2);
    const matchOptions = Object.assign({}, stored.options || {});
    if (urlInfo.optVariant) matchOptions.variant = urlInfo.optVariant;
    if (urlInfo.optTrack) matchOptions.track = urlInfo.optTrack;

    let self = getSelfIdentity();
    let roster = Array.isArray(stored.players) ? stored.players.map((p, idx) => ({
      key: String(p.key || ''),
      userId: p.userId || null,
      username: String(p.username || `JOUEUR ${idx + 1}`),
      slot: typeof p.slot === 'number' ? p.slot : idx
    })) : [];
    let hostId = stored.hostId || urlInfo.hostId || (roster[0] ? roster[0].key : null);

    let channel = null;
    let subscribed = false;
    let destroyed = false;
    let presentKeys = new Set();
    let everSeenKeys = new Set();
    let matchStartedOnce = false;
    let opponentDisconnected = false;
    let redirecting = false;

    // UI Elements
    let barEl = null;
    let dotEl = null;
    let statusEl = null;
    let rosterEl = null;
    let endWrapEl = null;
    let endReturnBtn = null;
    let endRematchBtn = null;

    function resolveMySlot() {
      const idx = roster.findIndex((p) => p.key === self.key);
      if (idx >= 0) return roster[idx].slot;
      return -1;
    }

    function isHost() {
      if (hostId) return self.key === hostId;
      return resolveMySlot() === 0;
    }

    function isSpectator() {
      const s = resolveMySlot();
      return s < 0 || s >= maxPlayers;
    }

    function getActivePlayers() {
      return roster.filter((p) => p.slot >= 0 && p.slot < maxPlayers).sort((a, b) => a.slot - b.slot);
    }

    function getContext() {
      const active = getActivePlayers();
      return {
        matchId: urlInfo.matchId,
        lobbyCode,
        gameId,
        self,
        hostId,
        isHost: isHost(),
        mySlot: resolveMySlot(),
        isSpectator: isSpectator(),
        players: active,
        allPlayers: roster,
        presentKeys: new Set(presentKeys),
        options: matchOptions,
        opponentDisconnected,
        seed: hashString(urlInfo.matchId)
      };
    }

    function navigateBackToLobby() {
      if (redirecting) return;
      redirecting = true;
      if (lobbyCode) {
        markLobbyReturning(lobbyCode);
        window.location.href = `../../village.html?lobby=${encodeURIComponent(lobbyCode)}&return=1`;
      } else {
        window.location.href = '../../online.html';
      }
    }

    function returnAllToLobby() {
      if (channel && subscribed) {
        try {
          channel.send({
            type: 'broadcast',
            event: 'RETURN_LOBBY',
            payload: { lobbyCode, by: self.username, key: self.key }
          });
        } catch (_) {}
      }
      setTimeout(navigateBackToLobby, 120);
    }

    function requestRematch(extra = {}) {
      if (!channel || !subscribed) return;
      try {
        channel.send({
          type: 'broadcast',
          event: 'MATCH_REMATCH',
          payload: Object.assign({ by: self.username, key: self.key, at: Date.now() }, extra)
        });
      } catch (_) {}
      if (typeof options.onRematch === 'function') {
        options.onRematch({ by: self.username, key: self.key, local: true, ...extra }, getContext());
      }
    }

    function send(eventName, payload) {
      if (!channel || !subscribed || destroyed) return false;
      try {
        channel.send({
          type: 'broadcast',
          event: String(eventName),
          payload: Object.assign({ _from: self.key }, payload || {})
        });
        return true;
      } catch (_) {
        return false;
      }
    }

    function setStatus(text, kind = 'warn') {
      if (statusEl) {
        statusEl.textContent = text;
        statusEl.classList.toggle('is-err', kind === 'err');
      }
      if (dotEl) {
        dotEl.className = 'arc-online-dot ' + (kind === 'ok' ? 'is-ok' : (kind === 'err' ? 'is-err' : 'is-warn'));
      }
    }

    function renderRosterChips() {
      if (!rosterEl) return;
      rosterEl.textContent = '';
      const active = getActivePlayers();
      active.forEach((p, idx) => {
        const chip = document.createElement('span');
        const isOnline = presentKeys.has(p.key) || p.key === self.key;
        chip.className = 'arc-online-player-chip' +
          (p.key === self.key ? ' is-self' : '') +
          (!isOnline ? ' is-offline' : '');
        if (p.key === hostId) {
          chip.appendChild(createCrownSvg(11));
        }
        const rolePrefix = options.roleLabels && options.roleLabels[idx]
          ? `${options.roleLabels[idx]} : `
          : `J${idx + 1} : `;
        const nm = document.createElement('span');
        nm.textContent = rolePrefix + p.username + (p.key === self.key ? ' (TOI)' : '');
        chip.appendChild(nm);
        rosterEl.appendChild(chip);
      });
    }

    function mountUi() {
      const stage = document.querySelector('.game-stage');
      if (stage && !barEl) {
        barEl = document.createElement('div');
        barEl.className = 'arc-online-bar';
        barEl.id = 'arcOnlineMatchBar';

        const left = document.createElement('div');
        left.className = 'arc-online-bar-left';

        const pill = document.createElement('span');
        pill.className = 'arc-online-pill';
        dotEl = document.createElement('span');
        dotEl.className = 'arc-online-dot is-warn';
        const codeTxt = document.createElement('span');
        codeTxt.textContent = lobbyCode ? `SALON ${lobbyCode}` : 'MATCH ONLINE';
        pill.append(dotEl, codeTxt);

        statusEl = document.createElement('span');
        statusEl.className = 'arc-online-status';
        statusEl.textContent = 'Connexion au match...';

        left.append(pill, statusEl);

        rosterEl = document.createElement('div');
        rosterEl.className = 'arc-online-roster';

        const actions = document.createElement('div');
        actions.className = 'arc-online-actions';

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'arc-online-btn is-gold';
        backBtn.textContent = lobbyCode ? `SALON ${lobbyCode}` : 'QUITTER';
        backBtn.title = 'Ramener tout le groupe dans le salon Village';
        backBtn.addEventListener('click', () => returnAllToLobby());
        actions.appendChild(backBtn);

        barEl.append(left, rosterEl, actions);
        stage.insertAdjacentElement('beforebegin', barEl);
      }

      // Boutons fin de partie dans #overlay
      const ov = document.getElementById('overlay');
      const ovTarget = document.getElementById('overlayBox') || ov;
      if (ovTarget && !endWrapEl) {
        endWrapEl = document.createElement('div');
        endWrapEl.className = 'arc-online-end-actions hidden';
        endWrapEl.id = 'arcOnlineEndActions';

        endRematchBtn = document.createElement('button');
        endRematchBtn.type = 'button';
        endRematchBtn.className = 'arc-online-end-btn is-rematch';
        endRematchBtn.textContent = 'REVANCHE';
        endRematchBtn.addEventListener('click', () => requestRematch());

        endReturnBtn = document.createElement('button');
        endReturnBtn.type = 'button';
        endReturnBtn.className = 'arc-online-end-btn';
        endReturnBtn.textContent = lobbyCode
          ? `RETOUR AU SALON (${lobbyCode})`
          : 'RETOUR AU MODE ONLINE';
        endReturnBtn.addEventListener('click', () => returnAllToLobby());

        endWrapEl.append(endRematchBtn, endReturnBtn);
        ovTarget.appendChild(endWrapEl);
      }

      renderRosterChips();
    }

    function setEndActionsVisible(visible, allowRematch = true) {
      if (!endWrapEl) return;
      endWrapEl.classList.toggle('hidden', !visible);
      if (endRematchBtn) {
        endRematchBtn.style.display = (allowRematch && !opponentDisconnected && !isSpectator()) ? '' : 'none';
      }
    }

    function syncPresenceFromState(stateObj) {
      const nextPresent = new Set();
      const presenceEntries = [];
      Object.keys(stateObj || {}).forEach((k) => {
        const arr = stateObj[k];
        const info = Array.isArray(arr) ? arr[arr.length - 1] : null;
        if (!info) return;
        nextPresent.add(k);
        everSeenKeys.add(k);
        presenceEntries.push({
          key: k,
          userId: info.userId || null,
          username: String(info.username || 'JOUEUR'),
          joinedAt: Number(info.joinedAt || 0),
          slot: typeof info.slot === 'number' ? info.slot : -1
        });
      });
      nextPresent.add(self.key);
      everSeenKeys.add(self.key);

      // Si aucun roster pré-rempli (ex. lien partagé directement), reconstruire de façon déterministe
      if (roster.length === 0 && presenceEntries.length > 0) {
        presenceEntries.sort((a, b) => (a.joinedAt - b.joinedAt) || a.key.localeCompare(b.key));
        roster = presenceEntries.map((p, idx) => ({
          key: p.key,
          userId: p.userId,
          username: p.username,
          slot: idx
        }));
        if (!hostId && roster[0]) hostId = roster[0].key;
      }

      presentKeys = nextPresent;
      renderRosterChips();

      const active = getActivePlayers();
      const onlineActiveCount = active.filter((p) => presentKeys.has(p.key)).length;
      const missingActive = active.filter((p) => p.key !== self.key && !presentKeys.has(p.key));

      if (onlineActiveCount >= Math.min(minPlayers, Math.max(2, active.length))) {
        const wasDisc = opponentDisconnected;
        opponentDisconnected = false;
        matchStartedOnce = true;
        setStatus(isSpectator() ? 'SPECTATEUR EN DIRECT' : 'MATCH EN COURS (SYNCHRONISÉ)', 'ok');
        if (wasDisc && typeof options.onOpponentReconnect === 'function') {
          options.onOpponentReconnect(getContext());
        }
        if (typeof options.onReady === 'function') {
          options.onReady(getContext());
        }
      } else if (matchStartedOnce && missingActive.length > 0) {
        const hadJoined = missingActive.some((p) => everSeenKeys.has(p.key));
        if (hadJoined) {
          opponentDisconnected = true;
          const names = missingActive.map((p) => p.username).join(', ');
          setStatus(`${names} S'EST DÉCONNECTÉ`, 'err');
          setEndActionsVisible(true, false);
          if (typeof options.onOpponentDisconnect === 'function') {
            options.onOpponentDisconnect(missingActive[0], getContext());
          }
        }
      } else {
        setStatus(`EN ATTENTE DES JOUEURS (${onlineActiveCount}/${Math.max(minPlayers, active.length)})...`, 'warn');
      }

      if (typeof options.onPresenceChange === 'function') {
        options.onPresenceChange(getContext());
      }
    }

    async function connect() {
      mountUi();
      if (!window.ArcadaAuth) {
        setStatus('Service Realtime introuvable.', 'err');
        return;
      }
      try {
        await window.ArcadaAuth.ready();
      } catch (_) {}
      self = getSelfIdentity();
      if (!roster.some((p) => p.key === self.key) && roster.length < maxPlayers) {
        roster.push({ key: self.key, userId: self.userId, username: self.username, slot: roster.length });
      }
      if (!hostId && roster[0]) hostId = roster[0].key;
      renderRosterChips();

      const ch = window.ArcadaAuth.createRealtimeChannel(`match:${urlInfo.matchId}`, {
        config: { presence: { key: self.key }, broadcast: { self: false } }
      });
      if (!ch) {
        setStatus('Connexion Realtime impossible.', 'err');
        return;
      }
      channel = ch;

      ch.on('presence', { event: 'sync' }, () => {
        if (channel !== ch || destroyed) return;
        syncPresenceFromState(ch.presenceState() || {});
      });

      ch.on('broadcast', { event: 'MATCH_HELLO' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        if (!p || !Array.isArray(p.players)) return;
        if (roster.length === 0 || (p.hostId && p.hostId === p._from)) {
          roster = p.players.map((pl, idx) => ({
            key: String(pl.key || ''),
            userId: pl.userId || null,
            username: String(pl.username || `JOUEUR ${idx + 1}`),
            slot: typeof pl.slot === 'number' ? pl.slot : idx
          }));
          if (p.hostId) hostId = p.hostId;
          if (p.options && typeof p.options === 'object') Object.assign(matchOptions, p.options);
          renderRosterChips();
          syncPresenceFromState(ch.presenceState() || {});
        }
      });

      ch.on('broadcast', { event: 'RETURN_LOBBY' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        setStatus(`${(p && p.by) || 'Le groupe'} ramène tout le monde au salon...`, 'ok');
        if (typeof options.onReturnLobby === 'function') {
          try { options.onReturnLobby(p || {}, getContext()); } catch (_) {}
        }
        setTimeout(navigateBackToLobby, 120);
      });

      ch.on('broadcast', { event: 'MATCH_REMATCH' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        if (typeof options.onRematch === 'function') {
          options.onRematch(Object.assign({ local: false }, p || {}), getContext());
        }
      });

      const gameEvents = Array.isArray(options.events) ? options.events : ['move', 'state', 'input', 'tick', 'paddle', 'race_pos', 'race_finish', 'start'];
      gameEvents.forEach((evName) => {
        ch.on('broadcast', { event: evName }, (msg) => {
          if (channel !== ch || destroyed) return;
          const p = msg && msg.payload;
          if (!p || p._from === self.key) return;
          if (typeof options.onMessage === 'function') {
            options.onMessage(evName, p, getContext());
          }
        });
      });

      ch.subscribe((status) => {
        if (channel !== ch || destroyed) return;
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          try {
            ch.track({
              key: self.key,
              userId: self.userId,
              username: self.username,
              slot: resolveMySlot(),
              isHost: isHost(),
              joinedAt: Date.now()
            });
          } catch (_) {}
          if (isHost() && roster.length > 0) {
            send('MATCH_HELLO', {
              matchId: urlInfo.matchId,
              lobbyCode,
              hostId,
              players: roster,
              options: matchOptions
            });
          }
          if (typeof options.onConnected === 'function') {
            options.onConnected(getContext());
          }
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          subscribed = false;
          setStatus('CONNEXION INTERROMPUE...', 'err');
        }
      });
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      subscribed = false;
      if (channel && window.ArcadaAuth && window.ArcadaAuth.removeRealtimeChannel) {
        try { channel.untrack(); } catch (_) {}
        window.ArcadaAuth.removeRealtimeChannel(channel);
      }
      channel = null;
    }

    window.addEventListener('pagehide', destroy);

    const api = {
      connect,
      send,
      getContext,
      setStatus,
      setEndActionsVisible,
      requestRematch,
      returnAllToLobby,
      navigateBackToLobby,
      destroy,
      isSubscribed: () => subscribed
    };

    // Démarre dès que ArcadaAuth est prêt
    if (window.ArcadaAuth) {
      connect();
    } else {
      window.addEventListener('arcada-online-auth-loaded', connect, { once: true });
    }

    return api;
  }

  window.ArcadaOnline = Object.freeze({
    CODE_LENGTH,
    ONLINE_GAMES,
    RC_TRACKS,
    getGameDef,
    normalizeLobbyCode,
    isValidLobbyCode,
    generateLobbyCode,
    generateMatchId,
    getStableGuestKey,
    getSelfIdentity,
    markLobbyCreator,
    isLobbyCreator,
    markLobbyReturning,
    isLobbyReturning,
    saveMatchPayload,
    loadMatchPayload,
    hashString,
    createCrownSvg,
    probeLobbyExists,
    getMatchParamsFromUrl,
    createMatchSession
  });
})();
