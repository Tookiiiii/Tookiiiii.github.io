const STORAGE_KEY = 'senrizan_t00k1_boot_v5';
const LAST_MODE_KEY = 'senrizan_t00k1_boot_last_mode';
const MODE_COUNT = 4;
const HEX = '0123456789abcdef';

let bootGen = 0;
let activeCleanup = null;
let managedTimers = [];

function scheduleManaged(fn, delayMs, gen) {
  const id = setTimeout(() => {
    managedTimers = managedTimers.filter((t) => t !== id);
    if (gen !== bootGen) return;
    fn();
  }, delayMs);
  managedTimers.push(id);
  return id;
}

function clearAllManagedTimers() {
  for (let i = 0; i < managedTimers.length; i++) {
    clearTimeout(managedTimers[i]);
  }
  managedTimers = [];
}

function clearBootVeil() {
  if (window.__SENRIZAN_VEIL_TIMER__) {
    clearTimeout(window.__SENRIZAN_VEIL_TIMER__);
    window.__SENRIZAN_VEIL_TIMER__ = 0;
  }
  document.documentElement.removeAttribute('data-boot-veil');
}

function clearAllBootAttrs() {
  document.documentElement.removeAttribute('data-boot-active');
  document.querySelectorAll('[data-boot-assemble]').forEach((el) => {
    el.removeAttribute('data-boot-assemble');
  });
}

if (document.documentElement.dataset.bootVeil === '1') {
  window.__SENRIZAN_BOOT_HIDE_MORPH__ = true;
}

function pickMode(explicitMode) {
  if (typeof explicitMode === 'number' && explicitMode >= 0 && explicitMode < MODE_COUNT) {
    try {
      sessionStorage.setItem(LAST_MODE_KEY, String(explicitMode));
    } catch {}
    return explicitMode;
  }
  let last = -1;
  try {
    const raw = sessionStorage.getItem(LAST_MODE_KEY);
    if (raw !== null) last = parseInt(raw, 10);
  } catch {}
  const pool = [];
  for (let i = 0; i < MODE_COUNT; i++) {
    if (i !== last) pool.push(i);
  }
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  try {
    sessionStorage.setItem(LAST_MODE_KEY, String(chosen));
  } catch {}
  return chosen;
}

function getPalette() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const isDoppel = document.documentElement.dataset.renDoppel === 'true';

  if (isDoppel) {
    if (isDark) {
      return {
        isDark: true,
        bg: '#07050c',
        bgRgb: '7, 5, 12',
        ar: 192,
        ag: 132,
        ab: 252,
        ink: '192, 132, 252',
        hi: '243, 232, 255',
      };
    }
    return {
      isDark: false,
      bg: '#f6f2ff',
      bgRgb: '246, 242, 255',
      ar: 109,
      ag: 40,
      ab: 217,
      ink: '76, 29, 149',
      hi: '46, 16, 101',
    };
  }

  if (isDark) {
    return {
      isDark: true,
      bg: '#050907',
      bgRgb: '5, 9, 7',
      ar: 52,
      ag: 211,
      ab: 153,
      ink: '52, 211, 153',
      hi: '214, 249, 232',
    };
  }

  return {
    isDark: false,
    bg: '#f2faf6',
    bgRgb: '242, 250, 246',
    ar: 4,
    ag: 120,
    ab: 87,
    ink: '6, 95, 70',
    hi: '2, 44, 34',
  };
}

function easeOutQuint(x) {
  return 1 - Math.pow(1 - x, 5);
}
function easeOutExpo(x) {
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}
function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function evalOrtho(x0, y0, bendX, bendY, x1, y1, k) {
  const d1 = Math.hypot(bendX - x0, bendY - y0);
  const d2 = Math.hypot(x1 - bendX, y1 - bendY);
  const tot = d1 + d2 || 1;
  const dist = k * tot;
  if (dist <= d1) {
    const u = d1 > 0 ? dist / d1 : 1;
    return [x0 + (bendX - x0) * u, y0 + (bendY - y0) * u];
  }
  const u = d2 > 0 ? (dist - d1) / d2 : 1;
  return [bendX + (x1 - bendX) * u, bendY + (y1 - bendY) * u];
}

function sampleCardEdge(t, idx) {
  const edge = idx % 4;
  const f = (idx * 0.6180339887) % 1;
  if (edge === 0) return [t.left + t.width * f, t.top];
  if (edge === 1) return [t.left + t.width, t.top + t.height * f];
  if (edge === 2) return [t.left + t.width * f, t.top + t.height];
  return [t.left, t.top + t.height * f];
}

/**
 * 在页面处于正常无偏移态时，精准采样视口内真实模块坐标。
 * 注意：出发时间从 90ms 起跳并按 74ms 瀑布错峰，确保暗幕先退清露出空网格，再由 T00k1 散出的物质逐块拼出主体！
 */
function collectAssembleTargets(H) {
  const selectors = [
    'body > header',
    'main .term-panel-accent',
    '#hero-morph-anchor',
    'main .term-panel',
    '#bgm-terminal-dock',
    'body > footer',
  ];
  const seen = new Set();
  const targets = [];

  for (const sel of selectors) {
    document.querySelectorAll(sel).forEach((el) => {
      if (seen.has(el)) return;
      for (const parent of seen) {
        if (parent.contains(el)) return;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 18) return;
      if (r.bottom < -20 || r.top > H + 120) return;
      seen.add(el);
      targets.push({
        el,
        isMorphAnchor: el.id === 'hero-morph-anchor',
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        departAt: 90,
        assignedCount: 0,
        arrivedCount: 0,
        firstHitAt: Infinity,
        revealed: false,
        revealTime: Infinity,
      });
    });
  }

  targets.sort((a, b) => a.top - b.top || a.left - b.left);
  targets.forEach((t, idx) => {
    t.departAt = 90 + idx * 74;
  });

  const strays = [];
  const straySelectors = [
    'main section > div > div.border-b',
    'main article > div.mb-4',
    '.log-entry > span',
    '#ren-assistant-boot-host',
  ];
  for (const sel of straySelectors) {
    document.querySelectorAll(sel).forEach((el) => {
      if (seen.has(el)) return;
      for (const parent of seen) {
        if (parent.contains(el)) return;
      }
      strays.push(el);
    });
  }

  const belowFold = [];
  for (const sel of selectors) {
    document.querySelectorAll(sel).forEach((el) => {
      if (!seen.has(el)) belowFold.push(el);
    });
  }

  return { targets, strays, belowFold };
}

