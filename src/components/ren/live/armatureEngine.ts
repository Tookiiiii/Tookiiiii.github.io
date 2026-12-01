/**
 * Pure TypeScript 60/120fps Cocos2d-x Armature real-time skeletal runtime & HiDPI Canvas 2D renderer.
 * Mathematically isomorphic to offline render_ren.py, with real-time bone crossfading, tinting & additive blend.
 */

export type RigId = "r" | "s" | "m" | "d";

export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fw: number;
  fh: number;
  ow: number;
  oh: number;
  ox: number;
  oy: number;
}

export interface DisplayData {
  n: string;
  px?: number;
  py?: number;
  x?: number;
  y?: number;
  cX?: number;
  cY?: number;
  kX?: number;
  kY?: number;
}

export interface BoneData {
  n: string;
  i: number;
  p?: string;
  z?: number;
  dI?: number;
  x?: number;
  y?: number;
  cX?: number;
  cY?: number;
  kX?: number;
  kY?: number;
  d?: (DisplayData | null)[];
}

export interface CompactKeyframe {
  fi: number;
  dI: number;
  x?: number;
  y?: number;
  cX?: number;
  cY?: number;
  kX?: number;
  kY?: number;
  z?: number;
  twE?: number;
  tw?: number;
  bs?: number;
  bd?: number;
  c?: [number, number, number, number];
}

export interface MovementData {
  dr: number;
  b: Record<string, CompactKeyframe[]>;
}

export interface RigJson {
  id: RigId;
  v: number;
  atlas: string;
  atlasScale: number;
  frames: Record<string, FrameRect>;
  bones: BoneData[];
  movs: Record<string, MovementData>;
}

export interface LoadedRig {
  id: RigId;
  version: number;
  atlasScale: number;
  image: HTMLImageElement;
  frames: Record<string, FrameRect>;
  bones: BoneData[];
  boneMap: Map<string, BoneData>;
  topoOrder: BoneData[];
  movs: Record<string, MovementData>;
}

export interface TweenState {
  dI: number;
  x: number;
  y: number;
  cX: number;
  cY: number;
  kX: number;
  kY: number;
  z: number;
  bdSrc: number;
  bdDst: number;
  a: number;
  r: number;
  g: number;
  b: number;
}

export interface BoneOverride {
  dx?: number;
  dy?: number;
  scx?: number;
  scy?: number;
  dkx?: number;
  dky?: number;
  dI?: number;
  alphaMul?: number;
}

export interface DrawItem {
  bone: string;
  boneIdx: number;
  zOrder: number;
  frameName: string;
  /** 2x3 affine matrix in Armature Y-up space: [m00, m01, m02, m10, m11, m12] */
  m00: number;
  m01: number;
  m02: number;
  m10: number;
  m11: number;
  m12: number;
  a: number;
  r: number;
  g: number;
  b: number;
  additive: boolean;
}

export function smoothstep(x: number): number {
  const c = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return c * c * (3 - 2 * c);
}

function easeValue(twE: number, t: number): number {
  if (twE <= 0) return t;
  switch (twE) {
    case 1: return 1 - Math.cos(t * Math.PI * 0.5);
    case 2: return Math.sin(t * Math.PI * 0.5);
    case 3: return -0.5 * (Math.cos(Math.PI * t) - 1);
    case 4: return t * t;
    case 5: return -t * (t - 2);
    case 6: { const t2 = t * 2; return t2 < 1 ? 0.5 * t2 * t2 : -0.5 * ((t2 - 1) * (t2 - 3) - 1); }
    case 7: return t * t * t;
    case 8: { const t1 = t - 1; return t1 * t1 * t1 + 1; }
    case 9: { const t2 = t * 2; return t2 < 1 ? 0.5 * t2 * t2 * t2 : 0.5 * ((t2 - 2) ** 3 + 2); }
    case 10: return t ** 4;
    case 11: return -((t - 1) ** 4 - 1);
    case 12: { const t2 = t * 2; return t2 < 1 ? 0.5 * t2 ** 4 : -0.5 * ((t2 - 2) ** 4 - 2); }
    case 13: return t ** 5;
    case 14: return (t - 1) ** 5 + 1;
    case 15: { const t2 = t * 2; return t2 < 1 ? 0.5 * t2 ** 5 : 0.5 * ((t2 - 2) ** 5 + 2); }
    case 16: return t === 0 ? 0 : 2 ** (10 * (t - 1));
    case 17: return t === 1 ? 1 : -(2 ** (-10 * t)) + 1;
    case 18: {
      if (t === 0 || t === 1) return t;
      const t2 = t * 2;
      return t2 < 1 ? 0.5 * 2 ** (10 * (t2 - 1)) : 0.5 * (-(2 ** (-10 * (t2 - 1))) + 2);
    }
    case 19: return -(Math.sqrt(Math.max(0, 1 - t * t)) - 1);
    case 20: { const t1 = t - 1; return Math.sqrt(Math.max(0, 1 - t1 * t1)); }
    case 21: {
      const t2 = t * 2;
      return t2 < 1
        ? -0.5 * (Math.sqrt(Math.max(0, 1 - t2 * t2)) - 1)
        : 0.5 * (Math.sqrt(Math.max(0, 1 - (t2 - 2) ** 2)) + 1);
    }
    default: return t;
  }
}

