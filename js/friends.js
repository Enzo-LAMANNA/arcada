// Arcada — Système d'Amis Refondu (Interface claire Night City Lo-Fi 100 % Pixel Art, zéro émoji)
(function () {
  if (window.ArcadaFriends) return;

  let friendsList = [];
  let allPlayersCache = [];
  let schemaMissing = false;
  let loadedOnce = false;
  let modalEl = null;
  let modalBodyEl = null;
  let modalCountEl = null;
  let activeTab = 'friends'; // 'friends' | 'requests' | 'search'
  let searchQuery = '';
  let tabBtns = {};
  const listeners = new Set();

  function notify() {
    const snap = getSnapshot();
    listeners.forEach((cb) => {
      try { cb(snap); } catch (_) {}
    });
    if (modalEl && !modalEl.classList.contains('hidden')) {
      renderModalBody();
    }
    syncNavFriendsBadges(snap);
  }

  function syncNavFriendsBadges(snap) {
    const reqCount = (snap && snap.incoming) ? snap.incoming.length : 0;
    document.querySelectorAll('[data-friends-notif-badge]').forEach((el) => {
      if (reqCount > 0) {
        el.textContent = reqCount > 9 ? '9+' : String(reqCount);
        el.classList.remove('hidden');
      } else {
        el.textContent = '0';
        el.classList.add('hidden');
      }
    });
  }

  function getSnapshot() {
    const accepted = friendsList.filter((r) => r.status === 'accepted');
    const incoming = friendsList.filter((r) => r.status === 'pending' && r.direction === 'incoming');
    const outgoing = friendsList.filter((r) => r.status === 'pending' && r.direction === 'outgoing');
    return { all: friendsList.slice(), accepted, incoming, outgoing, schemaMissing };
  }

  function getRelation(userId) {
    if (!userId) return { status: 'none', friendship_id: null };
    const uid = String(userId);
    const found = friendsList.find((r) => String(r.friend_id) === uid);
    if (!found) return { status: 'none', friendship_id: null };
    if (found.status === 'accepted') return { status: 'accepted', friendship_id: found.friendship_id };
    return {
      status: found.direction === 'incoming' ? 'incoming' : 'outgoing',
      friendship_id: found.friendship_id
    };
  }

  async function refresh() {
    if (!window.ArcadaAuth) return getSnapshot();
    const st = window.ArcadaAuth.getState();
    if (!st.user) {
      friendsList = [];
      loadedOnce = true;
      notify();
      return getSnapshot();
    }
    try {
      const res = await window.ArcadaAuth.getMyFriends();
      if (res && res.schemaMissing) {
        schemaMissing = true;
        friendsList = [];
      } else {
        schemaMissing = false;
        friendsList = Array.isArray(res) ? res : [];
      }
      loadedOnce = true;
    } catch (_) {
      loadedOnce = true;
    }
    notify();
    return getSnapshot();
  }

  async function sendRequest(targetId) {
    if (!window.ArcadaAuth) return;
    const res = await window.ArcadaAuth.sendFriendRequest(targetId);
    await refresh();
    return res;
  }

  async function respond(friendshipId, action) {
    if (!window.ArcadaAuth) return;
    const res = await window.ArcadaAuth.respondFriendRequest(friendshipId, action);
    await refresh();
    return res;
  }

  function getStatusMeta(userId) {
    if (!window.ArcadaAuth) return { online: false, label: 'HORS LIGNE' };
    const online = window.ArcadaAuth.isUserOnline(userId);
    if (!online) return { online: false, label: 'HORS LIGNE' };
    const act = window.ArcadaAuth.getUserActivity ? window.ArcadaAuth.getUserActivity(userId) : null;
    if (act && act.activity) {
      return { online: true, label: act.activity.toUpperCase(), gameSlug: act.gameSlug || null };
    }
    return { online: true, label: 'EN LIGNE', gameSlug: null };
  }

  async function confirmRemoveFriend(username) {
    if (window.ArcadaAuth && typeof window.ArcadaAuth.confirmPixelModal === 'function') {
      return window.ArcadaAuth.confirmPixelModal({
        title: 'RETIRER UN AMI',
        message: `Êtes-vous sûr de vouloir retirer ${username || 'ce joueur'} de votre liste d'amis ?`,
        confirmLabel: 'RETIRER',
        cancelLabel: 'ANNULER',
        danger: true
      });
    }
    return window.confirm(`Retirer ${username || 'ce joueur'} de tes amis ?`);
  }

  function createFriendActionButton(targetUser, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'arc-friend-action-wrap';

    const targetId = targetUser && (targetUser.id || targetUser.user_id || targetUser.friend_id);
    if (!targetId) return wrap;

    function render() {
      wrap.textContent = '';
      const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : { user: null };
      if (!st.user) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'arc-btn arc-btn-ghost arc-friend-btn';
        b.textContent = '+ AMI (CONNEXION)';
        b.addEventListener('click', () => {
          if (window.ArcadaAuth) window.ArcadaAuth.openAuthModal('login');
        });
        wrap.appendChild(b);
        return;
      }
      if (String(st.user.id) === String(targetId)) return;

      const rel = getRelation(targetId);

      if (rel.status === 'accepted') {
        const badge = document.createElement('span');
        badge.className = 'arc-friend-pill is-friend';
        badge.textContent = 'AMI';
        const rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
        rem.textContent = 'RETIRER';
        rem.addEventListener('click', async () => {
          if (!(await confirmRemoveFriend(targetUser.username))) return;
          rem.disabled = true;
          try { await respond(rel.friendship_id, 'remove'); } catch (e) { rem.disabled = false; }
        });
        wrap.append(badge, rem);
      } else if (rel.status === 'incoming') {
        const acc = document.createElement('button');
        acc.type = 'button';
        acc.className = 'arc-btn arc-btn-green arc-friend-btn';
        acc.textContent = 'ACCEPTER AMI';
        acc.addEventListener('click', async () => {
          acc.disabled = true;
          try { await respond(rel.friendship_id, 'accept'); } catch (e) { acc.disabled = false; }
        });
        const dec = document.createElement('button');
        dec.type = 'button';
        dec.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
        dec.textContent = 'REFUSER';
        dec.addEventListener('click', async () => {
          dec.disabled = true;
          try { await respond(rel.friendship_id, 'decline'); } catch (e) { dec.disabled = false; }
        });
        wrap.append(acc, dec);
      } else if (rel.status === 'outgoing') {
        const pill = document.createElement('span');
        pill.className = 'arc-friend-pill is-pending';
        pill.textContent = 'DEMANDE ENVOYÉE';
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
        cancel.textContent = 'ANNULER';
        cancel.addEventListener('click', async () => {
          cancel.disabled = true;
          try { await respond(rel.friendship_id, 'cancel'); } catch (e) { cancel.disabled = false; }
        });
        wrap.append(pill, cancel);
      } else {
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'arc-btn arc-btn-cyan arc-friend-btn';
        add.textContent = '+ AJOUTER EN AMI';
        add.addEventListener('click', async () => {
          add.disabled = true;
          try {
            await sendRequest(targetId);
          } catch (_) {
            add.disabled = false;
          }
        });
        wrap.appendChild(add);
      }
    }

    render();
    const unsub = onChange(render);
    if (opts.autoRefresh !== false) {
      setTimeout(() => { if (!wrap.isConnected) unsub(); }, 30000);
    }
    return wrap;
  }

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.className = 'arc-modal-backdrop hidden';
    modalEl.id = 'arcFriendsModal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Amis Arcada');

    const card = document.createElement('div');
    card.className = 'arc-modal arc-friends-modal-v2';

    const head = document.createElement('div');
    head.className = 'arc-friends-head-v2';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'arc-friends-title-wrap';
    if (window.ArcadaIcons && window.ArcadaIcons.has('friends-ico')) {
      titleWrap.appendChild(window.ArcadaIcons.create('friends-ico', 20));
    }
    const title = document.createElement('h2');
    title.className = 'arc-friends-title';
    title.textContent = 'MES AMIS';
    modalCountEl = document.createElement('span');
    modalCountEl.className = 'arc-friends-count-v2';
    titleWrap.append(title, modalCountEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-modal-close';
    closeBtn.textContent = 'X';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.addEventListener('click', closeFriendsModal);

    head.append(titleWrap, closeBtn);

    const tabsBar = document.createElement('div');
    tabsBar.className = 'arc-friends-tabs-v2';
    [
      { id: 'friends',  label: 'AMIS' },
      { id: 'requests', label: 'DEMANDES' },
      { id: 'search',   label: 'AJOUTER UN AMI' }
    ].forEach((tb) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'arc-friends-tab-btn' + (activeTab === tb.id ? ' is-active' : '');
      b.textContent = tb.label;
      b.addEventListener('click', () => {
        activeTab = tb.id;
        syncTabsVisual();
        if (activeTab === 'search' && !allPlayersCache.length && window.ArcadaAuth && window.ArcadaAuth.getAllPlayersBasic) {
          window.ArcadaAuth.getAllPlayersBasic().then((list) => {
            allPlayersCache = Array.isArray(list) ? list : [];
            renderModalBody();
          });
        }
        renderModalBody();
      });
      tabBtns[tb.id] = b;
      tabsBar.appendChild(b);
    });

    modalBodyEl = document.createElement('div');
    modalBodyEl.className = 'arc-friends-body-v2';

    card.append(head, tabsBar, modalBodyEl);
    modalEl.appendChild(card);

    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) closeFriendsModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
        closeFriendsModal();
      }
    });

    document.body.appendChild(modalEl);
  }

  function syncTabsVisual() {
    const snap = getSnapshot();
    const reqTotal = snap.incoming.length + snap.outgoing.length;
    Object.entries(tabBtns).forEach(([id, btn]) => {
      btn.classList.toggle('is-active', id === activeTab);
      if (id === 'friends') btn.textContent = `AMIS (${snap.accepted.length})`;
      if (id === 'requests') btn.textContent = reqTotal > 0 ? `DEMANDES (${reqTotal})` : 'DEMANDES';
      if (id === 'search') btn.textContent = '+ AJOUTER';
    });
  }

  function makeFriendCard(item, mode) {
    const stMeta = getStatusMeta(item.friend_id);
    const card = document.createElement('div');
    card.className = 'arc-friend-card-v2' + (stMeta.online && mode === 'accepted' ? ' is-online' : '');

    const left = document.createElement('div');
    left.className = 'arc-friend-card-left';

    const avWrap = document.createElement('div');
    avWrap.className = 'arc-friend-av-wrap';
    if (window.ArcadaAuth && window.ArcadaAuth.createAvatarEl) {
      avWrap.appendChild(window.ArcadaAuth.createAvatarEl({
        id: item.friend_id,
        username: item.username,
        avatar_url: item.avatar_url
      }, 'arc-avatar-md'));
    }
    const dot = document.createElement('span');
    dot.className = 'arc-friend-av-dot' + (stMeta.online ? ' is-online' : '');
    dot.setAttribute('data-tooltip', stMeta.online ? 'En ligne' : 'Hors ligne');
    avWrap.appendChild(dot);

    const info = document.createElement('div');
    info.className = 'arc-friend-card-info';

    const nameRow = document.createElement('div');
    nameRow.className = 'arc-friend-name-row';
    if (window.ArcadaAuth && window.ArcadaAuth.createFlagEl) {
      nameRow.appendChild(window.ArcadaAuth.createFlagEl(item.country_code, 'sm'));
    }
    const nameEl = document.createElement('span');
    nameEl.className = 'arc-friend-name-v2';
    nameEl.textContent = item.username || 'Joueur';
    if (window.ArcadaAuth && window.ArcadaAuth.applyUsernameStyle) {
      window.ArcadaAuth.applyUsernameStyle(nameEl, { id: item.friend_id, username: item.username });
    }
    nameRow.appendChild(nameEl);

    if (window.ArcadaAuth) {
      const admB = window.ArcadaAuth.createAdminBadge(item.username, { compact: true });
      if (admB) nameRow.appendChild(admB);
      const sp = window.ArcadaAuth.createSpecialBadge(item.username, { compact: true });
      if (sp) nameRow.appendChild(sp);
    }

    const sub = document.createElement('div');
    sub.className = 'arc-friend-status-v2' + (stMeta.online ? ' is-online' : ' is-offline');
    sub.textContent = mode === 'incoming'
      ? 'SOUHAITE DEVENIR TON AMI'
      : (mode === 'outgoing' ? 'DEMANDE EN ATTENTE DE RÉPONSE' : stMeta.label);

    info.append(nameRow, sub);
    left.append(avWrap, info);

    const actions = document.createElement('div');
    actions.className = 'arc-friend-card-actions';

    if (mode === 'incoming') {
      const acc = document.createElement('button');
      acc.type = 'button';
      acc.className = 'arc-btn arc-btn-green arc-friend-btn-sm';
      acc.textContent = 'ACCEPTER';
      acc.addEventListener('click', async () => {
        acc.disabled = true;
        try { await respond(item.friendship_id, 'accept'); } catch (_) { acc.disabled = false; }
      });
      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'arc-btn arc-btn-danger arc-friend-btn-sm';
      dec.textContent = 'REFUSER';
      dec.addEventListener('click', async () => {
        dec.disabled = true;
        try { await respond(item.friendship_id, 'decline'); } catch (_) { dec.disabled = false; }
      });
      actions.append(acc, dec);
    } else if (mode === 'accepted') {
      if (window.ArcadaChat && (typeof window.ArcadaChat.openDm === 'function' || typeof window.ArcadaChat.openDmWith === 'function')) {
        const mp = document.createElement('button');
        mp.type = 'button';
        mp.className = 'arc-btn arc-btn-cyan arc-friend-btn-sm';
        if (window.ArcadaIcons && window.ArcadaIcons.has('chat-envelope')) {
          mp.appendChild(window.ArcadaIcons.create('chat-envelope', 12));
        }
        mp.appendChild(document.createTextNode('MP'));
        mp.setAttribute('data-tooltip', `Envoyer un message privé à ${item.username}`);
        mp.addEventListener('click', () => {
          closeFriendsModal();
          const partner = {
            id: item.friend_id,
            username: item.username,
            avatar_url: item.avatar_url,
            country_code: item.country_code
          };
          if (typeof window.ArcadaChat.openDm === 'function') window.ArcadaChat.openDm(partner);
          else window.ArcadaChat.openDmWith(partner);
        });
        actions.appendChild(mp);
      }
      const rem = document.createElement('button');
      rem.type = 'button';
      rem.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
      rem.textContent = 'RETIRER';
      rem.setAttribute('data-tooltip', `Retirer ${item.username} des amis`);
      rem.addEventListener('click', async () => {
        if (!(await confirmRemoveFriend(item.username))) return;
        rem.disabled = true;
        try { await respond(item.friendship_id, 'remove'); } catch (_) { rem.disabled = false; }
      });
      actions.appendChild(rem);
    } else {
      const can = document.createElement('button');
      can.type = 'button';
      can.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
      can.textContent = 'ANNULER';
      can.addEventListener('click', async () => {
        can.disabled = true;
        try { await respond(item.friendship_id, 'cancel'); } catch (_) { can.disabled = false; }
      });
      actions.appendChild(can);
    }

    card.append(left, actions);
    return card;
  }

  function renderModalBody() {
    if (!modalBodyEl) return;
    modalBodyEl.textContent = '';
    syncTabsVisual();

    const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : { user: null };
    if (!st.user) {
      const empty = document.createElement('div');
      empty.className = 'arc-friends-empty-box';
      const p = document.createElement('p');
      p.textContent = 'Connecte-toi pour gérer ta liste d\'amis, voir à quels jeux ils jouent et discuter en privé.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arc-btn arc-btn-cyan';
      btn.textContent = 'SE CONNECTER';
      btn.addEventListener('click', () => {
        closeFriendsModal();
        if (window.ArcadaAuth) window.ArcadaAuth.openAuthModal('login');
      });
      empty.append(p, btn);
      modalBodyEl.appendChild(empty);
      if (modalCountEl) modalCountEl.textContent = '';
      return;
    }

    if (schemaMissing) {
      const p = document.createElement('p');
      p.className = 'arc-friends-empty';
      p.textContent = 'En attente de la migration SQL sur Supabase (table friendships).';
      modalBodyEl.appendChild(p);
      return;
    }

    const snap = getSnapshot();
    const onlineFriends = snap.accepted.filter((f) => window.ArcadaAuth && window.ArcadaAuth.isUserOnline(f.friend_id));
    const offlineFriends = snap.accepted.filter((f) => !(window.ArcadaAuth && window.ArcadaAuth.isUserOnline(f.friend_id)));
    if (modalCountEl) {
      modalCountEl.textContent = `${onlineFriends.length} EN LIGNE • ${snap.accepted.length} TOTAL`;
    }

    if (activeTab === 'friends') {
      if (snap.incoming.length > 0) {
        const alertBar = document.createElement('button');
        alertBar.type = 'button';
        alertBar.className = 'arc-friends-pending-banner';
        alertBar.textContent = `${snap.incoming.length} DEMANDE${snap.incoming.length > 1 ? 'S' : ''} D'AMI EN ATTENTE — CLIQUER POUR VOIR`;
        alertBar.addEventListener('click', () => { activeTab = 'requests'; renderModalBody(); });
        modalBodyEl.appendChild(alertBar);
      }

      if (snap.accepted.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'arc-friends-empty-box';
        const pTitle = document.createElement('p');
        pTitle.style.color = '#f8fafc';
        pTitle.style.fontWeight = '700';
        pTitle.style.marginBottom = '6px';
        pTitle.textContent = 'Vous n\'avez pas encore d\'amis';
        const p = document.createElement('p');
        p.textContent = 'Recherche un pseudo ci-dessous ou clique sur un joueur dans le Village ou le Classement pour lui envoyer une demande d\'ami !';
        const goSearch = document.createElement('button');
        goSearch.type = 'button';
        goSearch.className = 'arc-btn arc-btn-cyan';
        goSearch.textContent = '+ RECHERCHER / AJOUTER UN AMI';
        goSearch.addEventListener('click', () => {
          activeTab = 'search';
          if (!allPlayersCache.length && window.ArcadaAuth && window.ArcadaAuth.getAllPlayersBasic) {
            window.ArcadaAuth.getAllPlayersBasic().then((list) => { allPlayersCache = list || []; renderModalBody(); }).catch(() => {});
          }
          renderModalBody();
        });
        empty.append(pTitle, p, goSearch);
        modalBodyEl.appendChild(empty);
        return;
      }

      if (onlineFriends.length > 0) {
        const hOn = document.createElement('div');
        hOn.className = 'arc-friends-sec-title is-online';
        hOn.textContent = `EN LIGNE MAINTENANT (${onlineFriends.length})`;
        modalBodyEl.appendChild(hOn);
        const gridOn = document.createElement('div');
        gridOn.className = 'arc-friends-grid-v2';
        onlineFriends
          .sort((a, b) => String(a.username || '').localeCompare(String(b.username || '')))
          .forEach((item) => gridOn.appendChild(makeFriendCard(item, 'accepted')));
        modalBodyEl.appendChild(gridOn);
      }

      if (offlineFriends.length > 0) {
        const hOff = document.createElement('div');
        hOff.className = 'arc-friends-sec-title';
        hOff.textContent = `HORS LIGNE (${offlineFriends.length})`;
        modalBodyEl.appendChild(hOff);
        const gridOff = document.createElement('div');
        gridOff.className = 'arc-friends-grid-v2';
        offlineFriends
          .sort((a, b) => String(a.username || '').localeCompare(String(b.username || '')))
          .forEach((item) => gridOff.appendChild(makeFriendCard(item, 'accepted')));
        modalBodyEl.appendChild(gridOff);
      }
      return;
    }

    if (activeTab === 'requests') {
      if (snap.incoming.length === 0 && snap.outgoing.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'arc-friends-empty-box';
        const p = document.createElement('p');
        p.textContent = 'Aucune demande d\'ami en attente.';
        empty.appendChild(p);
        modalBodyEl.appendChild(empty);
        return;
      }
      if (snap.incoming.length > 0) {
        const hIn = document.createElement('div');
        hIn.className = 'arc-friends-sec-title is-online';
        hIn.textContent = `DEMANDES REÇUES (${snap.incoming.length})`;
        modalBodyEl.appendChild(hIn);
        const gridIn = document.createElement('div');
        gridIn.className = 'arc-friends-grid-v2';
        snap.incoming.forEach((item) => gridIn.appendChild(makeFriendCard(item, 'incoming')));
        modalBodyEl.appendChild(gridIn);
      }
      if (snap.outgoing.length > 0) {
        const hOut = document.createElement('div');
        hOut.className = 'arc-friends-sec-title';
        hOut.textContent = `DEMANDES ENVOYÉES (${snap.outgoing.length})`;
        modalBodyEl.appendChild(hOut);
        const gridOut = document.createElement('div');
        gridOut.className = 'arc-friends-grid-v2';
        snap.outgoing.forEach((item) => gridOut.appendChild(makeFriendCard(item, 'outgoing')));
        modalBodyEl.appendChild(gridOut);
      }
      return;
    }

    // Onglet Recherche / Ajout direct de joueur
    const searchWrap = document.createElement('div');
    searchWrap.className = 'arc-friends-search-wrap';
    const inp = document.createElement('input');
    inp.type = 'search';
    inp.className = 'arc-input';
    inp.placeholder = 'Tape le pseudo d\'un joueur à ajouter...';
    inp.value = searchQuery;
    const resultsBox = document.createElement('div');
    resultsBox.className = 'arc-friends-grid-v2';

    function drawSearchResults() {
      resultsBox.textContent = '';
      const q = String(searchQuery || '').trim().toLowerCase();
      const myId = st.user ? String(st.user.id) : '';
      const pool = allPlayersCache.filter((p) => String(p.id) !== myId && (!q || String(p.username || '').toLowerCase().includes(q)));
      if (!pool.length) {
        const emp = document.createElement('p');
        emp.className = 'arc-friends-empty';
        emp.textContent = q ? `Aucun joueur trouvé pour « ${searchQuery} ».` : 'Chargement des joueurs...';
        resultsBox.appendChild(emp);
        return;
      }
      pool.slice(0, 24).forEach((p) => {
        const row = document.createElement('div');
        row.className = 'arc-friend-card-v2';
        const left = document.createElement('div');
        left.className = 'arc-friend-card-left';
        if (window.ArcadaAuth && window.ArcadaAuth.createAvatarEl) {
          left.appendChild(window.ArcadaAuth.createAvatarEl(p, 'arc-avatar-md'));
        }
        const info = document.createElement('div');
        info.className = 'arc-friend-card-info';
        const nmRow = document.createElement('div');
        nmRow.className = 'arc-friend-name-row';
        if (window.ArcadaAuth && window.ArcadaAuth.createFlagEl) nmRow.appendChild(window.ArcadaAuth.createFlagEl(p.country_code, 'sm'));
        const nm = document.createElement('span');
        nm.className = 'arc-friend-name-v2';
        nm.textContent = p.username;
        if (window.ArcadaAuth && window.ArcadaAuth.applyUsernameStyle) window.ArcadaAuth.applyUsernameStyle(nm, p);
        nmRow.appendChild(nm);
        info.appendChild(nmRow);
        left.appendChild(info);
        row.append(left, createFriendActionButton(p, { autoRefresh: false }));
        resultsBox.appendChild(row);
      });
    }

    inp.addEventListener('input', () => {
      searchQuery = inp.value;
      drawSearchResults();
    });
    searchWrap.append(inp, resultsBox);
    modalBodyEl.appendChild(searchWrap);
    drawSearchResults();
    requestAnimationFrame(() => inp.focus());
  }

  function openFriendsModal(initialTab = null) {
    if (initialTab && ['friends', 'requests', 'search'].includes(initialTab)) {
      activeTab = initialTab;
    }
    ensureModal();
    modalEl.classList.remove('hidden');
    renderModalBody();
    refresh();
  }

  function closeFriendsModal() {
    if (modalEl) modalEl.classList.add('hidden');
  }

  function onChange(cb) {
    if (typeof cb !== 'function') return () => {};
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  function boot() {
    if (!window.ArcadaAuth) return;
    window.ArcadaAuth.ready().then(() => {
      refresh();
      window.ArcadaAuth.onChange(() => refresh());
      window.ArcadaAuth.onOnlineCount(() => notify());
      if (window.ArcadaAuth.onFriendsRealtime) {
        window.ArcadaAuth.onFriendsRealtime(() => refresh());
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  function refreshBadge() {
    syncNavFriendsBadges(getSnapshot());
  }

  window.ArcadaFriends = Object.freeze({
    refresh,
    refreshBadge,
    getSnapshot,
    getRelation,
    getStatusMeta,
    sendRequest,
    respond,
    createFriendActionButton,
    open: openFriendsModal,
    close: closeFriendsModal,
    openFriendsModal,
    closeFriendsModal,
    onChange,
    isLoaded: () => loadedOnce
  });
})();
