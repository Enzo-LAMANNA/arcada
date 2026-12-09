// Arcada — Bibliothèque d'icônes 100 % Pixel Art (SVG crispEdges) inspirée des planches RPG & Chat
(function () {
  if (window.ArcadaIcons) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Sprites 12x12 (Planche 1 : icônes RPG/Arcade colorées à contour foncé) et 16x16 (Planche 2 : Chat & Messages crisp)
  const SPRITES = {
    // ---- 8 RANGS PIXEL ART (Planche 1) ----
    'tier-unranked': {
      vb: '0 0 12 12',
      rects: [
        [2, 5, 8, 2, '#64748b']
      ]
    },
    'tier-bronze': {
      vb: '0 0 12 12',
      rects: [
        // Bouclier Bronze (contour sombre + reflets cuivre)
        [2, 1, 8, 1, '#1e1008'], [1, 2, 1, 5, '#1e1008'], [10, 2, 1, 5, '#1e1008'],
        [2, 7, 1, 2, '#1e1008'], [9, 7, 1, 2, '#1e1008'], [3, 9, 2, 1, '#1e1008'],
        [7, 9, 2, 1, '#1e1008'], [5, 10, 2, 1, '#1e1008'],
        [2, 2, 8, 5, '#b45309'], [3, 7, 6, 2, '#92400e'], [5, 9, 2, 1, '#78350f'],
        [3, 3, 2, 3, '#f59e0b'], [5, 3, 2, 1, '#fde68a'], [7, 4, 2, 3, '#78350f']
      ]
    },
    'tier-argent': {
      vb: '0 0 12 12',
      rects: [
        // Épée Argent (Planche 1, ligne 1 col 5)
        [1, 1, 3, 1, '#111827'], [1, 2, 1, 2, '#111827'], [4, 2, 1, 1, '#111827'],
        [2, 2, 2, 2, '#f8fafc'], [3, 3, 2, 2, '#e2e8f0'], [4, 4, 2, 2, '#cbd5e1'],
        [5, 5, 2, 2, '#94a3b8'], [6, 6, 2, 2, '#e2e8f0'],
        [2, 4, 1, 1, '#475569'], [3, 5, 1, 1, '#475569'], [4, 6, 1, 1, '#475569'],
        [7, 5, 2, 1, '#f59e0b'], [5, 7, 1, 2, '#f59e0b'], [7, 7, 2, 2, '#92400e'],
        [9, 9, 2, 2, '#78350f'], [8, 8, 1, 1, '#fbbf24']
      ]
    },
    'tier-or': {
      vb: '0 0 12 12',
      rects: [
        // Étoile d'Or brillante (Planche 1, ligne 1 col 3)
        [5, 0, 2, 1, '#2a1604'], [5, 11, 2, 1, '#2a1604'], [0, 5, 1, 2, '#2a1604'], [11, 5, 1, 2, '#2a1604'],
        [5, 1, 2, 10, '#f59e0b'], [1, 5, 10, 2, '#f59e0b'],
        [4, 3, 4, 6, '#facc15'], [3, 4, 6, 4, '#facc15'],
        [5, 2, 2, 8, '#fde047'], [2, 5, 8, 2, '#fde047'],
        [5, 5, 2, 2, '#ffffff']
      ]
    },
    'tier-diamant': {
      vb: '0 0 12 12',
      rects: [
        // Orbe/Cristal Cyan (Planche 1, ligne 1 col 1)
        [3, 1, 6, 1, '#082f49'], [2, 2, 1, 1, '#082f49'], [9, 2, 1, 1, '#082f49'],
        [1, 3, 1, 6, '#082f49'], [10, 3, 1, 6, '#082f49'], [2, 9, 1, 1, '#082f49'],
        [9, 9, 1, 1, '#082f49'], [3, 10, 6, 1, '#082f49'],
        [3, 2, 6, 8, '#0ea5e9'], [2, 3, 8, 6, '#38bdf8'],
        [3, 3, 3, 3, '#bae6fd'], [4, 3, 2, 2, '#ffffff'],
        [6, 6, 3, 3, '#0284c7']
      ]
    },
    'tier-emeraude': {
      vb: '0 0 12 12',
      rects: [
        // Trèfle/Gemme Émeraude (Planche 1, ligne 6 col 2)
        [2, 1, 3, 1, '#052e16'], [7, 1, 3, 1, '#052e16'],
        [1, 2, 1, 3, '#052e16'], [10, 2, 1, 3, '#052e16'],
        [1, 7, 1, 3, '#052e16'], [10, 7, 1, 3, '#052e16'],
        [2, 10, 3, 1, '#052e16'], [7, 10, 3, 1, '#052e16'],
        [2, 2, 3, 3, '#22c55e'], [7, 2, 3, 3, '#10b981'],
        [2, 7, 3, 3, '#10b981'], [7, 7, 3, 3, '#059669'],
        [4, 4, 4, 4, '#34d399'], [5, 5, 2, 2, '#bbf7d0'],
        [3, 3, 1, 1, '#d9f99d'], [8, 3, 1, 1, '#a7f3d0']
      ]
    },
    'tier-champion': {
      vb: '0 0 12 12',
      rects: [
        // Étoile/Gemme Violette (Planche 1, ligne 2 col 5)
        [5, 0, 2, 1, '#2e1065'], [5, 11, 2, 1, '#2e1065'], [0, 5, 1, 2, '#2e1065'], [11, 5, 1, 2, '#2e1065'],
        [5, 1, 2, 10, '#9333ea'], [1, 5, 10, 2, '#9333ea'],
        [4, 3, 4, 6, '#c084fc'], [3, 4, 6, 4, '#c084fc'],
        [5, 3, 2, 6, '#e879f9'], [3, 5, 6, 2, '#e879f9'],
        [5, 5, 2, 2, '#fdf4ff']
      ]
    },
    'tier-apex': {
      vb: '0 0 12 12',
      rects: [
        // Cible / Noyau Rouge Ardent Apex (Planche 1, ligne 4 col 6-7)
        [4, 0, 4, 1, '#3b0404'], [4, 11, 4, 1, '#3b0404'], [0, 4, 1, 4, '#3b0404'], [11, 4, 1, 4, '#3b0404'],
        [2, 2, 8, 8, '#991b1b'], [4, 1, 4, 10, '#dc2626'], [1, 4, 10, 4, '#dc2626'],
        [3, 3, 6, 6, '#ff2e2e'], [4, 4, 4, 4, '#ff6b6b'],
        [5, 2, 2, 8, '#fca5a5'], [2, 5, 8, 2, '#fca5a5'],
        [5, 5, 2, 2, '#ffffff']
      ]
    },
    'tier-arcadien': {
      vb: '0 0 12 12',
      rects: [
        // Couronne / Étoile Arc-en-Ciel Ultime
        [5, 0, 2, 2, '#ff2e2e'],
        [2, 2, 2, 2, '#facc15'], [8, 2, 2, 2, '#38bdf8'],
        [1, 4, 2, 4, '#fb923c'], [9, 4, 2, 4, '#a855f7'],
        [3, 3, 6, 6, '#1e1b4b'],
        [3, 3, 3, 3, '#ff1b7c'], [6, 3, 3, 3, '#facc15'],
        [3, 6, 3, 3, '#22c55e'], [6, 6, 3, 3, '#38bdf8'],
        [4, 4, 4, 4, '#fef08a'], [5, 5, 2, 2, '#ffffff'],
        [2, 9, 8, 2, '#c084fc'], [3, 9, 6, 1, '#fde047']
      ]
    },

    // ---- FAVORIS : CŒUR PIXEL ART (Planche 1, ligne 1 col 2) ----
    'heart-on': {
      vb: '0 0 12 12',
      rects: [
        [2, 1, 3, 1, '#2b0612'], [7, 1, 3, 1, '#2b0612'],
        [1, 2, 1, 4, '#2b0612'], [10, 2, 1, 4, '#2b0612'],
        [5, 2, 2, 1, '#2b0612'],
        [2, 6, 1, 2, '#2b0612'], [9, 6, 1, 2, '#2b0612'],
        [3, 8, 1, 1, '#2b0612'], [8, 8, 1, 1, '#2b0612'],
        [4, 9, 1, 1, '#2b0612'], [7, 9, 1, 1, '#2b0612'],
        [5, 10, 2, 1, '#2b0612'],
        [2, 2, 3, 4, '#ff1b7c'], [7, 2, 3, 4, '#f43f5e'],
        [5, 3, 2, 6, '#e11d48'], [3, 6, 6, 2, '#e11d48'],
        [4, 8, 4, 1, '#be123c'], [5, 9, 2, 1, '#9f1239'],
        [2, 2, 2, 2, '#fda4af'], [3, 3, 1, 1, '#ffffff']
      ]
    },
    'heart-off': {
      vb: '0 0 12 12',
      rects: [
        [2, 1, 3, 1, '#94a3c4'], [7, 1, 3, 1, '#94a3c4'],
        [1, 2, 1, 4, '#94a3c4'], [10, 2, 1, 4, '#94a3c4'],
        [5, 2, 2, 1, '#94a3c4'],
        [2, 6, 1, 2, '#94a3c4'], [9, 6, 1, 2, '#94a3c4'],
        [3, 8, 1, 1, '#94a3c4'], [8, 8, 1, 1, '#94a3c4'],
        [4, 9, 1, 1, '#94a3c4'], [7, 9, 1, 1, '#94a3c4'],
        [5, 10, 2, 1, '#94a3c4']
      ]
    },

    // ---- CHAT & MESSAGES (Planche 2 : icônes blanches/currentColor 16x16 crisp) ----
    'chat-bubble': {
      vb: '0 0 16 16',
      rects: [
        [2, 2, 12, 1], [1, 3, 1, 8], [14, 3, 1, 8],
        [2, 11, 3, 1], [4, 12, 1, 2], [5, 13, 1, 1], [6, 12, 1, 1], [7, 11, 7, 1],
        [4, 5, 8, 1], [4, 8, 5, 1]
      ]
    },
    'chat-globe': {
      vb: '0 0 16 16',
      rects: [
        // Double bulle (Planche 2, ligne 3 col 4)
        [2, 2, 9, 1], [1, 3, 1, 6], [11, 3, 1, 3], [2, 9, 3, 1], [3, 10, 1, 2],
        [6, 6, 8, 1], [5, 7, 1, 5], [14, 7, 1, 5], [6, 12, 5, 1], [11, 13, 1, 2], [12, 12, 2, 1]
      ]
    },
    'chat-envelope': {
      vb: '0 0 16 16',
      rects: [
        // Enveloppe (Planche 2, ligne 1 col 1)
        [1, 3, 14, 1], [1, 12, 14, 1], [1, 4, 1, 8], [14, 4, 1, 8],
        [2, 5, 2, 1], [4, 6, 2, 1], [6, 7, 1, 1], [7, 8, 2, 1],
        [9, 7, 1, 1], [10, 6, 2, 1], [12, 5, 2, 1]
      ]
    },
    'chat-send': {
      vb: '0 0 16 16',
      rects: [
        // Avion en papier (Planche 2, ligne 2 col 1)
        [2, 2, 2, 1], [2, 3, 1, 10], [4, 3, 2, 1], [6, 4, 2, 1], [8, 5, 2, 1], [10, 6, 2, 1], [12, 7, 2, 2],
        [10, 9, 2, 1], [8, 10, 2, 1], [6, 11, 2, 1], [4, 12, 2, 1], [2, 13, 2, 1],
        [3, 7, 6, 2]
      ]
    },
    'chat-at': {
      vb: '0 0 16 16',
      rects: [
        // @ pixel art (Planche 2, ligne 5 col 3)
        [4, 2, 8, 1], [2, 3, 2, 1], [12, 3, 2, 1], [1, 4, 1, 8], [14, 4, 1, 6],
        [2, 12, 2, 1], [4, 13, 8, 1],
        [6, 5, 4, 1], [5, 6, 1, 4], [10, 6, 1, 4], [6, 10, 7, 1], [12, 9, 2, 1]
      ]
    },
    'chat-info': {
      vb: '0 0 16 16',
      rects: [
        // Info (i) pixel art (Planche 2, ligne 5 col 4)
        [4, 1, 8, 1], [2, 2, 2, 1], [12, 2, 2, 1], [1, 3, 1, 10], [14, 3, 1, 10],
        [2, 13, 2, 1], [12, 13, 2, 1], [4, 14, 8, 1],
        [7, 4, 2, 2], [7, 7, 2, 5]
      ]
    },
    'chat-bell': {
      vb: '0 0 16 16',
      rects: [
        // Mégaphone / Alerte (Planche 2, ligne 2 col 2)
        [10, 2, 2, 12], [8, 4, 2, 8], [6, 5, 2, 6], [2, 6, 4, 4],
        [4, 10, 2, 3], [13, 5, 1, 6]
      ]
    },
    'chat-check': {
      vb: '0 0 16 12',
      rects: [
        // Coche simple ✓ (Envoyé)
        [2, 6, 2, 2], [4, 8, 2, 2], [6, 6, 2, 2], [8, 4, 2, 2], [10, 2, 2, 2]
      ]
    },
    'chat-checks': {
      vb: '0 0 20 12',
      rects: [
        // Double coche ✓✓ (Vu — façon WhatsApp)
        [1, 6, 2, 2], [3, 8, 2, 2], [5, 6, 2, 2], [7, 4, 2, 2], [9, 2, 2, 2],
        [8, 8, 2, 2], [10, 6, 2, 2], [12, 4, 2, 2], [14, 2, 2, 2], [16, 1, 2, 2]
      ]
    },
    'chat-search': {
      vb: '0 0 16 16',
      rects: [
        [4, 2, 5, 1], [3, 3, 1, 1], [9, 3, 1, 1], [2, 4, 1, 5], [10, 4, 1, 5],
        [3, 9, 1, 1], [9, 9, 1, 1], [4, 10, 5, 1],
        [10, 10, 2, 2], [12, 12, 2, 2]
      ]
    },
    'chat-trash': {
      vb: '0 0 16 16',
      rects: [
        [5, 2, 6, 1], [2, 4, 12, 1], [3, 5, 1, 9], [12, 5, 1, 9], [4, 14, 8, 1],
        [6, 6, 1, 6], [9, 6, 1, 6]
      ]
    },
    'trophy': {
      vb: '0 0 12 12',
      rects: [
        [2, 1, 8, 1, '#2a1604'], [1, 2, 1, 3, '#2a1604'], [10, 2, 1, 3, '#2a1604'],
        [3, 2, 6, 4, '#facc15'], [2, 2, 1, 2, '#f59e0b'], [9, 2, 1, 2, '#f59e0b'],
        [4, 6, 4, 1, '#f59e0b'], [5, 7, 2, 2, '#d97706'],
        [3, 9, 6, 2, '#b45309'], [4, 3, 2, 2, '#fef08a']
      ]
    }
  };

  function createSvg(name, size = 16, extraClass = '') {
    const spec = SPRITES[name];
    if (!spec) return null;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', spec.vb);
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('arc-px-icon');
    if (name === 'tier-arcadien') svg.classList.add('arc-px-rainbow');
    if (extraClass) {
      String(extraClass).split(/\s+/).filter(Boolean).forEach((c) => svg.classList.add(c));
    }
    for (const r of spec.rects) {
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(r[0]));
      rect.setAttribute('y', String(r[1]));
      rect.setAttribute('width', String(r[2]));
      rect.setAttribute('height', String(r[3]));
      rect.setAttribute('fill', r[4] || 'currentColor');
      svg.appendChild(rect);
    }
    return svg;
  }

  window.ArcadaIcons = Object.freeze({
    create: createSvg,
    has: (name) => Boolean(SPRITES[name])
  });
})();
