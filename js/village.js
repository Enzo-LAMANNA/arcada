// Arcada — Refonte Village Nocturne 16-bit « Arcada »
// Vue globale figée Point & Click, OffscreenCanvas 1600x900 pré-rendu 60 FPS,
// DA RPG/GBA 16-bit détaillée, sprites 4 frames autonomes, Podium Top 3 espacé,
// Ambiance sonore nocturne, Tchat temps réel, Amis & Pluie nocturne.
(function () {
  if (window.ArcadaVillage) return;

  // Résolution logique 16:9 (800x450) rendue à l'échelle pixel exacte 2x => 1600x900 OffscreenCanvas
  const WORLD_W = 800;
  const WORLD_H = 450;
  const PIXEL_SCALE = 2;
  const CACHE_W = WORLD_W * PIXEL_SCALE; // 1600
  const CACHE_H = WORLD_H * PIXEL_SCALE; // 900
  const FIXED_DT = 1 / 60;
  const CHAT_COOLDOWN_MS = 2000;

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

  // ==================== LIEUX INTERACTIFS (7 BÂTIMENTS / TABLEAUX + PODIUM) ====================
  const BUILDINGS = [
    {
      id: 'arcade',
      style: 'arcade',
      name: "GRANDE SALLE D'ARCADE",
      subtitle: 'Accès rapide aux mini-jeux & catalogue',
      x: 54, y: 50, w: 146, h: 88,
      roofMain: '#1c6db8', roofMid: '#2684d4', roofHi: '#56c2ff', roofDark: '#104073',
      wallMain: '#c4a682', wallMid: '#a88864', wallDark: '#73593e', trim: '#38bdf8',
      sign: 'ARCADE', signColor: '#ff2b85',
      chimney: { ox: 118, oy: -10 },
      action: 'open_arcade'
    },
    {
      id: 'tower',
      style: 'tower',
      name: 'TOUR DES CLASSEMENTS',
      subtitle: 'Ouvrir leaderboard.html',
      x: 336, y: 18, w: 128, h: 98,
      roofMain: '#28529e', roofMid: '#3a6ec9', roofHi: '#70b0ff', roofDark: '#173063',
      wallMain: '#8b99b5', wallMid: '#6b7996', wallDark: '#47526b', trim: '#facc15',
      sign: 'CLASSEMENT', signColor: '#facc15',
      chimney: null,
      action: 'href', href: 'leaderboard.html'
    },
    {
      id: 'pantheon',
      style: 'pantheon',
      name: 'PANTHÉON DES TROPHÉES',
      subtitle: 'Ouvrir succes.html',
      x: 598, y: 50, w: 146, h: 88,
      roofMain: '#b87f1e', roofMid: '#d69929', roofHi: '#ffda59', roofDark: '#754b0d',
      wallMain: '#b5bed4', wallMid: '#8f9ab5', wallDark: '#5b6580', trim: '#facc15',
      sign: 'TROPHEES', signColor: '#fde047',
      chimney: null,
      action: 'href', href: 'succes.html'
    },
    {
      id: 'cabin',
      style: 'cottage',
      name: 'ATELIER AVATAR',
      subtitle: 'Personnaliser ton personnage 16-bit',
      x: 68, y: 294, w: 126, h: 80,
      roofMain: '#b53145', roofMid: '#d44258', roofHi: '#ff7a8d', roofDark: '#6e1928',
      wallMain: '#d1b592', wallMid: '#b59672', wallDark: '#7d6245', trim: '#fb7185',
      sign: 'ATELIER', signColor: '#fb7185',
      chimney: { ox: 18, oy: -9 },
      action: 'open_cabin'
    },
    {
      id: 'shop',
      style: 'shop',
      name: "BOUTIQUE D'ARCADA",
      subtitle: 'Ouvrir boutique.html',
      x: 518, y: 296, w: 124, h: 78,
      roofMain: '#1f805c', roofMid: '#2aa174', roofHi: '#62e0ab', roofDark: '#114d37',
      wallMain: '#c9ad8a', wallMid: '#ab8d68', wallDark: '#755c3f', trim: '#4ade80',
      sign: 'BOUTIQUE', signColor: '#4ade80',
      chimney: { ox: 96, oy: -9 },
      action: 'href', href: 'boutique.html'
    }
  ];

  const BOARDS = [
    {
      id: 'suggestions',
      name: 'TABLEAU DES SUGGESTIONS',
      subtitle: 'Proposer une idée (suggestions.html)',
      x: 214, y: 188, w: 46, h: 36,
      color: '#38bdf8', label: 'IDEES',
      action: 'href', href: 'suggestions.html'
    },
    {
      id: 'quests',
      name: 'TABLEAU DES QUÊTES',
      subtitle: 'Consulter les quêtes du jour',
      x: 540, y: 188, w: 46, h: 36,
      color: '#facc15', label: 'QUETES',
      action: 'open_quests'
    }
  ];

  // Podium Top 3 Mondial au nord de la place centrale (largeur généreuse anti-chevauchement)
  const PODIUM = {
    id: 'podium',
    x: 298, y: 138, w: 204, h: 52,
    name: 'PODIUM TOP 3 MONDIAL',
    subtitle: 'Voir les 3 meilleurs joueurs & ajouter en ami'
  };

  // Fontaine centrale en pierre (place centrale sud)
  const FOUNTAIN = {
    id: 'fountain',
    x: 400, y: 266, rx: 28, ry: 20,
    name: 'FONTAINE CENTRALE',
    subtitle: 'Cliquer pour jeter un Arcoin porte-bonheur',
    messages: [
      'Plouf ! Tu lances un Arcoin brillant dans la fontaine étoilée.',
      'L\'eau scintille sous la lune... Ton prochain high-score sera légendaire !',
      'Un doux clapotis résonne sur la place nocturne d\'Arcada.'
    ],
    msgIdx: 0
  };

  // Éléments interactifs d'ambiance supplémentaires
  const AMBIENT_PROPS = [
    {
      id: 'campfire',
      type: 'campfire',
      x: 256, y: 350, w: 32, h: 28,
      name: 'FEU DE CAMP NOCTURNE',
      subtitle: 'Cliquer pour raviver les braises',
      sfx: 'campfire',
      messages: [
        'Les braises crépitent doucement et réchauffent les promeneurs.',
        'Une nuée d\'étincelles dorées s\'élève dans le ciel nocturne !',
        'Rien de tel qu\'un feu de camp entre deux parties d\'arcade.'
      ],
      msgIdx: 0
    },
    {
      id: 'mailbox',
      type: 'mailbox',
      x: 204, y: 356, w: 16, h: 22,
      name: 'BOÎTE AUX LETTRES',
      subtitle: 'Cliquer pour relever le courrier du village',
      sfx: 'mailbox',
      messages: [
        'Carte postale d\'Intakk_II : « Bienvenue dans le nouveau village nocturne ! »',
        'Note anonyme : « Astuce : clique sur un joueur qui se promène pour l\'ajouter en ami ! »',
        'Courrier de la Tour : « Le Top 3 mondial est mis à jour en direct sur le podium. »'
      ],
      msgIdx: 0
    },
    {
      id: 'sign_west',
      type: 'signpost',
      x: 214, y: 264, w: 18, h: 22,
      name: 'PANNEAU OUEST',
      subtitle: 'Indications du quartier Ouest',
      sfx: 'signpost',
      messages: [
        'NORD : Grande Salle d\'Arcade | SUD : Atelier Avatar & Feu de camp | EST : Place Centrale.'
      ],
      msgIdx: 0
    },
    {
      id: 'sign_east',
      type: 'signpost',
      x: 568, y: 264, w: 18, h: 22,
      name: 'PANNEAU EST',
      subtitle: 'Indications du quartier Est',
      sfx: 'signpost',
      messages: [
        'NORD : Panthéon des Trophées | SUD : Boutique & Lac étoilé | OUEST : Fontaine Centrale.'
      ],
      msgIdx: 0
    }
  ];

  // Lampadaires nocturnes (cliquables pour scintillement + halos ambrés)
  const LAMPS = [
    { id: 'lamp_nw', x: 280, y: 162, boost: 0 },
    { id: 'lamp_ne', x: 520, y: 162, boost: 0 },
    { id: 'lamp_sw', x: 280, y: 304, boost: 0 },
    { id: 'lamp_se', x: 520, y: 304, boost: 0 },
    { id: 'lamp_arc', x: 208, y: 146, boost: 0 },
    { id: 'lamp_pan', x: 590, y: 146, boost: 0 },
    { id: 'lamp_cab', x: 202, y: 382, boost: 0 },
    { id: 'lamp_shp', x: 504, y: 382, boost: 0 }
  ];

  // Arbres feuillus ronds 16-bit (4 nuances + ombre) disposés autour du village
  const TREES = [
    { x: 18, y: 22, variant: 0 }, { x: 230, y: 20, variant: 1 }, { x: 284, y: 34, variant: 2 },
    { x: 486, y: 32, variant: 1 }, { x: 540, y: 20, variant: 0 }, { x: 752, y: 24, variant: 2 },
    { x: 16, y: 144, variant: 1 }, { x: 754, y: 146, variant: 0 },
    { x: 14, y: 256, variant: 2 }, { x: 754, y: 252, variant: 1 },
    { x: 20, y: 378, variant: 0 }, { x: 294, y: 394, variant: 1 }, { x: 454, y: 392, variant: 2 },
    { x: 644, y: 274, variant: 0 }
  ];

  // Buissons fleuris (statiques sur la carte)
  const BUSHES = [
    { x: 206, y: 88, flower: '#ff6b9d' }, { x: 576, y: 90, flower: '#fde047' },
    { x: 54, y: 152, flower: '#60a5fa' }, { x: 716, y: 150, flower: '#fde047' },
    { x: 56, y: 278, flower: '#ff6b9d' }, { x: 626, y: 278, flower: '#60a5fa' },
    { x: 144, y: 396, flower: '#fde047' }, { x: 592, y: 392, flower: '#ff6b9d' },
    { x: 344, y: 398, flower: '#60a5fa' }, { x: 422, y: 398, flower: '#fde047' }
  ];

  // ==================== GRAPHE DE PROMENADE AUTONOME (CHEMINS DU VILLAGE) ====================
  // Chaque personnage (joueur, joueurs connectés et PNJ) se promène tout seul d'un point à l'autre !
  const WAYPOINTS = [
    { id: 'plaza_s',    x: 400, y: 312, pause: true, look: 'up' },     // 0 - Sud fontaine
    { id: 'plaza_sw',   x: 326, y: 288, pause: true, look: 'right' },  // 1 - Sud-ouest fontaine
    { id: 'plaza_se',   x: 474, y: 288, pause: true, look: 'left' },   // 2 - Sud-est fontaine
    { id: 'plaza_w',    x: 306, y: 236, pause: false },                // 3 - Ouest place
    { id: 'plaza_e',    x: 494, y: 236, pause: false },                // 4 - Est place
    { id: 'plaza_nw',   x: 332, y: 206, pause: true, look: 'up' },     // 5 - Devant Podium gauche
    { id: 'plaza_ne',   x: 468, y: 206, pause: true, look: 'up' },     // 6 - Devant Podium droite
    { id: 'road_w_mid', x: 242, y: 244, pause: true, look: 'up' },     // 7 - Devant Tableau Idées
    { id: 'road_w_far', x: 132, y: 244, pause: false },                // 8 - Carrefour Ouest
    { id: 'arcade_dr',  x: 132, y: 158, pause: true, look: 'up' },     // 9 - Devant Grande Salle
    { id: 'cabin_dr',   x: 132, y: 390, pause: true, look: 'up' },     // 10 - Devant Atelier Avatar
    { id: 'camp_side',  x: 240, y: 384, pause: true, look: 'up' },     // 11 - Près du Feu de camp
    { id: 'road_e_mid', x: 558, y: 244, pause: true, look: 'up' },     // 12 - Devant Tableau Quêtes
    { id: 'road_e_far', x: 668, y: 244, pause: false },                // 13 - Carrefour Est
    { id: 'panth_dr',   x: 668, y: 158, pause: true, look: 'up' },     // 14 - Devant Panthéon
    { id: 'shop_dr',    x: 576, y: 390, pause: true, look: 'up' },     // 15 - Devant Boutique
    { id: 'pier_edge',  x: 644, y: 390, pause: true, look: 'right' },  // 16 - Ponton du Lac
    { id: 'south_ave',  x: 400, y: 384, pause: false },                // 17 - Allée Sud
    { id: 'tower_w',    x: 294, y: 146, pause: true, look: 'up' },     // 18 - Accès Tour Ouest
    { id: 'tower_e',    x: 506, y: 146, pause: true, look: 'up' }      // 19 - Accès Tour Est
  ];

  const WAYPOINT_LINKS = [
    [1, 2, 17],         // 0 plaza_s
    [0, 3],             // 1 plaza_sw
    [0, 4],             // 2 plaza_se
    [1, 5, 7],          // 3 plaza_w
    [2, 6, 12],         // 4 plaza_e
    [3, 6, 18],         // 5 plaza_nw
    [4, 5, 19],         // 6 plaza_ne
    [3, 8],             // 7 road_w_mid
    [7, 9, 10],         // 8 road_w_far
    [8],                // 9 arcade_dr
    [8, 11],            // 10 cabin_dr
    [10, 17],           // 11 camp_side
    [4, 13],            // 12 road_e_mid
    [12, 14],           // 13 road_e_far
    [13],               // 14 panth_dr
    [17, 16, 2],        // 15 shop_dr
    [15],               // 16 pier_edge
    [0, 11, 15],        // 17 south_ave
    [5],                // 18 tower_w
    [6]                 // 19 tower_e
  ];

  // PNJ d'ambiance autonomes
  const NPCS = [
    {
      id: 'npc_keeper',
      name: 'GARDIEN PIXEL',
      wp: 9, targetWp: 8, x: 132, y: 158, dir: 'down', walkFrame: 0, isWalking: false,
      pauseTimer: 2.0, speed: 34,
      cfg: { skin: 0, hairStyle: 3, hairColor: 4, outfit: 1, outfitColor: 0, accessory: 1 },
      lines: [
        'Bienvenue dans le village nocturne d\'Arcada !',
        'Clique sur la Grande Salle pour lancer un jeu.',
        'Les grillons chantent doucement ce soir...'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0, nextAutoTalk: 8
    },
    {
      id: 'npc_smith',
      name: 'FORGERON 16-BIT',
      wp: 11, targetWp: 17, x: 240, y: 384, dir: 'up', walkFrame: 0, isWalking: false,
      pauseTimer: 3.2, speed: 30,
      cfg: { skin: 2, hairStyle: 5, hairColor: 7, outfit: 3, outfitColor: 4, accessory: 5 },
      lines: [
        'Le feu de camp crépite bien cette nuit !',
        'Passe à l\'Atelier pour relooker ton avatar.',
        'La pluie nocturne se règle dans les Paramètres.'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0, nextAutoTalk: 14
    },
    {
      id: 'npc_scout',
      name: 'ÉCLAIREUSE QUÊTES',
      wp: 12, targetWp: 4, x: 558, y: 244, dir: 'left', walkFrame: 0, isWalking: false,
      pauseTimer: 2.5, speed: 36,
      cfg: { skin: 1, hairStyle: 2, hairColor: 3, outfit: 2, outfitColor: 2, accessory: 2 },
      lines: [
        'Jette un œil au Tableau des Quêtes !',
        'Clique sur un joueur connecté pour l\'ajouter en ami.',
        'Le Top 3 mondial brille au centre de la place !'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0, nextAutoTalk: 19
    },
    {
      id: 'npc_fisher',
      name: 'VEILLEUR DU QUAI',
      wp: 16, targetWp: 15, x: 644, y: 390, dir: 'right', walkFrame: 0, isWalking: false,
      pauseTimer: 4.5, speed: 28,
      cfg: { skin: 3, hairStyle: 0, hairColor: 1, outfit: 4, outfitColor: 5, accessory: 4 },
      lines: [
        'Les reflets de la lune dansent sur le lac...',
        '60 FPS constants et ambiance 16-bit garantie !',
        'Tu as essayé de cliquer sur la fontaine ?'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0, nextAutoTalk: 24
    },
    {
      id: 'npc_bard',
      name: 'CHRONIQUEUR',
      wp: 1, targetWp: 0, x: 326, y: 288, dir: 'right', walkFrame: 0, isWalking: false,
      pauseTimer: 3.0, speed: 32,
      cfg: { skin: 0, hairStyle: 4, hairColor: 2, outfit: 0, outfitColor: 3, accessory: 0 },
      lines: [
        'La Tour des Classements recense tous les records.',
        'Appuie sur T pour discuter avec le village !',
        'Chaque bâtiment cache une porte vers Arcada.'
      ],
      lineIdx: 0, bubbleText: '', bubbleTimer: 0, nextAutoTalk: 11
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
    { id: 'visit_village', title: 'EXPLORATEUR NOCTURNE', desc: 'Visiter le village nocturne d\'Arcada.', reward: 'STATUT EXPLORATEUR' },
    { id: 'fountain_wish', title: 'VŒU À LA FONTAINE', desc: 'Cliquer sur la fontaine centrale de la place.', reward: 'PORTE-BONHEUR' },
    { id: 'talk_npc', title: 'VOISINAGE PIXEL', desc: 'Discuter avec un habitant du village.', reward: 'BONNE HUMEUR' },
    { id: 'say_hello', title: 'SALUT AU VILLAGE', desc: 'Envoyer un message dans le tchat du village.', reward: 'VOIX D\'ARCADA' },
    { id: 'custom_avatar', title: 'RELOOKING 16-BIT', desc: 'Personnaliser son sprite dans l\'Atelier Avatar.', reward: 'STYLE VALIDÉ' },
    { id: 'check_podium', title: 'RÊVE DE PODIUM', desc: 'Inspecter le Podium Top 3 Mondial.', reward: 'ESPRIT COMPÉTITIF' }
  ];

  // ==================== ÉTAT PRINCIPAL ====================
  let mounted = false;
  let canvas, ctx;
  let staticOffscreen = null; // OffscreenCanvas 1600x900 pré-rendu une seule fois
  let rafId = null;
  let lastTs = 0;
  let accTime = 0;
  let animTime = 0;

  // Transformation écran <-> monde (grande carte figée centrée)
  const viewRect = { scale: 1, offX: 0, offY: 0, drawW: WORLD_W, drawH: WORLD_H };

  // Joueur local (se promène tout seul le long des chemins du village)
  const me = {
    id: 'guest_' + Math.random().toString(36).slice(2, 8),
    userId: null,
    username: 'INVITÉ',
    wp: 0,
    targetWp: 2,
    x: WAYPOINTS[0].x,
    y: WAYPOINTS[0].y,
    dir: 'down',
    walkFrame: 0,
    isWalking: false,
    pauseTimer: 1.4,
    speed: 38,
    cfg: Object.assign({}, DEFAULT_AVATAR_CFG),
    bubbleText: '',
    bubbleTimer: 0
  };

  // Autres joueurs connectés en temps réel (Supabase Presence)
  const remotePlayers = new Map();
  let villageChannel = null;
  let lastBroadcastPosAt = 0;
  let lastChatSentAt = 0;

  // Top 3 Mondial
  let top3Players = [];
  const top3AvatarImgs = new Map();

  // Survol Point & Click
  let hoveredTarget = null;
  let mouseClientX = 0;
  let mouseClientY = 0;

  // Particules & effets visuels
  const rainDrops = [];
  const fireflies = [];
  const smokePuffs = [];
  const sparkleBursts = [];
  let rainEnabled = true;
  let toastTimer = null;

  // Éléments DOM
  let stageWrapEl, tooltipEl, tooltipTitleEl, tooltipSubEl;
  let toastEl, toastTagEl, toastMsgEl;
  let onlineCountEl, ambienceBtnEl;
  let chatBoxEl, chatLogEl, chatInputEl, chatErrEl, chatToggleBtn;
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

  function initParticles() {
    rainDrops.length = 0;
    for (let i = 0; i < 120; i++) {
      rainDrops.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        len: 4 + Math.floor(Math.random() * 5),
        speed: 175 + Math.random() * 80
      });
    }
    fireflies.length = 0;
    for (let i = 0; i < 28; i++) {
      fireflies.push({
        x: 30 + Math.random() * (WORLD_W - 60),
        y: 30 + Math.random() * (WORLD_H - 60),
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 11,
        vy: (Math.random() - 0.5) * 9,
        color: i % 4 === 0 ? '#7dd3fc' : '#fde047'
      });
    }
  }

  // ==================== OFFSCREEN CANVAS 1600x900 : DÉCOR STATIQUE RPG 16-BIT NOCTURNE ====================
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
    // 1. On dessine le pixel art logique 800x450 sur un canvas intermédiaire
    const logicCanvas = createCacheCanvas(WORLD_W, WORLD_H);
    const m = logicCanvas.getContext('2d');
    m.imageSmoothingEnabled = false;

    // --- A. HERBE NOCTURNE TEXTURÉE MULTI-TONS (ZÉRO DAMIER GÉANT) ---
    // Base vert-nuit profond avec nappes organiques multi-tons & touffes pixel art
    m.fillStyle = '#122a27';
    m.fillRect(0, 0, WORLD_W, WORLD_H);

    // Nappes d'herbe organiques (cellules 8x8 adoucies par bruit cohérent)
    const grassShades = ['#0f2422', '#132d29', '#173630', '#1c4038'];
    for (let gy = 0; gy < WORLD_H; gy += 8) {
      for (let gx = 0; gx < WORLD_W; gx += 8) {
        const wave = Math.sin(gx * 0.022) * Math.cos(gy * 0.026) + Math.sin((gx + gy) * 0.015) * 0.6;
        const jitter = (seededRand(gx, gy) - 0.5) * 0.65;
        const idx = Math.max(0, Math.min(3, Math.floor((wave + jitter + 1.55) * 1.25)));
        m.fillStyle = grassShades[idx];
        m.fillRect(gx, gy, 8, 8);
      }
    }

    // Détails fins d'herbe (touffes 16-bit, trèfles, petites fleurs nocturnes)
    for (let ty = 8; ty < WORLD_H - 8; ty += 12) {
      for (let tx = 8; tx < WORLD_W - 8; tx += 12) {
        const r = seededRand(tx * 3, ty * 5);
        const ox = Math.floor(seededRand(tx + 7, ty) * 7);
        const oy = Math.floor(seededRand(tx, ty + 11) * 7);
        const px = tx + ox;
        const py = ty + oy;
        if (r < 0.28) {
          // Touffe d'herbe 3 brins
          m.fillStyle = '#0c1d1b';
          m.fillRect(px, py + 2, 5, 1);
          m.fillStyle = '#255246';
          m.fillRect(px, py + 1, 1, 2);
          m.fillRect(px + 2, py, 1, 3);
          m.fillRect(px + 4, py + 1, 1, 2);
        } else if (r < 0.34) {
          // Touffe claire
          m.fillStyle = '#2d6354';
          m.fillRect(px + 1, py, 1, 2);
          m.fillRect(px + 3, py + 1, 1, 2);
        } else if (r > 0.945) {
          // Petite fleur nocturne
          m.fillStyle = '#234f42';
          m.fillRect(px, py + 2, 3, 2);
          m.fillStyle = r > 0.975 ? '#fde047' : (r > 0.96 ? '#93c5fd' : '#fda4af');
          m.fillRect(px + 1, py, 2, 2);
          m.fillStyle = '#ffffff';
          m.fillRect(px + 1, py, 1, 1);
        }
      }
    }

    // --- B. CHEMINS EN TERRE AVEC BORDURES HERBEUSES ARRONDIES (STYLE GBA/RPG) ---
    // Masque booléen sur grille 4x4 px pour des bords arrondis naturels et sans couture !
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
          // Coins arrondis pixel art
          const dx = Math.min(gx - x0, x1 - gx);
          const dy = Math.min(gy - y0, y1 - gy);
          if (padRound > 0 && dx + dy < padRound) continue;
          roadMask[gy * GW + gx] = 1;
        }
      }
    }

    // Réseau de chemins reliant tous les bâtiments et la place centrale
    markRoadRect(108, 224, 584, 38, 2); // Grande avenue Est-Ouest
    markRoadRect(114, 134, 36, 268, 2); // Rue Ouest (Salle d'Arcade <-> Atelier)
    markRoadRect(650, 134, 36, 128, 2); // Rue Nord-Est (Panthéon)
    markRoadRect(114, 368, 542, 32, 2); // Allée Sud (Atelier <-> Feu <-> Boutique <-> Ponton)
    markRoadRect(380, 114, 40, 280, 2); // Axe Nord-Sud (Tour <-> Place <-> Allée Sud)
    markRoadRect(558, 250, 36, 140, 2); // Liaison Est -> Boutique
    markRoadRect(284, 152, 232, 160, 4); // Sous-base élargie autour de la place centrale

    // 1er passage : bordure ombre herbe + liseré terre sombre autour des chemins
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        if (!roadMask[gy * GW + gx]) continue;
        const px = gx * 4;
        const py = gy * 4;
        const up = gy > 0 ? roadMask[(gy - 1) * GW + gx] : 0;
        const dn = gy < GH - 1 ? roadMask[(gy + 1) * GW + gx] : 0;
        const lt = gx > 0 ? roadMask[gy * GW + (gx - 1)] : 0;
        const rt = gx < GW - 1 ? roadMask[gy * GW + (gx + 1)] : 0;

        // Fond terre nocturne nuancée
        const rn = seededRand(gx * 5, gy * 9);
        m.fillStyle = rn < 0.22 ? '#594333' : (rn > 0.78 ? '#6d5440' : '#634c3a');
        m.fillRect(px, py, 4, 4);

        // Bordure supérieure herbe qui déborde légèrement (look GBA 16-bit !)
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

        // Petits cailloux & reflets sur la terre
        if (up && dn && lt && rt) {
          if (rn > 0.94) {
            m.fillStyle = '#856a52';
            m.fillRect(px + 1, py + 1, 2, 1);
          } else if (rn < 0.05) {
            m.fillStyle = '#473426';
            m.fillRect(px + 1, py + 2, 2, 1);
          }
        }
      }
    }

    // --- C. GRAND PAVAGE EN PIERRE DE LA PLACE CENTRALE ---
    const plX = 290, plY = 158, plW = 220, plH = 148;
    // Bordure pierre sombre extérieure
    m.fillStyle = '#151c30';
    m.fillRect(plX - 3, plY - 3, plW + 6, plH + 6);
    m.fillStyle = '#344163';
    m.fillRect(plX - 1, plY - 1, plW + 2, plH + 2);

    // Pavés de pierre détaillés 12x10 avec biseau clair et joint sombre
    for (let py = plY; py < plY + plH; py += 10) {
      const rowOff = ((py - plY) / 10) % 2 === 0 ? 0 : 6;
      for (let px = plX - rowOff; px < plX + plW; px += 12) {
        const rx = Math.max(plX, px);
        const rw = Math.min(plX + plW, px + 11) - rx;
        if (rw <= 1) continue;
        const tone = seededRand(px, py);
        m.fillStyle = '#1d253d';
        m.fillRect(rx, py, rw + 1, 10);
        m.fillStyle = tone < 0.33 ? '#394669' : (tone > 0.66 ? '#46567d' : '#3f4e73');
        m.fillRect(rx, py, rw, 9);
        // Reflet supérieur du pavé
        m.fillStyle = '#5a6d99';
        m.fillRect(rx + 1, py + 1, Math.max(1, rw - 2), 1);
        m.fillStyle = '#293352';
        m.fillRect(rx, py + 8, rw, 1);
      }
    }

    // Mosaïque circulaire discrète autour de la fontaine centrale
    m.fillStyle = '#253152';
    m.fillRect(FOUNTAIN.x - 36, FOUNTAIN.y - 24, 72, 48);
    m.fillStyle = '#4e628f';
    m.fillRect(FOUNTAIN.x - 34, FOUNTAIN.y - 22, 68, 44);
    m.fillStyle = '#38486e';
    m.fillRect(FOUNTAIN.x - 31, FOUNTAIN.y - 19, 62, 38);

    // Liseré doré/cyan discret aux 4 coins de la place
    const corners = [
      [plX + 2, plY + 2], [plX + plW - 10, plY + 2],
      [plX + 2, plY + plH - 10], [plX + plW - 10, plY + plH - 10]
    ];
    corners.forEach(([cx, cy]) => {
      m.fillStyle = '#223159';
      m.fillRect(cx, cy, 8, 8);
      m.fillStyle = '#facc15';
      m.fillRect(cx + 2, cy + 2, 4, 4);
    });

    // --- D. LAC NOCTURNE (BAS-DROITE) + BERGES ARRONDIES + PONTON EN BOIS ---
    const lkX = 656, lkY = 342, lkW = 136, lkH = 98;
    // Berge sable/terre
    m.fillStyle = '#3b2e24';
    m.fillRect(lkX - 6, lkY - 4, lkW + 10, lkH + 8);
    m.fillStyle = '#5c4836';
    m.fillRect(lkX - 4, lkY - 2, lkW + 6, lkH + 4);
    // Eau profonde & eau de bordure
    m.fillStyle = '#0c2345';
    m.fillRect(lkX, lkY, lkW, lkH);
    m.fillStyle = '#123666';
    m.fillRect(lkX + 3, lkY + 4, lkW - 6, lkH - 7);
    m.fillStyle = '#194985';
    m.fillRect(lkX + 8, lkY + 8, lkW - 16, lkH - 16);
    // Écume de rivage pixel art
    m.fillStyle = '#3877b8';
    m.fillRect(lkX + 2, lkY + 2, lkW - 4, 2);
    m.fillRect(lkX + 2, lkY + 2, 2, lkH - 4);
    // Nénuphars nocturnes
    [[688, 364], [748, 408], [720, 382]].forEach(([nx, ny]) => {
      m.fillStyle = '#0d362d';
      m.fillRect(nx - 1, ny, 9, 6);
      m.fillStyle = '#1f6e55';
      m.fillRect(nx, ny, 7, 5);
      m.fillStyle = '#34a37a';
      m.fillRect(nx + 1, ny + 1, 3, 2);
      m.fillStyle = '#f9a8d4';
      m.fillRect(nx + 4, ny + 1, 2, 2);
    });
    // Ponton en bois détaillé
    m.fillStyle = '#1a110b';
    m.fillRect(644, 376, 36, 24);
    for (let bx = 646; bx < 678; bx += 5) {
      m.fillStyle = '#6e492e';
      m.fillRect(bx, 378, 4, 20);
      m.fillStyle = '#996a46';
      m.fillRect(bx, 378, 4, 3);
      m.fillStyle = '#472d1b';
      m.fillRect(bx, 395, 4, 3);
    }
    // Poteaux du ponton
    [[646, 374], [674, 374], [646, 394], [674, 394]].forEach(([px, py]) => {
      m.fillStyle = '#24160d';
      m.fillRect(px - 1, py - 1, 6, 6);
      m.fillStyle = '#8a5d3b';
      m.fillRect(px, py, 4, 4);
      m.fillStyle = '#ba855b';
      m.fillRect(px + 1, py, 2, 2);
    });

    // --- E. CLÔTURES EN BOIS & MURETS EN PIERRE (STYLE IMAGE 1) ---
    function drawWoodFenceH(x, y, count) {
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
    drawWoodFenceH(36, 206, 5);
    drawWoodFenceH(158, 206, 3);
    drawWoodFenceH(596, 206, 3);
    drawWoodFenceH(696, 206, 5);
    drawWoodFenceH(36, 266, 5);
    drawWoodFenceH(696, 266, 5);

    // Petits murets en pierre au nord (clin d'œil direct Image 1)
    function drawStoneWall(x, y, count) {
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
    drawStoneWall(212, 104, 4);
    drawStoneWall(484, 104, 4);

    // --- F. BUISSONS FLEURIS, SOUCHES, TONNEAUX & CAILLOUX ---
    BUSHES.forEach((b) => drawBushStatic(m, b.x, b.y, b.flower));

    const decorProps = [
      { type: 'stump', x: 222, y: 314 },
      { type: 'stump', x: 472, y: 368 },
      { type: 'barrel', x: 642, y: 326 },
      { type: 'barrel', x: 652, y: 332 },
      { type: 'rock', x: 266, y: 74 },
      { type: 'rock', x: 520, y: 76 },
      { type: 'rock', x: 86, y: 174 },
      { type: 'rock', x: 716, y: 174 },
      { type: 'log', x: 230, y: 344 },
      { type: 'log', x: 288, y: 348 }
    ];
    decorProps.forEach((p) => drawDecorPropStatic(m, p));

    // --- G. BÂTIMENTS DÉTAILLÉS 16-BIT ---
    BUILDINGS.forEach((b) => drawBuildingStatic(m, b));

    // --- H. TABLEAUX (SUGGESTIONS & QUÊTES) ---
    BOARDS.forEach((bd) => drawBoardStatic(m, bd));

    // --- I. SOCLE DU PODIUM TOP 3 MONDIAL ---
    drawPodiumBaseStatic(m);

    // --- J. BASE DE LA FONTAINE CENTRALE ---
    drawFountainBaseStatic(m);

    // --- K. DÉCORS AMBIANTS STATIQUES (PANNEAUX, BOÎTE AUX LETTRES, CERCLE PIERRES FEU DE CAMP) ---
    AMBIENT_PROPS.forEach((ap) => drawAmbientPropBaseStatic(m, ap));

    // --- L. VOILE NOCTURNE BLEU PROFOND TRÈS DOUX SUR LE DÉCOR STATIQUE ---
    m.fillStyle = 'rgba(8, 16, 44, 0.16)';
    m.fillRect(0, 0, WORLD_W, WORLD_H);

    // 2. Copie à l'échelle exacte 2x sur le grand OffscreenCanvas haute résolution 1600x900
    staticOffscreen = createCacheCanvas(CACHE_W, CACHE_H);
    const sctx = staticOffscreen.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(logicCanvas, 0, 0, CACHE_W, CACHE_H);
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
    // Fleurs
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
    } else if (p.type === 'log') {
      // Rondin pour s'asseoir près du feu de camp
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(p.x, p.y + 7, 18, 3);
      m.fillStyle = '#1f120b';
      m.fillRect(p.x, p.y + 1, 18, 7);
      m.fillStyle = '#70472b';
      m.fillRect(p.x + 1, p.y + 2, 16, 5);
      m.fillStyle = '#9c6843';
      m.fillRect(p.x + 2, p.y + 2, 13, 2);
      m.fillStyle = '#c4966a';
      m.fillRect(p.x + 14, p.y + 2, 3, 5);
    }
  }

  function drawBuildingStatic(m, b) {
    const x = b.x, y = b.y, w = b.w, h = b.h;

    // 1. Ombre portée au sol
    m.fillStyle = 'rgba(4, 7, 18, 0.56)';
    m.fillRect(x + 4, y + h - 4, w + 2, 10);

    // 2. Corps / Murs selon le style
    const roofH = b.style === 'tower' ? 38 : 34;
    const wallY = y + roofH - 4;
    const wallH = h - (roofH - 4);

    // Contour sombre 16-bit
    m.fillStyle = '#0c1021';
    m.fillRect(x, wallY, w, wallH);
    // Mur principal + planches/pierres
    m.fillStyle = b.wallMain;
    m.fillRect(x + 2, wallY + 2, w - 4, wallH - 4);
    m.fillStyle = b.wallMid;
    for (let wy = wallY + 6; wy < y + h - 8; wy += 6) {
      m.fillRect(x + 2, wy, w - 4, 1);
    }
    // Soubassement pierre en bas du mur
    m.fillStyle = '#2c354f';
    m.fillRect(x + 2, y + h - 9, w - 4, 7);
    m.fillStyle = '#475578';
    for (let sx = x + 4; sx < x + w - 6; sx += 10) {
      m.fillRect(sx, y + h - 8, 8, 4);
    }
    // Piliers d'angle bois ou pierre
    m.fillStyle = b.wallDark;
    m.fillRect(x + 2, wallY + 2, 5, wallH - 4);
    m.fillRect(x + w - 7, wallY + 2, 5, wallH - 4);

    // Colonnes spécifiques pour le Panthéon
    if (b.style === 'pantheon') {
      [x + 12, x + 36, x + w - 42, x + w - 18].forEach((cx) => {
        m.fillStyle = '#535e7d';
        m.fillRect(cx, wallY + 2, 6, wallH - 9);
        m.fillStyle = '#dce4f5';
        m.fillRect(cx + 1, wallY + 2, 3, wallH - 10);
        m.fillStyle = '#facc15';
        m.fillRect(cx - 1, wallY + 2, 8, 2);
      });
    }

    // 3. Toit tuilé/bardeaux 16-bit ultra-détaillé (4 nuances + reflets + gouttière)
    m.fillStyle = '#090d1c';
    m.fillRect(x - 4, y + 6, w + 8, roofH - 4);
    m.fillRect(x, y + 2, w, 6);
    m.fillRect(x + 6, y, w - 12, 4);

    // Corps du toit en gradins
    m.fillStyle = b.roofMain;
    m.fillRect(x - 2, y + 7, w + 4, roofH - 8);
    m.fillRect(x + 2, y + 3, w - 4, 6);
    m.fillRect(x + 8, y + 1, w - 16, 4);

    // Faîtage lumineux (reflet lunaire)
    m.fillStyle = b.roofHi;
    m.fillRect(x + 8, y + 2, w - 16, 2);
    m.fillRect(x + 3, y + 5, w - 6, 2);

    // Rangées de tuiles/bardeaux détaillées
    for (let ry = y + 9; ry < y + roofH - 3; ry += 6) {
      const shift = ((ry - y) / 6) % 2 === 0 ? 0 : 4;
      m.fillStyle = b.roofDark;
      m.fillRect(x - 2, ry + 4, w + 4, 2);
      for (let rx = x + shift; rx < x + w - 4; rx += 9) {
        m.fillStyle = b.roofMid;
        m.fillRect(rx, ry, 7, 4);
        m.fillStyle = b.roofHi;
        m.fillRect(rx + 1, ry, 4, 1);
        m.fillStyle = b.roofDark;
        m.fillRect(rx + 7, ry, 1, 4);
      }
    }

    // Bordure bois / avant-toit
    m.fillStyle = '#3b2416';
    m.fillRect(x - 4, y + roofH - 2, w + 8, 3);
    m.fillStyle = '#9e6b43';
    m.fillRect(x - 3, y + roofH - 1, w + 6, 1);

    // Flèche / clocheton central pour la Tour des Classements
    if (b.style === 'tower') {
      const cx = x + Math.floor(w / 2);
      m.fillStyle = '#090d1c';
      m.fillRect(cx - 14, y - 10, 28, 16);
      m.fillStyle = b.roofMain;
      m.fillRect(cx - 12, y - 8, 24, 12);
      m.fillStyle = b.roofHi;
      m.fillRect(cx - 6, y - 10, 12, 3);
      // Cadran/Emblème doré
      m.fillStyle = '#facc15';
      m.fillRect(cx - 5, y - 5, 10, 8);
      m.fillStyle = '#1e2956';
      m.fillRect(cx - 3, y - 3, 6, 4);
      m.fillStyle = '#fef08a';
      m.fillRect(cx - 1, y - 2, 2, 2);
    }

    // Fronton doré pour le Panthéon
    if (b.style === 'pantheon') {
      const cx = x + Math.floor(w / 2);
      m.fillStyle = '#754b0d';
      m.fillRect(cx - 12, y + 6, 24, 14);
      m.fillStyle = '#facc15';
      m.fillRect(cx - 5, y + 8, 10, 6);
      m.fillRect(cx - 2, y + 14, 4, 3);
      m.fillRect(cx - 6, y + 17, 12, 2);
    }

    // 4. Cheminée en brique/pierre
    if (b.chimney) {
      const chx = x + b.chimney.ox;
      const chy = y + b.chimney.oy;
      m.fillStyle = '#0c1021';
      m.fillRect(chx - 1, chy - 1, 14, 20);
      m.fillStyle = '#52607d';
      m.fillRect(chx, chy, 12, 18);
      m.fillStyle = '#7989ab';
      m.fillRect(chx + 1, chy + 1, 5, 15);
      m.fillStyle = '#252d42';
      m.fillRect(chx - 1, chy, 14, 3);
      m.fillStyle = '#0e1324';
      m.fillRect(chx + 1, chy, 10, 2);
    }

    // 5. Porte chaleureuse + lueur au seuil
    const doorW = b.style === 'arcade' || b.style === 'tower' ? 24 : 18;
    const doorH = 26;
    const dx = x + Math.floor((w - doorW) / 2);
    const dy = y + h - doorH - 2;
    m.fillStyle = '#0c1021';
    m.fillRect(dx - 2, dy - 2, doorW + 4, doorH + 4);
    m.fillStyle = '#4a2e1b';
    m.fillRect(dx, dy, doorW, doorH);
    m.fillStyle = '#6e462a';
    m.fillRect(dx + 2, dy + 2, doorW - 4, doorH - 4);
    // Double battant ou vitre lumineuse
    m.fillStyle = '#fde047';
    m.fillRect(dx + 3, dy + 3, doorW - 6, 7);
    m.fillStyle = '#fef9c3';
    m.fillRect(dx + 4, dy + 4, Math.max(3, Math.floor(doorW / 3)), 4);
    // Poignée dorée
    m.fillStyle = '#facc15';
    m.fillRect(dx + doorW - 5, dy + 14, 2, 3);
    // Reflet chaud projeté sur le sol devant la porte
    m.fillStyle = 'rgba(253, 224, 71, 0.18)';
    m.fillRect(dx - 4, y + h, doorW + 8, 7);

    // 6. Fenêtres éclairées chaleureuses (avec volets, reflets & jardinières)
    const winPositions = b.style === 'tower'
      ? [[x + 16, wallY + 12], [x + w - 34, wallY + 12], [x + 16, wallY + 34], [x + w - 34, wallY + 34]]
      : [[x + 16, wallY + 14], [x + w - 36, wallY + 14]];

    winPositions.forEach(([wx, wy]) => {
      const ww = 18;
      const wh = 15;
      // Halo mural subtil autour de la fenêtre
      m.fillStyle = 'rgba(253, 224, 71, 0.14)';
      m.fillRect(wx - 4, wy - 3, ww + 8, wh + 6);
      // Cadre
      m.fillStyle = '#12172b';
      m.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      // Vitre chaude ambrée
      m.fillStyle = '#f59e0b';
      m.fillRect(wx, wy, ww, wh);
      m.fillStyle = '#fde047';
      m.fillRect(wx + 1, wy + 1, ww - 2, wh - 3);
      m.fillStyle = '#fef9c3';
      m.fillRect(wx + 2, wy + 2, 5, 4);
      // Croisillons
      m.fillStyle = '#3b2416';
      m.fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
      m.fillRect(wx, wy + Math.floor(wh / 2), ww, 2);
      // Rebord / jardinière fleurie pour l'Atelier
      m.fillStyle = '#70472b';
      m.fillRect(wx - 2, wy + wh + 1, ww + 4, 3);
      if (b.style === 'cottage') {
        m.fillStyle = '#22c55e';
        m.fillRect(wx, wy + wh - 1, ww, 2);
        m.fillStyle = '#fb7185';
        m.fillRect(wx + 3, wy + wh - 2, 2, 2);
        m.fillRect(wx + 12, wy + wh - 2, 2, 2);
      }
    });

    // Auvent rayé devant la Boutique
    if (b.style === 'shop') {
      const ay = wallY + 7;
      for (let ax = x + 10; ax < x + w - 12; ax += 8) {
        m.fillStyle = ((ax - x) / 8) % 2 === 0 ? '#dc2626' : '#fef3c7';
        m.fillRect(ax, ay, 8, 6);
        m.fillStyle = 'rgba(0,0,0,0.3)';
        m.fillRect(ax, ay + 6, 8, 2);
      }
    }

    // 7. Enseigne pixel art lisible
    const sw = Math.min(w - 14, Math.max(58, b.sign.length * 7 + 14));
    const sx = x + Math.floor((w - sw) / 2);
    const sy = y + roofH - 12;
    m.fillStyle = '#070b18';
    m.fillRect(sx - 1, sy - 1, sw + 2, 13);
    m.fillStyle = '#111a38';
    m.fillRect(sx, sy, sw, 11);
    m.fillStyle = b.signColor;
    m.fillRect(sx, sy, sw, 1);
    m.fillRect(sx, sy + 10, sw, 1);
    m.fillStyle = '#ffffff';
    m.font = 'bold 7px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(b.sign, sx + sw / 2, sy + 8);
  }

  function drawBoardStatic(m, bd) {
    // Ombre
    m.fillStyle = 'rgba(0,0,0,0.45)';
    m.fillRect(bd.x + 2, bd.y + bd.h - 2, bd.w - 2, 5);
    // Poteaux
    m.fillStyle = '#1f120b';
    m.fillRect(bd.x + 4, bd.y + 22, 6, 14);
    m.fillRect(bd.x + bd.w - 10, bd.y + 22, 6, 14);
    m.fillStyle = '#734a2d';
    m.fillRect(bd.x + 5, bd.y + 22, 4, 13);
    m.fillRect(bd.x + bd.w - 9, bd.y + 22, 4, 13);
    // Petit toit protecteur
    m.fillStyle = '#0c1021';
    m.fillRect(bd.x - 2, bd.y, bd.w + 4, 7);
    m.fillStyle = '#8a5836';
    m.fillRect(bd.x - 1, bd.y + 1, bd.w + 2, 4);
    m.fillStyle = '#ba8156';
    m.fillRect(bd.x, bd.y + 1, bd.w, 1);
    // Cadre bois + panneau liège/ardoise
    m.fillStyle = '#5e3b22';
    m.fillRect(bd.x, bd.y + 6, bd.w, 19);
    m.fillStyle = '#161f3d';
    m.fillRect(bd.x + 3, bd.y + 8, bd.w - 6, 15);
    // Parchemins épinglés
    m.fillStyle = '#f8fafc';
    m.fillRect(bd.x + 5, bd.y + 10, 9, 10);
    m.fillStyle = '#94a3b8';
    m.fillRect(bd.x + 6, bd.y + 12, 6, 1);
    m.fillRect(bd.x + 6, bd.y + 15, 7, 1);
    m.fillStyle = bd.color;
    m.fillRect(bd.x + 17, bd.y + 10, 11, 7);
    m.fillRect(bd.x + 30, bd.y + 11, 9, 9);
    // Épingles rouges/or
    m.fillStyle = '#ef4444';
    m.fillRect(bd.x + 9, bd.y + 9, 2, 2);
    m.fillRect(bd.x + 22, bd.y + 9, 2, 2);
    // Étiquette lisible sous le toit
    m.fillStyle = '#070b18';
    m.fillRect(bd.x + 2, bd.y - 9, bd.w - 4, 9);
    m.fillStyle = bd.color;
    m.font = 'bold 6px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillText(bd.label, bd.x + bd.w / 2, bd.y - 2);
  }

  function drawPodiumBaseStatic(m) {
    const px = PODIUM.x;
    const py = PODIUM.y;
    const pw = PODIUM.w;

    // Ombre portée
    m.fillStyle = 'rgba(4, 7, 18, 0.55)';
    m.fillRect(px - 3, py + 44, pw + 6, 10);

    // Grand socle pierre sculptée (large 204 px => 3 emplacements très espacés!)
    m.fillStyle = '#11182d';
    m.fillRect(px, py + 34, pw, 16);
    m.fillStyle = '#3f4f75';
    m.fillRect(px + 2, py + 36, pw - 4, 12);
    m.fillStyle = '#5c6f9c';
    m.fillRect(px + 3, py + 36, pw - 6, 2);

    // Marche #2 (Gauche — Argent, centre x = px + 34)
    m.fillStyle = '#182238';
    m.fillRect(px + 10, py + 18, 48, 20);
    m.fillStyle = '#94a3b8';
    m.fillRect(px + 12, py + 20, 44, 16);
    m.fillStyle = '#e2e8f0';
    m.fillRect(px + 12, py + 20, 44, 3);

    // Marche #1 (Centre — Or, centre x = px + 102)
    m.fillStyle = '#3d1e05';
    m.fillRect(px + 74, py + 8, 56, 30);
    m.fillStyle = '#d97706';
    m.fillRect(px + 76, py + 10, 52, 26);
    m.fillStyle = '#fde047';
    m.fillRect(px + 76, py + 10, 52, 4);

    // Marche #3 (Droite — Bronze, centre x = px + 170)
    m.fillStyle = '#2b1507';
    m.fillRect(px + 146, py + 22, 48, 16);
    m.fillStyle = '#9a4d22';
    m.fillRect(px + 148, py + 24, 44, 12);
    m.fillStyle = '#e69863';
    m.fillRect(px + 148, py + 24, 44, 3);

    // Numéros 2 / 1 / 3
    m.font = 'bold 9px Silkscreen, monospace';
    m.textAlign = 'center';
    m.fillStyle = '#0b1026';
    m.fillText('2', px + 34, py + 32);
    m.fillText('1', px + 102, py + 27);
    m.fillText('3', px + 170, py + 34);

    // Plaque « TOP 3 MONDIAL »
    m.fillStyle = '#090e21';
    m.fillRect(px + 54, py + 39, 96, 9);
    m.fillStyle = '#facc15';
    m.font = 'bold 6px Silkscreen, monospace';
    m.fillText('TOP 3 MONDIAL', px + pw / 2, py + 46);
  }

  function drawFountainBaseStatic(m) {
    const cx = FOUNTAIN.x;
    const cy = FOUNTAIN.y;
    // Ombre
    m.fillStyle = 'rgba(4, 7, 18, 0.5)';
    m.fillRect(cx - 26, cy + 10, 52, 10);
    // Bassin pierre octogonal pixel art
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 26, cy - 10, 52, 24);
    m.fillRect(cx - 22, cy - 14, 44, 32);
    // Rebord pierre clair
    m.fillStyle = '#6c7da3';
    m.fillRect(cx - 24, cy - 9, 48, 21);
    m.fillRect(cx - 20, cy - 13, 40, 29);
    m.fillStyle = '#9aaad0';
    m.fillRect(cx - 20, cy - 13, 40, 3);
    // Eau intérieure
    m.fillStyle = '#134e8a';
    m.fillRect(cx - 19, cy - 8, 38, 18);
    m.fillStyle = '#1d6fb8';
    m.fillRect(cx - 16, cy - 6, 32, 14);
    // Colonne centrale en pierre
    m.fillStyle = '#1b243b';
    m.fillRect(cx - 7, cy - 22, 14, 24);
    m.fillStyle = '#7e90b8';
    m.fillRect(cx - 5, cy - 21, 10, 21);
    m.fillStyle = '#b4c4e8';
    m.fillRect(cx - 4, cy - 21, 4, 18);
    // Vasque supérieure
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
      // Cercle de pierres + cendres + bûches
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
      // Bûches croisées
      m.fillStyle = '#4a2b18';
      m.fillRect(cx - 6, cy, 12, 3);
      m.fillRect(cx - 4, cy - 2, 8, 5);
    } else if (ap.type === 'mailbox') {
      const x = ap.x;
      const y = ap.y;
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(x + 2, y + 18, 12, 3);
      m.fillStyle = '#1f120b';
      m.fillRect(x + 6, y + 10, 4, 10);
      m.fillStyle = '#784c2d';
      m.fillRect(x + 7, y + 10, 2, 9);
      // Coffre bleu/rouge
      m.fillStyle = '#0c1021';
      m.fillRect(x + 1, y + 1, 14, 11);
      m.fillStyle = '#2563eb';
      m.fillRect(x + 2, y + 2, 12, 9);
      m.fillStyle = '#60a5fa';
      m.fillRect(x + 3, y + 2, 10, 2);
      m.fillStyle = '#0f172a';
      m.fillRect(x + 4, y + 5, 8, 2);
      // Petit drapeau rouge
      m.fillStyle = '#ef4444';
      m.fillRect(x + 13, y + 3, 3, 2);
      m.fillRect(x + 13, y + 3, 1, 5);
    } else if (ap.type === 'signpost') {
      const x = ap.x;
      const y = ap.y;
      m.fillStyle = 'rgba(0,0,0,0.45)';
      m.fillRect(x + 4, y + 18, 10, 3);
      m.fillStyle = '#1f120b';
      m.fillRect(x + 7, y + 2, 4, 18);
      m.fillStyle = '#734a2d';
      m.fillRect(x + 8, y + 3, 2, 16);
      // Flèches bois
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

  // ==================== ARBRES FEUILLUS RONDS (4 NUANCES) & LAMPADAIRES ====================
  function drawTree(c, t) {
    const x = t.x;
    const y = t.y;
    const palettes = [
      ['#091b18', '#123b31', '#1c5c49', '#2b8265', '#42ab84'],
      ['#0a1d1c', '#15423a', '#216657', '#328c74', '#4cb595'],
      ['#0d1e17', '#1a422e', '#286342', '#3a8758', '#56b076']
    ];
    const p = palettes[t.variant % palettes.length];

    // Ombre elliptique au sol
    c.fillStyle = 'rgba(4, 8, 18, 0.48)';
    c.fillRect(x + 4, y + 30, 26, 7);
    c.fillRect(x + 7, y + 29, 20, 9);

    // Tronc ombragé + racines
    c.fillStyle = '#1c1009';
    c.fillRect(x + 11, y + 20, 12, 14);
    c.fillRect(x + 9, y + 31, 16, 3);
    c.fillStyle = '#5c3822';
    c.fillRect(x + 12, y + 21, 10, 12);
    c.fillStyle = '#825233';
    c.fillRect(x + 13, y + 21, 4, 11);
    c.fillStyle = '#3b2213';
    c.fillRect(x + 19, y + 21, 3, 12);

    // Houppier feuillu rond en 4 nuances + contour sombre
    c.fillStyle = p[0];
    c.fillRect(x + 5, y + 1, 24, 24);
    c.fillRect(x + 2, y + 5, 30, 17);
    c.fillRect(x + 8, y, 18, 26);

    // Nuance 1 (ombre basse)
    c.fillStyle = p[1];
    c.fillRect(x + 3, y + 6, 28, 15);
    c.fillRect(x + 6, y + 2, 22, 22);

    // Nuance 2 (feuillage principal)
    c.fillStyle = p[2];
    c.fillRect(x + 4, y + 6, 24, 12);
    c.fillRect(x + 7, y + 2, 19, 17);

    // Nuance 3 (grappes éclairées par la lune)
    c.fillStyle = p[3];
    c.fillRect(x + 7, y + 3, 15, 9);
    c.fillRect(x + 5, y + 7, 10, 6);
    c.fillRect(x + 17, y + 6, 8, 5);

    // Nuance 4 (reflets supérieurs)
    c.fillStyle = p[4];
    c.fillRect(x + 9, y + 3, 7, 3);
    c.fillRect(x + 6, y + 8, 4, 2);
    c.fillRect(x + 19, y + 7, 3, 2);
  }

  function drawLamp(c, l) {
    const x = l.x;
    const y = l.y;
    // Ombre
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(x - 4, y + 1, 8, 3);
    // Pied fer forgé
    c.fillStyle = '#0c1021';
    c.fillRect(x - 3, y - 1, 6, 3);
    c.fillRect(x - 2, y - 18, 4, 18);
    c.fillStyle = '#475569';
    c.fillRect(x - 1, y - 17, 2, 17);
    // Lanterne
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

  // ==================== SPRITE RPG 16-BIT DÉTAILLÉ (4 FRAMES DE MARCHE) ====================
  function drawPixelCharacter(c, cx, cy, cfg, dir, walkFrame, isWalking) {
    const x = Math.round(cx) - 8;
    const y = Math.round(cy) - 20;
    const skin = AVATAR_SKINS[(cfg.skin || 0) % AVATAR_SKINS.length] || AVATAR_SKINS[0];
    const hair = AVATAR_HAIR_COLORS[(cfg.hairColor || 0) % AVATAR_HAIR_COLORS.length] || AVATAR_HAIR_COLORS[0];
    const out = AVATAR_OUTFIT_COLORS[(cfg.outfitColor || 0) % AVATAR_OUTFIT_COLORS.length] || AVATAR_OUTFIT_COLORS[0];

    // 4 frames nettes : 0 = neutre, 1 = pied gauche avant, 2 = neutre, 3 = pied droit avant
    const step4 = isWalking ? (Math.floor(walkFrame) & 3) : 0;
    const bob = (step4 === 1 || step4 === 3) ? -1 : 0;
    const leftFootY = step4 === 1 ? -1 : (step4 === 3 ? 1 : 0);
    const rightFootY = step4 === 3 ? -1 : (step4 === 1 ? 1 : 0);
    const armSwingL = step4 === 1 ? 1 : (step4 === 3 ? -1 : 0);
    const armSwingR = -armSwingL;

    // 1. Ombre elliptique au sol
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(x + 3, y + 20, 10, 3);
    c.fillRect(x + 4, y + 19, 8, 4);

    // 2. Cape (derrière le corps si tenue === 2)
    if (cfg.outfit === 2) {
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 1, y + 11 + bob, 14, 9);
      c.fillStyle = out.sh;
      c.fillRect(x + 2, y + 12 + bob, 12, 7);
    }

    // 3. Jambes & Bottes détaillées (4 frames)
    c.fillStyle = '#0b0e1d';
    c.fillRect(x + 3, y + 17 + leftFootY, 4, 4);
    c.fillRect(x + 9, y + 17 + rightFootY, 4, 4);
    c.fillStyle = '#2d3748';
    c.fillRect(x + 4, y + 17 + leftFootY, 2, 2);
    c.fillRect(x + 10, y + 17 + rightFootY, 2, 2);
    c.fillStyle = '#5c3c24';
    c.fillRect(x + 4, y + 19 + leftFootY, 2, 1);
    c.fillRect(x + 10, y + 19 + rightFootY, 2, 1);

    // 4. Torse & Tenue détaillée (outline + 3 nuances + ceinture)
    c.fillStyle = '#0b0e1d';
    c.fillRect(x + 3, y + 10 + bob, 10, 8);
    c.fillStyle = out.base;
    c.fillRect(x + 4, y + 11 + bob, 8, 6);
    c.fillStyle = out.hi;
    c.fillRect(x + 4, y + 11 + bob, 8, 2);
    c.fillStyle = out.sh;
    c.fillRect(x + 4, y + 15 + bob, 8, 2);

    // Détails selon style de tenue
    if (cfg.outfit === 0) {
      // Tunique + ceinture dorée
      c.fillStyle = '#4a2e1b';
      c.fillRect(x + 4, y + 15 + bob, 8, 1);
      c.fillStyle = '#facc15';
      c.fillRect(x + 7, y + 15 + bob, 2, 1);
    } else if (cfg.outfit === 1 || cfg.outfit === 5) {
      // Veste / Gamer avec t-shirt clair
      c.fillStyle = '#f8fafc';
      c.fillRect(x + 7, y + 11 + bob, 2, 6);
    } else if (cfg.outfit === 3) {
      // Armure brillante
      c.fillStyle = '#e2e8f0';
      c.fillRect(x + 4, y + 11 + bob, 8, 2);
      c.fillStyle = '#94a3b8';
      c.fillRect(x + 5, y + 13 + bob, 6, 3);
      c.fillStyle = '#facc15';
      c.fillRect(x + 7, y + 12 + bob, 2, 2);
    } else if (cfg.outfit === 4) {
      // Hoodie + cordon
      c.fillStyle = '#f8fafc';
      c.fillRect(x + 6, y + 12 + bob, 1, 2);
      c.fillRect(x + 9, y + 12 + bob, 1, 2);
    }

    // 5. Bras animés + mains
    c.fillStyle = '#0b0e1d';
    c.fillRect(x + 1, y + 11 + bob + armSwingL, 3, 6);
    c.fillRect(x + 12, y + 11 + bob + armSwingR, 3, 6);
    c.fillStyle = out.base;
    c.fillRect(x + 2, y + 11 + bob + armSwingL, 2, 3);
    c.fillRect(x + 12, y + 11 + bob + armSwingR, 2, 3);
    c.fillStyle = skin.base;
    c.fillRect(x + 2, y + 14 + bob + armSwingL, 2, 2);
    c.fillRect(x + 12, y + 14 + bob + armSwingR, 2, 2);

    // 6. Tête RPG 16-bit (outline + 3 nuances peau)
    c.fillStyle = '#0b0e1d';
    c.fillRect(x + 2, y + 2 + bob, 12, 9);
    c.fillRect(x + 3, y + 1 + bob, 10, 11);
    c.fillStyle = skin.base;
    c.fillRect(x + 3, y + 2 + bob, 10, 8);
    c.fillStyle = skin.hi;
    c.fillRect(x + 4, y + 3 + bob, 8, 3);
    c.fillStyle = skin.sh;
    c.fillRect(x + 3, y + 9 + bob, 10, 1);

    // 7. Visage expressif (selon direction)
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : (dir === 'right' ? 1 : 0);
      c.fillStyle = '#0f172a';
      c.fillRect(x + 5 + ex, y + 6 + bob, 2, 2);
      c.fillRect(x + 9 + ex, y + 6 + bob, 2, 2);
      // Petit éclat blanc dans les yeux
      c.fillStyle = '#ffffff';
      c.fillRect(x + 5 + ex, y + 6 + bob, 1, 1);
      c.fillRect(x + 9 + ex, y + 6 + bob, 1, 1);
      // Joues subtiles
      c.fillStyle = 'rgba(244, 63, 94, 0.28)';
      c.fillRect(x + 4 + ex, y + 8 + bob, 1, 1);
      c.fillRect(x + 11 + ex, y + 8 + bob, 1, 1);
    }

    // 8. Cheveux détaillés (outline + 3 nuances)
    if (cfg.hairStyle !== 5) {
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 2, y + 1 + bob, 12, 4);
      c.fillStyle = hair.base;
      c.fillRect(x + 3, y + 1 + bob, 10, 4);
      c.fillStyle = hair.hi;
      c.fillRect(x + 4, y + 1 + bob, 6, 2);
      c.fillStyle = hair.sh;
      c.fillRect(x + 3, y + 4 + bob, 10, 1);

      if (dir === 'up') {
        // Dos de la tête couvert de cheveux
        c.fillStyle = hair.base;
        c.fillRect(x + 3, y + 3 + bob, 10, 6);
        c.fillStyle = hair.sh;
        c.fillRect(x + 3, y + 8 + bob, 10, 2);
      }

      if (cfg.hairStyle === 1) {
        // Pics
        c.fillStyle = hair.base;
        c.fillRect(x + 4, y - 1 + bob, 2, 2);
        c.fillRect(x + 7, y - 2 + bob, 2, 3);
        c.fillRect(x + 10, y - 1 + bob, 2, 2);
      } else if (cfg.hairStyle === 2) {
        // Cheveux longs sur les côtés
        c.fillStyle = hair.base;
        c.fillRect(x + 2, y + 4 + bob, 2, 6);
        c.fillRect(x + 12, y + 4 + bob, 2, 6);
        c.fillStyle = hair.sh;
        c.fillRect(x + 2, y + 9 + bob, 2, 2);
        c.fillRect(x + 12, y + 9 + bob, 2, 2);
      } else if (cfg.hairStyle === 3) {
        // Couette sur le côté
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 12, y + 2 + bob, 4, 6);
        c.fillStyle = hair.base;
        c.fillRect(x + 13, y + 3 + bob, 2, 4);
      } else if (cfg.hairStyle === 4) {
        // Bouclé volumineux
        c.fillStyle = '#0b0e1d';
        c.fillRect(x + 1, y + 1 + bob, 14, 5);
        c.fillStyle = hair.base;
        c.fillRect(x + 2, y + 1 + bob, 12, 4);
        c.fillStyle = hair.hi;
        c.fillRect(x + 3, y + 2 + bob, 4, 1);
        c.fillRect(x + 9, y + 2 + bob, 3, 1);
      }
    }

    // 9. Accessoires 16-bit
    if (cfg.accessory === 1) {
      // Casquette rétro
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 2, y - 1 + bob, 12, 4);
      c.fillStyle = '#ef4444';
      c.fillRect(x + 3, y + bob, 10, 3);
      c.fillStyle = '#fca5a5';
      c.fillRect(x + 4, y + bob, 5, 1);
      c.fillStyle = '#f8fafc';
      c.fillRect(x + 3, y + 2 + bob, 11, 1);
    } else if (cfg.accessory === 2 && dir !== 'up') {
      // Lunettes néon cyan
      c.fillStyle = '#0f172a';
      c.fillRect(x + 4, y + 5 + bob, 8, 3);
      c.fillStyle = '#38bdf8';
      c.fillRect(x + 4, y + 6 + bob, 3, 2);
      c.fillRect(x + 9, y + 6 + bob, 3, 2);
      c.fillStyle = '#bae6fd';
      c.fillRect(x + 4, y + 6 + bob, 1, 1);
      c.fillRect(x + 9, y + 6 + bob, 1, 1);
    } else if (cfg.accessory === 3) {
      // Couronne or (Podium #1 ou Atelier)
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
      // Casque / Écouteurs gamer
      c.fillStyle = '#0b0e1d';
      c.fillRect(x + 1, y + 4 + bob, 3, 5);
      c.fillRect(x + 12, y + 4 + bob, 3, 5);
      c.fillStyle = '#ec4899';
      c.fillRect(x + 2, y + 5 + bob, 2, 3);
      c.fillRect(x + 12, y + 5 + bob, 2, 3);
      c.fillRect(x + 3, y + bob, 10, 1);
    } else if (cfg.accessory === 5) {
      // Bandeau aventurier
      c.fillStyle = '#22c55e';
      c.fillRect(x + 3, y + 3 + bob, 10, 2);
      c.fillStyle = '#86efac';
      c.fillRect(x + 4, y + 3 + bob, 5, 1);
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
    const maxW = 128;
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
    const by = Math.max(6, Math.round(cy) - 36 - h);

    c.fillStyle = '#070b18';
    c.fillRect(bx - 1, by - 1, w + 2, h + 2);
    c.fillStyle = '#fefce8';
    c.fillRect(bx, by, w, h);
    // Petite pointe pixel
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

  // ==================== PODIUM TOP 3 MONDIAL SANS CHEVAUCHEMENT ====================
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
    // 3 emplacements très espacés (68 px d'écart horizontal + étages décalés verticalement)
    // pour que les pseudos & badges (bxstien, larpmanna, Intakk_II...) ne se chevauchent JAMAIS !
    const slots = [
      { idx: 1, x: PODIUM.x + 34,  y: PODIUM.y + 18, labelY: PODIUM.y - 6,  crown: 0, accent: '#cbd5e1' }, // #2 Gauche
      { idx: 2, x: PODIUM.x + 170, y: PODIUM.y + 22, labelY: PODIUM.y - 2,  crown: 0, accent: '#e69863' }, // #3 Droite
      { idx: 0, x: PODIUM.x + 102, y: PODIUM.y + 8,  labelY: PODIUM.y - 20, crown: 3, accent: '#facc15' }  // #1 Centre (plus haut)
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
      drawNameAndBadges(c, slot.x, slot.labelY, p.username, false, false, slot.accent);
    });
  }

  // ==================== IA DE PROMENADE AUTONOME ====================
  function pickNextWaypoint(currentWp, prevWp) {
    const links = WAYPOINT_LINKS[currentWp] || [0];
    if (links.length === 1) return links[0];
    const filtered = links.filter((id) => id !== prevWp);
    const pool = filtered.length ? filtered : links;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function stepAutonomousWalker(actor, dt) {
    if (actor.pauseTimer > 0) {
      actor.pauseTimer = Math.max(0, actor.pauseTimer - dt);
      actor.isWalking = false;
      actor.walkFrame = 0;
      if (actor.pauseTimer === 0) {
        const prev = actor.prevWp;
        actor.prevWp = actor.wp;
        actor.targetWp = pickNextWaypoint(actor.wp, prev);
      }
      return;
    }

    const dest = WAYPOINTS[actor.targetWp] || WAYPOINTS[0];
    const dx = dest.x - actor.x;
    const dy = dest.y - actor.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 2.2) {
      actor.x = dest.x;
      actor.y = dest.y;
      actor.wp = actor.targetWp;
      if (dest.pause && Math.random() < 0.72) {
        actor.pauseTimer = 2.0 + Math.random() * 3.8;
        actor.isWalking = false;
        actor.walkFrame = 0;
        actor.dir = dest.look || 'down';
      } else {
        const prev = actor.prevWp;
        actor.prevWp = actor.wp;
        actor.targetWp = pickNextWaypoint(actor.wp, prev);
      }
      return;
    }

    const step = (actor.speed || 34) * dt;
    actor.x += (dx / dist) * Math.min(step, dist);
    actor.y += (dy / dist) * Math.min(step, dist);
    actor.isWalking = true;
    actor.walkFrame += dt * 7.2;
    if (Math.abs(dx) > Math.abs(dy)) {
      actor.dir = dx < 0 ? 'left' : 'right';
    } else {
      actor.dir = dy < 0 ? 'up' : 'down';
    }
  }

  // ==================== MISE À JOUR LOGIQUE (DELTA-TIME FIXE 60 FPS) ====================
  function stepFixed(dt) {
    animTime += dt;

    // 1. Promenade autonome du joueur local
    stepAutonomousWalker(me, dt);
    if (me.bubbleTimer > 0) {
      me.bubbleTimer = Math.max(0, me.bubbleTimer - dt);
      if (me.bubbleTimer === 0) me.bubbleText = '';
    }

    // 2. Synchronisation douce de la position autonome (~3 Hz) sur Supabase Realtime
    const now = performance.now();
    if (villageChannel && now - lastBroadcastPosAt > 340 && isHubVisible()) {
      lastBroadcastPosAt = now;
      broadcastMyPosition();
    }

    // 3. Joueurs distants connectés (interpolation fluide + promenade locale si inactifs)
    remotePlayers.forEach((rp) => {
      const ddx = rp.tx - rp.x;
      const ddy = rp.ty - rp.y;
      const dist = Math.hypot(ddx, ddy);
      if (dist > 1.2) {
        rp.x += ddx * Math.min(1, dt * 5.5);
        rp.y += ddy * Math.min(1, dt * 5.5);
        rp.isWalking = true;
        rp.walkFrame += dt * 7.2;
        if (Math.abs(ddx) > Math.abs(ddy)) rp.dir = ddx < 0 ? 'left' : 'right';
        else rp.dir = ddy < 0 ? 'up' : 'down';
      } else {
        rp.isWalking = false;
        rp.walkFrame = 0;
        // Si aucun broadcast récent depuis > 4s, on le fait se promener doucement sur le graphe
        if (now - (rp.lastSyncAt || 0) > 4000) {
          stepAutonomousWalker(rp, dt);
          rp.tx = rp.x;
          rp.ty = rp.y;
        }
      }
      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer = Math.max(0, rp.bubbleTimer - dt);
        if (rp.bubbleTimer === 0) rp.bubbleText = '';
      }
    });

    // 4. PNJ autonomes + petites bulles d'ambiance occasionnelles
    NPCS.forEach((npc) => {
      stepAutonomousWalker(npc, dt);
      if (npc.bubbleTimer > 0) {
        npc.bubbleTimer = Math.max(0, npc.bubbleTimer - dt);
        if (npc.bubbleTimer === 0) npc.bubbleText = '';
      } else {
        npc.nextAutoTalk -= dt;
        if (npc.nextAutoTalk <= 0) {
          npc.bubbleText = npc.lines[npc.lineIdx % npc.lines.length];
          npc.lineIdx++;
          npc.bubbleTimer = 4.6;
          npc.nextAutoTalk = 16 + Math.random() * 18;
        }
      }
    });

    // 5. Lampadaires (décroissance du scintillement au clic)
    LAMPS.forEach((l) => {
      if (l.boost > 0) l.boost = Math.max(0, l.boost - dt * 1.6);
    });

    // 6. Particules : Pluie nocturne, Lucioles, Fumée cheminées, Étincelles
    if (rainEnabled) {
      for (let i = 0; i < rainDrops.length; i++) {
        const r = rainDrops[i];
        r.x -= r.speed * 0.16 * dt;
        r.y += r.speed * dt;
        if (r.y > WORLD_H) {
          r.y = -6;
          r.x = Math.random() * (WORLD_W + 40);
        }
        if (r.x < 0) r.x += WORLD_W;
      }
    }

    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      f.phase += dt * 2.2;
      f.x += (f.vx + Math.cos(f.phase) * 5) * dt;
      f.y += (f.vy + Math.sin(f.phase) * 5) * dt;
      if (f.x < 18 || f.x > WORLD_W - 18) f.vx *= -1;
      if (f.y < 18 || f.y > WORLD_H - 18) f.vy *= -1;
    }

    if (Math.random() < dt * 5.2) {
      const chimBlds = BUILDINGS.filter((b) => b.chimney);
      const b = chimBlds[Math.floor(Math.random() * chimBlds.length)];
      if (b) {
        smokePuffs.push({
          x: b.x + b.chimney.ox + 5 + (Math.random() - 0.5) * 3,
          y: b.y + b.chimney.oy - 2,
          life: 2.1,
          maxLife: 2.1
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

    // Lueur dorée douce
    c.fillStyle = `rgba(250, 204, 21, ${(pulse * 0.13).toFixed(3)})`;
    c.fillRect(x, y, w, h);

    // Coins pixel art dorés animés
    c.fillStyle = `rgba(254, 240, 138, ${pulse.toFixed(3)})`;
    const L = 7;
    // Haut-gauche
    c.fillRect(x, y, L, 2);
    c.fillRect(x, y, 2, L);
    // Haut-droite
    c.fillRect(x + w - L, y, L, 2);
    c.fillRect(x + w - 2, y, 2, L);
    // Bas-gauche
    c.fillRect(x, y + h - 2, L, 2);
    c.fillRect(x, y + h - L, 2, L);
    // Bas-droite
    c.fillRect(x + w - L, y + h - 2, L, 2);
    c.fillRect(x + w - 2, y + h - L, 2, L);
  }

  // ==================== RENDU 60 FPS (GRANDE CARTE FIGÉE) ====================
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

    // Fit complet de la carte 800x450 dans tout l'écran (vision d'ensemble 100 % visible)
    const scaleX = canvas.width / WORLD_W;
    const scaleY = canvas.height / WORLD_H;
    const scale = Math.min(scaleX, scaleY);
    const drawW = Math.round(WORLD_W * scale);
    const drawH = Math.round(WORLD_H * scale);
    const offX = Math.floor((canvas.width - drawW) / 2);
    const offY = Math.floor((canvas.height - drawH) / 2);

    viewRect.scale = scale;
    viewRect.offX = offX;
    viewRect.offY = offY;
    viewRect.drawW = drawW;
    viewRect.drawH = drawH;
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

  function renderFrame() {
    if (!ctx || !canvas || !staticOffscreen) return;
    updateCanvasLayout();

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#060a16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. Blit unique du décor statique pré-rendu 1600x900 (60 FPS constants !)
    ctx.drawImage(staticOffscreen, viewRect.offX, viewRect.offY, viewRect.drawW, viewRect.drawH);

    // 2. Couche dynamique en coordonnées logiques 800x450
    ctx.save();
    ctx.translate(viewRect.offX, viewRect.offY);
    ctx.scale(viewRect.scale, viewRect.scale);

    // A. Reflets d'eau nocturnes animés (Lac bas-droite)
    for (let i = 0; i < 9; i++) {
      const rx = 668 + ((i * 19 + Math.floor(animTime * 7)) % 110);
      const ry = 352 + (i * 13) % 78;
      ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#93c5fd';
      ctx.fillRect(rx, ry, 5 + (i % 3) * 2, 1);
    }

    // B. Jets d'eau animés de la Fontaine Centrale
    const fx = FOUNTAIN.x;
    const fy = FOUNTAIN.y;
    const fTick = Math.floor(animTime * 8);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(fx - 1, fy - 26 - (fTick % 2), 2, 5);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(fx - 4 - (fTick % 2), fy - 24, 2, 2);
    ctx.fillRect(fx + 2 + (fTick % 2), fy - 24, 2, 2);
    // Retombées d'eau dans le bassin
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(fx - 9, fy - 13 + (fTick % 3), 2, 5);
    ctx.fillRect(fx + 7, fy - 13 + ((fTick + 1) % 3), 2, 5);
    // Ondes concentriques
    const rip = fTick % 6;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.fillRect(fx - 10 - rip, fy - 2, 2, 1);
    ctx.fillRect(fx + 8 + rip, fy + 1, 2, 1);

    // C. Flammes animées du Feu de camp
    const camp = AMBIENT_PROPS[0];
    const cfx = camp.x + 16;
    const cfy = camp.y + 13;
    const fl = Math.floor(animTime * 9) % 3;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
    ctx.fillRect(cfx - 18, cfy - 16, 36, 32);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(cfx - 4, cfy - 5 - fl, 8, 6 + fl);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cfx - 3, cfy - 4 - (fl % 2), 6, 4 + (fl % 2));
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(cfx - 1, cfy - 2, 2, 2);

    // D. Guirlandes festives animées (clin d'œil Image 1)
    drawBuntingGarland(ctx, 198, 86, 296, 146, 12);
    drawBuntingGarland(ctx, 504, 146, 600, 86, 12);

    // E. Surbrillance dorée douce sur le bâtiment/objet survolé (sous les personnages)
    if (hoveredTarget && hoveredTarget.layer !== 'top') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // F. Entités triées par profondeur Y (Y-sorting)
    const drawList = [];

    TREES.forEach((t) => {
      drawList.push({ y: t.y + 32, fn: () => drawTree(ctx, t) });
    });

    LAMPS.forEach((l) => {
      drawList.push({ y: l.y + 2, fn: () => drawLamp(ctx, l) });
    });

    // Champions sur le Podium Top 3 Mondial
    drawList.push({ y: PODIUM.y + 32, fn: () => drawPodiumChampions(ctx) });

    // PNJ autonomes
    NPCS.forEach((npc) => {
      drawList.push({
        y: npc.y,
        fn: () => {
          drawPixelCharacter(ctx, npc.x, npc.y, npc.cfg, npc.dir, npc.walkFrame, npc.isWalking);
          drawNameAndBadges(ctx, npc.x, npc.y - 23, npc.name, false, true);
        }
      });
    });

    // Joueurs distants temps réel
    remotePlayers.forEach((rp) => {
      drawList.push({
        y: rp.y,
        fn: () => {
          drawPixelCharacter(ctx, rp.x, rp.y, rp.cfg || DEFAULT_AVATAR_CFG, rp.dir, rp.walkFrame, rp.isWalking);
          drawNameAndBadges(ctx, rp.x, rp.y - 23, rp.username, false, false);
        }
      });
    });

    // Joueur local autonome
    drawList.push({
      y: me.y,
      fn: () => {
        drawPixelCharacter(ctx, me.x, me.y, me.cfg, me.dir, me.walkFrame, me.isWalking);
        drawNameAndBadges(ctx, me.x, me.y - 23, me.username, true, false);
      }
    });

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    // Surbrillance dorée sur les personnages/entités survolés
    if (hoveredTarget && hoveredTarget.layer === 'top') {
      drawHoverHighlight(ctx, hoveredTarget);
    }

    // G. Fumée animée des cheminées
    smokePuffs.forEach((s) => {
      const alpha = Math.max(0, (s.life / s.maxLife) * 0.58);
      const sz = s.life < 1.0 ? 5 : 3;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
    });

    // H. Halos lumineux ambrés des lampadaires (chauds dans la nuit bleu profond)
    LAMPS.forEach((l) => {
      const boost = l.boost || 0;
      const pulse = 0.095 + Math.sin(animTime * 2.8 + l.x) * 0.018 + boost * 0.1;
      ctx.fillStyle = `rgba(251, 191, 36, ${pulse.toFixed(3)})`;
      ctx.fillRect(l.x - 24, l.y - 36, 48, 44);
      ctx.fillStyle = `rgba(254, 240, 138, ${(pulse + 0.045).toFixed(3)})`;
      ctx.fillRect(l.x - 11, l.y - 27, 22, 22);
    });

    // I. Lucioles nocturnes & Étincelles d'interaction
    fireflies.forEach((f) => {
      if (Math.sin(f.phase * 2) <= -0.15) return;
      ctx.fillStyle = f.color;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
    });
    sparkleBursts.forEach((sp) => {
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    });

    // J. Bulles de dialogue / tchat (toujours au-dessus de tout pour une lisibilité parfaite)
    NPCS.forEach((npc) => {
      if (npc.bubbleText) drawSpeechBubble(ctx, npc.x, npc.y, npc.bubbleText);
    });
    remotePlayers.forEach((rp) => {
      if (rp.bubbleText) drawSpeechBubble(ctx, rp.x, rp.y, rp.bubbleText);
    });
    if (me.bubbleText) drawSpeechBubble(ctx, me.x, me.y, me.bubbleText);

    // K. Météo Pluie nocturne (réglable dans Paramètres)
    if (rainEnabled) {
      ctx.fillStyle = 'rgba(8, 15, 38, 0.14)';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.fillStyle = 'rgba(147, 197, 253, 0.52)';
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

  // ==================== POINT & CLICK : HIT-TESTING, SURVOL & CLICS ====================
  function clientToWorld(clientX, clientY) {
    if (!canvas) return { wx: -100, wy: -100 };
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cx = (clientX - rect.left) * dpr;
    const cy = (clientY - rect.top) * dpr;
    return {
      wx: (cx - viewRect.offX) / viewRect.scale,
      wy: (cy - viewRect.offY) / viewRect.scale
    };
  }

  function hitTestWorld(wx, wy) {
    if (wx < 0 || wx > WORLD_W || wy < 0 || wy > WORLD_H) return null;

    // 1. Joueurs connectés en temps réel
    let foundRp = null;
    remotePlayers.forEach((rp) => {
      if (Math.abs(wx - rp.x) <= 13 && wy >= rp.y - 24 && wy <= rp.y + 4) {
        foundRp = rp;
      }
    });
    if (foundRp) {
      return {
        type: 'player',
        layer: 'top',
        data: foundRp,
        title: foundRp.username,
        subtitle: 'Cliquer pour voir le profil ou ajouter en ami',
        bounds: { x: foundRp.x - 10, y: foundRp.y - 22, w: 20, h: 25 }
      };
    }

    // 2. Joueur local
    if (Math.abs(wx - me.x) <= 13 && wy >= me.y - 24 && wy <= me.y + 4) {
      return {
        type: 'self',
        layer: 'top',
        data: me,
        title: `${me.username} (TOI)`,
        subtitle: 'Cliquer pour ouvrir l\'Atelier Avatar',
        bounds: { x: me.x - 10, y: me.y - 22, w: 20, h: 25 }
      };
    }

    // 3. PNJ autonomes
    for (let i = 0; i < NPCS.length; i++) {
      const npc = NPCS[i];
      if (Math.abs(wx - npc.x) <= 13 && wy >= npc.y - 24 && wy <= npc.y + 4) {
        return {
          type: 'npc',
          layer: 'top',
          data: npc,
          title: npc.name,
          subtitle: 'Cliquer pour discuter',
          bounds: { x: npc.x - 10, y: npc.y - 22, w: 20, h: 25 }
        };
      }
    }

    // 4. Podium Top 3 Mondial
    if (wx >= PODIUM.x && wx <= PODIUM.x + PODIUM.w && wy >= PODIUM.y - 24 && wy <= PODIUM.y + PODIUM.h) {
      return {
        type: 'podium',
        layer: 'base',
        data: PODIUM,
        title: PODIUM.name,
        subtitle: PODIUM.subtitle,
        bounds: { x: PODIUM.x, y: PODIUM.y - 6, w: PODIUM.w, h: PODIUM.h + 6 }
      };
    }

    // 5. Fontaine centrale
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

    // 6. Bâtiments (5 grands lieux)
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      if (wx >= b.x - 2 && wx <= b.x + b.w + 2 && wy >= b.y - 6 && wy <= b.y + b.h + 2) {
        return {
          type: 'building',
          layer: 'base',
          data: b,
          title: b.name,
          subtitle: b.subtitle,
          bounds: { x: b.x - 2, y: b.y, w: b.w + 4, h: b.h }
        };
      }
    }

    // 7. Tableaux (Suggestions & Quêtes)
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

    // 8. Éléments d'ambiance (feu de camp, boîte aux lettres, panneaux)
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

    // 9. Lampadaires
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
    const { wx, wy } = clientToWorld(ev.clientX, ev.clientY);
    const hit = hitTestWorld(wx, wy);
    if (!hit) return;

    if (hit.type === 'player') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      openVillagePlayerModal(hit.data);
      return;
    }

    if (hit.type === 'self') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      openCabinModal();
      return;
    }

    if (hit.type === 'npc') {
      if (window.ArcadaAudio) window.ArcadaAudio.playSfx('ui_click');
      const npc = hit.data;
      npc.bubbleText = npc.lines[npc.lineIdx % npc.lines.length];
      npc.lineIdx++;
      npc.bubbleTimer = 5.5;
      npc.pauseTimer = Math.max(npc.pauseTimer, 3.0);
      markQuestDone('talk_npc');
      spawnSparkles(npc.x, npc.y - 16, '#5eead4', 6);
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
      showToast('LAMPADAIRE', 'La lanterne ambrée diffuse une douce lumière dans la nuit d\'Arcada.');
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
      p.textContent = 'Lance directement un jeu populaire ou ouvre le catalogue complet d\'Arcada.';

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

      // Accès rapide à 6 jeux populaires depuis data/games.js
      const allGames = Array.isArray(window.ARCADA_GAMES) ? window.ARCADA_GAMES : [];
      if (allGames.length > 0) {
        const featuredIds = ['rc-racing', 'crossy-chicken', 'dino-runner', 'pacman', 'tetris', 'dungeon-rpg'];
        const picks = featuredIds
          .map((id) => allGames.find((g) => g.id === id))
          .filter(Boolean);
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
        : { label: 'EN PROMENADE DANS LE VILLAGE' };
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

  function updateOnlineCounter() {
    if (!onlineCountEl) return;
    const total = remotePlayers.size + (isHubVisible() ? 1 : 0);
    onlineCountEl.textContent = `${total} EN LIGNE`;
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
      updateOnlineCounter();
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
    updateOnlineCounter();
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

  function createRemoteWalker(key, info) {
    const startWp = hashInt(key) % WAYPOINTS.length;
    const wpPos = WAYPOINTS[startWp];
    const hasCoords = typeof info.x === 'number' && typeof info.y === 'number' && info.x >= 20 && info.x <= WORLD_W - 20 && info.y >= 20 && info.y <= WORLD_H - 20;
    const sx = hasCoords ? info.x : wpPos.x;
    const sy = hasCoords ? info.y : wpPos.y;
    return {
      id: key,
      userId: info.userId || null,
      username: sanitizeText(info.username || 'JOUEUR', 24),
      x: sx,
      y: sy,
      tx: sx,
      ty: sy,
      wp: startWp,
      targetWp: pickNextWaypoint(startWp, -1),
      pauseTimer: 1.5,
      speed: 35,
      dir: info.dir || 'down',
      walkFrame: 0,
      isWalking: false,
      cfg: info.cfg || DEFAULT_AVATAR_CFG,
      bubbleText: '',
      bubbleTimer: 0,
      lastSyncAt: performance.now()
    };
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
          if (typeof info.x === 'number' && info.x >= 20 && info.x <= WORLD_W - 20) existing.tx = info.x;
          if (typeof info.y === 'number' && info.y >= 20 && info.y <= WORLD_H - 20) existing.ty = info.y;
          if (info.dir) existing.dir = info.dir;
          existing.lastSyncAt = performance.now();
        } else {
          remotePlayers.set(k, createRemoteWalker(k, info));
        }
      });
      Array.from(remotePlayers.keys()).forEach((k) => {
        if (!activeKeys.has(k)) remotePlayers.delete(k);
      });
      updateOnlineCounter();
    });

    ch.on('broadcast', { event: 'village_pos' }, (msg) => {
      const p = msg && msg.payload;
      if (!p || !p.key || p.key === me.id) return;
      const existing = remotePlayers.get(p.key);
      if (existing) {
        if (typeof p.x === 'number') existing.tx = Math.max(20, Math.min(WORLD_W - 20, p.x));
        if (typeof p.y === 'number') existing.ty = Math.max(20, Math.min(WORLD_H - 20, p.y));
        existing.dir = p.dir || existing.dir;
        if (p.cfg) existing.cfg = p.cfg;
        if (p.username) existing.username = sanitizeText(p.username, 24);
        existing.lastSyncAt = performance.now();
      } else {
        remotePlayers.set(p.key, createRemoteWalker(p.key, p));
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

  // ==================== AMBIANCE SONORE NOCTURNE (HUD + PARAMÈTRES) ====================
  function syncAmbienceUi(settings) {
    const enabled = !settings || (settings.villageAmbience !== false && !settings.globalMuted);
    if (ambienceBtnEl) {
      ambienceBtnEl.textContent = enabled ? 'NUIT : ON' : 'NUIT : OFF';
      ambienceBtnEl.classList.toggle('is-muted', !enabled);
    }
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
    ambienceBtnEl = document.getElementById('villageAmbienceBtn');
    chatBoxEl = document.getElementById('villageChatBox');
    chatLogEl = document.getElementById('villageChatLog');
    chatInputEl = document.getElementById('villageChatInput');
    chatErrEl = document.getElementById('villageChatErr');
    chatToggleBtn = document.getElementById('villageChatToggle');
    friendsNotifEl = document.getElementById('villageFriendsNotif');
    modalBackdropEl = document.getElementById('villageModalBackdrop');
    modalTitleEl = document.getElementById('villageModalTitle');
    modalBodyEl = document.getElementById('villageModalBody');

    markQuestDone('visit_village');
    initParticles();
    buildStaticMap();

    // Boutons HUD
    const friendsBtn = document.getElementById('villageFriendsBtn');
    if (friendsBtn) {
      friendsBtn.addEventListener('click', () => {
        if (window.ArcadaFriends) window.ArcadaFriends.openFriendsModal();
      });
    }

    const cabinBtn = document.getElementById('villageCabinBtn');
    if (cabinBtn) cabinBtn.addEventListener('click', openCabinModal);

    if (ambienceBtnEl) {
      ambienceBtnEl.addEventListener('click', () => {
        if (window.ArcadaAudio) {
          window.ArcadaAudio.unlock();
          window.ArcadaAudio.playSfx('ui_click');
        }
        if (window.ArcadaSettings) {
          const cur = window.ArcadaSettings.get();
          window.ArcadaSettings.update({ villageAmbience: cur.villageAmbience === false });
        }
      });
    }

    const modalClose = document.getElementById('villageModalClose');
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalBackdropEl) {
      modalBackdropEl.addEventListener('click', (e) => {
        if (e.target === modalBackdropEl) closeModal();
      });
    }

    // Tchat du village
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
    appendVillageChatLine('ARCADA', 'Bienvenue au Village Nocturne ! Clique sur un lieu ou appuie sur T pour discuter.', true);

    // Raccourcis clavier (T = tchat, Escape = fermer) — aucun déplacement manuel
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
      }
    });

    // Interactions Point & Click sur la grande carte
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleCanvasClick);

    // Paramètres (pluie nocturne, ambiance sonore nocturne, visibilité hub)
    if (window.ArcadaSettings) {
      const s = window.ArcadaSettings.get();
      rainEnabled = s.villageRain !== false;
      syncAmbienceUi(s);
      window.ArcadaSettings.onChange((next) => {
        rainEnabled = next.villageRain !== false;
        syncAmbienceUi(next);
        syncPresenceTrack();
      });
    }

    // Démarrage de l'ambiance sonore nocturne (se déverrouille au premier geste utilisateur)
    if (window.ArcadaAudio && typeof window.ArcadaAudio.startVillageAmbience === 'function') {
      window.ArcadaAudio.startVillageAmbience();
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

    // Auth + Top 3 + Realtime Presence
    if (window.ArcadaAuth) {
      window.ArcadaAuth.ready().then(() => {
        syncIdentityFromAuth();
        loadTop3Leaderboard();
        connectVillageRealtime();
        updateOnlineCounter();
      });
      window.ArcadaAuth.onChange(() => {
        syncIdentityFromAuth();
        connectVillageRealtime();
        updateOnlineCounter();
      });
    } else {
      me.cfg = loadLocalAvatarCfg();
      updateOnlineCounter();
    }

    // Nettoyage propre (zéro fuite mémoire)
    window.addEventListener('pagehide', () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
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
