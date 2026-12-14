// Arcada — Module partage de lissage reseau 60 FPS (NetSmooth)
// Horodatage 100 % local (performance.now), separation stricte reseau/affichage,
// dead-reckoning prudent (< 90 ms), lissage exponentiel independant du framerate,
// et mini compteur diagnostique NET RX / TX sans emoji.
(function () {
  if (window.NetSmooth) return;

  const TELEPORT_THRESHOLD_PX = 280;
  const DEAD_RECKONING_MAX_MS = 90;
  const SMOOTH_LAMBDA = 15;

  const entities = new Map();

  // Compteur diagnostique glissant sur la derniere seconde (paquets Broadcast reels)
  const rxTimestamps = [];
  const txTimestamps = [];
  let hudEl = null;
  let hudVisible = false;
  let lastHudUpdateMs = 0;
  let lastHudText = '';

  function pruneWindow(arr, cutoff) {
    let i = 0;
    while (i < arr.length && arr[i] < cutoff) i++;
    if (i > 0) arr.splice(0, i);
  }

  function ensureHudEl() {
    if (hudEl && document.body && document.body.contains(hudEl)) return hudEl;
    if (!document.body) return null;
    const el = document.createElement('div');
    el.id = 'arcNetDiagHud';
    el.setAttribute('aria-hidden', 'true');
    el.style.position = 'fixed';
    el.style.left = '8px';
    el.style.bottom = '6px';
    el.style.zIndex = '9999';
    el.style.pointerEvents = 'none';
    el.style.userSelect = 'none';
    el.style.fontFamily = 'monospace';
    el.style.fontSize = '10px';
    el.style.lineHeight = '1.2';
    el.style.letterSpacing = '0.02em';
    el.style.color = 'rgba(226, 232, 240, 0.58)';
    el.style.background = 'rgba(7, 10, 24, 0.42)';
    el.style.padding = '2px 5px';
    el.style.borderRadius = '2px';
    el.textContent = 'NET RX: 0/s | TX: 0/s';
    document.body.appendChild(el);
    hudEl = el;
    lastHudText = el.textContent;
    return hudEl;
  }

  function refreshHud(nowMs, force) {
    if (!hudVisible) return;
    const el = ensureHudEl();
    if (!el) return;
    if (!force && nowMs - lastHudUpdateMs < 150) return;
    lastHudUpdateMs = nowMs;
    const cutoff = nowMs - 1000;
    pruneWindow(rxTimestamps, cutoff);
    pruneWindow(txTimestamps, cutoff);
    const txt = `NET RX: ${rxTimestamps.length}/s | TX: ${txTimestamps.length}/s`;
    if (txt !== lastHudText) {
      el.textContent = txt;
      lastHudText = txt;
    }
  }

  function pushState(id, x, y, vx = 0, vy = 0, angle = 0) {
    if (id === undefined || id === null) return null;
    const key = String(id);
    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
    const nvx = Number.isFinite(Number(vx)) ? Number(vx) : 0;
    const nvy = Number.isFinite(Number(vy)) ? Number(vy) : 0;
    const nang = Number.isFinite(Number(angle)) ? Number(angle) : 0;
    const now = performance.now();

    let ent = entities.get(key);
    if (!ent) {
      // Tout premier paquet recu : initialisation directe de drawX/drawY/drawAngle
      ent = {
        targetX: nx,
        targetY: ny,
        targetAngle: nang,
        vx: nvx,
        vy: nvy,
        lastRecvTime: now,
        drawX: nx,
        drawY: ny,
        drawAngle: nang
      };
      entities.set(key, ent);
      return ent;
    }

    // Met a jour UNIQUEMENT les variables reseau (ne touche pas drawX/drawY sauf teleport/respawn > 280 px)
    ent.targetX = nx;
    ent.targetY = ny;
    ent.targetAngle = nang;
    ent.vx = nvx;
    ent.vy = nvy;
    ent.lastRecvTime = now;

    if (Math.hypot(nx - ent.drawX, ny - ent.drawY) > TELEPORT_THRESHOLD_PX) {
      ent.drawX = nx;
      ent.drawY = ny;
      ent.drawAngle = nang;
    }

    return ent;
  }

  function step(dt, customLambda) {
    let sec = Number(dt);
    if (!Number.isFinite(sec) || sec <= 0) sec = 0.016;
    if (sec > 1) sec = sec / 1000;
    const clampedDt = Math.max(0.001, Math.min(0.05, sec));
    const now = performance.now();
    const lambda = (Number.isFinite(Number(customLambda)) && Number(customLambda) > 0)
      ? Number(customLambda)
      : SMOOTH_LAMBDA;
    const alpha = 1 - Math.exp(-lambda * clampedDt);

    entities.forEach((ent) => {
      // Dead-reckoning prudent uniquement si vitesse non nulle ET paquet recent (< 90 ms)
      if ((ent.vx !== 0 || ent.vy !== 0) && (now - ent.lastRecvTime < DEAD_RECKONING_MAX_MS)) {
        ent.targetX += ent.vx * clampedDt;
        ent.targetY += ent.vy * clampedDt;
      }

      // Lissage exponentiel independant du framerate
      ent.drawX += (ent.targetX - ent.drawX) * alpha;
      ent.drawY += (ent.targetY - ent.drawY) * alpha;

      // Interpolation d'angle par l'angle le plus court
      const diff = ent.targetAngle - ent.drawAngle;
      ent.drawAngle += Math.atan2(Math.sin(diff), Math.cos(diff)) * alpha;
    });

    refreshHud(now, false);
  }

  function getState(id) {
    if (id === undefined || id === null) return null;
    return entities.get(String(id)) || null;
  }

  function has(id) {
    if (id === undefined || id === null) return false;
    return entities.has(String(id));
  }

  function remove(id) {
    if (id === undefined || id === null) return;
    entities.delete(String(id));
  }

  function clear() {
    entities.clear();
  }

  function recordRx() {
    const now = performance.now();
    rxTimestamps.push(now);
    if (rxTimestamps.length > 512) pruneWindow(rxTimestamps, now - 1000);
    refreshHud(now, false);
  }

  function recordTx() {
    const now = performance.now();
    txTimestamps.push(now);
    if (txTimestamps.length > 512) pruneWindow(txTimestamps, now - 1000);
    refreshHud(now, false);
  }

  function showNetHud() {
    hudVisible = true;
    const mountNow = () => {
      const el = ensureHudEl();
      if (el) el.style.display = 'block';
      refreshHud(performance.now(), true);
    };
    if (document.body) mountNow();
    else window.addEventListener('DOMContentLoaded', mountNow, { once: true });
  }

  function hideNetHud() {
    hudVisible = false;
    if (hudEl) hudEl.style.display = 'none';
  }

  window.NetSmooth = Object.freeze({
    pushState,
    step,
    getState,
    has,
    remove,
    clear,
    recordRx,
    recordTx,
    showNetHud,
    hideNetHud
  });
})();
