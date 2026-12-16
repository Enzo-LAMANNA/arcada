// Arcada — Authentification sans e-mail, Profil, Avatars sécurisés, Modération Admin & Classements (Supabase)
(function () {
  if (window.ArcadaAuth) return;

  // Capture immédiate du jeton de pont privé (fourni uniquement par games/common.js)
  let bridgeToken = null;
  try {
    let cs = document.currentScript;
    if (!cs || !cs.src) {
      const scripts = document.querySelectorAll('script[src*="arcada-auth.js"]');
      for (let i = scripts.length - 1; i >= 0; i--) {
        if (scripts[i].src && scripts[i].src.includes('bt=')) {
          cs = scripts[i];
          break;
        }
      }
    }
    if (cs && cs.src) {
      const u = new URL(cs.src, window.location.href);
      bridgeToken = u.searchParams.get('bt');
    }
  } catch (_) {}

  const EMAIL_DOMAIN = 'users.arcada.local';
  const USERNAME_RE = /^[a-zA-Z0-9_-]{3,20}$/;
  const ADMIN_USERNAMES = new Set(['intakk_ii']);
  const SPECIAL_ROLE_BADGES = {
    bxstien: {
      id: 'collaborator',
      label: 'COLLABO',
      icon: 'badge-collab',
      tag: 'COLLABO',
      title: 'COLLABO ARCADA',
      subtitle: 'A contribué une fois pour la plateforme... un vrai collabo !'
    },
    larpmanna: {
      id: 'tryharder',
      label: 'Tryharder',
      icon: 'badge-tryhard',
      tag: 'TRYHARDER',
      title: 'TRYHARDER ARCADA',
      subtitle: 'Joueur reconnu pour sa persévérance extrême et ses performances acharnées sur Arcada.'
    },
    zebi: {
      id: 'cheater',
      label: 'TRICHEUR',
      icon: 'badge-cheater',
      tag: 'TRICHEUR',
      title: "TRICHEUR D'ARCADA",
      subtitle: 'Tente toujours de trouver une faille pour tricher… il pentest le site ou quoi ?!'
    },
    awzr_27027: {
      id: 'lafouine',
      label: 'LA FOUINE',
      icon: 'badge-fiber',
      tag: 'LA FOUINE',
      title: 'LA FOUINE',
      subtitle: 'Il utilise sa fibre optique pour résoudre tous les problèmes de sa vie.'
    }
  };
  const ARCOINS_TOOLTIP_TEXT = "Pour l'instant cela ne sert à rien mais plus tard tu pourras les dépenser";
  const LEADERBOARD_CACHE_TTL_MS = 30 * 1000;
  const LEADERBOARD_CACHE_PREFIX = 'arc_lb_cache_v1_';
  const lbMemoryCache = new Map();
  let sessionKeepAliveTimer = null;
  let lastSessionRefreshAt = 0;
  const DELETE_CONFIRM_PHRASE = 'Je suis en train de supprimer mon profil et je suis ok.';
  const SIGNUP_COOLDOWN_MS = 60 * 1000;
  const MAX_AVATAR_BYTES = 524288; // 512 Ko (également imposé côté serveur Supabase Storage)
  const MAX_RAW_UPLOAD_BYTES = 6 * 1024 * 1024; // 6 Mo brut avant redimensionnement canvas
  const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';

  // Blocage des gros mots désactivé à la demande de l'administrateur
  function isUsernameProfane() {
    return false;
  }

  let client = null;
  let initPromise = null;
  let presenceChannel = null;
  let presenceKey = null;
  let onlineCount = null;
  const onlineUserIds = new Set();
  const onlineActivityMap = new Map(); // userId -> { activity, gameSlug, pageKind, onlineAt }
  const onlineSiteUsersMap = new Map(); // presenceKey -> { key, userId, username, avatarUrl, avatarConfig, activity, gameSlug, pageKind, onlineAt }
  let totalPlayersCache = null;
  let totalPlayersPromise = null;
  const founderMap = new Map(); // user_id -> 1..10 (10 premiers inscrits sur Arcada)
  let foundersLoaded = false;

  async function loadFounders() {
    if (!client || !state.configured || foundersLoaded) return founderMap;
    try {
      const { data, error } = await client
        .from('profiles')
        .select('id, created_at')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(10);
      if (!error && Array.isArray(data)) {
        founderMap.clear();
        data.forEach((p, idx) => founderMap.set(p.id, idx + 1));
        foundersLoaded = true;
      }
    } catch (_) {}
    return founderMap;
  }
  let state = {
    configured: false,
    user: null,
    profile: null,
    isGuest: true
  };
  const listeners = new Set();
  const onlineListeners = new Set();

  function getGuestPresenceId() {
    try {
      let gid = window.sessionStorage.getItem('arcada_presence_gid');
      if (!gid) {
        gid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        window.sessionStorage.setItem('arcada_presence_gid', gid);
      }
      return gid;
    } catch (_) {
      return Math.random().toString(36).slice(2, 10);
    }
  }

  function syncPresenceDotsInDOM() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-presence-uid]').forEach((el) => {
      const uid = el.getAttribute('data-presence-uid');
      const isOn = Boolean(uid && onlineUserIds.has(uid));
      el.classList.toggle('is-online', isOn);
      el.classList.toggle('is-offline', !isOn);
      el.title = isOn ? 'En ligne' : 'Déconnecté';
    });
  }

  function readLocalAvatarCfgSafe() {
    try {
      const raw = window.localStorage.getItem('arcada_avatar_cfg_v1');
      if (!raw) return null;
      const p = JSON.parse(raw);
      return p && typeof p === 'object' ? p : null;
    } catch (_) {
      return null;
    }
  }

  function detectCurrentActivity() {
    try {
      const p = window.location.pathname.replace(/\\/g, '/').toLowerCase();
      const gm = p.match(/\/games\/([a-z0-9-]+)\//);
      if (gm && gm[1]) {
        const slug = gm[1];
        const title = (document.title || slug).replace(/\s*[—\-|].*$/, '').trim() || slug;
        return { activity: `Joue à ${title}`, gameSlug: slug, pageKind: 'playing' };
      }
      if (p.endsWith('/games/duo.html')) return { activity: 'Mode Duo', gameSlug: 'duo', pageKind: 'playing' };
      if (p.endsWith('/village.html')) return { activity: 'Village Arcada', gameSlug: null, pageKind: 'village' };
      if (p.endsWith('/leaderboard.html')) return { activity: 'Classements', gameSlug: null, pageKind: 'browsing' };
      if (p.endsWith('/boutique.html')) return { activity: 'Boutique d\'Arcada', gameSlug: null, pageKind: 'browsing' };
      if (p.endsWith('/succes.html')) return { activity: 'Panthéon des Trophées', gameSlug: null, pageKind: 'browsing' };
      if (p.endsWith('/suggestions.html')) return { activity: 'Suggestions', gameSlug: null, pageKind: 'browsing' };
      if (p.endsWith('/online.html')) return { activity: 'Arcade Online', gameSlug: null, pageKind: 'browsing' };
      if (p.endsWith('/profile.html')) return { activity: 'Profil', gameSlug: null, pageKind: 'browsing' };
      if (p.endsWith('/index.html') || p.endsWith('/')) return { activity: 'Catalogue des jeux', gameSlug: null, pageKind: 'browsing' };
      return { activity: 'Explore Arcada', gameSlug: null, pageKind: 'browsing' };
    } catch (_) {
      return { activity: 'En ligne', gameSlug: null, pageKind: 'browsing' };
    }
  }

  function getOnlineUsersSnapshot() {
    return Array.from(onlineSiteUsersMap.values()).map((u) => ({ ...u }));
  }

  function getUserActivity(userId) {
    if (!userId) return null;
    const uid = String(userId);
    if (!onlineUserIds.has(uid)) return null;
    return onlineActivityMap.get(uid) || { activity: 'En ligne', gameSlug: null };
  }

  function isUserOnline(userId) {
    return Boolean(userId && onlineUserIds.has(String(userId)));
  }

  function createPresenceDot(userId) {
    const dot = document.createElement('span');
    const isOn = isUserOnline(userId);
    dot.className = 'arc-presence-dot ' + (isOn ? 'is-online' : 'is-offline');
    if (userId) dot.setAttribute('data-presence-uid', String(userId));
    dot.title = isOn ? 'En ligne' : 'Déconnecté';
    dot.setAttribute('aria-label', isOn ? 'En ligne' : 'Déconnecté');
    return dot;
  }

  function notifyOnline() {
    syncPresenceDotsInDOM();
    onlineListeners.forEach((cb) => {
      try { cb(onlineCount); } catch (_) {}
    });
  }

  function startPresence() {
    if (!client || !state.configured || typeof client.channel !== 'function') return;
    const desiredKey = (state.user && state.user.id)
      ? `u_${state.user.id}`
      : `g_${getGuestPresenceId()}`;
    if (presenceChannel && presenceKey === desiredKey) return;

    if (presenceChannel) {
      try { client.removeChannel(presenceChannel); } catch (_) {}
      presenceChannel = null;
    }

    presenceKey = desiredKey;
    const ch = client.channel('arcada-online', {
      config: { presence: { key: desiredKey } }
    });
    presenceChannel = ch;

    ch.on('presence', { event: 'sync' }, () => {
      if (presenceChannel !== ch) return;
      try {
        const st = ch.presenceState() || {};
        const validKeys = Object.keys(st).filter((k) =>
          /^u_[0-9a-f-]{36}$/i.test(k) || /^g_[a-z0-9]{6,24}$/i.test(k)
        );
        onlineUserIds.clear();
        onlineActivityMap.clear();
        onlineSiteUsersMap.clear();
        validKeys.forEach((k) => {
          const entries = Array.isArray(st[k]) ? st[k] : [];
          const latest = entries[entries.length - 1] || entries[0] || {};
          if (k.startsWith('u_')) {
            const uid = k.slice(2);
            onlineUserIds.add(uid);
            const actObj = {
              activity: String(latest.activity || 'En ligne'),
              gameSlug: latest.gameSlug ? String(latest.gameSlug) : null,
              pageKind: latest.pageKind ? String(latest.pageKind) : 'browsing',
              onlineAt: latest.online_at || null
            };
            onlineActivityMap.set(uid, actObj);
            onlineSiteUsersMap.set(k, {
              key: k,
              userId: uid,
              username: String(latest.user || 'JOUEUR'),
              avatarUrl: latest.avatarUrl || null,
              avatarConfig: (latest.avatarConfig && typeof latest.avatarConfig === 'object') ? latest.avatarConfig : null,
              activity: actObj.activity,
              gameSlug: actObj.gameSlug,
              pageKind: actObj.pageKind,
              onlineAt: actObj.onlineAt
            });
          }
        });
        if (state.user && state.user.id) {
          const myUid = String(state.user.id);
          onlineUserIds.add(myUid);
          if (!onlineActivityMap.has(myUid)) {
            onlineActivityMap.set(myUid, detectCurrentActivity());
          }
        }
        onlineCount = Math.max(1, validKeys.length);
        notifyOnline();
      } catch (_) {}
    });

    async function trackSitePresence(targetCh) {
      if (!targetCh) return;
      try {
        const act = detectCurrentActivity();
        const cfg = (state.profile && state.profile.avatar_config && typeof state.profile.avatar_config === 'object' && Object.keys(state.profile.avatar_config).length)
          ? state.profile.avatar_config
          : readLocalAvatarCfgSafe();
        await targetCh.track({
          online_at: new Date().toISOString(),
          userId: state.user ? String(state.user.id) : null,
          user: state.profile ? state.profile.username : 'guest',
          avatarUrl: state.profile ? (state.profile.avatar_url || null) : null,
          avatarConfig: cfg,
          activity: act.activity,
          gameSlug: act.gameSlug,
          pageKind: act.pageKind
        });
      } catch (_) {}
    }

    ch._arcRetrack = () => trackSitePresence(ch);

    ch.subscribe(async (status) => {
      if (presenceChannel !== ch) return;
      if (status === 'SUBSCRIBED') {
        await trackSitePresence(ch);
        if (state.user && state.user.id) onlineUserIds.add(String(state.user.id));
        if (onlineCount === null) {
          onlineCount = 1;
        }
        notifyOnline();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      if (presenceChannel) {
        try { presenceChannel.untrack(); } catch (_) {}
      }
    });
  }

  function getRootPrefix() {
    const p = window.location.pathname.replace(/\\/g, '/');
    if (p.includes('/games/')) {
      const afterGames = p.split('/games/')[1] || '';
      return afterGames.includes('/') ? '../../' : '../';
    }
    return '';
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded === 'true') return resolve();
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Échec chargement ' + src)), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => { s.dataset.loaded = 'true'; resolve(); };
      s.onerror = () => reject(new Error('Échec chargement ' + src));
      document.head.appendChild(s);
    });
  }

  function toInternalEmail(username) {
    return `${String(username || '').trim().toLowerCase()}@${EMAIL_DOMAIN}`;
  }

  function generateRecoveryCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    let raw = '';
    for (let i = 0; i < bytes.length; i++) {
      raw += alphabet[bytes[i] % alphabet.length];
    }
    return `ARC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  }

  function notify() {
    const snap = getState();
    listeners.forEach((cb) => {
      try { cb(snap); } catch (_) {}
    });
  }

  function getState() {
    return {
      configured: state.configured,
      user: state.user,
      profile: state.profile,
      isGuest: !state.user
    };
  }

  function isConfigured() {
    const cfg = window.ARCADA_SUPABASE_CONFIG || {};
    return Boolean(
      typeof cfg.url === 'string' &&
      cfg.url.startsWith('https://') &&
      typeof cfg.anonKey === 'string' &&
      cfg.anonKey.length > 20
    );
  }

  async function fetchOwnProfile(uid, userObj = null) {
    if (!client || !uid) return null;
    const selectAttempts = [
      'id, username, avatar_url, bio, country_code, arcoins, global_score, cumulative_points, avatar_config, created_at, updated_at',
      'id, username, avatar_url, bio, country_code, arcoins, global_score, avatar_config, created_at, updated_at',
      'id, username, avatar_url, bio, country_code, arcoins, avatar_config, created_at, updated_at',
      'id, username, avatar_url, bio, country_code, arcoins, avatar_config, created_at',
      'id, username, avatar_url, bio, country_code, arcoins, created_at',
      'id, username, avatar_url, bio, country_code, created_at'
    ];
    let data = null;
    let lastError = null;
    for (let i = 0; i < selectAttempts.length; i++) {
      const res = await client
        .from('profiles')
        .select(selectAttempts[i])
        .eq('id', uid)
        .maybeSingle();
      if (!res.error && res.data) {
        data = res.data;
        lastError = null;
        break;
      }
      lastError = res.error;
      if (!res.error) break;
    }
    if (!data) {
      const u = userObj || state.user;
      const meta = (u && u.user_metadata) || {};
      const fallbackName = meta.username || (u && u.email ? String(u.email).split('@')[0] : null);
      if (fallbackName) {
        return {
          id: uid,
          username: String(fallbackName),
          avatar_url: null,
          avatar_config: readLocalAvatarCfgSafe(),
          bio: '',
          country_code: String(meta.country_code || 'FR').toUpperCase(),
          arcoins: 0,
          global_score: 0,
          cumulative_points: 0,
          created_at: (u && u.created_at) || null,
          updated_at: null
        };
      }
      return null;
    }
    return {
      ...data,
      avatar_config: (data.avatar_config && typeof data.avatar_config === 'object') ? data.avatar_config : null,
      arcoins: Number(data.arcoins || 0),
      global_score: Number(data.global_score || 0),
      cumulative_points: Number(data.cumulative_points || 0)
    };
  }

  async function getProfilesAvatarConfigs(userIds) {
    await init();
    if (!state.configured || !client || !Array.isArray(userIds) || !userIds.length) return {};
    const cleanIds = [...new Set(userIds.map((x) => String(x || '').trim()).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))];
    if (!cleanIds.length) return {};
    try {
      let { data, error } = await client
        .from('profiles')
        .select('id, username, avatar_url, avatar_config')
        .in('id', cleanIds);
      if (error) {
        ({ data, error } = await client
          .from('profiles')
          .select('id, username, avatar_url')
          .in('id', cleanIds));
      }
      if (error || !Array.isArray(data)) return {};
      const out = {};
      data.forEach((row) => {
        if (row && row.id) {
          out[String(row.id)] = {
            username: row.username || '',
            avatar_url: row.avatar_url || null,
            avatar_config: (row.avatar_config && typeof row.avatar_config === 'object') ? row.avatar_config : null
          };
        }
      });
      return out;
    } catch (_) {
      return {};
    }
  }

  async function updateHubVisibility(visible) {
    await init();
    if (!state.configured || !client || !state.user) return false;
    try {
      const val = Boolean(visible);
      const { error } = await client
        .from('profiles')
        .update({ hub_visible: val })
        .eq('id', state.user.id);
      if (error) return false;
      if (state.profile) state.profile = { ...state.profile, hub_visible: val };
      return true;
    } catch (_) {
      return false;
    }
  }

  let currentBanStatus = { banned: false, ban_type: 'none', ban_until: null, ban_reason: '' };

  async function fetchMyBanStatus() {
    if (!client || !state.user) {
      currentBanStatus = { banned: false, ban_type: 'none', ban_until: null, ban_reason: '' };
      syncBanOverlay();
      return currentBanStatus;
    }
    try {
      const { data, error } = await client.rpc('get_my_ban_status');
      if (!error && data && typeof data === 'object') {
        currentBanStatus = {
          banned: Boolean(data.banned),
          ban_type: data.ban_type || 'none',
          ban_until: data.ban_until || null,
          ban_reason: data.ban_reason || ''
        };
      } else {
        currentBanStatus = { banned: false, ban_type: 'none', ban_until: null, ban_reason: '' };
      }
    } catch (_) {
      currentBanStatus = { banned: false, ban_type: 'none', ban_until: null, ban_reason: '' };
    }
    syncBanOverlay();
    return currentBanStatus;
  }

  function formatBanRemaining(untilIso) {
    if (!untilIso) return '';
    const d = new Date(untilIso);
    if (Number.isNaN(d.getTime())) return '';
    const ms = d.getTime() - Date.now();
    if (ms <= 0) return 'Expiration imminente';
    const hrs = Math.ceil(ms / 3600000);
    const dateStr = d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    if (hrs >= 48) {
      const days = Math.ceil(hrs / 24);
      return `Fin du ban : ${dateStr} (environ ${days} jour${days > 1 ? 's' : ''})`;
    }
    return `Fin du ban : ${dateStr} (environ ${hrs} heure${hrs > 1 ? 's' : ''})`;
  }

  function syncBanOverlay() {
    if (typeof document === 'undefined' || !document.body) return;
    let ov = document.getElementById('arcBanOverlay');
    if (!currentBanStatus || !currentBanStatus.banned) {
      if (ov) ov.remove();
      return;
    }
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'arcBanOverlay';
      ov.className = 'arc-ban-overlay';
      document.body.appendChild(ov);
    }
    ov.innerHTML = '';

    const box = document.createElement('div');
    box.className = 'arc-ban-box';

    const icon = document.createElement('div');
    icon.className = 'arc-ban-icon';
    icon.innerHTML =
      '<svg class="arc-px-icon" width="42" height="42" viewBox="0 0 12 12" fill="none" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="3" y="1" width="6" height="1" fill="#ef4444"/><rect x="2" y="2" width="1" height="1" fill="#ef4444"/>' +
      '<rect x="9" y="2" width="1" height="1" fill="#ef4444"/><rect x="1" y="3" width="1" height="6" fill="#ef4444"/>' +
      '<rect x="10" y="3" width="1" height="6" fill="#ef4444"/><rect x="2" y="9" width="1" height="1" fill="#ef4444"/>' +
      '<rect x="9" y="9" width="1" height="1" fill="#ef4444"/><rect x="3" y="10" width="6" height="1" fill="#ef4444"/>' +
      '<rect x="3" y="5" width="6" height="2" fill="#f8fafc"/>' +
      '</svg>';

    const title = document.createElement('h1');
    title.className = 'arc-ban-title';
    title.textContent = 'VOUS AVEZ ÉTÉ BANNI DU JEU';

    const sub = document.createElement('p');
    sub.className = 'arc-ban-sub';
    sub.textContent = currentBanStatus.ban_type === 'temporary' && currentBanStatus.ban_until
      ? `Votre compte est suspendu temporairement. ${formatBanRemaining(currentBanStatus.ban_until)}.`
      : 'Votre compte a été banni définitivement par un administrateur Arcada.';

    box.append(icon, title, sub);

    if (currentBanStatus.ban_reason) {
      const reasonBox = document.createElement('div');
      reasonBox.className = 'arc-ban-reason';
      reasonBox.textContent = `Motif : ${currentBanStatus.ban_reason}`;
      box.appendChild(reasonBox);
    }

    const outBtn = document.createElement('button');
    outBtn.type = 'button';
    outBtn.className = 'arc-btn arc-ban-logout-btn';
    outBtn.textContent = 'SE DÉCONNECTER';
    outBtn.addEventListener('click', () => signOut());

    box.appendChild(outBtn);
    ov.appendChild(box);
  }

  // Double Moteur V4 :
  // Moteur 1 (Capital Record par jeu actif) : 1 000 -> 20 000 pts selon le meilleur rang atteint
  // Moteur 2 (Gain cumulatif par partie valide >= 15 s) : Solo +50..+600 pts ; 1v1 Victoire 200x / Égalité 100x / Défaite 0
  const RECORD_CAPITAL_POINTS_V4 = Object.freeze([1000, 2500, 4500, 7000, 10000, 13000, 16000, 20000]);
  const SOLO_TIER_POINTS_V4 = Object.freeze([50, 100, 175, 250, 325, 400, 500, 600]);
  const ONE_V_ONE_THRESHOLDS_V4 = Object.freeze([1, 3, 6, 10, 15, 22, 35, 50]);
  const ONE_V_ONE_MULTIPLIERS_V4 = Object.freeze([0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.8, 2.0]);
  const ONE_V_ONE_BASE_POINTS_V4 = Object.freeze({ win: 200, draw: 100, loss: 0 });
  const ONE_V_ONE_BASE_GAMES = new Set(['chess', 'checkers', 'pong', 'air-hockey']);
  const ONE_V_ONE_ONLINE_GAMES = new Set(['chess', 'checkers', 'pong', 'air-hockey', 'snake']);
  const REWORK_EXCLUDED_GAMES = new Set(['turbo-dash', 'dungeon-rpg', 'dungeon-quest', 'rc-racing']);

  function normalizeBase1v1GameId(gameId) {
    const clean = String(gameId || '').trim().toLowerCase();
    const m = clean.match(/^(chess|checkers|pong|air-hockey)(?:-(?:easy|medium|hard))?$/);
    if (m) return m[1];
    return clean;
  }

  function is1v1RankedGame(gameId) {
    return ONE_V_ONE_BASE_GAMES.has(normalizeBase1v1GameId(gameId));
  }

  function isReworkExcludedGame(gameId) {
    return REWORK_EXCLUDED_GAMES.has(String(gameId || '').trim().toLowerCase());
  }

  function patchArcadaRanksRuntime() {
    const orig = window.ArcadaRanks;
    if (!orig || orig.__arcDoubleEngineV4) return;

    const nextThresholds = Object.assign({}, orig.GAME_THRESHOLDS || {});
    // Paliers recalibrés : Pac-Man & 2048 -> Arcadien à 25 000
    nextThresholds['pacman'] = { asc: false, t: [1500, 3500, 6000, 9500, 13500, 17500, 21500, 25000] };
    nextThresholds['2048'] = { asc: false, t: [1000, 2500, 5000, 8500, 12500, 16500, 20500, 25000] };

    // Paliers 1v1 basés uniquement sur le nombre total de victoires sur le jeu
    const oneVOneCfg = { asc: false, is1v1: true, t: ONE_V_ONE_THRESHOLDS_V4.slice() };
    ['chess', 'checkers', 'pong', 'air-hockey'].forEach((baseId) => {
      nextThresholds[baseId] = oneVOneCfg;
      ['easy', 'medium', 'hard'].forEach((d) => {
        nextThresholds[`${baseId}-${d}`] = oneVOneCfg;
      });
    });
    if (nextThresholds['sudoku']) {
      ['easy', 'medium', 'hard'].forEach((d) => {
        if (!nextThresholds[`sudoku-${d}`]) nextThresholds[`sudoku-${d}`] = nextThresholds['sudoku'];
      });
    }

    const baseGlobalThr = Array.isArray(orig.GLOBAL_THRESHOLDS) && orig.GLOBAL_THRESHOLDS.length === 8
      ? orig.GLOBAL_THRESHOLDS.slice()
      : [5000, 50000, 120000, 200000, 300000, 420000, 520000, 1000000];
    baseGlobalThr[7] = 1000000;

    const nextGlobalLabels = baseGlobalThr.map((thr, idx) => (
      idx === 7
        ? '1 000 000+ PTS'
        : `${Number(thr).toLocaleString('fr-FR')}+ PTS`
    ));

    const tiersAll = Array.isArray(orig.TIERS) ? orig.TIERS : [];
    const globalTiersAll = Array.isArray(orig.GLOBAL_TIERS) ? orig.GLOBAL_TIERS : tiersAll;
    const unrankedTier = tiersAll[0] || { id: 'unranked', name: 'Non classé', color: '#94a3c4', icon: '' };

    function get1v1RankInfo(winsCount) {
      const w = Math.max(0, Math.floor(Number(winsCount) || 0));
      let idx = -1;
      for (let i = ONE_V_ONE_THRESHOLDS_V4.length - 1; i >= 0; i--) {
        if (w >= ONE_V_ONE_THRESHOLDS_V4[i]) {
          idx = i;
          break;
        }
      }
      if (idx < 0) {
        return {
          tier: unrankedTier,
          index: -1,
          multiplier: ONE_V_ONE_MULTIPLIERS_V4[0],
          recordCapital: 0,
          minWins: 0,
          nextWins: ONE_V_ONE_THRESHOLDS_V4[0],
          minMatches: 0,
          nextMatches: ONE_V_ONE_THRESHOLDS_V4[0],
          nextTier: tiersAll[1] || null
        };
      }
      const tier = tiersAll[idx + 1] || { id: 'bronze', name: 'Bronze', color: '#C47B47', icon: '' };
      const nxt = idx + 1 < ONE_V_ONE_THRESHOLDS_V4.length ? ONE_V_ONE_THRESHOLDS_V4[idx + 1] : null;
      return {
        tier,
        index: idx,
        multiplier: ONE_V_ONE_MULTIPLIERS_V4[idx],
        recordCapital: RECORD_CAPITAL_POINTS_V4[idx],
        minWins: ONE_V_ONE_THRESHOLDS_V4[idx],
        nextWins: nxt,
        minMatches: ONE_V_ONE_THRESHOLDS_V4[idx],
        nextMatches: nxt,
        nextTier: idx + 1 < ONE_V_ONE_THRESHOLDS_V4.length ? (tiersAll[idx + 2] || null) : null
      };
    }

    function getGameTierPatched(gameId, scoreVal) {
      const cleanId = String(gameId || '').trim().toLowerCase();
      if (is1v1RankedGame(cleanId)) {
        if (scoreVal === null || scoreVal === undefined || Number(scoreVal) <= 0) {
          return unrankedTier;
        }
        return get1v1RankInfo(scoreVal).tier;
      }
      const cfg = nextThresholds[cleanId] || nextThresholds[normalizeBase1v1GameId(cleanId)];
      const num = Number(scoreVal);
      if (!cfg || !Array.isArray(cfg.t) || !Number.isFinite(num) || num <= 0) {
        return unrankedTier;
      }
      if (cfg.asc) {
        for (let i = cfg.t.length - 1; i >= 0; i--) {
          if (num <= cfg.t[i]) return tiersAll[i + 1] || unrankedTier;
        }
        return tiersAll[1] || unrankedTier;
      }
      for (let i = cfg.t.length - 1; i >= 0; i--) {
        if (num >= cfg.t[i]) return tiersAll[i + 1] || unrankedTier;
      }
      return unrankedTier;
    }

    function getSoloTierReward(gameId, scoreVal) {
      const tier = getGameTierPatched(gameId, scoreVal);
      const idx = tiersAll.findIndex((t) => t && tier && t.id === tier.id);
      if (idx <= 0 || idx > SOLO_TIER_POINTS_V4.length) {
        return { tier, index: -1, points: 0, recordCapital: 0 };
      }
      return {
        tier,
        index: idx - 1,
        points: SOLO_TIER_POINTS_V4[idx - 1],
        recordCapital: RECORD_CAPITAL_POINTS_V4[idx - 1]
      };
    }

    function getRecordCapital(gameId, scoreVal) {
      const cleanId = String(gameId || '').trim().toLowerCase();
      if (!cleanId || isReworkExcludedGame(cleanId)) return 0;
      if (is1v1RankedGame(cleanId)) {
        return get1v1RankInfo(scoreVal).recordCapital;
      }
      return getSoloTierReward(cleanId, scoreVal).recordCapital;
    }

    // Rang Mondial : Arcadien s'obtient UNIQUEMENT avec 1 000 000+ PTS (condition 10x #1 supprimée)
    function getGlobalTierPatched(globalScore) {
      const score = Number(globalScore || 0);
      if (!Number.isFinite(score) || score <= 0) {
        return globalTiersAll[0] || unrankedTier;
      }
      if (score >= 1000000) {
        return globalTiersAll[8] || globalTiersAll[globalTiersAll.length - 1];
      }
      for (let i = 6; i >= 0; i--) {
        if (score >= baseGlobalThr[i]) {
          return globalTiersAll[i + 1] || globalTiersAll[0];
        }
      }
      return globalTiersAll[0] || unrankedTier;
    }

    window.ArcadaRanks = Object.freeze({
      ...orig,
      __arcDoubleEngineV4: true,
      __arcCumulativeV3: true,
      GAME_THRESHOLDS: nextThresholds,
      RECORD_CAPITAL_POINTS: RECORD_CAPITAL_POINTS_V4,
      TIER_POINTS: RECORD_CAPITAL_POINTS_V4,
      SOLO_TIER_POINTS: SOLO_TIER_POINTS_V4,
      ONE_V_ONE_THRESHOLDS: ONE_V_ONE_THRESHOLDS_V4,
      ONE_V_ONE_MULTIPLIERS: ONE_V_ONE_MULTIPLIERS_V4,
      ONE_V_ONE_BASE_POINTS: ONE_V_ONE_BASE_POINTS_V4,
      REWORK_EXCLUDED_GAMES,
      GLOBAL_THRESHOLDS: baseGlobalThr,
      GLOBAL_RANK_LABELS: nextGlobalLabels,
      is1v1Game: is1v1RankedGame,
      isReworkGame: isReworkExcludedGame,
      get1v1RankInfo,
      getSoloTierReward,
      getRecordCapital,
      getGameTier: getGameTierPatched,
      getGlobalTier: getGlobalTierPatched
    });
  }

  // Applique le patch immédiatement si js/ranks.js est déjà chargé dans la page (leaderboard, profile, succes...)
  patchArcadaRanksRuntime();

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const root = getRootPrefix();
      if (!window.ARCADA_SUPABASE_CONFIG) {
        try { await loadScriptOnce(`${root}config/supabase-config.js?v=6`); } catch (_) {}
      }
      if (!window.ArcadaIcons || window.ArcadaIcons.version !== 2) {
        try { await loadScriptOnce(`${root}js/pixel-icons.js?v=5`); } catch (_) {}
      }
      if (!window.ArcadaAudio) {
        loadScriptOnce(`${root}js/arcada-audio.js?v=2`).catch(() => {});
      }
      if (!window.ArcadaSettings) {
        loadScriptOnce(`${root}js/arcada-settings.js?v=4`).catch(() => {});
      }
      if (!window.ArcadaCountries) {
        try { await loadScriptOnce(`${root}js/countries.js?v=8`); } catch (_) {}
      }
      if (!window.ArcadaRanks) {
        try { await loadScriptOnce(`${root}js/ranks.js?v=30`); } catch (_) {}
      }
      patchArcadaRanksRuntime();
      if (!window.ArcadaAchievements) {
        try { await loadScriptOnce(`${root}js/achievements.js?v=8`); } catch (_) {}
      }
      if (!window.ArcadaChat && !window.location.pathname.replace(/\\/g, '/').includes('/games/')) {
        loadScriptOnce(`${root}js/chat.js?v=10`).catch(() => {});
      }

      if (!isConfigured()) {
        state = { configured: false, user: null, profile: null, isGuest: true };
        notify();
        return getState();
      }

      if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        await loadScriptOnce(SUPABASE_CDN);
      }

      const cfg = window.ARCADA_SUPABASE_CONFIG;
      client = window.supabase.createClient(cfg.url, cfg.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storage: window.localStorage
        }
      });

      state.configured = true;

      async function keepSessionAlive(forceRefresh = false) {
        if (!client || !state.configured) return;
        const now = Date.now();
        if (!forceRefresh && now - lastSessionRefreshAt < 60 * 1000) return;
        try {
          const { data: sData } = await client.auth.getSession();
          const sess = sData && sData.session ? sData.session : null;
          if (!sess || !sess.refresh_token) return;
          const expiresAtMs = Number(sess.expires_at || 0) * 1000;
          const remainingMs = expiresAtMs - now;
          // Rafraîchit en arrière-plan dès qu'il reste moins de 35 min ou sur forceRefresh périodique
          if (forceRefresh || !expiresAtMs || remainingMs < 35 * 60 * 1000) {
            lastSessionRefreshAt = now;
            const { data: refData } = await client.auth.refreshSession();
            if (refData && refData.session && refData.session.user) {
              state.user = refData.session.user;
              state.isGuest = false;
              if (!state.profile || state.profile.id !== refData.session.user.id) {
                state.profile = await fetchOwnProfile(refData.session.user.id, refData.session.user);
                notify();
              }
            }
          }
        } catch (_) {
          // Ne jamais déconnecter sur erreur réseau temporaire
        }
      }

      if (!sessionKeepAliveTimer && typeof window !== 'undefined') {
        sessionKeepAliveTimer = setInterval(() => {
          keepSessionAlive(false);
        }, 15 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') keepSessionAlive(false);
        });
        window.addEventListener('online', () => keepSessionAlive(true));
      }

      const [{ data: sessData }] = await Promise.all([
        client.auth.getSession(),
        loadFounders()
      ]);
      const user = sessData && sessData.session ? sessData.session.user : null;
      state.user = user;
      state.profile = user ? await fetchOwnProfile(user.id, user) : null;
      state.isGuest = !user;
      if (user) {
        await fetchMyBanStatus();
        keepSessionAlive(false);
      }

      client.auth.onAuthStateChange(async (event, session) => {
        const u = session ? session.user : null;
        if (!u && event !== 'SIGNED_OUT') {
          // Évite toute déconnexion intempestive hors clic explicite sur Déconnexion
          try {
            const { data: check } = await client.auth.getSession();
            if (check && check.session && check.session.user) return;
          } catch (_) {
            return;
          }
        }
        state.user = u;
        state.profile = u ? await fetchOwnProfile(u.id, u) : null;
        state.isGuest = !u;
        await fetchMyBanStatus();
        startPresence();
        startChatRealtime();
        refreshUnreadSummary();
        notify();
      });

      startPresence();
      startChatRealtime();
      refreshUnreadSummary();
      notify();
      if (state.user && window.ArcadaAchievements) {
        setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 900);
      }
      return getState();
    })();
    return initPromise;
  }

  function requireConfigured() {
    if (!state.configured || !client) {
      throw new Error('Backend Supabase non encore configuré. Renseigne config/supabase-config.js (voir SUPABASE_SETUP.md).');
    }
  }

  async function signUp(username, password, countryCode) {
    await init();
    requireConfigured();

    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    const cleanCountry = String(countryCode || 'FR').toUpperCase();

    if (!USERNAME_RE.test(cleanUser)) {
      throw new Error('Pseudo invalide : 3 à 20 caractères (lettres, chiffres, _ ou -).');
    }
    if (isUsernameProfane(cleanUser)) {
      throw new Error('Ce pseudo est interdit : les gros mots et insultes sont bloqués sur Arcada.');
    }
    if (cleanPass.length < 8) {
      throw new Error('Le mot de passe doit contenir au moins 8 caractères.');
    }

    try {
      const lastTs = Number(window.localStorage.getItem('arcada_last_signup_at') || 0);
      if (lastTs > 0 && Date.now() - lastTs < SIGNUP_COOLDOWN_MS) {
        const waitSec = Math.ceil((SIGNUP_COOLDOWN_MS - (Date.now() - lastTs)) / 1000);
        throw new Error(`Patiente encore ${waitSec} s avant de créer un autre compte.`);
      }
    } catch (coolErr) {
      if (coolErr && /Patiente encore/.test(coolErr.message)) throw coolErr;
    }

    const { data: available, error: availErr } = await client.rpc('check_username_available', {
      p_username: cleanUser.toLowerCase()
    });
    if (availErr) throw new Error('Erreur lors de la vérification du pseudo.');
    if (!available) throw new Error('Ce pseudo est déjà pris (majuscules/minuscules comprises). Choisis-en un autre.');

    const { data, error } = await client.auth.signUp({
      email: toInternalEmail(cleanUser),
      password: cleanPass,
      options: {
        data: {
          username: cleanUser,
          country_code: /^[A-Z]{2}$/.test(cleanCountry) ? cleanCountry : 'FR'
        }
      }
    });

    if (error) {
      const duplicate = error.code === 'user_already_exists' || /already registered/i.test(error.message);
      const recheck = duplicate ? null : await client.rpc('check_username_available', { p_username: cleanUser });
      if (duplicate || (recheck && !recheck.error && recheck.data === false)) {
        throw new Error('Ce pseudo est déjà utilisé.');
      }
      throw new Error(error.message || 'Impossible de créer le compte.');
    }

    if (!data.session) {
      throw new Error('La confirmation par e-mail est encore activée dans Supabase. Désactive "Confirm email" dans Authentication > Providers > Email.');
    }

    const recoveryCode = generateRecoveryCode();
    const { error: recErr } = await client.rpc('set_recovery_code', { p_code: recoveryCode });
    if (recErr) {
      throw new Error('Compte créé mais impossible d\'enregistrer le code de secours.');
    }

    try { window.localStorage.setItem('arcada_last_signup_at', String(Date.now())); } catch (_) {}

    state.user = data.user;
    state.profile = await fetchOwnProfile(data.user.id, data.user);
    state.isGuest = false;
    notify();
    if (window.ArcadaAchievements) {
      setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 700);
    }

    return { ok: true, profile: state.profile, recoveryCode };
  }

  async function signIn(username, password) {
    await init();
    requireConfigured();

    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    if (!cleanUser || !cleanPass) {
      throw new Error('Saisis ton pseudo et ton mot de passe.');
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: toInternalEmail(cleanUser),
      password: cleanPass
    });

    if (error) {
      throw new Error('Pseudo ou mot de passe incorrect.');
    }

    state.user = data.user;
    state.profile = await fetchOwnProfile(data.user.id, data.user);
    state.isGuest = false;
    const ban = await fetchMyBanStatus();
    notify();

    return { ok: true, profile: state.profile, ban };
  }

  async function signOut() {
    await init();
    // Sauvegarde synchrone + cloud de toute partie en cours AVANT révocation du jeton !
    try {
      const ev = new CustomEvent('arcada-before-signout', { detail: { promises: [] } });
      window.dispatchEvent(ev);
      if (ev.detail && Array.isArray(ev.detail.promises) && ev.detail.promises.length) {
        await Promise.race([
          Promise.allSettled(ev.detail.promises),
          new Promise((r) => setTimeout(r, 1500))
        ]);
      }
    } catch (_) {}
    if (client) {
      await client.auth.signOut();
    }
    state.user = null;
    state.profile = null;
    state.isGuest = true;
    currentBanStatus = { banned: false, ban_type: 'none', ban_until: null, ban_reason: '' };
    closeAdminModal();
    syncBanOverlay();
    notify();
  }

  function isCurrentUserAdmin() {
    return Boolean(state.user && state.profile && isAdmin(state.profile.username));
  }

  async function adminSetBan(targetUserId, banType, durationHours = null, reason = '') {
    await init();
    requireConfigured();
    if (!isCurrentUserAdmin()) throw new Error('Accès administrateur requis.');
    const payload = {
      p_target_user_id: String(targetUserId),
      p_ban_type: String(banType || 'none'),
      p_duration_hours: durationHours !== null && durationHours !== '' ? Number(durationHours) : null,
      p_reason: String(reason || '').trim().slice(0, 200)
    };
    const { data, error } = await client.rpc('admin_set_ban', payload);
    if (error) throw new Error(error.message || 'Impossible de modifier le statut du joueur.');
    invalidateLeaderboardCache();
    return data;
  }

  async function adminDeleteScore(targetUserId, gameId) {
    await init();
    requireConfigured();
    if (!isCurrentUserAdmin()) throw new Error('Accès administrateur requis.');
    const { error } = await client.rpc('admin_delete_score', {
      p_target_user_id: String(targetUserId),
      p_game_id: String(gameId)
    });
    if (error) throw new Error(error.message || 'Impossible de supprimer ce score.');
    invalidateLeaderboardCache(gameId);
    return true;
  }

  async function adminResetUserScores(targetUserId) {
    await init();
    requireConfigured();
    if (!isCurrentUserAdmin()) throw new Error('Accès administrateur requis.');
    const { data, error } = await client.rpc('admin_reset_user_scores', {
      p_target_user_id: String(targetUserId)
    });
    if (error) throw new Error(error.message || 'Impossible de réinitialiser les scores.');
    invalidateLeaderboardCache();
    return Number(data || 0);
  }

  async function adminResetUserPassword(targetUsername, newPassword) {
    await init();
    requireConfigured();
    if (!isCurrentUserAdmin()) throw new Error('Accès administrateur requis.');

    const cleanUser = String(targetUsername || '').trim();
    const cleanPass = String(newPassword || '');
    if (!cleanUser) throw new Error('Sélectionne ou saisis un pseudo.');
    if (cleanPass.length < 8) throw new Error('Mot de passe trop court (8 caractères minimum).');

    const { data, error } = await client.rpc('admin_reset_user_password', {
      p_target_username: cleanUser,
      p_new_password: cleanPass
    });

    if (error) {
      if (error.code === 'PGRST202' || /admin_reset_user_password/i.test(error.message || '')) {
        throw new Error('Fonction SQL admin_reset_user_password absente sur Supabase (exécute le script SQL RPC).');
      }
      throw new Error(error.message || 'Impossible de modifier le mot de passe.');
    }

    if (!data || data.ok !== true) {
      throw new Error((data && data.error) || 'Impossible de modifier le mot de passe.');
    }
    return { ok: true, username: data.username || cleanUser };
  }

  async function deleteOwnAccount(currentPassword, confirmPhrase) {
    await init();
    requireConfigured();
    if (!state.user || !state.profile) throw new Error('Tu dois être connecté.');

    const cleanPass = String(currentPassword || '');
    const cleanPhrase = String(confirmPhrase || '').trim();
    if (!cleanPass) throw new Error('Saisis ton mot de passe actuel.');
    if (cleanPhrase !== DELETE_CONFIRM_PHRASE) {
      throw new Error(`Tu dois recopier exactement : "${DELETE_CONFIRM_PHRASE}"`);
    }

    // Re-vérification stricte du mot de passe avant toute suppression
    const { error: authErr } = await client.auth.signInWithPassword({
      email: toInternalEmail(state.profile.username),
      password: cleanPass
    });
    if (authErr) {
      throw new Error('Mot de passe incorrect. Suppression annulée.');
    }

    const uid = state.user.id;
    // Supprime d'abord les avatars éventuels dans le bucket Storage
    await client.storage.from('avatars').remove([`${uid}/avatar.png`, `${uid}/avatar.jpeg`]).catch(() => {});

    const { error: delErr } = await client.rpc('delete_own_account', {
      p_confirm_phrase: cleanPhrase
    });
    if (delErr) {
      throw new Error(delErr.message || 'Impossible de supprimer le profil (exécute d\'abord security_hardening_v2.sql dans Supabase).');
    }

    try { await client.auth.signOut(); } catch (_) {}
    state.user = null;
    state.profile = null;
    state.isGuest = true;
    currentBanStatus = { banned: false, ban_type: 'none', ban_until: null, ban_reason: '' };
    closeAdminModal();
    syncBanOverlay();
    notify();
    return { ok: true };
  }

  async function resetPasswordWithCode(username, recoveryCode, newPassword) {
    await init();
    requireConfigured();

    const cleanUser = String(username || '').trim();
    const cleanCode = String(recoveryCode || '').replace(/\s+/g, '').toUpperCase();
    const cleanPass = String(newPassword || '');

    if (!USERNAME_RE.test(cleanUser)) throw new Error('Pseudo invalide.');
    if (cleanCode.length < 12) throw new Error('Code de secours invalide.');
    if (cleanPass.length < 8) throw new Error('Mot de passe trop court (8 caractères minimum).');

    const { data, error } = await client.rpc('reset_password_with_recovery_code', {
      p_username: cleanUser,
      p_recovery_code: cleanCode,
      p_new_password: cleanPass
    });

    if (error) {
      if (error.code === 'PGRST202' || /reset_password_with_recovery_code/i.test(error.message || '')) {
        throw new Error('Fonction SQL reset_password_with_recovery_code absente sur Supabase (exécute le script SQL RPC).');
      }
      throw new Error(error.message || 'Échec de la réinitialisation du mot de passe.');
    }

    if (!data || data.ok !== true) {
      const reason = data && data.reason;
      if (reason === 'locked') {
        throw new Error((data && data.error) || 'Trop de tentatives. Réessaie dans 15 minutes.');
      }
      if (reason === 'password_too_short') {
        throw new Error((data && data.error) || 'Mot de passe trop court (8 caractères minimum).');
      }
      throw new Error((data && data.error) || 'Code de secours invalide.');
    }

    return {
      ok: true,
      username: data.username || cleanUser,
      newRecoveryCode: data.new_recovery_code || null
    };
  }

  async function regenerateRecoveryCode() {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Tu dois être connecté.');

    const newCode = generateRecoveryCode();
    const { error } = await client.rpc('set_recovery_code', { p_code: newCode });
    if (error) throw new Error('Impossible de régénérer le code de secours.');
    return newCode;
  }

  async function updatePassword(newPassword) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Tu dois être connecté.');
    const cleanPass = String(newPassword || '');
    if (cleanPass.length < 8) {
      throw new Error('Le nouveau mot de passe doit contenir au moins 8 caractères.');
    }
    const { error } = await client.auth.updateUser({ password: cleanPass });
    if (error) throw new Error(error.message || 'Impossible de modifier le mot de passe.');
    return { ok: true };
  }

  async function updateProfile({ bio, country_code }) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise.');

    const cleanBio = String(bio || '')
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .trim()
      .slice(0, 160);
    const cleanCountry = String(country_code || 'FR').toUpperCase();
    if (!/^[A-Z]{2}$/.test(cleanCountry)) throw new Error('Code pays invalide.');

    let { data, error } = await client
      .from('profiles')
      .update({ bio: cleanBio, country_code: cleanCountry })
      .eq('id', state.user.id)
      .select('id, username, avatar_url, bio, country_code, arcoins, avatar_config, created_at, updated_at')
      .single();
    if (error) {
      ({ data, error } = await client
        .from('profiles')
        .update({ bio: cleanBio, country_code: cleanCountry })
        .eq('id', state.user.id)
        .select('id, username, avatar_url, bio, country_code, created_at')
        .single());
    }

    if (error) throw new Error(error.message || 'Erreur lors de la sauvegarde du profil.');
    state.profile = {
      ...data,
      avatar_config: (data && data.avatar_config) || (state.profile && state.profile.avatar_config) || null,
      arcoins: Number((data && data.arcoins) ?? (state.profile && state.profile.arcoins) ?? 0)
    };
    notify();
    if (window.ArcadaAchievements) {
      setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 350);
    }
    return data;
  }

  // Vérification réelle des octets magiques PNG / JPEG (pas seulement l'extension !)
  async function detectRealImageType(file) {
    const buf = await file.slice(0, 12).arrayBuffer();
    const b = new Uint8Array(buf);
    const isPng =
      b.length >= 8 &&
      b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 &&
      b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A;
    if (isPng) return { mime: 'image/png', ext: 'png' };

    const isJpeg = b.length >= 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
    if (isJpeg) return { mime: 'image/jpeg', ext: 'jpeg' };

    return null;
  }

  // Ré-encodage sur canvas 256x256 : supprime EXIF et neutralise tout contenu malveillant
  async function sanitizeAvatarToBlob(file) {
    if (!file) throw new Error('Aucun fichier sélectionné.');
    if (file.size > MAX_RAW_UPLOAD_BYTES) {
      throw new Error('Fichier trop lourd (maximum 6 Mo avant compression).');
    }

    const detected = await detectRealImageType(file);
    if (!detected) {
      throw new Error('Format refusé : seules les vraies images .PNG et .JPEG sont autorisées.');
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image corrompue ou illisible.'));
        el.src = objectUrl;
      });

      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      const minSide = Math.min(img.width, img.height);
      const sx = Math.floor((img.width - minSide) / 2);
      const sy = Math.floor((img.height - minSide) / 2);
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

      let outMime = detected.mime;
      let outExt = detected.ext;
      let blob = await new Promise((resolve) => canvas.toBlob(resolve, outMime, 0.9));

      // Si PNG dépasse 512 Ko, compresse proprement en JPEG pour respecter la limite serveur
      if (!blob || blob.size > MAX_AVATAR_BYTES) {
        outMime = 'image/jpeg';
        outExt = 'jpeg';
        blob = await new Promise((resolve) => canvas.toBlob(resolve, outMime, 0.84));
      }

      if (!blob || blob.size > MAX_AVATAR_BYTES) {
        throw new Error('L\'image dépasse la limite de 512 Ko même après redimensionnement.');
      }

      return { blob, mime: outMime, ext: outExt };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function uploadAvatar(file) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise.');

    const { blob, mime, ext } = await sanitizeAvatarToBlob(file);
    const uid = state.user.id;
    const otherExt = ext === 'png' ? 'jpeg' : 'png';
    const path = `${uid}/avatar.${ext}`;

    // Nettoyer l'autre extension éventuelle dans son dossier isolé
    await client.storage.from('avatars').remove([`${uid}/avatar.${otherExt}`]).catch(() => {});

    const { error: upErr } = await client.storage.from('avatars').upload(path, blob, {
      upsert: true,
      contentType: mime,
      cacheControl: '3600'
    });
    if (upErr) throw new Error(upErr.message || 'Échec de l\'upload de l\'avatar.');

    const { data: urlData } = client.storage.from('avatars').getPublicUrl(path);
    const avatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    let { data: prof, error: profErr } = await client
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', uid)
      .select('id, username, avatar_url, bio, country_code, arcoins, avatar_config, created_at, updated_at')
      .single();
    if (profErr) {
      ({ data: prof, error: profErr } = await client
        .from('profiles')
        .update({ avatar_url: avatarUrl })
        .eq('id', uid)
        .select('id, username, avatar_url, bio, country_code, created_at')
        .single());
    }

    if (profErr) throw new Error(profErr.message || 'Impossible de lier l\'avatar au profil.');
    state.profile = {
      ...prof,
      avatar_config: (prof && prof.avatar_config) || (state.profile && state.profile.avatar_config) || null,
      arcoins: Number((prof && prof.arcoins) ?? (state.profile && state.profile.arcoins) ?? 0)
    };
    notify();
    if (window.ArcadaAchievements) {
      setTimeout(() => window.ArcadaAchievements.checkAndNotifyCurrentUser(), 350);
    }
    return prof;
  }

  async function removeAvatar() {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise.');

    const uid = state.user.id;
    await client.storage.from('avatars').remove([`${uid}/avatar.png`, `${uid}/avatar.jpeg`]).catch(() => {});

    let { data: prof, error } = await client
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', uid)
      .select('id, username, avatar_url, bio, country_code, arcoins, avatar_config, created_at, updated_at')
      .single();
    if (error) {
      ({ data: prof, error } = await client
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', uid)
        .select('id, username, avatar_url, bio, country_code, created_at')
        .single());
    }

    if (error) throw new Error('Impossible de supprimer l\'avatar.');
    state.profile = {
      ...prof,
      avatar_config: (prof && prof.avatar_config) || (state.profile && state.profile.avatar_config) || null,
      arcoins: Number((prof && prof.arcoins) ?? (state.profile && state.profile.arcoins) ?? 0)
    };
    notify();
    return prof;
  }

  const ONE_V_ONE_UNIT_RE = /^(chess|checkers|pong|air-hockey)(?:-(?:easy|medium|hard))?$/;

  function normalizeScoreUnit(gameId, unit) {
    if (ONE_V_ONE_UNIT_RE.test(String(gameId || '').trim().toLowerCase())) return 'vict';
    return unit || 'pts';
  }

  async function ensureActiveAuthSession() {
    if (!state.configured || !client) return null;
    try {
      const { data: sData } = await client.auth.getSession();
      let sess = sData && sData.session ? sData.session : null;
      if (sess && sess.expires_at) {
        const remainingMs = Number(sess.expires_at) * 1000 - Date.now();
        if (remainingMs < 120 * 1000 && sess.refresh_token) {
          const { data: refData } = await client.auth.refreshSession();
          if (refData && refData.session) sess = refData.session;
        }
      }
      if (sess && sess.user) {
        state.user = sess.user;
        state.isGuest = false;
        return sess;
      }
      if (state.user) {
        const { data: refData } = await client.auth.refreshSession();
        if (refData && refData.session && refData.session.user) {
          state.user = refData.session.user;
          state.isGuest = false;
          return refData.session;
        }
      }
    } catch (_) {}
    return null;
  }

  async function startGameSession(gameId) {
    await init();
    if (!state.configured || !client) return null;
    const activeSess = await ensureActiveAuthSession();
    if (!activeSess || !state.user) return null;
    const cleanGid = String(gameId || '').trim();
    if (!/^[a-z0-9-]{2,40}$/.test(cleanGid)) return null;
    try {
      const { data, error } = await client.rpc('start_signed_game_session', { p_game_id: cleanGid });
      if (error || !data || data.error || !data.session_id || !data.session_token) {
        console.error('[Arcada Score]', cleanGid, 0, error || (data && (data.error || data)) || 'invalid_session_response');
        return null;
      }
      return {
        session_id: String(data.session_id),
        session_token: data.session_token ? String(data.session_token) : null
      };
    } catch (err) {
      console.error('[Arcada Score]', cleanGid, 0, err);
      return null;
    }
  }

  async function submitScore(gameId, score, sessionInfo = null, isFinal = false, telemetry = null, durationSec = null) {
    await init();
    const cleanGid = String(gameId || '').trim();
    const cleanScore = Math.round(Number(score));
    const cleanDuration = (durationSec !== null && durationSec !== undefined && Number.isFinite(Number(durationSec)))
      ? Math.max(0, Math.floor(Number(durationSec)))
      : null;
    if (!state.configured || !client) {
      return { saved: false, reason: 'guest' };
    }
    const activeSess = await ensureActiveAuthSession();
    if (!activeSess || !state.user) {
      console.error('[Arcada Score]', cleanGid, cleanScore, 'no_active_session');
      return { saved: false, reason: 'guest' };
    }
    if (!cleanGid || isReworkExcludedGame(cleanGid) || !Number.isFinite(cleanScore) || cleanScore <= 0) {
      return { saved: false, reason: isReworkExcludedGame(cleanGid) ? 'rework_game' : 'invalid' };
    }
    let sid = sessionInfo && sessionInfo.session_id ? String(sessionInfo.session_id) : '';
    let token = sessionInfo && sessionInfo.session_token ? String(sessionInfo.session_token) : '';
    const hasValidSession = /^[0-9a-f-]{36}$/i.test(sid) && /^[0-9a-f]{32,128}$/i.test(token);
    if (!hasValidSession) {
      const fresh = await startGameSession(cleanGid);
      if (fresh && fresh.session_id && fresh.session_token) {
        sid = fresh.session_id;
        token = fresh.session_token;
      }
    }
    const finalValidSession = /^[0-9a-f-]{36}$/i.test(sid) && /^[0-9a-f]{32,128}$/i.test(token);
    try {
      let data = null;
      let error = null;
      if (finalValidSession) {
        ({ data, error } = await client.rpc('submit_score', {
          p_game_id: cleanGid,
          p_score: cleanScore,
          p_session_id: sid,
          p_session_token: token,
          p_is_final: Boolean(isFinal),
          p_telemetry: telemetry && typeof telemetry === 'object' ? telemetry : null,
          p_duration_sec: cleanDuration
        }));
        // Compatibilité rétroactive si la signature à 7 paramètres n'est pas encore déployée
        if (error && (error.code === 'PGRST202' || /p_duration_sec|p_telemetry|function.*submit_score/i.test(error.message || ''))) {
          ({ data, error } = await client.rpc('submit_score', {
            p_game_id: cleanGid,
            p_score: cleanScore,
            p_session_id: sid,
            p_session_token: token,
            p_is_final: Boolean(isFinal),
            p_telemetry: telemetry && typeof telemetry === 'object' ? telemetry : null
          }));
        }
        if (error && (error.code === 'PGRST202' || /p_telemetry|function.*submit_score/i.test(error.message || ''))) {
          ({ data, error } = await client.rpc('submit_score', {
            p_game_id: cleanGid,
            p_score: cleanScore,
            p_session_id: sid,
            p_session_token: token,
            p_is_final: Boolean(isFinal)
          }));
        }
      } else {
        // Secours si start_signed_game_session indisponible : tente submit_score directement
        ({ data, error } = await client.rpc('submit_score', {
          p_game_id: cleanGid,
          p_score: cleanScore,
          p_session_id: null,
          p_session_token: null,
          p_is_final: Boolean(isFinal),
          p_telemetry: telemetry && typeof telemetry === 'object' ? telemetry : null,
          p_duration_sec: cleanDuration
        }));
        if (error && (error.code === 'PGRST202' || /p_duration_sec|p_telemetry|function.*submit_score/i.test(error.message || ''))) {
          ({ data, error } = await client.rpc('submit_score', {
            p_game_id: cleanGid,
            p_score: cleanScore,
            p_session_id: null,
            p_session_token: null,
            p_is_final: Boolean(isFinal),
            p_telemetry: telemetry && typeof telemetry === 'object' ? telemetry : null
          }));
        }
        if (error && (error.code === 'PGRST202' || /p_telemetry|function.*submit_score/i.test(error.message || ''))) {
          ({ data, error } = await client.rpc('submit_score', {
            p_game_id: cleanGid,
            p_score: cleanScore
          }));
        }
      }
      if (error) {
        console.error('[Arcada Score]', cleanGid, cleanScore, error);
        return { saved: false, reason: error.message || 'rpc_error', isRpcError: true, error };
      }
      if (data && data.saved === false && !data.checkpoint && !data.global_awarded) {
        const silentReasons = new Set(['cooldown', 'too_fast', 'guest']);
        if (data.error || (data.reason && !silentReasons.has(data.reason))) {
          console.error('[Arcada Score]', cleanGid, cleanScore, data.error || data);
        }
      }
      if (data && state.profile) {
        const nextProf = { ...state.profile };
        if (typeof data.global_score === 'number') nextProf.global_score = Number(data.global_score);
        if (typeof data.cumulative_points === 'number') nextProf.cumulative_points = Number(data.cumulative_points);
        state.profile = nextProf;
      }
      if (data && (data.saved || data.is_new_best || data.global_awarded || Number(data.record_pts_added) > 0)) {
        invalidateLeaderboardCache(cleanGid);
      }
      return data || { saved: false, reason: 'empty_response' };
    } catch (err) {
      console.error('[Arcada Score]', cleanGid, cleanScore, err);
      return { saved: false, reason: (err && err.message) || 'network_error', isRpcError: true, error: err };
    }
  }

  async function submit1v1Match({ gameId, outcome, durationSec = 0, matchId = null, mode = '1v1_local' } = {}) {
    await init();
    const baseGid = normalizeBase1v1GameId(gameId);
    const cleanOutcome = ['win', 'draw', 'loss'].includes(String(outcome || '').toLowerCase())
      ? String(outcome).toLowerCase()
      : 'loss';
    const cleanDur = Math.max(0, Math.floor(Number(durationSec) || 0));
    const cleanMode = mode === '1v1_online' ? '1v1_online' : '1v1_local';
    if (!state.configured || !client) return { ok: false, reason: 'guest' };
    const activeSess = await ensureActiveAuthSession();
    if (!activeSess || !state.user) return { ok: false, reason: 'guest' };
    if (!ONE_V_ONE_ONLINE_GAMES.has(baseGid)) return { ok: false, reason: 'not_1v1' };
    if (cleanDur < 15) return { ok: false, reason: 'too_short', points_added: 0 };

    try {
      const { data, error } = await client.rpc('award_1v1_match_points', {
        p_game_id: baseGid,
        p_outcome: cleanOutcome,
        p_duration_sec: cleanDur,
        p_match_id: matchId ? String(matchId).slice(0, 80) : null,
        p_mode: cleanMode
      });
      if (error) {
        console.error('[Arcada 1v1]', baseGid, cleanOutcome, error);
        return { ok: false, reason: error.message || 'rpc_error', isRpcError: true };
      }
      if (data && data.ok) {
        if (state.profile) {
          const nextProf = { ...state.profile };
          if (typeof data.global_score === 'number') nextProf.global_score = Number(data.global_score);
          if (typeof data.cumulative_points === 'number') nextProf.cumulative_points = Number(data.cumulative_points);
          state.profile = nextProf;
        }
        invalidateLeaderboardCache();
        return data;
      }
      return data || { ok: false, reason: 'empty_response' };
    } catch (err) {
      console.error('[Arcada 1v1]', baseGid, cleanOutcome, err);
      return { ok: false, reason: (err && err.message) || 'network_error', isRpcError: true };
    }
  }

  async function getMy1v1Wins(gameId) {
    await init();
    if (!state.configured || !client || !state.user) return 0;
    const baseGid = normalizeBase1v1GameId(gameId);
    let statWins = 0;
    let scoreWinsSum = 0;
    try {
      const variants = [baseGid, `${baseGid}-easy`, `${baseGid}-medium`, `${baseGid}-hard`];
      const [stRes, scRes] = await Promise.all([
        client
          .from('user_1v1_stats')
          .select('wins')
          .eq('user_id', state.user.id)
          .eq('game_id', baseGid)
          .maybeSingle(),
        client
          .from('scores')
          .select('best_score')
          .eq('user_id', state.user.id)
          .in('game_id', variants)
      ]);
      if (!stRes.error && stRes.data) statWins = Math.max(0, Number(stRes.data.wins || 0));
      if (!scRes.error && Array.isArray(scRes.data)) {
        scoreWinsSum = scRes.data.reduce((acc, row) => acc + Math.max(0, Number(row.best_score || 0)), 0);
      }
    } catch (_) {}
    return Math.max(statWins, scoreWinsSum);
  }

  async function getMy1v1Matches(gameId) {
    return getMy1v1Wins(gameId);
  }

  async function getMyBestScore(gameId) {
    await init();
    if (!state.configured || !client || !state.user) return null;
    const { data, error } = await client
      .from('scores')
      .select('best_score')
      .eq('user_id', state.user.id)
      .eq('game_id', gameId)
      .maybeSingle();
    if (error || !data) return null;
    return Number(data.best_score);
  }

  async function getMyAllScores() {
    await init();
    if (!state.configured || !client || !state.user) return [];
    const { data, error } = await client
      .from('scores')
      .select('game_id, best_score, updated_at, games_meta(score_unit, sort_order)')
      .eq('user_id', state.user.id)
      .order('updated_at', { ascending: false });
    if (error || !data) return [];
    return data;
  }

  async function getTotalPlayers(force = false) {
    await init();
    if (!state.configured || !client) return null;
    if (!force && totalPlayersCache !== null) return totalPlayersCache;
    if (!force && totalPlayersPromise) return totalPlayersPromise;
    totalPlayersPromise = (async () => {
      const { data, error } = await client.rpc('get_total_players');
      totalPlayersPromise = null;
      if (error) return totalPlayersCache;
      totalPlayersCache = Number(data || 0);
      return totalPlayersCache;
    })();
    return totalPlayersPromise;
  }

  function getOnlineCount() {
    return onlineCount;
  }

  function onOnlineCount(cb) {
    if (typeof cb !== 'function') return () => {};
    onlineListeners.add(cb);
    if (onlineCount !== null) {
      try { cb(onlineCount); } catch (_) {}
    } else {
      init().then(() => {
        if (onlineCount !== null) {
          try { cb(onlineCount); } catch (_) {}
        }
      });
    }
    return () => onlineListeners.delete(cb);
  }

  function renderStatusPills(container, options = {}) {
    if (!container) return;
    const root = options.rootPrefix ?? getRootPrefix();
    container.innerHTML = '';
    container.classList.add('arc-status-group');

    const onlinePill = document.createElement('span');
    onlinePill.className = 'arc-stat-pill arc-pill-online';
    onlinePill.title = 'Nombre de joueurs en ligne maintenant';
    onlinePill.setAttribute('aria-label', 'Nombre de joueurs en ligne maintenant');
    const dot = document.createElement('span');
    dot.className = 'arc-online-dot';
    dot.setAttribute('aria-hidden', 'true');
    const onlineVal = document.createElement('strong');
    onlineVal.className = 'arc-pill-val';
    onlineVal.textContent = onlineCount !== null ? onlineCount.toLocaleString('fr-FR') : '1';
    onlinePill.append(dot, onlineVal);

    const regPill = document.createElement('a');
    regPill.href = `${root}leaderboard.html?tab=players`;
    regPill.className = 'arc-stat-pill arc-pill-registered';
    regPill.title = 'Nombre total de joueurs inscrits sur Arcada';
    regPill.setAttribute('aria-label', 'Nombre total de joueurs inscrits sur Arcada');
    const regVal = document.createElement('strong');
    regVal.className = 'arc-pill-val';
    regVal.textContent = totalPlayersCache !== null ? totalPlayersCache.toLocaleString('fr-FR') : '—';
    regPill.append(regVal);

    container.append(onlinePill, regPill);

    onOnlineCount((cnt) => {
      if (cnt !== null) onlineVal.textContent = Number(cnt).toLocaleString('fr-FR');
    });
    getTotalPlayers().then((tot) => {
      if (tot !== null) regVal.textContent = Number(tot).toLocaleString('fr-FR');
    });
  }

  // ==================== CACHE LOCAL 30s SUR LES CLASSEMENTS ====================
  function readLbCache(cacheKey) {
    const now = Date.now();
    const mem = lbMemoryCache.get(cacheKey);
    if (mem && (now - mem.ts) < LEADERBOARD_CACHE_TTL_MS) {
      return mem.data;
    }
    try {
      const raw = window.localStorage.getItem(LEADERBOARD_CACHE_PREFIX + cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ts && (now - parsed.ts) < LEADERBOARD_CACHE_TTL_MS && Array.isArray(parsed.data)) {
        lbMemoryCache.set(cacheKey, parsed);
        return parsed.data;
      }
    } catch (_) {}
    return null;
  }

  function writeLbCache(cacheKey, data) {
    if (!Array.isArray(data)) return;
    const entry = { ts: Date.now(), data };
    lbMemoryCache.set(cacheKey, entry);
    try {
      window.localStorage.setItem(LEADERBOARD_CACHE_PREFIX + cacheKey, JSON.stringify(entry));
    } catch (_) {}
  }

  function invalidateLeaderboardCache(gameId = null) {
    if (!gameId) {
      lbMemoryCache.clear();
    } else {
      for (const k of lbMemoryCache.keys()) {
        if (k.startsWith('global_') || k.startsWith(`game_${gameId}_`)) {
          lbMemoryCache.delete(k);
        }
      }
    }
    try {
      const toRemove = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (!k || !k.startsWith(LEADERBOARD_CACHE_PREFIX)) continue;
        if (!gameId || k.startsWith(`${LEADERBOARD_CACHE_PREFIX}global_`) || k.startsWith(`${LEADERBOARD_CACHE_PREFIX}game_${gameId}_`)) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch (_) {}
  }

  async function getGameLeaderboard(gameId, limit = 50, force = false) {
    await init();
    if (!state.configured || !client) return [];
    const cacheKey = `game_${gameId}_${limit}`;
    if (!force) {
      const cached = readLbCache(cacheKey);
      if (cached) return cached;
    }
    const { data, error } = await client.rpc('get_game_leaderboard', {
      p_game_id: gameId,
      p_limit: limit
    });
    if (error) return [];
    const rows = (data || []).filter((r) => Number(r.best_score) > 0).map((r, idx) => {
      const isVoidTie = gameId === 'horror-terminal' && Number(r.best_score) >= 25;
      return {
        ...r,
        score_unit: normalizeScoreUnit(gameId, r.score_unit),
        rank: isVoidTie ? 1 : Number(r.rank || (idx + 1)),
        is_tie_first: isVoidTie
      };
    });
    if (gameId === 'horror-terminal') {
      const tieCount = rows.filter((r) => r.is_tie_first).length;
      rows.forEach((r) => { r.tie_first_count = r.is_tie_first ? tieCount : 0; });
    }
    writeLbCache(cacheKey, rows);
    return rows;
  }

  // Classement mondial Double Moteur V4 :
  // - Moteur 1 (Capital Record par jeu actif) : 1 000 -> 20 000 pts (hors jeux en rework : dungeon-rpg, turbo-dash)
  //   • Solo : basé sur le meilleur score / chrono du jeu
  //   • 1v1 (Local & Online) : basé uniquement sur le nombre total de victoires (1, 3, 6, 10, 15, 22, 35, 50)
  // - Moteur 2 (Cumul de parties valides >= 15 s) : profiles.cumulative_points
  //   • Solo : +50..+600 pts selon le palier de la partie
  //   • 1v1 : Victoire 200x / Égalité 100x / Défaite 0 pt
  // - Score Mondial Total = Moteur 1 + Moteur 2
  // - Rang Mondial Arcadien : uniquement 1 000 000+ PTS (sans condition 10x #1)
  async function getGlobalLeaderboard(limit = 200, force = false) {
    await init();
    if (!state.configured || !client) return [];
    const cacheKey = `global_v4_${limit}_${isCurrentUserAdmin() ? 'adm' : 'pub'}`;
    if (!force) {
      const cached = readLbCache(cacheKey);
      if (cached) return cached;
    }

    const profilesPromise = client
      .from('profiles')
      .select('id, username, avatar_url, country_code, bio, cumulative_points, global_score, created_at')
      .then((res) => {
        if (res.error && /cumulative_points|global_score|42703|column|permission/i.test(`${res.error.code || ''} ${res.error.message || ''}`)) {
          return client
            .from('profiles')
            .select('id, username, avatar_url, country_code, bio, created_at')
            .then((fb) => ({ ...fb, _noCumulativeCol: true }));
        }
        return res;
      });

    // Lecture souple de plays_count (avec repli automatique sur submissions_count si besoin)
    const scoresPromise = client
      .from('scores')
      .select('user_id, game_id, best_score, submissions_count, plays_count, updated_at')
      .then((res) => {
        if (res.error && /plays_count|42703|column/i.test(`${res.error.code || ''} ${res.error.message || ''}`)) {
          return client.from('scores').select('user_id, game_id, best_score, submissions_count, updated_at');
        }
        return res;
      });

    const stats1v1Promise = client
      .from('user_1v1_stats')
      .select('user_id, game_id, matches_played, wins, draws, losses')
      .then((res) => (res.error ? { data: [] } : res), () => ({ data: [] }));

    const reqs = [
      profilesPromise,
      scoresPromise,
      client.from('games_meta').select('game_id, is_ranked, sort_order, score_unit'),
      client.rpc('get_visible_user_ids_excluded').then((r) => r, () => ({ data: [] })),
      isCurrentUserAdmin()
        ? client.rpc('admin_list_bans').then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      stats1v1Promise
    ];
    const [profRes, scoreRes, metaRes, exclRes, bansRes, stats1v1Res] = await Promise.all(reqs);

    if (profRes.error || scoreRes.error) return [];
    const hasCumulativeCol = !profRes._noCumulativeCol;
    const excludedIds = new Set((exclRes && Array.isArray(exclRes.data) ? exclRes.data : []).map((x) => x.user_id));
    const adminBanMap = new Map((bansRes && Array.isArray(bansRes.data) ? bansRes.data : []).map((b) => [b.user_id, b]));

    const profiles = (profRes.data || []).filter((p) => !excludedIds.has(p.id));
    const scores = (scoreRes.data || []).filter((s) => !excludedIds.has(s.user_id));
    const metaMap = new Map((metaRes.data || []).map((m) => [m.game_id, m]));
    const profMap = new Map(profiles.map((p) => [p.id, p]));

    const oneVOneByUser = new Map();
    const oneVOneTotalMatchesByUser = new Map();
    (Array.isArray(stats1v1Res && stats1v1Res.data) ? stats1v1Res.data : []).forEach((st) => {
      if (!st || !st.user_id || excludedIds.has(st.user_id)) return;
      const uid = String(st.user_id);
      if (!oneVOneByUser.has(uid)) oneVOneByUser.set(uid, {});
      const mCnt = Math.max(0, Number(st.matches_played || 0));
      oneVOneByUser.get(uid)[String(st.game_id)] = {
        matches_played: mCnt,
        wins: Math.max(0, Number(st.wins || 0)),
        draws: Math.max(0, Number(st.draws || 0)),
        losses: Math.max(0, Number(st.losses || 0))
      };
      oneVOneTotalMatchesByUser.set(uid, (oneVOneTotalMatchesByUser.get(uid) || 0) + mCnt);
    });

    // Mise à jour exacte des 10 premiers joueurs créés (ordre chronologique immuable)
    const oldestFirst = [...profiles].sort((a, b) => {
      const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return diff !== 0 ? diff : String(a.id).localeCompare(String(b.id));
    });
    founderMap.clear();
    oldestFirst.slice(0, 10).forEach((p, idx) => founderMap.set(p.id, idx + 1));
    foundersLoaded = true;

    const byGame = new Map();
    const local1v1WinsByUser = new Map(); // uid -> { baseGame -> sum(best_score) }
    for (const s of scores) {
      const m = metaMap.get(s.game_id);
      if (m && !m.is_ranked) continue;
      if (isReworkExcludedGame(s.game_id)) continue;
      if (!profMap.has(s.user_id)) continue;
      if (Number(s.best_score) <= 0) continue;
      if (!byGame.has(s.game_id)) byGame.set(s.game_id, []);
      byGame.get(s.game_id).push(s);
      if (is1v1RankedGame(s.game_id)) {
        const uid = String(s.user_id);
        const baseG = normalizeBase1v1GameId(s.game_id);
        if (!local1v1WinsByUser.has(uid)) local1v1WinsByUser.set(uid, {});
        local1v1WinsByUser.get(uid)[baseG] = (local1v1WinsByUser.get(uid)[baseG] || 0) + Math.max(0, Number(s.best_score || 0));
      }
    }

    const userAgg = new Map();

    for (const [gameId, list] of byGame.entries()) {
      const m = metaMap.get(gameId) || { sort_order: 'desc' };
      const isAsc = m.sort_order === 'asc';
      list.sort((a, b) => {
        const diff = isAsc ? (Number(a.best_score) - Number(b.best_score)) : (Number(b.best_score) - Number(a.best_score));
        if (diff !== 0) return diff;
        return new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
      });

      const n = list.length;
      const wrScore = n > 0 ? Number(list[0].best_score) : 0;
      const is1v1 = is1v1RankedGame(gameId);
      const base1v1 = normalizeBase1v1GameId(gameId);

      list.forEach((s, idx) => {
        const bestVal = Number(s.best_score);
        const isVoidTieFirst = gameId === 'horror-terminal' && bestVal >= 25;
        const pos = isVoidTieFirst ? 1 : (idx + 1);
        const playsCount = Math.max(1, Number(s.plays_count ?? s.submissions_count ?? 1));
        const uid = String(s.user_id);

        let gameCapitalPts = 0;
        let gameRunPts = 0;
        let wins1v1 = 0;
        let mult1v1 = 0.5;
        if (is1v1) {
          const u1v1 = oneVOneByUser.get(uid);
          const statWins = (u1v1 && u1v1[base1v1]) ? u1v1[base1v1].wins : 0;
          const locWins = (local1v1WinsByUser.get(uid) && local1v1WinsByUser.get(uid)[base1v1]) || 0;
          wins1v1 = Math.max(statWins, locWins);
          const rInfo = window.ArcadaRanks && window.ArcadaRanks.get1v1RankInfo
            ? window.ArcadaRanks.get1v1RankInfo(wins1v1)
            : { multiplier: 0.5, recordCapital: 0 };
          mult1v1 = rInfo.multiplier;
          gameCapitalPts = Number(rInfo.recordCapital || 0);
          gameRunPts = Math.round(200 * mult1v1);
        } else {
          const rew = window.ArcadaRanks && window.ArcadaRanks.getSoloTierReward
            ? window.ArcadaRanks.getSoloTierReward(gameId, bestVal)
            : { points: 0, recordCapital: 0 };
          gameCapitalPts = Number(rew.recordCapital || 0);
          gameRunPts = Number(rew.points || 0);
        }

        if (!userAgg.has(s.user_id)) {
          userAgg.set(s.user_id, {
            totalPlays: 0,
            gamesPlayed: 0,
            firstPlaces: 0,
            podiums: 0,
            soloCapitalSum: 0,
            latestDate: s.updated_at,
            perGamePts: {},
            scoresList: []
          });
        }
        const entry = userAgg.get(s.user_id);
        entry.totalPlays += playsCount;
        entry.gamesPlayed += 1;
        if (!is1v1) {
          entry.soloCapitalSum += gameCapitalPts;
        }
        if (n >= 2 && pos === 1) entry.firstPlaces += 1;
        if (n >= 2 && pos <= 3) entry.podiums += 1;
        entry.perGamePts[gameId] = {
          pts: gameCapitalPts,
          recordCapital: gameCapitalPts,
          runPts: gameRunPts,
          is1v1,
          wins: is1v1 ? wins1v1 : null,
          matchesPlayed: is1v1 ? wins1v1 : playsCount,
          multiplier: is1v1 ? mult1v1 : null,
          wrScore,
          playsCount,
          pos,
          players: n
        };
        entry.scoresList.push({
          game_id: gameId,
          best_score: bestVal,
          score_unit: normalizeScoreUnit(gameId, m.score_unit),
          sort_order: m.sort_order || 'desc',
          pts: gameCapitalPts,
          record_capital: gameCapitalPts,
          run_pts: gameRunPts,
          is1v1,
          wins: is1v1 ? wins1v1 : null,
          matches_played: is1v1 ? wins1v1 : playsCount,
          multiplier: is1v1 ? mult1v1 : null,
          wrScore,
          plays_count: playsCount,
          pos,
          players: n,
          updated_at: s.updated_at
        });
        if (!entry.latestDate || new Date(s.updated_at) > new Date(entry.latestDate)) {
          entry.latestDate = s.updated_at;
        }
      });
    }

    const ranked = [];
    for (const p of profiles) {
      const uid = String(p.id);
      const agg = userAgg.get(p.id);
      const fRank = founderMap.get(p.id) || null;
      const banInfo = adminBanMap.get(p.id) || null;
      const u1v1Stats = oneVOneByUser.get(uid) || {};
      const uLocal1v1 = local1v1WinsByUser.get(uid) || {};
      const extra1v1Plays = oneVOneTotalMatchesByUser.get(uid) || 0;

      // Moteur 1 — Capital Record sur les jeux 1v1 actifs (1 capital fixe par jeu de base, selon victoires totales Local + Online)
      let oneVOneCapitalSum = 0;
      let oneVOneActiveGames = 0;
      ONE_V_ONE_BASE_GAMES.forEach((baseG) => {
        const stWins = (u1v1Stats[baseG] && u1v1Stats[baseG].wins) || 0;
        const locWins = uLocal1v1[baseG] || 0;
        const totWins = Math.max(stWins, locWins);
        if (totWins > 0) {
          oneVOneActiveGames++;
          const rInfo = window.ArcadaRanks && window.ArcadaRanks.get1v1RankInfo
            ? window.ArcadaRanks.get1v1RankInfo(totWins)
            : { recordCapital: 0 };
          oneVOneCapitalSum += Number(rInfo.recordCapital || 0);
        }
      });

      const recordCapitalTotal = (agg ? agg.soloCapitalSum : 0) + oneVOneCapitalSum;
      const cumulativePts = hasCumulativeCol
        ? Math.max(0, Math.round(Number(p.cumulative_points || 0)))
        : 0;
      const effectiveGlobal = recordCapitalTotal + cumulativePts;

      if (agg && agg.gamesPlayed > 0) {
        agg.scoresList.sort((a, b) => (b.pts - a.pts) || (a.pos - b.pos) || String(a.game_id).localeCompare(String(b.game_id)));
        ranked.push({
          user_id: p.id,
          username: p.username,
          avatar_url: p.avatar_url,
          country_code: p.country_code,
          bio: p.bio,
          created_at: p.created_at,
          founder_rank: fRank,
          ban_info: banInfo,
          games_played: agg.gamesPlayed,
          total_plays: Math.max(agg.totalPlays, extra1v1Plays),
          first_places: agg.firstPlaces,
          podiums: agg.podiums,
          record_capital: recordCapitalTotal,
          cumulative_points: cumulativePts,
          global_score: effectiveGlobal,
          per_game_pts: agg.perGamePts,
          stats_1v1: u1v1Stats,
          top_scores: agg.scoresList,
          last_record_date: agg.latestDate
        });
      } else {
        ranked.push({
          user_id: p.id,
          username: p.username,
          avatar_url: p.avatar_url,
          country_code: p.country_code,
          bio: p.bio,
          created_at: p.created_at,
          founder_rank: fRank,
          ban_info: banInfo,
          games_played: Math.max(oneVOneActiveGames, Object.keys(u1v1Stats).length),
          total_plays: extra1v1Plays,
          first_places: 0,
          podiums: 0,
          record_capital: recordCapitalTotal,
          cumulative_points: cumulativePts,
          global_score: effectiveGlobal,
          per_game_pts: {},
          stats_1v1: u1v1Stats,
          top_scores: [],
          last_record_date: null
        });
      }
    }

    // Classement par Score Mondial Total décroissant (Moteur 1 + Moteur 2)
    ranked.sort((a, b) => {
      if (b.global_score !== a.global_score) return b.global_score - a.global_score;
      if (b.games_played !== a.games_played) return b.games_played - a.games_played;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

    const totalRanked = ranked.length;
    const out = ranked.slice(0, limit).map((row, idx) => ({
      ...row,
      rank: idx + 1,
      total_ranked: totalRanked
    }));
    writeLbCache(cacheKey, out);
    return out;
  }

  async function getPlayerPublicCard(userId) {
    await init();
    if (!state.configured || !client) return null;
    const [cardRes, globalRows] = await Promise.all([
      client.rpc('get_player_public_card', { p_user_id: userId }),
      getGlobalLeaderboard(500)
    ]);
    if (cardRes.error || !cardRes.data) return null;
    const data = cardRes.data;
    const match = globalRows.find((r) => r.user_id === userId) || null;
    return {
      profile: data.profile,
      global: match && (match.global_score > 0 || match.games_played > 0) ? match : null,
      total_ranked: globalRows.length,
      scores: (data.scores || []).map((s) => ({
        ...s,
        score_unit: normalizeScoreUnit(s.game_id, s.score_unit)
      }))
    };
  }

  async function getLatestRecordDatesMap() {
    await init();
    if (!state.configured || !client) return new Map();
    const { data, error } = await client
      .from('scores')
      .select('user_id, updated_at')
      .order('updated_at', { ascending: false })
      .limit(2000);
    const map = new Map();
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (!map.has(row.user_id)) {
          map.set(row.user_id, row.updated_at);
        }
      }
    }
    return map;
  }

  function formatDateOnly(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function createPixelStarSvg(size, fill, stroke) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('arc-px-icon');
    const rects = [
      [5, 0, 2, 2, stroke], [5, 2, 2, 2, fill],
      [4, 3, 4, 2, fill], [0, 4, 12, 2, fill],
      [1, 5, 10, 2, fill], [2, 6, 8, 2, fill],
      [3, 7, 6, 2, fill], [2, 8, 3, 2, fill],
      [7, 8, 3, 2, fill], [1, 10, 2, 2, stroke],
      [9, 10, 2, 2, stroke], [5, 4, 2, 2, '#ffffff']
    ];
    rects.forEach(([x, y, w, h, c]) => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', c);
      svg.appendChild(r);
    });
    return svg;
  }

  let activeBadgePopover = null;
  function closeBadgePopover(onlyForAnchor = null) {
    if (!activeBadgePopover) return;
    if (onlyForAnchor && activeBadgePopover._anchor !== onlyForAnchor) return;
    activeBadgePopover.remove();
    activeBadgePopover = null;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', (ev) => {
      if (!activeBadgePopover) return;
      const anchor = activeBadgePopover._anchor;
      if (anchor && ev.target && anchor.contains(ev.target)) return;
      closeBadgePopover();
    });
    document.addEventListener('pointerdown', (ev) => {
      if (!activeBadgePopover) return;
      const anchor = activeBadgePopover._anchor;
      if (anchor && ev.target && anchor.contains(ev.target)) return;
      closeBadgePopover();
    }, true);
    document.addEventListener('pointermove', (ev) => {
      if (!activeBadgePopover || ev.pointerType === 'touch') return;
      const anchor = activeBadgePopover._anchor;
      if (!anchor || !anchor.isConnected) {
        closeBadgePopover();
        return;
      }
      const r = anchor.getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) {
        closeBadgePopover();
      }
    }, { passive: true });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeBadgePopover();
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('scroll', () => closeBadgePopover(), true);
      window.addEventListener('resize', () => closeBadgePopover());
      window.addEventListener('blur', () => closeBadgePopover());
    }
  }

  function showBadgePopover(anchorEl, { variant, title, subtitle, rankTag }, opts = {}) {
    const forceOpen = Boolean(opts && opts.forceOpen);
    const alreadyForSame = activeBadgePopover && activeBadgePopover._anchor === anchorEl;
    if (alreadyForSame && forceOpen) return;
    closeBadgePopover();
    if (alreadyForSame && !forceOpen) return;

    const pop = document.createElement('div');
    pop.className = `arc-badge-popover arc-badge-popover-${variant || 'pioneer'}`;
    pop.setAttribute('role', 'tooltip');
    pop._anchor = anchorEl;
    pop._openedByTouch = Boolean(opts && opts.byTouch);

    const head = document.createElement('div');
    head.className = 'arc-badge-popover-head';
    if (rankTag) {
      const tag = document.createElement('span');
      tag.className = 'arc-badge-popover-tag';
      tag.textContent = rankTag;
      head.appendChild(tag);
    }
    const titleEl = document.createElement('strong');
    titleEl.className = 'arc-badge-popover-title';
    titleEl.textContent = title;
    head.appendChild(titleEl);

    const subEl = document.createElement('p');
    subEl.className = 'arc-badge-popover-sub';
    subEl.textContent = subtitle;

    pop.append(head, subEl);
    document.body.appendChild(pop);
    activeBadgePopover = pop;

    const rect = anchorEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - popRect.width / 2;
    let top = rect.bottom + 8;
    if (left < 10) left = 10;
    if (left + popRect.width > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - popRect.width - 10);
    }
    if (top + popRect.height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - popRect.height - 8);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function bindBadgeTooltip(el, payload) {
    let lastPointerWasTouch = false;
    el.addEventListener('pointerdown', (ev) => {
      lastPointerWasTouch = ev.pointerType === 'touch';
    });
    el.addEventListener('pointerenter', (ev) => {
      if (ev.pointerType === 'touch') return;
      showBadgePopover(el, payload, { forceOpen: true });
    });
    el.addEventListener('mouseenter', () => {
      if (lastPointerWasTouch) return;
      showBadgePopover(el, payload, { forceOpen: true });
    });
    el.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType === 'touch') return;
      closeBadgePopover(el);
    });
    el.addEventListener('mouseleave', () => {
      closeBadgePopover(el);
    });
    el.addEventListener('blur', () => {
      closeBadgePopover(el);
    });
    el.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (lastPointerWasTouch) {
        const alreadyOpen = activeBadgePopover && activeBadgePopover._anchor === el;
        if (alreadyOpen) {
          closeBadgePopover(el);
        } else {
          showBadgePopover(el, payload, { forceOpen: true, byTouch: true });
        }
        return;
      }
      showBadgePopover(el, payload, { forceOpen: true });
    });
  }

  function isAdmin(username) {
    return ADMIN_USERNAMES.has(String(username || '').trim().toLowerCase());
  }

  function getSpecialBadgeInfo(username) {
    const key = String(username || '').trim().toLowerCase();
    return SPECIAL_ROLE_BADGES[key] || null;
  }

  function createSpecialBadge(username, options = {}) {
    const info = getSpecialBadgeInfo(username);
    if (!info) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `special-role-badge special-badge-${info.id}` + (options.compact ? ' is-compact' : '');
    btn.setAttribute('aria-label', `Badge ${info.label}`);
    if (window.ArcadaIcons && window.ArcadaIcons.has(info.icon)) {
      btn.appendChild(window.ArcadaIcons.create(info.icon, options.compact ? 11 : 12));
    } else if (info.id === 'cheater' || info.id === 'lafouine') {
      const sz = options.compact ? 11 : 12;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', String(sz));
      svg.setAttribute('height', String(sz));
      svg.setAttribute('viewBox', '0 0 12 12');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('shape-rendering', 'crispEdges');
      svg.setAttribute('aria-hidden', 'true');
      svg.classList.add('arc-px-icon');
      const rects = info.id === 'cheater'
        ? [
            [5, 0, 2, 2, '#f43f5e'], [4, 2, 4, 2, '#e11d48'], [3, 4, 6, 2, '#be123c'],
            [2, 6, 8, 2, '#9333ea'], [1, 8, 10, 2, '#7e22ce'], [1, 10, 10, 1, '#f43f5e'],
            [5, 3, 2, 4, '#fef08a'], [5, 8, 2, 2, '#ffffff']
          ]
        : [
            [1, 5, 3, 2, '#0b1938'], [0, 4, 1, 4, '#22d3ee'],
            [1, 4, 3, 1, '#22d3ee'], [1, 7, 3, 1, '#a855f7'],
            [4, 3, 2, 6, '#38bdf8'], [4, 4, 1, 4, '#e0f2fe'],
            [6, 5, 4, 2, '#22d3ee'], [7, 5, 2, 2, '#ffffff'],
            [6, 3, 3, 1, '#a855f7'], [9, 2, 2, 1, '#c084fc'],
            [6, 8, 3, 1, '#a855f7'], [9, 9, 2, 1, '#c084fc'],
            [10, 5, 2, 2, '#67e8f9'], [11, 4, 1, 1, '#e0f2fe'], [11, 7, 1, 1, '#e0f2fe']
          ];
      rects.forEach(([x, y, w, h, c]) => {
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
        r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
        r.setAttribute('fill', c);
        svg.appendChild(r);
      });
      btn.appendChild(svg);
    }
    const lbl = document.createElement('span');
    lbl.textContent = info.label;
    btn.appendChild(lbl);
    bindBadgeTooltip(btn, {
      variant: info.id,
      rankTag: info.tag,
      title: info.title,
      subtitle: info.subtitle
    });
    return btn;
  }

  function createArcoinSvg(size = 15) {
    if (window.ArcadaIcons && window.ArcadaIcons.has('arcoin')) {
      return window.ArcadaIcons.create('arcoin', size, 'arc-neon-coin-ico');
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 14 14');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('arc-px-icon', 'arc-neon-coin-ico');
    [
      [4, 1, 6, 1, '#22d3ee'], [2, 2, 2, 1, '#67e8f9'], [10, 2, 2, 1, '#a855f7'],
      [1, 4, 1, 6, '#22d3ee'], [12, 4, 1, 6, '#ff2a85'], [4, 12, 6, 1, '#f43f8e'],
      [3, 3, 8, 8, '#111638'], [2, 4, 10, 6, '#111638'],
      [6, 4, 2, 1, '#ffffff'], [5, 5, 1, 5, '#22d3ee'], [8, 5, 1, 5, '#f472b6'], [6, 7, 2, 1, '#ffffff']
    ].forEach(([x, y, w, h, c]) => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
      r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
      r.setAttribute('fill', c);
      svg.appendChild(r);
    });
    return svg;
  }

  function createArcoinsPill(amount = 0) {
    const val = Math.max(0, Math.floor(Number(amount) || 0));
    const pill = document.createElement('span');
    pill.className = 'arc-arcoins-pill';
    pill.tabIndex = 0;
    pill.title = ARCOINS_TOOLTIP_TEXT;
    pill.setAttribute('aria-label', `${val.toLocaleString('fr-FR')} Pièces Néons — ${ARCOINS_TOOLTIP_TEXT}`);

    pill.appendChild(createArcoinSvg(15));
    const numEl = document.createElement('span');
    numEl.className = 'arc-arcoins-val';
    numEl.textContent = val.toLocaleString('fr-FR');
    pill.appendChild(numEl);

    const tip = document.createElement('span');
    tip.className = 'arc-arcoins-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.textContent = ARCOINS_TOOLTIP_TEXT;
    pill.appendChild(tip);
    return pill;
  }

  function createAdminBadge(username, options = {}) {
    if (!isAdmin(username)) return null;
    // Étoile multicolore animée (prisme arc-en-ciel) pour identifier instantanément l'admin
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'admin-star-badge' + (options.compact ? ' admin-star-compact' : '');
    badge.setAttribute('aria-label', 'Administrateur Arcada');
    badge.appendChild(createPixelStarSvg(options.compact ? 12 : 13, '#ffffff', '#fef08a'));
    bindBadgeTooltip(badge, {
      variant: 'admin',
      rankTag: 'ADMIN',
      title: 'ADMINISTRATEUR ARCADA',
      subtitle: 'Créateur et administrateur officiel de la plateforme Arcada.'
    });
    return badge;
  }

  function getFounderRank(userId) {
    if (!userId) return null;
    return founderMap.get(userId) || null;
  }

  function createFounderBadge(userId, options = {}) {
    const rank = getFounderRank(userId);
    if (!rank || rank > 10) return null;
    // Petite étoile dorée : révèle le rang Pionnier exact au survol ou au clic
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'founder-star-btn' + (options.compact ? ' founder-star-compact' : '');
    btn.setAttribute('aria-label', `Badge Pionnier #${rank} sur 10`);
    btn.appendChild(createPixelStarSvg(options.compact ? 11 : 12, '#facc15', '#fde047'));
    const ord = rank === 1 ? '1er inscrit' : `${rank}e inscrit`;
    bindBadgeTooltip(btn, {
      variant: 'pioneer',
      rankTag: `#${rank} / 10`,
      title: `PIONNIER #${rank}`,
      subtitle: `Membre fondateur d'Arcada (${ord} parmi les 10 premiers joueurs de la plateforme).`
    });
    return btn;
  }

  function createFlagEl(countryCode, size = 'sm') {
    if (window.ArcadaCountries && typeof window.ArcadaCountries.createFlagEl === 'function') {
      return window.ArcadaCountries.createFlagEl(countryCode, size);
    }
    const span = document.createElement('span');
    span.className = 'arc-flag-fallback';
    span.textContent = String(countryCode || 'FR').toUpperCase();
    return span;
  }

  function formatScore(score, unit, sortOrder) {
    const n = Number(score || 0);
    if (unit === 'cs' || sortOrder === 'asc') {
      const totalSec = n / 100;
      const mins = Math.floor(totalSec / 60);
      const secs = Math.floor(totalSec % 60);
      const cs = Math.floor(n % 100);
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    }
    const formatted = n.toLocaleString('fr-FR');
    if (unit === 'm') return `${formatted} m`;
    if (unit === 'niv') return `Niv. ${formatted}`;
    if (unit === 'série') return `${formatted} mots`;
    if (unit === 'vict') return `${formatted} ${n > 1 ? 'victoires' : 'victoire'}`;
    if (unit === 'codes') return `${formatted} ${n > 1 ? 'codes' : 'code'}`;
    return `${formatted} pts`;
  }

  // Vérification stricte de l'origine de l'avatar : bloque tout serveur externe (anti IP-logger)
  function isSafeAvatarUrl(url) {
    if (typeof url !== 'string' || url.length > 500) return false;
    const cfg = window.ARCADA_SUPABASE_CONFIG || {};
    const base = typeof cfg.url === 'string' ? cfg.url.replace(/\/$/, '') : 'https://gdbbytcliagphquojiyl.supabase.co';
    const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escapedBase}/storage/v1/object/public/avatars/[0-9a-f-]{36}/avatar\\.(png|jpeg|jpg)(\\?t=[0-9]{1,16})?$`, 'i');
    return re.test(url);
  }

  // Rendu sûr d'un avatar (zéro innerHTML non contrôlé + domaine Supabase strict)
  function createAvatarEl(profile, sizeClass = '') {
    const wrap = document.createElement('span');
    wrap.className = `arc-avatar ${sizeClass}`.trim();
    if (profile && isSafeAvatarUrl(profile.avatar_url)) {
      const img = document.createElement('img');
      img.src = profile.avatar_url;
      img.alt = profile.username || 'Avatar';
      img.className = wrap.className;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => {
        img.replaceWith(createAvatarEl({ username: profile.username }, sizeClass));
      };
      return img;
    }
    const initial = (profile && profile.username ? profile.username[0] : '?').toUpperCase();
    wrap.textContent = initial;
    return wrap;
  }

  // ==================== MODALE AUTHENTIFICATION (SANS E-MAIL) ====================
  let modalEl = null;

  function ensureAuthModal() {
    if (modalEl) return modalEl;

    const backdrop = document.createElement('div');
    backdrop.className = 'arc-modal-backdrop hidden';
    backdrop.id = 'arcAuthModal';

    const modal = document.createElement('div');
    modal.className = 'arc-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const head = document.createElement('div');
    head.className = 'arc-modal-head';
    const title = document.createElement('h2');
    title.className = 'arc-modal-title';
    title.textContent = 'COMPTE ARCADA';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-modal-close';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', closeAuthModal);
    head.append(title, closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'arc-tabs arc-tabs-2';
    const tabDefs = [
      { id: 'login', label: 'CONNEXION' },
      { id: 'signup', label: 'INSCRIPTION' }
    ];
    const tabBtns = {};
    tabDefs.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'arc-tab';
      b.textContent = t.label;
      b.addEventListener('click', () => renderTab(t.id));
      tabBtns[t.id] = b;
      tabs.appendChild(b);
    });

    const body = document.createElement('div');
    modal.append(head, tabs, body);
    backdrop.appendChild(modal);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAuthModal();
    });

    document.body.appendChild(backdrop);
    modalEl = { backdrop, tabs, tabBtns, body, renderTab };

    function makeField(labelText, inputEl) {
      const f = document.createElement('div');
      f.className = 'arc-field';
      const l = document.createElement('label');
      l.textContent = labelText;
      f.append(l, inputEl);
      return f;
    }

    function showRecoverySuccess(code, headingText, opts = {}) {
      tabs.style.display = 'none';
      body.innerHTML = '';

      const box = document.createElement('div');
      box.className = 'arc-form';

      if (opts && opts.isPasswordReset) {
        const okBanner = document.createElement('div');
        okBanner.className = 'arc-alert arc-alert-success';
        okBanner.textContent = 'Mot de passe mis à jour avec succès !';
        box.appendChild(okBanner);
      }

      if (code) {
        const warn = document.createElement('div');
        warn.className = 'arc-alert arc-alert-warn';
        warn.textContent = headingText;

        const codeBox = document.createElement('div');
        codeBox.className = 'recovery-code-box';
        codeBox.textContent = code;

        const row = document.createElement('div');
        row.className = 'arc-row-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'arc-btn arc-btn-cyan';
        copyBtn.textContent = 'COPIER LE CODE';
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(code).catch(() => {});
          copyBtn.textContent = 'COPIÉ';
        });

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'arc-btn';
        dlBtn.textContent = 'TÉLÉCHARGER (.TXT)';
        dlBtn.addEventListener('click', () => {
          const blob = new Blob([
            `Code de secours Arcada (à conserver en lieu sûr)\nCode : ${code}\nDate : ${new Date().toLocaleString('fr-FR')}\n`
          ], { type: 'text/plain;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'arcada-code-secours.txt';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        });

        row.append(copyBtn, dlBtn);
        box.append(warn, codeBox, row);
      }

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'arc-btn arc-btn-green';
      doneBtn.textContent = (opts && opts.isPasswordReset)
        ? 'SE CONNECTER MAINTENANT'
        : 'J\'AI BIEN NOTÉ MON CODE';
      doneBtn.addEventListener('click', () => {
        tabs.style.display = '';
        if (opts && opts.isPasswordReset) {
          renderTab('login', opts.username || '');
        } else {
          closeAuthModal();
        }
      });

      box.appendChild(doneBtn);
      body.appendChild(box);
    }

    function renderTab(tabId, prefillUsername = '') {
      tabs.style.display = tabId === 'reset' ? 'none' : '';
      Object.entries(tabBtns).forEach(([id, btn]) => {
        btn.classList.toggle('active', id === tabId);
      });
      body.innerHTML = '';

      if (!state.configured) {
        const notice = document.createElement('div');
        notice.className = 'arc-alert arc-alert-warn';
        notice.textContent = 'Configuration Supabase en attente : renseigne ton URL et ta clé publique "anon" dans config/supabase-config.js (voir le guide SUPABASE_SETUP.md) pour activer les comptes et classements mondiaux.';
        body.appendChild(notice);
        return;
      }

      const form = document.createElement('form');
      form.className = 'arc-form';
      const msgBox = document.createElement('div');

      if (tabId === 'login') {
        const uIn = document.createElement('input');
        uIn.className = 'arc-input'; uIn.placeholder = 'Ton pseudo'; uIn.required = true; uIn.autocomplete = 'username';
        if (prefillUsername) uIn.value = String(prefillUsername);
        const pIn = document.createElement('input');
        pIn.type = 'password'; pIn.className = 'arc-input'; pIn.placeholder = '••••••••'; pIn.required = true; pIn.autocomplete = 'current-password';
        const submit = document.createElement('button');
        submit.type = 'submit'; submit.className = 'arc-btn arc-btn-primary'; submit.textContent = 'SE CONNECTER';

        const forgotBtn = document.createElement('button');
        forgotBtn.type = 'button';
        forgotBtn.className = 'arc-link-btn';
        forgotBtn.textContent = 'Mot de passe oublié ? Utiliser mon code de secours';
        forgotBtn.addEventListener('click', () => renderTab('reset'));

        form.append(makeField('PSEUDO', uIn), makeField('MOT DE PASSE', pIn), msgBox, submit, forgotBtn);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          msgBox.innerHTML = '';
          submit.disabled = true; submit.textContent = 'CONNEXION...';
          try {
            await signIn(uIn.value, pIn.value);
            closeAuthModal();
          } catch (err) {
            const al = document.createElement('div');
            al.className = 'arc-alert arc-alert-error';
            al.textContent = err.message;
            msgBox.appendChild(al);
          } finally {
            submit.disabled = false; submit.textContent = 'SE CONNECTER';
          }
        });
      } else if (tabId === 'signup') {
        const info = document.createElement('div');
        info.className = 'arc-alert arc-alert-success';
        info.textContent = 'Inscription rapide sans e-mail ! Un code de secours unique te sera donné juste après.';

        const uIn = document.createElement('input');
        uIn.className = 'arc-input'; uIn.placeholder = 'Ex: Enzo_42 (3-20 car.)'; uIn.required = true; uIn.minLength = 3; uIn.maxLength = 20;
        const uHint = document.createElement('div');
        uHint.className = 'arc-username-hint';
        let uCheckTimer = null;
        let uCheckSeq = 0;
        uIn.addEventListener('input', () => {
          const raw = String(uIn.value || '').trim();
          clearTimeout(uCheckTimer);
          uHint.className = 'arc-username-hint';
          if (!raw) { uHint.textContent = ''; return; }
          if (!USERNAME_RE.test(raw)) {
            uHint.className = 'arc-username-hint is-err';
            uHint.textContent = '3 à 20 car. : lettres, chiffres, _ ou - uniquement.';
            return;
          }
          uHint.className = 'arc-username-hint is-wait';
          uHint.textContent = 'Vérification de disponibilité...';
          const seq = ++uCheckSeq;
          uCheckTimer = setTimeout(async () => {
            try {
              const { data: ok } = await client.rpc('check_username_available', { p_username: raw.toLowerCase() });
              if (seq !== uCheckSeq) return;
              if (ok) {
                uHint.className = 'arc-username-hint is-ok';
                uHint.textContent = 'Pseudo disponible.';
              } else {
                uHint.className = 'arc-username-hint is-err';
                uHint.textContent = 'Ce pseudo est déjà pris (majuscules/minuscules comprises).';
              }
            } catch (_) {}
          }, 320);
        });
        const pIn = document.createElement('input');
        pIn.type = 'password'; pIn.className = 'arc-input'; pIn.placeholder = 'Min. 8 caractères'; pIn.required = true; pIn.minLength = 8;
        const p2In = document.createElement('input');
        p2In.type = 'password'; p2In.className = 'arc-input'; p2In.placeholder = 'Confirme ton mot de passe'; p2In.required = true; p2In.minLength = 8;

        const cSel = document.createElement('select');
        cSel.className = 'arc-select';
        const countries = (window.ArcadaCountries && window.ArcadaCountries.list) || [{ code: 'FR', name: 'France' }];
        countries.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.code;
          opt.textContent = `${c.name} (${c.code})`;
          cSel.appendChild(opt);
        });

        const submit = document.createElement('button');
        submit.type = 'submit'; submit.className = 'arc-btn arc-btn-green'; submit.textContent = 'CRÉER MON COMPTE';

        // Champ pot de miel invisible anti-bots (les humains ne le remplissent jamais)
        const hpInput = document.createElement('input');
        hpInput.type = 'text';
        hpInput.tabIndex = -1;
        hpInput.autocomplete = 'off';
        hpInput.setAttribute('aria-hidden', 'true');
        hpInput.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';

        const uField = makeField('PSEUDO UNIQUE (sans espace)', uIn);
        uField.appendChild(uHint);

        form.append(
          info,
          hpInput,
          uField,
          makeField('MOT DE PASSE (min. 8 car.)', pIn),
          makeField('CONFIRMER LE MOT DE PASSE', p2In),
          makeField('DRAPEAU / PAYS', cSel),
          msgBox,
          submit
        );

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          msgBox.innerHTML = '';
          if (hpInput.value) {
            const al = document.createElement('div');
            al.className = 'arc-alert arc-alert-error';
            al.textContent = 'Création bloquée (activité automatisée détectée).';
            msgBox.appendChild(al);
            return;
          }
          if (pIn.value !== p2In.value) {
            const al = document.createElement('div');
            al.className = 'arc-alert arc-alert-error';
            al.textContent = 'Les deux mots de passe ne correspondent pas.';
            msgBox.appendChild(al);
            return;
          }
          submit.disabled = true; submit.textContent = 'CRÉATION...';
          try {
            const res = await signUp(uIn.value, pIn.value, cSel.value);
            showRecoverySuccess(
              res.recoveryCode,
              'COMPTE CRÉÉ ! Note précieusement ce code de secours : il est affiché UNE SEULE FOIS et c\'est l\'unique moyen de récupérer ton compte sans e-mail.'
            );
          } catch (err) {
            const al = document.createElement('div');
            al.className = 'arc-alert arc-alert-error';
            al.textContent = err.message;
            msgBox.appendChild(al);
          } finally {
            submit.disabled = false; submit.textContent = 'CRÉER MON COMPTE';
          }
        });
      } else {
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'arc-link-btn';
        backBtn.style.alignSelf = 'flex-start';
        backBtn.textContent = '← Retour à la connexion';
        backBtn.addEventListener('click', () => renderTab('login'));

        const info = document.createElement('div');
        info.className = 'arc-alert arc-alert-warn';
        info.textContent = 'Mot de passe perdu ou oublié ? Saisis ton pseudo et ton code de secours pour créer un nouveau mot de passe.';

        const uIn = document.createElement('input');
        uIn.className = 'arc-input'; uIn.placeholder = 'Ton pseudo'; uIn.required = true;
        const cIn = document.createElement('input');
        cIn.className = 'arc-input'; cIn.placeholder = 'ARC-XXXX-XXXX-XXXX'; cIn.required = true;
        const pIn = document.createElement('input');
        pIn.type = 'password'; pIn.className = 'arc-input'; pIn.placeholder = 'Nouveau mot de passe (min. 8 car.)'; pIn.required = true; pIn.minLength = 8;

        const submit = document.createElement('button');
        submit.type = 'submit'; submit.className = 'arc-btn arc-btn-cyan'; submit.textContent = 'RÉINITIALISER MON MOT DE PASSE';

        form.append(
          backBtn,
          info,
          makeField('PSEUDO', uIn),
          makeField('CODE DE SECOURS (en cas d\'oubli uniquement)', cIn),
          makeField('NOUVEAU MOT DE PASSE', pIn),
          msgBox,
          submit
        );

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          msgBox.innerHTML = '';
          submit.disabled = true; submit.textContent = 'VÉRIFICATION...';
          try {
            const res = await resetPasswordWithCode(uIn.value, cIn.value, pIn.value);
            showRecoverySuccess(
              res.newRecoveryCode,
              'Voici ton NOUVEAU code de secours (l\'ancien est désactivé). Note-le avant de te reconnecter.',
              { isPasswordReset: true, username: res.username || uIn.value.trim() }
            );
          } catch (err) {
            const al = document.createElement('div');
            al.className = 'arc-alert arc-alert-error';
            al.textContent = err.message;
            msgBox.appendChild(al);
          } finally {
            submit.disabled = false; submit.textContent = 'RÉINITIALISER MON MOT DE PASSE';
          }
        });
      }

      body.appendChild(form);
    }

    return modalEl;
  }

  function openAuthModal(tab = 'login') {
    init().then(() => {
      const m = ensureAuthModal();
      m.renderTab(tab);
      m.backdrop.classList.remove('hidden');
    });
  }

  function closeAuthModal() {
    if (modalEl) modalEl.backdrop.classList.add('hidden');
  }

  // ==================== PANNEAU DE CONFIGURATION ADMIN (STRICTEMENT intakk_ii) ====================
  let adminModalEl = null;

  function closeAdminModal() {
    if (adminModalEl) adminModalEl.backdrop.classList.add('hidden');
  }

  function ensureAdminModal() {
    if (!isCurrentUserAdmin()) return null;
    if (adminModalEl) return adminModalEl;

    const backdrop = document.createElement('div');
    backdrop.className = 'arc-modal-backdrop hidden';
    backdrop.id = 'arcAdminModal';

    const modal = document.createElement('div');
    modal.className = 'arc-modal arc-admin-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Panneau de configuration Admin');

    const head = document.createElement('div');
    head.className = 'arc-modal-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'arc-admin-head-wrap';
    const title = document.createElement('h2');
    title.className = 'arc-modal-title';
    title.textContent = 'CONFIGURATION ADMIN';
    const subTag = document.createElement('span');
    subTag.className = 'arc-admin-head-tag';
    subTag.textContent = 'COMPTE : INTAKK_II';
    titleWrap.append(title, subTag);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-modal-close';
    closeBtn.textContent = 'X';
    closeBtn.setAttribute('aria-label', 'Fermer le panneau Admin');
    closeBtn.addEventListener('click', closeAdminModal);
    head.append(titleWrap, closeBtn);

    const body = document.createElement('div');
    body.className = 'arc-form arc-admin-body';

    const secTitle = document.createElement('div');
    secTitle.className = 'arc-admin-section-title';
    secTitle.textContent = 'MODIFIER LE MOT DE PASSE D\'UN JOUEUR';

    const uField = document.createElement('div');
    uField.className = 'arc-field';
    const uLbl = document.createElement('label');
    uLbl.textContent = 'RECHERCHER OU SÉLECTIONNER UN PSEUDO';
    const uIn = document.createElement('input');
    uIn.type = 'text';
    uIn.className = 'arc-input';
    uIn.placeholder = 'Tape un pseudo...';
    uIn.autocomplete = 'off';

    const listBox = document.createElement('div');
    listBox.className = 'arc-admin-player-list';
    listBox.setAttribute('role', 'listbox');
    listBox.setAttribute('aria-label', 'Liste des joueurs');
    uField.append(uLbl, uIn, listBox);

    const pField = document.createElement('div');
    pField.className = 'arc-field';
    const pLbl = document.createElement('label');
    pLbl.textContent = 'NOUVEAU MOT DE PASSE (MIN. 8 CARACTÈRES)';
    const pRow = document.createElement('div');
    pRow.className = 'arc-admin-pass-row';
    const pIn = document.createElement('input');
    pIn.type = 'password';
    pIn.className = 'arc-input';
    pIn.placeholder = 'Nouveau mot de passe...';
    pIn.minLength = 8;
    pIn.autocomplete = 'new-password';
    const toggleVisBtn = document.createElement('button');
    toggleVisBtn.type = 'button';
    toggleVisBtn.className = 'arc-btn arc-admin-vis-btn';
    toggleVisBtn.textContent = 'VOIR';
    toggleVisBtn.addEventListener('click', () => {
      const show = pIn.type === 'password';
      pIn.type = show ? 'text' : 'password';
      toggleVisBtn.textContent = show ? 'MASQUER' : 'VOIR';
    });
    pRow.append(pIn, toggleVisBtn);
    pField.append(pLbl, pRow);

    const confirmBox = document.createElement('div');
    confirmBox.className = 'arc-admin-confirm-box hidden';
    const confirmText = document.createElement('p');
    confirmText.className = 'arc-admin-confirm-text';
    const confirmRow = document.createElement('div');
    confirmRow.className = 'arc-row-actions';
    const confirmYesBtn = document.createElement('button');
    confirmYesBtn.type = 'button';
    confirmYesBtn.className = 'arc-btn arc-btn-primary';
    confirmYesBtn.textContent = 'CONFIRMER LA MODIFICATION';
    const confirmNoBtn = document.createElement('button');
    confirmNoBtn.type = 'button';
    confirmNoBtn.className = 'arc-btn';
    confirmNoBtn.textContent = 'ANNULER';
    confirmRow.append(confirmYesBtn, confirmNoBtn);
    confirmBox.append(confirmText, confirmRow);

    const msgBox = document.createElement('div');

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'arc-btn arc-btn-cyan';
    submitBtn.textContent = 'CHANGER LE MOT DE PASSE';

    body.append(secTitle, uField, pField, confirmBox, msgBox, submitBtn);
    modal.append(head, body);
    backdrop.appendChild(modal);

    let cachedPlayers = [];
    let pendingTarget = null;
    let pendingPass = null;

    function resetConfirmation() {
      pendingTarget = null;
      pendingPass = null;
      confirmBox.classList.add('hidden');
      submitBtn.classList.remove('hidden');
    }

    function showAdminMsg(type, text) {
      msgBox.innerHTML = '';
      const al = document.createElement('div');
      al.className = `arc-alert ${type === 'ok' ? 'arc-alert-success' : 'arc-alert-error'}`;
      al.textContent = text;
      msgBox.appendChild(al);
    }

    function renderPlayersList(filterText) {
      listBox.innerHTML = '';
      const q = String(filterText || '').trim().toLowerCase();
      const filtered = q
        ? cachedPlayers.filter((p) => String(p.username || '').toLowerCase().includes(q))
        : cachedPlayers;
      const shown = filtered.slice(0, 60);

      if (!shown.length) {
        const emp = document.createElement('div');
        emp.className = 'arc-admin-player-empty';
        emp.textContent = cachedPlayers.length ? 'Aucun joueur correspondant.' : 'Chargement des joueurs...';
        listBox.appendChild(emp);
        return;
      }

      const exactLow = q;
      const frag = document.createDocumentFragment();
      shown.forEach((p) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'arc-admin-player-item' + (String(p.username || '').toLowerCase() === exactLow ? ' is-selected' : '');
        item.setAttribute('role', 'option');
        item.textContent = p.username;
        item.addEventListener('click', () => {
          uIn.value = p.username;
          resetConfirmation();
          renderPlayersList(p.username);
          pIn.focus();
        });
        frag.appendChild(item);
      });
      listBox.appendChild(frag);
    }

    uIn.addEventListener('input', () => {
      resetConfirmation();
      renderPlayersList(uIn.value);
    });
    pIn.addEventListener('input', resetConfirmation);

    submitBtn.addEventListener('click', () => {
      msgBox.innerHTML = '';
      if (!isCurrentUserAdmin()) {
        showAdminMsg('err', 'Accès administrateur requis.');
        return;
      }
      const target = String(uIn.value || '').trim();
      const pass = String(pIn.value || '');
      if (!target) {
        showAdminMsg('err', 'Sélectionne ou saisis le pseudo du joueur.');
        uIn.focus();
        return;
      }
      if (pass.length < 8) {
        showAdminMsg('err', 'Mot de passe trop court (8 caractères minimum).');
        pIn.focus();
        return;
      }
      pendingTarget = target;
      pendingPass = pass;
      confirmText.textContent = `Confirmer le changement de mot de passe pour ${target} ?`;
      confirmBox.classList.remove('hidden');
      submitBtn.classList.add('hidden');
    });

    confirmNoBtn.addEventListener('click', () => {
      resetConfirmation();
    });

    confirmYesBtn.addEventListener('click', async () => {
      if (!pendingTarget || !pendingPass) return;
      msgBox.innerHTML = '';
      confirmYesBtn.disabled = true;
      confirmNoBtn.disabled = true;
      confirmYesBtn.textContent = 'MISE À JOUR...';
      try {
        const res = await adminResetUserPassword(pendingTarget, pendingPass);
        const finalName = res.username || pendingTarget;
        pIn.value = '';
        pIn.type = 'password';
        toggleVisBtn.textContent = 'VOIR';
        resetConfirmation();
        showAdminMsg('ok', `Mot de passe de ${finalName} mis à jour`);
      } catch (err) {
        resetConfirmation();
        showAdminMsg('err', err.message || 'Impossible de modifier le mot de passe.');
      } finally {
        confirmYesBtn.disabled = false;
        confirmNoBtn.disabled = false;
        confirmYesBtn.textContent = 'CONFIRMER LA MODIFICATION';
      }
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAdminModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && adminModalEl && !adminModalEl.backdrop.classList.contains('hidden')) {
        closeAdminModal();
      }
    });

    document.body.appendChild(backdrop);

    async function refreshPlayers() {
      msgBox.innerHTML = '';
      resetConfirmation();
      renderPlayersList(uIn.value);
      try {
        const list = await getAllPlayersBasic(true);
        cachedPlayers = Array.isArray(list) ? list : [];
        renderPlayersList(uIn.value);
      } catch (_) {}
    }

    adminModalEl = { backdrop, refreshPlayers, uIn, pIn };
    return adminModalEl;
  }

  function openAdminModal() {
    init().then(() => {
      if (!isCurrentUserAdmin()) return;
      const m = ensureAdminModal();
      if (!m) return;
      m.backdrop.classList.remove('hidden');
      m.refreshPlayers();
      m.uIn.focus();
    });
  }

  function renderNavbarAccount(container, options = {}) {
    if (!container) return;
    const root = options.rootPrefix ?? getRootPrefix();

    function draw(snap) {
      container.innerHTML = '';
      if (snap.user) {
        const meta = snap.user.user_metadata || {};
        const prof = snap.profile || {
          id: snap.user.id,
          username: meta.username || (snap.user.email ? String(snap.user.email).split('@')[0] : 'JOUEUR'),
          avatar_url: null,
          country_code: meta.country_code || 'FR',
          arcoins: 0
        };
        const pill = document.createElement('a');
        pill.href = `${root}profile.html`;
        pill.className = 'nav-user-pill';
        pill.title = 'Ouvrir mon profil Arcada (cliquer pour voir tous les détails)';
        pill.appendChild(createAvatarEl(prof));
        pill.appendChild(createFlagEl(prof.country_code, 'sm'));
        const nameSpan = document.createElement('span');
        nameSpan.textContent = prof.username;
        pill.appendChild(nameSpan);
        const navRankSlot = document.createElement('span');
        navRankSlot.className = 'nav-user-rank-slot';
        navRankSlot.setAttribute('data-nav-rank-uid', prof.id);
        pill.appendChild(navRankSlot);
        const adm = createAdminBadge(prof.username, { compact: true });
        if (adm) pill.appendChild(adm);
        const spec = createSpecialBadge(prof.username, { compact: true });
        if (spec) pill.appendChild(spec);
        // Hydrate discrètement l'icône de rang mondial du joueur connecté dans la navbar
        if (window.ArcadaRanks && typeof getGlobalLeaderboard === 'function') {
          getGlobalLeaderboard(200).then((rows) => {
            if (!Array.isArray(rows) || !navRankSlot.isConnected) return;
            const me = rows.find((r) => r && r.user_id === prof.id);
            const tier = me
              ? window.ArcadaRanks.getGlobalTier(me.global_score, me.games_played)
              : null;
            if (tier && tier.id && tier.id !== 'unranked') {
              navRankSlot.textContent = '';
              let tipTxt = `Rang mondial : ${tier.name}`;
              const thresholds = window.ArcadaRanks.GLOBAL_THRESHOLDS || [];
              const tiersAll = window.ArcadaRanks.GLOBAL_TIERS || window.ArcadaRanks.TIERS || [];
              const curIdx = tiersAll.findIndex((t) => t.id === tier.id);
              if (curIdx > 0 && curIdx < thresholds.length && me) {
                const nextTier = tiersAll[curIdx + 1];
                const nextThr = thresholds[curIdx];
                if (nextTier && nextThr) {
                  tipTxt += ` (${Number(me.global_score || 0).toLocaleString('fr-FR')} / ${Number(nextThr).toLocaleString('fr-FR')} pts vers ${nextTier.name})`;
                }
              }
              navRankSlot.title = tipTxt;
              navRankSlot.appendChild(window.ArcadaRanks.createTierIconEl(tier, 15));
              navRankSlot.classList.add('is-loaded', `tier-${tier.id}`);
            }
          }).catch(() => {});
        }
        const nDot = document.createElement('span');
        nDot.className = 'arc-notif-dot' + (unreadSummary.total_unread > 0 ? ' is-visible' : '');
        nDot.setAttribute('data-notif-dot', '1');
        nDot.title = unreadSummary.total_unread > 0
          ? `${unreadSummary.total_unread} notification${unreadSummary.total_unread > 1 ? 's' : ''} non lue${unreadSummary.total_unread > 1 ? 's' : ''}`
          : '';
        pill.appendChild(nDot);

        const arcoinsPill = createArcoinsPill(prof.arcoins);

        const logoutBtn = document.createElement('button');
        logoutBtn.type = 'button';
        logoutBtn.className = 'arc-btn arc-btn-logout';
        logoutBtn.title = 'Déconnexion';
        logoutBtn.setAttribute('aria-label', 'Se déconnecter de ton compte');
        logoutBtn.innerHTML =
          '<svg class="arc-logout-icon" viewBox="0 0 16 16" fill="none" shape-rendering="crispEdges" aria-hidden="true">' +
          '<rect x="2" y="2" width="6" height="2" fill="currentColor"/>' +
          '<rect x="2" y="4" width="2" height="8" fill="currentColor"/>' +
          '<rect x="2" y="12" width="6" height="2" fill="currentColor"/>' +
          '<rect x="6" y="7" width="8" height="2" fill="currentColor"/>' +
          '<rect x="11" y="6" width="2" height="1" fill="currentColor"/>' +
          '<rect x="10" y="5" width="2" height="1" fill="currentColor"/>' +
          '<rect x="9" y="4" width="2" height="1" fill="currentColor"/>' +
          '<rect x="11" y="9" width="2" height="1" fill="currentColor"/>' +
          '<rect x="10" y="10" width="2" height="1" fill="currentColor"/>' +
          '<rect x="9" y="11" width="2" height="1" fill="currentColor"/>' +
          '</svg>';
        logoutBtn.addEventListener('click', () => signOut());

        if (isCurrentUserAdmin()) {
          const adminBtn = document.createElement('button');
          adminBtn.type = 'button';
          adminBtn.className = 'arc-btn arc-btn-admin-nav';
          adminBtn.textContent = 'ADMIN';
          adminBtn.title = 'Panneau de configuration Admin';
          adminBtn.setAttribute('aria-label', 'Ouvrir le panneau de configuration Admin');
          adminBtn.addEventListener('click', () => openAdminModal());
          container.append(arcoinsPill, pill, adminBtn, logoutBtn);
        } else {
          container.append(arcoinsPill, pill, logoutBtn);
        }
        syncNotifDotsInDOM();
      } else {
        const guestTag = document.createElement('span');
        guestTag.style.fontSize = '0.6rem';
        guestTag.style.color = '#94a3c4';
        guestTag.textContent = 'MODE INVITÉ';

        const loginBtn = document.createElement('button');
        loginBtn.type = 'button';
        loginBtn.className = 'arc-btn arc-btn-primary';
        loginBtn.textContent = 'CONNEXION';
        loginBtn.addEventListener('click', () => openAuthModal('login'));

        container.append(guestTag, loginBtn);
      }
    }

    listeners.add(draw);
    init().then(draw);
  }

  async function saveGameState(gameId, stateObj, summary = '', score = 0) {
    await init();
    if (!state.configured || !client || !state.user) return { ok: false, reason: 'guest' };
    const cleanGid = String(gameId || '').trim();
    if (!/^[a-z0-9-]{2,40}$/.test(cleanGid)) return { ok: false, reason: 'invalid_game' };
    try {
      const { data, error } = await client.rpc('save_game_state', {
        p_game_id: cleanGid,
        p_state_json: stateObj || {},
        p_summary: String(summary || '').slice(0, 120),
        p_score: Math.max(0, Math.round(Number(score) || 0))
      });
      if (error) return { ok: false, reason: error.message };
      return data || { ok: true };
    } catch (_) {
      return { ok: false, reason: 'network' };
    }
  }

  async function loadGameState(gameId) {
    await init();
    if (!state.configured || !client || !state.user) return null;
    const cleanGid = String(gameId || '').trim();
    if (!/^[a-z0-9-]{2,40}$/.test(cleanGid)) return null;
    try {
      const { data, error } = await client.rpc('load_game_state', { p_game_id: cleanGid });
      if (error || !data || !data.found) return null;
      return data;
    } catch (_) {
      return null;
    }
  }

  async function clearGameState(gameId) {
    await init();
    if (!state.configured || !client || !state.user) return false;
    const cleanGid = String(gameId || '').trim();
    if (!/^[a-z0-9-]{2,40}$/.test(cleanGid)) return false;
    try {
      await client.rpc('clear_game_state', { p_game_id: cleanGid });
      return true;
    } catch (_) {
      return false;
    }
  }

  // ==================== TCHAT MONDIAL, MP (@MENTIONS) & NOTIFICATIONS PROFIL ====================
  let chatRealtimeChannel = null;
  let chatRealtimeUid = null;
  let unreadSummary = { total_unread: 0, unread_dms: 0, unread_mentions: 0 };
  const unreadListeners = new Set();
  const chatEventListeners = new Set();
  let playersBasicCache = null;
  let playersBasicFetchedAt = 0;

  function syncNotifDotsInDOM() {
    if (typeof document === 'undefined') return;
    const count = Number(unreadSummary.total_unread || 0);
    const hasNotif = Boolean(state.user && count > 0);
    const label = hasNotif ? `${count} notification${count > 1 ? 's' : ''} non lue${count > 1 ? 's' : ''}` : '';

    document.querySelectorAll('[data-notif-dot]').forEach((dot) => {
      dot.classList.toggle('is-visible', hasNotif);
      dot.title = label;
    });

    // Ajoute aussi un léger point de notification sur le lien PROFIL de la navbar
    document.querySelectorAll('a.nav-link').forEach((link) => {
      const href = String(link.getAttribute('href') || '');
      if (!href.endsWith('profile.html')) return;
      link.classList.add('nav-link-has-notif-slot');
      let dot = link.querySelector('.arc-nav-notif-dot');
      if (!dot) {
        dot = document.createElement('span');
        dot.className = 'arc-nav-notif-dot';
        dot.setAttribute('aria-hidden', 'true');
        link.appendChild(dot);
      }
      dot.classList.toggle('is-visible', hasNotif);
      if (hasNotif) link.title = `Profil (${label})`;
    });
  }

  function notifyUnread() {
    syncNotifDotsInDOM();
    const snap = { ...unreadSummary };
    unreadListeners.forEach((cb) => {
      try { cb(snap); } catch (_) {}
    });
  }

  async function refreshUnreadSummary() {
    if (!state.configured || !client || !state.user) {
      unreadSummary = { total_unread: 0, unread_dms: 0, unread_mentions: 0 };
      notifyUnread();
      return unreadSummary;
    }
    try {
      const { data, error } = await client.rpc('get_unread_summary');
      if (!error && data && typeof data === 'object') {
        unreadSummary = {
          total_unread: Number(data.total_unread || 0),
          unread_dms: Number(data.unread_dms || 0),
          unread_mentions: Number(data.unread_mentions || 0)
        };
        notifyUnread();
      }
    } catch (_) {}
    return unreadSummary;
  }

  function startChatRealtime() {
    if (!client || !state.configured || typeof client.channel !== 'function') return;
    const uid = state.user ? String(state.user.id) : null;
    if (chatRealtimeChannel && chatRealtimeUid === uid) return;

    if (chatRealtimeChannel) {
      try { client.removeChannel(chatRealtimeChannel); } catch (_) {}
      chatRealtimeChannel = null;
    }
    chatRealtimeUid = uid;
    if (!uid) return;

    const ch = client.channel(`arcada-chat-live-${uid.slice(0, 8)}`);
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, (payload) => {
      chatEventListeners.forEach((cb) => {
        try { cb({ type: 'chat_message', payload }); } catch (_) {}
      });
    });
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (payload) => {
      refreshUnreadSummary();
      chatEventListeners.forEach((cb) => {
        try { cb({ type: 'notification', payload }); } catch (_) {}
      });
    });
    ch.subscribe();
    chatRealtimeChannel = ch;
  }

  async function getAllPlayersBasic(force = false) {
    await init();
    if (!state.configured || !client) return [];
    if (!force && playersBasicCache && (Date.now() - playersBasicFetchedAt) < 45000) {
      return playersBasicCache;
    }
    try {
      const { data, error } = await client
        .from('profiles')
        .select('id, username, avatar_url, country_code')
        .order('username', { ascending: true })
        .limit(500);
      if (!error && Array.isArray(data)) {
        playersBasicCache = data;
        playersBasicFetchedAt = Date.now();
        return data;
      }
    } catch (_) {}
    return playersBasicCache || [];
  }

  async function getGlobalChat(limit = 60) {
    await init();
    if (!state.configured || !client) return { rows: [], missingSchema: false };
    const { data, error } = await client.rpc('get_global_chat', { p_limit: limit });
    if (error) {
      const missing = /PGRST202|does not exist/i.test(`${error.code || ''} ${error.message || ''}`);
      return { rows: [], missingSchema: missing, error: error.message };
    }
    return { rows: Array.isArray(data) ? data : [], missingSchema: false };
  }

  async function sendChatMessage(channel, body, recipientId = null) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connecte-toi pour envoyer un message.');
    const payload = {
      p_channel: channel,
      p_body: String(body || '').trim(),
      p_recipient_id: recipientId || null
    };
    const { data, error } = await client.rpc('send_chat_message', payload);
    if (error) throw new Error(error.message || 'Impossible d\'envoyer le message.');
    return data;
  }

  async function getDmConversations() {
    await init();
    if (!state.configured || !client || !state.user) return [];
    const { data, error } = await client.rpc('get_dm_conversations');
    if (error || !Array.isArray(data)) return [];
    return data;
  }

  async function getDmMessages(otherUserId, limit = 80) {
    await init();
    if (!state.configured || !client || !state.user || !otherUserId) return [];
    const cleanOther = String(otherUserId).trim();
    if (!/^[0-9a-f-]{36}$/i.test(cleanOther)) return [];

    const { data, error } = await client.rpc('get_dm_messages', {
      p_other_user_id: cleanOther,
      p_limit: limit
    });
    if (!error && Array.isArray(data)) {
      refreshUnreadSummary();
      return data;
    }

    // Fallback sécurisé via RLS strict (chat_messages_select_policy) si la RPC SQL a une ambiguïté de colonne
    try {
      const myId = String(state.user.id);
      const safeLimit = Math.min(Math.max(Number(limit) || 80, 1), 150);
      const pairFilter = `and(sender_id.eq.${myId},recipient_id.eq.${cleanOther}),and(sender_id.eq.${cleanOther},recipient_id.eq.${myId})`;
      const { data: rows, error: selErr } = await client
        .from('chat_messages')
        .select('id, sender_id, recipient_id, body, is_read, created_at')
        .eq('channel', 'dm')
        .is('deleted_at', null)
        .or(pairFilter)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

      if (selErr || !Array.isArray(rows)) return [];
      markNotificationsRead({ kind: 'dm', refUserId: cleanOther }).catch(() => {});
      return rows.slice().reverse();
    } catch (_) {
      return [];
    }
  }

  async function deleteChatMessage(messageId) {
    await init();
    if (!state.configured || !client || !state.user) return false;
    const { data, error } = await client.rpc('delete_chat_message', { p_message_id: Number(messageId) });
    return Boolean(!error && data);
  }

  async function toggleBlockUser(targetUserId) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise.');
    const { data, error } = await client.rpc('toggle_block_user', { p_target_user_id: targetUserId });
    if (error) throw new Error(error.message || 'Impossible de modifier le blocage.');
    return data || { blocked: false };
  }

  async function getBlockedUsers() {
    await init();
    if (!state.configured || !client || !state.user) return [];
    const { data, error } = await client.rpc('get_blocked_users');
    if (error || !Array.isArray(data)) return [];
    return data.map((r) => r.blocked_id);
  }

  async function getMyNotifications(limit = 30) {
    await init();
    if (!state.configured || !client || !state.user) return [];
    const { data, error } = await client.rpc('get_my_notifications', { p_limit: limit });
    if (error || !Array.isArray(data)) return [];
    return data;
  }

  async function markNotificationsRead(opts = {}) {
    await init();
    if (!state.configured || !client || !state.user) return 0;
    const { data, error } = await client.rpc('mark_notifications_read', {
      p_notif_id: opts.notifId ?? null,
      p_kind: opts.kind ?? null,
      p_ref_user_id: opts.refUserId ?? null
    });
    await refreshUnreadSummary();
    return error ? 0 : Number(data || 0);
  }

  function onUnreadChange(cb) {
    if (typeof cb !== 'function') return () => {};
    unreadListeners.add(cb);
    try { cb({ ...unreadSummary }); } catch (_) {}
    return () => unreadListeners.delete(cb);
  }

  function onRealtimeChatEvent(cb) {
    if (typeof cb !== 'function') return () => {};
    chatEventListeners.add(cb);
    return () => chatEventListeners.delete(cb);
  }

  // ==================== BOÎTE À SUGGESTIONS (AJOUT / SUPPRESSION JOUEUR + RÉPONSE ADMIN) ====================
  async function getSuggestions(limit = 60) {
    await init();
    if (!state.configured || !client) return { rows: [], missingSchema: false };
    const { data, error } = await client.rpc('get_suggestions', { p_limit: limit });
    if (error) {
      const missing = /PGRST202|does not exist/i.test(`${error.code || ''} ${error.message || ''}`);
      return { rows: [], missingSchema: missing, error: error.message };
    }
    return { rows: Array.isArray(data) ? data : [], missingSchema: false };
  }

  async function createSuggestion(title, body) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connecte-toi pour envoyer une suggestion.');
    const t = String(title || '').trim();
    const b = String(body || '').trim();
    if (t.length < 4 || t.length > 80) throw new Error('Le titre doit contenir entre 4 et 80 caractères.');
    if (b.length < 15 || b.length > 500) throw new Error('L\'explication doit contenir entre 15 et 500 caractères.');
    const { data, error } = await client.rpc('create_suggestion', { p_title: t, p_body: b });
    if (error) throw new Error(error.message || 'Impossible d\'envoyer la suggestion.');
    return data;
  }

  async function deleteSuggestion(suggestionId) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise.');
    const { data, error } = await client.rpc('delete_suggestion', { p_id: Number(suggestionId) });
    if (error) throw new Error(error.message || 'Impossible de supprimer cette suggestion.');
    return Boolean(data);
  }

  async function getMySuggestionQuota() {
    await init();
    if (!state.configured || !client || !state.user) return null;
    try {
      const { data, error } = await client.rpc('get_my_suggestion_quota');
      if (error || !data) return null;
      return data;
    } catch (_) {
      return null;
    }
  }

  async function adminReplySuggestion(suggestionId, replyText) {
    await init();
    requireConfigured();
    if (!isCurrentUserAdmin()) throw new Error('Réservé à l\'administrateur Arcada.');
    const { data, error } = await client.rpc('admin_reply_suggestion', {
      p_id: Number(suggestionId),
      p_reply: String(replyText || '').trim()
    });
    if (error) throw new Error(error.message || 'Impossible d\'enregistrer la réponse admin.');
    return Boolean(data);
  }

  // ==================== JEUX FAVORIS (LOCAL + SYNCHRO CLOUD SUPABASE) ====================
  const favListeners = new Set();
  let favSet = new Set();
  let favLoadedUid = '__none__';

  function getFavStorageKey() {
    const uid = state.user ? String(state.user.id) : 'guest';
    return `arcada_favorites_${uid}`;
  }

  function readLocalFavorites() {
    try {
      const raw = window.localStorage.getItem(getFavStorageKey());
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && /^[a-z0-9-]{2,40}$/.test(x)) : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveLocalFavorites(setObj) {
    try {
      window.localStorage.setItem(getFavStorageKey(), JSON.stringify([...setObj]));
    } catch (_) {}
  }

  function notifyFavorites() {
    const arr = [...favSet];
    favListeners.forEach((cb) => {
      try { cb(arr); } catch (_) {}
    });
  }

  async function getFavorites(force = false) {
    await init();
    const uid = state.user ? String(state.user.id) : 'guest';
    if (!force && favLoadedUid === uid) return [...favSet];

    const localSet = readLocalFavorites();
    favSet = new Set(localSet);
    favLoadedUid = uid;

    if (state.configured && client && state.user) {
      try {
        const { data, error } = await client.rpc('get_my_favorites');
        if (!error && Array.isArray(data)) {
          const cloudIds = data.map((r) => String(r.game_id || '').trim()).filter(Boolean);
          favSet = new Set(cloudIds);
          saveLocalFavorites(favSet);
        }
      } catch (_) {}
    }
    notifyFavorites();
    return [...favSet];
  }

  function isFavorite(gameId) {
    return favSet.has(String(gameId || '').trim().toLowerCase());
  }

  async function toggleFavorite(gameId) {
    await init();
    const gid = String(gameId || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(gid)) return { ok: false, favorited: false };
    if (favLoadedUid !== (state.user ? String(state.user.id) : 'guest')) {
      favSet = readLocalFavorites();
      favLoadedUid = state.user ? String(state.user.id) : 'guest';
    }
    const nextFav = !favSet.has(gid);
    if (nextFav) favSet.add(gid);
    else favSet.delete(gid);
    saveLocalFavorites(favSet);
    notifyFavorites();

    if (state.configured && client && state.user) {
      client.rpc('toggle_favorite_game', { p_game_id: gid }).catch(() => {});
    }
    return { ok: true, favorited: nextFav, game_id: gid };
  }

  function onFavoritesChange(cb) {
    if (typeof cb !== 'function') return () => {};
    favListeners.add(cb);
    try { cb([...favSet]); } catch (_) {}
    return () => favListeners.delete(cb);
  }

  // Remise sécurisée du pont de score & sauvegarde UNIQUEMENT à games/common.js (non exposé sur window.ArcadaAuth !)
  if (bridgeToken && typeof window[bridgeToken] === 'function') {
    try {
      window[bridgeToken](Object.freeze({ startGameSession, submitScore, submit1v1Match, saveGameState, loadGameState, clearGameState }));
    } catch (_) {}
  }

  // ==================== VAGUE 2 : REALTIME VILLAGE, AVATAR CONFIG & AMIS ====================
  function createRealtimeChannel(channelName, options) {
    if (!state.configured || !client) return null;
    try {
      return client.channel(String(channelName), options || {});
    } catch (_) {
      return null;
    }
  }

  function removeRealtimeChannel(ch) {
    if (!client || !ch) return;
    try { client.removeChannel(ch); } catch (_) {}
  }

  async function updateAvatarConfig(config) {
    await init();
    const clean = {
      skin: Math.max(0, Math.min(5, Number(config && config.skin) || 0)),
      hairStyle: Math.max(0, Math.min(5, Number(config && config.hairStyle) || 0)),
      hairColor: Math.max(0, Math.min(7, Number(config && config.hairColor) || 0)),
      outfit: Math.max(0, Math.min(5, Number(config && config.outfit) || 0)),
      outfitColor: Math.max(0, Math.min(7, Number(config && config.outfitColor) || 0)),
      accessory: Math.max(0, Math.min(5, Number(config && config.accessory) || 0))
    };
    try {
      window.localStorage.setItem('arcada_avatar_cfg_v1', JSON.stringify(clean));
    } catch (_) {}

    if (state.configured && client && state.user) {
      try {
        const { data, error } = await client.rpc('update_my_avatar_config', { p_config: clean });
        if (!error && data && state.profile) {
          state.profile.avatar_config = data;
          if (presenceChannel && typeof presenceChannel._arcRetrack === 'function') presenceChannel._arcRetrack();
          notify();
          return data;
        }
      } catch (_) {}
    }
    if (state.profile) {
      state.profile.avatar_config = clean;
      if (presenceChannel && typeof presenceChannel._arcRetrack === 'function') presenceChannel._arcRetrack();
      notify();
    }
    return clean;
  }

  async function getMyFriends() {
    await init();
    if (!state.configured || !client || !state.user) return [];
    const { data, error } = await client.rpc('get_my_friends');
    if (error) {
      if (error.code === 'PGRST202' || /get_my_friends/i.test(error.message || '')) {
        return { schemaMissing: true, rows: [] };
      }
      throw new Error(error.message);
    }
    return Array.isArray(data) ? data : [];
  }

  async function sendFriendRequest(targetId) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connecte-toi pour ajouter des amis.');
    const { data, error } = await client.rpc('send_friend_request', { p_target_id: String(targetId) });
    if (error) {
      if (error.code === 'PGRST202') throw new Error('Exécute la migration SQL Vague 2 sur Supabase pour activer les amis.');
      throw new Error(error.message);
    }
    return data;
  }

  async function respondFriendRequest(friendshipId, action) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise.');
    const { data, error } = await client.rpc('respond_friend_request', {
      p_friendship_id: String(friendshipId),
      p_action: String(action)
    });
    if (error) throw new Error(error.message);
    return data;
  }

  const friendsRealtimeListeners = new Set();
  let friendsChannel = null;

  function ensureFriendsRealtime() {
    if (!state.configured || !client || !state.user || friendsChannel) return;
    try {
      const uid = String(state.user.id);
      friendsChannel = client
        .channel(`arcada-friends-${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `requester_id=eq.${uid}` }, () => {
          friendsRealtimeListeners.forEach((cb) => { try { cb(); } catch (_) {} });
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `addressee_id=eq.${uid}` }, () => {
          friendsRealtimeListeners.forEach((cb) => { try { cb(); } catch (_) {} });
        })
        .subscribe();
    } catch (_) {}
  }

  function onFriendsRealtime(cb) {
    if (typeof cb !== 'function') return () => {};
    friendsRealtimeListeners.add(cb);
    ensureFriendsRealtime();
    return () => friendsRealtimeListeners.delete(cb);
  }

  const onlineArcoinAwardedMatches = new Set();

  function format1v1RewardMessage(res) {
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

  function showGlobalScoreFloatingToast(message) {
    if (typeof document === 'undefined' || !document.body || !message) return;
    let el = document.getElementById('arcOnlineGlobalToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'arcOnlineGlobalToast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.style.cssText = 'position:fixed;top:74px;left:50%;transform:translateX(-50%);z-index:9995;padding:9px 14px;background:#071822;border:2px solid #22d3ee;color:#e0f2fe;font-family:Silkscreen,monospace;font-size:0.66rem;letter-spacing:0.03em;box-shadow:0 0 0 2px #050714,0 4px 0 #050714;pointer-events:none;text-align:center;max-width:92vw;';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => {
      if (el) el.style.display = 'none';
    }, 4200);
  }

  async function awardOnlineParticipationArcoins({ gameId, matchId, durationSec = 0, won = false, rank = null, draw = false, outcome = null } = {}) {
    await init();
    if (!state.configured || !client || !state.user) {
      return { ok: false, awarded: 0, reason: 'guest' };
    }
    const sec = Math.floor(Number(durationSec) || 0);
    if (sec < 15) {
      return { ok: false, awarded: 0, reason: 'too_short' };
    }
    const cleanGid = String(gameId || '').trim().toLowerCase().slice(0, 40);
    const cleanMid = String(matchId || `${cleanGid}_${Math.floor(Date.now() / 15000)}`).trim().slice(0, 80);
    if (onlineArcoinAwardedMatches.has(cleanMid)) {
      return { ok: false, awarded: 0, reason: 'already_awarded' };
    }
    onlineArcoinAwardedMatches.add(cleanMid);

    // Participation >= 15 s : 15 Arcoins de base + bonus durée/podium (plafonné à 35)
    let amount = 15 + Math.min(10, Math.floor((sec - 15) / 20) * 2);
    if (won || rank === 1) amount += 10;
    else if (rank === 2) amount += 6;
    else if (rank === 3) amount += 4;
    amount = Math.max(15, Math.min(35, amount));

    // Match 1v1 Online (>= 15 s) : crédite aussi les points cumulatifs au Score Mondial selon le rang 1v1
    let oneVOneResult = null;
    const base1v1 = normalizeBase1v1GameId(cleanGid);
    if (ONE_V_ONE_ONLINE_GAMES.has(base1v1)) {
      const resolvedOutcome = ['win', 'draw', 'loss'].includes(String(outcome || '').toLowerCase())
        ? String(outcome).toLowerCase()
        : (draw ? 'draw' : ((won || rank === 1) ? 'win' : 'loss'));
      oneVOneResult = await submit1v1Match({
        gameId: base1v1,
        outcome: resolvedOutcome,
        durationSec: sec,
        matchId: `online_${cleanMid}`,
        mode: '1v1_online'
      });
      if (oneVOneResult && oneVOneResult.ok) {
        const msg = format1v1RewardMessage(oneVOneResult);
        if (msg) {
          showGlobalScoreFloatingToast(msg);
          window.dispatchEvent(new CustomEvent('arcada-global-points-awarded', {
            detail: { ...oneVOneResult, message: msg, mode: '1v1_online' }
          }));
        }
      }
    }

    try {
      const { data, error } = await client.rpc('award_online_arcoins', {
        p_game_id: cleanGid,
        p_match_id: cleanMid,
        p_duration_sec: sec,
        p_amount: amount
      });
      if (!error && data && data.ok) {
        const nextTotal = typeof data.arcoins === 'number'
          ? data.arcoins
          : Number((state.profile && state.profile.arcoins) || 0) + Number(data.awarded || amount);
        if (state.profile) {
          state.profile = { ...state.profile, arcoins: nextTotal };
          notify();
        }
        return { ok: true, awarded: Number(data.awarded || amount), arcoins: nextTotal, global1v1: oneVOneResult };
      }
      return { ok: Boolean(oneVOneResult && oneVOneResult.ok), awarded: 0, global1v1: oneVOneResult, reason: (error && error.message) || (data && data.reason) || 'rpc_unavailable' };
    } catch (_) {
      return { ok: Boolean(oneVOneResult && oneVOneResult.ok), awarded: 0, global1v1: oneVOneResult, reason: 'network' };
    }
  }

  async function rcOnlineRequest(procedure, params) {
    await init();
    requireConfigured();
    if (!state.user) throw new Error('Connexion requise pour le mode en ligne.');
    const { data, error } = await client.rpc(procedure, params);
    if (error && error.code === 'PGRST202') throw new Error('Le mode en ligne attend son activation sur Supabase.');
    if (error) throw new Error(error.message);
    return data;
  }

  window.ArcadaAuth = Object.freeze({
    init,
    ready: init,
    isConfigured,
    getState,
    rcOnlineFriends: (action, username = null) => rcOnlineRequest('rc_online_friends', { p_action: action, p_username: username }),
    rcOnlineLobby: (action, code = null, track = null) => rcOnlineRequest('rc_online_lobby', { p_action: action, p_code: code, p_track: track }),
    rcOnlineTick: (code, startAt, car) => rcOnlineRequest('rc_online_tick', {
      p_code: code, p_start_at: startAt, p_x: car.x, p_y: car.y,
      p_angle: Math.atan2(Math.sin(car.angle), Math.cos(car.angle)), p_finished: car.finished
    }),
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    signUp,
    signIn,
    signOut,
    resetPasswordWithCode,
    regenerateRecoveryCode,
    updatePassword,
    updateProfile,
    updateHubVisibility,
    uploadAvatar,
    removeAvatar,
    deleteOwnAccount,
    DELETE_CONFIRM_PHRASE,
    isUsernameProfane,
    isCurrentUserAdmin,
    adminSetBan,
    adminDeleteScore,
    adminResetUserScores,
    adminResetUserPassword,
    getMyBestScore,
    getMyAllScores,
    getMy1v1Wins,
    getMy1v1Matches,
    format1v1RewardMessage,
    getTotalPlayers,
    getOnlineCount,
    onOnlineCount,
    isUserOnline,
    getUserActivity,
    getOnlineUsersSnapshot,
    getProfilesAvatarConfigs,
    createPresenceDot,
    createRealtimeChannel,
    removeRealtimeChannel,
    updateAvatarConfig,
    getMyFriends,
    sendFriendRequest,
    respondFriendRequest,
    onFriendsRealtime,
    renderStatusPills,
    getGameLeaderboard,
    getGlobalLeaderboard,
    invalidateLeaderboardCache,
    getPlayerPublicCard,
    getLatestRecordDatesMap,
    getAllPlayersBasic,
    getGlobalChat,
    sendChatMessage,
    getDmConversations,
    getDmMessages,
    deleteChatMessage,
    toggleBlockUser,
    getBlockedUsers,
    getMyNotifications,
    markNotificationsRead,
    refreshUnreadSummary,
    onUnreadChange,
    onRealtimeChatEvent,
    getSuggestions,
    getMySuggestionQuota,
    createSuggestion,
    deleteSuggestion,
    adminReplySuggestion,
    getFavorites,
    toggleFavorite,
    isFavorite,
    onFavoritesChange,
    formatScore,
    formatDateOnly,
    isAdmin,
    createAdminBadge,
    getSpecialBadgeInfo,
    createSpecialBadge,
    createArcoinsPill,
    awardOnlineParticipationArcoins,
    getFounderRank,
    createFounderBadge,
    createFlagEl,
    createAvatarEl,
    openAuthModal,
    closeAuthModal,
    openAdminModal,
    closeAdminModal,
    renderNavbarAccount
  });
})();
