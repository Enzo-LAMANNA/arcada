// Arcada — Arrière-plan spatial animé fluide (nébuleuse lavande / bleu cobalt grainée, étoiles & étoiles filantes)
// Actif sur absolument toutes les pages du site et tous les jeux (60 FPS constants, pause auto hors focus / plein écran).
(function () {
  'use strict';

  if (window.__arcadaSpaceBgInit) return;
  // Évite un double fond inutile à l'intérieur des iframes du Mode Duo (le parent affiche déjà le fond spatial)
  if (/[?&]duo=/.test(window.location.search || '')) return;
  window.__arcadaSpaceBgInit = true;

  const REDUCED_MOTION = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  // ==================== STYLE INJECTÉ PROPREMENT ====================
  function injectStyles() {
    if (document.getElementById('arcadaSpaceBgStyle')) return;
    const style = document.createElement('style');
    style.id = 'arcadaSpaceBgStyle';
    style.textContent = `
      #arcadaSpaceBg {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        z-index: 0;
        pointer-events: none;
        display: block;
      }
      body.arc-has-space-bg:not([class*="arc-profile-theme-"]) {
        background-color: #060711 !important;
        background-image: none !important;
      }
      body.arc-has-space-bg .navbar,
      body.arc-has-space-bg .topbar {
        background-color: rgba(6, 8, 22, 0.86);
      }
      body.arc-has-space-bg > header,
      body.arc-has-space-bg > main,
      body.arc-has-space-bg > footer,
      body.arc-has-space-bg > .topbar,
      body.arc-has-space-bg > .navbar,
      body.arc-has-space-bg > .game-page,
      body.arc-has-space-bg > .game-shell,
      body.arc-has-space-bg > .duo-topbar,
      body.arc-has-space-bg > .duo-bar,
      body.arc-has-space-bg > .split-grid,
      body.arc-has-space-bg > .redir-box {
        position: relative;
        z-index: 2;
      }
      body.arc-has-space-bg > .navbar,
      body.arc-has-space-bg > .topbar {
        z-index: 30;
      }
      body.arc-has-space-bg.arc-fullscreen #arcadaSpaceBg,
      body.arc-has-space-bg.is-fullscreen #arcadaSpaceBg {
        display: none;
      }
      body[class*="arc-profile-theme-"] #arcadaSpaceBg {
        opacity: 0.72;
        mix-blend-mode: screen;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ==================== TEXTURE GRAIN COSMIQUE (PRÉ-RENDUE UNE SEULE FOIS) ====================
  function buildGrainPattern(ctx) {
    const size = 180;
    const gcv = document.createElement('canvas');
    gcv.width = size;
    gcv.height = size;
    const gctx = gcv.getContext('2d');
    const img = gctx.createImageData(size, size);
    const d = img.data;
    // PRNG déterministe rapide (xorshift32) pour un grain cosmique fin façon image de référence
    let seed = 0x51a7c39d;
    for (let i = 0; i < d.length; i += 4) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const v = (seed >>> 0) & 255;
      if (v > 142) {
        // Grains lavande / bleu clair subtils
        d[i]     = 198 + ((v * 3) & 47);
        d[i + 1] = 186 + ((v * 5) & 55);
        d[i + 2] = 255;
        d[i + 3] = Math.min(28, ((v - 142) * 0.24) | 0);
      } else if (v < 46) {
        // Micro-points sombres profonds pour donner de la matière à la nébuleuse
        d[i]     = 4;
        d[i + 1] = 5;
        d[i + 2] = 14;
        d[i + 3] = Math.min(34, ((46 - v) * 0.75) | 0);
      } else {
        d[i + 3] = 0;
      }
    }
    gctx.putImageData(img, 0, 0);
    return ctx.createPattern(gcv, 'repeat');
  }

  // ==================== MOTEUR D'ANIMATION SPATIALE 60 FPS ====================
  function mount() {
    if (!document.body || document.getElementById('arcadaSpaceBg')) return;
    injectStyles();
    document.body.classList.add('arc-has-space-bg');

    const canvas = document.createElement('canvas');
    canvas.id = 'arcadaSpaceBg';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(canvas, document.body.firstChild);

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    // Mini-canvas hors-écran 288x162 pour les nébuleuses organiques fluides (< 0.1 ms / frame)
    const nebCanvas = document.createElement('canvas');
    nebCanvas.width = 288;
    nebCanvas.height = 162;
    const nebCtx = nebCanvas.getContext('2d', { alpha: false });

    const grainPattern = buildGrainPattern(ctx);

    let viewW = 1280;
    let viewH = 720;
    let dpr = 1;
    let stars = [];
    const meteors = [];
    let nextMeteorTimer = 0.85; // 1ère étoile filante rapide dès l'ouverture
    let animTime = Math.random() * 60;
    let lastTs = 0;
    let rafId = 0;

    const STAR_COLORS = [
      '#ffffff',
      '#f5f3ff',
      '#e9d5ff', // lavande pâle
      '#c4b5fd', // violet doux
      '#bfdbfe', // bleu stellaire
      '#a5f3fc'  // éclat cyan
    ];

    function buildStars() {
      const area = viewW * viewH;
      const count = Math.max(75, Math.min(165, Math.round(area / 9200)));
      stars = new Array(count);
      for (let i = 0; i < count; i++) {
        const tierRoll = Math.random();
        const kind = tierRoll > 0.91 ? 2 : (tierRoll > 0.62 ? 1 : 0); // 0=micro, 1=mid, 2=sparkle
        stars[i] = {
          x: Math.random() * viewW,
          y: Math.random() * viewH,
          size: kind === 2 ? 2 : (kind === 1 ? 1.6 : 1),
          kind,
          color: STAR_COLORS[(Math.random() * STAR_COLORS.length) | 0],
          baseAlpha: kind === 2 ? (0.55 + Math.random() * 0.35) : (0.28 + Math.random() * 0.52),
          twinkleSpd: 0.7 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          driftX: (kind === 0 ? 1.4 : (kind === 1 ? 2.6 : 3.8)) * (Math.random() < 0.75 ? -1 : 1),
          driftY: 0.4 + Math.random() * 1.2
        };
      }
    }

    function spawnMeteor() {
      if (meteors.length >= 3) return;
      const goRight = Math.random() < 0.68;
      const startX = goRight
        ? (-40 + Math.random() * (viewW * 0.78))
        : (viewW * 0.22 + Math.random() * (viewW * 0.82));
      const startY = -20 + Math.random() * (viewH * 0.46);
      const angle = goRight
        ? (0.42 + Math.random() * 0.34)             // ~24° à 44° vers bas-droite
        : (Math.PI - (0.42 + Math.random() * 0.34)); // ~136° à 156° vers bas-gauche
      const speed = 560 + Math.random() * 340;
      const paletteRoll = Math.random();
      const tailRgb = paletteRoll < 0.48
        ? '216, 180, 254' // lavande lumineux
        : (paletteRoll < 0.82 ? '147, 197, 253' : '165, 243, 252'); // bleu étoile / cyan clair

      meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        len: 105 + Math.random() * 115,
        width: 1.5 + Math.random() * 1.1,
        life: 0,
        maxLife: 0.72 + Math.random() * 0.55,
        tailRgb
      });
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      viewW = Math.max(320, window.innerWidth || 1280);
      viewH = Math.max(240, window.innerHeight || 720);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
    }

    // Nébuleuse inspirée de l'image de référence : noir cosmique profond + nuage lavande/lilas + flux bleu cobalt électrique
    function renderNebula(t) {
      const nw = nebCanvas.width;
      const nh = nebCanvas.height;

      // 1. Base espace profond obsidienne / indigo très sombre
      const base = nebCtx.createLinearGradient(0, 0, nw * 0.75, nh);
      base.addColorStop(0, '#090a19');
      base.addColorStop(0.5, '#070815');
      base.addColorStop(1, '#05060f');
      nebCtx.fillStyle = base;
      nebCtx.fillRect(0, 0, nw, nh);

      // Mouvements lents et organiques des nappes nébuleuses
      const drift1X = Math.sin(t * 0.11) * 26;
      const drift1Y = Math.cos(t * 0.09) * 18;
      const drift2X = Math.cos(t * 0.085) * 32;
      const drift2Y = Math.sin(t * 0.105) * 20;
      const drift3X = Math.sin(t * 0.07 + 1.8) * 28;
      const drift3Y = Math.cos(t * 0.08 + 0.9) * 18;

      nebCtx.globalCompositeOperation = 'screen';

      // 2. Grande vague bleu cobalt / indigo électrique diagonale (cœur chromatique de l'image)
      const bX = nw * 0.42 + drift2X;
      const bY = nh * 0.40 + drift2Y;
      const gBlue = nebCtx.createRadialGradient(bX, bY, 6, bX, bY, nw * 0.62);
      gBlue.addColorStop(0, 'rgba(79, 70, 229, 0.56)');
      gBlue.addColorStop(0.32, 'rgba(59, 82, 232, 0.36)');
      gBlue.addColorStop(0.65, 'rgba(37, 45, 138, 0.14)');
      gBlue.addColorStop(1, 'rgba(7, 8, 21, 0)');
      nebCtx.fillStyle = gBlue;
      nebCtx.fillRect(0, 0, nw, nh);

      // 3. Bloom lumineux lavande / lilas pastel en haut à gauche (comme la référence)
      const lX = nw * 0.16 + drift1X;
      const lY = nh * 0.18 + drift1Y;
      const gLav = nebCtx.createRadialGradient(lX, lY, 4, lX, lY, nw * 0.46);
      gLav.addColorStop(0, 'rgba(226, 196, 255, 0.44)');
      gLav.addColorStop(0.28, 'rgba(186, 152, 252, 0.28)');
      gLav.addColorStop(0.56, 'rgba(99, 102, 241, 0.15)');
      gLav.addColorStop(1, 'rgba(7, 8, 21, 0)');
      nebCtx.fillStyle = gLav;
      nebCtx.fillRect(0, 0, nw, nh);

      // 4. Nappe secondaire bleu électrique / violet en bas-droite (équilibre sur grands écrans)
      const rX = nw * 0.84 + drift3X;
      const rY = nh * 0.66 + drift3Y;
      const gRight = nebCtx.createRadialGradient(rX, rY, 6, rX, rY, nw * 0.48);
      gRight.addColorStop(0, 'rgba(86, 98, 246, 0.40)');
      gRight.addColorStop(0.35, 'rgba(67, 56, 202, 0.22)');
      gRight.addColorStop(0.7, 'rgba(30, 27, 88, 0.08)');
      gRight.addColorStop(1, 'rgba(7, 8, 21, 0)');
      nebCtx.fillStyle = gRight;
      nebCtx.fillRect(0, 0, nw, nh);

      // 5. Poche d'ombre cosmique profonde en haut-droite et bas-gauche (contraste fort fidèle à l'image)
      nebCtx.globalCompositeOperation = 'source-over';
      const voidTopR = nebCtx.createRadialGradient(nw * 0.86, nh * 0.14, 8, nw * 0.86, nh * 0.14, nw * 0.34);
      voidTopR.addColorStop(0, 'rgba(5, 6, 15, 0.78)');
      voidTopR.addColorStop(0.65, 'rgba(5, 6, 15, 0.32)');
      voidTopR.addColorStop(1, 'rgba(5, 6, 15, 0)');
      nebCtx.fillStyle = voidTopR;
      nebCtx.fillRect(0, 0, nw, nh);

      const voidBotL = nebCtx.createRadialGradient(nw * 0.16, nh * 0.88, 10, nw * 0.16, nh * 0.88, nw * 0.46);
      voidBotL.addColorStop(0, 'rgba(4, 5, 13, 0.72)');
      voidBotL.addColorStop(0.6, 'rgba(5, 6, 15, 0.28)');
      voidBotL.addColorStop(1, 'rgba(5, 6, 15, 0)');
      nebCtx.fillStyle = voidBotL;
      nebCtx.fillRect(0, 0, nw, nh);
    }

    function drawFrame(dt) {
      if (!REDUCED_MOTION) {
        animTime += dt;
      }

      // 1. Nébuleuse fluide upscalée sans banding
      renderNebula(animTime);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(nebCanvas, 0, 0, viewW, viewH);

      // 2. Voile grain cosmique fin façon image de référence
      if (grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // 3. Champ d'étoiles scintillantes multi-profondeur
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!REDUCED_MOTION) {
          s.x += s.driftX * dt;
          s.y += s.driftY * dt;
          if (s.x < -4) s.x = viewW + 4;
          else if (s.x > viewW + 4) s.x = -4;
          if (s.y > viewH + 4) {
            s.y = -4;
            s.x = Math.random() * viewW;
          }
        }
        const tw = 0.5 + 0.5 * Math.sin(animTime * s.twinkleSpd + s.phase);
        const alpha = s.baseAlpha * (0.35 + 0.65 * tw);
        const rx = Math.round(s.x);
        const ry = Math.round(s.y);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        if (s.kind === 2) {
          // Étoile scintillante en croix pixel art fine
          const arm = tw > 0.62 ? 3 : 2;
          ctx.fillRect(rx, ry, 2, 2);
          ctx.globalAlpha = alpha * 0.55;
          ctx.fillRect(rx - arm, ry, arm * 2 + 2, 1);
          ctx.fillRect(rx, ry - arm, 1, arm * 2 + 2);
        } else {
          ctx.fillRect(rx, ry, s.size, s.size);
        }
      }
      ctx.globalAlpha = 1;

      // 4. Étoiles filantes fluides avec traînée lumineuse dégradée
      if (!REDUCED_MOTION) {
        nextMeteorTimer -= dt;
        if (nextMeteorTimer <= 0) {
          spawnMeteor();
          // Rare pluie double (12 % de chance)
          if (Math.random() < 0.12) {
            setTimeout(() => { if (!document.hidden) spawnMeteor(); }, 280);
          }
          nextMeteorTimer = 2.4 + Math.random() * 3.4;
        }
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.life += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        const prog = m.life / m.maxLife;
        if (prog >= 1 || m.x < -260 || m.x > viewW + 260 || m.y > viewH + 260) {
          meteors.splice(i, 1);
          continue;
        }

        // Fondu d'entrée/sortie ultra-fluide
        const fadeIn = Math.min(1, prog / 0.14);
        const fadeOut = Math.max(0, 1 - Math.max(0, (prog - 0.55) / 0.45));
        const alpha = fadeIn * fadeOut;

        const spd = Math.hypot(m.vx, m.vy) || 1;
        const ux = m.vx / spd;
        const uy = m.vy / spd;
        const tailLen = m.len * (0.45 + 0.55 * fadeIn);
        const tx = m.x - ux * tailLen;
        const ty = m.y - uy * tailLen;

        // Halo doux de la traînée
        const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
        grad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`);
        grad.addColorStop(0.22, `rgba(${m.tailRgb}, ${(0.72 * alpha).toFixed(3)})`);
        grad.addColorStop(0.65, `rgba(${m.tailRgb}, ${(0.20 * alpha).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${m.tailRgb}, 0)`);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = grad;
        ctx.lineWidth = m.width;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        // Tête stellaire brillante + micro-halo
        ctx.fillStyle = `rgba(${m.tailRgb}, ${(0.35 * alpha).toFixed(3)})`;
        ctx.fillRect(Math.round(m.x) - 3, Math.round(m.y) - 3, 6, 6);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.98 * alpha).toFixed(3)})`;
        ctx.fillRect(Math.round(m.x) - 1, Math.round(m.y) - 1, 3, 3);
        ctx.restore();
      }
    }

    function isPausedContext() {
      if (document.hidden) return true;
      if (document.fullscreenElement || document.webkitFullscreenElement) return true;
      if (document.body.classList.contains('arc-fullscreen') || document.body.classList.contains('is-fullscreen')) return true;
      return false;
    }

    function loop(ts) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!isPausedContext()) {
        drawFrame(dt);
      }
      if (!REDUCED_MOTION) {
        rafId = window.requestAnimationFrame(loop);
      }
    }

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resize();
        if (REDUCED_MOTION) drawFrame(0);
      }, 100);
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) lastTs = performance.now();
    });

    resize();
    drawFrame(0.016);
    if (!REDUCED_MOTION) {
      rafId = window.requestAnimationFrame(loop);
    }

    window.ArcadaSpaceBg = {
      spawnMeteor,
      resize
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
