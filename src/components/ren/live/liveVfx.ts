/**
 * Native 60/120fps HiDPI Canvas 2D vector VFX helpers.
 * All coordinates are specified in logical 328x300 VFX space and scaled smoothly to screen pixels.
 */

export const VFX_OX = 159.12;
export const VFX_OY = 262.08;
export const VFX_HCX = VFX_OX - 10;

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

export function withVfxSpace(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  vfxScale: number,
  fn: () => void
): void {
  ctx.save();
  ctx.translate(originX - VFX_OX * vfxScale, originY - VFX_OY * vfxScale);
  ctx.scale(vfxScale, vfxScale);
  fn();
  ctx.restore();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, rOuter: number, rInner: number, ang: number,
  fillRgb: [number, number, number], outRgb: [number, number, number], alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = ang + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = cx + r * Math.cos(a);
    const py = cy + r * Math.sin(a);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(fillRgb[0], fillRgb[1], fillRgb[2], alpha);
  ctx.strokeStyle = rgba(outRgb[0], outRgb[1], outRgb[2], alpha);
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, rInner * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = rgba(255, 255, 235, alpha);
  ctx.fill();
  ctx.restore();
}

export function drawSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number, rgb: [number, number, number], alpha: number
): void {
  if (alpha <= 0.02 || r <= 0.3) return;
  const ir = r * 0.24;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + ir, cy - ir);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx + ir, cy + ir);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - ir, cy + ir);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx - ir, cy - ir);
  ctx.closePath();
  ctx.fillStyle = rgba(rgb[0], rgb[1], rgb[2], alpha);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, ir * 0.9, 0, Math.PI * 2);
  ctx.fillStyle = rgba(255, 255, 255, alpha);
  ctx.fill();
  ctx.restore();
}

export function drawHeart(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, size: number, ang: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const t = (i * Math.PI * 2) / 24;
    const hx = (16 * Math.sin(t) ** 3) * (size / 18);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * (size / 18);
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(255, 118, 168, alpha);
  ctx.strokeStyle = rgba(255, 232, 242, alpha * 0.9);
  ctx.lineWidth = 1.2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawClover(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, radius: number, ang: number, alpha: number, goldTint = false
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const fill = goldTint ? rgba(136, 235, 152, alpha) : rgba(72, 212, 134, alpha);
  const out = goldTint ? rgba(52, 146, 84, alpha) : rgba(28, 128, 76, alpha);
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 2);
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.56, radius * 0.36, radius * 0.54, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.strokeStyle = out;
    ctx.lineWidth = 1.1;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = rgba(226, 255, 234, alpha);
  ctx.fill();
  ctx.restore();
}

export function drawBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, radius: number, ang: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 2);
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.55, radius * 0.35, radius * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = rgba(248, 252, 255, alpha);
    ctx.strokeStyle = rgba(132, 178, 224, alpha * 0.9);
    ctx.lineWidth = 1.0;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = rgba(255, 230, 140, alpha);
  ctx.fill();
  ctx.restore();
}

export function drawMusicNote(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, size: number, doubleNote: boolean, rgb: [number, number, number], alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  const fill = rgba(rgb[0], rgb[1], rgb[2], alpha);
  const rim = rgba(255, 255, 255, alpha * 0.92);
  const drawHead = (x: number, y: number) => {
    ctx.beginPath();
    ctx.ellipse(x, y, size * 0.44, size * 0.32, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
  };
  ctx.lineCap = "round";
  if (doubleNote) {
    const x1 = cx - size * 0.55;
    const x2 = cx + size * 0.55;
    const y1 = cy + size * 0.28;
    const y2 = cy + size * 0.1;
    const topY = cy - size * 1.15;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(x1 + size * 0.34, y1);
    ctx.lineTo(x1 + size * 0.34, topY + size * 0.15);
    ctx.lineTo(x2 + size * 0.34, topY);
    ctx.lineTo(x2 + size * 0.34, y2);
    ctx.stroke();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2.0;
    ctx.stroke();
    drawHead(x1, y1);
    drawHead(x2, y2);
  } else {
    const sx = cx + size * 0.34;
    const topY = cy - size * 1.15;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(sx, cy);
    ctx.lineTo(sx, topY);
    ctx.quadraticCurveTo(sx + size * 0.72, topY + size * 0.2, sx + size * 0.45, topY + size * 0.68);
    ctx.stroke();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2.0;
    ctx.stroke();
    drawHead(cx, cy);
  }
  ctx.restore();
}

export function drawSweatdrop(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, size: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 1.1);
  ctx.bezierCurveTo(cx + size * 0.75, cy - size * 0.15, cx + size * 0.68, cy + size * 0.9, cx, cy + size * 0.9);
  ctx.bezierCurveTo(cx - size * 0.68, cy + size * 0.9, cx - size * 0.75, cy - size * 0.15, cx, cy - size * 1.1);
  ctx.fillStyle = rgba(132, 210, 255, alpha);
  ctx.strokeStyle = rgba(255, 255, 255, alpha * 0.92);
  ctx.lineWidth = 1.4;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - size * 0.2, cy + size * 0.25, size * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = rgba(255, 255, 255, alpha * 0.9);
  ctx.fill();
  ctx.restore();
}