function sampleTypographyGrid(W, H, stepX, stepY, fontScale) {
  const off = document.createElement('canvas');
  off.width = Math.max(320, Math.round(W));
  off.height = Math.max(200, Math.round(H));
  const octx = off.getContext('2d');
  const fs = Math.max(
    54,
    Math.min(Math.round(W * fontScale), Math.round(H * 0.38), 240),
  );
  octx.clearRect(0, 0, off.width, off.height);
  octx.fillStyle = '#ffffff';
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.font = `700 ${fs}px "JetBrains Mono Variable", "JetBrains Mono", "Cascadia Code", Consolas, ui-monospace, monospace`;

  const chars = ['T', '0', '0', 'k', '1'];
  const spacing = fs * 0.78;
  const totalW = spacing * (chars.length - 1);
  const startX = off.width * 0.5 - totalW * 0.5;
  const cy = off.height * 0.48;
  chars.forEach((ch, idx) => {
    octx.fillText(ch, startX + idx * spacing, cy);
  });

  const data = octx.getImageData(0, 0, off.width, off.height).data;
  const pts = [];
  const cols = Math.floor(off.width / stepX);
  const rows = Math.floor(off.height / stepY);
  const ox = (off.width - cols * stepX) * 0.5;
  const oy = (off.height - rows * stepY) * 0.5;

  let minX = W;
  let maxX = 0;
  let minY = H;
  let maxY = 0;

  for (let r = 0; r < rows; r++) {
    const y = Math.round(oy + (r + 0.5) * stepY);
    for (let c = 0; c < cols; c++) {
      const x = Math.round(ox + (c + 0.5) * stepX);
      const alpha = data[(y * off.width + x) * 4 + 3];
      if (alpha > 110) {
        const lA = x >= stepX ? data[(y * off.width + (x - stepX)) * 4 + 3] : 0;
        const rA = x + stepX < off.width ? data[(y * off.width + (x + stepX)) * 4 + 3] : 0;
        const tA = y >= stepY ? data[((y - stepY) * off.width + x) * 4 + 3] : 0;
        const bA = y + stepY < off.height ? data[((y + stepY) * off.width + x) * 4 + 3] : 0;
        const isEdge = lA <= 110 || rA <= 110 || tA <= 110 || bA <= 110;
        pts.push({ x, y, r, c, isEdge });
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { pts, bounds: { minX, maxX, minY, maxY }, cols, rows, ox, oy };
}

function launchBoot(force, explicitMode) {
  if (
    !force &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    clearBootVeil();
    return;
  }

  let seen = false;
  try {
    seen = !!sessionStorage.getItem(STORAGE_KEY);
  } catch {}
  if (seen && !force) {
    clearBootVeil();
    return;
  }

  // 立刻推进代数并清空上一次动画遗留的所有清理定时器，彻底根除竞态！
  bootGen += 1;
  const myGen = bootGen;
  clearAllManagedTimers();

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const old = document.getElementById('senrizan-t00k1-boot');
  if (old) old.remove();

  // 先确保所有卡片处于干净静止位，量测出精确真实的 DOM 坐标
  clearAllBootAttrs();
  void document.body.offsetHeight;

  const W = window.innerWidth;
  const H = window.innerHeight;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const pal = getPalette();
  const modeIdx = pickMode(explicitMode);

  const { targets, strays, belowFold } = collectAssembleTargets(H);

  // 开启 fail-closed 全局隐身锁 + 逐块显式标记 hidden
  document.documentElement.dataset.bootActive = '1';
  for (const t of targets) {
    t.el.setAttribute('data-boot-assemble', 'hidden');
  }
  for (const el of strays) {
    el.setAttribute('data-boot-assemble', 'hidden');
  }
  for (const el of belowFold) {
    el.setAttribute('data-boot-assemble', 'hidden');
  }

  // 隐藏背景画布中央六边形，直到 #hero-morph-anchor 被真实拼出来才点亮
  window.__SENRIZAN_BOOT_HIDE_MORPH__ = true;

  const overlay = document.createElement('div');
  overlay.id = 'senrizan-t00k1-boot';
  overlay.dataset.bootMode = String(modeIdx);
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:10000;pointer-events:auto;cursor:pointer;overflow:hidden;';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;';
  overlay.appendChild(canvas);
  document.body.appendChild(overlay);

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    window.__SENRIZAN_BOOT_HIDE_MORPH__ = false;
    clearBootVeil();
    clearAllBootAttrs();
    overlay.remove();
    return;
  }

  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  let straysReleased = false;
  function releaseStrays() {
    if (straysReleased) return;
    straysReleased = true;
    strays.forEach((el) => el.setAttribute('data-boot-assemble', 'ready'));
    belowFold.forEach((el) => el.setAttribute('data-boot-assemble', 'ready'));
  }

  let allAssembledAt = Infinity;

  /**
   * 严格物理到达驱动：
   * - 首颗粒子/电路真正触边（au >= 0.96）才记下 firstHitAt 并开始勾出 1px 精密线框；
   * - 只有当 >=75% 的归属物质真实落地（au >= 0.98）或触边后线框已勾完 140ms 时，卡片本体才瞬间实体化！
   */
  function drawArrivedWireframes(at) {
    let revealedCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      if (tgt.firstHitAt === Infinity) continue;

      const sinceHit = at - tgt.firstHitAt;
      if (sinceHit < 0) continue;

      const threshold = Math.max(1, Math.ceil(tgt.assignedCount * 0.75));
      if (!tgt.revealed && (tgt.arrivedCount >= threshold || sinceHit >= 145)) {
        tgt.revealed = true;
        tgt.revealTime = at;
        tgt.el.setAttribute('data-boot-assemble', 'ready');
        if (tgt.isMorphAnchor) {
          window.__SENRIZAN_BOOT_HIDE_MORPH__ = false;
          if (typeof window.triggerSenrizanMorph === 'function') {
            window.triggerSenrizanMorph(0);
          }
        }
      }

      if (tgt.revealed) revealedCount++;

      const wireP = Math.min(1, sinceHit / 185);
      const fadeStart = tgt.revealed
        ? Math.max(200, tgt.revealTime - tgt.firstHitAt + 130)
        : 240;
      const fadeOut = sinceHit > fadeStart ? Math.max(0, 1 - (sinceHit - fadeStart) / 210) : 1;

      if (fadeOut > 0.01) {
        const { left, top, width, height } = tgt;
        const perim = 2 * (width + height);
        let rem = perim * easeOutQuint(wireP);

        ctx.strokeStyle = `rgba(${pal.ink},${((pal.isDark ? 0.76 : 0.88) * fadeOut).toFixed(3)})`;
        ctx.lineWidth = pal.isDark ? 1.15 : 1.4;
        ctx.beginPath();
        ctx.moveTo(left, top);
        if (rem > 0) {
          const s = Math.min(width, rem);
          ctx.lineTo(left + s, top);
          rem -= s;
        }
        if (rem > 0) {
          const s = Math.min(height, rem);
          ctx.lineTo(left + width, top + s);
          rem -= s;
        }
        if (rem > 0) {
          const s = Math.min(width, rem);
          ctx.lineTo(left + width - s, top + height);
          rem -= s;
        }
        if (rem > 0) {
          const s = Math.min(height, rem);
          ctx.lineTo(left, top + height - s);
        }
        ctx.stroke();
      }
    }

    if (targets.length === 0 || revealedCount >= targets.length) {
      releaseStrays();
      if (allAssembledAt === Infinity) {
        allAssembledAt = at;
      }
    }
  }

  // ================================================================
  // 方案 01：字符总线（裸等宽十六进制字符 + 90° 终端正交总线）
  // ================================================================
  function buildMode0() {
    const stepX = Math.max(9, Math.min(16, Math.round(W / 92)));
    const stepY = Math.max(12, Math.round(stepX * 1.28));
    const { pts } = sampleTypographyGrid(W, H, stepX, stepY, 0.205);

    const particles = pts.map((pt, idx) => {
      const side = (idx * 7 + pt.r * 3) % 4;
      let sx;
      let sy;
      let bendX;
      let bendY;
      if (side === 0) {
        sx = pt.x + ((idx % 5) - 2) * stepX * 6;
        sy = -24 - (idx % 7) * 18;
        bendX = sx;
        bendY = pt.y;
      } else if (side === 1) {
        sx = W + 24 + (idx % 7) * 18;
        sy = pt.y + ((idx % 5) - 2) * stepY * 4;
        bendX = pt.x;
        bendY = sy;
      } else if (side === 2) {
        sx = pt.x + ((idx % 5) - 2) * stepX * 6;
        sy = H + 24 + (idx % 7) * 18;
        bendX = sx;
        bendY = pt.y;
      } else {
        sx = -24 - (idx % 7) * 18;
        sy = pt.y + ((idx % 5) - 2) * stepY * 4;
        bendX = pt.x;
        bendY = sy;
      }

      let tgt = null;
      let dstX = pt.x;
      let dstY = pt.y;
      let assembleDelay = 90;
      if (targets.length > 0) {
        tgt = targets[idx % targets.length];
        tgt.assignedCount++;
        const edgePt = sampleCardEdge(tgt, idx);
        dstX = edgePt[0];
        dstY = edgePt[1];
        // 紧密成团出发（仅 0..24ms 微差），确保整波字节齐刷刷撞上卡片边缘
        assembleDelay = tgt.departAt + (idx % 4) * 8;
      } else {
        const ang = Math.atan2(pt.y - H * 0.5, pt.x - W * 0.5);
        dstX = pt.x + Math.cos(ang) * 420;
        dstY = pt.y + Math.sin(ang) * 420;
      }

      const horizFirst = idx % 2 === 0;
      const aBendX = horizFirst ? dstX : pt.x;
      const aBendY = horizFirst ? pt.y : dstY;

      return {
        sx,
        sy,
        bendX,
        bendY,
        tx: pt.x,
        ty: pt.y,
        aBendX,
        aBendY,
        dstX,
        dstY,
        tgt,
        arrived: false,
        isEdge: pt.isEdge,
        delay: (idx % 18) * 14 + Math.random() * 80,
        dur: 500 + Math.random() * 140,
        assembleDelay,
        assembleDur: 400 + (idx % 3) * 16,
        ch: HEX[Math.floor(Math.random() * 16)],
        finalCh: HEX[Math.floor(Math.random() * 16)],
        nextFlip: Math.random() * 60,
        idleTick: 960 + Math.random() * 2200,
      };
    });

    const LOCK = 820;
    const ASSEMBLE = 1740;
    const LAST = targets.length ? targets[targets.length - 1].departAt : 90;
    const MAX_END = ASSEMBLE + LAST + 1050;
    const fs = Math.max(9, Math.round(stepY * 0.88));

    return {
      LOCK,
      ASSEMBLE,
      MAX_END,
      render(t) {
        const veil = t < ASSEMBLE ? 1 : Math.max(0, 1 - (t - ASSEMBLE) / 210);
        if (veil > 0.005) {
          ctx.fillStyle = `rgba(${pal.bgRgb}, ${veil.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }

        ctx.font = `${pal.isDark ? 600 : 700} ${fs}px "JetBrains Mono Variable", "JetBrains Mono", Consolas, ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const atBase = t - ASSEMBLE;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (t < p.delay) continue;

          if (t < ASSEMBLE) {
            const u = Math.min(1, (t - p.delay) / p.dur);
            if (u < 1) {
              const k = easeOutQuint(u);
              const pos = evalOrtho(p.sx, p.sy, p.bendX, p.bendY, p.tx, p.ty, k);
              for (let g = 2; g >= 1; g--) {
                const gk = easeOutQuint(Math.max(0, u - g * 0.07));
                const gpos = evalOrtho(p.sx, p.sy, p.bendX, p.bendY, p.tx, p.ty, gk);
                ctx.fillStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${((pal.isDark ? 0.28 : 0.44) / g).toFixed(3)})`;
                ctx.fillText(HEX[(i + g * 5) % 16], gpos[0], gpos[1]);
              }
              if (t >= p.nextFlip) {
                p.ch = HEX[Math.floor(Math.random() * 16)];
                p.nextFlip = t + 45;
              }
              ctx.fillStyle = `rgba(${pal.hi}, ${pal.isDark ? 0.9 : 0.96})`;
              ctx.fillText(p.ch, pos[0], pos[1]);
            } else {
              let glyph = p.finalCh;
              let alpha = p.isEdge ? (pal.isDark ? 0.94 : 0.98) : (pal.isDark ? 0.64 : 0.8);
              if (t > p.idleTick && t < p.idleTick + 90) {
                glyph = HEX[(i + Math.floor(t / 30)) % 16];
                alpha = 1;
              }
              ctx.fillStyle =
                alpha === 1
                  ? `rgba(${pal.hi}, 0.98)`
                  : `rgba(${pal.ink},${alpha.toFixed(3)})`;
              ctx.fillText(glyph, p.tx, p.ty);
            }
          } else {
            const at = atBase - p.assembleDelay;
            if (at < 0) {
              ctx.fillStyle = `rgba(${pal.ink},${p.isEdge ? (pal.isDark ? 0.92 : 0.98) : (pal.isDark ? 0.62 : 0.78)})`;
              ctx.fillText(p.finalCh, p.tx, p.ty);
              continue;
            }
            const au = at / p.assembleDur;
            if (p.tgt) {
              if (au >= 0.96 && p.tgt.firstHitAt === Infinity) {
                p.tgt.firstHitAt = atBase;
              }
              if (!p.arrived && au >= 0.98) {
                p.arrived = true;
                p.tgt.arrivedCount++;
              }
            }
            if (au >= 1.1) continue;

            const cu = Math.min(1, au);
            const k = easeInOutCubic(cu);
            const pos = evalOrtho(p.tx, p.ty, p.aBendX, p.aBendY, p.dstX, p.dstY, k);
            const fade = au > 0.94 ? Math.max(0, 1 - (au - 0.94) / 0.16) : 1;

            const pk = easeInOutCubic(Math.max(0, cu - 0.14));
            const ppos = evalOrtho(p.tx, p.ty, p.aBendX, p.aBendY, p.dstX, p.dstY, pk);
            ctx.strokeStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${((pal.isDark ? 0.38 : 0.56) * fade).toFixed(3)})`;
            ctx.lineWidth = pal.isDark ? 1 : 1.25;
            ctx.beginPath();
            ctx.moveTo(ppos[0], ppos[1]);
            ctx.lineTo(pos[0], pos[1]);
            ctx.stroke();

            ctx.fillStyle = `rgba(${pal.hi},${((pal.isDark ? 0.9 : 0.96) * fade).toFixed(3)})`;
            ctx.fillText(p.finalCh, pos[0], pos[1]);
          }
        }

        if (t >= ASSEMBLE) {
          drawArrivedWireframes(atBase);
        }
      },
    };
  }

  // ================================================================
  // 方案 02：光纤字标（四向层流细丝 + 精致排印点刻 + 静谧呼吸光标）
  // ================================================================
  function buildMode1() {
    const step = Math.max(6, Math.min(11, Math.round(W / 138)));
    const { pts, bounds } = sampleTypographyGrid(W, H, step, step, 0.205);
    // 亮色模式下适当加密采样并加粗点径，防止浅底光晕“吞细点”
    const picked = pts.filter((pt, idx) => pt.isEdge || idx % (pal.isDark ? 3 : 2) === 0);

    const particles = picked.map((pt, idx) => {
      const dir = idx % 4;
      let sx;
      let sy;
      let cx1;
      let cy1;
      if (dir === 0) {
        sx = pt.x + (pt.x - W * 0.5) * 0.45;
        sy = -42 - (idx % 9) * 18;
        cx1 = sx;
        cy1 = pt.y * 0.45;
      } else if (dir === 1) {
        sx = W + 42 + (idx % 9) * 18;
        sy = pt.y + (pt.y - H * 0.5) * 0.35;
        cx1 = W * 0.78;
        cy1 = sy;
      } else if (dir === 2) {
        sx = pt.x + (pt.x - W * 0.5) * 0.45;
        sy = H + 42 + (idx % 9) * 18;
        cx1 = sx;
        cy1 = H - (H - pt.y) * 0.45;
      } else {
        sx = -42 - (idx % 9) * 18;
        sy = pt.y + (pt.y - H * 0.5) * 0.35;
        cx1 = W * 0.22;
        cy1 = sy;
      }

      let tgt = null;
      let dstX = pt.x;
      let dstY = pt.y;
      let assembleDelay = 90;
      if (targets.length > 0) {
        tgt = targets[idx % targets.length];
        tgt.assignedCount++;
        const edgePt = sampleCardEdge(tgt, idx);
        dstX = edgePt[0];
        dstY = edgePt[1];
        assembleDelay = tgt.departAt + (idx % 4) * 8;
      } else {
        const ang = Math.atan2(pt.y - H * 0.5, pt.x - W * 0.5);
        dstX = pt.x + Math.cos(ang) * 420;
        dstY = pt.y + Math.sin(ang) * 420;
      }

      const amx = (pt.x + dstX) * 0.5 + (dstY - pt.y) * 0.11;
      const amy = (pt.y + dstY) * 0.5 - (dstX - pt.x) * 0.11;

      return {
        sx,
        sy,
        cx1,
        cy1,
        tx: pt.x,
        ty: pt.y,
        amx,
        amy,
        dstX,
        dstY,
        tgt,
        arrived: false,
        isEdge: pt.isEdge,
        delay: dir * 55 + (pt.x / W) * 160,
        dur: 560 + (idx % 5) * 28,
        assembleDelay,
        assembleDur: 410 + (idx % 3) * 16,
        ch: HEX[idx % 16],
      };
    });

    const LOCK = 840;
    const ASSEMBLE = 1760;
    const LAST = targets.length ? targets[targets.length - 1].departAt : 90;
    const MAX_END = ASSEMBLE + LAST + 1060;

    return {
      LOCK,
      ASSEMBLE,
      MAX_END,
      render(t) {
        const veil = t < ASSEMBLE ? 1 : Math.max(0, 1 - (t - ASSEMBLE) / 210);
        if (veil > 0.005) {
          ctx.fillStyle = `rgba(${pal.bgRgb}, ${veil.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }

        ctx.font = `${pal.isDark ? 500 : 700} ${pal.isDark ? 9 : 10}px "JetBrains Mono Variable", Consolas, ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const atBase = t - ASSEMBLE;
        const dotEdgeSz = pal.isDark ? 2.5 : 3.6;
        const dotInnerSz = pal.isDark ? 1.7 : 2.6;
        const dotEdgeAlpha = pal.isDark ? 0.94 : 0.98;
        const dotInnerAlpha = pal.isDark ? 0.46 : 0.78;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (t < p.delay) continue;

          if (t < ASSEMBLE) {
            const u = Math.min(1, (t - p.delay) / p.dur);
            if (u < 1) {
              const k = easeOutExpo(u);
              const inv = 1 - k;
              const x = inv * inv * p.sx + 2 * inv * k * p.cx1 + k * k * p.tx;
              const y = inv * inv * p.sy + 2 * inv * k * p.cy1 + k * k * p.ty;

              const pk = easeOutExpo(Math.max(0, u - 0.16));
              const pinv = 1 - pk;
              const px = pinv * pinv * p.sx + 2 * pinv * pk * p.cx1 + pk * pk * p.tx;
              const py = pinv * pinv * p.sy + 2 * pinv * pk * p.cy1 + pk * pk * p.ty;

              ctx.strokeStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${((pal.isDark ? 0.45 : 0.68) * (1 - u * 0.42)).toFixed(3)})`;
              ctx.lineWidth = pal.isDark ? 1 : 1.3;
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(x, y);
              ctx.stroke();

              if (i % 4 === 0) {
                ctx.fillStyle = `rgba(${pal.hi}, ${pal.isDark ? 0.78 : 0.94})`;
                ctx.fillText(p.ch, x, y);
              } else {
                const hs = pal.isDark ? 2 : 2.8;
                ctx.fillStyle = `rgba(${pal.hi}, ${pal.isDark ? 0.85 : 0.95})`;
                ctx.fillRect(x - hs * 0.5, y - hs * 0.5, hs, hs);
              }
            } else {
              const sz = p.isEdge ? dotEdgeSz : dotInnerSz;
              ctx.fillStyle = `rgba(${pal.ink},${p.isEdge ? dotEdgeAlpha : dotInnerAlpha})`;
              ctx.fillRect(p.tx - sz * 0.5, p.ty - sz * 0.5, sz, sz);
            }
          } else {
            const at = atBase - p.assembleDelay;
            if (at < 0) {
              const sz = p.isEdge ? dotEdgeSz : dotInnerSz;
              ctx.fillStyle = `rgba(${pal.ink},${p.isEdge ? dotEdgeAlpha : dotInnerAlpha})`;
              ctx.fillRect(p.tx - sz * 0.5, p.ty - sz * 0.5, sz, sz);
              continue;
            }
            const au = at / p.assembleDur;
            if (p.tgt) {
              if (au >= 0.96 && p.tgt.firstHitAt === Infinity) {
                p.tgt.firstHitAt = atBase;
              }
              if (!p.arrived && au >= 0.98) {
                p.arrived = true;
                p.tgt.arrivedCount++;
              }
            }
            if (au >= 1.1) continue;

            const cu = Math.min(1, au);
            const k = easeInOutCubic(cu);
            const inv = 1 - k;
            const x = inv * inv * p.tx + 2 * inv * k * p.amx + k * k * p.dstX;
            const y = inv * inv * p.ty + 2 * inv * k * p.amy + k * k * p.dstY;
            const fade = au > 0.94 ? Math.max(0, 1 - (au - 0.94) / 0.16) : 1;

            const pk = easeInOutCubic(Math.max(0, cu - 0.18));
            const pinv = 1 - pk;
            const px = pinv * pinv * p.tx + 2 * pinv * pk * p.amx + pk * pk * p.dstX;
            const py = pinv * pinv * p.ty + 2 * pinv * pk * p.amy + pk * pk * p.dstY;

            ctx.strokeStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${((pal.isDark ? 0.46 : 0.68) * fade).toFixed(3)})`;
            ctx.lineWidth = pal.isDark ? 1 : 1.3;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(x, y);
            ctx.stroke();

            const hs = pal.isDark ? 2.2 : 3;
            ctx.fillStyle = `rgba(${pal.hi},${((pal.isDark ? 0.9 : 0.96) * fade).toFixed(3)})`;
            ctx.fillRect(x - hs * 0.5, y - hs * 0.5, hs, hs);
          }
        }

        if (t >= LOCK && t < ASSEMBLE) {
          const blink = Math.floor((t - LOCK) / 320) % 2 === 0;
          if (blink) {
            ctx.fillStyle = `rgba(${pal.ink},${pal.isDark ? 0.86 : 0.96})`;
            ctx.fillRect(bounds.maxX + 16, bounds.maxY - 6, 12, pal.isDark ? 2.5 : 3.2);
          }
        }

        if (t >= ASSEMBLE) {
          drawArrivedWireframes(atBase);
        }
      },
    };
  }

  // ================================================================
  // 方案 03：内存破译（静谧十六进制内存网 + 四向破译波 + 字节包编译）
  // ================================================================
  function buildMode2() {
    const stepX = Math.max(12, Math.min(20, Math.round(W / 74)));
    const stepY = Math.max(15, Math.round(stepX * 1.24));
    const { pts, cols, rows, ox, oy } = sampleTypographyGrid(W, H, stepX, stepY, 0.205);

    const maskSet = new Map();
    pts.forEach((pt, idx) => {
      maskSet.set(`${pt.r},${pt.c}`, { ...pt, idx });
    });

    const cx = cols * 0.5;
    const cy = rows * 0.5;
    const maxDist = Math.hypot(cx, cy) || 1;

    const grid = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hit = maskSet.get(`${r},${c}`);
        const x = ox + (c + 0.5) * stepX;
        const y = oy + (r + 0.5) * stepY;
        const dEdge = Math.min(c / cx, (cols - 1 - c) / cx, r / cy, (rows - 1 - r) / cy);
        grid.push({
          x,
          y,
          dEdge: Math.max(0, Math.min(1, dEdge)),
          ch: HEX[(r * 13 + c * 7) % 16],
          isGlyph: !!hit,
          isEdge: hit ? hit.isEdge : false,
          lockTime:
            460 +
            (Math.hypot(c - cx, r - cy) / (maxDist * 0.55)) * 280 +
            ((r + c) % 5) * 18,
        });
      }
    }

    const packets = pts.map((pt, idx) => {
      let tgt = null;
      let dstX = pt.x;
      let dstY = pt.y;
      let assembleDelay = 90;
      if (targets.length > 0) {
        tgt = targets[idx % targets.length];
        tgt.assignedCount++;
        const edgePt = sampleCardEdge(tgt, idx);
        dstX = edgePt[0];
        dstY = edgePt[1];
        assembleDelay = tgt.departAt + (idx % 4) * 8;
      } else {
        const ang = Math.atan2(pt.y - H * 0.5, pt.x - W * 0.5);
        dstX = pt.x + Math.cos(ang) * 420;
        dstY = pt.y + Math.sin(ang) * 420;
      }
      return {
        tx: pt.x,
        ty: pt.y,
        dstX,
        dstY,
        tgt,
        arrived: false,
        assembleDelay,
        assembleDur: 400 + (idx % 3) * 16,
        ch: HEX[(pt.r * 13 + pt.c * 7) % 16],
      };
    });

    const LOCK = 840;
    const ASSEMBLE = 1780;
    const LAST = targets.length ? targets[targets.length - 1].departAt : 90;
    const MAX_END = ASSEMBLE + LAST + 1060;
    const fs = Math.max(10, Math.round(stepY * 0.8));

    return {
      LOCK,
      ASSEMBLE,
      MAX_END,
      render(t) {
        const veil = t < ASSEMBLE ? 1 : Math.max(0, 1 - (t - ASSEMBLE) / 210);
        if (veil > 0.005) {
          ctx.fillStyle = `rgba(${pal.bgRgb}, ${veil.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }

        ctx.font = `${pal.isDark ? 600 : 700} ${fs}px "JetBrains Mono Variable", "JetBrains Mono", Consolas, ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (t < ASSEMBLE) {
          const waveP = Math.min(1.25, t / 680);
          const ambientFade = t < LOCK ? 1 : Math.max(0.18, 1 - (t - LOCK) / 420);

          for (let i = 0; i < grid.length; i++) {
            const cell = grid[i];
            const waveDelta = Math.abs(cell.dEdge - waveP);
            const onWave = waveDelta < 0.14 && t < 820;

            if (cell.isGlyph && t >= cell.lockTime) {
              const settle = Math.min(1, (t - cell.lockTime) / 140);
              const ch = settle < 1 ? HEX[(i + Math.floor(t / 35)) % 16] : cell.ch;
              const a = cell.isEdge ? (pal.isDark ? 0.94 : 0.98) : (pal.isDark ? 0.68 : 0.84);
              ctx.fillStyle =
                settle < 0.5
                  ? `rgba(${pal.hi}, ${pal.isDark ? 0.92 : 0.98})`
                  : `rgba(${pal.ink},${a.toFixed(3)})`;
              ctx.fillText(ch, cell.x, cell.y);
            } else if (onWave) {
              const inten = (1 - waveDelta / 0.14) * (pal.isDark ? 0.56 : 0.74);
              const ch = HEX[(i + Math.floor(t / 45)) % 16];
              ctx.fillStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${inten.toFixed(3)})`;
              ctx.fillText(ch, cell.x, cell.y);
            } else {
              const baseA = (pal.isDark ? 0.055 : 0.11) * ambientFade;
              if (baseA > 0.01) {
                ctx.fillStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${baseA.toFixed(3)})`;
                ctx.fillText(cell.ch, cell.x, cell.y);
              }
            }
          }
        } else {
          const atBase = t - ASSEMBLE;
          for (let i = 0; i < packets.length; i++) {
            const p = packets[i];
            const at = atBase - p.assembleDelay;
            if (at < 0) {
              ctx.fillStyle = `rgba(${pal.ink},${pal.isDark ? 0.84 : 0.94})`;
              ctx.fillText(p.ch, p.tx, p.ty);
              continue;
            }
            const au = at / p.assembleDur;
            if (p.tgt) {
              if (au >= 0.96 && p.tgt.firstHitAt === Infinity) {
                p.tgt.firstHitAt = atBase;
              }
              if (!p.arrived && au >= 0.98) {
                p.arrived = true;
                p.tgt.arrivedCount++;
              }
            }
            if (au >= 1.1) continue;

            const cu = Math.min(1, au);
            const k = easeInOutCubic(cu);
            const x = p.tx + (p.dstX - p.tx) * k;
            const y = p.ty + (p.dstY - p.ty) * k;
            const fade = au > 0.94 ? Math.max(0, 1 - (au - 0.94) / 0.16) : 1;

            ctx.fillStyle = `rgba(${pal.hi},${((pal.isDark ? 0.9 : 0.98) * fade).toFixed(3)})`;
            ctx.fillText(p.ch, x, y);
          }

          drawArrivedWireframes(atBase);
        }
      },
    };
  }

  // ================================================================
  // 方案 04：电路同源（45°/90° 精密走线与微小焊点，与 CyberCanvas 统一）
  // ================================================================
  function buildMode3() {
    const GLYPH_STROKES = {
      T: [
        [
          [0.0, 0.08],
          [0.08, 0.0],
          [0.92, 0.0],
          [1.0, 0.08],
        ],
        [
          [0.5, 0.0],
          [0.5, 1.45],
        ],
        [
          [0.36, 1.45],
          [0.64, 1.45],
        ],
      ],
      '0': [
        [
          [0.22, 0.0],
          [0.78, 0.0],
          [1.0, 0.22],
          [1.0, 1.23],
          [0.78, 1.45],
          [0.22, 1.45],
          [0.0, 1.23],
          [0.0, 0.22],
          [0.22, 0.0],
        ],
        [
          [0.2, 1.12],
          [0.8, 0.33],
        ],
      ],
      k: [
        [
          [0.14, 0.0],
          [0.14, 1.45],
        ],
        [
          [0.92, 0.42],
          [0.34, 0.92],
          [0.14, 0.92],
        ],
        [
          [0.44, 0.84],
          [0.96, 1.45],
        ],
      ],
      '1': [
        [
          [0.2, 0.28],
          [0.48, 0.0],
          [0.52, 0.0],
          [0.52, 1.45],
        ],
        [
          [0.18, 1.45],
          [0.88, 1.45],
        ],
      ],
    };

    const WORD = ['T', '0', '0', 'k', '1'];
    const gh = Math.max(72, Math.min(H * 0.28, W * 0.14, 210));
    const gw = gh / 1.45;
    const gap = gw * 0.42;
    const totalW = WORD.length * gw + (WORD.length - 1) * gap;
    const ox = (W - totalW) * 0.5;
    const oy = (H - gh) * 0.48;

    const strokes = [];
    const nodes = [];
    let sIdx = 0;

    WORD.forEach((ch, wi) => {
      const lx = ox + wi * (gw + gap);
      GLYPH_STROKES[ch].forEach((poly) => {
        const pts = poly.map(([px, py]) => [lx + px * gw, oy + py * gh]);
        const [sx0, sy0] = pts[0];
        const dir = (wi + sIdx) % 4;
        let feed;
        if (dir === 0) {
          const bendY = sy0 - 34 - (sIdx % 3) * 18;
          feed = [
            [sx0 - 34, -14],
            [sx0 - 34, bendY - 34],
            [sx0, bendY],
            [sx0, sy0],
          ];
        } else if (dir === 1) {
          const bendX = sx0 + 34 + (sIdx % 3) * 18;
          feed = [
            [W + 14, sy0 - 34],
            [bendX + 34, sy0 - 34],
            [bendX, sy0],
            [sx0, sy0],
          ];
        } else if (dir === 2) {
          const bendY = sy0 + 34 + (sIdx % 3) * 18;
          feed = [
            [sx0 + 34, H + 14],
            [sx0 + 34, bendY + 34],
            [sx0, bendY],
            [sx0, sy0],
          ];
        } else {
          const bendX = sx0 - 34 - (sIdx % 3) * 18;
          feed = [
            [-14, sy0 + 34],
            [bendX - 34, sy0 + 34],
            [bendX, sy0],
            [sx0, sy0],
          ];
        }

        strokes.push({
          pts,
          feed,
          delay: wi * 55 + (sIdx % 3) * 35,
          feedDur: 420,
          drawDur: 340,
          retractDelay: 90 + (sIdx % 4) * 32,
          tag: `${HEX[(sIdx * 5) % 16]}${HEX[(wi * 7 + sIdx) % 16]}`.toUpperCase(),
        });
        nodes.push(pts[0], pts[pts.length - 1]);
        sIdx++;
      });
    });

    // 每张真实卡片分配 3 条从 T00k1 端点延伸出去的 45°/90° 焊线，集束焊接拼出主体
    const outTraces = [];
    targets.forEach((tgt, ti) => {
      const tracePerTarget = 3;
      tgt.assignedCount = tracePerTarget;
      for (let k = 0; k < tracePerTarget; k++) {
        const anchor = nodes[(ti * 3 + k * 5) % nodes.length] || [W * 0.5, H * 0.48];
        const [dx, dy] = sampleCardEdge(tgt, ti * 7 + k * 3);
        const midX = anchor[0] + (dx - anchor[0]) * (0.42 + k * 0.08);
        const jog = Math.min(28, Math.abs(dy - anchor[1]) * 0.35, Math.abs(dx - anchor[0]) * 0.35);
        const sy = dy >= anchor[1] ? 1 : -1;
        const sx = dx >= anchor[0] ? 1 : -1;
        const outFeed =
          jog > 6
            ? [
                [anchor[0], anchor[1]],
                [midX - sx * jog, anchor[1]],
                [midX, anchor[1] + sy * jog],
                [midX, dy - sy * jog],
                [midX + sx * jog, dy],
                [dx, dy],
              ]
            : [
                [anchor[0], anchor[1]],
                [midX, anchor[1]],
                [midX, dy],
                [dx, dy],
              ];

        outTraces.push({
          tgt,
          outFeed,
          arrived: false,
          assembleDelay: tgt.departAt + k * 14,
          assembleDur: 410 + k * 14,
        });
      }
    });

    function polyLength(pts) {
      let len = 0;
      for (let i = 1; i < pts.length; i++) {
        len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
      return len || 1;
    }

    function drawSubPolyline(pts, p0, p1) {
      if (p1 <= p0) return null;
      const total = polyLength(pts);
      const d0 = p0 * total;
      const d1 = p1 * total;
      let acc = 0;
      let started = false;
      let head = pts[0];

      ctx.beginPath();
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0];
        const ay = pts[i - 1][1];
        const bx = pts[i][0];
        const by = pts[i][1];
        const seg = Math.hypot(bx - ax, by - ay) || 0.001;
        const s0 = acc;
        const s1 = acc + seg;

        if (s1 >= d0 && s0 <= d1) {
          const t0 = Math.max(0, (d0 - s0) / seg);
          const t1 = Math.min(1, (d1 - s0) / seg);
          const x0 = ax + (bx - ax) * t0;
          const y0 = ay + (by - ay) * t0;
          const x1 = ax + (bx - ax) * t1;
          const y1 = ay + (by - ay) * t1;
          if (!started) {
            ctx.moveTo(x0, y0);
            started = true;
          }
          ctx.lineTo(x1, y1);
          head = [x1, y1];
        }
        acc = s1;
      }
      ctx.stroke();
      return head;
    }

    const LOCK = 880;
    const ASSEMBLE = 1800;
    const LAST = targets.length ? targets[targets.length - 1].departAt : 90;
    const MAX_END = ASSEMBLE + LAST + 1080;

    return {
      LOCK,
      ASSEMBLE,
      MAX_END,
      render(t) {
        const veil = t < ASSEMBLE ? 1 : Math.max(0, 1 - (t - ASSEMBLE) / 210);
        if (veil > 0.005) {
          ctx.fillStyle = `rgba(${pal.bgRgb}, ${veil.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }

        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.font = `${pal.isDark ? 600 : 700} 10px "JetBrains Mono Variable", Consolas, ui-monospace, monospace`;

        const atBase = t - ASSEMBLE;
        const mainLW = pal.isDark ? 2.4 : 2.9;
        const feedLW = pal.isDark ? 1.2 : 1.5;

        for (let i = 0; i < strokes.length; i++) {
          const s = strokes[i];
          if (t < s.delay) continue;

          if (t < ASSEMBLE) {
            const lt = t - s.delay;
            const fp = Math.min(1, lt / s.feedDur);
            const tailStart = Math.max(0, (lt - 180) / (s.feedDur + 120));
            if (tailStart < 1) {
              ctx.strokeStyle = `rgba(${pal.ar},${pal.ag},${pal.ab},${((pal.isDark ? 0.48 : 0.68) * (1 - tailStart)).toFixed(3)})`;
              ctx.lineWidth = feedLW;
              const head = drawSubPolyline(s.feed, easeOutQuint(tailStart), easeOutExpo(fp));
              if (head && fp < 0.96) {
                ctx.fillStyle = `rgba(${pal.hi}, ${pal.isDark ? 0.84 : 0.96})`;
                ctx.fillRect(head[0] - 1.5, head[1] - 1.5, 3, 3);
                ctx.fillText(s.tag, head[0] + 7, head[1] - 5);
              }
            }

            const drawStart = s.feedDur * 0.52;
            if (lt >= drawStart) {
              const dp = Math.min(1, (lt - drawStart) / s.drawDur);
              const k = easeOutQuint(dp);
              ctx.strokeStyle = `rgba(${pal.ink},${pal.isDark ? 0.94 : 0.98})`;
              ctx.lineWidth = mainLW;
              const head = drawSubPolyline(s.pts, 0, k);
              if (head && dp < 1) {
                ctx.fillStyle = `rgba(${pal.hi}, 0.96)`;
                ctx.fillRect(head[0] - 2, head[1] - 2, 4, 4);
              }
              if (dp >= 1 && t >= LOCK) {
                const pulseP = ((t - LOCK) * 0.0011 + i * 0.23) % 1;
                ctx.strokeStyle = `rgba(${pal.hi}, ${pal.isDark ? 0.65 : 0.82})`;
                ctx.lineWidth = mainLW;
                drawSubPolyline(s.pts, Math.max(0, pulseP - 0.08), pulseP);
              }
            }
          } else {
            const rt = atBase - s.retractDelay;
            if (rt < 0) {
              ctx.strokeStyle = `rgba(${pal.ink},${pal.isDark ? 0.92 : 0.98})`;
              ctx.lineWidth = mainLW;
              drawSubPolyline(s.pts, 0, 1);
            } else {
              const retract = Math.min(1, rt / 260);
              if (retract < 1) {
                ctx.strokeStyle = `rgba(${pal.ink},${((pal.isDark ? 0.9 : 0.96) * (1 - retract)).toFixed(3)})`;
                ctx.lineWidth = mainLW;
                drawSubPolyline(s.pts, easeInOutCubic(retract), 1);
              }
            }
          }
        }

        if (t >= ASSEMBLE) {
          for (let i = 0; i < outTraces.length; i++) {
            const tr = outTraces[i];
            const at = atBase - tr.assembleDelay;
            if (at < 0) continue;
            const op = at / tr.assembleDur;
            if (op >= 0.96 && tr.tgt.firstHitAt === Infinity) {
              tr.tgt.firstHitAt = atBase;
            }
            if (!tr.arrived && op >= 0.98) {
              tr.arrived = true;
              tr.tgt.arrivedCount++;
            }
            if (op >= 1.18) continue;

            const headP = easeInOutCubic(Math.min(1, op));
            const tailP = easeInOutCubic(Math.max(0, (op - 0.34) / 0.84));
            const fade = op > 0.92 ? Math.max(0, 1 - (op - 0.92) / 0.26) : 1;
            ctx.strokeStyle = `rgba(${pal.ink},${((pal.isDark ? 0.78 : 0.88) * fade).toFixed(3)})`;
            ctx.lineWidth = pal.isDark ? 1.3 : 1.6;
            const head = drawSubPolyline(tr.outFeed, tailP, headP);
            if (head && fade > 0.1) {
              ctx.fillStyle = `rgba(${pal.hi},${((pal.isDark ? 0.92 : 0.98) * fade).toFixed(3)})`;
              ctx.fillRect(head[0] - 1.6, head[1] - 1.6, 3.2, 3.2);
            }
          }

          drawArrivedWireframes(atBase);
        }

        if (t >= LOCK * 0.85 && t < ASSEMBLE + 220) {
          const na =
            t < ASSEMBLE + 90
              ? Math.min(1, (t - LOCK * 0.85) / 180)
              : Math.max(0, 1 - (t - (ASSEMBLE + 90)) / 130);
          ctx.strokeStyle = `rgba(${pal.ink},${((pal.isDark ? 0.72 : 0.9) * na).toFixed(3)})`;
          ctx.fillStyle = pal.bg;
          ctx.lineWidth = pal.isDark ? 1.2 : 1.5;
          for (let i = 0; i < nodes.length; i++) {
            const [nx, ny] = nodes[i];
            ctx.beginPath();
            ctx.arc(nx, ny, pal.isDark ? 2.6 : 3.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      },
    };
  }

  const scene =
    modeIdx === 0
      ? buildMode0()
      : modeIdx === 1
        ? buildMode1()
        : modeIdx === 2
          ? buildMode2()
          : buildMode3();

  let start = performance.now();
  let rafId = 0;
  let stopped = false;

  function revealAllImmediate() {
    window.__SENRIZAN_BOOT_HIDE_MORPH__ = false;
    const allEls = [...targets.map((t) => t.el), ...strays, ...belowFold];
    allEls.forEach((el) => {
      el.setAttribute('data-boot-assemble', 'ready');
    });
    // 统一受代数 bootGen 管控，若期间用户再次重播，旧定时清理会被立刻取消！
    scheduleManaged(
      () => {
        clearAllBootAttrs();
      },
      360,
      myGen,
    );
  }

  function finish(immediate) {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('astro:before-preparation', onRouteAway);
    try {
      sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {}
    revealAllImmediate();
    if (immediate) {
      overlay.remove();
    } else {
      overlay.style.transition = 'opacity 0.22s ease';
      overlay.style.opacity = '0';
      overlay.style.pointerEvents = 'none';
      scheduleManaged(() => overlay.remove(), 240, myGen);
    }
  }

  function jumpToAssembleOrSkip() {
    if (stopped) return;
    const elapsed = performance.now() - start;
    if (elapsed < scene.ASSEMBLE) {
      start = performance.now() - scene.ASSEMBLE;
      return;
    }
    finish(true);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      finish(true);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      jumpToAssembleOrSkip();
    }
  }

  function onRouteAway() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  }

  activeCleanup = () => {
    stopped = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('astro:before-preparation', onRouteAway);
    window.__SENRIZAN_BOOT_HIDE_MORPH__ = false;
    clearBootVeil();
    clearAllBootAttrs();
    overlay.remove();
  };

  overlay.addEventListener('click', jumpToAssembleOrSkip);
  window.addEventListener('keydown', onKey);
  document.addEventListener('astro:before-preparation', onRouteAway);

  function frame(now) {
    if (stopped || myGen !== bootGen) return;
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    scene.render(t);

    const atBase = t - scene.ASSEMBLE;
    const settledAfterAll =
      allAssembledAt !== Infinity && atBase >= allAssembledAt + 340;

    if (!settledAfterAll && t < scene.MAX_END) {
      rafId = requestAnimationFrame(frame);
    } else {
      finish(false);
    }
  }

  // 同步绘制第 0 帧遮罩底色后再释放 head 级 data-boot-veil，做到 0 帧空窗无缝接棒
  ctx.clearRect(0, 0, W, H);
  scene.render(0);
  clearBootVeil();

  rafId = requestAnimationFrame(frame);
}

export { launchBoot, clearBootVeil, clearAllBootAttrs };
