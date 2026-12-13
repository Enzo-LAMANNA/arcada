// Arcada — Village Nocturne 16-bit RPG « Arcada » (Refonte Majeure)
// Grande carte 2400x1500 pré-rendue une fois sur OffscreenCanvas (logique 1200x750 x2),
// Caméra fluide 60 FPS, rivière organique + ponts, collisions strictes, bâtiments 16-bit détaillés,
// Taverne + bancs + statue + campement + arbres variés, Podium Top 3 avec grand trophée doré,
// Météo pluie aléatoire, déplacements libres (ZQSD/Flèches/Clic/Manette/Joystick),
// Sprites 4 directions cohérents, vrais avatars & interpolation temps réel + états contextuels.
(function () {
  if (window.ArcadaVillage) return;

  // Résolution logique 1200x750 x2 => OffscreenCanvas 2400x1500 pré-rendu une seule fois
  const WORLD_W = 1200;
  const WORLD_H = 750;
  const PIXEL_SCALE = 2;
  const CACHE_W = WORLD_W * PIXEL_SCALE; // 2400
  const CACHE_H = WORLD_H * PIXEL_SCALE; // 1500
  const VIEW_LOGIC_H = 420; // Hauteur logique visible (zoom RPG GBA riche et lisible)
  const FIXED_DT = 1 / 60;
  const CHAT_COOLDOWN_MS = 2000;
  const PLAYER_SPEED = 78;

  // Grille de collisions strictes (cellule 8x8 px logiques => 150x94)
  const COLL_CELL = 8;
  const COLL_W = Math.ceil(WORLD_W / COLL_CELL);
  const COLL_H = Math.ceil(WORLD_H / COLL_CELL);
  const collGrid = new Uint8Array(COLL_W * COLL_H);

  // Palettes Avatar RPG 16-bit (Atelier Avatar)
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
    skin: 0,
    hairStyle: 1,
    hairColor: 0,
    outfit: 0,
    outfitColor: 0,
    accessory: 0
  };

  // ==================== RIVIÈRE SINUEUSE & PONTS EN BOIS ====================
  function riverCenterX(y) {
    return 815 + Math.sin(y * 0.0082) * 54 + Math.cos(y * 0.0165 + 0.7) * 20;
  }

  function riverHalfW(y) {
    return 30 + Math.sin(y * 0.013 + 1.1) * 6;
  }

  const BRIDGES = [
    { id: 'bridge_north', y1: 266, y2: 306 },
    { id: 'bridge_south', y1: 550, y2: 590 }
  ];

  function isOnBridge(x, y) {
    for (let i = 0; i < BRIDGES.length; i++) {
      const br = BRIDGES[i];
      if (y >= br.y1 + 4 && y <= br.y2 - 4) {
        const cx = riverCenterX(y);
        const hw = riverHalfW(y) + 18;
        if (Math.abs(x - cx) <= hw) return true;
      }
    }
    return false;
  }

  // ==================== BÂTIMENTS RPG 16-BIT DÉTAILLÉS ====================
  const BUILDINGS = [
    {
      id: 'arcade',
      style: 'arcade',
      name: "GRANDE SALLE D'ARCADE",
      subtitle: 'Lancer un mini-jeu ou ouvrir le catalogue',
      x: 92, y: 84, w: 176, h: 112,
      roofDark: '#0f3666', roofMain: '#1a5ca8', roofMid: '#2678d1', roofHi: '#60b8ff',
      wallMain: '#d4b895', wallMid: '#b59672', wallDark: '#755a3e', trim: '#38bdf8',
      sign: 'ARCADE', signColor: '#ff2b85',
      chimney: { ox: 142, oy: -12 },
      action: 'open_arcade'
    },
    {
      id: 'tower',
      style: 'tower',
      name: 'TOUR DES CLASSEMENTS',
      subtitle: 'Ouvrir leaderboard.html',
      x: 474, y: 26, w: 152, h: 116,
      roofDark: '#162c5c', roofMain: '#244894', roofMid: '#3665bf', roofHi: '#74b0ff',
      wallMain: '#8e9db8', wallMid: '#6d7c99', wallDark: '#47536e', trim: '#facc15',
      sign: 'CLASSEMENT', signColor: '#facc15',
      chimney: null,
      action: 'href', href: 'leaderboard.html'
    },
    {
      id: 'pantheon',
      style: 'pantheon',
      name: 'PANTHÉON DES TROPHÉES',
      subtitle: 'Ouvrir succes.html',
      x: 944, y: 84, w: 174, h: 112,
      roofDark: '#6e450b', roofMain: '#ad7418', roofMid: '#d19224', roofHi: '#ffdb5c',
      wallMain: '#bcc6db', wallMid: '#94a0ba', wallDark: '#5d6882', trim: '#facc15',
      sign: 'TROPHEES', signColor: '#fde047',
      chimney: null,
      action: 'href', href: 'succes.html'
    },
    {
      id: 'cabin',
      style: 'cottage',
      name: 'ATELIER AVATAR',
      subtitle: 'Personnaliser ton sprite 16-bit',
      x: 90, y: 318, w: 150, h: 98,
      roofDark: '#661725', roofMain: '#a82c40', roofMid: '#cc3d54', roofHi: '#ff7d91',
      wallMain: '#d9be9c', wallMid: '#ba9b77', wallDark: '#7d6245', trim: '#fb7185',
      sign: 'ATELIER', signColor: '#fb7185',
      chimney: { ox: 20, oy: -11 },
      action: 'open_cabin'
    },
    {
      id: 'shop',
      style: 'shop',
      name: "BOUTIQUE D'ARCADA",
      subtitle: 'Ouvrir boutique.html',
      x: 472, y: 526, w: 156, h: 98,
      roofDark: '#0f4732', roofMain: '#1b7554', roofMid: '#26996e', roofHi: '#5ee0ab',
      wallMain: '#cfb491', wallMid: '#b0916d', wallDark: '#755b3e', trim: '#4ade80',
      sign: 'BOUTIQUE', signColor: '#4ade80',
      chimney: { ox: 122, oy: -10 },
      action: 'href', href: 'boutique.html'
    },
    {
      id: 'tavern',
      style: 'tavern',
      name: "TAVERNE « LE PIXEL D'OR »",
      subtitle: 'Terrasse nocturne & chopes entre joueurs',
      x: 942, y: 274, w: 168, h: 102,
      roofDark: '#4a2310', roofMain: '#7a3c1c', roofMid: '#9e5227', roofHi: '#d98448',
      wallMain: '#cca982', wallMid: '#ab8660', wallDark: '#694d32', trim: '#f59e0b',
      sign: 'TAVERNE', signColor: '#fbbf24',
      chimney: { ox: 134, oy: -12 },
      action: 'toast_tavern'
    }
  ];

  // Terrasse éclairée de la Taverne + tables en bois
  const TAVERN_TERRACE = { x: 924, y: 378, w: 204, h: 78 };
  const TAVERN_TABLES = [
    { id: 'tab_1', x: 948, y: 404, w: 34, h: 22 },
    { id: 'tab_2', x: 1010, y: 416, w: 34, h: 22 },
    { id: 'tab_3', x: 1072, y: 404, w: 34, h: 22 }
  ];

  // Tableaux interactifs (Suggestions & Quêtes)
  const BOARDS = [
    {
      id: 'suggestions',
      name: 'TABLEAU DES SUGGESTIONS',
      subtitle: 'Proposer une idée (suggestions.html)',
      x: 346, y: 244, w: 48, h: 36,
      color: '#38bdf8', label: 'IDEES',
      action: 'href', href: 'suggestions.html'
    },
    {
      id: 'quests',
      name: 'TABLEAU DES QUÊTES',
      subtitle: 'Consulter les quêtes du jour',
      x: 706, y: 244, w: 48, h: 36,
      color: '#facc15', label: 'QUETES',
      action: 'open_quests'
    }
  ];

  // Podium Top 3 Mondial au nord de la place centrale (largeur 240 px + grand trophée doré)
  const PODIUM = {
    id: 'podium',
    x: 430, y: 174, w: 240, h: 58,
    name: 'PODIUM TOP 3 MONDIAL',
    subtitle: 'Voir le Top 3 mondial & ajouter en ami'
  };

  // Fontaine centrale en pierre
  const FOUNTAIN = {
    id: 'fountain',
    x: 550, y: 332, rx: 30, ry: 22,
    name: 'FONTAINE CENTRALE',
    subtitle: 'Cliquer pour jeter un Arcoin porte-bonheur',
    messages: [
      'Plouf ! Tu lances un Arcoin brillant dans la fontaine étoilée.',
      "L'eau scintille sous la lune... Ton prochain record sera légendaire !",
      "Un doux clapotis résonne sur la place nocturne d'Arcada."
    ],
    msgIdx: 0
  };

  // Grande Statue Pixel Art sur une placette Sud-Ouest
  const STATUE = {
    id: 'statue',
    x: 246, y: 506, w: 46, h: 58,
    cx: 269, cy: 544,
    name: "STATUE DU CHAMPION D'ARCADA",
    subtitle: 'Monument de pierre sculptée dédié aux pionniers',
    messages: [
      'Inscription gravée : « À celles et ceux qui visent toujours le High-Score. »',
      'La statue de pierre brille doucement sous les étoiles nocturnes.',
      'On raconte que saluer la statue porte chance avant une partie de Dino Runner.'
    ],
    msgIdx: 0
  };

  // Coin Campement (Sud-Est au-delà du pont sud) : Tentes colorées + Feu de camp animé
  const TENTS = [
    { id: 'tent_1', x: 924, y: 518, w: 58, h: 48, cDark: '#6b1a2a', cMain: '#b82e46', cHi: '#f0657e', trim: '#fde047' },
    { id: 'tent_2', x: 1054, y: 526, w: 58, h: 48, cDark: '#0f4c5c', cMain: '#1c7c94', cHi: '#4ec4de', trim: '#facc15' },
    { id: 'tent_3', x: 992, y: 632, w: 58, h: 48, cDark: '#362266', cMain: '#5d3ba8', cHi: '#9370eb', trim: '#fbbf24' }
  ];

  // Bancs en bois répartis sur la place, la placette statue et au bord de la rivière
  const BENCHES = [
    { id: 'bench_plaza_w', x: 438, y: 318, w: 34, h: 15, seatX: 455, seatY: 325, dir: 'down', reservedNpc: true },
    { id: 'bench_plaza_e', x: 628, y: 318, w: 34, h: 15, seatX: 645, seatY: 325, dir: 'down', reservedNpc: false },
    { id: 'bench_river_1', x: 726, y: 404, w: 34, h: 15, seatX: 743, seatY: 411, dir: 'right', reservedNpc: false },
    { id: 'bench_river_2', x: 714, y: 492, w: 34, h: 15, seatX: 731, seatY: 499, dir: 'right', reservedNpc: false },
    { id: 'bench_statue',  x: 184, y: 540, w: 34, h: 15, seatX: 201, seatY: 547, dir: 'right', reservedNpc: false },
    { id: 'bench_camp',    x: 970, y: 590, w: 28, h: 12, seatX: 984, seatY: 596, dir: 'right', reservedNpc: false, isLog: true },
    { id: 'bench_camp_2',  x: 1044, y: 590, w: 28, h: 12, seatX: 1058, seatY: 596, dir: 'left', reservedNpc: false, isLog: true }
  ];

  // Places pour les joueurs en jeu (console portable assis) et en navigation (carte/parchemin)
  const PLAYING_SPOTS = BENCHES.filter((b) => !b.reservedNpc).map((b) => ({
    x: b.seatX,
    y: b.seatY,
    dir: b.dir,
    seated: true
  }));

  const BROWSING_SPOTS = [
    { x: 486, y: 396, dir: 'down' },
    { x: 614, y: 396, dir: 'down' },
    { x: 370, y: 300, dir: 'down' },
    { x: 716, y: 300, dir: 'down' },
    { x: 324, y: 546, dir: 'left' },
    { x: 550, y: 468, dir: 'down' },
    { x: 248, y: 246, dir: 'down' },
    { x: 912, y: 246, dir: 'down' }
  ];

  // Éléments interactifs d'ambiance
  const AMBIENT_PROPS = [
    {
      id: 'campfire',
      type: 'campfire',
      x: 1004, y: 586, w: 32, h: 28,
      name: 'FEU DE CAMP DU CAMPEMENT',
      subtitle: 'Cliquer pour raviver les braises',
      sfx: 'campfire',
      messages: [
        'Les braises crépitent doucement entre les tentes du campement.',
        "Une nuée d'étincelles dorées s'élève dans le ciel étoilé !",
        'Rien de tel que la chaleur du feu entre deux parties en ligne.'
      ],
      msgIdx: 0
    },
    {
      id: 'mailbox',
      type: 'mailbox',
      x: 248, y: 400, w: 16, h: 22,
      name: 'BOÎTE AUX LETTRES',
      subtitle: 'Cliquer pour lire le courrier du village',
      sfx: 'mailbox',
      messages: [
        'Carte postale d\'Intakk_II : « Bienvenue dans le grand village nocturne 16-bit ! »',
        'Astuce : utilise ZQSD / Flèches ou clique sur le sol pour te promener librement.',
        'Courrier de la Taverne : « Les chopes sont fraîches sur la terrasse à l\'Est ! »'
      ],
      msgIdx: 0
    },
    {
      id: 'sign_west',
      type: 'signpost',
      x: 334, y: 330, w: 18, h: 22,
      name: 'PANNEAU OUEST',
      subtitle: 'Indications du quartier Ouest',
      sfx: 'signpost',
      messages: [
        "NORD : Grande Salle d'Arcade | OUEST : Atelier Avatar | SUD : Placette de la Statue."
      ],
      msgIdx: 0
    },
    {
      id: 'sign_east',
      type: 'signpost',
      x: 736, y: 242, w: 18, h: 22,
      name: 'PANNEAU DES PONTS',
      subtitle: 'Indications rive Est',
      sfx: 'signpost',
      messages: [
        'PONT NORD : Panthéon & Taverne du Pixel d\'Or | PONT SUD : Campement & Feu de camp.'
      ],
      msgIdx: 0
    }
  ];

  // Lampadaires nocturnes
  const LAMPS = [
    { id: 'lamp_nw', x: 422, y: 238, boost: 0 },
    { id: 'lamp_ne', x: 678, y: 238, boost: 0 },
    { id: 'lamp_sw', x: 422, y: 414, boost: 0 },
    { id: 'lamp_se', x: 678, y: 414, boost: 0 },
    { id: 'lamp_arc', x: 276, y: 204, boost: 0 },
    { id: 'lamp_cab', x: 248, y: 332, boost: 0 },
    { id: 'lamp_stat1', x: 194, y: 496, boost: 0 },
    { id: 'lamp_stat2', x: 344, y: 496, boost: 0 },
    { id: 'lamp_shp', x: 458, y: 626, boost: 0 },
    { id: 'lamp_brn', x: 762, y: 262, boost: 0 },
    { id: 'lamp_brs', x: 752, y: 546, boost: 0 },
    { id: 'lamp_tav1', x: 924, y: 382, boost: 0 },
    { id: 'lamp_tav2', x: 1126, y: 382, boost: 0 },
    { id: 'lamp_pan', x: 932, y: 202, boost: 0 }
  ];

  // Arbres variés : chênes ronds ('oak'), sapins coniques ('pine'), arbres fleuris ('blossom')
  const TREES = [
    // Bordure Nord & Nord-Ouest
    { x: 24, y: 26, type: 'pine', size: 1.05, variant: 0 },
    { x: 288, y: 38, type: 'oak', size: 1.0, variant: 0 },
    { x: 344, y: 66, type: 'blossom', size: 0.95, variant: 0 },
    { x: 406, y: 30, type: 'pine', size: 1.0, variant: 1 },
    { x: 650, y: 34, type: 'oak', size: 1.05, variant: 1 },
    { x: 716, y: 56, type: 'pine', size: 1.0, variant: 0 },
    { x: 892, y: 28, type: 'blossom', size: 1.0, variant: 1 },
    { x: 1134, y: 36, type: 'pine', size: 1.1, variant: 0 },
    // Flanc Ouest
    { x: 24, y: 158, type: 'oak', size: 1.0, variant: 2 },
    { x: 22, y: 268, type: 'pine', size: 0.95, variant: 1 },
    { x: 26, y: 396, type: 'blossom', size: 1.0, variant: 0 },
    { x: 28, y: 508, type: 'oak', size: 1.05, variant: 0 },
    { x: 34, y: 626, type: 'pine', size: 1.05, variant: 0 },
    { x: 98, y: 646, type: 'oak', size: 0.95, variant: 1 },
    // Parc Sud-Ouest & Sud
    { x: 202, y: 648, type: 'blossom', size: 1.0, variant: 1 },
    { x: 326, y: 640, type: 'oak', size: 1.05, variant: 2 },
    { x: 392, y: 544, type: 'pine', size: 0.92, variant: 1 },
    { x: 402, y: 654, type: 'oak', size: 0.95, variant: 0 },
    { x: 654, y: 640, type: 'blossom', size: 1.0, variant: 0 },
    { x: 706, y: 654, type: 'pine', size: 1.0, variant: 0 },
    // Rive Ouest & Est (dégageant les ponts)
    { x: 716, y: 158, type: 'oak', size: 0.95, variant: 1 },
    { x: 892, y: 174, type: 'pine', size: 0.95, variant: 1 },
    { x: 1140, y: 164, type: 'oak', size: 1.0, variant: 0 },
    { x: 1142, y: 294, type: 'pine', size: 1.05, variant: 0 },
    { x: 1142, y: 446, type: 'blossom', size: 1.0, variant: 1 },
    { x: 1140, y: 576, type: 'pine', size: 1.05, variant: 1 },
    { x: 1122, y: 668, type: 'oak', size: 1.0, variant: 2 },
    { x: 892, y: 656, type: 'pine', size: 0.95, variant: 0 },
    // Bosquets intérieurs équilibrés
    { x: 312, y: 396, type: 'blossom', size: 0.92, variant: 0 },
    { x: 356, y: 422, type: 'oak', size: 0.9, variant: 1 },
    { x: 654, y: 520, type: 'oak', size: 0.95, variant: 2 }
  ];

  // Buissons fleuris
  const BUSHES = [
    { x: 278, y: 152, flower: '#ff6b9d' }, { x: 448, y: 132, flower: '#fde047' },
    { x: 636, y: 132, flower: '#60a5fa' }, { x: 916, y: 160, flower: '#fde047' },
    { x: 80, y: 214, flower: '#60a5fa' }, { x: 256, y: 382, flower: '#ff6b9d' },
    { x: 168, y: 472, flower: '#fde047' }, { x: 352, y: 586, flower: '#60a5fa' },
    { x: 452, y: 616, flower: '#ff6b9d' }, { x: 636, y: 616, flower: '#fde047' },
    { x: 924, y: 472, flower: '#60a5fa' }, { x: 1094, y: 474, flower: '#ff6b9d' },
    { x: 904, y: 586, flower: '#fde047' }, { x: 1096, y: 636, flower: '#60a5fa' }
  ];

  // ==================== PNJ VIVANTS (3 ATTABLÉS À LA TAVERNE + 1 ASSIS SUR UN BANC) ====================
  const NPCS = [
    {
      id: 'npc_tavern_1',
      name: 'BARNABÉ',
      role: 'Habitué de la Taverne',
      x: 965, y: 404,
      dir: 'down',
      seated: true,
      activityState: 'drinking',
      drinkPhase: 0.4,
      cfg: { skin: 1, hairStyle: 0, hairColor: 1, outfit: 1, outfitColor: 4, accessory: 0 },
      lines: [
        'À la tienne ! Rien de mieux qu\'une chope pixelisée après un record.',
        'Tu as vu le nouveau grand trophée doré sur le podium ?'
      ],
      lineIdx: 0,
      bubbleText: '',
      bubbleTimer: 0
    },
    {
      id: 'npc_tavern_2',
      name: 'LYRA',
      role: 'Chasseuse de Trophées',
      x: 1027, y: 416,
      dir: 'down',
      seated: true,
      activityState: 'drinking',
      drinkPhase: 2.1,
      cfg: { skin: 0, hairStyle: 2, hairColor: 5, outfit: 2, outfitColor: 3, accessory: 2 },
      lines: [
        'Le Panthéon des Trophées est juste au nord de la terrasse !',
        'J\'adore écouter la pluie tomber sur la rivière depuis ici.'
      ],
      lineIdx: 0,
      bubbleText: '',
      bubbleTimer: 0
    },
    {
      id: 'npc_tavern_3',
      name: 'GASTON',
      role: 'Aventurier du Campement',
      x: 1089, y: 404,
      dir: 'down',
      seated: true,
      activityState: 'drinking',
      drinkPhase: 3.9,
      cfg: { skin: 2, hairStyle: 4, hairColor: 2, outfit: 0, outfitColor: 2, accessory: 5 },
      lines: [
        'On a monté trois tentes au campement sud, passe te réchauffer près du feu !',
        'Santé ! La nuit est magnifique à Arcada.'
      ],
      lineIdx: 0,
      bubbleText: '',
      bubbleTimer: 0
    },
    {
      id: 'npc_bench_1',
      name: 'CÉLESTE',
      role: 'Rêveuse de la Place',
      x: 455, y: 325,
      dir: 'down',
      seated: true,
      activityState: 'idle',
      drinkPhase: 0,
      cfg: { skin: 0, hairStyle: 3, hairColor: 4, outfit: 4, outfitColor: 6, accessory: 4 },
      lines: [
        'J\'observe les lucioles et les joueurs qui traversent la place centrale.',
        'Quand quelqu\'un lance un jeu, il vient s\'asseoir avec sa console portable !'
      ],
      lineIdx: 0,
      bubbleText: '',
      bubbleTimer: 0
    }
  ];

  // ==================== QUÊTES JOURNALIÈRES ====================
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
    { id: 'visit_village', title: 'EXPLORATEUR NOCTURNE', desc: "Explorer le grand village nocturne d'Arcada.", reward: 'STATUT EXPLORATEUR' },
    { id: 'fountain_wish', title: 'VŒU À LA FONTAINE', desc: 'Cliquer sur la fontaine centrale de la place.', reward: 'PORTE-BONHEUR' },
    { id: 'say_hello', title: 'SALUT AU VILLAGE', desc: 'Envoyer un message dans le tchat du village.', reward: "VOIX D'ARCADA" },
    { id: 'custom_avatar', title: 'RELOOKING 16-BIT', desc: "Personnaliser son sprite dans l'Atelier Avatar.", reward: 'STYLE VALIDÉ' },
    { id: 'check_podium', title: 'RÊVE DE PODIUM', desc: 'Inspecter le Podium Top 3 Mondial.', reward: 'ESPRIT COMPÉTITIF' }
  ];

  // ==================== ÉTAT PRINCIPAL ====================
  let mounted = false;
  let canvas, ctx;
  let staticOffscreen = null; // OffscreenCanvas 2400x1500 pré-rendu une seule fois
  let rafId = null;
  let lastTs = 0;
  let accTime = 0;
  let animTime = 0;

  // Caméra fluide centrée sur le joueur
  const cam = {
    x: 550 - 360,
    y: 392 - 210,
    viewW: 746,
    viewH: VIEW_LOGIC_H,
    scale: 1
  };

  // Joueur local (déplacements libres)
  const me = {
    id: 'guest_' + Math.random().toString(36).slice(2, 8),
    userId: null,
    username: 'INVITÉ',
    avatarUrl: null,
    x: 550,
    y: 392,
    vx: 0,
    vy: 0,
    dir: 'down',
    walkFrame: 0,
    isWalking: false,
    seated: false,
    activityState: 'village', // 'village' | 'chatting'
    cfg: Object.assign({}, DEFAULT_AVATAR_CFG),
    bubbleText: '',
    bubbleTimer: 0
  };

  // Contrôles libres (clavier + clic sol A* + manette + joystick tactile)
  const keysHeld = new Set();
  const touchJoy = { active: false, pointerId: null, dx: 0, dy: 0 };
  let walkPath = []; // Liste de points [{x,y}] issus du pathfinding A* clic sol
  let clickMarker = null; // { x, y, life }

  // Joueurs distants en temps réel (Presence/Broadcast village + présence globale site)
  const remotePlayers = new Map(); // Joueurs actuellement sur village.html
  const siteActivityPlayers = new Map(); // Joueurs sur d'autres pages (games/... ou pages site)
  const profileAvatarCache = new Map(); // userId -> { avatar_config, avatar_url }
  const profileAvatarRequested = new Set();

  let villageChannel = null;
  let lastBroadcastPosAt = 0;
  let lastSentX = 550;
  let lastSentY = 392;
  let lastSentDir = 'down';
  let lastSentWalk = false;
  let lastSentAct = 'village';
  let lastChatSentAt = 0;

  // Top 3 Mondial
  let top3Players = [];

  // Survol Point & Click
  let hoveredTarget = null;
  let mouseClientX = 0;
  let mouseClientY = 0;

  // Météo pluie nocturne aléatoire + Audio pluie Web Audio doux
  let rainSettingEnabled = true;
  const weather = {
    isRaining: false,
    intensity: 0, // 0..1 fondu fluide
    timer: 18 + Math.random() * 22
  };
  const rainDrops = [];
  const rainSplashes = [];
  const fireflies = [];
  const smokePuffs = [];
  const sparkleBursts = [];
  const riverSparkles = [];
  let toastTimer = null;

  // Audio doux de pluie nocturne synchronisé à la météo aléatoire
  let rainAudioCtx = null;
  let rainGainNode = null;
  let rainAudioReady = false;

  // Éléments DOM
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

  // ==================== GRILLE DE COLLISIONS STRICTES (HITBOXES SOLIDES) ====================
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
    markCollRect(0, 0, WORLD_W, 18, 1);
    markCollRect(0, WORLD_H - 18, WORLD_W, 18, 1);
    markCollRect(0, 0, 18, WORLD_H, 1);
    markCollRect(WORLD_W - 18, 0, 18, WORLD_H, 1);

    // 2. Rivière organique complète (puis découpe marchable des 2 ponts en bois)
    for (let cy = 0; cy < COLL_H; cy++) {
      const wy = cy * COLL_CELL + COLL_CELL * 0.5;
      const rcx = riverCenterX(wy);
      const rhw = riverHalfW(wy) + 5;
      for (let cx = 0; cx < COLL_W; cx++) {
        const wx = cx * COLL_CELL + COLL_CELL * 0.5;
        if (Math.abs(wx - rcx) <= rhw) {
          collGrid[cy * COLL_W + cx] = 1;
        }
      }
    }
    // Ponts en bois : couloir strictement marchable entre les rambardes
    BRIDGES.forEach((br) => {
      const midY = (br.y1 + br.y2) / 2;
      const rcx = riverCenterX(midY);
      const rhw = riverHalfW(midY) + 22;
      markCollRect(rcx - rhw, br.y1 + 6, rhw * 2, (br.y2 - br.y1) - 12, 0);
      // Rambardes haut et bas du pont bloquantes
      markCollRect(rcx - rhw + 6, br.y1, (rhw - 6) * 2, 5, 1);
      markCollRect(rcx - rhw + 6, br.y2 - 5, (rhw - 6) * 2, 5, 1);
    });

    // 3. Bâtiments (empreintes solides strictes)
    BUILDINGS.forEach((b) => {
      markCollRect(b.x + 2, b.y + 12, b.w - 4, b.h - 10, 1);
    });

    // 4. Tables de la Taverne (terrasse accessible autour, tables solides)
    TAVERN_TABLES.forEach((tb) => {
      markCollRect(tb.x - 1, tb.y - 2, tb.w + 2, tb.h + 2, 1);
    });

    // 5. Tableaux (Suggestions & Quêtes)
    BOARDS.forEach((bd) => {
      markCollRect(bd.x + 1, bd.y + 10, bd.w - 2, bd.h - 8, 1);
    });

    // 6. Podium Top 3 Mondial
    markCollRect(PODIUM.x + 2, PODIUM.y + 4, PODIUM.w - 4, PODIUM.h - 2, 1);

    // 7. Fontaine centrale
    markCollRect(FOUNTAIN.x - 26, FOUNTAIN.y - 16, 52, 34, 1);

    // 8. Grande Statue
    markCollRect(STATUE.x + 4, STATUE.y + 18, STATUE.w - 8, STATUE.h - 14, 1);

    // 9. Tentes du campement
    TENTS.forEach((t) => {
      markCollRect(t.x + 3, t.y + 12, t.w - 6, t.h - 10, 1);
    });

    // 10. Bancs en bois & rondins
    BENCHES.forEach((bn) => {
      markCollRect(bn.x, bn.y, bn.w, bn.h, 1);
    });

    // 11. Éléments d'ambiance (feu de camp, boîte aux lettres, panneaux)
    AMBIENT_PROPS.forEach((ap) => {
      if (ap.type === 'campfire') {
        markCollRect(ap.x + 3, ap.y + 4, ap.w - 6, ap.h - 6, 1);
      } else {
        markCollRect(ap.x + 2, ap.y + 8, ap.w - 4, ap.h - 8, 1);
      }
    });

    // 12. Arbres variés (tronc + base)
    TREES.forEach((t) => {
      const s = t.size || 1;
      const cx = t.x + Math.round(17 * s);
      const cy = t.y + Math.round(28 * s);
      markCollRect(cx - 10, cy - 8, 20, 14, 1);
    });

    // 13. Lampadaires (pied)
    LAMPS.forEach((l) => {
      markCollRect(l.x - 4, l.y - 4, 8, 8, 1);
    });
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

  // Pathfinding A* rapide sur grille 150x94 (pour traverser les ponts & contourner maisons au clic sol)
  function findPathTo(sx, sy, tx, ty) {
    const startCx = Math.max(0, Math.min(COLL_W - 1, Math.floor(sx / COLL_CELL)));
    const startCy = Math.max(0, Math.min(COLL_H - 1, Math.floor(sy / COLL_CELL)));
    let goalCx = Math.max(0, Math.min(COLL_W - 1, Math.floor(tx / COLL_CELL)));
    let goalCy = Math.max(0, Math.min(COLL_H - 1, Math.floor(ty / COLL_CELL)));

    // Si la case cliquée est bloquée, on cherche la case libre la plus proche dans un petit rayon
    if (isCellBlocked(goalCx, goalCy)) {
      let found = false;
      for (let rad = 1; rad <= 5 && !found; rad++) {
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

    // Min-heap simple par tableau
    const openIdx = [startIdx];
    const openF = [Math.hypot(goalCx - startCx, goalCy - startCy)];
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    let iterations = 0;
    const MAX_ITERS = 2600;
    let reached = false;

    while (openIdx.length > 0 && iterations < MAX_ITERS) {
      iterations++;
      let bestPos = 0;
      let bestVal = openF[0];
      for (let i = 1; i < openF.length; i++) {
        if (openF[i] < bestVal) {
          bestVal = openF[i];
          bestPos = i;
        }
      }
      const cur = openIdx[bestPos];
      openIdx[bestPos] = openIdx[openIdx.length - 1];
      openF[bestPos] = openF[openF.length - 1];
      openIdx.pop();
      openF.pop();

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
        // Anti-coupe d'angle en diagonale
        if (dirs[d][0] !== 0 && dirs[d][1] !== 0) {
          if (isCellBlocked(cx + dirs[d][0], cy) || isCellBlocked(cx, cy + dirs[d][1])) continue;
        }
        const nIdx = ny * COLL_W + nx;
        if (closed[nIdx]) continue;
        const tentG = curG + dirs[d][2];
        if (tentG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentG;
          const f = tentG + Math.hypot(goalCx - nx, goalCy - ny);
          openIdx.push(nIdx);
          openF.push(f);
        }
      }
    }

    if (!reached) return [];

    const raw = [];
    let p = goalIdx;
    while (p !== -1 && p !== startIdx) {
      const px = (p % COLL_W) * COLL_CELL + COLL_CELL * 0.5;
      const py = Math.floor(p / COLL_W) * COLL_CELL + COLL_CELL * 0.5;
      raw.push({ x: px, y: py });
      p = cameFrom[p];
    }
    raw.reverse();

    // Simplification légère (garde un point sur deux si colinéaire)
    const smooth = [];
    for (let i = 0; i < raw.length; i++) {
      if (i === 0 || i === raw.length - 1 || i % 2 === 0) smooth.push(raw[i]);
    }
    return smooth;
  }

  // ==================== AUDIO DOUX DE PLUIE NOCTURNE (WEB AUDIO API) ====================
  function ensureRainAudio() {
    if (rainAudioReady) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      rainAudioCtx = new Ctx();
      const bufferSize = rainAudioCtx.sampleRate * 2;
      const buffer = rainAudioCtx.createBuffer(1, bufferSize, rainAudioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      // Bruit rose filtré très doux pour une averse nocturne reposante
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
    const allowed = !st.globalMuted && st.villageAmbience !== false && rainSettingEnabled;
    const vol = allowed ? ((st.villageAmbienceVolume || 55) / 100) * 0.24 * weather.intensity : 0;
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

  // ==================== PARTICULES & MÉTÉO ====================
  function initParticles() {
    rainDrops.length = 0;
    for (let i = 0; i < 160; i++) {
      rainDrops.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        len: 5 + Math.floor(Math.random() * 6),
        speed: 205 + Math.random() * 85
      });
    }
    rainSplashes.length = 0;

    fireflies.length = 0;
    for (let i = 0; i < 48; i++) {
      fireflies.push({
        x: 36 + Math.random() * (WORLD_W - 72),
        y: 36 + Math.random() * (WORLD_H - 72),
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.5) * 10,
        color: i % 4 === 0 ? '#7dd3fc' : '#fde047'
      });
    }

    riverSparkles.length = 0;
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * WORLD_H;
      riverSparkles.push({
        y,
        ox: (Math.random() - 0.5) * 1.4,
        speed: 10 + Math.random() * 14,
        len: 4 + (i % 3) * 2,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function syncWeatherBadge() {
    if (!weatherPillEl) return;
    if (!rainSettingEnabled) {
      weatherPillEl.textContent = 'NUIT ÉTOILÉE';
      weatherPillEl.classList.remove('is-rain');
      return;
    }
    if (weather.isRaining) {
      weatherPillEl.textContent = 'AVERSE NOCTURNE';
      weatherPillEl.classList.add('is-rain');
    } else {
      weatherPillEl.textContent = 'NUIT ÉTOILÉE';
      weatherPillEl.classList.remove('is-rain');
    }
  }

  // ==================== OFFSCREEN CANVAS 2400x1500 : DÉCOR STATIQUE 16-BIT ====================
  function createCacheCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') {
      try {
        return new OffscreenCanvas(w, h);
      } catch (_) {}
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function buildStaticMap() {
    const logicCanvas = createCacheCanvas(WORLD_W, WORLD_H);
    const m = logicCanvas.getContext('2d');
    m.imageSmoothingEnabled = false;

    // --- A. HERBE NOCTURNE ORGANIQUE MULTI-TONS (ZÉRO DAMIER) ---
    m.fillStyle = '#112926';
    m.fillRect(0, 0, WORLD_W, WORLD_H);
    const grassShades = ['#0e2321', '#122b27', '#16352f', '#1b3f37'];
    for (let gy = 0; gy < WORLD_H; gy += 8) {
      for (let gx = 0; gx < WORLD_W; gx += 8) {
        const wave = Math.sin(gx * 0.019) * Math.cos(gy * 0.021) + Math.sin((gx - gy) * 0.012) * 0.55;
        const jitter = (seededRand(gx, gy) - 0.5) * 0.6;
        const idx = Math.max(0, Math.min(3, Math.floor((wave + jitter + 1.55) * 1.25)));
        m.fillStyle = grassShades[idx];
        m.fillRect(gx, gy, 8, 8);
      }
    }

    // Touffes d'herbe, trèfles et fleurs nocturnes
    for (let ty = 10; ty < WORLD_H - 10; ty += 12) {
      for (let tx = 10; tx < WORLD_W - 10; tx += 12) {
        const r = seededRand(tx * 3, ty * 7);
        const px = tx + Math.floor(seededRand(tx + 5, ty) * 7);
        const py = ty + Math.floor(seededRand(tx, ty + 13) * 7);
        if (r < 0.28) {
          m.fillStyle = '#0a1c19';
          m.fillRect(px, py + 2, 5, 1);
          m.fillStyle = '#245245';
          m.fillRect(px, py + 1, 1, 2);
          m.fillRect(px + 2, py, 1, 3);
          m.fillRect(px + 4, py + 1, 1, 2);
        } else if (r < 0.34) {
          m.fillStyle = '#2d6656';
          m.fillRect(px + 1, py, 1, 2);
          m.fillRect(px + 3, py + 1, 1, 2);
        } else if (r > 0.945) {
          m.fillStyle = '#1f4a3d';
          m.fillRect(px, py + 2, 3, 2);
          m.fillStyle = r > 0.975 ? '#fde047' : (r > 0.96 ? '#93c5fd' : '#fda4af');
          m.fillRect(px + 1, py, 2, 2);
          m.fillStyle = '#ffffff';
          m.fillRect(px + 1, py, 1, 1);
        }
      }
    }

    // --- B. CHEMINS EN TERRE AVEC BORDURES HERBEUSES ARRONDIES (STYLE GBA/RPG) ---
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

    // Grand réseau organique reliant tous les quartiers et les deux ponts
    markRoadRect(156, 268, 860, 36, 2);   // Grande avenue Est-Ouest (via Pont Nord -> Taverne)
    markRoadRect(158, 188, 38, 250, 2);   // Rue Ouest (Salle d'Arcade <-> Atelier Avatar)
    markRoadRect(158, 412, 130, 34, 2);   // Liaison Atelier -> Placette Statue
    markRoadRect(250, 412, 38, 120, 2);   // Descente vers Placette Statue
    markRoadRect(260, 552, 740, 36, 2);   // Grande avenue Sud (Statue <-> Boutique <-> Pont Sud <-> Campement)
    markRoadRect(530, 138, 40, 400, 2);   // Axe Nord-Sud (Tour <-> Place Centrale <-> Boutique)
    markRoadRect(410, 210, 280, 224, 5);  // Sous-base élargie Place Centrale
    markRoadRect(1010, 188, 40, 210, 2);  // Rue Est (Panthéon <-> Taverne)
    markRoadRect(986, 446, 56, 150, 2);   // Liaison Terrasse Taverne <-> Campement Sud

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
        m.fillStyle = rn < 0.22 ? '#594333' : (rn > 0.78 ? '#6e543f' : '#634c39');
        m.fillRect(px, py, 4, 4);

        if (!up) {
          m.fillStyle = '#0c1c1a';
          m.fillRect(px, py - 1, 4, 2);
          m.fillStyle = '#255246';
          m.fillRect(px + (gx % 2), py - 2, 2, 2);
          m.fillStyle = '#3d2c20';
          m.fillRect(px, py + 1, 4, 1);
        }
        if (!dn) {
          m.fillStyle = '#3d2c20';
          m.fillRect(px, py + 3, 4, 1);
          m.fillStyle = '#0d1f1d';
          m.fillRect(px, py + 4, 4, 1);
        }
        if (!lt) {
          m.fillStyle = '#3d2c20';
          m.fillRect(px, py, 1, 4);
          m.fillStyle = '#20473d';
          m.fillRect(px - 1, py + (gy % 2), 1, 2);
        }
        if (!rt) {
          m.fillStyle = '#3d2c20';
          m.fillRect(px + 3, py, 1, 4);
          m.fillStyle = '#0d1f1d';
          m.fillRect(px + 4, py, 1, 4);
        }
        if (up && dn && lt && rt) {
          if (rn > 0.94) {
            m.fillStyle = '#876b53';
            m.fillRect(px + 1, py + 1, 2, 1);
          } else if (rn < 0.05) {
            m.fillStyle = '#473426';
            m.fillRect(px + 1, py + 2, 2, 1);
          }
        }
      }
    }

    // --- C. GRAND PAVAGE EN PIERRE : PLACE CENTRALE & PLACETTE STATUE ---
    drawCobblePlaza(m, 418, 218, 264, 210, true);
    drawCobblePlaza(m, 174, 488, 190, 124, false);

    // Mosaïque pierre autour de la fontaine centrale
    m.fillStyle = '#232f52';
    m.fillRect(FOUNTAIN.x - 38, FOUNTAIN.y - 26, 76, 52);
    m.fillStyle = '#4e6391';
    m.fillRect(FOUNTAIN.x - 36, FOUNTAIN.y - 24, 72, 48);
    m.fillStyle = '#38486e';
    m.fillRect(FOUNTAIN.x - 33, FOUNTAIN.y - 21, 66, 42);

    // Mosaïque pierre autour de la Statue
    m.fillStyle = '#232f52';
    m.fillRect(STATUE.cx - 38, STATUE.cy - 28, 76, 52);
    m.fillStyle = '#566b99';
    m.fillRect(STATUE.cx - 35, STATUE.cy - 25, 70, 46);
    m.fillStyle = '#3c4d75';
    m.fillRect(STATUE.cx - 31, STATUE.cy - 21, 62, 38);

    // Sol du campement (terre battue organique autour du feu de camp)
    for (let cy = 508; cy < 690; cy += 4) {
      for (let cx = 908; cx < 1126; cx += 4) {
        const d = Math.hypot((cx - 1018) / 108, (cy - 598) / 86);
        const n = (seededRand(cx, cy) - 0.5) * 0.22;
        if (d + n < 0.92) {
          m.fillStyle = d + n < 0.72 ? '#594534' : '#42372c';
          m.fillRect(cx, cy, 4, 4);
        }
      }
    }

    // --- D. RIVIÈRE SINUEUSE & ORGANIQUE (BERGES IRRÉGULIÈRES + 3 NUANCES D'EAU + NÉNUPHARS) ---
    drawOrganicRiverStatic(m);

    // --- E. PONTS EN BOIS DÉTAILLÉS TRAVERSANT LA RIVIÈRE ---
    BRIDGES.forEach((br) => drawWoodenBridgeStatic(m, br));

    // --- F. TERRASSE EN BOIS ÉCLAIRÉE DE LA TAVERNE ---
    drawTavernTerraceStatic(m);

    // --- G. CLÔTURES EN BOIS & MURETS EN PIERRE ---
    drawWoodFenceH(m, 52, 246, 7);
    drawWoodFenceH(m, 210, 246, 5);
    drawWoodFenceH(m, 52, 434, 7);
    drawWoodFenceH(m, 646, 444, 5);
    drawStoneWall(m, 342, 134, 6);
    drawStoneWall(m, 640, 134, 5);

    // --- H. BUISSONS FLEURIS, TONNEAUX, SOUCHES & CAILLOUX ---
    BUSHES.forEach((b) => drawBushStatic(m, b.x, b.y, b.flower));
    const decorProps = [
      { type: 'stump', x: 320, y: 472 },
      { type: 'stump', x: 704, y: 360 },
      { type: 'barrel', x: 636, y: 562 },
      { type: 'barrel', x: 646, y: 568 },
      { type: 'barrel', x: 928, y: 356 },
      { type: 'barrel', x: 1112, y: 356 },
      { type: 'rock', x: 744, y: 120 },
      { type: 'rock', x: 890, y: 324 },
      { type: 'rock', x: 882, y: 482 },
      { type: 'rock', x: 140, y: 586 }
    ];
    decorProps.forEach((p) => drawDecorPropStatic(m, p));

    // --- I. BÂTIMENTS 16-BIT REFONDUS ---
    BUILDINGS.forEach((b) => drawBuildingStatic(m, b));

    // --- J. TABLES DE LA TAVERNE (AVEC CHOPES & BOUGIES) ---
    TAVERN_TABLES.forEach((tb) => drawTavernTableStatic(m, tb));

    // --- K. BANCS EN BOIS & RONDINS ---
    BENCHES.forEach((bn) => drawBenchStatic(m, bn));

    // --- L. TENTES COLORÉES DU CAMPEMENT ---
    TENTS.forEach((t) => drawTentStatic(m, t));

    // --- M. GRANDE STATUE PIXEL ART ---
    drawStatueStatic(m, STATUE);

    // --- N. TABLEAUX (SUGGESTIONS & QUÊTES) ---
    BOARDS.forEach((bd) => drawBoardStatic(m, bd));

    // --- O. SOCLE PODIUM TOP 3 + GRAND TROPHÉE DORÉ ---
    drawPodiumBaseStatic(m);

    // --- P. BASE FONTAINE CENTRALE & PROPS AMBIANTS ---
    drawFountainBaseStatic(m);
    AMBIENT_PROPS.forEach((ap) => drawAmbientPropBaseStatic(m, ap));

    // --- Q. VOILE NOCTURNE BLEU PROFOND TRÈS CHALEUREUX ---
    m.fillStyle = 'rgba(8, 16, 44, 0.14)';
    m.fillRect(0, 0, WORLD_W, WORLD_H);

    // Copie 1x à l'échelle 2x sur OffscreenCanvas 2400x1500
    staticOffscreen = createCacheCanvas(CACHE_W, CACHE_H);
    const sctx = staticOffscreen.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(logicCanvas, 0, 0, CACHE_W, CACHE_H);
  }

  function drawCobblePlaza(m, plX, plY, plW, plH, withCorners) {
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
        [plX + 3, plY + 3], [plX + plW - 11, plY + 3],
        [plX + 3, plY + plH - 11], [plX + plW - 11, plY + plH - 11]
      ].forEach(([cx, cy]) => {
        m.fillStyle = '#202e54';
        m.fillRect(cx, cy, 8, 8);
        m.fillStyle = '#facc15';
        m.fillRect(cx + 2, cy + 2, 4, 4);
      });
    }
  }

  function drawOrganicRiverStatic(m) {
    // Rivière rendue bande par bande de 2px pour des berges organiques sinueuses sans aucune forme carrée
    for (let y = 0; y < WORLD_H; y += 2) {
      const cx = riverCenterX(y);
      const hw = riverHalfW(y);
      const wobbleL = Math.round((seededRand(y, 17) - 0.5) * 4 + Math.sin(y * 0.09) * 2);
      const wobbleR = Math.round((seededRand(y, 31) - 0.5) * 4 + Math.cos(y * 0.08) * 2);

      const xL = Math.round(cx - hw + wobbleL);
      const xR = Math.round(cx + hw + wobbleR);
      const w = Math.max(20, xR - xL);

      // Ombre berge herbeuse + talus terreux irrégulier
      m.fillStyle = '#091817';
      m.fillRect(xL - 6, y, w + 12, 2);
      m.fillStyle = '#3b2e22';
      m.fillRect(xL - 4, y, w + 8, 2);
      m.fillStyle = '#574434';
      m.fillRect(xL - 2, y, w + 4, 2);

      // Eau de bordure (ombre)
      m.fillStyle = '#0b2242';
      m.fillRect(xL, y, w, 2);
      // Eau intermédiaire
      m.fillStyle = '#113766';
      m.fillRect(xL + 4, y, Math.max(8, w - 8), 2);
      // Chenal central lumineux
      m.fillStyle = '#194e8f';
      m.fillRect(xL + 10, y, Math.max(4, w - 20), 2);
      // Écume de rivage pixel art
      if (y % 4 === 0) {
        m.fillStyle = '#3b7ec2';
        m.fillRect(xL + 2, y, 2, 2);
        m.fillRect(xR - 4, y, 2, 2);
      }
      // Touffes d'herbe qui surplombent la berge
      if (y % 6 === 0) {
        m.fillStyle = '#255447';
        m.fillRect(xL - 6, y, 3, 2);
        m.fillRect(xR + 3, y, 3, 2);
      }
    }

    // Roseaux & nénuphars le long de la rivière (hors ponts)
    for (let y = 36; y < WORLD_H - 36; y += 54) {
      if (isOnBridge(riverCenterX(y), y)) continue;
      const cx = riverCenterX(y);
      const hw = riverHalfW(y);
      const side = (y / 54) % 2 === 0 ? -1 : 1;
      const nx = Math.round(cx + side * (hw - 12));
      // Nénuphar fleuri
      m.fillStyle = '#0d362d';
      m.fillRect(nx - 1, y, 9, 6);
      m.fillStyle = '#1f6e55';
      m.fillRect(nx, y, 7, 5);
      m.fillStyle = '#34a37a';
      m.fillRect(nx + 1, y + 1, 3, 2);
      m.fillStyle = side > 0 ? '#f9a8d4' : '#fde047';
      m.fillRect(nx + 4, y + 1, 2, 2);

      // Roseaux sur la berge opposée
      const rx = Math.round(cx - side * (hw + 4));
      m.fillStyle = '#174736';
      m.fillRect(rx, y - 6, 1, 8);
      m.fillRect(rx + 3, y - 8, 1, 10);
      m.fillRect(rx + 5, y - 5, 1, 7);
      m.fillStyle = '#6b4226';
      m.fillRect(rx + 2, y - 8, 3, 3);
    }
  }

  function drawWoodenBridgeStatic(m, br) {
    const midY = (br.y1 + br.y2) / 2;
    const cx = Math.round(riverCenterX(midY));
    const hw = Math.round(riverHalfW(midY) + 18);
    const x = cx - hw;
    const w = hw * 2;
    const y = br.y1;
    const h = br.y2 - br.y1;

    // Ombre portée sur l'eau
    m.fillStyle = 'rgba(4, 10, 24, 0.55)';
    m.fillRect(x + 4, y + h, w - 8, 7);

    // Cadre bois sombre
    m.fillStyle = '#1c110a';
    m.fillRect(x, y, w, h);

    // Planches verticales détaillées avec nuances
    for (let bx = x + 2; bx < x + w - 2; bx += 6) {
      const alt = ((bx - x) / 6) % 2 === 0;
      m.fillStyle = alt ? '#754b2c' : '#694226';
      m.fillRect(bx, y + 4, 5, h - 8);
      m.fillStyle = '#9c6a43';
      m.fillRect(bx, y + 5, 5, 2);
      m.fillStyle = '#472c18';
      m.fillRect(bx, y + h - 7, 5, 3);
      // Clous
      m.fillStyle = '#291a10';
      m.fillRect(bx + 2, y + 7, 1, 1);
      m.fillRect(bx + 2, y + h - 9, 1, 1);
    }

    // Rambardes supérieure & inférieure + poteaux sculptés
    m.fillStyle = '#3d2414';
    m.fillRect(x + 2, y + 1, w - 4, 4);
    m.fillRect(x + 2, y + h - 5, w - 4, 4);
    m.fillStyle = '#b57e52';
    m.fillRect(x + 2, y + 1, w - 4, 2);
    m.fillRect(x + 2, y + h - 5, w - 4, 2);

    for (let px = x + 4; px <= x + w - 8; px += 22) {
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
    // Ombre extérieure
    m.fillStyle = 'rgba(4, 8, 18, 0.5)';
    m.fillRect(t.x - 2, t.y + t.h - 2, t.w + 4, 8);
    // Bordure bois
    m.fillStyle = '#1f120a';
    m.fillRect(t.x - 2, t.y - 2, t.w + 4, t.h + 4);
    // Plancher planches chaudes
    for (let py = t.y; py < t.y + t.h; py += 6) {
      m.fillStyle = ((py - t.y) / 6) % 2 === 0 ? '#5e3c23' : '#52341e';
      m.fillRect(t.x, py, t.w, 5);
      m.fillStyle = '#784e2f';
      m.fillRect(t.x, py, t.w, 1);
      m.fillStyle = '#331f12';
      m.fillRect(t.x, py + 5, t.w, 1);
    }
    // Lueur chaleureuse de la terrasse
    m.fillStyle = 'rgba(251, 191, 36, 0.08)';
    m.fillRect(t.x + 2, t.y + 2, t.w - 4, t.h - 4);
    // Poteaux d'angle avec lanternes de terrasse
    [[t.x, t.y], [t.x + t.w - 6, t.y], [t.x, t.y + t.h - 6], [t.x + t.w - 6, t.y + t.h - 6]].forEach(([px, py]) => {
      m.fillStyle = '#1f120a';
      m.fillRect(px, py, 6, 6);
      m.fillStyle = '#9e6b43';
      m.fillRect(px + 1, py + 1, 4, 4);
    });
  }

  function drawTavernTableStatic(m, tb) {
    // Ombre
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(tb.x + 1, tb.y + tb.h - 1, tb.w - 2, 5);
    // Pieds
    m.fillStyle = '#29170d';
    m.fillRect(tb.x + 3, tb.y + 13, 4, 9);
    m.fillRect(tb.x + tb.w - 7, tb.y + 13, 4, 9);
    // Plateau bois massif
    m.fillStyle = '#1c1008';
    m.fillRect(tb.x, tb.y, tb.w, 15);
    m.fillStyle = '#855330';
    m.fillRect(tb.x + 2, tb.y + 2, tb.w - 4, 11);
    m.fillStyle = '#b0764a';
    m.fillRect(tb.x + 2, tb.y + 2, tb.w - 4, 3);
    m.fillStyle = '#5e381e';
    m.fillRect(tb.x + 2, tb.y + 11, tb.w - 4, 2);
    // Chopes posées + bougie au centre
    m.fillStyle = '#facc15';
    m.fillRect(tb.x + 6, tb.y + 5, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(tb.x + 6, tb.y + 4, 4, 2);
    m.fillStyle = '#f8fafc';
    m.fillRect(tb.x + 16, tb.y + 4, 2, 5);
    m.fillStyle = '#fb923c';
    m.fillRect(tb.x + 16, tb.y + 2, 2, 2);
    m.fillStyle = '#d97706';
    m.fillRect(tb.x + 24, tb.y + 5, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(tb.x + 24, tb.y + 4, 4, 2);
  }

  function drawBenchStatic(m, bn) {
    if (bn.isLog) {
      // Rondin de campement
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(bn.x + 1, bn.y + 8, bn.w, 4);
      m.fillStyle = '#1c1008';
      m.fillRect(bn.x, bn.y + 1, bn.w, 9);
      m.fillStyle = '#704528';
      m.fillRect(bn.x + 1, bn.y + 2, bn.w - 2, 7);
      m.fillStyle = '#9c663e';
      m.fillRect(bn.x + 2, bn.y + 2, bn.w - 5, 2);
      m.fillStyle = '#c4966a';
      m.fillRect(bn.x + bn.w - 4, bn.y + 2, 3, 7);
      return;
    }
    // Banc en bois pixel art (dossier + assise + accoudoirs + ombre)
    m.fillStyle = 'rgba(0,0,0,0.46)';
    m.fillRect(bn.x + 1, bn.y + bn.h - 1, bn.w, 4);
    // Pieds fer forgé
    m.fillStyle = '#0f172a';
    m.fillRect(bn.x + 2, bn.y + 8, 3, 7);
    m.fillRect(bn.x + bn.w - 5, bn.y + 8, 3, 7);
    // Dossier bois
    m.fillStyle = '#1c1008';
    m.fillRect(bn.x, bn.y, bn.w, 7);
    m.fillStyle = '#7d4e2d';
    m.fillRect(bn.x + 1, bn.y + 1, bn.w - 2, 5);
    m.fillStyle = '#ab7246';
    m.fillRect(bn.x + 1, bn.y + 1, bn.w - 2, 2);
    // Assise
    m.fillStyle = '#1c1008';
    m.fillRect(bn.x, bn.y + 7, bn.w, 6);
    m.fillStyle = '#96613a';
    m.fillRect(bn.x + 1, bn.y + 8, bn.w - 2, 4);
    m.fillStyle = '#c48d5e';
    m.fillRect(bn.x + 1, bn.y + 8, bn.w - 2, 1);
  }

  function drawTentStatic(m, t) {
    const x = t.x, y = t.y, w = t.w, h = t.h;
    const mid = x + Math.floor(w / 2);

    // Ombre portée
    m.fillStyle = 'rgba(4, 8, 18, 0.52)';
    m.fillRect(x + 2, y + h - 5, w + 2, 9);

    // Piquets & cordes latérales
    m.fillStyle = '#94a3b8';
    m.fillRect(x - 4, y + h - 6, 4, 1);
    m.fillRect(x + w, y + h - 6, 4, 1);
    m.fillStyle = '#5c3a21';
    m.fillRect(x - 5, y + h - 7, 2, 4);
    m.fillRect(x + w + 3, y + h - 7, 2, 4);

    // Silhouette triangulaire / pentue en gradins 16-bit (zéro carré!)
    const peakY = y + 4;
    const baseY = y + h - 2;
    const totalH = baseY - peakY;
    for (let row = 0; row <= totalH; row += 2) {
      const frac = row / totalH;
      const half = Math.max(4, Math.round(frac * (w / 2)));
      // Outline
      m.fillStyle = '#0a0e1f';
      m.fillRect(mid - half - 2, peakY + row, half * 2 + 4, 2);
      // Côté gauche éclairé, côté droit ombré
      m.fillStyle = t.cMain;
      m.fillRect(mid - half, peakY + row, half, 2);
      m.fillStyle = t.cHi;
      m.fillRect(mid - half + 1, peakY + row, Math.max(2, Math.floor(half * 0.4)), 2);
      m.fillStyle = t.cDark;
      m.fillRect(mid, peakY + row, half, 2);
    }

    // Bande décorative de la tente
    m.fillStyle = t.trim;
    m.fillRect(mid - Math.floor(w * 0.38), y + h - 10, Math.floor(w * 0.76), 2);

    // Entrée entrouverte + lueur chaude intérieure
    m.fillStyle = '#090d1c';
    m.fillRect(mid - 9, y + h - 20, 18, 18);
    m.fillStyle = '#f59e0b';
    m.fillRect(mid - 6, y + h - 17, 12, 15);
    m.fillStyle = '#fde047';
    m.fillRect(mid - 4, y + h - 14, 8, 12);
    // Pans de toile repliés
    m.fillStyle = t.cHi;
    m.fillRect(mid - 10, y + h - 18, 4, 16);
    m.fillStyle = t.cDark;
    m.fillRect(mid + 6, y + h - 18, 4, 16);

    // Petit fanion au sommet
    m.fillStyle = '#cbd5e1';
    m.fillRect(mid, y - 4, 2, 8);
    m.fillStyle = t.trim;
    m.fillRect(mid + 2, y - 4, 7, 4);
  }

  function drawStatueStatic(m, st) {
    const cx = st.cx;
    const baseY = st.y + st.h;

    // Ombre portée
    m.fillStyle = 'rgba(4, 7, 18, 0.55)';
    m.fillRect(cx - 22, baseY - 4, 44, 10);

    // Socle à 2 marches en pierre sculptée
    m.fillStyle = '#12182b';
    m.fillRect(cx - 21, baseY - 12, 42, 12);
    m.fillStyle = '#536285';
    m.fillRect(cx - 19, baseY - 10, 38, 9);
    m.fillStyle = '#8799bd';
    m.fillRect(cx - 19, baseY - 10, 38, 2);

    m.fillStyle = '#12182b';
    m.fillRect(cx - 16, baseY - 25, 32, 14);
    m.fillStyle = '#68789c';
    m.fillRect(cx - 14, baseY - 23, 28, 11);
    m.fillStyle = '#9aaed6';
    m.fillRect(cx - 14, baseY - 23, 28, 2);
    // Plaque dorée sur le socle
    m.fillStyle = '#78350f';
    m.fillRect(cx - 8, baseY - 19, 16, 6);
    m.fillStyle = '#facc15';
    m.fillRect(cx - 7, baseY - 18, 14, 4);

    // Corps de la statue (Chevalier/Héros d'Arcada tenant une étoile/épée pixel art)
    const sy = baseY - 54;
    // Contour global marbre sombre
    m.fillStyle = '#141c33';
    m.fillRect(cx - 10, sy + 12, 20, 18); // Cape + torse
    m.fillRect(cx - 7, sy + 2, 14, 11);   // Tête/Heaume
    m.fillRect(cx - 14, sy + 13, 5, 11);  // Bouclier gauche
    m.fillRect(cx + 9, sy + 4, 4, 18);    // Épée levée droite

    // Marbre 3 nuances (clair lunaire / base / ombre)
    m.fillStyle = '#9aa8c7';
    m.fillRect(cx - 8, sy + 13, 16, 15);
    m.fillStyle = '#dce6fa';
    m.fillRect(cx - 7, sy + 13, 7, 13);
    m.fillStyle = '#647394';
    m.fillRect(cx + 2, sy + 14, 6, 14);

    // Tête / Heaume
    m.fillStyle = '#b4c2e0';
    m.fillRect(cx - 5, sy + 3, 10, 9);
    m.fillStyle = '#eef4ff';
    m.fillRect(cx - 5, sy + 3, 5, 5);
    m.fillStyle = '#334155';
    m.fillRect(cx - 3, sy + 7, 6, 2);
    // Cimier doré
    m.fillStyle = '#facc15';
    m.fillRect(cx - 2, sy, 4, 3);

    // Bouclier gravé
    m.fillStyle = '#647394';
    m.fillRect(cx - 13, sy + 14, 4, 9);
    m.fillStyle = '#facc15';
    m.fillRect(cx - 12, sy + 16, 2, 4);

    // Épée levée scintillante
    m.fillStyle = '#e2e8f0';
    m.fillRect(cx + 10, sy + 4, 2, 12);
    m.fillStyle = '#facc15';
    m.fillRect(cx + 8, sy + 15, 6, 2);
  }

  function drawWoodFenceH(m, x, y, count) {
    for (let i = 0; i < count; i++) {
      const fx = x + i * 14;
      m.fillStyle = 'rgba(0,0,0,0.42)';
      m.fillRect(fx, y + 10, 14, 3);
      m.fillStyle = '#1f130c';
      m.fillRect(fx + 1, y, 5, 11);
      m.fillRect(fx + 8, y, 5, 11);
      m.fillStyle = '#734a2d';
      m.fillRect(fx + 2, y + 1, 3, 9);
      m.fillRect(fx + 9, y + 1, 3, 9);
      m.fillStyle = '#a8744c';
      m.fillRect(fx, y + 3, 14, 2);
      m.fillRect(fx, y + 7, 14, 2);
      m.fillStyle = '#cca074';
      m.fillRect(fx + 2, y + 1, 2, 1);
      m.fillRect(fx + 9, y + 1, 2, 1);
    }
  }

  function drawStoneWall(m, x, y, count) {
    for (let i = 0; i < count; i++) {
      const sx = x + i * 14;
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(sx, y + 9, 14, 3);
      m.fillStyle = '#1b2236';
      m.fillRect(sx, y, 14, 10);
      m.fillStyle = '#5c6b8a';
      m.fillRect(sx + 1, y + 1, 12, 6);
      m.fillStyle = '#8b9cbd';
      m.fillRect(sx + 2, y + 1, 5, 2);
      m.fillStyle = '#3b4661';
      m.fillRect(sx + 1, y + 7, 12, 2);
    }
  }

  function drawBushStatic(m, x, y, flowerColor) {
    m.fillStyle = 'rgba(0,0,0,0.42)';
    m.fillRect(x + 1, y + 10, 16, 4);
    m.fillStyle = '#091a16';
    m.fillRect(x + 2, y + 1, 14, 11);
    m.fillRect(x, y + 3, 18, 8);
    m.fillStyle = '#154739';
    m.fillRect(x + 1, y + 3, 16, 7);
    m.fillStyle = '#226953';
    m.fillRect(x + 3, y + 2, 12, 6);
    m.fillStyle = '#338c6e';
    m.fillRect(x + 4, y + 2, 6, 3);
    m.fillStyle = flowerColor;
    m.fillRect(x + 4, y + 5, 2, 2);
    m.fillRect(x + 11, y + 4, 2, 2);
    m.fillRect(x + 8, y + 7, 2, 2);
    m.fillStyle = '#ffffff';
    m.fillRect(x + 4, y + 5, 1, 1);
    m.fillRect(x + 11, y + 4, 1, 1);
  }

  function drawDecorPropStatic(m, p) {
    if (p.type === 'stump') {
      m.fillStyle = 'rgba(0,0,0,0.42)';
      m.fillRect(p.x, p.y + 8, 14, 4);
      m.fillStyle = '#1f120b';
      m.fillRect(p.x, p.y + 2, 14, 9);
      m.fillStyle = '#633e26';
      m.fillRect(p.x + 1, p.y + 4, 12, 6);
      m.fillStyle = '#875736';
      m.fillRect(p.x + 2, p.y + 4, 4, 5);
      m.fillStyle = '#c4986c';
      m.fillRect(p.x + 2, p.y + 1, 10, 4);
      m.fillStyle = '#9e7249';
      m.fillRect(p.x + 4, p.y + 2, 6, 2);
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

  // ==================== BÂTIMENTS RPG 16-BIT REFONDUS (TOITS EN PENTE, PORCHES, COLOMBAGES) ====================
  function drawBuildingStatic(m, b) {
    const x = b.x, y = b.y, w = b.w, h = b.h;
    const roofH = b.style === 'tower' ? 46 : 44;
    const wallY = y + roofH - 4;
    const wallH = h - (roofH - 4);

    // 1. Ombre portée douce & étendue au sol
    m.fillStyle = 'rgba(4, 7, 18, 0.56)';
    m.fillRect(x + 4, y + h - 4, w + 4, 12);
    m.fillRect(x + 8, y + h + 6, w - 4, 4);

    // 2. Corps du bâtiment : façade texturée + soubassement pierre + colombages
    m.fillStyle = '#0b0f20';
    m.fillRect(x, wallY, w, wallH);
    m.fillStyle = b.wallMain;
    m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);

    // Texture murale (pierres de taille pour Tour/Panthéon, planches & colombages pour maisons)
    if (b.style === 'tower' || b.style === 'pantheon') {
      m.fillStyle = b.wallMid;
      for (let py = wallY + 6; py < y + h - 10; py += 7) {
        m.fillRect(x + 2, py, w - 4, 1);
        const shift = ((py - wallY) / 7) % 2 === 0 ? 0 : 7;
        for (let px = x + 6 + shift; px < x + w - 8; px += 14) {
          m.fillRect(px, py - 6, 1, 6);
        }
      }
    } else {
      // Planches horizontales + colombages bois
      m.fillStyle = b.wallMid;
      for (let wy = wallY + 6; wy < y + h - 10; wy += 6) {
        m.fillRect(x + 2, wy, w - 4, 1);
      }
      // Poutres de colombage
      m.fillStyle = b.wallDark;
      m.fillRect(x + 2, wallY + 2, 6, wallH - 4);
      m.fillRect(x + w - 8, wallY + 2, 6, wallH - 4);
      m.fillRect(x + Math.floor(w * 0.30), wallY + 2, 4, wallH - 12);
      m.fillRect(x + Math.floor(w * 0.70) - 4, wallY + 2, 4, wallH - 12);
      m.fillRect(x + 2, wallY + 18, w - 4, 3);
    }

    // Ombre sous avant-toit projetée sur la façade
    m.fillStyle = 'rgba(7, 10, 24, 0.42)';
    m.fillRect(x + 2, wallY + 2, w - 4, 6);

    // Soubassement en pierres taillées
    m.fillStyle = '#252e47';
    m.fillRect(x + 2, y + h - 11, w - 4, 9);
    for (let sx = x + 4; sx < x + w - 8; sx += 12) {
      m.fillStyle = '#47567a';
      m.fillRect(sx, y + h - 10, 10, 6);
      m.fillStyle = '#687ba6';
      m.fillRect(sx + 1, y + h - 10, 7, 2);
    }

    // Colonnes cannelées pour le Panthéon
    if (b.style === 'pantheon') {
      [x + 14, x + 42, x + w - 48, x + w - 20].forEach((cx) => {
        m.fillStyle = '#4e5a78';
        m.fillRect(cx, wallY + 2, 8, wallH - 12);
        m.fillStyle = '#dce5f7';
        m.fillRect(cx + 1, wallY + 2, 4, wallH - 13);
        m.fillStyle = '#facc15';
        m.fillRect(cx - 1, wallY + 2, 10, 3);
        m.fillRect(cx - 1, y + h - 13, 10, 2);
      });
    }

    // 3. TOIT EN PENTE / EN CROUPE 16-BIT (TRAPEZOÏDAL + RANGÉES DE TUILES EN GRADINS, ZÉRO BLOC CUBIQUE)
    const steps = Math.floor(roofH / 2);
    for (let i = 0; i < steps; i++) {
      const sy = y + i * 2;
      const frac = i / (steps - 1); // 0 sommet -> 1 avant-toit
      const inset = b.style === 'tower'
        ? Math.round((1 - frac) * (w * 0.34))
        : Math.round((1 - frac) * 24);
      const rx = x - 6 + inset;
      const rw = w + 12 - inset * 2;

      // Contour sombre
      m.fillStyle = '#090d1c';
      m.fillRect(rx - 2, sy, rw + 4, 2);
      // Corps du toit nuancé
      m.fillStyle = i < 3 ? b.roofHi : (i % 3 === 0 ? b.roofDark : b.roofMain);
      m.fillRect(rx, sy, rw, 2);

      // Tuiles/bardeaux détaillés toutes les 3 tranches
      if (i >= 3 && i < steps - 2 && i % 3 === 1) {
        const shift = ((i / 3) | 0) % 2 === 0 ? 0 : 5;
        for (let tx = rx + 2 + shift; tx < rx + rw - 8; tx += 10) {
          m.fillStyle = b.roofMid;
          m.fillRect(tx, sy, 8, 4);
          m.fillStyle = b.roofHi;
          m.fillRect(tx + 1, sy, 4, 1);
          m.fillStyle = b.roofDark;
          m.fillRect(tx + 8, sy, 1, 4);
        }
      }
    }

    // Faîtage sculpté + pignon central en bois ou pierre
    const topInset = b.style === 'tower' ? Math.round(w * 0.34) : 24;
    m.fillStyle = b.roofHi;
    m.fillRect(x - 4 + topInset, y + 1, w + 8 - topInset * 2, 3);
    // Avant-toit bois massif
    m.fillStyle = '#2e1b0f';
    m.fillRect(x - 7, y + roofH - 3, w + 14, 4);
    m.fillStyle = '#a8744a';
    m.fillRect(x - 6, y + roofH - 2, w + 12, 2);

    // Spécialités architecturales de toit
    const midX = x + Math.floor(w / 2);
    if (b.style === 'tower') {
      // Clocheton / Beffroi doré
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 18, y - 14, 36, 20);
      m.fillStyle = b.roofMain;
      m.fillRect(midX - 16, y - 12, 32, 16);
      m.fillStyle = b.roofHi;
      m.fillRect(midX - 10, y - 14, 20, 4);
      m.fillStyle = '#facc15';
      m.fillRect(midX - 6, y - 8, 12, 10);
      m.fillStyle = '#141f45';
      m.fillRect(midX - 4, y - 6, 8, 6);
      m.fillStyle = '#fef08a';
      m.fillRect(midX - 1, y - 5, 2, 4);
    } else if (b.style === 'pantheon') {
      // Fronton triangulaire classique + Coupe dorée
      for (let r = 0; r < 14; r += 2) {
        const hw = 6 + r * 2;
        m.fillStyle = '#70460b';
        m.fillRect(midX - hw - 1, y + 6 + r, hw * 2 + 2, 2);
        m.fillStyle = '#d49424';
        m.fillRect(midX - hw, y + 6 + r, hw * 2, 2);
      }
      m.fillStyle = '#fde047';
      m.fillRect(midX - 5, y + 11, 10, 6);
      m.fillRect(midX - 2, y + 17, 4, 3);
      m.fillRect(midX - 6, y + 20, 12, 2);
    } else if (b.style === 'arcade') {
      // Pignon néon arcade lumineux sur le toit
      m.fillStyle = '#0b1026';
      m.fillRect(midX - 24, y + 8, 48, 16);
      m.fillStyle = '#1e2b5e';
      m.fillRect(midX - 22, y + 10, 44, 12);
      m.fillStyle = '#ff2b85';
      m.fillRect(midX - 18, y + 12, 10, 8);
      m.fillStyle = '#38bdf8';
      m.fillRect(midX - 5, y + 12, 10, 8);
      m.fillStyle = '#facc15';
      m.fillRect(midX + 8, y + 12, 10, 8);
    } else if (b.style === 'cottage') {
      // Lucarne chaleureuse sur le toit de l'Atelier
      m.fillStyle = '#0b0f20';
      m.fillRect(midX - 11, y + 11, 22, 16);
      m.fillStyle = b.wallMain;
      m.fillRect(midX - 9, y + 15, 18, 11);
      m.fillStyle = '#facc15';
      m.fillRect(midX - 5, y + 17, 10, 7);
      m.fillStyle = '#fef9c3';
      m.fillRect(midX - 4, y + 18, 4, 3);
    }

    // 4. Cheminée en pierre/brique
    if (b.chimney) {
      const chx = x + b.chimney.ox;
      const chy = y + b.chimney.oy;
      m.fillStyle = '#0b0f20';
      m.fillRect(chx - 1, chy - 1, 16, 22);
      m.fillStyle = '#536280';
      m.fillRect(chx, chy, 14, 20);
      m.fillStyle = '#7e90b3';
      m.fillRect(chx + 1, chy + 1, 6, 17);
      m.fillStyle = '#252d42';
      m.fillRect(chx - 1, chy, 16, 3);
      m.fillStyle = '#0d1224';
      m.fillRect(chx + 1, chy, 12, 2);
    }

    // 5. Porche d'entrée + marches + porte lumineuse chaleureuse
    const doorW = b.style === 'arcade' || b.style === 'tower' || b.style === 'tavern' ? 28 : 22;
    const doorH = 29;
    const dx = x + Math.floor((w - doorW) / 2);
    const dy = y + h - doorH - 2;

    // Petit auvent / porche bois au-dessus de la porte
    m.fillStyle = '#0b0f20';
    m.fillRect(dx - 7, dy - 7, doorW + 14, 7);
    m.fillStyle = b.roofDark;
    m.fillRect(dx - 6, dy - 6, doorW + 12, 5);
    m.fillStyle = b.roofHi;
    m.fillRect(dx - 5, dy - 6, doorW + 10, 2);
    // Piliers du porche
    m.fillStyle = '#4a2c18';
    m.fillRect(dx - 5, dy, 3, doorH + 1);
    m.fillRect(dx + doorW + 2, dy, 3, doorH + 1);

    // Porte & vitre ambrée
    m.fillStyle = '#0b0f20';
    m.fillRect(dx - 1, dy - 1, doorW + 2, doorH + 2);
    m.fillStyle = '#4f2f1b';
    m.fillRect(dx, dy, doorW, doorH);
    m.fillStyle = '#75492c';
    m.fillRect(dx + 2, dy + 2, doorW - 4, doorH - 4);
    m.fillStyle = '#f59e0b';
    m.fillRect(dx + 4, dy + 4, doorW - 8, 9);
    m.fillStyle = '#fde047';
    m.fillRect(dx + 5, dy + 5, doorW - 10, 6);
    m.fillStyle = '#fef9c3';
    m.fillRect(dx + 6, dy + 5, Math.max(4, Math.floor(doorW / 3)), 3);
    m.fillStyle = '#facc15';
    m.fillRect(dx + doorW - 6, dy + 17, 2, 3);

    // Marches de pierre & reflet chaud sur le seuil
    m.fillStyle = '#6c7da3';
    m.fillRect(dx - 4, y + h - 1, doorW + 8, 4);
    m.fillStyle = '#9aaad0';
    m.fillRect(dx - 3, y + h - 1, doorW + 6, 1);
    m.fillStyle = 'rgba(253, 224, 71, 0.2)';
    m.fillRect(dx - 6, y + h + 2, doorW + 12, 8);

    // 6. Fenêtres éclairées avec volets bois, croisillons & jardinières
    const winPositions = b.style === 'tower'
      ? [[x + 18, wallY + 12], [x + w - 38, wallY + 12], [x + 18, wallY + 36], [x + w - 38, wallY + 36]]
      : [[x + 18, wallY + 16], [x + w - 38, wallY + 16]];

    winPositions.forEach(([wx, wy]) => {
      const ww = 20;
      const wh = 16;
      // Halo chaud
      m.fillStyle = 'rgba(253, 224, 71, 0.14)';
      m.fillRect(wx - 5, wy - 4, ww + 10, wh + 8);
      // Volets latéraux
      m.fillStyle = b.roofDark;
      m.fillRect(wx - 5, wy, 4, wh);
      m.fillRect(wx + ww + 1, wy, 4, wh);
      // Cadre
      m.fillStyle = '#101529';
      m.fillRect(wx - 1, wy - 1, ww + 2, wh + 2);
      // Vitre chaude
      m.fillStyle = '#f59e0b';
      m.fillRect(wx, wy, ww, wh);
      m.fillStyle = '#fde047';
      m.fillRect(wx + 1, wy + 1, ww - 2, wh - 3);
      m.fillStyle = '#fef9c3';
      m.fillRect(wx + 2, wy + 2, 6, 5);
      // Croisillons
      m.fillStyle = '#3b2416';
      m.fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
      m.fillRect(wx, wy + Math.floor(wh / 2), ww, 2);
      // Rebord + fleurs
      m.fillStyle = '#70472b';
      m.fillRect(wx - 2, wy + wh + 1, ww + 4, 3);
      if (b.style === 'cottage' || b.style === 'tavern') {
        m.fillStyle = '#22c55e';
        m.fillRect(wx, wy + wh - 1, ww, 2);
        m.fillStyle = b.style === 'cottage' ? '#fb7185' : '#fde047';
        m.fillRect(wx + 3, wy + wh - 2, 2, 2);
        m.fillRect(wx + 14, wy + wh - 2, 2, 2);
      }
    });

    // Auvent rayé Boutique
    if (b.style === 'shop') {
      const ay = wallY + 7;
      for (let ax = x + 12; ax < x + w - 14; ax += 8) {
        m.fillStyle = ((ax - x) / 8) % 2 === 0 ? '#dc2626' : '#fef3c7';
        m.fillRect(ax, ay, 8, 7);
        m.fillStyle = 'rgba(0,0,0,0.32)';
        m.fillRect(ax, ay + 7, 8, 2);
      }
    }

    // Enseigne chope suspendue pour la Taverne
    if (b.style === 'tavern') {
      m.fillStyle = '#1c1008';
      m.fillRect(x + w - 2, wallY + 12, 12, 2);
      m.fillRect(x + w + 2, wallY + 14, 10, 12);
      m.fillStyle = '#92400e';
      m.fillRect(x + w + 3, wallY + 15, 8, 10);
      m.fillStyle = '#facc15';
      m.fillRect(x + w + 5, wallY + 18, 4, 5);
      m.fillStyle = '#fef9c3';
      m.fillRect(x + w + 5, wallY + 17, 4, 2);
    }

    // 7. Enseigne pixel art lisible
    const sw = Math.min(w - 16, Math.max(66, b.sign.length * 7 + 16));
    const sx = x + Math.floor((w - sw) / 2);
    const sy = y + roofH - 13;
    m.fillStyle = '#070b18';
    m.fillRect(sx - 1, sy - 1, sw + 2, 14);
    m.fillStyle = '#111a38';
    m.fillRect(sx, sy, sw, 12);
    m.fillStyle = b.signColor;
    m.fillRect(sx, sy, sw, 1);
    m.fillRect(sx, sy + 11, sw, 1);
    m.fillStyle = '#ffffff';
    m.font = 'bold 7px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(b.sign, sx + sw / 2, sy + 9);
  }

  function drawBoardStatic(m, bd) {
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(bd.x + 2, bd.y + bd.h - 2, bd.w - 2, 5);
    m.fillStyle = '#1f120b';
    m.fillRect(bd.x + 4, bd.y + 22, 6, 14);
    m.fillRect(bd.x + bd.w - 10, bd.y + 22, 6, 14);
    m.fillStyle = '#734a2d';
    m.fillRect(bd.x + 5, bd.y + 22, 4, 13);
    m.fillRect(bd.x + bd.w - 9, bd.y + 22, 4, 13);
    m.fillStyle = '#0c1021';
    m.fillRect(bd.x - 2, bd.y, bd.w + 4, 7);
    m.fillStyle = '#8a5836';
    m.fillRect(bd.x - 1, bd.y + 1, bd.w + 2, 4);
    m.fillStyle = '#ba8156';
    m.fillRect(bd.x, bd.y + 1, bd.w, 1);
    m.fillStyle = '#5e3b22';
    m.fillRect(bd.x, bd.y + 6, bd.w, 19);
    m.fillStyle = '#161f3d';
    m.fillRect(bd.x + 3, bd.y + 8, bd.w - 6, 15);
    m.fillStyle = '#f8fafc';
    m.fillRect(bd.x + 5, bd.y + 10, 9, 10);
    m.fillStyle = '#94a3b8';
    m.fillRect(bd.x + 6, bd.y + 12, 6, 1);
    m.fillRect(bd.x + 6, bd.y + 15, 7, 1);
    m.fillStyle = bd.color;
    m.fillRect(bd.x + 17, bd.y + 10, 11, 7);
    m.fillRect(bd.x + 31, bd.y + 11, 10, 9);
    m.fillStyle = '#ef4444';
    m.fillRect(bd.x + 9, bd.y + 9, 2, 2);
    m.fillRect(bd.x + 22, bd.y + 9, 2, 2);
    m.fillStyle = '#070b18';
    m.fillRect(bd.x + 2, bd.y - 9, bd.w - 4, 9);
    m.fillStyle = bd.color;
    m.font = 'bold 6px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(bd.label, bd.x + bd.w / 2, bd.y - 2);
  }

  // ==================== PODIUM TOP 3 + GRAND TROPHÉE DORÉ PIXEL ART ====================
  function drawPodiumBaseStatic(m) {
    const px = PODIUM.x;
    const py = PODIUM.y;
    const pw = PODIUM.w; // 240 px -> 3 emplacements très espacés (80 px d'écart!)

    m.fillStyle = 'rgba(4, 7, 18, 0.56)';
    m.fillRect(px - 4, py + 48, pw + 8, 11);

    // Grand socle pierre sculptée
    m.fillStyle = '#11182d';
    m.fillRect(px, py + 38, pw, 18);
    m.fillStyle = '#3f4f75';
    m.fillRect(px + 2, py + 40, pw - 4, 14);
    m.fillStyle = '#6074a3';
    m.fillRect(px + 3, py + 40, pw - 6, 2);

    // Marche #2 (Gauche — Argent, centre x = px + 40)
    m.fillStyle = '#182238';
    m.fillRect(px + 12, py + 20, 56, 22);
    m.fillStyle = '#94a3b8';
    m.fillRect(px + 14, py + 22, 52, 18);
    m.fillStyle = '#e2e8f0';
    m.fillRect(px + 14, py + 22, 52, 3);

    // Marche #1 (Centre — Or, centre x = px + 120)
    m.fillStyle = '#3d1e05';
    m.fillRect(px + 86, py + 10, 68, 32);
    m.fillStyle = '#d97706';
    m.fillRect(px + 88, py + 12, 64, 28);
    m.fillStyle = '#fde047';
    m.fillRect(px + 88, py + 12, 64, 4);

    // Marche #3 (Droite — Bronze, centre x = px + 200)
    m.fillStyle = '#2b1507';
    m.fillRect(px + 172, py + 24, 56, 18);
    m.fillStyle = '#9a4d22';
    m.fillRect(px + 174, py + 26, 52, 14);
    m.fillStyle = '#e69863';
    m.fillRect(px + 174, py + 26, 52, 3);

    // Colonnette arrière centrale portant le Grand Trophée Doré Pixel Art
    const tx = px + 120;
    const ty = py - 20;
    m.fillStyle = '#12182b';
    m.fillRect(tx - 11, ty + 14, 22, 18);
    m.fillStyle = '#4c5c85';
    m.fillRect(tx - 9, ty + 16, 18, 14);
    m.fillStyle = '#8598c4';
    m.fillRect(tx - 9, ty + 16, 18, 2);

    // Grand Trophée Doré Pixel Art (coupe 3 nuances + anses + rubis central)
    m.fillStyle = '#2e1603';
    m.fillRect(tx - 14, ty - 14, 28, 16); // Coupe + anses contour
    m.fillRect(tx - 10, ty - 18, 20, 18); // Coupe haute
    m.fillRect(tx - 5, ty, 10, 8);        // Pied
    m.fillRect(tx - 9, ty + 8, 18, 6);    // Socle trophée

    // Anses dorées
    m.fillStyle = '#d97706';
    m.fillRect(tx - 13, ty - 12, 4, 10);
    m.fillRect(tx + 9, ty - 12, 4, 10);
    m.fillStyle = '#0f172a';
    m.fillRect(tx - 11, ty - 10, 2, 6);
    m.fillRect(tx + 9, ty - 10, 2, 6);

    // Coupe principale (Or sombre / Or / Or lumineux / Reflet blanc)
    m.fillStyle = '#d97706';
    m.fillRect(tx - 9, ty - 17, 18, 16);
    m.fillStyle = '#facc15';
    m.fillRect(tx - 8, ty - 16, 14, 13);
    m.fillStyle = '#fef08a';
    m.fillRect(tx - 7, ty - 16, 5, 11);
    m.fillStyle = '#ffffff';
    m.fillRect(tx - 6, ty - 15, 2, 6);
    // Rubis / Étoile au centre de la coupe
    m.fillStyle = '#ff1b7c';
    m.fillRect(tx - 2, ty - 12, 4, 4);
    m.fillStyle = '#fbcfe8';
    m.fillRect(tx - 1, ty - 11, 2, 2);

    // Pied & base dorée
    m.fillStyle = '#facc15';
    m.fillRect(tx - 3, ty, 6, 8);
    m.fillStyle = '#fef08a';
    m.fillRect(tx - 2, ty, 2, 7);
    m.fillStyle = '#b45309';
    m.fillRect(tx - 8, ty + 9, 16, 4);
    m.fillStyle = '#facc15';
    m.fillRect(tx - 7, ty + 9, 14, 2);

    // Numéros 2 / 1 / 3
    m.font = 'bold 9px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillStyle = '#0b1026';
    m.fillText('2', px + 40, py + 35);
    m.fillText('1', px + 120, py + 29);
    m.fillText('3', px + 200, py + 36);

    // Plaque « TOP 3 MONDIAL »
    m.fillStyle = '#090e21';
    m.fillRect(px + 68, py + 43, 104, 10);
    m.fillStyle = '#facc15';
    m.font = 'bold 6px Silkscreen, monospace';
    m.fillText('TOP 3 MONDIAL', px + pw / 2, py + 50);
  }

  function drawFountainBaseStatic(m) {
    const cx = FOUNTAIN.x;
    const cy = FOUNTAIN.y;
    m.fillStyle = 'rgba(4, 7, 18, 0.5)';
    m.fillRect(cx - 26, cy + 10, 52, 10);
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 26, cy - 10, 52, 24);
    m.fillRect(cx - 22, cy - 14, 44, 32);
    m.fillStyle = '#6c7da3';
    m.fillRect(cx - 24, cy - 9, 48, 21);
    m.fillRect(cx - 20, cy - 13, 40, 29);
    m.fillStyle = '#9aaad0';
    m.fillRect(cx - 20, cy - 13, 40, 3);
    m.fillStyle = '#134e8a';
    m.fillRect(cx - 19, cy - 8, 38, 18);
    m.fillStyle = '#1d6fb8';
    m.fillRect(cx - 16, cy - 6, 32, 14);
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 7, cy - 22, 14, 24);
    m.fillStyle = '#7e90b8';
    m.fillRect(cx - 5, cy - 21, 10, 21);
    m.fillStyle = '#b4c4e8';
    m.fillRect(cx - 4, cy - 21, 4, 18);
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 11, cy - 16, 22, 6);
    m.fillStyle = '#9aaad0';
    m.fillRect(cx - 10, cy - 15, 20, 4);
    m.fillStyle = '#38bdf8';
    m.fillRect(cx - 8, cy - 14, 16, 2);
  }

  function drawAmbientPropBaseStatic(m, ap) {
    if (ap.type === 'campfire') {
      const cx = ap.x + 16;
      const cy = ap.y + 14;
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(cx - 12, cy + 2, 24, 9);
      m.fillStyle = '#252d42';
      m.fillRect(cx - 10, cy - 4, 20, 12);
      const stones = [[-9, -3], [-4, -6], [2, -6], [7, -3], [-9, 3], [-4, 6], [2, 6], [7, 3]];
      stones.forEach(([ox, oy]) => {
        m.fillStyle = '#181f33';
        m.fillRect(cx + ox - 1, cy + oy - 1, 5, 5);
        m.fillStyle = '#6c7c9e';
        m.fillRect(cx + ox, cy + oy, 3, 3);
      });
      m.fillStyle = '#4a2b18';
      m.fillRect(cx - 6, cy, 12, 3);
      m.fillRect(cx - 4, cy - 2, 8, 5);
    } else if (ap.type === 'mailbox') {
      const x = ap.x, y = ap.y;
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(x + 2, y + 18, 12, 3);
      m.fillStyle = '#1f120b';
      m.fillRect(x + 6, y + 10, 4, 10);
      m.fillStyle = '#784c2d';
      m.fillRect(x + 7, y + 10, 2, 9);
      m.fillStyle = '#0c1021';
      m.fillRect(x + 1, y + 1, 14, 11);
      m.fillStyle = '#2563eb';
      m.fillRect(x + 2, y + 2, 12, 9);
      m.fillStyle = '#60a5fa';
      m.fillRect(x + 3, y + 2, 10, 2);
      m.fillStyle = '#0f172a';
      m.fillRect(x + 4, y + 5, 8, 2);
      m.fillStyle = '#ef4444';
      m.fillRect(x + 13, y + 3, 3, 2);
      m.fillRect(x + 13, y + 3, 1, 5);
    } else if (ap.type === 'signpost') {
      const x = ap.x, y = ap.y;
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(x + 4, y + 18, 10, 3);
      m.fillStyle = '#1f120b';
      m.fillRect(x + 7, y + 2, 4, 18);
      m.fillStyle = '#734a2d';
      m.fillRect(x + 8, y + 3, 2, 16);
      m.fillStyle = '#1f120b';
      m.fillRect(x, y + 3, 17, 6);
      m.fillRect(x + 2, y + 10, 15, 5);
      m.fillStyle = '#a8744c';
      m.fillRect(x + 1, y + 4, 14, 4);
      m.fillStyle = '#8f5f3b';
      m.fillRect(x + 3, y + 11, 13, 3);
      m.fillStyle = '#d4a679';
      m.fillRect(x + 2, y + 5, 8, 1);
      m.fillRect(x + 5, y + 12, 7, 1);
    }
  }

  // ==================== ARBRES VARIÉS 16-BIT (CHÊNES, SAPINS, FLEURIS) & LAMPADAIRES ====================
  function drawTree(c, t) {
    const x = t.x;
    const y = t.y;

    // Ombre au sol
    c.fillStyle = 'rgba(4, 8, 18, 0.48)';
    c.fillRect(x + 4, y + 31, 26, 7);
    c.fillRect(x + 7, y + 30, 20, 9);

    // Tronc
    c.fillStyle = '#1c1009';
    c.fillRect(x + 11, y + 21, 12, 14);
    c.fillRect(x + 9, y + 32, 16, 3);
    c.fillStyle = '#5c3822';
    c.fillRect(x + 12, y + 22, 10, 12);
    c.fillStyle = '#825233';
    c.fillRect(x + 13, y + 22, 4, 11);
    c.fillStyle = '#3b2213';
    c.fillRect(x + 19, y + 22, 3, 12);

    if (t.type === 'pine') {
      // Sapin conique à 3 étages pixel art (4 nuances bleu-forêt nocturne)
      const p = t.variant % 2 === 0
        ? ['#071819', '#0f3636', '#19544f', '#27786c', '#43a893']
        : ['#091721', '#123142', '#1d4d61', '#2d7085', '#4c9db3'];
      const tiers = [
        { ty: y - 4, w: 12, h: 9 },
        { ty: y + 4, w: 22, h: 11 },
        { ty: y + 13, w: 30, h: 12 }
      ];
      tiers.forEach((tr) => {
        const lx = x + 17 - Math.floor(tr.w / 2);
        c.fillStyle = p[0];
        c.fillRect(lx - 1, tr.ty + 2, tr.w + 2, tr.h);
        c.fillRect(lx + 2, tr.ty, tr.w - 4, 3);
        c.fillStyle = p[1];
        c.fillRect(lx, tr.ty + 3, tr.w, tr.h - 2);
        c.fillStyle = p[2];
        c.fillRect(lx + 2, tr.ty + 1, tr.w - 4, tr.h - 3);
        c.fillStyle = p[3];
        c.fillRect(lx + 4, tr.ty + 1, Math.max(4, Math.floor(tr.w * 0.5)), 4);
        c.fillStyle = p[4];
        c.fillRect(lx + 5, tr.ty + 1, Math.max(2, Math.floor(tr.w * 0.25)), 2);
      });
      return;
    }

    if (t.type === 'blossom') {
      // Arbre fleuri nocturne (cerisier / fleurs de lune 4 nuances)
      const p = t.variant % 2 === 0
        ? ['#240e24', '#5c234b', '#963b73', '#d96ba6', '#fbcfe8']
        : ['#1e1433', '#493178', '#7552b5', '#a985eb', '#e9d5ff'];
      c.fillStyle = p[0];
      c.fillRect(x + 4, y + 1, 26, 24);
      c.fillRect(x + 1, y + 5, 32, 17);
      c.fillRect(x + 8, y - 1, 18, 27);
      c.fillStyle = p[1];
      c.fillRect(x + 2, y + 6, 30, 15);
      c.fillRect(x + 6, y + 1, 22, 22);
      c.fillStyle = p[2];
      c.fillRect(x + 4, y + 6, 25, 12);
      c.fillRect(x + 7, y + 1, 19, 17);
      c.fillStyle = p[3];
      c.fillRect(x + 7, y + 2, 14, 9);
      c.fillRect(x + 5, y + 7, 10, 6);
      c.fillRect(x + 18, y + 6, 8, 5);
      c.fillStyle = p[4];
      c.fillRect(x + 9, y + 2, 6, 3);
      c.fillRect(x + 6, y + 8, 4, 2);
      c.fillRect(x + 20, y + 7, 3, 2);
      c.fillRect(x + 14, y + 12, 2, 2);
      return;
    }

    // Chêne feuillu rond classique (4 nuances émeraude/forêt)
    const palettes = [
      ['#091b18', '#123b31', '#1c5c49', '#2b8265', '#42ab84'],
      ['#0a1d1c', '#15423a', '#216657', '#328c74', '#4cb595'],
      ['#0d1e17', '#1a422e', '#286342', '#3a8758', '#56b076']
    ];
    const p = palettes[t.variant % palettes.length];
    c.fillStyle = p[0];
    c.fillRect(x + 5, y + 1, 24, 24);
    c.fillRect(x + 2, y + 5, 30, 17);
    c.fillRect(x + 8, y, 18, 26);
    c.fillStyle = p[1];
    c.fillRect(x + 3, y + 6, 28, 15);
    c.fillRect(x + 6, y + 2, 22, 22);
    c.fillStyle = p[2];
    c.fillRect(x + 4, y + 6, 24, 12);
    c.fillRect(x + 7, y + 2, 19, 17);
    c.fillStyle = p[3];
    c.fillRect(x + 7, y + 3, 15, 9);
    c.fillRect(x + 5, y + 7, 10, 6);
    c.fillRect(x + 17, y + 6, 8, 5);
    c.fillStyle = p[4];
    c.fillRect(x + 9, y + 3, 7, 3);
    c.fillRect(x + 6, y + 8, 4, 2);
    c.fillRect(x + 19, y + 7, 3, 2);
  }

  function drawLamp(c, l) {
    const x = l.x, y = l.y;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(x - 4, y + 1, 8, 3);
    c.fillStyle = '#0c1021';
    c.fillRect(x - 3, y - 1, 6, 3);
    c.fillRect(x - 2, y - 18, 4, 18);
    c.fillStyle = '#475569';
    c.fillRect(x - 1, y - 17, 2, 17);
    c.fillStyle = '#0c1021';
    c.fillRect(x - 5, y - 24, 10, 8);
    c.fillRect(x - 3, y - 26, 6, 2);
    c.fillStyle = '#f59e0b';
    c.fillRect(x - 3, y - 22, 6, 5);
    c.fillStyle = '#fef08a';
    c.fillRect(x - 2, y - 21, 4, 3);
    c.fillStyle = '#ffffff';
    c.fillRect(x - 1, y - 21, 2, 1);
  }

  // ==================== SPRITE RPG 16-BIT 4 DIRECTIONS COHÉRENTES × 4 FRAMES + ACCESSOIRES CONTEXTUELS ====================
  function drawPixelCharacter(c, cx, cy, cfg, dir, walkFrame, isWalking, opts = null) {
    const seated = Boolean(opts && opts.seated);
    const act = (opts && opts.activityState) || 'village';
    const drinkPhase = (opts && opts.drinkPhase) || 0;

    const x = Math.round(cx) - 8;
    const y = Math.round(cy) - 20 + (seated ? 2 : 0);
    const skin = AVATAR_SKINS[(cfg.skin || 0) % AVATAR_SKINS.length] || AVATAR_SKINS[0];
    const hair = AVATAR_HAIR_COLORS[(cfg.hairColor || 0) % AVATAR_HAIR_COLORS.length] || AVATAR_HAIR_COLORS[0];
    const out = AVATAR_OUTFIT_COLORS[(cfg.outfitColor || 0) % AVATAR_OUTFIT_COLORS.length] || AVATAR_OUTFIT_COLORS[0];

    const isSide = dir === 'left' || dir === 'right';
    const faceSign = dir === 'left' ? -1 : 1; // -1 gauche, +1 droite
    const step4 = (!seated && isWalking) ? (Math.floor(walkFrame) & 3) : 0;
    const bob = (step4 === 1 || step4 === 3) ? -1 : 0;

    // 1. Ombre au sol
    if (!seated) {
      c.fillStyle = 'rgba(0, 0, 0, 0.45)';
      c.fillRect(x + 3, y + 20, 10, 3);
      c.fillRect(x + 4, y + 19, 8, 4);
    }

    if (isSide) {
      // ==================== PROFIL GAUCHE / PROFIL DROIT (CORPS, BRAS, JAMBES & TÊTE ORIENTÉS ENSEMBLE) ====================
      const stride = step4 === 1 ? 2 : (step4 === 3 ? -2 : 0);
      const backLegX = x + 6 - stride * faceSign;
      const frontLegX = x + 6 + stride * faceSign;
      const capeBackX = dir === 'right' ? x + 1 : x + 9;

      // Cape dans le dos (côté opposé au regard)
      if (cfg.outfit === 2) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(capeBackX, y + 11 + bob, 6, 9);
        c.fillStyle = out.sh;
        c.fillRect(capeBackX + 1, y + 12 + bob, 4, 7);
      }

      // Bras arrière (derrière le torse)
      const backArmX = x + 6 - stride * faceSign;
      c.fillStyle = '#0b0e1d';
      c.fillRect(backArmX, y + 11 + bob, 4, 6);
      c.fillStyle = out.sh;
      c.fillRect(backArmX + 1, y + 12 + bob, 2, 2);
      c.fillStyle = skin.sh;
      c.fillRect(backArmX + 1, y + 14 + bob, 2, 2);

      // Jambes en profil (foulée avant / arrière)
      if (seated) {
        const kneeX = dir === 'right' ? x + 8 : x + 4;
        c.fillStyle = '#0b0e1d';
        c.fillRect(kneeX, y + 16, 4, 4);
        c.fillStyle = '#2d3748';
        c.fillRect(kneeX + 1, y + 17, 2, 2);
      } else {
        c.fillStyle = '#0b0e1d';
        c.fillRect(backLegX, y + 17, 4, 4);
        c.fillStyle = '#1f2937';
        c.fillRect(backLegX + 1, y + 17, 2, 2);
        c.fillStyle = '#472d1b';
        c.fillRect(backLegX + 1, y + 19, 2, 1);

        c.fillStyle = '#0b0e1d';
        c.fillRect(frontLegX, y + 17, 4, 4);
        c.fillStyle = '#334155';
        c.fillRect(frontLegX + 1, y + 17, 2, 2);
        c.fillStyle = '#6e472b';
        c.fillRect(frontLegX + 1, y + 19, 2, 1);
      }

      // Torse de profil (plus étroit et profilé)
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 4, y + 10 + bob, 8, 8);
      c.fillStyle = out.base;
      c.fillRect(x + 5, y + 11 + bob, 6, 6);
      c.fillStyle = out.hi;
      c.fillRect(dir === 'right' ? x + 8 : x + 5, y + 11 + bob, 3, 4);
      c.fillStyle = out.sh;
      c.fillRect(dir === 'right' ? x + 5 : x + 8, y + 14 + bob, 3, 3);
      if (cfg.outfit === 0) {
        c.fillStyle = '#4a2e1b';
        c.fillRect(x + 5, y + 15 + bob, 6, 1);
        c.fillStyle = '#facc15';
        c.fillRect(dir === 'right' ? x + 9 : x + 5, y + 15 + bob, 2, 1);
      } else if (cfg.outfit === 3) {
        c.fillStyle = '#cbd5e1';
        c.fillRect(x + 5, y + 11 + bob, 6, 3);
      }

      // Bras avant (devant le torse, orienté dans la direction du mouvement)
      const frontArmX = x + 6 + stride * faceSign;
      c.fillStyle = '#0b0e1d';
      c.fillRect(frontArmX, y + 11 + bob, 4, 6);
      c.fillStyle = out.hi;
      c.fillRect(frontArmX + 1, y + 12 + bob, 2, 2);
      c.fillStyle = skin.base;
      c.fillRect(frontArmX + 1, y + 14 + bob, 2, 2);

      // Tête de profil
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 3, y + 2 + bob, 10, 9);
      c.fillRect(x + 4, y + 1 + bob, 8, 11);
      c.fillStyle = skin.base;
      c.fillRect(x + 4, y + 2 + bob, 8, 8);
      c.fillStyle = skin.hi;
      c.fillRect(dir === 'right' ? x + 7 : x + 4, y + 3 + bob, 5, 3);
      c.fillStyle = skin.sh;
      c.fillRect(x + 4, y + 9 + bob, 8, 1);

      // Œil unique de profil + éclat + joue
      const eyeX = dir === 'right' ? x + 9 : x + 5;
      c.fillStyle = '#0f172a';
      c.fillRect(eyeX, y + 6 + bob, 2, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(dir === 'right' ? eyeX + 1 : eyeX, y + 6 + bob, 1, 1);

      // Cheveux de profil (couvrent l'arrière du crâne dans le sens cohérent)
      if (cfg.hairStyle !== 5) {
        const backHairX = dir === 'right' ? x + 3 : x + 8;
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 3, y + 1 + bob, 10, 4);
        c.fillStyle = hair.base;
        c.fillRect(x + 4, y + 1 + bob, 8, 4);
        c.fillRect(backHairX, y + 3 + bob, 5, 6);
        c.fillStyle = hair.hi;
        c.fillRect(x + 5, y + 1 + bob, 5, 2);
        c.fillStyle = hair.sh;
        c.fillRect(backHairX, y + 7 + bob, 4, 2);

        if (cfg.hairStyle === 1) {
          c.fillStyle = hair.base;
          c.fillRect(x + 5, y - 1 + bob, 2, 2);
          c.fillRect(x + 8, y - 2 + bob, 2, 3);
        } else if (cfg.hairStyle === 2) {
          c.fillStyle = hair.base;
          c.fillRect(dir === 'right' ? x + 3 : x + 10, y + 5 + bob, 3, 6);
        } else if (cfg.hairStyle === 3) {
          const tailX = dir === 'right' ? x + 1 : x + 12;
          c.fillStyle = '#0b0e1d';
          c.fillRect(tailX, y + 3 + bob, 3, 6);
          c.fillStyle = hair.base;
          c.fillRect(tailX + 1, y + 4 + bob, 2, 4);
        } else if (cfg.hairStyle === 4) {
          c.fillStyle = hair.base;
          c.fillRect(x + 2, y + 1 + bob, 12, 4);
        }
      }

      // Accessoires de profil (visière pointée dans la bonne direction !)
      if (cfg.accessory === 1) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 3, y - 1 + bob, 10, 4);
        c.fillStyle = '#ef4444';
        c.fillRect(x + 4, y + bob, 8, 3);
        c.fillStyle = '#f8fafc';
        c.fillRect(dir === 'right' ? x + 9 : x + 1, y + 2 + bob, 6, 1);
      } else if (cfg.accessory === 2) {
        c.fillStyle = '#0f172a';
        c.fillRect(eyeX - 1, y + 5 + bob, 4, 3);
        c.fillStyle = '#38bdf8';
        c.fillRect(eyeX, y + 6 + bob, 3, 2);
      } else if (cfg.accessory === 3) {
        c.fillStyle = '#713f12';
        c.fillRect(x + 4, y - 3 + bob, 8, 4);
        c.fillStyle = '#facc15';
        c.fillRect(x + 5, y - 2 + bob, 6, 3);
        c.fillRect(x + 5, y - 4 + bob, 2, 2);
        c.fillRect(x + 9, y - 4 + bob, 2, 2);
      } else if (cfg.accessory === 4) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 6, y + 4 + bob, 4, 5);
        c.fillStyle = '#ec4899';
        c.fillRect(x + 7, y + 5 + bob, 2, 3);
        c.fillRect(x + 6, y + bob, 4, 1);
      } else if (cfg.accessory === 5) {
        c.fillStyle = '#22c55e';
        c.fillRect(x + 4, y + 3 + bob, 8, 2);
      }
    } else {
      // ==================== FACE ('down') OU DOS ('up') ====================
      const isBack = dir === 'up';
      const leftFootY = step4 === 1 ? -1 : (step4 === 3 ? 1 : 0);
      const rightFootY = step4 === 3 ? -1 : (step4 === 1 ? 1 : 0);
      const armSwingL = step4 === 1 ? 1 : (step4 === 3 ? -1 : 0);
      const armSwingR = -armSwingL;

      // Cape derrière le corps si vue de face
      if (cfg.outfit === 2 && !isBack) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 1, y + 11 + bob, 14, 9);
        c.fillStyle = out.sh;
        c.fillRect(x + 2, y + 12 + bob, 12, 7);
      }

      // Jambes & Bottes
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

      // Torse
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 3, y + 10 + bob, 10, 8);
      c.fillStyle = out.base;
      c.fillRect(x + 4, y + 11 + bob, 8, 6);
      c.fillStyle = out.hi;
      c.fillRect(x + 4, y + 11 + bob, 8, 2);
      c.fillStyle = out.sh;
      c.fillRect(x + 4, y + 15 + bob, 8, 2);

      // Détails torse face uniquement (le dos reste uni ou porte la cape)
      if (!isBack) {
        if (cfg.outfit === 0) {
          c.fillStyle = '#4a2e1b';
          c.fillRect(x + 4, y + 15 + bob, 8, 1);
          c.fillStyle = '#facc15';
          c.fillRect(x + 7, y + 15 + bob, 2, 1);
        } else if (cfg.outfit === 1 || cfg.outfit === 5) {
          c.fillStyle = '#f8fafc';
          c.fillRect(x + 7, y + 11 + bob, 2, 6);
        } else if (cfg.outfit === 3) {
          c.fillStyle = '#e2e8f0';
          c.fillRect(x + 4, y + 11 + bob, 8, 2);
          c.fillStyle = '#94a3b8';
          c.fillRect(x + 5, y + 13 + bob, 6, 3);
          c.fillStyle = '#facc15';
          c.fillRect(x + 7, y + 12 + bob, 2, 2);
        } else if (cfg.outfit === 4) {
          c.fillStyle = '#f8fafc';
          c.fillRect(x + 6, y + 12 + bob, 1, 2);
          c.fillRect(x + 9, y + 12 + bob, 1, 2);
        }
      }

      // Bras animés
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 1, y + 11 + bob + armSwingL, 3, 6);
      c.fillRect(x + 12, y + 11 + bob + armSwingR, 3, 6);
      c.fillStyle = out.base;
      c.fillRect(x + 2, y + 11 + bob + armSwingL, 2, 3);
      c.fillRect(x + 12, y + 11 + bob + armSwingR, 2, 3);
      c.fillStyle = skin.base;
      c.fillRect(x + 2, y + 14 + bob + armSwingL, 2, 2);
      c.fillRect(x + 12, y + 14 + bob + armSwingR, 2, 2);

      // Cape par-dessus le dos si vue de dos ('up')
      if (cfg.outfit === 2 && isBack) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 2, y + 10 + bob, 12, 10);
        c.fillStyle = out.base;
        c.fillRect(x + 3, y + 11 + bob, 10, 8);
        c.fillStyle = out.hi;
        c.fillRect(x + 4, y + 11 + bob, 8, 2);
      }

      // Tête
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 2, y + 2 + bob, 12, 9);
      c.fillRect(x + 3, y + 1 + bob, 10, 11);
      c.fillStyle = skin.base;
      c.fillRect(x + 3, y + 2 + bob, 10, 8);
      c.fillStyle = skin.hi;
      c.fillRect(x + 4, y + 3 + bob, 8, 3);
      c.fillStyle = skin.sh;
      c.fillRect(x + 3, y + 9 + bob, 10, 1);

      // Visage (Face uniquement)
      if (!isBack) {
        c.fillStyle = '#0f172a';
        c.fillRect(x + 5, y + 6 + bob, 2, 2);
        c.fillRect(x + 9, y + 6 + bob, 2, 2);
        c.fillStyle = '#ffffff';
        c.fillRect(x + 5, y + 6 + bob, 1, 1);
        c.fillRect(x + 9, y + 6 + bob, 1, 1);
        c.fillStyle = 'rgba(244, 63, 94, 0.28)';
        c.fillRect(x + 4, y + 8 + bob, 1, 1);
        c.fillRect(x + 11, y + 8 + bob, 1, 1);
      }

      // Cheveux
      if (cfg.hairStyle !== 5) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 2, y + 1 + bob, 12, 4);
        c.fillStyle = hair.base;
        c.fillRect(x + 3, y + 1 + bob, 10, 4);
        c.fillStyle = hair.hi;
        c.fillRect(x + 4, y + 1 + bob, 6, 2);
        c.fillStyle = hair.sh;
        c.fillRect(x + 3, y + 4 + bob, 10, 1);

        if (isBack) {
          c.fillStyle = hair.base;
          c.fillRect(x + 3, y + 3 + bob, 10, 6);
          c.fillStyle = hair.sh;
          c.fillRect(x + 3, y + 8 + bob, 10, 2);
        }
        if (cfg.hairStyle === 1) {
          c.fillStyle = hair.base;
          c.fillRect(x + 4, y - 1 + bob, 2, 2);
          c.fillRect(x + 7, y - 2 + bob, 2, 3);
          c.fillRect(x + 10, y - 1 + bob, 2, 2);
        } else if (cfg.hairStyle === 2) {
          c.fillStyle = hair.base;
          c.fillRect(x + 2, y + 4 + bob, 2, 6);
          c.fillRect(x + 12, y + 4 + bob, 2, 6);
        } else if (cfg.hairStyle === 3) {
          c.fillStyle = '#0b0e1d';
          c.fillRect(x + 12, y + 2 + bob, 4, 6);
          c.fillStyle = hair.base;
          c.fillRect(x + 13, y + 3 + bob, 2, 4);
        } else if (cfg.hairStyle === 4) {
          c.fillStyle = '#0b0e1d';
          c.fillRect(x + 1, y + 1 + bob, 14, 5);
          c.fillStyle = hair.base;
          c.fillRect(x + 2, y + 1 + bob, 12, 4);
          c.fillStyle = hair.hi;
          c.fillRect(x + 3, y + 2 + bob, 4, 1);
          c.fillRect(x + 9, y + 2 + bob, 3, 1);
        }
      }

      // Accessoires Face / Dos
      if (cfg.accessory === 1) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 2, y - 1 + bob, 12, 4);
        c.fillStyle = '#ef4444';
        c.fillRect(x + 3, y + bob, 10, 3);
        c.fillStyle = '#fca5a5';
        c.fillRect(x + 4, y + bob, 5, 1);
        if (!isBack) {
          c.fillStyle = '#f8fafc';
          c.fillRect(x + 3, y + 2 + bob, 10, 1);
        }
      } else if (cfg.accessory === 2 && !isBack) {
        c.fillStyle = '#0f172a';
        c.fillRect(x + 4, y + 5 + bob, 8, 3);
        c.fillStyle = '#38bdf8';
        c.fillRect(x + 4, y + 6 + bob, 3, 2);
        c.fillRect(x + 9, y + 6 + bob, 3, 2);
        c.fillStyle = '#bae6fd';
        c.fillRect(x + 4, y + 6 + bob, 1, 1);
        c.fillRect(x + 9, y + 6 + bob, 1, 1);
      } else if (cfg.accessory === 3) {
        c.fillStyle = '#713f12';
        c.fillRect(x + 3, y - 3 + bob, 10, 4);
        c.fillStyle = '#facc15';
        c.fillRect(x + 4, y - 2 + bob, 8, 3);
        c.fillRect(x + 4, y - 4 + bob, 2, 2);
        c.fillRect(x + 7, y - 4 + bob, 2, 2);
        c.fillRect(x + 10, y - 4 + bob, 2, 2);
        c.fillStyle = '#ff1b7c';
        c.fillRect(x + 7, y - 1 + bob, 2, 1);
      } else if (cfg.accessory === 4) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 1, y + 4 + bob, 3, 5);
        c.fillRect(x + 12, y + 4 + bob, 3, 5);
        c.fillStyle = '#ec4899';
        c.fillRect(x + 2, y + 5 + bob, 2, 3);
        c.fillRect(x + 12, y + 5 + bob, 2, 3);
        c.fillRect(x + 3, y + bob, 10, 1);
      } else if (cfg.accessory === 5) {
        c.fillStyle = '#22c55e';
        c.fillRect(x + 3, y + 3 + bob, 10, 2);
        c.fillStyle = '#86efac';
        c.fillRect(x + 4, y + 3 + bob, 5, 1);
      }
    }

    // ==================== OBJETS CONTEXTUELS PIXEL ART (TÉLÉPHONE, CONSOLE, CARTE, CHOPE) ====================
    if (act === 'chatting') {
      // Téléphone pixel art lumineux dans la main + lueur bleutée + 3 points de saisie
      const px = dir === 'left' ? x + 2 : (dir === 'right' ? x + 10 : x + 6);
      const py = y + 11 + bob;
      c.fillStyle = 'rgba(56, 189, 248, 0.25)';
      c.fillRect(px - 3, py - 3, 10, 11);
      c.fillStyle = '#0b0f20';
      c.fillRect(px, py, 5, 7);
      c.fillStyle = '#38bdf8';
      c.fillRect(px + 1, py + 1, 3, 5);
      c.fillStyle = '#e0f2fe';
      c.fillRect(px + 1, py + 1, 2, 2);
      // Petite pastille de saisie animée au-dessus de l'épaule
      const dotStep = Math.floor(animTime * 4) % 3;
      c.fillStyle = '#0b1026';
      c.fillRect(x + 11, y - 3, 11, 6);
      c.fillStyle = '#38bdf8';
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i === dotStep ? '#fef08a' : '#38bdf8';
        c.fillRect(x + 13 + i * 3, y - 1, 2, 2);
      }
    } else if (act === 'playing') {
      // Console portable pixel art lumineuse (écran animé + croix + boutons)
      const gx = x + 3;
      const gy = y + 12;
      c.fillStyle = 'rgba(110, 231, 27, 0.2)';
      c.fillRect(gx - 2, gy - 3, 14, 10);
      c.fillStyle = '#090d1c';
      c.fillRect(gx, gy, 10, 6);
      c.fillStyle = '#475569';
      c.fillRect(gx + 1, gy + 1, 8, 4);
      // Écran pixel animé
      const scrCols = ['#38bdf8', '#4ade80', '#facc15', '#ff2b85'];
      c.fillStyle = scrCols[Math.floor(animTime * 5) % scrCols.length];
      c.fillRect(gx + 3, gy + 1, 4, 3);
      c.fillStyle = '#f8fafc';
      c.fillRect(gx + 4, gy + 2, 1, 1);
      // Croix / bouton
      c.fillStyle = '#0f172a';
      c.fillRect(gx + 1, gy + 2, 1, 2);
      c.fillStyle = '#ff1b7c';
      c.fillRect(gx + 8, gy + 2, 1, 1);
    } else if (act === 'browsing') {
      // Carte / Parchemin pixel art déployé devant le joueur
      const mx = x + 2;
      const my = y + 11 + bob;
      c.fillStyle = '#3b2416';
      c.fillRect(mx, my, 12, 7);
      c.fillStyle = '#fef3c7';
      c.fillRect(mx + 1, my + 1, 10, 5);
      c.fillStyle = '#d97706';
      c.fillRect(mx + 2, my + 2, 4, 1);
      c.fillRect(mx + 7, my + 3, 3, 1);
      c.fillStyle = '#38bdf8';
      c.fillRect(mx + 3, my + 4, 3, 1);
    } else if (act === 'drinking') {
      // Chope en bois moussante (levée périodiquement pour boire)
      const lift = Math.sin(animTime * 1.4 + drinkPhase) > 0.72 ? -3 : 0;
      const cxMug = x + 11;
      const cyMug = y + 12 + lift;
      c.fillStyle = '#1c1008';
      c.fillRect(cxMug, cyMug, 5, 6);
      c.fillStyle = '#b45309';
      c.fillRect(cxMug + 1, cyMug + 2, 3, 3);
      c.fillStyle = '#fef9c3';
      c.fillRect(cxMug + 1, cyMug + 1, 3, 2);
    }
  }

  // Badge pixel art + étiquette pseudo
  function drawNameAndBadges(c, cx, yBase, username, isSelf, isNpc, accentColor) {
    const label = String(username || 'INVITÉ').slice(0, 15);
    c.font = 'bold 6px Silkscreen, monospace';
    c.textAlign = 'center';

    const isAdmin = !isNpc && window.ArcadaAuth && window.ArcadaAuth.isAdmin(label);
    const spBadge = !isNpc && window.ArcadaAuth && window.ArcadaAuth.getSpecialBadgeInfo
      ? window.ArcadaAuth.getSpecialBadgeInfo(label)
      : null;

    const tw = Math.ceil(c.measureText(label).width);
    const extraW = (isAdmin ? 9 : 0) + (spBadge ? 9 : 0);
    const boxW = tw + extraW + 8;
    const bx = Math.round(cx - boxW / 2);

    c.fillStyle = isNpc ? 'rgba(13, 38, 35, 0.88)' : 'rgba(7, 11, 26, 0.88)';
    c.fillRect(bx, yBase - 8, boxW, 10);
    c.fillStyle = accentColor || (isSelf ? '#4ade80' : (isNpc ? '#5eead4' : '#38bdf8'));
    c.fillRect(bx, yBase + 2, boxW, 1);

    let cursorX = bx + 4;
    if (isAdmin) {
      const cols = ['#facc15', '#ff1b7c', '#38bdf8', '#4ade80'];
      const col = cols[Math.floor(animTime * 4) % cols.length];
      c.fillStyle = col;
      c.fillRect(cursorX + 2, yBase - 7, 2, 6);
      c.fillRect(cursorX, yBase - 5, 6, 2);
      cursorX += 9;
    }
    if (spBadge) {
      c.fillStyle = spBadge.id === 'collaborator' ? '#38bdf8' : '#f97316';
      c.fillRect(cursorX, yBase - 6, 6, 5);
      c.fillStyle = '#0b1026';
      c.fillRect(cursorX + 2, yBase - 5, 2, 3);
      cursorX += 9;
    }

    c.textAlign = 'left';
    c.fillStyle = isSelf ? '#bef264' : (isNpc ? '#a7f3d0' : '#f8fafc');
    c.fillText(label, cursorX, yBase - 1);
  }

  function drawSpeechBubble(c, cx, cy, text) {
    if (!text) return;
    c.font = 'bold 6px Silkscreen, monospace';
    const maxW = 132;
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
    lines.forEach((l) => { w = Math.max(w, Math.ceil(c.measureText(l).width) + 10); });
    const h = lines.length * 9 + 7;
    const bx = Math.max(6, Math.min(WORLD_W - w - 6, Math.round(cx - w / 2)));
    const by = Math.max(6, Math.round(cy) - 38 - h);

    c.fillStyle = '#070b18';
    c.fillRect(bx - 1, by - 1, w + 2, h + 2);
    c.fillStyle = '#fefce8';
    c.fillRect(bx, by, w, h);
    const tipX = Math.max(bx + 4, Math.min(bx + w - 6, Math.round(cx)));
    c.fillStyle = '#070b18';
    c.fillRect(tipX - 2, by + h, 5, 3);
    c.fillStyle = '#fefce8';
    c.fillRect(tipX - 1, by + h, 3, 2);

    c.fillStyle = '#0f172a';
    c.textAlign = 'center';
    lines.forEach((l, idx) => {
      c.fillText(l, Math.round(bx + w / 2), by + 9 + idx * 9);
    });
  }

  // ==================== PODIUM TOP 3 MONDIAL (VRAIS AVATARS + ZÉRO CHEVAUCHEMENT) ====================
  async function hydrateAvatarConfigs(userIds) {
    if (!window.ArcadaAuth || typeof window.ArcadaAuth.getProfilesAvatarConfigs !== 'function') return;
    const missing = userIds.filter((uid) => uid && !profileAvatarRequested.has(String(uid)));
    if (!missing.length) return;
    missing.forEach((uid) => profileAvatarRequested.add(String(uid)));
    try {
      const map = await window.ArcadaAuth.getProfilesAvatarConfigs(missing);
      Object.keys(map).forEach((uid) => {
        profileAvatarCache.set(uid, map[uid]);
      });
      // Met à jour les entités déjà chargées
      siteActivityPlayers.forEach((sp) => {
        if (sp.userId && map[sp.userId] && map[sp.userId].avatar_config) {
          sp.cfg = normalizeAvatarCfg(map[sp.userId].avatar_config, sp.username);
        }
      });
    } catch (_) {}
  }

  async function loadTop3Leaderboard() {
    if (!window.ArcadaAuth || !window.ArcadaAuth.getGlobalLeaderboard) return;
    try {
      const rows = await window.ArcadaAuth.getGlobalLeaderboard(3);
      if (Array.isArray(rows) && rows.length > 0) {
        top3Players = rows.slice(0, 3);
        const ids = top3Players.map((p) => p.user_id).filter(Boolean);
        hydrateAvatarConfigs(ids);
      }
    } catch (_) {}
  }

  function drawPodiumChampions(c) {
    // 80 px d'écart horizontal + étages verticaux décalés (zéro chevauchement de pseudos/badges!)
    const slots = [
      { idx: 1, x: PODIUM.x + 40,  y: PODIUM.y + 20, labelY: PODIUM.y - 6,  crown: 0, accent: '#cbd5e1' }, // #2 Gauche
      { idx: 2, x: PODIUM.x + 200, y: PODIUM.y + 24, labelY: PODIUM.y - 2,  crown: 0, accent: '#e69863' }, // #3 Droite
      { idx: 0, x: PODIUM.x + 120, y: PODIUM.y + 10, labelY: PODIUM.y - 42, crown: 3, accent: '#facc15' }  // #1 Centre (au-dessus du trophée!)
    ];

    slots.forEach((slot) => {
      const p = top3Players[slot.idx];
      if (!p) return;
      const cached = p.user_id ? profileAvatarCache.get(String(p.user_id)) : null;
      const cfg = cached && cached.avatar_config
        ? Object.assign({}, normalizeAvatarCfg(cached.avatar_config), slot.idx === 0 ? { accessory: 3 } : {})
        : {
          skin: hashColorIdx(p.username + 's', AVATAR_SKINS.length),
          hairStyle: hashColorIdx(p.username + 'h', AVATAR_HAIR_STYLES.length),
          hairColor: hashColorIdx(p.username + 'hc', AVATAR_HAIR_COLORS.length),
          outfit: slot.idx === 0 ? 2 : 3,
          outfitColor: slot.idx === 0 ? 4 : (slot.idx === 1 ? 0 : 1),
          accessory: slot.crown
        };
      drawPixelCharacter(c, slot.x, slot.y, cfg, 'down', 0, false);
      drawNameAndBadges(c, slot.x, slot.labelY, p.username, false, false, slot.accent);
    });

    // Scintillement subtil sur le Grand Trophée Doré
    const tx = PODIUM.x + 120;
    const ty = PODIUM.y - 34;
    if (Math.sin(animTime * 4.5) > 0.35) {
      c.fillStyle = '#ffffff';
      c.fillRect(tx - 11, ty, 3, 1);
      c.fillRect(tx - 10, ty - 1, 1, 3);
    }
    if (Math.cos(animTime * 3.8) > 0.45) {
      c.fillStyle = '#fef08a';
      c.fillRect(tx + 9, ty + 4, 3, 1);
      c.fillRect(tx + 10, ty + 3, 1, 3);
    }
  }

  // ==================== CONTRÔLES MANETTE PHYSIQUE & JOYSTICK TACTILE ====================
  function pollGamepadAxis() {
    let gx = 0;
    let gy = 0;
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
      e.preventDefault();
      e.stopPropagation();
      unlockAudioGesture();
      touchJoy.active = true;
      touchJoy.pointerId = e.pointerId;
      try { touchJoyEl.setPointerCapture(e.pointerId); } catch (_) {}
      updateKnob(e.clientX, e.clientY);
    });

    touchJoyEl.addEventListener('pointermove', (e) => {
      if (!touchJoy.active || e.pointerId !== touchJoy.pointerId) return;
      e.preventDefault();
      updateKnob(e.clientX, e.clientY);
    });

    function endJoy(e) {
      if (!touchJoy.active || e.pointerId !== touchJoy.pointerId) return;
      touchJoy.active = false;
      touchJoy.pointerId = null;
      touchJoy.dx = 0;
      touchJoy.dy = 0;
      touchKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      try { touchJoyEl.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    touchJoyEl.addEventListener('pointerup', endJoy);
    touchJoyEl.addEventListener('pointercancel', endJoy);
  }

  // ==================== MISE À JOUR LOGIQUE (DELTA-TIME FIXE 60 FPS) ====================
  function stepFixed(dt) {
    animTime += dt;

    // 1. Déplacement libre du joueur local (Clavier ZQSD/Flèches + Manette + Joystick Tactile + Clic sol A*)
    const modalOpen = modalBackdropEl && !modalBackdropEl.classList.contains('hidden');
    const chatFocused = chatInputEl && document.activeElement === chatInputEl;

    let ix = 0;
    let iy = 0;
    if (!modalOpen && !chatFocused) {
      if (keysHeld.has('ArrowLeft') || keysHeld.has('KeyA') || keysHeld.has('KeyQ')) ix -= 1;
      if (keysHeld.has('ArrowRight') || keysHeld.has('KeyD')) ix += 1;
      if (keysHeld.has('ArrowUp') || keysHeld.has('KeyW') || keysHeld.has('KeyZ')) iy -= 1;
      if (keysHeld.has('ArrowDown') || keysHeld.has('KeyS')) iy += 1;

      if (touchJoy.active && (touchJoy.dx !== 0 || touchJoy.dy !== 0)) {
        ix = touchJoy.dx;
        iy = touchJoy.dy;
      } else if (ix === 0 && iy === 0) {
        const gp = pollGamepadAxis();
        if (gp.gx !== 0 || gp.gy !== 0) {
          ix = gp.gx;
          iy = gp.gy;
        }
      }
    }

    if (ix !== 0 || iy !== 0) {
      // Saisie directe -> annule le chemin clic sol
      walkPath.length = 0;
      clickMarker = null;
      const len = Math.hypot(ix, iy);
      const nx = len > 1 ? ix / len : ix;
      const ny = len > 1 ? iy / len : iy;
      const prevX = me.x;
      const prevY = me.y;
      trySlideMove(me, nx * PLAYER_SPEED * dt, ny * PLAYER_SPEED * dt);
      me.vx = (me.x - prevX) / dt;
      me.vy = (me.y - prevY) / dt;
      const moved = Math.hypot(me.x - prevX, me.y - prevY) > 0.05;
      me.isWalking = moved;
      if (moved) me.walkFrame += dt * 8.5;
      else me.walkFrame = 0;

      if (Math.abs(nx) > Math.abs(ny)) me.dir = nx < 0 ? 'left' : 'right';
      else me.dir = ny < 0 ? 'up' : 'down';
    } else if (walkPath.length > 0 && !modalOpen && !chatFocused) {
      const target = walkPath[0];
      const dx = target.x - me.x;
      const dy = target.y - me.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 3) {
        walkPath.shift();
        if (walkPath.length === 0) {
          me.isWalking = false;
          me.walkFrame = 0;
          me.vx = 0;
          me.vy = 0;
        }
      } else {
        const step = Math.min(PLAYER_SPEED * dt, dist);
        const prevX = me.x;
        const prevY = me.y;
        const ok = trySlideMove(me, (dx / dist) * step, (dy / dist) * step);
        if (!ok) {
          walkPath.length = 0;
          me.isWalking = false;
          me.walkFrame = 0;
        } else {
          me.vx = (me.x - prevX) / dt;
          me.vy = (me.y - prevY) / dt;
          me.isWalking = true;
          me.walkFrame += dt * 8.5;
          if (Math.abs(dx) > Math.abs(dy)) me.dir = dx < 0 ? 'left' : 'right';
          else me.dir = dy < 0 ? 'up' : 'down';
        }
      }
    } else {
      me.vx = 0;
      me.vy = 0;
      me.isWalking = false;
      me.walkFrame = 0;
    }

    if (clickMarker) {
      clickMarker.life -= dt;
      if (clickMarker.life <= 0) clickMarker = null;
    }

    if (me.bubbleTimer > 0) {
      me.bubbleTimer = Math.max(0, me.bubbleTimer - dt);
      if (me.bubbleTimer === 0) me.bubbleText = '';
    }

    // 2. Caméra fluide centrée sur le joueur (lerp exponentiel 60 FPS)
    const targetCamX = Math.max(0, Math.min(WORLD_W - cam.viewW, me.x - cam.viewW / 2));
    const targetCamY = Math.max(0, Math.min(WORLD_H - cam.viewH, me.y - cam.viewH / 2));
    const camAlpha = 1 - Math.exp(-8.5 * dt);
    cam.x += (targetCamX - cam.x) * camAlpha;
    cam.y += (targetCamY - cam.y) * camAlpha;

    // 3. Broadcast temps réel fluide (~15 Hz en mouvement ou changement d'état)
    const now = performance.now();
    const posChanged = Math.hypot(me.x - lastSentX, me.y - lastSentY) > 1.2;
    const stateChanged = me.dir !== lastSentDir || me.isWalking !== lastSentWalk || me.activityState !== lastSentAct;
    if (villageChannel && ((posChanged && now - lastBroadcastPosAt >= 65) || (stateChanged && now - lastBroadcastPosAt >= 50) || now - lastBroadcastPosAt >= 2800)) {
      lastBroadcastPosAt = now;
      lastSentX = me.x;
      lastSentY = me.y;
      lastSentDir = me.dir;
      lastSentWalk = me.isWalking;
      lastSentAct = me.activityState;
      broadcastMyPosition();
    }

    // 4. Interpolation 60 FPS ultra-fluide des joueurs distants (zéro téléportation, zéro saccade)
    const lerpAlpha = 1 - Math.exp(-12.5 * dt);
    remotePlayers.forEach((rp) => {
      const ddx = rp.tx - rp.x;
      const ddy = rp.ty - rp.y;
      const dist = Math.hypot(ddx, ddy);
      if (dist > 180) {
        // Téléportation initiale uniquement
        rp.x = rp.tx;
        rp.y = rp.ty;
        rp.isWalking = false;
      } else if (dist > 0.6) {
        const nextX = rp.x + ddx * lerpAlpha;
        const nextY = rp.y + ddy * lerpAlpha;
        if (canStandAt(nextX, nextY, 4)) {
          rp.x = nextX;
          rp.y = nextY;
        } else {
          trySlideMove(rp, nextX - rp.x, nextY - rp.y);
        }
        rp.isWalking = true;
        rp.walkFrame += dt * 8.5;
        if (Math.abs(ddx) > Math.abs(ddy)) rp.dir = ddx < 0 ? 'left' : 'right';
        else rp.dir = ddy < 0 ? 'up' : 'down';
      } else {
        rp.x = rp.tx;
        rp.y = rp.ty;
        rp.isWalking = Boolean(rp.remoteWalking && (now - (rp.lastSyncAt || 0) < 220));
        if (rp.isWalking) rp.walkFrame += dt * 8.5;
        else rp.walkFrame = 0;
      }
      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer = Math.max(0, rp.bubbleTimer - dt);
        if (rp.bubbleTimer === 0) rp.bubbleText = '';
      }
    });

    // 5. Bulles des PNJ
    NPCS.forEach((npc) => {
      if (npc.bubbleTimer > 0) {
        npc.bubbleTimer = Math.max(0, npc.bubbleTimer - dt);
        if (npc.bubbleTimer === 0) npc.bubbleText = '';
      }
    });

    // 6. Lampadaires (scintillement au clic)
    LAMPS.forEach((l) => {
      if (l.boost > 0) l.boost = Math.max(0, l.boost - dt * 1.6);
    });

    // 7. Météo Pluie Aléatoire (alterne entre nuit étoilée sèche et averses nocturnes)
    if (!rainSettingEnabled) {
      weather.isRaining = false;
      weather.intensity = Math.max(0, weather.intensity - dt * 0.5);
    } else {
      weather.timer -= dt;
      if (weather.timer <= 0) {
        weather.isRaining = !weather.isRaining;
        weather.timer = weather.isRaining
          ? (22 + Math.random() * 24)  // Durée averse : 22-46 s
          : (28 + Math.random() * 34); // Durée ciel étoilé : 28-62 s
        syncWeatherBadge();
      }
      const targetIntensity = weather.isRaining ? 1 : 0;
      weather.intensity += (targetIntensity - weather.intensity) * Math.min(1, dt * 0.42);
    }
    syncRainAudioVolume();

    // 8. Particules : Pluie & flaques, Reflets rivière, Lucioles, Fumée cheminées, Étincelles
    if (weather.intensity > 0.04) {
      const activeDrops = Math.floor(rainDrops.length * weather.intensity);
      for (let i = 0; i < activeDrops; i++) {
        const r = rainDrops[i];
        r.x -= r.speed * 0.16 * dt;
        r.y += r.speed * dt;
        if (r.y > WORLD_H) {
          r.y = -8;
          r.x = Math.random() * (WORLD_W + 60);
        }
        if (r.x < 0) r.x += WORLD_W;
      }
      // Petites flaques / éclaboussures de gouttes visibles dans la zone caméra
      if (Math.random() < dt * 28 * weather.intensity && rainSplashes.length < 36) {
        rainSplashes.push({
          x: cam.x + Math.random() * cam.viewW,
          y: cam.y + Math.random() * cam.viewH,
          life: 0.35,
          maxLife: 0.35
        });
      }
    }
    for (let i = rainSplashes.length - 1; i >= 0; i--) {
      rainSplashes[i].life -= dt;
      if (rainSplashes[i].life <= 0) rainSplashes.splice(i, 1);
    }

    for (let i = 0; i < riverSparkles.length; i++) {
      const rs = riverSparkles[i];
      rs.y += rs.speed * dt;
      if (rs.y > WORLD_H) rs.y -= WORLD_H;
    }

    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      f.phase += dt * 2.2;
      f.x += (f.vx + Math.cos(f.phase) * 5) * dt;
      f.y += (f.vy + Math.sin(f.phase) * 5) * dt;
      if (f.x < 24 || f.x > WORLD_W - 24) f.vx *= -1;
      if (f.y < 24 || f.y > WORLD_H - 24) f.vy *= -1;
    }

    if (Math.random() < dt * 6.5) {
      const chimBlds = BUILDINGS.filter((b) => b.chimney);
      const b = chimBlds[Math.floor(Math.random() * chimBlds.length)];
      if (b) {
        smokePuffs.push({
          x: b.x + b.chimney.ox + 6 + (Math.random() - 0.5) * 3,
          y: b.y + b.chimney.oy - 2,
          life: 2.2,
          maxLife: 2.2
        });
      }
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const s = smokePuffs[i];
      s.y -= 11 * dt;
      s.x += 4.5 * dt;
      s.life -= dt;
      if (s.life <= 0) smokePuffs.splice(i, 1);
    }

    for (let i = sparkleBursts.length - 1; i >= 0; i--) {
      const sp = sparkleBursts[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 32 * dt;
      sp.life -= dt;
      if (sp.life <= 0) sparkleBursts.splice(i, 1);
    }
  }

  // ==================== SURBRILLANCE DORÉE AU SURVOL ====================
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
    c.fillRect(x, y, L, 2);
    c.fillRect(x, y, 2, L);
    c.fillRect(x + w - L, y, L, 2);
    c.fillRect(x + w - 2, y, 2, L);
    c.fillRect(x, y + h - 2, L, 2);
    c.fillRect(x, y + h - L, 2, L);
    c.fillRect(x + w - L, y + h - 2, L, 2);
    c.fillRect(x + w - 2, y + h - L, 2, L);
  }

  function drawBuntingGarland(c, x1, y1, x2, y2, sagAmt) {
    const colors = ['#ff2b85', '#facc15', '#38bdf8', '#4ade80'];
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const gx = Math.round(x1 + (x2 - x1) * t);
      const gy = Math.round(y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sagAmt);
      c.fillStyle = '#1e293b';
      c.fillRect(gx, gy, 2, 1);
      if (i > 0 && i < steps) {
        const col = colors[(i + Math.floor(animTime * 2)) % colors.length];
        c.fillStyle = col;
        c.fillRect(gx - 1, gy + 1, 3, 3);
        c.fillRect(gx, gy + 4, 1, 1);
      }
    }
  }

  // ==================== RENDU 60 FPS (CAMÉRA FLUIDE + OFFSCREEN 2400x1500) ====================
  function updateCanvasLayout() {
    if (!canvas) return;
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

  function renderFrame() {
    if (!ctx || !canvas || !staticOffscreen) return;
    updateCanvasLayout();

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#060a16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. Blit unique de la portion visible du décor statique pré-rendu 2400x1500 (60 FPS constants !)
    const sx = cam.x * PIXEL_SCALE;
    const sy = cam.y * PIXEL_SCALE;
    const sw = cam.viewW * PIXEL_SCALE;
    const sh = cam.viewH * PIXEL_SCALE;
    ctx.drawImage(staticOffscreen, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    // 2. Couche dynamique en coordonnées monde (caméra)
    ctx.save();
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);

    // A. Reflets animés de la rivière organique + étoiles reflétées (hors ponts)
    for (let i = 0; i < riverSparkles.length; i++) {
      const rs = riverSparkles[i];
      if (rs.y < cam.y - 12 || rs.y > cam.y + cam.viewH + 12) continue;
      const rcx = riverCenterX(rs.y);
      const rhw = riverHalfW(rs.y) - 8;
      const rx = Math.round(rcx + rs.ox * (rhw * 0.55));
      if (isOnBridge(rx, rs.y)) continue;
      const pulse = Math.sin(animTime * 3.2 + rs.phase);
      ctx.fillStyle = pulse > 0.3 ? '#bae6fd' : '#38bdf8';
      ctx.fillRect(rx, Math.round(rs.y), rs.len, 1);
    }

    // B. Marqueur de destination clic sol
    if (clickMarker) {
      const p = Math.sin(animTime * 12) > 0 ? 1 : 0;
      const mx = Math.round(clickMarker.x);
      const my = Math.round(clickMarker.y);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.fillRect(mx - 5 - p, my - 2, 10 + p * 2, 1);
      ctx.fillRect(mx - 5 - p, my + 2, 10 + p * 2, 1);
      ctx.fillRect(mx - 5 - p, my - 2, 1, 5);
      ctx.fillRect(mx + 4 + p, my - 2, 1, 5);
    }

    // C. Jets d'eau animés de la Fontaine Centrale
    const fx = FOUNTAIN.x;
    const fy = FOUNTAIN.y;
    const fTick = Math.floor(animTime * 8);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(fx - 1, fy - 26 - (fTick % 2), 2, 5);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(fx - 4 - (fTick % 2), fy - 24, 2, 2);
    ctx.fillRect(fx + 2 + (fTick % 2), fy - 24, 2, 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(fx - 9, fy - 13 + (fTick % 3), 2, 5);
    ctx.fillRect(fx + 7, fy - 13 + ((fTick + 1) % 3), 2, 5);
    const rip = fTick % 6;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.fillRect(fx - 10 - rip, fy - 2, 2, 1);
    ctx.fillRect(fx + 8 + rip, fy + 1, 2, 1);

    // D. Flammes animées du Feu de camp du Campement
    const camp = AMBIENT_PROPS[0];
    const cfx = camp.x + 16;
    const cfy = camp.y + 13;
    const fl = Math.floor(animTime * 9) % 3;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
    ctx.fillRect(cfx - 24, cfy - 20, 48, 42);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(cfx - 5, cfy - 6 - fl, 10, 7 + fl);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cfx - 3, cfy - 4 - (fl % 2), 6, 5 + (fl % 2));
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(cfx - 1, cfy - 2, 2, 2);

    // E. Guirlandes festives (Place centrale + Terrasse de la Taverne)
    drawBuntingGarland(ctx, 266, 132, 434, 182, 14);
    drawBuntingGarland(ctx, 926, 378, 1126, 378, 9);
    drawBuntingGarland(ctx, 926, 446, 1126, 446, 8);

    // F. Surbrillance dorée douce sous les entités
    if (hoveredTarget && hoveredTarget.layer !== 'top') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // G. Y-Sorting de toutes les entités visibles (arbres, lampadaires, podium, PNJ, joueurs)
    const drawList = [];
    const visMinX = cam.x - 60;
    const visMaxX = cam.x + cam.viewW + 60;
    const visMinY = cam.y - 60;
    const visMaxY = cam.y + cam.viewH + 60;

    TREES.forEach((t) => {
      if (t.x + 40 < visMinX || t.x > visMaxX || t.y + 44 < visMinY || t.y > visMaxY) return;
      drawList.push({ y: t.y + 34, fn: () => drawTree(ctx, t) });
    });

    LAMPS.forEach((l) => {
      if (l.x + 20 < visMinX || l.x - 20 > visMaxX || l.y + 10 < visMinY || l.y - 30 > visMaxY) return;
      drawList.push({ y: l.y + 2, fn: () => drawLamp(ctx, l) });
    });

    // Champions sur le Podium Top 3 Mondial
    drawList.push({ y: PODIUM.y + 34, fn: () => drawPodiumChampions(ctx) });

    // PNJ vivants (Taverne + Banc)
    NPCS.forEach((npc) => {
      drawList.push({
        y: npc.y,
        fn: () => {
          drawPixelCharacter(ctx, npc.x, npc.y, npc.cfg, npc.dir, 0, false, {
            seated: npc.seated,
            activityState: npc.activityState,
            drinkPhase: npc.drinkPhase
          });
          drawNameAndBadges(ctx, npc.x, npc.y - 23, npc.name, false, true);
        }
      });
    });

    // Joueurs présents sur d'autres pages du site (En jeu = console portable assis | Autre page = carte/parchemin)
    siteActivityPlayers.forEach((sp) => {
      drawList.push({
        y: sp.y,
        fn: () => {
          drawPixelCharacter(ctx, sp.x, sp.y, sp.cfg, sp.dir, 0, false, {
            seated: sp.seated,
            activityState: sp.activityState
          });
          drawNameAndBadges(ctx, sp.x, sp.y - 23, sp.username, false, false, sp.activityState === 'playing' ? '#4ade80' : '#c084fc');
        }
      });
    });

    // Joueurs distants connectés dans le village (interpolés 60 FPS)
    remotePlayers.forEach((rp) => {
      drawList.push({
        y: rp.y,
        fn: () => {
          drawPixelCharacter(ctx, rp.x, rp.y, rp.cfg || DEFAULT_AVATAR_CFG, rp.dir, rp.walkFrame, rp.isWalking, {
            seated: false,
            activityState: rp.activityState || 'village'
          });
          drawNameAndBadges(ctx, rp.x, rp.y - 23, rp.username, false, false);
        }
      });
    });

    // Joueur local
    drawList.push({
      y: me.y,
      fn: () => {
        drawPixelCharacter(ctx, me.x, me.y, me.cfg, me.dir, me.walkFrame, me.isWalking, {
          seated: me.seated,
          activityState: me.activityState
        });
        drawNameAndBadges(ctx, me.x, me.y - 23, me.username, true, false);
      }
    });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    if (hoveredTarget && hoveredTarget.layer === 'top') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // H. Fumée cheminées
    smokePuffs.forEach((s) => {
      const alpha = Math.max(0, (s.life / s.maxLife) * 0.56);
      const sz = s.life < 1.0 ? 5 : 3;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
    });

    // I. Halos ambrés des lampadaires + Terrasse de la Taverne
    LAMPS.forEach((l) => {
      if (l.x + 36 < visMinX || l.x - 36 > visMaxX || l.y + 36 < visMinY || l.y - 44 > visMaxY) return;
      const boost = l.boost || 0;
      const pulse = 0.095 + Math.sin(animTime * 2.8 + l.x) * 0.018 + boost * 0.1;
      ctx.fillStyle = `rgba(251, 191, 36, ${pulse.toFixed(3)})`;
      ctx.fillRect(l.x - 24, l.y - 36, 48, 44);
      ctx.fillStyle = `rgba(254, 240, 138, ${(pulse + 0.045).toFixed(3)})`;
      ctx.fillRect(l.x - 11, l.y - 27, 22, 22);
    });

    // J. Lucioles nocturnes (plus visibles par ciel étoilé) & Étincelles
    const ffVisibility = 1 - weather.intensity * 0.65;
    if (ffVisibility > 0.15) {
      fireflies.forEach((f) => {
        if (Math.sin(f.phase * 2) <= -0.15) return;
        ctx.fillStyle = f.color;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
      });
    }
    sparkleBursts.forEach((sp) => {
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    });

    // K. Bulles de tchat / dialogue PNJ (toujours au-dessus)
    NPCS.forEach((npc) => {
      if (npc.bubbleText) drawSpeechBubble(ctx, npc.x, npc.y, npc.bubbleText);
    });
    remotePlayers.forEach((rp) => {
      if (rp.bubbleText) drawSpeechBubble(ctx, rp.x, rp.y, rp.bubbleText);
    });
    if (me.bubbleText) drawSpeechBubble(ctx, me.x, me.y, me.bubbleText);

    // L. Météo Pluie nocturne aléatoire (gouttes + flaques animées)
    if (weather.intensity > 0.04) {
      const inten = weather.intensity;
      ctx.fillStyle = `rgba(8, 16, 42, ${(0.14 * inten).toFixed(3)})`;
      ctx.fillRect(cam.x, cam.y, cam.viewW, cam.viewH);

      // Éclaboussures / petites flaques pixel art
      ctx.fillStyle = `rgba(186, 230, 253, ${(0.5 * inten).toFixed(3)})`;
      for (let i = 0; i < rainSplashes.length; i++) {
        const sp = rainSplashes[i];
        const prog = 1 - sp.life / sp.maxLife;
        const rad = prog > 0.5 ? 3 : 1;
        const sxp = Math.round(sp.x);
        const syp = Math.round(sp.y);
        ctx.fillRect(sxp - rad, syp, rad * 2 + 1, 1);
      }

      // Gouttes diagonales pixel art
      ctx.fillStyle = `rgba(147, 197, 253, ${(0.55 * inten).toFixed(3)})`;
      const activeDrops = Math.floor(rainDrops.length * inten);
      for (let i = 0; i < activeDrops; i++) {
        const r = rainDrops[i];
        if (r.x < cam.x - 10 || r.x > cam.x + cam.viewW + 10 || r.y < cam.y - 12 || r.y > cam.y + cam.viewH + 12) continue;
        const rx = Math.round(r.x);
        const ry = Math.round(r.y);
        ctx.fillRect(rx, ry, 1, r.len);
        ctx.fillRect(rx - 1, ry + r.len, 1, 2);
      }
    }

    ctx.restore();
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
    renderFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  // ==================== HIT-TESTING, SURVOL & CLICS ====================
  function clientToWorld(clientX, clientY) {
    if (!canvas) return { wx: -100, wy: -100 };
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cx = (clientX - rect.left) * dpr;
    const cy = (clientY - rect.top) * dpr;
    return {
      wx: cam.x + cx / cam.scale,
      wy: cam.y + cy / cam.scale
    };
  }

  function hitTestWorld(wx, wy) {
    if (wx < 0 || wx > WORLD_W || wy < 0 || wy > WORLD_H) return null;

    // 1. Joueurs distants dans le village
    let foundRp = null;
    remotePlayers.forEach((rp) => {
      if (Math.abs(wx - rp.x) <= 13 && wy >= rp.y - 24 && wy <= rp.y + 4) {
        foundRp = rp;
      }
    });
    if (foundRp) {
      const sub = foundRp.activityState === 'chatting'
        ? 'En train d\'écrire dans le tchat • Cliquer pour profil/ami'
        : 'En promenade dans le village • Cliquer pour profil/ami';
      return {
        type: 'player',
        layer: 'top',
        data: foundRp,
        title: foundRp.username,
        subtitle: sub,
        bounds: { x: foundRp.x - 10, y: foundRp.y - 22, w: 20, h: 25 }
      };
    }

    // 2. Joueurs sur d'autres pages / en jeu
    let foundSp = null;
    siteActivityPlayers.forEach((sp) => {
      if (Math.abs(wx - sp.x) <= 13 && wy >= sp.y - 24 && wy <= sp.y + 4) {
        foundSp = sp;
      }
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

    // 3. PNJ (Taverne + Banc)
    for (let i = 0; i < NPCS.length; i++) {
      const npc = NPCS[i];
      if (Math.abs(wx - npc.x) <= 13 && wy >= npc.y - 24 && wy <= npc.y + 4) {
        return {
          type: 'npc',
          layer: 'top',
          data: npc,
          title: npc.name,
          subtitle: `${npc.role} • Cliquer pour discuter`,
          bounds: { x: npc.x - 10, y: npc.y - 22, w: 20, h: 25 }
        };
      }
    }

    // 4. Joueur local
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

    // 5. Podium Top 3
    if (wx >= PODIUM.x && wx <= PODIUM.x + PODIUM.w && wy >= PODIUM.y - 38 && wy <= PODIUM.y + PODIUM.h) {
      return {
        type: 'podium',
        layer: 'base',
        data: PODIUM,
        title: PODIUM.name,
        subtitle: PODIUM.subtitle,
        bounds: { x: PODIUM.x, y: PODIUM.y - 10, w: PODIUM.w, h: PODIUM.h + 10 }
      };
    }

    // 6. Fontaine
    if (Math.abs(wx - FOUNTAIN.x) <= FOUNTAIN.rx && Math.abs(wy - FOUNTAIN.y) <= FOUNTAIN.ry + 6) {
      return {
        type: 'fountain',
        layer: 'base',
        data: FOUNTAIN,
        title: FOUNTAIN.name,
        subtitle: FOUNTAIN.subtitle,
        bounds: { x: FOUNTAIN.x - 26, y: FOUNTAIN.y - 24, w: 52, h: 40 }
      };
    }

    // 7. Grande Statue
    if (wx >= STATUE.x - 2 && wx <= STATUE.x + STATUE.w + 2 && wy >= STATUE.y - 8 && wy <= STATUE.y + STATUE.h + 2) {
      return {
        type: 'statue',
        layer: 'base',
        data: STATUE,
        title: STATUE.name,
        subtitle: STATUE.subtitle,
        bounds: { x: STATUE.x, y: STATUE.y - 2, w: STATUE.w, h: STATUE.h + 2 }
      };
    }

    // 8. Bâtiments (6 grands lieux)
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (wx >= b.x - 4 && wx <= b.x + b.w + 4 && wy >= b.y - 8 && wy <= b.y + b.h + 2) {
        return {
          type: 'building',
          layer: 'base',
          data: b,
          title: b.name,
          subtitle: b.subtitle,
          bounds: { x: b.x - 4, y: b.y, w: b.w + 8, h: b.h }
        };
      }
    }

    // 9. Tableaux
    for (let i = 0; i < BOARDS.length; i++) {
      const bd = BOARDS[i];
      if (wx >= bd.x - 4 && wx <= bd.x + bd.w + 4 && wy >= bd.y - 10 && wy <= bd.y + bd.h + 2) {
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

    // 10. Éléments d'ambiance
    for (let i = 0; i < AMBIENT_PROPS.length; i++) {
      const ap = AMBIENT_PROPS[i];
      if (wx >= ap.x - 4 && wx <= ap.x + ap.w + 4 && wy >= ap.y - 4 && wy <= ap.y + ap.h + 4) {
        return {
          type: 'ambient',
          layer: 'base',
          data: ap,
          title: ap.name,
          subtitle: ap.subtitle,
          bounds: { x: ap.x - 2, y: ap.y - 2, w: ap.w + 4, h: ap.h + 4 }
        };
      }
    }

    // 11. Lampadaires
    for (let i = 0; i < LAMPS.length; i++) {
      const l = LAMPS[i];
      if (Math.abs(wx - l.x) <= 10 && wy >= l.y - 26 && wy <= l.y + 4) {
        return {
          type: 'lamp',
          layer: 'top',
          data: l,
          title: 'LAMPADAIRE AMBRÉ',
          subtitle: 'Cliquer pour faire scintiller la lanterne',
          bounds: { x: l.x - 7, y: l.y - 26, w: 14, h: 28 }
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

    const tw = tooltipEl.offsetWidth || 180;
    const th = tooltipEl.offsetHeight || 44;
    let tx = relX + 18;
    let ty = relY - th - 12;
    if (tx + tw > wrapRect.width - 10) tx = relX - tw - 16;
    if (tx < 10) tx = 10;
    if (ty < 56) ty = relY + 22;
    if (ty + th > wrapRect.height - 10) ty = wrapRect.height - th - 10;

    tooltipEl.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
  }

  function handlePointerMove(ev) {
    mouseClientX = ev.clientX;
    mouseClientY = ev.clientY;
    const { wx, wy } = clientToWorld(ev.clientX, ev.clientY);
    const prevId = hoveredTarget ? (hoveredTarget.type + ':' + (hoveredTarget.data.id || hoveredTarget.title)) : '';
    hoveredTarget = hitTestWorld(wx, wy);
    const nextId = hoveredTarget ? (hoveredTarget.type + ':' + (hoveredTarget.data.id || hoveredTarget.title)) : '';

    if (canvas) {
      canvas.classList.toggle('is-hover-interactive', Boolean(hoveredTarget));
    }
    if (nextId && nextId !== prevId && window.ArcadaAudio) {
      window.ArcadaAudio.playSfx('ui_hover');
    }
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

    // Si on clique sur le sol libre -> déplacement A* fluide vers le point cliqué !
    if (!hit) {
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

    if (hit.type === 'npc') {
      const npc = hit.data;
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      const line = npc.lines[npc.lineIdx % npc.lines.length];
      npc.lineIdx++;
      npc.bubbleText = line;
      npc.bubbleTimer = 5.5;
      showToast(npc.name, line);
      return;
    }

    if (hit.type === 'self') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      window.location.href = 'profile.html';
      return;
    }

    if (hit.type === 'podium') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      markQuestDone('check_podium');
      openPodiumModal();
      return;
    }

    if (hit.type === 'fountain') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('fountain');
      markQuestDone('fountain_wish');
      const msg = FOUNTAIN.messages[FOUNTAIN.msgIdx % FOUNTAIN.messages.length];
      FOUNTAIN.msgIdx++;
      spawnSparkles(FOUNTAIN.x, FOUNTAIN.y - 14, '#38bdf8', 14);
      showToast('FONTAINE', msg);
      return;
    }

    if (hit.type === 'statue') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      const msg = STATUE.messages[STATUE.msgIdx % STATUE.messages.length];
      STATUE.msgIdx++;
      spawnSparkles(STATUE.cx, STATUE.y + 10, '#facc15', 12);
      showToast('STATUE', msg);
      return;
    }

    if (hit.type === 'ambient') {
      const ap = hit.data;
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx(ap.sfx || 'ui_click');
      const msg = ap.messages[ap.msgIdx % ap.messages.length];
      ap.msgIdx++;
      const col = ap.type === 'campfire' ? '#fb923c' : (ap.type === 'mailbox' ? '#60a5fa' : '#facc15');
      spawnSparkles(ap.x + ap.w / 2, ap.y + 4, col, 12);
      showToast(ap.name, msg);
      return;
    }

    if (hit.type === 'lamp') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('toggle_on');
      hit.data.boost = 1.0;
      spawnSparkles(hit.data.x, hit.data.y - 20, '#fde047', 8);
      showToast('LAMPADAIRE', "La lanterne ambrée diffuse une douce lumière dans la nuit d'Arcada.");
      return;
    }

    if (hit.type === 'building' || hit.type === 'board') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      const obj = hit.data;
      if (obj.action === 'href' && obj.href) {
        window.location.href = obj.href;
      } else if (obj.action === 'open_arcade') {
        openArcadeHallModal();
      } else if (obj.action === 'open_cabin') {
        openCabinModal();
      } else if (obj.action === 'open_quests') {
        openQuestsModal();
      } else if (obj.action === 'toast_tavern') {
        spawnSparkles(obj.x + obj.w / 2, obj.y + obj.h - 10, '#fbbf24', 12);
        showToast("TAVERNE « LE PIXEL D'OR »", 'Installe-toi en terrasse avec Barnabé, Lyra et Gaston !');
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
      p.textContent = "Lance directement un jeu populaire ou ouvre le catalogue complet d'Arcada.";

      const actionsRow = document.createElement('div');
      actionsRow.style.display = 'flex';
      actionsRow.style.gap = '8px';
      actionsRow.style.flexWrap = 'wrap';

      const catLink = document.createElement('a');
      catLink.href = 'index.html';
      catLink.className = 'village-btn village-btn-primary';
      catLink.textContent = 'OUVRIR TOUT LE CATALOGUE';

      const duoLink = document.createElement('a');
      duoLink.href = 'games/duo.html';
      duoLink.className = 'village-btn village-btn-pink';
      duoLink.textContent = 'MODE DUO 2 JOUEURS';

      const lbLink = document.createElement('a');
      lbLink.href = 'leaderboard.html';
      lbLink.className = 'village-btn village-btn-gold';
      lbLink.textContent = 'CLASSEMENTS';

      actionsRow.append(catLink, duoLink, lbLink);
      body.append(p, actionsRow);

      const allGames = Array.isArray(window.ARCADA_GAMES) ? window.ARCADA_GAMES : [];
      if (allGames.length > 0) {
        const featuredIds = ['rc-racing', 'crossy-chicken', 'dino-runner', 'pacman', 'tetris', 'dungeon-rpg'];
        const picks = featuredIds.map((id) => allGames.find((g) => g.id === id)).filter(Boolean);
        const grid = document.createElement('div');
        grid.className = 'arcade-quick-grid';
        (picks.length ? picks : allGames.slice(0, 6)).forEach((g) => {
          const a = document.createElement('a');
          a.href = g.url;
          a.className = 'arcade-quick-card';
          const title = document.createElement('span');
          title.textContent = g.name;
          const tag = document.createElement('span');
          tag.className = 'arcade-quick-tag';
          tag.textContent = g.genreLabel || 'ARCADE';
          a.append(title, tag);
          grid.appendChild(a);
        });
        body.appendChild(grid);
      }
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
        me.cfg = normalizeAvatarCfg(draft);
        markQuestDone('custom_avatar');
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
        left.appendChild(window.ArcadaAuth.createAvatarEl({
          username: rp.username,
          avatar_url: rp.avatarUrl || null
        }, 40));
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
          if (!Array.isArray(rows)) {
            rankLine.textContent = 'RANG MONDIAL : NON CLASSÉ';
            return;
          }
          const idx = rows.findIndex((r) => String(r.user_id) === String(rp.userId));
          if (idx >= 0) {
            const pts = Number(rows[idx].global_score || 0).toLocaleString('fr-FR');
            rankLine.textContent = `RANG MONDIAL : #${idx + 1} — ${pts} PTS`;
          } else {
            rankLine.textContent = 'RANG MONDIAL : NON CLASSÉ';
          }
        }).catch(() => {
          rankLine.textContent = 'RANG MONDIAL : INDISPONIBLE';
        });
      }

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';
      actions.style.flexWrap = 'wrap';

      if (rp.userId && window.ArcadaFriends) {
        actions.appendChild(window.ArcadaFriends.createFriendActionButton({
          id: rp.userId,
          username: rp.username
        }));
      }

      if (rp.userId) {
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

  // ==================== TCHAT DU VILLAGE TEMPS RÉEL (ANTI-SPAM 2 S + ANTI-XSS) ====================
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

    me.bubbleText = clean;
    me.bubbleTimer = 6.0;
    appendVillageChatLine(me.username, clean, false);
    markQuestDone('say_hello');

    if (villageChannel) {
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

  // ==================== SUPABASE REALTIME : PRÉSENCE, BROADCAST & ACTIVITÉS SITE ====================
  function updateOnlineCounter() {
    if (!onlineCountEl) return;
    const total = remotePlayers.size + siteActivityPlayers.size + 1;
    onlineCountEl.textContent = `${total} EN LIGNE`;
  }

  function syncIdentityFromAuth() {
    const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : { user: null, profile: null };
    if (st.user && st.profile) {
      me.userId = String(st.user.id);
      me.id = 'u_' + me.userId;
      me.username = String(st.profile.username || 'JOUEUR');
      me.avatarUrl = st.profile.avatar_url || null;
      if (st.profile.avatar_config && typeof st.profile.avatar_config === 'object' && Object.keys(st.profile.avatar_config).length > 0) {
        me.cfg = normalizeAvatarCfg(st.profile.avatar_config);
      } else {
        me.cfg = loadLocalAvatarCfg();
      }
    } else {
      me.userId = null;
      me.username = 'INVITÉ';
      me.avatarUrl = null;
      me.cfg = loadLocalAvatarCfg();
    }
  }

  function syncPresenceTrack() {
    if (!villageChannel) return;
    try {
      villageChannel.track({
        key: me.id,
        userId: me.userId,
        username: me.username,
        avatarUrl: me.avatarUrl,
        x: Math.round(me.x),
        y: Math.round(me.y),
        dir: me.dir,
        activityState: me.activityState,
        cfg: me.cfg
      });
    } catch (_) {}
    updateOnlineCounter();
  }

  function broadcastMyPosition() {
    if (!villageChannel) return;
    try {
      villageChannel.send({
        type: 'broadcast',
        event: 'village_pos',
        payload: {
          key: me.id,
          userId: me.userId,
          username: me.username,
          avatarUrl: me.avatarUrl,
          x: Math.round(me.x * 10) / 10,
          y: Math.round(me.y * 10) / 10,
          dir: me.dir,
          isWalking: me.isWalking,
          activityState: me.activityState,
          cfg: me.cfg
        }
      });
    } catch (_) {}
  }

  function createRemotePlayer(key, info) {
    const validPos = typeof info.x === 'number' && typeof info.y === 'number' &&
      info.x >= 24 && info.x <= WORLD_W - 24 && info.y >= 24 && info.y <= WORLD_H - 24 &&
      canStandAt(info.x, info.y, 4);
    const sx = validPos ? info.x : 550;
    const sy = validPos ? info.y : 396;
    const uname = sanitizeText(info.username || 'JOUEUR', 24);
    const cached = info.userId ? profileAvatarCache.get(String(info.userId)) : null;
    const cfg = info.cfg
      ? normalizeAvatarCfg(info.cfg, uname)
      : (cached && cached.avatar_config ? normalizeAvatarCfg(cached.avatar_config, uname) : normalizeAvatarCfg(null, uname));

    if (info.userId && !info.cfg) hydrateAvatarConfigs([info.userId]);

    return {
      id: key,
      userId: info.userId || null,
      username: uname,
      avatarUrl: info.avatarUrl || null,
      x: sx,
      y: sy,
      tx: sx,
      ty: sy,
      dir: info.dir || 'down',
      walkFrame: 0,
      isWalking: false,
      remoteWalking: Boolean(info.isWalking),
      activityState: info.activityState || 'village',
      cfg,
      bubbleText: '',
      bubbleTimer: 0,
      lastSyncAt: performance.now()
    };
  }

  // Synchronise les joueurs présents sur d'autres pages du site (Jeux -> Console portable assis | Pages -> Carte/Parchemin)
  function syncSiteActivityAvatars() {
    if (!window.ArcadaAuth || typeof window.ArcadaAuth.getOnlineUsersSnapshot !== 'function') return;
    const snap = window.ArcadaAuth.getOnlineUsersSnapshot();
    const keepKeys = new Set();
    const idsToHydrate = [];

    let playIdx = 0;
    let browseIdx = 0;

    snap.forEach((u) => {
      if (!u || !u.key || u.key === me.id) return;
      if (remotePlayers.has(u.key)) return; // Déjà présent physiquement dans le village
      if (u.pageKind === 'village') return;

      const isPlaying = u.pageKind === 'playing';
      const spotPool = isPlaying ? PLAYING_SPOTS : BROWSING_SPOTS;
      const baseIdx = hashInt(u.key) % spotPool.length;
      const spot = spotPool[(baseIdx + (isPlaying ? playIdx++ : browseIdx++)) % spotPool.length];
      if (!spot) return;

      keepKeys.add(u.key);
      const cached = u.userId ? profileAvatarCache.get(String(u.userId)) : null;
      const cfg = u.avatarConfig
        ? normalizeAvatarCfg(u.avatarConfig, u.username)
        : (cached && cached.avatar_config ? normalizeAvatarCfg(cached.avatar_config, u.username) : normalizeAvatarCfg(null, u.username));

      if (u.userId && !u.avatarConfig && !cached) idsToHydrate.push(u.userId);

      siteActivityPlayers.set(u.key, {
        id: u.key,
        userId: u.userId || null,
        username: sanitizeText(u.username || 'JOUEUR', 24),
        avatarUrl: u.avatarUrl || null,
        x: spot.x,
        y: spot.y,
        dir: spot.dir || 'down',
        seated: Boolean(isPlaying),
        activityState: isPlaying ? 'playing' : 'browsing',
        activityLabel: u.activity || (isPlaying ? 'En partie' : 'Explore Arcada'),
        cfg
      });
    });

    Array.from(siteActivityPlayers.keys()).forEach((k) => {
      if (!keepKeys.has(k)) siteActivityPlayers.delete(k);
    });

    if (idsToHydrate.length) hydrateAvatarConfigs(idsToHydrate);
    updateOnlineCounter();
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
          if (info.avatarUrl) existing.avatarUrl = info.avatarUrl;
          if (info.cfg) existing.cfg = normalizeAvatarCfg(info.cfg, existing.username);
          if (typeof info.x === 'number' && typeof info.y === 'number' && canStandAt(info.x, info.y, 4)) {
            existing.tx = info.x;
            existing.ty = info.y;
          }
          if (info.dir) existing.dir = info.dir;
          if (info.activityState) existing.activityState = info.activityState;
          existing.lastSyncAt = performance.now();
        } else {
          remotePlayers.set(k, createRemotePlayer(k, info));
        }
      });
      Array.from(remotePlayers.keys()).forEach((k) => {
        if (!activeKeys.has(k)) remotePlayers.delete(k);
      });
      syncSiteActivityAvatars();
      updateOnlineCounter();
    });

    ch.on('broadcast', { event: 'village_pos' }, (msg) => {
      const p = msg && msg.payload;
      if (!p || !p.key || p.key === me.id) return;
      const existing = remotePlayers.get(p.key);
      if (existing) {
        if (typeof p.x === 'number' && typeof p.y === 'number') {
          const cx = Math.max(24, Math.min(WORLD_W - 24, p.x));
          const cy = Math.max(24, Math.min(WORLD_H - 24, p.y));
          if (canStandAt(cx, cy, 4)) {
            existing.tx = cx;
            existing.ty = cy;
          }
        }
        if (p.dir) existing.dir = p.dir;
        if (typeof p.isWalking === 'boolean') existing.remoteWalking = p.isWalking;
        if (p.activityState) existing.activityState = p.activityState;
        if (p.cfg) existing.cfg = normalizeAvatarCfg(p.cfg, existing.username);
        if (p.username) existing.username = sanitizeText(p.username, 24);
        if (p.avatarUrl) existing.avatarUrl = p.avatarUrl;
        existing.lastSyncAt = performance.now();
      } else {
        remotePlayers.set(p.key, createRemotePlayer(p.key, p));
        syncSiteActivityAvatars();
        updateOnlineCounter();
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

    markQuestDone('visit_village');
    buildCollisionGrid();
    initParticles();
    buildStaticMap();
    syncWeatherBadge();
    bindTouchJoystick();
    updateTouchJoystickVisibility();

    // Boutons HUD (Amis & Atelier Avatar uniquement)
    const friendsBtn = document.getElementById('villageFriendsBtn');
    if (friendsBtn) {
      friendsBtn.addEventListener('click', () => {
        if (window.ArcadaFriends) window.ArcadaFriends.openFriendsModal();
      });
    }

    const cabinBtn = document.getElementById('villageCabinBtn');
    if (cabinBtn) cabinBtn.addEventListener('click', openCabinModal);

    const modalClose = document.getElementById('villageModalClose');
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalBackdropEl) {
      modalBackdropEl.addEventListener('click', (e) => {
        if (e.target === modalBackdropEl) closeModal();
      });
    }

    // Tchat du village + état contextuel téléphone lumineux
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
        syncPresenceTrack();
        broadcastMyPosition();
      });
      chatInputEl.addEventListener('blur', () => {
        me.activityState = 'village';
        syncPresenceTrack();
        broadcastMyPosition();
      });
    }
    if (chatToggleBtn && chatBoxEl) {
      chatToggleBtn.addEventListener('click', () => {
        const col = chatBoxEl.classList.toggle('is-collapsed');
        chatToggleBtn.textContent = col ? '+' : '-';
      });
    }
    appendVillageChatLine('ARCADA', 'Bienvenue au grand Village Nocturne ! Utilise ZQSD / Flèches ou clique sur le sol pour explorer.', true);

    // Contrôles clavier (ZQSD / WASD / Flèches + T pour tchat + Escape)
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
        if (chatBoxEl) chatBoxEl.classList.remove('is-collapsed');
        chatInputEl.focus();
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ'].includes(e.code)) {
        e.preventDefault();
        unlockAudioGesture();
        keysHeld.add(e.code);
      }
    });

    window.addEventListener('keyup', (e) => {
      keysHeld.delete(e.code);
    });

    window.addEventListener('blur', () => {
      keysHeld.clear();
    });

    window.addEventListener('resize', updateTouchJoystickVisibility);

    // Interactions souris / tactile sur la carte
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleCanvasClick);

    // Paramètres (pluie aléatoire, ambiance nocturne, manette tactile)
    if (window.ArcadaSettings) {
      const s = window.ArcadaSettings.get();
      rainSettingEnabled = s.villageRain !== false;
      syncWeatherBadge();
      window.ArcadaSettings.onChange((next) => {
        rainSettingEnabled = next.villageRain !== false;
        syncWeatherBadge();
        syncRainAudioVolume();
        updateTouchJoystickVisibility();
      });
    }

    // Ambiance sonore nocturne (gérée par l'engrenage Paramètres)
    if (window.ArcadaAudio && typeof window.ArcadaAudio.startVillageAmbience === 'function') {
      window.ArcadaAudio.startVillageAmbience();
    }

    // Pastille demandes d'amis
    if (window.ArcadaFriends) {
      window.ArcadaFriends.onChange((snap) => {
        if (!friendsNotifEl) return;
        const n = snap.incoming ? snap.incoming.length : 0;
        friendsNotifEl.textContent = String(n);
        friendsNotifEl.classList.toggle('hidden', n <= 0);
      });
    }

    // Auth + Top 3 + Realtime Presence & Activités site
    if (window.ArcadaAuth) {
      window.ArcadaAuth.ready().then(() => {
        syncIdentityFromAuth();
        loadTop3Leaderboard();
        connectVillageRealtime();
        syncSiteActivityAvatars();
        updateOnlineCounter();
      });
      window.ArcadaAuth.onChange(() => {
        syncIdentityFromAuth();
        connectVillageRealtime();
        syncSiteActivityAvatars();
        updateOnlineCounter();
      });
      if (typeof window.ArcadaAuth.onOnlineCount === 'function') {
        window.ArcadaAuth.onOnlineCount(() => {
          syncSiteActivityAvatars();
        });
      }
    } else {
      me.cfg = loadLocalAvatarCfg();
      updateOnlineCounter();
    }

    // Nettoyage propre
    window.addEventListener('pagehide', () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (rainAudioCtx) {
        try { rainAudioCtx.close(); } catch (_) {}
      }
      if (window.ArcadaAudio && typeof window.ArcadaAudio.stopVillageAmbience === 'function') {
        window.ArcadaAudio.stopVillageAmbience();
      }
      if (villageChannel && window.ArcadaAuth && window.ArcadaAuth.removeRealtimeChannel) {
        window.ArcadaAuth.removeRealtimeChannel(villageChannel);
      }
    });

    // Boucle 60 FPS constants
    lastTs = 0;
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
    openPodiumModal,
    openArcadeHallModal
  });
})();