export function drawZzz(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, size: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  const w = size * 0.52;
  const h = size * 0.62;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - w, cy - h);
  ctx.lineTo(cx + w, cy - h);
  ctx.lineTo(cx - w, cy + h);
  ctx.lineTo(cx + w, cy + h);
  ctx.strokeStyle = rgba(255, 255, 255, alpha * 0.92);
  ctx.lineWidth = Math.max(3, size * 0.24 + 2.4);
  ctx.stroke();
  ctx.strokeStyle = rgba(138, 126, 232, alpha);
  ctx.lineWidth = Math.max(1.8, size * 0.24);
  ctx.stroke();
  ctx.restore();
}

export function drawExclaim(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, size: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.lineCap = "round";
  const lw = Math.max(2.6, size * 0.34);
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.95);
  ctx.lineTo(cx, cy + size * 0.25);
  ctx.strokeStyle = rgba(255, 255, 255, alpha);
  ctx.lineWidth = lw + 2.6;
  ctx.stroke();
  ctx.strokeStyle = rgba(255, 178, 42, alpha);
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.78, size * 0.24 + 1.2, 0, Math.PI * 2);
  ctx.fillStyle = rgba(255, 255, 255, alpha);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.78, size * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = rgba(255, 178, 42, alpha);
  ctx.fill();
  ctx.restore();
}

export function drawTeacup(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, scale: number, steamPhase: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  const r = 11.5 * scale;
  const rim = rgba(32, 98, 82, alpha);
  ctx.save();
  // Handle
  ctx.beginPath();
  ctx.arc(cx + r * 0.96, cy + r * 0.1, r * 0.42, -1.1, 1.3);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Saucer
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.8, r * 1.28, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(196, 238, 224, alpha);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();
  // Cup body
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.05, r, 0, Math.PI);
  ctx.lineTo(cx - r, cy - r * 0.42);
  ctx.lineTo(cx + r, cy - r * 0.42);
  ctx.closePath();
  ctx.fillStyle = rgba(226, 250, 242, alpha);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.8;
  ctx.fill();
  ctx.stroke();
  // Tea surface
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.41, r, r * 0.25, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(76, 192, 146, alpha);
  ctx.fill();
  ctx.stroke();
  // Rising gentle steam (crisp in both light & dark themes)
  ctx.lineCap = "round";
  for (let k = 0; k < 2; k++) {
    const u = (steamPhase + k * 0.5) % 1;
    const sa = alpha * 0.92 * Math.sin(u * Math.PI);
    if (sa <= 0.02) continue;
    const sx0 = cx + (-0.36 + 0.72 * k) * r;
    ctx.beginPath();
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const px = sx0 + Math.sin(u * 6 + t * 2.8 + k) * 3.4;
      const py = cy - r * 0.72 - (u * 18 + t * 12);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(72, 162, 142, sa * 0.78);
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = rgba(255, 255, 255, sa);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawNotebookBulb(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, bob: number, bulbU: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  const y = cy + bob;
  const w = 15;
  const h = 11.5;
  ctx.save();
  ctx.fillStyle = rgba(250, 253, 252, alpha);
  ctx.strokeStyle = rgba(74, 152, 134, alpha);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - w, y - h * 0.72);
  ctx.lineTo(cx, y - h * 0.52);
  ctx.lineTo(cx, y + h * 0.72);
  ctx.lineTo(cx - w, y + h * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + w, y - h * 0.72);
  ctx.lineTo(cx, y - h * 0.52);
  ctx.lineTo(cx, y + h * 0.72);
  ctx.lineTo(cx + w, y + h * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = rgba(96, 136, 148, alpha);
  ctx.lineWidth = 1.1;
  for (const row of [-0.28, 0.04, 0.34]) {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.76, y + h * (row - 0.06));
    ctx.lineTo(cx - w * 0.22, y + h * (row + 0.04));
    ctx.moveTo(cx + w * 0.22, y + h * (row + 0.04));
    ctx.lineTo(cx + w * 0.76, y + h * (row - 0.06));
    ctx.stroke();
  }
  if (bulbU > 0.02) {
    const ba = Math.sin(Math.min(1, bulbU) * Math.PI);
    const bx = cx - 2;
    // Float cleanly above Ren's silver crown (crown ≈ oy - 196, notebook cy ≈ oy - 110) so it never covers her face
    const by = cy - (112 + 8 * bulbU);
    const br = 7.2;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = rgba(255, 236, 112, ba);
    ctx.strokeStyle = rgba(224, 152, 24, ba);
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(156, 168, 184, ba);
    ctx.fillRect(bx - br * 0.36, by + br * 0.78, br * 0.72, br * 0.46);
    ctx.strokeStyle = rgba(255, 214, 68, ba);
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(bx + br * 1.28 * Math.cos(ang), by + br * 1.28 * Math.sin(ang));
      ctx.lineTo(bx + br * 1.75 * Math.cos(ang), by + br * 1.75 * Math.sin(ang));
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawMagicArc(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, radius: number, startRad: number, sweepRad: number, alpha: number
): void {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startRad, startRad + sweepRad);
  ctx.strokeStyle = rgba(104, 218, 255, alpha * 0.55);
  ctx.lineWidth = 5.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startRad + 0.25, startRad + sweepRad);
  ctx.strokeStyle = rgba(224, 252, 255, alpha);
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
}

