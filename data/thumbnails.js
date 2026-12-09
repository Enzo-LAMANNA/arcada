// Générateur de jaquettes pixel art détaillées (320x190) pour chaque jeu Arcada
window.renderGameThumbnail = function (canvas, gameId) {
  const W = 320;
  const H = 190;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

  // Fond de base commun
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#070a1c');
  grad.addColorStop(1, '#151238');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (gameId === 'space-invaders') {
    for (let i = 0; i < 45; i++) px((i * 73) % W, (i * 41) % 130, i % 3 ? 2 : 3, i % 3 ? 2 : 3, i % 4 ? '#cbd5f5' : '#38bdf8');
    // Grille synthwave au sol
    ctx.strokeStyle = 'rgba(168,85,247,0.35)';
    for (let y = 138; y < H; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let x = 0; x <= W; x += 32) { ctx.beginPath(); ctx.moveTo(W / 2, 128); ctx.lineTo(x * 1.4 - 64, H); ctx.stroke(); }
    // Aliens détaillés
    const drawAlien = (ax, ay, col) => {
      px(ax + 6, ay, 18, 4, col); px(ax + 2, ay + 4, 26, 8, col);
      px(ax, ay + 12, 30, 6, col); px(ax + 4, ay + 18, 6, 4, col); px(ax + 20, ay + 18, 6, 4, col);
      px(ax + 8, ay + 6, 4, 4, '#070917'); px(ax + 18, ay + 6, 4, 4, '#070917');
    };
    [42, 98, 192, 248].forEach(x => drawAlien(x, 26, '#ff1b7c'));
    [70, 145, 220].forEach(x => drawAlien(x, 58, '#06b6d4'));
    // Bunker + laser + vaisseau
    px(64, 124, 34, 14, '#6ee71b'); px(74, 132, 14, 6, '#070917');
    px(222, 124, 34, 14, '#6ee71b'); px(232, 132, 14, 6, '#070917');
    px(158, 86, 4, 36, '#fef08a');
    px(138, 148, 44, 12, '#0ea5e9'); px(148, 140, 24, 14, '#38bdf8'); px(156, 132, 8, 12, '#e0f2fe');
    px(157, 144, 6, 6, '#ff1b7c'); px(144, 160, 6, 8, '#facc15'); px(170, 160, 6, 8, '#facc15');
  } else if (gameId === 'pacman') {
    px(0, 0, W, H, '#060816');
    // Couloir néon
    px(14, 18, 292, 12, '#1d4ed8'); px(14, 18, 292, 4, '#60a5fa');
    px(14, 160, 292, 12, '#1d4ed8'); px(14, 160, 292, 4, '#60a5fa');
    px(14, 30, 14, 40, '#1d4ed8'); px(292, 30, 14, 40, '#1d4ed8');
    px(14, 120, 14, 40, '#1d4ed8'); px(292, 120, 14, 40, '#1d4ed8');
    // Gommes
    [130, 160, 190].forEach(x => { px(x, 91, 8, 8, '#fde68a'); px(x + 2, 93, 3, 3, '#fff'); });
    px(38, 84, 18, 18, '#6ee71b'); px(42, 88, 6, 6, '#ecfccb');
    // Pac-Man pixel
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.moveTo(92, 95); ctx.arc(92, 95, 24, 0.45, Math.PI * 2 - 0.45); ctx.closePath(); ctx.fill();
    px(92, 80, 5, 5, '#060816');
    // 2 Fantômes
    const ghost = (gx, gy, col) => {
      px(gx + 6, gy, 24, 6, col); px(gx + 2, gy + 6, 32, 8, col); px(gx, gy + 14, 36, 22, col);
      px(gx, gy + 36, 8, 6, col); px(gx + 14, gy + 36, 8, 6, col); px(gx + 28, gy + 36, 8, 6, col);
      px(gx + 6, gy + 14, 9, 10, '#fff'); px(gx + 21, gy + 14, 9, 10, '#fff');
      px(gx + 7, gy + 17, 4, 4, '#090b1c'); px(gx + 22, gy + 17, 4, 4, '#090b1c');
    };
    ghost(214, 74, '#ff1b7c');
    ghost(258, 74, '#06b6d4');
  } else if (gameId === 'snake') {
    // Nouvelle jaquette 100 % pixel art rétro : arène bordée de pierre, damier vert foncé, serpent détaillé, rochers & pomme
    px(0, 0, W, H, '#1e293b');
    for (let x = 0; x < W; x += 16) {
      px(x + 1, 1, 14, 10, '#475569'); px(x + 2, 2, 12, 3, '#64748b');
      px(x + 1, H - 11, 14, 10, '#475569'); px(x + 2, H - 10, 12, 3, '#64748b');
    }
    for (let y = 12; y < H - 12; y += 16) {
      px(1, y + 1, 10, 14, '#475569'); px(2, y + 2, 3, 12, '#64748b');
      px(W - 11, y + 1, 10, 14, '#475569'); px(W - 10, y + 2, 3, 12, '#64748b');
    }
    // Damier pixel art rétro agréable
    for (let y = 12; y < H - 12; y += 20) {
      for (let x = 12; x < W - 12; x += 20) {
        const dark = (((x - 12) / 20) + ((y - 12) / 20)) % 2 === 0;
        px(x, y, 20, 20, dark ? '#112620' : '#163129');
      }
    }
    // Blocs de pierre pixel art
    const stone = (bx, by) => {
      px(bx + 2, by + 2, 16, 16, '#334155');
      px(bx + 3, by + 3, 14, 14, '#64748b');
      px(bx + 4, by + 4, 10, 4, '#94a3b8');
      px(bx + 5, by + 11, 8, 4, '#475569');
    };
    stone(72, 32); stone(92, 32); stone(232, 132); stone(52, 132);
    // Serpent principal pixel art (écailles, queue effilée, tête expressive)
    const segs = [[32,112],[52,112],[72,112],[92,112],[112,112],[112,92],[112,72],[132,72],[152,72],[172,72]];
    segs.forEach(([sx, sy], i) => {
      const isHead = i === segs.length - 1;
      const isTail = i === 0;
      const pad = isTail ? 4 : 1;
      const sz = 20 - pad * 2;
      px(sx + pad, sy + pad, sz, sz, '#14532d');
      px(sx + pad + 1, sy + pad + 1, sz - 2, sz - 2, isHead ? '#4ade80' : (i % 2 ? '#22c55e' : '#16a34a'));
      px(sx + pad + 3, sy + pad + 2, sz - 6, 4, isHead ? '#bbf7d0' : '#86efac');
      if (!isHead && !isTail) px(sx + 8, sy + 9, 4, 4, '#15803d');
    });
    // Yeux + langue fourchue du serpent
    px(180, 74, 5, 5, '#ffffff'); px(183, 76, 2, 2, '#090b1c');
    px(180, 84, 5, 5, '#ffffff'); px(183, 85, 2, 2, '#090b1c');
    px(192, 80, 6, 3, '#ef4444'); px(198, 78, 4, 2, '#ef4444'); px(198, 83, 4, 2, '#ef4444');
    // Petit serpent rival orange en bas à droite
    [[252,52],[272,52],[272,72]].forEach(([sx, sy], i) => {
      px(sx + 2, sy + 2, 16, 16, '#9a3412');
      px(sx + 3, sy + 3, 14, 14, i === 0 ? '#fb923c' : '#f97316');
      px(sx + 5, sy + 4, 8, 3, '#fed7aa');
    });
    px(255, 55, 3, 3, '#090b1c'); px(255, 62, 3, 3, '#090b1c');
    // Pomme pixel art juteuse
    px(222, 80, 16, 18, '#991b1b');
    px(220, 82, 20, 14, '#ef4444');
    px(222, 80, 16, 14, '#ef4444');
    px(224, 83, 5, 5, '#fca5a5');
    px(229, 74, 3, 7, '#78350f');
    px(232, 74, 6, 4, '#4ade80'); px(234, 72, 4, 3, '#86efac');
  } else if (gameId === 'tetris') {
    px(0, 0, W, H, '#080b1d');
    const blk = (bx, by, c, l, d) => {
      px(bx, by, 24, 24, d); px(bx + 2, by + 2, 20, 20, c); px(bx + 2, by + 2, 20, 3, l); px(bx + 2, by + 2, 3, 20, l);
    };
    for (let i = 0; i < 4; i++) blk(72 + i * 24, 152, '#06b6d4', '#67e8f9', '#0e7490');
    blk(168, 152, '#f59e0b', '#fde68a', '#92400e'); blk(192, 152, '#f59e0b', '#fde68a', '#92400e'); blk(192, 128, '#f59e0b', '#fde68a', '#92400e');
    blk(96, 128, '#a855f7', '#d8b4fe', '#6b21a8'); blk(120, 128, '#a855f7', '#d8b4fe', '#6b21a8'); blk(144, 128, '#a855f7', '#d8b4fe', '#6b21a8'); blk(120, 104, '#a855f7', '#d8b4fe', '#6b21a8');
    blk(144, 34, '#facc15', '#fef08a', '#a16207'); blk(168, 34, '#facc15', '#fef08a', '#a16207'); blk(144, 58, '#facc15', '#fef08a', '#a16207'); blk(168, 58, '#facc15', '#fef08a', '#a16207');
    blk(216, 152, '#ff1b7c', '#fda4af', '#9d174d'); blk(216, 128, '#ff1b7c', '#fda4af', '#9d174d'); blk(240, 128, '#ff1b7c', '#fda4af', '#9d174d');
  } else if (gameId === 'platformer') {
    const g2 = ctx.createLinearGradient(0, 0, 0, H);
    g2.addColorStop(0, '#0c0d2e'); g2.addColorStop(1, '#2d1a66');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    px(252, 22, 34, 34, '#fef08a'); px(258, 28, 22, 22, '#fde047');
    px(0, 146, 130, 44, '#45281c'); px(0, 146, 130, 10, '#4ade80');
    px(164, 114, 130, 22, '#45281c'); px(164, 114, 130, 8, '#4ade80');
    // Héros pixel art
    px(56, 108, 22, 28, '#0ea5e9'); px(58, 98, 18, 12, '#fed7aa'); px(54, 92, 24, 8, '#ff1b7c');
    px(68, 102, 4, 4, '#090b1c'); px(58, 136, 8, 10, '#1d4ed8'); px(70, 136, 8, 10, '#1d4ed8');
    // Pièce + portail
    px(196, 82, 16, 18, '#facc15'); px(200, 86, 4, 10, '#fef9c3');
    px(252, 58, 28, 56, '#7c3aed'); px(258, 66, 16, 40, '#c4b5fd'); px(262, 74, 8, 24, '#ffffff');
  } else if (gameId === 'dungeon-rpg') {
    px(0, 0, W, H, '#121533');
    for (let x = 0; x < W; x += 32) px(x + 2, 10, 28, 16, '#273063');
    px(24, 40, 272, 136, '#0d1026');
    // Torche
    px(152, 24, 16, 14, '#f59e0b'); px(156, 20, 8, 10, '#fef08a');
    // Chevalier
    px(64, 86, 36, 42, '#0ea5e9'); px(68, 64, 28, 22, '#e2e8f0'); px(72, 72, 20, 6, '#090b1c');
    px(100, 74, 8, 36, '#e0f2fe'); px(94, 102, 20, 6, '#facc15');
    // Boss violet couronné
    px(206, 76, 48, 52, '#7c3aed'); px(212, 82, 36, 40, '#a855f7');
    px(214, 62, 32, 14, '#facc15'); px(220, 96, 8, 8, '#070917'); px(236, 96, 8, 8, '#070917');
    px(222, 98, 4, 4, '#ff1b7c'); px(238, 98, 4, 4, '#ff1b7c');
  } else if (gameId === 'pong') {
    px(0, 0, W, H, '#070a1b');
    for (let y = 10; y < H; y += 22) px(158, y, 4, 12, '#2a346e');
    px(24, 52, 14, 72, '#06b6d4'); px(26, 56, 4, 64, '#67e8f9');
    px(282, 72, 14, 72, '#ff1b7c'); px(284, 76, 4, 64, '#fda4af');
    px(176, 84, 10, 10, 'rgba(250,204,21,0.3)'); px(190, 88, 12, 12, 'rgba(250,204,21,0.6)');
    px(206, 92, 14, 14, '#facc15'); px(208, 94, 4, 4, '#fef9c3');
    ctx.font = '700 28px Silkscreen, monospace'; ctx.fillStyle = '#06b6d4'; ctx.fillText('5', 112, 42);
    ctx.fillStyle = '#ff1b7c'; ctx.fillText('4', 186, 42);
  } else if (gameId === 'turbo-dash') {
    px(0, 0, W, H, '#0a221c');
    px(70, 0, 180, H, '#171c36');
    for (let y = 0; y < H; y += 20) {
      px(64, y, 6, 10, (y / 20) % 2 ? '#ff1b7c' : '#fff');
      px(250, y, 6, 10, (y / 20) % 2 ? '#ff1b7c' : '#fff');
    }
    for (let y = 8; y < H; y += 34) px(158, y, 4, 18, '#facc15');
    // Voiture joueur + phares
    px(176, 56, 14, 52, 'rgba(250,204,21,0.16)'); px(202, 56, 14, 52, 'rgba(250,204,21,0.16)');
    px(176, 108, 40, 62, '#06b6d4'); px(182, 122, 28, 16, '#090b1c'); px(180, 106, 8, 5, '#fef08a'); px(204, 106, 8, 5, '#fef08a');
    px(186, 170, 8, 14, '#facc15'); px(198, 170, 8, 14, '#38bdf8');
    // Voiture trafic
    px(96, 28, 40, 62, '#ff1b7c'); px(102, 52, 28, 16, '#090b1c'); px(100, 86, 8, 5, '#ef4444'); px(124, 86, 8, 5, '#ef4444');
  } else if (gameId === 'crossy-chicken') {
    // Capture authentique du vrai jeu Poulet Road (assets/crossy-chicken-card.png)
    px(0, 0, W, 46, '#1d6b38'); px(0, 46, W, 62, '#1e2438'); px(0, 108, W, 38, '#0369a1'); px(0, 146, W, 44, '#1d6b38');
    const drawPhoto = (img) => {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, W, H);
    };
    if (!window.__ARCADA_POULET_IMG) {
      const img = new Image();
      img.src = 'assets/crossy-chicken-card.png?v=1';
      window.__ARCADA_POULET_IMG = img;
    }
    const pImg = window.__ARCADA_POULET_IMG;
    if (pImg.complete && pImg.naturalWidth > 0) {
      drawPhoto(pImg);
    } else {
      pImg.addEventListener('load', () => drawPhoto(pImg), { once: true });
    }
  } else if (gameId === 'flappy-bird') {
    const g3 = ctx.createLinearGradient(0, 0, 0, H);
    g3.addColorStop(0, '#0f172a'); g3.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = g3; ctx.fillRect(0, 0, W, H);
    // Tuyaux
    px(210, 0, 44, 58, '#16a34a'); px(204, 48, 56, 14, '#4ade80');
    px(210, 126, 44, 64, '#16a34a'); px(204, 120, 56, 14, '#4ade80');
    // Oiseau détaillé
    px(86, 76, 36, 28, '#facc15'); px(90, 80, 26, 14, '#fef08a');
    px(76, 84, 18, 14, '#f8fafc'); px(120, 88, 14, 8, '#f97316');
    px(108, 80, 10, 10, '#ffffff'); px(114, 83, 4, 4, '#070917');
  } else if (gameId === 'chess') {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) px(52 + c * 36, 23 + r * 36, 36, 36, (r + c) % 2 ? '#1e293b' : '#334155');
    // Roi blanc + Reine rose
    px(100, 32, 12, 4, '#facc15'); px(104, 28, 4, 12, '#facc15'); px(96, 40, 20, 18, '#f8fafc'); px(92, 56, 28, 6, '#cbd5e1');
    px(168, 98, 24, 22, '#ff1b7c'); px(166, 92, 6, 8, '#facc15'); px(177, 90, 6, 10, '#facc15'); px(188, 92, 6, 8, '#facc15');
    px(164, 120, 32, 6, '#9d174d');
  } else if (gameId === 'checkers') {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) px(52 + c * 36, 23 + r * 36, 36, 36, (r + c) % 2 ? '#171d3d' : '#2c3566');
    const disc = (dx, dy, c, l, crown) => {
      px(dx, dy, 28, 28, c); px(dx + 4, dy + 4, 20, 20, l);
      if (crown) px(dx + 8, dy + 9, 12, 10, '#facc15');
    };
    disc(92, 27, '#be185d', '#ff1b7c', false);
    disc(164, 63, '#be185d', '#ff1b7c', true);
    disc(128, 99, '#0e7490', '#06b6d4', true);
    disc(200, 135, '#0e7490', '#06b6d4', false);
  } else if (gameId === 'hangman') {
    px(44, 154, 106, 8, '#94a3c4'); px(64, 28, 10, 126, '#94a3c4'); px(64, 28, 76, 10, '#94a3c4');
    px(130, 38, 6, 22, '#facc15'); px(118, 60, 30, 28, '#38bdf8'); px(124, 68, 5, 5, '#090b1c'); px(137, 68, 5, 5, '#090b1c');
    px(130, 88, 6, 34, '#38bdf8'); px(114, 98, 38, 6, '#38bdf8');
    ctx.font = '700 22px Silkscreen, monospace'; ctx.fillStyle = '#ff1b7c'; ctx.fillText('A _ C A D A', 156, 128);
    ctx.font = '700 11px Silkscreen, monospace'; ctx.fillStyle = '#6ee71b'; ctx.fillText('FR / EN', 188, 70);
  } else if (gameId === 'sudoku') {
    px(85, 20, 150, 150, '#101533');
    for (let i = 0; i <= 3; i++) {
      px(85 + i * 50, 20, 3, 153, '#38bdf8');
      px(85, 20 + i * 50, 153, 3, '#38bdf8');
    }
    ctx.font = '700 24px Silkscreen, monospace';
    ctx.fillStyle = '#facc15'; ctx.fillText('9', 102, 54);
    ctx.fillStyle = '#6ee71b'; ctx.fillText('4', 152, 104);
    ctx.fillStyle = '#ff1b7c'; ctx.fillText('7', 202, 154);
    ctx.fillStyle = '#c4b5fd'; ctx.fillText('2', 202, 54);
    ctx.fillStyle = '#38bdf8'; ctx.fillText('5', 102, 154);
  } else if (gameId === 'breakout') {
    const cols = ['#ff1b7c', '#f59e0b', '#facc15', '#6ee71b', '#06b6d4'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        px(24 + c * 46, 20 + r * 18, 42, 13, cols[(r + c) % cols.length]);
        px(26 + c * 46, 22 + r * 18, 38, 3, 'rgba(255,255,255,0.35)');
      }
    }
    px(154, 118, 12, 12, '#facc15');
    px(110, 156, 100, 14, '#06b6d4'); px(114, 158, 92, 4, '#67e8f9');
  } else if (gameId === '2048') {
    const tiles = [
      [82, 24, '#3b82f6', '16'], [164, 24, '#a855f7', '64'],
      [82, 104, '#f59e0b', '512'], [164, 104, '#facc15', '2048']
    ];
    tiles.forEach(([x, y, c, t]) => {
      px(x, y, 74, 70, c); px(x + 4, y + 4, 66, 6, 'rgba(255,255,255,0.28)');
      ctx.font = '700 18px Silkscreen, monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = t === '2048' ? '#090b1c' : '#ffffff';
      ctx.fillText(t, x + 37, y + 44);
    });
    ctx.textAlign = 'left';
  } else if (gameId === 'dino-runner') {
    px(0, 146, W, 4, '#94a3c4');
    px(48, 86, 30, 34, '#6ee71b'); px(62, 66, 28, 24, '#6ee71b'); px(78, 72, 6, 6, '#070917');
    px(52, 120, 10, 26, '#22c55e'); px(68, 120, 10, 26, '#22c55e');
    // Cactus
    px(228, 96, 16, 50, '#ff1b7c'); px(214, 110, 14, 10, '#ff1b7c'); px(244, 104, 14, 10, '#ff1b7c');
    // Ptérodactyle
    px(170, 44, 34, 10, '#38bdf8'); px(180, 32, 14, 14, '#38bdf8');
  } else if (gameId === 'asteroids') {
    // JUPITER 2011 — 100 % pixel art spatial : planète Jupiter, vaisseau, cailloux et clé méchante !
    px(0, 0, W, H, '#060816');
    for (let i = 0; i < 55; i++) {
      const sx = (i * 79 + 13) % W, sy = (i * 47 + 7) % H;
      px(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2, i % 4 === 0 ? '#fef08a' : (i % 3 === 0 ? '#93c5fd' : '#cbd5e1'));
    }
    // Planète Jupiter pixelisée en fond (haut gauche)
    const jcx = 56, jcy = 56, jr = 44;
    for (let dy = -jr; dy <= jr; dy += 4) {
      const hw = Math.floor(Math.sqrt(Math.max(0, jr * jr - dy * dy)) / 4) * 4;
      if (hw <= 0) continue;
      const band = Math.floor((dy + jr) / 8) % 5;
      const col = ['#9a3412', '#d97706', '#f59e0b', '#fde68a', '#b45309'][band];
      px(jcx - hw, jcy + dy, hw * 2, 4, col);
    }
    // Grande Tache Rouge de Jupiter
    px(jcx + 4, jcy + 10, 20, 10, '#dc2626'); px(jcx + 8, jcy + 12, 12, 6, '#f97316');
    // Cailloux / Astéroïdes pixel art avec cratères
    const rock = (rx, ry, s) => {
      px(rx + 6, ry, s - 12, s, '#475569'); px(rx, ry + 6, s, s - 12, '#475569');
      px(rx + 6, ry + 2, s - 14, s - 6, '#64748b'); px(rx + 2, ry + 6, s - 6, s - 14, '#64748b');
      px(rx + 8, ry + 4, s - 18, 6, '#94a3b8');
      px(rx + 12, ry + 14, 8, 8, '#334155'); px(rx + s - 18, ry + s - 18, 6, 6, '#334155');
    };
    rock(24, 120, 44); rock(234, 114, 48);
    // Clé méchante pixel art en haut à droite (corps doré/rouge, yeux fâchés, dents)
    const kx = 216, ky = 30;
    px(kx, ky + 6, 26, 26, '#991b1b'); px(kx + 3, ky + 9, 20, 20, '#ef4444');
    px(kx + 6, ky + 12, 14, 14, '#facc15');
    // Yeux méchants froncés sur l'anneau de la clé
    px(kx + 7, ky + 15, 5, 4, '#090b1c'); px(kx + 14, ky + 15, 5, 4, '#090b1c');
    px(kx + 9, ky + 16, 2, 2, '#ef4444'); px(kx + 15, ky + 16, 2, 2, '#ef4444');
    px(kx + 7, ky + 13, 6, 2, '#7f1d1d'); px(kx + 13, ky + 13, 6, 2, '#7f1d1d');
    // Tige + dents pointues de la clé
    px(kx + 26, ky + 15, 36, 8, '#ca8a04'); px(kx + 26, ky + 16, 36, 4, '#facc15');
    px(kx + 42, ky + 23, 6, 10, '#ef4444'); px(kx + 54, ky + 23, 6, 12, '#ef4444');
    // Vaisseau spatial pixel art au centre (plus de simple flèche !)
    const sx = 148, sy = 88;
    // Flamme réacteur pixelisée
    px(sx + 6, sy + 42, 12, 10, '#f97316'); px(sx + 9, sy + 42, 6, 16, '#facc15'); px(sx + 10, sy + 42, 4, 6, '#ffffff');
    // Ailes
    px(sx - 10, sy + 24, 44, 12, '#1d4ed8'); px(sx - 6, sy + 20, 36, 14, '#38bdf8');
    px(sx - 10, sy + 22, 6, 16, '#ef4444'); px(sx + 28, sy + 22, 6, 16, '#ef4444');
    // Fuselage + cockpit cyan
    px(sx + 4, sy + 4, 16, 38, '#cbd5e1'); px(sx + 8, sy - 4, 8, 10, '#f8fafc');
    px(sx + 8, sy + 12, 8, 12, '#0284c7'); px(sx + 9, sy + 13, 4, 6, '#7dd3fc');
    // Tir laser
    px(sx + 10, sy - 26, 4, 16, '#6ee71b'); px(sx + 11, sy - 24, 2, 12, '#ffffff');
    // Titre arcade discret
    ctx.font = '700 12px Silkscreen, monospace'; ctx.fillStyle = '#fef08a';
    ctx.fillText('JUPITER 2011', 98, 178);
  } else if (gameId === 'roboulon') {
    // Sol d'usine pixel art
    for (let x = 20; x < 300; x += 40) px(x, 124, 36, 36, '#1f2859');
    // Pont néon cyan déployé
    px(140, 124, 36, 36, '#0e7490');
    px(144, 130, 28, 6, '#06b6d4'); px(144, 144, 28, 6, '#06b6d4');
    // Bouton interrupteur cyan
    px(106, 132, 24, 20, '#06b6d4'); px(112, 136, 12, 12, '#090b1c');
    // Robot bleu détaillé à gauche
    px(44, 62, 4, 14, '#94a3c4'); px(41, 56, 10, 8, '#ff1b7c');
    px(26, 76, 40, 42, '#0284c7'); px(30, 80, 32, 34, '#38bdf8');
    px(34, 86, 24, 14, '#090b1c'); px(39, 90, 6, 6, '#6ee71b'); px(50, 90, 6, 6, '#6ee71b');
    px(24, 118, 16, 10, '#0f172a'); px(52, 118, 16, 10, '#0f172a');
    // Laser rose désactivé en fond
    px(184, 52, 8, 56, '#475569'); px(192, 66, 28, 4, '#ff1b7c'); px(192, 88, 28, 4, '#ff1b7c');
    // Boulon doré brillant à droite
    px(236, 72, 44, 44, 'rgba(250,204,21,0.18)');
    px(246, 76, 24, 36, '#ca8a04'); px(240, 82, 36, 24, '#ca8a04');
    px(248, 80, 20, 28, '#facc15'); px(244, 84, 28, 20, '#facc15');
    px(253, 89, 10, 10, '#1f2859');
    // Flèches de code en haut
    ctx.font = '700 14px Silkscreen, monospace';
    ctx.fillStyle = '#7dd3fc'; ctx.fillText('→ → ⚡ →', 86, 36);
  } else if (gameId === 'piano-tiles') {
    for (let i = 0; i < 4; i++) px(40 + i * 60, 0, 58, H, i % 2 ? '#0e1330' : '#0b0f26');
    px(40, 140, 240, 4, '#38bdf8');
    px(46, 22, 46, 52, '#ff1b7c'); px(106, 76, 46, 52, '#06b6d4');
    px(166, 12, 46, 52, '#6ee71b'); px(226, 98, 46, 52, '#facc15');
    ctx.font = '700 16px Silkscreen, monospace'; ctx.fillStyle = '#090b1c'; ctx.textAlign = 'center';
    ctx.fillText('←', 69, 54); ctx.fillText('↓', 129, 108); ctx.fillText('↑', 189, 44); ctx.fillText('→', 249, 130);
    ctx.textAlign = 'left';
  } else if (gameId === 'horror-terminal') {
    px(0, 0, W, H, '#030306');
    for (let i = 0; i < 120; i++) px((i * 89) % W, (i * 53) % H, 3, 2, 'rgba(180,180,190,0.16)');
    // Yeux rouges + texte terminal
    px(86, 56, 48, 20, '#dc2626'); px(186, 56, 48, 20, '#dc2626');
    px(106, 62, 10, 8, '#fef08a'); px(206, 62, 10, 8, '#fef08a');
    ctx.font = '700 18px Silkscreen, monospace'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ef4444'; ctx.fillText('VOID.EXE // CODE?', 160, 144);
    ctx.textAlign = 'left';
  } else if (gameId === 'jetpack-joyride') {
    // JETPACK ÉVASION — Affiche pixel art inspirée directement du labo blindé (plafond/sol en perspective, rails chanfreinés, porte néon verte, grille d'aération, Méca-Rouge & orbe zapper)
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
    // 1. Mur d'acier ombré avec tramage (foncé en haut, reflet vert du sol en bas)
    px(0, CY, W, FY - CY, '#2d3b52');
    px(0, CY, W, 46, '#232f42');
    ditherT(0, CY + 42, W, 12, '#2d3b52');
    px(0, FY - 44, W, 44, '#364f54');
    ditherT(0, FY - 52, W, 12, '#364f54');
    // Lueur douce tramée remontant des grilles vertes du sol (sans dômes brusques)
    px(0, FY - 24, W, 24, 'rgba(74,222,128,0.12)');
    ditherT(0, FY - 42, W, 18, 'rgba(74,222,128,0.12)');

    // Jointures de tôles + rivets
    px(0, CY + 60, W, 2, '#182130'); px(0, CY + 62, W, 1, '#475569');
    px(164, CY, 2, FY - CY, '#182130'); px(166, CY, 1, FY - CY, '#475569');
    rivetT(94, CY + 12); rivetT(154, CY + 12); rivetT(174, CY + 12); rivetT(292, CY + 12);
    rivetT(94, CY + 52); rivetT(154, CY + 52); rivetT(174, CY + 68); rivetT(292, CY + 68);

    // 2. Rails chanfreinés haut & bas + pilier droit (AVANT la porte pour montrer son seuil jaune/noir !)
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

    // 3. Bande néon verte horizontale qui contourne la porte blindée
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

    // 4. Porte blindée trapézoïdale à gauche avec noyaux verts lumineux + bande jaune/noir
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
    // Seuil jaune/noir diagonal bien visible !
    px(dcx - 28, FY - 8, 56, 8, '#111827');
    for (let x = 2; x < 52; x += 8) {
      for (let r = 0; r < 6; r++) px(dcx - 28 + x + Math.floor(r / 2), FY - 7 + r, 4, 1, '#eab308');
    }

    // 5. Grille d'aération métallique rivetée + applique orange douce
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

    // 6. Plafond & sol en perspective 3D (avec dalles inclinées & grilles vertes lumineuses!)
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

    // 7. Orbes Zapper argent & cœur doré (exacte photo 2!) + éclair doré fin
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

    // 8. Pièces d'or rondes bien dégagées en arc haut-droite
    const coinRows = ['..KKKK..','.KLLGGK.','KLWGGDGK','KLGDDGGK','KGGDDGDK','.KGGDDK.','..KKKK..'];
    const coinPal = { K: '#451a03', D: '#ca8a04', G: '#facc15', L: '#fef08a', W: '#ffffff' };
    [[148, 44], [170, 38], [192, 38], [214, 44]].forEach(([cx, cy]) => drawSprT(coinRows, coinPal, cx, cy, 2));

    // 9. MÉCA-ROUGE BLINDÉ EN PLEIN VOL (EXACTEMENT COMME SUR LA PHOTO 2 !)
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

    // 10. Bot posé avec sa chope de bière au sol à droite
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

    // Bandeau titre net
    ctx.font = '700 12px Silkscreen, monospace';
    ctx.fillStyle = '#090d18'; ctx.fillText('JETPACK ÉVASION', 11, 183);
    ctx.fillStyle = '#fef08a'; ctx.fillText('JETPACK ÉVASION', 10, 182);
  } else if (gameId === 'rc-racing') {
    // Circuit pixel art + Voiture BLEUE + Voiture ROUGE + COUPE dorée au centre !
    px(0, 0, W, H, '#0f291c');
    // Piste en bas avec damier rouge/blanc
    px(0, 114, W, 62, '#1e2444');
    for (let x = 0; x < W; x += 20) {
      px(x, 108, 10, 6, '#ef4444'); px(x + 10, 108, 10, 6, '#ffffff');
      px(x, 176, 10, 6, '#ef4444'); px(x + 10, 176, 10, 6, '#ffffff');
    }
    for (let x = 14; x < W; x += 36) px(x, 143, 18, 4, 'rgba(255,255,255,0.35)');
    // Voiture BLEUE (gauche)
    px(26, 122, 62, 24, '#0e7490'); px(30, 125, 54, 18, '#06b6d4'); px(34, 132, 46, 4, '#ffffff');
    px(52, 127, 16, 14, '#090b1c'); px(84, 122, 6, 24, '#67e8f9');
    px(32, 118, 14, 5, '#070917'); px(64, 118, 14, 5, '#070917');
    px(32, 145, 14, 5, '#070917'); px(64, 145, 14, 5, '#070917');
    // Voiture ROUGE (droite)
    px(230, 140, 62, 24, '#991b1b'); px(234, 143, 54, 18, '#ef4444'); px(238, 150, 46, 4, '#facc15');
    px(256, 145, 16, 14, '#090b1c'); px(288, 140, 6, 24, '#fca5a5');
    px(236, 136, 14, 5, '#070917'); px(268, 136, 14, 5, '#070917');
    px(236, 163, 14, 5, '#070917'); px(268, 163, 14, 5, '#070917');
    // COUPE / TROPHÉE DORÉ au centre en haut
    px(130, 18, 60, 78, 'rgba(250,204,21,0.12)');
    px(140, 22, 40, 34, '#facc15'); px(144, 26, 12, 24, '#fef9c3');
    px(130, 26, 10, 20, '#ca8a04'); px(180, 26, 10, 20, '#ca8a04'); // anses
    px(154, 56, 12, 16, '#ca8a04');
    px(140, 72, 40, 10, '#facc15'); px(134, 82, 52, 8, '#78350f');
    ctx.font = '700 11px Silkscreen, monospace'; ctx.fillStyle = '#fef08a'; ctx.textAlign = 'center';
    ctx.fillText('★ MIEUX NOTÉ ★', 160, 104);
    ctx.textAlign = 'left';
  } else if (gameId === 'dig-dug') {
    // Ciel + herbe + 4 strates souterraines riches
    px(0, 0, W, 32, '#38bdf8'); px(0, 26, W, 8, '#22c55e');
    px(0, 34, W, 38, '#b45309'); px(0, 72, W, 40, '#9a3412'); px(0, 112, W, 40, '#7c2d12'); px(0, 152, W, 38, '#451a03');
    // Tunnels creusés + ombres internes
    px(138, 34, 40, 96, '#140b06'); px(44, 88, 234, 42, '#140b06');
    px(142, 34, 32, 92, '#21130b'); px(48, 92, 226, 34, '#21130b');
    // Fossile & cristaux dans la terre
    px(26, 158, 12, 12, '#e2e8f0'); px(29, 161, 6, 6, '#94a3b8');
    px(270, 154, 10, 16, '#38bdf8'); px(282, 160, 8, 12, '#7dd3fc');
    // Rocher fissuré
    px(64, 42, 34, 28, '#64748b'); px(68, 46, 22, 18, '#94a3b8'); px(74, 52, 10, 3, '#334155');
    // Dig Dug + lampe halo + pompe
    ctx.fillStyle = 'rgba(250,204,21,0.16)'; ctx.beginPath(); ctx.arc(158, 108, 36, 0, Math.PI * 2); ctx.fill();
    px(148, 92, 18, 14, '#f8fafc'); px(152, 96, 12, 6, '#fed7aa'); px(160, 97, 3, 3, '#090b1c');
    px(146, 106, 22, 16, '#38bdf8'); px(148, 122, 7, 6, '#e11d48'); px(159, 122, 7, 6, '#e11d48');
    px(168, 108, 46, 4, '#facc15'); // tuyau de pompe
    // Pooka gonflé rouge à lunettes
    px(214, 90, 32, 32, '#ef4444'); px(218, 86, 24, 40, '#ef4444'); px(210, 96, 40, 20, '#ef4444');
    px(218, 98, 24, 10, '#facc15'); px(222, 100, 6, 6, '#fff'); px(232, 100, 6, 6, '#fff');
    px(224, 102, 3, 3, '#090b1c'); px(234, 102, 3, 3, '#090b1c');
    // Fygar vert à gauche
    px(62, 98, 28, 22, '#22c55e'); px(66, 92, 14, 8, '#4ade80'); px(90, 104, 18, 8, '#f97316'); px(102, 106, 12, 4, '#fef08a');
  } else if (gameId === 'qbert') {
    for (let i = 0; i < 45; i++) px((i * 67) % W, (i * 37) % H, 2, 2, i % 3 ? '#e2e8f0' : '#a855f7');
    const drawCube = (cx, cy, topCol) => {
      ctx.fillStyle = topCol;
      ctx.beginPath(); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx + 24, cy); ctx.lineTo(cx, cy + 14); ctx.lineTo(cx - 24, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath(); ctx.moveTo(cx - 24, cy); ctx.lineTo(cx, cy + 14); ctx.lineTo(cx, cy + 36); ctx.lineTo(cx - 24, cy + 22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath(); ctx.moveTo(cx + 24, cy); ctx.lineTo(cx, cy + 14); ctx.lineTo(cx, cy + 36); ctx.lineTo(cx + 24, cy + 22); ctx.closePath(); ctx.fill();
    };
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c <= r; c++) {
        const cx = 160 + (c - r / 2) * 48;
        const cy = 44 + r * 32;
        drawCube(cx, cy, (r < 2 || (r === 2 && c === 1)) ? '#facc15' : '#3b82f6');
      }
    }
    // Disques volants arc-en-ciel
    px(44, 86, 26, 8, '#ff1b7c'); px(48, 88, 18, 4, '#facc15');
    px(250, 86, 26, 8, '#06b6d4'); px(254, 88, 18, 4, '#6ee71b');
    // Q*bert orange avec trompe
    px(148, 18, 22, 20, '#f97316'); px(166, 24, 12, 8, '#fb923c');
    px(153, 22, 5, 6, '#fff'); px(161, 22, 5, 6, '#fff');
    px(155, 24, 2, 3, '#090b1c'); px(163, 24, 2, 3, '#090b1c');
    px(152, 38, 4, 8, '#ea580c'); px(162, 38, 4, 8, '#ea580c');
    // Coily violet en bas à droite
    px(200, 118, 18, 18, '#a855f7'); px(204, 122, 4, 4, '#fff'); px(211, 122, 4, 4, '#fff');
    px(204, 136, 10, 12, '#7e22ce');
  } else if (gameId === 'burgertime') {
    // Carrelage de cuisine
    for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) px(x, y, 15, 15, ((x + y) / 16) % 2 ? '#1e293b' : '#243247');
    // Plateformes + échelles
    [52, 108, 162].forEach(y => { px(16, y, 288, 8, '#06b6d4'); px(16, y, 288, 3, '#67e8f9'); });
    [36, 146, 266].forEach(x => {
      px(x, 52, 4, 110, '#cbd5e1'); px(x + 14, 52, 4, 110, '#cbd5e1');
      for (let ry = 60; ry < 160; ry += 12) px(x + 4, ry, 10, 3, '#94a3b8');
    });
    // Burger géant empilé (pain sésame, salade, fromage, steak, pain bas)
    px(174, 34, 78, 16, '#f59e0b'); px(180, 30, 66, 8, '#fbbf24');
    px(188, 34, 4, 3, '#fef3c7'); px(208, 32, 4, 3, '#fef3c7'); px(228, 35, 4, 3, '#fef3c7');
    px(172, 90, 82, 10, '#22c55e'); px(176, 98, 74, 8, '#facc15');
    px(174, 142, 78, 12, '#7c2d12'); px(178, 154, 70, 8, '#f59e0b');
    // Assiette
    px(164, 172, 98, 8, '#f8fafc');
    // Chef Peter Pepper à gauche
    px(78, 72, 22, 12, '#ffffff'); px(82, 64, 14, 10, '#f8fafc');
    px(81, 84, 16, 10, '#fed7aa'); px(80, 94, 18, 14, '#ffffff');
    // M. Saucisse en bas
    px(84, 134, 16, 26, '#ef4444'); px(80, 140, 24, 12, '#facc15'); px(87, 138, 4, 4, '#fff'); px(93, 138, 4, 4, '#fff');
  } else if (gameId === 'joust') {
    const gj = ctx.createLinearGradient(0, 0, 0, H);
    gj.addColorStop(0, '#12081a'); gj.addColorStop(0.75, '#3b0d14'); gj.addColorStop(1, '#ea580c');
    ctx.fillStyle = gj; ctx.fillRect(0, 0, W, H);
    // Fosse de lave bouillonnante
    px(0, 162, W, 28, '#ea580c'); px(0, 162, W, 8, '#facc15');
    [34, 108, 198, 272].forEach(x => px(x, 158, 14, 6, '#fef08a'));
    // Plateformes rocheuses
    px(18, 118, 110, 16, '#57534e'); px(18, 118, 110, 5, '#a8a29e');
    px(192, 108, 110, 16, '#57534e'); px(192, 108, 110, 5, '#a8a29e');
    // Chevalier joueur sur autruche (plus haut à gauche)
    px(64, 58, 28, 16, '#facc15'); px(86, 44, 8, 18, '#fef08a'); px(92, 44, 8, 6, '#f59e0b');
    px(70, 44, 16, 16, '#38bdf8'); px(74, 38, 10, 8, '#e0f2fe');
    px(86, 52, 42, 4, '#f8fafc'); // lance
    // Chevalier ennemi rouge (plus bas à droite)
    px(214, 72, 28, 16, '#22c55e'); px(208, 60, 8, 16, '#4ade80');
    px(218, 58, 16, 16, '#ef4444'); px(220, 52, 10, 8, '#fca5a5');
    px(178, 66, 42, 4, '#fda4af');
    // Étincelles au choc
    px(148, 54, 10, 10, '#fef08a'); px(140, 46, 6, 6, '#f97316'); px(162, 62, 6, 6, '#facc15');
  } else if (gameId === 'missile-command') {
    const gm = ctx.createLinearGradient(0, 0, 0, H);
    gm.addColorStop(0, '#05081a'); gm.addColorStop(0.7, '#1e1b4b'); gm.addColorStop(1, '#311b47');
    ctx.fillStyle = gm; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) px((i * 71) % W, (i * 29) % 105, 2, 2, '#e2e8f0');
    // Traînées de missiles ennemis
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(48, 0); ctx.lineTo(136, 78); ctx.moveTo(234, 0); ctx.lineTo(192, 92); ctx.moveTo(180, 0); ctx.lineTo(258, 128); ctx.stroke();
    // Contre-missile cyan + explosions lumineuses
    ctx.strokeStyle = '#38bdf8'; ctx.beginPath(); ctx.moveTo(160, 162); ctx.lineTo(136, 78); ctx.stroke();
    ctx.fillStyle = 'rgba(250,204,21,0.3)'; ctx.beginPath(); ctx.arc(136, 78, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(136, 78, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.arc(136, 78, 10, 0, Math.PI * 2); ctx.fill();
    // Viseur
    ctx.strokeStyle = '#6ee71b'; ctx.lineWidth = 2;
    ctx.strokeRect(182, 82, 20, 20); px(191, 76, 2, 32, '#6ee71b'); px(176, 91, 32, 2, '#6ee71b');
    // Sol + 6 villes + 3 bases
    px(0, 162, W, 28, '#4c1d95'); px(0, 162, W, 4, '#a855f7');
    [42, 78, 114, 204, 240, 276].forEach(cx => {
      px(cx - 10, 148, 8, 14, '#38bdf8'); px(cx - 2, 142, 8, 20, '#0ea5e9'); px(cx + 6, 150, 6, 12, '#7dd3fc');
    });
    [14, 160, 306].forEach(bx => { px(bx - 14, 154, 28, 10, '#facc15'); px(bx - 6, 148, 12, 8, '#fef08a'); });
  } else if (gameId === 'tempest') {
    px(0, 0, W, H, '#040615');
    for (let i = 0; i < 40; i++) px((i * 83) % W, (i * 47) % H, 2, 2, '#94a3b8');
    // Tunnel 3D octogonal en perspective néon
    const cx = 160, cy = 95, n = 12;
    const outer = [], inner = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      outer.push([cx + Math.cos(a) * 118, cy + Math.sin(a) * 78]);
      inner.push([cx + Math.cos(a) * 28, cy + Math.sin(a) * 18]);
    }
    ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      ctx.beginPath(); ctx.moveTo(outer[i][0], outer[i][1]); ctx.lineTo(inner[i][0], inner[i][1]); ctx.stroke();
    }
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
    ctx.beginPath(); outer.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 2;
    ctx.beginPath(); inner.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
    // Couloir actif + laser + Flipper rouge
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(160, 173); ctx.lineTo(160, 113); ctx.stroke();
    px(146, 160, 28, 16, '#facc15'); px(152, 152, 16, 10, '#fef08a');
    px(150, 118, 20, 12, '#ff1b7c'); px(208, 86, 16, 14, '#6ee71b');
  } else if (gameId === 'paperboy') {
    // Pelouse, trottoir, route en diagonale/bandes propres
    px(0, 0, 120, H, '#22c55e'); px(120, 0, 48, H, '#cbd5e1'); px(168, 0, 152, H, '#334155');
    for (let y = 12; y < H; y += 34) px(240, y, 6, 18, '#facc15');
    // Maison abonné lumineuse + boîte aux lettres
    px(12, 22, 86, 76, '#fef3c7'); px(6, 14, 98, 18, '#dc2626');
    px(26, 44, 24, 24, '#38bdf8'); px(60, 48, 22, 48, '#92400e');
    px(108, 66, 16, 12, '#ef4444'); px(114, 78, 4, 18, '#78350f');
    // Journal lancé en arc vers la boîte aux lettres
    px(130, 74, 16, 10, '#ffffff'); px(133, 77, 10, 3, '#334155');
    // Cycliste Paperboy
    px(146, 114, 10, 28, '#090b1c'); px(140, 104, 22, 18, '#2563eb');
    px(144, 92, 14, 12, '#fed7aa'); px(142, 88, 18, 6, '#ef4444');
    // Voiture sur la route
    px(208, 116, 54, 48, '#f59e0b'); px(216, 124, 38, 16, '#0ea5e9');
    px(212, 160, 12, 6, '#fef08a'); px(246, 160, 12, 6, '#fef08a');
  } else if (gameId === 'tapper') {
    // Nouvelle jaquette TAPPER 100 % pixel art : saloon chaleureux, néon doré, barman détaillé, chopes mousseuses & cowboys
    px(0, 0, W, H, '#231109');
    // Lambris bois chauds en fond
    for (let x = 0; x < W; x += 24) px(x, 0, 22, H, x % 48 === 0 ? '#2f160b' : '#28130a');
    // Enseigne lumineuse SALOON en haut
    px(92, 6, 136, 24, '#451a03'); px(94, 8, 132, 20, '#1c0a04');
    px(92, 6, 136, 2, '#facc15'); px(92, 28, 136, 2, '#facc15');
    ctx.font = '700 12px Silkscreen, monospace'; ctx.fillStyle = '#fde047'; ctx.textAlign = 'center';
    ctx.fillText('★ SALOON ★', 160, 23); ctx.textAlign = 'left';
    // Lampes suspendues chaleureuses
    [48, 272].forEach((lx) => {
      px(lx, 0, 2, 14, '#78350f'); px(lx - 8, 14, 18, 6, '#b45309');
      px(lx - 5, 20, 12, 4, '#fef08a');
      px(lx - 14, 24, 30, 14, 'rgba(250,204,21,0.12)');
    });
    // Étagère à bouteilles colorées
    px(16, 40, 288, 6, '#78350f'); px(16, 40, 288, 2, '#b45309');
    [28, 44, 60, 82, 100, 118, 198, 216, 236, 256, 274].forEach((bx, i) => {
      const c = ['#22c55e', '#f59e0b', '#ef4444', '#38bdf8'][i % 4];
      px(bx + 2, 24, 4, 6, '#e2e8f0'); px(bx, 30, 8, 10, c); px(bx + 1, 32, 2, 6, 'rgba(255,255,255,0.45)');
    });
    // 2 grands comptoirs en bois acajou vernis + tireuses dorées
    [104, 160].forEach((y) => {
      px(14, y, 252, 18, '#78350f');
      px(14, y, 252, 6, '#d97706');
      px(14, y, 252, 2, '#fde68a');
      px(14, y + 14, 252, 4, '#451a03');
      // Fût & tireuse dorée à droite
      px(266, y - 20, 38, 38, '#5c280a'); px(270, y - 16, 30, 30, '#92400e');
      px(266, y - 10, 38, 3, '#cbd5e1'); px(266, y + 6, 38, 3, '#cbd5e1');
      px(278, y - 30, 10, 14, '#facc15'); px(280, y - 34, 6, 4, '#fef08a');
      px(272, y - 22, 8, 4, '#fbbf24');
    });
    // Barman pixel art soigné (moustache, nœud papillon rouge, tablier blanc, bras tendu)
    const bx = 232, by = 60;
    px(bx + 4, by, 16, 6, '#1c1917'); // cheveux
    px(bx + 4, by + 6, 16, 12, '#fed7aa'); // visage
    px(bx + 6, by + 9, 3, 3, '#090b1c'); px(bx + 13, by + 9, 3, 3, '#090b1c'); // yeux
    px(bx + 5, by + 14, 14, 3, '#451a03'); // moustache
    px(bx + 2, by + 18, 20, 26, '#f8fafc'); // chemise blanche
    px(bx + 8, by + 20, 8, 5, '#ef4444'); // nœud papillon
    px(bx + 4, by + 26, 16, 18, '#e2e8f0'); // tablier
    px(bx - 8, by + 22, 12, 6, '#f8fafc'); px(bx - 12, by + 22, 5, 6, '#fed7aa'); // bras qui lance la chope
    // Chopes de bière mousseuses détaillées qui glissent avec traînée de vitesse
    const mug = (mx, my) => {
      px(mx + 22, my + 6, 12, 2, 'rgba(255,255,255,0.45)');
      px(mx + 24, my + 12, 8, 2, 'rgba(255,255,255,0.35)');
      px(mx, my + 2, 18, 20, '#b45309');
      px(mx + 2, my + 4, 14, 16, '#f59e0b');
      px(mx + 4, my + 5, 4, 12, '#fde047'); // reflet doré
      px(mx + 18, my + 6, 5, 10, '#f59e0b'); px(mx + 18, my + 8, 3, 6, '#231109'); // anse
      // Mousse blanche débordante
      px(mx - 2, my - 3, 22, 7, '#ffffff');
      px(mx + 2, my - 6, 12, 4, '#ffffff');
      px(mx + 2, my + 4, 4, 5, '#ffffff');
    };
    mug(168, 82);
    mug(120, 138);
    // Clients cowboys pixel art à gauche (chapeaux + gilets)
    const cowboy = (cx, cy, hatCol, shirtCol) => {
      px(cx - 4, cy + 4, 28, 4, hatCol); px(cx + 2, cy - 4, 16, 8, hatCol); // chapeau
      px(cx + 4, cy + 8, 12, 12, '#fed7aa'); // tête
      px(cx + 12, cy + 11, 3, 3, '#090b1c'); // œil
      px(cx + 1, cy + 20, 18, 24, shirtCol); // veste
      px(cx + 18, cy + 24, 10, 5, shirtCol); px(cx + 26, cy + 24, 5, 5, '#fed7aa'); // main tendue
    };
    cowboy(34, 60, '#78350f', '#0284c7');
    cowboy(48, 116, '#991b1b', '#db2777');
  } else if (gameId === 'bubble-bobble') {
    // Caverne de cristal & ruines moussues
    const gb = ctx.createLinearGradient(0, 0, 0, H);
    gb.addColorStop(0, '#0c1438'); gb.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = gb; ctx.fillRect(0, 0, W, H);
    px(0, 0, 18, H, '#312e81'); px(W - 18, 0, 18, H, '#312e81');
    px(18, 162, 284, 28, '#3730a3'); px(18, 162, 284, 6, '#4ade80');
    px(64, 114, 192, 14, '#4338ca'); px(64, 114, 192, 4, '#4ade80');
    // Petit dragon vert Bub
    px(54, 128, 30, 32, '#22c55e'); px(46, 134, 10, 18, '#4ade80'); px(80, 136, 12, 14, '#86efac');
    px(66, 134, 6, 6, '#fff'); px(69, 136, 3, 3, '#090b1c');
    px(56, 122, 6, 6, '#facc15'); px(64, 122, 6, 6, '#facc15');
    // Bulles translucides irisées avec ennemi capturé + cerise
    const bubble = (bx, by, r, innerCol) => {
      ctx.fillStyle = 'rgba(56,189,248,0.28)'; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 3; ctx.stroke();
      px(bx - r / 2, by - r / 2, 6, 6, '#ffffff');
      if (innerCol) { px(bx - 8, by - 8, 16, 16, innerCol); px(bx - 4, by - 4, 3, 3, '#fff'); px(bx + 2, by - 4, 3, 3, '#fff'); }
    };
    bubble(154, 72, 22, '#ff1b7c');
    bubble(218, 56, 22, '#f59e0b');
    bubble(122, 134, 14, null);
    // Fruits bonus
    px(252, 136, 14, 14, '#ef4444'); px(262, 140, 14, 14, '#dc2626'); px(260, 124, 4, 14, '#4ade80');
  } else if (gameId === 'pang') {
    // Ciel coucher de soleil + Tour Eiffel
    const gp = ctx.createLinearGradient(0, 0, 0, H);
    gp.addColorStop(0, '#1d4ed8'); gp.addColorStop(0.65, '#f97316'); gp.addColorStop(1, '#facc15');
    ctx.fillStyle = gp; ctx.fillRect(0, 0, W, H);
    // Tour Eiffel silhouette détaillée
    px(154, 18, 12, 54, '#334155'); px(142, 72, 36, 32, '#334155'); px(124, 104, 72, 58, '#1e293b');
    px(144, 126, 32, 36, '#f97316'); // arche
    // Sol pierre
    px(0, 162, W, 28, '#57534e'); px(0, 162, W, 6, '#a8a29e');
    // Grappin vertical
    px(158, 54, 4, 108, '#f8fafc'); px(152, 54, 16, 6, '#facc15');
    // Ballons brillants de tailles différentes
    const ball = (bx, by, r, col, hi) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hi; ctx.beginPath(); ctx.arc(bx - r * 0.3, by - r * 0.3, r * 0.32, 0, Math.PI * 2); ctx.fill();
    };
    ball(84, 72, 32, '#ef4444', '#fca5a5');
    ball(236, 86, 22, '#06b6d4', '#a5f3fc');
    ball(204, 52, 13, '#22c55e', '#bbf7d0');
    // Explorateur en bas
    px(148, 134, 22, 28, '#2563eb'); px(150, 122, 18, 12, '#fed7aa'); px(146, 118, 26, 6, '#ef4444');
  } else if (gameId === 'snow-bros') {
    // Nuit polaire + aurore boréale + glacier
    const gs = ctx.createLinearGradient(0, 0, 0, H);
    gs.addColorStop(0, '#07142b'); gs.addColorStop(0.6, '#0c2d48'); gs.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = gs; ctx.fillRect(0, 0, W, H);
    px(0, 18, W, 18, 'rgba(34,211,238,0.18)'); px(24, 30, 260, 14, 'rgba(74,222,128,0.18)');
    // Plateformes enneigées
    px(18, 160, 284, 30, '#334155'); px(18, 160, 284, 8, '#f8fafc');
    px(26, 108, 168, 14, '#475569'); px(26, 108, 168, 5, '#e0f2fe');
    px(176, 66, 122, 14, '#475569'); px(176, 66, 122, 5, '#e0f2fe');
    // Nick bonhomme de neige à gauche avec écharpe rouge
    px(54, 130, 24, 28, '#f8fafc'); px(58, 116, 16, 16, '#ffffff');
    px(54, 130, 24, 5, '#ef4444'); px(44, 132, 12, 5, '#dc2626');
    px(64, 120, 3, 3, '#090b1c'); px(70, 120, 3, 3, '#090b1c');
    // Rafale de neige + grosse boule de neige roulante
    px(82, 132, 18, 8, '#bae6fd'); px(104, 128, 14, 10, '#e0f2fe');
    ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(176, 136, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(170, 128, 12, 0, Math.PI * 2); ctx.fill();
    // Monstre rouge surpris devant la boule
    px(236, 132, 24, 28, '#ef4444'); px(240, 126, 16, 8, '#fca5a5');
    px(240, 138, 5, 5, '#fff'); px(251, 138, 5, 5, '#fff');
    // Flocons + potion bleue
    for (let i = 0; i < 24; i++) px((i * 53) % W, (i * 31) % 150, 3, 3, '#e0f2fe');
    px(218, 46, 14, 20, '#38bdf8'); px(221, 42, 8, 5, '#facc15');
  } else if (gameId === 'magma-slam') {
    // Forge volcanique & temple aztèque
    const gm2 = ctx.createLinearGradient(0, 0, 0, H);
    gm2.addColorStop(0, '#18080c'); gm2.addColorStop(0.7, '#3b1115'); gm2.addColorStop(1, '#7c2d12');
    ctx.fillStyle = gm2; ctx.fillRect(0, 0, W, H);
    // Cascade de lave en fond
    px(140, 0, 40, H, '#ea580c'); px(150, 0, 20, H, '#facc15');
    // Plateformes en basalte et or
    px(16, 158, 288, 32, '#44403c'); px(16, 158, 288, 5, '#f59e0b');
    px(24, 102, 120, 14, '#57534e'); px(24, 102, 120, 4, '#f59e0b');
    px(176, 102, 120, 14, '#57534e'); px(176, 102, 120, 4, '#f59e0b');
    // Onde de choc sismique dorée au sol
    px(44, 148, 232, 8, '#facc15'); px(64, 144, 192, 4, '#fef08a');
    // Ignis le forgeron avec Marteau Sismique
    px(138, 122, 24, 34, '#b45309'); px(142, 110, 16, 14, '#f59e0b'); px(146, 114, 10, 4, '#fef08a');
    px(162, 116, 26, 6, '#94a3b8'); px(180, 106, 18, 26, '#f97316'); px(184, 110, 10, 18, '#fef08a');
    // Monstre retourné sonné + boulet enflammé
    px(64, 124, 24, 18, '#22c55e'); px(68, 116, 4, 4, '#facc15'); px(80, 116, 4, 4, '#facc15');
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(246, 80, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(246, 80, 9, 0, Math.PI * 2); ctx.fill();
    px(214, 76, 18, 8, '#facc15');
  } else if (gameId === 'astro-vac') {
    // Station spatiale néon + planète à anneaux
    px(0, 0, W, H, '#050819');
    for (let i = 0; i < 42; i++) px((i * 79) % W, (i * 43) % H, 2, 2, i % 3 ? '#e2e8f0' : '#38bdf8');
    // Planète à anneaux en baie vitrée
    ctx.fillStyle = '#7c3aed'; ctx.beginPath(); ctx.arc(246, 54, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(246, 56, 42, 10, -0.25, 0, Math.PI * 2); ctx.stroke();
    // Passerelles métalliques néon
    px(16, 158, 288, 24, '#1e293b'); px(16, 158, 288, 4, '#06b6d4');
    px(30, 104, 130, 12, '#1e293b'); px(30, 104, 130, 3, '#a855f7');
    px(180, 104, 116, 12, '#1e293b'); px(180, 104, 116, 3, '#a855f7');
    // Chasseur spatial Nova + réservoir plasma brillant
    px(54, 126, 14, 24, '#06b6d4'); px(56, 130, 10, 16, '#67e8f9'); // réservoir dorsal
    px(68, 126, 20, 32, '#f8fafc'); px(70, 112, 16, 14, '#e0f2fe'); px(76, 116, 10, 6, '#38bdf8');
    // Cône d'aspiration plasma tourbillonnant
    ctx.fillStyle = 'rgba(6,182,212,0.32)';
    ctx.beginPath(); ctx.moveTo(90, 136); ctx.lineTo(184, 112); ctx.lineTo(184, 156); ctx.closePath(); ctx.fill();
    // Alien aspiré dans le faisceau
    px(150, 126, 22, 20, '#6ee71b'); px(154, 131, 4, 4, '#090b1c'); px(164, 131, 4, 4, '#090b1c');
    // Méga-sphère plasma chargée rebondissant sur la passerelle haute
    ctx.fillStyle = 'rgba(255,27,124,0.35)'; ctx.beginPath(); ctx.arc(234, 84, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff1b7c'; ctx.beginPath(); ctx.arc(234, 84, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(230, 80, 6, 0, Math.PI * 2); ctx.fill();
  } else if (gameId === 'douane-express') {
    // DOUANE EXPRESS — Jaquette 100 % pixel art composée avec les vrais sprites des photos !
    px(0, 0, W, 86, '#49ca91');
    px(0, 86, W, 76, '#404858');
    px(0, 162, W, 28, '#49ca91');
    const drawTitle = () => {
      ctx.font = '700 13px Silkscreen, monospace';
      ctx.fillStyle = '#2b1405';
      ctx.fillText('DOUANE EXPRESS', 20, 176);
      ctx.fillStyle = '#fff9ec';
      ctx.fillText('DOUANE EXPRESS', 19, 175);
    };
    if (!window._arcDouaneThumbImg) {
      window._arcDouaneThumbImg = new Image();
      window._arcDouaneThumbImg.src = 'games/douane-express/sprites/thumb.png?v=12';
    }
    const im = window._arcDouaneThumbImg;
    if (im.complete && im.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, 0, 0, W, H);
      drawTitle();
    } else {
      im.addEventListener('load', () => {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(im, 0, 0, W, H);
        drawTitle();
      }, { once: true });
      drawTitle();
    }
  }

  // Subtiles scanlines arcade pour l'aspect pixel art soigné
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
};
