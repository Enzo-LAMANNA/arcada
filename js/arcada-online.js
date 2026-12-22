// Arcada — Mode Online, Salon Privé (1–10 joueurs), Sous-matchs parallèles, Miniatures 16-bit & Économie Arcoins
(function () {
  if (window.ArcadaOnline) return;

  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const CODE_LENGTH = 5;
  const MAX_LOBBY_PLAYERS = 10;

  const RC_TRACKS = [
    { id: 'stade8', name: 'GRAND STADE (EN 8)' },
    { id: 'desert', name: 'DÉSERT CANYON' },
    { id: 'neoncity', name: 'NÉON CITY' },
    { id: 'forest', name: 'FORÊT RALLYE' },
    { id: 'clover', name: 'ARÈNE TRÈFLE' },
    { id: 'rainbow', name: 'ROUTE ARC-EN-CIEL' }
  ];

  const CLUCK_MODES = [
    { id: 'battle_royale', name: 'BATTLE ROYALE (LASER)' },
    { id: 'checkpoints', name: 'COURSE AUX CHECKPOINTS' }
  ];

  const ONLINE_GAMES = [
    {
      id: 'sketch-rush',
      name: 'SKETCH RUSH',
      minPlayers: 1,
      maxPlayers: 10,
      playersLabel: '2 À 10 JOUEURS',
      tag: 'DESSIN & DEVINETTE',
      exclusiveOnline: true,
      desc: 'Dessine un mot secret en pixel art en 60 s pendant que le salon devine dans le tchat dédié !',
      path: 'games/sketch-rush/index.html'
    },
    {
      id: 'cluck-dash',
      name: 'CLUCK DASH',
      minPlayers: 1,
      maxPlayers: 10,
      playersLabel: '1 À 10 JOUEURS',
      tag: 'POULET ROAD MULTI',
      exclusiveOnline: true,
      hasCluckMode: true,
      desc: 'Poulet Road élargi : Battle Royale face au laser rouge ou Course aux Checkpoints !',
      path: 'games/cluck-dash/index.html'
    },
    {
      id: 'crown-scramble',
      name: 'CROWN SCRAMBLE',
      minPlayers: 1,
      maxPlayers: 10,
      playersLabel: '1 À 10 JOUEURS',
      tag: 'ARÈNE ÉVOLUTIVE',
      exclusiveOnline: true,
      desc: 'Chasse à la couronne (+10 pts/s) sur arène 16-bit qui mute toutes les 15 s. Dash ou saute pour voler !',
      path: 'games/crown-scramble/index.html'
    },
    {
      id: 'rc-racing',
      name: 'RC RACING',
      minPlayers: 1,
      maxPlayers: 10,
      playersLabel: '1 À 10 JOUEURS',
      tag: 'COURSE',
      desc: 'Course arcade 3 tours sur le circuit choisi par le Chef avec podium complet et chrono 15 s.',
      path: 'games/rc-racing/index.html',
      hasTrack: true
    },
    {
      id: 'chess',
      name: 'LES ÉCHECS',
      minPlayers: 1,
      maxPlayers: 2,
      playersLabel: '1 À 2 JOUEURS',
      tag: 'STRATÉGIE',
      desc: 'Duel tour par tour sur échiquier pixel art (ou solo contre l\'IA en essai).',
      path: 'games/chess/index.html'
    },
    {
      id: 'checkers',
      name: 'LES DAMES',
      minPlayers: 1,
      maxPlayers: 2,
      playersLabel: '1 À 2 JOUEURS',
      tag: 'STRATÉGIE',
      desc: 'Prises obligatoires, rafales et Dames couronnées en duel temps réel ou solo IA.',
      path: 'games/checkers/index.html'
    },
    {
      id: 'pong',
      name: 'PONG',
      minPlayers: 1,
      maxPlayers: 2,
      playersLabel: '1 À 2 JOUEURS',
      tag: 'ARCADE VS',
      desc: 'Duel de raquettes en temps réel (Classique ou Super Pong, premier à 7 points).',
      path: 'games/pong/index.html',
      hasVariant: true
    },
    {
      id: 'brick-duel',
      name: 'BRICK DUEL 1V1',
      minPlayers: 1,
      maxPlayers: 2,
      playersLabel: '1 À 2 JOUEURS',
      tag: 'CASSE-BRIQUES VS',
      desc: 'Casse-briques 1v1 vertical à 2 balles simultanées, mur de briques central et vitesse croissante.',
      path: 'games/brick-duel/index.html'
    },
    {
      id: 'snake',
      name: 'SNAKE DUEL',
      minPlayers: 1,
      maxPlayers: 2,
      playersLabel: '1 À 2 JOUEURS',
      tag: 'ARÈNE VS',
      desc: 'Affrontement dans l\'arène aux rochers : coupe la route à ton adversaire ou à l\'IA !',
      path: 'games/snake/index.html'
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

  function isBotTestAdmin() {
    try {
      const self = getSelfIdentity();
      const uname = String((self && self.username) || '').trim().toLowerCase();
      if (uname === 'enzo') return true;
      if (window.ArcadaAuth && typeof window.ArcadaAuth.isAdmin === 'function' && window.ArcadaAuth.isAdmin(uname)) {
        return true;
      }
      if (window.ArcadaAuth && typeof window.ArcadaAuth.getState === 'function') {
        const st = window.ArcadaAuth.getState();
        const pName = String((st && st.profile && st.profile.username) || '').trim().toLowerCase();
        if (pName === 'enzo' || (typeof window.ArcadaAuth.isAdmin === 'function' && window.ArcadaAuth.isAdmin(pName))) {
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function getAdaptiveTickMs(playerCount) {
    const n = Number(playerCount) || 1;
    return n <= 3 ? 40 : 80;
  }

  function lerpAngle(a0, a1, alpha) {
    const d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    return a0 + d * alpha;
  }

  function createSnapshotBuffer(delayMs = 95, maxSnapshots = 4) {
    const buf = [];
    const maxLen = Math.max(2, Number(maxSnapshots) || 4);
    const delay = Math.max(20, Number(delayMs) || 95);

    function push(snap) {
      if (!snap || typeof snap !== 'object') return;
      const now = performance.now();
      const prev = buf.length > 0 ? buf[buf.length - 1] : null;
      const t = prev && now <= prev.t ? prev.t + 1 : now;
      buf.push({
        t,
        x: Number(snap.x || 0),
        y: Number(snap.y || 0),
        vx: Number(snap.vx || 0),
        vy: Number(snap.vy || 0),
        angle: Number(snap.angle || 0),
        state: snap.state !== undefined ? snap.state : null
      });
      while (buf.length > maxLen) buf.shift();
    }

    function sample(customRenderTime) {
      if (buf.length === 0) return null;
      if (buf.length === 1) return buf[0];
      const renderTime = typeof customRenderTime === 'number'
        ? customRenderTime
        : (performance.now() - delay);

      if (renderTime <= buf[0].t) {
        return buf[0];
      }
      const last = buf[buf.length - 1];
      if (renderTime >= last.t) {
        const extraSec = Math.min(0.08, Math.max(0, (renderTime - last.t) / 1000));
        return {
          t: renderTime,
          x: last.x + last.vx * extraSec,
          y: last.y + last.vy * extraSec,
          vx: last.vx,
          vy: last.vy,
          angle: last.angle,
          state: last.state
        };
      }
      for (let i = 0; i < buf.length - 1; i++) {
        const s0 = buf[i];
        const s1 = buf[i + 1];
        if (renderTime >= s0.t && renderTime <= s1.t) {
          const span = Math.max(1, s1.t - s0.t);
          const alpha = Math.max(0, Math.min(1, (renderTime - s0.t) / span));
          return {
            t: renderTime,
            x: s0.x + (s1.x - s0.x) * alpha,
            y: s0.y + (s1.y - s0.y) * alpha,
            vx: s0.vx + (s1.vx - s0.vx) * alpha,
            vy: s0.vy + (s1.vy - s0.vy) * alpha,
            angle: lerpAngle(s0.angle, s1.angle, alpha),
            state: alpha >= 0.5 ? s1.state : s0.state
          };
        }
      }
      return last;
    }

    function latest() {
      return buf.length > 0 ? buf[buf.length - 1] : null;
    }

    function reset() {
      buf.length = 0;
    }

    return { push, sample, latest, reset, get size() { return buf.length; } };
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

  // ==================== MINIATURES PIXEL ART 16-BIT (MODALE VILLAGE) ====================
  function drawSketchRushThumb(ctx, W, H) {
    ctx.fillStyle = '#0c122e';
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 16) {
      ctx.fillStyle = '#131c42';
      ctx.fillRect(x, 0, 2, H);
    }
    for (let y = 0; y < H; y += 16) {
      ctx.fillStyle = '#131c42';
      ctx.fillRect(0, y, W, 2);
    }
    // Chevalet bois pixel art
    ctx.fillStyle = '#78350f';
    ctx.fillRect(40, 152, 16, 36);
    ctx.fillRect(190, 152, 16, 36);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(114, 156, 16, 34);
    // Cadre toile pixel art
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(24, 16, 196, 140);
    ctx.fillStyle = '#070a18';
    ctx.fillRect(28, 20, 188, 132);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(32, 24, 180, 124);
    // Dessin pixel art d'une fusée sur la toile
    const p = 6;
    const ox = 86, oy = 38;
    const rocket = [
      '....rr....',
      '...rrrr...',
      '..rrrrrr..',
      '..rwwwwr..',
      '..rwccwr..',
      '..rwccwr..',
      '..rwwwwr..',
      '.rrwwwwrr.',
      'rrrwwwwrrr',
      'rr..yy..rr',
      '....oo....',
      '...oooo...'
    ];
    const pal = { r: '#ef4444', w: '#cbd5e1', c: '#38bdf8', y: '#facc15', o: '#f97316' };
    rocket.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx];
        if (pal[ch]) {
          ctx.fillStyle = pal[ch];
          ctx.fillRect(ox + rx * p, oy + ry * p, p, p);
        }
      }
    });
    // Étoiles dessinées autour
    ctx.fillStyle = '#facc15';
    ctx.fillRect(50, 44, 6, 6);
    ctx.fillRect(168, 56, 6, 6);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(56, 102, 8, 8);
    // Pinceau pixel art en train de peindre
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(156, 94, 8, 8);
    ctx.fillRect(164, 86, 8, 8);
    ctx.fillRect(172, 78, 8, 8);
    ctx.fillStyle = '#ff1b7c';
    ctx.fillRect(148, 102, 8, 8);
    // Palette de couleurs en bas
    const swatches = ['#ef4444', '#f97316', '#facc15', '#4ade80', '#38bdf8', '#a855f7', '#ff1b7c', '#1e293b'];
    swatches.forEach((c, i) => {
      ctx.fillStyle = '#050814';
      ctx.fillRect(32 + i * 22, 160, 18, 18);
      ctx.fillStyle = c;
      ctx.fillRect(34 + i * 22, 162, 14, 14);
    });
    // Colonne Tchat de devinettes à droite
    ctx.fillStyle = '#090f26';
    ctx.fillRect(230, 16, 78, 162);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(231, 17, 76, 160);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(236, 26, 66, 26);
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 10px Silkscreen, monospace';
    ctx.fillText('+100', 248, 43);
    ctx.fillStyle = '#1e2959';
    ctx.fillRect(236, 60, 66, 22);
    ctx.fillStyle = '#facc15';
    ctx.fillText('FUSÉE!', 240, 75);
    ctx.fillStyle = '#1e2959';
    ctx.fillRect(236, 90, 66, 22);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('+75', 252, 105);
    ctx.fillStyle = '#ff1b7c';
    ctx.fillRect(236, 146, 66, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('60s', 252, 161);
  }

  function drawCluckDashThumb(ctx, W, H) {
    // Bandes : herbe, route, rivière, rails, ligne d'arrivée
    ctx.fillStyle = '#166534';
    ctx.fillRect(0, 0, W, 38);
    // Checkered finish strip en haut
    for (let x = 0; x < W; x += 12) {
      ctx.fillStyle = (x / 12) % 2 === 0 ? '#ffffff' : '#090d1e';
      ctx.fillRect(x, 8, 12, 10);
      ctx.fillStyle = (x / 12) % 2 === 0 ? '#090d1e' : '#ffffff';
      ctx.fillRect(x, 18, 12, 10);
    }
    // Rivière bleue + rondins
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 38, W, 42);
    ctx.fillStyle = '#38bdf8';
    for (let x = 10; x < W; x += 48) ctx.fillRect(x, 44, 20, 4);
    const logs = [[24, 44, 68], [136, 44, 78], [248, 44, 60], [60, 60, 74], [190, 60, 82]];
    logs.forEach(([lx, ly, lw]) => {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(lx, ly, lw, 14);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lx + 4, ly + 2, lw - 8, 10);
    });
    // Route asphalte + voitures
    ctx.fillStyle = '#1e2438';
    ctx.fillRect(0, 80, W, 56);
    ctx.fillStyle = '#facc15';
    for (let x = 8; x < W; x += 32) ctx.fillRect(x, 106, 16, 4);
    // Voitures pixel art
    const cars = [
      { x: 32, y: 86, w: 38, col: '#ef4444' },
      { x: 186, y: 86, w: 46, col: '#38bdf8' },
      { x: 112, y: 114, w: 40, col: '#facc15' },
      { x: 252, y: 114, w: 42, col: '#a855f7' }
    ];
    cars.forEach((c) => {
      ctx.fillStyle = '#070a18';
      ctx.fillRect(c.x - 2, c.y - 2, c.w + 4, 20);
      ctx.fillStyle = c.col;
      ctx.fillRect(c.x, c.y, c.w, 16);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(c.x + 8, c.y + 3, 12, 10);
    });
    // Herbe basse + zone laser rouge qui avance
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 136, W, 54);
    // Poulets multicolores en course
    const chickens = [
      { x: 76, y: 132, body: '#ffffff', comb: '#ef4444' },
      { x: 146, y: 98, body: '#fde047', comb: '#ff1b7c' },
      { x: 214, y: 62, body: '#67e8f9', comb: '#f97316' },
      { x: 266, y: 130, body: '#fbcfe8', comb: '#ef4444' }
    ];
    chickens.forEach((ch) => {
      ctx.fillStyle = '#070a18';
      ctx.fillRect(ch.x - 2, ch.y - 2, 20, 20);
      ctx.fillStyle = ch.body;
      ctx.fillRect(ch.x, ch.y, 16, 16);
      ctx.fillStyle = ch.comb;
      ctx.fillRect(ch.x + 5, ch.y - 4, 6, 4);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(ch.x + 14, ch.y + 6, 5, 4);
      ctx.fillStyle = '#090d1e';
      ctx.fillRect(ch.x + 10, ch.y + 3, 3, 3);
    });
    // Zone laser rouge Battle Royale en bas
    ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.fillRect(0, 164, W, 26);
    ctx.fillStyle = '#ff1b7c';
    ctx.fillRect(0, 162, W, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 164, W, 2);
  }

  function drawCrownScrambleThumb(ctx, W, H) {
    ctx.fillStyle = '#0a0f28';
    ctx.fillRect(0, 0, W, H);
    // Dalles arène 16-bit
    for (let gy = 0; gy < H; gy += 24) {
      for (let gx = 0; gx < W; gx += 24) {
        ctx.fillStyle = ((gx / 24 + gy / 24) % 2 === 0) ? '#141e47' : '#10183a';
        ctx.fillRect(gx, gy, 24, 24);
      }
    }
    // Tapis roulants néon
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 78, 86, 30);
    ctx.fillStyle = '#38bdf8';
    for (let x = 36; x < 108; x += 18) {
      ctx.fillRect(x, 86, 6, 4);
      ctx.fillRect(x + 4, 90, 6, 6);
      ctx.fillRect(x, 96, 6, 4);
    }
    // Murs coulissants dorés/cyan
    ctx.fillStyle = '#33417a';
    ctx.fillRect(204, 26, 20, 74);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(204, 26, 20, 6);
    // Portails néon
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(26, 22, 26, 26);
    ctx.fillStyle = '#cffafe';
    ctx.fillRect(32, 28, 14, 14);
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(266, 134, 26, 26);
    ctx.fillStyle = '#fce7f3';
    ctx.fillRect(272, 140, 14, 14);

    // Halo doré du porteur de couronne au centre
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.fillRect(122, 54, 72, 72);
    // Porteur (centre)
    ctx.fillStyle = '#070a18';
    ctx.fillRect(144, 78, 28, 28);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(147, 81, 22, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(151, 86, 5, 5);
    ctx.fillRect(160, 86, 5, 5);
    // Grande couronne 16-bit au-dessus
    ctx.fillStyle = '#facc15';
    ctx.fillRect(144, 62, 28, 12);
    ctx.fillRect(144, 54, 6, 8);
    ctx.fillRect(155, 50, 6, 12);
    ctx.fillRect(166, 54, 6, 8);
    ctx.fillStyle = '#ff1b7c';
    ctx.fillRect(156, 66, 4, 4);
    // Poursuivants en dash
    ctx.fillStyle = '#ff1b7c';
    ctx.fillRect(92, 124, 22, 22);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(72, 130, 16, 4);
    ctx.fillRect(64, 138, 20, 4);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(228, 108, 22, 22);
    ctx.fillStyle = '#facc15';
    ctx.font = '700 11px Silkscreen, monospace';
    ctx.fillText('+10/s', 136, 152);
  }

  function renderGameThumb(canvas, gameId) {
    if (!canvas) return;
    const W = canvas.width || 320;
    const H = canvas.height || 190;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const id = String(gameId || '').toLowerCase();
    if (id === 'sketch-rush') {
      drawSketchRushThumb(ctx, W, H);
      return;
    }
    if (id === 'cluck-dash') {
      drawCluckDashThumb(ctx, W, H);
      return;
    }
    if (id === 'crown-scramble') {
      drawCrownScrambleThumb(ctx, W, H);
      return;
    }
    if (typeof window.renderGameThumbnail === 'function') {
      window.renderGameThumbnail(canvas, id);
      return;
    }
    ctx.fillStyle = '#0c122e';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#facc15';
    ctx.font = '700 18px Silkscreen, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(id.toUpperCase(), W / 2, H / 2);
    ctx.textAlign = 'left';
  }

  // Vérifie si un salon lobby:<CODE> existe (1 à 10 joueurs présents dans la Presence)
  async function probeLobbyExists(rawCode, timeoutMs = 1500) {
    const code = normalizeLobbyCode(rawCode);
    if (!isValidLobbyCode(code)) {
      return { exists: false, count: 0, full: false, error: 'Code invalide : 5 caractères alphanumériques requis.' };
    }
    if (!window.ArcadaAuth) {
      return { exists: false, count: 0, full: false, error: 'Service Realtime indisponible.' };
    }
    try {
      await window.ArcadaAuth.ready();
    } catch (_) {}
    if (!window.ArcadaAuth.isConfigured || !window.ArcadaAuth.isConfigured()) {
      return { exists: false, count: 0, full: false, error: 'Connexion Supabase indisponible.' };
    }

    const probeKey = 'probe_' + Math.random().toString(36).slice(2, 10);
    const ch = window.ArcadaAuth.createRealtimeChannel(`lobby:${code}`, {
      config: { presence: { key: probeKey }, broadcast: { ack: false, self: false } }
    });
    if (!ch) {
      return { exists: false, count: 0, full: false, error: 'Impossible d\'ouvrir le canal Realtime.' };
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
            const full = realKeys.length >= MAX_LOBBY_PLAYERS;
            finish({
              exists: true,
              count: realKeys.length,
              full,
              code,
              error: full ? `Le salon "${code}" est complet (${MAX_LOBBY_PLAYERS}/${MAX_LOBBY_PLAYERS} joueurs).` : null
            });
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
          finish({ exists: false, count: 0, full: false, code, error: `Le salon "${code}" est vide ou n'existe pas.` });
        }
      }, timeoutMs);

      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          inspectPresence();
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            if (!inspectPresence()) {
              finish({ exists: false, count: 0, full: false, code, error: `Le salon "${code}" est vide ou n'existe pas.` });
            }
          }, 950);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          finish({ exists: false, count: 0, full: false, code, error: 'Erreur de connexion au serveur temps réel.' });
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
      optTrack: sp.get('track') || null,
      optCluckMode: sp.get('mode') || null
    };
  }

  function injectMatchBarStylesOnce() {
    if (document.getElementById('arcOnlineMatchCss')) return;
    const st = document.createElement('style');
    st.id = 'arcOnlineMatchCss';
    st.textContent = `
      .arc-online-bar {
        width: 100%;
        max-width: 980px;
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
      .arc-online-arcoin-toast {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        background: #3f2b07;
        border: 2px solid #facc15;
        color: #fef08a;
        font-size: 0.52rem;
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
      .arc-online-btn.is-danger {
        border-color: #f43f5e;
        background: #4c0d24;
        color: #ffe4e6;
      }
      .arc-online-btn.is-admin {
        border-color: #a855f7;
        background: #2b124c;
        color: #e9d5ff;
        font-size: 0.48rem;
        padding: 4px 8px;
      }
      .arc-online-btn.is-admin.is-active {
        border-color: #4ade80;
        background: #14532d;
        color: #bbf7d0;
      }
      .arc-stage-quit-btn {
        position: absolute;
        top: 10px;
        right: 52px;
        z-index: 45;
        font-family: 'Silkscreen', monospace;
        font-size: 0.52rem;
        font-weight: 700;
        padding: 5px 9px;
        background: rgba(12, 16, 40, 0.88);
        border: 2px solid #f43f5e;
        color: #fecdd3;
        box-shadow: 2px 2px 0 #050814;
        cursor: pointer;
        opacity: 0.86;
      }
      .arc-stage-quit-btn:hover {
        opacity: 1;
        background: #7f1d1d;
        border-color: #ffffff;
        color: #ffffff;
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

  function resolveSelfSkinId(gameSlug) {
    try {
      if (!gameSlug || !window.ArcadaSkinEngine || typeof window.ArcadaSkinEngine.getEquippedGameSkin !== 'function') {
        return null;
      }
      const skin = window.ArcadaSkinEngine.getEquippedGameSkin(gameSlug);
      return (skin && skin.id) ? String(skin.id) : null;
    } catch (_) {
      return null;
    }
  }

  function resolveSkinObject(skinId) {
    if (!skinId) return null;
    const cleanId = String(skinId);
    try {
      if (window.ArcadaSkinEngine && typeof window.ArcadaSkinEngine.getSkinById === 'function') {
        const found = window.ArcadaSkinEngine.getSkinById(cleanId);
        if (found) return found;
      }
    } catch (_) {}
    return { id: cleanId, palette: null };
  }

  function createMatchSession(options = {}) {
    const urlInfo = getMatchParamsFromUrl();
    if (!urlInfo) return null;

    injectMatchBarStylesOnce();

    const stored = loadMatchPayload(urlInfo.matchId) || {};
    const lobbyCode = urlInfo.lobbyCode || normalizeLobbyCode(stored.lobbyCode || '');
    const gameId = String(options.gameId || stored.gameId || '').toLowerCase();
    const gDef = getGameDef(gameId);
    const minPlayers = Number(options.minPlayers || 1);
    const maxPlayers = Number(options.maxPlayers || (gDef ? gDef.maxPlayers : 10));
    const matchOptions = Object.assign({}, stored.options || {});
    if (urlInfo.optVariant) matchOptions.variant = urlInfo.optVariant;
    if (urlInfo.optTrack) matchOptions.track = urlInfo.optTrack;
    if (urlInfo.optCluckMode) matchOptions.cluckMode = urlInfo.optCluckMode;

    let self = getSelfIdentity();
    let mySkinId = resolveSelfSkinId(gameId);
    const playerSkins = new Map(); // key | userId -> skinId

    function recordPlayerSkin(key, userId, skinId) {
      if (!skinId || typeof skinId !== 'string') return;
      const clean = skinId.trim();
      if (!clean) return;
      if (key) playerSkins.set(String(key), clean);
      if (userId) playerSkins.set(String(userId), clean);
      for (let i = 0; i < roster.length; i++) {
        if ((key && roster[i].key === String(key)) || (userId && roster[i].userId === String(userId))) {
          roster[i].skinId = clean;
          if (roster[i].key) playerSkins.set(String(roster[i].key), clean);
          if (roster[i].userId) playerSkins.set(String(roster[i].userId), clean);
        }
      }
    }

    function getSkinsRecord() {
      const out = {};
      playerSkins.forEach((v, k) => { out[k] = v; });
      return out;
    }

    function getPlayerSkinId(uidOrKey) {
      if (uidOrKey === null || uidOrKey === undefined || uidOrKey === '') {
        return mySkinId || resolveSelfSkinId(gameId);
      }
      const raw = String(uidOrKey);
      if (raw === self.key || (self.userId && raw === String(self.userId))) {
        return mySkinId || resolveSelfSkinId(gameId);
      }
      if (playerSkins.has(raw)) return playerSkins.get(raw);
      if (raw.startsWith('u_') && playerSkins.has(raw.slice(2))) return playerSkins.get(raw.slice(2));
      if (!raw.startsWith('u_') && playerSkins.has('u_' + raw)) return playerSkins.get('u_' + raw);
      const found = roster.find((p) => p.key === raw || (p.userId && String(p.userId) === raw) || String(p.slot) === raw);
      if (found) {
        if (found.skinId) return found.skinId;
        if (playerSkins.has(found.key)) return playerSkins.get(found.key);
        if (found.userId && playerSkins.has(String(found.userId))) return playerSkins.get(String(found.userId));
      }
      return null;
    }

    function getPlayerSkin(uidOrKey) {
      return resolveSkinObject(getPlayerSkinId(uidOrKey));
    }

    function getOpponentSkinId(peerId) {
      if (peerId !== null && peerId !== undefined && peerId !== '') {
        return getPlayerSkinId(peerId);
      }
      const active = getActivePlayers();
      const opp = active.find((p) => p.key !== self.key) || roster.find((p) => p.key !== self.key);
      if (!opp) return null;
      return getPlayerSkinId(opp.key) || (opp.userId ? getPlayerSkinId(opp.userId) : null);
    }

    function getOpponentSkin(peerId) {
      return resolveSkinObject(getOpponentSkinId(peerId));
    }

    let roster = Array.isArray(stored.players) ? stored.players.map((p, idx) => ({
      key: String(p.key || ''),
      userId: p.userId || null,
      username: String(p.username || `JOUEUR ${idx + 1}`),
      slot: typeof p.slot === 'number' ? p.slot : idx,
      skinId: p.skinId ? String(p.skinId) : null
    })) : [];
    roster.forEach((p) => {
      if (p.skinId) recordPlayerSkin(p.key, p.userId, p.skinId);
    });
    if (mySkinId) recordPlayerSkin(self.key, self.userId, mySkinId);
    let hostId = stored.hostId || urlInfo.hostId || (roster[0] ? roster[0].key : null);

    let channel = null;
    let lobbyStatusChannel = null;
    let subscribed = false;
    let destroyed = false;
    let presentKeys = new Set();
    let everSeenKeys = new Set();
    let matchStartedOnce = false;
    let opponentDisconnected = false;
    let redirecting = false;
    let adminBotsEnabled = Boolean(matchOptions.botsTest);

    // Suivi durée pour crédit Arcoins Online (>= 15 s, zéro classement)
    let roundStartedAtMs = 0;
    let roundCounter = 0;
    let roundAwardedIdx = -1;

    // UI Elements
    let barEl = null;
    let dotEl = null;
    let statusEl = null;
    let arcoinToastEl = null;
    let rosterEl = null;
    let actionsEl = null;
    let hostControlsWrapEl = null;
    let adminBotsBtnEl = null;
    let stageQuitBtnEl = null;
    let endWrapEl = null;
    let endReturnBtn = null;
    let endRematchBtn = null;
    let endQuitBtn = null;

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

    function isSoloTrial() {
      const active = getActivePlayers();
      return active.length <= 1;
    }

    function getContext() {
      const active = getActivePlayers();
      const canUseBots = active.length <= 1 && isBotTestAdmin();
      const botsEnabled = Boolean(canUseBots && adminBotsEnabled);
      return {
        matchId: urlInfo.matchId,
        lobbyCode,
        gameId,
        self,
        hostId,
        isHost: isHost(),
        mySlot: resolveMySlot(),
        isSpectator: isSpectator(),
        isSoloTrial: active.length <= 1,
        adminBotsEnabled: botsEnabled,
        canUseAdminBots: canUseBots,
        playerCount: Math.max(1, active.filter((p) => presentKeys.has(p.key) || p.key === self.key).length),
        adaptiveTickMs: getAdaptiveTickMs(Math.max(1, active.filter((p) => presentKeys.has(p.key) || p.key === self.key).length)),
        players: active,
        allPlayers: roster,
        presentKeys: new Set(presentKeys),
        options: matchOptions,
        opponentDisconnected,
        mySkinId,
        mySkin: resolveSkinObject(mySkinId),
        skins: getSkinsRecord(),
        getPlayerSkin,
        getOpponentSkin,
        seed: hashString(urlInfo.matchId)
      };
    }

    function pickNextHostKey(excludeKey = null) {
      const active = getActivePlayers();
      const candidates = active.filter((p) => p.key !== excludeKey && (presentKeys.has(p.key) || p.key === self.key));
      if (candidates.length > 0) return candidates[0].key;
      const fallback = roster.filter((p) => p.key !== excludeKey && presentKeys.has(p.key));
      return fallback.length > 0 ? fallback[0].key : null;
    }

    function leaveMatchIndividually() {
      if (redirecting) return;
      awardParticipationArcoins({}).catch(() => {});
      const wasHost = isHost();
      const nextHost = wasHost ? pickNextHostKey(self.key) : hostId;
      if (channel && subscribed) {
        try {
          channel.send({
            type: 'broadcast',
            event: 'PLAYER_QUIT',
            payload: {
              key: self.key,
              username: self.username,
              wasHost,
              newHostId: nextHost
            }
          });
        } catch (_) {}
      }
      setTimeout(() => {
        destroy();
        navigateBackToLobby();
      }, 90);
    }

    function stopMatchForAll() {
      if (!isHost()) return;
      awardParticipationArcoins({}).catch(() => {});
      if (channel && subscribed) {
        try {
          channel.send({
            type: 'broadcast',
            event: 'MATCH_STOP',
            payload: { lobbyCode, by: self.username, key: self.key }
          });
        } catch (_) {}
      }
      setStatus('PARTIE ARRETEE PAR LE CHEF — RETOUR AU VILLAGE...', 'warn');
      setTimeout(navigateBackToLobby, 140);
    }

    function toggleAdminTestBots() {
      const active = getActivePlayers();
      if (active.length > 1 || !isBotTestAdmin()) return false;
      adminBotsEnabled = !adminBotsEnabled;
      matchOptions.botsTest = adminBotsEnabled;
      syncRoleButtonsVisibility();
      if (typeof options.onToggleBots === 'function') {
        options.onToggleBots(adminBotsEnabled, getContext());
      } else if (typeof options.onRematch === 'function') {
        options.onRematch({ by: self.username, key: self.key, local: true, botsTest: adminBotsEnabled }, getContext());
      }
      return adminBotsEnabled;
    }

    function markRoundStarted() {
      roundStartedAtMs = Date.now();
    }

    function showArcoinRewardBadge(awarded) {
      if (!barEl || !awarded || awarded <= 0) return;
      if (!arcoinToastEl) {
        arcoinToastEl = document.createElement('span');
        arcoinToastEl.className = 'arc-online-arcoin-toast';
        const left = barEl.querySelector('.arc-online-bar-left');
        if (left) left.appendChild(arcoinToastEl);
      }
      arcoinToastEl.textContent = `+${awarded} ARCOINS`;
      arcoinToastEl.style.display = '';
    }

    async function awardParticipationArcoins(meta = {}) {
      if (roundAwardedIdx === roundCounter) return null;
      if (!roundStartedAtMs) return null;
      const durationSec = Math.floor((Date.now() - roundStartedAtMs) / 1000);
      if (durationSec < 15) return null;
      roundAwardedIdx = roundCounter;
      if (!window.ArcadaAuth || typeof window.ArcadaAuth.awardOnlineParticipationArcoins !== 'function') {
        return null;
      }
      try {
        const res = await window.ArcadaAuth.awardOnlineParticipationArcoins({
          gameId,
          matchId: `${urlInfo.matchId}_r${roundCounter}`,
          durationSec,
          won: Boolean(meta.won),
          rank: meta.rank || null
        });
        if (res && res.awarded > 0) {
          showArcoinRewardBadge(res.awarded);
        }
        return res;
      } catch (_) {
        return null;
      }
    }

    function navigateBackToLobby() {
      if (redirecting) return;
      redirecting = true;
      awardParticipationArcoins({}).catch(() => {});
      if (lobbyCode) {
        markLobbyReturning(lobbyCode);
        setTimeout(() => {
          window.location.href = `../../village.html?lobby=${encodeURIComponent(lobbyCode)}&return=1`;
        }, 80);
      } else {
        window.location.href = '../../online.html';
      }
    }

    function returnAllToLobby() {
      if (!isHost()) {
        leaveMatchIndividually();
        return;
      }
      awardParticipationArcoins({}).catch(() => {});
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
      if (!isHost()) return;
      awardParticipationArcoins({}).catch(() => {});
      roundCounter++;
      roundStartedAtMs = Date.now();
      if (arcoinToastEl) arcoinToastEl.style.display = 'none';
      if (channel && subscribed) {
        try {
          channel.send({
            type: 'broadcast',
            event: 'MATCH_REMATCH',
            payload: Object.assign({ by: self.username, key: self.key, at: Date.now() }, extra)
          });
        } catch (_) {}
      }
      if (typeof options.onRematch === 'function') {
        options.onRematch({ by: self.username, key: self.key, local: true, ...extra }, getContext());
      }
    }

    function syncRoleButtonsVisibility() {
      const amHost = isHost();
      const active = getActivePlayers();
      const showAdminBots = active.length <= 1 && isBotTestAdmin();
      if (hostControlsWrapEl) {
        hostControlsWrapEl.style.display = amHost ? 'inline-flex' : 'none';
      }
      if (adminBotsBtnEl) {
        adminBotsBtnEl.style.display = showAdminBots ? 'inline-flex' : 'none';
        adminBotsBtnEl.classList.toggle('is-active', adminBotsEnabled);
        adminBotsBtnEl.textContent = adminBotsEnabled ? 'BOTS TEST : ON (ADMIN)' : 'BOTS TEST (ADMIN)';
      }
      if (endRematchBtn) {
        endRematchBtn.style.display = (amHost && !opponentDisconnected && !isSpectator()) ? '' : 'none';
      }
      if (endReturnBtn) {
        endReturnBtn.style.display = amHost ? '' : 'none';
      }
      if (endQuitBtn) {
        endQuitBtn.style.display = !amHost ? '' : 'none';
      }
      window.dispatchEvent(new CustomEvent('arcada-online-role-sync', { detail: { isHost: amHost } }));
    }

    function send(eventName, payload) {
      if (!channel || !subscribed || destroyed) return false;
      try {
        const evStr = String(eventName);
        const body = Object.assign({ _from: self.key }, payload || {});
        if (mySkinId) {
          if (!body._skinId) body._skinId = mySkinId;
          if ((evStr === 'state' || evStr === 'MATCH_HELLO' || evStr === 'start' || evStr === 'MATCH_SKIN') && !body.skinId) {
            body.skinId = mySkinId;
          }
        }
        channel.send({
          type: 'broadcast',
          event: evStr,
          payload: body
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

        actionsEl = document.createElement('div');
        actionsEl.className = 'arc-online-actions';

        // Bouton discret BOTS TEST (ADMIN) uniquement si 1 joueur ET admin (Enzo)
        adminBotsBtnEl = document.createElement('button');
        adminBotsBtnEl.type = 'button';
        adminBotsBtnEl.className = 'arc-online-btn is-admin';
        adminBotsBtnEl.textContent = 'BOTS TEST (ADMIN)';
        adminBotsBtnEl.setAttribute('data-tooltip', 'Ajouter ou retirer des bots de test (Admin uniquement, 1 joueur)');
        adminBotsBtnEl.style.display = 'none';
        adminBotsBtnEl.addEventListener('click', () => toggleAdminTestBots());
        actionsEl.appendChild(adminBotsBtnEl);

        // 3 boutons réservés au Chef de groupe uniquement
        hostControlsWrapEl = document.createElement('div');
        hostControlsWrapEl.className = 'arc-online-actions';
        hostControlsWrapEl.style.display = 'none';

        const hostRestartBtn = document.createElement('button');
        hostRestartBtn.type = 'button';
        hostRestartBtn.className = 'arc-online-btn is-green';
        hostRestartBtn.textContent = 'RELANCER LA PARTIE';
        hostRestartBtn.setAttribute('data-tooltip', 'Redémarrer la partie pour tout le groupe');
        hostRestartBtn.addEventListener('click', () => requestRematch());

        const hostStopBtn = document.createElement('button');
        hostStopBtn.type = 'button';
        hostStopBtn.className = 'arc-online-btn is-danger';
        hostStopBtn.textContent = 'ARRETER LA PARTIE';
        hostStopBtn.setAttribute('data-tooltip', 'Arrêter la partie et ramener tout le groupe au Village');
        hostStopBtn.addEventListener('click', () => stopMatchForAll());

        const hostVillageBtn = document.createElement('button');
        hostVillageBtn.type = 'button';
        hostVillageBtn.className = 'arc-online-btn is-gold';
        hostVillageBtn.textContent = 'RETOURNER AU VILLAGE';
        hostVillageBtn.setAttribute('data-tooltip', 'Ramener tout le groupe ensemble dans le salon Village');
        hostVillageBtn.addEventListener('click', () => returnAllToLobby());

        hostControlsWrapEl.append(hostRestartBtn, hostStopBtn, hostVillageBtn);
        actionsEl.appendChild(hostControlsWrapEl);

        barEl.append(left, rosterEl, actionsEl);
        stage.insertAdjacentElement('beforebegin', barEl);
      }

      // Petit bouton discret QUITTER dans un coin de l'écran de jeu pour chaque joueur (individuel)
      if (stage && !stageQuitBtnEl) {
        stageQuitBtnEl = document.createElement('button');
        stageQuitBtnEl.type = 'button';
        stageQuitBtnEl.className = 'arc-stage-quit-btn';
        stageQuitBtnEl.textContent = 'QUITTER';
        stageQuitBtnEl.setAttribute('data-tooltip', 'Revenir seul au Village sans interrompre la partie des autres');
        stageQuitBtnEl.addEventListener('click', () => leaveMatchIndividually());
        stage.appendChild(stageQuitBtnEl);
      }

      const ov = document.getElementById('overlay');
      const ovTarget = document.getElementById('overlayBox') || ov;
      if (ovTarget && !endWrapEl) {
        endWrapEl = document.createElement('div');
        endWrapEl.className = 'arc-online-end-actions hidden';
        endWrapEl.id = 'arcOnlineEndActions';

        endRematchBtn = document.createElement('button');
        endRematchBtn.type = 'button';
        endRematchBtn.className = 'arc-online-end-btn is-rematch';
        endRematchBtn.textContent = 'RELANCER LA PARTIE';
        endRematchBtn.addEventListener('click', () => requestRematch());

        endReturnBtn = document.createElement('button');
        endReturnBtn.type = 'button';
        endReturnBtn.className = 'arc-online-end-btn';
        endReturnBtn.textContent = 'RETOURNER AU VILLAGE';
        endReturnBtn.addEventListener('click', () => returnAllToLobby());

        endQuitBtn = document.createElement('button');
        endQuitBtn.type = 'button';
        endQuitBtn.className = 'arc-online-end-btn';
        endQuitBtn.textContent = 'QUITTER';
        endQuitBtn.addEventListener('click', () => leaveMatchIndividually());

        endWrapEl.append(endRematchBtn, endReturnBtn, endQuitBtn);
        ovTarget.appendChild(endWrapEl);
      }

      renderRosterChips();
      syncRoleButtonsVisibility();
    }

    function setEndActionsVisible(visible, allowRematch = true, awardMeta = null) {
      if (visible) {
        awardParticipationArcoins(awardMeta || {}).catch(() => {});
      }
      if (!endWrapEl) return;
      endWrapEl.classList.toggle('hidden', !visible);
      syncRoleButtonsVisibility();
      if (endRematchBtn && !allowRematch) {
        endRematchBtn.style.display = 'none';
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
        if (info.skinId) {
          recordPlayerSkin(k, info.userId || null, info.skinId);
        }
        presenceEntries.push({
          key: k,
          userId: info.userId || null,
          username: String(info.username || 'JOUEUR'),
          joinedAt: Number(info.joinedAt || 0),
          slot: typeof info.slot === 'number' ? info.slot : -1,
          skinId: info.skinId ? String(info.skinId) : getPlayerSkinId(k)
        });
      });
      nextPresent.add(self.key);
      everSeenKeys.add(self.key);

      if (roster.length === 0 && presenceEntries.length > 0) {
        presenceEntries.sort((a, b) => (a.joinedAt - b.joinedAt) || a.key.localeCompare(b.key));
        roster = presenceEntries.map((p, idx) => ({
          key: p.key,
          userId: p.userId,
          username: p.username,
          slot: idx,
          skinId: p.skinId || null
        }));
        if (!hostId && roster[0]) hostId = roster[0].key;
      }

      presentKeys = nextPresent;

      // Transfert automatique du rôle de Chef si l'ancien Chef a quitté le match
      if (matchStartedOnce && hostId && hostId !== self.key && everSeenKeys.has(hostId) && !presentKeys.has(hostId)) {
        const nextHost = pickNextHostKey(hostId);
        if (nextHost && nextHost !== hostId) {
          hostId = nextHost;
          if (typeof options.onHostChange === 'function') {
            try { options.onHostChange(hostId, getContext()); } catch (_) {}
          }
        }
      }

      renderRosterChips();
      syncRoleButtonsVisibility();

      const active = getActivePlayers();
      const onlineActiveCount = active.filter((p) => presentKeys.has(p.key)).length;
      const missingActive = active.filter((p) => p.key !== self.key && !presentKeys.has(p.key));
      const requiredToStart = active.length <= 1 ? 1 : Math.min(Math.max(1, minPlayers), active.length);

      if (onlineActiveCount >= requiredToStart) {
        const wasDisc = opponentDisconnected;
        opponentDisconnected = false;
        if (!matchStartedOnce) {
          matchStartedOnce = true;
          markRoundStarted();
        }
        setStatus(
          isSpectator()
            ? 'SPECTATEUR EN DIRECT'
            : (active.length <= 1
              ? (adminBotsEnabled ? 'MODE TEST BOTS (ADMIN)' : 'SALON SOLO (1 JOUEUR)')
              : `MATCH EN COURS (${onlineActiveCount}J)`),
          'ok'
        );
        if (wasDisc && typeof options.onOpponentReconnect === 'function') {
          options.onOpponentReconnect(getContext());
        }
        if (typeof options.onReady === 'function') {
          options.onReady(getContext());
        }
      } else if (matchStartedOnce && missingActive.length > 0) {
        const hadJoined = missingActive.some((p) => everSeenKeys.has(p.key));
        if (hadJoined) {
          opponentDisconnected = active.length <= 2;
          const names = missingActive.map((p) => p.username).join(', ');
          setStatus(`${names} A QUITTE`, 'warn');
          if (typeof options.onOpponentDisconnect === 'function') {
            options.onOpponentDisconnect(missingActive[0], getContext());
          }
        }
      } else {
        setStatus(`EN ATTENTE DES JOUEURS (${onlineActiveCount}/${Math.max(requiredToStart, active.length)})...`, 'warn');
      }

      if (typeof options.onPresenceChange === 'function') {
        options.onPresenceChange(getContext());
      }
    }

    function connectLobbyInMatchPresence() {
      if (!lobbyCode || !window.ArcadaAuth || !window.ArcadaAuth.createRealtimeChannel) return;
      const lCh = window.ArcadaAuth.createRealtimeChannel(`lobby:${lobbyCode}`, {
        config: { presence: { key: self.key }, broadcast: { ack: false, self: false } }
      });
      if (!lCh) return;
      lobbyStatusChannel = lCh;
      lCh.subscribe((st) => {
        if (lobbyStatusChannel !== lCh || destroyed) return;
        if (st === 'SUBSCRIBED') {
          try {
            lCh.track({
              key: self.key,
              userId: self.userId,
              username: self.username,
              avatarUrl: self.avatarUrl,
              inMatch: true,
              matchId: urlInfo.matchId,
              matchGameId: gameId,
              matchGameName: gDef ? gDef.name : gameId.toUpperCase(),
              joinedAt: Date.now()
            });
          } catch (_) {}
        }
      });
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
      mySkinId = resolveSelfSkinId(gameId);
      if (mySkinId) recordPlayerSkin(self.key, self.userId, mySkinId);
      if (window.ArcadaSkinEngine && typeof window.ArcadaSkinEngine.applyStageSkinAccent === 'function') {
        try { window.ArcadaSkinEngine.applyStageSkinAccent(gameId); } catch (_) {}
      }
      if (!roster.some((p) => p.key === self.key) && roster.length < maxPlayers) {
        roster.push({ key: self.key, userId: self.userId, username: self.username, slot: roster.length, skinId: mySkinId });
      } else {
        const selfEntry = roster.find((p) => p.key === self.key);
        if (selfEntry && mySkinId) selfEntry.skinId = mySkinId;
      }
      if (!hostId && roster[0]) hostId = roster[0].key;
      renderRosterChips();

      // Déclare le statut EN PARTIE dans le salon parent pour permettre les sous-matchs parallèles
      connectLobbyInMatchPresence();

      const ch = window.ArcadaAuth.createRealtimeChannel(`match:${urlInfo.matchId}`, {
        config: { presence: { key: self.key }, broadcast: { ack: false, self: false } }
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
        if (!p) return;
        if (p._from && (p.skinId || p._skinId)) {
          recordPlayerSkin(p._from, p.userId || null, p.skinId || p._skinId);
        }
        if (p.skins && typeof p.skins === 'object') {
          Object.keys(p.skins).forEach((k) => {
            if (p.skins[k]) recordPlayerSkin(k, null, p.skins[k]);
          });
        }
        if (Array.isArray(p.players)) {
          p.players.forEach((pl) => {
            if (pl && pl.skinId) recordPlayerSkin(pl.key, pl.userId || null, pl.skinId);
          });
          if (roster.length === 0 || (p.hostId && p.hostId === p._from)) {
            roster = p.players.map((pl, idx) => ({
              key: String(pl.key || ''),
              userId: pl.userId || null,
              username: String(pl.username || `JOUEUR ${idx + 1}`),
              slot: typeof pl.slot === 'number' ? pl.slot : idx,
              skinId: pl.skinId ? String(pl.skinId) : getPlayerSkinId(pl.key)
            }));
            if (p.hostId) hostId = p.hostId;
            if (p.options && typeof p.options === 'object') Object.assign(matchOptions, p.options);
            renderRosterChips();
            syncPresenceFromState(ch.presenceState() || {});
          }
        }
      });

      ch.on('broadcast', { event: 'MATCH_SKIN' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        if (!p) return;
        const senderKey = p.key || p._from;
        const sid = p.skinId || p._skinId;
        if (senderKey && sid) {
          recordPlayerSkin(senderKey, p.userId || null, sid);
          if (typeof options.onPresenceChange === 'function') {
            try { options.onPresenceChange(getContext()); } catch (_) {}
          }
        }
      });

      ch.on('broadcast', { event: 'RETURN_LOBBY' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        setStatus(`${(p && p.by) || 'Le Chef'} ramene le groupe au Village...`, 'ok');
        if (typeof options.onReturnLobby === 'function') {
          try { options.onReturnLobby(p || {}, getContext()); } catch (_) {}
        }
        setTimeout(navigateBackToLobby, 120);
      });

      ch.on('broadcast', { event: 'MATCH_STOP' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        setStatus(`${(p && p.by) || 'Le Chef'} a arrete la partie — retour au Village...`, 'warn');
        if (typeof options.onReturnLobby === 'function') {
          try { options.onReturnLobby(p || {}, getContext()); } catch (_) {}
        }
        setTimeout(navigateBackToLobby, 140);
      });

      ch.on('broadcast', { event: 'PLAYER_QUIT' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        if (!p || !p.key || p.key === self.key) return;
        presentKeys.delete(p.key);
        if (p.wasHost && p.newHostId) {
          hostId = String(p.newHostId);
          if (typeof options.onHostChange === 'function') {
            try { options.onHostChange(hostId, getContext()); } catch (_) {}
          }
        } else if (hostId === p.key) {
          const nextHost = pickNextHostKey(p.key);
          if (nextHost) {
            hostId = nextHost;
            if (typeof options.onHostChange === 'function') {
              try { options.onHostChange(hostId, getContext()); } catch (_) {}
            }
          }
        }
        renderRosterChips();
        syncRoleButtonsVisibility();
        setStatus(`${p.username || 'Un joueur'} a quitte la partie`, 'warn');
        if (typeof options.onOpponentDisconnect === 'function') {
          try { options.onOpponentDisconnect({ key: p.key, username: p.username || 'JOUEUR' }, getContext()); } catch (_) {}
        }
      });

      ch.on('broadcast', { event: 'MATCH_REMATCH' }, (msg) => {
        if (channel !== ch || destroyed) return;
        const p = msg && msg.payload;
        roundCounter++;
        roundStartedAtMs = Date.now();
        if (arcoinToastEl) arcoinToastEl.style.display = 'none';
        if (typeof options.onRematch === 'function') {
          options.onRematch(Object.assign({ local: false }, p || {}), getContext());
        }
      });

      const gameEvents = Array.isArray(options.events)
        ? options.events
        : ['move', 'state', 'input', 'tick', 'paddle', 'race_pos', 'race_finish', 'race_countdown', 'start'];
      gameEvents.forEach((evName) => {
        ch.on('broadcast', { event: evName }, (msg) => {
          if (channel !== ch || destroyed) return;
          const p = msg && msg.payload;
          if (!p || p._from === self.key) return;
          if (p.skinId || p._skinId) {
            recordPlayerSkin(p._from, p.userId || null, p.skinId || p._skinId);
          }
          if (typeof options.onMessage === 'function') {
            options.onMessage(evName, p, getContext());
          }
        });
      });

      function trackMyPresence() {
        if (!channel || !subscribed || destroyed) return;
        try {
          channel.track({
            key: self.key,
            userId: self.userId,
            username: self.username,
            slot: resolveMySlot(),
            isHost: isHost(),
            skinId: mySkinId,
            joinedAt: Date.now()
          });
        } catch (_) {}
      }

      const onShopSkinChange = () => {
        if (destroyed) return;
        const updated = resolveSelfSkinId(gameId);
        if (updated !== mySkinId) {
          mySkinId = updated;
          if (mySkinId) recordPlayerSkin(self.key, self.userId, mySkinId);
          if (window.ArcadaSkinEngine && typeof window.ArcadaSkinEngine.applyStageSkinAccent === 'function') {
            try { window.ArcadaSkinEngine.applyStageSkinAccent(gameId); } catch (_) {}
          }
          trackMyPresence();
          if (subscribed && mySkinId) {
            send('MATCH_SKIN', { key: self.key, userId: self.userId, skinId: mySkinId });
          }
        }
      };
      window.addEventListener('arcada-shop-change', onShopSkinChange);

      ch.subscribe((status) => {
        if (channel !== ch || destroyed) return;
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          mySkinId = resolveSelfSkinId(gameId) || mySkinId;
          if (mySkinId) recordPlayerSkin(self.key, self.userId, mySkinId);
          trackMyPresence();
          if (isHost() && roster.length > 0) {
            send('MATCH_HELLO', {
              matchId: urlInfo.matchId,
              lobbyCode,
              hostId,
              players: roster,
              options: matchOptions,
              skinId: mySkinId,
              skins: getSkinsRecord()
            });
          } else if (mySkinId) {
            send('MATCH_SKIN', {
              key: self.key,
              userId: self.userId,
              skinId: mySkinId
            });
          }
          if (typeof options.onConnected === 'function') {
            options.onConnected(getContext());
          }
          // Démarre immédiatement en essai 1 joueur si seul dans le roster
          if (getActivePlayers().length <= 1) {
            syncPresenceFromState(ch.presenceState() || {});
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
      if (lobbyStatusChannel && window.ArcadaAuth && window.ArcadaAuth.removeRealtimeChannel) {
        try { lobbyStatusChannel.untrack(); } catch (_) {}
        window.ArcadaAuth.removeRealtimeChannel(lobbyStatusChannel);
      }
      lobbyStatusChannel = null;
    }

    window.addEventListener('pagehide', destroy);

    const api = {
      connect,
      send,
      getContext,
      setStatus,
      setEndActionsVisible,
      markRoundStarted,
      awardParticipationArcoins,
      requestRematch,
      stopMatchForAll,
      returnAllToLobby,
      leaveMatchIndividually,
      toggleAdminTestBots,
      navigateBackToLobby,
      destroy,
      getPlayerSkin,
      getOpponentSkin,
      getPlayerSkinId,
      getOpponentSkinId,
      isSubscribed: () => subscribed
    };
    window.__arcActiveOnlineSession = api;

    if (window.ArcadaAuth) {
      connect();
    } else {
      window.addEventListener('arcada-online-auth-loaded', connect, { once: true });
    }

    return api;
  }

  function getOpponentSkin(peerId) {
    const sess = window.__arcActiveOnlineSession;
    if (sess && typeof sess.getOpponentSkin === 'function') {
      return sess.getOpponentSkin(peerId);
    }
    return null;
  }

  function getPlayerSkin(uid) {
    const sess = window.__arcActiveOnlineSession;
    if (sess && typeof sess.getPlayerSkin === 'function') {
      return sess.getPlayerSkin(uid);
    }
    return null;
  }

  window.ArcadaOnline = Object.freeze({
    CODE_LENGTH,
    MAX_LOBBY_PLAYERS,
    ONLINE_GAMES,
    RC_TRACKS,
    CLUCK_MODES,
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
    isBotTestAdmin,
    getAdaptiveTickMs,
    createSnapshotBuffer,
    createCrownSvg,
    renderGameThumb,
    probeLobbyExists,
    getMatchParamsFromUrl,
    createMatchSession,
    getOpponentSkin,
    getPlayerSkin
  });
})();
