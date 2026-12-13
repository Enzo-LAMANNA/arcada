// Arcada — Village Nocturne 16-bit RPG « Arcada » (Finition complète 2.5D)
// Carte 2400x1500 pré-rendue sur OffscreenCanvas (sol statique) + 6 architectures uniques en Y-sorting 2.5D
// (passage derrière les toits + semi-transparence), vitesse fluide, IA promeneurs anti-blocage,
// rivière organique + ponts, placements vérifiés sans chevauchement, faune discrète, lucioles, fleurs variées,
// panneaux directionnels, multijoueur Supabase Realtime sécurisé (SUBSCRIBED) et zéro émoji.
(function () {
  if (window.ArcadaVillage) return;

  // Résolution logique 1200x750 x2 => OffscreenCanvas 2400x1500 pré-rendu une seule fois
  const WORLD_W = 1200;
  const WORLD_H = 750;
  const PIXEL_SCALE = 2;
  const CACHE_W = WORLD_W * PIXEL_SCALE; // 2400
  const CACHE_H = WORLD_H * PIXEL_SCALE; // 1500
  const VIEW_LOGIC_H = 420;
  const FIXED_DT = 1 / 60;
  const CHAT_COOLDOWN_MS = 2000;
  const PLAYER_SPEED = 136; // Déplacement vif et fluide
  const WANDER_SPEED = 44;  // Promenade naturelle des villageois autonomes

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

  function isNearRiver(x, y, extraMargin = 12) {
    const cx = riverCenterX(y);
    const hw = riverHalfW(y) + extraMargin;
    return Math.abs(x - cx) <= hw;
  }

  // ==================== 6 BÂTIMENTS AUX ARCHITECTURES 100 % UNIQUES (PERSPECTIVE 2.5D) ====================
  // Chaque bâtiment possède une hitbox solide UNIQUEMENT sur sa base/façade au sol (baseTop -> y+h)
  // permettant de passer librement derrière le toit (qui passe en semi-transparence ~0.45).
  const BUILDINGS = [
    {
      id: 'arcade',
      style: 'arcade',
      orientation: 'front',
      name: "GRANDE SALLE D'ARCADE",
      subtitle: 'Lancer un mini-jeu ou ouvrir le catalogue',
      x: 84, y: 66, w: 184, h: 122,
      baseOffsetY: 66, // Collision solide uniquement sur y+66 .. y+122 (base/façade)
      parvis: { x: 146, y: 188, w: 60, h: 22 },
      chimney: { ox: 152, oy: -8 },
      fadeAlpha: 1,
      action: 'open_arcade'
    },
    {
      id: 'tower',
      style: 'tower',
      orientation: 'round',
      name: 'TOUR DES CLASSEMENTS',
      subtitle: 'Ouvrir leaderboard.html',
      x: 492, y: 14, w: 116, h: 134,
      baseOffsetY: 84, // Tour haute : solide uniquement sur la base en pierre (y+84 .. y+134)
      parvis: { x: 526, y: 148, w: 48, h: 18 },
      chimney: null,
      fadeAlpha: 1,
      action: 'href', href: 'leaderboard.html'
    },
    {
      id: 'pantheon',
      style: 'pantheon',
      orientation: 'front',
      name: 'PANTHÉON DES TROPHÉES',
      subtitle: 'Ouvrir succes.html',
      x: 946, y: 64, w: 174, h: 118,
      baseOffsetY: 64,
      parvis: { x: 1000, y: 182, w: 66, h: 22 },
      chimney: null,
      fadeAlpha: 1,
      action: 'href', href: 'succes.html'
    },
    {
      id: 'cabin',
      style: 'cottage',
      orientation: 'profile_right',
      name: 'ATELIER AVATAR',
      subtitle: 'Personnaliser ton sprite 16-bit',
      x: 78, y: 318, w: 138, h: 100,
      baseOffsetY: 50,
      parvis: { x: 216, y: 368, w: 28, h: 42 }, // Parvis sur le côté Est (porte latérale)
      chimney: { ox: 22, oy: -10 },
      fadeAlpha: 1,
      action: 'open_cabin'
    },
    {
      id: 'shop',
      style: 'shop',
      orientation: 'front',
      name: "BOUTIQUE D'ARCADA",
      subtitle: 'Ouvrir boutique.html',
      x: 474, y: 462, w: 152, h: 88,
      baseOffsetY: 46,
      parvis: { x: 522, y: 550, w: 56, h: 12 }, // Parvis ouvrant directement sur l'avenue Sud
      chimney: { ox: 120, oy: -9 },
      fadeAlpha: 1,
      action: 'href', href: 'boutique.html'
    },
    {
      id: 'tavern',
      style: 'tavern',
      orientation: 'profile_l',
      name: "TAVERNE « LE PIXEL D'OR »",
      subtitle: 'Terrasse nocturne & chopes entre joueurs',
      x: 954, y: 316, w: 170, h: 102,
      baseOffsetY: 54,
      parvis: { x: 938, y: 374, w: 18, h: 36 }, // Accès ouest + ouverture sud sur la terrasse
      chimney: { ox: 136, oy: -10 },
      fadeAlpha: 1,
      action: 'toast_tavern'
    }
  ];

  // Places pavées (Place Centrale + Placette de la Statue)
  const PLAZA_CENTRAL = { x: 416, y: 236, w: 268, h: 196 }; // Centre exact : (550, 334)
  const PLAZA_STATUE  = { x: 174, y: 492, w: 190, h: 128 }; // Centre exact : (269, 556)

  // Terrasse éclairée de la Taverne (au sud de la Taverne, bien à l'Est de la rivière et de la rue Est)
  const TAVERN_TERRACE = { x: 946, y: 420, w: 188, h: 68 };
  const TAVERN_TABLES = [
    { id: 'tab_1', x: 960, y: 444, w: 34, h: 20 },
    { id: 'tab_2', x: 1020, y: 452, w: 34, h: 20 },
    { id: 'tab_3', x: 1080, y: 444, w: 34, h: 20 }
  ];

  // Tableaux interactifs (Suggestions & Quêtes, en bordure nord de la Place Centrale)
  const BOARDS = [
    {
      id: 'suggestions',
      name: 'TABLEAU DES SUGGESTIONS',
      subtitle: 'Proposer une idée (suggestions.html)',
      x: 334, y: 224, w: 48, h: 36,
      color: '#38bdf8', label: 'IDEES',
      action: 'href', href: 'suggestions.html'
    },
    {
      id: 'quests',
      name: 'TABLEAU DES QUÊTES',
      subtitle: 'Consulter les quêtes du jour',
      x: 718, y: 224, w: 48, h: 36,
      color: '#facc15', label: 'QUETES',
      action: 'open_quests'
    }
  ];

  // Podium Top 3 Mondial au nord de la place centrale
  const PODIUM = {
    id: 'podium',
    x: 430, y: 174, w: 240, h: 56,
    name: 'PODIUM TOP 3 MONDIAL',
    subtitle: 'Voir le Top 3 mondial & ajouter en ami'
  };

  // Fontaine centrale parfaitement centrée sur PLAZA_CENTRAL (550, 334)
  const FOUNTAIN = {
    id: 'fountain',
    x: 550, y: 334, rx: 30, ry: 22,
    name: 'FONTAINE CENTRALE',
    subtitle: 'Cliquer pour jeter un Arcoin porte-bonheur',
    messages: [
      'Plouf ! Tu lances un Arcoin brillant dans la fontaine étoilée.',
      "L'eau scintille sous la lune... Ton prochain record sera légendaire !",
      "Un doux clapotis résonne sur la place nocturne d'Arcada."
    ],
    msgIdx: 0
  };

  // Grande Statue du Champion — 100 % centrée sur PLAZA_STATUE (cx=269, cy=556) et son socle
  const STATUE = {
    id: 'statue',
    cx: 269,
    cy: 556,
    x: 246, y: 510, w: 46, h: 58, // baseY = 568, socle centré verticalement sur cy=556 !
    name: "STATUE DU CHAMPION D'ARCADA",
    subtitle: 'Monument de pierre sculptée dédié aux pionniers',
    messages: [
      'Inscription gravée : « À celles et ceux qui visent toujours le High-Score. »',
      'La statue de pierre brille doucement sous les étoiles nocturnes.',
      'On raconte que saluer la statue porte chance avant une partie de Dino Runner.'
    ],
    msgIdx: 0
  };

  // Coin Campement (Sud-Est, hors de l'avenue Sud y=554..586)
  const TENTS = [
    { id: 'tent_1', x: 960, y: 500, w: 56, h: 46, cDark: '#6b1a2a', cMain: '#b82e46', cHi: '#f0657e', trim: '#fde047' },
    { id: 'tent_2', x: 1084, y: 516, w: 56, h: 46, cDark: '#0f4c5c', cMain: '#1c7c94', cHi: '#4ec4de', trim: '#facc15' },
    { id: 'tent_3', x: 1010, y: 642, w: 56, h: 46, cDark: '#362266', cMain: '#5d3ba8', cHi: '#9370eb', trim: '#fbbf24' }
  ];

  // Bancs en bois & rondins (mathématiquement hors de l'eau et hors des chemins)
  const BENCHES = [
    { id: 'bench_plaza_w', x: 438, y: 320, w: 34, h: 15, seatX: 455, seatY: 327, dir: 'down', reservedNpc: true },
    { id: 'bench_plaza_e', x: 628, y: 320, w: 34, h: 15, seatX: 645, seatY: 327, dir: 'down', reservedNpc: false },
    { id: 'bench_river_w', x: 734, y: 382, w: 34, h: 15, seatX: 751, seatY: 389, dir: 'right', reservedNpc: false },
    { id: 'bench_river_e', x: 850, y: 454, w: 34, h: 15, seatX: 867, seatY: 461, dir: 'left', reservedNpc: false },
    { id: 'bench_statue',  x: 184, y: 548, w: 34, h: 15, seatX: 201, seatY: 555, dir: 'right', reservedNpc: false },
    { id: 'bench_camp',    x: 982, y: 596, w: 28, h: 12, seatX: 996, seatY: 602, dir: 'right', reservedNpc: false, isLog: true },
    { id: 'bench_camp_2',  x: 1066, y: 596, w: 28, h: 12, seatX: 1080, seatY: 602, dir: 'left', reservedNpc: false, isLog: true }
  ];

  // Places pour les joueurs en jeu (console portable assis) et en navigation (carte/parchemin)
  const PLAYING_SPOTS = BENCHES.filter((b) => !b.reservedNpc).map((b) => ({
    x: b.seatX,
    y: b.seatY,
    dir: b.dir,
    seated: true
  }));

  const BROWSING_SPOTS = [
    { x: 486, y: 400, dir: 'down' },
    { x: 614, y: 400, dir: 'down' },
    { x: 374, y: 300, dir: 'down' },
    { x: 716, y: 300, dir: 'down' },
    { x: 328, y: 556, dir: 'left' },
    { x: 550, y: 446, dir: 'down' },
    { x: 230, y: 248, dir: 'down' },
    { x: 922, y: 248, dir: 'down' }
  ];

  // Éléments interactifs d'ambiance + Panneaux directionnels en bois en croix aux carrefours
  const AMBIENT_PROPS = [
    {
      id: 'campfire',
      type: 'campfire',
      x: 1022, y: 586, w: 32, h: 28,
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
      x: 222, y: 338, w: 16, h: 22,
      name: "BOÎTE AUX LETTRES DE L'ATELIER",
      subtitle: 'Cliquer pour lire le courrier du village',
      sfx: 'mailbox',
      messages: [
        "Carte postale d'Intakk_II : « Bienvenue dans le grand village nocturne 16-bit ! »",
        'Astuce : passe derrière les bâtiments pour explorer les ruelles secrètes !',
        "Courrier de la Taverne : « Les chopes sont fraîches sur la terrasse à l'Est ! »"
      ],
      msgIdx: 0
    },
    {
      id: 'sign_west',
      type: 'signpost',
      x: 294, y: 244, w: 22, h: 24,
      name: 'PANNEAU CARREFOUR OUEST',
      subtitle: 'Cliquer pour lire les directions',
      sfx: 'signpost',
      messages: [
        "NORD : Grande Salle d'Arcade | OUEST : Atelier Avatar | SUD : Statue du Champion | EST : Place Centrale"
      ],
      msgIdx: 0
    },
    {
      id: 'sign_south',
      type: 'signpost',
      x: 382, y: 526, w: 22, h: 24,
      name: 'PANNEAU CARREFOUR SUD',
      subtitle: 'Cliquer pour lire les directions',
      sfx: 'signpost',
      messages: [
        "OUEST : Statue du Champion | NORD : Place Centrale | EST : Boutique d'Arcada & Pont Sud"
      ],
      msgIdx: 0
    },
    {
      id: 'sign_bridge_n',
      type: 'signpost',
      x: 786, y: 310, w: 22, h: 24,
      name: 'PANNEAU DU PONT NORD',
      subtitle: 'Cliquer pour lire les directions',
      sfx: 'signpost',
      messages: [
        "EST (Pont Nord) : Panthéon des Trophées & Taverne « Le Pixel d'Or » | OUEST : Place Centrale & Tour"
      ],
      msgIdx: 0
    },
    {
      id: 'sign_east_s',
      type: 'signpost',
      x: 942, y: 590, w: 22, h: 24,
      name: 'PANNEAU RIVE EST',
      subtitle: 'Cliquer pour lire les directions',
      sfx: 'signpost',
      messages: [
        'NORD : Taverne & Panthéon | EST : Campement & Feu de camp | OUEST : Pont Sud & Boutique'
      ],
      msgIdx: 0
    }
  ];

  // Lampadaires nocturnes (tous hors rivière et hors chemins)
  const LAMPS = [
    { id: 'lamp_nw', x: 428, y: 246, boost: 0 },
    { id: 'lamp_ne', x: 672, y: 246, boost: 0 },
    { id: 'lamp_sw', x: 464, y: 420, boost: 0 },
    { id: 'lamp_se', x: 636, y: 420, boost: 0 },
    { id: 'lamp_arc', x: 278, y: 196, boost: 0 },
    { id: 'lamp_cab', x: 236, y: 422, boost: 0 },
    { id: 'lamp_stat1', x: 188, y: 504, boost: 0 },
    { id: 'lamp_stat2', x: 350, y: 504, boost: 0 },
    { id: 'lamp_shp', x: 462, y: 546, boost: 0 },
    { id: 'lamp_brn', x: 794, y: 258, boost: 0 },
    { id: 'lamp_brs', x: 684, y: 544, boost: 0 },
    { id: 'lamp_tav1', x: 946, y: 416, boost: 0 },
    { id: 'lamp_tav2', x: 1134, y: 416, boost: 0 },
    { id: 'lamp_pan', x: 936, y: 196, boost: 0 }
  ];

  // Arbres variés : chênes ronds ('oak'), sapins coniques ('pine'), arbres fleuris ('blossom')
  // Placés en bordures et bosquets sans jamais bloquer de chemin, porte, toit ou rivière
  const TREES = [
    // Nord & Nord-Ouest
    { x: 22, y: 22, type: 'pine', size: 1.0, variant: 0 },
    { x: 306, y: 34, type: 'oak', size: 1.0, variant: 0 },
    { x: 364, y: 74, type: 'blossom', size: 0.95, variant: 0 },
    { x: 426, y: 28, type: 'pine', size: 1.0, variant: 1 },
    { x: 650, y: 28, type: 'oak', size: 1.0, variant: 1 },
    { x: 720, y: 58, type: 'pine', size: 1.0, variant: 0 },
    { x: 896, y: 24, type: 'blossom', size: 1.0, variant: 1 },
    { x: 1140, y: 32, type: 'pine', size: 1.05, variant: 0 },
    // Flanc Ouest
    { x: 22, y: 158, type: 'oak', size: 1.0, variant: 2 },
    { x: 20, y: 266, type: 'pine', size: 0.95, variant: 1 },
    { x: 22, y: 396, type: 'blossom', size: 1.0, variant: 0 },
    { x: 26, y: 510, type: 'oak', size: 1.0, variant: 0 },
    { x: 32, y: 632, type: 'pine', size: 1.0, variant: 0 },
    { x: 100, y: 652, type: 'oak', size: 0.95, variant: 1 },
    // Sud & Sud-Ouest
    { x: 198, y: 654, type: 'blossom', size: 1.0, variant: 1 },
    { x: 326, y: 648, type: 'oak', size: 1.0, variant: 2 },
    { x: 416, y: 636, type: 'pine', size: 0.95, variant: 1 },
    { x: 534, y: 642, type: 'blossom', size: 1.0, variant: 0 },
    { x: 656, y: 644, type: 'oak', size: 1.0, variant: 0 },
    // Rive Ouest & Est (dégageant rivière, ponts et rue Est)
    { x: 734, y: 156, type: 'oak', size: 0.95, variant: 1 },
    { x: 1144, y: 164, type: 'oak', size: 1.0, variant: 0 },
    { x: 1144, y: 294, type: 'pine', size: 1.0, variant: 0 },
    { x: 1144, y: 446, type: 'blossom', size: 1.0, variant: 1 },
    { x: 1144, y: 586, type: 'pine', size: 1.0, variant: 1 },
    { x: 1118, y: 672, type: 'oak', size: 1.0, variant: 2 },
    { x: 890, y: 660, type: 'pine', size: 0.95, variant: 0 },
    // Bosquets intérieurs équilibrés
    { x: 320, y: 384, type: 'blossom', size: 0.92, variant: 0 },
    { x: 362, y: 422, type: 'oak', size: 0.92, variant: 1 },
    { x: 696, y: 344, type: 'oak', size: 0.92, variant: 2 }
  ];

  // Buissons fleuris (tous vérifiés hors rivière et hors chemins)
  const BUSHES = [
    { x: 276, y: 146, flower: '#ff6b9d' }, { x: 454, y: 128, flower: '#fde047' },
    { x: 626, y: 128, flower: '#60a5fa' }, { x: 916, y: 158, flower: '#fde047' },
    { x: 66, y: 220, flower: '#60a5fa' },  { x: 96, y: 438, flower: '#ff6b9d' },
    { x: 142, y: 486, flower: '#fde047' }, { x: 374, y: 616, flower: '#60a5fa' },
    { x: 386, y: 468, flower: '#ff6b9d' }, { x: 686, y: 416, flower: '#fde047' },
    { x: 856, y: 408, flower: '#60a5fa' }, { x: 1116, y: 496, flower: '#ff6b9d' },
    { x: 918, y: 644, flower: '#fde047' }, { x: 1094, y: 638, flower: '#60a5fa' }
  ];

  // ==================== POINTS DE PROMENADE SUR CHEMINS (POUR IA ANTI-BLOCAGE) ====================
  const WANDER_WAYPOINTS = [
    { x: 472, y: 286 }, { x: 628, y: 286 }, { x: 486, y: 382 }, { x: 614, y: 382 },
    { x: 360, y: 286 }, { x: 268, y: 286 }, { x: 176, y: 286 }, { x: 176, y: 222 },
    { x: 268, y: 388 }, { x: 268, y: 468 }, { x: 332, y: 570 }, { x: 434, y: 570 },
    { x: 550, y: 570 }, { x: 662, y: 570 }, { x: 750, y: 570 }, { x: 922, y: 570 },
    { x: 922, y: 430 }, { x: 922, y: 286 }, { x: 1032, y: 286 }, { x: 1032, y: 220 },
    { x: 754, y: 286 }, { x: 866, y: 286 }, { x: 434, y: 446 }, { x: 662, y: 446 }
  ];

  // ==================== PNJ VIVANTS (4 ASSIS + 3 PROMENEURS AUTONOMES ANTI-BLOCAGE) ====================
  const NPCS = [
    {
      id: 'npc_tavern_1',
      name: 'BARNABÉ',
      role: 'Habitué de la Taverne',
      x: 977, y: 442,
      dir: 'down',
      seated: true,
      wanders: false,
      activityState: 'drinking',
      drinkPhase: 0.4,
      cfg: { skin: 1, hairStyle: 0, hairColor: 1, outfit: 1, outfitColor: 4, accessory: 0 },
      lines: [
        "À la tienne ! Rien de mieux qu'une chope pixelisée après un record.",
        'Tu as vu la nouvelle Tour en pierre des Classements au nord ?'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_tavern_2',
      name: 'LYRA',
      role: 'Chasseuse de Trophées',
      x: 1037, y: 450,
      dir: 'down',
      seated: true,
      wanders: false,
      activityState: 'drinking',
      drinkPhase: 2.1,
      cfg: { skin: 0, hairStyle: 2, hairColor: 5, outfit: 2, outfitColor: 3, accessory: 2 },
      lines: [
        'Le Panthéon des Trophées aux colonnes dorées est juste au nord !',
        "J'adore observer les poissons et les lucioles près de la rivière."
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_tavern_3',
      name: 'GASTON',
      role: 'Aventurier du Campement',
      x: 1097, y: 442,
      dir: 'down',
      seated: true,
      wanders: false,
      activityState: 'drinking',
      drinkPhase: 3.9,
      cfg: { skin: 2, hairStyle: 4, hairColor: 2, outfit: 0, outfitColor: 2, accessory: 5 },
      lines: [
        'On a monté trois tentes au campement sud, passe te réchauffer près du feu !',
        'Santé ! La nuit est magnifique à Arcada.'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_bench_1',
      name: 'CÉLESTE',
      role: 'Rêveuse de la Place',
      x: 455, y: 327,
      dir: 'down',
      seated: true,
      wanders: false,
      activityState: 'idle',
      drinkPhase: 0,
      cfg: { skin: 0, hairStyle: 3, hairColor: 4, outfit: 4, outfitColor: 6, accessory: 4 },
      lines: [
        "J'observe les lucioles et les joueurs qui traversent la place centrale.",
        "Essaie de passer derrière les bâtiments : les toits s'effacent pour te laisser voir !"
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_walk_1',
      name: 'MILO',
      role: 'Promeneur de la Place',
      x: 486, y: 382,
      dir: 'right',
      seated: false,
      wanders: true,
      walkFrame: 0,
      isWalking: false,
      target: { x: 614, y: 382 },
      pauseTimer: 0.6,
      stuckTimer: 0,
      activityState: 'village',
      drinkPhase: 0,
      cfg: { skin: 1, hairStyle: 1, hairColor: 2, outfit: 5, outfitColor: 0, accessory: 1 },
      lines: [
        'Les chemins du village sont tout propres ! Parfait pour une balade nocturne.',
        'La Grande Salle d\'Arcade brille de mille feux au Nord-Ouest !'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_walk_2',
      name: 'NORA',
      role: 'Exploratrice des Ponts',
      x: 754, y: 286,
      dir: 'right',
      seated: false,
      wanders: true,
      walkFrame: 0,
      isWalking: false,
      target: { x: 922, y: 286 },
      pauseTimer: 0.9,
      stuckTimer: 0,
      activityState: 'village',
      drinkPhase: 0,
      cfg: { skin: 3, hairStyle: 2, hairColor: 0, outfit: 1, outfitColor: 5, accessory: 0 },
      lines: [
        'Des grenouilles sautillent parfois sur les nénuphars de la rivière !',
        'Suis les panneaux en bois aux carrefours pour ne jamais te perdre.'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
    },
    {
      id: 'npc_walk_3',
      name: 'TÉO',
      role: 'Artisan du Quartier Ouest',
      x: 268, y: 388,
      dir: 'down',
      seated: false,
      wanders: true,
      walkFrame: 0,
      isWalking: false,
      target: { x: 268, y: 468 },
      pauseTimer: 1.1,
      stuckTimer: 0,
      activityState: 'village',
      drinkPhase: 0,
      cfg: { skin: 0, hairStyle: 4, hairColor: 3, outfit: 0, outfitColor: 1, accessory: 2 },
      lines: [
        "Tu as vu la verrière de l'Atelier Avatar ? On peut y changer de tenue !",
        'La Statue du Champion trône pile au centre de sa placette au sud.'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0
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
  let staticOffscreen = null;       // OffscreenCanvas 2400x1500 sol & décor statique
  const buildingSprites = new Map(); // id -> { normal, dim, ox, oy, w, h } pré-rendus 1x
  let rafId = null;
  let lastTs = 0;
  let accTime = 0;
  let animTime = 0;

  // Caméra fluide centrée sur le joueur
  const cam = {
    x: 550 - 360,
    y: 394 - 210,
    viewW: 746,
    viewH: VIEW_LOGIC_H,
    scale: 1
  };

  // Joueur local (déplacements libres)
  const me = {
    id: (window.ArcadaOnline && window.ArcadaOnline.getStableGuestKey)
      ? window.ArcadaOnline.getStableGuestKey()
      : ('guest_' + Math.random().toString(36).slice(2, 8)),
    userId: null,
    username: 'INVITÉ',
    avatarUrl: null,
    x: 550,
    y: 394,
    vx: 0,
    vy: 0,
    dir: 'down',
    walkFrame: 0,
    isWalking: false,
    seated: false,
    activityState: 'village',
    cfg: Object.assign({}, DEFAULT_AVATAR_CFG),
    bubbleText: '',
    bubbleTimer: 0
  };

  // ==================== ÉTAT SALON PRIVÉ (VAGUE 4A) ====================
  const villageUrlParams = new URLSearchParams(window.location.search);
  const rawLobbyParam = villageUrlParams.get('lobby');
  const lobbyCode = rawLobbyParam
    ? (window.ArcadaOnline
      ? window.ArcadaOnline.normalizeLobbyCode(rawLobbyParam)
      : String(rawLobbyParam).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))
    : '';
  const isPrivateLobby = /^[A-Z0-9]{5}$/.test(lobbyCode);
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
  let lobbyMembers = []; // [{ key, userId, username, joinedAt, inMatch, matchGameName }]
  let lobbyPrevMemberKeys = new Set();
  let lobbySelectedGameId = null;
  let lobbySelectedOptions = { variant: 'classic', track: 'stade8', cluckMode: 'battle_royale', botsTest: false };
  let lobbySelectedParticipants = []; // sous-ensemble de joueurs choisis si salon > maxPlayers
  let lobbyEmptyCheckTimer = null;
  let lobbyLaunchInProgress = false;
  let lobbyAdminBotsBtnEl = null;

  // Éléments DOM du HUD Salon Privé
  let hudPublicEl, hudLobbyEl, lobbyCodeValEl, lobbyCopyBtnEl;
  let lobbyPlayersCountEl, lobbyPlayersListEl, lobbySelectedGamePillEl;
  let lobbyHostControlsEl, lobbyChooseGameBtnEl, lobbyLaunchBtnEl, lobbyLeaveBtnEl;

  // Contrôles libres
  const keysHeld = new Set();
  const touchJoy = { active: false, pointerId: null, dx: 0, dy: 0 };
  let walkPath = [];
  let clickMarker = null;

  // Multijoueur temps réel (garde stricte status === 'SUBSCRIBED')
  const remotePlayers = new Map();
  const siteActivityPlayers = new Map();
  const profileAvatarCache = new Map();
  const profileAvatarRequested = new Set();

  let villageChannel = null;
  let villageChannelSubscribed = false;
  let lastBroadcastPosAt = 0;
  let lastSentX = 550;
  let lastSentY = 394;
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

  // Météo, Particules & Faune discrète (60 FPS)
  let rainSettingEnabled = true;
  const weather = {
    isRaining: false,
    intensity: 0,
    timer: 18 + Math.random() * 22
  };
  const rainDrops = [];
  const rainSplashes = [];
  const fireflies = [];
  const smokePuffs = [];
  const sparkleBursts = [];
  const riverSparkles = [];
  const waterRipples = [];
  const birds = [];
  const fish = [];
  const frogs = [];
  const lilyPadCoords = [];
  let toastTimer = null;

  // Audio doux de pluie nocturne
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
    markCollRect(0, 0, WORLD_W, 14, 1);
    markCollRect(0, WORLD_H - 14, WORLD_W, 14, 1);
    markCollRect(0, 0, 14, WORLD_H, 1);
    markCollRect(WORLD_W - 14, 0, 14, WORLD_H, 1);

    // 2. Rivière organique complète + découpe marchable des 2 ponts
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
    BRIDGES.forEach((br) => {
      const midY = (br.y1 + br.y2) / 2;
      const rcx = riverCenterX(midY);
      const rhw = riverHalfW(midY) + 22;
      markCollRect(rcx - rhw, br.y1 + 6, rhw * 2, (br.y2 - br.y1) - 12, 0);
      markCollRect(rcx - rhw + 6, br.y1, (rhw - 6) * 2, 5, 1);
      markCollRect(rcx - rhw + 6, br.y2 - 5, (rhw - 6) * 2, 5, 1);
    });

    // 3. Bâtiments (2.5D : hitbox solide UNIQUEMENT sur la base/façade au sol — on peut passer derrière le toit, jamais dessus !)
    BUILDINGS.forEach((b) => {
      const solidY = b.y + b.baseOffsetY;
      const solidH = b.h - b.baseOffsetY;
      markCollRect(b.x + 4, solidY, b.w - 8, solidH, 1);
    });

    // 4. Tables de la Taverne
    TAVERN_TABLES.forEach((tb) => {
      markCollRect(tb.x - 1, tb.y - 2, tb.w + 2, tb.h + 2, 1);
    });

    // 5. Tableaux (Suggestions & Quêtes)
    BOARDS.forEach((bd) => {
      markCollRect(bd.x + 1, bd.y + 16, bd.w - 2, bd.h - 14, 1);
    });

    // 6. Podium Top 3 Mondial
    markCollRect(PODIUM.x + 2, PODIUM.y + 12, PODIUM.w - 4, PODIUM.h - 10, 1);

    // 7. Fontaine centrale
    markCollRect(FOUNTAIN.x - 26, FOUNTAIN.y - 14, 52, 32, 1);

    // 8. Grande Statue
    markCollRect(STATUE.x + 4, STATUE.y + 24, STATUE.w - 8, STATUE.h - 20, 1);

    // 9. Tentes du campement (base solide)
    TENTS.forEach((t) => {
      markCollRect(t.x + 3, t.y + 20, t.w - 6, t.h - 18, 1);
    });

    // 10. Bancs en bois & rondins
    BENCHES.forEach((bn) => {
      markCollRect(bn.x, bn.y, bn.w, bn.h, 1);
    });

    // 11. Éléments d'ambiance (feu de camp, boîte aux lettres, panneaux directionnels)
    AMBIENT_PROPS.forEach((ap) => {
      if (ap.type === 'campfire') {
        markCollRect(ap.x + 3, ap.y + 4, ap.w - 6, ap.h - 6, 1);
      } else {
        markCollRect(ap.x + 3, ap.y + 12, ap.w - 6, ap.h - 10, 1);
      }
    });

    // 12. Arbres variés (tronc + base uniquement)
    TREES.forEach((t) => {
      const cx = t.x + 17;
      const cy = t.y + 29;
      markCollRect(cx - 8, cy - 6, 16, 12, 1);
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

  // Pathfinding A* rapide sur grille 150x94
  function findPathTo(sx, sy, tx, ty) {
    const startCx = Math.max(0, Math.min(COLL_W - 1, Math.floor(sx / COLL_CELL)));
    const startCy = Math.max(0, Math.min(COLL_H - 1, Math.floor(sy / COLL_CELL)));
    let goalCx = Math.max(0, Math.min(COLL_W - 1, Math.floor(tx / COLL_CELL)));
    let goalCy = Math.max(0, Math.min(COLL_H - 1, Math.floor(ty / COLL_CELL)));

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

    const openIdx = [startIdx];
    const openF = [Math.hypot(goalCx - startCx, goalCy - startCy)];
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    let iterations = 0;
    const MAX_ITERS = 2800;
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
        if (dirs[d][0] !== 0 && dirs[d][1] !== 0) {
          if (isCellBlocked(cx + dirs[d][0], cy) || isCellBlocked(cx, cy + dirs[d][1])) continue;
        }
        const nIdx = ny * COLL_W + nx;
        if (closed[nIdx]) continue;
        const tentG = curG + dirs[d][2];
        if (tentG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentG;
          openIdx.push(nIdx);
          openF.push(tentG + Math.hypot(goalCx - nx, goalCy - ny));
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

  // ==================== PARTICULES, LUCIOLES & FAUNE DISCRÈTE (60 FPS) ====================
  function initParticlesAndFauna() {
    rainDrops.length = 0;
    for (let i = 0; i < 150; i++) {
      rainDrops.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        len: 5 + Math.floor(Math.random() * 6),
        speed: 205 + Math.random() * 85
      });
    }
    rainSplashes.length = 0;
    waterRipples.length = 0;

    // Lucioles nocturnes jaune-vert doux concentrées près de la rivière, des arbres et des fleurs
    fireflies.length = 0;
    const ffCols = ['#bef264', '#d9f99d', '#fde047', '#a3e635'];
    for (let i = 0; i < 30; i++) {
      let fx, fy;
      if (i < 12) {
        // Près de la rivière
        fy = 40 + Math.random() * (WORLD_H - 80);
        const side = i % 2 === 0 ? -1 : 1;
        fx = riverCenterX(fy) + side * (riverHalfW(fy) + 12 + Math.random() * 44);
      } else if (i < 22) {
        // Près des arbres
        const tr = TREES[(i * 3) % TREES.length];
        fx = tr.x + 16 + (Math.random() - 0.5) * 48;
        fy = tr.y + 18 + (Math.random() - 0.5) * 40;
      } else {
        // Prairies & fleurs
        fx = 60 + Math.random() * (WORLD_W - 120);
        fy = 60 + Math.random() * (WORLD_H - 120);
      }
      fireflies.push({
        x: Math.max(24, Math.min(WORLD_W - 24, fx)),
        y: Math.max(24, Math.min(WORLD_H - 24, fy)),
        homeX: Math.max(24, Math.min(WORLD_W - 24, fx)),
        homeY: Math.max(24, Math.min(WORLD_H - 24, fy)),
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 1.1,
        radiusX: 12 + Math.random() * 20,
        radiusY: 9 + Math.random() * 15,
        color: ffCols[i % ffCols.length]
      });
    }

    riverSparkles.length = 0;
    for (let i = 0; i < 36; i++) {
      const y = (i / 36) * WORLD_H;
      riverSparkles.push({
        y,
        ox: (Math.random() - 0.5) * 1.3,
        speed: 10 + Math.random() * 13,
        len: 4 + (i % 3) * 2,
        phase: Math.random() * Math.PI * 2
      });
    }

    // 4 petits oiseaux pixel art (perchés près des arbres puis volant en douceur)
    birds.length = 0;
    const birdPalettes = [
      { body: '#60a5fa', wing: '#93c5fd', belly: '#e0f2fe' },
      { body: '#f59e0b', wing: '#fbbf24', belly: '#fef3c7' },
      { body: '#cbd5e1', wing: '#94a3b8', belly: '#f8fafc' },
      { body: '#f472b6', wing: '#f9a8d4', belly: '#fce7f3' }
    ];
    for (let i = 0; i < 4; i++) {
      const tr = TREES[(i * 7 + 1) % TREES.length];
      birds.push({
        x: tr.x + 17,
        y: tr.y + 4,
        tx: tr.x + 17,
        ty: tr.y + 4,
        state: i % 2 === 0 ? 'perched' : 'flying',
        timer: 2 + Math.random() * 4,
        facing: 1,
        wingPhase: Math.random() * 6,
        pal: birdPalettes[i % birdPalettes.length]
      });
      if (birds[i].state === 'flying') {
        const dest = TREES[(i * 7 + 5) % TREES.length];
        birds[i].tx = dest.x + 17;
        birds[i].ty = dest.y + 4;
      }
    }

    // 4 poissons sous la surface de la rivière (avec petits ronds dans l'eau)
    fish.length = 0;
    const fishY = [130, 355, 455, 650];
    for (let i = 0; i < 4; i++) {
      const fy = fishY[i];
      fish.push({
        y: fy,
        ox: (i % 2 === 0 ? -0.35 : 0.35),
        vy: (i % 2 === 0 ? 1 : -1) * (10 + i * 2),
        vxPhase: Math.random() * Math.PI * 2,
        rippleTimer: 1.5 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#38bdf8' : '#7dd3fc'
      });
    }

    // 3 grenouilles sur les berges / nénuphars qui sautillent parfois
    frogs.length = 0;
    const frogSpawns = lilyPadCoords.length >= 3
      ? [lilyPadCoords[1], lilyPadCoords[4] || lilyPadCoords[2], lilyPadCoords[lilyPadCoords.length - 2] || lilyPadCoords[0]]
      : [
          { x: Math.round(riverCenterX(180) - riverHalfW(180) + 10), y: 180 },
          { x: Math.round(riverCenterX(410) + riverHalfW(410) - 10), y: 410 },
          { x: Math.round(riverCenterX(640) - riverHalfW(640) + 10), y: 640 }
        ];
    for (let i = 0; i < 3; i++) {
      const sp = frogSpawns[i];
      frogs.push({
        baseX: sp.x,
        baseY: sp.y,
        x: sp.x,
        y: sp.y,
        hopZ: 0,
        hopProgress: 0,
        hopping: false,
        hopDx: 0,
        hopDy: 0,
        waitTimer: 2 + Math.random() * 4,
        facing: i % 2 === 0 ? 1 : -1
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

  // ==================== OFFSCREEN CANVAS 2400x1500 : SOL & DÉCOR STATIQUE ====================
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

  function drawVariedFlower(m, px, py, kind) {
    if (kind === 0) {
      // Tulipe pixel art (tige verte + feuilles + calice rouge/rose)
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
      // Marguerite pixel art (pétales blancs + cœur doré)
      m.fillStyle = '#1f5e47';
      m.fillRect(px + 2, py + 3, 1, 2);
      m.fillStyle = '#f8fafc';
      m.fillRect(px + 2, py, 1, 3);
      m.fillRect(px + 1, py + 1, 3, 1);
      m.fillStyle = '#facc15';
      m.fillRect(px + 2, py + 1, 1, 1);
    } else if (kind === 2) {
      // Fleur nocturne bleue lumineuse
      m.fillStyle = 'rgba(56, 189, 248, 0.22)';
      m.fillRect(px, py - 1, 5, 5);
      m.fillStyle = '#1b5245';
      m.fillRect(px + 2, py + 3, 1, 2);
      m.fillStyle = '#38bdf8';
      m.fillRect(px + 1, py, 3, 3);
      m.fillStyle = '#e0f2fe';
      m.fillRect(px + 2, py + 1, 1, 1);
    } else if (kind === 3) {
      // Fleur violette lumineuse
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
      // Touffe d'herbes fleuries (brins + petits bourgeons jaunes)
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

    // --- A. HERBE NOCTURNE ORGANIQUE MULTI-TONS ---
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

    // --- B. RÉSEAU DE CHEMINS COHÉRENT (CONTOURNE CHAQUE BÂTIMENT & ABOUTIT AU PARVIS DE CHAQUE PORTE) ---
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

    // 1. Grande avenue Est-Ouest : de la Rue Ouest -> Place Centrale -> Pont Nord -> Rue Est (contourne la Taverne par le nord!)
    markRoadRect(160, 270, 886, 34, 2);
    // 2. Allée vers Grande Salle d'Arcade (du parvis Arcade y=188 jusqu'à l'avenue Est-Ouest y=270)
    markRoadRect(158, 188, 36, 94, 2);
    // 3. Rue Ouest (longe la façade Est de l'Atelier Avatar à x=250..286, descend pile sur le centre de la Placette Statue!)
    markRoadRect(250, 270, 36, 232, 2);
    // 4. Allée reliant Place Centrale <-> Tour des Classements (contourne le Podium par ses deux flancs!)
    markRoadRect(392, 152, 28, 134, 2);
    markRoadRect(680, 152, 28, 134, 2);
    markRoadRect(392, 148, 316, 22, 2);
    // 5. Liaison Place Centrale <-> Avenue Sud (contourne la Boutique par ses deux flancs Ouest et Est!)
    markRoadRect(418, 424, 34, 150, 2);
    markRoadRect(646, 424, 34, 150, 2);
    // 6. Grande avenue Sud (de la Placette Statue -> devant la Boutique -> Pont Sud -> Rue Est -> entrée Campement)
    markRoadRect(356, 554, 616, 32, 2);
    // 7. Rue Est (longe l'Ouest de la Taverne et de sa terrasse sans jamais les traverser : x=904..938)
    markRoadRect(904, 270, 34, 316, 2);
    // 8. Allée vers le Panthéon des Trophées (du parvis Panthéon y=182 jusqu'à l'avenue Est y=270)
    markRoadRect(1014, 182, 36, 102, 2);
    // 9. Parvis dédié devant chaque porte d'entrée
    BUILDINGS.forEach((b) => {
      if (b.parvis) markRoadRect(b.parvis.x, b.parvis.y, b.parvis.w, b.parvis.h, 1);
    });
    // 10. Sous-base élargie Place Centrale
    markRoadRect(410, 230, 280, 208, 4);

    // Rendu chemins en terre + bordures herbeuses arrondies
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

    // --- C. TOUFFES D'HERBE & 5 VARIÉTÉS DE FLEURS PIXEL ART (UNIQUEMENT SUR HERBE LIBRE) ---
    function isInsideBuildingOrPlaza(x, y) {
      if (x >= PLAZA_CENTRAL.x - 6 && x <= PLAZA_CENTRAL.x + PLAZA_CENTRAL.w + 6 &&
          y >= PLAZA_CENTRAL.y - 6 && y <= PLAZA_CENTRAL.y + PLAZA_CENTRAL.h + 6) return true;
      if (x >= PLAZA_STATUE.x - 6 && x <= PLAZA_STATUE.x + PLAZA_STATUE.w + 6 &&
          y >= PLAZA_STATUE.y - 6 && y <= PLAZA_STATUE.y + PLAZA_STATUE.h + 6) return true;
      if (x >= TAVERN_TERRACE.x - 4 && x <= TAVERN_TERRACE.x + TAVERN_TERRACE.w + 4 &&
          y >= TAVERN_TERRACE.y - 4 && y <= TAVERN_TERRACE.y + TAVERN_TERRACE.h + 4) return true;
      for (let i = 0; i < BUILDINGS.length; i++) {
        const b = BUILDINGS[i];
        if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y + b.baseOffsetY - 4 && y <= b.y + b.h + 6) return true;
      }
      return false;
    }

    for (let ty = 14; ty < WORLD_H - 14; ty += 12) {
      for (let tx = 14; tx < WORLD_W - 14; tx += 12) {
        const r = seededRand(tx * 3, ty * 7);
        const px = tx + Math.floor(seededRand(tx + 5, ty) * 6);
        const py = ty + Math.floor(seededRand(tx, ty + 13) * 6);
        const gx = Math.floor(px / 4);
        const gy = Math.floor(py / 4);
        if (roadMask[gy * GW + gx] || roadMask[gy * GW + Math.min(GW - 1, gx + 1)]) continue;
        if (isNearRiver(px, py, 14)) continue;
        if (isInsideBuildingOrPlaza(px, py)) continue;
        if (Math.hypot((px - 1036) / 106, (py - 598) / 86) < 0.94) continue; // Campement

        if (r < 0.24) {
          m.fillStyle = '#0a1c19';
          m.fillRect(px, py + 2, 5, 1);
          m.fillStyle = '#245245';
          m.fillRect(px, py + 1, 1, 2);
          m.fillRect(px + 2, py, 1, 3);
          m.fillRect(px + 4, py + 1, 1, 2);
        } else if (r > 0.915) {
          const kind = Math.floor(seededRand(px + 19, py + 37) * 5);
          drawVariedFlower(m, px, py, kind);
        }
      }
    }

    // --- D. GRAND PAVAGE EN PIERRE : PLACE CENTRALE & PLACETTE STATUE ---
    drawCobblePlaza(m, PLAZA_CENTRAL.x, PLAZA_CENTRAL.y, PLAZA_CENTRAL.w, PLAZA_CENTRAL.h, true);
    drawCobblePlaza(m, PLAZA_STATUE.x, PLAZA_STATUE.y, PLAZA_STATUE.w, PLAZA_STATUE.h, false);

    // Mosaïque pierre centrée autour de la Fontaine Centrale (550, 334)
    m.fillStyle = '#232f52';
    m.fillRect(FOUNTAIN.x - 38, FOUNTAIN.y - 26, 76, 52);
    m.fillStyle = '#4e6391';
    m.fillRect(FOUNTAIN.x - 36, FOUNTAIN.y - 24, 72, 48);
    m.fillStyle = '#38486e';
    m.fillRect(FOUNTAIN.x - 33, FOUNTAIN.y - 21, 66, 42);

    // Mosaïque pierre centrée EXACTEMENT sur STATUE (cx=269, cy=556)
    m.fillStyle = '#232f52';
    m.fillRect(STATUE.cx - 40, STATUE.cy - 26, 80, 52);
    m.fillStyle = '#566b99';
    m.fillRect(STATUE.cx - 37, STATUE.cy - 23, 74, 46);
    m.fillStyle = '#3c4d75';
    m.fillRect(STATUE.cx - 33, STATUE.cy - 19, 66, 38);

    // Parvis en pierre devant chaque bâtiment (marque proprement l'entrée)
    BUILDINGS.forEach((b) => {
      if (!b.parvis) return;
      const pv = b.parvis;
      m.fillStyle = '#1b243d';
      m.fillRect(pv.x - 1, pv.y - 1, pv.w + 2, pv.h + 2);
      m.fillStyle = '#475982';
      m.fillRect(pv.x, pv.y, pv.w, pv.h);
      m.fillStyle = '#6075a6';
      m.fillRect(pv.x + 2, pv.y + 2, pv.w - 4, 2);
    });

    // Sol du campement (terre battue organique autour du feu de camp)
    for (let cy = 504; cy < 694; cy += 4) {
      for (let cx = 944; cx < 1140; cx += 4) {
        const d = Math.hypot((cx - 1036) / 96, (cy - 598) / 86);
        const n = (seededRand(cx, cy) - 0.5) * 0.2;
        if (d + n < 0.92) {
          m.fillStyle = d + n < 0.72 ? '#594534' : '#42372c';
          m.fillRect(cx, cy, 4, 4);
        }
      }
    }

    // --- E. RIVIÈRE SINUEUSE & ORGANIQUE + PONTS EN BOIS ---
    drawOrganicRiverStatic(m);
    BRIDGES.forEach((br) => drawWoodenBridgeStatic(m, br));

    // --- F. TERRASSE EN BOIS ÉCLAIRÉE DE LA TAVERNE ---
    drawTavernTerraceStatic(m);

    // --- G. CLÔTURES & MURETS (SANS CHEVAUCHER DE CHEMIN) ---
    drawWoodFenceH(m, 44, 246, 7);
    drawWoodFenceH(m, 44, 434, 7);
    drawStoneWall(m, 304, 134, 5);
    drawStoneWall(m, 646, 134, 5);

    // --- H. BUISSONS FLEURIS, TONNEAUX, SOUCHES & CAILLOUX ---
    BUSHES.forEach((b) => drawBushStatic(m, b.x, b.y, b.flower));
    const decorProps = [
      { type: 'stump', x: 318, y: 462 },
      { type: 'stump', x: 702, y: 356 },
      { type: 'barrel', x: 636, y: 518 },
      { type: 'barrel', x: 648, y: 524 },
      { type: 'barrel', x: 942, y: 350 },
      { type: 'barrel', x: 942, y: 364 },
      { type: 'barrel', x: 1126, y: 364 },
      { type: 'rock', x: 742, y: 120 },
      { type: 'rock', x: 874, y: 492 },
      { type: 'rock', x: 132, y: 586 }
    ];
    decorProps.forEach((p) => drawDecorPropStatic(m, p));

    // --- I. TABLES DE LA TAVERNE, BANCS, TENTES, STATUE, TABLEAUX, PODIUM, FONTAINE, PROPS ---
    // (Les 6 bâtiments sont mis en cache Offscreen individuellement pour le Y-sorting 2.5D + transparence derrière les toits !)
    TAVERN_TABLES.forEach((tb) => drawTavernTableStatic(m, tb));
    BENCHES.forEach((bn) => drawBenchStatic(m, bn));
    TENTS.forEach((t) => drawTentStatic(m, t));
    drawStatueStatic(m, STATUE);
    BOARDS.forEach((bd) => drawBoardStatic(m, bd));
    drawPodiumBaseStatic(m);
    drawFountainBaseStatic(m);
    AMBIENT_PROPS.forEach((ap) => drawAmbientPropBaseStatic(m, ap));

    // Voile nocturne subtil sur le sol
    m.fillStyle = 'rgba(8, 16, 44, 0.14)';
    m.fillRect(0, 0, WORLD_W, WORLD_H);

    // Copie 1x à l'échelle 2x sur OffscreenCanvas 2400x1500
    staticOffscreen = createCacheCanvas(CACHE_W, CACHE_H);
    const sctx = staticOffscreen.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(logicCanvas, 0, 0, CACHE_W, CACHE_H);

    // Pré-rendu en cache Offscreen des 6 architectures uniques (version normale + version légèrement grisée)
    buildBuildingCaches();
  }

  function buildBuildingCaches() {
    buildingSprites.clear();
    const PAD_L = 18;
    const PAD_R = 26;
    const PAD_T = 26;
    const PAD_B = 14;

    BUILDINGS.forEach((b) => {
      const cw = b.w + PAD_L + PAD_R;
      const ch = b.h + PAD_T + PAD_B;
      const normal = createCacheCanvas(cw, ch);
      const nc = normal.getContext('2d');
      nc.imageSmoothingEnabled = false;

      // Dessine l'architecture unique en coordonnées locales (PAD_L, PAD_T)
      drawUniqueBuilding(nc, b, PAD_L, PAD_T);

      // Voile nocturne léger harmonisé avec la carte
      nc.globalCompositeOperation = 'source-atop';
      nc.fillStyle = 'rgba(8, 16, 44, 0.11)';
      nc.fillRect(0, 0, cw, ch);
      nc.globalCompositeOperation = 'source-over';

      // Version légèrement grisée (pour semi-transparence 2.5D quand un personnage passe derrière le toit)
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
    for (let y = 0; y < WORLD_H; y += 2) {
      const cx = riverCenterX(y);
      const hw = riverHalfW(y);
      const wobbleL = Math.round((seededRand(y, 17) - 0.5) * 4 + Math.sin(y * 0.09) * 2);
      const wobbleR = Math.round((seededRand(y, 31) - 0.5) * 4 + Math.cos(y * 0.08) * 2);

      const xL = Math.round(cx - hw + wobbleL);
      const xR = Math.round(cx + hw + wobbleR);
      const w = Math.max(20, xR - xL);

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

    // Roseaux & nénuphars (enregistrés pour les grenouilles)
    for (let y = 42; y < WORLD_H - 36; y += 58) {
      if (isOnBridge(riverCenterX(y), y)) continue;
      const cx = riverCenterX(y);
      const hw = riverHalfW(y);
      const side = (Math.floor(y / 58)) % 2 === 0 ? -1 : 1;
      const nx = Math.round(cx + side * (hw - 12));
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

  function drawWoodenBridgeStatic(m, br) {
    const midY = (br.y1 + br.y2) / 2;
    const cx = Math.round(riverCenterX(midY));
    const hw = Math.round(riverHalfW(midY) + 18);
    const x = cx - hw;
    const w = hw * 2;
    const y = br.y1;
    const h = br.y2 - br.y1;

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
      m.fillRect(bx + 2, y + 7, 1, 1);
      m.fillRect(bx + 2, y + h - 9, 1, 1);
    }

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
    // Chopes + bougie
    m.fillStyle = '#facc15';
    m.fillRect(tb.x + 6, tb.y + 4, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(tb.x + 6, tb.y + 3, 4, 2);
    m.fillStyle = '#f8fafc';
    m.fillRect(tb.x + 16, tb.y + 4, 2, 5);
    m.fillStyle = '#fb923c';
    m.fillRect(tb.x + 16, tb.y + 2, 2, 2);
    m.fillStyle = '#d97706';
    m.fillRect(tb.x + 24, tb.y + 4, 4, 5);
    m.fillStyle = '#fef9c3';
    m.fillRect(tb.x + 24, tb.y + 3, 4, 2);
  }

  function drawBenchStatic(m, bn) {
    if (bn.isLog) {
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
    m.fillStyle = 'rgba(0,0,0,0.46)';
    m.fillRect(bn.x + 1, bn.y + bn.h - 1, bn.w, 4);
    m.fillStyle = '#0f172a';
    m.fillRect(bn.x + 2, bn.y + 8, 3, 7);
    m.fillRect(bn.x + bn.w - 5, bn.y + 8, 3, 7);
    m.fillStyle = '#1c1008';
    m.fillRect(bn.x, bn.y, bn.w, 7);
    m.fillStyle = '#7d4e2d';
    m.fillRect(bn.x + 1, bn.y + 1, bn.w - 2, 5);
    m.fillStyle = '#ab7246';
    m.fillRect(bn.x + 1, bn.y + 1, bn.w - 2, 2);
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

    m.fillStyle = 'rgba(4, 8, 18, 0.52)';
    m.fillRect(x + 2, y + h - 5, w + 2, 9);
    m.fillStyle = '#94a3b8';
    m.fillRect(x - 4, y + h - 6, 4, 1);
    m.fillRect(x + w, y + h - 6, 4, 1);
    m.fillStyle = '#5c3a21';
    m.fillRect(x - 5, y + h - 7, 2, 4);
    m.fillRect(x + w + 3, y + h - 7, 2, 4);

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
      m.fillRect(mid - half + 1, peakY + row, Math.max(2, Math.floor(half * 0.4)), 2);
      m.fillStyle = t.cDark;
      m.fillRect(mid, peakY + row, half, 2);
    }

    m.fillStyle = t.trim;
    m.fillRect(mid - Math.floor(w * 0.38), y + h - 10, Math.floor(w * 0.76), 2);
    m.fillStyle = '#090d1c';
    m.fillRect(mid - 9, y + h - 20, 18, 18);
    m.fillStyle = '#f59e0b';
    m.fillRect(mid - 6, y + h - 17, 12, 15);
    m.fillStyle = '#fde047';
    m.fillRect(mid - 4, y + h - 14, 8, 12);
    m.fillStyle = t.cHi;
    m.fillRect(mid - 10, y + h - 18, 4, 16);
    m.fillStyle = t.cDark;
    m.fillRect(mid + 6, y + h - 18, 4, 16);
    m.fillStyle = '#cbd5e1';
    m.fillRect(mid, y - 4, 2, 8);
    m.fillStyle = t.trim;
    m.fillRect(mid + 2, y - 4, 7, 4);
  }

  function drawStatueStatic(m, st) {
    const cx = st.cx;
    const baseY = st.y + st.h; // 568 -> socle occupe 543..568 (centré exactement sur cy=556)

    m.fillStyle = 'rgba(4, 7, 18, 0.55)';
    m.fillRect(cx - 22, baseY - 3, 44, 8);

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
    m.fillStyle = '#78350f';
    m.fillRect(cx - 8, baseY - 19, 16, 6);
    m.fillStyle = '#facc15';
    m.fillRect(cx - 7, baseY - 18, 14, 4);

    // Statue du Champion (centrée sur cx)
    const sy = baseY - 54;
    m.fillStyle = '#141c33';
    m.fillRect(cx - 10, sy + 12, 20, 18);
    m.fillRect(cx - 7, sy + 2, 14, 11);
    m.fillRect(cx - 14, sy + 13, 5, 11);
    m.fillRect(cx + 9, sy + 4, 4, 18);

    m.fillStyle = '#9aa8c7';
    m.fillRect(cx - 8, sy + 13, 16, 15);
    m.fillStyle = '#dce6fa';
    m.fillRect(cx - 7, sy + 13, 7, 13);
    m.fillStyle = '#647394';
    m.fillRect(cx + 2, sy + 14, 6, 14);

    m.fillStyle = '#b4c2e0';
    m.fillRect(cx - 5, sy + 3, 10, 9);
    m.fillStyle = '#eef4ff';
    m.fillRect(cx - 5, sy + 3, 5, 5);
    m.fillStyle = '#334155';
    m.fillRect(cx - 3, sy + 7, 6, 2);
    m.fillStyle = '#facc15';
    m.fillRect(cx - 2, sy, 4, 3);

    m.fillStyle = '#647394';
    m.fillRect(cx - 13, sy + 14, 4, 9);
    m.fillStyle = '#facc15';
    m.fillRect(cx - 12, sy + 16, 2, 4);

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

  // ==================== 6 ARCHITECTURES PIXEL ART 100 % DIFFÉRENTES & ORIENTATIONS VARIÉES ====================
  function drawSignPlate(m, cx, sy, text, accentColor, maxW) {
    const sw = Math.min(maxW, Math.max(54, text.length * 7 + 14));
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

    // Ombre portée au sol
    m.fillStyle = 'rgba(4, 7, 18, 0.52)';
    m.fillRect(x + 3, y + h - 3, w + 2, 10);

    // ------------------------------------------------------------------
    // 1. GRANDE SALLE D'ARCADE (Face néon rétro, double porte vitrée, auvent & borne lumineuse)
    // ------------------------------------------------------------------
    if (b.style === 'arcade') {
      // Toit terrasse rétro à corniche crénelée + néons cyan/rose
      m.fillStyle = '#070b18';
      m.fillRect(x - 4, y + 12, w + 8, 34);
      m.fillStyle = '#14204a';
      m.fillRect(x - 2, y + 14, w + 4, 30);
      m.fillStyle = '#1e326e';
      m.fillRect(x, y + 16, w, 12);
      // Fronton néon central surélevé
      m.fillStyle = '#070b18';
      m.fillRect(midX - 50, y - 4, 100, 24);
      m.fillStyle = '#1b295c';
      m.fillRect(midX - 48, y - 2, 96, 20);
      m.fillStyle = '#ff1b7c';
      m.fillRect(midX - 48, y - 2, 96, 2);
      m.fillStyle = '#38bdf8';
      m.fillRect(midX - 48, y + 16, 96, 2);
      // Pixels néon décoratifs (mini joystick + étoiles)
      m.fillStyle = '#facc15';
      m.fillRect(midX - 42, y + 4, 4, 4);
      m.fillRect(midX + 38, y + 4, 4, 4);
      m.fillStyle = '#ff1b7c';
      m.fillRect(midX - 41, y + 5, 2, 2);
      m.fillRect(midX + 39, y + 5, 2, 2);
      drawSignPlate(m, midX, y + 2, 'ARCADE', '#ff1b7c', 74);

      // Cheminée technique
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);

      // Bandeau lumineux horizontal sur le toit
      for (let nx = x + 4; nx < x + w - 8; nx += 10) {
        m.fillStyle = ((nx - x) / 10) % 3 === 0 ? '#ff1b7c' : (((nx - x) / 10) % 3 === 1 ? '#38bdf8' : '#facc15');
        m.fillRect(nx, y + 36, 6, 3);
      }

      // Façade sombre rétro-futuriste en briques bleu-nuit
      const wallY = y + 44;
      const wallH = h - 44;
      m.fillStyle = '#070b18';
      m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#1a254d';
      m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      m.fillStyle = '#25356b';
      for (let py = wallY + 6; py < y + h - 8; py += 6) {
        m.fillRect(x + 2, py, w - 4, 1);
      }
      // Pilastres néon cyan à gauche & droite
      m.fillStyle = '#38bdf8';
      m.fillRect(x + 4, wallY + 4, 3, wallH - 10);
      m.fillRect(x + w - 7, wallY + 4, 3, wallH - 10);

      // Grandes vitrines latérales illuminées (écrans arcade visibles)
      [x + 14, x + w - 54].forEach((vx) => {
        m.fillStyle = '#070b18';
        m.fillRect(vx, wallY + 14, 40, 34);
        m.fillStyle = '#0c1b3d';
        m.fillRect(vx + 2, wallY + 16, 36, 30);
        // Silhouettes de 2 bornes allumées dans la vitrine
        m.fillStyle = '#38bdf8';
        m.fillRect(vx + 6, wallY + 22, 10, 8);
        m.fillStyle = '#ff1b7c';
        m.fillRect(vx + 22, wallY + 22, 10, 8);
        m.fillStyle = '#1e2956';
        m.fillRect(vx + 5, wallY + 30, 12, 14);
        m.fillRect(vx + 21, wallY + 30, 12, 14);
        m.fillStyle = '#facc15';
        m.fillRect(vx + 8, wallY + 32, 6, 2);
        m.fillRect(vx + 24, wallY + 32, 6, 2);
      });

      // Auvent lumineux rayé bleu/rose au-dessus de la double porte vitrée
      const dx = midX - 24;
      const dy = y + h - 42;
      m.fillStyle = '#070b18';
      m.fillRect(dx - 8, dy - 10, 64, 11);
      for (let ax = dx - 6; ax < dx + 54; ax += 6) {
        m.fillStyle = ((ax - dx) / 6) % 2 === 0 ? '#ff1b7c' : '#38bdf8';
        m.fillRect(ax, dy - 8, 6, 7);
      }
      // Double porte vitrée lumineuse
      m.fillStyle = '#070b18';
      m.fillRect(dx, dy, 48, 40);
      m.fillStyle = '#38bdf8';
      m.fillRect(dx + 2, dy + 2, 20, 36);
      m.fillRect(dx + 26, dy + 2, 20, 36);
      m.fillStyle = '#bae6fd';
      m.fillRect(dx + 4, dy + 4, 8, 16);
      m.fillRect(dx + 28, dy + 4, 8, 16);
      m.fillStyle = '#facc15';
      m.fillRect(dx + 19, dy + 19, 2, 5);
      m.fillRect(dx + 27, dy + 19, 2, 5);

      // Borne arcade lumineuse posée en vitrine extérieure à droite de l'entrée
      const bx = x + w - 20;
      const by = y + h - 28;
      m.fillStyle = '#070b18';
      m.fillRect(bx, by, 14, 26);
      m.fillStyle = '#2563eb';
      m.fillRect(bx + 1, by + 1, 12, 24);
      m.fillStyle = '#ff1b7c';
      m.fillRect(bx + 2, by + 2, 10, 3);
      m.fillStyle = '#070b18';
      m.fillRect(bx + 2, by + 6, 10, 8);
      m.fillStyle = '#6ee71b';
      m.fillRect(bx + 3, by + 7, 8, 6);
      m.fillStyle = '#facc15';
      m.fillRect(bx + 4, by + 16, 2, 2);
      m.fillRect(bx + 8, by + 16, 2, 2);
      return;
    }

    // ------------------------------------------------------------------
    // 2. TOUR DES CLASSEMENTS (Vraie tour ronde/octogonale en pierre, plus haute + drapeaux + horloge/trophée)
    // ------------------------------------------------------------------
    if (b.style === 'tower') {
      // Flèche conique bleu nuit + étendard doré au sommet
      const spireTop = y - 10;
      const spireH = 44;
      for (let row = 0; row < spireH; row += 2) {
        const frac = row / spireH;
        const half = Math.max(2, Math.round(frac * 46));
        m.fillStyle = '#070b18';
        m.fillRect(midX - half - 2, spireTop + row, half * 2 + 4, 2);
        m.fillStyle = '#1b3878';
        m.fillRect(midX - half, spireTop + row, half * 2, 2);
        // Éclairage cylindrique gauche -> droite
        m.fillStyle = '#3b72d6';
        m.fillRect(midX - half + 2, spireTop + row, Math.max(2, Math.floor(half * 0.65)), 2);
        m.fillStyle = '#7db4ff';
        m.fillRect(midX - half + 3, spireTop + row, Math.max(1, Math.floor(half * 0.25)), 2);
        m.fillStyle = '#10214a';
        m.fillRect(midX + Math.floor(half * 0.35), spireTop + row, Math.max(2, Math.floor(half * 0.65)), 2);
      }
      // Drapeau/fanion doré au sommet de la tour
      m.fillStyle = '#cbd5e1';
      m.fillRect(midX - 1, spireTop - 12, 2, 14);
      m.fillStyle = '#facc15';
      m.fillRect(midX + 1, spireTop - 12, 13, 6);
      m.fillStyle = '#fef08a';
      m.fillRect(midX + 1, spireTop - 11, 8, 2);
      m.fillStyle = '#ff1b7c';
      m.fillRect(midX + 4, spireTop - 10, 3, 2);

      // Créneaux / chemin de ronde octogonal
      const crY = spireTop + spireH;
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 46, crY, 92, 14);
      m.fillStyle = '#6f7fa1';
      m.fillRect(midX - 44, crY + 2, 88, 10);
      for (let cx = midX - 44; cx <= midX + 34; cx += 16) {
        m.fillStyle = '#9aaed6';
        m.fillRect(cx, crY - 4, 10, 6);
        m.fillStyle = '#090d1c';
        m.fillRect(cx - 1, crY - 5, 12, 1);
      }

      // Corps cylindrique/octogonal en pierre taillée (ombre sur côtés, lumière au centre-gauche)
      const bodyY = crY + 12;
      const bodyH = (y + h) - bodyY;
      const rad = 40;
      m.fillStyle = '#090d1c';
      m.fillRect(midX - rad - 2, bodyY, rad * 2 + 4, bodyH);
      // Bande sombre droite, moyenne centre, claire gauche -> effet tour ronde/octogonale !
      m.fillStyle = '#4a5775';
      m.fillRect(midX - rad, bodyY, rad * 2, bodyH - 2);
      m.fillStyle = '#6f80a6';
      m.fillRect(midX - rad + 8, bodyY, rad * 2 - 22, bodyH - 2);
      m.fillStyle = '#98abd4';
      m.fillRect(midX - rad + 14, bodyY, 22, bodyH - 2);
      m.fillStyle = '#303b54';
      m.fillRect(midX + rad - 14, bodyY, 14, bodyH - 2);

      // Joints de pierres de taille
      m.fillStyle = '#252f47';
      for (let py = bodyY + 8; py < y + h - 8; py += 8) {
        m.fillRect(midX - rad, py, rad * 2, 1);
        const sh = ((py - bodyY) / 8) % 2 === 0 ? 0 : 8;
        for (let px = midX - rad + 8 + sh; px < midX + rad - 6; px += 16) {
          m.fillRect(px, py - 7, 1, 7);
        }
      }

      // Grande Horloge / Emblème Trophée doré sur le haut de la tour
      const clkY = bodyY + 18;
      m.fillStyle = '#090d1c';
      m.fillRect(midX - 13, clkY - 13, 26, 26);
      m.fillStyle = '#facc15';
      m.fillRect(midX - 11, clkY - 11, 22, 22);
      m.fillStyle = '#101b3d';
      m.fillRect(midX - 9, clkY - 9, 18, 18);
      m.fillStyle = '#fef08a';
      m.fillRect(midX - 1, clkY - 7, 2, 8); // Aiguille 12h
      m.fillRect(midX, clkY - 1, 6, 2);     // Aiguille 3h
      m.fillStyle = '#ff1b7c';
      m.fillRect(midX - 1, clkY - 1, 2, 2);

      // Deux petits drapeaux latéraux flottants
      [midX - rad - 10, midX + rad + 2].forEach((fx) => {
        m.fillStyle = '#1c120b';
        m.fillRect(fx, bodyY + 10, 10, 2);
        m.fillStyle = '#dc2626';
        m.fillRect(fx + 1, bodyY + 12, 8, 14);
        m.fillStyle = '#facc15';
        m.fillRect(fx + 3, bodyY + 15, 4, 6);
      });

      // Porte ogivale en bois massif + marches
      const dw = 24;
      const dh = 28;
      const dx = midX - 12;
      const dy = y + h - dh - 2;
      m.fillStyle = '#090d1c';
      m.fillRect(dx - 2, dy - 2, dw + 4, dh + 3);
      m.fillStyle = '#3d2514';
      m.fillRect(dx, dy, dw, dh);
      m.fillStyle = '#6e4324';
      m.fillRect(dx + 2, dy + 2, dw - 4, dh - 3);
      m.fillStyle = '#facc15';
      m.fillRect(dx + 8, dy + 5, 8, 6);
      m.fillStyle = '#fef9c3';
      m.fillRect(dx + 10, dy + 6, 4, 3);
      m.fillStyle = '#9aaad0';
      m.fillRect(dx - 5, y + h - 2, dw + 10, 4);

      drawSignPlate(m, midX, bodyY + 34, 'CLASSEMENT', '#facc15', 86);
      return;
    }

    // ------------------------------------------------------------------
    // 3. PANTHÉON DES TROPHÉES (Petit temple en pierre à fronton triangulaire, colonnes dorées & marches)
    // ------------------------------------------------------------------
    if (b.style === 'pantheon') {
      // Grand fronton triangulaire grec en marbre + bordure dorée
      const pedTop = y + 4;
      const pedH = 34;
      for (let row = 0; row < pedH; row += 2) {
        const frac = row / pedH;
        const half = Math.max(8, Math.round(frac * (w / 2 + 4)));
        m.fillStyle = '#090d1c';
        m.fillRect(midX - half - 2, pedTop + row, half * 2 + 4, 2);
        m.fillStyle = row < 4 || row >= pedH - 4 ? '#facc15' : '#9aa8c7';
        m.fillRect(midX - half, pedTop + row, half * 2, 2);
        if (row >= 6 && row < pedH - 6) {
          m.fillStyle = '#3b4a70';
          m.fillRect(midX - Math.max(2, half - 10), pedTop + row, Math.max(4, (half - 10) * 2), 2);
        }
      }
      // Coupe dorée sculptée au centre du fronton
      m.fillStyle = '#fde047';
      m.fillRect(midX - 6, pedTop + 14, 12, 8);
      m.fillRect(midX - 2, pedTop + 22, 4, 4);
      m.fillRect(midX - 7, pedTop + 26, 14, 2);
      m.fillStyle = '#ffffff';
      m.fillRect(midX - 4, pedTop + 15, 3, 4);

      // Architrave en marbre
      const archY = pedTop + pedH;
      m.fillStyle = '#090d1c';
      m.fillRect(x - 4, archY, w + 8, 12);
      m.fillStyle = '#cbd5e1';
      m.fillRect(x - 2, archY + 2, w + 4, 8);
      m.fillStyle = '#facc15';
      m.fillRect(x - 2, archY + 2, w + 4, 2);

      // Fond du sanctuaire (en retrait sombre derrière les colonnes)
      const colTop = archY + 12;
      const colH = (y + h - 14) - colTop;
      m.fillStyle = '#090d1c';
      m.fillRect(x + 8, colTop, w - 16, colH);
      m.fillStyle = '#253154';
      m.fillRect(x + 10, colTop, w - 20, colH);

      // Portail central doré lumineux
      m.fillStyle = '#78350f';
      m.fillRect(midX - 18, colTop + 14, 36, colH - 14);
      m.fillStyle = '#f59e0b';
      m.fillRect(midX - 14, colTop + 18, 28, colH - 18);
      m.fillStyle = '#fde047';
      m.fillRect(midX - 10, colTop + 22, 20, colH - 22);
      m.fillStyle = '#fef9c3';
      m.fillRect(midX - 4, colTop + 24, 8, 12);

      // 6 Colonnes grecques cannelées à chapiteaux dorés
      const colXs = [x + 12, x + 36, x + 60, x + w - 72, x + w - 48, x + w - 24];
      colXs.forEach((cx) => {
        m.fillStyle = '#090d1c';
        m.fillRect(cx - 1, colTop, 14, colH);
        m.fillStyle = '#cbd5e1';
        m.fillRect(cx, colTop + 4, 12, colH - 8);
        m.fillStyle = '#f8fafc';
        m.fillRect(cx + 2, colTop + 4, 4, colH - 8);
        m.fillStyle = '#7b8db0';
        m.fillRect(cx + 9, colTop + 4, 3, colH - 8);
        // Chapiteau & base dorés
        m.fillStyle = '#facc15';
        m.fillRect(cx - 2, colTop, 16, 4);
        m.fillRect(cx - 2, colTop + colH - 4, 16, 4);
      });

      // Escalier monumental à 3 marches en pierre
      const stY = y + h - 14;
      m.fillStyle = '#090d1c';
      m.fillRect(x + 2, stY, w - 4, 16);
      m.fillStyle = '#cbd5e1';
      m.fillRect(x + 8, stY + 1, w - 16, 4);
      m.fillStyle = '#9aa8c7';
      m.fillRect(x + 4, stY + 6, w - 8, 4);
      m.fillStyle = '#6f7fa1';
      m.fillRect(x, stY + 11, w, 4);

      drawSignPlate(m, midX, archY - 1, 'TROPHEES', '#facc15', 78);
      return;
    }

    // ------------------------------------------------------------------
    // 4. ATELIER AVATAR (Maisonnette d'artisan orientée de PROFIL DROIT : grande verrière, porte Est, mannequin)
    // ------------------------------------------------------------------
    if (b.style === 'cottage') {
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);

      // Toit en ardoise/bordeaux asymétrique vu de profil (pignon à droite face Est !)
      const roofH = 44;
      for (let i = 0; i < roofH; i += 2) {
        const frac = i / roofH;
        const leftShift = Math.round((1 - frac) * 10);
        const rightEdge = x + w - 16 + Math.round(frac * 20);
        const rx = x - 4 + leftShift;
        const rw = rightEdge - rx;
        m.fillStyle = '#090d1c';
        m.fillRect(rx - 2, y + i, rw + 4, 2);
        m.fillStyle = i < 6 ? '#ff7d91' : (i % 6 === 0 ? '#661725' : '#a82c40');
        m.fillRect(rx, y + i, rw, 2);
        if (i >= 8 && i % 6 === 2) {
          for (let tx = rx + 4; tx < rx + rw - 10; tx += 10) {
            m.fillStyle = '#cc3d54';
            m.fillRect(tx, y + i, 7, 3);
          }
        }
      }
      // Grande verrière d'atelier lumineuse intégrée dans la pente du toit
      m.fillStyle = '#090d1c';
      m.fillRect(x + 26, y + 12, 48, 22);
      m.fillStyle = '#38bdf8';
      m.fillRect(x + 28, y + 14, 44, 18);
      m.fillStyle = '#bae6fd';
      m.fillRect(x + 30, y + 15, 16, 10);
      m.fillStyle = '#fde047';
      m.fillRect(x + 48, y + 20, 22, 10);
      // Montants de la verrière
      m.fillStyle = '#1e293b';
      m.fillRect(x + 42, y + 14, 2, 18);
      m.fillRect(x + 56, y + 14, 2, 18);
      m.fillRect(x + 28, y + 22, 44, 2);

      // Murs en bois & crépi crème (mur long face Sud + pignon façade Est)
      const wallY = y + roofH - 2;
      const wallH = h - (roofH - 2);
      m.fillStyle = '#090d1c';
      m.fillRect(x, wallY, w, wallH);
      // Côté long (gauche)
      m.fillStyle = '#d9be9c';
      m.fillRect(x + 2, wallY + 2, w - 42, wallH - 4);
      // Pignon Est (droite, légèrement plus clair pour marquer l'angle de profil)
      m.fillStyle = '#ebd4b5';
      m.fillRect(x + w - 40, wallY + 2, 38, wallH - 4);
      // Poutre d'angle bois sombre
      m.fillStyle = '#5c3c24';
      m.fillRect(x + w - 42, wallY + 2, 4, wallH - 4);
      m.fillRect(x + 2, wallY + 2, 4, wallH - 4);
      m.fillRect(x + w - 6, wallY + 2, 4, wallH - 4);
      // Soubassement pierre
      m.fillStyle = '#475569';
      m.fillRect(x + 2, y + h - 10, w - 4, 8);

      // Grande baie vitrée d'artisan sur le mur long (avec tissus colorés visibles)
      m.fillStyle = '#090d1c';
      m.fillRect(x + 14, wallY + 12, 66, 26);
      m.fillStyle = '#f59e0b';
      m.fillRect(x + 16, wallY + 14, 62, 22);
      m.fillStyle = '#fef08a';
      m.fillRect(x + 18, wallY + 16, 26, 16);
      // Bobines & tissus colorés visibles derrière la vitre
      m.fillStyle = '#ff1b7c';
      m.fillRect(x + 48, wallY + 22, 8, 12);
      m.fillStyle = '#38bdf8';
      m.fillRect(x + 58, wallY + 20, 8, 14);
      m.fillStyle = '#4ade80';
      m.fillRect(x + 68, wallY + 23, 7, 11);
      m.fillStyle = '#3b2416';
      m.fillRect(x + 45, wallY + 14, 2, 22);

      // Porte d'entrée de l'atelier sur la façade EST (profil droit) + petit auvent
      const dx = x + w - 32;
      const dy = y + h - 32;
      m.fillStyle = '#090d1c';
      m.fillRect(dx - 3, dy - 7, 26, 6);
      m.fillStyle = '#a82c40';
      m.fillRect(dx - 2, dy - 6, 24, 4);
      m.fillStyle = '#090d1c';
      m.fillRect(dx, dy, 20, 30);
      m.fillStyle = '#75492c';
      m.fillRect(dx + 2, dy + 2, 16, 26);
      m.fillStyle = '#fde047';
      m.fillRect(dx + 5, dy + 5, 10, 9);
      m.fillStyle = '#facc15';
      m.fillRect(dx + 14, dy + 17, 2, 3);

      // Mannequin d'artisan en bois posé juste devant la façade Est
      const mx = x + w + 3;
      const my = y + h - 22;
      m.fillStyle = '#090d1c';
      m.fillRect(mx + 3, my + 12, 4, 10);
      m.fillRect(mx, my + 4, 10, 9);
      m.fillRect(mx + 3, my, 4, 4);
      m.fillStyle = '#c4966a';
      m.fillRect(mx + 4, my + 1, 2, 3);
      m.fillRect(mx + 4, my + 13, 2, 8);
      m.fillStyle = '#ec4899';
      m.fillRect(mx + 1, my + 5, 8, 7);
      m.fillStyle = '#facc15';
      m.fillRect(mx + 1, my + 10, 8, 2);

      drawSignPlate(m, x + 54, wallY - 8, 'ATELIER', '#fb7185', 66);
      return;
    }

    // ------------------------------------------------------------------
    // 5. BOUTIQUE D'ARCADA (Échoppe avec grand auvent rayé, vitrine d'objets pixel art & caisses extérieures)
    // ------------------------------------------------------------------
    if (b.style === 'shop') {
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);

      // Toit émeraude en pente douce avec lucarne enseigne
      const roofH = 34;
      for (let i = 0; i < roofH; i += 2) {
        const inset = Math.round((1 - i / roofH) * 16);
        m.fillStyle = '#090d1c';
        m.fillRect(x - 6 + inset, y + i, w + 12 - inset * 2, 2);
        m.fillStyle = i < 4 ? '#5ee0ab' : (i % 6 === 0 ? '#0f4732' : '#1b7554');
        m.fillRect(x - 4 + inset, y + i, w + 8 - inset * 2, 2);
      }

      // Façade bois chaud d'échoppe
      const wallY = y + roofH - 2;
      const wallH = h - (roofH - 2);
      m.fillStyle = '#090d1c';
      m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#d4b895';
      m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      m.fillStyle = '#755b3e';
      m.fillRect(x + 2, wallY + 2, 5, wallH - 4);
      m.fillRect(x + w - 7, wallY + 2, 5, wallH - 4);

      // Grand auvent rayé rouge & crème couvrant toute la devanture
      const awnY = wallY + 6;
      m.fillStyle = '#090d1c';
      m.fillRect(x + 6, awnY - 1, w - 12, 13);
      for (let ax = x + 8; ax < x + w - 10; ax += 8) {
        const isRed = ((ax - x) / 8) % 2 === 0;
        m.fillStyle = isRed ? '#dc2626' : '#fef3c7';
        m.fillRect(ax, awnY, 8, 10);
        m.fillStyle = isRed ? '#991b1b' : '#e5d4a1';
        m.fillRect(ax, awnY + 8, 8, 3);
      }

      // Vitrine gauche illuminée d'objets pixel art (épée, potion, étoile/Arcoin)
      const vx = x + 12;
      const vy = wallY + 22;
      m.fillStyle = '#090d1c';
      m.fillRect(vx, vy, 46, 24);
      m.fillStyle = '#14264f';
      m.fillRect(vx + 2, vy + 2, 42, 20);
      m.fillStyle = 'rgba(254, 240, 138, 0.22)';
      m.fillRect(vx + 2, vy + 2, 42, 10);
      // Étagère & 3 objets pixel art
      m.fillStyle = '#784c2d';
      m.fillRect(vx + 3, vy + 16, 40, 3);
      m.fillStyle = '#facc15'; // Arcoin / Couronne
      m.fillRect(vx + 7, vy + 9, 6, 6);
      m.fillStyle = '#ff1b7c'; // Potion
      m.fillRect(vx + 20, vy + 10, 5, 5);
      m.fillStyle = '#cbd5e1';
      m.fillRect(vx + 21, vy + 8, 3, 2);
      m.fillStyle = '#38bdf8'; // Gemme
      m.fillRect(vx + 32, vy + 9, 6, 6);
      m.fillStyle = '#e0f2fe';
      m.fillRect(vx + 33, vy + 10, 2, 2);

      // Porte centrale d'échoppe
      const dx = midX - 11;
      const dy = y + h - 30;
      m.fillStyle = '#090d1c';
      m.fillRect(dx, dy, 22, 29);
      m.fillStyle = '#6e4324';
      m.fillRect(dx + 2, dy + 2, 18, 26);
      m.fillStyle = '#fde047';
      m.fillRect(dx + 5, dy + 5, 12, 10);
      m.fillStyle = '#facc15';
      m.fillRect(dx + 15, dy + 18, 2, 3);

      // Étals & caisses extérieures de marchandises côté droit
      const cx = x + w - 54;
      const cy = wallY + 24;
      m.fillStyle = '#090d1c';
      m.fillRect(cx, cy, 42, 22);
      m.fillStyle = '#14264f';
      m.fillRect(cx + 2, cy + 2, 38, 18);
      m.fillStyle = '#4ade80';
      m.fillRect(cx + 6, cy + 9, 7, 7);
      m.fillStyle = '#facc15';
      m.fillRect(cx + 18, cy + 8, 7, 8);
      m.fillStyle = '#c084fc';
      m.fillRect(cx + 29, cy + 10, 6, 6);

      // Caisse en bois remplie de pommes/objets devant la boutique à droite
      m.fillStyle = '#090d1c';
      m.fillRect(x + w - 22, y + h - 14, 18, 13);
      m.fillStyle = '#9c663e';
      m.fillRect(x + w - 20, y + h - 12, 14, 9);
      m.fillStyle = '#ef4444';
      m.fillRect(x + w - 19, y + h - 15, 4, 4);
      m.fillStyle = '#facc15';
      m.fillRect(x + w - 14, y + h - 15, 4, 4);
      m.fillStyle = '#4ade80';
      m.fillRect(x + w - 10, y + h - 14, 3, 3);

      drawSignPlate(m, midX, y + 12, 'BOUTIQUE', '#4ade80', 76);
      return;
    }

    // ------------------------------------------------------------------
    // 6. TAVERNE « LE PIXEL D'OR » (Bâtiment chaleureux en L / orienté côté, toit en bois, tonneaux, enseigne chope)
    // ------------------------------------------------------------------
    if (b.style === 'tavern') {
      if (b.chimney) drawChimney(m, x + b.chimney.ox, y + b.chimney.oy);

      // Aile principale haute à gauche/centre + aile basse en L à droite
      const mainW = 112;
      const roofH = 44;
      for (let i = 0; i < roofH; i += 2) {
        const inset = Math.round((1 - i / roofH) * 18);
        m.fillStyle = '#090d1c';
        m.fillRect(x - 4 + inset, y + i, mainW + 8 - inset * 2, 2);
        m.fillStyle = i < 4 ? '#d98448' : (i % 6 === 0 ? '#4a2310' : '#7a3c1c');
        m.fillRect(x - 2 + inset, y + i, mainW + 4 - inset * 2, 2);
        if (i >= 6 && i % 6 === 2) {
          for (let tx = x + 4 + inset; tx < x + mainW - inset - 8; tx += 10) {
            m.fillStyle = '#9e5227';
            m.fillRect(tx, y + i, 8, 3);
          }
        }
      }
      // Toit en appentis de l'aile Est en L (plus bas, profil bois chaleureux)
      const wingX = x + mainW - 4;
      const wingW = w - mainW + 4;
      for (let i = 0; i < 26; i += 2) {
        m.fillStyle = '#090d1c';
        m.fillRect(wingX, y + 20 + i, wingW + 6, 2);
        m.fillStyle = i < 4 ? '#d98448' : (i % 6 === 0 ? '#4a2310' : '#8a4622');
        m.fillRect(wingX, y + 20 + i, wingW + 4, 2);
      }

      // Murs colombages chauds + soubassement pierres
      const wallY = y + roofH - 2;
      const wallH = h - (roofH - 2);
      m.fillStyle = '#090d1c';
      m.fillRect(x, wallY, w, wallH);
      m.fillStyle = '#cca982';
      m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
      // Colombages croisés typiques de taverne
      m.fillStyle = '#57361e';
      m.fillRect(x + 2, wallY + 2, 6, wallH - 4);
      m.fillRect(x + mainW - 6, wallY + 2, 6, wallH - 4);
      m.fillRect(x + w - 8, wallY + 2, 6, wallH - 4);
      m.fillRect(x + 2, wallY + 22, w - 4, 4);
      // Soubassement pierres
      m.fillStyle = '#334155';
      m.fillRect(x + 2, y + h - 10, w - 4, 8);

      // Fenêtres ambrées chaleureuses avec volets & jardinières
      [[x + 14, wallY + 12], [x + mainW + 10, wallY + 14]].forEach(([wx, wy]) => {
        m.fillStyle = 'rgba(251, 191, 36, 0.18)';
        m.fillRect(wx - 4, wy - 4, 32, 24);
        m.fillStyle = '#4a2310';
        m.fillRect(wx - 4, wy, 4, 16);
        m.fillRect(wx + 24, wy, 4, 16);
        m.fillStyle = '#090d1c';
        m.fillRect(wx - 1, wy - 1, 26, 18);
        m.fillStyle = '#f59e0b';
        m.fillRect(wx, wy, 24, 16);
        m.fillStyle = '#fde047';
        m.fillRect(wx + 2, wy + 2, 20, 11);
        m.fillStyle = '#fef9c3';
        m.fillRect(wx + 3, wy + 3, 7, 5);
        m.fillStyle = '#3b2416';
        m.fillRect(wx + 11, wy, 2, 16);
        m.fillRect(wx, wy + 8, 24, 2);
      });

      // Porte d'entrée vers la terrasse (avec tonneaux à côté)
      const dx = x + 56;
      const dy = y + h - 30;
      m.fillStyle = '#090d1c';
      m.fillRect(dx - 5, dy - 7, 36, 7);
      m.fillStyle = '#7a3c1c';
      m.fillRect(dx - 4, dy - 6, 34, 5);
      m.fillStyle = '#090d1c';
      m.fillRect(dx, dy, 26, 29);
      m.fillStyle = '#5c3318';
      m.fillRect(dx + 2, dy + 2, 22, 26);
      m.fillStyle = '#f59e0b';
      m.fillRect(dx + 6, dy + 5, 14, 9);
      m.fillStyle = '#fef08a';
      m.fillRect(dx + 8, dy + 6, 10, 6);

      // Potence & enseigne chope dorée suspendue côté Ouest (visible depuis la rue Est)
      m.fillStyle = '#1c1008';
      m.fillRect(x - 12, wallY + 10, 14, 2);
      m.fillRect(x - 13, wallY + 12, 11, 13);
      m.fillStyle = '#92400e';
      m.fillRect(x - 12, wallY + 13, 9, 11);
      m.fillStyle = '#facc15';
      m.fillRect(x - 10, wallY + 16, 5, 6);
      m.fillStyle = '#fef9c3';
      m.fillRect(x - 10, wallY + 15, 5, 2);

      // Deux tonneaux en bois collés au mur de la Taverne
      [x + 12, x + 24].forEach((bx) => {
        const by = y + h - 14;
        m.fillStyle = '#090d1c';
        m.fillRect(bx, by, 10, 13);
        m.fillStyle = '#855330';
        m.fillRect(bx + 1, by + 1, 8, 11);
        m.fillStyle = '#334155';
        m.fillRect(bx + 1, by + 4, 8, 2);
        m.fillRect(bx + 1, by + 9, 8, 2);
      });

      drawSignPlate(m, x + Math.floor(mainW / 2), y + roofH - 12, 'TAVERNE', '#fbbf24', 76);
    }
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

  // ==================== PODIUM TOP 3 + GRAND TROPHÉE DORÉ ====================
  function drawPodiumBaseStatic(m) {
    const px = PODIUM.x;
    const py = PODIUM.y;
    const pw = PODIUM.w;

    m.fillStyle = 'rgba(4, 7, 18, 0.56)';
    m.fillRect(px - 4, py + 46, pw + 8, 11);

    m.fillStyle = '#11182d';
    m.fillRect(px, py + 36, pw, 18);
    m.fillStyle = '#3f4f75';
    m.fillRect(px + 2, py + 38, pw - 4, 14);
    m.fillStyle = '#6074a3';
    m.fillRect(px + 3, py + 38, pw - 6, 2);

    // Marche #2 (Argent)
    m.fillStyle = '#182238';
    m.fillRect(px + 12, py + 18, 56, 22);
    m.fillStyle = '#94a3b8';
    m.fillRect(px + 14, py + 20, 52, 18);
    m.fillStyle = '#e2e8f0';
    m.fillRect(px + 14, py + 20, 52, 3);

    // Marche #1 (Or)
    m.fillStyle = '#3d1e05';
    m.fillRect(px + 86, py + 8, 68, 32);
    m.fillStyle = '#d97706';
    m.fillRect(px + 88, py + 10, 64, 28);
    m.fillStyle = '#fde047';
    m.fillRect(px + 88, py + 10, 64, 4);

    // Marche #3 (Bronze)
    m.fillStyle = '#2b1507';
    m.fillRect(px + 172, py + 22, 56, 18);
    m.fillStyle = '#9a4d22';
    m.fillRect(px + 174, py + 24, 52, 14);
    m.fillStyle = '#e69863';
    m.fillRect(px + 174, py + 24, 52, 3);

    // Colonnette + Grand Trophée Doré
    const tx = px + 120;
    const ty = py - 20;
    m.fillStyle = '#12182b';
    m.fillRect(tx - 11, ty + 14, 22, 16);
    m.fillStyle = '#4c5c85';
    m.fillRect(tx - 9, ty + 16, 18, 12);
    m.fillStyle = '#8598c4';
    m.fillRect(tx - 9, ty + 16, 18, 2);

    m.fillStyle = '#2e1603';
    m.fillRect(tx - 14, ty - 14, 28, 16);
    m.fillRect(tx - 10, ty - 18, 20, 18);
    m.fillRect(tx - 5, ty, 10, 8);
    m.fillRect(tx - 9, ty + 8, 18, 6);

    m.fillStyle = '#d97706';
    m.fillRect(tx - 13, ty - 12, 4, 10);
    m.fillRect(tx + 9, ty - 12, 4, 10);
    m.fillStyle = '#0f172a';
    m.fillRect(tx - 11, ty - 10, 2, 6);
    m.fillRect(tx + 9, ty - 10, 2, 6);

    m.fillStyle = '#d97706';
    m.fillRect(tx - 9, ty - 17, 18, 16);
    m.fillStyle = '#facc15';
    m.fillRect(tx - 8, ty - 16, 14, 13);
    m.fillStyle = '#fef08a';
    m.fillRect(tx - 7, ty - 16, 5, 11);
    m.fillStyle = '#ffffff';
    m.fillRect(tx - 6, ty - 15, 2, 6);
    m.fillStyle = '#ff1b7c';
    m.fillRect(tx - 2, ty - 12, 4, 4);
    m.fillStyle = '#fbcfe8';
    m.fillRect(tx - 1, ty - 11, 2, 2);

    m.fillStyle = '#facc15';
    m.fillRect(tx - 3, ty, 6, 8);
    m.fillStyle = '#fef08a';
    m.fillRect(tx - 2, ty, 2, 7);
    m.fillStyle = '#b45309';
    m.fillRect(tx - 8, ty + 9, 16, 4);
    m.fillStyle = '#facc15';
    m.fillRect(tx - 7, ty + 9, 14, 2);

    m.font = 'bold 9px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillStyle = '#0b1026';
    m.fillText('2', px + 40, py + 33);
    m.fillText('1', px + 120, py + 27);
    m.fillText('3', px + 200, py + 34);

    m.fillStyle = '#090e21';
    m.fillRect(px + 68, py + 41, 104, 10);
    m.fillStyle = '#facc15';
    m.font = 'bold 6px Silkscreen, monospace';
    m.fillText('TOP 3 MONDIAL', px + pw / 2, py + 48);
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
      // Panneau directionnel en bois en croix (flèches gauche + droite + poteau central)
      const x = ap.x, y = ap.y;
      m.fillStyle = 'rgba(0,0,0,0.46)';
      m.fillRect(x + 5, y + 20, 12, 3);
      // Poteau central
      m.fillStyle = '#1c1008';
      m.fillRect(x + 9, y + 1, 4, 21);
      m.fillStyle = '#75492b';
      m.fillRect(x + 10, y + 2, 2, 19);
      // Flèche haute pointant à droite
      m.fillStyle = '#1c1008';
      m.fillRect(x + 3, y + 3, 16, 6);
      m.fillRect(x + 19, y + 4, 2, 4);
      m.fillRect(x + 21, y + 5, 1, 2);
      m.fillStyle = '#b57b4c';
      m.fillRect(x + 4, y + 4, 15, 4);
      m.fillRect(x + 19, y + 5, 1, 2);
      m.fillStyle = '#e0b082';
      m.fillRect(x + 5, y + 5, 10, 1);
      // Flèche basse pointant à gauche
      m.fillStyle = '#1c1008';
      m.fillRect(x + 3, y + 10, 16, 6);
      m.fillRect(x + 1, y + 11, 2, 4);
      m.fillRect(x, y + 12, 1, 2);
      m.fillStyle = '#996339';
      m.fillRect(x + 3, y + 11, 15, 4);
      m.fillRect(x + 2, y + 12, 1, 2);
      m.fillStyle = '#d4a679';
      m.fillRect(x + 6, y + 12, 9, 1);
    }
  }

  // ==================== ARBRES VARIÉS & LAMPADAIRES ====================
  function drawTree(c, t) {
    const x = t.x;
    const y = t.y;

    c.fillStyle = 'rgba(4, 8, 18, 0.48)';
    c.fillRect(x + 4, y + 31, 26, 7);
    c.fillRect(x + 7, y + 30, 20, 9);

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

  // ==================== RENDU FAUNE DISCRÈTE (POISSONS, GRENOUILLES, OISEAUX) ====================
  function drawFishAndRipples(c) {
    // Ronds dans l'eau
    for (let i = 0; i < waterRipples.length; i++) {
      const rp = waterRipples[i];
      const prog = 1 - rp.life / rp.maxLife;
      const rad = Math.round(2 + prog * 6);
      const rx = Math.round(rp.x);
      const ry = Math.round(rp.y);
      c.fillStyle = `rgba(186, 230, 253, ${((1 - prog) * 0.55).toFixed(2)})`;
      c.fillRect(rx - rad, ry - Math.round(rad * 0.5), rad * 2, 1);
      c.fillRect(rx - rad, ry + Math.round(rad * 0.5), rad * 2, 1);
      c.fillRect(rx - rad, ry - Math.round(rad * 0.5), 1, rad);
      c.fillRect(rx + rad, ry - Math.round(rad * 0.5), 1, rad);
    }

    // Poissons sous la surface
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
      // Queue oscillante
      const tailY = f.vy > 0 ? fy - 4 : fy + 2;
      c.fillRect(fx - 1 + wag, tailY, 2, 2);
      c.globalAlpha = 1;
    }
  }

  function drawFrogs(c) {
    for (let i = 0; i < frogs.length; i++) {
      const fr = frogs[i];
      const fx = Math.round(fr.x);
      const fy = Math.round(fr.y - fr.hopZ);
      if (fx < cam.x - 12 || fx > cam.x + cam.viewW + 12 || fy < cam.y - 12 || fy > cam.y + cam.viewH + 12) continue;
      if (fr.hopZ > 0.5) {
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(Math.round(fr.x) - 2, Math.round(fr.y) + 1, 4, 2);
      }
      c.fillStyle = '#092418';
      c.fillRect(fx - 3, fy - 2, 6, 4);
      c.fillStyle = '#22c55e';
      c.fillRect(fx - 2, fy - 1, 4, 3);
      c.fillStyle = '#86efac';
      c.fillRect(fx - 1, fy - 1, 2, 1);
      // Yeux dorés
      c.fillStyle = '#fde047';
      c.fillRect(fr.facing > 0 ? fx : fx - 2, fy - 2, 2, 1);
    }
  }

  function drawBirds(c) {
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      if (bx < cam.x - 16 || bx > cam.x + cam.viewW + 16 || by < cam.y - 16 || by > cam.y + cam.viewH + 16) continue;
      const flap = b.state === 'flying' ? (Math.sin(b.wingPhase) > 0 ? -2 : 1) : 0;
      c.fillStyle = '#090d1c';
      c.fillRect(bx - 3, by - 2, 6, 4);
      c.fillStyle = b.pal.body;
      c.fillRect(bx - 2, by - 1, 4, 2);
      c.fillStyle = b.pal.belly;
      c.fillRect(bx - 1, by, 2, 1);
      // Ailes
      c.fillStyle = b.pal.wing;
      if (b.state === 'flying') {
        c.fillRect(bx - 4, by - 1 + flap, 2, 2);
        c.fillRect(bx + 2, by - 1 + flap, 2, 2);
      } else {
        c.fillRect(bx - 1, by - 1, 2, 1);
      }
      // Bec
      c.fillStyle = '#facc15';
      c.fillRect(b.facing >= 0 ? bx + 2 : bx - 3, by - 1, 1, 1);
    }
  }

  // ==================== SPRITE RPG 16-BIT 4 DIRECTIONS × 4 FRAMES ====================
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
    const faceSign = dir === 'left' ? -1 : 1;
    const step4 = (!seated && isWalking) ? (Math.floor(walkFrame) & 3) : 0;
    const bob = (step4 === 1 || step4 === 3) ? -1 : 0;

    if (!seated) {
      c.fillStyle = 'rgba(0, 0, 0, 0.45)';
      c.fillRect(x + 3, y + 20, 10, 3);
      c.fillRect(x + 4, y + 19, 8, 4);
    }

    if (isSide) {
      const stride = step4 === 1 ? 2 : (step4 === 3 ? -2 : 0);
      const backLegX = x + 6 - stride * faceSign;
      const frontLegX = x + 6 + stride * faceSign;
      const capeBackX = dir === 'right' ? x + 1 : x + 9;

      if (cfg.outfit === 2) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(capeBackX, y + 11 + bob, 6, 9);
        c.fillStyle = out.sh;
        c.fillRect(capeBackX + 1, y + 12 + bob, 4, 7);
      }

      const backArmX = x + 6 - stride * faceSign;
      c.fillStyle = '#0b0e1d';
      c.fillRect(backArmX, y + 11 + bob, 4, 6);
      c.fillStyle = out.sh;
      c.fillRect(backArmX + 1, y + 12 + bob, 2, 2);
      c.fillStyle = skin.sh;
      c.fillRect(backArmX + 1, y + 14 + bob, 2, 2);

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

      const frontArmX = x + 6 + stride * faceSign;
      c.fillStyle = '#0b0e1d';
      c.fillRect(frontArmX, y + 11 + bob, 4, 6);
      c.fillStyle = out.hi;
      c.fillRect(frontArmX + 1, y + 12 + bob, 2, 2);
      c.fillStyle = skin.base;
      c.fillRect(frontArmX + 1, y + 14 + bob, 2, 2);

      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 3, y + 2 + bob, 10, 9);
      c.fillRect(x + 4, y + 1 + bob, 8, 11);
      c.fillStyle = skin.base;
      c.fillRect(x + 4, y + 2 + bob, 8, 8);
      c.fillStyle = skin.hi;
      c.fillRect(dir === 'right' ? x + 7 : x + 4, y + 3 + bob, 5, 3);
      c.fillStyle = skin.sh;
      c.fillRect(x + 4, y + 9 + bob, 8, 1);

      const eyeX = dir === 'right' ? x + 9 : x + 5;
      c.fillStyle = '#0f172a';
      c.fillRect(eyeX, y + 6 + bob, 2, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(dir === 'right' ? eyeX + 1 : eyeX, y + 6 + bob, 1, 1);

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
      const isBack = dir === 'up';
      const leftFootY = step4 === 1 ? -1 : (step4 === 3 ? 1 : 0);
      const rightFootY = step4 === 3 ? -1 : (step4 === 1 ? 1 : 0);
      const armSwingL = step4 === 1 ? 1 : (step4 === 3 ? -1 : 0);
      const armSwingR = -armSwingL;

      if (cfg.outfit === 2 && !isBack) {
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 1, y + 11 + bob, 14, 9);
        c.fillStyle = out.sh;
        c.fillRect(x + 2, y + 12 + bob, 12, 7);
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

      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 3, y + 10 + bob, 10, 8);
      c.fillStyle = out.base;
      c.fillRect(x + 4, y + 11 + bob, 8, 6);
      c.fillStyle = out.hi;
      c.fillRect(x + 4, y + 11 + bob, 8, 2);
      c.fillStyle = out.sh;
      c.fillRect(x + 4, y + 15 + bob, 8, 2);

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
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 2, y + 10 + bob, 12, 10);
        c.fillStyle = out.base;
        c.fillRect(x + 3, y + 11 + bob, 10, 8);
        c.fillStyle = out.hi;
        c.fillRect(x + 4, y + 11 + bob, 8, 2);
      }

      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 2, y + 2 + bob, 12, 9);
      c.fillRect(x + 3, y + 1 + bob, 10, 11);
      c.fillStyle = skin.base;
      c.fillRect(x + 3, y + 2 + bob, 10, 8);
      c.fillStyle = skin.hi;
      c.fillRect(x + 4, y + 3 + bob, 8, 3);
      c.fillStyle = skin.sh;
      c.fillRect(x + 3, y + 9 + bob, 10, 1);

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

    // Objets contextuels pixel art
    if (act === 'chatting') {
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
      const dotStep = Math.floor(animTime * 4) % 3;
      c.fillStyle = '#0b1026';
      c.fillRect(x + 11, y - 3, 11, 6);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i === dotStep ? '#fef08a' : '#38bdf8';
        c.fillRect(x + 13 + i * 3, y - 1, 2, 2);
      }
    } else if (act === 'playing') {
      const gx = x + 3;
      const gy = y + 12;
      c.fillStyle = 'rgba(110, 231, 27, 0.2)';
      c.fillRect(gx - 2, gy - 3, 14, 10);
      c.fillStyle = '#090d1c';
      c.fillRect(gx, gy, 10, 6);
      c.fillStyle = '#475569';
      c.fillRect(gx + 1, gy + 1, 8, 4);
      const scrCols = ['#38bdf8', '#4ade80', '#facc15', '#ff2b85'];
      c.fillStyle = scrCols[Math.floor(animTime * 5) % scrCols.length];
      c.fillRect(gx + 3, gy + 1, 4, 3);
      c.fillStyle = '#f8fafc';
      c.fillRect(gx + 4, gy + 2, 1, 1);
      c.fillStyle = '#0f172a';
      c.fillRect(gx + 1, gy + 2, 1, 2);
      c.fillStyle = '#ff1b7c';
      c.fillRect(gx + 8, gy + 2, 1, 1);
    } else if (act === 'browsing') {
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

  function drawHostCrownAbove(c, cx, yNameBase) {
    const bob = Math.round(Math.sin(animTime * 4.2) * 1);
    const x = Math.round(cx) - 5;
    const y = Math.round(yNameBase) - 18 + bob;
    // Contour sombre 1px
    c.fillStyle = '#070b18';
    c.fillRect(x - 1, y + 1, 12, 8);
    c.fillRect(x + 3, y - 1, 4, 3);
    // Pointes dorées
    c.fillStyle = '#facc15';
    c.fillRect(x, y + 1, 2, 2);
    c.fillRect(x + 4, y, 2, 3);
    c.fillRect(x + 8, y + 1, 2, 2);
    // Corps couronne
    c.fillRect(x, y + 3, 10, 4);
    c.fillStyle = '#fef08a';
    c.fillRect(x + 1, y + 3, 2, 2);
    c.fillRect(x + 4, y + 1, 1, 2);
    // Base ambrée
    c.fillStyle = '#ca8a04';
    c.fillRect(x, y + 7, 10, 1);
    // Gemmes pixel art
    c.fillStyle = '#ff1b7c';
    c.fillRect(x + 4, y + 4, 2, 2);
    c.fillStyle = '#38bdf8';
    c.fillRect(x + 1, y + 5, 1, 1);
    c.fillRect(x + 8, y + 5, 1, 1);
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

  // ==================== PODIUM TOP 3 MONDIAL ====================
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
    const slots = [
      { idx: 1, x: PODIUM.x + 40,  y: PODIUM.y + 18, labelY: PODIUM.y - 8,  crown: 0, accent: '#cbd5e1' },
      { idx: 2, x: PODIUM.x + 200, y: PODIUM.y + 22, labelY: PODIUM.y - 4,  crown: 0, accent: '#e69863' },
      { idx: 0, x: PODIUM.x + 120, y: PODIUM.y + 8,  labelY: PODIUM.y - 42, crown: 3, accent: '#facc15' }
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

  // ==================== CONTRÔLES MANETTE & JOYSTICK TACTILE ====================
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

  // ==================== IA ANTI-BLOCAGE DES PNJ PROMENEURS ====================
  function pickFreeWanderTarget(npc) {
    // Choisit un point libre sur un chemin proche ou aléatoire (hors position actuelle)
    const candidates = WANDER_WAYPOINTS.filter((wp) => {
      const d = Math.hypot(wp.x - npc.x, wp.y - npc.y);
      return d > 42 && d < 320 && canStandAt(wp.x, wp.y, 5);
    });
    const pool = candidates.length > 0 ? candidates : WANDER_WAYPOINTS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    npc.target = { x: pick.x, y: pick.y };
    npc.path = findPathTo(npc.x, npc.y, pick.x, pick.y);
    npc.stuckTimer = 0;
  }

  function stepWanderingNpc(npc, dt) {
    if (!npc.wanders) return;
    if (npc.pauseTimer > 0) {
      npc.pauseTimer -= dt;
      npc.isWalking = false;
      npc.walkFrame = 0;
      if (npc.pauseTimer <= 0) pickFreeWanderTarget(npc);
      return;
    }

    if (!npc.path || npc.path.length === 0) {
      if (!npc.target) {
        pickFreeWanderTarget(npc);
        return;
      }
      npc.path = findPathTo(npc.x, npc.y, npc.target.x, npc.target.y);
      if (npc.path.length === 0) {
        npc.pauseTimer = 0.5;
        npc.target = null;
        return;
      }
    }

    const wp = npc.path[0];
    const dx = wp.x - npc.x;
    const dy = wp.y - npc.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= 3.5) {
      npc.path.shift();
      npc.stuckTimer = 0;
      if (npc.path.length === 0) {
        npc.isWalking = false;
        npc.walkFrame = 0;
        npc.pauseTimer = 1.4 + Math.random() * 2.2;
        npc.target = null;
      }
      return;
    }

    const step = Math.min(WANDER_SPEED * dt, dist);
    const vx = (dx / dist) * step;
    const vy = (dy / dist) * step;

    // Test de collision AVANT d'avancer
    const prevX = npc.x;
    const prevY = npc.y;
    if (canStandAt(npc.x + vx, npc.y + vy, 5)) {
      npc.x += vx;
      npc.y += vy;
    } else {
      trySlideMove(npc, vx, vy);
    }

    const movedDist = Math.hypot(npc.x - prevX, npc.y - prevY);
    if (movedDist < step * 0.25) {
      // Détecteur d'immobilité : si bloqué > 0.4 s, change immédiatement de direction / nouveau point libre sur un chemin
      npc.stuckTimer = (npc.stuckTimer || 0) + dt;
      if (npc.stuckTimer > 0.4) {
        npc.path = [];
        npc.stuckTimer = 0;
        // Essai d'un petit pas de dégagement ou nouveau point de chemin
        const escapeDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (let i = 0; i < escapeDirs.length; i++) {
          const ex = npc.x + escapeDirs[i][0] * 4;
          const ey = npc.y + escapeDirs[i][1] * 4;
          if (canStandAt(ex, ey, 5)) {
            npc.x = ex;
            npc.y = ey;
            break;
          }
        }
        pickFreeWanderTarget(npc);
      }
    } else {
      npc.stuckTimer = 0;
      npc.isWalking = true;
      npc.walkFrame += dt * 7.5;
      if (Math.abs(dx) > Math.abs(dy)) npc.dir = dx < 0 ? 'left' : 'right';
      else npc.dir = dy < 0 ? 'up' : 'down';
    }
  }

  // ==================== MISE À JOUR LOGIQUE (DELTA-TIME FIXE 60 FPS) ====================
  function stepFixed(dt) {
    animTime += dt;

    // 1. Déplacement libre du joueur local (vitesse augmentée PLAYER_SPEED = 136)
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
      if (moved) me.walkFrame += dt * 11.5;
      else me.walkFrame = 0;

      if (Math.abs(nx) > Math.abs(ny)) me.dir = nx < 0 ? 'left' : 'right';
      else me.dir = ny < 0 ? 'up' : 'down';
    } else if (walkPath.length > 0 && !modalOpen && !chatFocused) {
      const target = walkPath[0];
      const dx = target.x - me.x;
      const dy = target.y - me.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 3.5) {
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
          me.walkFrame += dt * 11.5;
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

    // 2. Caméra fluide centrée sur le joueur
    const targetCamX = Math.max(0, Math.min(WORLD_W - cam.viewW, me.x - cam.viewW / 2));
    const targetCamY = Math.max(0, Math.min(WORLD_H - cam.viewH, me.y - cam.viewH / 2));
    const camAlpha = 1 - Math.exp(-9.5 * dt);
    cam.x += (targetCamX - cam.x) * camAlpha;
    cam.y += (targetCamY - cam.y) * camAlpha;

    // 3. Broadcast temps réel adaptatif (40 ms pour 2-3J, 80 ms pour 4-10J) UNIQUEMENT si status === 'SUBSCRIBED'
    const now = performance.now();
    const totalConnected = 1 + remotePlayers.size;
    const adaptiveTickMs = totalConnected <= 3 ? 40 : 80;
    const posChanged = Math.hypot(me.x - lastSentX, me.y - lastSentY) > 0.8;
    const stateChanged = me.dir !== lastSentDir || me.isWalking !== lastSentWalk || me.activityState !== lastSentAct;
    if (villageChannel && villageChannelSubscribed && (((posChanged || stateChanged) && now - lastBroadcastPosAt >= adaptiveTickMs) || now - lastBroadcastPosAt >= 2800)) {
      lastBroadcastPosAt = now;
      lastSentX = me.x;
      lastSentY = me.y;
      lastSentDir = me.dir;
      lastSentWalk = me.isWalking;
      lastSentAct = me.activityState;
      broadcastMyPosition();
    }

    // 4. Snapshot Interpolation Buffer 60 FPS (renderTime = performance.now() - 95 ms, 4 derniers snapshots)
    const renderTime = now - 95;
    remotePlayers.forEach((rp) => {
      const sample = sampleVillageSnapshot(rp, renderTime);
      if (sample) {
        const ddx = sample.x - rp.x;
        const ddy = sample.y - rp.y;
        const dist = Math.hypot(ddx, ddy);
        if (dist > 180) {
          rp.x = sample.x;
          rp.y = sample.y;
        } else if (dist > 0.05) {
          if (canStandAt(sample.x, sample.y, 4)) {
            rp.x = sample.x;
            rp.y = sample.y;
          } else {
            trySlideMove(rp, ddx, ddy);
          }
        }
        const st = sample.state || {};
        if (st.dir) rp.dir = st.dir;
        else if (dist > 0.25) {
          if (Math.abs(ddx) > Math.abs(ddy)) rp.dir = ddx < 0 ? 'left' : 'right';
          else rp.dir = ddy < 0 ? 'up' : 'down';
        }
        const speedMag = Math.hypot(sample.vx || 0, sample.vy || 0);
        rp.isWalking = Boolean((dist > 0.25 || speedMag > 8 || st.isWalking) && (now - (rp.lastSyncAt || 0) < 420));
        if (rp.isWalking) rp.walkFrame += dt * 10.5;
        else rp.walkFrame = 0;
      }
      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer = Math.max(0, rp.bubbleTimer - dt);
        if (rp.bubbleTimer === 0) rp.bubbleText = '';
      }
    });

    // 5. PNJ (IA anti-blocage + bulles) — uniquement dans le Village public
    if (!isPrivateLobby) {
      NPCS.forEach((npc) => {
        stepWanderingNpc(npc, dt);
        if (npc.bubbleTimer > 0) {
          npc.bubbleTimer = Math.max(0, npc.bubbleTimer - dt);
          if (npc.bubbleTimer === 0) npc.bubbleText = '';
        }
      });
    }

    // 6. Perspective 2.5D : calcule la semi-transparence des bâtiments quand un personnage passe derrière
    BUILDINGS.forEach((b) => {
      const solidTopY = b.y + b.baseOffsetY;
      let someoneBehind = false;

      function checkBehind(ent) {
        if (!ent) return false;
        return ent.x >= b.x - 10 && ent.x <= b.x + b.w + 10 &&
               ent.y >= b.y - 16 && ent.y <= solidTopY + 6;
      }

      if (checkBehind(me)) someoneBehind = true;
      if (!someoneBehind && !isPrivateLobby) {
        for (let i = 0; i < NPCS.length; i++) {
          if (checkBehind(NPCS[i])) { someoneBehind = true; break; }
        }
      }
      if (!someoneBehind) {
        remotePlayers.forEach((rp) => {
          if (checkBehind(rp)) someoneBehind = true;
        });
      }

      const targetAlpha = someoneBehind ? 0.45 : 1.0;
      b.fadeAlpha += (targetAlpha - b.fadeAlpha) * Math.min(1, dt * 10);
    });

    // 7. Lampadaires
    LAMPS.forEach((l) => {
      if (l.boost > 0) l.boost = Math.max(0, l.boost - dt * 1.6);
    });

    // 8. Météo pluie nocturne aléatoire
    if (!rainSettingEnabled) {
      weather.isRaining = false;
      weather.intensity = Math.max(0, weather.intensity - dt * 0.5);
    } else {
      weather.timer -= dt;
      if (weather.timer <= 0) {
        weather.isRaining = !weather.isRaining;
        weather.timer = weather.isRaining
          ? (22 + Math.random() * 24)
          : (28 + Math.random() * 34);
        syncWeatherBadge();
      }
      const targetIntensity = weather.isRaining ? 1 : 0;
      weather.intensity += (targetIntensity - weather.intensity) * Math.min(1, dt * 0.42);
    }
    syncRainAudioVolume();

    // 9. Particules (pluie, reflets rivière, lucioles, fumée, étincelles)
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
      if (Math.random() < dt * 26 * weather.intensity && rainSplashes.length < 34) {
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
      f.phase += dt * f.speed;
      f.x = f.homeX + Math.cos(f.phase * 0.85) * f.radiusX;
      f.y = f.homeY + Math.sin(f.phase * 1.15) * f.radiusY;
    }

    if (Math.random() < dt * 6) {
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

    // 10. Faune discrète : Oiseaux, Poissons (+ ronds dans l'eau), Grenouilles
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
        const dx = b.tx - b.x;
        const dy = b.ty - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 4) {
          b.x = b.tx;
          b.y = b.ty;
          b.state = 'perched';
          b.timer = 3.5 + Math.random() * 5.5;
        } else {
          const spd = 46;
          b.x += (dx / d) * spd * dt;
          b.y += (dy / d) * spd * dt + Math.sin(b.wingPhase * 0.5) * 0.15;
          b.facing = dx >= 0 ? 1 : -1;
        }
      }
    }

    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      f.y += f.vy * dt;
      f.vxPhase += dt * 1.4;
      f.ox = Math.sin(f.vxPhase) * 0.45;
      if (f.y < 40) { f.y = 40; f.vy = Math.abs(f.vy); }
      if (f.y > WORLD_H - 40) { f.y = WORLD_H - 40; f.vy = -Math.abs(f.vy); }
      f.rippleTimer -= dt;
      if (f.rippleTimer <= 0) {
        f.rippleTimer = 2.6 + Math.random() * 3.8;
        const rx = riverCenterX(f.y) + f.ox * (riverHalfW(f.y) - 10);
        if (!isOnBridge(rx, f.y) && waterRipples.length < 12) {
          waterRipples.push({ x: rx, y: f.y, life: 0.9, maxLife: 0.9 });
        }
      }
    }

    for (let i = 0; i < frogs.length; i++) {
      const fr = frogs[i];
      if (fr.hopping) {
        fr.hopProgress += dt * 2.4;
        if (fr.hopProgress >= 1) {
          fr.hopping = false;
          fr.hopZ = 0;
          fr.hopProgress = 0;
          fr.waitTimer = 3 + Math.random() * 5;
          if (waterRipples.length < 12) {
            waterRipples.push({ x: fr.x, y: fr.y, life: 0.7, maxLife: 0.7 });
          }
        } else {
          fr.x += fr.hopDx * dt * 2.4;
          fr.y += fr.hopDy * dt * 2.4;
          fr.hopZ = Math.sin(fr.hopProgress * Math.PI) * 5;
        }
      } else {
        fr.waitTimer -= dt;
        if (fr.waitTimer <= 0) {
          fr.hopping = true;
          fr.hopProgress = 0;
          // Petit saut sur son nénuphar/berge en revenant vers baseX/baseY si trop loin
          const backX = fr.baseX - fr.x;
          const backY = fr.baseY - fr.y;
          if (Math.hypot(backX, backY) > 6) {
            fr.hopDx = backX;
            fr.hopDy = backY;
          } else {
            fr.hopDx = (Math.random() - 0.5) * 8;
            fr.hopDy = (Math.random() - 0.5) * 6;
          }
          fr.facing = fr.hopDx >= 0 ? 1 : -1;
        }
      }
    }

    for (let i = waterRipples.length - 1; i >= 0; i--) {
      waterRipples[i].life -= dt;
      if (waterRipples[i].life <= 0) waterRipples.splice(i, 1);
    }
  }

  // ==================== SURBRILLANCE DORÉE & GUIRLANDES ====================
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

  // ==================== RENDU 60 FPS (CAMÉRA FLUIDE + Y-SORTING 2.5D) ====================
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

    // 1. Blit unique du sol & décor statique pré-rendu 2400x1500
    const sx = cam.x * PIXEL_SCALE;
    const sy = cam.y * PIXEL_SCALE;
    const sw = cam.viewW * PIXEL_SCALE;
    const sh = cam.viewH * PIXEL_SCALE;
    ctx.drawImage(staticOffscreen, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);

    // A. Poissons sous l'eau, ronds dans l'eau & reflets rivière animés
    drawFishAndRipples(ctx);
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
    drawFrogs(ctx);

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

    // D. Flammes animées du Feu de camp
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

    // E. Guirlandes festives (Terrasse de la Taverne)
    drawBuntingGarland(ctx, 948, 420, 1132, 420, 8);
    drawBuntingGarland(ctx, 948, 486, 1132, 486, 7);

    // F. Surbrillance au sol sous les entités
    if (hoveredTarget && hoveredTarget.layer === 'base') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // G. Y-SORTING 2.5D COMPLET : Bâtiments (avec semi-transparence derrière les toits), Arbres, Lampes, Podium, PNJ, Joueurs
    const drawList = [];
    const visMinX = cam.x - 80;
    const visMaxX = cam.x + cam.viewW + 80;
    const visMinY = cam.y - 80;
    const visMaxY = cam.y + cam.viewH + 80;

    // 6 bâtiments uniques Y-sortés sur leur ligne de base au sol (b.y + b.h)
    BUILDINGS.forEach((b) => {
      if (b.x + b.w + 30 < visMinX || b.x - 30 > visMaxX || b.y + b.h + 20 < visMinY || b.y - 30 > visMaxY) return;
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

    TREES.forEach((t) => {
      if (t.x + 40 < visMinX || t.x > visMaxX || t.y + 44 < visMinY || t.y > visMaxY) return;
      drawList.push({ y: t.y + 34, fn: () => drawTree(ctx, t) });
    });

    LAMPS.forEach((l) => {
      if (l.x + 20 < visMinX || l.x - 20 > visMaxX || l.y + 10 < visMinY || l.y - 30 > visMaxY) return;
      drawList.push({ y: l.y + 2, fn: () => drawLamp(ctx, l) });
    });

    drawList.push({ y: PODIUM.y + 34, fn: () => drawPodiumChampions(ctx) });

    // PNJ (assis & promeneurs) — masqués en Salon Privé (zéro foule publique)
    if (!isPrivateLobby) {
      NPCS.forEach((npc) => {
        drawList.push({
          y: npc.y,
          fn: () => {
            drawPixelCharacter(ctx, npc.x, npc.y, npc.cfg, npc.dir, npc.walkFrame || 0, Boolean(npc.isWalking), {
              seated: npc.seated,
              activityState: npc.activityState,
              drinkPhase: npc.drinkPhase
            });
            drawNameAndBadges(ctx, npc.x, npc.y - 23, npc.name, false, true);
          }
        });
      });

      // Joueurs actifs sur d'autres pages du site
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
    }

    // Joueurs distants dans le village (ou membres du salon privé)
    remotePlayers.forEach((rp) => {
      drawList.push({
        y: rp.y,
        fn: () => {
          drawPixelCharacter(ctx, rp.x, rp.y, rp.cfg || DEFAULT_AVATAR_CFG, rp.dir, rp.walkFrame, rp.isWalking, {
            seated: false,
            activityState: rp.activityState || 'village'
          });
          const isRpHost = isPrivateLobby && lobbyHostKey && rp.id === lobbyHostKey;
          drawNameAndBadges(ctx, rp.x, rp.y - 23, rp.username, false, false, isRpHost ? '#facc15' : null);
          if (isRpHost) drawHostCrownAbove(ctx, rp.x, rp.y - 23);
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
        const isMeHost = isPrivateLobby && lobbyHostKey && me.id === lobbyHostKey;
        drawNameAndBadges(ctx, me.x, me.y - 23, me.username, true, false, isMeHost ? '#facc15' : null);
        if (isMeHost) drawHostCrownAbove(ctx, me.x, me.y - 23);
      }
    });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    if (hoveredTarget && hoveredTarget.layer === 'top') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // H. Oiseaux volant au-dessus des cimes + Fumée cheminées
    drawBirds(ctx);
    smokePuffs.forEach((s) => {
      const alpha = Math.max(0, (s.life / s.maxLife) * 0.54);
      const sz = s.life < 1.0 ? 5 : 3;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
    });

    // I. Halos ambrés des lampadaires
    LAMPS.forEach((l) => {
      if (l.x + 36 < visMinX || l.x - 36 > visMaxX || l.y + 36 < visMinY || l.y - 44 > visMaxY) return;
      const boost = l.boost || 0;
      const pulse = 0.095 + Math.sin(animTime * 2.8 + l.x) * 0.018 + boost * 0.1;
      ctx.fillStyle = `rgba(251, 191, 36, ${pulse.toFixed(3)})`;
      ctx.fillRect(l.x - 24, l.y - 36, 48, 44);
      ctx.fillStyle = `rgba(254, 240, 138, ${(pulse + 0.045).toFixed(3)})`;
      ctx.fillRect(l.x - 11, l.y - 27, 22, 22);
    });

    // J. Lucioles nocturnes jaune-vert doux & Étincelles
    const ffVisibility = 1 - weather.intensity * 0.65;
    if (ffVisibility > 0.15) {
      fireflies.forEach((f) => {
        const glow = 0.5 + Math.sin(f.phase * 2.2) * 0.5;
        if (glow < 0.25) return;
        const fx = Math.round(f.x);
        const fy = Math.round(f.y);
        ctx.fillStyle = `rgba(190, 242, 100, ${(glow * 0.25 * ffVisibility).toFixed(2)})`;
        ctx.fillRect(fx - 2, fy - 2, 6, 6);
        ctx.fillStyle = f.color;
        ctx.globalAlpha = glow * ffVisibility;
        ctx.fillRect(fx, fy, 2, 2);
        ctx.globalAlpha = 1;
      });
    }
    sparkleBursts.forEach((sp) => {
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    });

    // K. Bulles de tchat / dialogue PNJ (toujours lisibles au-dessus)
    if (!isPrivateLobby) {
      NPCS.forEach((npc) => {
        if (npc.bubbleText) drawSpeechBubble(ctx, npc.x, npc.y, npc.bubbleText);
      });
    }
    remotePlayers.forEach((rp) => {
      if (rp.bubbleText) drawSpeechBubble(ctx, rp.x, rp.y, rp.bubbleText);
    });
    if (me.bubbleText) drawSpeechBubble(ctx, me.x, me.y, me.bubbleText);

    // L. Météo Pluie nocturne aléatoire
    if (weather.intensity > 0.04) {
      const inten = weather.intensity;
      ctx.fillStyle = `rgba(8, 16, 42, ${(0.14 * inten).toFixed(3)})`;
      ctx.fillRect(cam.x, cam.y, cam.viewW, cam.viewH);

      ctx.fillStyle = `rgba(186, 230, 253, ${(0.5 * inten).toFixed(3)})`;
      for (let i = 0; i < rainSplashes.length; i++) {
        const sp = rainSplashes[i];
        const prog = 1 - sp.life / sp.maxLife;
        const rad = prog > 0.5 ? 3 : 1;
        const sxp = Math.round(sp.x);
        const syp = Math.round(sp.y);
        ctx.fillRect(sxp - rad, syp, rad * 2 + 1, 1);
      }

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

  // ==================== HIT-TESTING, SURVOL & INFOBULLES CLAMPÉES ====================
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
        ? "En train d'écrire dans le tchat • Cliquer pour profil/ami"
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

    // 2. Joueurs sur d'autres pages / en jeu (Village public uniquement)
    if (!isPrivateLobby) {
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

      // 3. PNJ (assis & promeneurs)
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

    // 8. Bâtiments (uniquement sur la zone cliquable façade/porte pour permettre de cliquer sur le sol derrière le toit !)
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (wx >= b.x - 2 && wx <= b.x + b.w + 2 && wy >= b.y + Math.floor(b.baseOffsetY * 0.45) && wy <= b.y + b.h + 2) {
        return {
          type: 'building',
          layer: 'top',
          data: b,
          title: b.name,
          subtitle: b.subtitle,
          bounds: { x: b.x - 2, y: b.y, w: b.w + 4, h: b.h }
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

    // 10. Éléments d'ambiance & panneaux directionnels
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

    const tw = tooltipEl.offsetWidth || 190;
    const th = tooltipEl.offsetHeight || 46;
    const pad = 10;

    let tx = relX + 16;
    let ty = relY - th - 12;
    if (tx + tw > wrapRect.width - pad) tx = relX - tw - 14;
    if (ty < 54) ty = relY + 20;

    // Clamp strict sur les 4 bords du canvas/conteneur pour ne jamais déborder hors écran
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
    const cardEl = modalBackdropEl.querySelector('.village-modal-card');
    if (cardEl) cardEl.classList.remove('is-wide-picker');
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
        }));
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

  // ==================== TCHAT DU VILLAGE TEMPS RÉEL ====================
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

    if (villageChannel && villageChannelSubscribed) {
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

  function openPrivateLobbyAccessModal() {
    openModal('SALON PRIVÉ DU VILLAGE (ONLINE)', (body) => {
      const createBox = document.createElement('div');
      createBox.className = 'lobby-modal-block';
      const ch = document.createElement('h4');
      ch.textContent = 'CRÉER UN SALON PRIVÉ';
      const cp = document.createElement('p');
      cp.textContent = 'Génère un code court de 5 caractères et ouvre un Village privé rien que pour ton groupe. Tu seras automatiquement Chef de groupe.';
      const cBtn = document.createElement('button');
      cBtn.type = 'button';
      cBtn.className = 'village-btn village-btn-primary';
      cBtn.textContent = 'CRÉER UN SALON';
      cBtn.addEventListener('click', () => {
        if (!window.ArcadaOnline) return;
        cBtn.disabled = true;
        cBtn.textContent = 'CRÉATION...';
        const code = window.ArcadaOnline.generateLobbyCode();
        window.ArcadaOnline.markLobbyCreator(code);
        window.location.href = `village.html?lobby=${encodeURIComponent(code)}&create=1`;
      });
      createBox.append(ch, cp, cBtn);

      const joinBox = document.createElement('div');
      joinBox.className = 'lobby-modal-block';
      const jh = document.createElement('h4');
      jh.textContent = 'REJOINDRE UN SALON';
      const jp = document.createElement('p');
      jp.textContent = 'Saisis le code à 5 caractères donné par le Chef de groupe.';
      const form = document.createElement('form');
      form.className = 'lobby-join-row';
      form.autocomplete = 'off';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'lobby-code-field';
      inp.maxLength = 5;
      inp.placeholder = 'EX: K7M4P';
      inp.setAttribute('aria-label', 'Code du salon à 5 caractères');
      inp.addEventListener('input', () => {
        inp.value = window.ArcadaOnline
          ? window.ArcadaOnline.normalizeLobbyCode(inp.value)
          : inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      });
      const jBtn = document.createElement('button');
      jBtn.type = 'submit';
      jBtn.className = 'village-btn village-btn-gold';
      jBtn.textContent = 'REJOINDRE';
      form.append(inp, jBtn);

      const errEl = document.createElement('div');
      errEl.className = 'lobby-modal-err';

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (!window.ArcadaOnline) return;
        const code = window.ArcadaOnline.normalizeLobbyCode(inp.value);
        inp.value = code;
        if (!window.ArcadaOnline.isValidLobbyCode(code)) {
          errEl.textContent = 'Code invalide : 5 caractères alphanumériques requis.';
          return;
        }
        jBtn.disabled = true;
        jBtn.textContent = 'VÉRIF...';
        errEl.style.color = '#7dd3fc';
        errEl.textContent = `Recherche du salon ${code}...`;
        const res = await window.ArcadaOnline.probeLobbyExists(code, 1600);
        if (res && res.exists && !res.full) {
          window.location.href = `village.html?lobby=${encodeURIComponent(code)}`;
        } else {
          jBtn.disabled = false;
          jBtn.textContent = 'REJOINDRE';
          errEl.style.color = '#fda4af';
          errEl.textContent = (res && res.error) || `Le salon "${code}" est vide ou n'existe pas.`;
        }
      });

      joinBox.append(jh, jp, form, errEl);
      body.append(createBox, joinBox);
    });
  }

  function broadcastLobbyGameSelection() {
    if (!isPrivateLobby || lobbyHostKey !== me.id || !villageChannel || !villageChannelSubscribed) return;
    try {
      villageChannel.send({
        type: 'broadcast',
        event: 'LOBBY_GAME_SELECT',
        payload: {
          gameId: lobbySelectedGameId,
          options: lobbySelectedOptions,
          hostId: me.id
        }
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
          payload: {
            newHostKey: targetMember.key,
            byKey: me.id,
            byName: me.username,
            toName: targetMember.username,
            ts: nowTs
          }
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
        const selfFirst = [
          ...freeMembers.filter((m) => m.key === me.id),
          ...freeMembers.filter((m) => m.key !== me.id)
        ];
        selfFirst.slice(0, maxP).forEach((m) => draftPickedKeys.add(m.key));
      }

      function renderSubmatchSelector() {
        submatchWrap.textContent = '';
        const gDef = window.ArcadaOnline.getGameDef(draftGameId);
        if (!gDef || freeMembers.length <= gDef.maxPlayers) return;

        const box = document.createElement('div');
        box.className = 'lobby-submatch-picker';
        const lbl = document.createElement('span');
        lbl.textContent = `SOUS-MATCH PARALLÈLE (MAX ${gDef.maxPlayers} J — LES AUTRES RESTENT LIBRES DANS LE VILLAGE) :`;
        box.appendChild(lbl);

        freeMembers.forEach((m) => {
          const b = document.createElement('button');
          b.type = 'button';
          const picked = draftPickedKeys.has(m.key);
          b.className = 'lobby-submatch-pill' + (picked ? ' is-picked' : '');
          b.textContent = m.username + (m.key === me.id ? ' (TOI)' : '');
          if (m.key === me.id) {
            b.disabled = true;
            b.title = 'Le Chef participe au sous-match lancé';
          } else {
            b.addEventListener('click', () => {
              if (draftPickedKeys.has(m.key)) {
                draftPickedKeys.delete(m.key);
              } else {
                if (draftPickedKeys.size >= gDef.maxPlayers) {
                  // Remplace le dernier joueur non-Chef sélectionné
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
          const bar = document.createElement('div');
          bar.className = 'lobby-subopt-bar';
          const lbl = document.createElement('span');
          lbl.textContent = 'VARIANTE PONG :';
          bar.appendChild(lbl);
          [
            { id: 'classic', label: 'CLASSIQUE' },
            { id: 'super', label: 'SUPER PONG' }
          ].forEach((v) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'lobby-subopt-btn' + (draftOpts.variant === v.id ? ' is-active' : '');
            b.textContent = v.label;
            b.addEventListener('click', () => {
              draftOpts.variant = v.id;
              renderSubopts();
            });
            bar.appendChild(b);
          });
          suboptWrap.appendChild(bar);
        } else if (gDef.hasTrack) {
          const bar = document.createElement('div');
          bar.className = 'lobby-subopt-bar';
          const lbl = document.createElement('span');
          lbl.textContent = 'CIRCUIT RC :';
          bar.appendChild(lbl);
          window.ArcadaOnline.RC_TRACKS.forEach((tr) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'lobby-subopt-btn' + (draftOpts.track === tr.id ? ' is-active' : '');
            b.textContent = tr.name;
            b.addEventListener('click', () => {
              draftOpts.track = tr.id;
              renderSubopts();
            });
            bar.appendChild(b);
          });
          suboptWrap.appendChild(bar);
        } else if (gDef.hasCluckMode) {
          const bar = document.createElement('div');
          bar.className = 'lobby-subopt-bar';
          const lbl = document.createElement('span');
          lbl.textContent = 'MODE CLUCK DASH :';
          bar.appendChild(lbl);
          (window.ArcadaOnline.CLUCK_MODES || []).forEach((cm) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'lobby-subopt-btn' + (draftOpts.cluckMode === cm.id ? ' is-active' : '');
            b.textContent = cm.name;
            b.addEventListener('click', () => {
              draftOpts.cluckMode = cm.id;
              renderSubopts();
            });
            bar.appendChild(b);
          });
          suboptWrap.appendChild(bar);
        }
      }

      const cardEls = new Map();
      window.ArcadaOnline.ONLINE_GAMES.forEach((g) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'lobby-game-opt' + (draftGameId === g.id ? ' is-selected' : '');

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'lobby-game-thumb-wrap';
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.className = 'lobby-game-thumb';
        thumbCanvas.width = 320;
        thumbCanvas.height = 190;
        window.ArcadaOnline.renderGameThumb(thumbCanvas, g.id);
        thumbWrap.appendChild(thumbCanvas);
        if (g.exclusiveOnline) {
          const exTag = document.createElement('span');
          exTag.className = 'lobby-game-excl-tag';
          exTag.textContent = 'ONLINE EXCLUSIF';
          thumbWrap.appendChild(exTag);
        }

        const head = document.createElement('div');
        head.className = 'lobby-game-opt-head';
        const nm = document.createElement('span');
        nm.className = 'lobby-game-opt-name';
        nm.textContent = g.name;
        const badge = document.createElement('span');
        badge.className = 'lobby-game-opt-badge';
        badge.textContent = g.playersLabel;
        head.append(nm, badge);

        const desc = document.createElement('div');
        desc.className = 'lobby-game-opt-desc';
        desc.textContent = g.desc;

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
      footer.style.display = 'flex';
      footer.style.justifyContent = 'flex-end';
      footer.style.gap = '8px';
      footer.style.flexWrap = 'wrap';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'village-btn village-btn-gold';
      confirmBtn.textContent = 'VALIDER CE JEU';
      confirmBtn.addEventListener('click', () => {
        lobbySelectedGameId = draftGameId;
        lobbySelectedOptions = Object.assign({}, draftOpts);
        lobbySelectedParticipants = Array.from(draftPickedKeys);
        broadcastLobbyGameSelection();
        renderLobbyHud();
        const gDef = window.ArcadaOnline.getGameDef(lobbySelectedGameId);
        if (gDef) showToast('SALON PRIVÉ', `Jeu sélectionné : ${gDef.name} (${gDef.playersLabel}).`);
        closeModal();
      });

      const launchNowBtn = document.createElement('button');
      launchNowBtn.type = 'button';
      launchNowBtn.className = 'village-btn village-btn-primary';
      launchNowBtn.textContent = 'VALIDER & LANCER';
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
      const msg = `${names || 'Un groupe'} lance ${gDef.name} en parallèle ! Tu restes libre dans le salon.`;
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
    showToast('MATCH EN LIGNE', `Lancement de ${gDef.name}...`, 2200);
    const qs = new URLSearchParams({
      match: fullPayload.matchId,
      lobby: lobbyCode,
      host: fullPayload.hostId || ''
    });
    if (fullPayload.options && fullPayload.options.variant) qs.set('variant', fullPayload.options.variant);
    if (fullPayload.options && fullPayload.options.track) qs.set('track', fullPayload.options.track);
    if (fullPayload.options && fullPayload.options.cluckMode) qs.set('mode', fullPayload.options.cluckMode);
    setTimeout(() => {
      window.location.href = `${gDef.path}?${qs.toString()}`;
    }, 180);
  }

  function launchLobbyMatch() {
    if (!isPrivateLobby || !window.ArcadaOnline) return;
    if (lobbyHostKey !== me.id) {
      showToast('CHEF DE GROUPE', 'Seul le Chef de groupe peut lancer la partie.');
      return;
    }
    if (!lobbySelectedGameId) {
      openLobbyGamePickerModal();
      return;
    }
    const gDef = window.ArcadaOnline.getGameDef(lobbySelectedGameId);
    if (!gDef) {
      openLobbyGamePickerModal();
      return;
    }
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
          if (chosenPool.length < gDef.maxPlayers && !chosenPool.some((c) => c.key === m.key)) {
            chosenPool.push(m);
          }
        });
      }
    } else {
      const selfFirst = [
        ...freeMembers.filter((m) => m.key === me.id),
        ...freeMembers.filter((m) => m.key !== me.id)
      ];
      chosenPool = selfFirst.slice(0, gDef.maxPlayers);
    }

    if (chosenPool.length === 0) {
      chosenPool = [{ key: me.id, userId: me.userId, username: me.username }];
    }

    const matchId = window.ArcadaOnline.generateMatchId(lobbyCode);
    const orderedPlayers = chosenPool.slice(0, gDef.maxPlayers).map((m, idx) => ({
      key: m.key,
      userId: m.userId || null,
      username: m.username,
      slot: idx
    }));
    const payload = {
      gameId: gDef.id,
      matchId,
      players: orderedPlayers,
      hostId: me.id,
      lobbyCode,
      options: Object.assign({}, lobbySelectedOptions)
    };

    try {
      villageChannel.send({
        type: 'broadcast',
        event: 'GAME_START',
        payload
      });
    } catch (_) {}

    handleIncomingGameStart(payload);
  }

  function renderLobbyHud() {
    if (!isPrivateLobby) return;
    if (lobbyCodeValEl) lobbyCodeValEl.textContent = lobbyCode;
    const count = Math.max(1, lobbyMembers.length);
    const maxCap = (window.ArcadaOnline && window.ArcadaOnline.MAX_LOBBY_PLAYERS) || 10;
    if (lobbyPlayersCountEl) {
      lobbyPlayersCountEl.textContent = `${count}/${maxCap} JOUEUR${count > 1 ? 'S' : ''}`;
    }
    const amIHost = lobbyHostKey === me.id;
    if (lobbyPlayersListEl) {
      lobbyPlayersListEl.textContent = '';
      lobbyMembers.forEach((m) => {
        const isH = m.key === lobbyHostKey && !m.inMatch;
        const isS = m.key === me.id;
        const chip = document.createElement('span');
        chip.className = 'lobby-player-chip' +
          (isH ? ' is-host' : '') +
          (isS ? ' is-self' : '') +
          (m.inMatch ? ' is-in-match' : '');
        if (isH && window.ArcadaOnline) {
          chip.appendChild(window.ArcadaOnline.createCrownSvg(11));
        }
        const lbl = document.createElement('span');
        lbl.textContent = m.username + (isH ? ' (CHEF)' : '') + (isS && !isH ? ' (TOI)' : '');
        chip.appendChild(lbl);
        if (m.inMatch) {
          const badge = document.createElement('span');
          badge.className = 'lobby-inmatch-badge';
          badge.textContent = m.matchGameName ? `EN PARTIE · ${m.matchGameName}` : 'EN PARTIE';
          chip.appendChild(badge);
        } else if (amIHost && !isS && window.ArcadaOnline) {
          const passBtn = document.createElement('button');
          passBtn.type = 'button';
          passBtn.className = 'lobby-pass-host-btn';
          passBtn.title = `Désigner ${m.username} comme nouveau Chef du salon`;
          passBtn.appendChild(window.ArcadaOnline.createCrownSvg(10));
          const pTxt = document.createElement('span');
          pTxt.textContent = 'PASSER CHEF';
          passBtn.appendChild(pTxt);
          passBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            transferLobbyHost(m);
          });
          chip.appendChild(passBtn);
        }
        lobbyPlayersListEl.appendChild(chip);
      });
    }

    const gDef = (lobbySelectedGameId && window.ArcadaOnline)
      ? window.ArcadaOnline.getGameDef(lobbySelectedGameId)
      : null;

    const showAdminBots = count === 1 && Boolean(window.ArcadaOnline && window.ArcadaOnline.isBotTestAdmin && window.ArcadaOnline.isBotTestAdmin());
    if (!showAdminBots) {
      lobbySelectedOptions.botsTest = false;
    }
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
    if (lobbyChooseGameBtnEl) {
      lobbyChooseGameBtnEl.textContent = gDef ? `JEU : ${gDef.name}` : 'CHOISIR UN JEU';
    }
    if (lobbyLaunchBtnEl) {
      lobbyLaunchBtnEl.textContent = 'LANCER LA PARTIE';
    }
    if (lobbySelectedGamePillEl) {
      if (!amIHost && gDef) {
        lobbySelectedGamePillEl.textContent = `JEU CHOISI : ${gDef.name} (ATTENTE DU CHEF)`;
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
      list.push({
        key: me.id,
        userId: me.userId,
        username: me.username,
        joinedAt: lobbyJoinedAt,
        inMatch: false,
        matchGameName: ''
      });
    }
    list.sort((a, b) => (Number(a.inMatch) - Number(b.inMatch)) || (a.joinedAt - b.joinedAt) || a.key.localeCompare(b.key));

    const prevHost = lobbyHostKey;
    const nextKeys = new Set(list.map((m) => m.key));

    // Annonces discrètes d'arrivée / départ dans le tchat privé
    if (lobbyPrevMemberKeys.size > 0) {
      list.forEach((m) => {
        if (m.key !== me.id && !lobbyPrevMemberKeys.has(m.key)) {
          appendVillageChatLine('SALON', `${m.username} a rejoint le salon.`, true);
          if (prevHost === me.id && lobbySelectedGameId) {
            setTimeout(broadcastLobbyGameSelection, 260);
          }
        }
      });
      lobbyMembers.forEach((oldM) => {
        if (oldM.key !== me.id && !nextKeys.has(oldM.key)) {
          appendVillageChatLine('SALON', `${oldM.username} a quitté le salon.`, true);
        }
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
        const msg = newHostObj.key === me.id
          ? 'Tu es maintenant Chef de groupe !'
          : `${newHostObj.username} devient le nouveau Chef de groupe !`;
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
      row.style.display = 'flex';
      row.style.gap = '8px';
      row.style.flexWrap = 'wrap';

      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'village-btn village-btn-primary';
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
    if (isPrivateLobby) {
      renderLobbyHud();
      return;
    }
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
    } else {
      me.userId = null;
      if (isPrivateLobby && window.ArcadaOnline) {
        const selfId = window.ArcadaOnline.getSelfIdentity();
        me.id = selfId.key;
        me.username = selfId.username;
      } else {
        me.username = 'INVITÉ';
      }
      me.avatarUrl = null;
      me.cfg = loadLocalAvatarCfg();
    }
  }

  function syncPresenceTrack() {
    if (!villageChannel || !villageChannelSubscribed) return;
    try {
      // Presence strictement limitee a la liste des connectes/deconnectes & profil (jamais les coordonnees)
      const trackPayload = {
        key: me.id,
        userId: me.userId,
        username: me.username,
        avatarUrl: me.avatarUrl,
        activityState: me.activityState,
        cfg: me.cfg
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

  function broadcastMyPosition() {
    if (!villageChannel || !villageChannelSubscribed) return;
    try {
      const ang = me.dir === 'right' ? 0 : (me.dir === 'down' ? Math.PI / 2 : (me.dir === 'left' ? Math.PI : -Math.PI / 2));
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
          vx: Math.round(me.vx * 10) / 10,
          vy: Math.round(me.vy * 10) / 10,
          angle: Math.round(ang * 100) / 100,
          dir: me.dir,
          isWalking: me.isWalking,
          activityState: me.activityState,
          cfg: me.cfg
        }
      });
    } catch (_) {}
  }

  function pushVillageSnapshot(rp, snap) {
    if (!rp.snapshots) rp.snapshots = [];
    const now = performance.now();
    const prev = rp.snapshots.length > 0 ? rp.snapshots[rp.snapshots.length - 1] : null;
    const t = prev && now <= prev.t ? prev.t + 1 : now;
    rp.snapshots.push({
      t,
      x: snap.x,
      y: snap.y,
      vx: Number(snap.vx || 0),
      vy: Number(snap.vy || 0),
      angle: Number(snap.angle || 0),
      state: { dir: snap.dir || rp.dir, isWalking: Boolean(snap.isWalking) }
    });
    while (rp.snapshots.length > 4) rp.snapshots.shift();
  }

  function sampleVillageSnapshot(rp, renderTime) {
    const buf = rp.snapshots;
    if (!buf || buf.length === 0) return null;
    if (buf.length === 1) return buf[0];
    if (renderTime <= buf[0].t) return buf[0];
    const last = buf[buf.length - 1];
    if (renderTime >= last.t) {
      const extraSec = Math.min(0.08, Math.max(0, (renderTime - last.t) / 1000));
      return {
        t: renderTime,
        x: last.x + last.vx * extraSec,
        y: last.y + last.vy * extraSec,
        vx: last.vx,
        vy: last.vy,
        angle: last.angle,
        state: last.state
      };
    }
    for (let i = 0; i < buf.length - 1; i++) {
      const s0 = buf[i];
      const s1 = buf[i + 1];
      if (renderTime >= s0.t && renderTime <= s1.t) {
        const span = Math.max(1, s1.t - s0.t);
        const alpha = Math.max(0, Math.min(1, (renderTime - s0.t) / span));
        return {
          t: renderTime,
          x: s0.x + (s1.x - s0.x) * alpha,
          y: s0.y + (s1.y - s0.y) * alpha,
          vx: s0.vx + (s1.vx - s0.vx) * alpha,
          vy: s0.vy + (s1.vy - s0.vy) * alpha,
          angle: s0.angle + Math.atan2(Math.sin(s1.angle - s0.angle), Math.cos(s1.angle - s0.angle)) * alpha,
          state: alpha >= 0.5 ? s1.state : s0.state
        };
      }
    }
    return last;
  }

  function createRemotePlayer(key, info) {
    const validPos = typeof info.x === 'number' && typeof info.y === 'number' &&
      info.x >= 20 && info.x <= WORLD_W - 20 && info.y >= 20 && info.y <= WORLD_H - 20 &&
      canStandAt(info.x, info.y, 4);
    const sx = validPos ? info.x : 550;
    const sy = validPos ? info.y : 394;
    const uname = sanitizeText(info.username || 'JOUEUR', 24);
    const cached = info.userId ? profileAvatarCache.get(String(info.userId)) : null;
    const cfg = info.cfg
      ? normalizeAvatarCfg(info.cfg, uname)
      : (cached && cached.avatar_config ? normalizeAvatarCfg(cached.avatar_config, uname) : normalizeAvatarCfg(null, uname));

    if (info.userId && !info.cfg) hydrateAvatarConfigs([info.userId]);

    const rp = {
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
      snapshots: [],
      bubbleText: '',
      bubbleTimer: 0,
      lastSyncAt: performance.now()
    };
    pushVillageSnapshot(rp, { x: sx, y: sy, vx: 0, vy: 0, angle: 0, dir: rp.dir, isWalking: false });
    return rp;
  }

  function syncSiteActivityAvatars() {
    if (isPrivateLobby) {
      siteActivityPlayers.clear();
      return;
    }
    if (!window.ArcadaAuth || typeof window.ArcadaAuth.getOnlineUsersSnapshot !== 'function') return;
    const snap = window.ArcadaAuth.getOnlineUsersSnapshot();
    const keepKeys = new Set();
    const idsToHydrate = [];

    let playIdx = 0;
    let browseIdx = 0;

    snap.forEach((u) => {
      if (!u || !u.key || u.key === me.id) return;
      if (remotePlayers.has(u.key)) return;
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
    villageChannelSubscribed = false;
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
        } else {
          newPeerDetected = true;
          remotePlayers.set(k, createRemotePlayer(k, info));
        }
      });
      Array.from(remotePlayers.keys()).forEach((k) => {
        if (!activeKeys.has(k)) remotePlayers.delete(k);
      });
      if (newPeerDetected && villageChannelSubscribed) {
        broadcastMyPosition();
      }
      if (isPrivateLobby) {
        recomputeLobbyHostFromPresence(state);
      } else {
        syncSiteActivityAvatars();
      }
      updateOnlineCounter();
    });

    ch.on('broadcast', { event: 'village_pos' }, (msg) => {
      if (villageChannel !== ch) return;
      const p = msg && msg.payload;
      if (!p || !p.key || p.key === me.id) return;
      const existing = remotePlayers.get(p.key);
      if (existing) {
        if (typeof p.x === 'number' && typeof p.y === 'number') {
          const cx = Math.max(20, Math.min(WORLD_W - 20, p.x));
          const cy = Math.max(20, Math.min(WORLD_H - 20, p.y));
          if (canStandAt(cx, cy, 4)) {
            existing.tx = cx;
            existing.ty = cy;
            pushVillageSnapshot(existing, {
              x: cx,
              y: cy,
              vx: Number(p.vx || 0),
              vy: Number(p.vy || 0),
              angle: Number(p.angle || 0),
              dir: p.dir || existing.dir,
              isWalking: Boolean(p.isWalking)
            });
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
        const created = createRemotePlayer(p.key, p);
        remotePlayers.set(p.key, created);
        syncSiteActivityAvatars();
        updateOnlineCounter();
      }
    });

    ch.on('broadcast', { event: 'village_chat' }, (msg) => {
      if (villageChannel !== ch) return;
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
        const gDef = (lobbySelectedGameId && window.ArcadaOnline)
          ? window.ArcadaOnline.getGameDef(lobbySelectedGameId)
          : null;
        if (gDef) {
          showToast('SALON PRIVÉ', `Le Chef a choisi : ${gDef.name}`);
        }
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
              if (remotePlayers.size === 0 && !lobbyCreatorPrivilege) {
                openLobbyEmptyModal();
              }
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

    // Références HUD Salon Privé (Vague 4A)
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
      document.title = `Salon Privé ${lobbyCode} — Arcada`;
      if (hudPublicEl) hudPublicEl.classList.add('hidden');
      if (hudLobbyEl) hudLobbyEl.classList.remove('hidden');
      const chatTitleEl = document.getElementById('villageChatTitle');
      if (chatTitleEl) chatTitleEl.textContent = `TCHAT DU SALON ${lobbyCode}`;
      if (chatInputEl) chatInputEl.placeholder = 'Message privé du salon (T)...';
      // Mettre l'onglet ONLINE actif dans la navbar en mode salon privé
      document.querySelectorAll('.nav-links .nav-link').forEach((lnk) => {
        const href = String(lnk.getAttribute('href') || '');
        lnk.classList.toggle('active', href.includes('online.html'));
      });
      renderLobbyHud();
    }

    const privateLobbyBtn = document.getElementById('villagePrivateLobbyBtn');
    if (privateLobbyBtn) {
      privateLobbyBtn.addEventListener('click', openPrivateLobbyAccessModal);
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
    if (lobbyChooseGameBtnEl) {
      lobbyChooseGameBtnEl.addEventListener('click', openLobbyGamePickerModal);
    }
    if (lobbyLaunchBtnEl) {
      lobbyLaunchBtnEl.addEventListener('click', launchLobbyMatch);
    }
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

    markQuestDone('visit_village');
    buildCollisionGrid();
    buildStaticMap();
    initParticlesAndFauna();
    syncWeatherBadge();
    bindTouchJoystick();
    updateTouchJoystickVisibility();

    // Verrouillage strict anti-scroll à la molette sur la fenêtre du village
    stageWrapEl.addEventListener('wheel', (e) => {
      if (e.target && e.target.closest && (e.target.closest('.village-chat-log') || e.target.closest('.village-modal-card'))) {
        return;
      }
      e.preventDefault();
    }, { passive: false });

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
    const chatHeadEl = document.getElementById('villageChatHead');
    function setVillageChatCollapsed(collapsed) {
      if (!chatBoxEl) return;
      chatBoxEl.classList.toggle('is-collapsed', collapsed);
      if (chatToggleBtn) chatToggleBtn.textContent = collapsed ? '+' : '-';
    }
    if (chatBoxEl) {
      setVillageChatCollapsed(true);
    }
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

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleCanvasClick);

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
        loadTop3Leaderboard();
        connectVillageRealtime();
        syncSiteActivityAvatars();
        updateOnlineCounter();
      });
      window.ArcadaAuth.onChange(() => {
        const prevId = me.id;
        syncIdentityFromAuth();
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
        window.ArcadaAuth.onOnlineCount(() => {
          syncSiteActivityAvatars();
        });
      }
    } else {
      me.cfg = loadLocalAvatarCfg();
      updateOnlineCounter();
    }

    window.addEventListener('pagehide', () => {
      villageChannelSubscribed = false;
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
    openArcadeHallModal,
    openPrivateLobbyAccessModal
  });
})();