function shortestAngleLerp(a: number, b: number, p: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((b - a + Math.PI) % twoPi);
  if (diff < 0) diff += twoPi;
  diff -= Math.PI;
  return a + p * diff;
}

function blendScale(a: number, b: number, p: number): number {
  if (a * b < 0) {
    const mag = Math.abs(a) + p * (Math.abs(b) - Math.abs(a));
    return (p >= 0.5 ? b : a) < 0 ? -mag : mag;
  }
  return a + p * (b - a);
}

function nodeToMat(x: number, y: number, sx: number, sy: number, kx: number, ky: number): [number, number, number, number, number, number] {
  let m0: number, m1: number, m4: number, m5: number;
  if (kx === -ky) {
    const s = Math.sin(kx);
    const c = Math.cos(kx);
    m0 = sx * c;
    m1 = sx * -s;
    m4 = sy * s;
    m5 = sy * c;
  } else {
    m0 = sx * Math.cos(ky);
    m1 = sx * Math.sin(ky);
    m4 = sy * Math.sin(kx);
    m5 = sy * Math.cos(kx);
  }
  return [m0, m4, x, m1, m5, y];
}

function mulMat(
  a00: number, a01: number, a02: number, a10: number, a11: number, a12: number,
  b00: number, b01: number, b02: number, b10: number, b11: number, b12: number
): [number, number, number, number, number, number] {
  return [
    a00 * b00 + a01 * b10,
    a00 * b01 + a01 * b11,
    a00 * b02 + a01 * b12 + a02,
    a10 * b00 + a11 * b10,
    a10 * b01 + a11 * b11,
    a10 * b02 + a11 * b12 + a12,
  ];
}

const rigCache = new Map<RigId, Promise<LoadedRig>>();

