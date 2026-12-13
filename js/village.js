// Arcada — Vague 2 : Social Hub « Arcada » (Village nocturne Pixel Art 16-bit)
// 60 FPS delta-time fixe, Offscreen Canvas, zéro émoji, 100 % Pixel Art 16-bit
(function () {
  if (window.ArcadaVillage) return;

  const TILE = 16;
  const MAP_W = 56; // 896 px
  const MAP_H = 38; // 608 px
  const WORLD_W = MAP_W * TILE;
  const WORLD_H = MAP_H * TILE;
  const FIXED_DT = 1 / 60;
  const CHAT_COOLDOWN_MS = 2000;

  // Palettes avatar 16-bit (Cabine / Inventaire)
  const AVATAR_SKINS = ['#f6cfa6', '#e6b187', '#c98b5b', '#9c6239', '#6e4226', '#d8e2f0'];
  const AVATAR_HAIR_STYLES = ['COURT', 'PIC', 'LONG', 'COUETTE', 'BOUCLE', 'RASÉ'];
  const AVATAR_HAIR_COLORS = ['#1e1b2e', '#6b3e26', '#d99b26', '#b8324a', '#2b7de9', '#8b5cf6', '#10b981', '#e2e8f0'];
  const AVATAR_OUTFITS = ['TUNIQUE', 'VESTE', 'CAPE', 'ARMURE', 'HOODIE', 'GAMER'];
  const AVATAR_OUTFIT_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#d97706', '#0891b2', '#ec4899', '#334155'];
  const AVATAR_ACCESSORIES = ['AUCUN', 'CASQUETTE', 'LUNETTES', 'COURONNE', 'ÉCOUTEURS', 'BANDEAU'];

  const DEFAULT_AVATAR_CFG = {
    skin: 0,
    hairStyle: 1,
    hairColor: 0,
    outfit: 0,
    outfitColor: 0,
    accessory: 0
  };

  // Bâtiments & points d'intérêt du Village
  const BUILDINGS = [
    {
      id: 'arcade',
      name: "GRANDE SALLE D'ARCADE",
      subtitle: 'Catalogue des jeux & Classements',
      x: 112, y: 80, w: 128, h: 80,
      doorX: 176, doorY: 164,
      roofMain: '#1d6fb8', roofHi: '#38bdf8', roofDark: '#12467a',
      wallMain: '#3b4a78', wallDark: '#263257',
      sign: 'ARCADE', signColor: '#ff1b7c',
      chimney: true, action: 'open_arcade'
    },
    {
      id: 'pantheon',
      name: 'PANTHÉON DES TROPHÉES',
      subtitle: 'Ouvrir succes.html',
      x: 624, y: 80, w: 128, h: 80,
      doorX: 688, doorY: 164,
      roofMain: '#b8861e', roofHi: '#facc15', roofDark: '#785410',
      wallMain: '#4d587a', wallDark: '#313a57',
      sign: 'TROPHEES', signColor: '#facc15',
      chimney: false, action: 'href', href: 'succes.html'
    },
    {
      id: 'cabin',
      name: 'CABINE / INVENTAIRE',
      subtitle: 'Personnaliser ton avatar',
      x: 112, y: 384, w: 112, h: 72,
      doorX: 168, doorY: 460,
      roofMain: '#a12d42', roofHi: '#f43f5e', roofDark: '#6b1a2a',
      wallMain: '#63493b', wallDark: '#423026',
      sign: 'CABINE', signColor: '#fb7185',
      chimney: true, action: 'open_cabin'
    },
    {
      id: 'shop',
      name: "BOUTIQUE D'ARCADA",
      subtitle: 'Ouvrir boutique.html',
      x: 544, y: 384, w: 112, h: 72,
      doorX: 600, doorY: 460,
      roofMain: '#1c7c5c', roofHi: '#4ade80', roofDark: '#104f3b',
      wallMain: '#5b4b3d', wallDark: '#3d3127',
      sign: 'BOUTIQUE', signColor: '#4ade80',
      chimney: true, action: 'href', href: 'boutique.html'
    }
  ];

  const BOARDS = [
    {
      id: 'suggestions',
      name: 'TABLEAU DES SUGGESTIONS',
      subtitle: 'Ouvrir suggestions.html',
      x: 288, y: 278, w: 36, h: 28,
      interactX: 306, interactY: 314,
      color: '#38bdf8', label: 'IDEES',
      action: 'href', href: 'suggestions.html'
    },
    {
      id: 'quests',
      name: 'TABLEAU DES QUÊTES',
      subtitle: 'Objectifs du jour',
      x: 572, y: 278, w: 36, h: 28,
      interactX: 590, interactY: 314,
      color: '#facc15', label: 'QUETES',
      action: 'open_quests'
    }
  ];

  // Podium Top 3 Mondial au centre de la place
  const PODIUM = {
    x: 392, y: 248, w: 112, h: 64,
    interactX: 448, interactY: 324,
    name: 'PODIUM TOP 3 MONDIAL',
    subtitle: 'Voir le classement mondial'
  };

  // Lampadaires nocturnes (halos chauds)
  const LAMPS = [
    { x: 356, y: 224 }, { x: 540, y: 224 },
    { x: 356, y: 360 }, { x: 540, y: 360 },
    { x: 254, y: 176 }, { x: 610, y: 176 },
    { x: 240, y: 452 }, { x: 528, y: 452 }
  ];

  // Arbres décoratifs (collisions + rendu Y-sort)
  const TREES = [
    { x: 48, y: 48 }, { x: 296, y: 48 }, { x: 576, y: 48 }, { x: 816, y: 56 },
    { x: 48, y: 210 }, { x: 824, y: 216 }, { x: 784, y: 168 },
    { x: 48, y: 344 }, { x: 56, y: 512 }, { x: 288, y: 520 },
    { x: 368, y: 536 }, { x: 496, y: 532 }, { x: 800, y: 320 }
  ];

  // PNJ d'ambiance
  const NPCS = [
    {
      id: 'npc_keeper',
      name: 'GARDIEN PIXEL',
      x: 266, y: 184, homeX: 266, homeY: 184,
      dir: 'down', walkT: 0, patrolAxis: 'x', patrolRange: 26,
      cfg: { skin: 0, hairStyle: 3, hairColor: 4, outfit: 1, outfitColor: 0, accessory: 1 },
      lines: [
        'Bienvenue dans le village nocturne d\'Arcada !',
        'La Grande Salle t\'attend pour battre des records.',
        'Tu peux basculer vers le catalogue classique en 1 clic !'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_smith',
      name: 'FORGERON 16-BIT',
      x: 472, y: 392, homeX: 472, homeY: 392,
      dir: 'left', walkT: 0, patrolAxis: 'x', patrolRange: 18,
      cfg: { skin: 2, hairStyle: 5, hairColor: 7, outfit: 3, outfitColor: 4, accessory: 5 },
      lines: [
        'Je forge les trophées du Panthéon toute la nuit.',
        'Passe à la Cabine au Sud-Ouest pour changer de style !',
        'La pluie nocturne se règle dans les Paramètres.'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_scout',
      name: 'ÉCLAIREUSE QUÊTES',
      x: 626, y: 326, homeX: 626, homeY: 326,
      dir: 'down', walkT: 0, patrolAxis: 'y', patrolRange: 22,
      cfg: { skin: 1, hairStyle: 2, hairColor: 3, outfit: 2, outfitColor: 2, accessory: 2 },
      lines: [
        'Consulte le Tableau des Quêtes juste à côté !',
        'Clique sur un joueur dans le village pour l\'ajouter en ami.',
        'Le Podium au centre affiche le Top 3 mondial en direct !'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_fisher',
      name: 'VEILLEUR DU QUAI',
      x: 686, y: 492, homeX: 686, homeY: 492,
      dir: 'right', walkT: 0, patrolAxis: 'none', patrolRange: 0,
      cfg: { skin: 3, hairStyle: 0, hairColor: 1, outfit: 4, outfitColor: 5, accessory: 4 },
      lines: [
        'Les étoiles se reflètent dans le lac d\'Arcada...',
        'Calme, 60 FPS constants et ambiance 16-bit.',
        'Bon jeu à toi, aventurier de l\'arcade !'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    }
  ];

  // Quêtes journalières
  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadQuestProgress() {
    try {
      const raw = window.localStorage.getItem('arcada_quests_' + getTodayKey());
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function markQuestDone(id) {
    try {
      const data = loadQuestProgress();
      if (data[id]) return;
      data[id] = true;
      window.localStorage.setItem('arcada_quests_' + getTodayKey(), JSON.stringify(data));
    } catch (_) {}
  }

  const DAILY_QUESTS = [
    { id: 'visit_village', title: 'EXPLORATEUR NOCTURNE', desc: 'Se promener sur la place centrale d\'Arcada.', reward: 'STATUT EXPLORATEUR' },
    { id: 'talk_npc', title: 'VOISINAGE PIXEL', desc: 'Parler à un PNJ du village.', reward: 'BONNE HUMEUR' },
    { id: 'say_hello', title: 'SALUT AU VILLAGE', desc: 'Envoyer un message dans le tchat du village.', reward: 'VOIX D\'ARCADA' },
    { id: 'custom_avatar', title: 'RELOCKING 16-BIT', desc: 'Personnaliser son avatar dans la Cabine.', reward: 'STYLE VALIDÉ' },
    { id: 'check_podium', title: 'RÊVE DE PODIUM', desc: 'Inspecter le Podium Top 3 Mondial.', reward: 'ESPRIT COMPÉTITIF' }
  ];

  // État principal
  let mounted = false;
  let mode = 'village'; // 'village' | 'catalog'
  let canvas, ctx;
  let staticMapCanvas = null;
  let rafId = null;
  let lastTs = 0;
  let accTime = 0;
  let animTime = 0;

  // Joueur local
  const me = {
    id: 'guest_' + Math.random().toString(36).slice(2, 8),
    userId: null,
    username: 'INVITÉ',
    x: 448,
    y: 356,
    dir: 'down',
    walkFrame: 0,
    isWalking: false,
    cfg: Object.assign({}, DEFAULT_AVATAR_CFG),
    bubbleText: '',
    bubbleTimer: 0
  };

  // Autres joueurs temps réel
  const remotePlayers = new Map(); // key -> { id, userId, username, x, y, tx, ty, dir, walkFrame, isWalking, cfg, bubbleText, bubbleTimer, avatarUrl }
  let villageChannel = null;
  let lastBroadcastPosAt = 0;
  let lastChatSentAt = 0;

  // Top 3 Mondial pour le podium
  let top3Players = [];
  const top3AvatarImgs = new Map();

  // Entrées (clavier + tactile + manette)
  const keysDown = new Set();
  const touchStick = { active: false, dx: 0, dy: 0 };
  let gpPrevInteract = false;

  // Particules (pluie, lucioles, fumée)
  const rainDrops = [];
  const fireflies = [];
  const smokePuffs = [];
  let rainEnabled = true;

  // Collisions statiques
  const colliders = [];

  // Éléments DOM
  let sectionEl, catalogWrapEl, returnBarEl, promptEl, promptTextEl;
  let chatBoxEl, chatLogEl, chatInputEl, chatErrEl, chatToggleBtn;
  let friendsNotifEl, modalBackdropEl, modalTitleEl, modalBodyEl;
  let touchControlsEl, stickZoneEl, stickKnobEl;

  // ==================== UTILITAIRES ====================
  function hashColorIdx(str, mod) {
    let h = 0;
    const s = String(str || 'arc');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h) % mod;
  }

  function loadLocalAvatarCfg() {
    try {
      const raw = window.localStorage.getItem('arcada_avatar_cfg_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          skin: Math.max(0, Math.min(AVATAR_SKINS.length - 1, Number(parsed.skin) || 0)),
          hairStyle: Math.max(0, Math.min(AVATAR_HAIR_STYLES.length - 1, Number(parsed.hairStyle) || 0)),
          hairColor: Math.max(0, Math.min(AVATAR_HAIR_COLORS.length - 1, Number(parsed.hairColor) || 0)),
          outfit: Math.max(0, Math.min(AVATAR_OUTFITS.length - 1, Number(parsed.outfit) || 0)),
          outfitColor: Math.max(0, Math.min(AVATAR_OUTFIT_COLORS.length - 1, Number(parsed.outfitColor) || 0)),
          accessory: Math.max(0, Math.min(AVATAR_ACCESSORIES.length - 1, Number(parsed.accessory) || 0))
        };
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_AVATAR_CFG);
  }

  function sanitizeText(str, maxLen = 120) {
    return String(str || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  // ==================== COLLISIONS & INITIALISATION PARTICULES ====================
  function buildColliders() {
    colliders.length = 0;
    // Bâtiments (corps solide, porte accessible)
    BUILDINGS.forEach((b) => {
      colliders.push({ x: b.x + 4, y: b.y + 18, w: b.w - 8, h: b.h - 20 });
    });
    // Tableaux
    BOARDS.forEach((b) => {
      colliders.push({ x: b.x + 2, y: b.y + 6, w: b.w - 4, h: b.h - 8 });
    });
    // Podium central
    colliders.push({ x: PODIUM.x + 6, y: PODIUM.y + 12, w: PODIUM.w - 12, h: PODIUM.h - 14 });
    // Arbres (troncs)
    TREES.forEach((t) => {
      colliders.push({ x: t.x + 6, y: t.y + 16, w: 20, h: 14 });
    });
    // Lac nocturne en bas à droite
    colliders.push({ x: 704, y: 452, w: 192, h: 156 });
    // Lampadaires
    LAMPS.forEach((l) => {
      colliders.push({ x: l.x - 3, y: l.y - 3, w: 6, h: 6 });
    });
  }

  function initParticles() {
    rainDrops.length = 0;
    for (let i = 0; i < 110; i++) {
      rainDrops.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        len: 5 + Math.floor(Math.random() * 5),
        speed: 190 + Math.random() * 90,
        splash: 0
      });
    }
    fireflies.length = 0;
    for (let i = 0; i < 24; i++) {
      fireflies.push({
        x: 40 + Math.random() * (WORLD_W - 80),
        y: 40 + Math.random() * (WORLD_H - 80),
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 12,
        color: i % 3 === 0 ? '#38bdf8' : '#facc15'
      });
    }
  }

  function collidesAt(px, py) {
    const hw = 6;
    const hh = 5;
    if (px - hw < 16 || px + hw > WORLD_W - 16 || py - hh < 20 || py + hh > WORLD_H - 16) {
      return true;
    }
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (px + hw > c.x && px - hw < c.x + c.w && py + hh > c.y && py - hh < c.y + c.h) {
        return true;
      }
    }
    return false;
  }

  // ==================== OFFSCREEN CANVAS : CARTE STATIQUE 16-BIT NOCTURNE ====================
  function buildStaticMap() {
    staticMapCanvas = document.createElement('canvas');
    staticMapCanvas.width = WORLD_W;
    staticMapCanvas.height = WORLD_H;
    const m = staticMapCanvas.getContext('2d');
    m.imageSmoothingEnabled = false;

    // 1. Herbe nocturne en damier 16-bit
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const alt = (tx + ty) % 2 === 0;
        m.fillStyle = alt ? '#16342c' : '#1b3e35';
        m.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        // Micro détails pixel (brins d'herbe ou petites fleurs nocturnes)
        const seed = (tx * 73 + ty * 137) & 31;
        if (seed === 3) {
          m.fillStyle = '#245245';
          m.fillRect(tx * TILE + 3, ty * TILE + 5, 2, 3);
          m.fillRect(tx * TILE + 6, ty * TILE + 4, 2, 4);
        } else if (seed === 11) {
          m.fillStyle = '#245245';
          m.fillRect(tx * TILE + 10, ty * TILE + 9, 2, 3);
          m.fillStyle = '#38bdf8';
          m.fillRect(tx * TILE + 10, ty * TILE + 8, 2, 2);
        } else if (seed === 19) {
          m.fillStyle = '#facc15';
          m.fillRect(tx * TILE + 5, ty * TILE + 11, 2, 2);
        }
      }
    }

    // 2. Chemins en terre nocturne (croix centrale + accès aux bâtiments)
    function drawDirtRect(x, y, w, h) {
      m.fillStyle = '#3a2b20';
      m.fillRect(x - 2, y - 2, w + 4, h + 4);
      m.fillStyle = '#5a4434';
      m.fillRect(x, y, w, h);
      // Texture pixel terre
      for (let py = y + 3; py < y + h - 3; py += 12) {
        for (let px = x + 3; px < x + w - 3; px += 14) {
          if (((px * 13 + py * 29) & 7) < 2) {
            m.fillStyle = '#6f5542';
            m.fillRect(px, py, 3, 2);
          } else if (((px * 7 + py * 17) & 7) === 4) {
            m.fillStyle = '#473427';
            m.fillRect(px, py, 2, 2);
          }
        }
      }
    }

    // Avenue horizontale & verticale
    drawDirtRect(32, 286, WORLD_W - 64, 44);
    drawDirtRect(424, 32, 48, WORLD_H - 64);
    // Chemins secondaires vers bâtiments
    drawDirtRect(156, 156, 40, 140);
    drawDirtRect(668, 156, 40, 140);
    drawDirtRect(148, 324, 40, 148);
    drawDirtRect(580, 324, 40, 148);
    drawDirtRect(580, 464, 132, 32);

    // 3. Place centrale pavée (autour du Podium Top 3)
    const px0 = 336, py0 = 208, pw = 224, ph = 168;
    m.fillStyle = '#1b233d';
    m.fillRect(px0 - 4, py0 - 4, pw + 8, ph + 8);
    m.fillStyle = '#2b3659';
    m.fillRect(px0, py0, pw, ph);
    for (let y = py0; y < py0 + ph; y += 16) {
      for (let x = px0; x < px0 + pw; x += 16) {
        m.fillStyle = ((x / 16 + y / 16) % 2 === 0) ? '#323f66' : '#283252';
        m.fillRect(x + 1, y + 1, 14, 14);
        m.fillStyle = '#3f4f7d';
        m.fillRect(x + 2, y + 2, 4, 2);
      }
    }
    // Bordure néon discrète sur la place
    m.fillStyle = '#38bdf8';
    m.fillRect(px0, py0, pw, 2);
    m.fillRect(px0, py0 + ph - 2, pw, 2);
    m.fillRect(px0, py0, 2, ph);
    m.fillRect(px0 + pw - 2, py0, 2, ph);

    // 4. Clôtures en bois 16-bit & murets en pierre
    function drawWoodFenceH(x, y, count) {
      for (let i = 0; i < count; i++) {
        const fx = x + i * 16;
        m.fillStyle = '#2d1e14';
        m.fillRect(fx, y + 10, 16, 4);
        m.fillStyle = '#7c5334';
        m.fillRect(fx + 2, y + 2, 4, 10);
        m.fillRect(fx + 10, y + 2, 4, 10);
        m.fillStyle = '#a16e47';
        m.fillRect(fx, y + 4, 16, 2);
        m.fillRect(fx, y + 8, 16, 2);
      }
    }
    drawWoodFenceH(48, 266, 6);
    drawWoodFenceH(216, 266, 4);
    drawWoodFenceH(624, 266, 6);
    drawWoodFenceH(48, 340, 6);

    // Muret pierre nord-est (clin d'œil 16-bit)
    for (let i = 0; i < 6; i++) {
      const sx = 492 + i * 16;
      m.fillStyle = '#262e42';
      m.fillRect(sx, 58, 15, 12);
      m.fillStyle = '#5b6885';
      m.fillRect(sx + 1, 59, 13, 6);
      m.fillStyle = '#7e8cab';
      m.fillRect(sx + 2, 60, 5, 2);
    }

    // 5. Base du Lac nocturne (en bas à droite) + Ponton bois
    m.fillStyle = '#3d3026';
    m.fillRect(698, 446, 198, 162);
    m.fillStyle = '#0e2c52';
    m.fillRect(704, 452, 192, 156);
    m.fillStyle = '#154278';
    m.fillRect(708, 456, 184, 148);
    // Ponton
    m.fillStyle = '#473021';
    m.fillRect(690, 484, 38, 24);
    for (let px = 692; px < 726; px += 6) {
      m.fillStyle = '#805739';
      m.fillRect(px, 486, 4, 20);
      m.fillStyle = '#9e6f4b';
      m.fillRect(px, 486, 4, 3);
    }

    // 6. Bâtiments (corps, toits en tuiles pixel art, fenêtres lumineuses, enseignes)
    BUILDINGS.forEach((b) => drawBuildingStatic(m, b));

    // 7. Tableaux (Suggestions & Quêtes)
    BOARDS.forEach((bd) => {
      // Ombre
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(bd.x + 2, bd.y + bd.h - 2, bd.w, 6);
      // Poteaux
      m.fillStyle = '#4a3121';
      m.fillRect(bd.x + 4, bd.y + 18, 4, 12);
      m.fillRect(bd.x + bd.w - 8, bd.y + 18, 4, 12);
      // Cadre bois
      m.fillStyle = '#6b452c';
      m.fillRect(bd.x, bd.y, bd.w, 20);
      m.fillStyle = '#171f3b';
      m.fillRect(bd.x + 3, bd.y + 3, bd.w - 6, 14);
      // Petits papiers pixel art épinglés
      m.fillStyle = '#e2e8f0';
      m.fillRect(bd.x + 5, bd.y + 5, 8, 9);
      m.fillStyle = bd.color;
      m.fillRect(bd.x + 15, bd.y + 5, 9, 6);
      m.fillRect(bd.x + 26, bd.y + 7, 5, 7);
    });

    // 8. Socle statique du Podium Top 3 Mondial
    drawPodiumBaseStatic(m);

    // 9. Souches & cailloux décoratifs
    const props = [
      { x: 266, y: 396, type: 'stump' },
      { x: 344, y: 120, type: 'rock' },
      { x: 526, y: 128, type: 'rock' },
      { x: 752, y: 392, type: 'stump' },
      { x: 112, y: 204, type: 'rock' }
    ];
    props.forEach((p) => {
      if (p.type === 'stump') {
        m.fillStyle = '#2d1c12';
        m.fillRect(p.x, p.y + 4, 14, 10);
        m.fillStyle = '#6b442b';
        m.fillRect(p.x + 1, p.y + 3, 12, 8);
        m.fillStyle = '#a87b54';
        m.fillRect(p.x + 2, p.y + 1, 10, 4);
      } else {
        m.fillStyle = '#2a334a';
        m.fillRect(p.x, p.y + 3, 14, 9);
        m.fillStyle = '#5c6b8a';
        m.fillRect(p.x + 2, p.y + 1, 10, 7);
        m.fillStyle = '#8b9cbd';
        m.fillRect(p.x + 3, p.y + 2, 4, 2);
      }
    });
  }

  function drawBuildingStatic(m, b) {
    // Ombre portée au sol
    m.fillStyle = 'rgba(4, 8, 20, 0.55)';
    m.fillRect(b.x + 6, b.y + b.h - 4, b.w - 4, 12);

    // Murs
    m.fillStyle = '#0e1326';
    m.fillRect(b.x, b.y + 28, b.w, b.h - 28);
    m.fillStyle = b.wallMain;
    m.fillRect(b.x + 3, b.y + 30, b.w - 6, b.h - 33);
    m.fillStyle = b.wallDark;
    m.fillRect(b.x + 3, b.y + b.h - 10, b.w - 6, 7);

    // Toit en tuiles pixel art 16-bit
    m.fillStyle = '#0c1021';
    m.fillRect(b.x - 4, b.y + 4, b.w + 8, 30);
    m.fillStyle = b.roofMain;
    m.fillRect(b.x - 2, b.y + 6, b.w + 4, 26);
    m.fillStyle = b.roofHi;
    m.fillRect(b.x + 2, b.y + 6, b.w - 4, 5);
    // Tuiles crénelées
    for (let tx = b.x; tx < b.x + b.w; tx += 12) {
      m.fillStyle = b.roofDark;
      m.fillRect(tx, b.y + 16, 10, 3);
      m.fillRect(tx + 4, b.y + 24, 10, 3);
      m.fillStyle = b.roofHi;
      m.fillRect(tx + 2, b.y + 13, 6, 2);
    }

    // Cheminée
    if (b.chimney) {
      m.fillStyle = '#232c45';
      m.fillRect(b.x + b.w - 22, b.y - 6, 14, 18);
      m.fillStyle = '#47557a';
      m.fillRect(b.x + b.w - 20, b.y - 4, 10, 14);
      m.fillStyle = '#111626';
      m.fillRect(b.x + b.w - 20, b.y - 6, 10, 3);
    }

    // Porte centrale
    const dx = b.doorX - 10;
    const dy = b.y + b.h - 26;
    m.fillStyle = '#111827';
    m.fillRect(dx - 2, dy - 2, 24, 28);
    m.fillStyle = '#2b1d14';
    m.fillRect(dx, dy, 20, 26);
    m.fillStyle = '#facc15';
    m.fillRect(dx + 15, dy + 13, 3, 3);
    // Lueur au pas de la porte
    m.fillStyle = 'rgba(250, 204, 21, 0.16)';
    m.fillRect(dx - 2, b.y + b.h, 24, 6);

    // Fenêtres lumineuses
    const winY = b.y + 42;
    [b.x + 14, b.x + b.w - 32].forEach((wx) => {
      m.fillStyle = '#111827';
      m.fillRect(wx - 2, winY - 2, 20, 18);
      m.fillStyle = '#fde047';
      m.fillRect(wx, winY, 16, 14);
      m.fillStyle = '#fef9c3';
      m.fillRect(wx + 2, winY + 2, 5, 5);
      // Croisillons
      m.fillStyle = '#334155';
      m.fillRect(wx + 7, winY, 2, 14);
      m.fillRect(wx, winY + 6, 16, 2);
    });

    // Panneau enseigne néon pixel art
    const sw = Math.min(b.w - 16, 76);
    const sx = b.x + Math.floor((b.w - sw) / 2);
    const sy = b.y + 22;
    m.fillStyle = '#090d1f';
    m.fillRect(sx, sy, sw, 12);
    m.fillStyle = b.signColor;
    m.fillRect(sx, sy, sw, 1);
    m.fillRect(sx, sy + 11, sw, 1);
    m.fillStyle = '#ffffff';
    m.font = 'bold 7px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(b.sign, sx + sw / 2, sy + 9);
  }

  function drawPodiumBaseStatic(m) {
    const px = PODIUM.x;
    const py = PODIUM.y;
    // Ombre
    m.fillStyle = 'rgba(4, 8, 20, 0.55)';
    m.fillRect(px - 4, py + 54, PODIUM.w + 8, 12);

    // Socle pierre large
    m.fillStyle = '#1c243d';
    m.fillRect(px, py + 44, PODIUM.w, 16);
    m.fillStyle = '#47557a';
    m.fillRect(px + 2, py + 46, PODIUM.w - 4, 10);

    // Marche #2 (Gauche - Argent)
    m.fillStyle = '#1e293b';
    m.fillRect(px + 6, py + 24, 30, 24);
    m.fillStyle = '#94a3b8';
    m.fillRect(px + 8, py + 26, 26, 20);
    m.fillStyle = '#e2e8f0';
    m.fillRect(px + 8, py + 26, 26, 4);

    // Marche #1 (Centre - Or)
    m.fillStyle = '#422006';
    m.fillRect(px + 38, py + 12, 36, 36);
    m.fillStyle = '#d97706';
    m.fillRect(px + 40, py + 14, 32, 32);
    m.fillStyle = '#facc15';
    m.fillRect(px + 40, py + 14, 32, 6);

    // Marche #3 (Droite - Bronze)
    m.fillStyle = '#2e1608';
    m.fillRect(px + 76, py + 30, 30, 18);
    m.fillStyle = '#9a4d22';
    m.fillRect(px + 78, py + 32, 26, 14);
    m.fillStyle = '#e08e55';
    m.fillRect(px + 78, py + 32, 26, 4);

    // Numéros 1 / 2 / 3
    m.font = 'bold 9px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillStyle = '#0b1026';
    m.fillText('2', px + 21, py + 40);
    m.fillText('1', px + 56, py + 34);
    m.fillText('3', px + 91, py + 43);

    // Plaque « TOP 3 »
    m.fillStyle = '#facc15';
    m.font = 'bold 7px Silkscreen, monospace';
    m.fillText('TOP 3 MONDIAL', px + PODIUM.w / 2, py + 54);
  }

  // ==================== RENDU SPRITE PERSONNAGE 16-BIT ====================
  function drawPixelCharacter(c, cx, cy, cfg, dir, walkFrame, isWalking) {
    const x = Math.round(cx) - 8;
    const y = Math.round(cy) - 18;
    const skin = AVATAR_SKINS[cfg.skin % AVATAR_SKINS.length] || AVATAR_SKINS[0];
    const hair = AVATAR_HAIR_COLORS[cfg.hairColor % AVATAR_HAIR_COLORS.length] || AVATAR_HAIR_COLORS[0];
    const outfit = AVATAR_OUTFIT_COLORS[cfg.outfitColor % AVATAR_OUTFIT_COLORS.length] || AVATAR_OUTFIT_COLORS[0];
    const bob = isWalking ? (Math.floor(walkFrame) % 2 === 0 ? -1 : 0) : 0;
    const legOff = isWalking ? (Math.floor(walkFrame) % 2 === 0 ? 1 : -1) : 0;

    // Ombre au sol
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(x + 3, y + 19, 10, 3);

    // Jambes / Bottes
    c.fillStyle = '#111827';
    c.fillRect(x + 4, y + 16 + (legOff > 0 ? 0 : 1), 3, 4);
    c.fillRect(x + 9, y + 16 + (legOff < 0 ? 0 : 1), 3, 4);

    // Cape (si tenue === 2)
    if (cfg.outfit === 2) {
      c.fillStyle = '#0f172a';
      c.fillRect(x + 2, y + 10 + bob, 12, 7);
    }

    // Torse / Tenue
    c.fillStyle = '#0b0f1e';
    c.fillRect(x + 3, y + 9 + bob, 10, 8);
    c.fillStyle = outfit;
    c.fillRect(x + 4, y + 10 + bob, 8, 6);
    // Détail tenue
    if (cfg.outfit === 1 || cfg.outfit === 5) {
      c.fillStyle = '#f8fafc';
      c.fillRect(x + 7, y + 10 + bob, 2, 6);
    } else if (cfg.outfit === 3) {
      c.fillStyle = '#cbd5e1';
      c.fillRect(x + 4, y + 10 + bob, 8, 2);
      c.fillRect(x + 6, y + 12 + bob, 4, 2);
    }

    // Bras
    c.fillStyle = outfit;
    c.fillRect(x + 2, y + 10 + bob, 2, 4);
    c.fillRect(x + 12, y + 10 + bob, 2, 4);
    c.fillStyle = skin;
    c.fillRect(x + 2, y + 14 + bob, 2, 2);
    c.fillRect(x + 12, y + 14 + bob, 2, 2);

    // Tête
    c.fillStyle = '#0b0f1e';
    c.fillRect(x + 3, y + 1 + bob, 10, 9);
    c.fillStyle = skin;
    c.fillRect(x + 4, y + 2 + bob, 8, 7);

    // Cheveux
    if (cfg.hairStyle !== 5) {
      c.fillStyle = hair;
      c.fillRect(x + 3, y + 1 + bob, 10, 3);
      if (cfg.hairStyle === 1) {
        c.fillRect(x + 5, y - 1 + bob, 2, 2);
        c.fillRect(x + 9, y - 1 + bob, 2, 2);
      } else if (cfg.hairStyle === 2) {
        c.fillRect(x + 3, y + 3 + bob, 2, 6);
        c.fillRect(x + 11, y + 3 + bob, 2, 6);
      } else if (cfg.hairStyle === 3) {
        c.fillRect(x + 12, y + 2 + bob, 2, 4);
      } else if (cfg.hairStyle === 4) {
        c.fillRect(x + 2, y + 1 + bob, 12, 4);
      }
    }

    // Visage selon direction
    if (dir !== 'up') {
      c.fillStyle = '#0f172a';
      const ex = dir === 'left' ? -1 : (dir === 'right' ? 1 : 0);
      c.fillRect(x + 5 + ex, y + 5 + bob, 2, 2);
      c.fillRect(x + 9 + ex, y + 5 + bob, 2, 2);
    }

    // Accessoires
    if (cfg.accessory === 1) {
      // Casquette
      c.fillStyle = '#ef4444';
      c.fillRect(x + 3, y + bob, 10, 3);
      c.fillStyle = '#f8fafc';
      c.fillRect(x + 4, y + 2 + bob, 9, 1);
    } else if (cfg.accessory === 2 && dir !== 'up') {
      // Lunettes néon
      c.fillStyle = '#38bdf8';
      c.fillRect(x + 4, y + 5 + bob, 8, 2);
    } else if (cfg.accessory === 3) {
      // Couronne or
      c.fillStyle = '#facc15';
      c.fillRect(x + 4, y - 2 + bob, 8, 3);
      c.fillRect(x + 4, y - 3 + bob, 2, 1);
      c.fillRect(x + 7, y - 3 + bob, 2, 1);
      c.fillRect(x + 10, y - 3 + bob, 2, 1);
    } else if (cfg.accessory === 4) {
      // Écouteurs
      c.fillStyle = '#ec4899';
      c.fillRect(x + 2, y + 4 + bob, 2, 4);
      c.fillRect(x + 12, y + 4 + bob, 2, 4);
      c.fillRect(x + 3, y + bob, 10, 1);
    } else if (cfg.accessory === 5) {
      // Bandeau
      c.fillStyle = '#4ade80';
      c.fillRect(x + 3, y + 3 + bob, 10, 2);
    }
  }

  // Badge pixel art au-dessus du pseudo (Admin étoile, Collaborateur, Tryharder)
  function drawNameAndBadges(c, cx, cy, username, isSelf, isNpc) {
    const label = String(username || 'INVITÉ');
    const yBase = Math.round(cy) - 24;
    c.font = 'bold 7px Silkscreen, monospace';
    c.textAlign = 'center';

    const isAdmin = !isNpc && window.ArcadaAuth && window.ArcadaAuth.isAdmin(label);
    const spBadge = !isNpc && window.ArcadaAuth && window.ArcadaAuth.getSpecialBadgeInfo
      ? window.ArcadaAuth.getSpecialBadgeInfo(label)
      : null;

    const tw = Math.ceil(c.measureText(label).width);
    const extraW = (isAdmin ? 10 : 0) + (spBadge ? 10 : 0);
    const boxW = tw + extraW + 8;
    const bx = Math.round(cx - boxW / 2);

    c.fillStyle = isNpc ? 'rgba(20, 48, 42, 0.85)' : 'rgba(8, 12, 30, 0.82)';
    c.fillRect(bx, yBase - 8, boxW, 10);
    c.fillStyle = isSelf ? '#4ade80' : (isNpc ? '#67e8f9' : '#38bdf8');
    c.fillRect(bx, yBase + 2, boxW, 1);

    let cursorX = bx + 4;
    if (isAdmin) {
      // Étoile multicolore pixel art (Intakk_II)
      const cols = ['#facc15', '#ff1b7c', '#38bdf8', '#4ade80'];
      const col = cols[Math.floor(animTime * 4) % cols.length];
      c.fillStyle = col;
      c.fillRect(cursorX + 3, yBase - 7, 2, 6);
      c.fillRect(cursorX + 1, yBase - 5, 6, 2);
      cursorX += 10;
    }
    if (spBadge) {
      // Badge spécial Collaborateur (cyan) ou Tryharder (orange/or)
      c.fillStyle = spBadge.id === 'collaborator' ? '#38bdf8' : '#f97316';
      c.fillRect(cursorX + 1, yBase - 7, 6, 6);
      c.fillStyle = '#0b1026';
      c.fillRect(cursorX + 3, yBase - 5, 2, 2);
      cursorX += 10;
    }

    c.textAlign = 'left';
    c.fillStyle = isSelf ? '#bef264' : (isNpc ? '#a5f3fc' : '#f8fafc');
    c.fillText(label, cursorX, yBase - 1);
  }

  function drawSpeechBubble(c, cx, cy, text) {
    if (!text) return;
    c.font = 'bold 7px Silkscreen, monospace';
    const maxW = 140;
    const words = String(text).split(' ');
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const test = cur ? cur + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = words[i];
      } else {
        cur = test;
      }
      if (lines.length >= 3) break;
    }
    if (cur && lines.length < 3) lines.push(cur);

    let w = 24;
    lines.forEach((l) => { w = Math.max(w, Math.ceil(c.measureText(l).width) + 12); });
    const h = lines.length * 10 + 8;
    const bx = Math.round(cx - w / 2);
    const by = Math.round(cy) - 36 - h;

    c.fillStyle = '#0b1026';
    c.fillRect(bx - 1, by - 1, w + 2, h + 2);
    c.fillStyle = '#f8fafc';
    c.fillRect(bx, by, w, h);
    // Petite pointe pixel
    c.fillStyle = '#0b1026';
    c.fillRect(Math.round(cx) - 2, by + h, 5, 3);
    c.fillStyle = '#f8fafc';
    c.fillRect(Math.round(cx) - 1, by + h, 3, 2);

    c.fillStyle = '#0f172a';
    c.textAlign = 'center';
    lines.forEach((l, idx) => {
      c.fillText(l, Math.round(cx), by + 10 + idx * 10);
    });
  }

  function drawTree(c, t) {
    // Ombre
    c.fillStyle = 'rgba(0, 0, 0, 0.4)';
    c.fillRect(t.x + 2, t.y + 24, 28, 8);
    // Tronc
    c.fillStyle = '#3d2517';
    c.fillRect(t.x + 11, t.y + 18, 10, 12);
    c.fillStyle = '#5e3a24';
    c.fillRect(t.x + 13, t.y + 18, 4, 10);
    // Feuillage nocturne 16-bit
    c.fillStyle = '#0b221e';
    c.fillRect(t.x + 2, t.y + 2, 28, 20);
    c.fillStyle = '#15473c';
    c.fillRect(t.x + 4, t.y + 3, 24, 17);
    c.fillStyle = '#206353';
    c.fillRect(t.x + 6, t.y + 4, 18, 10);
    c.fillStyle = '#2d826c';
    c.fillRect(t.x + 8, t.y + 5, 8, 4);
  }

  function drawLamp(c, l) {
    c.fillStyle = '#1e293b';
    c.fillRect(l.x - 2, l.y - 16, 4, 18);
    c.fillStyle = '#475569';
    c.fillRect(l.x - 4, l.y - 18, 8, 4);
    c.fillStyle = '#fde047';
    c.fillRect(l.x - 2, l.y - 15, 4, 4);
  }

  // ==================== PODIUM TOP 3 MONDIAL EN DIRECT ====================
  async function loadTop3Leaderboard() {
    if (!window.ArcadaAuth || !window.ArcadaAuth.getGlobalLeaderboard) return;
    try {
      const rows = await window.ArcadaAuth.getGlobalLeaderboard(3);
      if (Array.isArray(rows) && rows.length > 0) {
        top3Players = rows.slice(0, 3);
        top3Players.forEach((p) => {
          if (p.avatar_url && !top3AvatarImgs.has(p.avatar_url)) {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = p.avatar_url;
            top3AvatarImgs.set(p.avatar_url, img);
          }
        });
      }
    } catch (_) {}
  }

  function drawPodiumChampions(c) {
    const slots = [
      { idx: 0, x: PODIUM.x + 56, y: PODIUM.y + 12, crown: 3 },
      { idx: 1, x: PODIUM.x + 21, y: PODIUM.y + 24, crown: 0 },
      { idx: 2, x: PODIUM.x + 91, y: PODIUM.y + 30, crown: 0 }
    ];

    slots.forEach((slot) => {
      const p = top3Players[slot.idx];
      if (!p) return;
      const cfg = {
        skin: hashColorIdx(p.username + 's', AVATAR_SKINS.length),
        hairStyle: hashColorIdx(p.username + 'h', AVATAR_HAIR_STYLES.length),
        hairColor: hashColorIdx(p.username + 'hc', AVATAR_HAIR_COLORS.length),
        outfit: slot.idx === 0 ? 2 : 3,
        outfitColor: slot.idx === 0 ? 4 : (slot.idx === 1 ? 0 : 1),
        accessory: slot.crown
      };
      drawPixelCharacter(c, slot.x, slot.y, cfg, 'down', 0, false);

      // Petit avatar circulaire/carré pixel si disponible, juste sous le pseudo
      const img = p.avatar_url ? top3AvatarImgs.get(p.avatar_url) : null;
      if (img && img.complete && img.naturalWidth > 0) {
        c.fillStyle = slot.idx === 0 ? '#facc15' : '#38bdf8';
        c.fillRect(slot.x - 7, slot.y - 38, 14, 14);
        c.drawImage(img, slot.x - 6, slot.y - 37, 12, 12);
      }

      drawNameAndBadges(c, slot.x, slot.y - (img && img.complete ? 14 : 0), p.username, false, false);
    });
  }

  // ==================== MISE À JOUR LOGIQUE (DELTA-TIME FIXE 60 FPS) ====================
  function getMoveInput() {
    let dx = 0;
    let dy = 0;

    // Clavier (ZQSD + WASD + Flèches) — sauf si un champ texte est focalisé
    const activeTag = document.activeElement ? document.activeElement.tagName : '';
    const typing = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
    if (!typing) {
      if (keysDown.has('ArrowLeft') || keysDown.has('KeyA') || keysDown.has('KeyQ')) dx -= 1;
      if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) dx += 1;
      if (keysDown.has('ArrowUp') || keysDown.has('KeyW') || keysDown.has('KeyZ')) dy -= 1;
      if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) dy += 1;
    }

    // Joystick tactile
    if (touchStick.active) {
      dx += touchStick.dx;
      dy += touchStick.dy;
    }

    // Manette physique (Web Gamepad API)
    if (navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp || !gp.connected) continue;
        const ax = gp.axes[0] || 0;
        const ay = gp.axes[1] || 0;
        if (Math.abs(ax) > 0.25) dx += ax;
        if (Math.abs(ay) > 0.25) dy += ay;
        if (gp.buttons[14] && gp.buttons[14].pressed) dx -= 1;
        if (gp.buttons[15] && gp.buttons[15].pressed) dx += 1;
        if (gp.buttons[12] && gp.buttons[12].pressed) dy -= 1;
        if (gp.buttons[13] && gp.buttons[13].pressed) dy += 1;
        const interactPressed = Boolean(gp.buttons[0] && gp.buttons[0].pressed);
        if (interactPressed && !gpPrevInteract) {
          triggerNearestInteraction();
        }
        gpPrevInteract = interactPressed;
        break;
      }
    }

    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    return { dx, dy };
  }

  function stepFixed(dt) {
    animTime += dt;

    // 1. Déplacement joueur local
    const { dx, dy } = getMoveInput();
    const speed = 104; // px/s
    if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
      me.isWalking = true;
      me.walkFrame += dt * 9;
      if (Math.abs(dx) > Math.abs(dy)) {
        me.dir = dx < 0 ? 'left' : 'right';
      } else {
        me.dir = dy < 0 ? 'up' : 'down';
      }
      const nx = me.x + dx * speed * dt;
      const ny = me.y + dy * speed * dt;
      if (!collidesAt(nx, me.y)) me.x = nx;
      if (!collidesAt(me.x, ny)) me.y = ny;

      // Quête explorateur dès qu'on marche sur la place
      if (me.x > 336 && me.x < 560 && me.y > 208 && me.y < 376) {
        markQuestDone('visit_village');
      }
    } else {
      me.isWalking = false;
      me.walkFrame = 0;
    }

    if (me.bubbleTimer > 0) {
      me.bubbleTimer = Math.max(0, me.bubbleTimer - dt);
      if (me.bubbleTimer === 0) me.bubbleText = '';
    }

    // 2. Broadcast position Realtime (~15 Hz)
    const now = performance.now();
    if (villageChannel && now - lastBroadcastPosAt > 66 && isHubVisible()) {
      lastBroadcastPosAt = now;
      broadcastMyPosition();
    }

    // 3. Interpolation des joueurs distants
    remotePlayers.forEach((rp) => {
      const ddx = rp.tx - rp.x;
      const ddy = rp.ty - rp.y;
      const dist = Math.hypot(ddx, ddy);
      if (dist > 0.8) {
        rp.x += ddx * Math.min(1, dt * 11);
        rp.y += ddy * Math.min(1, dt * 11);
        rp.isWalking = true;
        rp.walkFrame += dt * 9;
      } else {
        rp.isWalking = false;
        rp.walkFrame = 0;
      }
      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer = Math.max(0, rp.bubbleTimer - dt);
        if (rp.bubbleTimer === 0) rp.bubbleText = '';
      }
    });

    // 4. Animation PNJ
    NPCS.forEach((npc, idx) => {
      if (npc.patrolAxis !== 'none') {
        const wave = Math.sin(animTime * 0.7 + idx * 1.8);
        const prevX = npc.x;
        const prevY = npc.y;
        if (npc.patrolAxis === 'x') npc.x = npc.homeX + wave * npc.patrolRange;
        if (npc.patrolAxis === 'y') npc.y = npc.homeY + wave * npc.patrolRange;
        const moved = Math.hypot(npc.x - prevX, npc.y - prevY);
        npc.isWalking = moved > 0.05;
        if (npc.isWalking) {
          npc.walkT += dt * 6;
          if (npc.patrolAxis === 'x') npc.dir = npc.x >= prevX ? 'right' : 'left';
          else npc.dir = npc.y >= prevY ? 'down' : 'up';
        }
      }
      if (npc.bubbleTimer > 0) {
        npc.bubbleTimer = Math.max(0, npc.bubbleTimer - dt);
        if (npc.bubbleTimer === 0) npc.bubbleText = '';
      }
    });

    // 5. Particules (Pluie nocturne, Lucioles, Fumée cheminées)
    if (rainEnabled) {
      for (let i = 0; i < rainDrops.length; i++) {
        const r = rainDrops[i];
        r.x -= r.speed * 0.18 * dt;
        r.y += r.speed * dt;
        if (r.y > WORLD_H) {
          r.y = -8;
          r.x = Math.random() * (WORLD_W + 60);
        }
        if (r.x < 0) r.x += WORLD_W;
      }
    }

    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      f.phase += dt * 2.4;
      f.x += (f.vx + Math.cos(f.phase) * 6) * dt;
      f.y += (f.vy + Math.sin(f.phase) * 6) * dt;
      if (f.x < 24 || f.x > WORLD_W - 24) f.vx *= -1;
      if (f.y < 24 || f.y > WORLD_H - 24) f.vy *= -1;
    }

    if (Math.random() < dt * 4.5) {
      const chimBlds = BUILDINGS.filter((b) => b.chimney);
      const b = chimBlds[Math.floor(Math.random() * chimBlds.length)];
      if (b) {
        smokePuffs.push({
          x: b.x + b.w - 15 + (Math.random() - 0.5) * 3,
          y: b.y - 8,
          life: 1.8,
          maxLife: 1.8
        });
      }
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const s = smokePuffs[i];
      s.y -= 12 * dt;
      s.x += 4 * dt;
      s.life -= dt;
      if (s.life <= 0) smokePuffs.splice(i, 1);
    }

    // 6. Invite d'interaction proche
    updateInteractPrompt();
  }

  // ==================== RENDU CANVAS 60 FPS ====================
  let camX = 0;
  let camY = 0;
  let viewScale = 2;

  function renderFrame() {
    if (!ctx || !canvas || !staticMapCanvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 960;
    const cssH = canvas.clientHeight || 560;
    const targetW = Math.floor(cssW * dpr);
    const targetH = Math.floor(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    // Zoom pixel-perfect
    viewScale = cssW < 640 ? 2 * dpr : (cssW > 1360 ? 2.5 * dpr : 2 * dpr);
    const viewW = canvas.width / viewScale;
    const viewH = canvas.height / viewScale;

    camX = Math.max(0, Math.min(WORLD_W - viewW, me.x - viewW / 2));
    camY = Math.max(0, Math.min(WORLD_H - viewH, me.y - viewH / 2));
    if (viewW >= WORLD_W) camX = -(viewW - WORLD_W) / 2;
    if (viewH >= WORLD_H) camY = -(viewH - WORLD_H) / 2;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(viewScale, viewScale);
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // 1. Blit de la carte statique pré-rendue (Offscreen Canvas)
    ctx.drawImage(staticMapCanvas, 0, 0);

    // 2. Reflets d'eau nocturnes animés (lac bas-droite)
    for (let i = 0; i < 8; i++) {
      const rx = 720 + ((i * 23 + Math.floor(animTime * 6)) % 160);
      const ry = 468 + (i * 17) % 124;
      ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#7dd3fc';
      ctx.fillRect(rx, ry, 6 + (i % 3) * 2, 2);
    }

    // 3. Guirlande lumineuse entre la Grande Salle et le Podium
    const gStart = { x: 236, y: 120 };
    const gEnd = { x: 400, y: 248 };
    const gColors = ['#ff1b7c', '#facc15', '#38bdf8', '#4ade80'];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const gx = Math.round(gStart.x + (gEnd.x - gStart.x) * t);
      const sag = Math.sin(t * Math.PI) * 18;
      const gy = Math.round(gStart.y + (gEnd.y - gStart.y) * t + sag);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(gx, gy, 2, 2);
      if (i > 0 && i < 14) {
        const blink = (Math.floor(animTime * 3) + i) % gColors.length;
        ctx.fillStyle = gColors[blink];
        ctx.fillRect(gx - 1, gy + 1, 3, 4);
      }
    }

    // 4. Entités triées par Y (Y-sorting)
    const drawList = [];

    TREES.forEach((t) => {
      drawList.push({ y: t.y + 26, fn: () => drawTree(ctx, t) });
    });

    LAMPS.forEach((l) => {
      drawList.push({ y: l.y + 2, fn: () => drawLamp(ctx, l) });
    });

    // Champions sur le Podium Top 3
    drawList.push({ y: PODIUM.y + 44, fn: () => drawPodiumChampions(ctx) });

    // PNJ
    NPCS.forEach((npc) => {
      drawList.push({
        y: npc.y,
        fn: () => {
          drawPixelCharacter(ctx, npc.x, npc.y, npc.cfg, npc.dir, npc.walkT, npc.isWalking);
          drawNameAndBadges(ctx, npc.x, npc.y, npc.name, false, true);
          if (npc.bubbleText) drawSpeechBubble(ctx, npc.x, npc.y, npc.bubbleText);
        }
      });
    });

    // Autres joueurs connectés temps réel
    remotePlayers.forEach((rp) => {
      drawList.push({
        y: rp.y,
        fn: () => {
          drawPixelCharacter(ctx, rp.x, rp.y, rp.cfg || DEFAULT_AVATAR_CFG, rp.dir, rp.walkFrame, rp.isWalking);
          drawNameAndBadges(ctx, rp.x, rp.y, rp.username, false, false);
          if (rp.bubbleText) drawSpeechBubble(ctx, rp.x, rp.y, rp.bubbleText);
        }
      });
    });

    // Joueur local
    drawList.push({
      y: me.y,
      fn: () => {
        drawPixelCharacter(ctx, me.x, me.y, me.cfg, me.dir, me.walkFrame, me.isWalking);
        drawNameAndBadges(ctx, me.x, me.y, me.username, true, false);
        if (me.bubbleText) drawSpeechBubble(ctx, me.x, me.y, me.bubbleText);
      }
    });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    // 5. Fumée des cheminées
    smokePuffs.forEach((s) => {
      const alpha = Math.max(0, (s.life / s.maxLife) * 0.55);
      const sz = s.life < 0.9 ? 6 : 4;
      ctx.fillStyle = `rgba(203, 213, 225, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
    });

    // 6. Halos nocturnes des lampadaires (pixelés par anneaux carrés)
    LAMPS.forEach((l) => {
      const pulse = 0.09 + Math.sin(animTime * 3 + l.x) * 0.02;
      ctx.fillStyle = `rgba(250, 204, 21, ${pulse.toFixed(3)})`;
      ctx.fillRect(l.x - 22, l.y - 32, 44, 44);
      ctx.fillStyle = `rgba(254, 240, 138, ${(pulse + 0.04).toFixed(3)})`;
      ctx.fillRect(l.x - 10, l.y - 22, 20, 20);
    });

    // 7. Lucioles nocturnes
    fireflies.forEach((f) => {
      const glow = Math.sin(f.phase * 2) > -0.2;
      if (!glow) return;
      ctx.fillStyle = f.color;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
    });

    // 8. Météo Pluie nocturne (si activée dans Settings)
    if (rainEnabled) {
      ctx.fillStyle = 'rgba(10, 18, 42, 0.16)';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
      for (let i = 0; i < rainDrops.length; i++) {
        const r = rainDrops[i];
        const rx = Math.round(r.x);
        const ry = Math.round(r.y);
        ctx.fillRect(rx, ry, 1, r.len);
        ctx.fillRect(rx - 1, ry + r.len, 1, 2);
      }
    }

    ctx.restore();
  }

  function loop(ts) {
    if (mode !== 'village') {
      rafId = null;
      return;
    }
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    accTime += rawDt;

    while (accTime >= FIXED_DT) {
      stepFixed(FIXED_DT);
      accTime -= FIXED_DT;
    }
    renderFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  // ==================== INTERACTIONS BÂTIMENTS / PNJ / JOUEURS ====================
  function findNearestTarget() {
    let best = null;
    let bestDist = 48;

    BUILDINGS.forEach((b) => {
      const d = Math.hypot(me.x - b.doorX, me.y - b.doorY);
      if (d < bestDist) {
        bestDist = d;
        best = { type: 'building', data: b, label: `${b.name}` };
      }
    });

    BOARDS.forEach((bd) => {
      const d = Math.hypot(me.x - bd.interactX, me.y - bd.interactY);
      if (d < bestDist) {
        bestDist = d;
        best = { type: 'board', data: bd, label: `${bd.name}` };
      }
    });

    const podDist = Math.hypot(me.x - PODIUM.interactX, me.y - PODIUM.interactY);
    if (podDist < 54 && podDist < bestDist) {
      bestDist = podDist;
      best = { type: 'podium', data: PODIUM, label: PODIUM.name };
    }

    NPCS.forEach((npc) => {
      const d = Math.hypot(me.x - npc.x, me.y - npc.y);
      if (d < 42 && d < bestDist) {
        bestDist = d;
        best = { type: 'npc', data: npc, label: `PARLER À ${npc.name}` };
      }
    });

    return best;
  }

  let currentNearest = null;
  function updateInteractPrompt() {
    currentNearest = findNearestTarget();
    if (!promptEl || !promptTextEl) return;
    if (currentNearest) {
      promptTextEl.textContent = currentNearest.label;
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
    }
  }

  function triggerNearestInteraction() {
    const t = findNearestTarget();
    if (!t) return;
    if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');

    if (t.type === 'npc') {
      const npc = t.data;
      npc.bubbleText = npc.lines[npc.lineIdx % npc.lines.length];
      npc.lineIdx++;
      npc.bubbleTimer = 5.5;
      markQuestDone('talk_npc');
      return;
    }

    if (t.type === 'podium') {
      markQuestDone('check_podium');
      openPodiumModal();
      return;
    }

    const obj = t.data;
    if (obj.action === 'href' && obj.href) {
      window.location.href = obj.href;
    } else if (obj.action === 'open_arcade') {
      openArcadeHallModal();
    } else if (obj.action === 'open_cabin') {
      openCabinModal();
    } else if (obj.action === 'open_quests') {
      openQuestsModal();
    }
  }

  // Clic dans le canvas : joueur distant ou bâtiment
  function handleCanvasClick(ev) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const wx = ((ev.clientX - rect.left) * dpr) / viewScale + camX;
    const wy = ((ev.clientY - rect.top) * dpr) / viewScale + camY;

    // 1. Joueur distant cliqué -> fiche joueur + bouton Ami
    let clickedPlayer = null;
    remotePlayers.forEach((rp) => {
      if (Math.hypot(wx - rp.x, wy - (rp.y - 8)) < 18) {
        clickedPlayer = rp;
      }
    });
    if (clickedPlayer) {
      openVillagePlayerModal(clickedPlayer);
      return;
    }

    // 2. PNJ cliqué
    for (let i = 0; i < NPCS.length; i++) {
      const npc = NPCS[i];
      if (Math.hypot(wx - npc.x, wy - (npc.y - 8)) < 18) {
        npc.bubbleText = npc.lines[npc.lineIdx % npc.lines.length];
        npc.lineIdx++;
        npc.bubbleTimer = 5.5;
        markQuestDone('talk_npc');
        return;
      }
    }

    // 3. Podium cliqué
    if (wx >= PODIUM.x && wx <= PODIUM.x + PODIUM.w && wy >= PODIUM.y - 24 && wy <= PODIUM.y + PODIUM.h) {
      markQuestDone('check_podium');
      openPodiumModal();
      return;
    }

    // 4. Bâtiment ou tableau cliqué
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) {
        if (b.action === 'href' && b.href) window.location.href = b.href;
        else if (b.action === 'open_arcade') openArcadeHallModal();
        else if (b.action === 'open_cabin') openCabinModal();
        return;
      }
    }
    for (let i = 0; i < BOARDS.length; i++) {
      const bd = BOARDS[i];
      if (wx >= bd.x - 4 && wx <= bd.x + bd.w + 4 && wy >= bd.y - 4 && wy <= bd.y + bd.h + 4) {
        if (bd.action === 'href' && bd.href) window.location.href = bd.href;
        else if (bd.action === 'open_quests') openQuestsModal();
        return;
      }
    }
  }

  // ==================== MODALES DU VILLAGE ====================
  function openModal(title, renderFn) {
    if (!modalBackdropEl || !modalTitleEl || !modalBodyEl) return;
    modalTitleEl.textContent = title;
    modalBodyEl.textContent = '';
    renderFn(modalBodyEl);
    modalBackdropEl.classList.remove('hidden');
  }

  function closeModal() {
    if (modalBackdropEl) modalBackdropEl.classList.add('hidden');
  }

  function openArcadeHallModal() {
    openModal("GRANDE SALLE D'ARCADE", (body) => {
      const p = document.createElement('p');
      p.className = 'arc-friends-empty';
      p.textContent = 'Choisis ta destination : lance directement le catalogue classique des mini-jeux ou consulte les classements mondiaux.';

      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '10px';
      row.style.flexWrap = 'wrap';

      const catBtn = document.createElement('button');
      catBtn.type = 'button';
      catBtn.className = 'village-btn village-btn-primary';
      catBtn.textContent = 'OUVRIR LE CATALOGUE DES JEUX';
      catBtn.addEventListener('click', () => {
        closeModal();
        setMode('catalog');
      });

      const lbLink = document.createElement('a');
      lbLink.href = 'leaderboard.html';
      lbLink.className = 'village-btn village-btn-gold';
      lbLink.textContent = 'CLASSEMENTS MONDIAUX';

      const duoLink = document.createElement('a');
      duoLink.href = 'games/duo.html';
      duoLink.className = 'village-btn village-btn-pink';
      duoLink.textContent = 'MODE DUO 2 JOUEURS';

      row.append(catBtn, lbLink, duoLink);
      body.append(p, row);
    });
  }

  function openPodiumModal() {
    openModal('PODIUM TOP 3 MONDIAL', (body) => {
      if (!top3Players.length) {
        const p = document.createElement('p');
        p.className = 'arc-friends-empty';
        p.textContent = 'Chargement du classement mondial en cours...';
        body.appendChild(p);
      } else {
        top3Players.forEach((pl, idx) => {
          const row = document.createElement('div');
          row.className = 'arc-friend-row';

          const left = document.createElement('div');
          left.className = 'arc-friend-left';

          const rankTag = document.createElement('span');
          rankTag.className = `rank-pos rank-pos-${idx + 1}`;
          rankTag.textContent = `#${idx + 1}`;
          left.appendChild(rankTag);

          if (window.ArcadaAuth && window.ArcadaAuth.createAvatarEl) {
            left.appendChild(window.ArcadaAuth.createAvatarEl(pl, 28));
          }

          const info = document.createElement('div');
          info.className = 'arc-friend-info';
          const nRow = document.createElement('div');
          nRow.className = 'arc-friend-name-row';
          const nm = document.createElement('span');
          nm.className = 'arc-friend-name';
          nm.textContent = pl.username;
          nRow.appendChild(nm);
          if (window.ArcadaAuth) {
            if (window.ArcadaAuth.isAdmin(pl.username)) nRow.appendChild(window.ArcadaAuth.createAdminBadge(12));
            const sp = window.ArcadaAuth.createSpecialBadge(pl.username, 12);
            if (sp) nRow.appendChild(sp);
          }
          const sc = document.createElement('div');
          sc.className = 'arc-friend-status';
          sc.textContent = `${Number(pl.global_score || 0).toLocaleString('fr-FR')} PTS`;
          info.append(nRow, sc);
          left.appendChild(info);

          const actions = document.createElement('div');
          actions.className = 'arc-friend-actions';
          if (window.ArcadaFriends) {
            actions.appendChild(window.ArcadaFriends.createFriendActionButton({ id: pl.user_id, username: pl.username }));
          }
          row.append(left, actions);
          body.appendChild(row);
        });
      }

      const link = document.createElement('a');
      link.href = 'leaderboard.html';
      link.className = 'village-btn village-btn-gold';
      link.textContent = 'VOIR TOUT LE CLASSEMENT';
      body.appendChild(link);
    });
  }

  function openQuestsModal() {
    openModal('TABLEAU DES QUÊTES DU JOUR', (body) => {
      const prog = loadQuestProgress();
      DAILY_QUESTS.forEach((q) => {
        const done = Boolean(prog[q.id]);
        const item = document.createElement('div');
        item.className = 'quest-item' + (done ? ' is-done' : '');

        const left = document.createElement('div');
        const t = document.createElement('div');
        t.className = 'quest-title';
        t.textContent = (done ? '[OK] ' : '[ ] ') + q.title;
        const d = document.createElement('div');
        d.className = 'quest-desc';
        d.textContent = q.desc;
        left.append(t, d);

        const rew = document.createElement('div');
        rew.className = 'quest-reward';
        rew.textContent = done ? 'COMPLÉTÉE' : q.reward;

        item.append(left, rew);
        body.appendChild(item);
      });
    });
  }

  function openCabinModal() {
    const draft = Object.assign({}, me.cfg);
    openModal('CABINE / INVENTAIRE AVATAR', (body) => {
      const grid = document.createElement('div');
      grid.className = 'avatar-editor-grid';

      const prevBox = document.createElement('div');
      prevBox.className = 'avatar-preview-box';
      const prevCanvas = document.createElement('canvas');
      prevCanvas.width = 48;
      prevCanvas.height = 48;
      prevCanvas.className = 'avatar-preview-canvas';
      const pctx = prevCanvas.getContext('2d');
      pctx.imageSmoothingEnabled = false;

      function redrawPreview() {
        pctx.clearRect(0, 0, 48, 48);
        pctx.fillStyle = '#121c38';
        pctx.fillRect(0, 0, 48, 48);
        pctx.save();
        pctx.scale(2, 2);
        drawPixelCharacter(pctx, 12, 21, draft, 'down', 0, false);
        pctx.restore();
      }
      redrawPreview();

      const lbl = document.createElement('span');
      lbl.style.fontSize = '0.56rem';
      lbl.style.color = '#93c5fd';
      lbl.textContent = me.username;
      prevBox.append(prevCanvas, lbl);

      const ctrlCol = document.createElement('div');
      ctrlCol.className = 'avatar-controls-col';

      const fields = [
        { key: 'skin', label: 'PEAU', max: AVATAR_SKINS.length, names: ['CLAIRE', 'DORÉE', 'HÂLÉE', 'AMBRÉE', 'ÉBÈNE', 'CYBER'] },
        { key: 'hairStyle', label: 'COIFFURE', max: AVATAR_HAIR_STYLES.length, names: AVATAR_HAIR_STYLES },
        { key: 'hairColor', label: 'COULEUR CHEVEUX', max: AVATAR_HAIR_COLORS.length, names: ['NUIT', 'BRUN', 'OR', 'RUBIS', 'AZUR', 'VIOLET', 'MENTHE', 'NEIGE'] },
        { key: 'outfit', label: 'TENUE', max: AVATAR_OUTFITS.length, names: AVATAR_OUTFITS },
        { key: 'outfitColor', label: 'COULEUR TENUE', max: AVATAR_OUTFIT_COLORS.length, names: ['BLEU', 'ROUGE', 'VERT', 'VIOLET', 'AMBRE', 'CYAN', 'ROSE', 'ACIER'] },
        { key: 'accessory', label: 'ACCESSOIRE', max: AVATAR_ACCESSORIES.length, names: AVATAR_ACCESSORIES }
      ];

      fields.forEach((f) => {
        const row = document.createElement('div');
        row.className = 'avatar-row';
        const lEl = document.createElement('span');
        lEl.textContent = f.label;

        const right = document.createElement('div');
        right.className = 'avatar-row-ctrl';

        const prevB = document.createElement('button');
        prevB.type = 'button';
        prevB.className = 'avatar-step-btn';
        prevB.textContent = '<';

        const valEl = document.createElement('span');
        valEl.className = 'avatar-step-val';
        valEl.textContent = f.names[draft[f.key] % f.max];

        const nextB = document.createElement('button');
        nextB.type = 'button';
        nextB.className = 'avatar-step-btn';
        nextB.textContent = '>';

        function step(delta) {
          draft[f.key] = (draft[f.key] + delta + f.max) % f.max;
          valEl.textContent = f.names[draft[f.key]];
          redrawPreview();
        }
        prevB.addEventListener('click', () => step(-1));
        nextB.addEventListener('click', () => step(1));

        right.append(prevB, valEl, nextB);
        row.append(lEl, right);
        ctrlCol.appendChild(row);
      });

      grid.append(prevBox, ctrlCol);

      const saveRow = document.createElement('div');
      saveRow.style.display = 'flex';
      saveRow.style.justifyContent = 'flex-end';
      saveRow.style.gap = '8px';

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'village-btn village-btn-primary';
      saveBtn.textContent = 'ENREGISTRER MON AVATAR';
      saveBtn.addEventListener('click', async () => {
        saveBtn.disabled = true;
        me.cfg = Object.assign({}, draft);
        markQuestDone('custom_avatar');
        try {
          if (window.ArcadaAuth && window.ArcadaAuth.updateAvatarConfig) {
            await window.ArcadaAuth.updateAvatarConfig(me.cfg);
          } else {
            window.localStorage.setItem('arcada_avatar_cfg_v1', JSON.stringify(me.cfg));
          }
        } catch (_) {}
        syncPresenceTrack();
        closeModal();
      });

      saveRow.appendChild(saveBtn);
      body.append(grid, saveRow);
    });
  }

  function openVillagePlayerModal(rp) {
    openModal(`JOUEUR : ${rp.username}`, (body) => {
      const row = document.createElement('div');
      row.className = 'arc-friend-row';

      const left = document.createElement('div');
      left.className = 'arc-friend-left';
      const info = document.createElement('div');
      info.className = 'arc-friend-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'arc-friend-name-row';
      const nm = document.createElement('span');
      nm.className = 'arc-friend-name';
      nm.textContent = rp.username;
      nameRow.appendChild(nm);
      if (window.ArcadaAuth) {
        if (window.ArcadaAuth.isAdmin(rp.username)) nameRow.appendChild(window.ArcadaAuth.createAdminBadge(12));
        const sp = window.ArcadaAuth.createSpecialBadge(rp.username, 12);
        if (sp) nameRow.appendChild(sp);
      }

      const status = document.createElement('div');
      status.className = 'arc-friend-status is-online';
      const dot = document.createElement('span');
      dot.className = 'arc-friend-dot';
      const stMeta = (rp.userId && window.ArcadaFriends)
        ? window.ArcadaFriends.getStatusMeta(rp.userId)
        : { label: 'DANS LE VILLAGE ARCADA' };
      const txt = document.createElement('span');
      txt.textContent = stMeta.label;
      status.append(dot, txt);

      info.append(nameRow, status);
      left.appendChild(info);
      row.appendChild(left);
      body.appendChild(row);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';
      actions.style.flexWrap = 'wrap';

      if (rp.userId && window.ArcadaFriends) {
        actions.appendChild(window.ArcadaFriends.createFriendActionButton({
          id: rp.userId,
          username: rp.username
        }));
      } else {
        const note = document.createElement('span');
        note.className = 'arc-friends-empty';
        note.textContent = 'Ce joueur visite le village en mode invité.';
        actions.appendChild(note);
      }

      if (rp.userId && window.ArcadaChat && typeof window.ArcadaChat.openDm === 'function') {
        const mpBtn = document.createElement('button');
        mpBtn.type = 'button';
        mpBtn.className = 'arc-btn arc-btn-cyan';
        mpBtn.textContent = 'MESSAGE PRIVÉ';
        mpBtn.addEventListener('click', () => {
          closeModal();
          window.ArcadaChat.openDm({ id: rp.userId, username: rp.username, avatar_url: rp.avatarUrl || null });
        });
        actions.appendChild(mpBtn);
      }

      body.appendChild(actions);
    });
  }

  // ==================== TCHAT DE VILLAGE TEMPS RÉEL (ANTI-SPAM 2 S + XSS) ====================
  function appendVillageChatLine(author, text, isSystem = false) {
    if (!chatLogEl) return;
    const line = document.createElement('div');
    line.className = 'village-chat-line';
    const aEl = document.createElement('span');
    aEl.className = 'village-chat-author' + (isSystem ? ' is-sys' : '');
    aEl.textContent = `${author}:`;
    const tEl = document.createElement('span');
    tEl.textContent = ' ' + text; // DOM textContent = anti-XSS 100 % sûr
    line.append(aEl, tEl);
    chatLogEl.appendChild(line);
    while (chatLogEl.children.length > 40) {
      chatLogEl.removeChild(chatLogEl.firstChild);
    }
    chatLogEl.scrollTop = chatLogEl.scrollHeight;
  }

  function showChatError(msg) {
    if (!chatErrEl) return;
    if (!msg) {
      chatErrEl.textContent = '';
      chatErrEl.classList.add('hidden');
    } else {
      chatErrEl.textContent = msg;
      chatErrEl.classList.remove('hidden');
    }
  }

  function sendVillageChat(rawText) {
    const clean = sanitizeText(rawText, 120);
    if (!clean) return;
    const now = Date.now();
    const diff = now - lastChatSentAt;
    if (diff < CHAT_COOLDOWN_MS) {
      const waitSec = ((CHAT_COOLDOWN_MS - diff) / 1000).toFixed(1);
      showChatError(`Anti-spam : attends ${waitSec}s.`);
      return;
    }
    showChatError('');
    lastChatSentAt = now;

    // Bulle au-dessus de mon personnage + log local
    me.bubbleText = clean;
    me.bubbleTimer = 6.0;
    appendVillageChatLine(me.username, clean, false);
    markQuestDone('say_hello');

    if (villageChannel && isHubVisible()) {
      villageChannel.send({
        type: 'broadcast',
        event: 'village_chat',
        payload: {
          key: me.id,
          userId: me.userId,
          username: me.username,
          text: clean
        }
      }).catch(() => {});
    }
  }

  // ==================== SUPABASE REALTIME PRESENCE & BROADCAST ====================
  function isHubVisible() {
    if (window.ArcadaSettings && typeof window.ArcadaSettings.get === 'function') {
      return window.ArcadaSettings.get().hubVisible !== false;
    }
    return true;
  }

  function syncIdentityFromAuth() {
    const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : { user: null, profile: null };
    if (st.user && st.profile) {
      me.userId = String(st.user.id);
      me.id = 'u_' + me.userId;
      me.username = String(st.profile.username || 'JOUEUR');
      if (st.profile.avatar_config && typeof st.profile.avatar_config === 'object' && Object.keys(st.profile.avatar_config).length > 0) {
        me.cfg = Object.assign({}, DEFAULT_AVATAR_CFG, st.profile.avatar_config);
      } else {
        me.cfg = loadLocalAvatarCfg();
      }
    } else {
      me.userId = null;
      me.username = 'INVITÉ';
      me.cfg = loadLocalAvatarCfg();
    }
  }

  function syncPresenceTrack() {
    if (!villageChannel) return;
    if (!isHubVisible()) {
      try { villageChannel.untrack(); } catch (_) {}
      return;
    }
    try {
      villageChannel.track({
        key: me.id,
        userId: me.userId,
        username: me.username,
        x: Math.round(me.x),
        y: Math.round(me.y),
        dir: me.dir,
        cfg: me.cfg
      });
    } catch (_) {}
  }

  function broadcastMyPosition() {
    if (!villageChannel || !isHubVisible()) return;
    try {
      villageChannel.send({
        type: 'broadcast',
        event: 'village_pos',
        payload: {
          key: me.id,
          userId: me.userId,
          username: me.username,
          x: Math.round(me.x),
          y: Math.round(me.y),
          dir: me.dir,
          cfg: me.cfg
        }
      });
    } catch (_) {}
  }

  function connectVillageRealtime() {
    if (!window.ArcadaAuth || !window.ArcadaAuth.createRealtimeChannel) return;
    if (villageChannel) {
      window.ArcadaAuth.removeRealtimeChannel(villageChannel);
      villageChannel = null;
    }

    const ch = window.ArcadaAuth.createRealtimeChannel('arcada-village-v2', {
      config: { presence: { key: me.id }, broadcast: { self: false } }
    });
    if (!ch) return;
    villageChannel = ch;

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState() || {};
      const activeKeys = new Set();
      Object.keys(state).forEach((k) => {
        if (k === me.id) return;
        const arr = state[k];
        const info = Array.isArray(arr) ? arr[arr.length - 1] : null;
        if (!info) return;
        activeKeys.add(k);
        const existing = remotePlayers.get(k);
        if (existing) {
          existing.username = sanitizeText(info.username || existing.username, 24);
          existing.cfg = info.cfg || existing.cfg;
          if (typeof info.x === 'number') existing.tx = info.x;
          if (typeof info.y === 'number') existing.ty = info.y;
          if (info.dir) existing.dir = info.dir;
        } else {
          remotePlayers.set(k, {
            id: k,
            userId: info.userId || null,
            username: sanitizeText(info.username || 'JOUEUR', 24),
            x: typeof info.x === 'number' ? info.x : 448,
            y: typeof info.y === 'number' ? info.y : 356,
            tx: typeof info.x === 'number' ? info.x : 448,
            ty: typeof info.y === 'number' ? info.y : 356,
            dir: info.dir || 'down',
            walkFrame: 0,
            isWalking: false,
            cfg: info.cfg || DEFAULT_AVATAR_CFG,
            bubbleText: '',
            bubbleTimer: 0
          });
        }
      });
      // Retirer les joueurs déconnectés
      Array.from(remotePlayers.keys()).forEach((k) => {
        if (!activeKeys.has(k)) remotePlayers.delete(k);
      });
    });

    ch.on('broadcast', { event: 'village_pos' }, (msg) => {
      const p = msg && msg.payload;
      if (!p || !p.key || p.key === me.id) return;
      const existing = remotePlayers.get(p.key);
      if (existing) {
        existing.tx = Math.max(20, Math.min(WORLD_W - 20, Number(p.x) || existing.tx));
        existing.ty = Math.max(20, Math.min(WORLD_H - 20, Number(p.y) || existing.ty));
        existing.dir = p.dir || existing.dir;
        if (p.cfg) existing.cfg = p.cfg;
        if (p.username) existing.username = sanitizeText(p.username, 24);
      } else {
        remotePlayers.set(p.key, {
          id: p.key,
          userId: p.userId || null,
          username: sanitizeText(p.username || 'JOUEUR', 24),
          x: Number(p.x) || 448,
          y: Number(p.y) || 356,
          tx: Number(p.x) || 448,
          ty: Number(p.y) || 356,
          dir: p.dir || 'down',
          walkFrame: 0,
          isWalking: false,
          cfg: p.cfg || DEFAULT_AVATAR_CFG,
          bubbleText: '',
          bubbleTimer: 0
        });
      }
    });

    ch.on('broadcast', { event: 'village_chat' }, (msg) => {
      const p = msg && msg.payload;
      if (!p || !p.text) return;
      const clean = sanitizeText(p.text, 120);
      const author = sanitizeText(p.username || 'JOUEUR', 24);
      if (!clean) return;
      appendVillageChatLine(author, clean, false);
      const rp = remotePlayers.get(p.key);
      if (rp) {
        rp.bubbleText = clean;
        rp.bubbleTimer = 6.0;
      }
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        syncPresenceTrack();
      }
    });
  }

  // ==================== BASCULE VILLAGE <-> CATALOGUE CLASSIQUE ====================
  function setMode(nextMode) {
    mode = nextMode === 'catalog' ? 'catalog' : 'village';
    if (sectionEl) sectionEl.classList.toggle('is-hidden', mode !== 'village');
    if (catalogWrapEl) catalogWrapEl.classList.toggle('is-village-mode', mode === 'village');
    if (returnBarEl) returnBarEl.classList.toggle('is-visible', mode === 'catalog');

    try {
      const url = new URL(window.location.href);
      if (mode === 'catalog') url.searchParams.set('view', 'catalog');
      else url.searchParams.delete('view');
      window.history.replaceState({}, '', url.toString());
    } catch (_) {}

    if (mode === 'village') {
      lastTs = 0;
      if (!rafId) rafId = window.requestAnimationFrame(loop);
    } else if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // ==================== CONTRÔLES TACTILES ====================
  function updateTouchControlsVisibility() {
    if (!touchControlsEl) return;
    const pref = window.ArcadaSettings ? window.ArcadaSettings.get().touchPad : 'auto';
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const show = pref === 'on' || (pref === 'auto' && isTouch);
    touchControlsEl.classList.toggle('is-visible', show);
  }

  function bindTouchStick() {
    if (!stickZoneEl || !stickKnobEl) return;
    let pointerId = null;

    function updateStick(clientX, clientY) {
      const r = stickZoneEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const maxR = r.width * 0.36;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      stickKnobEl.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
      touchStick.active = d > 6;
      touchStick.dx = dx / maxR;
      touchStick.dy = dy / maxR;
    }

    stickZoneEl.addEventListener('pointerdown', (e) => {
      pointerId = e.pointerId;
      stickZoneEl.setPointerCapture(pointerId);
      updateStick(e.clientX, e.clientY);
    });
    stickZoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointerId) return;
      updateStick(e.clientX, e.clientY);
    });
    const end = (e) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      touchStick.active = false;
      touchStick.dx = 0;
      touchStick.dy = 0;
      stickKnobEl.style.transform = 'translate(0, 0)';
    };
    stickZoneEl.addEventListener('pointerup', end);
    stickZoneEl.addEventListener('pointercancel', end);
  }

  // ==================== INITIALISATION DU VILLAGE ====================
  function mount() {
    if (mounted) return;
    sectionEl = document.getElementById('villageSection');
    canvas = document.getElementById('villageCanvas');
    catalogWrapEl = document.getElementById('classicCatalogWrap');
    returnBarEl = document.getElementById('catalogReturnBar');
    if (!sectionEl || !canvas) return;
    mounted = true;

    ctx = canvas.getContext('2d');
    promptEl = document.getElementById('villageInteractPrompt');
    promptTextEl = document.getElementById('villageInteractText');
    chatBoxEl = document.getElementById('villageChatBox');
    chatLogEl = document.getElementById('villageChatLog');
    chatInputEl = document.getElementById('villageChatInput');
    chatErrEl = document.getElementById('villageChatErr');
    chatToggleBtn = document.getElementById('villageChatToggle');
    friendsNotifEl = document.getElementById('villageFriendsNotif');
    modalBackdropEl = document.getElementById('villageModalBackdrop');
    modalTitleEl = document.getElementById('villageModalTitle');
    modalBodyEl = document.getElementById('villageModalBody');
    touchControlsEl = document.getElementById('villageTouchControls');
    stickZoneEl = document.getElementById('villageStickZone');
    stickKnobEl = document.getElementById('villageStickKnob');

    buildColliders();
    initParticles();
    buildStaticMap();

    // Boutons HUD
    const toCatalogBtn = document.getElementById('villageToCatalogBtn');
    if (toCatalogBtn) toCatalogBtn.addEventListener('click', () => setMode('catalog'));

    const backVillageBtn = document.getElementById('returnToVillageBtn');
    if (backVillageBtn) backVillageBtn.addEventListener('click', () => setMode('village'));

    const friendsBtn = document.getElementById('villageFriendsBtn');
    if (friendsBtn) {
      friendsBtn.addEventListener('click', () => {
        if (window.ArcadaFriends) window.ArcadaFriends.openFriendsModal();
      });
    }

    const cabinBtn = document.getElementById('villageCabinBtn');
    if (cabinBtn) cabinBtn.addEventListener('click', openCabinModal);

    if (promptEl) promptEl.addEventListener('click', triggerNearestInteraction);

    const touchOkBtn = document.getElementById('villageTouchOk');
    if (touchOkBtn) touchOkBtn.addEventListener('click', triggerNearestInteraction);

    const modalClose = document.getElementById('villageModalClose');
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalBackdropEl) {
      modalBackdropEl.addEventListener('click', (e) => {
        if (e.target === modalBackdropEl) closeModal();
      });
    }

    // Tchat de village
    const chatForm = document.getElementById('villageChatForm');
    if (chatForm && chatInputEl) {
      chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = chatInputEl.value;
        chatInputEl.value = '';
        sendVillageChat(val);
        chatInputEl.blur();
      });
    }
    if (chatToggleBtn && chatBoxEl) {
      chatToggleBtn.addEventListener('click', () => {
        const col = chatBoxEl.classList.toggle('is-collapsed');
        chatToggleBtn.textContent = col ? '+' : '-';
      });
    }
    appendVillageChatLine('ARCADA', 'Bienvenue dans le village nocturne ! Touche T pour parler, E pour interagir.', true);

    // Clavier
    window.addEventListener('keydown', (e) => {
      if (mode !== 'village') return;
      const activeTag = document.activeElement ? document.activeElement.tagName : '';
      if (e.key === 'Escape') {
        closeModal();
        if (chatInputEl && document.activeElement === chatInputEl) chatInputEl.blur();
        return;
      }
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (e.code === 'KeyT' && chatInputEl) {
        e.preventDefault();
        if (chatBoxEl) chatBoxEl.classList.remove('is-collapsed');
        chatInputEl.focus();
        return;
      }
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
        if (currentNearest) {
          e.preventDefault();
          triggerNearestInteraction();
          return;
        }
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      keysDown.add(e.code);
    });
    window.addEventListener('keyup', (e) => keysDown.delete(e.code));
    window.addEventListener('blur', () => keysDown.clear());

    canvas.addEventListener('click', handleCanvasClick);
    bindTouchStick();

    // Paramètres (pluie nocturne, visibilité hub, manette tactile)
    if (window.ArcadaSettings) {
      const s = window.ArcadaSettings.get();
      rainEnabled = s.villageRain !== false;
      updateTouchControlsVisibility();
      window.ArcadaSettings.onChange((next) => {
        rainEnabled = next.villageRain !== false;
        updateTouchControlsVisibility();
        syncPresenceTrack();
      });
    }

    // Pastille notifications demandes d'amis
    if (window.ArcadaFriends) {
      window.ArcadaFriends.onChange((snap) => {
        if (!friendsNotifEl) return;
        const n = snap.incoming ? snap.incoming.length : 0;
        friendsNotifEl.textContent = String(n);
        friendsNotifEl.classList.toggle('hidden', n <= 0);
      });
    }

    // Auth + Top 3 + Realtime
    if (window.ArcadaAuth) {
      window.ArcadaAuth.ready().then(() => {
        syncIdentityFromAuth();
        loadTop3Leaderboard();
        connectVillageRealtime();
      });
      window.ArcadaAuth.onChange(() => {
        syncIdentityFromAuth();
        connectVillageRealtime();
      });
    } else {
      me.cfg = loadLocalAvatarCfg();
    }

    window.addEventListener('pagehide', () => {
      if (villageChannel && window.ArcadaAuth && window.ArcadaAuth.removeRealtimeChannel) {
        window.ArcadaAuth.removeRealtimeChannel(villageChannel);
      }
    });

    // Mode initial (?view=catalog ouvre directement le catalogue)
    const qs = new URLSearchParams(window.location.search);
    setMode(qs.get('view') === 'catalog' ? 'catalog' : 'village');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  window.ArcadaVillage = Object.freeze({
    setMode,
    openCabinModal,
    openQuestsModal,
    openPodiumModal,
    getMode: () => mode
  });
})();
