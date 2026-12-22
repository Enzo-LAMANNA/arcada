// Arcada — Widget Tchat Mondial + Messages Privés (MP) + Autocomplétion @pseudo & Notifications temps réel
// 100 % Pixel Art (zéro bordure arrondie), majuscules & minuscules autorisées, disponible partout & masqué en plein écran
(function () {
  if (window.ArcadaChat) return;
  try {
    if (new URLSearchParams(window.location.search).has('duo')) return;
  } catch (_) {}

  const isGamePage = window.location.pathname.replace(/\\/g, '/').includes('/games/');

  let mounted = false;
  let isOpen = false;
  let activeTab = 'global'; // 'global' | 'dm'
  let activePartner = null; // { id, username, avatar_url, country_code }
  let globalMessages = [];
  let dmConversations = [];
  let dmMessages = [];
  let isLoadingDm = false;
  let blockedSet = new Set();
  let allPlayers = [];
  let mentionMatches = [];
  let mentionSelIdx = 0;
  let unread = { total_unread: 0, unread_dms: 0, unread_mentions: 0 };
  let schemaMissing = false;

  let fabBtn, fabBadge, drawerEl, headTitleEl, onlineMiniVal, tabGlobalBtn, tabDmBtn, tabGlobalPill, tabDmPill;
  let bodyEl, composerEl, formEl, inputEl, sendBtn, errEl, charCountEl, suggestEl;

  function makeIcon(name, size = 14, fallback = '') {
    if (window.ArcadaIcons && window.ArcadaIcons.has(name)) {
      return window.ArcadaIcons.create(name, size);
    }
    const sp = document.createElement('span');
    sp.setAttribute('aria-hidden', 'true');
    sp.textContent = fallback;
    return sp;
  }

  function formatHour(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  function getDayKey(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDayLabel(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const todayKey = getDayKey(now.toISOString());
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yestKey = getDayKey(yest.toISOString());
    const k = getDayKey(iso);
    if (k === todayKey) return "AUJOURD'HUI";
    if (k === yestKey) return 'HIER';
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase();
  }

  function createDaySeparator(iso) {
    const sep = document.createElement('div');
    sep.className = 'arc-chat-day-sep';
    const lbl = document.createElement('span');
    lbl.textContent = formatDayLabel(iso);
    sep.appendChild(lbl);
    return sep;
  }

  function showError(msg) {
    if (!errEl) return;
    if (!msg) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
      return;
    }
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }

  // Rendu 100 % sûr (zéro innerHTML) avec support commande "/arcada <texte>" en multicolore + @mentions
  function renderTextWithMentions(container, text, myUsername, enableMentions = true) {
    container.textContent = '';
    const raw = String(text || '');
    const rainbowMatch = raw.match(/^\/arcada\s+([\s\S]+)$/i);
    const isRainbow = Boolean(rainbowMatch);
    const str = isRainbow ? rainbowMatch[1] : raw;

    const target = isRainbow ? document.createElement('span') : container;
    if (isRainbow) {
      target.className = 'arc-chat-rainbow-text';
      container.appendChild(target);
    }

    if (!enableMentions) {
      target.appendChild(document.createTextNode(str));
      return;
    }

    const re = /(^|\s)(@[a-zA-Z0-9_-]{3,20})/g;
    let lastIdx = 0;
    let match;
    const myLow = String(myUsername || '').toLowerCase();

    while ((match = re.exec(str)) !== null) {
      const prefix = match[1];
      const mention = match[2];
      const start = match.index + prefix.length;
      if (start > lastIdx) {
        target.appendChild(document.createTextNode(str.slice(lastIdx, start)));
      }
      const chip = document.createElement('span');
      const uname = mention.slice(1);
      const isMe = Boolean(myLow && uname.toLowerCase() === myLow);
      chip.className = 'arc-chat-mention-chip' + (isMe ? ' is-me' : '');
      chip.textContent = mention;
      chip.setAttribute('data-tooltip', `Cliquer pour mentionner ${mention}`);
      chip.addEventListener('click', () => insertMention(uname));
      target.appendChild(chip);
      lastIdx = start + mention.length;
    }
    if (lastIdx < str.length) {
      target.appendChild(document.createTextNode(str.slice(lastIdx)));
    }
  }

  function insertMention(username) {
    if (!username) return;
    activeTab = 'global';
    activePartner = null;
    openDrawer();
    renderDrawerContent();
    if (!inputEl) return;
    const cur = inputEl.value;
    const prefix = cur && !/\s$/.test(cur) ? ' ' : '';
    inputEl.value = `${cur}${prefix}@${username} `.slice(0, 300);
    updateCharCount();
    inputEl.focus();
  }

  function updateCharCount() {
    if (!charCountEl || !inputEl) return;
    charCountEl.textContent = `${inputEl.value.length}/300`;
  }

  function updateBadgesUI() {
    if (!mounted) return;
    const tot = Number(unread.total_unread || 0);
    const dms = Number(unread.unread_dms || 0);
    const ments = Number(unread.unread_mentions || 0);

    fabBtn.classList.toggle('has-unread', tot > 0);
    fabBadge.classList.toggle('is-visible', tot > 0);
    fabBadge.textContent = tot > 99 ? '99+' : String(tot);

    tabGlobalPill.classList.toggle('is-visible', ments > 0);
    tabGlobalPill.textContent = ments > 9 ? '9+' : String(ments);

    tabDmPill.classList.toggle('is-visible', dms > 0);
    tabDmPill.textContent = dms > 9 ? '9+' : String(dms);
  }

  function hideMentionSuggest() {
    mentionMatches = [];
    mentionSelIdx = 0;
    if (suggestEl) {
      suggestEl.classList.add('hidden');
      suggestEl.textContent = '';
    }
  }

  function updateMentionSuggest() {
    if (!inputEl || !suggestEl || activeTab !== 'global') {
      hideMentionSuggest();
      return;
    }
    const pos = inputEl.selectionStart || inputEl.value.length;
    const before = inputEl.value.slice(0, pos);
    const m = before.match(/(?:^|\s)@([a-zA-Z0-9_-]{0,20})$/);
    if (!m) {
      hideMentionSuggest();
      return;
    }
    const q = m[1].toLowerCase();
    const snap = window.ArcadaAuth.getState();
    const myId = snap.user ? snap.user.id : null;
    mentionMatches = allPlayers
      .filter((p) => p.id !== myId && p.username.toLowerCase().includes(q))
      .slice(0, 6);

    if (!mentionMatches.length) {
      hideMentionSuggest();
      return;
    }

    mentionSelIdx = Math.min(mentionSelIdx, mentionMatches.length - 1);
    suggestEl.textContent = '';
    mentionMatches.forEach((p, idx) => {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'arc-mention-opt' + (idx === mentionSelIdx ? ' is-selected' : '');
      opt.appendChild(window.ArcadaAuth.createPresenceDot(p.id));
      opt.appendChild(window.ArcadaAuth.createFlagEl(p.country_code, 'sm'));
      const nm = document.createElement('span');
      nm.textContent = `@${p.username}`;
      opt.appendChild(nm);
      const spb = window.ArcadaAuth.createSpecialBadge && window.ArcadaAuth.createSpecialBadge(p.username, { compact: true });
      if (spb) opt.appendChild(spb);
      opt.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        applyMentionPick(p.username);
      });
      suggestEl.appendChild(opt);
    });
    suggestEl.classList.remove('hidden');
  }

  function applyMentionPick(username) {
    if (!inputEl) return;
    const pos = inputEl.selectionStart || inputEl.value.length;
    const before = inputEl.value.slice(0, pos);
    const after = inputEl.value.slice(pos);
    const replaced = before.replace(/(^|\s)@[a-zA-Z0-9_-]{0,20}$/, `$1@${username} `);
    inputEl.value = (replaced + after).slice(0, 300);
    inputEl.selectionStart = inputEl.selectionEnd = replaced.length;
    updateCharCount();
    hideMentionSuggest();
    inputEl.focus();
  }

  function renderGlobalTab() {
    const snap = window.ArcadaAuth.getState();
    const myId = snap.user ? snap.user.id : null;
    const myName = snap.profile ? snap.profile.username : '';
    const isAdminMe = window.ArcadaAuth.isCurrentUserAdmin();

    bodyEl.textContent = '';
    const feed = document.createElement('div');
    feed.className = 'arc-chat-messages';

    if (schemaMissing) {
      const emp = document.createElement('div');
      emp.className = 'arc-chat-empty';
      emp.textContent = 'Tchat en attente d\'activation SQL : exécute supabase/chat_and_notifications.sql dans Supabase SQL Editor pour lancer le tchat en direct !';
      feed.appendChild(emp);
      bodyEl.appendChild(feed);
      composerEl.style.display = 'none';
      return;
    }

    if (!globalMessages.length) {
      const emp = document.createElement('div');
      emp.className = 'arc-chat-empty';
      emp.textContent = 'Aucun message pour l\'instant. Sois le premier à dire bonjour dans le tchat mondial ! Utilise @pseudo pour parler à un joueur.';
      feed.appendChild(emp);
    } else {
      let lastDayKey = '';
      globalMessages.forEach((m) => {
        const dk = getDayKey(m.created_at);
        if (dk && dk !== lastDayKey) {
          feed.appendChild(createDaySeparator(m.created_at));
          lastDayKey = dk;
        }
        const isMine = Boolean(myId && m.sender_id === myId);
        const mentionedMe = Boolean(myId && Array.isArray(m.mentioned_user_ids) && m.mentioned_user_ids.includes(myId));

        const row = document.createElement('div');
        row.className = 'arc-chat-msg' + (mentionedMe ? ' is-mention-me' : (isMine ? ' is-mine' : ''));

        row.appendChild(window.ArcadaAuth.createAvatarEl({ id: m.sender_id, username: m.username, avatar_url: m.avatar_url }));

        const col = document.createElement('div');
        col.className = 'arc-chat-msg-col';

        const meta = document.createElement('div');
        meta.className = 'arc-chat-msg-meta';
        meta.appendChild(window.ArcadaAuth.createPresenceDot(m.sender_id));
        meta.appendChild(window.ArcadaAuth.createFlagEl(m.country_code, 'sm'));

        const uBtn = document.createElement('button');
        uBtn.type = 'button';
        uBtn.className = 'arc-chat-user-btn';
        uBtn.textContent = m.username;
        uBtn.setAttribute('data-tooltip', `Mentionner @${m.username}`);
        if (window.ArcadaAuth && window.ArcadaAuth.applyUsernameStyle) {
          window.ArcadaAuth.applyUsernameStyle(uBtn, { id: m.sender_id, username: m.username });
        }
        uBtn.addEventListener('click', () => insertMention(m.username));
        meta.appendChild(uBtn);

        const adm = window.ArcadaAuth.createAdminBadge(m.username);
        if (adm) meta.appendChild(adm);
        const spb = window.ArcadaAuth.createSpecialBadge && window.ArcadaAuth.createSpecialBadge(m.username, { compact: true });
        if (spb) meta.appendChild(spb);
        const cTag = window.ArcadaAuth.createPlayerCustomTag && window.ArcadaAuth.createPlayerCustomTag({ id: m.sender_id, username: m.username }, { compact: true });
        if (cTag) meta.appendChild(cTag);

        const tm = document.createElement('span');
        tm.className = 'arc-chat-msg-time';
        tm.textContent = formatHour(m.created_at);
        meta.appendChild(tm);

        const txt = document.createElement('div');
        txt.className = 'arc-chat-msg-text';
        renderTextWithMentions(txt, m.body, myName);

        const acts = document.createElement('div');
        acts.className = 'arc-chat-msg-actions';

        if (!isMine && myId) {
          const btnAt = document.createElement('button');
          btnAt.type = 'button';
          btnAt.className = 'arc-chat-mini-act';
          btnAt.append(makeIcon('chat-at', 11, '@'), document.createTextNode(' RÉPONDRE'));
          btnAt.addEventListener('click', () => insertMention(m.username));

          const btnMp = document.createElement('button');
          btnMp.type = 'button';
          btnMp.className = 'arc-chat-mini-act';
          btnMp.append(makeIcon('chat-envelope', 11, 'MP'), document.createTextNode(' MP'));
          btnMp.addEventListener('click', () => openDm({
            id: m.sender_id,
            username: m.username,
            avatar_url: m.avatar_url,
            country_code: m.country_code
          }));
          acts.append(btnAt, btnMp);
        }

        if (isMine || isAdminMe) {
          const btnDel = document.createElement('button');
          btnDel.type = 'button';
          btnDel.className = 'arc-chat-mini-act danger';
          btnDel.append(makeIcon('chat-trash', 11, 'X'), document.createTextNode(' SUPPR.'));
          btnDel.addEventListener('click', async () => {
            const ok = await window.ArcadaAuth.deleteChatMessage(m.id);
            if (ok) {
              globalMessages = globalMessages.filter((x) => x.id !== m.id);
              renderGlobalTab();
            }
          });
          acts.appendChild(btnDel);
        }

        col.append(meta, txt);
        if (acts.childNodes.length) col.appendChild(acts);
        row.appendChild(col);
        feed.appendChild(row);
      });
    }

    bodyEl.appendChild(feed);
    requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });

    if (snap.user) {
      composerEl.style.display = '';
      inputEl.placeholder = 'Message mondial... (@pseudo)';
    } else {
      composerEl.style.display = 'none';
      const guestBar = document.createElement('div');
      guestBar.className = 'arc-chat-composer';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'arc-btn arc-btn-primary';
      b.style.width = '100%';
      b.textContent = 'SE CONNECTER POUR DISCUTER';
      b.addEventListener('click', () => window.ArcadaAuth.openAuthModal('login'));
      guestBar.appendChild(b);
      bodyEl.appendChild(guestBar);
    }
  }

  function renderDmListTab() {
    const snap = window.ArcadaAuth.getState();
    bodyEl.textContent = '';
    composerEl.style.display = 'none';

    if (!snap.user) {
      const emp = document.createElement('div');
      emp.className = 'arc-chat-empty';
      const p = document.createElement('p');
      p.style.marginBottom = '12px';
      p.textContent = 'Connecte-toi pour envoyer et recevoir des messages privés avec les autres joueurs.';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'arc-btn arc-btn-primary';
      b.textContent = 'SE CONNECTER';
      b.addEventListener('click', () => window.ArcadaAuth.openAuthModal('login'));
      emp.append(p, b);
      bodyEl.appendChild(emp);
      return;
    }

    if (schemaMissing) {
      const emp = document.createElement('div');
      emp.className = 'arc-chat-empty';
      emp.textContent = 'Exécute supabase/chat_and_notifications.sql dans Supabase SQL Editor pour activer les messages privés.';
      bodyEl.appendChild(emp);
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'arc-dm-list-wrap';

    const searchIn = document.createElement('input');
    searchIn.type = 'search';
    searchIn.className = 'arc-dm-search';
    searchIn.placeholder = 'Nouveau MP : tape un pseudo...';

    const listBox = document.createElement('div');
    listBox.style.display = 'flex';
    listBox.style.flexDirection = 'column';
    listBox.style.gap = '7px';

    function drawList() {
      const q = searchIn.value.trim().toLowerCase();
      listBox.textContent = '';

      if (q) {
        const hits = allPlayers
          .filter((p) => p.id !== snap.user.id && p.username.toLowerCase().includes(q))
          .slice(0, 12);
        if (!hits.length) {
          const emp = document.createElement('div');
          emp.className = 'arc-chat-empty';
          emp.textContent = `Aucun joueur trouvé pour « ${searchIn.value.trim()} ».`;
          listBox.appendChild(emp);
          return;
        }
        hits.forEach((p) => {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'arc-dm-conv-item';
          item.appendChild(window.ArcadaAuth.createAvatarEl(p));
          const info = document.createElement('div');
          info.className = 'arc-dm-conv-info';
          const nm = document.createElement('div');
          nm.className = 'arc-dm-conv-name';
          nm.appendChild(window.ArcadaAuth.createPresenceDot(p.id));
          nm.appendChild(window.ArcadaAuth.createFlagEl(p.country_code, 'sm'));
          const sp = document.createElement('span');
          sp.textContent = p.username;
          nm.appendChild(sp);
          const spb = window.ArcadaAuth.createSpecialBadge && window.ArcadaAuth.createSpecialBadge(p.username, { compact: true });
          if (spb) nm.appendChild(spb);
          const sub = document.createElement('div');
          sub.className = 'arc-dm-conv-preview';
          sub.textContent = 'Cliquer pour ouvrir un MP →';
          info.append(nm, sub);
          item.appendChild(info);
          item.addEventListener('click', () => openDm(p));
          listBox.appendChild(item);
        });
        return;
      }

      if (!dmConversations.length) {
        const emp = document.createElement('div');
        emp.className = 'arc-chat-empty';
        emp.textContent = 'Aucune conversation privée pour le moment. Tape un pseudo ci-dessus ou clique sur « MP » dans le tchat mondial !';
        listBox.appendChild(emp);
        return;
      }

      dmConversations.forEach((c) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'arc-dm-conv-item';
        item.appendChild(window.ArcadaAuth.createAvatarEl({ id: c.other_user_id, username: c.username, avatar_url: c.avatar_url }));
        const info = document.createElement('div');
        info.className = 'arc-dm-conv-info';

        const nm = document.createElement('div');
        nm.className = 'arc-dm-conv-name';
        nm.appendChild(window.ArcadaAuth.createPresenceDot(c.other_user_id));
        nm.appendChild(window.ArcadaAuth.createFlagEl(c.country_code, 'sm'));
        const sp = document.createElement('span');
        sp.textContent = c.username;
        if (window.ArcadaAuth && window.ArcadaAuth.applyUsernameStyle) {
          window.ArcadaAuth.applyUsernameStyle(sp, { id: c.other_user_id, username: c.username });
        }
        nm.appendChild(sp);
        const spb = window.ArcadaAuth.createSpecialBadge && window.ArcadaAuth.createSpecialBadge(c.username, { compact: true });
        if (spb) nm.appendChild(spb);
        if (c.unread_count > 0) {
          const pill = document.createElement('span');
          pill.className = 'arc-chat-tab-pill is-visible';
          pill.textContent = String(c.unread_count);
          nm.appendChild(pill);
        }

        const prev = document.createElement('div');
        prev.className = 'arc-dm-conv-preview';
        prev.textContent = (c.last_sender_id === snap.user.id ? 'Toi : ' : '') + (c.last_body || '');

        info.append(nm, prev);
        item.appendChild(info);
        item.addEventListener('click', () => openDm({
          id: c.other_user_id,
          username: c.username,
          avatar_url: c.avatar_url,
          country_code: c.country_code
        }));
        listBox.appendChild(item);
      });
    }

    searchIn.addEventListener('input', drawList);
    drawList();
    wrap.append(searchIn, listBox);
    bodyEl.appendChild(wrap);
  }

  function renderDmThreadTab() {
    const snap = window.ArcadaAuth.getState();
    const myId = snap.user ? snap.user.id : null;
    bodyEl.textContent = '';

    const head = document.createElement('div');
    head.className = 'arc-dm-thread-head';

    const left = document.createElement('div');
    left.className = 'arc-dm-thread-partner';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'arc-chat-mini-act';
    backBtn.textContent = '← RETOUR';
    backBtn.addEventListener('click', () => {
      activePartner = null;
      refreshDmConversations().then(renderDrawerContent);
    });

    left.appendChild(backBtn);
    left.appendChild(window.ArcadaAuth.createAvatarEl(activePartner));
    left.appendChild(window.ArcadaAuth.createPresenceDot(activePartner.id));
    const pName = document.createElement('span');
    pName.textContent = activePartner.username;
    left.appendChild(pName);
    const spb = window.ArcadaAuth.createSpecialBadge && window.ArcadaAuth.createSpecialBadge(activePartner.username, { compact: true });
    if (spb) left.appendChild(spb);

    const isBlocked = blockedSet.has(activePartner.id);
    const blkBtn = document.createElement('button');
    blkBtn.type = 'button';
    blkBtn.className = 'arc-chat-mini-act danger';
    blkBtn.textContent = isBlocked ? 'DÉBLOQUER' : 'BLOQUER';
    blkBtn.addEventListener('click', async () => {
      try {
        const res = await window.ArcadaAuth.toggleBlockUser(activePartner.id);
        if (res.blocked) blockedSet.add(activePartner.id);
        else blockedSet.delete(activePartner.id);
        renderDmThreadTab();
      } catch (e) {
        showError(e.message);
      }
    });

    head.append(left, blkBtn);
    bodyEl.appendChild(head);

    const feed = document.createElement('div');
    feed.className = 'arc-chat-messages';

    if (isLoadingDm && !dmMessages.length) {
      const emp = document.createElement('div');
      emp.className = 'arc-chat-empty';
      emp.textContent = 'Chargement des messages privés...';
      feed.appendChild(emp);
    } else if (!dmMessages.length) {
      const emp = document.createElement('div');
      emp.className = 'arc-chat-empty';
      emp.textContent = `Démarre ta conversation privée avec ${activePartner.username} !`;
      feed.appendChild(emp);
    } else {
      let lastDayKey = '';
      dmMessages.forEach((m) => {
        const dk = getDayKey(m.created_at);
        if (dk && dk !== lastDayKey) {
          feed.appendChild(createDaySeparator(m.created_at));
          lastDayKey = dk;
        }
        const mine = m.sender_id === myId;
        const row = document.createElement('div');
        row.className = 'arc-dm-bubble-row ' + (mine ? 'mine' : 'theirs');

        const bub = document.createElement('div');
        bub.className = 'arc-dm-bubble';
        renderTextWithMentions(bub, m.body, '', false);

        const metaRow = document.createElement('span');
        metaRow.className = 'arc-dm-time';
        metaRow.appendChild(document.createTextNode(formatHour(m.created_at)));

        // Accusé de lecture façon WhatsApp uniquement sur nos propres messages privés
        if (mine) {
          const seen = Boolean(m.is_read);
          const receipt = document.createElement('span');
          receipt.className = 'arc-dm-receipt' + (seen ? ' is-seen' : '');
          receipt.setAttribute('data-tooltip', seen ? 'Vu par ' + activePartner.username : 'Envoyé');
          receipt.appendChild(makeIcon(seen ? 'chat-checks' : 'chat-check', 13, seen ? 'VU' : 'OK'));
          metaRow.appendChild(receipt);
        }

        row.append(bub, metaRow);
        feed.appendChild(row);
      });
    }

    bodyEl.appendChild(feed);
    requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });

    composerEl.style.display = '';
    inputEl.placeholder = isBlocked
      ? 'Joueur bloqué (débloque pour écrire)'
      : `Message privé à ${activePartner.username}...`;
    inputEl.disabled = isBlocked;
    sendBtn.disabled = isBlocked;
  }

  function renderDrawerContent() {
    if (!mounted) return;
    const isGlobal = activeTab === 'global';
    tabGlobalBtn.classList.toggle('active', isGlobal);
    tabDmBtn.classList.toggle('active', !isGlobal);
    drawerEl.classList.toggle('mode-global', isGlobal);
    drawerEl.classList.toggle('mode-dm', !isGlobal);
    if (headTitleEl) {
      headTitleEl.textContent = '';
      if (isGlobal) {
        headTitleEl.append(makeIcon('chat-globe', 15, ''), document.createTextNode('TCHAT PUBLIC (MONDIAL)'));
      } else {
        headTitleEl.append(makeIcon('chat-envelope', 15, ''), document.createTextNode(activePartner ? `PRIVÉ • ${activePartner.username.toUpperCase()}` : 'MESSAGES PRIVÉS (MP)'));
      }
    }
    showError('');
    hideMentionSuggest();
    if (inputEl) inputEl.disabled = false;
    if (sendBtn) sendBtn.disabled = false;

    if (isGlobal) {
      renderGlobalTab();
    } else if (activePartner) {
      renderDmThreadTab();
    } else {
      renderDmListTab();
    }
  }

  async function refreshGlobal() {
    const res = await window.ArcadaAuth.getGlobalChat(60);
    schemaMissing = Boolean(res.missingSchema);
    globalMessages = res.rows || [];
    if (globalMessages.length && window.ArcadaAuth && typeof window.ArcadaAuth.getProfilesAvatarConfigs === 'function') {
      const senderIds = [...new Set(globalMessages.map((m) => m && m.sender_id).filter(Boolean))];
      if (senderIds.length) await window.ArcadaAuth.getProfilesAvatarConfigs(senderIds).catch(() => {});
    }
    if (isOpen && activeTab === 'global') {
      renderGlobalTab();
      const snap = window.ArcadaAuth.getState();
      if (snap.user && unread.unread_mentions > 0) {
        window.ArcadaAuth.markNotificationsRead({ kind: 'mention' });
      }
    }
  }

  async function refreshDmConversations() {
    dmConversations = await window.ArcadaAuth.getDmConversations();
    if (dmConversations.length && window.ArcadaAuth && typeof window.ArcadaAuth.getProfilesAvatarConfigs === 'function') {
      const otherIds = [...new Set(dmConversations.map((c) => c && c.other_user_id).filter(Boolean))];
      if (otherIds.length) await window.ArcadaAuth.getProfilesAvatarConfigs(otherIds).catch(() => {});
    }
    if (isOpen && activeTab === 'dm' && !activePartner) {
      renderDmListTab();
    }
  }

  async function refreshDmThread() {
    if (!activePartner) return;
    const targetId = activePartner.id;
    isLoadingDm = true;
    if (isOpen && activeTab === 'dm' && activePartner && activePartner.id === targetId && !dmMessages.length) {
      renderDmThreadTab();
    }
    const rows = await window.ArcadaAuth.getDmMessages(targetId, 80);
    isLoadingDm = false;
    if (!activePartner || activePartner.id !== targetId) return;
    dmMessages = rows;
    if (isOpen && activeTab === 'dm') {
      renderDmThreadTab();
    }
    refreshDmConversations();
  }

  async function openDrawer() {
    if (!mounted) mountUI();
    isOpen = true;
    drawerEl.classList.remove('hidden');
    allPlayers = await window.ArcadaAuth.getAllPlayersBasic();
    const snap = window.ArcadaAuth.getState();
    if (snap.user) {
      const blks = await window.ArcadaAuth.getBlockedUsers();
      blockedSet = new Set(blks);
    }
    if (activeTab === 'global') {
      await refreshGlobal();
    } else if (activePartner) {
      await refreshDmThread();
    } else {
      await refreshDmConversations();
    }
    renderDrawerContent();
  }

  function closeDrawer() {
    isOpen = false;
    hideMentionSuggest();
    if (drawerEl) drawerEl.classList.add('hidden');
  }

  async function openGlobal() {
    activeTab = 'global';
    activePartner = null;
    await openDrawer();
  }

  async function openDm(userObj) {
    if (!userObj || !userObj.id) return;
    const snap = await window.ArcadaAuth.ready();
    if (!snap.user) {
      window.ArcadaAuth.openAuthModal('login');
      return;
    }
    if (userObj.id === snap.user.id) return;
    activeTab = 'dm';
    dmMessages = [];
    isLoadingDm = true;
    activePartner = {
      id: userObj.id,
      username: userObj.username || 'Joueur',
      avatar_url: userObj.avatar_url || null,
      country_code: userObj.country_code || 'FR'
    };
    await openDrawer();
  }

  function mountUI() {
    if (mounted || !document.body) return;
    mounted = true;

    fabBtn = document.createElement('button');
    fabBtn.type = 'button';
    fabBtn.className = 'arc-chat-fab' + (isGamePage ? ' is-game-compact' : '');
    fabBtn.setAttribute('aria-label', 'Ouvrir le tchat Arcada');
    fabBtn.setAttribute('data-tooltip', 'Ouvrir le Tchat Arcada');
    fabBtn.append(makeIcon('chat-bubble', 16, 'CHAT'));
    const fabLbl = document.createElement('span');
    fabLbl.textContent = 'TCHAT';
    fabBtn.appendChild(fabLbl);
    fabBadge = document.createElement('span');
    fabBadge.className = 'arc-chat-fab-badge';
    fabBtn.appendChild(fabBadge);
    fabBtn.addEventListener('click', () => {
      if (isOpen) closeDrawer();
      else openDrawer();
    });

    drawerEl = document.createElement('aside');
    drawerEl.className = 'arc-chat-drawer hidden';
    drawerEl.setAttribute('aria-label', 'Tchat mondial et privé Arcada');

    const head = document.createElement('div');
    head.className = 'arc-chat-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'arc-chat-head-title';
    headTitleEl = document.createElement('span');
    headTitleEl.style.display = 'inline-flex';
    headTitleEl.style.alignItems = 'center';
    headTitleEl.style.gap = '6px';
    headTitleEl.append(makeIcon('chat-globe', 15, ''), document.createTextNode('TCHAT PUBLIC (MONDIAL)'));
    const onPill = document.createElement('span');
    onPill.className = 'arc-chat-online-mini';
    const onDot = document.createElement('span');
    onDot.className = 'arc-online-dot';
    onlineMiniVal = document.createElement('span');
    onlineMiniVal.textContent = '1';
    onPill.append(onDot, onlineMiniVal);
    titleWrap.append(headTitleEl, onPill);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'arc-chat-close';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', closeDrawer);
    head.append(titleWrap, closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'arc-chat-tabs';

    tabGlobalBtn = document.createElement('button');
    tabGlobalBtn.type = 'button';
    tabGlobalBtn.className = 'arc-chat-tab active';
    tabGlobalBtn.append(makeIcon('chat-globe', 14, ''), document.createTextNode('MONDIAL'));
    tabGlobalPill = document.createElement('span');
    tabGlobalPill.className = 'arc-chat-tab-pill';
    tabGlobalBtn.appendChild(tabGlobalPill);
    tabGlobalBtn.addEventListener('click', () => {
      activeTab = 'global';
      activePartner = null;
      refreshGlobal().then(renderDrawerContent);
    });

    tabDmBtn = document.createElement('button');
    tabDmBtn.type = 'button';
    tabDmBtn.className = 'arc-chat-tab';
    tabDmBtn.append(makeIcon('chat-envelope', 14, ''), document.createTextNode('PRIVÉ'));
    tabDmPill = document.createElement('span');
    tabDmPill.className = 'arc-chat-tab-pill';
    tabDmBtn.appendChild(tabDmPill);
    tabDmBtn.addEventListener('click', () => {
      activeTab = 'dm';
      activePartner = null;
      refreshDmConversations().then(renderDrawerContent);
    });

    tabs.append(tabGlobalBtn, tabDmBtn);

    bodyEl = document.createElement('div');
    bodyEl.className = 'arc-chat-body';

    composerEl = document.createElement('div');
    composerEl.className = 'arc-chat-composer';

    suggestEl = document.createElement('div');
    suggestEl.className = 'arc-mention-suggest hidden';

    errEl = document.createElement('div');
    errEl.className = 'arc-chat-error hidden';

    formEl = document.createElement('form');
    formEl.className = 'arc-chat-form';

    inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'arc-chat-input';
    inputEl.maxLength = 300;
    inputEl.autocomplete = 'off';
    inputEl.placeholder = 'Message mondial... (@pseudo)';

    sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'arc-chat-send';
    sendBtn.append(makeIcon('chat-send', 14, 'OK'));
    sendBtn.setAttribute('data-tooltip', 'Envoyer le message');
    sendBtn.setAttribute('aria-label', 'Envoyer');

    formEl.append(inputEl, sendBtn);

    const hintRow = document.createElement('div');
    hintRow.className = 'arc-chat-hint-row';
    const hintLeft = document.createElement('span');
    hintLeft.textContent = '@pseudo pour notifier • /arcada texte en arc-en-ciel';
    charCountEl = document.createElement('span');
    charCountEl.textContent = '0/300';
    hintRow.append(hintLeft, charCountEl);

    composerEl.append(suggestEl, errEl, formEl, hintRow);
    drawerEl.append(head, tabs, bodyEl, composerEl);
    document.body.append(fabBtn, drawerEl);

    inputEl.addEventListener('input', () => {
      updateCharCount();
      updateMentionSuggest();
    });

    inputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (!mentionMatches.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        mentionSelIdx = (mentionSelIdx + 1) % mentionMatches.length;
        updateMentionSuggest();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        mentionSelIdx = (mentionSelIdx - 1 + mentionMatches.length) % mentionMatches.length;
        updateMentionSuggest();
      } else if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applyMentionPick(mentionMatches[mentionSelIdx].username);
      } else if (e.key === 'Escape') {
        hideMentionSuggest();
      }
    });

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mentionMatches.length) return;
      const body = inputEl.value.trim();
      if (!body) return;
      showError('');
      sendBtn.disabled = true;
      try {
        if (activeTab === 'global') {
          await window.ArcadaAuth.sendChatMessage('global', body, null);
          inputEl.value = '';
          updateCharCount();
          await refreshGlobal();
        } else if (activePartner) {
          await window.ArcadaAuth.sendChatMessage('dm', body, activePartner.id);
          inputEl.value = '';
          updateCharCount();
          await refreshDmThread();
        }
      } catch (err) {
        showError(err.message || 'Erreur lors de l\'envoi.');
      } finally {
        sendBtn.disabled = false;
        inputEl.focus();
      }
    });

    window.ArcadaAuth.onOnlineCount((cnt) => {
      if (onlineMiniVal && cnt !== null) onlineMiniVal.textContent = String(cnt);
    });

    window.ArcadaAuth.onUnreadChange((snap) => {
      unread = snap || { total_unread: 0, unread_dms: 0, unread_mentions: 0 };
      updateBadgesUI();
    });

    window.ArcadaAuth.onRealtimeChatEvent((ev) => {
      if (!ev || ev.type !== 'chat_message') return;
      const row = (ev.payload && (ev.payload.new || ev.payload.old)) || {};
      if (row.channel === 'global') {
        if (isOpen && activeTab === 'global') refreshGlobal();
      } else if (row.channel === 'dm') {
        if (isOpen && activeTab === 'dm') {
          if (activePartner && (row.sender_id === activePartner.id || row.recipient_id === activePartner.id)) {
            refreshDmThread();
          } else {
            refreshDmConversations();
          }
        }
      }
    });

    window.ArcadaAuth.onChange(() => {
      if (isOpen) renderDrawerContent();
      updateBadgesUI();
    });

    updateBadgesUI();

    // Masquage automatique dès passage en plein écran (jeu ou navigateur)
    function syncFullscreenVisibility() {
      const isFs = Boolean(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.body.classList.contains('arc-fullscreen') ||
        document.body.classList.contains('is-fullscreen')
      );
      if (isFs && isOpen) closeDrawer();
      if (fabBtn) fabBtn.classList.toggle('arc-fs-hidden', isFs);
      if (drawerEl) drawerEl.classList.toggle('arc-fs-hidden', isFs);
    }
    document.addEventListener('fullscreenchange', syncFullscreenVisibility);
    document.addEventListener('webkitfullscreenchange', syncFullscreenVisibility);
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncFullscreenVisibility).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    syncFullscreenVisibility();
  }

  function boot() {
    if (!window.ArcadaAuth) return;
    mountUI();
    // Si on arrive via un lien ?chat=dm&uid=... ou ?chat=global
    const p = new URLSearchParams(window.location.search);
    const chatParam = p.get('chat');
    if (chatParam === 'global') {
      openGlobal();
    } else if (chatParam === 'dm' && p.get('uid')) {
      const uid = p.get('uid');
      window.ArcadaAuth.getAllPlayersBasic().then((list) => {
        const match = list.find((u) => u.id === uid);
        if (match) openDm(match);
      });
    }
  }

  window.ArcadaChat = Object.freeze({
    openGlobal,
    openDm,
    openDrawer,
    closeDrawer,
    mention: insertMention
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
