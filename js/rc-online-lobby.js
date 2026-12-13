(() => {
  const auth = window.ArcadaAuth;
  const byId = (id) => document.getElementById(id);
  const controls = byId('rcOnlineControls');
  const login = byId('rcOnlineLogin');
  const roomPanel = byId('rcRoom');
  const entry = byId('rcEntry');
  const message = byId('rcMessage');
  const track = byId('rcTrack');
  const players = byId('rcPlayers');
  const friends = byId('rcFriends');
  const start = byId('rcStart');
  const reopen = byId('rcReopen');
  const raceLink = byId('rcRaceLink');
  const returnedFromRace = new URLSearchParams(location.search).has('retour');
  let returnedRaceStart;
  let userId;
  let busy = false;

  function showRoom(room) {
    roomPanel.hidden = !room;
    entry.hidden = Boolean(room);
    if (!room) return;
    byId('rcRoomCode').textContent = room.code;
    track.value = room.track;
    track.disabled = !room.leader || Boolean(room.start_at);
    start.hidden = !room.leader || Boolean(room.start_at);
    start.disabled = room.players.length < 2;
    reopen.hidden = !room.leader || !room.start_at;
    reopen.disabled = !room.players.every((player) => player.finished)
      && Date.parse(room.server_time) < Date.parse(room.start_at) + 600000;
    raceLink.hidden = !room.start_at || room.players.some((player) => player.self && player.finished);
    players.replaceChildren(...room.players.map((player) => {
      const row = document.createElement('li');
      row.textContent = player.username + (player.leader ? ' · Chef' : '') + (player.finished ? ' · Arrivé' : '');
      return row;
    }));
    if (returnedFromRace && returnedRaceStart === undefined) returnedRaceStart = room.start_at;
    if (!room.start_at) return;
    raceLink.href = 'games/rc-racing/index.html?salon=' + encodeURIComponent(room.code);
    if (room.start_at !== returnedRaceStart && Date.parse(room.start_at) > Date.parse(room.server_time)) {
      location.assign(raceLink.href);
    }
  }

  function showFriends(list) {
    friends.replaceChildren();
    for (const friend of list) {
      const row = document.createElement('li');
      const status = friend.accepted ? 'Ami' : friend.incoming ? 'Demande reçue' : 'Demande envoyée';
      row.append(document.createTextNode(friend.username + ' · ' + status + ' '));
      const addButton = (label, action) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'arc-btn';
        button.textContent = label;
        button.addEventListener('click', () => perform(() => updateFriends(action, friend.username)));
        row.append(button);
      };
      if (!friend.accepted && friend.incoming) addButton('Accepter', 'accept');
      addButton(friend.accepted ? 'Retirer' : 'Annuler', 'remove');
      friends.append(row);
    }
    byId('rcNoFriends').hidden = list.length > 0;
  }

  async function updateRoom(action, code, circuit) {
    const currentUser = userId;
    const room = await auth.rcOnlineLobby(action, code, circuit);
    if (userId === currentUser) showRoom(room);
  }

  async function updateFriends(action, username) {
    const currentUser = userId;
    const list = await auth.rcOnlineFriends(action, username);
    if (userId === currentUser) showFriends(list);
  }

  async function perform(task, silent = false) {
    if (!userId || busy) return;
    busy = true;
    try {
      if (!silent) message.textContent = '';
      await task();
    } catch (error) {
      message.textContent = error.message || 'Connexion au salon indisponible.';
    } finally {
      busy = false;
    }
  }

  function updateUser(state) {
    const id = state.user?.id;
    if (id === userId && id) return;
    userId = id;
    login.hidden = Boolean(id);
    controls.hidden = !id;
    showRoom(null);
    showFriends([]);
    if (id) perform(() => Promise.all([updateRoom('status'), updateFriends('list')]));
  }

  byId('rcCreate').addEventListener('click', () => perform(() => updateRoom('create')));
  byId('rcJoinForm').addEventListener('submit', (event) => {
    event.preventDefault();
    perform(() => updateRoom('join', byId('rcJoinCode').value.trim().toUpperCase()));
  });
  byId('rcFriendForm').addEventListener('submit', (event) => {
    event.preventDefault();
    perform(async () => {
      await updateFriends('add', byId('rcFriendName').value.trim());
      event.target.reset();
    });
  });
  track.addEventListener('change', () => perform(() => updateRoom('map', null, track.value)));
  start.addEventListener('click', () => perform(() => updateRoom('start')));
  reopen.addEventListener('click', () => perform(() => updateRoom('reopen')));
  byId('rcLeave').addEventListener('click', () => perform(() => updateRoom('leave')));
  byId('rcCopyCode').addEventListener('click', () => perform(async () => {
    await navigator.clipboard.writeText(byId('rcRoomCode').textContent);
    message.textContent = 'Code copié.';
  }));
  auth.onChange(updateUser);
  auth.ready().then(updateUser);
  setInterval(() => {
    if (!document.hidden) perform(() => Promise.all([updateRoom('status'), updateFriends('list')]), true);
  }, 2500);
})();
