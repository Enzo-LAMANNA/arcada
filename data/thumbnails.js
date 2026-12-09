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
        img.src = `assets/${gameId}-card.png?v=1`;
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
  };
})();
