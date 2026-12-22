// Arcada — Village Nocturne 16-bit RPG & Arène Online (Refonte complète Night City Lo-Fi)
// Carte 2000x1320 (cache OffscreenCanvas 4000x2640) • 7 bâtiments uniques avec entrée porte style Pokémon
// Podium Top 3 (1er Multicolore + poussin animé, 2e Rouge, 3e Violet) & Château reculé • Quêtes Horaires 1h
// 3 Musiciens + 20 PNJ contemplatifs (zéro nom/interaction) • Météo Pluie/Neige • Sapin lumineux • Zone secrète
// Mode Online (?lobby=...) : Ambiance Cyber-Espace, Fontaine Cyber-Cristal, zéro podium/panneaux/entrées maisons.
(function () {
  if (window.ArcadaVillage) return;

  // ==================== CONSTANTES MONDE (2000x1320 => CACHE 4000x2640) ====================
  const WORLD_W = 2000;
  const WORLD_H = 1320;
  const PIXEL_SCALE = 2;
  const CACHE_W = WORLD_W * PIXEL_SCALE; // 4000
  const CACHE_H = WORLD_H * PIXEL_SCALE; // 2640
  const VIEW_LOGIC_H = 440;
  const FIXED_DT = 1 / 60;
  const CHAT_COOLDOWN_MS = 2000;
  const PLAYER_SPEED = 176;
  const WANDER_SPEED = 46;
  const SPAWN_X = 960;
  const SPAWN_Y = 758;

  // Grille de collisions strictes (cellule 8x8 px logiques => 250x165)
  const COLL_CELL = 8;
  const COLL_W = Math.ceil(WORLD_W / COLL_CELL);
  const COLL_H = Math.ceil(WORLD_H / COLL_CELL);
  const collGrid = new Uint8Array(COLL_W * COLL_H);

  // ==================== PALETTES AVATAR RPG 16-BIT (HOMME & FEMME) ====================
  const AVATAR_SKINS = [
    { base: '#f7d2ab', hi: '#ffe6c9', sh: '#cfa078' },
    { base: '#e5b084', hi: '#f5c79e', sh: '#b8825a' },
    { base: '#c78a59', hi: '#dea06f', sh: '#94613b' },
    { base: '#9c6239', hi: '#b5774b', sh: '#6e4021' },
    { base: '#6e4226', hi: '#8a5534', sh: '#4a2a16' },
    { base: '#d6e3f5', hi: '#eef6ff', sh: '#9eb3d1' }
  ];
  const AVATAR_HAIR_STYLES = ['COURT', 'PIC', 'LONG', 'COUETTE', 'BOUCLE', 'RASÉ'];
  const AVATAR_HAIR_COLORS = [
    { base: '#24223a', hi: '#413e63', sh: '#12101f' },
    { base: '#704227', hi: '#965c3a', sh: '#472816' },
    { base: '#dca028', hi: '#f7ca57', sh: '#9e6b14' },
    { base: '#bd334a', hi: '#e85870', sh: '#7d1b2c' },
    { base: '#2c7ee8', hi: '#60a9ff', sh: '#1a4f99' },
    { base: '#8b5cf6', hi: '#b28dff', sh: '#5733ab' },
    { base: '#12a373', hi: '#3ad49e', sh: '#0a6648' },
    { base: '#dce6f2', hi: '#ffffff', sh: '#9aaac2' }
  ];
  const AVATAR_OUTFITS = ['TUNIQUE', 'VESTE', 'CAPE', 'ARMURE', 'HOODIE', 'GAMER'];
  const AVATAR_OUTFIT_COLORS = [
    { base: '#2968db', hi: '#5492ff', sh: '#19408c' },
    { base: '#d4313d', hi: '#f75c68', sh: '#8c1b24' },
    { base: '#1c964e', hi: '#43c978', sh: '#105c30' },
    { base: '#8c3be0', hi: '#b46eff', sh: '#571f91' },
    { base: '#d97a16', hi: '#f7a540', sh: '#8f4c09' },
    { base: '#0e90ad', hi: '#38c4e0', sh: '#08596b' },
    { base: '#e04892', hi: '#ff7db9', sh: '#91245a' },
    { base: '#44536b', hi: '#687b99', sh: '#283242' }
  ];
  const AVATAR_ACCESSORIES = ['AUCUN', 'CASQUETTE', 'LUNETTES', 'COURONNE', 'ÉCOUTEURS', 'BANDEAU'];

  const DEFAULT_AVATAR_CFG = {
    gender: 'male',
    skin: 0,
    hairStyle: 1,
    hairColor: 0,
    outfit: 0,
    outfitColor: 0,
    accessory: 0
  };

  // ==================== ÉTAT SALON PRIVÉ (MODE ONLINE) ====================
  const villageUrlParams = new URLSearchParams(window.location.search);
  const rawLobbyParam = villageUrlParams.get('lobby');
  const lobbyCode = rawLobbyParam
    ? (window.ArcadaOnline
      ? window.ArcadaOnline.normalizeLobbyCode(rawLobbyParam)
      : String(rawLobbyParam).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))
    : '';
  const isPrivateLobby = /^[A-Z0-9]{5}$/.test(lobbyCode);

  // ==================== RIVIÈRE AGRANDIE & GRANDS PONTS ====================
  function riverCenterX(y) {
    return 1430 + Math.sin(y * 0.0048) * 56 + Math.cos(y * 0.0102 + 0.6) * 18;
  }

  function riverHalfW(y) {
    return 54 + Math.sin(y * 0.009 + 1.1) * 8;
  }

  const BRIDGES = [
    { id: 'bridge_north', y1: 550, y2: 626, isGrand: true },
    { id: 'bridge_south', y1: 1038, y2: 1098, isGrand: false }
  ];

  function isOnBridge(x, y) {
    for (let i = 0; i < BRIDGES.length; i++) {
      const br = BRIDGES[i];
      if (y >= br.y1 + 4 && y <= br.y2 - 4) {
        const cx = riverCenterX(y);
        const hw = riverHalfW(y) + 22;
        if (Math.abs(x - cx) <= hw) return true;
      }
    }
    return false;
  }

  function isNearRiver(x, y, extraMargin = 14) {
    const cx = riverCenterX(y);
    const hw = riverHalfW(y) + extraMargin;
    return Math.abs(x - cx) <= hw;
  }

  // ==================== 7 BÂTIMENTS UNIQUES (PORTES STYLE POKÉMON) ====================
  const BUILDINGS = [
    {
      id: 'arcade',
      style: 'arcade',
      name: 'MAISON DES JEUX LOCAUX',
      subtitle: 'Tableau de bord des jeux locaux (index.html)',
      x: 340, y: 240, w: 210, h: 136,
      baseOffsetY: 72,
      parvis: { x: 408, y: 376, w: 74, h: 30 },
      door: { x: 421, y: 334, w: 48, h: 42, approachX: 445, approachY: 390 },
      chimney: { ox: 174, oy: -8 },
      fadeAlpha: 1,
      action: 'href', href: 'index.html'
    },
    {
      id: 'castle',
      style: 'castle',
      name: 'CHÂTEAU DES CLASSEMENTS',
      subtitle: 'Classement mondial (leaderboard.html)',
      x: 876, y: 52, w: 168, h: 180,
      baseOffsetY: 108,
      parvis: { x: 920, y: 232, w: 80, h: 32 },
      door: { x: 942, y: 196, w: 36, h: 36, approachX: 960, approachY: 246 },
      chimney: null,
      fadeAlpha: 1,
      action: 'href', href: 'leaderboard.html'
    },
    {
      id: 'pantheon',
      style: 'pantheon',
      name: 'HALL DES SUCCÈS',
      subtitle: 'Trophées & récompenses (succes.html)',
      x: 1630, y: 204, w: 204, h: 136,
      baseOffsetY: 72,
      parvis: { x: 1694, y: 340, w: 76, h: 32 },
      door: { x: 1712, y: 294, w: 40, h: 46, approachX: 1732, approachY: 354 },
      chimney: null,
      fadeAlpha: 1,
      action: 'href', href: 'succes.html'
    },
    {
      id: 'cabin',
      style: 'cottage',
      name: 'ATELIER AVATAR',
      subtitle: 'Personnaliser ton avatar pixel art 16-bit',
      x: 186, y: 540, w: 168, h: 120,
      baseOffsetY: 60,
      parvis: { x: 240, y: 660, w: 60, h: 28 },
      door: { x: 256, y: 626, w: 28, h: 34, approachX: 270, approachY: 674 },
      chimney: { ox: 26, oy: -10 },
      fadeAlpha: 1,
      action: 'open_cabin'
    },
    {
      id: 'online_arena',
      style: 'online_arena',
      name: 'ARÈNE ONLINE',
      subtitle: 'Salons privés multijoueurs (online.html)',
      x: 1644, y: 492, w: 196, h: 132,
      baseOffsetY: 68,
      parvis: { x: 1704, y: 624, w: 76, h: 28 },
      door: { x: 1720, y: 584, w: 44, h: 40, approachX: 1742, approachY: 638 },
      chimney: null,
      fadeAlpha: 1,
      action: 'href', href: 'online.html'
    },
    {
      id: 'shop',
      style: 'shop',
      name: "BOUTIQUE D'ARCADA",
      subtitle: 'Skins, cosmétiques & casier (boutique.html)',
      x: 874, y: 924, w: 172, h: 108,
      baseOffsetY: 54,
      parvis: { x: 924, y: 1032, w: 72, h: 16 },
      door: { x: 946, y: 998, w: 28, h: 34, approachX: 960, approachY: 1046 },
      chimney: { ox: 138, oy: -9 },
      fadeAlpha: 1,
      action: 'href', href: 'boutique.html'
    },
    {
      id: 'tavern',
      style: 'tavern',
      name: "TAVERNE « LE PIXEL D'OR »",
      subtitle: 'Espace joueur & profil (profile.html)',
      x: 332, y: 896, w: 196, h: 124,
      baseOffsetY: 62,
      parvis: { x: 386, y: 1020, w: 66, h: 26 },
      door: { x: 404, y: 986, w: 30, h: 34, approachX: 419, approachY: 1034 },
      chimney: { ox: 158, oy: -10 },
      fadeAlpha: 1,
      action: 'href', href: 'profile.html'
    }
  ];

  // ==================== PLACES, ESPLANADES & REPÈRES ====================
  const PLAZA_CENTRAL = { x: 740, y: 520, w: 440, h: 310 }; // Centre (960, 675)
  const PLAZA_XMAS = { x: 540, y: 760, w: 136, h: 128 };    // Centre (608, 824)
  const CASTLE_COURTYARD = { x: 840, y: 232, w: 240, h: 86 };
  const TAVERN_TERRACE = { x: 542, y: 924, w: 152, h: 86 };
  const TAVERN_TABLES = [
    { id: 'tab_1', x: 562, y: 954, w: 36, h: 20 },
    { id: 'tab_2', x: 632, y: 954, w: 36, h: 20 }
  ];

  // Fontaine Centrale Agrandie (Classique en Village de base / Cyber-Cristal futuriste en Arène Online)
  const FOUNTAIN = {
    id: 'fountain',
    x: 960, y: 652, rx: 46, ry: 32
  };

  // Grand Sapin de Noël ÉNORME et très haut (toujours présent en Village de base, quelle que soit la météo)
  const XMAS_TREE = {
    cx: 608,
    cy: 822,
    baseY: 852
  };

  // Zone secrète agrandie (coin Nord-Ouest au bout du chemin fissuré)
  const CULT_ZONE = {
    cx: 174,
    cy: 158,
    altarX: 148,
    altarY: 146,
    altarW: 52,
    altarH: 24,
    braziers: [
      { x: 96, y: 112 },
      { x: 252, y: 112 },
      { x: 86, y: 162 },
      { x: 262, y: 162 },
      { x: 108, y: 214 },
      { x: 240, y: 214 }
    ],
    deadTrees: [
      { x: 42, y: 98 },
      { x: 104, y: 36 },
      { x: 238, y: 46 },
      { x: 274, y: 150 },
      { x: 52, y: 232 },
      { x: 270, y: 246 }
    ]
  };

  // Panneaux interactifs agrandis (UNIQUEMENT en Village de base, absents en Mode Online)
  const BOARDS = [
    {
      id: 'suggestions',
      name: 'PANNEAU DES SUGGESTIONS',
      subtitle: 'Proposer une idée ou signaler un bug (suggestions.html)',
      x: 646, y: 450, w: 78, h: 56,
      color: '#38bdf8', label: 'IDEES',
      action: 'href', href: 'suggestions.html'
    },
    {
      id: 'quests',
      name: 'PANNEAU DES QUÊTES HORAIRES',
      subtitle: '3 quêtes renouvelées toutes les 1 heure',
      x: 1188, y: 450, w: 78, h: 56,
      color: '#facc15', label: 'QUETES',
      action: 'open_quests'
    },
    {
      id: 'news',
      name: 'FIL D\'ACTUALITÉS DU SERVEUR',
      subtitle: 'Exploits récents de tous les joueurs en direct — Cliquer pour ouvrir',
      x: 632, y: 626, w: 80, h: 54,
      color: '#ff2a85', label: 'ACTUS',
      action: 'open_news'
    },
    {
      id: 'wall',
      name: 'MUR DE POST-IT & GRAFFITIS (24H)',
      subtitle: 'Laisse un post-it ou un mini dessin pixel art — Reset toutes les 24 h',
      x: 1192, y: 740, w: 84, h: 54,
      color: '#4ade80', label: 'MUR 24H',
      action: 'open_wall'
    }
  ];

  // Scène de concert + Tables de pique-nique + Bar + Fausses maisons + Barrières + Panneaux directionnels
  const PARTY_STAGE = { x: 784, y: 716, w: 126, h: 44 };
  const PICNIC_TABLES = [
    { id: 'picnic_1', x: 1030, y: 726, w: 46, h: 24 },
    { id: 'picnic_2', x: 1098, y: 726, w: 46, h: 24 },
    { id: 'picnic_3', x: 1064, y: 774, w: 46, h: 24 }
  ];
  const BAR_BUILDING = { x: 1178, y: 868, w: 132, h: 94, label: 'BAR' };
  const DECOR_HOUSES = [
    { id: 'dh_nw', x: 582,  y: 124,  w: 104, h: 76, roof: '#7c2d12', roofHi: '#c2410c', wall: '#2b3257', win: '#fde047' },
    { id: 'dh_ne', x: 1186, y: 120,  w: 108, h: 78, roof: '#3b0764', roofHi: '#7e22ce', wall: '#263054', win: '#67e8f9' },
    { id: 'dh_w',  x: 146,  y: 742,  w: 104, h: 76, roof: '#14532d', roofHi: '#15803d', wall: '#2d3559', win: '#fde047' },
    { id: 'dh_sw', x: 162,  y: 1114, w: 108, h: 78, roof: '#7f1d1d', roofHi: '#b91c1c', wall: '#262f52', win: '#fb923c' },
    { id: 'dh_s',  x: 612,  y: 1122, w: 108, h: 76, roof: '#1e3a8a', roofHi: '#2563eb', wall: '#283157', win: '#fef08a' },
    { id: 'dh_e',  x: 1692, y: 696,  w: 106, h: 74, roof: '#581c87', roofHi: '#9333ea', wall: '#242d4f', win: '#f472b6' }
  ];
  const FENCES = [
    // Clôtures décoratives courtes sur les flancs de jardins (zéro blocage de chemin, porte ou zone d'exploration)
    { x1: 526,  y1: 176,  x2: 572,  y2: 176 },  // Jardin gauche maison NW
    { x1: 1304, y1: 172,  x2: 1350, y2: 172 },  // Jardin droit maison NE
    { x1: 258,  y1: 794,  x2: 306,  y2: 794 },  // Jardin droit maison W
    { x1: 726,  y1: 1152, x2: 774,  y2: 1152 }, // Jardin droit maison S
    { x1: 1244, y1: 856,  x2: 1308, y2: 856 },  // Arrière-cour du Bar
    { x1: 1166, y1: 874,  x2: 1166, y2: 940 },  // Flanc gauche du Bar (avant 100 % ouvert)
    { x1: 1806, y1: 742,  x2: 1862, y2: 742 },  // Jardin droit maison E
    { x1: 278,  y1: 1148, x2: 332,  y2: 1148 }  // Jardin droit maison SW (accès coin Sud-Ouest libre)
  ];
  const SIGNPOSTS = [
    { x: 714,  y: 552, lines: ['< JEUX', '^ CHATEAU'] },
    { x: 1206, y: 552, lines: ['ARENE >', '^ SUCCES'] },
    { x: 396,  y: 638, lines: ['< ATELIER', 'v TAVERNE'] },
    { x: 750,  y: 1034, lines: ['< TAVERNE', 'BOUTIQUE >'] },
    { x: 1170, y: 1032, lines: ['^ BAR', 'CAMP >'] },
    { x: 1538, y: 638, lines: ['^ SUCCES', 'ARENE >'] }
  ];

  // Podium Top 3 Mondial (UNIQUEMENT en Village de base, bien détaché du Château au Nord)
  const PODIUM = {
    id: 'podium',
    x: 820, y: 380, w: 280, h: 74,
    name: 'PODIUM TOP 3 MONDIAL',
    subtitle: '1er Multicolore • 2e Rouge • 3e Violet — Cliquer pour voir le Top 3'
  };

  // Campement refait au Sud-Est (tentes détaillées, sac de couchage, feu réaliste, rondins, caisses, lanterne)
  const CAMP_CENTER = { x: 1786, y: 996 };
  const TENTS = [
    { id: 'tent_1', x: 1668, y: 838, w: 68, h: 54, cDark: '#6b1a2a', cMain: '#b82e46', cHi: '#f0657e', trim: '#fde047' },
    { id: 'tent_2', x: 1838, y: 862, w: 68, h: 54, cDark: '#0f4c5c', cMain: '#1c7c94', cHi: '#4ec4de', trim: '#facc15' },
    { id: 'tent_3', x: 1754, y: 1118, w: 68, h: 54, cDark: '#362266', cMain: '#5d3ba8', cHi: '#9370eb', trim: '#fbbf24' }
  ];
  const SLEEPING_BAG = { x: 1644, y: 912, w: 32, h: 16 };
  const CAMP_LANTERN = { x: 1746, y: 948 };
  const CAMP_CRATES = [
    { x: 1882, y: 942, w: 18, h: 16, kind: 'crate' },
    { x: 1902, y: 950, w: 16, h: 14, kind: 'crate_apples' },
    { x: 1868, y: 954, w: 12, h: 14, kind: 'barrel' }
  ];

  // Bancs harmonieusement alignés le long des allées, places, rivière & rondins du campement
  const BENCHES = [
    // Place centrale (symétriques)
    { id: 'bench_plaza_nw', x: 760, y: 544, w: 38, h: 15, seatX: 779, seatY: 551, dir: 'down', reservedNpc: true },
    { id: 'bench_plaza_ne', x: 1122, y: 544, w: 38, h: 15, seatX: 1141, seatY: 551, dir: 'down', reservedNpc: false },
    { id: 'bench_plaza_sw', x: 760, y: 792, w: 38, h: 15, seatX: 779, seatY: 799, dir: 'up', reservedNpc: false },
    { id: 'bench_plaza_se', x: 1122, y: 792, w: 38, h: 15, seatX: 1141, seatY: 799, dir: 'up', reservedNpc: false },
    // Allées & parvis
    { id: 'bench_west_ave', x: 368, y: 716, w: 38, h: 15, seatX: 387, seatY: 723, dir: 'right', reservedNpc: true },
    { id: 'bench_xmas_s',   x: 590, y: 866, w: 38, h: 15, seatX: 609, seatY: 873, dir: 'up', reservedNpc: false },
    { id: 'bench_royal_w',  x: 846, y: 248, w: 38, h: 15, seatX: 865, seatY: 255, dir: 'down', reservedNpc: false },
    { id: 'bench_royal_e',  x: 1036, y: 248, w: 38, h: 15, seatX: 1055, seatY: 255, dir: 'down', reservedNpc: false },
    // Rive Ouest & Est (observation de la rivière)
    { id: 'bench_river_w',  x: 1324, y: 696, w: 38, h: 15, seatX: 1343, seatY: 703, dir: 'right', reservedNpc: true },
    { id: 'bench_river_e',  x: 1516, y: 840, w: 38, h: 15, seatX: 1535, seatY: 847, dir: 'left', reservedNpc: false },
    // Rondins assis autour du feu de camp
    { id: 'log_camp_w',     x: 1720, y: 992, w: 30, h: 12, seatX: 1735, seatY: 998, dir: 'right', reservedNpc: true, isLog: true },
    { id: 'log_camp_e',     x: 1824, y: 992, w: 30, h: 12, seatX: 1839, seatY: 998, dir: 'left', reservedNpc: true, isLog: true },
    { id: 'log_camp_s',     x: 1771, y: 1044, w: 30, h: 12, seatX: 1786, seatY: 1050, dir: 'up', reservedNpc: false, isLog: true }
  ];

  // Places pour les joueurs en jeu / en navigation sur d'autres pages
  const PLAYING_SPOTS = BENCHES.filter((b) => !b.reservedNpc).map((b) => ({
    x: b.seatX,
    y: b.seatY,
    dir: b.dir,
    seated: true
  }));

  const BROWSING_SPOTS = [
    { x: 890, y: 620, dir: 'down' },
    { x: 1030, y: 620, dir: 'down' },
    { x: 890, y: 730, dir: 'down' },
    { x: 1030, y: 730, dir: 'down' },
    { x: 640, y: 588, dir: 'down' },
    { x: 1260, y: 588, dir: 'down' },
    { x: 445, y: 460, dir: 'down' },
    { x: 1612, y: 450, dir: 'down' }
  ];

  // Lanternes espacées régulièrement aux carrefours, places, ponts et entrées (zéro chevauchement)
  const LAMPS = [
    // 4 coins de la Place Centrale
    { x: 752, y: 530 }, { x: 1168, y: 530 },
    { x: 752, y: 822 }, { x: 1168, y: 822 },
    // Cour Royale / Château
    { x: 862, y: 244 }, { x: 1058, y: 244 },
    { x: 816, y: 368 }, { x: 1104, y: 368 },
    // Entrées des bâtiments
    { x: 396, y: 396 }, { x: 494, y: 396 }, // Arcade
    { x: 228, y: 726 }, { x: 320, y: 726 }, // Atelier
    { x: 374, y: 1038 }, { x: 486, y: 1038 }, // Taverne
    { x: 858, y: 1036 }, { x: 1062, y: 1036 }, // Boutique
    { x: 1620, y: 350 }, { x: 1846, y: 350 }, // Hall des Succès
    { x: 1692, y: 682 }, { x: 1792, y: 682 }, // Arène Online
    // Carrefours & Ponts
    { x: 492, y: 552 }, { x: 492, y: 632 },
    { x: 544, y: 768 }, { x: 672, y: 768 }, // Esplanade Sapin
    { x: 1396, y: 556 }, { x: 1546, y: 556 }, // Pont Nord
    { x: 1326, y: 1036 }, { x: 1472, y: 1036 }, // Pont Sud
    { x: 1624, y: 1036 }, { x: 1624, y: 1112 }, // Entrée Campement
    // Terrasse Taverne
    { x: 544, y: 924 }, { x: 694, y: 924 }
  ];

  // Buissons fleuris groupés autour des places, bâtiments et bosquets (zéro chevauchement)
  const BUSHES = [
    { x: 556, y: 344, flower: '#ff6b9d' }, { x: 316, y: 344, flower: '#fde047' },
    { x: 822, y: 204, flower: '#60a5fa' }, { x: 1068, y: 204, flower: '#60a5fa' },
    { x: 714, y: 690, flower: '#fde047' }, { x: 1188, y: 690, flower: '#fde047' },
    { x: 716, y: 850, flower: '#ff6b9d' }, { x: 1186, y: 816, flower: '#ff6b9d' },
    { x: 516, y: 796, flower: '#60a5fa' }, { x: 684, y: 774, flower: '#fde047' },
    { x: 164, y: 598, flower: '#ff6b9d' }, { x: 358, y: 590, flower: '#60a5fa' },
    { x: 846, y: 954, flower: '#fde047' }, { x: 1054, y: 954, flower: '#ff6b9d' },
    { x: 1606, y: 318, flower: '#fde047' }, { x: 1842, y: 318, flower: '#60a5fa' },
    { x: 1622, y: 542, flower: '#22d3ee' }, { x: 1848, y: 600, flower: '#c084fc' },
    { x: 1656, y: 1106, flower: '#fde047' }, { x: 1874, y: 1084, flower: '#ff6b9d' }
  ];

  // Tonneaux, souches & rochers logiquement regroupés près des façades/berges (hors eau & hors routes)
  const DECOR_PROPS = [
    // Tonneaux près de la Taverne
    { type: 'barrel', x: 318, y: 978 }, { type: 'barrel', x: 318, y: 994 },
    { type: 'barrel', x: 530, y: 988 },
    // Tonneaux & caisses près de la Boutique
    { type: 'barrel', x: 858, y: 992 }, { type: 'barrel', x: 858, y: 1006 },
    { type: 'barrel', x: 1052, y: 996 },
    // Tonneaux près de l'Atelier Avatar
    { type: 'barrel', x: 170, y: 630 }, { type: 'barrel', x: 170, y: 644 },
    // Souches près des bosquets & du campement
    { type: 'stump', x: 1648, y: 1018 }, { type: 'stump', x: 504, y: 742 },
    { type: 'stump', x: 1278, y: 502 },
    // Rochers sur les berges sèches de la rivière
    { type: 'rock', x: 1356, y: 320 }, { type: 'rock', x: 1540, y: 454 },
    { type: 'rock', x: 1304, y: 808 }, { type: 'rock', x: 1476, y: 938 }
  ];

  // Rectangles exacts des avenues pavées (partagés entre le rendu des routes et le placement anti-superposition des arbres)
  const ROAD_RECTS = [
    [422, 564, 1344, 48],
    [422, 376, 48, 716],
    [250, 668, 210, 42],
    [760, 274, 44, 260],
    [1116, 274, 44, 260],
    [760, 270, 400, 44],
    [776, 824, 44, 268],
    [1100, 824, 44, 268],
    [386, 1044, 1316, 48],
    [1564, 356, 48, 736],
    [1564, 356, 200, 42],
    [1564, 624, 214, 42],
    [588, 608, 40, 160],
    [668, 804, 80, 40]
  ];

  // Bosquets naturels aléatoires & agrandis (5 essences, zéro chevauchement garanti par AABB exacte)
  const TREES = (function buildNaturalTrees() {
    const species = ['pine', 'oak', 'blossom', 'willow', 'cypress'];
    const list = [];
    const rng = (i) => {
      const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const boxesOverlap = (ax, ay, ax2, ay2, bx, by, bx2, by2) => (
      ax < bx2 && ax2 > bx && ay < by2 && ay2 > by
    );
    const isBlockedZone = (x, y, sc) => {
      const tx0 = Math.round(x - 7 * sc) - 6;
      const ty0 = Math.round(y - 14 * sc) - 6;
      const tx1 = Math.round(x + 41 * sc) + 6;
      const ty1 = Math.round(y + 42 * sc) + 6;
      const cx = (tx0 + tx1) * 0.5;
      const cy = (ty0 + ty1) * 0.5;
      if (tx0 < 18 || tx1 > WORLD_W - 18 || ty0 < 18 || ty1 > WORLD_H - 18) return true;
      // Zone secrète Nord-Ouest + tout le chemin cassé menant de l'Arcade à l'autel
      if (boxesOverlap(tx0, ty0, tx1, ty1, 0, 0, 344, 340)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 140, 150, 422, 412)) return true;
      // Place Centrale, Esplanade Sapin, Cour Château + Podium, Terrasse Taverne, Campement
      if (boxesOverlap(tx0, ty0, tx1, ty1, 636, 434, 1284, 854)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 526, 720, 696, 906)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 744, 34, 1176, 476)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 518, 904, 714, 1024)) return true;
      if (Math.hypot(cx - CAMP_CENTER.x, cy - CAMP_CENTER.y) < 208) return true;
      // Approches des 2 ponts & entrée du Campement & devant du Bar & accès coin Sud-Ouest
      if (boxesOverlap(tx0, ty0, tx1, ty1, 1280, 536, 1584, 642)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 1260, 1020, 1620, 1120)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 1136, 956, 1326, 1054)) return true;
      if (boxesOverlap(tx0, ty0, tx1, ty1, 84, 1024, 426, 1270)) return true;
      // Rivière agrandie (test haut, milieu, bas de l'arbre)
      if (isNearRiver(cx, ty0, 28) || isNearRiver(cx, cy, 28) || isNearRiver(cx, ty1, 28)) return true;
      // Toutes les avenues & routes pavées (marge stricte de 16 px : zéro débordement sur un chemin)
      for (let i = 0; i < ROAD_RECTS.length; i++) {
        const r = ROAD_RECTS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, r[0] - 16, r[1] - 16, r[0] + r[2] + 16, r[1] + r[3] + 16)) return true;
      }
      // 7 bâtiments réels + leurs parvis/portes (marge stricte anti-obstruction)
      for (let i = 0; i < BUILDINGS.length; i++) {
        const b = BUILDINGS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, b.x - 14, b.y - 18, b.x + b.w + 14, b.y + b.h + 20)) return true;
        if (b.parvis && boxesOverlap(tx0, ty0, tx1, ty1, b.parvis.x - 24, b.parvis.y - 14, b.parvis.x + b.parvis.w + 24, b.parvis.y + b.parvis.h + 26)) return true;
      }
      if (boxesOverlap(tx0, ty0, tx1, ty1, BAR_BUILDING.x - 12, BAR_BUILDING.y - 14, BAR_BUILDING.x + BAR_BUILDING.w + 12, BAR_BUILDING.y + BAR_BUILDING.h + 14)) return true;
      for (let i = 0; i < DECOR_HOUSES.length; i++) {
        const d = DECOR_HOUSES[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, d.x - 10, d.y - 12, d.x + d.w + 10, d.y + d.h + 12)) return true;
      }
      for (let i = 0; i < TENTS.length; i++) {
        const tn = TENTS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, tn.x - 10, tn.y - 10, tn.x + tn.w + 10, tn.y + tn.h + 10)) return true;
      }
      for (let i = 0; i < BOARDS.length; i++) {
        const bd = BOARDS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, bd.x - 10, bd.y - 10, bd.x + bd.w + 10, bd.y + bd.h + 10)) return true;
      }
      for (let i = 0; i < BENCHES.length; i++) {
        const bn = BENCHES[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, bn.x - 8, bn.y - 8, bn.x + bn.w + 8, bn.y + bn.h + 8)) return true;
      }
      for (let i = 0; i < LAMPS.length; i++) {
        const l = LAMPS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, l.x - 12, l.y - 44, l.x + 12, l.y + 8)) return true;
      }
      for (let i = 0; i < SIGNPOSTS.length; i++) {
        const sg = SIGNPOSTS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, sg.x - 24, sg.y - 30, sg.x + 24, sg.y + 8)) return true;
      }
      for (let i = 0; i < FENCES.length; i++) {
        const f = FENCES[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, Math.min(f.x1, f.x2) - 8, Math.min(f.y1, f.y2) - 10, Math.max(f.x1, f.x2) + 8, Math.max(f.y1, f.y2) + 8)) return true;
      }
      for (let i = 0; i < BUSHES.length; i++) {
        const bu = BUSHES[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, bu.x - 6, bu.y - 6, bu.x + 24, bu.y + 20)) return true;
      }
      for (let i = 0; i < DECOR_PROPS.length; i++) {
        const dp = DECOR_PROPS[i];
        if (boxesOverlap(tx0, ty0, tx1, ty1, dp.x - 8, dp.y - 8, dp.x + 22, dp.y + 22)) return true;
      }
      // Coin caché PNJ triste
      if (Math.hypot(cx - 118, cy - 1228) < 66) return true;
      return false;
    };
    let attempt = 1;
    while (list.length < 96 && attempt < 2600) {
      const rx = Math.round(36 + rng(attempt * 3.1) * (WORLD_W - 102));
      const ry = Math.round(30 + rng(attempt * 7.3) * (WORLD_H - 96));
      const scale = Math.round((1.22 + rng(attempt * 13.9) * 0.40) * 100) / 100;
      attempt++;
      if (isBlockedZone(rx, ry, scale)) continue;
      let tooClose = false;
      for (let k = 0; k < list.length; k++) {
        if (Math.hypot(list[k].x - rx, list[k].y - ry) < 52) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const spIdx = Math.floor(rng(attempt * 11.7) * species.length);
      list.push({
        x: rx,
        y: ry,
        type: species[spIdx],
        variant: Math.floor(rng(attempt * 19.3) * 3),
        scale
      });
    }
    return list;
  })();

  // ==================== POINTS DE PROMENADE SUR LES GRANDES AVENUES ====================
  const WANDER_WAYPOINTS = [
    // Place Centrale
    { x: 820, y: 588 }, { x: 1100, y: 588 }, { x: 820, y: 750 }, { x: 1100, y: 750 },
    { x: 960, y: 540 }, { x: 960, y: 800 },
    // Grande Avenue Est-Ouest + Pont Nord
    { x: 640, y: 588 }, { x: 446, y: 588 }, { x: 1270, y: 588 }, { x: 1468, y: 588 }, { x: 1588, y: 588 },
    // Avenue Ouest (Arcade <-> Atelier <-> Taverne)
    { x: 446, y: 420 }, { x: 446, y: 500 }, { x: 350, y: 688 }, { x: 446, y: 720 },
    { x: 446, y: 840 }, { x: 446, y: 1068 },
    // Esplanade Sapin
    { x: 608, y: 720 }, { x: 690, y: 824 },
    // Avenue Royale Nord (Autour Podium -> Cour Château)
    { x: 782, y: 460 }, { x: 782, y: 310 }, { x: 960, y: 282 }, { x: 1138, y: 310 }, { x: 1138, y: 460 },
    // Connecteurs Sud & Avenue Sud + Pont Sud
    { x: 798, y: 920 }, { x: 798, y: 1068 }, { x: 960, y: 1068 }, { x: 1122, y: 920 }, { x: 1122, y: 1068 },
    { x: 1260, y: 1068 }, { x: 1385, y: 1068 }, { x: 1588, y: 1068 },
    // Avenue Est (Hall des Succès <-> Arène Online <-> Campement)
    { x: 1588, y: 400 }, { x: 1732, y: 382 }, { x: 1742, y: 662 }, { x: 1588, y: 760 }, { x: 1588, y: 920 }
  ];

  // ==================== PNJ VIVANTS (VILLAGE + CARTE ONLINE) ====================
  // 3 Musiciens installés SUR LA VRAIE SCÈNE DE CONCERT (PARTY_STAGE)
  const MUSICIANS = [
    {
      id: 'mus_guitar',
      instrument: 'guitar',
      x: PARTY_STAGE.x + 26, y: PARTY_STAGE.y + 26,
      dir: 'down',
      phase: 0.0,
      cfg: { gender: 'male', skin: 1, hairStyle: 1, hairColor: 1, outfit: 1, outfitColor: 4, accessory: 5 }
    },
    {
      id: 'mus_synth',
      instrument: 'synth',
      x: PARTY_STAGE.x + 63, y: PARTY_STAGE.y + 30,
      dir: 'down',
      phase: 1.8,
      cfg: { gender: 'female', skin: 0, hairStyle: 2, hairColor: 5, outfit: 5, outfitColor: 3, accessory: 4 }
    },
    {
      id: 'mus_drums',
      instrument: 'drums',
      x: PARTY_STAGE.x + 100, y: PARTY_STAGE.y + 26,
      dir: 'down',
      phase: 3.4,
      cfg: { gender: 'male', skin: 3, hairStyle: 4, hairColor: 0, outfit: 4, outfitColor: 5, accessory: 1 }
    }
  ];

  // 20 Villageois variés (hommes, femmes, enfants, jeunes, personnes âgées) répartis sur toute la carte
  const VILLAGERS = [
    // 7 Promeneurs autonomes (âges et silhouettes variés)
    {
      id: 'vil_01', kind: 'wander', speed: 42, scale: 1.0,
      x: 640, y: 588, dir: 'right', target: null, path: [], pauseTimer: 0.4, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'male', skin: 0, hairStyle: 0, hairColor: 1, outfit: 1, outfitColor: 0, accessory: 0 }
    },
    {
      id: 'vil_02', kind: 'wander', speed: 44, scale: 1.0,
      x: 1100, y: 588, dir: 'left', target: null, path: [], pauseTimer: 0.9, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'female', skin: 2, hairStyle: 2, hairColor: 0, outfit: 0, outfitColor: 6, accessory: 0 }
    },
    {
      id: 'vil_03', kind: 'wander', speed: 50, scale: 0.78, // Enfant énergique
      x: 820, y: 750, dir: 'right', target: null, path: [], pauseTimer: 0.3, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'male', skin: 1, hairStyle: 1, hairColor: 2, outfit: 4, outfitColor: 2, accessory: 1 }
    },
    {
      id: 'vil_04', kind: 'wander', speed: 27, scale: 0.96, elder: true, // Personne âgée
      x: 960, y: 282, dir: 'down', target: null, path: [], pauseTimer: 1.6, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'male', skin: 0, hairStyle: 0, hairColor: 7, outfit: 2, outfitColor: 7, accessory: 2 }
    },
    {
      id: 'vil_05', kind: 'wander', speed: 45, scale: 1.0,
      x: 960, y: 1068, dir: 'left', target: null, path: [], pauseTimer: 0.7, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'female', skin: 3, hairStyle: 3, hairColor: 3, outfit: 5, outfitColor: 5, accessory: 4 }
    },
    {
      id: 'vil_06', kind: 'wander', speed: 41, scale: 1.0,
      x: 1588, y: 760, dir: 'up', target: null, path: [], pauseTimer: 1.1, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'male', skin: 4, hairStyle: 4, hairColor: 0, outfit: 1, outfitColor: 4, accessory: 0 }
    },
    {
      id: 'vil_07', kind: 'wander', speed: 48, scale: 0.78, // Fillette
      x: 446, y: 720, dir: 'down', target: null, path: [], pauseTimer: 0.5, stuckTimer: 0, walkFrame: 0, isWalking: false,
      cfg: { gender: 'female', skin: 0, hairStyle: 3, hairColor: 2, outfit: 0, outfitColor: 3, accessory: 0 }
    },

    // 3 Assis sur les bancs (lecture près lanterne, repos, contemplation rivière)
    {
      id: 'vil_08', kind: 'reading', seated: true, scale: 1.0,
      x: 779, y: 551, dir: 'down', phase: 0.5,
      cfg: { gender: 'female', skin: 1, hairStyle: 2, hairColor: 4, outfit: 4, outfitColor: 3, accessory: 2 }
    },
    {
      id: 'vil_09', kind: 'idle', seated: true, scale: 0.96, elder: true,
      x: 387, y: 723, dir: 'right', phase: 1.4,
      cfg: { gender: 'female', skin: 0, hairStyle: 4, hairColor: 7, outfit: 0, outfitColor: 5, accessory: 2 }
    },
    {
      id: 'vil_10', kind: 'idle', seated: true, scale: 1.0,
      x: 1343, y: 703, dir: 'right', phase: 2.2,
      cfg: { gender: 'male', skin: 2, hairStyle: 1, hairColor: 0, outfit: 5, outfitColor: 0, accessory: 4 }
    },

    // 2 Pêcheurs positionnés PILE AU BORD DE L'EAU (ligne directement dans la rivière !)
    {
      id: 'vil_11', kind: 'fishing', seated: false, scale: 1.0, rodDir: 1,
      x: Math.round(riverCenterX(418) - riverHalfW(418) - 4), y: 418, dir: 'right', phase: 0.9,
      cfg: { gender: 'male', skin: 1, hairStyle: 0, hairColor: 1, outfit: 0, outfitColor: 2, accessory: 1 }
    },
    {
      id: 'vil_12', kind: 'fishing', seated: false, scale: 0.96, elder: true, rodDir: -1,
      x: Math.round(riverCenterX(786) + riverHalfW(786) + 4), y: 786, dir: 'left', phase: 2.7,
      cfg: { gender: 'female', skin: 2, hairStyle: 2, hairColor: 7, outfit: 1, outfitColor: 4, accessory: 0 }
    },

    // 2 Contemplation du grand Sapin de Noël lumineux (maman + enfant)
    {
      id: 'vil_13', kind: 'admire', seated: false, scale: 1.0,
      x: 564, y: 840, dir: 'right', phase: 0.2,
      cfg: { gender: 'female', skin: 0, hairStyle: 2, hairColor: 1, outfit: 2, outfitColor: 1, accessory: 0 }
    },
    {
      id: 'vil_14', kind: 'admire_hop', seated: false, scale: 0.76,
      x: 579, y: 848, dir: 'right', phase: 1.1,
      cfg: { gender: 'male', skin: 0, hairStyle: 1, hairColor: 1, outfit: 4, outfitColor: 0, accessory: 5 }
    },

    // 2 En discussion silencieuse devant la Boutique & 2 devant l'Arcade
    {
      id: 'vil_15', kind: 'chat_silent', seated: false, scale: 1.0,
      x: 888, y: 1054, dir: 'right', phase: 0.4,
      cfg: { gender: 'male', skin: 3, hairStyle: 5, hairColor: 0, outfit: 1, outfitColor: 7, accessory: 2 }
    },
    {
      id: 'vil_16', kind: 'chat_silent', seated: false, scale: 1.0,
      x: 912, y: 1054, dir: 'left', phase: 2.1,
      cfg: { gender: 'female', skin: 1, hairStyle: 3, hairColor: 6, outfit: 0, outfitColor: 2, accessory: 0 }
    },

    // 2 Habitués sur la terrasse de la Taverne (chope en main)
    {
      id: 'vil_17', kind: 'drinking', seated: true, scale: 1.0,
      x: 580, y: 952, dir: 'down', phase: 0.6,
      cfg: { gender: 'male', skin: 1, hairStyle: 0, hairColor: 2, outfit: 1, outfitColor: 4, accessory: 0 }
    },
    {
      id: 'vil_18', kind: 'drinking', seated: true, scale: 1.0,
      x: 650, y: 952, dir: 'down', phase: 2.9,
      cfg: { gender: 'female', skin: 0, hairStyle: 2, hairColor: 5, outfit: 2, outfitColor: 3, accessory: 2 }
    },

    // 2 Campeurs assis sur les rondins autour du feu de camp
    {
      id: 'vil_19', kind: 'camp_warm', seated: true, scale: 1.0,
      x: 1735, y: 998, dir: 'right', phase: 0.8,
      cfg: { gender: 'male', skin: 2, hairStyle: 4, hairColor: 1, outfit: 4, outfitColor: 1, accessory: 5 }
    },
    {
      id: 'vil_20', kind: 'camp_warm', seated: true, scale: 1.0,
      x: 1839, y: 998, dir: 'left', phase: 2.4,
      cfg: { gender: 'female', skin: 4, hairStyle: 2, hairColor: 0, outfit: 0, outfitColor: 5, accessory: 0 }
    },

    // +12 NOUVEAUX PNJ VIVANTS : SCÈNE DE FÊTE (DANSEURS + PIQUE-NIQUE), AMOUREUX SUR LE PONT, PNJ TRISTE & PNJ CISCO !
    // 4 Danseurs devant la scène de concert
    {
      id: 'vil_21', kind: 'dance', seated: false, scale: 1.0,
      x: PARTY_STAGE.x + 20, y: PARTY_STAGE.y + 62, dir: 'up', phase: 0.2,
      cfg: { gender: 'female', skin: 0, hairStyle: 3, hairColor: 5, outfit: 5, outfitColor: 6, accessory: 4 }
    },
    {
      id: 'vil_22', kind: 'dance', seated: false, scale: 1.0,
      x: PARTY_STAGE.x + 52, y: PARTY_STAGE.y + 66, dir: 'up', phase: 1.5,
      cfg: { gender: 'male', skin: 2, hairStyle: 1, hairColor: 0, outfit: 4, outfitColor: 5, accessory: 1 }
    },
    {
      id: 'vil_23', kind: 'dance', seated: false, scale: 0.86,
      x: PARTY_STAGE.x + 84, y: PARTY_STAGE.y + 63, dir: 'up', phase: 2.8,
      cfg: { gender: 'female', skin: 1, hairStyle: 2, hairColor: 2, outfit: 0, outfitColor: 2, accessory: 0 }
    },
    {
      id: 'vil_24', kind: 'dance', seated: false, scale: 1.0,
      x: PARTY_STAGE.x + 112, y: PARTY_STAGE.y + 67, dir: 'up', phase: 4.1,
      cfg: { gender: 'male', skin: 3, hairStyle: 4, hairColor: 1, outfit: 1, outfitColor: 3, accessory: 5 }
    },

    // 4 Convives assis en train de manger sur les tables de pique-nique
    {
      id: 'vil_25', kind: 'eating', seated: true, scale: 1.0,
      x: PICNIC_TABLES[0].x + 14, y: PICNIC_TABLES[0].y + 22, dir: 'up', phase: 0.7,
      cfg: { gender: 'male', skin: 0, hairStyle: 0, hairColor: 2, outfit: 1, outfitColor: 0, accessory: 0 }
    },
    {
      id: 'vil_26', kind: 'eating', seated: true, scale: 1.0,
      x: PICNIC_TABLES[0].x + 34, y: PICNIC_TABLES[0].y + 22, dir: 'up', phase: 1.9,
      cfg: { gender: 'female', skin: 1, hairStyle: 2, hairColor: 3, outfit: 0, outfitColor: 6, accessory: 0 }
    },
    {
      id: 'vil_27', kind: 'eating', seated: true, scale: 0.96,
      x: PICNIC_TABLES[1].x + 22, y: PICNIC_TABLES[1].y + 22, dir: 'up', phase: 2.5,
      cfg: { gender: 'male', skin: 4, hairStyle: 5, hairColor: 0, outfit: 4, outfitColor: 4, accessory: 2 }
    },
    {
      id: 'vil_28', kind: 'eating', seated: true, scale: 1.0,
      x: PICNIC_TABLES[2].x + 24, y: PICNIC_TABLES[2].y + 22, dir: 'up', phase: 3.3,
      cfg: { gender: 'female', skin: 2, hairStyle: 3, hairColor: 1, outfit: 2, outfitColor: 2, accessory: 0 }
    },

    // 2 Amoureux sur le grand pont Nord regardant l'eau couler (avec petits cœurs pixel art au-dessus !)
    {
      id: 'vil_29', kind: 'lover', seated: false, scale: 1.0,
      x: Math.round(riverCenterX(558)) - 8, y: 562, dir: 'up', phase: 0.0,
      cfg: { gender: 'male', skin: 1, hairStyle: 1, hairColor: 1, outfit: 1, outfitColor: 0, accessory: 0 }
    },
    {
      id: 'vil_30', kind: 'lover', seated: false, scale: 0.98,
      x: Math.round(riverCenterX(558)) + 8, y: 562, dir: 'up', phase: 1.2,
      cfg: { gender: 'female', skin: 0, hairStyle: 2, hairColor: 2, outfit: 0, outfitColor: 6, accessory: 0 }
    },

    // 1 PNJ en capuche caché dans le coin Sud-Ouest qui a l'air triste
    {
      id: 'vil_31', kind: 'sad_hood', seated: true, scale: 1.0,
      x: 118, y: 1228, dir: 'down', phase: 0.4,
      cfg: { gender: 'male', skin: 5, hairStyle: 0, hairColor: 0, outfit: 4, outfitColor: 7, accessory: 0 }
    },

    // 1 PNJ perdu avec bulle de texte pour la chasse au secret Cisco
    {
      id: 'vil_32', kind: 'cisco_lost', seated: false, scale: 1.0,
      x: 682, y: 590, dir: 'down', phase: 0.0,
      bubbleFixed: "J'ai perdu ma certification Cisco, aide-moi à la trouver !",
      cfg: { gender: 'male', skin: 0, hairStyle: 1, hairColor: 0, outfit: 1, outfitColor: 5, accessory: 2 }
    }
  ];

  // 16 PNJ originaux Chibi Pixel Art (Aventuriers RPG, Royal Rétro & Créatures Décalées — Village + Carte Online)
  let chibiNpcs = [];

  function isSafeChibiNpcSpot(x, y) {
    if (x < 48 || x > WORLD_W - 48 || y < 52 || y > WORLD_H - 48) return false;
    // Zone secrète Nord-Ouest & chemin fissuré réservés à la secte
    if (x < 340 && y < 332) return false;
    if (x >= 140 && x <= 422 && y >= 150 && y <= 388) return false;
    // Jamais dans ou trop près de la rivière ni sur le feu de camp
    if (isNearRiver(x, y, 22)) return false;
    if (Math.hypot(x - CAMP_CENTER.x, y - CAMP_CENTER.y) < 38) return false;
    // Jamais sur la grille solide (bâtiments, clôtures, bancs, tentes, tables, fontaine, podium, sapin...)
    const gx = Math.floor(x / COLL_CELL);
    const gy = Math.floor(y / COLL_CELL);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (isCellBlocked(gx + ox, gy + oy)) return false;
      }
    }
    // Jamais sur les chemins pavés (zéro blocage de passage)
    for (let i = 0; i < ROAD_RECTS.length; i++) {
      const r = ROAD_RECTS[i];
      if (x >= r[0] - 10 && x <= r[0] + r[2] + 10 && y >= r[1] - 10 && y <= r[1] + r[3] + 10) return false;
    }
    // Jamais devant une porte / parvis ni collé à un bâtiment ou fausse maison
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (x >= b.x - 10 && x <= b.x + b.w + 10 && y >= b.y - 8 && y <= b.y + b.h + 14) return false;
      if (b.parvis && x >= b.parvis.x - 14 && x <= b.parvis.x + b.parvis.w + 14 && y >= b.parvis.y - 10 && y <= b.parvis.y + b.parvis.h + 16) return false;
    }
    if (x >= BAR_BUILDING.x - 12 && x <= BAR_BUILDING.x + BAR_BUILDING.w + 12 && y >= BAR_BUILDING.y - 10 && y <= BAR_BUILDING.y + BAR_BUILDING.h + 16) return false;
    for (let i = 0; i < DECOR_HOUSES.length; i++) {
      const d = DECOR_HOUSES[i];
      if (x >= d.x - 10 && x <= d.x + d.w + 10 && y >= d.y - 8 && y <= d.y + d.h + 14) return false;
    }
    for (let i = 0; i < BOARDS.length; i++) {
      const bd = BOARDS[i];
      if (x >= bd.x - 12 && x <= bd.x + bd.w + 12 && y >= bd.y - 10 && y <= bd.y + bd.h + 16) return false;
    }
    if (x >= PODIUM.x - 14 && x <= PODIUM.x + PODIUM.w + 14 && y >= PODIUM.y - 18 && y <= PODIUM.y + PODIUM.h + 16) return false;
    if (Math.hypot(x - FOUNTAIN.x, y - FOUNTAIN.y) < 58) return false;
    if (Math.hypot(x - XMAS_TREE.cx, y - XMAS_TREE.baseY) < 42) return false;
    // Jamais superposé aux arbres (empreinte tronc + feuillage)
    for (let i = 0; i < TREES.length; i++) {
      const t = TREES[i];
      const sc = t.scale || 1.35;
      const tx0 = t.x - 4 * sc;
      const ty0 = t.y - 6 * sc;
      const tx1 = t.x + 38 * sc;
      const ty1 = t.y + 40 * sc;
      if (x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1) return false;
    }
    // Jamais collé aux barrières, lampadaires, panneaux directionnels ou buissons
    for (let i = 0; i < FENCES.length; i++) {
      const f = FENCES[i];
      if (x >= Math.min(f.x1, f.x2) - 10 && x <= Math.max(f.x1, f.x2) + 10 && y >= Math.min(f.y1, f.y2) - 10 && y <= Math.max(f.y1, f.y2) + 12) return false;
    }
    for (let i = 0; i < LAMPS.length; i++) {
      if (Math.hypot(x - LAMPS[i].x, y - LAMPS[i].y) < 18) return false;
    }
    for (let i = 0; i < SIGNPOSTS.length; i++) {
      if (Math.hypot(x - SIGNPOSTS[i].x, y - SIGNPOSTS[i].y) < 22) return false;
    }
    for (let i = 0; i < BUSHES.length; i++) {
      if (Math.hypot(x - (BUSHES[i].x + 8), y - (BUSHES[i].y + 8)) < 18) return false;
    }
    // Distance propre avec les PNJ existants & musiciens
    for (let i = 0; i < MUSICIANS.length; i++) {
      if (Math.hypot(x - MUSICIANS[i].x, y - MUSICIANS[i].y) < 24) return false;
    }
    for (let i = 0; i < VILLAGERS.length; i++) {
      const v = VILLAGERS[i];
      if (v.kind !== 'wander' && Math.hypot(x - v.x, y - v.y) < 24) return false;
    }
    return true;
  }

  // ==================== CHASSE AU SECRET : CERTIFICATION CISCO (12 CACHETTES ALÉATOIRES) ====================
  const CISCO_HIDDEN_SPOTS = [
    { x: 146,  y: 1212 },
    { x: 636,  y: 214 },
    { x: 1244, y: 214 },
    { x: 542,  y: 834 },
    { x: 1326, y: 844 },
    { x: 1756, y: 924 },
    { x: 1872, y: 1120 },
    { x: 162,  y: 842 },
    { x: 668,  y: 1214 },
    { x: 1742, y: 790 },
    { x: 1528, y: 794 },
    { x: 1094, y: 256 }
  ];
  let ciscoSecretSpot = CISCO_HIDDEN_SPOTS[Math.floor(Math.random() * CISCO_HIDDEN_SPOTS.length)];
  let ciscoSecretFound = false;    // déjà validée en base / localStorage
  let ciscoSecretCarried = false;  // ramassée sur la map, à rapporter au PNJ Cisco
  let ciscoClaimInFlight = false;
  let wallCountdownInterval = null;
  let activeBoardPrompt = null;

  // ==================== POOL DES QUÊTES HORAIRES (RENOUVELÉES TOUTES LES 1 H) ====================
  const HOURLY_SHORT_POOL = [
    { id: 'sh_rc_2',      gameId: 'rc-racing',       title: 'CHAUFFEUR EXPRESS',     desc: 'Jouer 2 parties de RC Racing.',                target: 2,    reward: 250 },
    { id: 'sh_dino_600',  gameId: 'dino-runner',     title: 'SPRINT JURASSIQUE',     desc: 'Atteindre 600 pts sur Dino Runner.',           target: 600,  reward: 300 },
    { id: 'sh_inv_2',     gameId: 'space-invaders',  title: 'DÉFENSE ORBITALE',      desc: 'Lancer 2 parties de Space Invaders.',          target: 2,    reward: 250 },
    { id: 'sh_pac_1500',  gameId: 'pacman',          title: 'CHASSE AUX PAC-GOMMES', desc: 'Atteindre 1 500 pts sur Pac-Man.',             target: 1500, reward: 350 },
    { id: 'sh_chick_2',   gameId: 'crossy-chicken',  title: 'TRAVERSÉE RISQUÉE',     desc: 'Jouer 2 parties de Poulet Road.',              target: 2,    reward: 250 },
    { id: 'sh_tet_1200',  gameId: 'tetris',          title: 'ARCHITECTE PIXEL',      desc: 'Atteindre 1 200 pts sur Tetris.',              target: 1200, reward: 300 },
    { id: 'sh_pong_1',    gameId: 'pong',            title: 'ÉCHANGE ÉCLAIR',        desc: 'Gagner 1 manche sur Pong.',                    target: 1,    reward: 350 },
    { id: 'sh_snake_120', gameId: 'snake',           title: 'APPÉTIT NÉON',          desc: 'Atteindre 120 pts sur Snake.',                 target: 120,  reward: 250 },
    { id: 'sh_flap_2',    gameId: 'flappy-bird',     title: 'BATTEMENT D\'AILES',    desc: 'Faire 2 parties de Flappy Bird.',              target: 2,    reward: 250 },
    { id: 'sh_brk_1500',  gameId: 'breakout',        title: 'BRISEUR DE BRIQUES',    desc: 'Atteindre 1 500 pts sur Casse-Briques.',       target: 1500, reward: 300 },
    { id: 'sh_jet_2',     gameId: 'jetpack-joyride', title: 'PROPULSION LABO',       desc: 'Jouer 2 parties de Jetpack Évasion.',          target: 2,    reward: 300 },
    { id: 'sh_diff_2',    gameId: null,              title: 'TOUR DE LA SALLE',      desc: 'Essayer 2 jeux différents sur Arcada.',        target: 2,    reward: 300 }
  ];

  const HOURLY_LONG_POOL = [
    { id: 'lg_play_6',    gameId: null,              title: 'MARATHON NIGHT CITY',   desc: 'Jouer 6 parties au choix sur Arcada.',         target: 6,    reward: 850 },
    { id: 'lg_diff_4',    gameId: null,              title: 'EXPLORATEUR D\'ARCADE', desc: 'Essayer 4 jeux différents dans l\'heure.',     target: 4,    reward: 900 },
    { id: 'lg_dino_3500', gameId: 'dino-runner',     title: 'LÉGENDE DU DÉSERT',     desc: 'Atteindre 3 500 pts sur Dino Runner.',         target: 3500, reward: 950 },
    { id: 'lg_1v1_3',     gameId: 'pong',            title: 'MAÎTRE DES DUELS',      desc: 'Gagner 3 manches en 1v1 (Pong/Échecs/Dames).', target: 3,    reward: 1000 },
    { id: 'lg_tet_8000',  gameId: 'tetris',          title: 'EMPILAGE SUPRÊME',      desc: 'Atteindre 8 000 pts sur Tetris.',              target: 8000, reward: 950 },
    { id: 'lg_rc_5',      gameId: 'rc-racing',       title: 'GRAND PRIX HORAIRE',    desc: 'Terminer 5 courses sur RC Racing.',            target: 5,    reward: 800 },
    { id: 'lg_pac_5000',  gameId: 'pacman',          title: 'ROI DU LABYRINTHE',     desc: 'Atteindre 5 000 pts sur Pac-Man.',             target: 5000, reward: 950 },
    { id: 'lg_snk_600',   gameId: 'snake',           title: 'SERPENT COLOSSAL',      desc: 'Atteindre 600 pts sur Snake.',                 target: 600,  reward: 850 },
    { id: 'lg_inv_4000',  gameId: 'space-invaders',  title: 'BOUCLIER GALACTIQUE',   desc: 'Atteindre 4 000 pts sur Space Invaders.',      target: 4000, reward: 900 },
    { id: 'lg_jmp_3',     gameId: 'platformer',      title: 'SAUTEUR D\'ÉLITE',      desc: 'Compléter 3 niveaux sur Pixel Jump.',          target: 3,    reward: 850 }
  ];

  let questCountdownInterval = null;

  function getHourlyBucketInfo() {
    const now = Date.now();
    const bucket = Math.floor(now / 3600000);
    const resetAtMs = (bucket + 1) * 3600000;
    return { bucket, resetAtMs };
  }

  function formatMmSs(msLeft) {
    const sec = Math.max(0, Math.floor(msLeft / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function getLocalFallbackHourlyQuests() {
    const { bucket, resetAtMs } = getHourlyBucketInfo();
    const uid = me.userId || me.id || 'guest';
    const seed = hashInt(`${uid}:hour:${bucket}`);
    const s1Idx = seed % HOURLY_SHORT_POOL.length;
    let s2Idx = Math.floor(seed / 17) % HOURLY_SHORT_POOL.length;
    if (s2Idx === s1Idx) s2Idx = (s1Idx + 1) % HOURLY_SHORT_POOL.length;
    const lIdx = Math.floor(seed / 131) % HOURLY_LONG_POOL.length;

    let saved = {};
    try {
      const raw = window.localStorage.getItem(`arcada_hourly_quests_${uid}_${bucket}`);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (_) {}

    const picked = [
      Object.assign({ slot: 1, tier: 'short' }, HOURLY_SHORT_POOL[s1Idx]),
      Object.assign({ slot: 2, tier: 'short' }, HOURLY_SHORT_POOL[s2Idx]),
      Object.assign({ slot: 3, tier: 'long' }, HOURLY_LONG_POOL[lIdx])
    ];

    return {
      source: 'local',
      resetAtMs,
      quests: picked.map((q) => {
        const st = saved[q.slot] || {};
        const prog = Math.min(q.target, Math.max(0, Number(st.progress) || 0));
        return {
          slot: q.slot,
          tier: q.tier,
          title: q.title,
          desc: q.desc,
          gameId: q.gameId || null,
          progress: prog,
          target: q.target,
          reward: q.reward,
          claimed: Boolean(st.claimed)
        };
      })
    };
  }

  function normalizeServerHourlyQuests(rawData) {
    if (!rawData) return null;
    const list = Array.isArray(rawData)
      ? rawData
      : (Array.isArray(rawData.quests) ? rawData.quests : (Array.isArray(rawData.rows) ? rawData.rows : null));
    if (!list || list.length === 0) return null;

    const { resetAtMs: defaultReset } = getHourlyBucketInfo();
    let resetAtMs = defaultReset;
    const rawReset = rawData.reset_at || rawData.expires_at || rawData.next_reset_at || (list[0] && (list[0].reset_at || list[0].expires_at));
    if (rawReset) {
      const parsed = typeof rawReset === 'number' ? rawReset : Date.parse(String(rawReset));
      if (Number.isFinite(parsed) && parsed > Date.now() - 5000) {
        resetAtMs = parsed;
      }
    }

    const quests = list.slice(0, 3).map((row, idx) => {
      const tierRaw = String(row.tier || row.kind || row.difficulty || (idx === 2 ? 'long' : 'short')).toLowerCase();
      const tier = (tierRaw === 'long' || tierRaw === 'longue' || tierRaw === 'hard') ? 'long' : 'short';
      const target = Math.max(1, Number(row.target_value ?? row.target ?? row.goal ?? row.required ?? 1));
      const progress = Math.min(target, Math.max(0, Number(row.progress ?? row.current ?? 0)));
      const reward = Math.max(50, Number(row.reward_ac ?? row.reward ?? row.arcoins ?? (tier === 'long' ? 900 : 300)));
      return {
        slot: typeof row.slot === 'number' ? row.slot : (idx + 1),
        tier,
        title: String(row.title || row.name || `QUÊTE #${idx + 1}`),
        desc: String(row.description || row.desc || ''),
        gameId: row.target_game_id || row.game_id || row.gameId || null,
        progress,
        target,
        reward,
        claimed: Boolean(row.claimed || row.is_claimed)
      };
    });

    return { source: 'server', resetAtMs, quests };
  }

  // ==================== ÉTAT PRINCIPAL ====================
  let mounted = false;
  let canvas, ctx;
  let staticOffscreen = null; // 4000x2640
  let minimapOffscreen = null; // 180x119
  let minimapCanvas = null;
  let minimapCtx = null;
  let minimapFrameTick = 0;
  let canvasLayoutDirty = true;
  const treeSpriteCache = new Map();
  const buildingSprites = new Map();
  let rafId = null;
  let lastTs = 0;
  let accTime = 0;
  let animTime = 0;

  const cam = {
    x: SPAWN_X - 360,
    y: SPAWN_Y - 220,
    viewW: 780,
    viewH: VIEW_LOGIC_H,
    scale: 1
  };

  const me = {
    id: (window.ArcadaOnline && window.ArcadaOnline.getStableGuestKey)
      ? window.ArcadaOnline.getStableGuestKey()
      : ('guest_' + Math.random().toString(36).slice(2, 8)),
    userId: null,
    username: 'INVITÉ',
    avatarUrl: null,
    x: SPAWN_X,
    y: SPAWN_Y,
    vx: 0,
    vy: 0,
    dir: 'down',
    walkFrame: 0,
    isWalking: false,
    seated: false,
    activityState: 'village',
    cfg: Object.assign({}, DEFAULT_AVATAR_CFG),
    auraId: null,
    bubbleText: '',
    bubbleTimer: 0
  };

  // Navigation Pokémon par porte
  let activeDoorBuilding = null;
  let pendingDoorBuilding = null;
  let doorEnterCooldown = 0.45;
  let doorEntering = false;

  // État Salon Privé (Arène Online)
  let lobbyCreatorPrivilege = isPrivateLobby && (
    villageUrlParams.get('create') === '1' ||
    Boolean(window.ArcadaOnline && window.ArcadaOnline.isLobbyCreator(lobbyCode))
  );
  const lobbyReturningPrivilege = isPrivateLobby && (
    villageUrlParams.get('return') === '1' ||
    Boolean(window.ArcadaOnline && window.ArcadaOnline.isLobbyReturning(lobbyCode))
  );
  let lobbyJoinedAt = lobbyCreatorPrivilege ? (Date.now() - 2500) : Date.now();
  let lobbyHostKey = null;
  let lobbyExplicitHostKey = null;
  let lobbyExplicitHostTs = 0;
  let lobbyMembers = [];
  let lobbyPrevMemberKeys = new Set();
  let lobbySelectedGameId = null;
  let lobbySelectedOptions = { variant: 'classic', track: 'stade8', cluckMode: 'battle_royale', botsTest: false };
  let lobbySelectedParticipants = [];
  let lobbyEmptyCheckTimer = null;
  let lobbyLaunchInProgress = false;
  let lobbyAdminBotsBtnEl = null;

  let hudPublicEl, hudLobbyEl, lobbyCodeValEl, lobbyCopyBtnEl;
  let lobbyPlayersCountEl, lobbyPlayersListEl, lobbySelectedGamePillEl;
  let lobbyHostControlsEl, lobbyChooseGameBtnEl, lobbyLaunchBtnEl, lobbyLeaveBtnEl;

  // Contrôles libres
  const keysHeld = new Set();
  const touchJoy = { active: false, pointerId: null, dx: 0, dy: 0 };
  let walkPath = [];
  let clickMarker = null;

  // Multijoueur temps réel
  const remotePlayers = new Map();
  const siteActivityPlayers = new Map();
  const profileAvatarCache = new Map();
  const profileAvatarRequested = new Set();

  let villageChannel = null;
  let villageChannelSubscribed = false;
  let lastBroadcastPosAt = 0;
  let lastSentX = SPAWN_X;
  let lastSentY = SPAWN_Y;
  let lastSentDir = 'down';
  let lastSentWalk = false;
  let lastSentAct = 'village';
  let wasMovingSent = false;
  let lastChatSentAt = 0;

  let top3Players = [];
  let hoveredTarget = null;
  let mouseClientX = 0;
  let mouseClientY = 0;

  // Météo 3 états ('clear' | 'rain' | 'snow') + Particules + Faune + Notes de musique + Poussière spatiale Online
  let weatherSettingEnabled = true;
  const weather = {
    mode: 'clear', // 'clear' | 'rain' | 'snow'
    rainIntensity: 0,
    snowIntensity: 0,
    timer: 18 + Math.random() * 20
  };
  const rainDrops = [];
  const rainSplashes = [];
  const snowFlakes = [];
  const fireflies = [];
  const spaceDust = [];
  const smokePuffs = [];
  const campSparks = [];
  const musicNotes = [];
  const sparkleBursts = [];
  const riverSparkles = [];
  const waterRipples = [];
  const birds = [];
  const fish = [];
  const frogs = [];
  const lilyPadCoords = [];
  let toastTimer = null;

  let rainAudioCtx = null;
  let rainGainNode = null;
  let rainAudioReady = false;

  // Références DOM
  let stageWrapEl, tooltipEl, tooltipTitleEl, tooltipSubEl;
  let toastEl, toastTagEl, toastMsgEl;
  let onlineCountEl, weatherPillEl;
  let chatBoxEl, chatLogEl, chatInputEl, chatErrEl, chatToggleBtn;
  let touchJoyEl, touchKnobEl;
  let friendsNotifEl, modalBackdropEl, modalTitleEl, modalBodyEl;

  // ==================== UTILITAIRES ====================
  function hashInt(str) {
    let h = 2166136261;
    const s = String(str || 'arc');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function hashColorIdx(str, mod) {
    return hashInt(str) % mod;
  }

  function seededRand(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function sanitizeText(str, maxLen = 120) {
    return String(str || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function normalizeAvatarCfg(raw, fallbackSeed = null) {
    if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
      return {
        gender: raw.gender === 'female' ? 'female' : 'male',
        skin: Math.max(0, Math.min(AVATAR_SKINS.length - 1, Number(raw.skin) || 0)),
        hairStyle: Math.max(0, Math.min(AVATAR_HAIR_STYLES.length - 1, Number(raw.hairStyle) || 0)),
        hairColor: Math.max(0, Math.min(AVATAR_HAIR_COLORS.length - 1, Number(raw.hairColor) || 0)),
        outfit: Math.max(0, Math.min(AVATAR_OUTFITS.length - 1, Number(raw.outfit) || 0)),
        outfitColor: Math.max(0, Math.min(AVATAR_OUTFIT_COLORS.length - 1, Number(raw.outfitColor) || 0)),
        accessory: Math.max(0, Math.min(AVATAR_ACCESSORIES.length - 1, Number(raw.accessory) || 0))
      };
    }
    if (fallbackSeed) {
      return {
        gender: hashColorIdx(fallbackSeed + 'g', 2) === 1 ? 'female' : 'male',
        skin: hashColorIdx(fallbackSeed + 's', AVATAR_SKINS.length),
        hairStyle: hashColorIdx(fallbackSeed + 'h', AVATAR_HAIR_STYLES.length),
        hairColor: hashColorIdx(fallbackSeed + 'hc', AVATAR_HAIR_COLORS.length),
        outfit: hashColorIdx(fallbackSeed + 'o', AVATAR_OUTFITS.length),
        outfitColor: hashColorIdx(fallbackSeed + 'oc', AVATAR_OUTFIT_COLORS.length),
        accessory: hashColorIdx(fallbackSeed + 'a', AVATAR_ACCESSORIES.length)
      };
    }
    return Object.assign({}, DEFAULT_AVATAR_CFG);
  }

  function loadLocalAvatarCfg() {
    try {
      const raw = window.localStorage.getItem('arcada_avatar_cfg_v1');
      if (raw) return normalizeAvatarCfg(JSON.parse(raw));
    } catch (_) {}
    return Object.assign({}, DEFAULT_AVATAR_CFG);
  }

  function showToast(tag, message, durationMs = 4200) {
    if (!toastEl || !toastTagEl || !toastMsgEl) return;
    toastTagEl.textContent = tag;
    toastMsgEl.textContent = message;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.add('hidden');
    }, durationMs);
  }

  function spawnSparkles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 16 + Math.random() * 28;
      sparkleBursts.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        color: i % 2 === 0 ? color : '#fef9c3'
      });
    }
  }

  // ==================== GRILLE DE COLLISIONS STRICTES 2.5D ====================
  function markCollRect(x, y, w, h, val = 1) {
    const x0 = Math.max(0, Math.floor(x / COLL_CELL));
    const y0 = Math.max(0, Math.floor(y / COLL_CELL));
    const x1 = Math.min(COLL_W - 1, Math.floor((x + w) / COLL_CELL));
    const y1 = Math.min(COLL_H - 1, Math.floor((y + h) / COLL_CELL));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        collGrid[cy * COLL_W + cx] = val;
      }
    }
  }

  function buildCollisionGrid() {
    collGrid.fill(0);

    // 1. Bordures du monde
    markCollRect(0, 0, WORLD_W, 16, 1);
    markCollRect(0, WORLD_H - 16, WORLD_W, 16, 1);
    markCollRect(0, 0, 16, WORLD_H, 1);
    markCollRect(WORLD_W - 16, 0, 16, WORLD_H, 1);

    // 2. Rivière + découpe marchable des 2 ponts
    for (let cy = 0; cy < COLL_H; cy++) {
      const wy = cy * COLL_CELL + COLL_CELL * 0.5;
      const rcx = riverCenterX(wy);
      const rhw = riverHalfW(wy) + 6;
      for (let cx = 0; cx < COLL_W; cx++) {
        const wx = cx * COLL_CELL + COLL_CELL * 0.5;
        if (Math.abs(wx - rcx) <= rhw) collGrid[cy * COLL_W + cx] = 1;
      }
    }
    BRIDGES.forEach((br) => {
      const midY = (br.y1 + br.y2) / 2;
      const rcx = riverCenterX(midY);
      const rhw = riverHalfW(midY) + 26;
      markCollRect(rcx - rhw, br.y1 + 6, rhw * 2, (br.y2 - br.y1) - 12, 0);
      markCollRect(rcx - rhw + 6, br.y1, (rhw - 6) * 2, 5, 1);
      markCollRect(rcx - rhw + 6, br.y2 - 5, (rhw - 6) * 2, 5, 1);
    });

    // 3. Bâtiments (2.5D : collision uniquement sur la base/façade au sol — libre derrière le toit)
    BUILDINGS.forEach((b) => {
      const solidY = b.y + b.baseOffsetY;
      const solidH = Math.max(12, b.h - b.baseOffsetY - 2);
      markCollRect(b.x + 4, solidY, b.w - 8, solidH, 1);
    });

    // 4. Tables de la Taverne
    TAVERN_TABLES.forEach((tb) => {
      markCollRect(tb.x - 1, tb.y - 2, tb.w + 2, tb.h + 2, 1);
    });

    // 5. Éléments exclusifs au Village de base (absents en Mode Online)
    if (!isPrivateLobby) {
      BOARDS.forEach((bd) => {
        markCollRect(bd.x + 1, bd.y + 18, bd.w - 2, bd.h - 16, 1);
      });
      markCollRect(PODIUM.x + 2, PODIUM.y + 14, PODIUM.w - 4, PODIUM.h - 12, 1);
      // Autel de la zone secrète + braseros + arbres morts
      markCollRect(CULT_ZONE.altarX, CULT_ZONE.altarY, CULT_ZONE.altarW, CULT_ZONE.altarH, 1);
      CULT_ZONE.braziers.forEach((bz) => markCollRect(bz.x - 5, bz.y - 5, 10, 10, 1));
      CULT_ZONE.deadTrees.forEach((dt) => markCollRect(dt.x + 8, dt.y + 22, 16, 12, 1));
    }

    // 6. Fontaine Centrale agrandie (classique ou cyber-cristal)
    markCollRect(FOUNTAIN.x - 40, FOUNTAIN.y - 24, 80, 48, 1);

    // 7. Grand Sapin de Noël ÉNORME (base solide)
    markCollRect(XMAS_TREE.cx - 30, XMAS_TREE.baseY - 26, 60, 28, 1);

    // 7b. Scène de fête, tables de pique-nique, Bar, Fausses maisons, Barrières & Panneaux directionnels
    markCollRect(PARTY_STAGE.x, PARTY_STAGE.y, PARTY_STAGE.w, PARTY_STAGE.h, 1);
    PICNIC_TABLES.forEach((pt) => markCollRect(pt.x, pt.y, pt.w, pt.h - 4, 1));
    markCollRect(BAR_BUILDING.x + 4, BAR_BUILDING.y + 38, BAR_BUILDING.w - 8, BAR_BUILDING.h - 40, 1);
    DECOR_HOUSES.forEach((dh) => markCollRect(dh.x + 4, dh.y + 34, dh.w - 8, dh.h - 36, 1));
    FENCES.forEach((fc) => {
      const fx = Math.min(fc.x1, fc.x2);
      const fy = Math.min(fc.y1, fc.y2);
      const fw = Math.max(6, Math.abs(fc.x2 - fc.x1));
      const fh = Math.max(6, Math.abs(fc.y2 - fc.y1));
      markCollRect(fx, fy, fw, fh, 1);
    });
    SIGNPOSTS.forEach((sg) => markCollRect(sg.x - 5, sg.y - 5, 10, 10, 1));

    // 8. Campement (tentes, feu de camp, caisses, lanterne)
    TENTS.forEach((t) => markCollRect(t.x + 4, t.y + 22, t.w - 8, t.h - 20, 1));
    markCollRect(CAMP_CENTER.x - 14, CAMP_CENTER.y - 11, 28, 22, 1);
    CAMP_CRATES.forEach((cr) => markCollRect(cr.x, cr.y, cr.w, cr.h, 1));
    markCollRect(CAMP_LANTERN.x - 4, CAMP_LANTERN.y - 4, 8, 8, 1);

    // 9. Bancs & rondins
    BENCHES.forEach((bn) => markCollRect(bn.x, bn.y, bn.w, bn.h, 1));

    // 10. Arbres agrandis (tronc uniquement)
    TREES.forEach((t) => {
      const sc = t.scale || 1.3;
      markCollRect(t.x + Math.round(10 * sc), t.y + Math.round(24 * sc), Math.round(14 * sc), Math.round(11 * sc), 1);
    });

    // 11. Lampadaires (pied)
    LAMPS.forEach((l) => markCollRect(l.x - 4, l.y - 4, 8, 8, 1));
  }

  function isCellBlocked(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= COLL_W || cy >= COLL_H) return true;
    return collGrid[cy * COLL_W + cx] !== 0;
  }

  function canStandAt(x, y, radius = 5) {
    const pts = [
      [x, y],
      [x - radius, y - radius * 0.6],
      [x + radius, y - radius * 0.6],
      [x - radius, y + radius * 0.5],
      [x + radius, y + radius * 0.5]
    ];
    for (let i = 0; i < pts.length; i++) {
      const cx = Math.floor(pts[i][0] / COLL_CELL);
      const cy = Math.floor(pts[i][1] / COLL_CELL);
      if (isCellBlocked(cx, cy)) return false;
    }
    return true;
  }

  function trySlideMove(entity, dx, dy) {
    let moved = false;
    if (dx !== 0) {
      const nx = entity.x + dx;
      if (canStandAt(nx, entity.y, 5)) {
        entity.x = nx;
        moved = true;
      }
    }
    if (dy !== 0) {
      const ny = entity.y + dy;
      if (canStandAt(entity.x, ny, 5)) {
        entity.y = ny;
        moved = true;
      }
    }
    return moved;
  }

  // A* rapide avec tas binaire min-heap pour carte 250x165
  function findPathTo(sx, sy, tx, ty) {
    const startCx = Math.max(0, Math.min(COLL_W - 1, Math.floor(sx / COLL_CELL)));
    const startCy = Math.max(0, Math.min(COLL_H - 1, Math.floor(sy / COLL_CELL)));
    let goalCx = Math.max(0, Math.min(COLL_W - 1, Math.floor(tx / COLL_CELL)));
    let goalCy = Math.max(0, Math.min(COLL_H - 1, Math.floor(ty / COLL_CELL)));

    if (isCellBlocked(goalCx, goalCy)) {
      let found = false;
      for (let rad = 1; rad <= 6 && !found; rad++) {
        for (let oy = -rad; oy <= rad && !found; oy++) {
          for (let ox = -rad; ox <= rad && !found; ox++) {
            const nx = goalCx + ox;
            const ny = goalCy + oy;
            if (!isCellBlocked(nx, ny)) {
              goalCx = nx;
              goalCy = ny;
              found = true;
            }
          }
        }
      }
      if (!found) return [];
    }

    if (startCx === goalCx && startCy === goalCy) return [{ x: tx, y: ty }];

    const total = COLL_W * COLL_H;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const startIdx = startCy * COLL_W + startCx;
    const goalIdx = goalCy * COLL_W + goalCx;
    gScore[startIdx] = 0;

    // Min-heap [idx], [fScore]
    const heapIdx = [startIdx];
    const heapF = [Math.hypot(goalCx - startCx, goalCy - startCy)];

    function heapPush(idx, f) {
      heapIdx.push(idx);
      heapF.push(f);
      let pos = heapIdx.length - 1;
      while (pos > 0) {
        const parent = (pos - 1) >> 1;
        if (heapF[parent] <= heapF[pos]) break;
        const ti = heapIdx[parent]; heapIdx[parent] = heapIdx[pos]; heapIdx[pos] = ti;
        const tf = heapF[parent]; heapF[parent] = heapF[pos]; heapF[pos] = tf;
        pos = parent;
      }
    }

    function heapPop() {
      const top = heapIdx[0];
      const lastI = heapIdx.pop();
      const lastF = heapF.pop();
      if (heapIdx.length > 0) {
        heapIdx[0] = lastI;
        heapF[0] = lastF;
        let pos = 0;
        const n = heapIdx.length;
        while (true) {
          let smallest = pos;
          const l = (pos << 1) + 1;
          const r = l + 1;
          if (l < n && heapF[l] < heapF[smallest]) smallest = l;
          if (r < n && heapF[r] < heapF[smallest]) smallest = r;
          if (smallest === pos) break;
          const ti = heapIdx[pos]; heapIdx[pos] = heapIdx[smallest]; heapIdx[smallest] = ti;
          const tf = heapF[pos]; heapF[pos] = heapF[smallest]; heapF[smallest] = tf;
          pos = smallest;
        }
      }
      return top;
    }

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    let iterations = 0;
    const MAX_ITERS = 7500;
    let reached = false;

    while (heapIdx.length > 0 && iterations < MAX_ITERS) {
      iterations++;
      const cur = heapPop();
      if (cur === goalIdx) {
        reached = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cx = cur % COLL_W;
      const cy = Math.floor(cur / COLL_W);
      const curG = gScore[cur];

      for (let d = 0; d < dirs.length; d++) {
        const nx = cx + dirs[d][0];
        const ny = cy + dirs[d][1];
        if (isCellBlocked(nx, ny)) continue;
        if (dirs[d][0] !== 0 && dirs[d][1] !== 0) {
          if (isCellBlocked(cx + dirs[d][0], cy) || isCellBlocked(cx, cy + dirs[d][1])) continue;
        }
        const nIdx = ny * COLL_W + nx;
        if (closed[nIdx]) continue;
        const tentG = curG + dirs[d][2];
        if (tentG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentG;
          heapPush(nIdx, tentG + Math.hypot(goalCx - nx, goalCy - ny));
        }
      }
    }

    if (!reached) return [];

    const raw = [];
    let p = goalIdx;
    while (p !== -1 && p !== startIdx) {
      raw.push({
        x: (p % COLL_W) * COLL_CELL + COLL_CELL * 0.5,
        y: Math.floor(p / COLL_W) * COLL_CELL + COLL_CELL * 0.5
      });
      p = cameFrom[p];
    }
    raw.reverse();

    const smooth = [];
    for (let i = 0; i < raw.length; i++) {
      if (i === 0 || i === raw.length - 1 || i % 2 === 0) smooth.push(raw[i]);
    }
    return smooth;
  }

  // ==================== AUDIO DOUX DE PLUIE NOCTURNE ====================
  function ensureRainAudio() {
    if (rainAudioReady) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      rainAudioCtx = new Ctx();
      const bufferSize = rainAudioCtx.sampleRate * 2;
      const buffer = rainAudioCtx.createBuffer(1, bufferSize, rainAudioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.28;
      }
      const src = rainAudioCtx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = rainAudioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.65;

      rainGainNode = rainAudioCtx.createGain();
      rainGainNode.gain.value = 0;

      src.connect(filter);
      filter.connect(rainGainNode);
      rainGainNode.connect(rainAudioCtx.destination);
      src.start();
      rainAudioReady = true;
    } catch (_) {}
  }

  function syncRainAudioVolume() {
    if (!rainGainNode || !rainAudioCtx) return;
    const st = window.ArcadaSettings ? window.ArcadaSettings.get() : { villageAmbience: true, villageAmbienceVolume: 55, globalMuted: false };
    const allowed = !isPrivateLobby && !st.globalMuted && st.villageAmbience !== false && weatherSettingEnabled;
    const vol = allowed ? ((st.villageAmbienceVolume || 55) / 100) * 0.24 * weather.rainIntensity : 0;
    try {
      rainGainNode.gain.setTargetAtTime(vol, rainAudioCtx.currentTime, 0.18);
    } catch (_) {}
  }

  function unlockAudioGesture() {
    if (window.ArcadaAudio && typeof window.ArcadaAudio.unlock === 'function') {
      window.ArcadaAudio.unlock();
    }
    ensureRainAudio();
    if (rainAudioCtx && rainAudioCtx.state === 'suspended') {
      rainAudioCtx.resume().catch(() => {});
    }
  }

  // ==================== PARTICULES, MÉTÉO (PLUIE/NEIGE), LUCIOLES & FAUNE ====================
  function initParticlesAndFauna() {
    rainDrops.length = 0;
    for (let i = 0; i < 220; i++) {
      rainDrops.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        len: 5 + Math.floor(Math.random() * 6),
        speed: 215 + Math.random() * 85
      });
    }
    rainSplashes.length = 0;

    // Flocons de neige pixel art (tailles variées + balancement sinusoïdal)
    snowFlakes.length = 0;
    const snowCols = ['#ffffff', '#e0f2fe', '#bae6fd', '#f8fafc'];
    for (let i = 0; i < 210; i++) {
      snowFlakes.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        size: i % 7 === 0 ? 3 : (i % 3 === 0 ? 2 : 1),
        speedY: 22 + Math.random() * 24,
        swayAmp: 10 + Math.random() * 14,
        swaySpeed: 1.1 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        color: snowCols[i % snowCols.length]
      });
    }

    // Poussière d'étoiles spatiale (pour l'Arène Online)
    spaceDust.length = 0;
    const dustCols = ['#22d3ee', '#c084fc', '#ff2a85', '#fde047', '#e0f2fe'];
    for (let i = 0; i < 95; i++) {
      spaceDust.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        vx: (Math.random() - 0.5) * 8,
        vy: -4 - Math.random() * 10,
        size: i % 5 === 0 ? 2 : 1,
        phase: Math.random() * Math.PI * 2,
        color: dustCols[i % dustCols.length]
      });
    }

    waterRipples.length = 0;
    campSparks.length = 0;
    musicNotes.length = 0;

    // Lucioles nocturnes (Village de base)
    fireflies.length = 0;
    const ffCols = ['#bef264', '#d9f99d', '#fde047', '#a3e635'];
    for (let i = 0; i < 44; i++) {
      let fx, fy;
      if (i < 16) {
        fy = 60 + Math.random() * (WORLD_H - 120);
        const side = i % 2 === 0 ? -1 : 1;
        fx = riverCenterX(fy) + side * (riverHalfW(fy) + 14 + Math.random() * 52);
      } else if (i < 32) {
        const tr = TREES[(i * 3) % TREES.length];
        fx = tr.x + 16 + (Math.random() - 0.5) * 56;
        fy = tr.y + 18 + (Math.random() - 0.5) * 46;
      } else {
        fx = 80 + Math.random() * (WORLD_W - 160);
        fy = 80 + Math.random() * (WORLD_H - 160);
      }
      fireflies.push({
        x: Math.max(24, Math.min(WORLD_W - 24, fx)),
        y: Math.max(24, Math.min(WORLD_H - 24, fy)),
        homeX: Math.max(24, Math.min(WORLD_W - 24, fx)),
        homeY: Math.max(24, Math.min(WORLD_H - 24, fy)),
        phase: Math.random() * Math.PI * 2,
        speed: 1.3 + Math.random() * 1.1,
        radiusX: 14 + Math.random() * 22,
        radiusY: 10 + Math.random() * 16,
        color: ffCols[i % ffCols.length]
      });
    }

    riverSparkles.length = 0;
    for (let i = 0; i < 56; i++) {
      riverSparkles.push({
        y: (i / 56) * WORLD_H,
        ox: (Math.random() - 0.5) * 1.35,
        speed: 12 + Math.random() * 14,
        len: 4 + (i % 3) * 2,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Oiseaux, poissons & grenouilles (Village de base)
    birds.length = 0;
    const birdPalettes = [
      { body: '#60a5fa', wing: '#93c5fd', belly: '#e0f2fe' },
      { body: '#f59e0b', wing: '#fbbf24', belly: '#fef3c7' },
      { body: '#cbd5e1', wing: '#94a3b8', belly: '#f8fafc' },
      { body: '#f472b6', wing: '#f9a8d4', belly: '#fce7f3' }
    ];
    for (let i = 0; i < 6; i++) {
      const tr = TREES[(i * 9 + 2) % TREES.length];
      birds.push({
        x: tr.x + 17, y: tr.y + 4,
        tx: tr.x + 17, ty: tr.y + 4,
        state: i % 2 === 0 ? 'perched' : 'flying',
        timer: 2 + Math.random() * 4,
        facing: 1,
        wingPhase: Math.random() * 6,
        pal: birdPalettes[i % birdPalettes.length]
      });
      if (birds[i].state === 'flying') {
        const dest = TREES[(i * 9 + 11) % TREES.length];
        birds[i].tx = dest.x + 17;
        birds[i].ty = dest.y + 4;
      }
    }

    fish.length = 0;
    const fishY = [160, 420, 740, 960, 1180];
    for (let i = 0; i < fishY.length; i++) {
      fish.push({
        y: fishY[i],
        ox: (i % 2 === 0 ? -0.35 : 0.35),
        vy: (i % 2 === 0 ? 1 : -1) * (11 + i * 2),
        vxPhase: Math.random() * Math.PI * 2,
        rippleTimer: 1.5 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#38bdf8' : '#7dd3fc'
      });
    }

    frogs.length = 0;
    const frogSpawns = lilyPadCoords.length >= 4
      ? [lilyPadCoords[1], lilyPadCoords[4], lilyPadCoords[7] || lilyPadCoords[2], lilyPadCoords[lilyPadCoords.length - 2] || lilyPadCoords[0]]
      : [
          { x: Math.round(riverCenterX(220) - riverHalfW(220) + 12), y: 220 },
          { x: Math.round(riverCenterX(680) + riverHalfW(680) - 12), y: 680 },
          { x: Math.round(riverCenterX(920) - riverHalfW(920) + 12), y: 920 },
          { x: Math.round(riverCenterX(1160) + riverHalfW(1160) - 12), y: 1160 }
        ];
    for (let i = 0; i < frogSpawns.length; i++) {
      const sp = frogSpawns[i];
      frogs.push({
        baseX: sp.x, baseY: sp.y, x: sp.x, y: sp.y,
        hopZ: 0, hopProgress: 0, hopping: false, hopDx: 0, hopDy: 0,
        waitTimer: 2 + Math.random() * 4,
        facing: i % 2 === 0 ? 1 : -1
      });
    }
  }

  function syncWeatherBadge() {
    if (!weatherPillEl) return;
    if (isPrivateLobby) {
      weatherPillEl.textContent = 'CYBER-ESPACE';
      weatherPillEl.classList.remove('is-rain', 'is-snow');
      return;
    }
    if (!weatherSettingEnabled || weather.mode === 'clear') {
      weatherPillEl.textContent = 'NUIT ÉTOILÉE';
      weatherPillEl.classList.remove('is-rain', 'is-snow');
      return;
    }
    if (weather.mode === 'rain') {
      weatherPillEl.textContent = 'AVERSE NOCTURNE';
      weatherPillEl.classList.add('is-rain');
      weatherPillEl.classList.remove('is-snow');
    } else if (weather.mode === 'snow') {
      weatherPillEl.textContent = 'NEIGE NOCTURNE';
      weatherPillEl.classList.add('is-snow');
      weatherPillEl.classList.remove('is-rain');
    }
  }

  // ==================== OFFSCREEN CANVAS 4000x2640 : SOL & DÉCOR STATIQUE ====================
  function createCacheCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') {
      try { return new OffscreenCanvas(w, h); } catch (_) {}
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function drawVariedFlower(m, px, py, kind) {
    if (kind === 0) {
      m.fillStyle = '#1d5943';
      m.fillRect(px + 2, py + 3, 1, 3);
      m.fillRect(px + 1, py + 4, 1, 2);
      m.fillRect(px + 3, py + 4, 1, 2);
      m.fillStyle = '#f43f5e';
      m.fillRect(px + 1, py + 1, 3, 2);
      m.fillRect(px + 1, py, 1, 1);
      m.fillRect(px + 3, py, 1, 1);
      m.fillStyle = '#fda4af';
      m.fillRect(px + 2, py + 1, 1, 1);
    } else if (kind === 1) {
      m.fillStyle = '#1f5e47';
      m.fillRect(px + 2, py + 3, 1, 2);
      m.fillStyle = '#f8fafc';
      m.fillRect(px + 2, py, 1, 3);
      m.fillRect(px + 1, py + 1, 3, 1);
      m.fillStyle = '#facc15';
      m.fillRect(px + 2, py + 1, 1, 1);
    } else if (kind === 2) {
      m.fillStyle = 'rgba(56, 189, 248, 0.22)';
      m.fillRect(px, py - 1, 5, 5);
      m.fillStyle = '#1b5245';
      m.fillRect(px + 2, py + 3, 1, 2);
      m.fillStyle = '#38bdf8';
      m.fillRect(px + 1, py, 3, 3);
      m.fillStyle = '#e0f2fe';
      m.fillRect(px + 2, py + 1, 1, 1);
    } else if (kind === 3) {
      m.fillStyle = 'rgba(192, 132, 252, 0.22)';
      m.fillRect(px, py - 1, 5, 5);
      m.fillStyle = '#1e4d40';
      m.fillRect(px + 2, py + 3, 1, 2);
      m.fillStyle = '#a855f7';
      m.fillRect(px + 1, py + 1, 3, 2);
      m.fillRect(px + 2, py, 1, 3);
      m.fillStyle = '#f3e8ff';
      m.fillRect(px + 2, py + 1, 1, 1);
    } else {
      m.fillStyle = '#25614e';
      m.fillRect(px, py + 2, 1, 3);
      m.fillRect(px + 2, py + 1, 1, 4);
      m.fillRect(px + 4, py + 2, 1, 3);
      m.fillStyle = '#fde047';
      m.fillRect(px, py + 1, 1, 1);
      m.fillRect(px + 2, py, 1, 1);
      m.fillRect(px + 4, py + 1, 1, 1);
    }
  }

  function buildStaticMap() {
    lilyPadCoords.length = 0;
    const logicCanvas = createCacheCanvas(WORLD_W, WORLD_H);
    const m = logicCanvas.getContext('2d');
    m.imageSmoothingEnabled = false;

    // --- A. SOL DE BASE (HERBE NOCTURNE EN VILLAGE / SOL CYBER-ESPACE EN MODE ONLINE) ---
    if (isPrivateLobby) {
      m.fillStyle = '#070a1f';
      m.fillRect(0, 0, WORLD_W, WORLD_H);
      const cyberShades = ['#070b21', '#0a0f2c', '#0d1336', '#111642'];
      for (let gy = 0; gy < WORLD_H; gy += 16) {
        for (let gx = 0; gx < WORLD_W; gx += 16) {
          const wv = Math.sin(gx * 0.011) * Math.cos(gy * 0.012) + Math.sin((gx + gy) * 0.008) * 0.5;
          const idx = Math.max(0, Math.min(3, Math.floor((wv + 1.5) * 1.2)));
          m.fillStyle = cyberShades[idx];
          m.fillRect(gx, gy, 16, 16);
        }
      }
      // Grille cyber-lumineuse subtile
      m.fillStyle = 'rgba(34, 211, 238, 0.075)';
      for (let gx = 0; gx < WORLD_W; gx += 32) m.fillRect(gx, 0, 1, WORLD_H);
      for (let gy = 0; gy < WORLD_H; gy += 32) m.fillRect(0, gy, WORLD_W, 1);
      // Intersections néon + micro-étoiles au sol
      for (let gy = 0; gy < WORLD_H; gy += 32) {
        for (let gx = 0; gx < WORLD_W; gx += 32) {
          const r = seededRand(gx, gy);
          if (r > 0.72) {
            m.fillStyle = r > 0.88 ? 'rgba(255, 42, 133, 0.34)' : 'rgba(103, 232, 249, 0.30)';
            m.fillRect(gx - 1, gy - 1, 3, 3);
          }
        }
      }
      // Nébuleuses douces indigo/violet
      m.fillStyle = 'rgba(168, 85, 247, 0.05)';
      m.fillRect(160, 160, 520, 380);
      m.fillStyle = 'rgba(34, 211, 238, 0.05)';
      m.fillRect(1120, 620, 600, 460);
    } else {
      m.fillStyle = '#112926';
      m.fillRect(0, 0, WORLD_W, WORLD_H);
      const grassShades = ['#0e2321', '#122b27', '#16352f', '#1b3f37'];
      for (let gy = 0; gy < WORLD_H; gy += 8) {
        for (let gx = 0; gx < WORLD_W; gx += 8) {
          const wave = Math.sin(gx * 0.017) * Math.cos(gy * 0.019) + Math.sin((gx - gy) * 0.011) * 0.55;
          const jitter = (seededRand(gx, gy) - 0.5) * 0.55;
          const idx = Math.max(0, Math.min(3, Math.floor((wave + jitter + 1.55) * 1.25)));
          m.fillStyle = grassShades[idx];
          m.fillRect(gx, gy, 8, 8);
        }
      }
      // Assombrissement subtil dans le coin secret Nord-Ouest (lisible et inquiétant)
      for (let gy = 0; gy < 280; gy += 8) {
        for (let gx = 0; gx < 310; gx += 8) {
          const dist = Math.hypot((gx - CULT_ZONE.cx) / 145, (gy - CULT_ZONE.cy) / 128);
          if (dist < 1.15) {
            const dark = Math.max(0, Math.min(0.34, (1.15 - dist) * 0.30));
            m.fillStyle = `rgba(26, 8, 42, ${dark.toFixed(2)})`;
            m.fillRect(gx, gy, 8, 8);
          }
        }
      }
    }

    // --- B. RÉSEAU DE GRANDES AVENUES PAVÉES & CHEMINS RESPIRANTS ---
    const GW = Math.ceil(WORLD_W / 4);
    const GH = Math.ceil(WORLD_H / 4);
    const roadMask = new Uint8Array(GW * GH);

    function markRoadRect(x, y, w, h, padRound = 2) {
      const x0 = Math.max(0, Math.floor(x / 4));
      const y0 = Math.max(0, Math.floor(y / 4));
      const x1 = Math.min(GW - 1, Math.floor((x + w) / 4));
      const y1 = Math.min(GH - 1, Math.floor((y + h) / 4));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const dx = Math.min(gx - x0, x1 - gx);
          const dy = Math.min(gy - y0, y1 - gy);
          if (padRound > 0 && dx + dy < padRound) continue;
          roadMask[gy * GW + gx] = 1;
        }
      }
    }

    // Toutes les avenues & routes pavées (source unique ROAD_RECTS partagée avec l'anti-collision des arbres)
    ROAD_RECTS.forEach((r) => markRoadRect(r[0], r[1], r[2], r[3], 2));
    // Parvis de chaque bâtiment
    BUILDINGS.forEach((b) => {
      if (b.parvis) markRoadRect(b.parvis.x, b.parvis.y, b.parvis.w, b.parvis.h, 1);
    });
    // 11. Sous-base Place Centrale & Cour du Château
    markRoadRect(PLAZA_CENTRAL.x - 8, PLAZA_CENTRAL.y - 8, PLAZA_CENTRAL.w + 16, PLAZA_CENTRAL.h + 16, 4);
    markRoadRect(CASTLE_COURTYARD.x - 4, CASTLE_COURTYARD.y - 4, CASTLE_COURTYARD.w + 8, CASTLE_COURTYARD.h + 8, 2);

    // Rendu avenues pavées (Cyber néon en Online / Pierre pavée nocturne chaleureuse en Village)
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        if (!roadMask[gy * GW + gx]) continue;
        const px = gx * 4;
        const py = gy * 4;
        const up = gy > 0 ? roadMask[(gy - 1) * GW + gx] : 0;
        const dn = gy < GH - 1 ? roadMask[(gy + 1) * GW + gx] : 0;
        const lt = gx > 0 ? roadMask[gy * GW + (gx - 1)] : 0;
        const rt = gx < GW - 1 ? roadMask[gy * GW + (gx + 1)] : 0;
        const rn = seededRand(gx * 5, gy * 9);

        if (isPrivateLobby) {
          m.fillStyle = ((gx + gy) % 4 === 0) ? '#182454' : (rn < 0.25 ? '#10183d' : '#141f49');
          m.fillRect(px, py, 4, 4);
          if (!up) { m.fillStyle = '#22d3ee'; m.fillRect(px, py, 4, 1); }
          if (!dn) { m.fillStyle = '#a855f7'; m.fillRect(px, py + 3, 4, 1); }
          if (!lt) { m.fillStyle = '#22d3ee'; m.fillRect(px, py, 1, 4); }
          if (!rt) { m.fillStyle = '#a855f7'; m.fillRect(px + 3, py, 1, 4); }
        } else {
          // Avenues pavées élégantes en pierre nocturne & terre damée
          const brickAlt = ((Math.floor(gx / 2) + Math.floor(gy / 2)) % 2 === 0);
          m.fillStyle = brickAlt
            ? (rn < 0.3 ? '#3b486b' : '#435378')
            : (rn > 0.7 ? '#4c5d87' : '#3e4d70');
          m.fillRect(px, py, 4, 4);
          if (gx % 3 === 0 || gy % 2 === 0) {
            m.fillStyle = 'rgba(15, 22, 42, 0.32)';
            m.fillRect(px, py + 3, 4, 1);
          }
          if (!up) {
            m.fillStyle = '#0c1c1a'; m.fillRect(px, py - 1, 4, 2);
            m.fillStyle = '#6276a6'; m.fillRect(px, py + 1, 4, 1);
          }
          if (!dn) {
            m.fillStyle = '#242e4a'; m.fillRect(px, py + 3, 4, 1);
            m.fillStyle = '#0c1c1a'; m.fillRect(px, py + 4, 4, 1);
          }
          if (!lt) {
            m.fillStyle = '#6276a6'; m.fillRect(px, py, 1, 4);
          }
          if (!rt) {
            m.fillStyle = '#242e4a'; m.fillRect(px + 3, py, 1, 4);
          }
        }
      }
    }

    // --- C. CHEMIN CASSÉ & ZONE SECRÈTE (BASE VILLAGE UNIQUEMENT) ---
    if (!isPrivateLobby) {
      drawSecretCultZoneStatic(m);
    }

    // --- D. TOUFFES D'HERBE & FLEURS (BASE VILLAGE UNIQUEMENT) ---
    function isInsideBuildingOrPlaza(x, y) {
      if (x >= PLAZA_CENTRAL.x - 8 && x <= PLAZA_CENTRAL.x + PLAZA_CENTRAL.w + 8 &&
          y >= PLAZA_CENTRAL.y - 8 && y <= PLAZA_CENTRAL.y + PLAZA_CENTRAL.h + 8) return true;
      if (x >= PLAZA_XMAS.x - 8 && x <= PLAZA_XMAS.x + PLAZA_XMAS.w + 8 &&
          y >= PLAZA_XMAS.y - 8 && y <= PLAZA_XMAS.y + PLAZA_XMAS.h + 8) return true;
      if (x >= CASTLE_COURTYARD.x - 6 && x <= CASTLE_COURTYARD.x + CASTLE_COURTYARD.w + 6 &&
          y >= CASTLE_COURTYARD.y - 6 && y <= CASTLE_COURTYARD.y + CASTLE_COURTYARD.h + 6) return true;
      if (x >= TAVERN_TERRACE.x - 6 && x <= TAVERN_TERRACE.x + TAVERN_TERRACE.w + 6 &&
          y >= TAVERN_TERRACE.y - 6 && y <= TAVERN_TERRACE.y + TAVERN_TERRACE.h + 6) return true;
      if (x < 310 && y < 310) return true; // Zone secrète Nord-Ouest
      if (Math.hypot((x - CAMP_CENTER.x) / 145, (y - CAMP_CENTER.y) / 155) < 0.96) return true;
      for (let i = 0; i < BUILDINGS.length; i++) {
        const b = BUILDINGS[i];
        if (x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y + b.baseOffsetY - 6 && y <= b.y + b.h + 8) return true;
      }
      return false;
    }

    if (!isPrivateLobby) {
      for (let ty = 18; ty < WORLD_H - 18; ty += 14) {
        for (let tx = 18; tx < WORLD_W - 18; tx += 14) {
          const r = seededRand(tx * 3, ty * 7);
          const px = tx + Math.floor(seededRand(tx + 5, ty) * 6);
          const py = ty + Math.floor(seededRand(tx, ty + 13) * 6);
          const gx = Math.floor(px / 4);
          const gy = Math.floor(py / 4);
          if (roadMask[gy * GW + gx] || roadMask[gy * GW + Math.min(GW - 1, gx + 1)]) continue;
          if (isNearRiver(px, py, 18)) continue;
          if (isInsideBuildingOrPlaza(px, py)) continue;
          if (r < 0.22) {
            m.fillStyle = '#0a1c19';
            m.fillRect(px, py + 2, 5, 1);
            m.fillStyle = '#245245';
            m.fillRect(px, py + 1, 1, 2);
            m.fillRect(px + 2, py, 1, 3);
            m.fillRect(px + 4, py + 1, 1, 2);
          } else if (r > 0.925) {
            drawVariedFlower(m, px, py, Math.floor(seededRand(px + 19, py + 37) * 5));
          }
        }
      }
    }

    // --- E. PAVAGE DES PLACES (PLACE CENTRALE, COUR DU CHÂTEAU, ESPLANADE SAPIN) ---
    drawCobblePlaza(m, PLAZA_CENTRAL.x, PLAZA_CENTRAL.y, PLAZA_CENTRAL.w, PLAZA_CENTRAL.h, true);
    drawCobblePlaza(m, CASTLE_COURTYARD.x, CASTLE_COURTYARD.y, CASTLE_COURTYARD.w, CASTLE_COURTYARD.h, false);
    drawCobblePlaza(m, PLAZA_XMAS.x, PLAZA_XMAS.y, PLAZA_XMAS.w, PLAZA_XMAS.h, false);

    // Tapis d'apparat sur la cour du Château (Base Village)
    if (!isPrivateLobby) {
      m.fillStyle = '#5c1428';
      m.fillRect(942, 234, 36, 82);
      m.fillStyle = '#9f1239';
      m.fillRect(945, 234, 30, 80);
      m.fillStyle = '#facc15';
      m.fillRect(945, 234, 2, 80);
      m.fillRect(973, 234, 2, 80);
    }

    // Mosaïque centrée autour de la Fontaine Centrale
    if (isPrivateLobby) {
      m.fillStyle = '#0d153b';
      m.fillRect(FOUNTAIN.x - 46, FOUNTAIN.y - 34, 92, 68);
      m.fillStyle = '#22d3ee';
      m.fillRect(FOUNTAIN.x - 44, FOUNTAIN.y - 32, 88, 2);
      m.fillRect(FOUNTAIN.x - 44, FOUNTAIN.y + 30, 88, 2);
      m.fillStyle = '#ff2a85';
      m.fillRect(FOUNTAIN.x - 44, FOUNTAIN.y - 32, 2, 64);
      m.fillRect(FOUNTAIN.x + 42, FOUNTAIN.y - 32, 2, 64);
    } else {
      m.fillStyle = '#232f52';
      m.fillRect(FOUNTAIN.x - 42, FOUNTAIN.y - 30, 84, 60);
      m.fillStyle = '#4e6391';
      m.fillRect(FOUNTAIN.x - 40, FOUNTAIN.y - 28, 80, 56);
      m.fillStyle = '#38486e';
      m.fillRect(FOUNTAIN.x - 36, FOUNTAIN.y - 24, 72, 48);
    }

    // Parvis propre devant chaque bâtiment
    BUILDINGS.forEach((b) => {
      if (!b.parvis) return;
      const pv = b.parvis;
      m.fillStyle = isPrivateLobby ? '#131d47' : '#1b243d';
      m.fillRect(pv.x - 1, pv.y - 1, pv.w + 2, pv.h + 2);
      m.fillStyle = isPrivateLobby ? '#1c2b66' : '#4a5c87';
      m.fillRect(pv.x, pv.y, pv.w, pv.h);
      m.fillStyle = isPrivateLobby ? '#22d3ee' : '#6b81b5';
      m.fillRect(pv.x + 2, pv.y + 2, pv.w - 4, 2);
    });

    // Sol du campement (terre battue organique)
    for (let cy = 824; cy < 1196; cy += 4) {
      for (let cx = 1632; cx < 1926; cx += 4) {
        const d = Math.hypot((cx - CAMP_CENTER.x) / 148, (cy - 1006) / 172);
        const n = (seededRand(cx, cy) - 0.5) * 0.18;
        if (d + n < 0.92) {
          if (isPrivateLobby) {
            m.fillStyle = d + n < 0.72 ? '#161b40' : '#101533';
          } else {
            m.fillStyle = d + n < 0.72 ? '#594534' : '#403429';
          }
          m.fillRect(cx, cy, 4, 4);
        }
      }
    }

    // --- F. RIVIÈRE (ORGANIQUE EN VILLAGE / PLASMA NÉON EN MODE ONLINE) + 2 PONTS ---
    drawOrganicRiverStatic(m);
    BRIDGES.forEach((br) => drawBridgeStatic(m, br));

    // --- G. ÉLÉMENTS AU SOL UNIQUEMENT (LES VOLUMES SONT Y-SORTÉS EN 2.5D DANS drawList) ---
    drawTavernTerraceStatic(m);
    drawPartyStageStatic(m);
    drawCampDetailsStatic(m);

    if (!isPrivateLobby) {
      drawPodiumBaseStatic(m);
    }

    // Voile atmosphérique global
    m.fillStyle = isPrivateLobby ? 'rgba(10, 8, 36, 0.14)' : 'rgba(8, 16, 44, 0.12)';
    m.fillRect(0, 0, WORLD_W, WORLD_H);

    staticOffscreen = createCacheCanvas(CACHE_W, CACHE_H);
    const sctx = staticOffscreen.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(logicCanvas, 0, 0, CACHE_W, CACHE_H);

    // Pré-rendu statique de la Mini-Map (180x119) pour 0 coût CPU par frame
    minimapOffscreen = createCacheCanvas(180, 119);
    const mm = minimapOffscreen.getContext('2d');
    mm.imageSmoothingEnabled = false;
    mm.drawImage(logicCanvas, 0, 0, 180, 119);
    // Marqueurs bâtiments & maisons décoratives lisibles sur la mini-map
    const sxMm = 180 / WORLD_W;
    const syMm = 119 / WORLD_H;
    DECOR_HOUSES.forEach((dh) => {
      mm.fillStyle = '#94a3b8';
      mm.fillRect(Math.round(dh.x * sxMm), Math.round(dh.y * syMm), Math.max(3, Math.round(dh.w * sxMm)), Math.max(2, Math.round(dh.h * syMm)));
    });
    mm.fillStyle = '#f472b6';
    mm.fillRect(Math.round(BAR_BUILDING.x * sxMm), Math.round(BAR_BUILDING.y * syMm), Math.max(4, Math.round(BAR_BUILDING.w * sxMm)), Math.max(3, Math.round(BAR_BUILDING.h * syMm)));
    BUILDINGS.forEach((b) => {
      mm.fillStyle = isPrivateLobby ? '#38bdf8' : '#facc15';
      mm.fillRect(Math.round(b.x * sxMm), Math.round(b.y * syMm), Math.max(4, Math.round(b.w * sxMm)), Math.max(3, Math.round(b.h * syMm)));
    });
    // Brume sombre mystérieuse sur le coin secte
    if (!isPrivateLobby) {
      mm.fillStyle = 'rgba(5, 3, 14, 0.78)';
      mm.fillRect(0, 0, Math.round(310 * sxMm), Math.round(290 * syMm));
    }

    treeSpriteCache.clear();
    buildBuildingCaches();
  }

  function drawPartyStageStatic(m) {
    const s = PARTY_STAGE;
    m.fillStyle = 'rgba(4, 7, 18, 0.6)';
    m.fillRect(s.x - 2, s.y + s.h - 2, s.w + 4, 8);
    // Estrade bois sombre & néon
    m.fillStyle = '#090d1e';
    m.fillRect(s.x - 2, s.y - 2, s.w + 4, s.h + 4);
    m.fillStyle = isPrivateLobby ? '#182254' : '#4a2e1d';
    m.fillRect(s.x, s.y, s.w, s.h - 8);
    for (let py = s.y + 4; py < s.y + s.h - 8; py += 6) {
      m.fillStyle = isPrivateLobby ? '#1f2e6e' : '#5e3c26';
      m.fillRect(s.x + 2, py, s.w - 4, 2);
    }
    // Façade avant de la scène avec bandeau lumineux
    m.fillStyle = isPrivateLobby ? '#0e1538' : '#2a180f';
    m.fillRect(s.x, s.y + s.h - 8, s.w, 8);
    const bulbCols = ['#ff2a85', '#facc15', '#22d3ee', '#4ade80', '#a855f7'];
    for (let bx = s.x + 6; bx < s.x + s.w - 6; bx += 12) {
      m.fillStyle = bulbCols[(bx / 12 | 0) % bulbCols.length];
      m.fillRect(bx, s.y + s.h - 5, 4, 3);
    }
    // 2 Enceintes sono gauche/droite
    [s.x + 4, s.x + s.w - 16].forEach((ex) => {
      m.fillStyle = '#090d1c';
      m.fillRect(ex, s.y + 4, 12, 18);
      m.fillStyle = '#1e293b';
      m.fillRect(ex + 1, s.y + 5, 10, 16);
      m.fillStyle = '#0f172a';
      m.fillRect(ex + 3, s.y + 7, 6, 5);
      m.fillRect(ex + 3, s.y + 14, 6, 5);
      m.fillStyle = '#22d3ee';
      m.fillRect(ex + 5, s.y + 9, 2, 1);
      m.fillRect(ex + 5, s.y + 16, 2, 1);
    });
    // Rampe de projecteurs au fond
    m.fillStyle = '#1e293b';
    m.fillRect(s.x + 18, s.y, s.w - 36, 3);
    [s.x + 30, s.x + 62, s.x + 94].forEach((lx, idx) => {
      m.fillStyle = ['#ff2a85', '#22d3ee', '#facc15'][idx];
      m.fillRect(lx, s.y + 1, 5, 3);
    });
  }

  function drawPicnicTableStatic(m, pt) {
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(pt.x + 2, pt.y + pt.h - 1, pt.w - 4, 5);
    // Bancs intégrés haut & bas
    m.fillStyle = '#3b2213';
    m.fillRect(pt.x + 2, pt.y - 2, pt.w - 4, 4);
    m.fillRect(pt.x + 2, pt.y + pt.h - 3, pt.w - 4, 4);
    // Plateau bois
    m.fillStyle = '#1c1008';
    m.fillRect(pt.x, pt.y + 3, pt.w, pt.h - 7);
    m.fillStyle = '#855330';
    m.fillRect(pt.x + 2, pt.y + 5, pt.w - 4, pt.h - 11);
    // Nappe à carreaux rouge/crème au centre
    for (let cx = pt.x + 10; cx < pt.x + pt.w - 10; cx += 4) {
      for (let cy = pt.y + 5; cy < pt.y + pt.h - 6; cy += 4) {
        m.fillStyle = (((cx + cy) / 4 | 0) % 2 === 0) ? '#ef4444' : '#fef9c3';
        m.fillRect(cx, cy, 4, 4);
      }
    }
    // Assiettes, burgers & boissons pixel art
    m.fillStyle = '#ffffff';
    m.fillRect(pt.x + 12, pt.y + 8, 5, 5);
    m.fillRect(pt.x + 28, pt.y + 8, 5, 5);
    m.fillStyle = '#f59e0b';
    m.fillRect(pt.x + 13, pt.y + 9, 3, 3);
    m.fillStyle = '#4ade80';
    m.fillRect(pt.x + 29, pt.y + 9, 3, 3);
    m.fillStyle = '#38bdf8';
    m.fillRect(pt.x + 21, pt.y + 7, 3, 5);
  }

  function drawBarBuildingStatic(m, bar) {
    const x = bar.x, y = bar.y, w = bar.w, h = bar.h;
    m.fillStyle = 'rgba(4, 7, 18, 0.58)';
    m.fillRect(x + 2, y + h - 4, w + 4, 10);
    // Corps façade brique sombre Night City
    m.fillStyle = '#090c1c';
    m.fillRect(x - 2, y + 18, w + 4, h - 18);
    m.fillStyle = '#25183b';
    m.fillRect(x, y + 20, w, h - 22);
    m.fillStyle = '#332052';
    m.fillRect(x + 2, y + 22, w - 4, 8);
    // Toit plat néon avec corniche magenta/cyan
    m.fillStyle = '#090c1c';
    m.fillRect(x - 4, y + 6, w + 8, 16);
    m.fillStyle = '#181436';
    m.fillRect(x - 2, y + 8, w + 4, 12);
    m.fillStyle = '#ff2a85';
    m.fillRect(x - 2, y + 18, w + 4, 2);
    m.fillStyle = '#22d3ee';
    m.fillRect(x - 2, y + 8, w + 4, 2);
    // Grande enseigne lumineuse "BAR" sur le toit
    m.fillStyle = '#070a18';
    m.fillRect(x + 34, y - 6, 64, 18);
    m.strokeStyle = '#ff2a85';
    m.lineWidth = 2;
    m.strokeRect(x + 35, y - 5, 62, 16);
    m.fillStyle = '#fde047';
    m.font = 'bold 9px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText('NEON BAR', x + w / 2, y + 6);
    // Auvent rayé rouge & noir + comptoir extérieur
    for (let ax = x + 6; ax < x + w - 6; ax += 8) {
      m.fillStyle = (((ax - x) / 8 | 0) % 2 === 0) ? '#be123c' : '#1e1b4b';
      m.fillRect(ax, y + 36, 8, 10);
    }
    // Vitrines chaudes illuminées + porte vitrée
    m.fillStyle = '#090d1c';
    m.fillRect(x + 12, y + 50, 34, 22);
    m.fillRect(x + 86, y + 50, 34, 22);
    m.fillStyle = '#f59e0b';
    m.fillRect(x + 14, y + 52, 30, 18);
    m.fillRect(x + 88, y + 52, 30, 18);
    m.fillStyle = '#fef08a';
    m.fillRect(x + 16, y + 54, 12, 8);
    m.fillRect(x + 90, y + 54, 12, 8);
    // Porte centrale
    m.fillStyle = '#090d1c';
    m.fillRect(x + 54, y + 52, 24, 38);
    m.fillStyle = '#4c1d95';
    m.fillRect(x + 56, y + 54, 20, 34);
    m.fillStyle = '#22d3ee';
    m.fillRect(x + 60, y + 58, 12, 14);
    // Tabourets & tonneaux devant le bar
    [x + 18, x + 34, x + 94, x + 110].forEach((sx) => {
      m.fillStyle = '#090c1c'; m.fillRect(sx - 3, y + h - 4, 8, 6);
      m.fillStyle = '#ef4444'; m.fillRect(sx - 2, y + h - 4, 6, 4);
    });
  }

  function drawDecorHouseStatic(m, dh) {
    const x = dh.x, y = dh.y, w = dh.w, h = dh.h;
    m.fillStyle = 'rgba(4, 7, 18, 0.52)';
    m.fillRect(x + 2, y + h - 3, w + 3, 8);
    // Murs
    m.fillStyle = '#090c1c';
    m.fillRect(x, y + 26, w, h - 26);
    m.fillStyle = dh.wall;
    m.fillRect(x + 2, y + 28, w - 4, h - 30);
    // Toit en pente pixel art
    for (let row = 0; row < 28; row += 2) {
      const inset = Math.max(0, Math.round((1 - row / 28) * 16));
      m.fillStyle = '#090c1c';
      m.fillRect(x - 4 + inset, y + row, w + 8 - inset * 2, 3);
      m.fillStyle = row % 6 === 0 ? dh.roofHi : dh.roof;
      m.fillRect(x - 2 + inset, y + row + 1, w + 4 - inset * 2, 2);
    }
    // Cheminée
    m.fillStyle = '#090c1c';
    m.fillRect(x + w - 22, y - 4, 10, 14);
    m.fillStyle = '#475569';
    m.fillRect(x + w - 20, y - 2, 6, 12);
    // Fenêtres allumées + porte bois
    m.fillStyle = '#090c1c';
    m.fillRect(x + 12, y + 40, 18, 16);
    m.fillRect(x + w - 30, y + 40, 18, 16);
    m.fillStyle = dh.win;
    m.fillRect(x + 14, y + 42, 14, 12);
    m.fillRect(x + w - 28, y + 42, 14, 12);
    m.fillStyle = '#1e293b';
    m.fillRect(x + 20, y + 42, 2, 12);
    m.fillRect(x + 14, y + 47, 14, 2);
    m.fillRect(x + w - 22, y + 42, 2, 12);
    m.fillRect(x + w - 28, y + 47, 14, 2);
    // Porte décorative
    m.fillStyle = '#090c1c';
    m.fillRect(x + Math.floor(w / 2) - 9, y + 46, 18, h - 46);
    m.fillStyle = '#5c3822';
    m.fillRect(x + Math.floor(w / 2) - 7, y + 48, 14, h - 50);
    m.fillStyle = '#facc15';
    m.fillRect(x + Math.floor(w / 2) + 3, y + 60, 2, 2);
  }

  function drawFenceStatic(m, fc) {
    const horiz = Math.abs(fc.x2 - fc.x1) >= Math.abs(fc.y2 - fc.y1);
    const postCol = isPrivateLobby ? '#22d3ee' : '#8a5936';
    const railCol = isPrivateLobby ? '#1e3a8a' : '#633d24';
    if (horiz) {
      const x0 = Math.min(fc.x1, fc.x2), x1 = Math.max(fc.x1, fc.x2), y = fc.y1;
      m.fillStyle = '#090c1c';
      m.fillRect(x0, y - 5, x1 - x0, 8);
      m.fillStyle = railCol;
      m.fillRect(x0, y - 4, x1 - x0, 2);
      m.fillRect(x0, y - 1, x1 - x0, 2);
      for (let px = x0; px <= x1; px += 12) {
        m.fillStyle = '#090c1c'; m.fillRect(px - 2, y - 8, 5, 11);
        m.fillStyle = postCol; m.fillRect(px - 1, y - 7, 3, 9);
      }
    } else {
      const y0 = Math.min(fc.y1, fc.y2), y1 = Math.max(fc.y1, fc.y2), x = fc.x1;
      m.fillStyle = '#090c1c';
      m.fillRect(x - 2, y0, 5, y1 - y0);
      m.fillStyle = railCol;
      m.fillRect(x - 1, y0, 3, y1 - y0);
      for (let py = y0; py <= y1; py += 12) {
        m.fillStyle = '#090c1c'; m.fillRect(x - 3, py - 3, 7, 6);
        m.fillStyle = postCol; m.fillRect(x - 2, py - 2, 5, 4);
      }
    }
  }

  function drawSignpostStatic(m, sg) {
    const x = sg.x, y = sg.y;
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(x - 5, y + 1, 10, 4);
    m.fillStyle = '#1c1008';
    m.fillRect(x - 2, y - 24, 5, 26);
    m.fillStyle = isPrivateLobby ? '#38bdf8' : '#7c4d2c';
    m.fillRect(x - 1, y - 23, 3, 24);
    sg.lines.forEach((txt, idx) => {
      const sy = y - 26 + idx * 10;
      const bw = Math.max(36, txt.length * 4 + 10);
      const bx = Math.round(x - bw / 2);
      m.fillStyle = '#070a18';
      m.fillRect(bx - 1, sy - 1, bw + 2, 9);
      m.fillStyle = isPrivateLobby ? '#131d47' : '#3d2515';
      m.fillRect(bx, sy, bw, 7);
      m.fillStyle = isPrivateLobby ? '#67e8f9' : '#fef08a';
      m.font = 'bold 5px Silkscreen, monospace';
      m.textAlign = 'center';
      m.fillText(txt, x, sy + 5);
    });
  }

  function buildBuildingCaches() {
    buildingSprites.clear();
    const PAD_L = 22;
    const PAD_R = 26;
    const PAD_T = 34;
    const PAD_B = 14;

    BUILDINGS.forEach((b) => {
      const cw = b.w + PAD_L + PAD_R;
      const ch = b.h + PAD_T + PAD_B;
      const normal = createCacheCanvas(cw, ch);
      const nc = normal.getContext('2d');
      nc.imageSmoothingEnabled = false;

      drawUniqueBuilding(nc, b, PAD_L, PAD_T);

      nc.globalCompositeOperation = 'source-atop';
      if (isPrivateLobby) {
        // Teinte cyber-crépusculaire sombre & verrouillée en Arène Online
        nc.fillStyle = 'rgba(16, 12, 54, 0.42)';
        nc.fillRect(0, 0, cw, ch);
      } else {
        nc.fillStyle = 'rgba(8, 16, 44, 0.10)';
        nc.fillRect(0, 0, cw, ch);
      }
      nc.globalCompositeOperation = 'source-over';

      const dim = createCacheCanvas(cw, ch);
      const dc = dim.getContext('2d');
      dc.imageSmoothingEnabled = false;
      dc.drawImage(normal, 0, 0);
      try {
        const imgData = dc.getImageData(0, 0, cw, ch);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
          d[i] = Math.round(d[i] * 0.45 + lum * 0.55);
          d[i + 1] = Math.round(d[i + 1] * 0.45 + lum * 0.55);
          d[i + 2] = Math.round(d[i + 2] * 0.52 + lum * 0.48);
        }
        dc.putImageData(imgData, 0, 0);
      } catch (_) {}

      buildingSprites.set(b.id, { normal, dim, ox: PAD_L, oy: PAD_T, w: cw, h: ch });
    });
  }

  function drawCobblePlaza(m, plX, plY, plW, plH, withCorners) {
    if (isPrivateLobby) {
      m.fillStyle = '#070b22';
      m.fillRect(plX - 3, plY - 3, plW + 6, plH + 6);
      m.fillStyle = '#22d3ee';
      m.fillRect(plX - 1, plY - 1, plW + 2, plH + 2);
      for (let py = plY; py < plY + plH; py += 16) {
        for (let px = plX; px < plX + plW; px += 16) {
          const rw = Math.min(16, plX + plW - px);
          const rh = Math.min(16, plY + plH - py);
          const alt = ((px / 16 + py / 16) % 2 === 0);
          m.fillStyle = alt ? '#131b45' : '#0f1638';
          m.fillRect(px, py, rw, rh);
          m.fillStyle = 'rgba(34, 211, 238, 0.12)';
          m.fillRect(px, py, rw, 1);
          m.fillRect(px, py, 1, rh);
        }
      }
      if (withCorners) {
        [
          [plX + 4, plY + 4], [plX + plW - 14, plY + 4],
          [plX + 4, plY + plH - 14], [plX + plW - 14, plY + plH - 14]
        ].forEach(([cx, cy]) => {
          m.fillStyle = '#1b0f3b';
          m.fillRect(cx, cy, 10, 10);
          m.fillStyle = '#ff2a85';
          m.fillRect(cx + 2, cy + 2, 6, 6);
          m.fillStyle = '#67e8f9';
          m.fillRect(cx + 4, cy + 4, 2, 2);
        });
      }
      return;
    }

    m.fillStyle = '#141b30';
    m.fillRect(plX - 3, plY - 3, plW + 6, plH + 6);
    m.fillStyle = '#334063';
    m.fillRect(plX - 1, plY - 1, plW + 2, plH + 2);
    for (let py = plY; py < plY + plH; py += 10) {
      const rowOff = ((py - plY) / 10) % 2 === 0 ? 0 : 6;
      for (let px = plX - rowOff; px < plX + plW; px += 12) {
        const rx = Math.max(plX, px);
        const rw = Math.min(plX + plW, px + 11) - rx;
        if (rw <= 1) continue;
        const tone = seededRand(px, py);
        m.fillStyle = '#1c243d';
        m.fillRect(rx, py, rw + 1, 10);
        m.fillStyle = tone < 0.33 ? '#384669' : (tone > 0.66 ? '#465780' : '#3e4e73');
        m.fillRect(rx, py, rw, 9);
        m.fillStyle = '#5a6e9c';
        m.fillRect(rx + 1, py + 1, Math.max(1, rw - 2), 1);
        m.fillStyle = '#283252';
        m.fillRect(rx, py + 8, rw, 1);
      }
    }
    if (withCorners) {
      [
        [plX + 4, plY + 4], [plX + plW - 12, plY + 4],
        [plX + 4, plY + plH - 12], [plX + plW - 12, plY + plH - 12]
      ].forEach(([cx, cy]) => {
        m.fillStyle = '#202e54';
        m.fillRect(cx, cy, 8, 8);
        m.fillStyle = '#facc15';
        m.fillRect(cx + 2, cy + 2, 4, 4);
      });
    }
  }

  function drawOrganicRiverStatic(m) {
    for (let y = 0; y < WORLD_H; y += 2) {
      const cx = riverCenterX(y);
      const hw = riverHalfW(y);
      const wobbleL = Math.round((seededRand(y, 17) - 0.5) * 4 + Math.sin(y * 0.08) * 2);
      const wobbleR = Math.round((seededRand(y, 31) - 0.5) * 4 + Math.cos(y * 0.07) * 2);
      const xL = Math.round(cx - hw + wobbleL);
      const xR = Math.round(cx + hw + wobbleR);
      const w = Math.max(24, xR - xL);

      if (isPrivateLobby) {
        // Rivière Plasma Néon Cyan / Violet (Arène Online)
        m.fillStyle = '#070a21';
        m.fillRect(xL - 6, y, w + 12, 2);
        m.fillStyle = '#2e1065';
        m.fillRect(xL - 3, y, w + 6, 2);
        m.fillStyle = '#0c1f4a';
        m.fillRect(xL, y, w, 2);
        m.fillStyle = '#0e7490';
        m.fillRect(xL + 4, y, Math.max(8, w - 8), 2);
        m.fillStyle = '#22d3ee';
        m.fillRect(xL + 12, y, Math.max(6, w - 24), 2);
        if (y % 4 === 0) {
          m.fillStyle = '#a855f7';
          m.fillRect(xL + 2, y, 3, 2);
          m.fillRect(xR - 5, y, 3, 2);
        }
        if (y % 8 === 0) {
          m.fillStyle = '#e0f2fe';
          m.fillRect(Math.round(cx - 2 + Math.sin(y * 0.06) * 8), y, 4, 2);
        }
      } else {
        m.fillStyle = '#091817';
        m.fillRect(xL - 6, y, w + 12, 2);
        m.fillStyle = '#3b2e22';
        m.fillRect(xL - 4, y, w + 8, 2);
        m.fillStyle = '#574434';
        m.fillRect(xL - 2, y, w + 4, 2);

        m.fillStyle = '#0b2242';
        m.fillRect(xL, y, w, 2);
        m.fillStyle = '#113766';
        m.fillRect(xL + 4, y, Math.max(8, w - 8), 2);
        m.fillStyle = '#194e8f';
        m.fillRect(xL + 10, y, Math.max(4, w - 20), 2);
        if (y % 4 === 0) {
          m.fillStyle = '#3b7ec2';
          m.fillRect(xL + 2, y, 2, 2);
          m.fillRect(xR - 4, y, 2, 2);
        }
        if (y % 6 === 0) {
          m.fillStyle = '#255447';
          m.fillRect(xL - 6, y, 3, 2);
          m.fillRect(xR + 3, y, 3, 2);
        }
      }
    }

    if (!isPrivateLobby) {
      for (let y = 52; y < WORLD_H - 42; y += 72) {
        if (isOnBridge(riverCenterX(y), y)) continue;
        const cx = riverCenterX(y);
        const hw = riverHalfW(y);
        const side = (Math.floor(y / 72)) % 2 === 0 ? -1 : 1;
        const nx = Math.round(cx + side * (hw - 13));
        lilyPadCoords.push({ x: nx + 3, y: y + 2 });

        m.fillStyle = '#0d362d';
        m.fillRect(nx - 1, y, 9, 6);
        m.fillStyle = '#1f6e55';
        m.fillRect(nx, y, 7, 5);
        m.fillStyle = '#34a37a';
        m.fillRect(nx + 1, y + 1, 3, 2);
        m.fillStyle = side > 0 ? '#f9a8d4' : '#fde047';
        m.fillRect(nx + 4, y + 1, 2, 2);

        const rx = Math.round(cx - side * (hw + 4));
        m.fillStyle = '#174736';
        m.fillRect(rx, y - 6, 1, 8);
        m.fillRect(rx + 3, y - 8, 1, 10);
        m.fillRect(rx + 5, y - 5, 1, 7);
        m.fillStyle = '#6b4226';
        m.fillRect(rx + 2, y - 8, 3, 3);
      }
    }
  }

  function drawBridgeStatic(m, br) {
    const midY = (br.y1 + br.y2) / 2;
    const cx = Math.round(riverCenterX(midY));
    const hw = Math.round(riverHalfW(midY) + 22);
    const x = cx - hw;
    const w = hw * 2;
    const y = br.y1;
    const h = br.y2 - br.y1;

    if (isPrivateLobby) {
      // Pont Cyber-Néon en Mode Online
      m.fillStyle = 'rgba(4, 6, 22, 0.65)';
      m.fillRect(x + 4, y + h, w - 8, 7);
      m.fillStyle = '#080e29';
      m.fillRect(x, y, w, h);
      for (let bx = x + 2; bx < x + w - 2; bx += 8) {
        m.fillStyle = ((bx - x) / 8) % 2 === 0 ? '#182454' : '#131d47';
        m.fillRect(bx, y + 5, 7, h - 10);
        m.fillStyle = 'rgba(34, 211, 238, 0.25)';
        m.fillRect(bx + 2, y + Math.floor(h / 2) - 1, 3, 2);
      }
      m.fillStyle = '#22d3ee';
      m.fillRect(x + 2, y + 1, w - 4, 3);
      m.fillRect(x + 2, y + h - 4, w - 4, 3);
      for (let px = x + 6; px <= x + w - 10; px += 24) {
        [y - 2, y + h - 6].forEach((py) => {
          m.fillStyle = '#090d24';
          m.fillRect(px - 1, py - 1, 8, 8);
          m.fillStyle = '#ff2a85';
          m.fillRect(px + 1, py + 1, 4, 4);
        });
      }
      return;
    }

    m.fillStyle = 'rgba(4, 10, 24, 0.55)';
    m.fillRect(x + 4, y + h, w - 8, 7);
    m.fillStyle = '#1c110a';
    m.fillRect(x, y, w, h);

    for (let bx = x + 2; bx < x + w - 2; bx += 6) {
      const alt = ((bx - x) / 6) % 2 === 0;
      m.fillStyle = alt ? '#754b2c' : '#694226';
      m.fillRect(bx, y + 4, 5, h - 8);
      m.fillStyle = '#9c6a43';
      m.fillRect(bx, y + 5, 5, 2);
      m.fillStyle = '#472c18';
      m.fillRect(bx, y + h - 7, 5, 3);
      m.fillStyle = '#291a10';
      m.fillRect(bx + 2, y + 8, 1, 1);
      m.fillRect(bx + 2, y + h - 10, 1, 1);
    }

    m.fillStyle = '#3d2414';
    m.fillRect(x + 2, y + 1, w - 4, 4);
    m.fillRect(x + 2, y + h - 5, w - 4, 4);
    m.fillStyle = '#b57e52';
    m.fillRect(x + 2, y + 1, w - 4, 2);
    m.fillRect(x + 2, y + h - 5, w - 4, 2);

    for (let px = x + 4; px <= x + w - 8; px += 24) {
      [y - 2, y + h - 6].forEach((py) => {
        m.fillStyle = '#1c110a';
        m.fillRect(px - 1, py - 1, 8, 8);
        m.fillStyle = '#8a5936';
        m.fillRect(px, py, 6, 6);
        m.fillStyle = '#cca074';
        m.fillRect(px + 1, py, 4, 2);
      });
    }
  }

  function drawTavernTerraceStatic(m) {
    const t = TAVERN_TERRACE;
    m.fillStyle = 'rgba(4, 8, 18, 0.5)';
    m.fillRect(t.x - 2, t.y + t.h - 2, t.w + 4, 8);
    m.fillStyle = '#1f120a';
    m.fillRect(t.x - 2, t.y - 2, t.w + 4, t.h + 4);
    for (let py = t.y; py < t.y + t.h; py += 6) {
      m.fillStyle = ((py - t.y) / 6) % 2 === 0 ? '#5e3c23' : '#52341e';
      m.fillRect(t.x, py, t.w, 5);
      m.fillStyle = '#784e2f';
      m.fillRect(t.x, py, t.w, 1);
      m.fillStyle = '#331f12';
      m.fillRect(t.x, py + 5, t.w, 1);
    }
    m.fillStyle = 'rgba(251, 191, 36, 0.08)';
    m.fillRect(t.x + 2, t.y + 2, t.w - 4, t.h - 4);
    [[t.x, t.y], [t.x + t.w - 6, t.y], [t.x, t.y + t.h - 6], [t.x + t.w - 6, t.y + t.h - 6]].forEach(([px, py]) => {
      m.fillStyle = '#1f120a';
      m.fillRect(px, py, 6, 6);
      m.fillStyle = '#9e6b43';
      m.fillRect(px + 1, py + 1, 4, 4);
    });
  }

  function drawTavernTableStatic(m, tb) {
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(tb.x + 1, tb.y + tb.h - 1, tb.w - 2, 5);
    m.fillStyle = '#29170d';
    m.fillRect(tb.x + 3, tb.y + 12, 4, 8);
    m.fillRect(tb.x + tb.w - 7, tb.y + 12, 4, 8);
    m.fillStyle = '#1c1008';
    m.fillRect(tb.x, tb.y, tb.w, 14);
    m.fillStyle = '#855330';
    m.fillRect(tb.x + 2, tb.y + 2, tb.w - 4, 10);
    m.fillStyle = '#b0764a';
    m.fillRect(tb.x + 2, tb.y + 2, tb.w - 4, 3);
    m.fillStyle = '#5e381e';
    m.fillRect(tb.x + 2, tb.y + 10, tb.w - 4, 2);
    m.fillStyle = '#facc15';
    m.fillRect(tb.x + 6, tb.y + 4, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(tb.x + 6, tb.y + 3, 4, 2);
    m.fillStyle = '#f8fafc';
    m.fillRect(tb.x + 17, tb.y + 4, 2, 5);
    m.fillStyle = '#fb923c';
    m.fillRect(tb.x + 17, tb.y + 2, 2, 2);
    m.fillStyle = '#d97706';
    m.fillRect(tb.x + 25, tb.y + 4, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(tb.x + 25, tb.y + 3, 4, 2);
  }

  function drawBenchStatic(m, bn) {
    if (bn.isLog) {
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(bn.x + 1, bn.y + 8, bn.w, 4);
      m.fillStyle = '#1c1008';
      m.fillRect(bn.x, bn.y + 1, bn.w, 10);
      m.fillStyle = '#6b4024';
      m.fillRect(bn.x + 1, bn.y + 2, bn.w - 2, 8);
      m.fillStyle = '#9c663e';
      m.fillRect(bn.x + 2, bn.y + 2, bn.w - 6, 3);
      m.fillStyle = '#472814';
      m.fillRect(bn.x + 6, bn.y + 6, 8, 1);
      m.fillRect(bn.x + 16, bn.y + 4, 6, 1);
      m.fillStyle = '#c4966a';
      m.fillRect(bn.x + bn.w - 4, bn.y + 2, 3, 8);
      m.fillStyle = '#8f5e36';
      m.fillRect(bn.x + bn.w - 3, bn.y + 4, 1, 4);
      return;
    }
    m.fillStyle = 'rgba(0,0,0,0.46)';
    m.fillRect(bn.x + 1, bn.y + bn.h - 1, bn.w, 4);
    m.fillStyle = isPrivateLobby ? '#22d3ee' : '#0f172a';
    m.fillRect(bn.x + 2, bn.y + 8, 3, 7);
    m.fillRect(bn.x + bn.w - 5, bn.y + 8, 3, 7);
    m.fillStyle = '#1c1008';
    m.fillRect(bn.x, bn.y, bn.w, 7);
    m.fillStyle = isPrivateLobby ? '#1e2956' : '#7d4e2d';
    m.fillRect(bn.x + 1, bn.y + 1, bn.w - 2, 5);
    m.fillStyle = isPrivateLobby ? '#38bdf8' : '#ab7246';
    m.fillRect(bn.x + 1, bn.y + 1, bn.w - 2, 2);
    m.fillStyle = '#1c1008';
    m.fillRect(bn.x, bn.y + 7, bn.w, 6);
    m.fillStyle = isPrivateLobby ? '#24356b' : '#96613a';
    m.fillRect(bn.x + 1, bn.y + 8, bn.w - 2, 4);
    m.fillStyle = isPrivateLobby ? '#67e8f9' : '#c48d5e';
    m.fillRect(bn.x + 1, bn.y + 8, bn.w - 2, 1);
  }

  // ==================== CAMPEMENT REFAIT (TENTES, SAC DE COUCHAGE, FEU, CAISSES, LANTERNE) ====================
  function drawCampDetailsStatic(m) {
    // 1. Sac de couchage pixel art à côté de la tente 1
    const sb = SLEEPING_BAG;
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(sb.x + 1, sb.y + sb.h - 2, sb.w, 4);
    m.fillStyle = '#090d1c';
    m.fillRect(sb.x, sb.y, sb.w, sb.h);
    // Corps matelassé bleu-nuit / cyan
    m.fillStyle = '#1d4ed8';
    m.fillRect(sb.x + 2, sb.y + 2, sb.w - 4, sb.h - 4);
    m.fillStyle = '#38bdf8';
    m.fillRect(sb.x + 3, sb.y + 3, sb.w - 12, 4);
    // Coutures matelassées
    m.fillStyle = '#1e3a8a';
    for (let sx = sb.x + 8; sx < sb.x + sb.w - 10; sx += 5) {
      m.fillRect(sx, sb.y + 2, 1, sb.h - 4);
    }
    // Revers jaune & oreiller crème
    m.fillStyle = '#facc15';
    m.fillRect(sb.x + sb.w - 11, sb.y + 2, 3, sb.h - 4);
    m.fillStyle = '#f8fafc';
    m.fillRect(sb.x + sb.w - 8, sb.y + 3, 6, sb.h - 6);
    m.fillStyle = '#cbd5e1';
    m.fillRect(sb.x + sb.w - 4, sb.y + 5, 2, sb.h - 8);

    // 2. Foyer du feu de camp réaliste (cercle de pierres + lit de cendres + bûches croisées)
    const cx = CAMP_CENTER.x;
    const cy = CAMP_CENTER.y;
    m.fillStyle = 'rgba(0,0,0,0.5)';
    m.fillRect(cx - 16, cy + 4, 32, 10);
    m.fillStyle = '#1b1d2b';
    m.fillRect(cx - 13, cy - 7, 26, 16);
    m.fillStyle = '#361a14';
    m.fillRect(cx - 9, cy - 4, 18, 10);
    // Pierres nuancées formant un anneau complet
    const ring = [
      [-12, -3], [-8, -8], [-2, -9], [4, -9], [9, -6], [12, -1],
      [11, 5], [6, 8], [0, 9], [-6, 8], [-11, 4]
    ];
    ring.forEach(([ox, oy], idx) => {
      m.fillStyle = '#0f1424';
      m.fillRect(cx + ox - 2, cy + oy - 2, 6, 6);
      m.fillStyle = idx % 2 === 0 ? '#64748b' : '#475569';
      m.fillRect(cx + ox - 1, cy + oy - 1, 4, 4);
      m.fillStyle = '#94a3b8';
      m.fillRect(cx + ox - 1, cy + oy - 1, 2, 2);
    });
    // Bûches croisées détaillées
    m.fillStyle = '#29150b';
    m.fillRect(cx - 9, cy - 1, 18, 5);
    m.fillRect(cx - 6, cy - 4, 12, 9);
    m.fillStyle = '#6b3e22';
    m.fillRect(cx - 8, cy, 16, 3);
    m.fillRect(cx - 5, cy - 3, 10, 7);
    m.fillStyle = '#9c5e35';
    m.fillRect(cx - 7, cy, 6, 1);
    m.fillRect(cx + 2, cy - 2, 4, 2);
    // Lit de braises rougeoyantes
    m.fillStyle = '#dc2626';
    m.fillRect(cx - 5, cy - 1, 10, 4);
    m.fillStyle = '#f97316';
    m.fillRect(cx - 3, cy, 6, 2);

    // 3. Caisses de provisions & tonneau
    CAMP_CRATES.forEach((cr) => {
      if (cr.kind === 'barrel') {
        drawDecorPropStatic(m, { type: 'barrel', x: cr.x, y: cr.y });
        return;
      }
      m.fillStyle = 'rgba(0,0,0,0.46)';
      m.fillRect(cr.x + 1, cr.y + cr.h - 1, cr.w, 4);
      m.fillStyle = '#1c1008';
      m.fillRect(cr.x, cr.y, cr.w, cr.h);
      m.fillStyle = '#8c5832';
      m.fillRect(cr.x + 2, cr.y + 2, cr.w - 4, cr.h - 4);
      m.fillStyle = '#b57848';
      m.fillRect(cr.x + 2, cr.y + 2, cr.w - 4, 2);
      // Planches croisées
      m.fillStyle = '#5c361b';
      m.fillRect(cr.x + 2, cr.y + Math.floor(cr.h / 2), cr.w - 4, 2);
      m.fillRect(cr.x + Math.floor(cr.w / 2) - 1, cr.y + 2, 2, cr.h - 4);
      if (cr.kind === 'crate_apples') {
        m.fillStyle = '#ef4444'; m.fillRect(cr.x + 3, cr.y - 2, 4, 4);
        m.fillStyle = '#facc15'; m.fillRect(cr.x + 8, cr.y - 3, 4, 4);
        m.fillStyle = '#4ade80'; m.fillRect(cr.x + 12, cr.y - 1, 3, 3);
      }
    });

    // 4. Lanterne de camp sur poteau bois
    const lx = CAMP_LANTERN.x;
    const ly = CAMP_LANTERN.y;
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(lx - 3, ly + 1, 7, 3);
    m.fillStyle = '#1c1008';
    m.fillRect(lx - 2, ly - 19, 4, 21);
    m.fillStyle = '#784c2d';
    m.fillRect(lx - 1, ly - 18, 2, 19);
    // Potence & lanterne suspendue
    m.fillStyle = '#1c1008';
    m.fillRect(lx, ly - 19, 8, 2);
    m.fillRect(lx + 4, ly - 17, 6, 8);
    m.fillStyle = '#f59e0b';
    m.fillRect(lx + 5, ly - 15, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(lx + 6, ly - 14, 2, 3);
  }

  function drawTentStatic(m, t) {
    const x = t.x, y = t.y, w = t.w, h = t.h;
    const mid = x + Math.floor(w / 2);

    m.fillStyle = 'rgba(4, 8, 18, 0.54)';
    m.fillRect(x + 2, y + h - 5, w + 4, 9);
    // Cordes tendues & piquets bois
    m.fillStyle = '#cbd5e1';
    m.fillRect(x - 6, y + h - 8, 6, 1);
    m.fillRect(x + w, y + h - 8, 6, 1);
    m.fillRect(x - 4, y + h - 18, 5, 1);
    m.fillRect(x + w - 1, y + h - 18, 5, 1);
    m.fillStyle = '#5c3a21';
    m.fillRect(x - 7, y + h - 9, 2, 5);
    m.fillRect(x + w + 5, y + h - 9, 2, 5);

    // Toile triangulaire multi-teintes avec coutures pixel art
    const peakY = y + 4;
    const baseY = y + h - 2;
    const totalH = baseY - peakY;
    for (let row = 0; row <= totalH; row += 2) {
      const frac = row / totalH;
      const half = Math.max(4, Math.round(frac * (w / 2)));
      m.fillStyle = '#0a0e1f';
      m.fillRect(mid - half - 2, peakY + row, half * 2 + 4, 2);
      m.fillStyle = t.cMain;
      m.fillRect(mid - half, peakY + row, half, 2);
      m.fillStyle = t.cHi;
      m.fillRect(mid - half + 1, peakY + row, Math.max(2, Math.floor(half * 0.38)), 2);
      m.fillStyle = t.cDark;
      m.fillRect(mid, peakY + row, half, 2);
    }

    // Bandeau décoratif brodé + pans relevés
    m.fillStyle = t.trim;
    m.fillRect(mid - Math.floor(w * 0.38), y + h - 11, Math.floor(w * 0.76), 2);
    // Entrée illuminée par une lanterne intérieure chaude
    m.fillStyle = '#090d1c';
    m.fillRect(mid - 11, y + h - 24, 22, 22);
    m.fillStyle = '#ea580c';
    m.fillRect(mid - 8, y + h - 20, 16, 18);
    m.fillStyle = '#facc15';
    m.fillRect(mid - 5, y + h - 16, 10, 14);
    m.fillStyle = '#fef9c3';
    m.fillRect(mid - 3, y + h - 12, 6, 9);
    // Pans de toile ouverts
    m.fillStyle = t.cHi;
    m.fillRect(mid - 12, y + h - 22, 5, 20);
    m.fillStyle = t.cDark;
    m.fillRect(mid + 7, y + h - 22, 5, 20);
    // Mât + fanion au sommet
    m.fillStyle = '#cbd5e1';
    m.fillRect(mid, y - 6, 2, 10);
    m.fillStyle = t.trim;
    m.fillRect(mid + 2, y - 6, 9, 4);
    m.fillStyle = '#ffffff';
    m.fillRect(mid + 4, y - 5, 3, 2);
  }

  // ==================== ZONE SECRÈTE : CHEMIN FISSURÉ + AUTEL DE SECTE ====================
  function drawSecretCultZoneStatic(m) {
    // 1. Chemin cassé, fissuré et inquiétant depuis le nord-ouest de l'Arcade jusqu'à l'autel
    const trailPts = [
      [330, 316], [306, 298], [284, 282], [262, 260], [238, 240],
      [216, 218], [192, 198], [170, 180], [154, 166]
    ];
    trailPts.forEach(([tx, ty], i) => {
      // Dalles brisées irrégulières
      m.fillStyle = '#0a0714';
      m.fillRect(tx - 12, ty - 8, 24, 16);
      m.fillStyle = i % 2 === 0 ? '#2b2438' : '#231d30';
      m.fillRect(tx - 10, ty - 6, 11, 7);
      m.fillRect(tx + 2, ty - 5, 9, 6);
      m.fillRect(tx - 7, ty + 2, 14, 5);
      // Fissures sombres & mousse pourpre
      m.fillStyle = '#07040d';
      m.fillRect(tx - 2, ty - 6, 2, 12);
      m.fillRect(tx - 9, ty + 1, 18, 1);
      m.fillStyle = '#4c1d95';
      m.fillRect(tx - 11, ty - 7, 3, 2);
      m.fillRect(tx + 8, ty + 4, 3, 2);
    });

    // 2. Cercle rituel agrandi en pierre sombre + runes rouges au sol
    const cx = CULT_ZONE.cx;
    const cy = CULT_ZONE.cy;
    for (let a = 0; a < 64; a++) {
      const ang = (a / 64) * Math.PI * 2;
      const rx = Math.round(cx + Math.cos(ang) * 68);
      const ry = Math.round(cy + Math.sin(ang) * 50);
      m.fillStyle = '#140c1f';
      m.fillRect(rx - 3, ry - 3, 7, 7);
      m.fillStyle = a % 3 === 0 ? '#991b1b' : '#312345';
      m.fillRect(rx - 2, ry - 2, 5, 5);
    }
    // Intérieur dalle sombre craquelée agrandie + symboles runiques rouges
    m.fillStyle = '#100a1c';
    m.fillRect(cx - 56, cy - 38, 112, 76);
    m.fillStyle = '#1c1230';
    m.fillRect(cx - 50, cy - 32, 100, 64);
    // Lignes runiques rouges au sol
    m.fillStyle = '#7f1d1d';
    m.fillRect(cx - 42, cy, 84, 2);
    m.fillRect(cx - 1, cy - 28, 2, 56);
    m.fillStyle = '#dc2626';
    [[-34, -20], [32, -20], [-34, 20], [32, 20], [0, -30], [0, 29]].forEach(([ox, oy]) => {
      m.fillRect(cx + ox - 2, cy + oy - 1, 5, 2);
      m.fillRect(cx + ox, cy + oy - 3, 2, 6);
    });

    // 3. Autel en pierre central
    const ax = CULT_ZONE.altarX;
    const ay = CULT_ZONE.altarY;
    const aw = CULT_ZONE.altarW;
    const ah = CULT_ZONE.altarH;
    m.fillStyle = 'rgba(0,0,0,0.65)';
    m.fillRect(ax - 2, ay + ah - 2, aw + 4, 6);
    m.fillStyle = '#090612';
    m.fillRect(ax - 1, ay - 1, aw + 2, ah + 2);
    m.fillStyle = '#3b334d';
    m.fillRect(ax, ay, aw, ah);
    m.fillStyle = '#5c5273';
    m.fillRect(ax + 1, ay + 1, aw - 2, 4);
    // Traces rouges sombres sur le rebord de l'autel
    m.fillStyle = '#991b1b';
    m.fillRect(ax + 8, ay + 4, 6, 3);
    m.fillRect(ax + 10, ay + 7, 2, 5);
    m.fillRect(ax + 22, ay + 3, 5, 4);

    // 4. Socles des 4 torches/braseros sombres
    CULT_ZONE.braziers.forEach((bz) => {
      m.fillStyle = 'rgba(0,0,0,0.55)';
      m.fillRect(bz.x - 5, bz.y + 2, 10, 4);
      m.fillStyle = '#0b0814';
      m.fillRect(bz.x - 4, bz.y - 7, 8, 10);
      m.fillStyle = '#332b45';
      m.fillRect(bz.x - 3, bz.y - 6, 6, 8);
      m.fillStyle = '#7f1d1d';
      m.fillRect(bz.x - 3, bz.y - 6, 6, 2);
    });
  }

  function drawDeadTree(c, dt) {
    const x = dt.x;
    const y = dt.y;
    c.fillStyle = 'rgba(4, 3, 12, 0.55)';
    c.fillRect(x + 4, y + 30, 24, 6);
    // Tronc tordu mort gris-pourpre
    c.fillStyle = '#0c0814';
    c.fillRect(x + 11, y + 14, 10, 20);
    c.fillRect(x + 7, y + 30, 18, 4);
    c.fillStyle = '#2d253b';
    c.fillRect(x + 12, y + 15, 8, 17);
    c.fillStyle = '#473c5c';
    c.fillRect(x + 13, y + 16, 3, 15);
    // Branches noueuses tordues
    c.fillStyle = '#0c0814';
    c.fillRect(x + 2, y + 6, 11, 4);
    c.fillRect(x + 19, y + 4, 11, 4);
    c.fillRect(x + 13, y - 2, 5, 16);
    c.fillRect(x + 6, y + 1, 4, 7);
    c.fillRect(x + 24, y - 1, 4, 7);
    c.fillStyle = '#3c324f';
    c.fillRect(x + 3, y + 7, 10, 2);
    c.fillRect(x + 19, y + 5, 10, 2);
    c.fillRect(x + 14, y, 3, 14);
  }

  function drawSecretCultAnimated(c) {
    const cx = CULT_ZONE.cx;
    const cy = CULT_ZONE.cy;
    if (cx + 150 < cam.x || cx - 150 > cam.x + cam.viewW || cy + 150 < cam.y || cy - 150 > cam.y + cam.viewH) return;

    // Brume pourpre & noire inquiétante flottante (zone agrandie)
    const mistPulse = 0.18 + Math.sin(animTime * 1.4) * 0.06;
    c.fillStyle = `rgba(76, 29, 149, ${mistPulse.toFixed(3)})`;
    c.fillRect(cx - 104, cy - 78, 208, 156);

    // Runes rouges pulsantes au sol
    const runeAlpha = 0.38 + Math.sin(animTime * 3.5) * 0.25;
    c.fillStyle = `rgba(239, 68, 68, ${runeAlpha.toFixed(2)})`;
    c.fillRect(cx - 46, cy - 1, 92, 2);
    c.fillRect(cx - 1, cy - 32, 2, 64);
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2 + animTime * 0.25;
      c.fillRect(Math.round(cx + Math.cos(ang) * 54), Math.round(cy + Math.sin(ang) * 38), 2, 2);
    }

    // Flammes sombres rouge-orangé des 6 braseros
    CULT_ZONE.braziers.forEach((bz, idx) => {
      const fl = Math.floor(animTime * 10 + idx * 2) % 3;
      c.fillStyle = 'rgba(220, 38, 38, 0.24)';
      c.fillRect(bz.x - 16, bz.y - 20, 32, 28);
      c.fillStyle = '#dc2626';
      c.fillRect(bz.x - 3, bz.y - 12 - fl, 6, 7 + fl);
      c.fillStyle = '#f97316';
      c.fillRect(bz.x - 2, bz.y - 10 - (fl % 2), 4, 5);
      c.fillStyle = '#fde047';
      c.fillRect(bz.x - 1, bz.y - 8, 2, 2);
    });

    // Personnage sacrifié sur l'autel : DYNAMIQUEMENT le #1 JOUEUR MONDIAL ACTUEL avec son pseudo visible !
    const champ1 = top3Players && top3Players[0] ? top3Players[0] : null;
    const champCached = champ1 && champ1.user_id ? profileAvatarCache.get(String(champ1.user_id)) : null;
    const champCfg = champ1
      ? (champCached && champCached.avatar_config ? normalizeAvatarCfg(champCached.avatar_config) : normalizeAvatarCfg(null, champ1.username))
      : DEFAULT_AVATAR_CFG;
    const skinPal = AVATAR_SKINS[champCfg.skin % AVATAR_SKINS.length] || AVATAR_SKINS[0];
    const hairPal = AVATAR_HAIR_COLORS[champCfg.hairColor % AVATAR_HAIR_COLORS.length] || AVATAR_HAIR_COLORS[0];
    const outPal = AVATAR_OUTFIT_COLORS[champCfg.outfitColor % AVATAR_OUTFIT_COLORS.length] || AVATAR_OUTFIT_COLORS[0];

    const ax = CULT_ZONE.altarX;
    const ay = CULT_ZONE.altarY;
    const wig = Math.sin(animTime * 9) > 0.7 ? 1 : 0;
    // Tête + cheveux + visage du 1er mondial
    c.fillStyle = '#090612';
    c.fillRect(ax + 7, ay + 6 + wig, 10, 10);
    c.fillStyle = skinPal.base;
    c.fillRect(ax + 9, ay + 8 + wig, 7, 7);
    c.fillStyle = hairPal.base;
    c.fillRect(ax + 7, ay + 6 + wig, 4, 9);
    c.fillRect(ax + 8, ay + 6 + wig, 7, 3);
    c.fillStyle = '#0f172a';
    c.fillRect(ax + 11, ay + 10 + wig, 1, 2);
    c.fillRect(ax + 14, ay + 10 + wig, 1, 2);
    // Corps habillé aux couleurs exactes du 1er mondial + cordes
    c.fillStyle = '#090612';
    c.fillRect(ax + 17, ay + 6, 26, 11);
    c.fillStyle = outPal.base;
    c.fillRect(ax + 18, ay + 7, 15, 9);
    c.fillStyle = outPal.hi;
    c.fillRect(ax + 18, ay + 7, 15, 2);
    c.fillStyle = '#1e293b';
    c.fillRect(ax + 33, ay + 7, 9, 9);
    // Liens de corde
    c.fillStyle = '#d97706';
    c.fillRect(ax + 21, ay + 5, 2, 13);
    c.fillRect(ax + 29, ay + 5, 2, 13);
    c.fillRect(ax + 37, ay + 6, 2, 11);

    // Pseudo visible du 1er joueur mondial sacrifié au-dessus de l'autel !
    const victimName = champ1 && champ1.username ? champ1.username : '#1 MONDIAL';
    drawNameAndBadges(c, ax + Math.floor(CULT_ZONE.altarW / 2), ay - 8, victimName, false, '#f87171', false);

    // 8 Adeptes en robes/capuches triangulaires noires entourant l'autel agrandi
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rx = Math.round(cx + Math.cos(ang) * 58);
      const ry = Math.round(cy + Math.sin(ang) * 42);
      const chantBob = Math.round(Math.sin(animTime * 4.2 + i * 1.1) * 1.4);
      const raiseHands = Math.sin(animTime * 2.6 + i * 0.9) > 0.1;
      drawCultistNpc(c, rx, ry + chantBob, raiseHands);
    }
  }

  function drawCultistNpc(c, cx, cy, raiseHands) {
    const x = cx - 7;
    const y = cy - 18;
    // Ombre
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(x + 2, y + 18, 10, 3);
    // Robe noire triangulaire ample
    c.fillStyle = '#05030a';
    c.fillRect(x + 2, y + 9, 10, 10);
    c.fillRect(x + 1, y + 14, 12, 5);
    c.fillStyle = '#181226';
    c.fillRect(x + 3, y + 10, 8, 8);
    // Bordure rouge sombre sur la robe
    c.fillStyle = '#7f1d1d';
    c.fillRect(x + 2, y + 17, 10, 1);
    c.fillRect(x + 6, y + 10, 2, 7);
    // Bras levés pendant l'incantation
    c.fillStyle = '#05030a';
    if (raiseHands) {
      c.fillRect(x - 1, y + 6, 3, 6);
      c.fillRect(x + 12, y + 6, 3, 6);
      c.fillStyle = '#181226';
      c.fillRect(x, y + 7, 2, 4);
      c.fillRect(x + 12, y + 7, 2, 4);
    } else {
      c.fillRect(x, y + 10, 3, 5);
      c.fillRect(x + 11, y + 10, 3, 5);
    }
    // Capuche triangulaire pointue noire
    c.fillStyle = '#05030a';
    c.fillRect(x + 6, y, 2, 2);
    c.fillRect(x + 5, y + 2, 4, 2);
    c.fillRect(x + 4, y + 4, 6, 2);
    c.fillRect(x + 3, y + 6, 8, 4);
    c.fillStyle = '#1f1833';
    c.fillRect(x + 6, y + 2, 2, 4);
    c.fillRect(x + 4, y + 6, 6, 3);
    // Yeux rouges luisants dans l'ombre de la capuche
    c.fillStyle = '#05030a';
    c.fillRect(x + 4, y + 6, 6, 3);
    c.fillStyle = '#ef4444';
    c.fillRect(x + 5, y + 7, 1, 1);
    c.fillRect(x + 8, y + 7, 1, 1);
  }

  // ==================== ÉNORME SAPIN DE NOËL LUMINEUX ET TRÈS HAUT (TOUJOURS PRÉSENT) ====================
  function drawChristmasTree(c) {
    const cx = XMAS_TREE.cx;
    const baseY = XMAS_TREE.baseY;
    if (cx + 95 < cam.x || cx - 95 > cam.x + cam.viewW || baseY + 50 < cam.y || baseY - 190 > cam.y + cam.viewH) return;

    // Halo festif chaleureux au sol
    const aura = 0.16 + Math.sin(animTime * 2.4) * 0.05;
    c.fillStyle = `rgba(250, 204, 21, ${aura.toFixed(3)})`;
    c.fillRect(cx - 58, baseY - 18, 116, 36);
    c.fillStyle = 'rgba(4, 8, 18, 0.58)';
    c.fillRect(cx - 46, baseY - 6, 92, 14);

    // Tronc épais et robuste
    c.fillStyle = '#1c1008';
    c.fillRect(cx - 10, baseY - 26, 20, 26);
    c.fillStyle = '#6b3e22';
    c.fillRect(cx - 8, baseY - 24, 16, 23);
    c.fillStyle = '#8f5530';
    c.fillRect(cx - 6, baseY - 24, 6, 22);

    // 8 étages géants de branches de conifère vert sapin riche (sapin immense et majestueux !)
    const tiers = [
      { y: baseY - 40,  w: 94, h: 20 },
      { y: baseY - 58,  w: 82, h: 20 },
      { y: baseY - 76,  w: 70, h: 19 },
      { y: baseY - 94,  w: 58, h: 18 },
      { y: baseY - 111, w: 46, h: 17 },
      { y: baseY - 127, w: 34, h: 16 },
      { y: baseY - 142, w: 24, h: 14 },
      { y: baseY - 155, w: 14, h: 12 }
    ];
    tiers.forEach((tr) => {
      const lx = cx - Math.floor(tr.w / 2);
      c.fillStyle = '#041410';
      c.fillRect(lx - 2, tr.y + 2, tr.w + 4, tr.h);
      c.fillRect(lx + 2, tr.y, tr.w - 4, 4);
      c.fillStyle = '#0d3b29';
      c.fillRect(lx, tr.y + 3, tr.w, tr.h - 2);
      c.fillStyle = '#145a3d';
      c.fillRect(lx + 2, tr.y + 1, tr.w - 4, tr.h - 4);
      c.fillStyle = '#1f7a53';
      c.fillRect(lx + 5, tr.y + 1, Math.max(6, Math.floor(tr.w * 0.55)), 6);
      c.fillStyle = '#34a373';
      c.fillRect(lx + 7, tr.y + 1, Math.max(4, Math.floor(tr.w * 0.25)), 2);
      if (weather.snowIntensity > 0.25) {
        c.fillStyle = `rgba(224, 242, 254, ${(weather.snowIntensity * 0.78).toFixed(2)})`;
        c.fillRect(lx + 2, tr.y + 1, tr.w - 4, 2);
      }
    });

    // Cadeaux pixel art au pied du grand sapin
    const gifts = [
      { ox: -32, oy: -10, w: 12, h: 10, box: '#ef4444', rib: '#facc15' },
      { ox: -18, oy: -8,  w: 10, h: 9,  box: '#38bdf8', rib: '#ffffff' },
      { ox: 12,  oy: -10, w: 13, h: 11, box: '#a855f7', rib: '#fde047' },
      { ox: 27,  oy: -8,  w: 10, h: 8,  box: '#22c55e', rib: '#ff2a85' }
    ];
    gifts.forEach((g) => {
      c.fillStyle = '#090c1c'; c.fillRect(cx + g.ox - 1, baseY + g.oy - 1, g.w + 2, g.h + 2);
      c.fillStyle = g.box;     c.fillRect(cx + g.ox, baseY + g.oy, g.w, g.h);
      c.fillStyle = g.rib;     c.fillRect(cx + g.ox + Math.floor(g.w / 2) - 1, baseY + g.oy, 2, g.h);
      c.fillRect(cx + g.ox, baseY + g.oy + Math.floor(g.h / 2) - 1, g.w, 2);
    });

    // Guirlandes néon multicolores clignotantes sur les 8 étages
    const bulbColors = ['#ff2a85', '#facc15', '#22d3ee', '#4ade80', '#c084fc'];
    const phaseStep = Math.floor(animTime * 3.5);
    tiers.forEach((tr, ti) => {
      const count = Math.max(2, Math.floor(tr.w / 10));
      for (let i = 0; i < count; i++) {
        const bx = cx - Math.floor(tr.w / 2) + 5 + Math.floor((i / Math.max(1, count - 1)) * (tr.w - 12));
        const by = tr.y + 7 + (i % 2) * 3;
        const col = bulbColors[(i + ti + phaseStep) % bulbColors.length];
        const bright = ((i + ti + phaseStep) % 3) !== 0;
        if (bright) {
          c.fillStyle = 'rgba(255, 255, 255, 0.24)';
          c.fillRect(bx - 1, by - 1, 5, 5);
        }
        c.fillStyle = col;
        c.fillRect(bx, by, 3, 3);
        c.fillStyle = '#ffffff';
        c.fillRect(bx, by, 1, 1);
      }
    });

    // Grande étoile dorée scintillante au sommet (baseY - 166)
    const sx = cx;
    const syTop = baseY - 164;
    const starGlow = 0.28 + Math.sin(animTime * 5) * 0.12;
    c.fillStyle = `rgba(250, 204, 21, ${starGlow.toFixed(2)})`;
    c.fillRect(sx - 12, syTop - 10, 24, 22);
    c.fillStyle = '#facc15';
    c.fillRect(sx - 2, syTop - 8, 4, 16);
    c.fillRect(sx - 8, syTop - 2, 16, 4);
    c.fillRect(sx - 5, syTop - 5, 10, 10);
    c.fillStyle = '#ffffff';
    c.fillRect(sx - 2, syTop - 2, 4, 4);
  }

  function drawBushStatic(m, x, y, flowerColor) {
    m.fillStyle = 'rgba(0,0,0,0.42)';
    m.fillRect(x + 1, y + 10, 16, 4);
    m.fillStyle = isPrivateLobby ? '#0e1438' : '#091a16';
    m.fillRect(x + 2, y + 1, 14, 11);
    m.fillRect(x, y + 3, 18, 8);
    m.fillStyle = isPrivateLobby ? '#1c2559' : '#154739';
    m.fillRect(x + 1, y + 3, 16, 7);
    m.fillStyle = isPrivateLobby ? '#2a3880' : '#226953';
    m.fillRect(x + 3, y + 2, 12, 6);
    m.fillStyle = isPrivateLobby ? '#22d3ee' : flowerColor;
    m.fillRect(x + 4, y + 5, 2, 2);
    m.fillRect(x + 11, y + 4, 2, 2);
    m.fillRect(x + 8, y + 7, 2, 2);
  }

  function drawDecorPropStatic(m, p) {
    if (p.type === 'stump') {
      m.fillStyle = 'rgba(0,0,0,0.42)';
      m.fillRect(p.x, p.y + 8, 14, 4);
      m.fillStyle = '#1f120b';
      m.fillRect(p.x, p.y + 2, 14, 9);
      m.fillStyle = '#633e26';
      m.fillRect(p.x + 1, p.y + 4, 12, 6);
      m.fillStyle = '#c4986c';
      m.fillRect(p.x + 2, p.y + 1, 10, 4);
    } else if (p.type === 'rock') {
      m.fillStyle = 'rgba(0,0,0,0.4)';
      m.fillRect(p.x, p.y + 7, 13, 3);
      m.fillStyle = '#1c2438';
      m.fillRect(p.x + 1, p.y + 1, 11, 8);
      m.fillRect(p.x, p.y + 3, 13, 5);
      m.fillStyle = '#556585';
      m.fillRect(p.x + 1, p.y + 3, 11, 4);
      m.fillStyle = '#8799bd';
      m.fillRect(p.x + 2, p.y + 2, 6, 2);
    } else if (p.type === 'barrel') {
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(p.x, p.y + 11, 10, 3);
      m.fillStyle = '#1c120c';
      m.fillRect(p.x, p.y, 10, 12);
      m.fillStyle = '#784c2d';
      m.fillRect(p.x + 1, p.y + 1, 8, 10);
      m.fillStyle = '#9e6840';
      m.fillRect(p.x + 2, p.y + 1, 3, 9);
      m.fillStyle = '#334155';
      m.fillRect(p.x + 1, p.y + 3, 8, 2);
      m.fillRect(p.x + 1, p.y + 8, 8, 2);
    }
  }

  // ==================== 7 ARCHITECTURES PIXEL ART 100 % UNIQUES ====================
  function drawSignPlate(m, cx, sy, text, accentColor, maxW) {
    const sw = Math.min(maxW, Math.max(58, text.length * 7 + 16));
    const sx = Math.round(cx - sw / 2);
    m.fillStyle = '#070b18';
    m.fillRect(sx - 1, sy - 1, sw + 2, 13);
    m.fillStyle = '#101836';
    m.fillRect(sx, sy, sw, 11);
    m.fillStyle = accentColor;
    m.fillRect(sx, sy, sw, 1);
    m.fillRect(sx, sy + 10, sw, 1);
    m.fillStyle = '#ffffff';
    m.font = 'bold 7px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(text, sx + sw / 2, sy + 8);
  }

  function drawChimney(m, chx, chy) {
    m.fillStyle = '#0b0f20';
    m.fillRect(chx - 1, chy - 1, 15, 22);
    m.fillStyle = '#536280';
    m.fillRect(chx, chy, 13, 20);
    m.fillStyle = '#7e90b3';
    m.fillRect(chx + 1, chy + 1, 5, 17);
    m.fillStyle = '#252d42';
    m.fillRect(chx - 1, chy, 15, 3);
    m.fillStyle = '#0d1224';
    m.fillRect(chx + 1, chy, 11, 2);
  }

  function drawUniqueBuilding(m, b, ox, oy) {
    const x = ox;
    const y = oy;
    const w = b.w;
    const h = b.h;
    const midX = x + Math.floor(w / 2);

    m.fillStyle = 'rgba(4, 7, 18, 0.52)';
    m.fillRect(x + 3, y + h - 3, w + 2, 10);

    // 1. MAISON DES JEUX LOCAUX (SALLE D'ARCADE NÉON NIGHT CITY)
    if (b.style === 'arcade') {
      m.fillStyle = '#070b18';
      m.fillRect(x - 4, y + 14, w + 8, 36);
      m.fillStyle = '#14204a';
      m.fillRect(x - 2, y + 16, w + 4, 32);
      m.fillStyle = '#1e326e';
      m.fillRect(x, y + 18, w, 14);
      // Fronton néon surélevé
      m.fillStyle = '#070b18';
      m.fillRect(midX - 62, y - 4, 124, 24);
      m.fillStyle = '#1b295c';
      m.fillRect(midX - 60, y - 2, 120, 20);
      m.fillStyle = '#ff2a85';
      m.fillRect(midX - 60, y - 2, 120, 2);
      m.fillStyle = '#22d3ee';
      m.fillRect(midX - 60, y + 16, 120, 2);
      drawSignPlate(m, midX, y + 2, 'JEUX LOCAUX', '#ff2a85', 108);

      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);

      for (let nx = x + 6; nx < x + w - 10; nx += 10) {
        m.fillStyle = ((nx - x) / 10) % 3 === 0 ? '#ff2a85' : (((nx - x) / 10) % 3 === 1 ? '#22d3ee' : '#facc15');
        m.fillRect(nx, y + 40, 6, 3);
      }

      const wallY = y + 48;
      const wallH = h - 48;
      m.fillStyle = '#070b18';
      m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#1a254d';
      m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      m.fillStyle = '#25356b';
      for (let py = wallY + 6; py < y + h - 8; py += 6) m.fillRect(x + 2, py, w - 4, 1);
      m.fillStyle = '#22d3ee';
      m.fillRect(x + 4, wallY + 4, 3, wallH - 10);
      m.fillRect(x + w - 7, wallY + 4, 3, wallH - 10);

      // Grandes vitrines avec bornes arcade allumées
      [x + 14, x + w - 58].forEach((vx) => {
        m.fillStyle = '#070b18';
        m.fillRect(vx, wallY + 16, 44, 38);
        m.fillStyle = '#0c1b3d';
        m.fillRect(vx + 2, wallY + 18, 40, 34);
        m.fillStyle = '#22d3ee'; m.fillRect(vx + 6, wallY + 24, 12, 9);
        m.fillStyle = '#ff2a85'; m.fillRect(vx + 24, wallY + 24, 12, 9);
        m.fillStyle = '#1e2956';
        m.fillRect(vx + 5, wallY + 33, 14, 17);
        m.fillRect(vx + 23, wallY + 33, 14, 17);
        m.fillStyle = '#facc15';
        m.fillRect(vx + 9, wallY + 36, 6, 2);
        m.fillRect(vx + 27, wallY + 36, 6, 2);
      });

      // Auvent + Double porte vitrée lumineuse
      const dx = midX - 24;
      const dy = y + h - 44;
      m.fillStyle = '#070b18';
      m.fillRect(dx - 8, dy - 10, 64, 11);
      for (let ax = dx - 6; ax < dx + 54; ax += 6) {
        m.fillStyle = ((ax - dx) / 6) % 2 === 0 ? '#ff2a85' : '#22d3ee';
        m.fillRect(ax, dy - 8, 6, 7);
      }
      m.fillStyle = '#070b18';
      m.fillRect(dx, dy, 48, 42);
      m.fillStyle = '#38bdf8';
      m.fillRect(dx + 2, dy + 2, 20, 38);
      m.fillRect(dx + 26, dy + 2, 20, 38);
      m.fillStyle = '#bae6fd';
      m.fillRect(dx + 4, dy + 4, 8, 18);
      m.fillRect(dx + 28, dy + 4, 8, 18);
      m.fillStyle = '#facc15';
      m.fillRect(dx + 19, dy + 20, 2, 5);
      m.fillRect(dx + 27, dy + 20, 2, 5);
      return;
    }

    // 2. CHÂTEAU / TOUR ROYALE DES CLASSEMENTS (Forteresse à double tourelle + donjon central)
    if (b.style === 'castle') {
      // Tourelles latérales gauche & droite
      [x + 6, x + w - 42].forEach((tx) => {
        // Flèche pointue de tourelle
        for (let r = 0; r < 28; r += 2) {
          const half = Math.max(2, Math.round((r / 28) * 20));
          const tmid = tx + 18;
          m.fillStyle = '#070b18';
          m.fillRect(tmid - half - 1, y + 18 + r, half * 2 + 2, 2);
          m.fillStyle = '#312e81';
          m.fillRect(tmid - half, y + 18 + r, half * 2, 2);
          m.fillStyle = '#6366f1';
          m.fillRect(tmid - half + 1, y + 18 + r, Math.max(2, Math.floor(half * 0.5)), 2);
        }
        // Corps de tourelle en pierre sombre
        m.fillStyle = '#090d1c';
        m.fillRect(tx, y + 46, 36, h - 46);
        m.fillStyle = '#475575';
        m.fillRect(tx + 2, y + 48, 32, h - 50);
        m.fillStyle = '#7385ad';
        m.fillRect(tx + 4, y + 48, 10, h - 50);
        // Meurtrières lumineuses
        m.fillStyle = '#facc15';
        m.fillRect(tx + 15, y + 66, 6, 12);
        m.fillRect(tx + 15, y + 104, 6, 12);
      });

      // Donjon central majestueux
      const spireTop = y - 14;
      const spireH = 48;
      for (let r = 0; r < spireH; r += 2) {
        const half = Math.max(2, Math.round((r / spireH) * 44));
        m.fillStyle = '#070b18';
        m.fillRect(midX - half - 2, spireTop + r, half * 2 + 4, 2);
        m.fillStyle = '#1e3a8a';
        m.fillRect(midX - half, spireTop + r, half * 2, 2);
        m.fillStyle = '#38bdf8';
        m.fillRect(midX - half + 2, spireTop + r, Math.max(2, Math.floor(half * 0.55)), 2);
      }
      // Bannière royale au sommet
      m.fillStyle = '#e2e8f0';
      m.fillRect(midX - 1, spireTop - 14, 2, 16);
      m.fillStyle = '#facc15';
      m.fillRect(midX + 1, spireTop - 14, 16, 7);
      m.fillStyle = '#ff2a85';
      m.fillRect(midX + 5, spireTop - 12, 4, 3);

      // Créneaux
      const crY = spireTop + spireH;
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 46, crY, 92, 14);
      m.fillStyle = '#6f80a6';
      m.fillRect(midX - 44, crY + 2, 88, 10);
      for (let cx = midX - 44; cx <= midX + 34; cx += 16) {
        m.fillStyle = '#9aaed6';
        m.fillRect(cx, crY - 5, 10, 7);
      }

      // Façade centrale du Château
      const bodyY = crY + 12;
      const bodyH = (y + h) - bodyY;
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 44, bodyY, 88, bodyH);
      m.fillStyle = '#536285';
      m.fillRect(midX - 42, bodyY, 84, bodyH - 2);
      m.fillStyle = '#8598c4';
      m.fillRect(midX - 36, bodyY, 24, bodyH - 2);
      m.fillStyle = '#323d59';
      m.fillRect(midX + 24, bodyY, 18, bodyH - 2);
      m.fillStyle = '#252f47';
      for (let py = bodyY + 10; py < y + h - 8; py += 10) {
        m.fillRect(midX - 42, py, 84, 1);
      }

      // Horloge / Blason doré central
      const clkY = bodyY + 24;
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 15, clkY - 15, 30, 30);
      m.fillStyle = '#facc15';
      m.fillRect(midX - 13, clkY - 13, 26, 26);
      m.fillStyle = '#0f172a';
      m.fillRect(midX - 10, clkY - 10, 20, 20);
      m.fillStyle = '#fef08a';
      m.fillRect(midX - 1, clkY - 7, 2, 8);
      m.fillRect(midX, clkY - 1, 7, 2);
      m.fillStyle = '#ff2a85';
      m.fillRect(midX - 1, clkY - 1, 2, 2);

      // Grand portail ogival du Château
      const dx = midX - 18;
      const dy = y + h - 40;
      m.fillStyle = '#090d1c';
      m.fillRect(dx - 3, dy - 3, 42, 43);
      m.fillStyle = '#4a2b14';
      m.fillRect(dx, dy, 36, 38);
      m.fillStyle = '#754624';
      m.fillRect(dx + 3, dy + 3, 30, 34);
      m.fillStyle = '#1c1008';
      m.fillRect(midX - 1, dy + 3, 2, 34);
      m.fillStyle = '#facc15';
      m.fillRect(midX - 6, dy + 18, 3, 4);
      m.fillRect(midX + 3, dy + 18, 3, 4);
      m.fillStyle = '#9aaad0';
      m.fillRect(dx - 6, y + h - 3, 48, 5);

      drawSignPlate(m, midX, bodyY + 46, 'CLASSEMENT', '#facc15', 90);
      return;
    }

    // 3. HALL DES SUCCÈS (PANTHÉON EN MARBRE BLANC & COLONNES DORÉES)
    if (b.style === 'pantheon') {
      const pedTop = y + 4;
      const pedH = 38;
      for (let row = 0; row < pedH; row += 2) {
        const half = Math.max(8, Math.round((row / pedH) * (w / 2 + 4)));
        m.fillStyle = '#090d1c';
        m.fillRect(midX - half - 2, pedTop + row, half * 2 + 4, 2);
        m.fillStyle = row < 4 || row >= pedH - 4 ? '#facc15' : '#cbd5e1';
        m.fillRect(midX - half, pedTop + row, half * 2, 2);
        if (row >= 6 && row < pedH - 6) {
          m.fillStyle = '#334166';
          m.fillRect(midX - Math.max(2, half - 10), pedTop + row, Math.max(4, (half - 10) * 2), 2);
        }
      }
      // Coupe dorée sculptée
      m.fillStyle = '#fde047';
      m.fillRect(midX - 7, pedTop + 16, 14, 9);
      m.fillRect(midX - 2, pedTop + 25, 4, 5);
      m.fillRect(midX - 8, pedTop + 30, 16, 2);

      const archY = pedTop + pedH;
      m.fillStyle = '#090d1c';
      m.fillRect(x - 4, archY, w + 8, 13);
      m.fillStyle = '#e2e8f0';
      m.fillRect(x - 2, archY + 2, w + 4, 9);
      m.fillStyle = '#facc15';
      m.fillRect(x - 2, archY + 2, w + 4, 2);

      const colTop = archY + 13;
      const colH = (y + h - 16) - colTop;
      m.fillStyle = '#090d1c';
      m.fillRect(x + 8, colTop, w - 16, colH);
      m.fillStyle = '#212d52';
      m.fillRect(x + 10, colTop, w - 20, colH);

      // Portail doré central
      m.fillStyle = '#78350f';
      m.fillRect(midX - 20, colTop + 14, 40, colH - 14);
      m.fillStyle = '#f59e0b';
      m.fillRect(midX - 16, colTop + 18, 32, colH - 18);
      m.fillStyle = '#fde047';
      m.fillRect(midX - 11, colTop + 22, 22, colH - 22);
      m.fillStyle = '#fef9c3';
      m.fillRect(midX - 5, colTop + 25, 10, 14);

      const colXs = [x + 12, x + 40, x + 68, x + w - 82, x + w - 54, x + w - 26];
      colXs.forEach((cx) => {
        m.fillStyle = '#090d1c';
        m.fillRect(cx - 1, colTop, 14, colH);
        m.fillStyle = '#cbd5e1';
        m.fillRect(cx, colTop + 4, 12, colH - 8);
        m.fillStyle = '#f8fafc';
        m.fillRect(cx + 2, colTop + 4, 4, colH - 8);
        m.fillStyle = '#facc15';
        m.fillRect(cx - 2, colTop, 16, 4);
        m.fillRect(cx - 2, colTop + colH - 4, 16, 4);
      });

      const stY = y + h - 16;
      m.fillStyle = '#090d1c';
      m.fillRect(x + 2, stY, w - 4, 18);
      m.fillStyle = '#e2e8f0'; m.fillRect(x + 10, stY + 1, w - 20, 5);
      m.fillStyle = '#9aa8c7'; m.fillRect(x + 5, stY + 7, w - 10, 5);
      m.fillStyle = '#6f7fa1'; m.fillRect(x, stY + 13, w, 4);

      drawSignPlate(m, midX, archY, 'SUCCES', '#fde047', 74);
      return;
    }

    // 4. ATELIER AVATAR (MAISONNETTE ARTISANALE TOIT BORDEAUX & VERRIÈRE LUMINEUSE)
    if (b.style === 'cottage') {
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);
      const roofH = 48;
      for (let i = 0; i < roofH; i += 2) {
        const inset = Math.round((1 - i / roofH) * 18);
        m.fillStyle = '#090d1c';
        m.fillRect(x - 4 + inset, y + i, w + 8 - inset * 2, 2);
        m.fillStyle = i < 6 ? '#ff7d91' : (i % 6 === 0 ? '#661725' : '#a82c40');
        m.fillRect(x - 2 + inset, y + i, w + 4 - inset * 2, 2);
      }
      // Grande verrière d'atelier
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 34, y + 12, 68, 24);
      m.fillStyle = '#38bdf8';
      m.fillRect(midX - 32, y + 14, 64, 20);
      m.fillStyle = '#bae6fd';
      m.fillRect(midX - 28, y + 16, 22, 10);
      m.fillStyle = '#fde047';
      m.fillRect(midX + 4, y + 20, 24, 12);
      m.fillStyle = '#1e293b';
      m.fillRect(midX - 10, y + 14, 2, 20);
      m.fillRect(midX + 12, y + 14, 2, 20);

      const wallY = y + roofH - 2;
      const wallH = h - (roofH - 2);
      m.fillStyle = '#090d1c';
      m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#e5ccb0';
      m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      m.fillStyle = '#5c3c24';
      m.fillRect(x + 2, wallY + 2, 5, wallH - 4);
      m.fillRect(x + w - 7, wallY + 2, 5, wallH - 4);
      m.fillStyle = '#475569';
      m.fillRect(x + 2, y + h - 10, w - 4, 8);

      // Vitrine tissus colorés gauche + vitrine chapeaux droite
      [[x + 12, wallY + 16], [x + w - 58, wallY + 16]].forEach(([vx, vy], idx) => {
        m.fillStyle = '#090d1c'; m.fillRect(vx, vy, 46, 28);
        m.fillStyle = '#f59e0b'; m.fillRect(vx + 2, vy + 2, 42, 24);
        m.fillStyle = '#fef08a'; m.fillRect(vx + 4, vy + 4, 38, 12);
        m.fillStyle = idx === 0 ? '#ff2a85' : '#38bdf8'; m.fillRect(vx + 8, vy + 14, 9, 10);
        m.fillStyle = idx === 0 ? '#22d3ee' : '#a855f7'; m.fillRect(vx + 20, vy + 12, 9, 12);
        m.fillStyle = '#4ade80'; m.fillRect(vx + 32, vy + 15, 8, 9);
      });

      // Porte centrale Atelier
      const dx = midX - 14;
      const dy = y + h - 36;
      m.fillStyle = '#090d1c'; m.fillRect(dx - 3, dy - 7, 34, 7);
      m.fillStyle = '#a82c40'; m.fillRect(dx - 2, dy - 6, 32, 5);
      m.fillStyle = '#090d1c'; m.fillRect(dx, dy, 28, 35);
      m.fillStyle = '#75492c'; m.fillRect(dx + 2, dy + 2, 24, 32);
      m.fillStyle = '#fde047'; m.fillRect(dx + 7, dy + 6, 14, 10);
      m.fillStyle = '#facc15'; m.fillRect(dx + 20, dy + 20, 2, 4);

      drawSignPlate(m, midX, wallY - 6, 'ATELIER', '#fb7185', 74);
      return;
    }

    // 5. ARÈNE ONLINE (DÔME CYBER-SPATIAL INDIGO, CYAN & MAGENTA + ANTENNES SATELLITES)
    if (b.style === 'online_arena') {
      // Antennes satellites jumelles
      [x + 26, x + w - 30].forEach((ax) => {
        m.fillStyle = '#090d1c'; m.fillRect(ax - 1, y - 16, 4, 24);
        m.fillStyle = '#94a3b8'; m.fillRect(ax, y - 14, 2, 22);
        m.fillStyle = '#22d3ee'; m.fillRect(ax - 3, y - 18, 8, 4);
        m.fillStyle = '#ff2a85'; m.fillRect(ax - 1, y - 17, 4, 2);
      });

      // Dôme cyber octogonal
      const domeH = 48;
      for (let r = 0; r < domeH; r += 2) {
        const t = r / domeH;
        const half = Math.round(Math.sin(Math.min(1, t * 1.15) * (Math.PI / 2)) * (w / 2 + 2));
        m.fillStyle = '#060818';
        m.fillRect(midX - half - 2, y + r, half * 2 + 4, 2);
        m.fillStyle = r % 8 === 0 ? '#22d3ee' : (r < 10 ? '#4f46e5' : '#1e1b4b');
        m.fillRect(midX - half, y + r, half * 2, 2);
        if (r >= 6 && r % 8 !== 0) {
          m.fillStyle = '#312e81';
          m.fillRect(midX - Math.floor(half * 0.7), y + r, Math.floor(half * 0.8), 2);
        }
      }

      // Corps cyber-métallique sombre
      const wallY = y + domeH - 2;
      const wallH = h - (domeH - 2);
      m.fillStyle = '#060818';
      m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#11183c';
      m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      // Bandes plasma horizontales
      m.fillStyle = '#22d3ee';
      m.fillRect(x + 2, wallY + 4, w - 4, 3);
      m.fillStyle = '#ff2a85';
      m.fillRect(x + 2, wallY + 10, w - 4, 2);

      // Panneaux holographiques latéraux
      [x + 14, x + w - 58].forEach((px) => {
        m.fillStyle = '#060818'; m.fillRect(px, wallY + 20, 44, 34);
        m.fillStyle = '#0a2240'; m.fillRect(px + 2, wallY + 22, 40, 30);
        m.fillStyle = '#22d3ee';
        m.fillRect(px + 6, wallY + 28, 32, 3);
        m.fillRect(px + 10, wallY + 35, 24, 3);
        m.fillStyle = '#a855f7';
        m.fillRect(px + 14, wallY + 42, 16, 3);
      });

      // Portail holographique central ONLINE
      const dx = midX - 22;
      const dy = y + h - 44;
      m.fillStyle = '#060818'; m.fillRect(dx - 3, dy - 3, 50, 47);
      m.fillStyle = '#22d3ee'; m.fillRect(dx, dy, 44, 42);
      m.fillStyle = '#0e1740'; m.fillRect(dx + 3, dy + 3, 38, 38);
      m.fillStyle = '#a855f7'; m.fillRect(dx + 6, dy + 6, 32, 34);
      m.fillStyle = '#67e8f9'; m.fillRect(dx + 11, dy + 10, 22, 28);
      m.fillStyle = '#e0f2fe'; m.fillRect(dx + 17, dy + 14, 10, 20);

      drawSignPlate(m, midX, y + 24, 'ONLINE', '#22d3ee', 76);
      return;
    }

    // 6. BOUTIQUE D'ARCADA (ÉCHOPPE ÉMERAUDE & AUVENT RAYÉ)
    if (b.style === 'shop') {
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);
      const roofH = 38;
      for (let i = 0; i < roofH; i += 2) {
        const inset = Math.round((1 - i / roofH) * 18);
        m.fillStyle = '#090d1c';
        m.fillRect(x - 6 + inset, y + i, w + 12 - inset * 2, 2);
        m.fillStyle = i < 4 ? '#5ee0ab' : (i % 6 === 0 ? '#0f4732' : '#1b7554');
        m.fillRect(x - 4 + inset, y + i, w + 8 - inset * 2, 2);
      }
      const wallY = y + roofH - 2;
      const wallH = h - (roofH - 2);
      m.fillStyle = '#090d1c'; m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#d4b895'; m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      m.fillStyle = '#755b3e';
      m.fillRect(x + 2, wallY + 2, 5, wallH - 4);
      m.fillRect(x + w - 7, wallY + 2, 5, wallH - 4);

      const awnY = wallY + 8;
      m.fillStyle = '#090d1c'; m.fillRect(x + 6, awnY - 1, w - 12, 14);
      for (let ax = x + 8; ax < x + w - 10; ax += 8) {
        const isRed = ((ax - x) / 8) % 2 === 0;
        m.fillStyle = isRed ? '#dc2626' : '#fef3c7';
        m.fillRect(ax, awnY, 8, 11);
        m.fillStyle = isRed ? '#991b1b' : '#e5d4a1';
        m.fillRect(ax, awnY + 9, 8, 3);
      }

      // Vitrines d'objets pixel art
      const vx = x + 12, vy = wallY + 26;
      m.fillStyle = '#090d1c'; m.fillRect(vx, vy, 50, 28);
      m.fillStyle = '#14264f'; m.fillRect(vx + 2, vy + 2, 46, 24);
      m.fillStyle = '#784c2d'; m.fillRect(vx + 3, vy + 19, 44, 3);
      m.fillStyle = '#facc15'; m.fillRect(vx + 8, vy + 11, 7, 7);
      m.fillStyle = '#ff2a85'; m.fillRect(vx + 22, vy + 12, 6, 6);
      m.fillStyle = '#38bdf8'; m.fillRect(vx + 35, vy + 11, 7, 7);

      const cx = x + w - 62, cy = wallY + 26;
      m.fillStyle = '#090d1c'; m.fillRect(cx, cy, 50, 28);
      m.fillStyle = '#14264f'; m.fillRect(cx + 2, cy + 2, 46, 24);
      m.fillStyle = '#4ade80'; m.fillRect(cx + 7, cy + 11, 8, 8);
      m.fillStyle = '#facc15'; m.fillRect(cx + 21, cy + 10, 8, 9);
      m.fillStyle = '#c084fc'; m.fillRect(cx + 35, cy + 11, 7, 8);

      // Porte centrale boutique
      const dx = midX - 14;
      const dy = y + h - 36;
      m.fillStyle = '#090d1c'; m.fillRect(dx, dy, 28, 35);
      m.fillStyle = '#6e4324'; m.fillRect(dx + 2, dy + 2, 24, 32);
      m.fillStyle = '#fde047'; m.fillRect(dx + 7, dy + 6, 14, 11);
      m.fillStyle = '#facc15'; m.fillRect(dx + 20, dy + 20, 2, 4);

      drawSignPlate(m, midX, y + 14, 'BOUTIQUE', '#4ade80', 82);
      return;
    }

    // 7. TAVERNE « LE PIXEL D'OR » (COLOMBAGES CHALEUREUX, TOIT EN L, ENSEIGNE CHOPE -> PROFIL)
    if (b.style === 'tavern') {
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);
      const mainW = 128;
      const roofH = 48;
      for (let i = 0; i < roofH; i += 2) {
        const inset = Math.round((1 - i / roofH) * 20);
        m.fillStyle = '#090d1c';
        m.fillRect(x - 4 + inset, y + i, mainW + 8 - inset * 2, 2);
        m.fillStyle = i < 4 ? '#d98448' : (i % 6 === 0 ? '#4a2310' : '#7a3c1c');
        m.fillRect(x - 2 + inset, y + i, mainW + 4 - inset * 2, 2);
      }
      const wingX = x + mainW - 4;
      const wingW = w - mainW + 4;
      for (let i = 0; i < 28; i += 2) {
        m.fillStyle = '#090d1c'; m.fillRect(wingX, y + 22 + i, wingW + 6, 2);
        m.fillStyle = i < 4 ? '#d98448' : (i % 6 === 0 ? '#4a2310' : '#8a4622');
        m.fillRect(wingX, y + 22 + i, wingW + 4, 2);
      }

      const wallY = y + roofH - 2;
      const wallH = h - (roofH - 2);
      m.fillStyle = '#090d1c'; m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#cca982'; m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      m.fillStyle = '#57361e';
      m.fillRect(x + 2, wallY + 2, 6, wallH - 4);
      m.fillRect(x + mainW - 6, wallY + 2, 6, wallH - 4);
      m.fillRect(x + w - 8, wallY + 2, 6, wallH - 4);
      m.fillRect(x + 2, wallY + 24, w - 4, 4);
      m.fillStyle = '#334155';
      m.fillRect(x + 2, y + h - 10, w - 4, 8);

      // Fenêtres ambrées
      [[x + 16, wallY + 14], [x + mainW + 12, wallY + 16]].forEach(([wx, wy]) => {
        m.fillStyle = 'rgba(251, 191, 36, 0.2)'; m.fillRect(wx - 4, wy - 4, 34, 26);
        m.fillStyle = '#4a2310';
        m.fillRect(wx - 4, wy, 4, 18); m.fillRect(wx + 26, wy, 4, 18);
        m.fillStyle = '#090d1c'; m.fillRect(wx - 1, wy - 1, 28, 20);
        m.fillStyle = '#f59e0b'; m.fillRect(wx, wy, 26, 18);
        m.fillStyle = '#fde047'; m.fillRect(wx + 2, wy + 2, 22, 13);
        m.fillStyle = '#3b2416';
        m.fillRect(wx + 12, wy, 2, 18); m.fillRect(wx, wy + 9, 26, 2);
      });

      // Porte d'entrée Taverne (accès Profil)
      const dx = x + 72;
      const dy = y + h - 36;
      m.fillStyle = '#090d1c'; m.fillRect(dx - 5, dy - 7, 40, 7);
      m.fillStyle = '#7a3c1c'; m.fillRect(dx - 4, dy - 6, 38, 5);
      m.fillStyle = '#090d1c'; m.fillRect(dx, dy, 30, 35);
      m.fillStyle = '#5c3318'; m.fillRect(dx + 2, dy + 2, 26, 32);
      m.fillStyle = '#f59e0b'; m.fillRect(dx + 7, dy + 6, 16, 10);
      m.fillStyle = '#fef08a'; m.fillRect(dx + 9, dy + 7, 12, 7);

      // Enseigne chope dorée suspendue
      m.fillStyle = '#1c1008';
      m.fillRect(x + w, wallY + 12, 14, 2);
      m.fillRect(x + w + 2, wallY + 14, 12, 14);
      m.fillStyle = '#92400e'; m.fillRect(x + w + 3, wallY + 15, 10, 12);
      m.fillStyle = '#facc15'; m.fillRect(x + w + 5, wallY + 18, 6, 7);
      m.fillStyle = '#fef9c3'; m.fillRect(x + w + 5, wallY + 17, 6, 2);

      drawSignPlate(m, x + Math.floor(mainW / 2), y + roofH - 12, 'TAVERNE', '#fbbf24', 76);
    }
  }

  function drawBoardStatic(m, bd) {
    if (bd.id === 'news') {
      // Panneau d'actualités du serveur : écran néon CLIGNOTANT pixel art Night City
      const pulse = Math.floor(animTime * 4) % 2 === 0;
      const ledColors = ['#22d3ee', '#ff2a85', '#facc15', '#4ade80'];
      const ledIdx = Math.floor(animTime * 5) % ledColors.length;
      const glowCol = pulse ? '#ff2a85' : '#22d3ee';

      m.fillStyle = 'rgba(0,0,0,0.52)';
      m.fillRect(bd.x + 2, bd.y + bd.h - 2, bd.w - 2, 6);
      // Poteaux acier
      m.fillStyle = '#0f172a';
      m.fillRect(bd.x + 8, bd.y + 34, 7, 20);
      m.fillRect(bd.x + bd.w - 15, bd.y + 34, 7, 20);
      m.fillStyle = '#475569';
      m.fillRect(bd.x + 9, bd.y + 34, 5, 19);
      m.fillRect(bd.x + bd.w - 14, bd.y + 34, 5, 19);

      // Halo clignotant autour du cadre
      m.fillStyle = pulse ? 'rgba(255, 42, 133, 0.24)' : 'rgba(34, 211, 238, 0.24)';
      m.fillRect(bd.x - 5, bd.y - 4, bd.w + 10, 44);

      // Cadre écran néon
      m.fillStyle = '#050816';
      m.fillRect(bd.x - 1, bd.y + 1, bd.w + 2, 36);
      m.fillStyle = glowCol;
      m.fillRect(bd.x, bd.y + 2, bd.w, 34);
      m.fillStyle = '#090e24';
      m.fillRect(bd.x + 3, bd.y + 5, bd.w - 6, 28);

      // Guirlande de LED clignotantes en haut du panneau
      for (let li = 0; li < 6; li++) {
        m.fillStyle = ledColors[(li + ledIdx) % ledColors.length];
        m.fillRect(bd.x + 6 + li * 12, bd.y + 7, 5, 3);
      }

      // Lignes d'actualités défilantes sur l'écran pixel art
      const scanShift = Math.floor(animTime * 10) % 12;
      m.fillStyle = '#38bdf8';
      m.fillRect(bd.x + 7, bd.y + 14, bd.w - 20 - (scanShift % 6), 3);
      m.fillStyle = '#facc15';
      m.fillRect(bd.x + 7, bd.y + 20, bd.w - 16, 3);
      m.fillStyle = '#4ade80';
      m.fillRect(bd.x + 7, bd.y + 26, bd.w - 26 + (scanShift % 8), 3);

      // Enseigne clignotante LIVE au sommet
      m.fillStyle = '#070b18';
      m.fillRect(bd.x + 2, bd.y - 16, bd.w - 4, 15);
      m.strokeStyle = glowCol;
      m.lineWidth = 1;
      m.strokeRect(bd.x + 2.5, bd.y - 15.5, bd.w - 5, 14);
      m.fillStyle = pulse ? '#fef08a' : '#67e8f9';
      m.font = 'bold 8px Silkscreen, monospace';
      m.textAlign = 'center';
      m.fillText(pulse ? 'ACTUS LIVE' : '* ACTUS *', bd.x + bd.w / 2, bd.y - 6);
      return;
    }

    if (bd.id === 'wall') {
      // Mur de Post-it & Graffitis 24h (briques nocturnes + post-its multicolores + graffiti néon)
      m.fillStyle = 'rgba(0,0,0,0.5)';
      m.fillRect(bd.x + 2, bd.y + bd.h - 2, bd.w - 2, 6);
      // Socle & mur de briques sombres
      m.fillStyle = '#090d1f';
      m.fillRect(bd.x - 1, bd.y + 2, bd.w + 2, bd.h - 4);
      m.fillStyle = '#1e2444';
      m.fillRect(bd.x + 1, bd.y + 4, bd.w - 2, bd.h - 8);
      // Joints de briques pixel art
      m.fillStyle = '#121730';
      for (let by = bd.y + 10; by < bd.y + bd.h - 6; by += 8) {
        m.fillRect(bd.x + 1, by, bd.w - 2, 1);
      }
      // Post-its colorés collés sur le mur
      const notes = [
        [8, 10, '#fef08a'], [22, 14, '#f472b6'], [38, 9, '#67e8f9'],
        [56, 12, '#4ade80'], [12, 26, '#fb923c'], [28, 30, '#c084fc'], [64, 26, '#fef08a']
      ];
      notes.forEach(([nx, ny, col]) => {
        m.fillStyle = 'rgba(0,0,0,0.45)';
        m.fillRect(bd.x + nx + 1, bd.y + ny + 1, 10, 10);
        m.fillStyle = col;
        m.fillRect(bd.x + nx, bd.y + ny, 10, 10);
        m.fillStyle = 'rgba(0,0,0,0.28)';
        m.fillRect(bd.x + nx + 2, bd.y + ny + 3, 6, 1);
        m.fillRect(bd.x + nx + 2, bd.y + ny + 6, 5, 1);
      });
      // Mini tag graffiti néon au centre-bas
      m.fillStyle = '#22d3ee';
      m.fillRect(bd.x + 42, bd.y + 25, 16, 4);
      m.fillStyle = '#ff2a85';
      m.fillRect(bd.x + 45, bd.y + 29, 12, 5);
      m.fillStyle = '#facc15';
      m.fillRect(bd.x + 48, bd.y + 34, 8, 3);
      // Enseigne MUR 24H au sommet
      m.fillStyle = '#070b18';
      m.fillRect(bd.x + 4, bd.y - 16, bd.w - 8, 14);
      m.strokeStyle = '#4ade80';
      m.lineWidth = 1;
      m.strokeRect(bd.x + 4.5, bd.y - 15.5, bd.w - 9, 13);
      m.fillStyle = '#4ade80';
      m.font = 'bold 8px Silkscreen, monospace';
      m.textAlign = 'center';
      m.fillText(bd.label, bd.x + bd.w / 2, bd.y - 6);
      return;
    }

    m.fillStyle = 'rgba(0,0,0,0.48)';
    m.fillRect(bd.x + 2, bd.y + bd.h - 2, bd.w - 2, 6);
    m.fillStyle = '#1f120b';
    m.fillRect(bd.x + 7, bd.y + 34, 7, 22);
    m.fillRect(bd.x + bd.w - 14, bd.y + 34, 7, 22);
    m.fillStyle = '#734a2d';
    m.fillRect(bd.x + 8, bd.y + 34, 5, 21);
    m.fillRect(bd.x + bd.w - 13, bd.y + 34, 5, 21);
    // Auvent protecteur agrandi
    m.fillStyle = '#0c1021';
    m.fillRect(bd.x - 4, bd.y - 2, bd.w + 8, 9);
    m.fillStyle = '#8a5836';
    m.fillRect(bd.x - 2, bd.y, bd.w + 4, 5);
    // Panneau d'affichage grand format
    m.fillStyle = '#5e3b22';
    m.fillRect(bd.x, bd.y + 6, bd.w, 32);
    m.fillStyle = '#141c38';
    m.fillRect(bd.x + 4, bd.y + 9, bd.w - 8, 26);
    // Affiches & parchemins agrandis bien lisibles
    m.fillStyle = '#f8fafc';
    m.fillRect(bd.x + 8, bd.y + 12, 17, 19);
    m.fillStyle = '#64748b';
    m.fillRect(bd.x + 10, bd.y + 15, 13, 2);
    m.fillRect(bd.x + 10, bd.y + 19, 11, 2);
    m.fillRect(bd.x + 10, bd.y + 23, 12, 2);
    m.fillStyle = bd.color;
    m.fillRect(bd.x + 29, bd.y + 12, 20, 14);
    m.fillStyle = '#fef08a';
    m.fillRect(bd.x + 53, bd.y + 13, 17, 17);
    m.fillStyle = '#0f172a';
    m.fillRect(bd.x + 55, bd.y + 17, 13, 2);
    m.fillRect(bd.x + 55, bd.y + 21, 10, 2);
    // Punaises rouges
    m.fillStyle = '#ef4444';
    m.fillRect(bd.x + 15, bd.y + 10, 3, 3);
    m.fillRect(bd.x + 38, bd.y + 10, 3, 3);
    m.fillRect(bd.x + 60, bd.y + 11, 3, 3);
    // Grande enseigne titre au sommet
    m.fillStyle = '#070b18';
    m.fillRect(bd.x + 4, bd.y - 16, bd.w - 8, 14);
    m.strokeStyle = bd.color;
    m.lineWidth = 1;
    m.strokeRect(bd.x + 4.5, bd.y - 15.5, bd.w - 9, 13);
    m.fillStyle = bd.color;
    m.font = 'bold 8px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(bd.label, bd.x + bd.w / 2, bd.y - 6);
  }

  // ==================== PODIUM REFAIT (PIERRE SOMBRE NÉON + COULEURS STRICTES : 1er MULTICOLORE, 2e ROUGE, 3e VIOLET) ====================
  function drawPodiumBaseStatic(m) {
    const px = PODIUM.x;
    const py = PODIUM.y;
    const pw = PODIUM.w;

    // Ombre portée & estrade en pierre sombre néon + tapis central
    m.fillStyle = 'rgba(4, 7, 18, 0.62)';
    m.fillRect(px - 6, py + 58, pw + 12, 14);

    // Grande dalle socle basse en pierre obsidienne
    m.fillStyle = '#070a18';
    m.fillRect(px - 2, py + 44, pw + 4, 26);
    m.fillStyle = '#161e3d';
    m.fillRect(px, py + 46, pw, 22);
    m.fillStyle = '#263466';
    m.fillRect(px + 2, py + 46, pw - 4, 3);
    // Tapis d'apparat sombre au centre de la marche basse
    m.fillStyle = '#3b0764';
    m.fillRect(px + 104, py + 50, 72, 18);
    m.fillStyle = '#581c87';
    m.fillRect(px + 108, py + 50, 64, 16);

    // Socle #2 (GAUCHE) — ROUGE (#ef4444 / #fca5a5)
    m.fillStyle = '#090b18';
    m.fillRect(px + 14, py + 22, 76, 30);
    m.fillStyle = '#450a0a';
    m.fillRect(px + 16, py + 24, 72, 26);
    m.fillStyle = '#991b1b';
    m.fillRect(px + 18, py + 26, 68, 22);
    m.fillStyle = '#ef4444';
    m.fillRect(px + 16, py + 24, 72, 4);
    m.fillStyle = '#fca5a5';
    m.fillRect(px + 18, py + 24, 68, 2);

    // Socle #1 (CENTRE, LE PLUS HAUT) — MULTICOLORE PRISMATIQUE (base sombre + bandes prismatiques)
    m.fillStyle = '#090b18';
    m.fillRect(px + 100, py + 10, 80, 42);
    m.fillStyle = '#111636';
    m.fillRect(px + 102, py + 12, 76, 38);
    m.fillStyle = '#1e2554';
    m.fillRect(px + 105, py + 16, 70, 32);
    const prism = ['#22d3ee', '#ff2a85', '#facc15', '#4ade80', '#a855f7'];
    for (let i = 0; i < 5; i++) {
      m.fillStyle = prism[i];
      m.fillRect(px + 102 + i * 15, py + 12, 16, 4);
    }

    // Socle #3 (DROITE) — VIOLET (#a855f7 / #d8b4fe)
    m.fillStyle = '#090b18';
    m.fillRect(px + 190, py + 26, 76, 26);
    m.fillStyle = '#2e1065';
    m.fillRect(px + 192, py + 28, 72, 22);
    m.fillStyle = '#6b21a8';
    m.fillRect(px + 194, py + 30, 68, 18);
    m.fillStyle = '#a855f7';
    m.fillRect(px + 192, py + 28, 72, 4);
    m.fillStyle = '#d8b4fe';
    m.fillRect(px + 194, py + 28, 68, 2);

    // Numéros 2, 1, 3 lisibles
    m.font = 'bold 10px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillStyle = '#fca5a5'; m.fillText('2', px + 52, py + 43);
    m.fillStyle = '#ffffff'; m.fillText('1', px + 140, py + 36);
    m.fillStyle = '#d8b4fe'; m.fillText('3', px + 228, py + 44);

    // Plaque frontale PODIUM
    m.fillStyle = '#070a18';
    m.fillRect(px + 84, py + 54, 112, 12);
    m.fillStyle = '#22d3ee';
    m.fillRect(px + 84, py + 54, 112, 1);
    m.fillStyle = '#fde047';
    m.font = 'bold 6px Silkscreen, monospace';
    m.fillText('TOP 3 MONDIAL', px + pw / 2, py + 62);
  }

  // Petit poussin jaune pixel art animé posé directement sur la tête du 1er !
  function drawPixelChickOnHead(c, headCenterX, headTopY) {
    // Sautillement léger toutes les ~2.4 s + clignement d'œil
    const hopWave = Math.sin(animTime * 4.8);
    const hopOffset = hopWave > 0.72 ? -Math.round((hopWave - 0.72) * 10) : 0;
    const blink = (Math.floor(animTime * 2.5) % 9) === 0;
    const x = Math.round(headCenterX) - 4;
    const y = Math.round(headTopY) - 8 + hopOffset;

    // Contour sombre 1px
    c.fillStyle = '#090d1c';
    c.fillRect(x, y + 1, 9, 7);
    c.fillRect(x + 2, y, 5, 8);
    // Petite houppe jaune
    c.fillStyle = '#fde047';
    c.fillRect(x + 3, y - 1, 2, 2);
    // Corps rond jaune poussin
    c.fillStyle = '#facc15';
    c.fillRect(x + 1, y + 2, 7, 5);
    c.fillStyle = '#fef08a';
    c.fillRect(x + 2, y + 1, 5, 4);
    // Ailes qui battent pendant le petit saut
    c.fillStyle = '#eab308';
    if (hopOffset < 0) {
      c.fillRect(x - 1, y + 2, 2, 2);
      c.fillRect(x + 8, y + 2, 2, 2);
    } else {
      c.fillRect(x + 1, y + 4, 2, 2);
      c.fillRect(x + 6, y + 4, 2, 2);
    }
    // Yeux (clignement)
    if (!blink) {
      c.fillStyle = '#0f172a';
      c.fillRect(x + 2, y + 3, 1, 1);
      c.fillRect(x + 6, y + 3, 1, 1);
    } else {
      c.fillStyle = '#b45309';
      c.fillRect(x + 2, y + 3, 1, 1);
      c.fillRect(x + 6, y + 3, 1, 1);
    }
    // Petit bec orange
    c.fillStyle = '#f97316';
    c.fillRect(x + 4, y + 4, 2, 2);
    // Petites pattes orange posées sur la tête
    c.fillStyle = '#ea580c';
    c.fillRect(x + 2, y + 7, 1, 1);
    c.fillRect(x + 6, y + 7, 1, 1);
  }

  // ==================== GRANDE FONTAINE CLASSIQUE VS GRANDE FONTAINE CYBER-CRISTAL (ONLINE) ====================
  function drawFountainBaseStatic(m) {
    const cx = FOUNTAIN.x;
    const cy = FOUNTAIN.y;
    m.fillStyle = 'rgba(4, 7, 18, 0.54)';
    m.fillRect(cx - 42, cy + 16, 84, 14);
    // Grand bassin extérieur en pierre sculptée
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 40, cy - 18, 80, 38);
    m.fillRect(cx - 34, cy - 24, 68, 50);
    m.fillStyle = '#6c7da3';
    m.fillRect(cx - 38, cy - 16, 76, 34);
    m.fillRect(cx - 32, cy - 22, 64, 46);
    m.fillStyle = '#9aaad0';
    m.fillRect(cx - 32, cy - 22, 64, 4);
    // Eau bleue lumineuse agrandie
    m.fillStyle = '#134e8a';
    m.fillRect(cx - 30, cy - 14, 60, 29);
    m.fillStyle = '#1d6fb8';
    m.fillRect(cx - 26, cy - 11, 52, 22);
    m.fillStyle = '#38bdf8';
    m.fillRect(cx - 20, cy - 8, 40, 14);
    // Haute colonne centrale à double vasque
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 9, cy - 38, 18, 40);
    m.fillStyle = '#7e90b8';
    m.fillRect(cx - 7, cy - 36, 14, 36);
    m.fillStyle = '#b4c4e8';
    m.fillRect(cx - 5, cy - 36, 5, 32);
    // Vasque basse
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 20, cy - 20, 40, 8);
    m.fillStyle = '#9aaad0';
    m.fillRect(cx - 18, cy - 19, 36, 6);
    m.fillStyle = '#38bdf8';
    m.fillRect(cx - 15, cy - 18, 30, 3);
    // Vasque haute
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 13, cy - 32, 26, 7);
    m.fillStyle = '#b4c4e8';
    m.fillRect(cx - 11, cy - 31, 22, 5);
    m.fillStyle = '#7dd3fc';
    m.fillRect(cx - 9, cy - 30, 18, 2);
  }

  function drawCyberFountainBaseStatic(m) {
    const cx = FOUNTAIN.x;
    const cy = FOUNTAIN.y;
    // Grande vasque octogonale néon obsidienne / cyan / magenta
    m.fillStyle = 'rgba(2, 4, 16, 0.74)';
    m.fillRect(cx - 46, cy + 16, 92, 16);
    m.fillStyle = '#06081a';
    m.fillRect(cx - 44, cy - 16, 88, 36);
    m.fillRect(cx - 34, cy - 26, 68, 56);
    m.fillStyle = '#1a224d';
    m.fillRect(cx - 42, cy - 14, 84, 32);
    m.fillRect(cx - 32, cy - 24, 64, 52);
    m.fillStyle = '#22d3ee';
    m.fillRect(cx - 32, cy - 24, 64, 3);
    m.fillRect(cx - 32, cy + 25, 64, 3);
    m.fillRect(cx - 42, cy - 14, 3, 32);
    m.fillRect(cx + 39, cy - 14, 3, 32);
    // Bassin plasma agrandi
    m.fillStyle = '#0e1740';
    m.fillRect(cx - 34, cy - 15, 68, 34);
    m.fillStyle = '#0891b2';
    m.fillRect(cx - 28, cy - 12, 56, 28);
    m.fillStyle = '#22d3ee';
    m.fillRect(cx - 20, cy - 8, 40, 20);
    // Socle réacteur central
    m.fillStyle = '#090d24';
    m.fillRect(cx - 12, cy - 9, 24, 18);
    m.fillStyle = '#ff2a85';
    m.fillRect(cx - 9, cy - 6, 18, 12);
    m.fillStyle = '#f8fafc';
    m.fillRect(cx - 4, cy - 3, 8, 6);
  }

  function drawCyberFountainAnimated(c) {
    const cx = FOUNTAIN.x;
    const cy = FOUNTAIN.y;
    // Halo énergétique cyan/magenta pulsant
    const pulse = 0.16 + Math.sin(animTime * 4) * 0.06;
    c.fillStyle = `rgba(34, 211, 238, ${pulse.toFixed(3)})`;
    c.fillRect(cx - 42, cy - 38, 84, 64);

    // Jets d'énergie lumineux partant du réacteur vers les 4 côtés
    const tick = Math.floor(animTime * 10);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + animTime * 1.4;
      const ox = Math.round(Math.cos(ang) * 18);
      const oy = Math.round(Math.sin(ang) * 11);
      c.fillStyle = i % 2 === 0 ? '#67e8f9' : '#f472b6';
      c.fillRect(cx + ox - 1, cy + oy - 12 - ((tick + i) % 4), 2, 10);
      c.fillStyle = '#ffffff';
      c.fillRect(cx + ox - 1, cy + oy - 14 - ((tick + i) % 4), 2, 2);
    }

    // Cristal cyber central flottant & rotatif (cyan <-> magenta)
    const bob = Math.round(Math.sin(animTime * 3.4) * 3);
    const rotW = 5 + Math.round(Math.abs(Math.cos(animTime * 2.2)) * 5);
    const cyC = cy - 26 + bob;

    // Ombre énergétique dans le bassin
    c.fillStyle = 'rgba(255, 42, 133, 0.35)';
    c.fillRect(cx - 6, cy - 2, 12, 4);

    // Cristal losange pixelisé
    c.fillStyle = '#06081a';
    c.fillRect(cx - rotW - 1, cyC - 6, rotW * 2 + 2, 12);
    c.fillRect(cx - Math.max(2, rotW - 3), cyC - 11, Math.max(4, (rotW - 3) * 2), 22);
    c.fillRect(cx - 2, cyC - 15, 4, 30);

    const isCyanPhase = Math.sin(animTime * 2.2) >= 0;
    c.fillStyle = isCyanPhase ? '#22d3ee' : '#ff2a85';
    c.fillRect(cx - rotW, cyC - 5, rotW * 2, 10);
    c.fillRect(cx - Math.max(1, rotW - 3), cyC - 10, Math.max(2, (rotW - 3) * 2), 20);
    c.fillRect(cx - 1, cyC - 14, 2, 28);

    // Facette secondaire contrastée + reflet blanc
    c.fillStyle = isCyanPhase ? '#a855f7' : '#22d3ee';
    c.fillRect(cx, cyC - 5, rotW, 10);
    c.fillStyle = '#ffffff';
    c.fillRect(cx - Math.max(1, Math.floor(rotW * 0.5)), cyC - 8, 2, 10);

    // Particules orbitales autour du cristal
    for (let k = 0; k < 4; k++) {
      const a = animTime * 2.8 + k * (Math.PI / 2);
      const px = Math.round(cx + Math.cos(a) * 18);
      const py = Math.round(cyC + Math.sin(a) * 6);
      c.fillStyle = k % 2 === 0 ? '#67e8f9' : '#f472b6';
      c.fillRect(px, py, 2, 2);
    }
  }

  // ==================== ARBRES AGRANDIS & VARIÉS (CACHE OFFSCREEN 60 FPS) & LAMPADAIRES HAUTS ====================
  function getTreeSprite(type, variant) {
    const key = `${type}_${variant}_${isPrivateLobby ? 1 : 0}`;
    if (treeSpriteCache.has(key)) return treeSpriteCache.get(key);
    const sp = createCacheCanvas(48, 56);
    const c = sp.getContext('2d');
    c.imageSmoothingEnabled = false;
    const x = 7;
    const y = 14;
    c.fillStyle = 'rgba(4, 8, 18, 0.48)';
    c.fillRect(x + 3, y + 32, 28, 8);
    c.fillStyle = '#1c1009';
    c.fillRect(x + 11, y + 20, 12, 16);
    c.fillStyle = isPrivateLobby ? '#26214a' : '#5c3822';
    c.fillRect(x + 12, y + 21, 10, 14);
    c.fillStyle = isPrivateLobby ? '#3e3578' : '#825233';
    c.fillRect(x + 13, y + 21, 4, 13);

    if (type === 'pine' || type === 'cypress') {
      const p = isPrivateLobby
        ? ['#070b21', '#141a47', '#1f286e', '#2d409e', '#38bdf8']
        : (variant % 2 === 0
            ? ['#071819', '#0f3636', '#19544f', '#27786c', '#43a893']
            : ['#091721', '#123142', '#1d4d61', '#2d7085', '#4c9db3']);
      const tiers = type === 'cypress'
        ? [{ ty: y - 12, w: 8, h: 10 }, { ty: y - 4, w: 14, h: 11 }, { ty: y + 5, w: 18, h: 11 }, { ty: y + 14, w: 20, h: 11 }]
        : [{ ty: y - 10, w: 10, h: 9 }, { ty: y - 2, w: 20, h: 11 }, { ty: y + 7, w: 28, h: 11 }, { ty: y + 15, w: 34, h: 11 }];
      tiers.forEach((tr) => {
        const lx = x + 17 - Math.floor(tr.w / 2);
        c.fillStyle = p[0]; c.fillRect(lx - 1, tr.ty + 2, tr.w + 2, tr.h);
        c.fillStyle = p[1]; c.fillRect(lx, tr.ty + 3, tr.w, tr.h - 2);
        c.fillStyle = p[2]; c.fillRect(lx + 2, tr.ty + 1, tr.w - 4, tr.h - 3);
        c.fillStyle = p[3]; c.fillRect(lx + 4, tr.ty + 1, Math.max(4, Math.floor(tr.w * 0.5)), 4);
        c.fillStyle = p[4]; c.fillRect(lx + 5, tr.ty + 1, Math.max(2, Math.floor(tr.w * 0.25)), 2);
      });
    } else if (type === 'blossom') {
      const p = isPrivateLobby
        ? ['#15082e', '#3c1369', '#6d28d9', '#a855f7', '#e9d5ff']
        : (variant % 2 === 0
            ? ['#240e24', '#5c234b', '#963b73', '#d96ba6', '#fbcfe8']
            : ['#1e1433', '#493178', '#7552b5', '#a985eb', '#e9d5ff']);
      c.fillStyle = p[0]; c.fillRect(x + 2, y - 4, 30, 28); c.fillRect(x - 1, y + 2, 36, 20);
      c.fillStyle = p[1]; c.fillRect(x, y + 3, 34, 18); c.fillRect(x + 4, y - 3, 26, 25);
      c.fillStyle = p[2]; c.fillRect(x + 3, y + 4, 28, 14); c.fillRect(x + 6, y - 2, 22, 19);
      c.fillStyle = p[3]; c.fillRect(x + 6, y, 16, 10); c.fillRect(x + 18, y + 5, 10, 6);
      c.fillStyle = p[4]; c.fillRect(x + 8, y, 7, 3); c.fillRect(x + 21, y + 6, 4, 2);
    } else if (type === 'willow') {
      const p = isPrivateLobby
        ? ['#061626', '#0e3654', '#165e8a', '#22d3ee', '#bae6fd']
        : ['#071c19', '#104037', '#1a6654', '#2e9478', '#6ee7b7'];
      c.fillStyle = p[0]; c.fillRect(x, y - 2, 34, 28);
      c.fillStyle = p[1]; c.fillRect(x + 2, y, 30, 24);
      c.fillStyle = p[2]; c.fillRect(x + 4, y, 26, 18);
      // Lianes tombantes pixel art
      for (let vx = x + 3; vx <= x + 29; vx += 4) {
        c.fillStyle = p[3]; c.fillRect(vx, y + 10, 2, 16);
        c.fillStyle = p[4]; c.fillRect(vx, y + 4, 2, 6);
      }
    } else {
      const palettes = isPrivateLobby
        ? [['#080d26', '#111c4d', '#1b2e7a', '#2644a8', '#38bdf8']]
        : [
            ['#091b18', '#123b31', '#1c5c49', '#2b8265', '#42ab84'],
            ['#0a1d1c', '#15423a', '#216657', '#328c74', '#4cb595'],
            ['#0d1e17', '#1a422e', '#286342', '#3a8758', '#56b076']
          ];
      const p = palettes[variant % palettes.length];
      c.fillStyle = p[0]; c.fillRect(x + 3, y - 4, 28, 28); c.fillRect(x, y + 2, 34, 20);
      c.fillStyle = p[1]; c.fillRect(x + 1, y + 3, 32, 18); c.fillRect(x + 5, y - 2, 24, 24);
      c.fillStyle = p[2]; c.fillRect(x + 3, y + 4, 28, 14); c.fillRect(x + 6, y - 1, 21, 18);
      c.fillStyle = p[3]; c.fillRect(x + 6, y + 1, 16, 10); c.fillRect(x + 18, y + 5, 9, 6);
      c.fillStyle = p[4]; c.fillRect(x + 8, y + 1, 8, 3); c.fillRect(x + 20, y + 6, 4, 2);
    }
    treeSpriteCache.set(key, sp);
    return sp;
  }

  function drawTree(c, t) {
    const sp = getTreeSprite(t.type || 'oak', t.variant || 0);
    const sc = t.scale || 1.35;
    const dw = Math.round(sp.width * sc);
    const dh = Math.round(sp.height * sc);
    c.drawImage(sp, Math.round(t.x - 7 * sc), Math.round(t.y - 14 * sc), dw, dh);
  }

  function drawLamp(c, l) {
    const x = l.x, y = l.y;
    // Lampadaire nettement plus haut & majestueux (+14 px de hauteur)
    c.fillStyle = 'rgba(0,0,0,0.48)';
    c.fillRect(x - 5, y + 1, 10, 4);
    c.fillStyle = '#0c1021';
    c.fillRect(x - 4, y - 2, 8, 4);
    c.fillRect(x - 2, y - 32, 4, 32);
    c.fillStyle = isPrivateLobby ? '#33417a' : '#475569';
    c.fillRect(x - 1, y - 31, 2, 30);
    // Grande tête de lanterne pixel art
    c.fillStyle = '#0c1021';
    c.fillRect(x - 6, y - 40, 12, 10);
    c.fillRect(x - 4, y - 43, 8, 3);
    c.fillRect(x - 1, y - 45, 2, 2);
    if (isPrivateLobby) {
      c.fillStyle = '#06b6d4';
      c.fillRect(x - 4, y - 38, 8, 7);
      c.fillStyle = '#67e8f9';
      c.fillRect(x - 3, y - 37, 6, 5);
    } else {
      c.fillStyle = '#f59e0b';
      c.fillRect(x - 4, y - 38, 8, 7);
      c.fillStyle = '#fef08a';
      c.fillRect(x - 3, y - 37, 6, 5);
    }
    c.fillStyle = '#ffffff';
    c.fillRect(x - 1, y - 36, 2, 2);
  }

  // ==================== FAUNE DISCRÈTE (POISSONS, GRENOUILLES, OISEAUX) ====================
  function drawFishAndRipples(c) {
    for (let i = 0; i < waterRipples.length; i++) {
      const rp = waterRipples[i];
      const prog = 1 - rp.life / rp.maxLife;
      const rad = Math.round(2 + prog * 6);
      const rx = Math.round(rp.x), ry = Math.round(rp.y);
      c.fillStyle = `rgba(186, 230, 253, ${((1 - prog) * 0.55).toFixed(2)})`;
      c.fillRect(rx - rad, ry - Math.round(rad * 0.5), rad * 2, 1);
      c.fillRect(rx - rad, ry + Math.round(rad * 0.5), rad * 2, 1);
    }
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      const fx = Math.round(riverCenterX(f.y) + f.ox * (riverHalfW(f.y) - 10));
      const fy = Math.round(f.y);
      if (isOnBridge(fx, fy)) continue;
      if (fx < cam.x - 16 || fx > cam.x + cam.viewW + 16 || fy < cam.y - 16 || fy > cam.y + cam.viewH + 16) continue;
      const wag = Math.sin(animTime * 8 + i * 2) > 0 ? 1 : -1;
      c.fillStyle = 'rgba(11, 34, 66, 0.55)';
      c.fillRect(fx - 2, fy - 2, 4, 6);
      c.fillStyle = f.color;
      c.globalAlpha = 0.55;
      c.fillRect(fx - 1, fy - 2, 3, 4);
      c.fillRect(fx - 1 + wag, f.vy > 0 ? fy - 4 : fy + 2, 2, 2);
      c.globalAlpha = 1;
    }
  }

  function drawFrogs(c) {
    for (let i = 0; i < frogs.length; i++) {
      const fr = frogs[i];
      const fx = Math.round(fr.x), fy = Math.round(fr.y - fr.hopZ);
      if (fx < cam.x - 12 || fx > cam.x + cam.viewW + 12 || fy < cam.y - 12 || fy > cam.y + cam.viewH + 12) continue;
      if (fr.hopZ > 0.5) {
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(Math.round(fr.x) - 2, Math.round(fr.y) + 1, 4, 2);
      }
      c.fillStyle = '#092418'; c.fillRect(fx - 3, fy - 2, 6, 4);
      c.fillStyle = '#22c55e'; c.fillRect(fx - 2, fy - 1, 4, 3);
      c.fillStyle = '#fde047'; c.fillRect(fr.facing > 0 ? fx : fx - 2, fy - 2, 2, 1);
    }
  }

  function drawBirds(c) {
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const bx = Math.round(b.x), by = Math.round(b.y);
      if (bx < cam.x - 16 || bx > cam.x + cam.viewW + 16 || by < cam.y - 16 || by > cam.y + cam.viewH + 16) continue;
      const flap = b.state === 'flying' ? (Math.sin(b.wingPhase) > 0 ? -2 : 1) : 0;
      c.fillStyle = '#090d1c'; c.fillRect(bx - 3, by - 2, 6, 4);
      c.fillStyle = b.pal.body; c.fillRect(bx - 2, by - 1, 4, 2);
      c.fillStyle = b.pal.wing;
      if (b.state === 'flying') {
        c.fillRect(bx - 4, by - 1 + flap, 2, 2);
        c.fillRect(bx + 2, by - 1 + flap, 2, 2);
      }
      c.fillStyle = '#facc15';
      c.fillRect(b.facing >= 0 ? bx + 2 : bx - 3, by - 1, 1, 1);
    }
  }

  // ==================== AURA / PETITE FLAMME PIXEL ART SUR LES PERSONNAGES (VILLAGE & ONLINE) ====================
  const AURA_VILLAGE_PALETTES = {
    au_cyan_halo:      { outer: '#0891b2', mid: '#22d3ee', core: '#e0f2fe', spark: '#67e8f9', style: 'halo' },
    au_emerald_sparks: { outer: '#15803d', mid: '#22c55e', core: '#dcfce7', spark: '#4ade80', style: 'orbs' },
    au_flame_crimson:  { outer: '#dc2626', mid: '#f97316', core: '#fef08a', spark: '#ef4444', style: 'flames' },
    au_frost_orbit:    { outer: '#0284c7', mid: '#38bdf8', core: '#f0f9ff', spark: '#bae6fd', style: 'orbs' },
    au_plasma_orbs:    { outer: '#7e22ce', mid: '#a855f7', core: '#e0f2fe', spark: '#22d3ee', style: 'orbs' },
    au_solar_crown:    { outer: '#d97706', mid: '#facc15', core: '#fef9c3', spark: '#fb923c', style: 'flames' },
    au_void_pulse:     { outer: '#1e1b4b', mid: '#ff2a85', core: '#22d3ee', spark: '#ff2a85', style: 'void' },
    au_prism_nova:     { outer: '#22d3ee', mid: '#ff2a85', core: '#fef08a', spark: '#4ade80', style: 'prism' }
  };
  const AURA_PRISM_COLS = ['#22d3ee', '#ff2a85', '#facc15', '#4ade80', '#a855f7'];

  function resolveVillageAuraPalette(auraId) {
    if (!auraId || typeof auraId !== 'string') return null;
    const base = AURA_VILLAGE_PALETTES[auraId];
    if (base) {
      if (base.style === 'prism') {
        const idx = Math.floor(animTime * 6) % AURA_PRISM_COLS.length;
        return {
          outer: AURA_PRISM_COLS[idx],
          mid: AURA_PRISM_COLS[(idx + 1) % AURA_PRISM_COLS.length],
          core: '#ffffff',
          spark: AURA_PRISM_COLS[(idx + 2) % AURA_PRISM_COLS.length],
          style: 'prism'
        };
      }
      return base;
    }
    if (window.ArcadaShop && typeof window.ArcadaShop.getItemById === 'function') {
      const item = window.ArcadaShop.getItemById(auraId);
      if (item && item.category === 'aura' && Array.isArray(item.colors)) {
        return {
          outer: item.colors[0] || '#22d3ee',
          mid: item.colors[1] || '#38bdf8',
          core: item.colors[2] || '#ffffff',
          spark: item.colors[1] || '#22d3ee',
          style: item.style || 'flames'
        };
      }
    }
    return null;
  }

  function drawCharacterAuraBack(c, x, y, auraId, bob) {
    const pal = resolveVillageAuraPalette(auraId);
    if (!pal) return;
    const fTick = Math.floor(animTime * 10);
    const flickerA = fTick & 1;
    const flickerB = (fTick + 1) % 3;

    // 1. Discret anneau d'aura lumineux au sol sous les pieds
    c.globalAlpha = 0.34;
    c.fillStyle = pal.outer;
    c.fillRect(x + 1, y + 19, 14, 3);
    c.globalAlpha = 0.55;
    c.fillStyle = pal.mid;
    c.fillRect(x + 2 + flickerA, y + 20, 12 - flickerA * 2, 1);
    c.globalAlpha = 1;

    // 2. Petites flammèches pixel art de fond qui ondulent autour de la silhouette
    const lH = 3 + (fTick % 3);
    const rH = 3 + ((fTick + 1) % 3);
    // Flanc gauche (derrière l'épaule)
    c.fillStyle = pal.outer;
    c.fillRect(x - 1, y + 14 - lH + bob, 3, lH + 2);
    c.fillStyle = pal.mid;
    c.fillRect(x, y + 15 - lH + bob, 2, Math.max(2, lH));
    // Flanc droit (derrière l'épaule)
    c.fillStyle = pal.outer;
    c.fillRect(x + 14, y + 14 - rH + bob, 3, rH + 2);
    c.fillStyle = pal.mid;
    c.fillRect(x + 14, y + 15 - rH + bob, 2, Math.max(2, rH));

    // Effet spécifique halo / néant : fines décharges pixel en haut-arrière
    if (pal.style === 'halo' || pal.style === 'void' || pal.style === 'prism') {
      c.globalAlpha = 0.72;
      c.fillStyle = pal.spark;
      c.fillRect(x + 2, y - 1 - flickerA + bob, 2, 1);
      c.fillRect(x + 12, y - 2 + (flickerB === 0 ? 0 : 1) + bob, 2, 1);
      c.globalAlpha = 1;
    }
  }

  function drawCharacterAuraFront(c, x, y, auraId, bob) {
    const pal = resolveVillageAuraPalette(auraId);
    if (!pal) return;
    const fTick = Math.floor(animTime * 11);
    const fStep = fTick % 4;
    const sway = fStep === 1 ? 1 : (fStep === 3 ? -1 : 0);
    const hover = Math.round(Math.sin(animTime * 5.2) * 1);

    // Petite flamme pixel art animée bien visible flottant au côté du personnage
    const fx = x + 15;
    const fy = y + 8 + bob + hover;
    // Base sombre / contour léger (pour ressortir sur tout fond)
    c.fillStyle = pal.outer;
    c.fillRect(fx, fy + 2, 4, 4);
    c.fillRect(fx + 1, fy + 1, 2, 5);
    // Pointe qui vacille
    c.fillRect(fx + 1 + (sway > 0 ? 1 : 0), fy - (fStep & 1), 2, 2);
    // Corps lumineux de la flamme
    c.fillStyle = pal.mid;
    c.fillRect(fx + 1, fy + 2, 2, 3);
    c.fillRect(fx + 1 + (sway < 0 ? 0 : 1), fy + 1, 1, 2);
    // Cœur brillant 1x2
    c.fillStyle = pal.core;
    c.fillRect(fx + 1, fy + 3, 2, 2);

    // Micro-braise qui s'élève en boucle au-dessus de la petite flamme
    const emberProg = (animTime * 1.65) % 1;
    const emberY = Math.round(fy - 1 - emberProg * 7);
    const emberX = fx + 1 + (Math.floor(animTime * 6) & 1);
    c.globalAlpha = Math.max(0.15, 1 - emberProg);
    c.fillStyle = pal.spark;
    c.fillRect(emberX, emberY, 1, 1);
    c.globalAlpha = 1;

    // 2e petite braise / orbe pixel en orbite douce devant le personnage
    const orbAng = animTime * 3.1;
    if (Math.sin(orbAng) > -0.15) {
      const ox = Math.round(x + 8 + Math.cos(orbAng) * 9);
      const oy = Math.round(y + 13 + bob + Math.sin(orbAng * 2) * 2);
      c.fillStyle = pal.mid;
      c.fillRect(ox - 1, oy, 2, 2);
      c.fillStyle = pal.core;
      c.fillRect(ox - 1, oy, 1, 1);
    }
  }

  // ==================== SPRITE RPG 16-BIT (SILHOUETTE HOMME / FEMME + TAILLE ENFANT/ÂGÉ + INSTRUMENTS) ====================
  function drawPixelCharacter(c, cx, cy, cfg, dir, walkFrame, isWalking, opts = null) {
    const scale = (opts && typeof opts.scale === 'number') ? opts.scale : 1.0;
    if (scale !== 1.0) {
      c.save();
      c.translate(Math.round(cx), Math.round(cy));
      c.scale(scale, scale);
      drawPixelCharacterInner(c, 0, 0, cfg, dir, walkFrame, isWalking, opts);
      c.restore();
      return;
    }
    drawPixelCharacterInner(c, cx, cy, cfg, dir, walkFrame, isWalking, opts);
  }

  function drawPixelCharacterInner(c, cx, cy, cfg, dir, walkFrame, isWalking, opts = null) {
    const seated = Boolean(opts && opts.seated);
    const act = (opts && opts.activityState) || 'village';
    const drinkPhase = (opts && opts.drinkPhase) || 0;
    const isFemale = Boolean(cfg && cfg.gender === 'female');
    const instrument = (opts && opts.instrument) || null;
    const rodDir = (opts && opts.rodDir) || 0;
    const auraId = (opts && opts.auraId) || null;

    const x = Math.round(cx) - 8;
    const y = Math.round(cy) - 20 + (seated ? 2 : 0);
    const skin = AVATAR_SKINS[(cfg.skin || 0) % AVATAR_SKINS.length] || AVATAR_SKINS[0];
    const hair = AVATAR_HAIR_COLORS[(cfg.hairColor || 0) % AVATAR_HAIR_COLORS.length] || AVATAR_HAIR_COLORS[0];
    const out = AVATAR_OUTFIT_COLORS[(cfg.outfitColor || 0) % AVATAR_OUTFIT_COLORS.length] || AVATAR_OUTFIT_COLORS[0];

    const isSide = dir === 'left' || dir === 'right';
    const faceSign = dir === 'left' ? -1 : 1;
    const step4 = (!seated && isWalking) ? (Math.floor(walkFrame) & 3) : 0;
    const bob = (step4 === 1 || step4 === 3) ? -1 : 0;

    if (!seated) {
      c.fillStyle = 'rgba(0, 0, 0, 0.45)';
      c.fillRect(x + 3, y + 20, 10, 3);
      c.fillRect(x + 4, y + 19, 8, 4);
    }

    if (auraId) {
      drawCharacterAuraBack(c, x, y, auraId, bob);
    }

    if (isSide) {
      const stride = step4 === 1 ? 2 : (step4 === 3 ? -2 : 0);
      const backLegX = x + 6 - stride * faceSign;
      const frontLegX = x + 6 + stride * faceSign;
      const capeBackX = dir === 'right' ? x + 1 : x + 9;

      if (cfg.outfit === 2) {
        c.fillStyle = '#0b0e1d'; c.fillRect(capeBackX, y + 11 + bob, 6, 9);
        c.fillStyle = out.sh;    c.fillRect(capeBackX + 1, y + 12 + bob, 4, 7);
      }

      const backArmX = x + 6 - stride * faceSign;
      c.fillStyle = '#0b0e1d'; c.fillRect(backArmX, y + 11 + bob, 4, 6);
      c.fillStyle = out.sh;    c.fillRect(backArmX + 1, y + 12 + bob, 2, 2);
      c.fillStyle = skin.sh;   c.fillRect(backArmX + 1, y + 14 + bob, 2, 2);

      if (seated) {
        const kneeX = dir === 'right' ? x + 8 : x + 4;
        c.fillStyle = '#0b0e1d'; c.fillRect(kneeX, y + 16, 4, 4);
        c.fillStyle = '#2d3748'; c.fillRect(kneeX + 1, y + 17, 2, 2);
      } else {
        c.fillStyle = '#0b0e1d'; c.fillRect(backLegX, y + 17, 4, 4);
        c.fillStyle = '#1f2937'; c.fillRect(backLegX + 1, y + 17, 2, 2);
        c.fillStyle = '#472d1b'; c.fillRect(backLegX + 1, y + 19, 2, 1);

        c.fillStyle = '#0b0e1d'; c.fillRect(frontLegX, y + 17, 4, 4);
        c.fillStyle = '#334155'; c.fillRect(frontLegX + 1, y + 17, 2, 2);
        c.fillStyle = '#6e472b'; c.fillRect(frontLegX + 1, y + 19, 2, 1);
      }

      // Torse (silhouette Femme légèrement cintrée + jupe/tunique évasée)
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 4, y + 10 + bob, 8, 8);
      if (isFemale) {
        c.fillRect(x + 3, y + 15 + bob, 10, 4);
      }
      c.fillStyle = out.base;
      c.fillRect(x + 5, y + 11 + bob, 6, 6);
      if (isFemale) {
        c.fillRect(x + 4, y + 15 + bob, 8, 3);
      }
      c.fillStyle = out.hi;
      c.fillRect(dir === 'right' ? x + 8 : x + 5, y + 11 + bob, 3, 4);
      c.fillStyle = out.sh;
      c.fillRect(dir === 'right' ? x + 5 : x + 8, y + 14 + bob, 3, 3);
      if (cfg.outfit === 0) {
        c.fillStyle = '#4a2e1b'; c.fillRect(x + 5, y + 15 + bob, 6, 1);
        c.fillStyle = '#facc15'; c.fillRect(dir === 'right' ? x + 9 : x + 5, y + 15 + bob, 2, 1);
      } else if (cfg.outfit === 3) {
        c.fillStyle = '#cbd5e1'; c.fillRect(x + 5, y + 11 + bob, 6, 3);
      }

      const frontArmX = x + 6 + stride * faceSign;
      c.fillStyle = '#0b0e1d'; c.fillRect(frontArmX, y + 11 + bob, 4, 6);
      c.fillStyle = out.hi;    c.fillRect(frontArmX + 1, y + 12 + bob, 2, 2);
      c.fillStyle = skin.base; c.fillRect(frontArmX + 1, y + 14 + bob, 2, 2);

      // Tête
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 3, y + 2 + bob, 10, 9);
      c.fillRect(x + 4, y + 1 + bob, 8, 11);
      c.fillStyle = skin.base; c.fillRect(x + 4, y + 2 + bob, 8, 8);
      c.fillStyle = skin.hi;   c.fillRect(dir === 'right' ? x + 7 : x + 4, y + 3 + bob, 5, 3);
      c.fillStyle = skin.sh;   c.fillRect(x + 4, y + 9 + bob, 8, 1);

      const eyeX = dir === 'right' ? x + 9 : x + 5;
      c.fillStyle = '#0f172a'; c.fillRect(eyeX, y + 6 + bob, 2, 2);
      c.fillStyle = '#ffffff'; c.fillRect(dir === 'right' ? eyeX + 1 : eyeX, y + 6 + bob, 1, 1);
      if (isFemale) {
        c.fillStyle = '#0f172a';
        c.fillRect(dir === 'right' ? eyeX - 1 : eyeX + 2, y + 5 + bob, 1, 1);
        c.fillStyle = 'rgba(244, 63, 94, 0.36)';
        c.fillRect(eyeX, y + 8 + bob, 2, 1);
      }

      if (cfg.hairStyle !== 5) {
        const backHairX = dir === 'right' ? x + 3 : x + 8;
        c.fillStyle = '#0b0e1d'; c.fillRect(x + 3, y + 1 + bob, 10, 4);
        c.fillStyle = hair.base;
        c.fillRect(x + 4, y + 1 + bob, 8, 4);
        c.fillRect(backHairX, y + 3 + bob, 5, isFemale ? 9 : 6);
        c.fillStyle = hair.hi; c.fillRect(x + 5, y + 1 + bob, 5, 2);
        c.fillStyle = hair.sh; c.fillRect(backHairX, y + (isFemale ? 10 : 7) + bob, 4, 2);
        if (cfg.hairStyle === 1) {
          c.fillStyle = hair.base;
          c.fillRect(x + 5, y - 1 + bob, 2, 2);
          c.fillRect(x + 8, y - 2 + bob, 2, 3);
        } else if (cfg.hairStyle === 2) {
          c.fillStyle = hair.base;
          c.fillRect(dir === 'right' ? x + 2 : x + 10, y + 5 + bob, 4, 8);
        } else if (cfg.hairStyle === 3) {
          const tailX = dir === 'right' ? x + 1 : x + 12;
          c.fillStyle = '#0b0e1d'; c.fillRect(tailX, y + 3 + bob, 3, 7);
          c.fillStyle = hair.base; c.fillRect(tailX + 1, y + 4 + bob, 2, 5);
        } else if (cfg.hairStyle === 4) {
          c.fillStyle = hair.base; c.fillRect(x + 2, y + 1 + bob, 12, 4);
        }
      }

      drawAccessorySide(c, x, y, bob, cfg, dir, eyeX);
    } else {
      const isBack = dir === 'up';
      const leftFootY = step4 === 1 ? -1 : (step4 === 3 ? 1 : 0);
      const rightFootY = step4 === 3 ? -1 : (step4 === 1 ? 1 : 0);
      const armSwingL = step4 === 1 ? 1 : (step4 === 3 ? -1 : 0);
      const armSwingR = -armSwingL;

      if (cfg.outfit === 2 && !isBack) {
        c.fillStyle = '#0b0e1d'; c.fillRect(x + 1, y + 11 + bob, 14, 9);
        c.fillStyle = out.sh;    c.fillRect(x + 2, y + 12 + bob, 12, 7);
      }

      if (seated) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 4, y + 16, 3, 4);
        c.fillRect(x + 9, y + 16, 3, 4);
        c.fillStyle = '#2d3748';
        c.fillRect(x + 5, y + 17, 2, 2);
        c.fillRect(x + 9, y + 17, 2, 2);
      } else {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 3, y + 17 + leftFootY, 4, 4);
        c.fillRect(x + 9, y + 17 + rightFootY, 4, 4);
        c.fillStyle = '#2d3748';
        c.fillRect(x + 4, y + 17 + leftFootY, 2, 2);
        c.fillRect(x + 10, y + 17 + rightFootY, 2, 2);
        c.fillStyle = '#5c3c24';
        c.fillRect(x + 4, y + 19 + leftFootY, 2, 1);
        c.fillRect(x + 10, y + 19 + rightFootY, 2, 1);
      }

      // Torse Homme vs Femme
      c.fillStyle = '#0b0e1d';
      if (isFemale) {
        c.fillRect(x + 4, y + 10 + bob, 8, 6);
        c.fillRect(x + 2, y + 15 + bob, 12, 4);
        c.fillStyle = out.base;
        c.fillRect(x + 5, y + 11 + bob, 6, 4);
        c.fillRect(x + 3, y + 15 + bob, 10, 3);
        c.fillStyle = out.hi;
        c.fillRect(x + 5, y + 11 + bob, 6, 2);
        c.fillStyle = out.sh;
        c.fillRect(x + 3, y + 17 + bob, 10, 1);
      } else {
        c.fillRect(x + 3, y + 10 + bob, 10, 8);
        c.fillStyle = out.base; c.fillRect(x + 4, y + 11 + bob, 8, 6);
        c.fillStyle = out.hi;   c.fillRect(x + 4, y + 11 + bob, 8, 2);
        c.fillStyle = out.sh;   c.fillRect(x + 4, y + 15 + bob, 8, 2);
      }

      if (!isBack) {
        if (cfg.outfit === 0) {
          c.fillStyle = '#4a2e1b'; c.fillRect(x + 4, y + 15 + bob, 8, 1);
          c.fillStyle = '#facc15'; c.fillRect(x + 7, y + 15 + bob, 2, 1);
        } else if (cfg.outfit === 1 || cfg.outfit === 5) {
          c.fillStyle = '#f8fafc'; c.fillRect(x + 7, y + 11 + bob, 2, 5);
        } else if (cfg.outfit === 3) {
          c.fillStyle = '#e2e8f0'; c.fillRect(x + 4, y + 11 + bob, 8, 2);
          c.fillStyle = '#94a3b8'; c.fillRect(x + 5, y + 13 + bob, 6, 3);
          c.fillStyle = '#facc15'; c.fillRect(x + 7, y + 12 + bob, 2, 2);
        } else if (cfg.outfit === 4) {
          c.fillStyle = '#f8fafc';
          c.fillRect(x + 6, y + 12 + bob, 1, 2);
          c.fillRect(x + 9, y + 12 + bob, 1, 2);
        }
      }

      // Bras
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 1, y + 11 + bob + armSwingL, 3, 6);
      c.fillRect(x + 12, y + 11 + bob + armSwingR, 3, 6);
      c.fillStyle = out.base;
      c.fillRect(x + 2, y + 11 + bob + armSwingL, 2, 3);
      c.fillRect(x + 12, y + 11 + bob + armSwingR, 2, 3);
      c.fillStyle = skin.base;
      c.fillRect(x + 2, y + 14 + bob + armSwingL, 2, 2);
      c.fillRect(x + 12, y + 14 + bob + armSwingR, 2, 2);

      if (cfg.outfit === 2 && isBack) {
        c.fillStyle = '#0b0e1d'; c.fillRect(x + 2, y + 10 + bob, 12, 10);
        c.fillStyle = out.base;  c.fillRect(x + 3, y + 11 + bob, 10, 8);
        c.fillStyle = out.hi;    c.fillRect(x + 4, y + 11 + bob, 8, 2);
      }

      // Tête
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 2, y + 2 + bob, 12, 9);
      c.fillRect(x + 3, y + 1 + bob, 10, 11);
      c.fillStyle = skin.base; c.fillRect(x + 3, y + 2 + bob, 10, 8);
      c.fillStyle = skin.hi;   c.fillRect(x + 4, y + 3 + bob, 8, 3);
      c.fillStyle = skin.sh;   c.fillRect(x + 3, y + 9 + bob, 10, 1);

      if (!isBack) {
        c.fillStyle = '#0f172a';
        c.fillRect(x + 5, y + 6 + bob, 2, 2);
        c.fillRect(x + 9, y + 6 + bob, 2, 2);
        c.fillStyle = '#ffffff';
        c.fillRect(x + 5, y + 6 + bob, 1, 1);
        c.fillRect(x + 9, y + 6 + bob, 1, 1);
        if (isFemale) {
          c.fillStyle = '#0f172a';
          c.fillRect(x + 4, y + 5 + bob, 1, 1);
          c.fillRect(x + 11, y + 5 + bob, 1, 1);
          c.fillStyle = 'rgba(244, 63, 94, 0.42)';
          c.fillRect(x + 4, y + 8 + bob, 2, 1);
          c.fillRect(x + 10, y + 8 + bob, 2, 1);
        } else {
          c.fillStyle = 'rgba(244, 63, 94, 0.24)';
          c.fillRect(x + 4, y + 8 + bob, 1, 1);
          c.fillRect(x + 11, y + 8 + bob, 1, 1);
        }
      }

      if (cfg.hairStyle !== 5) {
        c.fillStyle = '#0b0e1d'; c.fillRect(x + 2, y + 1 + bob, 12, 4);
        c.fillStyle = hair.base; c.fillRect(x + 3, y + 1 + bob, 10, 4);
        c.fillStyle = hair.hi;   c.fillRect(x + 4, y + 1 + bob, 6, 2);
        c.fillStyle = hair.sh;   c.fillRect(x + 3, y + 4 + bob, 10, 1);

        if (isBack) {
          c.fillStyle = hair.base; c.fillRect(x + 3, y + 3 + bob, 10, isFemale ? 9 : 6);
          c.fillStyle = hair.sh;   c.fillRect(x + 3, y + (isFemale ? 10 : 8) + bob, 10, 2);
        } else if (isFemale && cfg.hairStyle !== 1) {
          // Mèches latérales féminines douces
          c.fillStyle = hair.base;
          c.fillRect(x + 2, y + 4 + bob, 2, 6);
          c.fillRect(x + 12, y + 4 + bob, 2, 6);
        }

        if (cfg.hairStyle === 1) {
          c.fillStyle = hair.base;
          c.fillRect(x + 4, y - 1 + bob, 2, 2);
          c.fillRect(x + 7, y - 2 + bob, 2, 3);
          c.fillRect(x + 10, y - 1 + bob, 2, 2);
        } else if (cfg.hairStyle === 2) {
          c.fillStyle = hair.base;
          c.fillRect(x + 2, y + 4 + bob, 2, 8);
          c.fillRect(x + 12, y + 4 + bob, 2, 8);
        } else if (cfg.hairStyle === 3) {
          c.fillStyle = '#0b0e1d'; c.fillRect(x + 12, y + 2 + bob, 4, 7);
          c.fillStyle = hair.base; c.fillRect(x + 13, y + 3 + bob, 2, 5);
        } else if (cfg.hairStyle === 4) {
          c.fillStyle = '#0b0e1d'; c.fillRect(x + 1, y + 1 + bob, 14, 5);
          c.fillStyle = hair.base; c.fillRect(x + 2, y + 1 + bob, 12, 4);
          c.fillStyle = hair.hi;   c.fillRect(x + 3, y + 2 + bob, 4, 1);
        }
      }

      drawAccessoryFront(c, x, y, bob, cfg, isBack);
    }

    // Instruments de musique (3 PNJ musiciens de la Place Centrale)
    if (instrument === 'guitar') {
      const strum = Math.sin(animTime * 9 + drinkPhase) > 0 ? 1 : 0;
      c.fillStyle = '#1c1008'; c.fillRect(x + 2, y + 13, 12, 5);
      c.fillStyle = '#d97706'; c.fillRect(x + 3, y + 13, 6, 5);
      c.fillStyle = '#fef08a'; c.fillRect(x + 5, y + 14, 2, 2);
      c.fillStyle = '#78350f'; c.fillRect(x + 9, y + 12 + strum, 6, 2);
      c.fillStyle = '#facc15'; c.fillRect(x + 14, y + 11 + strum, 2, 3);
    } else if (instrument === 'synth') {
      const tap = Math.sin(animTime * 11 + drinkPhase) > 0 ? -1 : 0;
      c.fillStyle = '#090d1c'; c.fillRect(x + 1, y + 13 + tap, 14, 5);
      c.fillStyle = '#a855f7'; c.fillRect(x + 2, y + 14 + tap, 12, 3);
      c.fillStyle = '#f8fafc';
      for (let kx = 3; kx <= 11; kx += 2) c.fillRect(x + kx, y + 15 + tap, 1, 2);
      c.fillStyle = '#22d3ee'; c.fillRect(x + 3, y + 14 + tap, 3, 1);
    } else if (instrument === 'drums') {
      const beat = Math.sin(animTime * 10 + drinkPhase) > 0 ? -1 : 0;
      c.fillStyle = '#1c1008'; c.fillRect(x + 2, y + 15, 12, 7);
      c.fillStyle = '#b45309'; c.fillRect(x + 3, y + 16, 10, 5);
      c.fillStyle = '#fef3c7'; c.fillRect(x + 4, y + 15, 8, 2);
      c.fillStyle = '#facc15';
      c.fillRect(x + 4, y + 13 + beat, 2, 2);
      c.fillRect(x + 10, y + 13 - beat, 2, 2);
    }

    // Canne à pêche pixel art (PNJ pêcheurs)
    if (act === 'fishing' && rodDir !== 0) {
      const tipX = rodDir > 0 ? x + 28 : x - 12;
      const tipY = y + 6;
      const startX = rodDir > 0 ? x + 12 : x + 4;
      const startY = y + 14;
      c.fillStyle = '#9c663e';
      for (let s = 0; s < 6; s++) {
        const px = Math.round(startX + (tipX - startX) * (s / 5));
        const py = Math.round(startY + (tipY - startY) * (s / 5));
        c.fillRect(px, py, 2, 2);
      }
      const bobberY = y + 20 + Math.round(Math.sin(animTime * 3 + drinkPhase) * 1);
      c.fillStyle = 'rgba(226, 232, 240, 0.55)';
      c.fillRect(tipX, tipY + 1, 1, bobberY - tipY);
      c.fillStyle = '#ef4444';
      c.fillRect(tipX - 1, bobberY, 3, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(tipX - 1, bobberY + 2, 3, 1);
    }

    // Objets contextuels (tchat, console, livre, chope)
    if (act === 'chatting') {
      const px = dir === 'left' ? x + 2 : (dir === 'right' ? x + 10 : x + 6);
      const py = y + 11 + bob;
      c.fillStyle = 'rgba(56, 189, 248, 0.25)'; c.fillRect(px - 3, py - 3, 10, 11);
      c.fillStyle = '#0b0f20'; c.fillRect(px, py, 5, 7);
      c.fillStyle = '#38bdf8'; c.fillRect(px + 1, py + 1, 3, 5);
      const dotStep = Math.floor(animTime * 4) % 3;
      c.fillStyle = '#0b1026'; c.fillRect(x + 11, y - 3, 11, 6);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i === dotStep ? '#fef08a' : '#38bdf8';
        c.fillRect(x + 13 + i * 3, y - 1, 2, 2);
      }
    } else if (act === 'playing') {
      const gx = x + 3, gy = y + 12;
      c.fillStyle = '#090d1c'; c.fillRect(gx, gy, 10, 6);
      c.fillStyle = '#475569'; c.fillRect(gx + 1, gy + 1, 8, 4);
      const scrCols = ['#38bdf8', '#4ade80', '#facc15', '#ff2b85'];
      c.fillStyle = scrCols[Math.floor(animTime * 5) % scrCols.length];
      c.fillRect(gx + 3, gy + 1, 4, 3);
    } else if (act === 'browsing' || act === 'reading') {
      const mx = x + 2, my = y + 12 + bob;
      c.fillStyle = '#3b2416'; c.fillRect(mx, my, 12, 7);
      c.fillStyle = '#fef3c7'; c.fillRect(mx + 1, my + 1, 10, 5);
      c.fillStyle = '#64748b'; c.fillRect(mx + 2, my + 2, 3, 1); c.fillRect(mx + 7, my + 3, 3, 1);
    } else if (act === 'drinking') {
      const lift = Math.sin(animTime * 1.4 + drinkPhase) > 0.72 ? -3 : 0;
      const cxMug = x + 11, cyMug = y + 12 + lift;
      c.fillStyle = '#1c1008'; c.fillRect(cxMug, cyMug, 5, 6);
      c.fillStyle = '#b45309'; c.fillRect(cxMug + 1, cyMug + 2, 3, 3);
      c.fillStyle = '#fef9c3'; c.fillRect(cxMug + 1, cyMug + 1, 3, 2);
    }

    if (auraId) {
      drawCharacterAuraFront(c, x, y, auraId, bob);
    }
  }

  function drawAccessorySide(c, x, y, bob, cfg, dir, eyeX) {
    if (cfg.accessory === 1) {
      c.fillStyle = '#0b0e1d'; c.fillRect(x + 3, y - 1 + bob, 10, 4);
      c.fillStyle = '#ef4444'; c.fillRect(x + 4, y + bob, 8, 3);
      c.fillStyle = '#f8fafc'; c.fillRect(dir === 'right' ? x + 9 : x + 1, y + 2 + bob, 6, 1);
    } else if (cfg.accessory === 2) {
      c.fillStyle = '#0f172a'; c.fillRect(eyeX - 1, y + 5 + bob, 4, 3);
      c.fillStyle = '#38bdf8'; c.fillRect(eyeX, y + 6 + bob, 3, 2);
    } else if (cfg.accessory === 3) {
      c.fillStyle = '#713f12'; c.fillRect(x + 4, y - 3 + bob, 8, 4);
      c.fillStyle = '#facc15'; c.fillRect(x + 5, y - 2 + bob, 6, 3);
      c.fillRect(x + 5, y - 4 + bob, 2, 2); c.fillRect(x + 9, y - 4 + bob, 2, 2);
    } else if (cfg.accessory === 4) {
      c.fillStyle = '#0b0e1d'; c.fillRect(x + 6, y + 4 + bob, 4, 5);
      c.fillStyle = '#ec4899'; c.fillRect(x + 7, y + 5 + bob, 2, 3); c.fillRect(x + 6, y + bob, 4, 1);
    } else if (cfg.accessory === 5) {
      c.fillStyle = '#22c55e'; c.fillRect(x + 4, y + 3 + bob, 8, 2);
    }
  }

  function drawAccessoryFront(c, x, y, bob, cfg, isBack) {
    if (cfg.accessory === 1) {
      c.fillStyle = '#0b0e1d'; c.fillRect(x + 2, y - 1 + bob, 12, 4);
      c.fillStyle = '#ef4444'; c.fillRect(x + 3, y + bob, 10, 3);
      if (!isBack) { c.fillStyle = '#f8fafc'; c.fillRect(x + 3, y + 2 + bob, 10, 1); }
    } else if (cfg.accessory === 2 && !isBack) {
      c.fillStyle = '#0f172a'; c.fillRect(x + 4, y + 5 + bob, 8, 3);
      c.fillStyle = '#38bdf8'; c.fillRect(x + 4, y + 6 + bob, 3, 2); c.fillRect(x + 9, y + 6 + bob, 3, 2);
    } else if (cfg.accessory === 3) {
      c.fillStyle = '#713f12'; c.fillRect(x + 3, y - 3 + bob, 10, 4);
      c.fillStyle = '#facc15'; c.fillRect(x + 4, y - 2 + bob, 8, 3);
      c.fillRect(x + 4, y - 4 + bob, 2, 2); c.fillRect(x + 7, y - 4 + bob, 2, 2); c.fillRect(x + 10, y - 4 + bob, 2, 2);
      c.fillStyle = '#ff1b7c'; c.fillRect(x + 7, y - 1 + bob, 2, 1);
    } else if (cfg.accessory === 4) {
      c.fillStyle = '#0b0e1d'; c.fillRect(x + 1, y + 4 + bob, 3, 5); c.fillRect(x + 12, y + 4 + bob, 3, 5);
      c.fillStyle = '#ec4899'; c.fillRect(x + 2, y + 5 + bob, 2, 3); c.fillRect(x + 12, y + 5 + bob, 2, 3);
      c.fillRect(x + 3, y + bob, 10, 1);
    } else if (cfg.accessory === 5) {
      c.fillStyle = '#22c55e'; c.fillRect(x + 3, y + 3 + bob, 10, 2);
    }
  }

  function drawNameAndBadges(c, cx, yBase, username, isSelf, accentColor, isMulticolor = false) {
    const label = String(username || 'INVITÉ').slice(0, 15);
    c.font = 'bold 6px Silkscreen, monospace';
    c.textAlign = 'center';

    const isAdmin = window.ArcadaAuth && window.ArcadaAuth.isAdmin(label);
    const spBadge = window.ArcadaAuth && window.ArcadaAuth.getSpecialBadgeInfo
      ? window.ArcadaAuth.getSpecialBadgeInfo(label)
      : null;

    const tw = Math.ceil(c.measureText(label).width);
    const extraW = (isAdmin ? 9 : 0) + (spBadge ? 9 : 0);
    const boxW = tw + extraW + 8;
    const bx = Math.round(cx - boxW / 2);

    c.fillStyle = 'rgba(7, 11, 26, 0.90)';
    c.fillRect(bx, yBase - 8, boxW, 10);
    if (isMulticolor) {
      const prism = ['#22d3ee', '#ff2a85', '#facc15', '#4ade80', '#a855f7'];
      const segW = Math.max(4, Math.ceil(boxW / 5));
      for (let i = 0; i < 5; i++) {
        c.fillStyle = prism[(i + Math.floor(animTime * 4)) % prism.length];
        c.fillRect(bx + i * segW, yBase + 2, Math.min(segW, bx + boxW - (bx + i * segW)), 1);
      }
    } else {
      c.fillStyle = accentColor || (isSelf ? '#4ade80' : '#38bdf8');
      c.fillRect(bx, yBase + 2, boxW, 1);
    }

    let cursorX = bx + 4;
    if (isAdmin) {
      const cols = ['#facc15', '#ff1b7c', '#38bdf8', '#4ade80'];
      c.fillStyle = cols[Math.floor(animTime * 4) % cols.length];
      c.fillRect(cursorX + 2, yBase - 7, 2, 6);
      c.fillRect(cursorX, yBase - 5, 6, 2);
      cursorX += 9;
    }
    if (spBadge) {
      const badgeColor = spBadge.id === 'collaborator' ? '#38bdf8'
        : (spBadge.id === 'cheater' ? '#f43f5e' : (spBadge.id === 'lafouine' ? '#22d3ee' : '#f97316'));
      c.fillStyle = badgeColor; c.fillRect(cursorX, yBase - 6, 6, 5);
      c.fillStyle = spBadge.id === 'lafouine' ? '#a855f7' : '#0b1026';
      c.fillRect(cursorX + 2, yBase - 5, 2, 3);
      cursorX += 9;
    }

    c.textAlign = 'left';
    c.fillStyle = isSelf ? '#bef264' : (accentColor || '#f8fafc');
    c.fillText(label, cursorX, yBase - 1);
  }

  function drawHostCrownAbove(c, cx, yNameBase) {
    const bob = Math.round(Math.sin(animTime * 4.2) * 1);
    const x = Math.round(cx) - 5;
    const y = Math.round(yNameBase) - 18 + bob;
    c.fillStyle = '#070b18'; c.fillRect(x - 1, y + 1, 12, 8); c.fillRect(x + 3, y - 1, 4, 3);
    c.fillStyle = '#facc15';
    c.fillRect(x, y + 1, 2, 2); c.fillRect(x + 4, y, 2, 3); c.fillRect(x + 8, y + 1, 2, 2);
    c.fillRect(x, y + 3, 10, 4);
    c.fillStyle = '#ca8a04'; c.fillRect(x, y + 7, 10, 1);
    c.fillStyle = '#ff1b7c'; c.fillRect(x + 4, y + 4, 2, 2);
  }

  function drawSpeechBubble(c, worldX, worldY, text, opts = {}) {
    if (!text || !canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const p = Math.max(2, Math.round(2 * dpr)); // unité pixel nette
    const sx = Math.round((worldX - cam.x) * cam.scale);
    const sy = Math.round((worldY - cam.y) * cam.scale);
    if (sx < -260 * dpr || sx > canvas.width + 260 * dpr || sy < -160 * dpr || sy > canvas.height + 160 * dpr) return;

    c.save();
    c.imageSmoothingEnabled = false;
    // Police pixel art du site ("Pixelify Sans") à taille écran native nette : vraies minuscules & vrais "i" avec point, zéro "I" forcé
    const fontSize = Math.max(12, Math.round(14 * dpr));
    const lineH = Math.round(fontSize * 1.28);
    c.font = `500 ${fontSize}px "Pixelify Sans", monospace`;
    c.textBaseline = 'alphabetic';
    c.textAlign = 'center';

    const maxW = Math.round(240 * dpr);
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

    let textW = Math.round(64 * dpr);
    for (let i = 0; i < lines.length; i++) {
      textW = Math.max(textW, Math.ceil(c.measureText(lines[i]).width));
    }
    const padX = Math.round(11 * dpr);
    const padY = Math.round(8 * dpr);
    const w = Math.ceil((textW + padX * 2) / p) * p;
    const h = Math.ceil((lines.length * lineH + padY * 2 - Math.round(2 * dpr)) / p) * p;

    const headOffset = Math.round(42 * cam.scale);
    const margin = Math.round(10 * dpr);
    const bx = Math.max(margin, Math.min(canvas.width - w - margin, Math.round(sx - w / 2)));
    const by = Math.max(margin, Math.round(sy - headOffset - h - p * 3));

    const borderCol = opts.borderCol || '#22d3ee';
    const bgCol = opts.bgCol || '#0b1028';
    const textCol = opts.textCol || '#f8fafc';

    // Ombre portée pixel art stricte (zéro arrondi)
    c.fillStyle = 'rgba(4, 6, 18, 0.82)';
    c.fillRect(bx + p, by + p * 2, w + p, h + p);

    // Double cadre carré 100 % pixel art (contour noir extérieur + bordure néon intérieure)
    c.fillStyle = '#050816';
    c.fillRect(bx - p * 2, by - p * 2, w + p * 4, h + p * 4);
    c.fillStyle = borderCol;
    c.fillRect(bx - p, by - p, w + p * 2, h + p * 2);
    c.fillStyle = bgCol;
    c.fillRect(bx, by, w, h);

    // Fin reflet supérieur 16-bit
    c.fillStyle = 'rgba(255, 255, 255, 0.12)';
    c.fillRect(bx, by, w, p);

    // Pointe pixel art en escalier 3 marches (zéro arrondi)
    const tipX = Math.max(bx + p * 4, Math.min(bx + w - p * 4, Math.round(sx / p) * p));
    c.fillStyle = '#050816';
    c.fillRect(tipX - p * 3, by + h + p, p * 6, p);
    c.fillRect(tipX - p * 2, by + h + p * 2, p * 4, p);
    c.fillRect(tipX - p, by + h + p * 3, p * 2, p);
    c.fillStyle = borderCol;
    c.fillRect(tipX - p * 2, by + h + p, p * 4, p);
    c.fillRect(tipX - p, by + h + p * 2, p * 2, p);
    c.fillStyle = bgCol;
    c.fillRect(tipX - p * 2, by + h, p * 4, p);
    c.fillRect(tipX - p, by + h + p, p * 2, p);

    // Texte pixel art centré avec micro-ombre nette
    const cxTxt = Math.round(bx + w / 2);
    const firstBaseY = Math.round(by + padY + fontSize * 0.84);
    for (let idx = 0; idx < lines.length; idx++) {
      const ly = firstBaseY + idx * lineH;
      c.fillStyle = '#050816';
      c.fillText(lines[idx], cxTxt + Math.round(dpr), ly + Math.round(dpr));
      c.fillStyle = textCol;
      c.fillText(lines[idx], cxTxt, ly);
    }
    c.restore();
  }

  // ==================== PODIUM TOP 3 MONDIAL (ANIMATION PRISMATIQUE + POUSSIN SUR LE 1er) ====================
  async function hydrateAvatarConfigs(userIds) {
    if (!window.ArcadaAuth || typeof window.ArcadaAuth.getProfilesAvatarConfigs !== 'function') return;
    const missing = userIds.filter((uid) => uid && !profileAvatarRequested.has(String(uid)));
    if (!missing.length) return;
    missing.forEach((uid) => profileAvatarRequested.add(String(uid)));
    try {
      const map = await window.ArcadaAuth.getProfilesAvatarConfigs(missing);
      Object.keys(map).forEach((uid) => profileAvatarCache.set(uid, map[uid]));
      siteActivityPlayers.forEach((sp) => {
        if (sp.userId && map[sp.userId]) {
          if (map[sp.userId].avatar_config) {
            sp.cfg = normalizeAvatarCfg(map[sp.userId].avatar_config, sp.username);
          }
          if (map[sp.userId].equipped_cosmetics && map[sp.userId].equipped_cosmetics.aura) {
            sp.auraId = map[sp.userId].equipped_cosmetics.aura;
          }
        }
      });
      remotePlayers.forEach((rp) => {
        if (rp.userId && map[rp.userId]) {
          if (!rp.auraId && map[rp.userId].equipped_cosmetics && map[rp.userId].equipped_cosmetics.aura) {
            rp.auraId = map[rp.userId].equipped_cosmetics.aura;
          }
        }
      });
    } catch (_) {}
  }

  async function loadTop3Leaderboard() {
    if (isPrivateLobby) return;
    if (!window.ArcadaAuth || !window.ArcadaAuth.getGlobalLeaderboard) return;
    try {
      const rows = await window.ArcadaAuth.getGlobalLeaderboard(3);
      if (Array.isArray(rows) && rows.length > 0) {
        top3Players = rows.slice(0, 3);
        hydrateAvatarConfigs(top3Players.map((p) => p.user_id).filter(Boolean));
      }
    } catch (_) {}
  }

  function drawPodiumChampions(c) {
    if (isPrivateLobby) return;
    const px = PODIUM.x;
    const py = PODIUM.y;

    // 1. Halos lumineux animés des 3 rangs (1er = MULTICOLORE, 2e = ROUGE, 3e = VIOLET)
    const prism = ['#22d3ee', '#ff2a85', '#facc15', '#4ade80', '#a855f7'];
    const shift = Math.floor(animTime * 5);
    // Bordure prismatique animée sur la marche #1
    for (let i = 0; i < 6; i++) {
      c.fillStyle = prism[(i + shift) % prism.length];
      c.fillRect(px + 102 + i * 12, py + 12, 13, 4);
    }
    // Halo multicolore derrière le 1er
    const colA = prism[shift % prism.length];
    const colB = prism[(shift + 2) % prism.length];
    c.globalAlpha = 0.22 + Math.sin(animTime * 4) * 0.06;
    c.fillStyle = colA; c.fillRect(px + 114, py - 24, 52, 36);
    c.fillStyle = colB; c.fillRect(px + 122, py - 20, 36, 28);
    // Halo ROUGE (#ef4444) derrière le 2e
    c.fillStyle = '#ef4444';
    c.fillRect(px + 28, py - 8, 48, 30);
    // Halo VIOLET (#a855f7) derrière le 3e
    c.fillStyle = '#a855f7';
    c.fillRect(px + 204, py - 4, 48, 30);
    c.globalAlpha = 1;

    // 2. Coupe trophée dorée géante sur la 1re marche + Avatars des 3 champions (1er AGRANDI sur sa coupe !)
    const cupX = px + 140;
    const cupBaseY = py + 12;
    // Socle coupe
    c.fillStyle = '#090b18';
    c.fillRect(cupX - 13, cupBaseY - 4, 26, 5);
    c.fillRect(cupX - 5, cupBaseY - 12, 10, 9);
    c.fillRect(cupX - 16, cupBaseY - 26, 32, 15);
    // Anses de la coupe
    c.fillStyle = '#eab308';
    c.fillRect(cupX - 20, cupBaseY - 24, 5, 9);
    c.fillRect(cupX + 15, cupBaseY - 24, 5, 9);
    c.fillStyle = '#090b18';
    c.fillRect(cupX - 18, cupBaseY - 22, 2, 5);
    c.fillRect(cupX + 16, cupBaseY - 22, 2, 5);
    // Corps doré brillant de la coupe
    c.fillStyle = '#f59e0b';
    c.fillRect(cupX - 11, cupBaseY - 3, 22, 3);
    c.fillRect(cupX - 3, cupBaseY - 11, 6, 8);
    c.fillRect(cupX - 14, cupBaseY - 25, 28, 13);
    c.fillStyle = '#facc15';
    c.fillRect(cupX - 12, cupBaseY - 24, 24, 10);
    c.fillStyle = '#fef08a';
    c.fillRect(cupX - 10, cupBaseY - 23, 6, 8);
    c.fillStyle = '#ffffff';
    c.fillRect(cupX - 8, cupBaseY - 22, 2, 5);

    const slots = [
      { idx: 1, x: px + 52,  y: py + 24, labelY: py - 8,  accent: '#fca5a5', isFirst: false, scale: 1.0 },
      { idx: 2, x: px + 228, y: py + 28, labelY: py - 4,  accent: '#d8b4fe', isFirst: false, scale: 1.0 },
      { idx: 0, x: px + 140, y: py - 11, labelY: py - 58, accent: '#ffffff', isFirst: true,  scale: 1.48 }
    ];

    slots.forEach((slot) => {
      const p = top3Players[slot.idx];
      if (!p) return;
      const cached = p.user_id ? profileAvatarCache.get(String(p.user_id)) : null;
      const cfg = cached && cached.avatar_config
        ? normalizeAvatarCfg(cached.avatar_config)
        : normalizeAvatarCfg(null, p.username);

      const pAuraId = (p.equipped_cosmetics && p.equipped_cosmetics.aura)
        || (cached && cached.equipped_cosmetics && cached.equipped_cosmetics.aura)
        || null;
      drawPixelCharacter(c, slot.x, slot.y, cfg, 'down', 0, false, { scale: slot.scale, auraId: pAuraId });

      // Petit poussin jaune pixel art animé directement posé sur la tête du 1er agrandi !
      if (slot.isFirst) {
        drawPixelChickOnHead(c, slot.x, slot.y - Math.round(20 * slot.scale));
      }

      drawNameAndBadges(c, slot.x, slot.labelY, p.username, false, slot.accent, slot.isFirst);
    });

    // Étincelles prismatiques autour du 1er
    for (let s = 0; s < 4; s++) {
      const ang = animTime * 2.4 + s * (Math.PI / 2);
      const sx = Math.round(px + 140 + Math.cos(ang) * 26);
      const sy = Math.round(py - 8 + Math.sin(ang) * 14);
      c.fillStyle = prism[(s + shift) % prism.length];
      c.fillRect(sx, sy, 2, 2);
    }
  }

  // ==================== NAVIGATION PORTES STYLE POKÉMON ====================
  function getDoorBuildingAtPlayer() {
    if (isPrivateLobby) return null;
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (!b.door) continue;
      if (Math.abs(me.x - b.door.approachX) <= 24 && Math.abs(me.y - b.door.approachY) <= 18) {
        return b;
      }
    }
    return null;
  }

  function enterBuilding(b) {
    if (!b || isPrivateLobby || doorEntering) return;
    if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
    pendingDoorBuilding = null;
    walkPath.length = 0;

    if (b.action === 'open_cabin') {
      doorEnterCooldown = 0.5;
      openCabinModal();
      return;
    }
    if (b.action === 'href' && b.href) {
      doorEntering = true;
      showToast('ENTRÉE', `Ouverture de ${b.name}...`, 1500);
      setTimeout(() => {
        window.location.href = b.href;
      }, 120);
    }
  }

  function drawDoorPrompt(c, b) {
    if (!b || !b.door || isPrivateLobby) return;
    const cx = b.door.approachX;
    const bob = Math.round(Math.sin(animTime * 6) * 1.5);
    const ty = b.door.y - 16 + bob;
    const label = '[E] ENTRER';
    c.font = 'bold 6px Silkscreen, monospace';
    const tw = Math.ceil(c.measureText(label).width);
    const bw = tw + 12;
    const bx = Math.round(cx - bw / 2);

    // Cadre pixel néon doré
    c.fillStyle = '#070b18';
    c.fillRect(bx - 1, ty - 1, bw + 2, 13);
    c.fillStyle = '#11183c';
    c.fillRect(bx, ty, bw, 11);
    c.fillStyle = '#facc15';
    c.fillRect(bx, ty, bw, 1);
    c.fillRect(bx, ty + 10, bw, 1);
    c.fillRect(bx, ty, 1, 11);
    c.fillRect(bx + bw - 1, ty, 1, 11);
    // Petite flèche pointant vers la porte
    c.fillStyle = '#facc15';
    c.fillRect(cx - 2, ty + 12, 5, 1);
    c.fillRect(cx - 1, ty + 13, 3, 1);
    c.fillRect(cx, ty + 14, 1, 1);

    c.fillStyle = '#fef08a';
    c.textAlign = 'center';
    c.fillText(label, cx, ty + 8);
  }

  // ==================== CONTRÔLES MANETTE & JOYSTICK TACTILE ====================
  function pollGamepadAxis() {
    let gx = 0, gy = 0;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp || !gp.connected) continue;
        const ax = gp.axes && gp.axes.length > 0 ? gp.axes[0] : 0;
        const ay = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
        if (Math.abs(ax) > 0.22) gx = ax;
        if (Math.abs(ay) > 0.22) gy = ay;
        if (gp.buttons) {
          if (gp.buttons[14] && gp.buttons[14].pressed) gx = -1;
          if (gp.buttons[15] && gp.buttons[15].pressed) gx = 1;
          if (gp.buttons[12] && gp.buttons[12].pressed) gy = -1;
          if (gp.buttons[13] && gp.buttons[13].pressed) gy = 1;
        }
        if (gx !== 0 || gy !== 0) break;
      }
    } catch (_) {}
    return { gx, gy };
  }

  function updateTouchJoystickVisibility() {
    if (!touchJoyEl) return;
    const st = window.ArcadaSettings ? window.ArcadaSettings.get() : { touchPad: 'auto' };
    const isTouchCapable = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.innerWidth <= 900;
    const show = st.touchPad === 'on' || (st.touchPad !== 'off' && isTouchCapable);
    touchJoyEl.classList.toggle('hidden', !show);
  }

  function bindTouchJoystick() {
    if (!touchJoyEl || !touchKnobEl) return;
    const MAX_R = 28;
    function updateKnob(clientX, clientY) {
      const rect = touchJoyEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_R) {
        dx = (dx / dist) * MAX_R;
        dy = (dy / dist) * MAX_R;
      }
      touchJoy.dx = Math.abs(dx) > 4 ? dx / MAX_R : 0;
      touchJoy.dy = Math.abs(dy) > 4 ? dy / MAX_R : 0;
      touchKnobEl.style.transform = `translate3d(${Math.round(dx)}px, ${Math.round(dy)}px, 0)`;
    }
    touchJoyEl.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); unlockAudioGesture();
      touchJoy.active = true; touchJoy.pointerId = e.pointerId;
      try { touchJoyEl.setPointerCapture(e.pointerId); } catch (_) {}
      updateKnob(e.clientX, e.clientY);
    });
    touchJoyEl.addEventListener('pointermove', (e) => {
      if (!touchJoy.active || e.pointerId !== touchJoy.pointerId) return;
      e.preventDefault(); updateKnob(e.clientX, e.clientY);
    });
    function endJoy(e) {
      if (!touchJoy.active || e.pointerId !== touchJoy.pointerId) return;
      touchJoy.active = false; touchJoy.pointerId = null; touchJoy.dx = 0; touchJoy.dy = 0;
      touchKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      try { touchJoyEl.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    touchJoyEl.addEventListener('pointerup', endJoy);
    touchJoyEl.addEventListener('pointercancel', endJoy);
  }

  // ==================== IA ANTI-BLOCAGE DES PNJ PROMENEURS ====================
  function pickFreeWanderTarget(npc) {
    const candidates = WANDER_WAYPOINTS.filter((wp) => {
      const d = Math.hypot(wp.x - npc.x, wp.y - npc.y);
      return d > 70 && d < 520 && canStandAt(wp.x, wp.y, 5);
    });
    const pool = candidates.length > 0 ? candidates : WANDER_WAYPOINTS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    npc.target = { x: pick.x, y: pick.y };
    npc.path = findPathTo(npc.x, npc.y, pick.x, pick.y);
    npc.stuckTimer = 0;
  }

  function stepWanderingVillager(npc, dt) {
    if (npc.kind !== 'wander') return;
    if (npc.pauseTimer > 0) {
      npc.pauseTimer -= dt;
      npc.isWalking = false;
      npc.walkFrame = 0;
      if (npc.pauseTimer <= 0) pickFreeWanderTarget(npc);
      return;
    }
    if (!npc.path || npc.path.length === 0) {
      if (!npc.target) { pickFreeWanderTarget(npc); return; }
      npc.path = findPathTo(npc.x, npc.y, npc.target.x, npc.target.y);
      if (npc.path.length === 0) {
        npc.pauseTimer = 0.6;
        npc.target = null;
        return;
      }
    }
    const wp = npc.path[0];
    const dx = wp.x - npc.x;
    const dy = wp.y - npc.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 4.0) {
      npc.path.shift();
      npc.stuckTimer = 0;
      if (npc.path.length === 0) {
        npc.isWalking = false;
        npc.walkFrame = 0;
        npc.pauseTimer = 1.6 + Math.random() * 2.6;
        npc.target = null;
      }
      return;
    }
    const spd = npc.speed || WANDER_SPEED;
    const step = Math.min(spd * dt, dist);
    const vx = (dx / dist) * step;
    const vy = (dy / dist) * step;
    const prevX = npc.x, prevY = npc.y;
    if (canStandAt(npc.x + vx, npc.y + vy, 5)) {
      npc.x += vx; npc.y += vy;
    } else {
      trySlideMove(npc, vx, vy);
    }
    const movedDist = Math.hypot(npc.x - prevX, npc.y - prevY);
    if (movedDist < step * 0.25) {
      npc.stuckTimer = (npc.stuckTimer || 0) + dt;
      if (npc.stuckTimer > 0.45) {
        npc.path = [];
        npc.stuckTimer = 0;
        pickFreeWanderTarget(npc);
      }
    } else {
      npc.stuckTimer = 0;
      npc.isWalking = true;
      npc.walkFrame += dt * (spd / 5.5);
      if (Math.abs(dx) > Math.abs(dy)) npc.dir = dx < 0 ? 'left' : 'right';
      else npc.dir = dy < 0 ? 'up' : 'down';
    }
  }

  // ==================== MISE À JOUR LOGIQUE (DELTA-TIME FIXE 60 FPS) ====================
  function stepFixed(dt) {
    animTime += dt;
    if (doorEnterCooldown > 0) doorEnterCooldown = Math.max(0, doorEnterCooldown - dt);

    const modalOpen = modalBackdropEl && !modalBackdropEl.classList.contains('hidden');
    const chatFocused = chatInputEl && document.activeElement === chatInputEl;

    let ix = 0, iy = 0;
    if (!modalOpen && !chatFocused && !doorEntering) {
      if (keysHeld.has('ArrowLeft') || keysHeld.has('KeyA') || keysHeld.has('KeyQ')) ix -= 1;
      if (keysHeld.has('ArrowRight') || keysHeld.has('KeyD')) ix += 1;
      if (keysHeld.has('ArrowUp') || keysHeld.has('KeyW') || keysHeld.has('KeyZ')) iy -= 1;
      if (keysHeld.has('ArrowDown') || keysHeld.has('KeyS')) iy += 1;

      if (touchJoy.active && (touchJoy.dx !== 0 || touchJoy.dy !== 0)) {
        ix = touchJoy.dx; iy = touchJoy.dy;
      } else if (ix === 0 && iy === 0) {
        const gp = pollGamepadAxis();
        if (gp.gx !== 0 || gp.gy !== 0) { ix = gp.gx; iy = gp.gy; }
      }
    }

    if (ix !== 0 || iy !== 0) {
      walkPath.length = 0;
      clickMarker = null;
      pendingDoorBuilding = null;
      const len = Math.hypot(ix, iy);
      const nx = len > 1 ? ix / len : ix;
      const ny = len > 1 ? iy / len : iy;
      const prevX = me.x, prevY = me.y;
      trySlideMove(me, nx * PLAYER_SPEED * dt, ny * PLAYER_SPEED * dt);
      me.x = Math.max(20, Math.min(WORLD_W - 20, me.x));
      me.y = Math.max(20, Math.min(WORLD_H - 20, me.y));
      me.vx = (me.x - prevX) / dt;
      me.vy = (me.y - prevY) / dt;
      const moved = Math.hypot(me.x - prevX, me.y - prevY) > 0.05;
      me.isWalking = moved;
      if (moved) me.walkFrame += dt * 11.5;
      else me.walkFrame = 0;
      if (Math.abs(nx) > Math.abs(ny)) me.dir = nx < 0 ? 'left' : 'right';
      else me.dir = ny < 0 ? 'up' : 'down';

      // Entrée automatique style Pokémon en marchant vers le haut dans la porte !
      if (!isPrivateLobby && doorEnterCooldown <= 0 && ny < -0.55) {
        const nearB = getDoorBuildingAtPlayer();
        if (nearB && Math.abs(me.x - nearB.door.approachX) <= 18 && me.y <= nearB.door.approachY + 4) {
          enterBuilding(nearB);
        }
      }
    } else if (walkPath.length > 0 && !modalOpen && !chatFocused && !doorEntering) {
      const target = walkPath[0];
      const dx = target.x - me.x;
      const dy = target.y - me.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 4.0) {
        walkPath.shift();
        if (walkPath.length === 0) {
          me.isWalking = false; me.walkFrame = 0; me.vx = 0; me.vy = 0;
          if (pendingDoorBuilding && !isPrivateLobby) {
            const destB = pendingDoorBuilding;
            pendingDoorBuilding = null;
            me.dir = 'up';
            if (Math.hypot(me.x - destB.door.approachX, me.y - destB.door.approachY) <= 30) {
              enterBuilding(destB);
            }
          }
        }
      } else {
        const step = Math.min(PLAYER_SPEED * dt, dist);
        const prevX = me.x, prevY = me.y;
        const ok = trySlideMove(me, (dx / dist) * step, (dy / dist) * step);
        if (!ok) {
          walkPath.length = 0;
          pendingDoorBuilding = null;
          me.vx = 0; me.vy = 0; me.isWalking = false; me.walkFrame = 0;
        } else {
          me.vx = (me.x - prevX) / dt;
          me.vy = (me.y - prevY) / dt;
          me.isWalking = true;
          me.walkFrame += dt * 11.5;
          if (Math.abs(dx) > Math.abs(dy)) me.dir = dx < 0 ? 'left' : 'right';
          else me.dir = dy < 0 ? 'up' : 'down';
        }
      }
    } else {
      me.vx = 0; me.vy = 0; me.isWalking = false; me.walkFrame = 0;
    }

    // Détection proximité porte active (pour affichage [E] ENTRER)
    activeDoorBuilding = (!isPrivateLobby && !modalOpen && !doorEntering) ? getDoorBuildingAtPlayer() : null;

    // Détection proximité panneau interactif (Quêtes, Actus, Mur 24h, Idées)
    activeBoardPrompt = null;
    if (!isPrivateLobby && !modalOpen && !activeDoorBuilding) {
      let bestBd = null, bestD = 68;
      for (let i = 0; i < BOARDS.length; i++) {
        const bd = BOARDS[i];
        const d = Math.hypot(me.x - (bd.x + bd.w * 0.5), me.y - (bd.y + bd.h));
        if (d < bestD) { bestD = d; bestBd = bd; }
      }
      activeBoardPrompt = bestBd;
    }

    // Chasse au secret Cisco : ramassage automatique + remise au PNJ Cisco
    if (!isPrivateLobby && !ciscoSecretFound) {
      if (!ciscoSecretCarried && ciscoSecretSpot) {
        const dCert = Math.hypot(me.x - ciscoSecretSpot.x, me.y - ciscoSecretSpot.y);
        if (dCert <= 28) {
          pickupCiscoCertificate();
        }
      } else if (ciscoSecretCarried && !ciscoClaimInFlight) {
        const ciscoNpcRef = VILLAGERS.find((v) => v.kind === 'cisco_lost');
        if (ciscoNpcRef && Math.hypot(me.x - ciscoNpcRef.x, me.y - ciscoNpcRef.y) <= 92) {
          completeCiscoQuest();
        }
      }
    }

    if (clickMarker) {
      clickMarker.life -= dt;
      if (clickMarker.life <= 0) clickMarker = null;
    }
    if (me.bubbleTimer > 0) {
      me.bubbleTimer = Math.max(0, me.bubbleTimer - dt);
      if (me.bubbleTimer === 0) me.bubbleText = '';
    }

    // Caméra fluide clampée sur la grande carte 2000x1320
    const targetCamX = Math.max(0, Math.min(WORLD_W - cam.viewW, me.x - cam.viewW / 2));
    const targetCamY = Math.max(0, Math.min(WORLD_H - cam.viewH, me.y - cam.viewH / 2));
    const camAlpha = 1 - Math.exp(-9.5 * dt);
    cam.x += (targetCamX - cam.x) * camAlpha;
    cam.y += (targetCamY - cam.y) * camAlpha;

    // Broadcast temps réel 20 Hz
    const now = performance.now();
    const BROADCAST_TICK_MS = 50;
    const isMovingNow = Math.hypot(me.vx, me.vy) > 0.5 || me.isWalking;
    const posChanged = Math.hypot(me.x - lastSentX, me.y - lastSentY) > 0.5;
    const turnedOrState = me.dir !== lastSentDir || me.activityState !== lastSentAct;
    if (villageChannel && villageChannelSubscribed) {
      if (isMovingNow || posChanged || turnedOrState) {
        if (now - lastBroadcastPosAt >= BROADCAST_TICK_MS) {
          lastBroadcastPosAt = now;
          lastSentX = me.x; lastSentY = me.y;
          lastSentDir = me.dir; lastSentWalk = isMovingNow; lastSentAct = me.activityState;
          wasMovingSent = isMovingNow;
          broadcastMyPosition(!isMovingNow);
        }
      } else if (wasMovingSent) {
        lastBroadcastPosAt = now;
        lastSentX = me.x; lastSentY = me.y;
        lastSentDir = me.dir; lastSentWalk = false; lastSentAct = me.activityState;
        wasMovingSent = false;
        broadcastMyPosition(true);
      }
    }

    // Animation joueurs distants via NetSmooth
    remotePlayers.forEach((rp) => {
      const ns = window.NetSmooth ? window.NetSmooth.getState(rp.id) : null;
      if (ns) {
        const remDist = Math.hypot(ns.targetX - ns.drawX, ns.targetY - ns.drawY);
        const speedMag = Math.hypot(ns.vx || 0, ns.vy || 0);
        rp.isWalking = Boolean((remDist > 0.6 || speedMag > 8 || rp.remoteWalking) && (now - (rp.lastSyncAt || 0) < 420));
        if (rp.isWalking) rp.walkFrame += dt * 10.5;
        else rp.walkFrame = 0;
      }
      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer = Math.max(0, rp.bubbleTimer - dt);
        if (rp.bubbleTimer === 0) rp.bubbleText = '';
      }
    });

    // PNJ vivants + 16 PNJ Chibi originaux + notes de musique (présents en Village de base ET sur la carte Online !)
    VILLAGERS.forEach((v) => stepWanderingVillager(v, dt));
    if (chibiNpcs.length && window.ArcadaChibiNpcs) {
      window.ArcadaChibiNpcs.stepChibiNpcs(chibiNpcs, dt, isSafeChibiNpcSpot);
    }
    if (Math.random() < dt * 3.8 && musicNotes.length < 14) {
      const mus = MUSICIANS[Math.floor(Math.random() * MUSICIANS.length)];
      const cols = ['#facc15', '#38bdf8', '#f472b6', '#a855f7', '#4ade80'];
      musicNotes.push({
        x: mus.x + (Math.random() - 0.5) * 14,
        y: mus.y - 24,
        vx: (Math.random() - 0.5) * 8,
        vy: -13 - Math.random() * 8,
        life: 1.9,
        maxLife: 1.9,
        double: Math.random() > 0.45,
        color: cols[Math.floor(Math.random() * cols.length)]
      });
    }
    for (let i = musicNotes.length - 1; i >= 0; i--) {
      const mn = musicNotes[i];
      mn.x += mn.vx * dt + Math.sin(animTime * 4 + i) * 4 * dt;
      mn.y += mn.vy * dt;
      mn.life -= dt;
      if (mn.life <= 0) musicNotes.splice(i, 1);
    }

    // Perspective 2.5D semi-transparence derrière les toits
    BUILDINGS.forEach((b) => {
      const solidTopY = b.y + b.baseOffsetY;
      let someoneBehind = false;
      function checkBehind(ent) {
        if (!ent) return false;
        return ent.x >= b.x - 10 && ent.x <= b.x + b.w + 10 && ent.y >= b.y - 16 && ent.y <= solidTopY + 6;
      }
      if (checkBehind(me)) someoneBehind = true;
      if (!someoneBehind && !isPrivateLobby) {
        for (let i = 0; i < VILLAGERS.length; i++) {
          if (checkBehind(VILLAGERS[i])) { someoneBehind = true; break; }
        }
      }
      if (!someoneBehind) {
        remotePlayers.forEach((rp) => {
          const ns = window.NetSmooth ? window.NetSmooth.getState(rp.id) : null;
          if (ns && checkBehind({ x: ns.drawX, y: ns.drawY })) someoneBehind = true;
        });
      }
      const targetAlpha = someoneBehind ? 0.45 : 1.0;
      b.fadeAlpha += (targetAlpha - b.fadeAlpha) * Math.min(1, dt * 10);
    });

    // Météo aléatoire 3 états : Clair / Pluie / Neige (Village de base uniquement)
    if (isPrivateLobby || !weatherSettingEnabled) {
      weather.mode = 'clear';
      weather.rainIntensity = Math.max(0, weather.rainIntensity - dt * 0.6);
      weather.snowIntensity = Math.max(0, weather.snowIntensity - dt * 0.6);
    } else {
      weather.timer -= dt;
      if (weather.timer <= 0) {
        if (weather.mode === 'clear') {
          weather.mode = Math.random() < 0.5 ? 'rain' : 'snow';
          weather.timer = 24 + Math.random() * 24;
        } else {
          // Retour ciel clair (75%) ou bascule vers l'autre météo (25%)
          const r = Math.random();
          if (r < 0.75) {
            weather.mode = 'clear';
            weather.timer = 26 + Math.random() * 28;
          } else {
            weather.mode = weather.mode === 'rain' ? 'snow' : 'rain';
            weather.timer = 22 + Math.random() * 22;
          }
        }
        syncWeatherBadge();
      }
      const targetRain = weather.mode === 'rain' ? 1 : 0;
      const targetSnow = weather.mode === 'snow' ? 1 : 0;
      weather.rainIntensity += (targetRain - weather.rainIntensity) * Math.min(1, dt * 0.42);
      weather.snowIntensity += (targetSnow - weather.snowIntensity) * Math.min(1, dt * 0.42);
    }
    syncRainAudioVolume();

    // Particules Pluie
    if (weather.rainIntensity > 0.04) {
      const activeDrops = Math.floor(rainDrops.length * weather.rainIntensity);
      for (let i = 0; i < activeDrops; i++) {
        const r = rainDrops[i];
        r.x -= r.speed * 0.16 * dt;
        r.y += r.speed * dt;
        if (r.y > WORLD_H) { r.y = -8; r.x = Math.random() * (WORLD_W + 60); }
        if (r.x < 0) r.x += WORLD_W;
      }
      if (Math.random() < dt * 26 * weather.rainIntensity && rainSplashes.length < 36) {
        rainSplashes.push({ x: cam.x + Math.random() * cam.viewW, y: cam.y + Math.random() * cam.viewH, life: 0.35, maxLife: 0.35 });
      }
    }
    for (let i = rainSplashes.length - 1; i >= 0; i--) {
      rainSplashes[i].life -= dt;
      if (rainSplashes[i].life <= 0) rainSplashes.splice(i, 1);
    }

    // Particules Neige pixel art (balancement sinusoïdal)
    if (weather.snowIntensity > 0.04) {
      const activeFlakes = Math.floor(snowFlakes.length * weather.snowIntensity);
      for (let i = 0; i < activeFlakes; i++) {
        const sf = snowFlakes[i];
        sf.phase += dt * sf.swaySpeed;
        sf.y += sf.speedY * dt;
        sf.x += Math.sin(sf.phase) * sf.swayAmp * dt;
        if (sf.y > WORLD_H + 4) { sf.y = -4; sf.x = Math.random() * WORLD_W; }
        if (sf.x < 0) sf.x += WORLD_W;
        if (sf.x > WORLD_W) sf.x -= WORLD_W;
      }
    }

    // Poussière spatiale (Arène Online)
    if (isPrivateLobby) {
      for (let i = 0; i < spaceDust.length; i++) {
        const sd = spaceDust[i];
        sd.phase += dt * 1.8;
        sd.x += sd.vx * dt;
        sd.y += sd.vy * dt;
        if (sd.y < -4) { sd.y = WORLD_H + 4; sd.x = Math.random() * WORLD_W; }
        if (sd.x < 0) sd.x += WORLD_W;
        if (sd.x > WORLD_W) sd.x -= WORLD_W;
      }
    }

    // Reflets rivière & lucioles
    for (let i = 0; i < riverSparkles.length; i++) {
      riverSparkles[i].y += riverSparkles[i].speed * dt;
      if (riverSparkles[i].y > WORLD_H) riverSparkles[i].y -= WORLD_H;
    }
    if (!isPrivateLobby) {
      for (let i = 0; i < fireflies.length; i++) {
        const f = fireflies[i];
        f.phase += dt * f.speed;
        f.x = f.homeX + Math.cos(f.phase * 0.85) * f.radiusX;
        f.y = f.homeY + Math.sin(f.phase * 1.15) * f.radiusY;
      }
    }

    // Étincelles du feu de camp
    if (Math.random() < dt * 7 && campSparks.length < 18) {
      campSparks.push({
        x: CAMP_CENTER.x + (Math.random() - 0.5) * 10,
        y: CAMP_CENTER.y - 4,
        vx: (Math.random() - 0.5) * 10,
        vy: -14 - Math.random() * 16,
        life: 0.9 + Math.random() * 0.7,
        maxLife: 1.6,
        color: Math.random() > 0.4 ? '#fde047' : '#fb923c'
      });
    }
    for (let i = campSparks.length - 1; i >= 0; i--) {
      const sp = campSparks[i];
      sp.x += sp.vx * dt + Math.sin(animTime * 6 + i) * 4 * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) campSparks.splice(i, 1);
    }

    // Fumée cheminées
    if (Math.random() < dt * 5) {
      const chimBlds = BUILDINGS.filter((b) => b.chimney);
      const b = chimBlds[Math.floor(Math.random() * chimBlds.length)];
      if (b) {
        smokePuffs.push({ x: b.x + b.chimney.ox + 6 + (Math.random() - 0.5) * 3, y: b.y + b.chimney.oy - 2, life: 2.2, maxLife: 2.2 });
      }
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      smokePuffs[i].y -= 11 * dt;
      smokePuffs[i].x += 4.5 * dt;
      smokePuffs[i].life -= dt;
      if (smokePuffs[i].life <= 0) smokePuffs.splice(i, 1);
    }

    for (let i = sparkleBursts.length - 1; i >= 0; i--) {
      const sp = sparkleBursts[i];
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 32 * dt; sp.life -= dt;
      if (sp.life <= 0) sparkleBursts.splice(i, 1);
    }

    // Faune discrète (Village de base uniquement)
    if (!isPrivateLobby) {
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        if (b.state === 'perched') {
          b.timer -= dt;
          if (b.timer <= 0) {
            const dest = TREES[Math.floor(Math.random() * TREES.length)];
            b.tx = dest.x + 17 + (Math.random() - 0.5) * 14;
            b.ty = dest.y + 4 + (Math.random() - 0.5) * 8;
            b.state = 'flying';
          }
        } else {
          b.wingPhase += dt * 16;
          const dx = b.tx - b.x, dy = b.ty - b.y;
          const d = Math.hypot(dx, dy);
          if (d < 4) {
            b.x = b.tx; b.y = b.ty; b.state = 'perched'; b.timer = 3.5 + Math.random() * 5.5;
          } else {
            b.x += (dx / d) * 48 * dt;
            b.y += (dy / d) * 48 * dt + Math.sin(b.wingPhase * 0.5) * 0.15;
            b.facing = dx >= 0 ? 1 : -1;
          }
        }
      }
      for (let i = 0; i < fish.length; i++) {
        const f = fish[i];
        f.y += f.vy * dt; f.vxPhase += dt * 1.4; f.ox = Math.sin(f.vxPhase) * 0.45;
        if (f.y < 50) { f.y = 50; f.vy = Math.abs(f.vy); }
        if (f.y > WORLD_H - 50) { f.y = WORLD_H - 50; f.vy = -Math.abs(f.vy); }
        f.rippleTimer -= dt;
        if (f.rippleTimer <= 0) {
          f.rippleTimer = 2.6 + Math.random() * 3.8;
          const rx = riverCenterX(f.y) + f.ox * (riverHalfW(f.y) - 10);
          if (!isOnBridge(rx, f.y) && waterRipples.length < 14) {
            waterRipples.push({ x: rx, y: f.y, life: 0.9, maxLife: 0.9 });
          }
        }
      }
      for (let i = 0; i < frogs.length; i++) {
        const fr = frogs[i];
        if (fr.hopping) {
          fr.hopProgress += dt * 2.4;
          if (fr.hopProgress >= 1) {
            fr.hopping = false; fr.hopZ = 0; fr.hopProgress = 0; fr.waitTimer = 3 + Math.random() * 5;
            if (waterRipples.length < 14) waterRipples.push({ x: fr.x, y: fr.y, life: 0.7, maxLife: 0.7 });
          } else {
            fr.x += fr.hopDx * dt * 2.4; fr.y += fr.hopDy * dt * 2.4;
            fr.hopZ = Math.sin(fr.hopProgress * Math.PI) * 5;
          }
        } else {
          fr.waitTimer -= dt;
          if (fr.waitTimer <= 0) {
            fr.hopping = true; fr.hopProgress = 0;
            const backX = fr.baseX - fr.x, backY = fr.baseY - fr.y;
            if (Math.hypot(backX, backY) > 6) { fr.hopDx = backX; fr.hopDy = backY; }
            else { fr.hopDx = (Math.random() - 0.5) * 8; fr.hopDy = (Math.random() - 0.5) * 6; }
            fr.facing = fr.hopDx >= 0 ? 1 : -1;
          }
        }
      }
      for (let i = waterRipples.length - 1; i >= 0; i--) {
        waterRipples[i].life -= dt;
        if (waterRipples[i].life <= 0) waterRipples.splice(i, 1);
      }
    }
  }

  // ==================== SURBRILLANCE & GUIRLANDES ====================
  function drawHoverHighlight(c, target) {
    if (!target || !target.bounds) return;
    const b = target.bounds;
    const pulse = 0.55 + Math.sin(animTime * 6) * 0.25;
    const x = Math.round(b.x) - 3;
    const y = Math.round(b.y) - 3;
    const w = Math.round(b.w) + 6;
    const h = Math.round(b.h) + 6;
    c.fillStyle = `rgba(250, 204, 21, ${(pulse * 0.13).toFixed(3)})`;
    c.fillRect(x, y, w, h);
    c.fillStyle = `rgba(254, 240, 138, ${pulse.toFixed(3)})`;
    const L = 7;
    c.fillRect(x, y, L, 2); c.fillRect(x, y, 2, L);
    c.fillRect(x + w - L, y, L, 2); c.fillRect(x + w - 2, y, 2, L);
    c.fillRect(x, y + h - 2, L, 2); c.fillRect(x, y + h - L, 2, L);
    c.fillRect(x + w - L, y + h - 2, L, 2); c.fillRect(x + w - 2, y + h - L, 2, L);
  }

  function drawBuntingGarland(c, x1, y1, x2, y2, sagAmt) {
    const colors = isPrivateLobby
      ? ['#22d3ee', '#ff2a85', '#a855f7', '#67e8f9']
      : ['#ff2b85', '#facc15', '#38bdf8', '#4ade80'];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const gx = Math.round(x1 + (x2 - x1) * t);
      const gy = Math.round(y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sagAmt);
      c.fillStyle = '#1e293b'; c.fillRect(gx, gy, 2, 1);
      if (i > 0 && i < steps) {
        c.fillStyle = colors[(i + Math.floor(animTime * 2)) % colors.length];
        c.fillRect(gx - 1, gy + 1, 3, 3);
        c.fillRect(gx, gy + 4, 1, 1);
      }
    }
  }

  function drawMusicNotePixel(c, mn) {
    const alpha = Math.max(0, Math.min(1, mn.life / mn.maxLife));
    const nx = Math.round(mn.x);
    const ny = Math.round(mn.y);
    c.globalAlpha = alpha;
    c.fillStyle = '#070b18';
    c.fillRect(nx - 1, ny - 5, mn.double ? 9 : 6, 9);
    c.fillStyle = mn.color;
    // Tête de note + hampe + crochet
    c.fillRect(nx, ny + 1, 3, 2);
    c.fillRect(nx + 2, ny - 4, 1, 6);
    if (mn.double) {
      c.fillRect(nx + 2, ny - 4, 5, 1);
      c.fillRect(nx + 6, ny - 4, 1, 6);
      c.fillRect(nx + 4, ny + 1, 3, 2);
    } else {
      c.fillRect(nx + 3, ny - 3, 2, 1);
      c.fillRect(nx + 4, ny - 2, 1, 2);
    }
    c.globalAlpha = 1;
  }

  // ==================== RENDU 60 FPS OPTIMISÉ (ZÉRO REFLOW PAR FRAME) ====================
  function updateCanvasLayout(force = false) {
    if (!canvas) return;
    if (!force && !canvasLayoutDirty) return;
    canvasLayoutDirty = false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 1280;
    const cssH = canvas.clientHeight || 720;
    const targetW = Math.floor(cssW * dpr);
    const targetH = Math.floor(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const aspect = canvas.width / Math.max(1, canvas.height);
    cam.viewH = Math.min(WORLD_H, VIEW_LOGIC_H);
    cam.viewW = Math.min(WORLD_W, cam.viewH * aspect);
    cam.scale = canvas.height / cam.viewH;
    cam.x = Math.max(0, Math.min(WORLD_W - cam.viewW, cam.x));
    cam.y = Math.max(0, Math.min(WORLD_H - cam.viewH, cam.y));
  }

  function drawPixelHeart(c, hx, hy, col) {
    const x = Math.round(hx);
    const y = Math.round(hy);
    c.fillStyle = '#090b18';
    c.fillRect(x - 3, y - 1, 7, 4);
    c.fillRect(x - 2, y + 3, 5, 2);
    c.fillRect(x - 1, y + 5, 3, 1);
    c.fillStyle = col;
    c.fillRect(x - 2, y - 1, 2, 2);
    c.fillRect(x + 1, y - 1, 2, 2);
    c.fillRect(x - 2, y + 1, 5, 2);
    c.fillRect(x - 1, y + 3, 3, 1);
    c.fillRect(x, y + 4, 1, 1);
    c.fillStyle = '#ffffff';
    c.fillRect(x - 2, y, 1, 1);
  }

  function drawSadHoodedNpc(c, x, y) {
    const cx = Math.round(x);
    const cy = Math.round(y);
    // Ombre + petite silhouette recroquevillée en capuche sombre dans le coin
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(cx - 7, cy + 2, 14, 4);
    // Cape / sweat à capuche sombre
    c.fillStyle = '#070914';
    c.fillRect(cx - 6, cy - 13, 12, 15);
    c.fillStyle = '#1e243d';
    c.fillRect(cx - 5, cy - 12, 10, 12);
    // Capuche rabattue sur la tête penchée
    c.fillStyle = '#0b0e1f';
    c.fillRect(cx - 5, cy - 15, 10, 7);
    c.fillStyle = '#2d375c';
    c.fillRect(cx - 4, cy - 14, 8, 4);
    // Visage dans l'ombre + yeux tristes + petite larme bleue animée
    c.fillStyle = '#05070f';
    c.fillRect(cx - 3, cy - 10, 6, 4);
    c.fillStyle = '#94a3b8';
    c.fillRect(cx - 2, cy - 9, 1, 1);
    c.fillRect(cx + 1, cy - 9, 1, 1);
    const tearY = Math.floor((animTime * 6) % 5);
    c.fillStyle = '#38bdf8';
    c.fillRect(cx - 2, cy - 8 + tearY, 1, 2);
  }

  function renderMinimap() {
    if (!minimapOffscreen) return;
    if (!minimapCanvas) {
      minimapCanvas = document.getElementById('villageMinimap');
      minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    }
    if (!minimapCtx) return;
    minimapFrameTick++;
    if (minimapFrameTick % 4 !== 0) return; // 15 FPS ultra-léger sur la mini-map
    minimapCtx.imageSmoothingEnabled = false;
    minimapCtx.drawImage(minimapOffscreen, 0, 0);
    const sx = 180 / WORLD_W;
    const sy = 119 / WORLD_H;
    // Rectangle caméra discret
    minimapCtx.strokeStyle = 'rgba(255,255,255,0.42)';
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeRect(
      Math.round(cam.x * sx) + 0.5,
      Math.round(cam.y * sy) + 0.5,
      Math.round(cam.viewW * sx),
      Math.round(cam.viewH * sy)
    );
    // Autres joueurs en ligne (points cyan)
    remotePlayers.forEach((rp) => {
      const ns = window.NetSmooth ? window.NetSmooth.getState(rp.id) : null;
      if (!ns) return;
      minimapCtx.fillStyle = '#22d3ee';
      minimapCtx.fillRect(Math.round(ns.drawX * sx) - 1, Math.round(ns.drawY * sy) - 1, 3, 3);
    });
    // Joueur local (point jaune vif pulsant)
    const mx = Math.round(me.x * sx);
    const my = Math.round(me.y * sy);
    minimapCtx.fillStyle = '#090c1c';
    minimapCtx.fillRect(mx - 3, my - 3, 6, 6);
    minimapCtx.fillStyle = Math.floor(animTime * 4) % 2 === 0 ? '#facc15' : '#4ade80';
    minimapCtx.fillRect(mx - 2, my - 2, 4, 4);
  }

  function renderFrame() {
    if (!ctx || !canvas || !staticOffscreen) return;
    updateCanvasLayout();

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = isPrivateLobby ? '#04071a' : '#060a16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. Blit unique du sol pré-rendu 4000x2640
    const sx = cam.x * PIXEL_SCALE;
    const sy = cam.y * PIXEL_SCALE;
    const sw = cam.viewW * PIXEL_SCALE;
    const sh = cam.viewH * PIXEL_SCALE;
    ctx.drawImage(staticOffscreen, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);

    // A. Rivière animée (faune en Village / flux plasma néon en Online)
    if (!isPrivateLobby) drawFishAndRipples(ctx);
    for (let i = 0; i < riverSparkles.length; i++) {
      const rs = riverSparkles[i];
      if (rs.y < cam.y - 12 || rs.y > cam.y + cam.viewH + 12) continue;
      const rcx = riverCenterX(rs.y);
      const rhw = riverHalfW(rs.y) - 8;
      const rx = Math.round(rcx + rs.ox * (rhw * 0.55));
      if (isOnBridge(rx, rs.y)) continue;
      const pulse = Math.sin(animTime * 3.2 + rs.phase);
      ctx.fillStyle = isPrivateLobby
        ? (pulse > 0.2 ? '#e0f2fe' : '#c084fc')
        : (pulse > 0.3 ? '#bae6fd' : '#38bdf8');
      ctx.fillRect(rx, Math.round(rs.y), rs.len, 1);
    }
    if (!isPrivateLobby) drawFrogs(ctx);

    // B. Scène secrète animée dans le coin Nord-Ouest (Village de base uniquement)
    if (!isPrivateLobby) {
      drawSecretCultAnimated(ctx);
    }

    // C. Marqueur destination clic sol
    if (clickMarker) {
      const p = Math.sin(animTime * 12) > 0 ? 1 : 0;
      const mx = Math.round(clickMarker.x), my = Math.round(clickMarker.y);
      ctx.fillStyle = isPrivateLobby ? 'rgba(34, 211, 238, 0.85)' : 'rgba(250, 204, 21, 0.78)';
      ctx.fillRect(mx - 5 - p, my - 2, 10 + p * 2, 1);
      ctx.fillRect(mx - 5 - p, my + 2, 10 + p * 2, 1);
      ctx.fillRect(mx - 5 - p, my - 2, 1, 5);
      ctx.fillRect(mx + 4 + p, my - 2, 1, 5);
    }

    // E. Flammes réalistes + étincelles du Feu de Camp
    const cfx = CAMP_CENTER.x, cfy = CAMP_CENTER.y;
    const fl = Math.floor(animTime * 10) % 3;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
    ctx.fillRect(cfx - 30, cfy - 24, 60, 48);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(cfx - 6, cfy - 6 - fl, 12, 7 + fl);
    ctx.fillStyle = '#f97316'; ctx.fillRect(cfx - 5, cfy - 8 - (fl % 2), 10, 8 + (fl % 2));
    ctx.fillStyle = '#facc15'; ctx.fillRect(cfx - 3, cfy - 5 - fl, 6, 6);
    ctx.fillStyle = '#fef9c3'; ctx.fillRect(cfx - 1, cfy - 3, 2, 3);
    campSparks.forEach((sp) => {
      ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 1, 1);
      ctx.globalAlpha = 1;
    });

    // F. Guirlandes terrasse Taverne
    drawBuntingGarland(ctx, TAVERN_TERRACE.x + 2, TAVERN_TERRACE.y, TAVERN_TERRACE.x + TAVERN_TERRACE.w - 2, TAVERN_TERRACE.y, 7);
    drawBuntingGarland(ctx, TAVERN_TERRACE.x + 2, TAVERN_TERRACE.y + TAVERN_TERRACE.h - 2, TAVERN_TERRACE.x + TAVERN_TERRACE.w - 2, TAVERN_TERRACE.y + TAVERN_TERRACE.h - 2, 6);

    if (hoveredTarget && hoveredTarget.layer === 'base') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // G. Y-SORTING 2.5D COMPLET (TOUS LES VOLUMES DU DÉCOR + PERSONNAGES)
    const drawList = [];
    const visMinX = cam.x - 120, visMaxX = cam.x + cam.viewW + 120;
    const visMinY = cam.y - 120, visMaxY = cam.y + cam.viewH + 120;

    // 7 bâtiments uniques
    BUILDINGS.forEach((b) => {
      if (b.x + b.w + 30 < visMinX || b.x - 30 > visMaxX || b.y + b.h + 20 < visMinY || b.y - 40 > visMaxY) return;
      const spriteObj = buildingSprites.get(b.id);
      if (!spriteObj) return;
      drawList.push({
        y: b.y + b.h,
        fn: () => {
          const isFaded = b.fadeAlpha < 0.96;
          if (isFaded) {
            ctx.save();
            ctx.globalAlpha = b.fadeAlpha;
            ctx.drawImage(b.fadeAlpha < 0.8 ? spriteObj.dim : spriteObj.normal, b.x - spriteObj.ox, b.y - spriteObj.oy);
            ctx.restore();
          } else {
            ctx.drawImage(spriteObj.normal, b.x - spriteObj.ox, b.y - spriteObj.oy);
          }
        }
      });
    });

    // Bar & 6 fausses maisons Y-sortés (pour passer proprement derrière leurs toits !)
    if (BAR_BUILDING.x + BAR_BUILDING.w + 20 >= visMinX && BAR_BUILDING.x - 20 <= visMaxX && BAR_BUILDING.y + BAR_BUILDING.h + 20 >= visMinY && BAR_BUILDING.y - 20 <= visMaxY) {
      drawList.push({ y: BAR_BUILDING.y + BAR_BUILDING.h, fn: () => drawBarBuildingStatic(ctx, BAR_BUILDING) });
    }
    DECOR_HOUSES.forEach((dh) => {
      if (dh.x + dh.w + 20 < visMinX || dh.x - 20 > visMaxX || dh.y + dh.h + 20 < visMinY || dh.y - 20 > visMaxY) return;
      drawList.push({ y: dh.y + dh.h, fn: () => drawDecorHouseStatic(ctx, dh) });
    });

    // Tentes du campement Y-sortées
    TENTS.forEach((t) => {
      if (t.x + t.w + 16 < visMinX || t.x - 16 > visMaxX || t.y + t.h + 16 < visMinY || t.y - 16 > visMaxY) return;
      drawList.push({ y: t.y + t.h, fn: () => drawTentStatic(ctx, t) });
    });

    // Panneaux Quêtes, Idées, Fil d'Actu & Mur 24h Y-sortés (Village de base uniquement)
    if (!isPrivateLobby) {
      BOARDS.forEach((bd) => {
        if (bd.x + bd.w + 16 < visMinX || bd.x - 16 > visMaxX || bd.y + bd.h + 16 < visMinY || bd.y - 16 > visMaxY) return;
        drawList.push({ y: bd.y + bd.h, fn: () => drawBoardStatic(ctx, bd) });
      });

      // Objet caché au sol : Certification Cisco (si pas encore ramassée ni validée)
      if (!ciscoSecretFound && !ciscoSecretCarried && ciscoSecretSpot) {
        const cx = ciscoSecretSpot.x;
        const cy = ciscoSecretSpot.y;
        if (cx + 24 >= visMinX && cx - 24 <= visMaxX && cy + 24 >= visMinY && cy - 24 <= visMaxY) {
          drawList.push({
            y: cy + 6,
            fn: () => {
              const bob = Math.round(Math.sin(animTime * 4.5) * 2);
              const glint = Math.floor(animTime * 5) % 2 === 0;
              // Ombre & lueur discrète
              ctx.fillStyle = 'rgba(0,0,0,0.45)';
              ctx.fillRect(cx - 8, cy + 3, 16, 4);
              ctx.fillStyle = glint ? 'rgba(56, 189, 248, 0.34)' : 'rgba(250, 204, 21, 0.24)';
              ctx.fillRect(cx - 10, cy - 11 + bob, 20, 15);
              // Parchemin / Carte Certification Cisco pixel art
              ctx.fillStyle = '#050816';
              ctx.fillRect(cx - 8, cy - 9 + bob, 16, 11);
              ctx.fillStyle = '#e0f2fe';
              ctx.fillRect(cx - 7, cy - 8 + bob, 14, 9);
              ctx.fillStyle = '#0284c7';
              ctx.fillRect(cx - 6, cy - 7 + bob, 12, 2);
              ctx.fillStyle = '#38bdf8';
              ctx.fillRect(cx - 5, cy - 4 + bob, 6, 1);
              ctx.fillRect(cx - 5, cy - 2 + bob, 5, 1);
              // Sceau doré Cisco
              ctx.fillStyle = '#facc15';
              ctx.fillRect(cx + 3, cy - 4 + bob, 3, 3);
              ctx.fillStyle = '#ef4444';
              ctx.fillRect(cx + 4, cy - 1 + bob, 1, 2);
              // Petit éclat pixel
              if (glint) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(cx - 8, cy - 11 + bob, 2, 2);
                ctx.fillRect(cx + 7, cy - 10 + bob, 2, 2);
              }
            }
          });
        }
      }
    }

    // Fontaine Centrale Y-sortée (base + jets/cristal animés)
    if (FOUNTAIN.x + 60 >= visMinX && FOUNTAIN.x - 60 <= visMaxX && FOUNTAIN.y + 44 >= visMinY && FOUNTAIN.y - 44 <= visMaxY) {
      drawList.push({
        y: FOUNTAIN.y + 22,
        fn: () => {
          if (isPrivateLobby) {
            drawCyberFountainBaseStatic(ctx);
            drawCyberFountainAnimated(ctx);
          } else {
            drawFountainBaseStatic(ctx);
            const fx = FOUNTAIN.x, fy = FOUNTAIN.y;
            const fTick = Math.floor(animTime * 8);
            ctx.fillStyle = '#7dd3fc'; ctx.fillRect(fx - 1, fy - 28 - (fTick % 2), 2, 5);
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(fx - 4 - (fTick % 2), fy - 26, 2, 2);
            ctx.fillRect(fx + 2 + (fTick % 2), fy - 26, 2, 2);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(fx - 10, fy - 15 + (fTick % 3), 2, 5);
            ctx.fillRect(fx + 8, fy - 15 + ((fTick + 1) % 3), 2, 5);
            const rip = fTick % 6;
            ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
            ctx.fillRect(fx - 11 - rip, fy - 2, 2, 1);
            ctx.fillRect(fx + 9 + rip, fy + 1, 2, 1);
          }
        }
      });
    }

    // Clôtures, Panneaux directionnels, Tables pique-nique & taverne, Bancs, Buissons, Tonneaux/Rochers Y-sortés
    FENCES.forEach((fc) => {
      const fx0 = Math.min(fc.x1, fc.x2), fx1 = Math.max(fc.x1, fc.x2);
      const fy0 = Math.min(fc.y1, fc.y2), fy1 = Math.max(fc.y1, fc.y2);
      if (fx1 + 10 < visMinX || fx0 - 10 > visMaxX || fy1 + 10 < visMinY || fy0 - 12 > visMaxY) return;
      drawList.push({ y: fy1 + 2, fn: () => drawFenceStatic(ctx, fc) });
    });
    SIGNPOSTS.forEach((sg) => {
      if (sg.x + 36 < visMinX || sg.x - 36 > visMaxX || sg.y + 10 < visMinY || sg.y - 34 > visMaxY) return;
      drawList.push({ y: sg.y + 2, fn: () => drawSignpostStatic(ctx, sg) });
    });
    PICNIC_TABLES.forEach((pt) => {
      if (pt.x + pt.w + 10 < visMinX || pt.x - 10 > visMaxX || pt.y + pt.h + 10 < visMinY || pt.y - 10 > visMaxY) return;
      drawList.push({ y: pt.y + 18, fn: () => drawPicnicTableStatic(ctx, pt) });
    });
    TAVERN_TABLES.forEach((tb) => {
      if (tb.x + tb.w + 10 < visMinX || tb.x - 10 > visMaxX || tb.y + tb.h + 10 < visMinY || tb.y - 10 > visMaxY) return;
      drawList.push({ y: tb.y + 14, fn: () => drawTavernTableStatic(ctx, tb) });
    });
    BENCHES.forEach((bn) => {
      if (bn.x + bn.w + 10 < visMinX || bn.x - 10 > visMaxX || bn.y + bn.h + 10 < visMinY || bn.y - 10 > visMaxY) return;
      drawList.push({ y: bn.y + 4, fn: () => drawBenchStatic(ctx, bn) });
    });
    BUSHES.forEach((b) => {
      if (b.x + 24 < visMinX || b.x - 8 > visMaxX || b.y + 20 < visMinY || b.y - 8 > visMaxY) return;
      drawList.push({ y: b.y + 12, fn: () => drawBushStatic(ctx, b.x, b.y, b.flower) });
    });
    DECOR_PROPS.forEach((p) => {
      if (p.x + 22 < visMinX || p.x - 8 > visMaxX || p.y + 22 < visMinY || p.y - 8 > visMaxY) return;
      drawList.push({ y: p.y + 12, fn: () => drawDecorPropStatic(ctx, p) });
    });

    // Grand Sapin de Noël lumineux (toujours présent)
    drawList.push({ y: XMAS_TREE.baseY, fn: () => drawChristmasTree(ctx) });

    // Arbres du village & arbres morts de la zone secrète (Y exact = base du tronc après scale)
    TREES.forEach((t) => {
      const sc = t.scale || 1.35;
      if (t.x + 60 * sc < visMinX || t.x - 16 * sc > visMaxX || t.y + 60 * sc < visMinY || t.y - 24 * sc > visMaxY) return;
      drawList.push({ y: Math.round(t.y + 35 * sc), fn: () => drawTree(ctx, t) });
    });
    if (!isPrivateLobby) {
      CULT_ZONE.deadTrees.forEach((dt) => {
        if (dt.x + 40 < visMinX || dt.x > visMaxX || dt.y + 44 < visMinY || dt.y > visMaxY) return;
        drawList.push({ y: dt.y + 34, fn: () => drawDeadTree(ctx, dt) });
      });
    }

    // Lampadaires
    LAMPS.forEach((l) => {
      if (l.x + 20 < visMinX || l.x - 20 > visMaxX || l.y + 10 < visMinY || l.y - 48 > visMaxY) return;
      drawList.push({ y: l.y + 2, fn: () => drawLamp(ctx, l) });
    });

    // Podium Top 3 (Base Village uniquement)
    if (!isPrivateLobby) {
      drawList.push({ y: PODIUM.y + 44, fn: () => drawPodiumChampions(ctx) });
    }

    // 3 Musiciens SUR LA SCÈNE (Base Village ET Carte Online !)
    MUSICIANS.forEach((mus) => {
      if (mus.x + 36 < visMinX || mus.x - 36 > visMaxX || mus.y + 36 < visMinY || mus.y - 36 > visMaxY) return;
      drawList.push({
        y: mus.y,
        fn: () => {
          const groove = Math.sin(animTime * 6 + mus.phase) > 0.65 ? -1 : 0;
          drawPixelCharacter(ctx, mus.x, mus.y + groove, mus.cfg, mus.dir, 0, false, {
            instrument: mus.instrument,
            drinkPhase: mus.phase
          });
        }
      });
    });

    // 32 Villageois vivants (Base Village ET Carte Online : danseurs, pique-nique, amoureux sur le pont, pêcheurs, capuche triste, Cisco perdu)
    VILLAGERS.forEach((v) => {
      if (v.x + 48 < visMinX || v.x - 48 > visMaxX || v.y + 48 < visMinY || v.y - 48 > visMaxY) return;
      drawList.push({
        y: v.y,
        fn: () => {
          if (v.kind === 'sad_hood') {
            drawSadHoodedNpc(ctx, v.x, v.y);
            return;
          }
          const danceBounce = v.kind === 'dance' ? Math.round(Math.sin(animTime * 9.5 + v.phase) * 2.2) : 0;
          const danceShiftX = v.kind === 'dance' ? Math.round(Math.cos(animTime * 4.8 + v.phase) * 1.5) : 0;
          const hopY = v.kind === 'admire_hop' && Math.sin(animTime * 5 + v.phase) > 0.7 ? -2 : 0;
          const actState = v.kind === 'reading' ? 'reading'
            : (v.kind === 'drinking' || v.kind === 'eating' ? 'drinking'
              : (v.kind === 'fishing' ? 'fishing' : 'village'));
          drawPixelCharacter(ctx, v.x + danceShiftX, v.y + hopY + danceBounce, v.cfg, v.dir, v.walkFrame || 0, Boolean(v.isWalking), {
            seated: Boolean(v.seated),
            scale: v.scale || 1.0,
            activityState: actState,
            drinkPhase: v.phase || 0,
            rodDir: v.rodDir || 0
          });
        }
      });
    });

    // 16 PNJ originaux Chibi Pixel Art (Y-sortés, sans nom flottant, Village + Carte Online, cache offscreen 60 FPS)
    if (chibiNpcs.length && window.ArcadaChibiNpcs) {
      for (let ci = 0; ci < chibiNpcs.length; ci++) {
        const cn = chibiNpcs[ci];
        if (cn.x + 24 < visMinX || cn.x - 24 > visMaxX || cn.y + 24 < visMinY || cn.y - 24 > visMaxY) continue;
        drawList.push({
          y: cn.y,
          fn: () => window.ArcadaChibiNpcs.drawChibiNpc(ctx, cn, animTime)
        });
      }
    }

    if (!isPrivateLobby) {
      // Joueurs actifs sur d'autres pages du site
      siteActivityPlayers.forEach((sp) => {
        drawList.push({
          y: sp.y,
          fn: () => {
            drawPixelCharacter(ctx, sp.x, sp.y, sp.cfg, sp.dir, 0, false, {
              seated: sp.seated,
              activityState: sp.activityState,
              auraId: sp.auraId || null
            });
            drawNameAndBadges(ctx, sp.x, sp.y - 23, sp.username, false, sp.activityState === 'playing' ? '#4ade80' : '#c084fc');
          }
        });
      });
    }

    // Joueurs distants (via NetSmooth)
    remotePlayers.forEach((rp) => {
      const ns = window.NetSmooth ? window.NetSmooth.getState(rp.id) : null;
      if (!ns) return;
      const dx = ns.drawX, dy = ns.drawY;
      drawList.push({
        y: dy,
        fn: () => {
          drawPixelCharacter(ctx, dx, dy, rp.cfg || DEFAULT_AVATAR_CFG, rp.dir, rp.walkFrame, rp.isWalking, {
            seated: false,
            activityState: rp.activityState || 'village',
            auraId: rp.auraId || null
          });
          const isRpHost = isPrivateLobby && lobbyHostKey && rp.id === lobbyHostKey;
          drawNameAndBadges(ctx, dx, dy - 23, rp.username, false, isRpHost ? '#facc15' : null);
          if (isRpHost) drawHostCrownAbove(ctx, dx, dy - 23);
        }
      });
    });

    // Joueur local
    drawList.push({
      y: me.y,
      fn: () => {
        drawPixelCharacter(ctx, me.x, me.y, me.cfg, me.dir, me.walkFrame, me.isWalking, {
          seated: me.seated,
          activityState: me.activityState,
          auraId: me.auraId || null
        });
        const isMeHost = isPrivateLobby && lobbyHostKey && me.id === lobbyHostKey;
        drawNameAndBadges(ctx, me.x, me.y - 23, me.username, true, isMeHost ? '#facc15' : null);
        if (isMeHost) drawHostCrownAbove(ctx, me.x, me.y - 23);
      }
    });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    if (hoveredTarget && hoveredTarget.layer === 'top') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // Invite de porte style Pokémon ([E] ENTRER) quand devant une porte en Village de base
    if (activeDoorBuilding && !isPrivateLobby) {
      drawDoorPrompt(ctx, activeDoorBuilding);
    }

    // H. Notes de musique flottantes (Village + Online), petits cœurs des amoureux du pont, Oiseaux & Fumée
    musicNotes.forEach((mn) => drawMusicNotePixel(ctx, mn));
    // Petits cœurs pixel art flottant au-dessus des 2 amoureux sur le grand pont Nord
    {
      const loveX = Math.round(riverCenterX(558));
      const loveY = 540;
      if (loveX + 40 >= visMinX && loveX - 40 <= visMaxX && loveY + 40 >= visMinY && loveY - 40 <= visMaxY) {
        for (let hi = 0; hi < 3; hi++) {
          const cycle = (animTime * 0.55 + hi * 0.33) % 1;
          const hx = loveX + Math.sin(animTime * 2.4 + hi * 2.1) * 7 + (hi - 1) * 4;
          const hy = loveY - cycle * 24;
          ctx.globalAlpha = Math.max(0, 1 - cycle);
          drawPixelHeart(ctx, hx, hy, hi === 1 ? '#ff2a85' : '#ef4444');
        }
        ctx.globalAlpha = 1;
      }
    }
    if (!isPrivateLobby) {
      drawBirds(ctx);
    }
    smokePuffs.forEach((s) => {
      const alpha = Math.max(0, (s.life / s.maxLife) * 0.52);
      const sz = s.life < 1.0 ? 5 : 3;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
    });

    // I. Halos des lampadaires + lanterne de camp
    LAMPS.forEach((l) => {
      if (l.x + 36 < visMinX || l.x - 36 > visMaxX || l.y + 36 < visMinY || l.y - 44 > visMaxY) return;
      const pulse = 0.09 + Math.sin(animTime * 2.8 + l.x) * 0.018;
      if (isPrivateLobby) {
        ctx.fillStyle = `rgba(34, 211, 238, ${(pulse * 1.15).toFixed(3)})`;
        ctx.fillRect(l.x - 24, l.y - 36, 48, 44);
        ctx.fillStyle = `rgba(168, 85, 247, ${(pulse + 0.04).toFixed(3)})`;
        ctx.fillRect(l.x - 10, l.y - 26, 20, 20);
      } else {
        ctx.fillStyle = `rgba(251, 191, 36, ${pulse.toFixed(3)})`;
        ctx.fillRect(l.x - 24, l.y - 36, 48, 44);
        ctx.fillStyle = `rgba(254, 240, 138, ${(pulse + 0.045).toFixed(3)})`;
        ctx.fillRect(l.x - 11, l.y - 27, 22, 22);
      }
    });
    // Halo lanterne de camp
    ctx.fillStyle = 'rgba(251, 191, 36, 0.13)';
    ctx.fillRect(CAMP_LANTERN.x - 16, CAMP_LANTERN.y - 28, 40, 38);

    // J. Lucioles (Village) OU Poussière spatiale & halo cosmique (Arène Online)
    if (isPrivateLobby) {
      // Halo spatial crépusculaire en bordure de caméra
      ctx.fillStyle = 'rgba(88, 28, 135, 0.08)';
      ctx.fillRect(cam.x, cam.y, cam.viewW, cam.viewH);
      spaceDust.forEach((sd) => {
        if (sd.x < cam.x - 6 || sd.x > cam.x + cam.viewW + 6 || sd.y < cam.y - 6 || sd.y > cam.y + cam.viewH + 6) return;
        const glow = 0.4 + Math.sin(sd.phase * 2.2) * 0.45;
        ctx.globalAlpha = Math.max(0.1, glow);
        ctx.fillStyle = sd.color;
        ctx.fillRect(Math.round(sd.x), Math.round(sd.y), sd.size, sd.size);
        ctx.globalAlpha = 1;
      });
    } else {
      const ffVis = 1 - Math.max(weather.rainIntensity, weather.snowIntensity) * 0.6;
      if (ffVis > 0.15) {
        fireflies.forEach((f) => {
          if (f.x < cam.x - 8 || f.x > cam.x + cam.viewW + 8 || f.y < cam.y - 8 || f.y > cam.y + cam.viewH + 8) return;
          const glow = 0.5 + Math.sin(f.phase * 2.2) * 0.5;
          if (glow < 0.25) return;
          const fx = Math.round(f.x), fy = Math.round(f.y);
          ctx.fillStyle = `rgba(190, 242, 100, ${(glow * 0.25 * ffVis).toFixed(2)})`;
          ctx.fillRect(fx - 2, fy - 2, 6, 6);
          ctx.fillStyle = f.color;
          ctx.globalAlpha = glow * ffVis;
          ctx.fillRect(fx, fy, 2, 2);
          ctx.globalAlpha = 1;
        });
      }
    }

    sparkleBursts.forEach((sp) => {
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    });

    // L. Météo Pluie nocturne
    if (weather.rainIntensity > 0.04) {
      const inten = weather.rainIntensity;
      ctx.fillStyle = `rgba(8, 16, 42, ${(0.14 * inten).toFixed(3)})`;
      ctx.fillRect(cam.x, cam.y, cam.viewW, cam.viewH);
      ctx.fillStyle = `rgba(186, 230, 253, ${(0.5 * inten).toFixed(3)})`;
      for (let i = 0; i < rainSplashes.length; i++) {
        const sp = rainSplashes[i];
        const rad = (1 - sp.life / sp.maxLife) > 0.5 ? 3 : 1;
        ctx.fillRect(Math.round(sp.x) - rad, Math.round(sp.y), rad * 2 + 1, 1);
      }
      ctx.fillStyle = `rgba(147, 197, 253, ${(0.55 * inten).toFixed(3)})`;
      const activeDrops = Math.floor(rainDrops.length * inten);
      for (let i = 0; i < activeDrops; i++) {
        const r = rainDrops[i];
        if (r.x < cam.x - 10 || r.x > cam.x + cam.viewW + 10 || r.y < cam.y - 12 || r.y > cam.y + cam.viewH + 12) continue;
        ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, r.len);
        ctx.fillRect(Math.round(r.x) - 1, Math.round(r.y) + r.len, 1, 2);
      }
    }

    // M. Météo Neige nocturne pixel art
    if (weather.snowIntensity > 0.04) {
      const inten = weather.snowIntensity;
      ctx.fillStyle = `rgba(186, 230, 253, ${(0.08 * inten).toFixed(3)})`;
      ctx.fillRect(cam.x, cam.y, cam.viewW, cam.viewH);
      const activeFlakes = Math.floor(snowFlakes.length * inten);
      for (let i = 0; i < activeFlakes; i++) {
        const sf = snowFlakes[i];
        if (sf.x < cam.x - 6 || sf.x > cam.x + cam.viewW + 6 || sf.y < cam.y - 6 || sf.y > cam.y + cam.viewH + 6) continue;
        const sxp = Math.round(sf.x), syp = Math.round(sf.y);
        ctx.globalAlpha = Math.min(0.95, 0.55 + inten * 0.4);
        ctx.fillStyle = sf.color;
        if (sf.size === 3) {
          // Petit flocon en croix pixel art
          ctx.fillRect(sxp, syp - 1, 1, 3);
          ctx.fillRect(sxp - 1, syp, 3, 1);
        } else {
          ctx.fillRect(sxp, syp, sf.size, sf.size);
        }
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();

    // N. Ambiance étrange & mystique à l'approche de la secte (parfaitement lisible : teinte subtile + vignettage doux + spores pixel art)
    if (!isPrivateLobby) {
      const distCult = Math.hypot(me.x - CULT_ZONE.cx, me.y - CULT_ZONE.cy);
      if (distCult < 380) {
        const cultFactor = Math.max(0, Math.min(1, (380 - distCult) / 240));
        const pulse = 0.88 + Math.sin(animTime * 2.1) * 0.12;
        // Léger voile pourpre-cramoisi très subtil (opacité <= 0.14 : tout reste 100 % clair et lisible)
        ctx.fillStyle = `rgba(38, 8, 54, ${(cultFactor * 0.13 * pulse).toFixed(3)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Vignettage doux sur les bords extérieurs uniquement (centre 100 % dégagé)
        const minDim = Math.min(canvas.width, canvas.height);
        const maxDim = Math.max(canvas.width, canvas.height);
        const grad = ctx.createRadialGradient(
          canvas.width * 0.5, canvas.height * 0.5, minDim * 0.36,
          canvas.width * 0.5, canvas.height * 0.5, maxDim * 0.68
        );
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(0.65, `rgba(48, 10, 56, ${(cultFactor * 0.16).toFixed(3)})`);
        grad.addColorStop(1, `rgba(22, 4, 32, ${(cultFactor * 0.42).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Petites particules / brume mystique pixel art dérivant doucement
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pSize = Math.max(2, Math.round(2 * dpr));
        for (let pi = 0; pi < 18; pi++) {
          const seed = pi * 97.3;
          const px = ((seed * 13.7 + animTime * (14 + (pi % 4) * 5) * (pi % 2 === 0 ? 1 : -1)) % canvas.width + canvas.width) % canvas.width;
          const py = ((seed * 29.1 - animTime * (12 + (pi % 5) * 4)) % canvas.height + canvas.height) % canvas.height;
          const pAlpha = cultFactor * (0.28 + Math.sin(animTime * 2.6 + pi) * 0.18);
          ctx.fillStyle = pi % 3 === 0
            ? `rgba(244, 63, 94, ${pAlpha.toFixed(3)})`
            : `rgba(192, 132, 252, ${pAlpha.toFixed(3)})`;
          ctx.fillRect(Math.round(px), Math.round(py), pSize, pSize);
        }
      }
    }

    // N2. Bulles de dialogue 100 % pixel art en résolution écran native nette (Pixelify Sans, zéro flou, vrais "i" minuscules)
    const ciscoNpc = VILLAGERS.find((v) => v.kind === 'cisco_lost');
    if (ciscoNpc && ciscoNpc.bubbleFixed) {
      const distCisco = Math.hypot(me.x - ciscoNpc.x, me.y - ciscoNpc.y);
      if (distCisco <= 95) {
        const msgCisco = ciscoSecretFound
          ? 'Merci infiniment ! Tu as retrouvé ma certification Cisco !'
          : (ciscoSecretCarried
            ? 'Tu l\'as trouvée ! Donne-moi vite ma certification Cisco !'
            : ciscoNpc.bubbleFixed);
        drawSpeechBubble(ctx, ciscoNpc.x, ciscoNpc.y, msgCisco, {
          borderCol: ciscoSecretFound ? '#4ade80' : '#22d3ee',
          bgCol: '#0b1028',
          textCol: '#f8fafc'
        });
      }
    }
    if (ciscoSecretCarried && !ciscoSecretFound) {
      drawSpeechBubble(ctx, me.x, me.y - 12, 'Certification Cisco trouvée ! Rapporte-la au PNJ Cisco', {
        borderCol: '#facc15',
        bgCol: '#0b1028',
        textCol: '#fef08a'
      });
    }
    remotePlayers.forEach((rp) => {
      const ns = window.NetSmooth ? window.NetSmooth.getState(rp.id) : null;
      if (ns && rp.bubbleText) {
        drawSpeechBubble(ctx, ns.drawX, ns.drawY, rp.bubbleText, {
          borderCol: '#facc15',
          bgCol: '#0b1028',
          textCol: '#fef9c3'
        });
      }
    });
    if (me.bubbleText) {
      drawSpeechBubble(ctx, me.x, me.y, me.bubbleText, {
        borderCol: '#facc15',
        bgCol: '#0b1028',
        textCol: '#fef9c3'
      });
    }

    // O. Mini-map pixel art en temps réel
    renderMinimap();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    accTime += rawDt;
    while (accTime >= FIXED_DT) {
      stepFixed(FIXED_DT);
      accTime -= FIXED_DT;
    }
    if (window.NetSmooth) window.NetSmooth.step(Math.max(0.001, Math.min(0.05, rawDt)));
    renderFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  // ==================== HIT-TESTING STRICT (ZÉRO CLIC INUTILE, MODE ONLINE VERROUILLÉ) ====================
  function clientToWorld(clientX, clientY) {
    if (!canvas) return { wx: -100, wy: -100 };
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return {
      wx: cam.x + ((clientX - rect.left) * dpr) / cam.scale,
      wy: cam.y + ((clientY - rect.top) * dpr) / cam.scale
    };
  }

  function hitTestWorld(wx, wy) {
    if (wx < 0 || wx > WORLD_W || wy < 0 || wy > WORLD_H) return null;

    // 1. Joueurs distants
    let foundRp = null, foundRpPos = null;
    remotePlayers.forEach((rp) => {
      const ns = window.NetSmooth ? window.NetSmooth.getState(rp.id) : null;
      if (!ns) return;
      if (Math.abs(wx - ns.drawX) <= 13 && wy >= ns.drawY - 24 && wy <= ns.drawY + 4) {
        foundRp = rp; foundRpPos = ns;
      }
    });
    if (foundRp && foundRpPos) {
      return {
        type: 'player',
        layer: 'top',
        data: foundRp,
        title: foundRp.username,
        subtitle: foundRp.activityState === 'chatting'
          ? "En train d'écrire dans le tchat • Cliquer pour profil/ami"
          : 'Cliquer pour profil ou ajouter en ami',
        bounds: { x: foundRpPos.drawX - 10, y: foundRpPos.drawY - 22, w: 20, h: 25 }
      };
    }

    // 2. Joueurs sur d'autres pages (Base Village uniquement)
    if (!isPrivateLobby) {
      let foundSp = null;
      siteActivityPlayers.forEach((sp) => {
        if (Math.abs(wx - sp.x) <= 13 && wy >= sp.y - 24 && wy <= sp.y + 4) foundSp = sp;
      });
      if (foundSp) {
        return {
          type: 'player',
          layer: 'top',
          data: foundSp,
          title: foundSp.username,
          subtitle: `${foundSp.activityLabel || 'En ligne'} • Cliquer pour profil/ami`,
          bounds: { x: foundSp.x - 10, y: foundSp.y - 22, w: 20, h: 25 }
        };
      }
    }

    // 3. Joueur local
    if (Math.abs(wx - me.x) <= 13 && wy >= me.y - 24 && wy <= me.y + 4) {
      return {
        type: 'self',
        layer: 'top',
        data: me,
        title: `${me.username} (TOI)`,
        subtitle: 'Cliquer pour ouvrir ton profil',
        bounds: { x: me.x - 10, y: me.y - 22, w: 20, h: 25 }
      };
    }

    // En Mode Online : AUCUN bâtiment, AUCUN panneau, AUCUN podium n'est cliquable/survolable !
    if (isPrivateLobby) return null;

    // 4. Podium Top 3 Mondial (Base Village uniquement)
    if (wx >= PODIUM.x && wx <= PODIUM.x + PODIUM.w && wy >= PODIUM.y - 30 && wy <= PODIUM.y + PODIUM.h) {
      return {
        type: 'podium',
        layer: 'base',
        data: PODIUM,
        title: PODIUM.name,
        subtitle: PODIUM.subtitle,
        bounds: { x: PODIUM.x, y: PODIUM.y - 6, w: PODIUM.w, h: PODIUM.h + 6 }
      };
    }

    // 5. Les 7 Bâtiments dédiés (Base Village uniquement — entrée par la porte style Pokémon)
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (wx >= b.x - 2 && wx <= b.x + b.w + 2 && wy >= b.y + Math.floor(b.baseOffsetY * 0.42) && wy <= b.y + b.h + 4) {
        const atDoor = activeDoorBuilding && activeDoorBuilding.id === b.id;
        return {
          type: 'building',
          layer: 'top',
          data: b,
          title: b.name,
          subtitle: atDoor ? `[E] ENTRER — ${b.subtitle}` : `Marcher vers la porte • ${b.subtitle}`,
          bounds: { x: b.x - 2, y: b.y, w: b.w + 4, h: b.h }
        };
      }
    }

    // 6. Panneaux (Quêtes, Suggestions, Fil d'Actu, Mur 24h) + Objet caché Cisco
    if (!ciscoSecretFound && !ciscoSecretCarried && ciscoSecretSpot) {
      if (Math.hypot(wx - ciscoSecretSpot.x, wy - ciscoSecretSpot.y) <= 18) {
        return {
          type: 'cisco_item',
          layer: 'top',
          data: ciscoSecretSpot,
          title: 'CERTIFICATION CISCO',
          subtitle: 'Objet caché ! Cliquer ou marcher dessus pour ramasser',
          bounds: { x: ciscoSecretSpot.x - 10, y: ciscoSecretSpot.y - 12, w: 20, h: 18 }
        };
      }
    }

    for (let i = 0; i < BOARDS.length; i++) {
      const bd = BOARDS[i];
      if (wx >= bd.x - 4 && wx <= bd.x + bd.w + 4 && wy >= bd.y - 10 && wy <= bd.y + bd.h + 4) {
        return {
          type: 'board',
          layer: 'base',
          data: bd,
          title: bd.name,
          subtitle: bd.subtitle,
          bounds: { x: bd.x - 2, y: bd.y - 2, w: bd.w + 4, h: bd.h + 2 }
        };
      }
    }

    return null;
  }

  function updateTooltipPosition() {
    if (!tooltipEl || !stageWrapEl) return;
    if (!hoveredTarget) {
      tooltipEl.classList.add('hidden');
      return;
    }
    const wrapRect = stageWrapEl.getBoundingClientRect();
    const relX = mouseClientX - wrapRect.left;
    const relY = mouseClientY - wrapRect.top;

    tooltipTitleEl.textContent = hoveredTarget.title;
    tooltipSubEl.textContent = hoveredTarget.subtitle || '';
    tooltipEl.classList.remove('hidden');

    const tw = tooltipEl.offsetWidth || 190;
    const th = tooltipEl.offsetHeight || 46;
    const pad = 10;
    let tx = relX + 16;
    let ty = relY - th - 12;
    if (tx + tw > wrapRect.width - pad) tx = relX - tw - 14;
    if (ty < 54) ty = relY + 20;
    tx = Math.max(pad, Math.min(wrapRect.width - tw - pad, tx));
    ty = Math.max(pad, Math.min(wrapRect.height - th - pad, ty));
    tooltipEl.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
  }

  function handlePointerMove(ev) {
    mouseClientX = ev.clientX;
    mouseClientY = ev.clientY;
    const { wx, wy } = clientToWorld(ev.clientX, ev.clientY);
    const prevId = hoveredTarget ? (hoveredTarget.type + ':' + (hoveredTarget.data.id || hoveredTarget.title)) : '';
    hoveredTarget = hitTestWorld(wx, wy);
    const nextId = hoveredTarget ? (hoveredTarget.type + ':' + (hoveredTarget.data.id || hoveredTarget.title)) : '';
    if (canvas) canvas.classList.toggle('is-hover-interactive', Boolean(hoveredTarget));
    if (nextId && nextId !== prevId && window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_hover');
    updateTooltipPosition();
  }

  function handlePointerLeave() {
    hoveredTarget = null;
    if (canvas) canvas.classList.remove('is-hover-interactive');
    if (tooltipEl) tooltipEl.classList.add('hidden');
  }

  function handleCanvasClick(ev) {
    unlockAudioGesture();
    const { wx, wy } = clientToWorld(ev.clientX, ev.clientY);
    const hit = hitTestWorld(wx, wy);

    if (!hit) {
      pendingDoorBuilding = null;
      const path = findPathTo(me.x, me.y, wx, wy);
      if (path.length > 0) {
        walkPath = path;
        const lastPt = path[path.length - 1];
        clickMarker = { x: lastPt.x, y: lastPt.y, life: 1.4 };
      }
      return;
    }

    if (hit.type === 'player') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      openVillagePlayerModal(hit.data);
      return;
    }
    if (hit.type === 'self') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      window.location.href = 'profile.html';
      return;
    }
    if (isPrivateLobby) return;

    if (hit.type === 'podium') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      openPodiumModal();
      return;
    }

    if (hit.type === 'cisco_item') {
      if (Math.hypot(me.x - hit.data.x, me.y - hit.data.y) <= 78) {
        pickupCiscoCertificate();
      } else {
        const path = findPathTo(me.x, me.y, hit.data.x, hit.data.y);
        if (path.length > 0) {
          walkPath = path;
          clickMarker = { x: hit.data.x, y: hit.data.y, life: 1.5 };
        }
      }
      return;
    }

    if (hit.type === 'board') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      const bd = hit.data;
      if (bd.action === 'href' && bd.href) window.location.href = bd.href;
      else if (bd.action === 'open_quests') openQuestsModal();
      else if (bd.action === 'open_news') openServerNewsModal();
      else if (bd.action === 'open_wall') openWallModal();
      return;
    }

    // Bâtiment : navigation style Pokémon par la porte d'entrée !
    if (hit.type === 'building') {
      const b = hit.data;
      if (!b || !b.door) return;
      const distToDoor = Math.hypot(me.x - b.door.approachX, me.y - b.door.approachY);
      if (distToDoor <= 28) {
        // Déjà devant la porte -> entrée directe !
        enterBuilding(b);
      } else {
        // Loin -> marche automatiquement jusqu'à la porte puis entre une fois arrivé !
        if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
        const path = findPathTo(me.x, me.y, b.door.approachX, b.door.approachY);
        if (path.length > 0) {
          pendingDoorBuilding = b;
          walkPath = path;
          clickMarker = { x: b.door.approachX, y: b.door.approachY, life: 2.0 };
        } else {
          showToast(b.name, 'Approche-toi de la porte d\'entrée pour entrer.');
        }
      }
    }
  }

  // ==================== MODALES DU VILLAGE ====================
  function openModal(title, renderFn) {
    if (!modalBackdropEl || !modalTitleEl || !modalBodyEl) return;
    if (questCountdownInterval) {
      clearInterval(questCountdownInterval);
      questCountdownInterval = null;
    }
    if (wallCountdownInterval) {
      clearInterval(wallCountdownInterval);
      wallCountdownInterval = null;
    }
    const cardEl = modalBackdropEl.querySelector('.village-modal-card');
    if (cardEl) cardEl.classList.remove('is-wide-picker');
    modalTitleEl.textContent = title;
    modalBodyEl.textContent = '';
    renderFn(modalBodyEl);
    modalBackdropEl.classList.remove('hidden');
  }

  function closeModal() {
    if (questCountdownInterval) {
      clearInterval(questCountdownInterval);
      questCountdownInterval = null;
    }
    if (wallCountdownInterval) {
      clearInterval(wallCountdownInterval);
      wallCountdownInterval = null;
    }
    if (modalBackdropEl) modalBackdropEl.classList.add('hidden');
  }

  function openPodiumModal() {
    if (isPrivateLobby) return;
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
            left.appendChild(window.ArcadaAuth.createAvatarEl(pl));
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
            const admB = window.ArcadaAuth.createAdminBadge(pl.username, { compact: true });
            if (admB) nRow.appendChild(admB);
            const sp = window.ArcadaAuth.createSpecialBadge(pl.username, { compact: true });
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

  // ==================== PANNEAU DES QUÊTES HORAIRES (1 H + COMPTE À REBOURS MM:SS + RÉCLAMER AC) ====================
  function openQuestsModal() {
    if (isPrivateLobby) return;
    openModal('PANNEAU DES QUÊTES HORAIRES', (body) => {
      const headerBar = document.createElement('div');
      headerBar.className = 'quest-header-bar';

      const subInfo = document.createElement('span');
      subInfo.textContent = '2 QUÊTES COURTES + 1 QUÊTE LONGUE • TIRAGE UNIQUE PAR JOUEUR';

      const timerPill = document.createElement('span');
      timerPill.className = 'quest-countdown-pill';
      timerPill.textContent = 'RENOUVELLEMENT : --:--';

      headerBar.append(subInfo, timerPill);

      const listWrap = document.createElement('div');
      listWrap.style.display = 'flex';
      listWrap.style.flexDirection = 'column';
      listWrap.style.gap = '9px';

      const msgEl = document.createElement('div');
      msgEl.className = 'arc-friends-empty';
      msgEl.textContent = 'Chargement de tes quêtes horaires...';
      listWrap.appendChild(msgEl);

      body.append(headerBar, listWrap);

      let activeResetMs = getHourlyBucketInfo().resetAtMs;

      function updateCountdown() {
        const left = activeResetMs - Date.now();
        if (left <= 0) {
          timerPill.textContent = 'RENOUVELLEMENT : 00:00';
          loadAndRenderQuests();
          return;
        }
        timerPill.textContent = `RENOUVELLEMENT : ${formatMmSs(left)}`;
      }

      async function loadAndRenderQuests() {
        let pack = null;
        if (window.ArcadaAuth && typeof window.ArcadaAuth.getMyHourlyQuests === 'function') {
          try {
            const srv = await window.ArcadaAuth.getMyHourlyQuests();
            pack = normalizeServerHourlyQuests(srv);
          } catch (_) {}
        }
        if (!pack) {
          pack = getLocalFallbackHourlyQuests();
        }
        activeResetMs = pack.resetAtMs || getHourlyBucketInfo().resetAtMs;
        updateCountdown();

        listWrap.textContent = '';
        const allGames = Array.isArray(window.ARCADA_GAMES) ? window.ARCADA_GAMES : [];

        const readyQuests = pack.quests.filter((q) => q.progress >= q.target && !q.claimed);
        if (readyQuests.length > 0) {
          const totalAc = readyQuests.reduce((sum, q) => sum + Number(q.reward || 0), 0);
          const bulkRow = document.createElement('div');
          bulkRow.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:8px;';
          const claimAllBtn = document.createElement('button');
          claimAllBtn.type = 'button';
          claimAllBtn.className = 'quest-claim-btn';
          claimAllBtn.style.cssText = 'background:#16a34a;border-color:#4ade80;color:#052e16;padding:8px 14px;font-weight:700;';
          claimAllBtn.textContent = `TOUT RÉCLAMER (${readyQuests.length}) · +${totalAc.toLocaleString('fr-FR')} AC`;
          claimAllBtn.addEventListener('click', async () => {
            if (!me.userId) {
              if (window.ArcadaAuth && window.ArcadaAuth.openAuthModal) window.ArcadaAuth.openAuthModal('login');
              showToast('CONNEXION REQUISE', 'Connecte-toi pour réclamer tes Arcoins !');
              return;
            }
            claimAllBtn.disabled = true;
            claimAllBtn.textContent = 'VALIDATION...';
            try {
              const slots = readyQuests.map((q) => q.slot);
              const res = (window.ArcadaAuth && typeof window.ArcadaAuth.claimAllHourlyQuests === 'function')
                ? await window.ArcadaAuth.claimAllHourlyQuests(slots)
                : null;
              if (res && res.ok !== false) {
                if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
                const added = Number(res.total_reward_ac || totalAc);
                showToast('QUÊTES VALIDÉES', `+${added.toLocaleString('fr-FR')} AC ajoutés à ton solde !`);
                spawnSparkles(me.x, me.y - 14, '#facc15', 22);
              }
              await loadAndRenderQuests();
            } catch (err) {
              claimAllBtn.disabled = false;
              claimAllBtn.textContent = `TOUT RÉCLAMER (${readyQuests.length}) · +${totalAc.toLocaleString('fr-FR')} AC`;
              showToast('QUÊTES', (err && err.message) || 'Impossible de tout réclamer pour le moment.');
            }
          });
          bulkRow.appendChild(claimAllBtn);
          listWrap.appendChild(bulkRow);
        }

        pack.quests.forEach((q) => {
          const isReady = q.progress >= q.target && !q.claimed;
          const pct = Math.max(0, Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100)));

          const item = document.createElement('div');
          item.className = 'quest-item' + (q.claimed ? ' is-done' : (isReady ? ' is-ready' : ''));

          const mainCol = document.createElement('div');
          mainCol.className = 'quest-main-col';

          const titleRow = document.createElement('div');
          titleRow.className = 'quest-title-row';

          const tierBadge = document.createElement('span');
          tierBadge.className = 'quest-tier-badge' + (q.tier === 'long' ? ' is-long' : '');
          tierBadge.textContent = q.tier === 'long' ? 'LONGUE' : 'COURTE';

          const tEl = document.createElement('span');
          tEl.className = 'quest-title';
          tEl.textContent = q.title;
          titleRow.append(tierBadge, tEl);

          const dEl = document.createElement('div');
          dEl.className = 'quest-desc';
          dEl.textContent = q.desc;

          const progWrap = document.createElement('div');
          progWrap.className = 'quest-progress-wrap';
          const bar = document.createElement('div');
          bar.className = 'quest-progress-bar';
          const fill = document.createElement('div');
          fill.className = 'quest-progress-fill';
          fill.style.width = `${pct}%`;
          bar.appendChild(fill);
          const pTxt = document.createElement('span');
          pTxt.className = 'quest-progress-txt';
          pTxt.textContent = `${q.progress.toLocaleString('fr-FR')} / ${q.target.toLocaleString('fr-FR')}`;
          progWrap.append(bar, pTxt);

          mainCol.append(titleRow, dEl, progWrap);

          const rightCol = document.createElement('div');
          rightCol.className = 'quest-right-col';

          const rew = document.createElement('span');
          rew.className = 'quest-reward';
          rew.textContent = `+${q.reward} AC`;
          rightCol.appendChild(rew);

          if (q.claimed) {
            const doneBtn = document.createElement('button');
            doneBtn.type = 'button';
            doneBtn.className = 'quest-claim-btn';
            doneBtn.disabled = true;
            doneBtn.textContent = 'RÉCLAMÉE';
            rightCol.appendChild(doneBtn);
          } else if (isReady) {
            const claimBtn = document.createElement('button');
            claimBtn.type = 'button';
            claimBtn.className = 'quest-claim-btn';
            claimBtn.textContent = `RÉCLAMER +${q.reward} AC`;
            claimBtn.addEventListener('click', async () => {
              if (!me.userId) {
                if (window.ArcadaAuth && window.ArcadaAuth.openAuthModal) window.ArcadaAuth.openAuthModal('login');
                showToast('CONNEXION REQUISE', 'Connecte-toi pour réclamer tes Arcoins !');
                return;
              }
              claimBtn.disabled = true;
              claimBtn.textContent = 'VALIDATION...';
              try {
                if (window.ArcadaAuth && typeof window.ArcadaAuth.claimHourlyQuest === 'function') {
                  await window.ArcadaAuth.claimHourlyQuest(q.slot);
                }
                if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
                showToast('QUÊTE VALIDÉE', `+${q.reward} AC ajoutés à ton solde !`);
                spawnSparkles(me.x, me.y - 14, '#facc15', 14);
                await loadAndRenderQuests();
              } catch (err) {
                claimBtn.disabled = false;
                claimBtn.textContent = `RÉCLAMER +${q.reward} AC`;
                showToast('QUÊTES', (err && err.message) || 'Impossible de réclamer pour le moment.');
              }
            });
            rightCol.appendChild(claimBtn);
          } else if (q.gameId) {
            const gMatch = allGames.find((g) => g.id === q.gameId);
            if (gMatch && gMatch.url) {
              const playA = document.createElement('a');
              playA.href = gMatch.url;
              playA.className = 'quest-play-link';
              playA.textContent = 'JOUER';
              rightCol.appendChild(playA);
            }
          }

          item.append(mainCol, rightCol);
          listWrap.appendChild(item);
        });

        if (!me.userId) {
          const note = document.createElement('div');
          note.className = 'quest-desc';
          note.style.marginTop = '4px';
          note.textContent = 'Connecte-toi pour sauvegarder ta progression en jeu et réclamer tes récompenses en Arcoins.';
          listWrap.appendChild(note);
        }
      }

      loadAndRenderQuests();
      updateCountdown();
      questCountdownInterval = setInterval(updateCountdown, 1000);
    });
  }

  // ==================== CHASSE AU SECRET : CERTIFICATION CISCO ====================
  function syncCiscoSecretFromServer() {
    if (!window.ArcadaAuth || typeof window.ArcadaAuth.getCiscoSecretStatus !== 'function') return;
    window.ArcadaAuth.getCiscoSecretStatus().then((st) => {
      if (st && st.found) {
        ciscoSecretFound = true;
        ciscoSecretCarried = false;
      }
    }).catch(() => {});
  }

  function pickupCiscoCertificate() {
    if (ciscoSecretFound || ciscoSecretCarried) return;
    ciscoSecretCarried = true;
    if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
    spawnSparkles(me.x, me.y - 12, '#38bdf8', 18);
    spawnSparkles(me.x, me.y - 16, '#facc15', 14);
    showToast('CERTIFICATION CISCO TROUVÉE !', 'Rapporte-la vite au PNJ Cisco près de la Place Centrale !');
  }

  async function completeCiscoQuest() {
    if (ciscoSecretFound || ciscoClaimInFlight) return;
    ciscoClaimInFlight = true;
    const ciscoNpcRef = VILLAGERS.find((v) => v.kind === 'cisco_lost');
    if (ciscoNpcRef) {
      spawnSparkles(ciscoNpcRef.x, ciscoNpcRef.y - 14, '#4ade80', 22);
      spawnSparkles(ciscoNpcRef.x, ciscoNpcRef.y - 18, '#facc15', 18);
    }
    if (!me.userId || !window.ArcadaAuth || typeof window.ArcadaAuth.claimCiscoSecret !== 'function') {
      ciscoSecretCarried = false;
      ciscoClaimInFlight = false;
      showToast('QUÊTE SECRÈTE CISCO', 'Connecte-toi pour valider le succès « Certifié Cisco » et recevoir +1 500 AC !');
      if (window.ArcadaAuth && window.ArcadaAuth.openAuthModal) window.ArcadaAuth.openAuthModal('login');
      return;
    }
    try {
      const res = await window.ArcadaAuth.claimCiscoSecret();
      if (res && res.ok) {
        ciscoSecretFound = true;
        ciscoSecretCarried = false;
        const rewardAc = Number(res.reward_ac || 1500);
        showToast('QUÊTE SECRÈTE VALIDÉE !', `+${rewardAc.toLocaleString('fr-FR')} AC • Trophée « Certifié Cisco » débloqué !`);
        openModal('QUÊTE SECRÈTE ACCOMPLIE', (body) => {
          const box = document.createElement('div');
          box.style.cssText = 'display:flex;flex-direction:column;gap:12px;text-align:center;padding:8px 4px;';
          const h = document.createElement('div');
          h.style.cssText = 'font-size:0.9rem;font-weight:700;color:#4ade80;';
          h.textContent = 'CERTIFICATION CISCO RETROUVÉE !';
          const p = document.createElement('p');
          p.style.cssText = 'font-family:Pixelify Sans,Silkscreen,monospace;font-size:0.92rem;color:#e2e8f0;line-height:1.45;';
          p.textContent = 'Tu as retrouvé la certification Cisco perdue dans le Village et aidé le PNJ !';
          const rew = document.createElement('div');
          rew.style.cssText = 'padding:10px 14px;background:#0d1638;border:2px solid #facc15;color:#fef08a;font-size:0.72rem;font-weight:700;';
          rew.textContent = `RÉCOMPENSE : +${rewardAc.toLocaleString('fr-FR')} ARCOINS • TROPHÉE « CERTIFIÉ CISCO » DÉBLOQUÉ`;
          const okBtn = document.createElement('button');
          okBtn.type = 'button';
          okBtn.className = 'arc-btn arc-btn-green';
          okBtn.textContent = 'SUPER !';
          okBtn.addEventListener('click', closeModal);
          box.append(h, p, rew, okBtn);
          body.appendChild(box);
        });
      } else if (res && res.already_found) {
        ciscoSecretFound = true;
        ciscoSecretCarried = false;
        showToast('CERTIFICATION CISCO', 'Tu as déjà accompli cette quête secrète !');
      } else {
        ciscoSecretCarried = false;
        showToast('CERTIFICATION CISCO', (res && res.error) || 'Validation impossible pour le moment.');
      }
    } catch (err) {
      ciscoSecretCarried = false;
      showToast('CERTIFICATION CISCO', (err && err.message) || 'Erreur lors de la validation.');
    } finally {
      ciscoClaimInFlight = false;
    }
  }

  // ==================== FIL D'ACTUALITÉS DU SERVEUR (PANNEAU CLIGNOTANT) ====================
  function formatRelativeTimeFr(iso) {
    if (!iso) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'à l\'instant';
    if (diffSec < 3600) return `il y a ${Math.floor(diffSec / 60)} min`;
    if (diffSec < 86400) return `il y a ${Math.floor(diffSec / 3600)} h`;
    return `il y a ${Math.floor(diffSec / 86400)} j`;
  }

  function openServerNewsModal() {
    openModal('FIL D\'ACTUALITÉS DU SERVEUR', (body) => {
      const cardEl = modalBackdropEl && modalBackdropEl.querySelector('.village-modal-card');
      if (cardEl) cardEl.classList.add('is-wide-picker');

      const head = document.createElement('div');
      head.className = 'vnews-head-bar';
      const info = document.createElement('span');
      info.style.cssText = 'font-size:0.54rem;color:#cbd5e1;';
      info.textContent = 'EXPLOITS RÉCENTS DE TOUS LES JOUEURS EN DIRECT';
      const refBtn = document.createElement('button');
      refBtn.type = 'button';
      refBtn.className = 'arc-btn arc-btn-cyan';
      refBtn.textContent = 'ACTUALISER';
      head.append(info, refBtn);

      const listEl = document.createElement('div');
      listEl.className = 'vnews-list';
      listEl.innerHTML = '<div class="arc-friends-empty">Chargement des actualités du serveur...</div>';

      body.append(head, listEl);

      const EVENT_META = {
        rank_1:       { label: 'TOP 1 MONDIAL', color: '#facc15' },
        rank_up:      { label: 'NOUVEAU RANG',  color: '#22d3ee' },
        record:       { label: 'NOUVEAU RECORD',color: '#4ade80' },
        cisco_secret: { label: 'SECRET CISCO',  color: '#38bdf8' },
        win_1v1:      { label: 'DUEL 1V1',      color: '#ff2a85' },
        achievement:  { label: 'SUCCÈS',        color: '#a855f7' }
      };

      async function loadNews() {
        listEl.innerHTML = '<div class="arc-friends-empty">Actualisation...</div>';
        const rows = (window.ArcadaAuth && typeof window.ArcadaAuth.getVillageNews === 'function')
          ? await window.ArcadaAuth.getVillageNews(45)
          : [];
        listEl.innerHTML = '';
        if (!rows.length) {
          const emp = document.createElement('div');
          emp.className = 'arc-friends-empty';
          emp.textContent = 'Aucune actualité enregistrée pour le moment. Bats un record ou monte de rang pour apparaître ici !';
          listEl.appendChild(emp);
          return;
        }
        rows.forEach((r) => {
          const meta = EVENT_META[r.event_type] || { label: 'EXPLOIT', color: '#22d3ee' };
          const item = document.createElement('div');
          item.className = 'vnews-item';
          item.style.setProperty('--news-accent', meta.color);

          const main = document.createElement('div');
          main.className = 'vnews-item-main';
          const tag = document.createElement('span');
          tag.className = 'vnews-tag';
          tag.textContent = meta.label;
          const msg = document.createElement('div');
          msg.className = 'vnews-msg';
          msg.textContent = String(r.message || '');
          main.append(tag, msg);

          const tm = document.createElement('span');
          tm.className = 'vnews-time';
          tm.textContent = formatRelativeTimeFr(r.created_at);

          item.append(main, tm);
          listEl.appendChild(item);
        });
      }

      refBtn.addEventListener('click', loadNews);
      loadNews();
    });
  }

  // ==================== MUR DE POST-IT & GRAFFITIS ÉPHÉMÈRES (RESET 24H + TIMER) ====================
  const WALL_NOTE_COLORS = ['#fef08a', '#f9a8d4', '#67e8f9', '#86efac', '#fdba74', '#d8b4fe'];
  const WALL_GRAFF_PALETTE = [
    null, '#ffffff', '#22d3ee', '#ff2a85', '#facc15',
    '#4ade80', '#a855f7', '#fb923c', '#ef4444', '#38bdf8', '#0f172a'
  ];

  function renderGraffitiPixelsToCanvas(cv, pixelData) {
    const c = cv.getContext('2d');
    if (!c) return;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#070a1c';
    c.fillRect(0, 0, cv.width, cv.height);
    const str = String(pixelData || '');
    const cell = cv.width / 16;
    for (let i = 0; i < 256 && i < str.length; i++) {
      const idx = parseInt(str[i], 36);
      if (idx > 0 && WALL_GRAFF_PALETTE[idx]) {
        const gx = i % 16;
        const gy = Math.floor(i / 16);
        c.fillStyle = WALL_GRAFF_PALETTE[idx];
        c.fillRect(Math.floor(gx * cell), Math.floor(gy * cell), Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  function openWallModal() {
    openModal('MUR DE POST-IT & GRAFFITIS (24H)', (body) => {
      const cardEl = modalBackdropEl && modalBackdropEl.querySelector('.village-modal-card');
      if (cardEl) cardEl.classList.add('is-wide-picker');

      let remainSec = 86400;
      const head = document.createElement('div');
      head.className = 'vwall-head-bar';
      const headInfo = document.createElement('span');
      headInfo.style.cssText = 'font-size:0.54rem;color:#cbd5e1;';
      headInfo.textContent = 'PARTAGÉ PAR TOUS LES JOUEURS • EFFACÉ AUTOMATIQUEMENT TOUTES LES 24H';
      const timerPill = document.createElement('span');
      timerPill.className = 'quest-countdown-pill';
      timerPill.textContent = 'RESET : 24:00:00';
      head.append(headInfo, timerPill);

      function updateWallTimer() {
        const s = Math.max(0, Math.floor(remainSec));
        const hh = String(Math.floor(s / 3600)).padStart(2, '0');
        const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        timerPill.textContent = `RESET : ${hh}:${mm}:${ss}`;
        if (remainSec > 0) remainSec--;
      }

      // Composer (Post-it ou Graffiti 16x16)
      const tabsRow = document.createElement('div');
      tabsRow.className = 'vwall-tabs';
      const tabNote = document.createElement('button');
      tabNote.type = 'button'; tabNote.className = 'vwall-tab active'; tabNote.textContent = 'LAISSER UN POST-IT';
      const tabGraff = document.createElement('button');
      tabGraff.type = 'button'; tabGraff.className = 'vwall-tab'; tabGraff.textContent = 'PEINDRE UN GRAFFITI 16X16';
      tabsRow.append(tabNote, tabGraff);

      const composer = document.createElement('div');
      composer.className = 'vwall-composer';

      // --- Panel Post-it ---
      const notePanel = document.createElement('div');
      notePanel.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
      let selectedNoteColor = WALL_NOTE_COLORS[0];
      const noteSwatches = document.createElement('div');
      noteSwatches.className = 'vwall-swatches';
      WALL_NOTE_COLORS.forEach((col, idx) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'vwall-swatch' + (idx === 0 ? ' active' : '');
        sw.style.background = col;
        sw.setAttribute('aria-label', 'Couleur post-it');
        sw.addEventListener('click', () => {
          selectedNoteColor = col;
          noteSwatches.querySelectorAll('.vwall-swatch').forEach((x) => x.classList.remove('active'));
          sw.classList.add('active');
        });
        noteSwatches.appendChild(sw);
      });
      const noteInput = document.createElement('input');
      noteInput.type = 'text';
      noteInput.className = 'arc-input';
      noteInput.maxLength = 120;
      noteInput.placeholder = 'Ton message éphémère sur le mur (120 car. max)...';
      const noteSubmit = document.createElement('button');
      noteSubmit.type = 'button';
      noteSubmit.className = 'arc-btn arc-btn-green';
      noteSubmit.textContent = 'COLLER LE POST-IT';
      notePanel.append(noteSwatches, noteInput, noteSubmit);

      // --- Panel Graffiti 16x16 ---
      const graffPanel = document.createElement('div');
      graffPanel.style.cssText = 'display:none;flex-direction:column;gap:10px;';
      const pixels = new Uint8Array(256);
      let activeBrush = 2; // cyan par défaut
      const drawRow = document.createElement('div');
      drawRow.className = 'vwall-canvas-row';
      const drawCv = document.createElement('canvas');
      drawCv.width = 192;
      drawCv.height = 192;
      drawCv.className = 'vwall-draw-canvas';
      const drawCtx = drawCv.getContext('2d');

      function redrawEditor() {
        drawCtx.imageSmoothingEnabled = false;
        drawCtx.fillStyle = '#070a1c';
        drawCtx.fillRect(0, 0, 192, 192);
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const v = pixels[y * 16 + x];
            if (v > 0 && WALL_GRAFF_PALETTE[v]) {
              drawCtx.fillStyle = WALL_GRAFF_PALETTE[v];
              drawCtx.fillRect(x * 12, y * 12, 12, 12);
            }
            drawCtx.strokeStyle = 'rgba(148,163,184,0.12)';
            drawCtx.strokeRect(x * 12 + 0.5, y * 12 + 0.5, 11, 11);
          }
        }
      }
      redrawEditor();

      let painting = false;
      function paintAtEvent(ev) {
        const rect = drawCv.getBoundingClientRect();
        const gx = Math.floor(((ev.clientX - rect.left) / rect.width) * 16);
        const gy = Math.floor(((ev.clientY - rect.top) / rect.height) * 16);
        if (gx >= 0 && gx < 16 && gy >= 0 && gy < 16) {
          pixels[gy * 16 + gx] = activeBrush;
          redrawEditor();
        }
      }
      drawCv.addEventListener('pointerdown', (ev) => { painting = true; drawCv.setPointerCapture(ev.pointerId); paintAtEvent(ev); });
      drawCv.addEventListener('pointermove', (ev) => { if (painting) paintAtEvent(ev); });
      drawCv.addEventListener('pointerup', () => { painting = false; });
      drawCv.addEventListener('pointercancel', () => { painting = false; });

      const graffSide = document.createElement('div');
      graffSide.style.cssText = 'display:flex;flex-direction:column;gap:8px;flex:1;min-width:180px;';
      const graffSwatches = document.createElement('div');
      graffSwatches.className = 'vwall-swatches';
      WALL_GRAFF_PALETTE.forEach((col, idx) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'vwall-swatch' + (idx === activeBrush ? ' active' : '');
        if (idx === 0) {
          sw.style.background = 'repeating-linear-gradient(45deg,#1e293b 0 4px,#0f172a 4px 8px)';
          sw.textContent = 'X';
          sw.style.fontSize = '0.5rem';
          sw.style.color = '#f43f5e';
          sw.setAttribute('data-tooltip', 'Gomme');
        } else {
          sw.style.background = col;
        }
        sw.addEventListener('click', () => {
          activeBrush = idx;
          graffSwatches.querySelectorAll('.vwall-swatch').forEach((x) => x.classList.remove('active'));
          sw.classList.add('active');
        });
        graffSwatches.appendChild(sw);
      });
      const graffCaption = document.createElement('input');
      graffCaption.type = 'text';
      graffCaption.className = 'arc-input';
      graffCaption.maxLength = 60;
      graffCaption.placeholder = 'Titre optionnel (60 car. max)...';
      const graffBtns = document.createElement('div');
      graffBtns.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button'; clearBtn.className = 'arc-btn'; clearBtn.textContent = 'EFFACER';
      clearBtn.addEventListener('click', () => { pixels.fill(0); redrawEditor(); });
      const graffSubmit = document.createElement('button');
      graffSubmit.type = 'button'; graffSubmit.className = 'arc-btn arc-btn-cyan'; graffSubmit.textContent = 'PEINDRE SUR LE MUR';
      graffBtns.append(graffSubmit, clearBtn);
      graffSide.append(graffSwatches, graffCaption, graffBtns);
      drawRow.append(drawCv, graffSide);
      graffPanel.appendChild(drawRow);

      const statusMsg = document.createElement('div');
      statusMsg.style.cssText = 'font-size:0.56rem;color:#facc15;min-height:14px;';

      composer.append(tabsRow, notePanel, graffPanel, statusMsg);

      tabNote.addEventListener('click', () => {
        tabNote.classList.add('active'); tabGraff.classList.remove('active');
        notePanel.style.display = 'flex'; graffPanel.style.display = 'none';
      });
      tabGraff.addEventListener('click', () => {
        tabGraff.classList.add('active'); tabNote.classList.remove('active');
        graffPanel.style.display = 'flex'; notePanel.style.display = 'none';
      });

      const gridEl = document.createElement('div');
      gridEl.className = 'vwall-grid';
      gridEl.innerHTML = '<div class="arc-friends-empty">Chargement du mur...</div>';

      body.append(head, composer, gridEl);

      async function loadWall() {
        const res = (window.ArcadaAuth && typeof window.ArcadaAuth.getVillageWallPosts === 'function')
          ? await window.ArcadaAuth.getVillageWallPosts()
          : { posts: [], reset_in_sec: 86400 };
        remainSec = Math.max(0, Number(res.reset_in_sec || 0));
        updateWallTimer();
        gridEl.innerHTML = '';
        if (!res.posts || !res.posts.length) {
          const emp = document.createElement('div');
          emp.className = 'arc-friends-empty';
          emp.style.gridColumn = '1 / -1';
          emp.textContent = 'Le mur vient d\'être nettoyé ! Sois le premier à coller un post-it ou peindre un graffiti aujourd\'hui.';
          gridEl.appendChild(emp);
          return;
        }
        res.posts.forEach((post) => {
          const card = document.createElement('div');
          const isGraff = post.kind === 'graffiti';
          card.className = 'vwall-post ' + (isGraff ? 'is-graffiti' : 'is-note');
          if (!isGraff) card.style.background = post.color || '#fef08a';

          const authRow = document.createElement('div');
          authRow.className = 'vwall-post-author';
          const nm = document.createElement('span');
          nm.textContent = post.username || 'JOUEUR';
          const tm = document.createElement('span');
          tm.textContent = formatRelativeTimeFr(post.created_at);
          authRow.append(nm, tm);
          card.appendChild(authRow);

          if (isGraff && post.pixel_data) {
            const art = document.createElement('canvas');
            art.width = 128;
            art.height = 128;
            art.className = 'vwall-post-art';
            renderGraffitiPixelsToCanvas(art, post.pixel_data);
            card.appendChild(art);
          }
          if (post.content) {
            const txt = document.createElement('div');
            txt.className = 'vwall-post-text';
            txt.textContent = post.content;
            card.appendChild(txt);
          }
          gridEl.appendChild(card);
        });
      }

      noteSubmit.addEventListener('click', async () => {
        if (!me.userId) {
          if (window.ArcadaAuth && window.ArcadaAuth.openAuthModal) window.ArcadaAuth.openAuthModal('login');
          return;
        }
        const val = noteInput.value.trim();
        if (val.length < 2) { statusMsg.textContent = 'Écris au moins 2 caractères.'; return; }
        noteSubmit.disabled = true;
        statusMsg.textContent = 'Publication du post-it...';
        try {
          await window.ArcadaAuth.createVillageWallPost({ kind: 'note', text: val, color: selectedNoteColor });
          noteInput.value = '';
          statusMsg.textContent = 'Post-it collé sur le mur !';
          if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
          await loadWall();
        } catch (err) {
          statusMsg.textContent = (err && err.message) || 'Erreur de publication.';
        } finally {
          noteSubmit.disabled = false;
        }
      });

      graffSubmit.addEventListener('click', async () => {
        if (!me.userId) {
          if (window.ArcadaAuth && window.ArcadaAuth.openAuthModal) window.ArcadaAuth.openAuthModal('login');
          return;
        }
        let nonEmpty = 0;
        let encoded = '';
        for (let i = 0; i < 256; i++) {
          if (pixels[i] > 0) nonEmpty++;
          encoded += pixels[i].toString(36);
        }
        if (nonEmpty < 3) { statusMsg.textContent = 'Dessine au moins 3 pixels avant de publier !'; return; }
        graffSubmit.disabled = true;
        statusMsg.textContent = 'Publication du graffiti...';
        try {
          await window.ArcadaAuth.createVillageWallPost({ kind: 'graffiti', text: graffCaption.value.trim(), pixelData: encoded });
          pixels.fill(0);
          redrawEditor();
          graffCaption.value = '';
          statusMsg.textContent = 'Graffiti peint sur le mur !';
          if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
          await loadWall();
        } catch (err) {
          statusMsg.textContent = (err && err.message) || 'Erreur de publication.';
        } finally {
          graffSubmit.disabled = false;
        }
      });

      loadWall();
      wallCountdownInterval = setInterval(updateWallTimer, 1000);
    });
  }

  // ==================== ATELIER AVATAR (SKIN DÉPART HOMME / FEMME + PERSONNALISATION) ====================
  function openCabinModal() {
    const draft = Object.assign({}, me.cfg);
    openModal('ATELIER AVATAR 16-BIT', (body) => {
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

      let previewDir = 'down';
      function redrawPreview() {
        pctx.clearRect(0, 0, 48, 48);
        pctx.fillStyle = '#121c38';
        pctx.fillRect(0, 0, 48, 48);
        pctx.save();
        pctx.scale(2, 2);
        drawPixelCharacter(pctx, 12, 22, draft, previewDir, 0, false);
        pctx.restore();
      }
      redrawPreview();

      const rotBtn = document.createElement('button');
      rotBtn.type = 'button';
      rotBtn.className = 'avatar-step-btn';
      rotBtn.textContent = 'TOURNER';
      const dirs = ['down', 'right', 'up', 'left'];
      rotBtn.addEventListener('click', () => {
        previewDir = dirs[(dirs.indexOf(previewDir) + 1) % dirs.length];
        redrawPreview();
      });

      const lbl = document.createElement('span');
      lbl.style.fontSize = '0.56rem';
      lbl.style.color = '#93c5fd';
      lbl.textContent = me.username;
      prevBox.append(prevCanvas, rotBtn, lbl);

      const ctrlCol = document.createElement('div');
      ctrlCol.className = 'avatar-controls-col';

      // Sélecteur Skin de départ Homme / Femme (inclus gratuitement dès la création)
      const genderRow = document.createElement('div');
      genderRow.className = 'avatar-gender-row';
      const gLbl = document.createElement('span');
      gLbl.textContent = 'SKIN DÉPART';
      const gToggle = document.createElement('div');
      gToggle.className = 'avatar-gender-toggle';

      const maleBtn = document.createElement('button');
      maleBtn.type = 'button';
      maleBtn.className = 'avatar-gender-btn' + (draft.gender !== 'female' ? ' is-active' : '');
      maleBtn.textContent = 'HOMME';
      maleBtn.setAttribute('data-tooltip', 'Skin Homme gratuit inclus dans le Casier');

      const femaleBtn = document.createElement('button');
      femaleBtn.type = 'button';
      femaleBtn.className = 'avatar-gender-btn is-female' + (draft.gender === 'female' ? ' is-active' : '');
      femaleBtn.textContent = 'FEMME';
      femaleBtn.setAttribute('data-tooltip', 'Skin Femme gratuit inclus dans le Casier');

      function setGender(g) {
        draft.gender = g === 'female' ? 'female' : 'male';
        maleBtn.classList.toggle('is-active', draft.gender !== 'female');
        femaleBtn.classList.toggle('is-active', draft.gender === 'female');
        redrawPreview();
      }
      maleBtn.addEventListener('click', () => setGender('male'));
      femaleBtn.addEventListener('click', () => setGender('female'));

      gToggle.append(maleBtn, femaleBtn);
      genderRow.append(gLbl, gToggle);
      ctrlCol.appendChild(genderRow);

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
        prevB.type = 'button'; prevB.className = 'avatar-step-btn'; prevB.textContent = '<';
        const valEl = document.createElement('span');
        valEl.className = 'avatar-step-val';
        valEl.textContent = f.names[draft[f.key] % f.max];
        const nextB = document.createElement('button');
        nextB.type = 'button'; nextB.className = 'avatar-step-btn'; nextB.textContent = '>';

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
        me.cfg = normalizeAvatarCfg(draft);
        try {
          if (window.ArcadaAuth && window.ArcadaAuth.updateAvatarConfig) {
            await window.ArcadaAuth.updateAvatarConfig(me.cfg);
          } else {
            window.localStorage.setItem('arcada_avatar_cfg_v1', JSON.stringify(me.cfg));
          }
        } catch (_) {}
        syncPresenceTrack();
        broadcastMyPosition();
        spawnSparkles(me.x, me.y - 14, '#facc15', 10);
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
      if (window.ArcadaAuth && typeof window.ArcadaAuth.createAvatarEl === 'function') {
        left.appendChild(window.ArcadaAuth.createAvatarEl({ username: rp.username, avatar_url: rp.avatarUrl || null }));
      }
      const info = document.createElement('div');
      info.className = 'arc-friend-info';
      const nameRow = document.createElement('div');
      nameRow.className = 'arc-friend-name-row';
      const nm = document.createElement('span');
      nm.className = 'arc-friend-name';
      nm.textContent = rp.username;
      nameRow.appendChild(nm);
      if (window.ArcadaAuth) {
        const admB = window.ArcadaAuth.createAdminBadge(rp.username, { compact: true });
        if (admB) nameRow.appendChild(admB);
        const sp = window.ArcadaAuth.createSpecialBadge(rp.username, { compact: true });
        if (sp) nameRow.appendChild(sp);
      }

      const status = document.createElement('div');
      status.className = 'arc-friend-status is-online';
      const dot = document.createElement('span');
      dot.className = 'arc-friend-dot';
      const stMeta = (rp.userId && window.ArcadaFriends)
        ? window.ArcadaFriends.getStatusMeta(rp.userId)
        : { label: rp.activityLabel || 'EN PROMENADE DANS LE VILLAGE' };
      const txt = document.createElement('span');
      txt.textContent = rp.activityLabel || stMeta.label;
      status.append(dot, txt);

      const rankLine = document.createElement('div');
      rankLine.className = 'arc-friend-status';
      rankLine.style.color = '#facc15';
      rankLine.textContent = rp.userId ? 'RANG MONDIAL : CHARGEMENT...' : 'VISITEUR INVITÉ (NON CLASSÉ)';
      info.append(nameRow, status, rankLine);
      left.appendChild(info);
      row.appendChild(left);
      body.appendChild(row);

      if (rp.userId && window.ArcadaAuth && typeof window.ArcadaAuth.getGlobalLeaderboard === 'function') {
        window.ArcadaAuth.getGlobalLeaderboard(200).then((rows) => {
          if (!Array.isArray(rows)) { rankLine.textContent = 'RANG MONDIAL : NON CLASSÉ'; return; }
          const idx = rows.findIndex((r) => String(r.user_id) === String(rp.userId));
          if (idx >= 0) {
            rankLine.textContent = `RANG MONDIAL : #${idx + 1} — ${Number(rows[idx].global_score || 0).toLocaleString('fr-FR')} PTS`;
          } else {
            rankLine.textContent = 'RANG MONDIAL : NON CLASSÉ';
          }
        }).catch(() => { rankLine.textContent = 'RANG MONDIAL : INDISPONIBLE'; });
      }

      const actions = document.createElement('div');
      actions.style.display = 'flex'; actions.style.gap = '8px'; actions.style.flexWrap = 'wrap';
      if (rp.userId && window.ArcadaFriends) {
        actions.appendChild(window.ArcadaFriends.createFriendActionButton({ id: rp.userId, username: rp.username }));
      }
      if (rp.userId) {
        const curSnap = window.ArcadaAuth ? window.ArcadaAuth.getState() : null;
        if (curSnap && curSnap.user && curSnap.user.id !== rp.userId && typeof window.ArcadaAuth.openCompareModal === 'function') {
          const cmpBtn = document.createElement('button');
          cmpBtn.type = 'button';
          cmpBtn.className = 'arc-btn arc-btn-green';
          cmpBtn.textContent = 'COMPARER';
          cmpBtn.addEventListener('click', () => {
            closeModal();
            window.ArcadaAuth.openCompareModal(rp.userId);
          });
          actions.appendChild(cmpBtn);
        }
        const profileLink = document.createElement('a');
        profileLink.href = `profile.html?user=${encodeURIComponent(rp.userId)}`;
        profileLink.className = 'village-btn village-btn-gold';
        profileLink.textContent = 'VOIR LE PROFIL COMPLET';
        actions.appendChild(profileLink);
      } else {
        const note = document.createElement('span');
        note.className = 'arc-friends-empty';
        note.textContent = 'Ce joueur visite le village en mode invité.';
        actions.appendChild(note);
      }
      if (rp.userId && window.ArcadaChat && typeof window.ArcadaChat.openDm === 'function') {
        const mpBtn = document.createElement('button');
        mpBtn.type = 'button'; mpBtn.className = 'arc-btn arc-btn-cyan'; mpBtn.textContent = 'MESSAGE PRIVÉ';
        mpBtn.addEventListener('click', () => {
          closeModal();
          window.ArcadaChat.openDm({ id: rp.userId, username: rp.username, avatar_url: rp.avatarUrl || null });
        });
        actions.appendChild(mpBtn);
      }
      body.appendChild(actions);
    });
  }

  // ==================== TCHAT DU VILLAGE TEMPS RÉEL (MAJUSCULES + MINUSCULES) ====================
  function appendVillageChatLine(author, text, isSystem = false) {
    if (!chatLogEl) return;
    const line = document.createElement('div');
    line.className = 'village-chat-line';
    const aEl = document.createElement('span');
    aEl.className = 'village-chat-author' + (isSystem ? ' is-sys' : '');
    aEl.textContent = `${author}:`;
    const tEl = document.createElement('span');
    tEl.textContent = ' ' + text;
    line.append(aEl, tEl);
    chatLogEl.appendChild(line);
    while (chatLogEl.children.length > 40) chatLogEl.removeChild(chatLogEl.firstChild);
    chatLogEl.scrollTop = chatLogEl.scrollHeight;
  }

  function showChatError(msg) {
    if (!chatErrEl) return;
    if (!msg) { chatErrEl.textContent = ''; chatErrEl.classList.add('hidden'); }
    else { chatErrEl.textContent = msg; chatErrEl.classList.remove('hidden'); }
  }

  function sendVillageChat(rawText) {
    const clean = sanitizeText(rawText, 120);
    if (!clean) return;
    const now = Date.now();
    const diff = now - lastChatSentAt;
    if (diff < CHAT_COOLDOWN_MS) {
      showChatError(`Anti-spam : attends ${((CHAT_COOLDOWN_MS - diff) / 1000).toFixed(1)}s.`);
      return;
    }
    showChatError('');
    lastChatSentAt = now;
    me.bubbleText = clean;
    me.bubbleTimer = 6.0;
    appendVillageChatLine(me.username, clean, false);

    if (villageChannel && villageChannelSubscribed) {
      villageChannel.send({
        type: 'broadcast',
        event: 'village_chat',
        payload: { key: me.id, userId: me.userId, username: me.username, text: clean }
      }).catch(() => {});
    }
  }

  // ==================== SALON PRIVÉ ONLINE (ARÈNE ONLINE) ====================
  function broadcastLobbyGameSelection() {
    if (!isPrivateLobby || lobbyHostKey !== me.id || !villageChannel || !villageChannelSubscribed) return;
    try {
      villageChannel.send({
        type: 'broadcast',
        event: 'LOBBY_GAME_SELECT',
        payload: { gameId: lobbySelectedGameId, options: lobbySelectedOptions, hostId: me.id }
      });
    } catch (_) {}
  }

  function transferLobbyHost(targetMember) {
    if (!isPrivateLobby || !targetMember || targetMember.key === me.id || targetMember.inMatch) return;
    if (lobbyHostKey !== me.id) return;
    const nowTs = Date.now();
    lobbyExplicitHostKey = targetMember.key;
    lobbyExplicitHostTs = nowTs;
    lobbyHostKey = targetMember.key;
    syncPresenceTrack();
    if (villageChannel && villageChannelSubscribed) {
      try {
        villageChannel.send({
          type: 'broadcast',
          event: 'LOBBY_TRANSFER_HOST',
          payload: { newHostKey: targetMember.key, byKey: me.id, byName: me.username, toName: targetMember.username, ts: nowTs }
        });
      } catch (_) {}
    }
    const msg = `Tu as passé le rôle de Chef à ${targetMember.username} !`;
    appendVillageChatLine('CHEF', msg, true);
    showToast('CHEF TRANSFÉRÉ', msg);
    renderLobbyHud();
  }

  function openLobbyGamePickerModal() {
    if (!isPrivateLobby || lobbyHostKey !== me.id || !window.ArcadaOnline) return;
    const freeMembers = lobbyMembers.filter((m) => !m.inMatch);
    const inMatchCount = lobbyMembers.length - freeMembers.length;

    openModal('CHOISIR UN JEU MULTIJOUEUR', (body) => {
      const cardEl = modalBackdropEl && modalBackdropEl.querySelector('.village-modal-card');
      if (cardEl) cardEl.classList.add('is-wide-picker');

      const info = document.createElement('p');
      info.className = 'arc-friends-empty';
      info.textContent = `Joueurs disponibles dans le salon : ${Math.max(1, freeMembers.length)}/${window.ArcadaOnline.MAX_LOBBY_PLAYERS}` +
        (inMatchCount > 0 ? ` (${inMatchCount} en partie en parallèle)` : '') +
        ' • Lancement autorisé dès 1 joueur !';
      body.appendChild(info);

      let draftGameId = lobbySelectedGameId || 'sketch-rush';
      let draftOpts = Object.assign({ variant: 'classic', track: 'stade8', cluckMode: 'battle_royale' }, lobbySelectedOptions || {});
      let draftPickedKeys = new Set();

      const grid = document.createElement('div');
      grid.className = 'lobby-game-picker-grid';
      const suboptWrap = document.createElement('div');
      const submatchWrap = document.createElement('div');

      function resetPickedForGame(gDef) {
        draftPickedKeys = new Set();
        const maxP = gDef ? gDef.maxPlayers : 10;
        const selfFirst = [...freeMembers.filter((m) => m.key === me.id), ...freeMembers.filter((m) => m.key !== me.id)];
        selfFirst.slice(0, maxP).forEach((m) => draftPickedKeys.add(m.key));
      }

      function renderSubmatchSelector() {
        submatchWrap.textContent = '';
        const gDef = window.ArcadaOnline.getGameDef(draftGameId);
        if (!gDef || freeMembers.length <= gDef.maxPlayers) return;
        const box = document.createElement('div');
        box.className = 'lobby-submatch-picker';
        const lbl = document.createElement('span');
        lbl.textContent = `SOUS-MATCH PARALLÈLE (MAX ${gDef.maxPlayers} J — LES AUTRES RESTENT LIBRES DANS L'ARÈNE) :`;
        box.appendChild(lbl);

        freeMembers.forEach((m) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lobby-submatch-pill' + (draftPickedKeys.has(m.key) ? ' is-picked' : '');
          b.textContent = m.username + (m.key === me.id ? ' (TOI)' : '');
          if (m.key === me.id) {
            b.disabled = true;
            b.setAttribute('data-tooltip', 'Le Chef participe au sous-match lancé');
          } else {
            b.addEventListener('click', () => {
              if (draftPickedKeys.has(m.key)) draftPickedKeys.delete(m.key);
              else {
                if (draftPickedKeys.size >= gDef.maxPlayers) {
                  const removable = Array.from(draftPickedKeys).find((k) => k !== me.id);
                  if (removable) draftPickedKeys.delete(removable);
                }
                draftPickedKeys.add(m.key);
              }
              renderSubmatchSelector();
            });
          }
          box.appendChild(b);
        });
        submatchWrap.appendChild(box);
      }

      function renderSubopts() {
        suboptWrap.textContent = '';
        const gDef = window.ArcadaOnline.getGameDef(draftGameId);
        if (!gDef) return;
        if (gDef.hasVariant) {
          const bar = document.createElement('div'); bar.className = 'lobby-subopt-bar';
          const lbl = document.createElement('span'); lbl.textContent = 'VARIANTE PONG :';
          bar.appendChild(lbl);
          [{ id: 'classic', label: 'CLASSIQUE' }, { id: 'super', label: 'SUPER PONG' }].forEach((v) => {
            const b = document.createElement('button'); b.type = 'button';
            b.className = 'lobby-subopt-btn' + (draftOpts.variant === v.id ? ' is-active' : '');
            b.textContent = v.label;
            b.addEventListener('click', () => { draftOpts.variant = v.id; renderSubopts(); });
            bar.appendChild(b);
          });
          suboptWrap.appendChild(bar);
        } else if (gDef.hasTrack) {
          const bar = document.createElement('div'); bar.className = 'lobby-subopt-bar';
          const lbl = document.createElement('span'); lbl.textContent = 'CIRCUIT RC :';
          bar.appendChild(lbl);
          window.ArcadaOnline.RC_TRACKS.forEach((tr) => {
            const b = document.createElement('button'); b.type = 'button';
            b.className = 'lobby-subopt-btn' + (draftOpts.track === tr.id ? ' is-active' : '');
            b.textContent = tr.name;
            b.addEventListener('click', () => { draftOpts.track = tr.id; renderSubopts(); });
            bar.appendChild(b);
          });
          suboptWrap.appendChild(bar);
        } else if (gDef.hasCluckMode) {
          const bar = document.createElement('div'); bar.className = 'lobby-subopt-bar';
          const lbl = document.createElement('span'); lbl.textContent = 'MODE POULET ROAD :';
          bar.appendChild(lbl);
          (window.ArcadaOnline.CLUCK_MODES || []).forEach((cm) => {
            const b = document.createElement('button'); b.type = 'button';
            b.className = 'lobby-subopt-btn' + (draftOpts.cluckMode === cm.id ? ' is-active' : '');
            b.textContent = cm.name;
            b.addEventListener('click', () => { draftOpts.cluckMode = cm.id; renderSubopts(); });
            bar.appendChild(b);
          });
          suboptWrap.appendChild(bar);
        }
      }

      function getGameDisplayName(gDef) {
        if (!gDef) return '';
        if (gDef.id === 'cluck-dash') return 'Poulet Road';
        return String(gDef.name || '').replace(/Cluck Dash/gi, 'Poulet Road');
      }

      const cardEls = new Map();
      window.ArcadaOnline.ONLINE_GAMES.forEach((g) => {
        if (g && g.id === 'cluck-dash') { try { g.name = 'Poulet Road'; } catch (_) {} }
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'lobby-game-opt' + (draftGameId === g.id ? ' is-selected' : '');

        const thumbWrap = document.createElement('div'); thumbWrap.className = 'lobby-game-thumb-wrap';
        const thumbCanvas = document.createElement('canvas'); thumbCanvas.className = 'lobby-game-thumb';
        thumbCanvas.width = 320; thumbCanvas.height = 190;
        window.ArcadaOnline.renderGameThumb(thumbCanvas, g.id);
        thumbWrap.appendChild(thumbCanvas);
        if (g.exclusiveOnline) {
          const exTag = document.createElement('span'); exTag.className = 'lobby-game-excl-tag';
          exTag.textContent = 'ONLINE EXCLUSIF'; thumbWrap.appendChild(exTag);
        }
        const head = document.createElement('div'); head.className = 'lobby-game-opt-head';
        const nm = document.createElement('span'); nm.className = 'lobby-game-opt-name'; nm.textContent = getGameDisplayName(g);
        const badge = document.createElement('span'); badge.className = 'lobby-game-opt-badge'; badge.textContent = g.playersLabel;
        head.append(nm, badge);
        const desc = document.createElement('div'); desc.className = 'lobby-game-opt-desc';
        desc.textContent = String(g.desc || '').replace(/Cluck Dash/gi, 'Poulet Road');

        card.append(thumbWrap, head, desc);
        card.addEventListener('click', () => {
          draftGameId = g.id;
          cardEls.forEach((el, id) => el.classList.toggle('is-selected', id === draftGameId));
          resetPickedForGame(g);
          renderSubopts();
          renderSubmatchSelector();
        });
        cardEls.set(g.id, card);
        grid.appendChild(card);
      });

      resetPickedForGame(window.ArcadaOnline.getGameDef(draftGameId));
      renderSubopts();
      renderSubmatchSelector();

      const footer = document.createElement('div');
      footer.style.display = 'flex'; footer.style.justifyContent = 'flex-end'; footer.style.gap = '8px'; footer.style.flexWrap = 'wrap';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button'; confirmBtn.className = 'village-btn village-btn-gold'; confirmBtn.textContent = 'VALIDER CE JEU';
      confirmBtn.addEventListener('click', () => {
        lobbySelectedGameId = draftGameId;
        lobbySelectedOptions = Object.assign({}, draftOpts);
        lobbySelectedParticipants = Array.from(draftPickedKeys);
        broadcastLobbyGameSelection();
        renderLobbyHud();
        const gDef = window.ArcadaOnline.getGameDef(lobbySelectedGameId);
        if (gDef) showToast('ARÈNE ONLINE', `Jeu sélectionné : ${getGameDisplayName(gDef)} (${gDef.playersLabel}).`);
        closeModal();
      });

      const launchNowBtn = document.createElement('button');
      launchNowBtn.type = 'button'; launchNowBtn.className = 'village-btn village-btn-primary'; launchNowBtn.textContent = 'VALIDER & LANCER';
      launchNowBtn.addEventListener('click', () => {
        lobbySelectedGameId = draftGameId;
        lobbySelectedOptions = Object.assign({}, draftOpts);
        lobbySelectedParticipants = Array.from(draftPickedKeys);
        broadcastLobbyGameSelection();
        renderLobbyHud();
        closeModal();
        launchLobbyMatch();
      });

      footer.append(confirmBtn, launchNowBtn);
      body.append(grid, suboptWrap, submatchWrap, footer);
    });
  }

  function handleIncomingGameStart(payload) {
    if (!isPrivateLobby || !payload || !payload.gameId || !payload.matchId || lobbyLaunchInProgress) return;
    if (!window.ArcadaOnline) return;
    const gDef = window.ArcadaOnline.getGameDef(payload.gameId);
    if (!gDef) return;
    const playersList = Array.isArray(payload.players) ? payload.players : [];
    const amIParticipant = playersList.length === 0 || playersList.some((p) => p && p.key === me.id);
    if (!amIParticipant) {
      const names = playersList.map((p) => p.username).filter(Boolean).join(', ');
      const gName = gDef.id === 'cluck-dash' ? 'Poulet Road' : gDef.name;
      const msg = `${names || 'Un groupe'} lance ${gName} en parallèle ! Tu restes libre dans l'arène.`;
      appendVillageChatLine('SALON', msg, true);
      showToast('SOUS-MATCH EN COURS', msg, 3600);
      return;
    }
    lobbyLaunchInProgress = true;
    const fullPayload = {
      gameId: gDef.id,
      matchId: String(payload.matchId),
      players: playersList,
      hostId: payload.hostId || lobbyHostKey,
      lobbyCode,
      options: payload.options || {}
    };
    window.ArcadaOnline.saveMatchPayload(fullPayload);
    const launchName = gDef.id === 'cluck-dash' ? 'Poulet Road' : gDef.name;
    showToast('MATCH EN LIGNE', `Lancement de ${launchName}...`, 2200);
    const qs = new URLSearchParams({ match: fullPayload.matchId, lobby: lobbyCode, host: fullPayload.hostId || '' });
    if (fullPayload.options && fullPayload.options.variant) qs.set('variant', fullPayload.options.variant);
    if (fullPayload.options && fullPayload.options.track) qs.set('track', fullPayload.options.track);
    if (fullPayload.options && fullPayload.options.cluckMode) qs.set('mode', fullPayload.options.cluckMode);
    setTimeout(() => { window.location.href = `${gDef.path}?${qs.toString()}`; }, 180);
  }

  function launchLobbyMatch() {
    if (!isPrivateLobby || !window.ArcadaOnline) return;
    if (lobbyHostKey !== me.id) { showToast('CHEF DE GROUPE', 'Seul le Chef de groupe peut lancer la partie.'); return; }
    if (!lobbySelectedGameId) { openLobbyGamePickerModal(); return; }
    const gDef = window.ArcadaOnline.getGameDef(lobbySelectedGameId);
    if (!gDef) { openLobbyGamePickerModal(); return; }
    if (!villageChannel || !villageChannelSubscribed) {
      showToast('CONNEXION', 'Connexion au salon en cours, réessaie dans un instant.');
      return;
    }

    const freeMembers = lobbyMembers.filter((m) => !m.inMatch);
    let chosenPool = [];
    if (freeMembers.length > gDef.maxPlayers && Array.isArray(lobbySelectedParticipants) && lobbySelectedParticipants.length > 0) {
      const pickedSet = new Set(lobbySelectedParticipants);
      pickedSet.add(me.id);
      chosenPool = freeMembers.filter((m) => pickedSet.has(m.key));
      if (chosenPool.length < Math.min(gDef.maxPlayers, freeMembers.length)) {
        freeMembers.forEach((m) => {
          if (chosenPool.length < gDef.maxPlayers && !chosenPool.some((c) => c.key === m.key)) chosenPool.push(m);
        });
      }
    } else {
      chosenPool = [...freeMembers.filter((m) => m.key === me.id), ...freeMembers.filter((m) => m.key !== me.id)].slice(0, gDef.maxPlayers);
    }
    if (chosenPool.length === 0) chosenPool = [{ key: me.id, userId: me.userId, username: me.username }];

    const matchId = window.ArcadaOnline.generateMatchId(lobbyCode);
    const myEquippedSkin = (window.ArcadaSkinEngine && typeof window.ArcadaSkinEngine.getEquippedGameSkin === 'function')
      ? window.ArcadaSkinEngine.getEquippedGameSkin(gDef.id)
      : null;

    const orderedPlayers = chosenPool.slice(0, gDef.maxPlayers).map((m, idx) => ({
      key: m.key,
      userId: m.userId || null,
      username: m.username,
      slot: idx,
      skinId: m.key === me.id ? (myEquippedSkin ? myEquippedSkin.id : null) : null
    }));

    const payload = {
      gameId: gDef.id,
      matchId,
      players: orderedPlayers,
      hostId: me.id,
      lobbyCode,
      options: Object.assign({}, lobbySelectedOptions)
    };
    try { villageChannel.send({ type: 'broadcast', event: 'GAME_START', payload }); } catch (_) {}
    handleIncomingGameStart(payload);
  }

  function renderLobbyHud() {
    if (!isPrivateLobby) return;
    if (lobbyCodeValEl) lobbyCodeValEl.textContent = lobbyCode;
    const count = Math.max(1, lobbyMembers.length);
    const maxCap = (window.ArcadaOnline && window.ArcadaOnline.MAX_LOBBY_PLAYERS) || 10;
    if (lobbyPlayersCountEl) lobbyPlayersCountEl.textContent = `${count}/${maxCap} JOUEUR${count > 1 ? 'S' : ''}`;
    const amIHost = lobbyHostKey === me.id;
    if (lobbyPlayersListEl) {
      lobbyPlayersListEl.textContent = '';
      lobbyMembers.forEach((m) => {
        const isH = m.key === lobbyHostKey && !m.inMatch;
        const isS = m.key === me.id;
        const chip = document.createElement('span');
        chip.className = 'lobby-player-chip' + (isH ? ' is-host' : '') + (isS ? ' is-self' : '') + (m.inMatch ? ' is-in-match' : '');
        if (isH && window.ArcadaOnline) chip.appendChild(window.ArcadaOnline.createCrownSvg(11));
        const lbl = document.createElement('span');
        lbl.textContent = m.username + (isH ? ' (CHEF)' : '') + (isS && !isH ? ' (TOI)' : '');
        chip.appendChild(lbl);
        if (window.ArcadaAuth) {
          const admB = window.ArcadaAuth.createAdminBadge(m.username, { compact: true });
          if (admB) chip.appendChild(admB);
          const spB = window.ArcadaAuth.createSpecialBadge(m.username, { compact: true });
          if (spB) chip.appendChild(spB);
        }
        if (m.inMatch) {
          const badge = document.createElement('span');
          badge.className = 'lobby-inmatch-badge';
          badge.textContent = m.matchGameName ? `EN PARTIE · ${m.matchGameName}` : 'EN PARTIE';
          chip.appendChild(badge);
        } else if (amIHost && !isS && window.ArcadaOnline) {
          const passBtn = document.createElement('button');
          passBtn.type = 'button';
          passBtn.className = 'lobby-pass-host-btn';
          passBtn.setAttribute('data-tooltip', `Désigner ${m.username} comme nouveau Chef du salon`);
          passBtn.appendChild(window.ArcadaOnline.createCrownSvg(10));
          const pTxt = document.createElement('span');
          pTxt.textContent = 'PASSER CHEF';
          passBtn.appendChild(pTxt);
          passBtn.addEventListener('click', (ev) => { ev.stopPropagation(); transferLobbyHost(m); });
          chip.appendChild(passBtn);
        }
        lobbyPlayersListEl.appendChild(chip);
      });
    }

    const gDef = (lobbySelectedGameId && window.ArcadaOnline) ? window.ArcadaOnline.getGameDef(lobbySelectedGameId) : null;
    const showAdminBots = count === 1 && Boolean(window.ArcadaOnline && window.ArcadaOnline.isBotTestAdmin && window.ArcadaOnline.isBotTestAdmin());
    if (!showAdminBots) lobbySelectedOptions.botsTest = false;
    if (lobbyHostControlsEl) {
      lobbyHostControlsEl.classList.toggle('hidden', !amIHost);
      if (!lobbyAdminBotsBtnEl) {
        lobbyAdminBotsBtnEl = document.createElement('button');
        lobbyAdminBotsBtnEl.type = 'button';
        lobbyAdminBotsBtnEl.className = 'village-btn';
        lobbyAdminBotsBtnEl.style.fontSize = '0.52rem';
        lobbyAdminBotsBtnEl.style.padding = '5px 8px';
        lobbyAdminBotsBtnEl.style.borderColor = '#a855f7';
        lobbyAdminBotsBtnEl.style.background = '#2b124c';
        lobbyAdminBotsBtnEl.style.color = '#e9d5ff';
        lobbyAdminBotsBtnEl.addEventListener('click', () => {
          lobbySelectedOptions.botsTest = !lobbySelectedOptions.botsTest;
          renderLobbyHud();
        });
        lobbyHostControlsEl.appendChild(lobbyAdminBotsBtnEl);
      }
      lobbyAdminBotsBtnEl.style.display = showAdminBots ? '' : 'none';
      lobbyAdminBotsBtnEl.textContent = lobbySelectedOptions.botsTest ? 'BOTS TEST : ON (ADMIN)' : 'BOTS TEST (ADMIN)';
      lobbyAdminBotsBtnEl.style.borderColor = lobbySelectedOptions.botsTest ? '#4ade80' : '#a855f7';
      lobbyAdminBotsBtnEl.style.background = lobbySelectedOptions.botsTest ? '#14532d' : '#2b124c';
    }
    const gDefName = gDef ? (gDef.id === 'cluck-dash' ? 'Poulet Road' : gDef.name) : '';
    if (lobbyChooseGameBtnEl) lobbyChooseGameBtnEl.textContent = gDef ? `JEU : ${gDefName}` : 'CHOISIR UN JEU';
    if (lobbyLaunchBtnEl) lobbyLaunchBtnEl.textContent = 'LANCER LA PARTIE';
    if (lobbySelectedGamePillEl) {
      if (!amIHost && gDef) {
        lobbySelectedGamePillEl.textContent = `JEU CHOISI : ${gDefName} (ATTENTE DU CHEF)`;
        lobbySelectedGamePillEl.classList.remove('hidden');
      } else {
        lobbySelectedGamePillEl.classList.add('hidden');
      }
    }
  }

  function recomputeLobbyHostFromPresence(presenceState) {
    if (!isPrivateLobby) return;
    const list = [];
    let meFoundInState = false;
    let bestPrefHost = lobbyExplicitHostKey;
    let bestPrefTs = lobbyExplicitHostTs;

    Object.keys(presenceState || {}).forEach((k) => {
      if (k.startsWith('probe_')) return;
      const arr = presenceState[k];
      const info = Array.isArray(arr) ? arr[arr.length - 1] : null;
      if (!info) return;
      if (k === me.id) meFoundInState = true;
      if (info.preferredHostKey && Number(info.preferredHostTs || 0) > bestPrefTs) {
        bestPrefTs = Number(info.preferredHostTs);
        bestPrefHost = String(info.preferredHostKey);
      }
      list.push({
        key: k,
        userId: info.userId || null,
        username: sanitizeText(info.username || 'JOUEUR', 24),
        joinedAt: Number(info.joinedAt || Date.now()),
        inMatch: Boolean(info.inMatch),
        matchGameName: info.matchGameName ? sanitizeText(info.matchGameName, 20) : ''
      });
    });
    if (!meFoundInState) {
      list.push({ key: me.id, userId: me.userId, username: me.username, joinedAt: lobbyJoinedAt, inMatch: false, matchGameName: '' });
    }
    list.sort((a, b) => (Number(a.inMatch) - Number(b.inMatch)) || (a.joinedAt - b.joinedAt) || a.key.localeCompare(b.key));

    const prevHost = lobbyHostKey;
    const nextKeys = new Set(list.map((m) => m.key));
    if (lobbyPrevMemberKeys.size > 0) {
      list.forEach((m) => {
        if (m.key !== me.id && !lobbyPrevMemberKeys.has(m.key)) {
          appendVillageChatLine('SALON', `${m.username} a rejoint l'arène.`, true);
          if (prevHost === me.id && lobbySelectedGameId) setTimeout(broadcastLobbyGameSelection, 260);
        }
      });
      lobbyMembers.forEach((oldM) => {
        if (oldM.key !== me.id && !nextKeys.has(oldM.key)) appendVillageChatLine('SALON', `${oldM.username} a quitté l'arène.`, true);
      });
    }
    lobbyMembers = list;
    lobbyPrevMemberKeys = nextKeys;

    const freeList = list.filter((m) => !m.inMatch);
    if (bestPrefHost && freeList.some((m) => m.key === bestPrefHost)) {
      lobbyExplicitHostKey = bestPrefHost;
      lobbyExplicitHostTs = bestPrefTs;
      lobbyHostKey = bestPrefHost;
    } else {
      lobbyHostKey = freeList.length > 0 ? freeList[0].key : me.id;
    }

    if (prevHost && prevHost !== lobbyHostKey) {
      const newHostObj = freeList.find((m) => m.key === lobbyHostKey);
      if (newHostObj) {
        const msg = newHostObj.key === me.id ? 'Tu es maintenant Chef de groupe !' : `${newHostObj.username} devient le nouveau Chef de groupe !`;
        appendVillageChatLine('CHEF', msg, true);
        showToast('CHEF DE GROUPE', msg);
      }
    }
    if ((remotePlayers.size > 0 || list.length > 1) && lobbyEmptyCheckTimer) {
      clearTimeout(lobbyEmptyCheckTimer);
      lobbyEmptyCheckTimer = null;
    }
    renderLobbyHud();
  }

  function openLobbyEmptyModal() {
    openModal('SALON PRIVÉ VIDE OU INTROUVABLE', (body) => {
      const p = document.createElement('p');
      p.className = 'arc-friends-empty';
      p.textContent = `Aucun autre joueur n'a été trouvé dans le salon "${lobbyCode}". Le code est peut-être expiré ou mal saisi.`;
      const row = document.createElement('div');
      row.style.display = 'flex'; row.style.gap = '8px'; row.style.flexWrap = 'wrap';

      const keepBtn = document.createElement('button');
      keepBtn.type = 'button'; keepBtn.className = 'village-btn village-btn-primary';
      keepBtn.textContent = `CRÉER LE SALON ${lobbyCode}`;
      keepBtn.addEventListener('click', () => {
        lobbyCreatorPrivilege = true;
        if (window.ArcadaOnline) window.ArcadaOnline.markLobbyCreator(lobbyCode);
        closeModal();
      });
      const onlineLink = document.createElement('a');
      onlineLink.href = `online.html?err=empty&code=${encodeURIComponent(lobbyCode)}`;
      onlineLink.className = 'village-btn village-btn-gold';
      onlineLink.textContent = 'RETOUR ONLINE';
      const pubLink = document.createElement('a');
      pubLink.href = 'village.html';
      pubLink.className = 'village-btn village-btn-cyan';
      pubLink.textContent = 'VILLAGE PUBLIC';
      row.append(keepBtn, onlineLink, pubLink);
      body.append(p, row);
    });
  }

  // ==================== SUPABASE REALTIME & IDENTITÉ AUTH ====================
  function updateOnlineCounter() {
    if (isPrivateLobby) { renderLobbyHud(); return; }
    if (!onlineCountEl) return;
    const total = remotePlayers.size + siteActivityPlayers.size + 1;
    onlineCountEl.textContent = `${total} EN LIGNE`;
  }

  function syncIdentityFromAuth() {
    const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : { user: null, profile: null };
    if (st.user) {
      const meta = st.user.user_metadata || {};
      const prof = st.profile || {};
      const resolvedName = prof.username || meta.username || (st.user.email ? String(st.user.email).split('@')[0] : 'JOUEUR');
      me.userId = String(st.user.id);
      me.id = 'u_' + me.userId;
      me.username = String(resolvedName || 'JOUEUR');
      me.avatarUrl = prof.avatar_url || null;
      if (prof.avatar_config && typeof prof.avatar_config === 'object' && Object.keys(prof.avatar_config).length > 0) {
        me.cfg = normalizeAvatarCfg(prof.avatar_config);
      } else {
        me.cfg = loadLocalAvatarCfg();
      }
      const eq = (prof.equipped_cosmetics && typeof prof.equipped_cosmetics === 'object') ? prof.equipped_cosmetics : {};
      const shopSnap = (window.ArcadaShop && typeof window.ArcadaShop.getSnapshot === 'function') ? window.ArcadaShop.getSnapshot() : null;
      me.auraId = eq.aura || (shopSnap && shopSnap.equipped && shopSnap.equipped.aura) || null;
    } else {
      me.userId = null;
      if (isPrivateLobby && window.ArcadaOnline) {
        const selfId = window.ArcadaOnline.getSelfIdentity();
        me.id = selfId.key; me.username = selfId.username;
      } else {
        me.username = 'INVITÉ';
      }
      me.avatarUrl = null;
      me.cfg = loadLocalAvatarCfg();
      me.auraId = null;
    }
  }

  function syncPresenceTrack() {
    if (!villageChannel || !villageChannelSubscribed) return;
    try {
      const trackPayload = {
        key: me.id, userId: me.userId, username: me.username,
        avatarUrl: me.avatarUrl, activityState: me.activityState, cfg: me.cfg,
        auraId: me.auraId || null
      };
      if (isPrivateLobby) {
        trackPayload.joinedAt = lobbyJoinedAt;
        trackPayload.inMatch = false;
        if (lobbyExplicitHostKey) {
          trackPayload.preferredHostKey = lobbyExplicitHostKey;
          trackPayload.preferredHostTs = lobbyExplicitHostTs;
        }
      }
      villageChannel.track(trackPayload);
    } catch (_) {}
    updateOnlineCounter();
  }

  function broadcastMyPosition(forceZeroVel = false) {
    if (!villageChannel || !villageChannelSubscribed) return;
    try {
      const ang = me.dir === 'right' ? 0 : (me.dir === 'down' ? Math.PI / 2 : (me.dir === 'left' ? Math.PI : -Math.PI / 2));
      villageChannel.send({
        type: 'broadcast',
        event: 'village_pos',
        payload: {
          key: me.id, userId: me.userId, username: me.username, avatarUrl: me.avatarUrl,
          x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10,
          vx: forceZeroVel ? 0 : (Math.round(me.vx * 10) / 10),
          vy: forceZeroVel ? 0 : (Math.round(me.vy * 10) / 10),
          angle: Math.round(ang * 100) / 100, dir: me.dir,
          isWalking: forceZeroVel ? false : me.isWalking,
          activityState: me.activityState, cfg: me.cfg,
          auraId: me.auraId || null
        }
      });
      if (window.NetSmooth) window.NetSmooth.recordTx();
    } catch (_) {}
  }

  function createRemotePlayer(key, info, allowCoords = false) {
    const uname = sanitizeText(info.username || 'JOUEUR', 24);
    const cached = info.userId ? profileAvatarCache.get(String(info.userId)) : null;
    const cfg = info.cfg
      ? normalizeAvatarCfg(info.cfg, uname)
      : (cached && cached.avatar_config ? normalizeAvatarCfg(cached.avatar_config, uname) : normalizeAvatarCfg(null, uname));
    const auraId = (info.auraId !== undefined ? info.auraId : null)
      || (cached && cached.equipped_cosmetics && cached.equipped_cosmetics.aura)
      || null;
    if (info.userId && (!info.cfg || info.auraId === undefined)) hydrateAvatarConfigs([info.userId]);
    const rp = {
      id: key, userId: info.userId || null, username: uname, avatarUrl: info.avatarUrl || null,
      dir: info.dir || 'down', walkFrame: 0, isWalking: false, remoteWalking: Boolean(info.isWalking),
      activityState: info.activityState || 'village', cfg, auraId, bubbleText: '', bubbleTimer: 0, lastSyncAt: performance.now()
    };
    if (allowCoords && typeof info.x === 'number' && typeof info.y === 'number' && window.NetSmooth) {
      const cx = Math.max(20, Math.min(WORLD_W - 20, info.x));
      const cy = Math.max(20, Math.min(WORLD_H - 20, info.y));
      window.NetSmooth.pushState(key, cx, cy, Number(info.vx || 0), Number(info.vy || 0), Number(info.angle || 0));
    }
    return rp;
  }

  function syncSiteActivityAvatars() {
    if (isPrivateLobby) { siteActivityPlayers.clear(); return; }
    if (!window.ArcadaAuth || typeof window.ArcadaAuth.getOnlineUsersSnapshot !== 'function') return;
    const snap = window.ArcadaAuth.getOnlineUsersSnapshot();
    const keepKeys = new Set();
    const idsToHydrate = [];
    let playIdx = 0, browseIdx = 0;

    snap.forEach((u) => {
      if (!u || !u.key || u.key === me.id) return;
      if (remotePlayers.has(u.key)) return;
      if (u.pageKind === 'village') return;
      const isPlaying = u.pageKind === 'playing';
      const spotPool = isPlaying ? PLAYING_SPOTS : BROWSING_SPOTS;
      const spot = spotPool[(hashInt(u.key) + (isPlaying ? playIdx++ : browseIdx++)) % spotPool.length];
      if (!spot) return;

      keepKeys.add(u.key);
      const cached = u.userId ? profileAvatarCache.get(String(u.userId)) : null;
      const cfg = u.avatarConfig
        ? normalizeAvatarCfg(u.avatarConfig, u.username)
        : (cached && cached.avatar_config ? normalizeAvatarCfg(cached.avatar_config, u.username) : normalizeAvatarCfg(null, u.username));
      const spAuraId = (cached && cached.equipped_cosmetics && cached.equipped_cosmetics.aura) || null;
      if (u.userId && !cached) idsToHydrate.push(u.userId);

      siteActivityPlayers.set(u.key, {
        id: u.key, userId: u.userId || null, username: sanitizeText(u.username || 'JOUEUR', 24),
        avatarUrl: u.avatarUrl || null, x: spot.x, y: spot.y, dir: spot.dir || 'down',
        seated: Boolean(isPlaying), activityState: isPlaying ? 'playing' : 'browsing',
        activityLabel: u.activity || (isPlaying ? 'En partie' : 'Explore Arcada'), cfg, auraId: spAuraId
      });
    });

    Array.from(siteActivityPlayers.keys()).forEach((k) => { if (!keepKeys.has(k)) siteActivityPlayers.delete(k); });
    if (idsToHydrate.length) hydrateAvatarConfigs(idsToHydrate);
    updateOnlineCounter();
  }

  function connectVillageRealtime() {
    if (!window.ArcadaAuth || !window.ArcadaAuth.createRealtimeChannel) return;
    villageChannelSubscribed = false;
    if (window.NetSmooth) window.NetSmooth.clear();
    if (villageChannel) {
      window.ArcadaAuth.removeRealtimeChannel(villageChannel);
      villageChannel = null;
    }

    const channelName = isPrivateLobby ? `lobby:${lobbyCode}` : 'arcada-village-v2';
    const ch = window.ArcadaAuth.createRealtimeChannel(channelName, {
      config: { presence: { key: me.id }, broadcast: { ack: false, self: false } }
    });
    if (!ch) return;
    villageChannel = ch;

    ch.on('presence', { event: 'sync' }, () => {
      if (villageChannel !== ch) return;
      const state = ch.presenceState() || {};
      const activeKeys = new Set();
      let newPeerDetected = false;
      Object.keys(state).forEach((k) => {
        if (k === me.id || k.startsWith('probe_')) return;
        const arr = state[k];
        const info = Array.isArray(arr) ? arr[arr.length - 1] : null;
        if (!info) return;
        if (isPrivateLobby && info.inMatch) return;
        activeKeys.add(k);
        const existing = remotePlayers.get(k);
        if (existing) {
          existing.username = sanitizeText(info.username || existing.username, 24);
          if (info.avatarUrl) existing.avatarUrl = info.avatarUrl;
          if (info.cfg) existing.cfg = normalizeAvatarCfg(info.cfg, existing.username);
          if (info.activityState) existing.activityState = info.activityState;
          if (info.auraId !== undefined) existing.auraId = info.auraId || null;
        } else {
          newPeerDetected = true;
          remotePlayers.set(k, createRemotePlayer(k, info, false));
        }
      });
      Array.from(remotePlayers.keys()).forEach((k) => {
        if (!activeKeys.has(k)) {
          remotePlayers.delete(k);
          if (window.NetSmooth) window.NetSmooth.remove(k);
        }
      });
      if (newPeerDetected && villageChannelSubscribed) broadcastMyPosition(true);
      if (isPrivateLobby) recomputeLobbyHostFromPresence(state);
      else syncSiteActivityAvatars();
      updateOnlineCounter();
    });

    ch.on('broadcast', { event: 'village_pos' }, (msg) => {
      if (villageChannel !== ch) return;
      const p = msg && msg.payload;
      if (!p || !p.key || p.key === me.id) return;
      if (window.NetSmooth) window.NetSmooth.recordRx();
      const existing = remotePlayers.get(p.key);
      if (existing) {
        if (typeof p.x === 'number' && typeof p.y === 'number' && window.NetSmooth) {
          const cx = Math.max(20, Math.min(WORLD_W - 20, p.x));
          const cy = Math.max(20, Math.min(WORLD_H - 20, p.y));
          window.NetSmooth.pushState(p.key, cx, cy, Number(p.vx || 0), Number(p.vy || 0), Number(p.angle || 0));
        }
        if (p.dir) existing.dir = p.dir;
        if (typeof p.isWalking === 'boolean') existing.remoteWalking = p.isWalking;
        if (p.activityState) existing.activityState = p.activityState;
        if (p.cfg) existing.cfg = normalizeAvatarCfg(p.cfg, existing.username);
        if (p.auraId !== undefined) existing.auraId = p.auraId || null;
        if (p.username) existing.username = sanitizeText(p.username, 24);
        if (p.avatarUrl) existing.avatarUrl = p.avatarUrl;
        existing.lastSyncAt = performance.now();
      } else {
        remotePlayers.set(p.key, createRemotePlayer(p.key, p, true));
        syncSiteActivityAvatars();
        updateOnlineCounter();
      }
    });

    ch.on('broadcast', { event: 'village_chat' }, (msg) => {
      if (villageChannel !== ch) return;
      if (window.NetSmooth) window.NetSmooth.recordRx();
      const p = msg && msg.payload;
      if (!p || !p.text) return;
      const clean = sanitizeText(p.text, 120);
      const author = sanitizeText(p.username || 'JOUEUR', 24);
      if (!clean) return;
      appendVillageChatLine(author, clean, false);
      const rp = remotePlayers.get(p.key);
      if (rp) { rp.bubbleText = clean; rp.bubbleTimer = 6.0; }
    });

    if (isPrivateLobby) {
      ch.on('broadcast', { event: 'LOBBY_GAME_SELECT' }, (msg) => {
        if (villageChannel !== ch) return;
        const p = msg && msg.payload;
        if (!p) return;
        lobbySelectedGameId = p.gameId || null;
        if (p.options && typeof p.options === 'object') {
          lobbySelectedOptions = Object.assign({ variant: 'classic', track: 'stade8', cluckMode: 'battle_royale' }, p.options);
        }
        renderLobbyHud();
        const gDef = (lobbySelectedGameId && window.ArcadaOnline) ? window.ArcadaOnline.getGameDef(lobbySelectedGameId) : null;
        if (gDef) showToast('ARÈNE ONLINE', `Le Chef a choisi : ${gDef.id === 'cluck-dash' ? 'Poulet Road' : gDef.name}`);
      });

      ch.on('broadcast', { event: 'LOBBY_TRANSFER_HOST' }, (msg) => {
        if (villageChannel !== ch) return;
        const p = msg && msg.payload;
        if (!p || !p.newHostKey) return;
        lobbyExplicitHostKey = String(p.newHostKey);
        lobbyExplicitHostTs = Number(p.ts || Date.now());
        lobbyHostKey = lobbyExplicitHostKey;
        const msgTxt = lobbyHostKey === me.id
          ? `${p.byName || 'Le Chef'} t'a désigné Chef de groupe !`
          : `${p.byName || 'Le Chef'} a passé le rôle de Chef à ${p.toName || 'un joueur'} !`;
        appendVillageChatLine('CHEF', msgTxt, true);
        showToast('NOUVEAU CHEF', msgTxt);
        renderLobbyHud();
      });

      ch.on('broadcast', { event: 'GAME_START' }, (msg) => {
        if (villageChannel !== ch) return;
        const p = msg && msg.payload;
        if (p) handleIncomingGameStart(p);
      });
    }

    ch.subscribe((status) => {
      if (villageChannel !== ch) return;
      if (status === 'SUBSCRIBED') {
        villageChannelSubscribed = true;
        syncPresenceTrack();
        broadcastMyPosition();
        if (isPrivateLobby) {
          recomputeLobbyHostFromPresence(ch.presenceState() || {});
          if (!lobbyCreatorPrivilege && !lobbyReturningPrivilege) {
            if (lobbyEmptyCheckTimer) clearTimeout(lobbyEmptyCheckTimer);
            lobbyEmptyCheckTimer = setTimeout(() => {
              if (remotePlayers.size === 0 && !lobbyCreatorPrivilege) openLobbyEmptyModal();
            }, 1700);
          }
        }
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        villageChannelSubscribed = false;
      }
    });
  }

  // ==================== INITIALISATION DU VILLAGE ====================
  function mount() {
    if (mounted) return;
    canvas = document.getElementById('villageCanvas');
    stageWrapEl = document.getElementById('villageStageWrap');
    if (!canvas || !stageWrapEl) return;
    mounted = true;

    ctx = canvas.getContext('2d');
    tooltipEl = document.getElementById('villageTooltip');
    tooltipTitleEl = document.getElementById('villageTooltipTitle');
    tooltipSubEl = document.getElementById('villageTooltipSub');
    toastEl = document.getElementById('villageToast');
    toastTagEl = document.getElementById('villageToastTag');
    toastMsgEl = document.getElementById('villageToastMsg');
    onlineCountEl = document.getElementById('villageOnlineCount');
    weatherPillEl = document.getElementById('villageWeatherPill');
    chatBoxEl = document.getElementById('villageChatBox');
    chatLogEl = document.getElementById('villageChatLog');
    chatInputEl = document.getElementById('villageChatInput');
    chatErrEl = document.getElementById('villageChatErr');
    chatToggleBtn = document.getElementById('villageChatToggle');
    touchJoyEl = document.getElementById('villageTouchJoystick');
    touchKnobEl = document.getElementById('villageTouchKnob');
    friendsNotifEl = document.getElementById('villageFriendsNotif');
    modalBackdropEl = document.getElementById('villageModalBackdrop');
    modalTitleEl = document.getElementById('villageModalTitle');
    modalBodyEl = document.getElementById('villageModalBody');

    hudPublicEl = document.getElementById('villageHudPublic');
    hudLobbyEl = document.getElementById('villageHudLobby');
    lobbyCodeValEl = document.getElementById('lobbyCodeValue');
    lobbyCopyBtnEl = document.getElementById('lobbyCopyBtn');
    lobbyPlayersCountEl = document.getElementById('lobbyPlayersCount');
    lobbyPlayersListEl = document.getElementById('lobbyPlayersList');
    lobbySelectedGamePillEl = document.getElementById('lobbySelectedGamePill');
    lobbyHostControlsEl = document.getElementById('lobbyHostControls');
    lobbyChooseGameBtnEl = document.getElementById('lobbyChooseGameBtn');
    lobbyLaunchBtnEl = document.getElementById('lobbyLaunchBtn');
    lobbyLeaveBtnEl = document.getElementById('lobbyLeaveBtn');

    if (isPrivateLobby) {
      document.title = `Arène Online ${lobbyCode} — Arcada`;
      stageWrapEl.classList.add('is-online-arena');
      if (hudPublicEl) hudPublicEl.classList.add('hidden');
      if (hudLobbyEl) hudLobbyEl.classList.remove('hidden');
      const chatTitleEl = document.getElementById('villageChatTitle');
      if (chatTitleEl) chatTitleEl.textContent = `TCHAT ARÈNE ${lobbyCode}`;
      if (chatInputEl) chatInputEl.placeholder = 'Message privé du salon (T)...';
      document.querySelectorAll('.nav-links .nav-link').forEach((lnk) => {
        const href = String(lnk.getAttribute('href') || '');
        lnk.classList.toggle('active', href.includes('online.html'));
      });
      renderLobbyHud();
    }

    const lobbyCabinBtn = document.getElementById('lobbyCabinBtn');
    if (lobbyCabinBtn) lobbyCabinBtn.addEventListener('click', openCabinModal);
    if (lobbyCopyBtnEl) {
      lobbyCopyBtnEl.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(lobbyCode);
          lobbyCopyBtnEl.textContent = 'COPIÉ !';
          showToast('CODE COPIÉ', `Partage le code ${lobbyCode} à tes amis !`, 2600);
          setTimeout(() => { if (lobbyCopyBtnEl) lobbyCopyBtnEl.textContent = 'COPIER'; }, 1600);
        } catch (_) {
          showToast('CODE DU SALON', `Code : ${lobbyCode}`);
        }
      });
    }
    if (lobbyChooseGameBtnEl) lobbyChooseGameBtnEl.addEventListener('click', openLobbyGamePickerModal);
    if (lobbyLaunchBtnEl) lobbyLaunchBtnEl.addEventListener('click', launchLobbyMatch);
    if (lobbyLeaveBtnEl) {
      lobbyLeaveBtnEl.addEventListener('click', () => {
        if (villageChannel && window.ArcadaAuth && window.ArcadaAuth.removeRealtimeChannel) {
          try { villageChannel.untrack(); } catch (_) {}
          window.ArcadaAuth.removeRealtimeChannel(villageChannel);
          villageChannel = null;
        }
        window.location.href = 'village.html';
      });
    }

    buildCollisionGrid();
    if (window.ArcadaChibiNpcs && typeof window.ArcadaChibiNpcs.createInstances === 'function') {
      chibiNpcs = window.ArcadaChibiNpcs.createInstances(isSafeChibiNpcSpot);
    }
    buildStaticMap();
    initParticlesAndFauna();
    syncWeatherBadge();
    bindTouchJoystick();
    updateTouchJoystickVisibility();

    stageWrapEl.addEventListener('wheel', (e) => {
      if (e.target && e.target.closest && (e.target.closest('.village-chat-log') || e.target.closest('.village-modal-card'))) return;
      e.preventDefault();
    }, { passive: false });

    const friendsBtn = document.getElementById('villageFriendsBtn');
    if (friendsBtn) friendsBtn.addEventListener('click', () => { if (window.ArcadaFriends) window.ArcadaFriends.openFriendsModal(); });

    const cabinBtn = document.getElementById('villageCabinBtn');
    if (cabinBtn) cabinBtn.addEventListener('click', openCabinModal);

    const modalClose = document.getElementById('villageModalClose');
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalBackdropEl) {
      modalBackdropEl.addEventListener('click', (e) => { if (e.target === modalBackdropEl) closeModal(); });
    }

    const chatForm = document.getElementById('villageChatForm');
    if (chatForm && chatInputEl) {
      chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = chatInputEl.value;
        chatInputEl.value = '';
        sendVillageChat(val);
        chatInputEl.blur();
      });
      chatInputEl.addEventListener('focus', () => {
        me.activityState = 'chatting';
        keysHeld.clear();
        walkPath.length = 0;
        pendingDoorBuilding = null;
        syncPresenceTrack();
        broadcastMyPosition();
      });
      chatInputEl.addEventListener('blur', () => {
        me.activityState = 'village';
        syncPresenceTrack();
        broadcastMyPosition();
      });
    }

    const chatHeadEl = document.getElementById('villageChatHead');
    function setVillageChatCollapsed(collapsed) {
      if (!chatBoxEl) return;
      chatBoxEl.classList.toggle('is-collapsed', collapsed);
      if (chatToggleBtn) chatToggleBtn.textContent = collapsed ? '+' : '-';
    }
    if (chatBoxEl) setVillageChatCollapsed(true);
    if (chatToggleBtn && chatBoxEl) {
      chatToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const col = !chatBoxEl.classList.contains('is-collapsed');
        setVillageChatCollapsed(col);
        if (!col && chatInputEl) chatInputEl.focus();
      });
    }
    if (chatHeadEl && chatBoxEl) {
      chatHeadEl.addEventListener('click', () => {
        const col = !chatBoxEl.classList.contains('is-collapsed');
        setVillageChatCollapsed(col);
        if (!col && chatInputEl) chatInputEl.focus();
      });
    }

    window.addEventListener('keydown', (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName : '';
      if (e.key === 'Escape') {
        closeModal();
        if (chatInputEl && document.activeElement === chatInputEl) chatInputEl.blur();
        return;
      }
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (e.code === 'KeyT' && chatInputEl) {
        e.preventDefault();
        setVillageChatCollapsed(false);
        chatInputEl.focus();
        return;
      }
      // Touche E / Entrée devant une porte de bâtiment ou un panneau (Village de base)
      if (!isPrivateLobby && (e.code === 'KeyE' || e.code === 'Enter')) {
        const modalOpen = modalBackdropEl && !modalBackdropEl.classList.contains('hidden');
        if (!modalOpen && activeDoorBuilding) {
          e.preventDefault();
          enterBuilding(activeDoorBuilding);
          return;
        }
        if (!modalOpen && activeBoardPrompt) {
          e.preventDefault();
          if (activeBoardPrompt.action === 'href' && activeBoardPrompt.href) window.location.href = activeBoardPrompt.href;
          else if (activeBoardPrompt.action === 'open_quests') openQuestsModal();
          else if (activeBoardPrompt.action === 'open_news') openServerNewsModal();
          else if (activeBoardPrompt.action === 'open_wall') openWallModal();
          return;
        }
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ'].includes(e.code)) {
        e.preventDefault();
        unlockAudioGesture();
        keysHeld.add(e.code);
      }
    });

    window.addEventListener('keyup', (e) => keysHeld.delete(e.code));
    window.addEventListener('blur', () => keysHeld.clear());
    window.addEventListener('resize', () => {
    canvasLayoutDirty = true;
    updateTouchJoystickVisibility();
  });

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleCanvasClick);

    if (window.ArcadaSettings) {
      const readWeatherSetting = (s) => {
        if (!s || typeof s !== 'object') return true;
        if (typeof s.weather === 'boolean') return s.weather;
        if (s.weather === 'off' || s.weather === false) return false;
        return s.villageRain !== false;
      };
      weatherSettingEnabled = readWeatherSetting(window.ArcadaSettings.get());
      syncWeatherBadge();
      window.ArcadaSettings.onChange((next) => {
        weatherSettingEnabled = readWeatherSetting(next);
        syncWeatherBadge();
        syncRainAudioVolume();
        updateTouchJoystickVisibility();
      });
    }

    if (window.ArcadaAudio && typeof window.ArcadaAudio.startVillageAmbience === 'function') {
      window.ArcadaAudio.startVillageAmbience();
    }

    if (window.ArcadaFriends) {
      window.ArcadaFriends.onChange((snap) => {
        if (!friendsNotifEl) return;
        const n = snap.incoming ? snap.incoming.length : 0;
        friendsNotifEl.textContent = String(n);
        friendsNotifEl.classList.toggle('hidden', n <= 0);
      });
    }

    if (window.ArcadaAuth) {
      syncIdentityFromAuth();
      window.ArcadaAuth.ready().then(() => {
        syncIdentityFromAuth();
        syncCiscoSecretFromServer();
        loadTop3Leaderboard();
        connectVillageRealtime();
        syncSiteActivityAvatars();
        updateOnlineCounter();
      });
      window.ArcadaAuth.onChange(() => {
        const prevId = me.id;
        syncIdentityFromAuth();
        syncCiscoSecretFromServer();
        if (me.id !== prevId || !villageChannel) {
          connectVillageRealtime();
        } else {
          syncPresenceTrack();
          broadcastMyPosition();
        }
        syncSiteActivityAvatars();
        updateOnlineCounter();
      });
      if (typeof window.ArcadaAuth.onOnlineCount === 'function') {
        window.ArcadaAuth.onOnlineCount(() => syncSiteActivityAvatars());
      }
      if (window.ArcadaShop && typeof window.ArcadaShop.onChange === 'function') {
        window.ArcadaShop.onChange((snap) => {
          const nextAura = (snap && snap.equipped && snap.equipped.aura) || null;
          if (nextAura !== me.auraId) {
            me.auraId = nextAura;
            syncPresenceTrack();
            broadcastMyPosition(true);
          }
        });
      }
    } else {
      me.cfg = loadLocalAvatarCfg();
      updateOnlineCounter();
    }

    window.addEventListener('pagehide', () => {
      villageChannelSubscribed = false;
      if (rafId) { window.cancelAnimationFrame(rafId); rafId = null; }
      if (questCountdownInterval) { clearInterval(questCountdownInterval); questCountdownInterval = null; }
      if (wallCountdownInterval) { clearInterval(wallCountdownInterval); wallCountdownInterval = null; }
      if (rainAudioCtx) { try { rainAudioCtx.close(); } catch (_) {} }
      if (window.ArcadaAudio && typeof window.ArcadaAudio.stopVillageAmbience === 'function') {
        window.ArcadaAudio.stopVillageAmbience();
      }
      if (villageChannel && window.ArcadaAuth && window.ArcadaAuth.removeRealtimeChannel) {
        window.ArcadaAuth.removeRealtimeChannel(villageChannel);
      }
    });

    lastTs = 0;
    if (window.NetSmooth) window.NetSmooth.showNetHud();
    rafId = window.requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  window.ArcadaVillage = Object.freeze({
    openCabinModal,
    openQuestsModal,
    openServerNewsModal,
    openWallModal,
    openPodiumModal
  });
})();
