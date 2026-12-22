// Arcada — Boutique Complète, Casier (Inventaire) & Moteur de Skins Local + Online
// 100 % Pixel Art Night City Lo-Fi — Zéro émoji — Grille de prix exacte :
// Commun : 500-1000 AC | Rare : 1500-3500 AC | Épique : 5000-10000 AC | Légendaire : 15000-30000 AC
(function () {
  if (window.ArcadaShop) return;

  const RARITIES = Object.freeze({
    starter:    { id: 'starter',    label: 'DÉPART',      color: '#4ade80', border: '#22c55e', bg: 'rgba(34,197,94,0.16)' },
    commun:     { id: 'commun',     label: 'COMMUN',      color: '#cbd5e1', border: '#94a3b8', bg: 'rgba(148,163,184,0.14)' },
    rare:       { id: 'rare',       label: 'RARE',        color: '#38bdf8', border: '#0ea5e9', bg: 'rgba(14,165,233,0.18)' },
    epique:     { id: 'epique',     label: 'ÉPIQUE',      color: '#c084fc', border: '#a855f7', bg: 'rgba(168,85,247,0.20)' },
    legendaire: { id: 'legendaire', label: 'LÉGENDAIRE',  color: '#fde047', border: '#f59e0b', bg: 'rgba(245,158,11,0.22)' }
  });

  const CATEGORIES = Object.freeze([
    { id: 'aura',       label: 'AURAS PIXEL ART',    short: 'AURAS' },
    { id: 'name_color', label: 'COULEURS DE PSEUDO', short: 'COULEURS' },
    { id: 'title',      label: 'ÉTIQUETTES / TITRES',short: 'TITRES' },
    { id: 'avatar',     label: 'AVATARS PROFIL',     short: 'AVATARS' },
    { id: 'banner',     label: 'BANNIÈRES PROFIL',   short: 'BANNIÈRES' },
    { id: 'theme',      label: 'THÈMES DE PROFIL',   short: 'THÈMES' },
    { id: 'village',    label: 'AVATARS VILLAGE',    short: 'VILLAGE' },
    { id: 'game_skin',  label: 'SKINS DE JEUX',      short: 'SKINS JEUX' }
  ]);

  // ==================== 0. AURAS PIXEL ART (VISIBLES PARTOUT : PROFIL, PSEUDO, CLASSEMENT) ====================
  const AURA_ITEMS = [
    { id: 'au_cyan_halo',      category: 'aura', name: 'Halo Cyber Cyan',        desc: 'Anneau néon cyan pixel art pulsant autour de ton pseudo et avatar.',        rarity: 'commun',     price: 900,   auraClass: 'arc-aura-cyan-halo',      colors: ['#22d3ee', '#38bdf8', '#cffafe'], style: 'halo' },
    { id: 'au_emerald_sparks', category: 'aura', name: 'Orbes Matrix Émeraude',  desc: 'Particules digitales vert néon en orbite pixelisée.',                       rarity: 'commun',     price: 1000,  auraClass: 'arc-aura-emerald-sparks', colors: ['#22c55e', '#4ade80', '#bbf7d0'], style: 'orbs' },
    { id: 'au_flame_crimson',  category: 'aura', name: 'Flammes Cramoisies',     desc: 'Flammes pixel art ardentes qui crépitent autour de ton identité.',          rarity: 'rare',       price: 2400,  auraClass: 'arc-aura-flame-crimson',  colors: ['#ef4444', '#f97316', '#fde047'], style: 'flames' },
    { id: 'au_frost_orbit',    category: 'aura', name: 'Orbite Polaire',         desc: 'Éclats de givre et cristaux bleus gravitants autour de ton profil.',        rarity: 'rare',       price: 3200,  auraClass: 'arc-aura-frost-orbit',    colors: ['#38bdf8', '#bae6fd', '#ffffff'], style: 'orbs' },
    { id: 'au_plasma_orbs',    category: 'aura', name: 'Orbes Plasma Néon',      desc: 'Orbes électriques violet et cyan gravitant en continu.',                    rarity: 'epique',     price: 6200,  auraClass: 'arc-aura-plasma-orbs',    colors: ['#a855f7', '#22d3ee', '#f472b6'], style: 'orbs' },
    { id: 'au_solar_crown',    category: 'aura', name: 'Halo Solaire Impérial',  desc: 'Rayonnement doré ardent digne des champions d\'Arcada.',                    rarity: 'epique',     price: 8800,  auraClass: 'arc-aura-solar-crown',    colors: ['#facc15', '#f59e0b', '#fef9c3'], style: 'flames' },
    { id: 'au_void_pulse',     category: 'aura', name: 'Impulsion Néant X',      desc: 'Halo noir néon à décharges cyan et magenta ultra-rares.',                   rarity: 'legendaire', price: 18000, auraClass: 'arc-aura-void-pulse',     colors: ['#090b1a', '#22d3ee', '#ff2a85'], style: 'halo' },
    { id: 'au_prism_nova',     category: 'aura', name: 'Nova Prismatique',       desc: 'Aura arc-en-ciel légendaire combinant halo, flammes et orbes pixel art.',   rarity: 'legendaire', price: 28000, auraClass: 'arc-aura-prism-nova',     colors: ['#22d3ee', '#ff2a85', '#facc15'], style: 'prism' }
  ];

  // ==================== 1. SKINS VILLAGE DE DÉPART (GRATUITS) + EXCLUSIFS ====================
  const VILLAGE_ITEMS = [
    {
      id: 'village_starter_male',
      category: 'village',
      name: 'Explorateur (Homme)',
      desc: 'Skin homme pixel art inclus gratuitement dans ton Casier dès la création du compte.',
      rarity: 'starter',
      price: 0,
      starter: true,
      preview: { kind: 'village', gender: 'male', primary: '#38bdf8', secondary: '#1e3a8a', accent: '#facc15', hair: '#1e1b4b', skin: '#f6cca5' },
      avatarPreset: { gender: 'male', skin: 0, hairStyle: 1, hairColor: 0, outfit: 1, outfitColor: 0, accessory: 0 }
    },
    {
      id: 'village_starter_female',
      category: 'village',
      name: 'Exploratrice (Femme)',
      desc: 'Skin femme pixel art inclus gratuitement dans ton Casier dès la création du compte.',
      rarity: 'starter',
      price: 0,
      starter: true,
      preview: { kind: 'village', gender: 'female', primary: '#ff2a85', secondary: '#701a75', accent: '#67e8f9', hair: '#7c2d12', skin: '#f6cca5' },
      avatarPreset: { gender: 'female', skin: 0, hairStyle: 2, hairColor: 1, outfit: 0, outfitColor: 6, accessory: 0 }
    },
    {
      id: 'village_cyber_runner',
      category: 'village',
      name: 'Coureur Cybernétique',
      desc: 'Veste néon cyan, visière lumineuse et style Night City pour le Village.',
      rarity: 'rare',
      price: 2200,
      preview: { kind: 'village', gender: 'male', primary: '#22d3ee', secondary: '#0f172a', accent: '#ff2a85', hair: '#38bdf8', skin: '#f1c27d' },
      avatarPreset: { gender: 'male', skin: 1, hairStyle: 1, hairColor: 4, outfit: 5, outfitColor: 5, accessory: 2 }
    },
    {
      id: 'village_neon_mage',
      category: 'village',
      name: 'Mage Stellaire',
      desc: 'Cape astrale violette et aura cosmique pour arpenter le Village.',
      rarity: 'epique',
      price: 6500,
      preview: { kind: 'village', gender: 'female', primary: '#8b5cf6', secondary: '#312e81', accent: '#fde047', hair: '#c084fc', skin: '#f6cca5' },
      avatarPreset: { gender: 'female', skin: 0, hairStyle: 2, hairColor: 5, outfit: 2, outfitColor: 3, accessory: 3 }
    },
    {
      id: 'village_obsidian_knight',
      category: 'village',
      name: 'Chevalier Noir Néon',
      desc: 'Armure d\'obsidienne parcourue de circuits cyan et magenta légendaires.',
      rarity: 'legendaire',
      price: 18500,
      preview: { kind: 'village', gender: 'male', primary: '#0f172a', secondary: '#22d3ee', accent: '#ff2a85', hair: '#f8fafc', skin: '#7dd3fc' },
      avatarPreset: { gender: 'male', skin: 5, hairStyle: 0, hairColor: 7, outfit: 3, outfitColor: 7, accessory: 3 }
    }
  ];

  // ==================== 2. COULEURS DE PSEUDO (PROFIL, CLASSEMENT, TCHAT) ====================
  const NAME_COLOR_ITEMS = [
    { id: 'nc_cyan',       category: 'name_color', name: 'Cyan Électrique',   desc: 'Pseudo lumineux cyan néon visible sur tout le site.',         rarity: 'commun',     price: 600,   color: '#38bdf8', cssClass: 'arc-nc-cyan' },
    { id: 'nc_emerald',    category: 'name_color', name: 'Vert Matrix',       desc: 'Teinte émeraude arcade rétro pour ton pseudo.',              rarity: 'commun',     price: 750,   color: '#4ade80', cssClass: 'arc-nc-emerald' },
    { id: 'nc_pink',       category: 'name_color', name: 'Rose Synthwave',    desc: 'Rose magenta vibrant style borne Night City.',               rarity: 'commun',     price: 900,   color: '#ff2a85', cssClass: 'arc-nc-pink' },
    { id: 'nc_gold',       category: 'name_color', name: 'Or Solaire',        desc: 'Pseudo doré scintillant de champion.',                       rarity: 'rare',       price: 2000,  color: '#facc15', cssClass: 'arc-nc-gold' },
    { id: 'nc_ice',        category: 'name_color', name: 'Glace Polaire',     desc: 'Dégradé bleu glacier et givre lumineux.',                    rarity: 'rare',       price: 2600,  color: '#7dd3fc', cssClass: 'arc-nc-ice' },
    { id: 'nc_sunset',     category: 'name_color', name: 'Crépuscule Néon',   desc: 'Dégradé chaud orange vers magenta lo-fi.',                   rarity: 'rare',       price: 3200,  color: '#fb923c', cssClass: 'arc-nc-sunset' },
    { id: 'nc_plasma',     category: 'name_color', name: 'Plasma Cosmique',   desc: 'Dégradé cyan électrique vers violet galactique.',            rarity: 'epique',     price: 6000,  color: '#c084fc', cssClass: 'arc-nc-plasma' },
    { id: 'nc_crimson',    category: 'name_color', name: 'Flamme Rubis',      desc: 'Rouge braise et or incandescent.',                           rarity: 'epique',     price: 8500,  color: '#f87171', cssClass: 'arc-nc-crimson' },
    { id: 'nc_aurora',     category: 'name_color', name: 'Aurore Boréale',    desc: 'Flux animé émeraude, cyan et violet astral.',                rarity: 'legendaire', price: 18000, color: '#22d3ee', cssClass: 'arc-nc-aurora' },
    { id: 'nc_noir_neon',  category: 'name_color', name: 'Éclipse Noir Néon', desc: 'Style prestige sombre à lueur cyan et magenta.',             rarity: 'legendaire', price: 28000, color: '#ffffff', cssClass: 'arc-nc-noir-neon' }
  ];

  // ==================== 3. AVATARS PROFIL PIXEL ART ====================
  const AVATAR_ITEMS = [
    { id: 'av_astro',     category: 'avatar', name: 'Cosmonaute 16-bit',   desc: 'Casque spatial à visière dorée.',               rarity: 'commun',     price: 650,   palette: ['#0f172a', '#e2e8f0', '#38bdf8', '#facc15'], sprite: 'astro' },
    { id: 'av_cat_lofi',  category: 'avatar', name: 'Chat Lo-Fi Casque',   desc: 'Petit chat nocturne avec casque audio néon.',   rarity: 'commun',     price: 900,   palette: ['#1e1b4b', '#a855f7', '#22d3ee', '#fde047'], sprite: 'cat' },
    { id: 'av_cyber_bot', category: 'avatar', name: 'Droïde Borne',        desc: 'Robot d\'arcade à écran souriant cyan.',        rarity: 'rare',       price: 1800,  palette: ['#090d24', '#475569', '#22d3ee', '#4ade80'], sprite: 'bot' },
    { id: 'av_ninja',     category: 'avatar', name: 'Ninja de Minuit',     desc: 'Bandeau écarlate et regard perçant.',           rarity: 'rare',       price: 2500,  palette: ['#050714', '#1e293b', '#ef4444', '#f8fafc'], sprite: 'ninja' },
    { id: 'av_knight',    category: 'avatar', name: 'Paladin Pixel',       desc: 'Heaume argenté à panache doré.',                rarity: 'rare',       price: 3200,  palette: ['#0f172a', '#cbd5e1', '#facc15', '#38bdf8'], sprite: 'knight' },
    { id: 'av_dragon',    category: 'avatar', name: 'Dragon Néon',         desc: 'Écailles émeraude et souffle plasma.',          rarity: 'epique',     price: 5800,  palette: ['#052e16', '#10b981', '#fde047', '#ff2a85'], sprite: 'dragon' },
    { id: 'av_fox',       category: 'avatar', name: 'Kitsune Cyber',       desc: 'Renard mystique aux yeux cyan électriques.',    rarity: 'epique',     price: 7500,  palette: ['#1c0a30', '#fb923c', '#ffffff', '#22d3ee'], sprite: 'fox' },
    { id: 'av_phantom',   category: 'avatar', name: 'Spectre Galactique',  desc: 'Capuche stellaire et yeux prismatiques.',       rarity: 'epique',     price: 9500,  palette: ['#08051a', '#6d28d9', '#67e8f9', '#f472b6'], sprite: 'phantom' },
    { id: 'av_emperor',   category: 'avatar', name: 'Souverain Arcadien',  desc: 'Couronne cosmique et armure de lumière.',       rarity: 'legendaire', price: 19000, palette: ['#070918', '#facc15', '#22d3ee', '#ff2a85'], sprite: 'emperor' },
    { id: 'av_void_king', category: 'avatar', name: 'Entité Rang X',       desc: 'Masque noir néon ultime réservé aux légendes.', rarity: 'legendaire', price: 29000, palette: ['#030408', '#111827', '#22d3ee', '#ff2a85'], sprite: 'voidking' }
  ];

  // ==================== 4. ÉTIQUETTES / TITRES DE PROFIL ====================
  const TITLE_ITEMS = [
    { id: 'tt_noctambule',  category: 'title', name: 'NOCTAMBULE',      desc: 'Pour les joueurs qui veillent dans Night City.',        rarity: 'commun',     price: 500,   tagText: 'NOCTAMBULE',      color: '#67e8f9', bg: '#0c1d36' },
    { id: 'tt_retro_fan',   category: 'title', name: '16-BIT LOVER',    desc: 'Passionné d\'arcade authentique.',                      rarity: 'commun',     price: 750,   tagText: '16-BIT LOVER',    color: '#a78bfa', bg: '#1e1342' },
    { id: 'tt_speedrunner', category: 'title', name: 'SPEEDRUNNER',     desc: 'Toujours à la chasse au millième de seconde.',          rarity: 'rare',       price: 1600,  tagText: 'SPEEDRUNNER',     color: '#4ade80', bg: '#0b2919' },
    { id: 'tt_larper',      category: 'title', name: 'larper',          desc: 'Étiquette culte et décalée de la communauté Arcada.',   rarity: 'rare',       price: 2200,  tagText: 'larper',          color: '#f472b6', bg: '#2c0f38' },
    { id: 'tt_pilote',      category: 'title', name: 'PILOTE NÉON',     desc: 'As du volant sur tous les circuits.',                   rarity: 'rare',       price: 2400,  tagText: 'PILOTE NÉON',     color: '#38bdf8', bg: '#0a203b' },
    { id: 'tt_chasseur',    category: 'title', name: 'CHASSEUR DE WR',  desc: 'Personne n\'est en sécurité face à tes scores.',        rarity: 'rare',       price: 3400,  tagText: 'CHASSEUR DE WR',  color: '#facc15', bg: '#2b1e06' },
    { id: 'tt_ombre',       category: 'title', name: 'OMBRE CYBER',     desc: 'Discret, rapide et implacable.',                        rarity: 'epique',     price: 5500,  tagText: 'OMBRE CYBER',     color: '#f472b6', bg: '#2e0b24' },
    { id: 'tt_maitre_px',   category: 'title', name: 'MAÎTRE PIXEL',    desc: 'Domination artistique et technique.',                    rarity: 'epique',     price: 8500,  tagText: 'MAÎTRE PIXEL',    color: '#c084fc', bg: '#211042' },
    { id: 'tt_legende',     category: 'title', name: 'LÉGENDE ARCADA',  desc: 'Un titre d\'élite gravé dans le marbre.',               rarity: 'legendaire', price: 16000, tagText: 'LÉGENDE ARCADA',  color: '#fde047', bg: '#301d05' },
    { id: 'tt_roi_borne',   category: 'title', name: 'ROI DE LA BORNE', desc: 'Le prestige suprême de la salle d\'arcade.',            rarity: 'legendaire', price: 25000, tagText: 'ROI DE LA BORNE', color: '#ffffff', bg: 'linear-gradient(90deg,#0ea5e9,#a855f7,#ff2a85)' }
  ];

  // ==================== 5. BANNIÈRES DE PROFIL ====================
  const BANNER_ITEMS = [
    { id: 'bn_skyline',    category: 'banner', name: 'Skyline Minuit',      desc: 'Toits pixelisés de Night City sous les étoiles.',        rarity: 'commun',     price: 800,   bg: 'linear-gradient(135deg,#09102b 0%,#16184a 55%,#1d1140 100%)', accent: '#38bdf8', pattern: 'skyline' },
    { id: 'bn_grid_cyan',  category: 'banner', name: 'Grille Synthwave',    desc: 'Horizon cybernétique cyan et magenta.',                  rarity: 'rare',       price: 1900,  bg: 'linear-gradient(135deg,#071a33 0%,#141447 50%,#360b3d 100%)', accent: '#22d3ee', pattern: 'grid' },
    { id: 'bn_sakura',     category: 'banner', name: 'Nuit Sakura',         desc: 'Pétales roses flottant sous la lune nocturne.',          rarity: 'rare',       price: 2800,  bg: 'linear-gradient(135deg,#1d0d2e 0%,#3d1040 55%,#140b29 100%)', accent: '#f472b6', pattern: 'sakura' },
    { id: 'bn_matrix',     category: 'banner', name: 'Flux Binaire',        desc: 'Pluie de pixels émeraude dans le terminal.',             rarity: 'epique',     price: 5400,  bg: 'linear-gradient(135deg,#041c13 0%,#083322 55%,#041219 100%)', accent: '#4ade80', pattern: 'matrix' },
    { id: 'bn_volcano',    category: 'banner', name: 'Forge Magmatique',    desc: 'Braises ardentes et éclairs cramoisis.',                 rarity: 'epique',     price: 7800,  bg: 'linear-gradient(135deg,#24090c 0%,#4d111a 55%,#1f0a17 100%)', accent: '#ef4444', pattern: 'embers' },
    { id: 'bn_nebula',     category: 'banner', name: 'Nébuleuse Arcadienne',desc: 'Poussières d\'étoiles cosmiques et anneau planétaire.',  rarity: 'legendaire', price: 16500, bg: 'linear-gradient(135deg,#060b24 0%,#241259 40%,#52104b 75%,#091b38 100%)', accent: '#facc15', pattern: 'nebula' },
    { id: 'bn_obsidian_x', category: 'banner', name: 'Horizon Noir Néon',   desc: 'Bannière prestige ultime aux éclats cyan/rose.',         rarity: 'legendaire', price: 27000, bg: 'linear-gradient(135deg,#04050a 0%,#0b0f1f 50%,#05060d 100%)', accent: '#ff2a85', pattern: 'rankx' }
  ];

  // ==================== 6. THÈMES VISUELS COMPLETS DE PROFIL ====================
  const THEME_ITEMS = [
    { id: 'th_cyber_pink',  category: 'theme', name: 'Thème Cyber Magenta',  desc: 'Cadres roses néon, reflets violets et ambiance synth.',    rarity: 'rare',       price: 2500,  themeClass: 'arc-profile-theme-magenta',  colors: ['#160926', '#ff2a85', '#c084fc'] },
    { id: 'th_matrix',      category: 'theme', name: 'Thème Terminal Vert',  desc: 'Esthétique hacker rétro émeraude sur fond obsidienne.',    rarity: 'rare',       price: 3200,  themeClass: 'arc-profile-theme-matrix',   colors: ['#041710', '#4ade80', '#22d3ee'] },
    { id: 'th_arctic',      category: 'theme', name: 'Thème Glace Astrale',  desc: 'Bordures givrées bleu glacier et éclat cristallin.',       rarity: 'epique',     price: 6200,  themeClass: 'arc-profile-theme-arctic',   colors: ['#07182b', '#7dd3fc', '#e0f2fe'] },
    { id: 'th_solar',       category: 'theme', name: 'Thème Or Impérial',    desc: 'Palette royale ambre, or pur et velours nocturne.',        rarity: 'epique',     price: 9000,  themeClass: 'arc-profile-theme-solar',    colors: ['#1b1206', '#facc15', '#fb923c'] },
    { id: 'th_crimson',     category: 'theme', name: 'Thème Apex Cramoisi',  desc: 'Design agressif rouge néon et acier sombre.',              rarity: 'legendaire', price: 17500, themeClass: 'arc-profile-theme-crimson',  colors: ['#1c070b', '#ef4444', '#fca5a5'] },
    { id: 'th_obsidian_x',  category: 'theme', name: 'Thème Noir Néon X',    desc: 'Thème complet ultime noir pur aux liserés prismatiques.',  rarity: 'legendaire', price: 29500, themeClass: 'arc-profile-theme-obsidian', colors: ['#04050a', '#22d3ee', '#ff2a85'] }
  ];

  // ==================== 7. SKINS POUR ABSOLUMENT CHAQUE JEU DU CATALOGUE (49 JEUX) ====================
  // Chaque jeu dispose de skins dédiés (Commun / Rare / Épique / Légendaire), visibles en Local ET en Online.
  const GAME_SKIN_PRESETS = {
    'rc-racing': [
      { suffix: 'gt_rouge',    name: 'Bolide Ferrari Pixel',   rarity: 'commun',     price: 850,   primary: '#ef4444', secondary: '#7f1d1d', accent: '#facc15', glow: '#f87171', shape: 'car' },
      { suffix: 'cyber_cyan',  name: 'F1 Cyber Néon',          rarity: 'rare',       price: 2400,  primary: '#22d3ee', secondary: '#0e7490', accent: '#ff2a85', glow: '#67e8f9', shape: 'car' },
      { suffix: 'drift_gold',  name: 'Hypercar Or Solaire',    rarity: 'epique',     price: 7200,  primary: '#facc15', secondary: '#92400e', accent: '#ffffff', glow: '#fde047', shape: 'car' },
      { suffix: 'phantom_x',   name: 'Prototype Noir Néon',    rarity: 'legendaire', price: 22000, primary: '#090b14', secondary: '#22d3ee', accent: '#ff2a85', glow: '#a855f7', shape: 'car' }
    ],
    'turbo-dash': [
      { suffix: 'interceptor', name: 'Intercepteur Azur',      rarity: 'commun',     price: 750,   primary: '#38bdf8', secondary: '#1e3a8a', accent: '#fef08a', glow: '#38bdf8', shape: 'car' },
      { suffix: 'nitro_pink',  name: 'Coupé Nitro Magenta',    rarity: 'rare',       price: 2200,  primary: '#ff2a85', secondary: '#831843', accent: '#67e8f9', glow: '#ff2a85', shape: 'car' },
      { suffix: 'emerald_gt',  name: 'Supercar Émeraude',      rarity: 'epique',     price: 6800,  primary: '#10b981', secondary: '#064e3b', accent: '#fde047', glow: '#4ade80', shape: 'car' },
      { suffix: 'eclipse_x',   name: 'Bolide Éclipse X',       rarity: 'legendaire', price: 19500, primary: '#0b0d17', secondary: '#facc15', accent: '#22d3ee', glow: '#facc15', shape: 'car' }
    ],
    'jet-blitz': [
      { suffix: 'falcon_cyan', name: 'Chasseur Faucon Cyan',   rarity: 'commun',     price: 800,   primary: '#38bdf8', secondary: '#1d4ed8', accent: '#f8fafc', glow: '#67e8f9', shape: 'jet' },
      { suffix: 'crimson_ace', name: 'As Écarlate',            rarity: 'rare',       price: 2500,  primary: '#ef4444', secondary: '#991b1b', accent: '#facc15', glow: '#f87171', shape: 'jet' },
      { suffix: 'stealth_v',   name: 'Furtif Violet Plasma',   rarity: 'epique',     price: 7500,  primary: '#8b5cf6', secondary: '#312e81', accent: '#22d3ee', glow: '#c084fc', shape: 'jet' },
      { suffix: 'star_king',   name: 'Vaisseau Solaire Or',    rarity: 'legendaire', price: 24000, primary: '#facc15', secondary: '#78350f', accent: '#ff2a85', glow: '#fde047', shape: 'jet' }
    ],
    'snake': [
      { suffix: 'cyber_viper', name: 'Vipère Cyber Cyan',      rarity: 'commun',     price: 650,   primary: '#22d3ee', secondary: '#0e7490', accent: '#facc15', glow: '#67e8f9', shape: 'snake' },
      { suffix: 'magma_boa',   name: 'Boa de Magma',           rarity: 'rare',       price: 2100,  primary: '#f97316', secondary: '#991b1b', accent: '#fde047', glow: '#fb923c', shape: 'snake' },
      { suffix: 'amethyst',    name: 'Python Améthyste',       rarity: 'epique',     price: 6400,  primary: '#a855f7', secondary: '#4c1d95', accent: '#f472b6', glow: '#c084fc', shape: 'snake' },
      { suffix: 'prism_cobra', name: 'Cobra Prismatique',      rarity: 'legendaire', price: 21000, primary: '#22d3ee', secondary: '#ff2a85', accent: '#facc15', glow: '#ffffff', rainbow: true, shape: 'snake' }
    ],
    'pong': [
      { suffix: 'laser_pink',  name: 'Raquette Laser Rose',    rarity: 'commun',     price: 600,   primary: '#ff2a85', secondary: '#9d174d', accent: '#fbcfe8', glow: '#ff2a85', shape: 'paddle' },
      { suffix: 'gold_bar',    name: 'Raquette Lingot Or',     rarity: 'rare',       price: 1900,  primary: '#facc15', secondary: '#a16207', accent: '#ffffff', glow: '#fde047', shape: 'paddle' },
      { suffix: 'plasma_x',    name: 'Raquette Plasma X',      rarity: 'epique',     price: 6200,  primary: '#22d3ee', secondary: '#7c3aed', accent: '#ffffff', glow: '#67e8f9', shape: 'paddle' }
    ],
    'air-hockey': [
      { suffix: 'frost_disc',  name: 'Maillet Glace Cyan',     rarity: 'commun',     price: 700,   primary: '#38bdf8', secondary: '#0369a1', accent: '#e0f2fe', glow: '#7dd3fc', shape: 'mallet' },
      { suffix: 'ruby_strike', name: 'Maillet Rubis Feu',      rarity: 'rare',       price: 2300,  primary: '#ef4444', secondary: '#7f1d1d', accent: '#fde047', glow: '#f87171', shape: 'mallet' },
      { suffix: 'royal_neon',  name: 'Maillet Impérial Or',    rarity: 'epique',     price: 7000,  primary: '#facc15', secondary: '#713f12', accent: '#ff2a85', glow: '#fde047', shape: 'mallet' }
    ],
    'breakout': [
      { suffix: 'neon_bar',    name: 'Raquette Néon Émeraude', rarity: 'commun',     price: 650,   primary: '#4ade80', secondary: '#15803d', accent: '#dcfce7', glow: '#4ade80', shape: 'paddle' },
      { suffix: 'cyber_blade', name: 'Lame Cyber Magenta',     rarity: 'rare',       price: 2100,  primary: '#ff2a85', secondary: '#701a75', accent: '#67e8f9', glow: '#f472b6', shape: 'paddle' },
      { suffix: 'obsidian_bar',name: 'Propulseur Noir Néon',   rarity: 'epique',     price: 6800,  primary: '#0f172a', secondary: '#22d3ee', accent: '#ff2a85', glow: '#22d3ee', shape: 'paddle' }
    ],
    'space-invaders': [
      { suffix: 'cobalt_ship', name: 'Canon Cobalt 16-bit',    rarity: 'commun',     price: 700,   primary: '#38bdf8', secondary: '#1d4ed8', accent: '#ffffff', glow: '#38bdf8', shape: 'ship' },
      { suffix: 'crimson_def', name: 'Défenseur Cramoisi',     rarity: 'rare',       price: 2200,  primary: '#ef4444', secondary: '#7f1d1d', accent: '#fde047', glow: '#f87171', shape: 'ship' },
      { suffix: 'omega_canon', name: 'Vaisseau Oméga Or',      rarity: 'epique',     price: 7400,  primary: '#facc15', secondary: '#854d0e', accent: '#22d3ee', glow: '#fde047', shape: 'ship' }
    ],
    'asteroids': [
      { suffix: 'nova_ship',   name: 'Navette Nova Rose',      rarity: 'commun',     price: 700,   primary: '#f472b6', secondary: '#9d174d', accent: '#ffffff', glow: '#ff2a85', shape: 'ship' },
      { suffix: 'emerald_jet', name: 'Intercepteur Émeraude',  rarity: 'rare',       price: 2300,  primary: '#10b981', secondary: '#065f46', accent: '#67e8f9', glow: '#4ade80', shape: 'ship' },
      { suffix: 'galaxy_x',    name: 'Croiseur Galactique',    rarity: 'epique',     price: 7800,  primary: '#a855f7', secondary: '#312e81', accent: '#fde047', glow: '#c084fc', shape: 'ship' }
    ],
    'dino-runner': [
      { suffix: 'cyber_rex',   name: 'Cyber T-Rex Cyan',       rarity: 'commun',     price: 750,   primary: '#22d3ee', secondary: '#0e7490', accent: '#ff2a85', glow: '#67e8f9', shape: 'hero' },
      { suffix: 'magma_rex',   name: 'T-Rex Volcanique',       rarity: 'rare',       price: 2400,  primary: '#ef4444', secondary: '#7f1d1d', accent: '#facc15', glow: '#fb923c', shape: 'hero' },
      { suffix: 'gold_rex',    name: 'T-Rex Doré Fossile',     rarity: 'epique',     price: 7600,  primary: '#facc15', secondary: '#92400e', accent: '#ffffff', glow: '#fde047', shape: 'hero' },
      { suffix: 'shadow_rex',  name: 'T-Rex Ombre Néon',       rarity: 'legendaire', price: 18500, primary: '#0f172a', secondary: '#a855f7', accent: '#22d3ee', glow: '#a855f7', shape: 'hero' }
    ],
    'pacman': [
      { suffix: 'neon_pac',    name: 'Pac Néon Cyan',          rarity: 'commun',     price: 700,   primary: '#22d3ee', secondary: '#0284c7', accent: '#ffffff', glow: '#67e8f9', shape: 'orb' },
      { suffix: 'ruby_pac',    name: 'Pac Rubis Royal',        rarity: 'rare',       price: 2200,  primary: '#ff2a85', secondary: '#9d174d', accent: '#fde047', glow: '#f472b6', shape: 'orb' },
      { suffix: 'prism_pac',   name: 'Pac Galactique',         rarity: 'epique',     price: 6900,  primary: '#a855f7', secondary: '#4c1d95', accent: '#67e8f9', glow: '#c084fc', shape: 'orb' }
    ],
    'crossy-chicken': [
      { suffix: 'cyber_chick', name: 'Poulet Cyber Casque',    rarity: 'commun',     price: 700,   primary: '#38bdf8', secondary: '#0369a1', accent: '#facc15', glow: '#67e8f9', shape: 'hero' },
      { suffix: 'gold_chick',  name: 'Poulet aux Œufs d\'Or',  rarity: 'rare',       price: 2500,  primary: '#facc15', secondary: '#b45309', accent: '#ef4444', glow: '#fde047', shape: 'hero' },
      { suffix: 'ninja_chick', name: 'Poulet Ninja Noir',      rarity: 'epique',     price: 6800,  primary: '#1e293b', secondary: '#090d24', accent: '#ff2a85', glow: '#ff2a85', shape: 'hero' }
    ],
    'steel-commando': [
      { suffix: 'spec_ops',    name: 'Armure Spec-Ops Cyan',   rarity: 'commun',     price: 800,   primary: '#38bdf8', secondary: '#1e3a8a', accent: '#facc15', glow: '#67e8f9', shape: 'hero' },
      { suffix: 'crimson_cmd', name: 'Commando Écarlate',      rarity: 'rare',       price: 2600,  primary: '#ef4444', secondary: '#7f1d1d', accent: '#f8fafc', glow: '#f87171', shape: 'hero' },
      { suffix: 'titan_gold',  name: 'Exosquelette Titan Or',  rarity: 'epique',     price: 8200,  primary: '#facc15', secondary: '#78350f', accent: '#22d3ee', glow: '#fde047', shape: 'hero' }
    ],
    'ring-rush': [
      { suffix: 'emerald_dash',name: 'Coureur Émeraude',       rarity: 'commun',     price: 750,   primary: '#10b981', secondary: '#065f46', accent: '#fde047', glow: '#4ade80', shape: 'hero' },
      { suffix: 'shadow_volt', name: 'Éclair Sombre Rubis',    rarity: 'rare',       price: 2400,  primary: '#1e1b4b', secondary: '#ef4444', accent: '#facc15', glow: '#ef4444', shape: 'hero' },
      { suffix: 'super_gold',  name: 'Mode Super Solaire',     rarity: 'epique',     price: 7900,  primary: '#fde047', secondary: '#ca8a04', accent: '#22d3ee', glow: '#facc15', shape: 'hero' }
    ],
    'no-more': [
      { suffix: 'neon_det',    name: 'Détective Néon Cyan',    rarity: 'commun',     price: 750,   primary: '#22d3ee', secondary: '#0f172a', accent: '#f8fafc', glow: '#67e8f9', shape: 'hero' },
      { suffix: 'blood_noir',  name: 'Ombre Pourpre',          rarity: 'rare',       price: 2500,  primary: '#e11d48', secondary: '#1f0812', accent: '#fde047', glow: '#fb7185', shape: 'hero' },
      { suffix: 'ghost_x',     name: 'Chasseur Fantôme',       rarity: 'epique',     price: 7500,  primary: '#a855f7', secondary: '#090b1a', accent: '#22d3ee', glow: '#c084fc', shape: 'hero' }
    ],
    'pord-shift': [
      { suffix: 'prism_core',  name: 'Noyau Prisme Cyber',     rarity: 'commun',     price: 700,   primary: '#38bdf8', secondary: '#ff2a85', accent: '#4ade80', glow: '#67e8f9', shape: 'hero' },
      { suffix: 'quantum_suit',name: 'Combinaison Quantique',  rarity: 'rare',       price: 2400,  primary: '#c084fc', secondary: '#312e81', accent: '#fde047', glow: '#c084fc', shape: 'hero' },
      { suffix: 'zenith_x',    name: 'Armure Zénith Or',       rarity: 'epique',     price: 7200,  primary: '#facc15', secondary: '#0f172a', accent: '#22d3ee', glow: '#fde047', shape: 'hero' }
    ],
    'roboulon': [
      { suffix: 'copper_bot',  name: 'RoBoulon Cuivre Rétro',  rarity: 'commun',     price: 650,   primary: '#f59e0b', secondary: '#78350f', accent: '#67e8f9', glow: '#fbbf24', shape: 'hero' },
      { suffix: 'plasma_bot',  name: 'RoBoulon Plasma Violet', rarity: 'rare',       price: 2200,  primary: '#a855f7', secondary: '#3b0764', accent: '#4ade80', glow: '#c084fc', shape: 'hero' },
      { suffix: 'chrome_bot',  name: 'RoBoulon Titane Or',     rarity: 'epique',     price: 6600,  primary: '#e2e8f0', secondary: '#475569', accent: '#facc15', glow: '#ffffff', shape: 'hero' }
    ],
    'brick-duel': [
      { suffix: 'cyan_bar',    name: 'Raquette Duel Cyan',     rarity: 'commun',     price: 700,   primary: '#22d3ee', secondary: '#0e7490', accent: '#cffafe', glow: '#22d3ee', shape: 'paddle' },
      { suffix: 'magma_bar',   name: 'Raquette Duel Magma',    rarity: 'rare',       price: 2300,  primary: '#f97316', secondary: '#9a3412', accent: '#fef08a', glow: '#fb923c', shape: 'paddle' },
      { suffix: 'violet_bar',  name: 'Raquette Duel Plasma',   rarity: 'epique',     price: 6800,  primary: '#a855f7', secondary: '#4c1d95', accent: '#f472b6', glow: '#c084fc', shape: 'paddle' },
      { suffix: 'prism_bar',   name: 'Raquette Prisme X',      rarity: 'legendaire', price: 19500, primary: '#22d3ee', secondary: '#ff2a85', accent: '#facc15', glow: '#ffffff', rainbow: true, shape: 'paddle' }
    ],
    'flappy-dunk': [
      { suffix: 'cyber_ball',  name: 'Ballon Cyber Cyan',      rarity: 'commun',     price: 750,   primary: '#22d3ee', secondary: '#0369a1', accent: '#ffffff', glow: '#67e8f9', shape: 'orb' },
      { suffix: 'street_pink', name: 'Ballon Street Magenta',  rarity: 'rare',       price: 2400,  primary: '#ff2a85', secondary: '#831843', accent: '#fde047', glow: '#f472b6', shape: 'orb' },
      { suffix: 'solar_dunk',  name: 'Ballon Or Ailé',         rarity: 'epique',     price: 7200,  primary: '#facc15', secondary: '#92400e', accent: '#ffffff', glow: '#fde047', shape: 'orb' },
      { suffix: 'galaxy_dunk', name: 'Ballon Galaxie X',       rarity: 'legendaire', price: 21000, primary: '#0f172a', secondary: '#a855f7', accent: '#22d3ee', glow: '#22d3ee', shape: 'orb' }
    ],
    'suika-merge': [
      { suffix: 'neon_jar',    name: 'Bocal Néon Émeraude',    rarity: 'commun',     price: 700,   primary: '#4ade80', secondary: '#14532d', accent: '#fef08a', glow: '#4ade80', shape: 'orb' },
      { suffix: 'sakura_jar',  name: 'Bocal Nuit Sakura',      rarity: 'rare',       price: 2200,  primary: '#f472b6', secondary: '#831843', accent: '#67e8f9', glow: '#f472b6', shape: 'orb' },
      { suffix: 'royal_melon', name: 'Bocal Pastèque Or',      rarity: 'epique',     price: 6900,  primary: '#facc15', secondary: '#713f12', accent: '#4ade80', glow: '#fde047', shape: 'orb' },
      { suffix: 'cosmic_jar',  name: 'Bocal Cosmique X',       rarity: 'legendaire', price: 18500, primary: '#090b1a', secondary: '#22d3ee', accent: '#ff2a85', glow: '#a855f7', shape: 'orb' }
    ],
    'parking-jam': [
      { suffix: 'taxi_neon',   name: 'Taxi Cyber Jaune',       rarity: 'commun',     price: 750,   primary: '#facc15', secondary: '#854d0e', accent: '#0f172a', glow: '#fde047', shape: 'car' },
      { suffix: 'police_unit', name: 'Intercepteur Police',    rarity: 'rare',       price: 2500,  primary: '#1e293b', secondary: '#38bdf8', accent: '#ef4444', glow: '#38bdf8', shape: 'car' },
      { suffix: 'hyper_pink',  name: 'Coupé Night Magenta',    rarity: 'epique',     price: 7400,  primary: '#ff2a85', secondary: '#701a75', accent: '#67e8f9', glow: '#ff2a85', shape: 'car' },
      { suffix: 'stealth_x',   name: 'Supercar Noir Néon',     rarity: 'legendaire', price: 20500, primary: '#090b14', secondary: '#22d3ee', accent: '#facc15', glow: '#22d3ee', shape: 'car' }
    ]
  };

  // Liste exhaustive de TOUS les jeux Arcada (50 catalogue + 3 Online exclusifs = 53)
  const ALL_GAME_CATALOG_META = [
    ['rc-racing', 'RC Racing', 'car'],
    ['space-invaders', 'Space Invaders', 'ship'],
    ['crossy-chicken', 'Poulet Road', 'hero'],
    ['asteroids', 'Jupiter 2011', 'ship'],
    ['piano-tiles', 'Piano Tiles', 'tile'],
    ['jetpack-joyride', 'Jetpack Évasion', 'hero'],
    ['joust', 'Joust', 'hero'],
    ['missile-command', 'Missile Command', 'ship'],
    ['tempest', 'Tempest', 'ship'],
    ['tapper', 'Tapper', 'hero'],
    ['pang', 'Pang', 'orb'],
    ['color-splash', 'Color Splash', 'hero'],
    ['critter-clash', 'Critter Clash', 'hero'],
    ['steel-commando', 'Steel Commando', 'hero'],
    ['jet-blitz', 'Jet Blitz', 'jet'],
    ['last-slash', 'Last Slash', 'hero'],
    ['no-more', 'NO MORE', 'hero'],
    ['douane-express', 'Douane Express', 'car'],
    ['dig-dug', 'Dig Dug', 'hero'],
    ['horror-terminal', 'VOID.EXE', 'tile'],
    ['pacman', 'Pac-Man', 'orb'],
    ['snake', 'Snake', 'snake'],
    ['qbert', 'Q*bert', 'hero'],
    ['roboulon', 'RoBoulon', 'hero'],
    ['tetris', 'Tetris', 'tile'],
    ['sudoku', 'Sudoku', 'tile'],
    ['hangman', 'Pendu', 'tile'],
    ['chess', 'Échecs', 'tile'],
    ['checkers', 'Dames', 'orb'],
    ['2048', '2048', 'tile'],
    ['burgertime', 'BurgerTime', 'hero'],
    ['bubble-bobble', 'Bubble Bobble', 'orb'],
    ['snow-bros', 'Snow Bros', 'orb'],
    ['magma-slam', 'Magma Slam', 'hero'],
    ['astro-vac', 'Astro Vac', 'hero'],
    ['flappy-bird', 'Flappy Bird', 'jet'],
    ['platformer', 'Pixel Jump', 'hero'],
    ['dino-runner', 'Dino Runner', 'hero'],
    ['pord-shift', 'Pord Shift', 'hero'],
    ['dungeon-rpg', 'Dungeon Quest', 'hero'],
    ['air-hockey', 'Air Hockey', 'mallet'],
    ['pong', 'Pong', 'paddle'],
    ['breakout', 'Casse-Briques', 'paddle'],
    ['ring-rush', 'Ring Rush', 'hero'],
    ['paperboy', 'Paperboy', 'car'],
    ['turbo-dash', 'Turbo Dash', 'car'],
    ['brick-duel', 'Brick Duel 1v1', 'paddle'],
    ['flappy-dunk', 'Basket Ailé', 'orb'],
    ['suika-merge', 'Pastèque Merge', 'orb'],
    ['parking-jam', 'Parking Puzzle', 'car'],
    ['sketch-rush', 'Sketch Rush (Online)', 'tile'],
    ['cluck-dash', 'Poulet Road (Online)', 'hero'],
    ['crown-scramble', 'Crown Scramble (Online)', 'hero']
  ];

  const DEFAULT_TRIPLE_THEMES = [
    { suffix: 'neon_cyan',   label: 'Édition Cyber Cyan',    rarity: 'commun', price: 700,  primary: '#22d3ee', secondary: '#0e7490', accent: '#f8fafc', glow: '#67e8f9' },
    { suffix: 'synth_pink',  label: 'Édition Synth Magenta', rarity: 'rare',   price: 2100, primary: '#ff2a85', secondary: '#831843', accent: '#67e8f9', glow: '#f472b6' },
    { suffix: 'prestige_or', label: 'Édition Or Royal',      rarity: 'epique', price: 6500, primary: '#facc15', secondary: '#854d0e', accent: '#ffffff', glow: '#fde047' }
  ];

  const GAME_SKIN_ITEMS = [];
  const GAME_NAME_MAP = new Map();
  ALL_GAME_CATALOG_META.forEach(([gameId, gameName, defaultShape]) => {
    GAME_NAME_MAP.set(gameId, gameName);
    const customList = GAME_SKIN_PRESETS[gameId];
    const list = customList || DEFAULT_TRIPLE_THEMES.map((t) => ({
      suffix: t.suffix,
      name: `${gameName} — ${t.label}`,
      rarity: t.rarity,
      price: t.price,
      primary: t.primary,
      secondary: t.secondary,
      accent: t.accent,
      glow: t.glow,
      shape: defaultShape
    }));
    list.forEach((s) => {
      GAME_SKIN_ITEMS.push({
        id: `skin_${gameId}_${s.suffix}`,
        category: 'game_skin',
        gameId,
        gameName,
        name: s.name,
        desc: `Skin pixel art exclusif pour ${gameName} (visible en Local et en Online).`,
        rarity: s.rarity,
        price: s.price,
        primary: s.primary,
        secondary: s.secondary,
        accent: s.accent,
        glow: s.glow,
        rainbow: Boolean(s.rainbow),
        palette: {
          primary: s.primary,
          secondary: s.secondary,
          accent: s.accent,
          glow: s.glow,
          rainbow: Boolean(s.rainbow),
          shape: s.shape || defaultShape
        }
      });
    });
  });

  const CATALOG = Object.freeze([
    ...AURA_ITEMS,
    ...NAME_COLOR_ITEMS,
    ...TITLE_ITEMS,
    ...AVATAR_ITEMS,
    ...BANNER_ITEMS,
    ...THEME_ITEMS,
    ...VILLAGE_ITEMS,
    ...GAME_SKIN_ITEMS
  ]);

  const CATALOG_MAP = new Map(CATALOG.map((it) => [it.id, it]));
  const STARTER_ITEM_IDS = Object.freeze(['village_starter_male', 'village_starter_female']);

  // ==================== ÉTAT LOCAL & SYNCHRO SUPABASE ====================
  const INV_LS_KEY = 'arcada_inventory_cache_v5_';
  const EQ_LS_KEY = 'arcada_equipped_cache_v5_';
  let ownedIds = new Set(STARTER_ITEM_IDS);
  let equipped = {
    village: 'village_starter_male',
    aura: null,
    name_color: null,
    avatar: null,
    title: null,
    banner: null,
    theme: null,
    game_skins: {} // { [gameId]: itemId }
  };
  let loadedUid = null;
  const shopListeners = new Set();

  function normalizeEquipped(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const gs = (src.game_skins && typeof src.game_skins === 'object') ? { ...src.game_skins } : {};
    return {
      village: typeof src.village === 'string' && CATALOG_MAP.has(src.village) ? src.village : 'village_starter_male',
      aura: typeof src.aura === 'string' && CATALOG_MAP.has(src.aura) ? src.aura : null,
      name_color: typeof src.name_color === 'string' && CATALOG_MAP.has(src.name_color) ? src.name_color : null,
      avatar: typeof src.avatar === 'string' && CATALOG_MAP.has(src.avatar) ? src.avatar : null,
      title: typeof src.title === 'string' && CATALOG_MAP.has(src.title) ? src.title : null,
      banner: typeof src.banner === 'string' && CATALOG_MAP.has(src.banner) ? src.banner : null,
      theme: typeof src.theme === 'string' && CATALOG_MAP.has(src.theme) ? src.theme : null,
      game_skins: gs
    };
  }

  function getUid() {
    try {
      const st = window.ArcadaAuth && window.ArcadaAuth.getState ? window.ArcadaAuth.getState() : null;
      return st && st.user ? String(st.user.id) : 'guest';
    } catch (_) {
      return 'guest';
    }
  }

  function saveLocalCache(uid) {
    try {
      window.localStorage.setItem(INV_LS_KEY + uid, JSON.stringify([...ownedIds]));
      window.localStorage.setItem(EQ_LS_KEY + uid, JSON.stringify(equipped));
    } catch (_) {}
  }

  function readLocalCache(uid) {
    try {
      const invRaw = window.localStorage.getItem(INV_LS_KEY + uid);
      if (invRaw) {
        const arr = JSON.parse(invRaw);
        if (Array.isArray(arr)) ownedIds = new Set([...STARTER_ITEM_IDS, ...arr]);
      }
      const eqRaw = window.localStorage.getItem(EQ_LS_KEY + uid);
      if (eqRaw) equipped = normalizeEquipped(JSON.parse(eqRaw));
    } catch (_) {}
  }

  function notifyShop() {
    const snap = getSnapshot();
    shopListeners.forEach((cb) => { try { cb(snap); } catch (_) {} });
    window.dispatchEvent(new CustomEvent('arcada-shop-change', { detail: snap }));
  }

  function getSnapshot() {
    return {
      owned: new Set(ownedIds),
      equipped: { ...equipped, game_skins: { ...(equipped.game_skins || {}) } }
    };
  }

  async function syncFromServer(force = false) {
    const uid = getUid();
    if (!force && loadedUid === uid) return getSnapshot();
    loadedUid = uid;
    ownedIds = new Set(STARTER_ITEM_IDS);
    equipped = normalizeEquipped(null);
    readLocalCache(uid);

    if (uid !== 'guest' && window.ArcadaAuth && typeof window.ArcadaAuth.getMyInventoryAndEquipped === 'function') {
      try {
        const res = await window.ArcadaAuth.getMyInventoryAndEquipped();
        if (res && Array.isArray(res.owned)) {
          ownedIds = new Set([...STARTER_ITEM_IDS, ...res.owned]);
        }
        if (res && res.equipped && typeof res.equipped === 'object') {
          equipped = normalizeEquipped(res.equipped);
        }
        saveLocalCache(uid);
      } catch (_) {}
    }
    notifyShop();
    return getSnapshot();
  }

  function isOwned(itemId) {
    return ownedIds.has(itemId) || STARTER_ITEM_IDS.includes(itemId);
  }

  function isEquipped(itemId) {
    const item = CATALOG_MAP.get(itemId);
    if (!item) return false;
    if (item.category === 'game_skin') {
      return Boolean(equipped.game_skins && equipped.game_skins[item.gameId] === itemId);
    }
    return equipped[item.category] === itemId;
  }

  async function buyItem(itemId) {
    const item = CATALOG_MAP.get(itemId);
    if (!item) throw new Error('Article introuvable.');
    if (isOwned(itemId)) return { ok: true, alreadyOwned: true };
    const st = window.ArcadaAuth ? window.ArcadaAuth.getState() : null;
    if (!st || !st.user) {
      if (window.ArcadaAuth) window.ArcadaAuth.openAuthModal('login');
      throw new Error('Connecte-toi pour acheter cet article.');
    }
    if (window.ArcadaAuth && typeof window.ArcadaAuth.purchaseShopItem === 'function') {
      const res = await window.ArcadaAuth.purchaseShopItem(itemId, item.price);
      if (!res || !res.ok) {
        throw new Error((res && res.error) || 'Achat impossible (solde insuffisant ou erreur serveur).');
      }
      ownedIds.add(itemId);
      saveLocalCache(getUid());
      notifyShop();
      return res;
    }
    throw new Error('Boutique indisponible.');
  }

  async function equipItem(itemId) {
    const item = itemId ? CATALOG_MAP.get(itemId) : null;
    if (itemId && !item) throw new Error('Article introuvable.');
    if (item && !isOwned(itemId)) throw new Error('Tu ne possèdes pas encore cet article.');
    if (item) {
      if (item.category === 'game_skin') {
        equipped.game_skins = { ...(equipped.game_skins || {}), [item.gameId]: itemId };
      } else {
        equipped[item.category] = itemId;
      }
    }
    const uid = getUid();
    saveLocalCache(uid);
    if (uid !== 'guest' && window.ArcadaAuth && typeof window.ArcadaAuth.saveEquippedCosmetics === 'function') {
      await window.ArcadaAuth.saveEquippedCosmetics(equipped).catch(() => {});
    }
    // Synchronise aussi l'avatar du village si on équipe un skin village
    if (item && item.category === 'village' && item.avatarPreset && window.ArcadaAuth && typeof window.ArcadaAuth.updateAvatarConfig === 'function') {
      window.ArcadaAuth.updateAvatarConfig(item.avatarPreset).catch(() => {});
    }
    notifyShop();
    return getSnapshot();
  }

  async function unequipCategory(category, gameId = null) {
    if (category === 'game_skin' && gameId) {
      const nextGs = { ...(equipped.game_skins || {}) };
      delete nextGs[gameId];
      equipped.game_skins = nextGs;
    } else if (category && category !== 'village') {
      equipped[category] = null;
    }
    const uid = getUid();
    saveLocalCache(uid);
    if (uid !== 'guest' && window.ArcadaAuth && typeof window.ArcadaAuth.saveEquippedCosmetics === 'function') {
      await window.ArcadaAuth.saveEquippedCosmetics(equipped).catch(() => {});
    }
    notifyShop();
    return getSnapshot();
  }

  // ==================== APERÇU PIXEL ART CANVAS POUR CHAQUE ARTICLE ====================
  function drawItemPreviewCanvas(canvas, item) {
    if (!canvas || !item) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width || 96;
    const h = canvas.height || 64;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    // Fond nuit pixel art
    ctx.fillStyle = '#070a1c';
    ctx.fillRect(0, 0, w, h);
    // Micro-étoiles
    ctx.fillStyle = 'rgba(103,232,249,0.45)';
    ctx.fillRect(8, 7, 2, 2);
    ctx.fillRect(w - 14, 11, 2, 2);
    ctx.fillStyle = 'rgba(250,204,21,0.4)';
    ctx.fillRect(w - 22, h - 14, 2, 2);

    if (item.category === 'aura') {
      const cols = item.colors || ['#22d3ee', '#a855f7', '#ffffff'];
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      const r = Math.floor(Math.min(w, h) * 0.34);
      // Halo pixel art concentrique
      ctx.fillStyle = cols[0];
      ctx.globalAlpha = 0.24;
      ctx.fillRect(cx - r - 6, cy - r - 6, (r + 6) * 2, (r + 6) * 2);
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = cols[1];
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = cols[0];
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
      ctx.strokeStyle = cols[2];
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - r + 5, cy - r + 5, (r - 5) * 2, (r - 5) * 2);

      if (item.style === 'flames' || item.style === 'prism') {
        const flamePts = [[-r + 2, -r - 8, 6, 10], [-6, -r - 12, 8, 14], [r - 8, -r - 9, 6, 11], [-r - 7, -4, 7, 10], [r, -4, 7, 10]];
        flamePts.forEach(([fx, fy, fw, fh], idx) => {
          ctx.fillStyle = cols[idx % cols.length];
          ctx.fillRect(cx + fx, cy + fy, fw, fh);
          ctx.fillStyle = cols[2];
          ctx.fillRect(cx + fx + 2, cy + fy + 2, Math.max(2, fw - 4), Math.max(2, fh - 5));
        });
      }
      if (item.style === 'orbs' || item.style === 'prism' || item.style === 'halo') {
        const orbs = [[-r - 8, -r - 4], [r + 2, -r - 6], [-r - 6, r - 2], [r + 2, r + 2], [0, -r - 10], [0, r + 4]];
        orbs.forEach(([ox, oy], idx) => {
          ctx.fillStyle = cols[idx % cols.length];
          ctx.fillRect(cx + ox, cy + oy, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx + ox + 2, cy + oy + 2, 2, 2);
        });
      }
      // Silhouette joueur pixel art au centre
      ctx.fillStyle = '#090d22';
      ctx.fillRect(cx - 12, cy - 14, 24, 28);
      ctx.fillStyle = cols[1];
      ctx.fillRect(cx - 8, cy - 10, 16, 10);
      ctx.fillStyle = cols[2];
      ctx.fillRect(cx - 5, cy - 7, 3, 3);
      ctx.fillRect(cx + 2, cy - 7, 3, 3);
      ctx.fillStyle = cols[0];
      ctx.fillRect(cx - 10, cy + 2, 20, 10);
      return;
    }

    if (item.category === 'name_color') {
      ctx.fillStyle = '#0d1330';
      ctx.fillRect(6, 12, w - 12, h - 24);
      ctx.strokeStyle = item.color || '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(7, 13, w - 14, h - 26);
      ctx.font = 'bold 12px Silkscreen, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = item.color || '#ffffff';
      ctx.fillText('PSEUDO', w / 2, h / 2 + 1);
      return;
    }

    if (item.category === 'title') {
      ctx.fillStyle = typeof item.bg === 'string' && !item.bg.includes('gradient') ? item.bg : '#1e1b4b';
      ctx.fillRect(8, 18, w - 16, h - 36);
      ctx.strokeStyle = item.color || '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(9, 19, w - 18, h - 38);
      ctx.font = 'bold 8px Silkscreen, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = item.color || '#fde047';
      ctx.fillText((item.tagText || item.name).slice(0, 12), w / 2, h / 2 + 1);
      return;
    }

    if (item.category === 'banner') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0a0f2b');
      grad.addColorStop(0.55, item.accent || '#38bdf8');
      grad.addColorStop(1, '#090d22');
      ctx.fillStyle = grad;
      ctx.fillRect(4, 8, w - 8, h - 16);
      // Skyline pixel art sur la bannière
      ctx.fillStyle = 'rgba(5,7,20,0.82)';
      for (let bx = 6; bx < w - 10; bx += 12) {
        const bh = 10 + ((bx * 7) % 18);
        ctx.fillRect(bx, h - 8 - bh, 10, bh);
        ctx.fillStyle = item.accent || '#22d3ee';
        ctx.fillRect(bx + 2, h - 6 - bh, 2, 2);
        ctx.fillRect(bx + 6, h - 6 - bh, 2, 2);
        ctx.fillStyle = 'rgba(5,7,20,0.82)';
      }
      ctx.strokeStyle = item.accent || '#22d3ee';
      ctx.lineWidth = 2;
      ctx.strokeRect(5, 9, w - 10, h - 18);
      return;
    }

    if (item.category === 'theme') {
      const cols = item.colors || ['#0a0f24', '#22d3ee', '#ff2a85'];
      ctx.fillStyle = cols[0];
      ctx.fillRect(6, 6, w - 12, h - 12);
      ctx.strokeStyle = cols[1];
      ctx.lineWidth = 2;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = cols[1];
      ctx.fillRect(14, 14, w - 28, 8);
      ctx.fillStyle = cols[2];
      ctx.fillRect(14, 28, (w - 34) * 0.5, 22);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(14 + (w - 34) * 0.5 + 6, 28, (w - 34) * 0.5, 22);
      return;
    }

    if (item.category === 'avatar') {
      const pal = item.palette || ['#0f172a', '#cbd5e1', '#22d3ee', '#facc15'];
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      ctx.fillStyle = pal[0];
      ctx.fillRect(cx - 22, cy - 22, 44, 44);
      ctx.strokeStyle = pal[2];
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 21, cy - 21, 42, 42);
      // Tête pixel art détaillée
      ctx.fillStyle = pal[1];
      ctx.fillRect(cx - 12, cy - 12, 24, 24);
      ctx.fillStyle = pal[2];
      ctx.fillRect(cx - 12, cy - 14, 24, 6);
      // Yeux lumineux
      ctx.fillStyle = pal[3];
      ctx.fillRect(cx - 8, cy - 3, 5, 4);
      ctx.fillRect(cx + 3, cy - 3, 5, 4);
      // Visière / détail bas
      ctx.fillStyle = pal[2];
      ctx.fillRect(cx - 7, cy + 5, 14, 3);
      return;
    }

    if (item.category === 'village') {
      const pv = item.preview || {};
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2) + 2;
      // Ombre
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(cx - 10, cy + 16, 20, 4);
      // Jambes
      ctx.fillStyle = pv.secondary || '#1e3a8a';
      ctx.fillRect(cx - 6, cy + 6, 5, 10);
      ctx.fillRect(cx + 1, cy + 6, 5, 10);
      // Torse
      ctx.fillStyle = pv.primary || '#38bdf8';
      ctx.fillRect(cx - 8, cy - 6, 16, 13);
      if (pv.gender === 'female') {
        ctx.fillRect(cx - 10, cy + 2, 20, 6);
      }
      ctx.fillStyle = pv.accent || '#facc15';
      ctx.fillRect(cx - 6, cy - 2, 12, 3);
      // Tête
      ctx.fillStyle = pv.skin || '#f6cca5';
      ctx.fillRect(cx - 7, cy - 18, 14, 12);
      // Cheveux
      ctx.fillStyle = pv.hair || '#1e1b4b';
      ctx.fillRect(cx - 8, cy - 20, 16, 6);
      if (pv.gender === 'female') {
        ctx.fillRect(cx - 9, cy - 15, 3, 12);
        ctx.fillRect(cx + 6, cy - 15, 3, 12);
      }
      // Yeux
      ctx.fillStyle = '#090d24';
      ctx.fillRect(cx - 4, cy - 12, 2, 3);
      ctx.fillRect(cx + 2, cy - 12, 2, 3);
      return;
    }

    // Skins de jeu (voiture, avion, vaisseau, serpent, raquette, maillet, héros, tuile, orbe)
    const pal = item.palette || { primary: '#22d3ee', secondary: '#0e7490', accent: '#facc15', shape: 'hero' };
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    const sh = pal.shape || 'hero';
    if (sh === 'car') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 22, cy - 11, 8, 6); ctx.fillRect(cx + 14, cy - 11, 8, 6);
      ctx.fillRect(cx - 22, cy + 5, 8, 6);  ctx.fillRect(cx + 14, cy + 5, 8, 6);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 24, cy - 9, 48, 18);
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 12, cy - 7, 22, 14);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx + 18, cy - 7, 4, 4); ctx.fillRect(cx + 18, cy + 3, 4, 4);
      ctx.fillRect(cx - 20, cy - 2, 36, 4);
    } else if (sh === 'jet') {
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 22, cy - 2, 44, 6);
      ctx.fillRect(cx - 10, cy + 10, 20, 4);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 5, cy - 18, 10, 34);
      ctx.fillRect(cx - 16, cy - 6, 32, 10);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 2, cy - 12, 4, 10);
      ctx.fillRect(cx - 4, cy + 16, 3, 4); ctx.fillRect(cx + 1, cy + 16, 3, 4);
    } else if (sh === 'ship') {
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 18, cy + 4, 36, 10);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 12, cy - 4, 24, 14);
      ctx.fillRect(cx - 6, cy - 12, 12, 10);
      ctx.fillRect(cx - 2, cy - 18, 4, 8);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 4, cy - 6, 8, 6);
    } else if (sh === 'snake') {
      const segs = [[-22, 6], [-12, 6], [-2, 6], [-2, -4], [8, -4], [18, -4]];
      segs.forEach(([ox, oy], idx) => {
        ctx.fillStyle = idx % 2 === 0 ? pal.primary : pal.secondary;
        ctx.fillRect(cx + ox - 5, cy + oy - 5, 10, 10);
      });
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx + 20, cy - 7, 2, 2);
      ctx.fillRect(cx + 20, cy - 3, 2, 2);
    } else if (sh === 'paddle') {
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 28, cy - 5, 56, 12);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 26, cy - 4, 52, 8);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 18, cy - 2, 36, 3);
      ctx.fillRect(cx - 3, cy - 18, 6, 6);
    } else if (sh === 'mallet') {
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 16, cy - 16, 32, 32);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 13, cy - 13, 26, 26);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 6, cy - 6, 12, 12);
    } else if (sh === 'orb') {
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 14, cy - 14, 28, 28);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 12, cy - 12, 24, 24);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 6, cy - 8, 6, 6);
    } else if (sh === 'tile') {
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 18, cy - 18, 36, 36);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 15, cy - 15, 30, 30);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 9, cy - 9, 18, 18);
      ctx.fillStyle = '#070a1c';
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
    } else {
      // Hero pixel sprite
      ctx.fillStyle = pal.secondary;
      ctx.fillRect(cx - 8, cy + 4, 6, 12); ctx.fillRect(cx + 2, cy + 4, 6, 12);
      ctx.fillStyle = pal.primary;
      ctx.fillRect(cx - 11, cy - 10, 22, 16);
      ctx.fillRect(cx - 8, cy - 20, 16, 10);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 5, cy - 17, 10, 4);
      ctx.fillRect(cx - 6, cy - 4, 12, 4);
    }
  }

  function createShopAvatarSvg(itemId, size = 32) {
    const item = CATALOG_MAP.get(itemId);
    if (!item || item.category !== 'avatar') return null;
    const pal = item.palette || ['#0f172a', '#cbd5e1', '#22d3ee', '#facc15'];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.classList.add('arc-shop-avatar-svg');
    const rects = [
      [0, 0, 16, 16, pal[0]],
      [1, 1, 14, 1, pal[2]], [1, 14, 14, 1, pal[2]], [1, 1, 1, 14, pal[2]], [14, 1, 1, 14, pal[2]],
      [4, 4, 8, 8, pal[1]],
      [4, 3, 8, 2, pal[2]],
      [5, 6, 2, 2, pal[3]], [9, 6, 2, 2, pal[3]],
      [6, 10, 4, 1, pal[2]],
      [3, 12, 10, 2, pal[1]]
    ];
    rects.forEach(([x, y, w, h, c]) => {
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
      r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
      r.setAttribute('fill', c);
      svg.appendChild(r);
    });
    return svg;
  }

  // ==================== MOTEUR DE SKINS POUR LES JEUX (LOCAL & ONLINE) ====================
  function getEquippedGameSkin(gameId) {
    const clean = String(gameId || '').trim().toLowerCase().replace(/-(easy|medium|hard)$/, '');
    const base = clean.startsWith('rc-racing-') ? 'rc-racing' : clean;
    const itemId = equipped.game_skins && equipped.game_skins[base];
    if (!itemId) return null;
    const item = CATALOG_MAP.get(itemId);
    return item && item.category === 'game_skin' ? item : null;
  }

  function getSkinById(itemId) {
    if (!itemId) return null;
    return CATALOG_MAP.get(itemId) || null;
  }

  function getSkinsForGame(gameId) {
    const clean = String(gameId || '').trim().toLowerCase().replace(/-(easy|medium|hard)$/, '');
    const base = clean.startsWith('rc-racing-') ? 'rc-racing' : clean;
    return GAME_SKIN_ITEMS.filter((it) => it.gameId === base);
  }

  // Applique une bordure néon subtile + badge skin sur la scène du jeu actif si le skin est équipé
  function applyStageSkinAccent(gameId) {
    const skin = getEquippedGameSkin(gameId);
    const stage = document.querySelector('.game-stage');
    if (!stage) return skin;
    if (skin && skin.palette) {
      stage.style.setProperty('--arc-skin-primary', skin.palette.primary);
      stage.style.setProperty('--arc-skin-secondary', skin.palette.secondary);
      stage.style.setProperty('--arc-skin-accent', skin.palette.accent);
      stage.classList.add('has-equipped-skin');
      stage.style.borderColor = skin.palette.primary;
    } else {
      stage.classList.remove('has-equipped-skin');
      stage.style.borderColor = '';
    }
    return skin;
  }

  // Boot & écoute changements auth
  function bootShop() {
    if (window.ArcadaAuth) {
      window.ArcadaAuth.ready().then(() => syncFromServer(true));
      window.ArcadaAuth.onChange(() => syncFromServer(true));
    } else {
      readLocalCache('guest');
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootShop);
  } else {
    bootShop();
  }

  window.ArcadaSkinEngine = Object.freeze({
    getEquippedGameSkin,
    getSkinById,
    getSkinsForGame,
    applyStageSkinAccent,
    drawItemPreviewCanvas
  });

  window.ArcadaShop = Object.freeze({
    RARITIES,
    CATEGORIES,
    CATALOG,
    STARTER_ITEM_IDS,
    GAME_NAME_MAP,
    GAME_CATALOG_SLUGS: ALL_GAME_CATALOG_META.map(([id, name]) => [id, name]),
    getAllItems: () => CATALOG,
    getItem: (id) => CATALOG_MAP.get(id) || null,
    getItemById: (id) => CATALOG_MAP.get(id) || null,
    getByCategory: (cat) => CATALOG.filter((it) => it.category === cat),
    getSkinsForGame,
    getSnapshot,
    getOwnedSet: () => new Set(ownedIds),
    getEquipped: () => ({ ...equipped, game_skins: { ...(equipped.game_skins || {}) } }),
    syncFromServer,
    refreshFromServer: () => syncFromServer(true),
    isOwned,
    isEquipped,
    buyItem,
    equipItem,
    unequipCategory,
    drawItemPreviewCanvas,
    createShopAvatarSvg,
    onChange(cb) {
      if (typeof cb !== 'function') return () => {};
      shopListeners.add(cb);
      return () => shopListeners.delete(cb);
    }
  });
})();