export function loadRig(id: RigId): Promise<LoadedRig> {
  const existing = rigCache.get(id);
  if (existing) return existing;

  const promise = (async () => {
    const res = await fetch(`/ren-live/${id}.rig.json`);
    if (!res.ok) throw new Error(`Failed to fetch rig ${id}: ${res.status}`);
    const json: RigJson = await res.json();

    const img = new window.Image();
    img.decoding = "async";
    img.src = json.atlas;
    await new Promise<void>((resolve, reject) => {
      if (img.complete && img.naturalWidth > 0) {
        resolve();
        return;
      }
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Failed to load atlas ${json.atlas}`));
    });
    if (typeof img.decode === "function") {
      await img.decode().catch(() => {});
    }

    const boneMap = new Map<string, BoneData>();
    for (const b of json.bones) boneMap.set(b.n, b);

    const topoOrder: BoneData[] = [];
    const visited = new Set<string>();
    const visit = (name: string) => {
      if (visited.has(name)) return;
      visited.add(name);
      const b = boneMap.get(name);
      if (!b) return;
      if (b.p && boneMap.has(b.p)) visit(b.p);
      topoOrder.push(b);
    };
    for (const b of json.bones) visit(b.n);

    return {
      id: json.id,
      version: json.v,
      atlasScale: json.atlasScale,
      image: img,
      frames: json.frames,
      bones: json.bones,
      boneMap,
      topoOrder,
      movs: json.movs,
    };
  })();

  rigCache.set(id, promise);
  promise.catch(() => rigCache.delete(id));
  return promise;
}

function hiddenTween(): TweenState {
  return { dI: -1, x: 0, y: 0, cX: 1, cY: 1, kX: 0, kY: 0, z: 0, bdSrc: 1, bdDst: 771, a: 0, r: 255, g: 255, b: 255 };
}

function extractFrameState(f0: CompactKeyframe, f1: CompactKeyframe, p: number): TweenState {
  if (f0.dI < 0) return hiddenTween();
  const c0 = f0.c ?? [255, 255, 255, 255];
  if (p === 0 || f0 === f1) {
    return {
      dI: f0.dI,
      x: f0.x ?? 0,
      y: f0.y ?? 0,
      cX: f0.cX ?? 1,
      cY: f0.cY ?? 1,
      kX: f0.kX ?? 0,
      kY: f0.kY ?? 0,
      z: f0.z ?? 0,
      bdSrc: f0.bs ?? 1,
      bdDst: f0.bd ?? 771,
      a: c0[0],
      r: c0[1],
      g: c0[2],
      b: c0[3],
    };
  }
  const c1 = f1.c ?? [255, 255, 255, 255];
  const lerp = (v0: number, v1: number) => v0 + p * (v1 - v0);
  return {
    dI: f0.dI,
    x: lerp(f0.x ?? 0, f1.x ?? 0),
    y: lerp(f0.y ?? 0, f1.y ?? 0),
    cX: lerp(f0.cX ?? 1, f1.cX ?? 1),
    cY: lerp(f0.cY ?? 1, f1.cY ?? 1),
    kX: lerp(f0.kX ?? 0, f1.kX ?? 0),
    kY: lerp(f0.kY ?? 0, f1.kY ?? 0),
    z: f0.z ?? 0,
    bdSrc: f0.bs ?? 1,
    bdDst: f0.bd ?? 771,
    a: lerp(c0[0], c1[0]),
    r: lerp(c0[1], c1[1]),
    g: lerp(c0[2], c1[2]),
    b: lerp(c0[3], c1[3]),
  };
}

function evalBoneFrames(frames: CompactKeyframe[] | undefined, t: number): TweenState {
  if (!frames || frames.length === 0) return hiddenTween();
  if (t < frames[0].fi) return extractFrameState(frames[0], frames[0], 0);
  const last = frames[frames.length - 1];
  if (t >= last.fi) return extractFrameState(last, last, 0);

  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].fi <= t) lo = mid;
    else hi = mid;
  }
  const f0 = frames[lo];
  const f1 = frames[lo + 1];
  if (f0.dI < 0) return hiddenTween();
  if (f1.dI < 0 || f0.tw === 0 || f1.fi <= f0.fi) return extractFrameState(f0, f0, 0);
  const rawP = (t - f0.fi) / (f1.fi - f0.fi);
  const p = easeValue(f0.twE ?? 0, rawP);
  return extractFrameState(f0, f1, p);
}

export function evalPoseTweens(rig: LoadedRig, movName: string, t: number): Map<string, TweenState> {
  const mov = rig.movs[movName];
  const out = new Map<string, TweenState>();
  for (const bone of rig.topoOrder) {
    const frs = mov?.b[bone.n];
    if (frs) {
      out.set(bone.n, evalBoneFrames(frs, t));
    } else {
      out.set(bone.n, {
        dI: bone.dI ?? -1,
        x: 0, y: 0, cX: 1, cY: 1, kX: 0, kY: 0, z: 0,
        bdSrc: 1, bdDst: 771, a: 255, r: 255, g: 255, b: 255,
      });
    }
  }
  return out;
}

export function applyOverridesToTweens(
  tweens: Map<string, TweenState>,
  overrides?: Record<string, BoneOverride>
): Map<string, TweenState> {
  if (!overrides) return tweens;
  const out = new Map<string, TweenState>(tweens);
  for (const [bname, ov] of Object.entries(overrides)) {
    const base = out.get(bname);
    if (!base) continue;
    out.set(bname, {
      ...base,
      dI: ov.dI !== undefined ? ov.dI : base.dI,
      x: base.x + (ov.dx ?? 0),
      y: base.y + (ov.dy ?? 0),
      cX: base.cX * (ov.scx ?? 1),
      cY: base.cY * (ov.scy ?? 1),
      kX: base.kX + (ov.dkx ?? 0),
      kY: base.kY + (ov.dky ?? 0),
      a: base.a * (ov.alphaMul ?? 1),
    });
  }
  return out;
}

export function blendTweenMaps(
  rig: LoadedRig,
  twA: Map<string, TweenState>,
  twB: Map<string, TweenState>,
  alpha: number
): Map<string, TweenState> {
  const p = smoothstep(alpha);
  const out = new Map<string, TweenState>();
  for (const bone of rig.topoOrder) {
    const a = twA.get(bone.n) ?? hiddenTween();
    const b = twB.get(bone.n) ?? hiddenTween();
    if (a.dI < 0 && b.dI < 0) {
      out.set(bone.n, hiddenTween());
      continue;
    }
    if (a.dI < 0) {
      out.set(bone.n, { ...b, a: b.a * p });
      continue;
    }
    if (b.dI < 0) {
      out.set(bone.n, { ...a, a: a.a * (1 - p) });
      continue;
    }
    const pickB = p >= 0.5;
    out.set(bone.n, {
      dI: pickB ? b.dI : a.dI,
      x: a.x + p * (b.x - a.x),
      y: a.y + p * (b.y - a.y),
      cX: blendScale(a.cX, b.cX, p),
      cY: blendScale(a.cY, b.cY, p),
      kX: shortestAngleLerp(a.kX, b.kX, p),
      kY: shortestAngleLerp(a.kY, b.kY, p),
      z: pickB ? b.z : a.z,
      bdSrc: pickB ? b.bdSrc : a.bdSrc,
      bdDst: pickB ? b.bdDst : a.bdDst,
      a: a.a + p * (b.a - a.a),
      r: a.r + p * (b.r - a.r),
      g: a.g + p * (b.g - a.g),
      b: a.b + p * (b.b - a.b),
    });
  }
  return out;
}

export function crossBlendTweens(
  renderRig: LoadedRig,
  rigA: LoadedRig,
  movA: string,
  tA: number,
  rigB: LoadedRig,
  movB: string,
  tB: number,
  alpha: number,
  shiftA?: Record<string, { dx?: number; dy?: number }>,
  shiftB?: Record<string, { dx?: number; dy?: number }>,
  lockMoveRoot = false
): Map<string, TweenState> {
  const rawA = evalPoseTweens(rigA, movA, tA);
  const rawB = evalPoseTweens(rigB, movB, tB);

  const normalize = (srcRig: LoadedRig, srcTw: Map<string, TweenState>, shift?: Record<string, { dx?: number; dy?: number }>) => {
    const mapped = new Map<string, TweenState>();
    for (const bone of renderRig.topoOrder) {
      const tw = srcTw.get(bone.n);
      const sb = srcRig.boneMap.get(bone.n);
      if (!tw || !sb) {
        mapped.set(bone.n, hiddenTween());
        continue;
      }
      if (lockMoveRoot && bone.n === "move") {
        const sh = shift?.move;
        mapped.set(bone.n, {
          ...tw,
          x: sh?.dx ?? 0,
          y: sh?.dy ?? 0,
          cX: 1,
          cY: 1,
          kX: 0,
          kY: 0,
        });
        continue;
      }
      const sh = shift?.[bone.n];
      mapped.set(bone.n, {
        ...tw,
        x: tw.x + (sb.x ?? 0) - (bone.x ?? 0) + (sh?.dx ?? 0),
        y: tw.y + (sb.y ?? 0) - (bone.y ?? 0) + (sh?.dy ?? 0),
        cX: tw.cX + (sb.cX ?? 1) - (bone.cX ?? 1),
        cY: tw.cY + (sb.cY ?? 1) - (bone.cY ?? 1),
        kX: tw.kX + (sb.kX ?? 0) - (bone.kX ?? 0),
        kY: tw.kY + (sb.kY ?? 0) - (bone.kY ?? 0),
      });
    }
    return mapped;
  };

  return blendTweenMaps(renderRig, normalize(rigA, rawA, shiftA), normalize(rigB, rawB, shiftB), alpha);
}

export interface AssembleOptions {
  excludeBones?: Set<string>;
  onlyBones?: Set<string>;
  overrideDi?: Record<string, number>;
  boneOverrides?: Record<string, BoneOverride>;
}

export function assembleDrawItems(
  rig: LoadedRig,
  tweens: Map<string, TweenState>,
  opts?: AssembleOptions
): DrawItem[] {
  const world = new Map<string, { wx: number; wy: number; wsx: number; wsy: number; wkx: number; wky: number; m: [number, number, number, number, number, number] }>();
  const items: DrawItem[] = [];

  for (const bone of rig.topoOrder) {
    const tw = tweens.get(bone.n) ?? hiddenTween();
    const ov = opts?.boneOverrides?.[bone.n];

    const tx = tw.x + (ov?.dx ?? 0);
    const ty = tw.y + (ov?.dy ?? 0);
    const tcx = tw.cX * (ov?.scx ?? 1);
    const tcy = tw.cY * (ov?.scy ?? 1);
    const tkx = tw.kX + (ov?.dkx ?? 0);
    const tky = tw.kY + (ov?.dky ?? 0);

    let wx = rig.version >= 0.3 ? tx + (bone.x ?? 0) : tx;
    let wy = rig.version >= 0.3 ? ty + (bone.y ?? 0) : ty;
    let wsx = rig.version >= 0.3 ? tcx + (bone.cX ?? 1) - 1 : tcx;
    let wsy = rig.version >= 0.3 ? tcy + (bone.cY ?? 1) - 1 : tcy;
    let wkx = rig.version >= 0.3 ? tkx + (bone.kX ?? 0) : tkx;
    let wky = rig.version >= 0.3 ? tky + (bone.kY ?? 0) : tky;

    if (bone.p) {
      const pw = world.get(bone.p);
      if (pw) {
        const nx = wx * pw.m[0] + wy * pw.m[1] + pw.wx;
        const ny = wx * pw.m[3] + wy * pw.m[4] + pw.wy;
        wx = nx;
        wy = ny;
        wsx *= pw.wsx;
        wsy *= pw.wsy;
        wkx += pw.wkx;
        wky += pw.wky;
      }
    }

    const mBone = nodeToMat(wx, wy, wsx, wsy, wkx, wky);
    world.set(bone.n, { wx, wy, wsx, wsy, wkx, wky, m: mBone });

    let dI = ov?.dI !== undefined ? ov.dI : tw.dI;
    if (opts?.overrideDi && bone.n in opts.overrideDi && dI >= 0) {
      dI = opts.overrideDi[bone.n];
    }
    if (dI < 0) continue;
    if (opts?.excludeBones?.has(bone.n)) continue;
    if (opts?.onlyBones && !opts.onlyBones.has(bone.n)) continue;

    const a = (tw.a * (ov?.alphaMul ?? 1)) / 255;
    if (a <= 0.002 || Math.abs(wsx) < 1e-6 || Math.abs(wsy) < 1e-6) continue;

    const disp = bone.d?.[dI];
    if (!disp) continue;
    const pf = rig.frames[disp.n];
    if (!pf) continue;

    const offX = pf.ox + (pf.ow - pf.fw) * 0.5;
    const offY = pf.oy + (pf.oh - pf.fh) * 0.5;
    const anchorX = (disp.px ?? 0.5) * pf.ow;
    const anchorY = (disp.py ?? 0.5) * pf.oh;

    const mSkin = nodeToMat(disp.x ?? 0, disp.y ?? 0, disp.cX ?? 1, disp.cY ?? 1, disp.kX ?? 0, disp.kY ?? 0);
    const mBS = mulMat(mBone[0], mBone[1], mBone[2], mBone[3], mBone[4], mBone[5], mSkin[0], mSkin[1], mSkin[2], mSkin[3], mSkin[4], mSkin[5]);
    // Combine m_anchor * m_uv_to_local directly: [[1, 0, offX - anchorX], [0, -1, offY + fh - anchorY]]
    const mArm = mulMat(mBS[0], mBS[1], mBS[2], mBS[3], mBS[4], mBS[5], 1, 0, offX - anchorX, 0, -1, offY + pf.fh - anchorY);

    items.push({
      bone: bone.n,
      boneIdx: bone.i,
      zOrder: (bone.z ?? 0) + tw.z,
      frameName: disp.n,
      m00: mArm[0], m01: mArm[1], m02: mArm[2],
      m10: mArm[3], m11: mArm[4], m12: mArm[5],
      a,
      r: tw.r / 255,
      g: tw.g / 255,
      b: tw.b / 255,
      additive: tw.bdDst === 1,
    });
  }

  items.sort((a, b) => (a.zOrder - b.zOrder) || (a.boneIdx - b.boneIdx));
  return items;
}

// Reusable tiny offscreen canvas for rare tinted / silhouette pieces (meta collapse, dark overlays)
let tintCanvas: HTMLCanvasElement | null = null;
let tintCtx: CanvasRenderingContext2D | null = null;

function getTintBuffer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === "undefined") return null;
  if (!tintCanvas) {
    tintCanvas = document.createElement("canvas");
    tintCtx = tintCanvas.getContext("2d");
  }
  if (!tintCtx) return null;
  if (tintCanvas.width < w) tintCanvas.width = Math.max(w, 256);
  if (tintCanvas.height < h) tintCanvas.height = Math.max(h, 256);
  return [tintCanvas, tintCtx];
}

export function renderDrawItems(
  ctx: CanvasRenderingContext2D,
  rig: LoadedRig,
  items: DrawItem[],
  originX: number,
  originY: number,
  scale: number,
  alphaMul = 1
): void {
  if (alphaMul <= 0.002) return;
  for (const it of items) {
    const pf = rig.frames[it.frameName];
    if (!pf) continue;
    const finalAlpha = Math.max(0, Math.min(1, it.a * alphaMul));
    if (finalAlpha <= 0.002) continue;

    // Combine screen view transform (x' = scale*x + originX, y' = -scale*y + originY) with mArm
    const a = scale * it.m00;
    const b = -scale * it.m10;
    const c = scale * it.m01;
    const d = -scale * it.m11;
    const e = scale * it.m02 + originX;
    const f = -scale * it.m12 + originY;

    ctx.save();
    ctx.globalAlpha = finalAlpha;
    if (it.additive) ctx.globalCompositeOperation = "lighter";
    ctx.transform(a, b, c, d, e, f);

    const needsTint = it.r < 0.99 || it.g < 0.99 || it.b < 0.99;
    if (!needsTint) {
      ctx.drawImage(rig.image, pf.x, pf.y, pf.w, pf.h, 0, 0, pf.fw, pf.fh);
    } else {
      const buf = getTintBuffer(pf.w, pf.h);
      if (buf) {
        const [tc, tctx] = buf;
        tctx.setTransform(1, 0, 0, 1, 0, 0);
        tctx.globalCompositeOperation = "source-over";
        tctx.clearRect(0, 0, pf.w, pf.h);
        tctx.drawImage(rig.image, pf.x, pf.y, pf.w, pf.h, 0, 0, pf.w, pf.h);

        if (it.r < 0.04 && it.g < 0.04 && it.b < 0.04) {
          tctx.globalCompositeOperation = "source-in";
          tctx.fillStyle = "#000000";
          tctx.fillRect(0, 0, pf.w, pf.h);
        } else if (Math.abs(it.r - it.g) < 0.03 && Math.abs(it.g - it.b) < 0.03) {
          tctx.globalCompositeOperation = "source-atop";
          tctx.fillStyle = `rgba(0,0,0,${(1 - it.r).toFixed(3)})`;
          tctx.fillRect(0, 0, pf.w, pf.h);
        } else {
          tctx.globalCompositeOperation = "multiply";
          tctx.fillStyle = `rgb(${Math.round(it.r * 255)},${Math.round(it.g * 255)},${Math.round(it.b * 255)})`;
          tctx.fillRect(0, 0, pf.w, pf.h);
          tctx.globalCompositeOperation = "destination-in";
          tctx.drawImage(rig.image, pf.x, pf.y, pf.w, pf.h, 0, 0, pf.w, pf.h);
        }
        tctx.globalCompositeOperation = "source-over";
        ctx.drawImage(tc, 0, 0, pf.w, pf.h, 0, 0, pf.fw, pf.fh);
      } else {
        ctx.drawImage(rig.image, pf.x, pf.y, pf.w, pf.h, 0, 0, pf.fw, pf.fh);
      }
    }
    ctx.restore();
  }
}
