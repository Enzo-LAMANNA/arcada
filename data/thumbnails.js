// Générateur de jaquettes officielles (320x190) pour chaque jeu Arcada
// Utilise les vraies captures in-game (assets/<id>-card.png) + l'affiche pixel art dédiée de Jetpack Évasion
(function () {
  const CARD_PHOTO_IDS = new Set([
    'rc-racing', 'space-invaders', 'crossy-chicken', 'asteroids', 'piano-tiles',
    'joust', 'missile-command', 'tempest', 'tapper', 'pang',
    'douane-express', 'dig-dug', 'horror-terminal', 'pacman', 'snake',
    'qbert', 'roboulon', 'tetris', 'sudoku', 'hangman', 'chess', 'checkers', '2048',
    'burgertime', 'bubble-bobble', 'snow-bros', 'magma-slam', 'astro-vac',
    'flappy-bird', 'platformer', 'dino-runner', 'dungeon-rpg',
    'pong', 'breakout', 'paperboy', 'turbo-dash'
  ]);

  const IMG_CACHE = (window.__ARCADA_CARD_IMGS = window.__ARCADA_CARD_IMGS || {});

  window.renderGameThumbnail = function (canvas, rawGameId) {
    const W = 320;
    const H = 190;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const gameId = String(rawGameId || '').split(':')[0];
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

    // Fond de base commun (évite tout flash avant le chargement de l'image)
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#070a1c');
    grad.addColorStop(1, '#151238');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 1. Vraie capture in-game pour les 36 jeux capturés
    if (CARD_PHOTO_IDS.has(gameId)) {
      const drawPhoto = (img) => {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, W, H);
      };
      let img = IMG_CACHE[gameId];
      if (!img) {
        img = new Image();
        img.src = `assets/${gameId}-card.png?v=2`;
        IMG_CACHE[gameId] = img;
      }
      if (img.complete && img.naturalWidth > 0) {
        drawPhoto(img);
      } else {
        img.addEventListener('load', () => drawPhoto(img), { once: true });
      }
      return;
    }

    // 2. Affiche pixel art dédiée pour Jetpack Évasion (déjà refaite sur mesure)
    if (gameId === 'jetpack-joyride') {
      const pxDiscT = (cx, cy, rx, ry, col) => {
        ctx.fillStyle = col;
        const rxi = Math.max(1, Math.round(rx)), ryi = Math.max(1, Math.round(ry));
        for (let dy = -ryi; dy <= ryi; dy += 1) {
          const ny = dy / ryi;
          if (ny * ny > 1) continue;
          const hw = Math.round(Math.sqrt(1 - ny * ny) * rxi);
          if (hw > 0) ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
        }
      };
      const drawSprT = (rows, pal, ox, oy, sc) => {
        for (let r = 0; r < rows.length; r++) {
          const line = rows[r];
          for (let c = 0; c < line.length; c++) {
            const col = pal[line[c]];
            if (!col) continue;
            ctx.fillStyle = col;
            ctx.fillRect(Math.round(ox + c * sc), Math.round(oy + r * sc), sc, sc);
          }
        }
      };
      const ditherT = (x, y, w, h, col) => {
        ctx.fillStyle = col;
        for (let dy = 0; dy < h; dy += 2) {
          const sh = ((dy >> 1) & 1) * 2;
          for (let dx = sh; dx < w; dx += 4) ctx.fillRect(x + dx, y + dy, 2, 2);
        }
      };
      const rivetT = (x, y) => { px(x, y, 3, 3, '#141c2b'); px(x, y, 2, 2, '#64748b'); };

      const CY = 24, FY = 160;
      px(0, CY, W, FY - CY, '#2d3b52');
      px(0, CY, W, 46, '#232f42');
      ditherT(0, CY + 42, W, 12, '#2d3b52');
      px(0, FY - 44, W, 44, '#364f54');
      ditherT(0, FY - 52, W, 12, '#364f54');
      px(0, FY - 24, W, 24, 'rgba(74,222,128,0.12)');
      ditherT(0, FY - 42, W, 18, 'rgba(74,222,128,0.12)');

      px(0, CY + 60, W, 2, '#182130'); px(0, CY + 62, W, 1, '#475569');
      px(164, CY, 2, FY - CY, '#182130'); px(166, CY, 1, FY - CY, '#475569');
      rivetT(94, CY + 12); rivetT(154, CY + 12); rivetT(174, CY + 12); rivetT(292, CY + 12);
      rivetT(94, CY + 52); rivetT(154, CY + 52); rivetT(174, CY + 68); rivetT(292, CY + 68);

      px(0, CY, W, 6, '#435166'); px(0, CY + 6, W, 2, '#111827');
      [72, 198].forEach((nx) => {
        for (let r = 0; r < 6; r++) {
          px(nx + r, CY + 6 + r, 32 - r * 2, 1, '#435166');
          px(nx + r, CY + 6 + r, 1, 1, '#111827'); px(nx + 31 - r, CY + 6 + r, 1, 1, '#111827');
        }
      });
      px(0, FY - 6, W, 6, '#475569'); px(0, FY - 7, W, 1, '#111827');
      [110, 218].forEach((nx) => {
        for (let r = 0; r < 6; r++) {
          px(nx + r, FY - 7 - r, 34 - r * 2, 1, '#475569');
          px(nx + r, FY - 7 - r, 1, 1, '#111827'); px(nx + 33 - r, FY - 7 - r, 1, 1, '#111827');
        }
      });
      px(302, CY, 18, FY - CY, '#3f4c61'); px(302, CY, 2, FY - CY, '#111827'); px(304, CY, 2, FY - CY, '#64748b');

      const baseY = FY - 56, highY = FY - 80;
      for (let x = 0; x < W; x += 2) {
        let y = baseY;
        if (x >= 10 && x <= 104) {
          if (x < 28) y = Math.round(baseY - ((x - 10) / 18) * (baseY - highY));
          else if (x > 86) y = Math.round(highY + ((x - 86) / 18) * (baseY - highY));
          else y = highY;
        }
        px(x, y - 3, 2, 2, '#14532d'); px(x, y - 1, 2, 3, '#16a34a');
        px(x, y, 2, 1, '#4ade80'); px(x, y + 3, 2, 2, '#15803d');
      }

      const dcx = 56, dTop = FY - 72, dH = 72;
      for (let row = 0; row < dH; row++) {
        const t = row / dH;
        const wOut = Math.round(42 + 30 * t);
        const wIn = Math.max(12, wOut - 14);
        const y = dTop + row;
        px(dcx - wOut / 2, y, wOut, 1, '#111827');
        px(dcx - wOut / 2 + 1, y, wOut - 2, 1, row < 8 ? '#7b8ba3' : '#526075');
        if (row >= 7 && row < dH - 8) {
          px(dcx - wIn / 2, y, wIn, 1, '#182130');
          px(dcx - wIn / 2 + 1, y, wIn - 2, 1, (row % 16 < 2) ? '#232f42' : '#364357');
          px(dcx - 1, y, 2, 1, '#111827');
        }
      }
      [[FY - 58, 9, 4], [FY - 46, 18, 6], [FY - 24, 10, 4]].forEach(([gy, gh, gw]) => {
        pxDiscT(dcx, gy + gh / 2, gw + 5, gh / 2 + 4, 'rgba(74,222,128,0.20)');
        px(dcx - gw / 2, gy, gw, gh, '#16a34a');
        px(dcx - gw / 2 + 1, gy + 1, Math.max(1, gw - 2), gh - 2, '#86efac');
      });
      px(dcx - 28, FY - 8, 56, 8, '#111827');
      for (let x = 2; x < 52; x += 8) {
        for (let r = 0; r < 6; r++) px(dcx - 28 + x + Math.floor(r / 2), FY - 7 + r, 4, 1, '#eab308');
      }

      const vx = 188, vy = CY + 26;
      px(vx + 3, vy + 3, 52, 38, 'rgba(10,15,26,0.45)');
      px(vx, vy, 52, 38, '#141c2b');
      px(vx + 2, vy + 2, 48, 34, '#4e5d73');
      px(vx + 2, vy + 2, 48, 2, '#7b8ba3');
      px(vx + 4, vy + 4, 44, 30, '#394559');
      rivetT(vx + 4, vy + 4); rivetT(vx + 45, vy + 4); rivetT(vx + 4, vy + 31); rivetT(vx + 45, vy + 31);
      for (let i = 0; i < 5; i++) {
        px(vx + 9, vy + 9 + i * 5, 34, 2, '#1b2434');
        px(vx + 9, vy + 11 + i * 5, 34, 1, '#64748b');
      }
      pxDiscT(6, CY + 34, 16, 16, 'rgba(249,115,22,0.10)');
      pxDiscT(6, CY + 34, 8, 8, 'rgba(251,146,60,0.22)');
      pxDiscT(5, CY + 34, 4, 4, '#f97316'); pxDiscT(5, CY + 34, 2, 2, '#fef08a');

      px(0, 0, W, CY, '#748194'); px(0, 0, W, 10, '#8d99aa'); px(0, 16, W, 6, '#505c6e'); px(0, CY - 2, W, 2, '#182130');
      for (let tx = 44; tx < W; tx += 92) {
        for (let r = 0; r < 16; r++) {
          const sl = Math.round(r * 0.45);
          px(tx - sl, r, 1, 1, '#3d4859'); px(tx - sl + 1, r, 1, 1, '#a3b0c2');
        }
      }
      px(0, CY, W, 4, 'rgba(9,13,24,0.38)');

      px(0, FY, W, H - FY, '#6b788a'); px(0, FY, W, 4, '#3b4759'); px(0, FY + 4, W, 14, '#8b97a8');
      for (let tx = 28; tx < W; tx += 88) {
        for (let r = 4; r < H - FY; r++) {
          const sl = Math.round((r - 4) * 0.5);
          px(tx + sl, FY + r, 1, 1, '#475366'); px(tx + sl + 1, FY + r, 1, 1, '#a4b0c2');
        }
      }
      [104, 204].forEach((gx) => {
        for (let r = 0; r < 9; r++) {
          const sl = Math.round(r * 0.5);
          px(gx + sl, FY + 6 + r, 54, 1, '#2d3748');
          if (r >= 2 && r <= 6) px(gx + sl + 3, FY + 6 + r, 48, 1, r === 4 ? '#bbf7d0' : '#4ade80');
        }
      });

      const zapOrb = [
        '....KKKKKK....',
        '..KKmmMMmmKK..',
        '.KmMMmMMmMMmK.',
        '.KMMmKKKKmMMK.',
        'KMMMKoYYoKMMMK',
        'KMMKoYWWYoKMMK',
        'KMMKoYWWYoKMMK',
        'KMMMKoYYoKMMMK',
        '.KDDmKKKKmDDK.',
        '.KdDDdDDdDDdK.',
        '..KKddDDddKK..',
        '....KKKKKK....'
      ];
      const orbPal = { K: '#0e1420', M: '#94a3b8', m: '#e2e8f0', D: '#64748b', d: '#334155', o: '#f59e0b', Y: '#facc15', W: '#fef9c3' };
      for (let s = 0; s <= 26; s++) {
        const t = s / 26;
        const bx = 132 + t * 76, by = 114 - t * 24;
        const jit = Math.round(Math.sin(s * 1.4) * 2.5);
        pxDiscT(bx, by + jit, 3, 3, '#f59e0b');
        pxDiscT(bx, by + jit * 0.6, 2, 2, '#fef08a');
      }
      drawSprT(zapOrb, orbPal, 118, 102, 2);
      drawSprT(zapOrb, orbPal, 198, 78, 2);

      const coinRows = ['..KKKK..','.KLLGGK.','KLWGGDGK','KLGDDGGK','KGGDDGDK','.KGGDDK.','..KKKK..'];
      const coinPal = { K: '#451a03', D: '#ca8a04', G: '#facc15', L: '#fef08a', W: '#ffffff' };
      [[148, 44], [170, 38], [192, 38], [214, 44]].forEach(([cx, cy]) => drawSprT(coinRows, coinPal, cx, cy, 2));

      drawSprT([
        '..........KKKKKK............',
        '......KKKKmMRRrrKKKK........',
        '....KKrrRRRRRRKKKKccKK......',
        '...KrRRRRRRrKKmmKWWcCCK.....',
        '..KRRddRRRRKmMKKcCHsCCCK....',
        '..KddKKKKKKmMKccCHSSCCCK....',
        '...KKmMMmMKmMKcCGGGsCCCK....',
        '....KMMDDRKmmKccCCCCCmMK....',
        '...KmMDrRRKMMmKKKKKKKKK.....',
        '..KMMKrRRRRdKMMmMMmMMK......',
        '..KDMKddRRRRKKDDMMMMDK......',
        '..KDDK.KRRRRrK.KKKKKK.......',
        '...KK..KmMMmMK..............',
        '......KmMDKmMDK.............',
        '.....KmmDK.KmmDK............',
        '.....KKKK...KKKK............'
      ], {
        K: '#0d1320', R: '#dc2626', r: '#f87171', d: '#991b1b',
        M: '#94a3b8', m: '#e2e8f0', D: '#475569',
        C: '#0ea5e9', c: '#bae6fd', W: '#ffffff', S: '#ffe0c2', s: '#f1b890', G: '#22c55e', H: '#4a2b18'
      }, 42, 62, 2);

      drawSprT([
        '....KKKK........',
        '...KHHHHK.......',
        '...KSSKSK.......',
        '...KSSSSK.KKK...',
        '..KKCCCCKKWWWKK.',
        '.KCCCTTCcKBBbBMK',
        '.KSCCCTCcKBBbBMK',
        '..KCCCCCCKBBBKK.',
        '.KKPPKKPPKKKK...',
        'KlllwwwwwllK....',
        'KwwdwwwwwdwK....',
        '.KKKKKKKKKK.....'
      ], {
        K: '#0e1420', C: '#f1f5f9', c: '#cbd5e1', T: '#22c55e', P: '#1e293b',
        H: '#78350f', S: '#f5c29b', W: '#ffffff', B: '#f59e0b', b: '#fde047',
        M: '#94a3b8', w: '#78350f', d: '#451a03', l: '#b45309'
      }, 256, 138, 2);

      ctx.font = '700 12px Silkscreen, monospace';
      ctx.fillStyle = '#090d18'; ctx.fillText('JETPACK ÉVASION', 11, 183);
      ctx.fillStyle = '#fef08a'; ctx.fillText('JETPACK ÉVASION', 10, 182);
    }

    // 3. Miniatures pixel art dédiées (Vague 3C : Air Hockey, Color Splash, Critter Clash)
    const pxEll = (cx, cy, rx, ry, col) => {
      ctx.fillStyle = col;
      const rxi = Math.max(1, Math.round(rx)), ryi = Math.max(1, Math.round(ry));
      for (let dy = -ryi; dy <= ryi; dy++) {
        const ny = dy / ryi;
        const sp = Math.floor(rxi * Math.sqrt(Math.max(0, 1 - ny * ny)));
        ctx.fillRect(Math.round(cx - sp), Math.round(cy + dy), sp * 2 + 1, 1);
      }
    };
    const drawMat = (rows, pal, ox, oy, sc) => {
      for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          const c = pal[rows[y][x]];
          if (c) px(ox + x * sc, oy + y * sc, sc, sc, c);
        }
      }
    };

    if (gameId === 'air-hockey') {
      px(0, 0, W, H, '#050816');
      px(10, 12, W - 20, H - 24, '#334155');
      px(14, 16, W - 28, H - 32, '#1e2948');
      px(18, 20, W - 36, H - 40, '#0e203e');
      for (let y = 20; y < H - 20; y += 16) {
        for (let x = 18; x < W - 18; x += 16) {
          if (((x + y) / 16) % 2 === 0) px(x, y, Math.min(16, W - 18 - x), Math.min(16, H - 20 - y), '#11264a');
          px(x + 7, y + 7, 2, 2, '#1e3f72');
        }
      }
      px(18, 20, W - 36, 3, '#38bdf8');
      px(18, H - 23, W - 36, 3, '#38bdf8');
      px(18, 20, 3, 44, '#22d3ee'); px(18, H - 64, 3, 44, '#22d3ee');
      px(W - 21, 20, 3, 44, '#ff1b7c'); px(W - 21, H - 64, 3, 44, '#ff1b7c');
      for (let y = 26; y < H - 26; y += 12) px(159, y, 2, 7, '#38bdf8');
      for (let a = 0; a < 48; a++) {
        const ang = (a / 48) * Math.PI * 2;
        px(Math.round(160 + Math.cos(ang) * 32), Math.round(95 + Math.sin(ang) * 32), 2, 2, '#38bdf8');
      }
      pxEll(160, 95, 5, 5, '#facc15');
      pxEll(122, 108, 6, 6, 'rgba(249,115,22,0.35)');
      pxEll(138, 102, 8, 8, 'rgba(250,204,21,0.55)');
      pxEll(158, 94, 12, 10, '#070a18');
      pxEll(158, 93, 10, 10, '#f59e0b');
      pxEll(157, 92, 6, 6, '#fef08a');
      px(155, 90, 3, 3, '#ffffff');
      pxEll(76, 106, 22, 16, 'rgba(4,7,18,0.55)');
      pxEll(74, 102, 22, 22, '#060918');
      pxEll(74, 102, 19, 19, '#94a3b8');
      pxEll(74, 102, 16, 16, '#0891b2');
      pxEll(73, 100, 12, 12, '#22d3ee');
      pxEll(73, 100, 8, 8, '#060918');
      pxEll(72, 99, 6, 6, '#a5f3fc');
      px(70, 97, 3, 3, '#ffffff');
      pxEll(248, 84, 22, 16, 'rgba(4,7,18,0.55)');
      pxEll(246, 80, 22, 22, '#060918');
      pxEll(246, 80, 19, 19, '#94a3b8');
      pxEll(246, 80, 16, 16, '#be123c');
      pxEll(245, 78, 12, 12, '#ff1b7c');
      pxEll(245, 78, 8, 8, '#060918');
      pxEll(244, 77, 6, 6, '#fbcfe8');
      px(242, 75, 3, 3, '#ffffff');
      [[174, 78, '#fef08a'], [182, 98, '#38bdf8'], [148, 76, '#ffffff'], [170, 110, '#f97316']].forEach(([sx, sy, sc]) => {
        px(sx, sy - 3, 2, 8, sc); px(sx - 3, sy, 8, 2, sc);
      });
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('AIR HOCKEY', 13, 181);
      ctx.fillStyle = '#7dd3fc'; ctx.fillText('AIR HOCKEY', 12, 180);
      return;
    }

    if (gameId === 'color-splash') {
      for (let y = 0; y < H; y += 16) {
        for (let x = 0; x < W; x += 16) {
          const chk = ((x + y) / 16) % 2 === 0;
          const painted = x < 175 || (x < 225 && y > 40 && y < 145);
          px(x, y, 16, 16, painted ? (chk ? '#22c55e' : '#16a34a') : (chk ? '#475569' : '#334155'));
        }
      }
      pxEll(110, 112, 54, 34, '#ff1b7c');
      pxEll(160, 86, 38, 26, '#38bdf8');
      pxEll(76, 76, 30, 22, '#facc15');
      pxEll(188, 124, 24, 18, '#a855f7');
      pxEll(206, 94, 12, 10, '#ff1b7c');
      pxEll(108, 134, 20, 7, 'rgba(6,10,24,0.45)');
      drawMat([
        '....KKKKKKKK....',
        '..KKWWWWWWWWKK..',
        '.KWWWWLLLLLLLLK.',
        '.KWWLLLLLLLLLLK.',
        'KWWLLKELLKELLLSK',
        'KWWLLKKLLKKLLLSK',
        'KWWLPLLLLLLPLDSK',
        '.KWLLLLLLLLLLDK.',
        '.KSSLLLLLLLLDDK.',
        '..KKDDDDDDDDKK..',
        '...KLLK..KLLK...',
        '...KKKK..KKKK...'
      ], { K: '#0c1021', W: '#ffffff', L: '#f1f5f9', S: '#cbd5e1', D: '#94a3b8', P: '#fda4af', E: '#0f172a' }, 82, 82, 3);
      px(130, 104, 18, 9, '#090d22');
      px(132, 106, 13, 5, '#cbd5e1');
      px(145, 106, 4, 5, '#ff1b7c');
      [[164, 105, '#ff1b7c'], [184, 96, '#facc15'], [202, 88, '#38bdf8']].forEach(([bx, by, bc]) => {
        pxEll(bx, by, 7, 7, '#090d22'); pxEll(bx, by, 5, 5, bc); px(bx - 2, by - 2, 2, 2, '#ffffff');
      });
      pxEll(256, 132, 18, 6, 'rgba(6,10,24,0.45)');
      drawMat([
        '....KKKKKK....',
        '..KKHHMMMMKK..',
        '.KHHWMMMMMMMK.',
        'KHMMEEMMMMEEMK',
        'KMMMEWMMMMEWMK',
        'KMMSSSSSSSSDDK',
        '.KDDDDDDDDDDK.',
        '..KKKKKKKKKK..'
      ], { K: '#0a0d16', H: '#e2e8f0', M: '#94a3b8', S: '#64748b', D: '#334155', E: '#0f172a', W: '#ffffff' }, 236, 106, 3);
      drawMat([
        '....KKKK....',
        '...KHHHHK...',
        'KK.KHMMMK.KK',
        'KMKHEEMEMKMK',
        '.KKHMMMMMKK.',
        '...KSMMMDK..',
        '...KDDDDDK..',
        '...KK...KK..'
      ], { K: '#0a0d16', H: '#cbd5e1', M: '#94a3b8', S: '#64748b', D: '#334155', E: '#0f172a' }, 262, 42, 3);
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('COLOR SPLASH', 13, 181);
      ctx.fillStyle = '#fef08a'; ctx.fillText('COLOR SPLASH', 12, 180);
      return;
    }

    if (gameId === 'critter-clash') {
      px(0, 0, W, H, '#0f172e');
      for (let y = 14; y < H - 14; y += 20) {
        for (let x = 14; x < W - 14; x += 20) {
          px(x, y, 19, 19, ((x + y) / 20) % 2 === 0 ? '#1b2747' : '#17223e');
          px(x, y, 19, 2, '#273866');
        }
      }
      [[18, 18], [302, 18], [18, 172], [302, 172]].forEach(([fx, fy]) => {
        pxEll(fx, fy, 10, 10, 'rgba(250,204,21,0.22)');
        px(fx - 4, fy - 5, 8, 9, '#f97316'); px(fx - 2, fy - 3, 4, 5, '#fef08a');
      });
      for (let a = 0; a < 44; a++) {
        const ang = (a / 44) * Math.PI * 2;
        px(Math.round(160 + Math.cos(ang) * 44), Math.round(95 + Math.sin(ang) * 44), 2, 2, '#38bdf855');
      }
      pxEll(92, 126, 18, 6, 'rgba(4,7,18,0.55)');
      drawMat([
        '..KK....KK..',
        '...K....K...',
        '.KKKKKKKKKK.',
        'KLBBBBBBBBMK',
        'KBKCCCCCCKMK',
        'KBKCWCCWCKMK',
        'KBKCCCCCCKMK',
        'KBKKKKKKKKMK',
        '.KDDDDDDDDK.',
        '..KDK..KDK..',
        '..KKK..KKK..'
      ], { K: '#080c1c', L: '#7dd3fc', B: '#3b82f6', M: '#1d4ed8', D: '#1e3a8a', C: '#22d3ee', W: '#ffffff' }, 74, 88, 3);

      pxEll(160, 134, 18, 6, 'rgba(4,7,18,0.55)');
      drawMat([
        '.KK......KK.',
        'KLPK....KPLK',
        'KLBBKKKKBBLK',
        'KBBBBBBBBBBK',
        'KBBEWBBBEWBK',
        'KBPBWWWWBPBK',
        '.KBBWWWWBBK.',
        '..KMMMMMMK..',
        '..KDK..KDK..',
        '..KKK..KKK..'
      ], { K: '#080c1c', L: '#93c5fd', B: '#38bdf8', M: '#0284c7', D: '#0369a1', P: '#fda4af', W: '#ffffff', E: '#0f172a' }, 142, 98, 3);

      pxEll(230, 126, 18, 6, 'rgba(4,7,18,0.55)');
      drawMat([
        '....KKKK....',
        '....KGGK....',
        '..KKKKKKKK..',
        '.KLOOMMOODK.',
        'KLOMYMMYMODK',
        'KLOOMMMMOODK',
        'KMOMYYYYMODK',
        '.KDDMMMMDDK.',
        '..KKKKKKKK..'
      ], { K: '#1a0a04', G: '#22c55e', L: '#fb923c', O: '#f97316', M: '#ea580c', D: '#9a3412', Y: '#fef08a' }, 212, 94, 3);

      drawMat([
        'KK......KK',
        '.KMKKKKMK.',
        '..KMMMMK..',
        '..KMEEMK..',
        '..KMWWMK..',
        '...KDDK...',
        '..KK..KK..'
      ], { K: '#10071e', M: '#a855f7', D: '#6b21a8', E: '#facc15', W: '#ffffff' }, 252, 34, 3);
      [[54, 48, '#22c55e'], [156, 42, '#facc15'], [200, 56, '#38bdf8']].forEach(([gx, gy, gc]) => {
        px(gx - 3, gy - 5, 6, 10, '#070a18');
        px(gx - 2, gy - 4, 4, 8, gc);
        px(gx - 1, gy - 3, 2, 2, '#ffffff');
      });
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('CRITTER CLASH', 13, 181);
      ctx.fillStyle = '#e9d5ff'; ctx.fillText('CRITTER CLASH', 12, 180);
      return;
    }

    if (gameId === 'ring-rush') {
      // Stepped cobalt sky + emerald checkered hills + looping + speed runner + golden rings
      const sky = ['#0369a1', '#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc'];
      sky.forEach((col, i) => px(0, i * 26, W, 27, col));
      pxEll(268, 34, 18, 18, '#fef08a');
      pxEll(265, 31, 8, 8, '#ffffff');
      // Ocean strip & far hills
      px(0, 108, W, 22, '#0369a1');
      pxEll(62, 126, 60, 26, '#15803d');
      pxEll(210, 124, 72, 30, '#16a34a');
      // Checkered looping arch in background
      for (let s = 0; s < 24; s++) {
        const a = (s / 24) * Math.PI * 2;
        const lx = Math.round(224 + Math.cos(a) * 44);
        const ly = Math.round(92 + Math.sin(a) * 44);
        px(lx - 6, ly - 6, 12, 12, '#090d22');
        px(lx - 5, ly - 5, 10, 10, s % 2 === 0 ? '#b45309' : '#d97706');
        px(lx - 5, ly - 5, 10, 2, '#4ade80');
      }
      // Checkered ground
      px(0, 134, W, 3, '#090d22');
      px(0, 136, W, 8, '#4ade80');
      px(0, 144, W, 5, '#16a34a');
      for (let y = 149; y < H; y += 14) {
        for (let x = 0; x < W; x += 14) {
          px(x, y, 14, 14, (((x + y) / 14) % 2 === 0) ? '#b45309' : '#92400e');
        }
      }
      // Speed runner sprite + cyan trail
      px(36, 104, 28, 3, '#67e8f9');
      px(24, 114, 34, 4, '#38bdf8');
      px(40, 124, 22, 3, '#67e8f9');
      pxEll(92, 135, 16, 5, 'rgba(6,10,24,0.45)');
      drawMat([
        '....KKKKKK....',
        '..KKLLBBBBKK..',
        '.KLLBBBBBBBDK.',
        'KLLBBBBBBBWWWK',
        '.KKDBBBBBBWWEK',
        'KLLBBBBBBCCCK.',
        '..KKYYBBBSSK..',
        '...KBBBBBBK...',
        '..KWWBCCBWK...',
        '...KKDDDDK....',
        '..KDDK..KDDK..',
        '.KRRWK...KRRK.',
        '.KKKKK...KKKK.'
      ], { K: '#090d22', L: '#60a5fa', B: '#2563eb', D: '#1e3a8a', W: '#ffffff', E: '#0f172a', C: '#fde68a', S: '#f59e0b', Y: '#facc15', R: '#ef4444' }, 68, 92, 3);
      // Spinning golden rings arc
      [[146, 98], [174, 82], [206, 74], [238, 82]].forEach(([rx, ry]) => {
        drawMat([
          '..KKKK..',
          '.KLLYYK.',
          'KLWKKYOK',
          'KLY..KOK',
          'KLY..KDK',
          'KOYKKYDK',
          '.KOOODK.',
          '..KKKK..'
        ], { K: '#2a1502', L: '#fef08a', W: '#ffffff', Y: '#facc15', O: '#ea580c', D: '#9a3412' }, rx, ry, 3);
      });
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('RING RUSH', 13, 181);
      ctx.fillStyle = '#fef08a'; ctx.fillText('RING RUSH', 12, 180);
      return;
    }

    if (gameId === 'steel-commando') {
      // Dusk industrial ruins + steel commando + explosion + iron mech
      const sky = ['#0c1226', '#1e1b4b', '#4c1d3d', '#9a3412', '#ea580c'];
      sky.forEach((col, i) => px(0, i * 28, W, 29, col));
      pxEll(240, 118, 32, 32, '#f97316');
      pxEll(240, 118, 18, 18, '#fde047');
      // Ruined buildings silhouette
      [[8, 42, 48, 102], [64, 64, 42, 80], [116, 30, 56, 114], [182, 54, 44, 90], [274, 40, 42, 104]].forEach(([bx, by, bw, bh]) => {
        px(bx, by, bw, bh, '#13162b');
        px(bx + 8, by + 14, 6, 8, '#f59e0b');
        px(bx + 22, by + 32, 6, 8, '#38bdf8');
      });
      // Concrete road + hazard curb
      px(0, 140, W, 3, '#090b16');
      px(0, 142, W, 48, '#334155');
      for (let x = 0; x < W; x += 24) {
        px(x, 142, 12, 4, '#facc15');
        px(x + 12, 142, 12, 4, '#0f172a');
      }
      // Supply crate
      drawMat([
        'KKKKKKKKKK',
        'KLLLLLLLMK',
        'KLKMMMMKDK',
        'KLMKSSKMDK',
        'KLKMMMMKDK',
        'KDDDDDDDDK',
        'KKKKKKKKKK'
      ], { K: '#180e04', L: '#fbbf24', M: '#d97706', D: '#92400e', S: '#94a3b8' }, 144, 118, 3);
      // Steel Commando soldier
      pxEll(76, 142, 16, 5, 'rgba(5,8,20,0.55)');
      drawMat([
        '...KKKKK....',
        '..KHHHHHK...',
        'KKRRRRRRK...',
        'KrKFFFFWK...',
        '..KFFFFFK...',
        '..KVVBBBK...',
        '..KBBBBBK...',
        '..KDYYYDK...',
        '..KGGGGGK...',
        '..KGK.KGK...',
        '..KTK.KTK...',
        '..KKK.KKK...'
      ], { K: '#090b16', H: '#92400e', R: '#ef4444', r: '#b91c1c', F: '#fed7aa', W: '#0f172a', V: '#38bdf8', B: '#1d4ed8', D: '#1e3a8a', Y: '#facc15', G: '#4d7c0f', T: '#475569' }, 54, 102, 3);
      // Rifle + blazing bullet stream
      px(86, 118, 22, 6, '#090b16');
      px(88, 119, 18, 4, '#cbd5e1');
      px(108, 117, 8, 8, '#facc15');
      [[126, 120], [150, 116], [174, 112]].forEach(([bx, by]) => {
        pxEll(bx, by, 5, 3, '#090b16');
        pxEll(bx, by, 3, 2, '#facc15');
      });
      // Explosion & Iron Mech enemy on right
      pxEll(212, 106, 22, 22, '#ea580c');
      pxEll(212, 106, 14, 14, '#facc15');
      pxEll(212, 106, 6, 6, '#ffffff');
      pxEll(256, 142, 22, 6, 'rgba(5,8,20,0.6)');
      drawMat([
        '...KKKKKKKK...',
        '..KLLSSSSSDK..',
        '.KLSKRRYYKSDK.',
        'KLLSSSSSSSSDDK',
        'KSSYYBBYYBBSDK',
        'KSSKBBBBBBKSDK',
        '.KKDDDDDDDDKK.',
        '..KDDK..KDDK..',
        '.KBBBK..KBBBK.',
        '.KKKKK..KKKKK.'
      ], { K: '#070914', L: '#cbd5e1', S: '#64748b', D: '#334155', B: '#1e293b', R: '#ef4444', Y: '#facc15' }, 228, 98, 4);
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('STEEL COMMANDO', 13, 181);
      ctx.fillStyle = '#fed7aa'; ctx.fillText('STEEL COMMANDO', 12, 180);
      return;
    }

    if (gameId === 'jet-blitz') {
      // Pacific ocean + aircraft carrier + player supersonic fighter + enemy squad + laser bolts
      px(0, 0, W, H, '#075985');
      for (let y = 0; y < H; y += 20) {
        for (let x = 0; x < W; x += 20) {
          if (((x + y) / 20) % 2 === 0) px(x, y, 20, 20, '#0369a1');
          if ((x + y) % 40 === 0) px(x + 4, y + 8, 8, 2, '#38bdf8');
        }
      }
      // Aircraft carrier scrolling underneath
      px(222, 18, 56, 146, '#09152b');
      px(226, 22, 48, 138, '#334155');
      px(228, 24, 18, 134, '#475569');
      for (let y = 30; y < 146; y += 18) px(248, y, 3, 9, '#facc15');
      px(262, 54, 12, 42, '#0f172a');
      px(264, 56, 8, 38, '#64748b');
      // Soft cloud
      pxEll(56, 48, 34, 14, 'rgba(224,242,254,0.35)');
      pxEll(76, 42, 22, 12, 'rgba(255,255,255,0.45)');
      // Twin laser beams firing upward
      px(124, 48, 6, 62, '#070b1a'); px(125, 48, 4, 62, '#22d3ee'); px(126, 48, 2, 62, '#ffffff');
      px(146, 48, 6, 62, '#070b1a'); px(147, 48, 4, 62, '#22d3ee'); px(148, 48, 2, 62, '#ffffff');
      // Enemy crimson scouts & explosion
      pxEll(136, 42, 16, 16, '#f97316');
      pxEll(136, 42, 9, 9, '#facc15');
      pxEll(136, 42, 4, 4, '#ffffff');
      [[72, 28], [186, 36]].forEach(([ex, ey]) => {
        drawMat([
          '..KK....KK..',
          '.KRDKKKKDRK.',
          'KRRRRRRRRDDK',
          '.KKRRCCRRKK.',
          '...KRRRRK...',
          '....KRRK....',
          '.....KK.....'
        ], { K: '#11060b', R: '#ef4444', D: '#991b1b', C: '#facc15' }, ex, ey, 3);
      });
      // Player supersonic fighter jet + afterburners
      px(128, 152, 5, 12, '#f97316'); px(129, 152, 3, 7, '#fef08a');
      px(143, 152, 5, 12, '#f97316'); px(144, 152, 3, 7, '#fef08a');
      drawMat([
        '......KK......',
        '.....KWWK.....',
        '....KLCCLK....',
        '....KLCCSK....',
        '...KLBBBBSK...',
        '..KKLBBBBSDKK.',
        'KKRRLBBBBSDRRK',
        'KLLSSBBBBSSDDK',
        'KDDKKLBBBSDKDK',
        '.KK.KLBBBSDK..',
        '...KLLBBBSDDK.',
        '...KDDKK.KDDK.',
        '....KK....KK..'
      ], { K: '#070b1a', W: '#ffffff', L: '#e2e8f0', S: '#94a3b8', D: '#475569', B: '#2563eb', C: '#22d3ee', R: '#ff1b7c' }, 117, 108, 3);
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('JET BLITZ', 13, 181);
      ctx.fillStyle = '#bae6fd'; ctx.fillText('JET BLITZ', 12, 180);
      return;
    }

    if (gameId === 'last-slash') {
      // Blood-moon night fortress + bamboo silhouettes + Ronin + cyan katana arc + deflected arrow
      const sky = ['#0b0614', '#260b1c', '#4c1125', '#6b1426'];
      sky.forEach((col, i) => px(0, i * 36, W, 37, col));
      pxEll(248, 54, 34, 34, 'rgba(225,29,72,0.28)');
      pxEll(248, 54, 24, 24, '#fda4af');
      pxEll(240, 48, 6, 5, '#e11d48');
      // Bamboo stalks & pagoda silhouette
      [22, 46, 286, 304].forEach((bx) => {
        px(bx, 10, 6, 136, '#140c1a');
        px(bx + 1, 10, 2, 136, '#2e1a36');
      });
      px(176, 86, 108, 60, '#140a18');
      px(166, 80, 128, 8, '#2b132b');
      px(186, 70, 88, 10, '#3d1936');
      // Wooden bridge deck
      px(0, 144, W, 3, '#050711');
      px(0, 147, W, 43, '#273244');
      for (let x = 0; x < W; x += 32) px(x, 147, 2, 43, '#111724');
      // Cyan katana crescent arc
      for (let s = 0; s <= 12; s++) {
        const ang = -1.15 + (s / 12) * 2.1;
        const ax = Math.round(138 + Math.cos(ang) * 44);
        const ay = Math.round(112 + Math.sin(ang) * 32);
        px(ax - 4, ay - 4, 8, 8, '#06b6d4');
        px(ax - 2, ay - 2, 4, 4, '#e0f2fe');
      }
      // Ronin player sprite
      pxEll(102, 146, 18, 5, 'rgba(5,7,18,0.6)');
      drawMat([
        '...KKKKKKKK...',
        '.KKhhHHHHddKK.',
        'KddddddddddddK',
        '.KKKKKKKKKKKK.',
        '...KDDSSWSDK..',
        'KKrrRRRRRRRK..',
        '.KKLLBBBBBBK..',
        '..KLBBYWWWWWK.',
        '..KDBBGGGGGGK.',
        '..KDDDBBBBDDK.',
        '...KDDK..KDDK.',
        '...KWWK..KWWK.',
        '...KKKK..KKKK.'
      ], { K: '#070914', h: '#fde68a', H: '#d97706', d: '#92400e', D: '#111836', S: '#fed7aa', W: '#ffffff', R: '#ef4444', r: '#b91c1c', L: '#3b4e8f', B: '#1e2959', Y: '#facc15', G: '#94a3b8' }, 76, 94, 4);
      // Enemy armored samurai right
      pxEll(232, 146, 18, 5, 'rgba(5,7,18,0.6)');
      drawMat([
        '..KYY....YYK..',
        '...KYYKKYYK...',
        '..KRRRRRRRRK..',
        '..KRRDWWDDRK..',
        '.KRRYYRRYYRRK.',
        '.KRRRRRRRRRRK.',
        '..KDDDDDDDDK..',
        '...KDDK.KDDK..',
        '...KKKK.KKKK..'
      ], { K: '#070914', Y: '#facc15', R: '#dc2626', D: '#1f2937', W: '#ffffff' }, 208, 108, 4);
      // Deflected golden spark
      px(178, 102, 18, 4, '#facc15');
      px(184, 96, 4, 16, '#fef08a');
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('LAST SLASH', 13, 181);
      ctx.fillStyle = '#fecaca'; ctx.fillText('LAST SLASH', 12, 180);
      return;
    }

    if (gameId === 'no-more') {
      // Neo-noir top-down room + tiled floor + cover blocks + red laser sight + operative + crosshair
      px(0, 0, W, H, '#0c0714');
      for (let y = 14; y < H - 14; y += 22) {
        for (let x = 14; x < W - 14; x += 22) {
          px(x, y, 22, 22, ((x + y) / 22) % 2 === 0 ? '#1b1229' : '#160e22');
          px(x, y, 22, 1, '#281b3d');
        }
      }
      // Neon wall trim
      px(14, 14, W - 28, 3, '#f43f5e');
      px(14, H - 17, W - 28, 3, '#22d3ee');
      // Cover blocks with 2.5D depth
      [[48, 40, 56, 30], [218, 112, 58, 30]].forEach(([ox, oy, ow, oh]) => {
        px(ox + 4, oy + 5, ow, oh, 'rgba(4,6,14,0.6)');
        px(ox - 2, oy - 2, ow + 4, oh + 4, '#050711');
        px(ox, oy, ow, oh, '#1b0e26');
        px(ox + 2, oy + 2, ow - 4, oh - 9, '#3b1f47');
        px(ox + 4, oy + 4, ow - 8, 2, '#f43f5e');
      });
      // Red telegraphed sniper laser line
      for (let s = 0; s < 14; s++) {
        px(236 - s * 10, 56 + s * 4, 5, 2, '#f43f5e');
      }
      // Operative player (left-center) + cyan muzzle pulse
      pxEll(92, 130, 14, 5, 'rgba(4,6,14,0.6)');
      drawMat([
        '...KKKKKK...',
        '..KHHHHHHK..',
        '.KHSCCWWSHK.',
        '..KCCCCCCK..',
        '.KLLMMMMLLK.',
        'KLMMRRRRMMDK',
        '.KDDMMMMDDK.',
        '..KDDK.KDDK.',
        '..KKKK.KKKK.'
      ], { K: '#050711', H: '#0f172a', S: '#fed7aa', C: '#22d3ee', W: '#ffffff', L: '#64748b', M: '#334155', D: '#1e293b', R: '#f43f5e' }, 72, 92, 4);
      // Cyan bullet streak
      pxEll(144, 102, 5, 5, '#050711'); pxEll(144, 102, 3, 3, '#22d3ee');
      pxEll(172, 92, 5, 5, '#050711'); pxEll(172, 92, 3, 3, '#22d3ee');
      // Enemy sniper top-right
      pxEll(248, 72, 13, 5, 'rgba(4,6,14,0.6)');
      drawMat([
        '...KKKKKK...',
        '..KLMMMMDK..',
        '.KLDKRRWKDK.',
        '.KLMMMMMMDK.',
        '.KMGRRRRGMDK',
        '..KDDMMDDK..',
        '..KDDKKDDK..'
      ], { K: '#050711', L: '#94a3b8', M: '#475569', D: '#1e293b', R: '#ef4444', W: '#ffffff', G: '#334155' }, 228, 42, 4);
      // Crisp pixel crosshair
      const rx = 204, ry = 82;
      px(rx - 1, ry - 11, 2, 6, '#ffffff'); px(rx - 1, ry + 5, 2, 6, '#ffffff');
      px(rx - 11, ry - 1, 6, 2, '#ffffff'); px(rx + 5, ry - 1, 6, 2, '#ffffff');
      px(rx - 1, ry - 1, 2, 2, '#f43f5e');
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('NO MORE', 13, 181);
      ctx.fillStyle = '#fecdd3'; ctx.fillText('NO MORE', 12, 180);
      return;
    }

    if (gameId === 'pord-shift') {
      // Orbital sci-fi station + dual Cyan/Amber phase platforms + laser barrier + portal + cyber runner
      const sky = ['#060c1f', '#0d1b38', '#15294a'];
      sky.forEach((col, i) => px(0, i * 64, W, 65, col));
      [[24, 24], [62, 42], [118, 22], [186, 38], [268, 26], [294, 58]].forEach(([sx, sy]) => px(sx, sy, 2, 2, '#f8fafc'));
      pxEll(256, 48, 26, 26, '#1e40af');
      pxEll(248, 42, 12, 10, '#60a5fa');
      // Cyan solid platform (left) & Amber phase platform (right)
      px(18, 134, 124, 16, '#051520'); px(20, 136, 120, 12, '#0891b2'); px(20, 134, 120, 4, '#a5f3fc');
      px(178, 114, 122, 16, '#1c0c04'); px(180, 116, 118, 12, '#d97706'); px(180, 114, 118, 4, '#fef08a');
      // Amber laser beam on left + Cyan portal on right
      px(122, 54, 12, 8, '#334155'); px(122, 126, 12, 8, '#334155');
      px(125, 62, 6, 64, '#f59e0b'); px(127, 62, 2, 64, '#fef9c3');
      pxEll(264, 86, 11, 20, '#050816'); pxEll(264, 86, 8, 17, '#22d3ee'); pxEll(264, 86, 4, 11, '#e0f2fe');
      // Energy core
      px(198, 86, 10, 10, '#050816'); px(200, 88, 6, 6, '#facc15'); px(201, 89, 2, 2, '#ffffff');
      // Cyber runner mid-leap shifting Cyan -> Amber
      pxEll(76, 134, 12, 4, 'rgba(4,6,14,0.55)');
      drawMat([
        '...KKKKKK...',
        '..KLMMMMDK..',
        '.KLMKCCWWCK.',
        '..KKMKKKKK..',
        'KKccKLMDDK..',
        '.KK.KLCCDK..',
        '....KDDMDK..',
        '...KCCK.KCK.',
        '...KKKK.KKK.'
      ], { K: '#050816', L: '#cbd5e1', M: '#475569', D: '#1e293b', C: '#22d3ee', c: '#a5f3fc', W: '#ffffff' }, 54, 96, 4);
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('PORD SHIFT', 13, 181);
      ctx.fillStyle = '#67e8f9'; ctx.fillText('PORD SHIFT', 12, 180);
      return;
    }

    if (gameId === 'brick-duel') {
      // Casse-Briques 1v1 vertical à 2 balles + briques centrales cassables & indestructibles
      px(0, 0, W, H, '#070a1c');
      for (let gx = 0; gx < W; gx += 24) px(gx, 0, 1, H, '#11183b');
      for (let gy = 0; gy < H; gy += 24) px(0, gy, W, 1, '#11183b');
      // Bordures arène verticale centrée
      px(52, 6, 4, H - 12, '#22d3ee');
      px(W - 56, 6, 4, H - 12, '#ff2a85');
      // Raquette haut (adversaire rose) et bas (joueur cyan)
      px(116, 16, 86, 12, '#050714'); px(118, 18, 82, 8, '#ff2a85'); px(124, 20, 70, 3, '#fbcfe8');
      px(124, 146, 86, 12, '#050714'); px(126, 148, 82, 8, '#22d3ee'); px(132, 150, 70, 3, '#cffafe');
      // Zone centrale de briques (cassables néon + indestructibles acier)
      const cols = ['#22d3ee', '#facc15', '#475569', '#ff2a85', '#4ade80', '#475569', '#a855f7'];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 7; c++) {
          if (r === 1 && (c === 1 || c === 5)) continue;
          const bx = 66 + c * 27;
          const by = 64 + r * 18;
          const isSteel = (r === 1 && (c === 2 || c === 4));
          px(bx, by, 24, 13, '#050714');
          px(bx + 1, by + 1, 22, 11, isSteel ? '#64748b' : cols[(c + r * 2) % cols.length]);
          px(bx + 2, by + 2, 20, 3, isSteel ? '#cbd5e1' : 'rgba(255,255,255,0.45)');
          if (isSteel) {
            px(bx + 3, by + 8, 2, 2, '#1e293b');
            px(bx + 19, by + 8, 2, 2, '#1e293b');
          }
        }
      }
      // 2 balles lumineuses avec traînées
      px(98, 46, 5, 5, 'rgba(34,211,238,0.35)'); px(106, 42, 6, 6, 'rgba(34,211,238,0.6)');
      pxEll(116, 38, 6, 6, '#22d3ee'); px(114, 36, 3, 3, '#ffffff');
      px(214, 126, 5, 5, 'rgba(250,204,21,0.35)'); px(206, 130, 6, 6, 'rgba(250,204,21,0.6)');
      pxEll(196, 134, 6, 6, '#facc15'); px(194, 132, 3, 3, '#ffffff');
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('BRICK DUEL 1V1', 13, 181);
      ctx.fillStyle = '#ff2a85'; ctx.fillText('BRICK DUEL 1V1', 12, 180);
      return;
    }

    if (gameId === 'flappy-dunk') {
      // Ciel nocturne rooftop + skyline + ballon de basket ailé + panier incliné avec filet
      px(0, 0, W, 62, '#080c24'); px(0, 62, W, 64, '#11163b'); px(0, 126, W, 64, '#1b1b4a');
      [[24, 18], [72, 28], [136, 14], [218, 24], [286, 18]].forEach(([sx, sy]) => px(sx, sy, 2, 2, '#f8fafc'));
      pxEll(272, 34, 14, 14, '#fef08a');
      // Immeubles fixes
      [[10, 118, 38, 72], [56, 102, 46, 88], [122, 122, 44, 68], [212, 108, 48, 82], [268, 124, 42, 66]].forEach(([x, y, w, h]) => {
        px(x, y, w, h, '#090d24');
        px(x + 6, y + 10, 6, 8, '#38bdf8'); px(x + 18, y + 10, 6, 8, '#facc15');
        px(x + 6, y + 26, 6, 8, '#facc15'); px(x + 18, y + 26, 6, 8, '#a855f7');
      });
      // Panier à droite (panneau + arceau orange + filet blanc)
      px(244, 52, 8, 52, '#cbd5e1'); px(246, 56, 4, 30, '#ff2a85');
      px(192, 82, 54, 6, '#f97316'); px(194, 83, 50, 2, '#fed7aa');
      for (let nx = 198; nx <= 238; nx += 8) {
        px(nx, 88, 2, 26, '#e2e8f0');
        px(nx + 4, 94, 4, 2, '#cbd5e1');
        px(nx + 2, 104, 4, 2, '#cbd5e1');
      }
      // Traînée dorée + ballon de basket avec ailes pixel art
      px(44, 88, 16, 4, 'rgba(250,204,21,0.35)'); px(64, 84, 20, 6, 'rgba(249,115,22,0.55)');
      // Ailes blanches/cyan
      px(82, 56, 20, 8, '#e0f2fe'); px(74, 62, 22, 8, '#ffffff'); px(86, 70, 16, 6, '#7dd3fc');
      px(124, 56, 20, 8, '#e0f2fe'); px(128, 62, 22, 8, '#ffffff'); px(122, 70, 16, 6, '#7dd3fc');
      // Ballon orange
      pxEll(112, 78, 18, 18, '#050714');
      pxEll(112, 78, 15, 15, '#f97316');
      px(98, 77, 28, 2, '#431407'); px(111, 64, 2, 28, '#431407');
      px(103, 68, 5, 4, '#fed7aa');
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('BASKET AILÉ', 13, 181);
      ctx.fillStyle = '#fb923c'; ctx.fillText('BASKET AILÉ', 12, 180);
      return;
    }

    if (gameId === 'suika-merge') {
      // Bocal néon nocturne rempli de fruits pixel art + grosse pastèque rayée
      px(0, 0, W, H, '#080b1f');
      [[26, 20], [54, 44], [276, 26], [292, 56]].forEach(([sx, sy]) => px(sx, sy, 2, 2, '#67e8f9'));
      // Cadre du bocal
      px(74, 22, 172, 146, '#0e1538');
      px(72, 22, 4, 146, '#22d3ee'); px(244, 22, 4, 146, '#22d3ee'); px(72, 164, 176, 4, '#22d3ee');
      // Ligne danger rouge pointillée
      for (let lx = 80; lx < 240; lx += 12) px(lx, 42, 6, 2, '#ef4444');
      // Grosse Pastèque en bas à gauche
      pxEll(124, 130, 32, 32, '#052e16');
      pxEll(124, 130, 29, 29, '#16a34a');
      px(110, 106, 5, 48, '#14532d'); px(124, 102, 5, 56, '#14532d'); px(138, 108, 5, 44, '#14532d');
      px(115, 126, 3, 3, '#050714'); px(131, 126, 3, 3, '#050714'); px(121, 132, 6, 2, '#050714');
      // Orange + Pomme + Fraise + Cerise qui tombe
      pxEll(196, 138, 24, 24, '#9a3412'); pxEll(196, 138, 21, 21, '#f97316'); px(190, 134, 3, 3, '#050714'); px(201, 134, 3, 3, '#050714');
      pxEll(172, 102, 18, 18, '#7f1d1d'); pxEll(172, 102, 15, 15, '#ef4444'); px(170, 82, 5, 5, '#4ade80');
      pxEll(218, 106, 14, 14, '#831843'); pxEll(218, 106, 12, 12, '#f43f5e');
      // Dropper + Cerise en haut
      px(158, 8, 4, 22, '#94a3b8');
      pxEll(160, 32, 9, 9, '#be123c'); pxEll(160, 32, 7, 7, '#ff2a85');
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('PASTÈQUE MERGE', 13, 181);
      ctx.fillStyle = '#4ade80'; ctx.fillText('PASTÈQUE MERGE', 12, 180);
      return;
    }

    if (gameId === 'parking-jam') {
      // Parking 6x6 nocturne pixel art + voiture principale rouge face à la sortie lumineuse
      px(0, 0, W, H, '#090d1f');
      // Zone parking asphalte + bordure sécurité
      px(46, 18, 204, 146, '#1e2438');
      px(42, 14, 212, 6, '#334155'); px(42, 160, 212, 6, '#334155');
      px(42, 14, 6, 152, '#334155'); px(248, 14, 6, 48, '#334155'); px(248, 96, 6, 70, '#334155');
      // Marquages au sol
      for (let gx = 48; gx <= 246; gx += 33) px(gx, 20, 2, 140, 'rgba(148,163,184,0.22)');
      for (let gy = 20; gy <= 156; gy += 23) px(48, gy, 200, 2, 'rgba(148,163,184,0.22)');
      // Flèche SORTIE à droite
      px(252, 62, 54, 34, 'rgba(74,222,128,0.16)');
      px(262, 76, 22, 6, '#4ade80'); px(280, 70, 6, 18, '#4ade80'); px(286, 74, 6, 10, '#4ade80');
      // Voiture principale rouge (ligne sortie)
      px(60, 68, 60, 20, '#050714'); px(62, 70, 56, 16, '#ef4444'); px(76, 72, 24, 12, '#7dd3fc');
      px(114, 71, 4, 4, '#fef08a'); px(114, 81, 4, 4, '#fef08a');
      // Camion vertical jaune qui bloque
      px(150, 26, 26, 66, '#050714'); px(152, 28, 22, 62, '#facc15'); px(154, 30, 18, 14, '#38bdf8');
      // Voiture cyan verticale
      px(184, 70, 26, 46, '#050714'); px(186, 72, 22, 42, '#22d3ee'); px(188, 78, 18, 12, '#0f172a');
      // Voiture violette horizontale en bas
      px(116, 118, 62, 20, '#050714'); px(118, 120, 58, 16, '#a855f7'); px(132, 122, 22, 12, '#e9d5ff');
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#050816'; ctx.fillText('PARKING PUZZLE', 13, 181);
      ctx.fillStyle = '#38bdf8'; ctx.fillText('PARKING PUZZLE', 12, 180);
    }
  };
})();
