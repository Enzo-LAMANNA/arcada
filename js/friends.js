// Arcada — Système d'Amis (demandes, acceptation, refus, statut en ligne / jeu en cours)
// Rendu 100 % Pixel Art 16-bit, zéro émoji, échappement XSS strict (DOM API uniquement)
(function () {
  if (window.ArcadaFriends) return;

  let friendsList = []; // { friendship_id, friend_id, username, avatar_url, country_code, status, direction }
  let schemaMissing = false;
  let loadedOnce = false;
  let modalEl = null;
  let modalBodyEl = null;
  let modalCountEl = null;
  const listeners = new Set();

  function notify() {
    const snap = getSnapshot();
    listeners.forEach((cb) => {
      try { cb(snap); } catch (_) {}
    });
    if (modalEl && !modalEl.classList.contains('hidden')) {
      renderModalBody();
    }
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
          if (!window.confirm(`Retirer ${targetUser.username || 'ce joueur'} de tes amis ?`)) return;
          rem.disabled = true;
          try { await respond(rel.friendship_id, 'remove'); } catch (e) { alert(e.message); }
        });
        wrap.append(badge, rem);
      } else if (rel.status === 'incoming') {
        const acc = document.createElement('button');
        acc.type = 'button';
        acc.className = 'arc-btn arc-btn-green arc-friend-btn';
        acc.textContent = 'ACCEPTER AMI';
        acc.addEventListener('click', async () => {
          acc.disabled = true;
          try { await respond(rel.friendship_id, 'accept'); } catch (e) { alert(e.message); }
        });
        const dec = document.createElement('button');
        dec.type = 'button';
        dec.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
        dec.textContent = 'REFUSER';
        dec.addEventListener('click', async () => {
          dec.disabled = true;
          try { await respond(rel.friendship_id, 'decline'); } catch (e) { alert(e.message); }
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
          try { await respond(rel.friendship_id, 'cancel'); } catch (e) { alert(e.message); }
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
          } catch (e) {
            alert(e.message);
            add.disabled = false;
          }
        });
        wrap.appendChild(add);
      }
    }

    render();
    const unsub = onChange(render);
    // Nettoyage automatique si le noeud est détaché plus tard
    const checkDetached = () => {
      if (!wrap.isConnected) unsub();
    };
    if (opts.autoRefresh !== false) {
      setTimeout(checkDetached, 30000);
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
    modalEl.setAttribute('aria-label', 'Liste d\'amis Arcada');

    const card = document.createElement('div');
    card.className = 'arc-modal-card arc-friends-modal';

    const head = document.createElement('div');
    head.className = 'arc-friends-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'arc-friends-title-wrap';
    const title = document.createElement('h2');
    title.className = 'arc-friends-title';
    title.textContent = 'AMIS ARCADA';
    modalCountEl = document.createElement('span');
    modalCountEl.className = 'arc-friends-count';
    titleWrap.append(title, modalCountEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-modal-close';
    closeBtn.textContent = 'X';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.addEventListener('click', closeFriendsModal);

    head.append(titleWrap, closeBtn);

    modalBodyEl = document.createElement('div');
    modalBodyEl.className = 'arc-friends-body';

    card.append(head, modalBodyEl);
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

  function makeFriendRow(item, mode) {
    const row = document.createElement('div');
    row.className = 'arc-friend-row';

    const left = document.createElement('div');
    left.className = 'arc-friend-left';

    if (window.ArcadaAuth && window.ArcadaAuth.createAvatarEl) {
      const av = window.ArcadaAuth.createAvatarEl({
        username: item.username,
        avatar_url: item.avatar_url
      }, 30);
      left.appendChild(av);
    }

    const info = document.createElement('div');
    info.className = 'arc-friend-info';

    const nameRow = document.createElement('div');
    nameRow.className = 'arc-friend-name-row';
    const nameEl = document.createElement('span');
    nameEl.className = 'arc-friend-name';
    nameEl.textContent = item.username || 'Joueur';
    nameRow.appendChild(nameEl);

    if (window.ArcadaAuth) {
      if (window.ArcadaAuth.isAdmin(item.username)) {
        const admB = window.ArcadaAuth.createAdminBadge(item.username, { compact: true });
        if (admB) nameRow.appendChild(admB);
      }
      const sp = window.ArcadaAuth.createSpecialBadge(item.username, { compact: true });
      if (sp) nameRow.appendChild(sp);
    }

    const stMeta = getStatusMeta(item.friend_id);
    const sub = document.createElement('div');
    sub.className = 'arc-friend-status' + (stMeta.online ? ' is-online' : ' is-offline');
    const dot = document.createElement('span');
    dot.className = 'arc-friend-dot';
    const txt = document.createElement('span');
    txt.textContent = mode === 'incoming' ? 'VEUT DEVENIR TON AMI' : (mode === 'outgoing' ? 'EN ATTENTE' : stMeta.label);
    sub.append(dot, txt);

    info.append(nameRow, sub);
    left.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'arc-friend-actions';

    if (mode === 'incoming') {
      const acc = document.createElement('button');
      acc.type = 'button';
      acc.className = 'arc-btn arc-btn-green arc-friend-btn-sm';
      acc.textContent = 'ACCEPTER';
      acc.addEventListener('click', async () => {
        acc.disabled = true;
        try { await respond(item.friendship_id, 'accept'); } catch (e) { alert(e.message); }
      });
      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
      dec.textContent = 'REFUSER';
      dec.addEventListener('click', async () => {
        dec.disabled = true;
        try { await respond(item.friendship_id, 'decline'); } catch (e) { alert(e.message); }
      });
      actions.append(acc, dec);
    } else if (mode === 'accepted') {
      if (window.ArcadaChat && (typeof window.ArcadaChat.openDm === 'function' || typeof window.ArcadaChat.openDmWith === 'function')) {
        const mp = document.createElement('button');
        mp.type = 'button';
        mp.className = 'arc-btn arc-btn-cyan arc-friend-btn-sm';
        mp.textContent = 'MP';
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
      rem.addEventListener('click', async () => {
        if (!window.confirm(`Retirer ${item.username} de tes amis ?`)) return;
        rem.disabled = true;
        try { await respond(item.friendship_id, 'remove'); } catch (e) { alert(e.message); }
      });
      actions.appendChild(rem);
    } else {
      const can = document.createElement('button');
      can.type = 'button';
      can.className = 'arc-btn arc-btn-ghost arc-friend-btn-sm';
      can.textContent = 'ANNULER';
      can.addEventListener('click', async () => {
        can.disabled = true;
        try { await respond(item.friendship_id, 'cancel'); } catch (e) { alert(e.message); }
      });
      actions.appendChild(can);
    }

    row.append(left, actions);
    return row;
  }

  function renderModalBody() {
    if (!modalBodyEl) return;
    modalBodyEl.textContent = '';

    const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : { user: null };
    if (!st.user) {
      const p = document.createElement('p');
      p.className = 'arc-friends-empty';
      p.textContent = 'Connecte-toi pour gérer tes amis et voir leur jeu en cours.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arc-btn arc-btn-cyan';
      btn.textContent = 'SE CONNECTER';
      btn.addEventListener('click', () => {
        closeFriendsModal();
        if (window.ArcadaAuth) window.ArcadaAuth.openAuthModal('login');
      });
      modalBodyEl.append(p, btn);
      if (modalCountEl) modalCountEl.textContent = '';
      return;
    }

    if (schemaMissing) {
      const p = document.createElement('p');
      p.className = 'arc-friends-empty';
      p.textContent = 'En attente de la migration SQL Vague 2 sur Supabase (table friendships).';
      modalBodyEl.appendChild(p);
      return;
    }

    const snap = getSnapshot();
    const onlineFriends = snap.accepted.filter((f) => window.ArcadaAuth && window.ArcadaAuth.isUserOnline(f.friend_id)).length;
    if (modalCountEl) {
      modalCountEl.textContent = `${onlineFriends}/${snap.accepted.length} EN LIGNE`;
    }

    if (snap.incoming.length > 0) {
      const h = document.createElement('div');
      h.className = 'arc-friends-sec-title';
      h.textContent = `DEMANDES REÇUES (${snap.incoming.length})`;
      modalBodyEl.appendChild(h);
      snap.incoming.forEach((item) => modalBodyEl.appendChild(makeFriendRow(item, 'incoming')));
    }

    const hAcc = document.createElement('div');
    hAcc.className = 'arc-friends-sec-title';
    hAcc.textContent = `MES AMIS (${snap.accepted.length})`;
    modalBodyEl.appendChild(hAcc);

    if (snap.accepted.length === 0) {
      const p = document.createElement('p');
      p.className = 'arc-friends-empty';
      p.textContent = 'Aucun ami pour le moment. Clique sur un joueur dans le village ou les classements pour envoyer une demande !';
      modalBodyEl.appendChild(p);
    } else {
      // Trier : en ligne d'abord
      const sorted = snap.accepted.slice().sort((a, b) => {
        const ao = window.ArcadaAuth && window.ArcadaAuth.isUserOnline(a.friend_id) ? 0 : 1;
        const bo = window.ArcadaAuth && window.ArcadaAuth.isUserOnline(b.friend_id) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return String(a.username || '').localeCompare(String(b.username || ''));
      });
      sorted.forEach((item) => modalBodyEl.appendChild(makeFriendRow(item, 'accepted')));
    }

    if (snap.outgoing.length > 0) {
      const hOut = document.createElement('div');
      hOut.className = 'arc-friends-sec-title';
      hOut.textContent = `DEMANDES ENVOYÉES (${snap.outgoing.length})`;
      modalBodyEl.appendChild(hOut);
      snap.outgoing.forEach((item) => modalBodyEl.appendChild(makeFriendRow(item, 'outgoing')));
    }
  }

  function openFriendsModal() {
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

  window.ArcadaFriends = Object.freeze({
    refresh,
    getSnapshot,
    getRelation,
    getStatusMeta,
    sendRequest,
    respond,
    createFriendActionButton,
    openFriendsModal,
    closeFriendsModal,
    onChange,
    isLoaded: () => loadedOnce
  });
})();