export function drawShootingStar(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number, u: number,
  rgb: [number, number, number], alpha: number
): void {
  if (alpha <= 0.02 || u <= 0 || u >= 1) return;
  const headU = Math.min(1, u);
  const tailU = Math.max(0, u - 0.36);
  const hx = x0 + (x1 - x0) * headU;
  const hy = y0 + (y1 - y0) * headU;
  const tx = x0 + (x1 - x0) * tailU;
  const ty = y0 + (y1 - y0) * tailU;

  ctx.save();
  ctx.lineCap = "round";
  const grad = ctx.createLinearGradient(tx, ty, hx, hy);
  grad.addColorStop(0, rgba(rgb[0], rgb[1], rgb[2], 0));
  grad.addColorStop(0.55, rgba(rgb[0], rgb[1], rgb[2], alpha * 0.52));
  grad.addColorStop(1, rgba(255, 252, 236, alpha));

  // Soft outer glow trail
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(hx, hy);
  ctx.strokeStyle = grad;
  ctx.lineWidth = 4.2;
  ctx.stroke();

  // Crisp bright meteor core
  ctx.beginPath();
  ctx.moveTo(tx + (hx - tx) * 0.3, ty + (hy - ty) * 0.3);
  ctx.lineTo(hx, hy);
  ctx.strokeStyle = rgba(255, 255, 255, alpha * 0.92);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Delicate 4-point starlight head (distinct from cartoon dizzy 5-point stars!)
  drawSparkle(ctx, hx, hy, 7.6 * Math.sin(u * Math.PI) + 2.2, rgb, alpha);
  ctx.restore();
}

export function drawFallingPetal(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, size: number, ang: number, tumble: number,
  paleWhite: boolean, alpha: number
): void {
  if (alpha <= 0.02) return;
  // Smooth 3D fluttering squash as the petal tumbles in the breeze
  const squash = 0.34 + 0.66 * Math.abs(Math.cos(tumble));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.scale(1, squash);

  const grad = ctx.createRadialGradient(-size * 0.15, -size * 0.15, size * 0.08, 0, 0, size);
  if (paleWhite) {
    grad.addColorStop(0, rgba(255, 255, 255, alpha));
    grad.addColorStop(0.65, rgba(255, 230, 240, alpha));
    grad.addColorStop(1, rgba(245, 186, 212, alpha));
  } else {
    grad.addColorStop(0, rgba(255, 240, 246, alpha));
    grad.addColorStop(0.55, rgba(255, 178, 208, alpha));
    grad.addColorStop(1, rgba(238, 126, 168, alpha));
  }

  // Classic notched sakura/flower petal silhouette
  ctx.beginPath();
  ctx.moveTo(0, size * 0.82);
  ctx.bezierCurveTo(size * 0.78, size * 0.36, size * 0.86, -size * 0.56, size * 0.24, -size * 0.86);
  ctx.lineTo(0, -size * 0.52);
  ctx.lineTo(-size * 0.24, -size * 0.86);
  ctx.bezierCurveTo(-size * 0.86, -size * 0.56, -size * 0.78, size * 0.36, 0, size * 0.82);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.strokeStyle = paleWhite ? rgba(212, 146, 176, alpha * 0.78) : rgba(214, 104, 146, alpha * 0.82);
  ctx.lineWidth = 0.9;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
