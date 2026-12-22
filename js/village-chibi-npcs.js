// Arcada — 16 PNJ originaux Chibi Pixel Art (16x18 natifs, contours noirs nets, cache offscreen 60 FPS)
// 100 % codés en matrices de pixels originales (zéro image externe), partagés entre Village & Carte Online.
(function () {
  'use strict';

  const SPRITE_W = 16;
  const SPRITE_H = 18;
  const OUTLINE = '#090b16';

  // ==================== 16 MATRICES ORIGINALES 16x18 (2 FRAMES CHACUNE) ====================
  // Conventions : '.' = transparent, 'k' = contour noir net (#090b16), autres lettres = palette locale.
  const CHIBI_SPECS = [
    // ---------- STYLE 1 : AVENTURIERS / RPG CHIBI (7 PNJ) ----------
    {
      id: 'rpg_knight',
      style: 'rpg',
      patrol: true,
      patrolR: 30,
      speed: 22,
      homeX: 742, homeY: 368,
      palette: {
        k: OUTLINE,
        r: '#dc2626', R: '#f87171', // panache rouge
        s: '#94a3b8', S: '#e2e8f0', d: '#475569', // armure acier
        g: '#facc15', G: '#ca8a04', // visière T & boucle or
        w: '#92400e', W: '#b45309', // bouclier bois
        b: '#3b2416'                // bottes
      },
      f0: [
        '.....kkk........',
        '....kRRrk.......',
        '....krkkk.......',
        '....kSSssk......',
        '...kSsssssk.....',
        '...ksGGGGsk.....',
        '...kskggksk.....',
        '...kddggddk.....',
        '..kkSSSSSSkk....',
        '.kSSsddddsSkk...',
        '.ksssdggdsWwk...',
        '..kdsddddsWwk...',
        '..kSssssssWwk...',
        '...kddkkddWk....',
        '...kddkkddk.....',
        '...kbbkkbbk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '................',
        '.....kkk........',
        '....kRRrk.......',
        '....krkkk.......',
        '....kSSssk......',
        '...kSsssssk.....',
        '...ksGGGGsk.....',
        '...kskggksk.....',
        '...kddggddk.....',
        '..kkSSSSSSkk....',
        '.kSSsddddsSkk...',
        '.ksssdggdsWwk...',
        '..kdsddddsWwk...',
        '..kSssssssWwk...',
        '...kddkkddWk....',
        '..kbbk..kbbk....',
        '..kkk....kkk....',
        '................'
      ]
    },
    {
      id: 'rpg_torch',
      style: 'rpg',
      patrol: false,
      homeX: 526, homeY: 882,
      palette: {
        k: OUTLINE,
        h: '#eab308', H: '#fde047', // cheveux blonds
        p: '#f6c79c', P: '#e3a574', // peau
        t: '#4d7c0f', T: '#65a30d', // tunique aventurier
        w: '#78350f', W: '#b45309', // manche torche & ceinture
        f: '#ef4444', o: '#f97316', y: '#fef08a', // flamme torche
        b: '#3b2416'
      },
      f0: [
        '............o...',
        '....kkkkk..kfk..',
        '...kHHHHhk.kfyk.',
        '..kHhHHHhhkkoyk.',
        '..khppppppkkfok.',
        '..kppkppkppkWk..',
        '..kppkppkppkWk..',
        '...kppPPppk.kwk.',
        '..kkTTTTTTkkkwk.',
        '.kTTttttttTTkwk.',
        '.kppkttttkppkwk.',
        '.kppkwwwwkppkwk.',
        '..kkttttttkk.k..',
        '...kttkkttk.....',
        '...kbbkkbbk.....',
        '...kbbkkbbk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '...........y....',
        '....kkkkk..kfk..',
        '...kHHHHhk.koyk.',
        '..kHhHHHhhkkfyk.',
        '..khppppppkkofk.',
        '..kppkppkppkWk..',
        '..kppkppkppkWk..',
        '...kppPPppk.kwk.',
        '..kkTTTTTTkkkwk.',
        '.kTTttttttTTkwk.',
        '.kppkttttkppkwk.',
        '.kppkwwwwkppkwk.',
        '..kkttttttkk.k..',
        '...kttkkttk.....',
        '...kbbkkbbk.....',
        '...kbbkkbbk.....',
        '...kkk..kkk.....',
        '................'
      ]
    },
    {
      id: 'rpg_archer',
      style: 'rpg',
      patrol: true,
      patrolR: 34,
      speed: 25,
      homeX: 1492, homeY: 470,
      palette: {
        k: OUTLINE,
        g: '#3f6212', G: '#65a30d', d: '#1a2e05', // capuche & tunique verte
        p: '#f6c79c', P: '#d99b6a',
        w: '#92400e', W: '#b45309', // arc & flèche
        c: '#cbd5e1', // corde / pointe
        b: '#3b2416'
      },
      f0: [
        '....kkkkkk......',
        '...kGGggggk.....',
        '..kGgggggggk.kk.',
        '..kggddddggk.kWk',
        '..kgdppppdgk..kw',
        '..kgppkpkppk..kc',
        '..kgppkpkppk..kc',
        '...kppPPppk...kc',
        '..kkGGGGGGkk..kc',
        '.kWwwwwwwwwWkkWk',
        '.kggkggggkggkcwk',
        '..kkwGGGGwkk..kw',
        '...kggggggk..kWk',
        '...kddkkddk..kk.',
        '...kbbkkbbk.....',
        '...kbbkkbbk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '................',
        '....kkkkkk......',
        '...kGGggggk..kk.',
        '..kGgggggggk.kWk',
        '..kggddddggk..kw',
        '..kgdppppdgk..kc',
        '..kgppkpkppk..kc',
        '..kgppkpkppk..kc',
        '...kppPPppk...kc',
        '..kkGGGGGGkk..kc',
        '.kWwwwwwwwwWkkWk',
        '.kggkggggkggkcwk',
        '..kkwGGGGwkk..kw',
        '...kggggggk..kWk',
        '...kddkkddk..kk.',
        '..kbbk..kbbk....',
        '..kkk....kkk....',
        '................'
      ]
    },
    {
      id: 'rpg_wizard',
      style: 'rpg',
      patrol: false,
      homeX: 346, homeY: 468,
      palette: {
        k: OUTLINE,
        b: '#334155', B: '#475569', c: '#64748b', // chapeau & robe ardoise
        m: '#1d4ed8', M: '#3b82f6', // reflets robe bleue
        p: '#f6c79c',
        w: '#e2e8f0', W: '#cbd5e1', // longue barbe blanche
        s: '#78350f', // bâton bois
        g: '#22d3ee', G: '#cffafe'  // cristal lumineux
      },
      f0: [
        '.....kkk........',
        '....kBBbk.......',
        '...kBBbbbk..kkk.',
        '..kBbbbbbbkkGGgk',
        '.kcccccccckkgggk',
        '..kbbbbbbbk.ksk.',
        '...kppkpkpk.ksk.',
        '...kpwwwwpk.ksk.',
        '..kkwWWWWwkksk..',
        '.kMMmwwwwmMpkk..',
        '.kmmmwWWwmmpksk.',
        '.kmmmkwwkmmmksk.',
        '..kmmmmmmmmk.ksk',
        '..kmMmmmmMmk.ksk',
        '..kbbbbbbbbk.ksk',
        '..kbbkkkkbbk..k.',
        '..kkk....kkk....',
        '................'
      ],
      f1: [
        '.....kkk....G...',
        '....kBBbk..kGGk.',
        '...kBBbbbk.kGgk.',
        '..kBbbbbbbkkggk.',
        '.kcccccccck.ksk.',
        '..kbbbbbbbk.ksk.',
        '...kppkpkpk.ksk.',
        '...kpwwwwpk.ksk.',
        '..kkwWWWWwkksk..',
        '.kMMmwwwwmMpkk..',
        '.kmmmwWWwmmpksk.',
        '.kmmmkwwkmmmksk.',
        '..kmmmmmmmmk.ksk',
        '..kmMmmmmMmk.ksk',
        '..kbbbbbbbbk.ksk',
        '..kbbkkkkbbk..k.',
        '..kkk....kkk....',
        '................'
      ]
    },
    {
      id: 'rpg_witch',
      style: 'rpg',
      patrol: false,
      homeX: 696, homeY: 882,
      palette: {
        k: OUTLINE,
        r: '#b91c1c', R: '#ef4444', // chapeau rouge
        o: '#ea580c', O: '#f97316', // cheveux roux
        p: '#fde0c4',
        v: '#581c87', V: '#7e22ce', d: '#3b0764', // robe prune
        g: '#fde047', G: '#ffffff', w: '#78350f' // baguette & étincelle
      },
      f0: [
        '....kkk.........',
        '...kRRrk........',
        '...kRrrrk.......',
        '..kRrrrrrkk.....',
        '.krrrrrrrrrk....',
        '..kOOpppppOk..g.',
        '..kOopkpkpOk.kwk',
        '..kOopkpkpOk.kwk',
        '..kOOpppppOk.kwk',
        '..kkVVvvvvkkpwk.',
        '.kVVvvvvvvVVkwk.',
        '.kppkddddkppk.k.',
        '..kkvvvvvvkk....',
        '..kVVvvvvVVk....',
        '..kvvvvvvvvk....',
        '..kddddddddk....',
        '..kkkkkkkkkk....',
        '................'
      ],
      f1: [
        '....kkk......g..',
        '...kRRrk....gGg.',
        '...kRrrrk....g..',
        '..kRrrrrrkk.....',
        '.krrrrrrrrrk....',
        '..kOOpppppOk....',
        '..kOopkpkpOk.kwk',
        '..kOopkpkpOk.kwk',
        '..kOOpppppOk.kwk',
        '..kkVVvvvvkkpwk.',
        '.kVVvvvvvvVVkwk.',
        '.kppkddddkppk.k.',
        '..kkvvvvvvkk....',
        '..kVVvvvvVVk....',
        '..kvvvvvvvvk....',
        '..kddddddddk....',
        '..kkkkkkkkkk....',
        '................'
      ]
    },
    {
      id: 'rpg_axe',
      style: 'rpg',
      patrol: true,
      patrolR: 26,
      speed: 20,
      homeX: 1624, homeY: 798,
      palette: {
        k: OUTLINE,
        o: '#c2410c', O: '#ea580c', // cheveux & barbe rousse
        p: '#f6c79c',
        a: '#475569', A: '#94a3b8', s: '#cbd5e1', S: '#e2e8f0', // armure & lame hache
        w: '#78350f', g: '#facc15', b: '#1e293b'
      },
      f0: [
        '.kkk............',
        'kSSak..kkkkk....',
        'kSssakkOOOOok...',
        'kSSak.kOppppOk..',
        '.kwkk.kppkpkpk..',
        '.kwk..kOOpppOk..',
        '.kwk..kOOOOOOk..',
        '.kwkkkAAOOOOAAk.',
        '.kppkAAaOOOOaAAk',
        '.kwkkAAaaOOaaAAk',
        '.kwk.kAaggggaAk.',
        '.kwk..kAAaaAAk..',
        '..k...kAAkkAAk..',
        '......kbbkkbbk..',
        '......kbbkkbbk..',
        '......kkk..kkk..',
        '................',
        '................'
      ],
      f1: [
        '................',
        '.kkk............',
        'kSSak..kkkkk....',
        'kSssakkOOOOok...',
        'kSSak.kOppppOk..',
        '.kwkk.kppkpkpk..',
        '.kwk..kOOpppOk..',
        '.kwk..kOOOOOOk..',
        '.kwkkkAAOOOOAAk.',
        '.kppkAAaOOOOaAAk',
        '.kwkkAAaaOOaaAAk',
        '.kwk.kAaggggaAk.',
        '.kwk..kAAaaAAk..',
        '..k...kAAkkAAk..',
        '.....kbbk..kbbk.',
        '.....kkk....kkk.',
        '................',
        '................'
      ]
    },
    {
      id: 'rpg_goblin',
      style: 'rpg',
      patrol: true,
      patrolR: 36,
      speed: 30,
      homeX: 1638, homeY: 1138,
      palette: {
        k: OUTLINE,
        g: '#65a30d', G: '#84cc16', d: '#3f6212', // peau verte gobelin
        y: '#fef08a', // yeux vifs
        w: '#78350f', W: '#92400e'  // pagne cuir
      },
      f0: [
        '................',
        '................',
        '....kkkkkk......',
        'kkk.kGGGGgk.kkk.',
        'kGGkkGggggkkGGk.',
        '.kggkggkggkggk..',
        '..kkggykgyggkk..',
        '...kggddddggk...',
        '...kggkggkggk...',
        '..kkGGGGGGGGkk..',
        '.kGGkggggggkGGk.',
        '.kggkWWWWWWkggk.',
        '..kk.kwwwwk.kk..',
        '.....kggkggk....',
        '....kggk.kggk...',
        '....kddk.kddk...',
        '....kkk...kkk...',
        '................'
      ],
      f1: [
        '................',
        '................',
        '................',
        '....kkkkkk......',
        'kkk.kGGGGgk.kkk.',
        'kGGkkGggggkkGGk.',
        '.kggkggkggkggk..',
        '..kkggykgyggkk..',
        '...kggddddggk...',
        '..kkGGGGGGGGkk..',
        '.kGGkggggggkGGk.',
        '.kggkWWWWWWkggk.',
        '..kk.kwwwwk.kk..',
        '....kggk.kggk...',
        '.....kddkddk....',
        '.....kkk.kkk....',
        '................',
        '................'
      ]
    },

    // ---------- STYLE 2 : RÉTRO COLORÉ & ROYAL (4 PNJ) ----------
    {
      id: 'royal_king',
      style: 'royal',
      patrol: false,
      homeX: 836, homeY: 278,
      palette: {
        k: OUTLINE,
        g: '#facc15', G: '#fde047', o: '#ea580c', O: '#f97316', // couronne & barbe rousse
        p: '#fde0c4',
        r: '#dc2626', R: '#ef4444', // manteau royal rouge
        b: '#1e3a8a', d: '#0f172a'
      },
      f0: [
        '...k..kk..k.....',
        '...kGkGGkGk.....',
        '...kggggggk.....',
        '...kOOOOOOk.....',
        '..kOpppppOk.....',
        '..kppkpkppk.....',
        '..kOooooooOk....',
        '..kOooooooOk....',
        '.kkRRRggRRRkk...',
        'kRRrrrggRRRrrk..',
        'krrkggggggkrrk..',
        'krrkrrggrrkrrk..',
        'krrkrrggrrkrrk..',
        '.kkrrrrrrrrkk...',
        '...kbbkkbbk.....',
        '...kddkkddk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '................',
        '...k..kk..k.....',
        '...kGkGGkGk.....',
        '...kggggggk.....',
        '...kOOOOOOk.....',
        '..kOpppppOk.....',
        '..kppkpkppk.....',
        '..kOooooooOk....',
        '..kOooooooOk....',
        '.kkRRRggRRRkk...',
        'kRRrrrggRRRrrk..',
        'krrkggggggkrrk..',
        'krrkrrggrrkrrk..',
        'krrkrrggrrkrrk..',
        '.kkrrrrrrrrkk...',
        '...kbbkkbbk.....',
        '...kddkkddk.....',
        '...kkk..kkk.....'
      ]
    },
    {
      id: 'royal_queen',
      style: 'royal',
      patrol: false,
      homeX: 1084, homeY: 278,
      palette: {
        k: OUTLINE,
        g: '#facc15', G: '#fde047', // couronne & sceptre
        h: '#dc2626', H: '#f97316', // cheveux cuivrés
        p: '#fde0c4',
        m: '#db2777', M: '#f472b6', d: '#9d174d', // robe rose/magenta
        s: '#b45309'
      },
      f0: [
        '....k.kk.k......',
        '....kGGGGk..kGk.',
        '...kHggggHk.kGk.',
        '..kHHhhhhHHk.ksk',
        '..kHhppppHhkksk.',
        '..kHppkpkpHkksk.',
        '..kHppkpkpHkksk.',
        '..kHhppppHhk.ksk',
        '..kkMMmmMMkkpksk',
        '.kMMmmmmmmMMkksk',
        '.kppkMggMkppk.k.',
        '..kkmmmmmmkk....',
        '..kMMmmmmMMk....',
        '.kMMmmmmmmMMk...',
        '.kmmddddddmmk...',
        '.kddddddddddk...',
        '.kkkkkkkkkkkk...',
        '................'
      ],
      f1: [
        '....k.kk.k...G..',
        '....kGGGGk..kGk.',
        '...kHggggHk.kGk.',
        '..kHHhhhhHHk.ksk',
        '..kHhppppHhkksk.',
        '..kHppkpkpHkksk.',
        '..kHppkpkpHkksk.',
        '..kHhppppHhk.ksk',
        '..kkMMmmMMkkpksk',
        '.kMMmmmmmmMMkksk',
        '.kppkMggMkppk.k.',
        '..kkmmmmmmkk....',
        '..kMMmmmmMMk....',
        '.kMMmmmmmmMMk...',
        '.kmmddddddmmk...',
        '.kddddddddddk...',
        '.kkkkkkkkkkkk...',
        '................'
      ]
    },
    {
      id: 'royal_guard',
      style: 'royal',
      patrol: true,
      patrolR: 32,
      speed: 24,
      homeX: 1178, homeY: 368,
      palette: {
        k: OUTLINE,
        m: '#ec4899', M: '#f472b6', // panache magenta
        b: '#0284c7', B: '#38bdf8', d: '#0369a1', // armure bleu vif
        g: '#facc15', p: '#fde0c4',
        s: '#e2e8f0', S: '#94a3b8', // épée
        w: '#78350f'
      },
      f0: [
        '....kkkk........',
        '...kMMmmk....k..',
        '...kmmmmk...ksk.',
        '...kBBBBk...kSk.',
        '..kBbbbbBk..ksk.',
        '..kbppkpkbk.kSk.',
        '..kbppkpkbk.ksk.',
        '...kpppppk..kSk.',
        '..kggBBBBggkksk.',
        '.kggbBBBBbggkgk.',
        '.kbbkbbbbkppkgk.',
        '..kkbggggbkkkwk.',
        '...kbbbbbbk..k..',
        '...kddkkddk.....',
        '...kwwkkwwk.....',
        '...kkk..kkk.....',
        '................',
        '................'
      ],
      f1: [
        '................',
        '....kkkk.....k..',
        '...kMMmmk...ksk.',
        '...kmmmmk...kSk.',
        '...kBBBBk...ksk.',
        '..kBbbbbBk..kSk.',
        '..kbppkpkbk.ksk.',
        '..kbppkpkbk.kSk.',
        '...kpppppk..ksk.',
        '..kggBBBBggkkgk.',
        '.kggbBBBBbggkgk.',
        '.kbbkbbbbkppkwk.',
        '..kkbggggbkk.k..',
        '...kbbbbbbk.....',
        '..kwwk..kwwk....',
        '..kkk....kkk....',
        '................',
        '................'
      ]
    },
    {
      id: 'royal_shadow',
      style: 'royal',
      patrol: true,
      patrolR: 28,
      speed: 20,
      homeX: 396, homeY: 274,
      palette: {
        k: OUTLINE,
        v: '#581c87', V: '#7e22ce', d: '#2e1065', // corps ombre violette
        y: '#facc15', Y: '#fef08a' // yeux jaunes lumineux
      },
      f0: [
        '......kk........',
        '.....kVVk.......',
        '..k..kVVk..k....',
        '..kVkVVVVkVk....',
        '...kVVvvVVk.....',
        '...kvvvvvvk.....',
        '...kvYkvYvk.....',
        '...kvYkvYvk.....',
        '...kddddddk.....',
        '..kkVVvvVVkk....',
        '.kVVvvvvvvVVk...',
        '.kvvkddddkvvk...',
        '.kvvkvvvvkvvk...',
        '..kkkvvvvkkk....',
        '....kddkddk.....',
        '....kddkddk.....',
        '....kkk.kkk.....',
        '................'
      ],
      f1: [
        '......kk........',
        '.....kVVk.......',
        '..k..kVVk..k....',
        '..kVkVVVVkVk....',
        '...kVVvvVVk.....',
        '...kvvvvvvk.....',
        '...kvykvyvk.....',
        '...kvYkvYvk.....',
        '...kddddddk.....',
        '..kkVVvvVVkk....',
        '.kVVvvvvvvVVk...',
        '.kvvkddddkvvk...',
        '.kddkvvvvkddk...',
        '..kkkvvvvkkk....',
        '...kddk..kddk...',
        '...kkk....kkk...',
        '................',
        '................'
      ]
    },

    // ---------- STYLE 3 : CRÉATURES & MASCOTTES DÉCALÉES (5 PNJ) ----------
    {
      id: 'cute_bot',
      style: 'cute',
      patrol: false,
      homeX: 356, homeY: 368,
      palette: {
        k: OUTLINE,
        b: '#93c5fd', B: '#bfdbfe', d: '#60a5fa', // tête écran bleu pastel
        y: '#fef08a', Y: '#facc15', // yeux cœurs/étoiles & damier
        c: '#38bdf8', a: '#334155'  // antenne & détails
      },
      f0: [
        '.....k.k........',
        '....kkkkk.......',
        '......k.........',
        '..kkkkkkkkkk....',
        '.kBBBBBBBBBBk...',
        '.kBbbbbbbbbBk...',
        '.kbbYbbYbbbbk...',
        '.kbyyybyyybbk...',
        '.kbbYbbYbbbbk...',
        '.kddddddddddk...',
        '..kkkkkkkkkk....',
        '...kbybybyk.....',
        '...kybybybk.....',
        '...kbybybyk.....',
        '...kkk..kkk.....',
        '...kYYk.kYYk....',
        '...kkk...kkk....',
        '................'
      ],
      f1: [
        '......k.........',
        '....kkkkk.......',
        '......k.........',
        '................',
        '..kkkkkkkkkk....',
        '.kBBBBBBBBBBk...',
        '.kBbbbbbbbbBk...',
        '.kbbYbbYbbbbk...',
        '.kbyyybyyybbk...',
        '.kddddddddddk...',
        '..kkkkkkkkkk....',
        '...kbybybyk.....',
        '...kybybybk.....',
        '...kbybybyk.....',
        '...kkk..kkk.....',
        '...kYYk.kYYk....',
        '...kkk...kkk....',
        '................'
      ]
    },
    {
      id: 'cute_bunny',
      style: 'cute',
      patrol: true,
      patrolR: 32,
      speed: 26,
      homeX: 642, homeY: 696,
      palette: {
        k: OUTLINE,
        p: '#f472b6', P: '#f9a8d4', d: '#db2777', // fourrure rose
        w: '#7c2d12', W: '#9a3412', // petite salopette chocolat
        c: '#fbcfe8'
      },
      f0: [
        '...kk....kk.....',
        '..kPPk..kPPk....',
        '..kPpk..kPpk....',
        '..kPpk..kPpk....',
        '..kPpk..kPpk....',
        '..kPPkkkkPPk....',
        '.kPPPPppppPPk...',
        '.kPppppppppPk...',
        '.kppkkppkkppk...',
        '.kppppkpppppk...',
        '..kppddddppk....',
        '..kkWWWWWWkk....',
        '.kppkwwwwkppk...',
        '..kkwWWWWwkk....',
        '...kwwkkwwk.....',
        '...kppkkppk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '................',
        '...kk....kk.....',
        '..kPPk..kPPk....',
        '..kPpk..kPpk....',
        '..kPpk..kPpk....',
        '..kPPkkkkPPk....',
        '.kPPPPppppPPk...',
        '.kPppppppppPk...',
        '.kppkkppkkppk...',
        '.kppppkpppppk...',
        '..kppddddppk....',
        '..kkWWWWWWkk....',
        '.kppkwwwwkppk...',
        '..kkwWWWWwkk....',
        '..kppk..kppk....',
        '..kkk....kkk....',
        '................',
        '................'
      ]
    },
    {
      id: 'cute_diamond',
      style: 'cute',
      patrol: true,
      patrolR: 30,
      speed: 24,
      homeX: 1478, homeY: 716,
      palette: {
        k: OUTLINE,
        r: '#fb7185', R: '#fda4af', d: '#e11d48', // tête losange corail
        w: '#ffffff', // yeux ronds blancs
        t: '#0d9488', T: '#14b8a6'  // corps turquoise
      },
      f0: [
        '......kk........',
        '.....kRRk.......',
        '....kRRrrk......',
        '...kRRrrrrk.....',
        '..kRrrwkwrRk....',
        '.kRrrwkwwkrrk...',
        '..krrrwkwrRk....',
        '...krrrrddk.....',
        '....krrddk......',
        '.....kddk.......',
        '...kkTTTTkk.....',
        '..kTTttttTTk....',
        '..krrkttkrrk....',
        '...kkttttkk.....',
        '....kttktk......',
        '....kttkttk.....',
        '....kkk.kkk.....',
        '................'
      ],
      f1: [
        '................',
        '......kk........',
        '.....kRRk.......',
        '....kRRrrk......',
        '...kRRrrrrk.....',
        '..kRrrwkwrRk....',
        '.kRrrwkwwkrrk...',
        '..krrrwkwrRk....',
        '...krrrrddk.....',
        '....krrddk......',
        '...kkTTTTkk.....',
        '..kTTttttTTk....',
        '..krrkttkrrk....',
        '...kkttttkk.....',
        '...kttk.kttk....',
        '...kkk...kkk....',
        '................',
        '................'
      ]
    },
    {
      id: 'cute_antenna',
      style: 'cute',
      patrol: false,
      homeX: 1510, homeY: 960,
      palette: {
        k: OUTLINE,
        r: '#f87171', R: '#fca5a5', d: '#dc2626', // tête rouge corail & antennes
        t: '#2dd4bf', T: '#0d9488', // tunique cyan
        o: '#fb923c'  // motifs géométriques orange
      },
      f0: [
        '...kk....kk.....',
        '...kRk..kRk.....',
        '....k....k......',
        '....k....k......',
        '..kkkkkkkkkk....',
        '.kRRRRrrrrRRk...',
        '.kRrrrrrrrrRk...',
        '.krrkrrrrkrrk...',
        '.krrkrrrrkrrk...',
        '..krrrddrrrk....',
        '...kkkkkkkk.....',
        '..kTTtootTTk....',
        '.krrkottokrrk...',
        '..kkTtootTkk....',
        '...kTTkkTTk.....',
        '...kddkkddk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '....kk..kk......',
        '....kRk.kRk.....',
        '....k....k......',
        '....k....k......',
        '..kkkkkkkkkk....',
        '.kRRRRrrrrRRk...',
        '.kRrrrrrrrrRk...',
        '.krrkrrrrkrrk...',
        '.krrkrrrrkrrk...',
        '..krrrddrrrk....',
        '...kkkkkkkk.....',
        '..kTTtootTTk....',
        '.krrkottokrrk...',
        '..kkTtootTkk....',
        '...kTTkkTTk.....',
        '...kddkkddk.....',
        '...kkk..kkk.....',
        '................'
      ]
    },
    {
      id: 'cute_cat',
      style: 'cute',
      patrol: true,
      patrolR: 34,
      speed: 27,
      homeX: 526, homeY: 642,
      palette: {
        k: OUTLINE,
        b: '#0284c7', B: '#38bdf8', d: '#075985', // chaton bleu nuit/sarcelle
        o: '#fb923c', O: '#fdba74', // ventre corail
        c: '#67e8f9'  // médaillon cyan
      },
      f0: [
        '................',
        '..kk......kk....',
        '.kBBk....kBBk...',
        '.kBbbkkkkbbBk...',
        '.kBbbbbbbbbBk...',
        '.kbbkbbbbkbbk...',
        '.kbkkkbbkkkbk...',
        '.kbbkbbbbkbbk...',
        '..kbbkcckbbk....',
        '...kddddddk.....',
        '..kkBBooBBkk....',
        '.kBBboOOobBBk...',
        '.kbbkoOOokbbk...',
        '..kkbboobbkk....',
        '...kddkkddk.....',
        '...kddkkddk.....',
        '...kkk..kkk.....',
        '................'
      ],
      f1: [
        '................',
        '................',
        '..kk......kk....',
        '.kBBk....kBBk...',
        '.kBbbkkkkbbBk...',
        '.kBbbbbbbbbBk...',
        '.kbbkbbbbkbbk...',
        '.kbkkkbbkkkbk...',
        '.kbbkbbbbkbbk...',
        '..kbbkcckbbk....',
        '..kkBBooBBkk....',
        '.kBBboOOobBBk...',
        '.kbbkoOOokbbk...',
        '..kkbboobbkk....',
        '..kddk..kddk....',
        '..kkk....kkk....',
        '................',
        '................'
      ]
    }
  ];

  // ==================== CACHE OFFSCREEN 100 % PIXEL ART (ZÉRO ALLOCATION EN BOUCLE) ====================
  function bakeFrame(rows, palette, flipX) {
    const cv = document.createElement('canvas');
    cv.width = SPRITE_W;
    cv.height = SPRITE_H;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch] || OUTLINE;
        c.fillStyle = col;
        c.fillRect(flipX ? (SPRITE_W - 1 - x) : x, y, 1, 1);
      }
    }
    return cv;
  }

  let spriteCache = null;

  function ensureSpriteCache() {
    if (spriteCache) return spriteCache;
    spriteCache = new Map();
    for (let i = 0; i < CHIBI_SPECS.length; i++) {
      const sp = CHIBI_SPECS[i];
      spriteCache.set(sp.id, {
        f0: bakeFrame(sp.f0, sp.palette, false),
        f1: bakeFrame(sp.f1, sp.palette, false),
        f0Flip: bakeFrame(sp.f0, sp.palette, true),
        f1Flip: bakeFrame(sp.f1, sp.palette, true)
      });
    }
    return spriteCache;
  }

  // ==================== INSTANCIATION & PLACEMENT ANTI-CHEVAUCHEMENT GARANTI ====================
  function createInstances(isSafeSpotFn) {
    ensureSpriteCache();
    const placed = [];

    function findSafeNear(hx, hy) {
      const check = (x, y) => {
        if (typeof isSafeSpotFn === 'function' && !isSafeSpotFn(x, y)) return false;
        for (let i = 0; i < placed.length; i++) {
          if (Math.hypot(placed[i].x - x, placed[i].y - y) < 30) return false;
        }
        return true;
      };
      if (check(hx, hy)) return { x: hx, y: hy };
      for (let r = 8; r <= 140; r += 8) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const nx = Math.round(hx + Math.cos(ang) * r);
          const ny = Math.round(hy + Math.sin(ang) * r);
          if (check(nx, ny)) return { x: nx, y: ny };
        }
      }
      return { x: hx, y: hy };
    }

    for (let i = 0; i < CHIBI_SPECS.length; i++) {
      const sp = CHIBI_SPECS[i];
      const pos = findSafeNear(sp.homeX, sp.homeY);
      const phase = ((i * 1.37) % 6.28);
      placed.push({
        id: sp.id,
        style: sp.style,
        patrol: Boolean(sp.patrol),
        patrolR: sp.patrolR || 28,
        speed: sp.speed || 22,
        homeX: pos.x,
        homeY: pos.y,
        x: pos.x,
        y: pos.y,
        targetX: pos.x,
        targetY: pos.y,
        facingLeft: (i % 2 === 1),
        walking: false,
        pauseTimer: 1.4 + (i % 4) * 0.7,
        animPhase: phase,
        animSpeed: sp.patrol ? 3.2 : 2.3
      });
    }
    return placed;
  }

  // ==================== MICRO-ANIMATION & PATROUILLE LENTE SÉCURISÉE ====================
  function stepChibiNpcs(npcs, dt, isSafeSpotFn) {
    if (!npcs || !npcs.length) return;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.patrol) {
        // PNJ statique : respiration douce 2 frames + regard naturel occasionnel
        n.pauseTimer -= dt;
        if (n.pauseTimer <= 0) {
          n.pauseTimer = 3.2 + Math.random() * 4.2;
          if (Math.random() < 0.45) n.facingLeft = !n.facingLeft;
        }
        continue;
      }

      if (!n.walking) {
        n.pauseTimer -= dt;
        if (n.pauseTimer <= 0) {
          // Choisit un point proche dans son petit rayon sans jamais entrer sur un chemin/arbre/bâtiment
          let chosen = false;
          for (let tries = 0; tries < 8; tries++) {
            const ang = Math.random() * Math.PI * 2;
            const dist = 10 + Math.random() * n.patrolR;
            const tx = Math.round(n.homeX + Math.cos(ang) * dist);
            const ty = Math.round(n.homeY + Math.sin(ang) * dist);
            if (!isSafeSpotFn || isSafeSpotFn(tx, ty)) {
              n.targetX = tx;
              n.targetY = ty;
              n.walking = true;
              chosen = true;
              break;
            }
          }
          if (!chosen) n.pauseTimer = 2.0;
        }
      } else {
        const dx = n.targetX - n.x;
        const dy = n.targetY - n.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 1.5) {
          n.x = n.targetX;
          n.y = n.targetY;
          n.walking = false;
          n.pauseTimer = 2.1 + Math.random() * 2.8;
        } else {
          const step = Math.min(dist, n.speed * dt);
          const nx = n.x + (dx / dist) * step;
          const ny = n.y + (dy / dist) * step;
          if (dx < -0.2) n.facingLeft = true;
          else if (dx > 0.2) n.facingLeft = false;

          if (!isSafeSpotFn || isSafeSpotFn(nx, ny)) {
            n.x = nx;
            n.y = ny;
          } else {
            n.walking = false;
            n.pauseTimer = 1.6 + Math.random() * 2.0;
          }
        }
      }
    }
  }

  // ==================== RENDU ULTRA-RAPIDE (1 SEUL drawImage PAR PNJ) ====================
  function drawChibiNpc(ctx, npc, animTime) {
    const cache = ensureSpriteCache();
    const entry = cache.get(npc.id);
    if (!entry) return;

    const rate = npc.walking ? 5.6 : npc.animSpeed;
    const frameIdx = Math.floor(animTime * rate + npc.animPhase) & 1;
    const img = npc.facingLeft
      ? (frameIdx === 1 ? entry.f1Flip : entry.f0Flip)
      : (frameIdx === 1 ? entry.f1 : entry.f0);

    const rx = Math.round(npc.x);
    const ry = Math.round(npc.y);

    // Ombre elliptique pixel art douce au sol
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(rx - 5, ry - 1, 10, 3);
    ctx.fillRect(rx - 4, ry - 2, 8, 4);

    // Sprite 16x18 pré-rendu (pieds alignés exactement sur ry)
    const hop = npc.walking && frameIdx === 1 ? -1 : 0;
    ctx.drawImage(img, rx - 8, ry - 17 + hop);
  }

  window.ArcadaChibiNpcs = {
    SPECS: CHIBI_SPECS,
    SPRITE_W,
    SPRITE_H,
    createInstances,
    stepChibiNpcs,
    drawChibiNpc
  };
})();
