export function initCyberCanvas() {
  if (window.__SENRIZAN_CANVAS_BOOTED__) return;
  window.__SENRIZAN_CANVAS_BOOTED__ = true;

  const canvas = document.getElementById('cyber-hybrid-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  let isDoppel = false;
  let isDark = document.documentElement.dataset.theme === 'dark';
  let paused = false;
  let canvasReady = false;
  let reducedRedrawQueued = false;
  let rafId = 0;

  function scheduleLoop() {
    if (reducedMotion || paused || !canvasReady || rafId) return;
    prevNow = performance.now();
    rafId = requestAnimationFrame(draw);
  }

  function cancelLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function scheduleReducedRedraw() {
    if (!reducedMotion || paused || reducedRedrawQueued || !canvasReady) return;
    reducedRedrawQueued = true;
    requestAnimationFrame((ts) => {
      reducedRedrawQueued = false;
      draw(ts);
    });
  }

  window.addEventListener('senrizan:theme', (e) => {
    isDark = (e && e.detail ? e.detail.theme : document.documentElement.dataset.theme) === 'dark';
    scheduleReducedRedraw();
  });

  // Cached anchor geometry (updated ONLY on load/resize/scroll — ZERO reflow inside rAF!)
  let anchorBox = null;
  function updateAnchorBox() {
    const el = document.getElementById('hero-morph-anchor');
    if (!el) {
      anchorBox = null;
      return;
    }
    const r = el.getBoundingClientRect();
    anchorBox = {
      cx: r.left + r.width * 0.5,
      cy: r.top + r.height * 0.5,
      scale: Math.min(r.width, r.height) * 0.42,
      visible: r.bottom > -20 && r.top < H + 20,
    };
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    updateAnchorBox();
    scheduleReducedRedraw();
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener(
    'scroll',
    () => {
      updateAnchorBox();
      scheduleReducedRedraw();
    },
    { passive: true },
  );
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (paused) {
      cancelLoop();
    } else {
      scheduleReducedRedraw();
      scheduleLoop();
    }
  });

  // =========================================================
  // A LAYER: 40-segment fast-flashing Vector Glyph Morph
  // =========================================================
  const SEG_COUNT = 40;
  function padSegs(segs) {
    const out = segs.slice(0, SEG_COUNT);
    while (out.length < SEG_COUNT) {
      const s = out[out.length % segs.length];
      out.push([s[0], s[1], s[2], s[3]]);
    }
    return out;
  }
  function polySegs(pts, close = true) {
    const res = [];
    for (let i = 0; i < pts.length - (close ? 0 : 1); i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      res.push([a[0], a[1], b[0], b[1]]);
    }
    return res;
  }
  function regularPoly(n, r, rot = 0, ox = 0, oy = 0) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i * Math.PI * 2) / n;
      pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
    }
    return polySegs(pts, true);
  }
  function quadArcSegs(p0, pc, p1, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      pts.push([
        mt * mt * p0[0] + 2 * mt * t * pc[0] + t * t * p1[0],
        mt * mt * p0[1] + 2 * mt * t * pc[1] + t * t * p1[1],
      ]);
    }
    return polySegs(pts, false);
  }
  function geminiStar(r, stepsPerQuad, ox = 0, oy = 0, pinch = 0.06) {
    const c = r * pinch;
    return [
      ...quadArcSegs([ox, oy - r], [ox + c, oy - c], [ox + r, oy], stepsPerQuad),
      ...quadArcSegs([ox + r, oy], [ox + c, oy + c], [ox, oy + r], stepsPerQuad),
      ...quadArcSegs([ox, oy + r], [ox - c, oy + c], [ox - r, oy], stepsPerQuad),
      ...quadArcSegs([ox - r, oy], [ox - c, oy - c], [ox, oy - r], stepsPerQuad),
    ];
  }
  function arcSegs(r, startA, endA, steps, ox = 0, oy = 0) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = startA + ((endA - startA) * i) / steps;
      pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
    }
    return polySegs(pts, false);
  }
  function crossSpark(ox, oy, r) {
    return [
      [ox - r, oy, ox + r, oy],
      [ox, oy - r, ox, oy + r],
    ];
  }
  function cloverLeaf(angle) {
    const pts = [
      [0, 0],
      [0.34, -0.24],
      [0.64, -0.14],
      [0.78, 0],
      [0.64, 0.14],
      [0.34, 0.24],
    ];
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return polySegs(
      pts.map(([x, y]) => [x * c - y * s, x * s + y * c]),
      true,
    );
  }
  function ellipseArcSegs(rx, ry, startA, endA, steps, rot = 0, ox = 0, oy = 0) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = startA + ((endA - startA) * i) / steps;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      pts.push([ox + lx * c - ly * s, oy + lx * s + ly * c]);
    }
    return polySegs(pts, false);
  }
  function rotSegs(segs, angle, ox = 0, oy = 0) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return segs.map(([x1, y1, x2, y2]) => [
      ox + x1 * c - y1 * s,
      oy + x1 * s + y1 * c,
      ox + x2 * c - y2 * s,
      oy + x2 * s + y2 * c,
    ]);
  }
  function mirrorX(segs) {
    const out = [];
    for (let i = 0; i < segs.length; i++) {
      const [x1, y1, x2, y2] = segs[i];
      out.push([x1, y1, x2, y2], [-x1, y1, -x2, y2]);
    }
    return out;
  }
  function crescentMoonSegs() {
    const TAU = Math.PI * 2;
    const posMod = (v) => ((v % TAU) + TAU) % TAU;
    const ox1 = -0.08, oy1 = 0.02, r1 = 0.68;
    const ox2 = 0.24, oy2 = -0.14, r2 = 0.56;
    const dx = ox2 - ox1, dy = oy2 - oy1;
    const d = Math.hypot(dx, dy);
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const mx = ox1 + (a * dx) / d;
    const my = oy1 + (a * dy) / d;
    const pA = [mx + (h * -dy) / d, my + (h * dx) / d];
    const pB = [mx - (h * -dy) / d, my - (h * dx) / d];
    const pick = (ox, oy, r, refX, refY, pickFar) => {
      const a1 = Math.atan2(pA[1] - oy, pA[0] - ox);
      const a2 = Math.atan2(pB[1] - oy, pB[0] - ox);
      const c1 = [a1, a1 + posMod(a2 - a1)];
      const c2 = [a2, a2 + posMod(a1 - a2)];
      const distMid = ([ca, cb]) => {
        const mid = (ca + cb) * 0.5;
        return Math.hypot(ox + Math.cos(mid) * r - refX, oy + Math.sin(mid) * r - refY);
      };
      return (pickFar ? distMid(c1) > distMid(c2) : distMid(c1) < distMid(c2)) ? c1 : c2;
    };
    const outA = pick(ox1, oy1, r1, ox2, oy2, true);
    const inA = pick(ox2, oy2, r2, ox1, oy1, false);
    return [
      ...arcSegs(r1, outA[0], outA[1], 10, ox1, oy1),
      ...arcSegs(r2, inA[0], inA[1], 8, ox2, oy2),
    ];
  }
  function hypercubeSegs() {
    const yaw = (32 * Math.PI) / 180;
    const pitch = (24 * Math.PI) / 180;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const edges = [
      [0, 1], [2, 3], [4, 5], [6, 7],
      [0, 2], [1, 3], [4, 6], [5, 7],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    const makeCube = (sc) => {
      const verts = [];
      for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
          for (const z of [-1, 1]) {
            const rx = x * cy - z * sy;
            const rz = x * sy + z * cy;
            const ry = y * cp - rz * sp;
            verts.push([rx * sc, ry * sc]);
          }
        }
      }
      return {
        verts,
        segs: edges.map(([u, v]) => [verts[u][0], verts[u][1], verts[v][0], verts[v][1]]),
      };
    };
    const outer = makeCube(0.56);
    const inner = makeCube(0.27);
    const struts = outer.verts.map((v, i) => [v[0], v[1], inner.verts[i][0], inner.verts[i][1]]);
    return [...outer.segs, ...inner.segs, ...struts];
  }
  function rosePetalSegs(cy, rIn, rOut) {
    const TAU = Math.PI * 2;
    const segs = [];
    for (let i = 0; i < 5; i++) {
      const a0 = -Math.PI / 2 - TAU / 10 + (i * TAU) / 5;
      const a1 = a0 + TAU / 5;
      const amid = (a0 + a1) * 0.5;
      const p0x = Math.cos(a0) * rIn, p0y = cy + Math.sin(a0) * rIn;
      const p1x = Math.cos(a1) * rIn, p1y = cy + Math.sin(a1) * rIn;
      const tx = Math.cos(amid) * rOut, ty = cy + Math.sin(amid) * rOut;
      segs.push([p0x, p0y, tx, ty], [tx, ty, p1x, p1y]);
    }
    return segs;
  }

  const shapes = [
    {
      code: 'HEX_CIPHER',
      zh: '密码六边形阵列',
      segs: padSegs([
        ...regularPoly(6, 0.86, -Math.PI / 2),
        ...regularPoly(6, 0.52, 0),
        ...regularPoly(6, 0.23, -Math.PI / 2),
        [0, -0.86, 0, -0.52],
        [0.745, -0.43, 0.45, -0.26],
        [0.745, 0.43, 0.45, 0.26],
        [0, 0.86, 0, 0.52],
        [-0.745, 0.43, -0.45, 0.26],
        [-0.745, -0.43, -0.45, -0.26],
        [-1.16, -0.78, -0.96, -0.78],
        [-1.16, -0.78, -1.16, -0.58],
        [1.16, -0.78, 0.96, -0.78],
        [1.16, -0.78, 1.16, -0.58],
        [-1.16, 0.78, -0.96, 0.78],
        [-1.16, 0.78, -1.16, 0.58],
        [1.16, 0.78, 0.96, 0.78],
        [1.16, 0.78, 1.16, 0.58],
      ]),
    },
    {
      code: 'SOUL_GEM',
      zh: '灵魂宝石切面',
      segs: padSegs([
        [0, -0.88, 0.42, -0.32],
        [0.42, -0.32, 0.5, 0.22],
        [0.5, 0.22, 0.26, 0.72],
        [0.26, 0.72, 0, 0.86],
        [0, 0.86, -0.26, 0.72],
        [-0.26, 0.72, -0.5, 0.22],
        [-0.5, 0.22, -0.42, -0.32],
        [-0.42, -0.32, 0, -0.88],
        [0, -0.56, 0.24, -0.1],
        [0.24, -0.1, 0.2, 0.38],
        [0.2, 0.38, 0, 0.58],
        [0, 0.58, -0.2, 0.38],
        [-0.2, 0.38, -0.24, -0.1],
        [-0.24, -0.1, 0, -0.56],
        [0, -0.88, 0, -0.56],
        [0.42, -0.32, 0.24, -0.1],
        [0.5, 0.22, 0.2, 0.38],
        [0, 0.86, 0, 0.58],
        [-0.42, -0.32, -0.24, -0.1],
        [-0.5, 0.22, -0.2, 0.38],
        [0, -0.56, 0, 0.58],
        [-0.24, -0.1, 0.24, -0.1],
        [-0.88, 0, -0.66, 0],
        [0.66, 0, 0.88, 0],
        [-0.78, -0.46, -0.6, -0.35],
        [0.6, -0.35, 0.78, -0.46],
        [-0.78, 0.46, -0.6, 0.35],
        [0.6, 0.35, 0.78, 0.46],
        [-1.08, -0.12, -1.08, 0.12],
        [1.08, -0.12, 1.08, 0.12],
        [-0.22, -0.96, 0.22, -0.96],
        [-0.18, 0.96, 0.18, 0.96],
      ]),
    },
    {
      code: 'CLOVER_REN',
      zh: '五十铃怜四叶草',
      segs: padSegs([
        ...cloverLeaf(-Math.PI / 4),
        ...cloverLeaf(Math.PI / 4),
        ...cloverLeaf((3 * Math.PI) / 4),
        ...cloverLeaf((-3 * Math.PI) / 4),
        [0, 0, 0.06, 0.54],
        [0.06, 0.54, 0.26, 0.88],
        [-0.95, 0, -0.82, 0],
        [0.82, 0, 0.95, 0],
        [0, -0.95, 0, -0.82],
        [0, 0.82, 0, 0.95],
        [-1.12, -0.64, -0.96, -0.64],
        [0.96, 0.64, 1.12, 0.64],
      ]),
    },
    {
      code: 'SENRIZAN_RADAR',
      zh: '千里山中雷达',
      segs: padSegs([
        ...regularPoly(8, 0.85, Math.PI / 8),
        [-0.78, 0.34, -0.34, -0.28],
        [-0.34, -0.28, -0.06, 0.1],
        [-0.06, 0.1, 0.22, -0.46],
        [0.22, -0.46, 0.52, 0.08],
        [0.52, 0.08, 0.78, 0.34],
        [-0.64, 0.44, 0.64, 0.44],
        [-0.44, 0.58, 0.44, 0.58],
        [-0.34, -0.28, -0.22, 0.02],
        [0.22, -0.46, 0.16, -0.04],
        [-1.16, 0.34, -0.86, 0.34],
        [0.86, 0.34, 1.16, 0.34],
        [0, -0.94, 0, -0.64],
        [0, 0.66, 0, 0.94],
        [-0.58, -0.62, -0.46, -0.5],
        [0.58, -0.62, 0.46, -0.5],
        [-0.44, -0.46, -0.32, -0.46],
        [-0.38, -0.52, -0.38, -0.4],
        [0.48, -0.48, 0.62, -0.48],
        [0.55, -0.55, 0.55, -0.41],
        [-1.08, -0.68, -0.88, -0.68],
        [0.88, -0.68, 1.08, -0.68],
        [-1.08, 0.68, -0.88, 0.68],
        [0.88, 0.68, 1.08, 0.68],
      ]),
    },
    {
      code: 'GEMINI_SPARK',
      zh: 'Gemini 星芒搭档',
      segs: padSegs([
        // Iconic 4-point concave Gemini sparkle (20 crisp curve segments)
        ...geminiStar(0.86, 5, -0.06, 0.04, 0.06),
        // Inner harmonic core sparkle (8 segments)
        ...geminiStar(0.36, 2, -0.06, 0.04, 0.08),
        // Companion mini Gemini star top-right (4 segments)
        ...geminiStar(0.24, 1, 0.66, -0.58, 0.12),
        // Distant companion micro-stars + subtle corner frame ticks (8 segments)
        ...crossSpark(-0.78, -0.58, 0.1),
        ...crossSpark(0.76, 0.56, 0.08),
        [-1.12, -0.78, -0.94, -0.78],
        [0.94, -0.78, 1.12, -0.78],
        [-1.12, 0.78, -0.94, 0.78],
        [0.94, 0.78, 1.12, 0.78],
      ]),
    },
    {
      code: 'CIPHER_KEY',
      zh: '密码密钥回路',
      segs: padSegs([
        // Left octagonal key bow (8) + inner diamond core (4)
        ...regularPoly(8, 0.44, Math.PI / 8, -0.52, 0),
        ...regularPoly(4, 0.18, 0, -0.52, 0),
        // Key shaft double rails (4)
        [-0.08, -0.09, 0.88, -0.09],
        [-0.08, 0.09, 0.88, 0.09],
        [0.88, -0.09, 0.96, 0],
        [0.96, 0, 0.88, 0.09],
        // Binary cipher bit teeth along shaft (10)
        [0.24, 0.09, 0.24, 0.36],
        [0.24, 0.36, 0.4, 0.36],
        [0.4, 0.36, 0.4, 0.09],
        [0.54, 0.09, 0.54, 0.26],
        [0.54, 0.26, 0.66, 0.26],
        [0.66, 0.26, 0.66, 0.42],
        [0.66, 0.42, 0.82, 0.42],
        [0.82, 0.42, 0.82, 0.09],
        [0.36, -0.09, 0.36, -0.22],
        [0.64, -0.09, 0.64, -0.22],
        // Circuit trace frame & solder ticks (14)
        [-1.1, -0.62, -0.84, -0.62],
        [-1.1, -0.62, -1.1, -0.36],
        [-1.1, 0.62, -0.84, 0.62],
        [-1.1, 0.62, -1.1, 0.36],
        [1.1, -0.62, 0.84, -0.62],
        [1.1, -0.62, 1.1, -0.36],
        [1.1, 0.62, 0.84, 0.62],
        [1.1, 0.62, 1.1, 0.36],
        [-0.52, -0.66, -0.52, -0.5],
        [-0.52, 0.5, -0.52, 0.66],
        [0.06, -0.44, 0.46, -0.44],
        [0.46, -0.44, 0.62, -0.28],
        [-0.14, 0.56, 0.14, 0.56],
        [0.14, 0.56, 0.24, 0.46],
      ]),
    },
    {
      code: 'CONSTELLATION_NOTE',
      zh: '星座音轨',
      segs: padSegs([
        // Beamed eighth note heads (6 + 6 = 12)
        ...regularPoly(6, 0.19, Math.PI / 6, -0.34, 0.46),
        ...regularPoly(6, 0.19, Math.PI / 6, 0.36, 0.32),
        // Stems + double angled beams (6)
        [-0.17, 0.4, -0.17, -0.44],
        [0.53, 0.26, 0.53, -0.6],
        [-0.17, -0.44, 0.53, -0.6],
        [-0.17, -0.26, 0.53, -0.42],
        [-0.17, -0.44, -0.17, -0.26],
        [0.53, -0.6, 0.53, -0.42],
        // Orbital constellation arcs (6 + 6 = 12)
        ...arcSegs(0.88, -Math.PI * 0.85, -Math.PI * 0.18, 6, 0, 0.04),
        ...arcSegs(0.88, Math.PI * 0.15, Math.PI * 0.82, 6, 0, 0.04),
        // Sparkling stars along the orbit (10)
        ...crossSpark(-0.72, -0.46, 0.11),
        ...crossSpark(0.8, -0.18, 0.09),
        ...crossSpark(0.68, 0.54, 0.11),
        ...crossSpark(-0.78, 0.32, 0.08),
        [-0.72, -0.46, -0.17, -0.44],
        [0.53, -0.6, 0.8, -0.18],
      ]),
    },
    {
      code: 'CYBER_TERMINAL',
      zh: '极客终端 >_',
      segs: padSegs([
        // Chamfered terminal window outer bezel (8)
        [-0.96, -0.62, 0.82, -0.62],
        [0.82, -0.62, 0.96, -0.48],
        [0.96, -0.48, 0.96, 0.62],
        [0.96, 0.62, -0.82, 0.62],
        [-0.82, 0.62, -0.96, 0.48],
        [-0.96, 0.48, -0.96, -0.62],
        // Title bar divider + 3 window status indicators (7)
        [-0.96, -0.36, 0.96, -0.36],
        [-0.8, -0.49, -0.7, -0.49],
        [-0.62, -0.49, -0.52, -0.49],
        [-0.44, -0.49, -0.34, -0.49],
        [0.44, -0.49, 0.78, -0.49],
        [-0.82, 0.46, -0.42, 0.46],
        [0.42, 0.46, 0.82, 0.46],
        // Bold double-stroke '>' prompt chevron (6)
        [-0.54, -0.16, -0.12, 0.1],
        [-0.12, 0.1, -0.54, 0.36],
        [-0.64, -0.1, -0.24, 0.1],
        [-0.24, 0.1, -0.64, 0.3],
        [-0.54, -0.16, -0.64, -0.1],
        [-0.54, 0.36, -0.64, 0.3],
        // Underscore cursor block '_' (5)
        [0.04, 0.26, 0.56, 0.26],
        [0.56, 0.26, 0.56, 0.36],
        [0.56, 0.36, 0.04, 0.36],
        [0.04, 0.36, 0.04, 0.26],
        [0.12, 0.31, 0.48, 0.31],
        // Subtle code scan lines + outer corner brackets (14)
        [0.06, -0.12, 0.64, -0.12],
        [0.06, 0.02, 0.46, 0.02],
        [-1.14, -0.78, -0.94, -0.78],
        [-1.14, -0.78, -1.14, -0.58],
        [1.14, -0.78, 0.94, -0.78],
        [1.14, -0.78, 1.14, -0.58],
        [-1.14, 0.78, -0.94, 0.78],
        [-1.14, 0.78, -1.14, 0.58],
        [1.14, 0.78, 0.94, 0.78],
        [1.14, 0.78, 1.14, 0.58],
        [-0.18, -0.76, 0.18, -0.76],
        [-0.18, 0.76, 0.18, 0.76],
        [-1.08, -0.12, -1.08, 0.12],
        [1.08, -0.12, 1.08, 0.12],
      ]),
    },
    {
      code: 'POINTER_THIS',
      zh: '自指指针 this',
      segs: padSegs([
        ...polySegs(
          [
            [-0.3, -0.52],
            [-0.3, 0.3],
            [-0.08, 0.11],
            [0.09, 0.5],
            [0.24, 0.43],
            [0.07, 0.05],
            [0.34, 0.05],
          ],
          true,
        ),
        [-0.22, -0.34, -0.22, 0.14],
        [-0.22, -0.34, 0.18, -0.01],
        ...arcSegs(0.84, -Math.PI * 0.46, Math.PI * 0.22, 8, 0, 0),
        [
          Math.cos(Math.PI * 0.22) * 0.84,
          Math.sin(Math.PI * 0.22) * 0.84,
          Math.cos(Math.PI * 0.22) * 0.84 + 0.13,
          Math.sin(Math.PI * 0.22) * 0.84 - 0.08,
        ],
        [
          Math.cos(Math.PI * 0.22) * 0.84,
          Math.sin(Math.PI * 0.22) * 0.84,
          Math.cos(Math.PI * 0.22) * 0.84 - 0.09,
          Math.sin(Math.PI * 0.22) * 0.84 - 0.13,
        ],
        ...arcSegs(0.84, Math.PI * 0.54, Math.PI * 1.22, 8, 0, 0),
        [
          Math.cos(Math.PI * 1.22) * 0.84,
          Math.sin(Math.PI * 1.22) * 0.84,
          Math.cos(Math.PI * 1.22) * 0.84 - 0.13,
          Math.sin(Math.PI * 1.22) * 0.84 + 0.08,
        ],
        [
          Math.cos(Math.PI * 1.22) * 0.84,
          Math.sin(Math.PI * 1.22) * 0.84,
          Math.cos(Math.PI * 1.22) * 0.84 + 0.09,
          Math.sin(Math.PI * 1.22) * 0.84 + 0.13,
        ],
        [0.56, -0.55, 0.56, -0.33],
        [0.465, -0.495, 0.655, -0.385],
        [0.465, -0.385, 0.655, -0.495],
        [-1.12, -0.74, -0.94, -0.74],
        [-1.12, -0.74, -1.12, -0.56],
        [1.12, -0.74, 0.94, -0.74],
        [1.12, -0.74, 1.12, -0.56],
        [-1.12, 0.74, -0.94, 0.74],
        [-1.12, 0.74, -1.12, 0.56],
        [1.12, 0.74, 0.94, 0.74],
        [1.12, 0.74, 1.12, 0.56],
      ]),
    },
    {
      code: 'ELECTRIC_GUITAR',
      zh: '星轨电吉他',
      segs: padSegs([
        ...rotSegs(
          [
            ...polySegs(
              [
                [-0.065, -0.04],
                [-0.22, -0.22],
                [-0.31, -0.14],
                [-0.36, 0.06],
                [-0.25, 0.22],
                [-0.44, 0.44],
                [-0.42, 0.7],
                [-0.18, 0.84],
                [0.18, 0.84],
                [0.42, 0.7],
                [0.44, 0.44],
                [0.25, 0.22],
                [0.35, 0.04],
                [0.26, -0.12],
                [0.065, -0.04],
              ],
              false,
            ),
            [-0.065, -0.04, -0.052, -0.76],
            [0.065, -0.04, 0.052, -0.76],
            ...polySegs(
              [
                [-0.052, -0.76],
                [-0.11, -0.84],
                [-0.08, -1.04],
                [0.05, -1.06],
                [0.1, -0.9],
                [0.052, -0.76],
              ],
              false,
            ),
            [-0.028, -0.74, -0.028, 0.58],
            [0, -0.94, 0, 0.58],
            [0.028, -0.74, 0.028, 0.58],
            [-0.062, -0.22, 0.062, -0.22],
            [-0.058, -0.42, 0.058, -0.42],
            [-0.054, -0.6, 0.054, -0.6],
            [-0.16, 0.14, 0.16, 0.14],
            [-0.16, 0.22, 0.16, 0.22],
            [-0.17, 0.36, 0.17, 0.36],
            [-0.17, 0.44, 0.17, 0.44],
            [-0.2, 0.58, 0.2, 0.58],
          ],
          (40 * Math.PI) / 180,
          0.02,
          0.04,
        ),
        ...crossSpark(-0.82, -0.52, 0.1),
        ...crossSpark(0.84, 0.48, 0.1),
        ...arcSegs(0.56, -Math.PI * 0.88, -Math.PI * 0.54, 2, -0.18, -0.02),
        ...arcSegs(0.56, Math.PI * 0.12, Math.PI * 0.46, 2, 0.22, 0.08),
      ]),
    },
    {
      code: 'RIICHI_MAHJONG',
      zh: '千里山立直牌',
      segs: padSegs([
        ...polySegs(
          [
            [-0.68, -0.62],
            [0.04, -0.62],
            [0.04, 0.52],
            [-0.68, 0.52],
          ],
          true,
        ),
        ...polySegs(
          [
            [-0.6, -0.54],
            [-0.04, -0.54],
            [-0.04, 0.44],
            [-0.6, 0.44],
          ],
          true,
        ),
        [0.04, -0.62, 0.17, -0.52],
        [0.04, 0.52, 0.17, 0.62],
        [-0.68, 0.52, -0.55, 0.62],
        [0.17, -0.52, 0.17, 0.62],
        [-0.55, 0.62, 0.17, 0.62],
        ...regularPoly(8, 0.21, Math.PI / 8, -0.32, -0.05),
        ...regularPoly(4, 0.09, 0, -0.32, -0.05),
        ...polySegs(
          [
            [0.54, -0.66],
            [0.7, -0.66],
            [0.7, 0.66],
            [0.54, 0.66],
          ],
          true,
        ),
        ...regularPoly(4, 0.055, 0, 0.62, 0),
        [0.62, -0.54, 0.62, -0.14],
        [0.62, 0.14, 0.62, 0.54],
        ...polySegs(
          [
            [0.42, -0.62],
            [0.25, -0.12],
            [0.43, -0.12],
            [0.24, 0.42],
          ],
          false,
        ),
        [-1.02, -0.74, -0.84, -0.74],
        [0.84, 0.74, 1.02, 0.74],
      ]),
    },
    {
      code: 'CYBER_CPU',
      zh: '逆向处理器芯片',
      segs: padSegs([
        ...polySegs(
          [
            [-0.4, -0.5],
            [0.4, -0.5],
            [0.5, -0.4],
            [0.5, 0.4],
            [0.4, 0.5],
            [-0.4, 0.5],
            [-0.5, 0.4],
            [-0.5, -0.4],
          ],
          true,
        ),
        ...polySegs(
          [
            [-0.28, -0.28],
            [0.28, -0.28],
            [0.28, 0.28],
            [-0.28, 0.28],
          ],
          true,
        ),
        ...regularPoly(4, 0.15, 0, 0, 0),
        [-0.28, -0.28, -0.44, -0.44],
        [0.28, -0.28, 0.44, -0.44],
        [0.28, 0.28, 0.44, 0.44],
        [-0.28, 0.28, -0.44, 0.44],
        ...[-0.3, -0.1, 0.1, 0.3].flatMap((p) => [
          [p, -0.5, p, -0.78],
          [p, 0.5, p, 0.78],
          [-0.5, p, -0.78, p],
          [0.5, p, 0.78, p],
        ]),
        [-1.06, -0.68, -0.92, -0.68],
        [0.92, -0.68, 1.06, -0.68],
        [-1.06, 0.68, -0.92, 0.68],
        [0.92, 0.68, 1.06, 0.68],
      ]),
    },
    {
      code: 'BINARY_SHIELD',
      zh: '安全攻防护盾',
      segs: padSegs([
        ...polySegs(
          [
            [0, -0.84],
            [0.64, -0.6],
            [0.6, 0.08],
            [0.36, 0.56],
            [0, 0.86],
            [-0.36, 0.56],
            [-0.6, 0.08],
            [-0.64, -0.6],
          ],
          true,
        ),
        ...polySegs(
          [
            [0, -0.66],
            [0.49, -0.47],
            [0.46, 0.05],
            [0.27, 0.43],
            [0, 0.67],
            [-0.27, 0.43],
            [-0.46, 0.05],
            [-0.49, -0.47],
          ],
          true,
        ),
        ...polySegs(
          [
            [-0.22, -0.02],
            [0.22, -0.02],
            [0.22, 0.34],
            [-0.22, 0.34],
          ],
          true,
        ),
        [-0.13, -0.02, -0.13, -0.18],
        [0.13, -0.02, 0.13, -0.18],
        ...arcSegs(0.13, Math.PI, Math.PI * 2, 5, 0, -0.18),
        ...regularPoly(4, 0.055, 0, 0, 0.11),
        [0, 0.165, 0, 0.27],
        [-0.84, -0.34, -0.68, -0.34],
        [-0.94, -0.12, -0.66, -0.12],
        [-0.84, 0.12, -0.66, 0.12],
        [-0.74, 0.34, -0.58, 0.34],
        [0.68, -0.34, 0.84, -0.34],
        [0.66, -0.12, 0.94, -0.12],
        [0.66, 0.12, 0.84, 0.12],
        [0.58, 0.34, 0.74, 0.34],
      ]),
    },
    {
      code: 'CRESCENT_MAGIC',
      zh: '苍月星环',
      segs: padSegs([
        ...crescentMoonSegs(),
        ...ellipseArcSegs(1.04, 0.28, 0, Math.PI * 2, 10, (-22 * Math.PI) / 180, 0, 0.08),
        ...geminiStar(0.24, 2, 0.26, -0.18, 0.08),
        ...crossSpark(-0.86, -0.52, 0.09),
        ...crossSpark(0.86, 0.44, 0.09),
      ]),
    },
    {
      code: 'AUDIO_SPECTRUM',
      zh: '声波频谱阵列',
      segs: (() => {
        const hs = [0.14, 0.3, 0.22, 0.54, 0.36, 0.78, 0.58, 0.86, 0.44, 0.64, 0.32, 0.46, 0.16];
        const xs = hs.map((_, i) => -0.84 + i * 0.14);
        return padSegs([
          [-1.04, 0, 1.04, 0],
          ...hs.map((h, i) => [xs[i], -h, xs[i], h]),
          ...polySegs(hs.map((h, i) => [xs[i], -h]), false),
          ...polySegs(hs.map((h, i) => [xs[i], h]), false),
          [-1.08, -0.28, -1.08, 0.28],
          [1.08, -0.28, 1.08, 0.28],
        ]);
      })(),
    },
    {
      code: 'ORIGAMI_BUTTERFLY',
      zh: '幽蓝折纸蝶',
      segs: padSegs([
        [0, -0.4, 0, 0.46],
        [-0.05, -0.14, 0.05, -0.14],
        ...mirrorX([
          [0.03, -0.34, 0.15, -0.62],
          [0.15, -0.62, 0.3, -0.74],
          [0.05, -0.2, 0.46, -0.7],
          [0.46, -0.7, 0.98, -0.58],
          [0.98, -0.58, 1.02, -0.12],
          [1.02, -0.12, 0.6, 0.08],
          [0.6, 0.08, 0.05, 0.02],
          [0.05, 0.04, 0.68, 0.16],
          [0.68, 0.16, 0.74, 0.56],
          [0.74, 0.56, 0.38, 0.78],
          [0.38, 0.78, 0.14, 0.5],
          [0.14, 0.5, 0.04, 0.26],
          [0.05, -0.2, 0.58, -0.32],
          [0.58, -0.32, 0.98, -0.58],
          [0.58, -0.32, 1.02, -0.12],
          [0.58, -0.32, 0.6, 0.08],
          [0.05, 0.04, 0.42, 0.38],
          [0.42, 0.38, 0.74, 0.56],
          [0.42, 0.38, 0.38, 0.78],
        ]),
      ]),
    },
    {
      code: 'HYPERCUBE_4D',
      zh: '四维超立方体',
      segs: padSegs([
        ...hypercubeSegs(),
        [-1.12, -0.74, -0.94, -0.74],
        [-1.12, -0.74, -1.12, -0.56],
        [1.12, -0.74, 0.94, -0.74],
        [1.12, -0.74, 1.12, -0.56],
        [-1.12, 0.74, -0.94, 0.74],
        [-1.12, 0.74, -1.12, 0.56],
        [1.12, 0.74, 0.94, 0.74],
        [1.12, 0.74, 1.12, 0.56],
      ]),
    },
    {
      code: 'CYBER_ROSE',
      zh: '几何蔷薇',
      segs: padSegs([
        ...regularPoly(5, 0.13, -Math.PI / 2, 0, -0.28),
        ...regularPoly(5, 0.26, -Math.PI / 2 + 0.42, 0, -0.28),
        ...regularPoly(5, 0.4, -Math.PI / 2 + 0.84, 0, -0.28),
        ...rosePetalSegs(-0.28, 0.4, 0.6),
        [0, 0.12, 0, 0.88],
        [0, 0.56, -0.24, 0.42],
        [-0.24, 0.42, -0.56, 0.48],
        [-0.56, 0.48, -0.32, 0.68],
        [-0.32, 0.68, 0, 0.64],
        [0, 0.48, 0.24, 0.34],
        [0.24, 0.34, 0.56, 0.4],
        [0.56, 0.4, 0.32, 0.6],
        [0.32, 0.6, 0, 0.56],
        [0, 0.6, -0.46, 0.49],
        [0, 0.52, 0.46, 0.41],
        ...crossSpark(-0.8, -0.56, 0.09),
        ...crossSpark(0.8, -0.56, 0.09),
      ]),
    },
  ];

  let shapeIdx = 0;
  let prevSegs = shapes[0].segs.map((s) => [...s]);
  let currSegs = shapes[0].segs.map((s) => [...s]);
  let morphStart = performance.now();
  let lastAutoMorph = morphStart;
  let segDelays = Array.from({ length: SEG_COUNT }, () => Math.random() * 220);

  function syncMorphReadout() {
    const el = document.getElementById('hero-morph-readout');
    if (!el) return;
    const cur = shapes[shapeIdx];
    const label = cur?.zh || cur?.code || 'GLYPH';
    el.textContent = `${label} · ${shapeIdx + 1}/${shapes.length} ↻`;
  }

  function triggerNextShape(targetIdx) {
    prevSegs = currSegs.map((s) => [...s]);
    shapeIdx = typeof targetIdx === 'number' ? targetIdx % shapes.length : (shapeIdx + 1) % shapes.length;
    currSegs = shapes[shapeIdx].segs.map((s) => [...s]);
    morphStart = performance.now();
    lastAutoMorph = morphStart;
    segDelays = Array.from({ length: SEG_COUNT }, (_, i) => (i / SEG_COUNT) * 160 + Math.random() * 130);
    syncMorphReadout();
    scheduleReducedRedraw();
  }

  window.triggerSenrizanMorph = triggerNextShape;
  document.addEventListener('astro:page-load', () => {
    updateAnchorBox();
    syncMorphReadout();
    scheduleReducedRedraw();
  });
  syncMorphReadout();

  window.addEventListener('ren:mood', (e) => {
    const detail = e && e.detail ? e.detail : {};
    const next = Boolean(detail.isDoppel);
    if (next !== isDoppel) {
      isDoppel = next;
      document.documentElement.dataset.renDoppel = isDoppel ? 'true' : 'false';
      if (typeof window.__syncSenrizanThemeColor === 'function') {
        window.__syncSenrizanThemeColor();
      }
      triggerNextShape(isDoppel ? 1 : undefined);
    }
  });

  // =========================================================
  // B LAYER: Perimeter / Edge PCB Circuit Pulse Runners
  // =========================================================
  const CELL = 28;
  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  const TRAIL_CAP = 26;
  const NODE_CAP = 3;

  function resetRunner(r) {
    const zone = Math.random();
    let x = 0;
    let y = 0;
    const edgeW = Math.max(110, W * 0.21);
    const edgeH = Math.max(80, H * 0.14);
    if (zone < 0.4) {
      x = Math.floor((Math.random() * edgeW) / CELL) * CELL;
      y = Math.floor((Math.random() * H) / CELL) * CELL;
    } else if (zone < 0.8) {
      x = Math.floor((W - Math.random() * edgeW) / CELL) * CELL;
      y = Math.floor((Math.random() * H) / CELL) * CELL;
    } else if (zone < 0.9) {
      x = Math.floor((Math.random() * W) / CELL) * CELL;
      y = Math.floor((Math.random() * edgeH) / CELL) * CELL;
    } else {
      x = Math.floor((Math.random() * W) / CELL) * CELL;
      y = Math.floor((H - Math.random() * edgeH) / CELL) * CELL;
    }
    const d = DIRS[Math.floor(Math.random() * DIRS.length)];
    r.x = x;
    r.y = y;
    r.dx = d[0];
    r.dy = d[1];
    r.speed = 145 + Math.random() * 140;
    r.life = 1.4 + Math.random() * 1.8;
    r.stepLeft = CELL * (2 + Math.floor(Math.random() * 4));
    r.trail[0] = x;
    r.trail[1] = y;
    r.trailHead = 1;
    r.trailLen = 1;
    r.nodes[0] = x;
    r.nodes[1] = y;
    r.nodeHead = 1;
    r.nodeLen = 1;
    return r;
  }

  function createPerimeterRunner() {
    return resetRunner({
      x: 0,
      y: 0,
      dx: 1,
      dy: 0,
      speed: 180,
      life: 2,
      stepLeft: CELL * 2,
      trail: new Float32Array(TRAIL_CAP * 2),
      trailHead: 0,
      trailLen: 0,
      nodes: new Float32Array(NODE_CAP * 2),
      nodeHead: 0,
      nodeLen: 0,
    });
  }

  const runnerCount = W < 768 ? 8 : 14;
  const runners = Array.from({ length: runnerCount }, createPerimeterRunner);

  // Zero-allocation reusable glyph segment buffers (40 segments * 4 floats)
  const segBuf = new Float32Array(SEG_COUNT * 4);
  const segFlags = new Uint8Array(SEG_COUNT); // bit 1 = inFlight, bit 2 = flash

  function easeOutExpo(x) {
    return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  }

  let prevNow = performance.now();

  function draw(now) {
    rafId = 0;
    if (paused) {
      prevNow = now;
      return;
    }

    const heroActive = Boolean(anchorBox && anchorBox.visible && !window.__SENRIZAN_BOOT_HIDE_MORPH__);
    const rawDtMs = now - prevNow;
    // Reading pages / offscreen hero cap ambient edge traces at ~60fps (saves ~80% GPU fill bandwidth at 300Hz!)
    if (!heroActive && !reducedMotion && rawDtMs < 15.8) {
      rafId = requestAnimationFrame(draw);
      return;
    }

    const dt = Math.min(0.05, rawDtMs / 1000);
    prevNow = now;

    // Fast native GPU clear (zero translucent full-screen overdraw)
    ctx.clearRect(0, 0, W, H);

    const ar = isDoppel ? (isDark ? 192 : 124) : (isDark ? 52 : 5);
    const ag = isDoppel ? (isDark ? 132 : 58) : (isDark ? 211 : 150);
    const ab = isDoppel ? (isDark ? 252 : 237) : (isDark ? 153 : 105);
    const bright = isDoppel
      ? (isDark ? '#f3e8ff' : '#6d28d9')
      : (isDark ? '#d1fae5' : '#047857');

    // --- B LAYER: Perimeter flowing circuit traces (zero alloc ring buffer, zero shadowBlur) ---
    for (let i = 0; i < runners.length; i++) {
      const r = runners[i];
      if (!reducedMotion) {
        const step = r.speed * dt;
        r.x += r.dx * step;
        r.y += r.dy * step;
        r.stepLeft -= step;
        r.life -= dt;

        const th = r.trailHead * 2;
        r.trail[th] = r.x;
        r.trail[th + 1] = r.y;
        r.trailHead = (r.trailHead + 1) % TRAIL_CAP;
        if (r.trailLen < TRAIL_CAP) r.trailLen++;

        if (r.stepLeft <= 0) {
          const nh = r.nodeHead * 2;
          r.nodes[nh] = r.x;
          r.nodes[nh + 1] = r.y;
          r.nodeHead = (r.nodeHead + 1) % NODE_CAP;
          if (r.nodeLen < NODE_CAP) r.nodeLen++;

          const inCenterX = r.x > W * 0.25 && r.x < W * 0.75;
          const inCenterY = r.y > H * 0.18 && r.y < H * 0.82;
          if (inCenterX && inCenterY && Math.random() < 0.78) {
            r.dx = r.x < W * 0.5 ? -1 : 1;
            r.dy = Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? 1 : -1;
          } else {
            const d = DIRS[Math.floor(Math.random() * DIRS.length)];
            r.dx = d[0];
            r.dy = d[1];
          }
          r.stepLeft = CELL * (1 + Math.floor(Math.random() * 4));
        }
      }

      const distFromCenterX = Math.abs(r.x - W * 0.5) / (W * 0.5);
      const edgeBoost = Math.min(1, Math.max(0.14, (distFromCenterX - 0.18) * 1.25));
      const lifeAlpha = Math.min(1, Math.max(0, r.life / 0.55)) * edgeBoost;

      if (r.trailLen > 1) {
        const oldest = r.trailLen < TRAIL_CAP ? 0 : r.trailHead;
        ctx.beginPath();
        ctx.moveTo(r.trail[oldest * 2], r.trail[oldest * 2 + 1]);
        for (let j = 1; j < r.trailLen; j++) {
          const ti = ((oldest + j) % TRAIL_CAP) * 2;
          ctx.lineTo(r.trail[ti], r.trail[ti + 1]);
        }
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.14 * lifeAlpha).toFixed(3)})`;
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.58 * lifeAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.62 * lifeAlpha).toFixed(3)})`;
      ctx.lineWidth = 1;
      for (let n = 0; n < r.nodeLen; n++) {
        const ni = n * 2;
        ctx.beginPath();
        ctx.arc(r.nodes[ni], r.nodes[ni + 1], 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = `rgba(${ar},${ag},${ab},${(0.32 * lifeAlpha).toFixed(3)})`;
      ctx.fillRect(r.x - 4.5, r.y - 4.5, 9, 9);
      ctx.fillStyle = bright;
      ctx.globalAlpha = Math.min(1, lifeAlpha * 1.15);
      ctx.fillRect(r.x - 1.6, r.y - 1.6, 3.2, 3.2);
      ctx.globalAlpha = 1;

      if (r.life <= 0 || r.x < -30 || r.x > W + 30 || r.y < -30 || r.y > H + 30) {
        resetRunner(r);
      }
    }

    // --- A LAYER: Center Vector Glyph Morphing (full native refresh rate!) ---
    if (heroActive) {
      const cx = anchorBox.cx;
      const cy = anchorBox.cy;
      const scale = anchorBox.scale;

      if (!reducedMotion && now - lastAutoMorph > 3600) {
        triggerNextShape();
      }

      const elapsed = now - morphStart;
      const breath = reducedMotion ? 1 : 1 + Math.sin(now * 0.0022) * 0.015;

      if (elapsed > 480 && elapsed < 1050) {
        const lp = (elapsed - 480) / 570;
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${((1 - lp) * 0.5).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy, scale * (0.72 + lp * 0.58), 0, Math.PI * 2);
        ctx.stroke();
      }

      const sb = scale * breath;
      for (let i = 0; i < SEG_COUNT; i++) {
        const p0 = prevSegs[i];
        const p1 = currSegs[i];
        const localT = reducedMotion ? 1 : Math.max(0, Math.min(1, (elapsed - segDelays[i]) / 400));
        const k = easeOutExpo(localT);
        const inFlight = localT > 0.01 && localT < 0.96;

        const jx = inFlight && Math.random() < 0.32 ? (Math.random() - 0.5) * 7 : 0;
        const jy = inFlight && Math.random() < 0.32 ? (Math.random() - 0.5) * 7 : 0;

        const bi = i * 4;
        segBuf[bi] = cx + (p0[0] + (p1[0] - p0[0]) * k) * sb + jx;
        segBuf[bi + 1] = cy + (p0[1] + (p1[1] - p0[1]) * k) * sb + jy;
        segBuf[bi + 2] = cx + (p0[2] + (p1[2] - p0[2]) * k) * sb + jx;
        segBuf[bi + 3] = cy + (p0[3] + (p1[3] - p0[3]) * k) * sb + jy;
        segFlags[i] = (inFlight ? 1 : 0) | (inFlight && Math.random() < 0.22 ? 2 : 0);
      }

      // Pass 1: Soft phosphor outer glow
      ctx.beginPath();
      for (let i = 0; i < SEG_COUNT; i++) {
        const bi = i * 4;
        ctx.moveTo(segBuf[bi], segBuf[bi + 1]);
        ctx.lineTo(segBuf[bi + 2], segBuf[bi + 3]);
      }
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${isDark ? 0.16 : 0.22})`;
      ctx.lineWidth = isDark ? 4.6 : 5.0;
      ctx.stroke();

      // Pass 2: Crisp core lines
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${isDark ? 0.84 : 0.94})`;
      ctx.lineWidth = isDark ? 1.3 : 1.65;
      ctx.stroke();

      // Pass 3: Bright flash segments & tracer sparks
      ctx.beginPath();
      for (let i = 0; i < SEG_COUNT; i++) {
        if (segFlags[i] & 2) {
          const bi = i * 4;
          ctx.moveTo(segBuf[bi], segBuf[bi + 1]);
          ctx.lineTo(segBuf[bi + 2], segBuf[bi + 3]);
        }
      }
      ctx.strokeStyle = bright;
      ctx.lineWidth = 1.9;
      ctx.stroke();

      if (!reducedMotion) {
        ctx.fillStyle = bright;
        for (let i = 0; i < SEG_COUNT; i += 4) {
          if ((segFlags[i] & 1) === 0) {
            const bi = i * 4;
            const sp = (now * 0.0014 + i * 0.27) % 1;
            ctx.fillRect(
              segBuf[bi] + (segBuf[bi + 2] - segBuf[bi]) * sp - 1.5,
              segBuf[bi + 1] + (segBuf[bi + 3] - segBuf[bi + 1]) * sp - 1.5,
              3,
              3,
            );
          }
        }
      }
    }

    if (!reducedMotion && !paused) {
      rafId = requestAnimationFrame(draw);
    }
  }

  canvasReady = true;
  if (!reducedMotion && !paused) {
    rafId = requestAnimationFrame(draw);
  } else if (reducedMotion && !paused) {
    requestAnimationFrame(draw);
  }

}
