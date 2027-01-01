/**
 * Real-time 60/120fps animation director for Ren Isuzu v5.
 * Unifies all 26 animations (official, 13 procedural custom moves, Magia prayer, jump-slash,
 * shadow form, and full Doppel intro/hover/shock) with 180ms real skeletal crossfading.
 */

import type { RenAnimKey } from "../renConfig";
import { REN_SPRITES } from "../renConfig";
import {
  applyOverridesToTweens,
  assembleDrawItems,
  blendTweenMaps,
  crossBlendTweens,
  type DrawItem,
  evalPoseTweens,
  type BoneOverride,
  type LoadedRig,
  renderDrawItems,
  smoothstep,
  type TweenState,
} from "./armatureEngine";
import { evalCustomMove } from "./customMoves";
import {
  drawBlossom,
  drawClover,
  drawShootingStar,
  drawSparkle,
  drawStar,
  VFX_HCX,
  VFX_OX,
  VFX_OY,
  withVfxSpace,
} from "./liveVfx";
import { mergeBoneOverrides, RenLifelikeSystem } from "./physicsAndLookAt";

// Oversized transparent canvas centered over the tight 120x172 stage box so slash/Doppel/VFX never clip
export const LIVE_CANVAS_W = 400;
export const LIVE_CANVAS_H = 480;
export const LIVE_CANVAS_LEFT = -160;
export const LIVE_CANVAS_TOP = -220;

// Exact armature scales & canvas origins matching v4 pixel-for-pixel
const STAND_SCALE = (1.18 * 250) / 496; // 0.59476
const VFX_SCALE = STAND_SCALE / 0.78;
const CANVAS_OX = 229.3;
const CANVAS_OY = 377.8;

const DOPPEL_HOVER_SCALE = 0.88 * 0.52;
const DOPPEL_HOVER_OX = 98.2;
const DOPPEL_HOVER_OY = 249.0;

const DOPPEL_META_SCALE = (0.5 * 0.88 / 0.58) * 0.52;
const DOPPEL_META_OX = 201.9;
const DOPPEL_META_OY = 397.8;

const DOPPEL_SHOCK_SCALE = 0.54 * (174 / 466);
const DOPPEL_SHOCK_OX = 209.3;
const DOPPEL_SHOCK_OY = 205.8;

const ECG_PATTERN = [10, 10, 10, 10, 8, 14, 11, 12, 13, 12, 14, 8, 10, 10, 10];
const REN_ONLY_SET = new Set(["ren_body"]);
const EXCLUDE_REN_BODY = new Set(["ren_body"]);

const LOOK_AT_ALLOWED = new Set<RenAnimKey>([
  "wait", "stance", "stance_con", "idle_look", "music_vibe",
  "tea_sip", "read_notes", "star_wish", "shy_peek",
  "shadow_wait", "pet_blush", "reaction",
]);
const BLINK_ALLOWED = new Set<RenAnimKey>(["wait", "stance", "stance_con", "shadow_wait"]);
const PHYSICS_BLOCKED = new Set<RenAnimKey>([
  "attackv_full", "doppel_intro", "doppel_hover", "doppel_shock",
]);

// Only stow her staff for the 5 verified empty-handed actions where empty hands truly elevate the pose!
// wait / sleep_nap / music_vibe / battle moves all keep her natural official staff grip.
const EMPTY_HAND_ANIMS = new Set<RenAnimKey>([
  "clover_blessing",
  "stretch_refresh",
  "tea_sip",
  "read_notes",
  "twirl_happy",
]);
const WEAPON_BONES = [
  "weapon_L_kaiten", "weapon_L_idou", "weapon_L_accessory01", "weapon_L_accessory02",
  "weapon_R_kaiten", "weapon_R_idou", "weapon_R_accessory01", "weapon_R_accessory02",
  "weapon_R2_kaiten", "weapon_R2_idou", "weapon_R2_head", "weapon_R2_accessory01", "weapon_R2_accessory02",
];

export interface RigBundle {
  r: LoadedRig;
  s?: LoadedRig | null;
  m?: LoadedRig | null;
  d?: LoadedRig | null;
}

export interface RenRenderSink {
  drawSprites(
    rig: LoadedRig,
    items: DrawItem[],
    originX: number,
    originY: number,
    scale: number,
    alphaMul?: number
  ): void;
  drawPurpleGlow(cx: number, cy: number, rx: number, ry: number, alpha: number): void;
}

export function createCanvas2DSink(ctx: CanvasRenderingContext2D): RenRenderSink {
  return {
    drawSprites(rig, items, originX, originY, scale, alphaMul) {
      renderDrawItems(ctx, rig, items, originX, originY, scale, alphaMul);
    },
    drawPurpleGlow(cx, cy, rx, ry, alpha) {
      if (alpha <= 0.02) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, `rgba(168,70,240,${alpha.toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(148,52,232,${(alpha * 0.45).toFixed(3)})`);
      grad.addColorStop(1, "rgba(148,52,232,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
}

export class RenLiveDirector {
  public readonly lifelike = new RenLifelikeSystem();

  private currentAnim: RenAnimKey = "wait";
  private elapsedMs = 0;
  private blendMs = 0;
  private readonly blendDurationMs = 185;
  private fromTweens: Map<string, TweenState> | null = null;
  private lastRigtweens: Map<string, TweenState> | null = null;
  private lastRigId: "r" | "s" | "d" = "r";
  private weaponAlpha = 1;
  private vfxHadContent = false;

  public setAnimation(nextAnim: RenAnimKey, restart = false): void {
    const isSameLoop = nextAnim === this.currentAnim && REN_SPRITES[nextAnim].loop && !restart;
    if (isSameLoop) return;

    const prevWasR = this.lastRigId === "r";
    const nextIsR = nextAnim !== "shadow_wait" && !nextAnim.startsWith("doppel_");
    if (prevWasR && nextIsR && this.lastRigtweens) {
      this.fromTweens = this.lastRigtweens;
      this.blendMs = 0;
    } else {
      this.fromTweens = null;
    }

    this.currentAnim = nextAnim;
    this.elapsedMs = 0;
  }

  public stepAndRender(
    sink: RenRenderSink,
    vfxCtx: CanvasRenderingContext2D | null,
    rigs: RigBundle,
    dtSec: number,
    clearVfxWhenEmpty = true
  ): void {
    const dtMs = Math.min(50, Math.max(0, dtSec * 1000));
    this.elapsedMs += dtMs;
    if (this.fromTweens) {
      this.blendMs += dtMs;
      if (this.blendMs >= this.blendDurationMs) {
        this.fromTweens = null;
      }
    }

    const anim = this.currentAnim;
    const meta = REN_SPRITES[anim];
    const dur = Math.max(100, meta.durationMs);
    const p = meta.loop ? (this.elapsedMs % dur) / dur : Math.min(1, this.elapsedMs / dur);

    const life = this.lifelike.update(dtSec, {
      allowLookAt: LOOK_AT_ALLOWED.has(anim),
      allowBlink: BLINK_ALLOWED.has(anim),
      allowPhysics: !PHYSICS_BLOCKED.has(anim),
    });

    // Smoothly fade staff out (~200ms) only during verified empty-handed moves, and back in afterward
    const targetWeaponAlpha = EMPTY_HAND_ANIMS.has(anim) ? 0 : 1;
    const stepW = dtMs / 200;
    if (this.weaponAlpha < targetWeaponAlpha) {
      this.weaponAlpha = Math.min(targetWeaponAlpha, this.weaponAlpha + stepW);
    } else if (this.weaponAlpha > targetWeaponAlpha) {
      this.weaponAlpha = Math.max(targetWeaponAlpha, this.weaponAlpha - stepW);
    }

    // 1. Doppel trilogy (uses d rig + r meta pre-transformation)
    if (anim === "doppel_intro" || anim === "doppel_hover" || anim === "doppel_shock") {
      if (vfxCtx && (this.vfxHadContent || clearVfxWhenEmpty)) {
        vfxCtx.clearRect(0, 0, LIVE_CANVAS_W, LIVE_CANVAS_H);
        this.vfxHadContent = false;
      }
      this.lastRigId = "d";
      this.renderDoppel(sink, rigs, anim, p);
      return;
    }

    // 2. Shadow form
    if (anim === "shadow_wait") {
      if (vfxCtx && (this.vfxHadContent || clearVfxWhenEmpty)) {
        vfxCtx.clearRect(0, 0, LIVE_CANVAS_W, LIVE_CANVAS_H);
        this.vfxHadContent = false;
      }
      const sRig = rigs.s ?? rigs.r;
      this.lastRigId = rigs.s ? "s" : "r";
      const tw = evalPoseTweens(sRig, "wait", p * 99);
      const ov = life.autoBlink ? mergeBoneOverrides(life.overrides, { Expression: { dI: 2 } }) : life.overrides;
      const items = assembleDrawItems(sRig, tw, { boneOverrides: ov });
      sink.drawSprites(sRig, items, CANVAS_OX, CANVAS_OY, STAND_SCALE);
      return;
    }

    // 3. Regular r-rig animations (all share 185ms real-time skeletal crossfade!)
    this.lastRigId = "r";
    const rRig = rigs.r;
    let baseTweens: Map<string, TweenState>;
    let moveOv: Record<string, BoneOverride> | undefined;
    let vfxDraw: ((c: CanvasRenderingContext2D) => void) | undefined;

    const custom = evalCustomMove(anim, p);
    if (custom) {
      baseTweens = evalPoseTweens(rRig, "wait", custom.waitTime);
      moveOv = custom.overrides;
      vfxDraw = custom.drawVfx;
    } else if (anim === "clover_blessing") {
      const res = this.evalCloverBlessing(rigs, p);
      baseTweens = res.tweens;
      moveOv = res.overrides;
      vfxDraw = res.drawVfx;
    } else if (anim === "stretch_refresh") {
      const res = this.evalStretchRefresh(rigs, p);
      baseTweens = res.tweens;
      moveOv = res.overrides;
      vfxDraw = res.drawVfx;
    } else if (anim === "star_wish") {
      const res = this.evalStarWish(rigs, p);
      baseTweens = res.tweens;
      moveOv = res.overrides;
      vfxDraw = res.drawVfx;
    } else if (anim === "activate_cheer") {
      if (p < 0.82) {
        const u = p / 0.82;
        baseTweens = evalPoseTweens(rRig, "activate", u * 420);
        if (u > 0.2 && u < 0.96) {
          const mu = (u - 0.2) / 0.76;
          const a = 0.88 * Math.sin(mu * Math.PI);
          vfxDraw = (c) => {
            drawSparkle(c, VFX_OX - 36 + 8 * Math.sin(mu * 6), VFX_OY - 196 - 26 * mu, 6.8, [140, 210, 255], a);
            drawSparkle(c, VFX_OX - 10 - 8 * Math.cos(mu * 5), VFX_OY - 210 - 22 * mu, 5.5, [215, 190, 255], a);
          };
        }
      } else {
        const u = (p - 0.82) / 0.18;
        baseTweens = blendTweenMaps(rRig, evalPoseTweens(rRig, "activate", 420), evalPoseTweens(rRig, "wait", 0), u);
      }
    } else if (anim === "dizzy") {
      const res = this.evalDizzy(rRig, p);
      baseTweens = res.tweens;
      moveOv = res.overrides;
      vfxDraw = res.drawVfx;
    } else if (anim === "attackv_full") {
      baseTweens = this.evalAttackVFull(rRig, p);
    } else if (anim === "app") {
      // Skip the first 26 transparent frames of official app so Ren appears immediately with her warm bow!
      baseTweens = evalPoseTweens(rRig, "app", 26 + p * (147 - 26));
    } else {
      // Pure official loops & one-shots: wait, stance, stance_con, reaction (100% authentic!)
      const movMax: Record<string, number> = { wait: 99, stance: 99, stance_con: 99, reaction: 117 };
      const movName = anim in movMax ? anim : "wait";
      baseTweens = evalPoseTweens(rRig, movName, p * (movMax[movName] ?? 99));
    }

    // Apply move overrides into pose tweens BEFORE crossfade so even procedural poses blend smoothly!
    const posedTweens = moveOv ? applyOverridesToTweens(baseTweens, moveOv) : baseTweens;
    this.lastRigtweens = posedTweens;

    const finalTweens =
      this.fromTweens && this.blendMs < this.blendDurationMs
        ? blendTweenMaps(rRig, this.fromTweens, posedTweens, this.blendMs / this.blendDurationMs)
        : posedTweens;

    // Layer live cursor look-at, spring physics, natural flat-brow blinking (dI=9) & smooth staff fade
    const exprTween = finalTweens.get("Expression");
    const shouldBlink = life.autoBlink && (!exprTween || exprTween.dI === 0);
    let liveOv = shouldBlink
      ? mergeBoneOverrides(life.overrides, { Expression: { dI: 9 } })
      : life.overrides;

    if (this.weaponAlpha < 0.999) {
      const wOv: Record<string, BoneOverride> = {};
      for (const wb of WEAPON_BONES) {
        wOv[wb] = { alphaMul: this.weaponAlpha };
      }
      liveOv = mergeBoneOverrides(liveOv, wOv);
    }

    const items = assembleDrawItems(rRig, finalTweens, { boneOverrides: liveOv });
    sink.drawSprites(rRig, items, CANVAS_OX, CANVAS_OY, STAND_SCALE);

    if (vfxCtx) {
      if (vfxDraw) {
        vfxCtx.clearRect(0, 0, LIVE_CANVAS_W, LIVE_CANVAS_H);
        withVfxSpace(vfxCtx, CANVAS_OX, CANVAS_OY, VFX_SCALE, () => vfxDraw!(vfxCtx));
        this.vfxHadContent = true;
      } else if (this.vfxHadContent || clearVfxWhenEmpty) {
        vfxCtx.clearRect(0, 0, LIVE_CANVAS_W, LIVE_CANVAS_H);
        this.vfxHadContent = false;
      }
    }
  }

  private evalCloverBlessing(rigs: RigBundle, p: number) {
    const r = rigs.r;
    const m = rigs.m;
    let tweens: Map<string, TweenState>;
    let overrides: Record<string, BoneOverride> | undefined;

    if (!m) {
      tweens = evalPoseTweens(r, "wait", (p * 99) % 99);
      overrides = { Expression: { dI: p > 0.2 && p < 0.85 ? 7 : 0 } };
    } else if (p <= 0.16) {
      // Smooth entry into pure Magia hand-on-heart prayer (stops cleanly at f86 before cast windup!)
      tweens = crossBlendTweens(r, r, "wait", 0, m, "action_in", 18, p / 0.16, undefined, undefined, true);
      overrides = { Expression: { dI: p > 0.06 ? 8 : 0 } };
    } else if (p <= 0.62) {
      const tM = 18 + ((p - 0.16) / 0.46) * (86 - 18);
      tweens = crossBlendTweens(r, m, "action_in", tM, r, "wait", 0, 0, undefined, undefined, true);
      overrides = { Expression: { dI: tM >= 68 ? 7 : 8 } };
    } else if (p <= 0.78) {
      // Warm grateful nod holding sweet smile at serene f86 pose
      const nod = Math.sin(((p - 0.62) / 0.16) * Math.PI);
      tweens = crossBlendTweens(r, m, "action_in", 86, r, "wait", 0, 0, undefined, undefined, true);
      overrides = {
        head: { dkx: -0.09 * nod, dky: 0.09 * nod },
        front: { dkx: -0.025 * nod, dky: 0.025 * nod },
        Expression: { dI: 7 },
      };
    } else {
      const u = (p - 0.78) / 0.22;
      tweens = crossBlendTweens(r, m, "action_in", 86, r, "wait", 0, u, undefined, undefined, true);
      overrides = { Expression: { dI: u < 0.35 ? 7 : u < 0.55 ? 9 : 0 } };
    }

    const clovers: [number, number, number, number, number, number, boolean][] = [
      [VFX_HCX - 56, VFX_OY - 62, 8.2, -0.4, 0.05, 0.78, false],
      [VFX_HCX + 64, VFX_OY - 74, 7.6, 0.3, 0.12, 0.83, true],
      [VFX_HCX - 38, VFX_OY - 104, 6.8, 0.8, 0.2, 0.87, false],
      [VFX_HCX + 48, VFX_OY - 110, 7.4, -0.7, 0.26, 0.9, false],
      [VFX_HCX + 4, VFX_OY - 134, 8.8, 0.1, 0.32, 0.92, true],
      [VFX_HCX - 18, VFX_OY - 84, 6.4, -0.2, 0.38, 0.92, false],
    ];

    return {
      tweens,
      overrides,
      drawVfx: (c: CanvasRenderingContext2D) => {
        for (const [cx0, cy0, rad, ang0, t0, t1, gold] of clovers) {
          if (p < t0 || p > t1) continue;
          const u = (p - t0) / (t1 - t0);
          drawClover(c, cx0 + 13 * Math.sin(u * 4.2 + ang0), cy0 - 96 * u, rad, ang0 + u * 2.1, 0.96 * Math.sin(u * Math.PI), gold);
        }
        if (p > 0.14 && p < 0.86) {
          const su = (p - 0.14) / 0.72;
          const sa = 0.86 * Math.sin(su * Math.PI);
          drawSparkle(c, VFX_HCX - 4 + 14 * Math.cos(su * 8), VFX_OY - 168 - 18 * su, 7.4, [140, 255, 195], sa);
          drawSparkle(c, VFX_HCX + 22 - 12 * Math.sin(su * 8), VFX_OY - 192 - 14 * su, 6.2, [255, 240, 150], sa);
        }
      },
    };
  }

  private evalStretchRefresh(rigs: RigBundle, p: number) {
    // Official Magia f165..f360 empty-handed graceful stretch (1:1 root-normalized -> zero tai-chi!)
    const r = rigs.r;
    const m = rigs.m;
    let tweens: Map<string, TweenState>;
    const dI = p > 0.12 && p < 0.46 ? 8 : p >= 0.46 && p < 0.88 ? 7 : 0;
    const overrides: Record<string, BoneOverride> = { Expression: { dI } };

    if (!m) {
      tweens = evalPoseTweens(r, "reaction", p * 117);
    } else if (p < 0.16) {
      tweens = crossBlendTweens(r, r, "wait", 0, m, "action_in", 170, p / 0.16, undefined, undefined, true);
    } else if (p < 0.8) {
      const tM = 170 + ((p - 0.16) / 0.64) * (350 - 170);
      tweens = crossBlendTweens(r, m, "action_in", tM, r, "wait", 0, 0, undefined, undefined, true);
    } else {
      tweens = crossBlendTweens(r, m, "action_in", 350, r, "wait", 0, (p - 0.8) / 0.2, undefined, undefined, true);
    }

    const st = Math.sin(Math.max(0, Math.min(1, (p - 0.1) / 0.68)) * Math.PI);
    return {
      tweens,
      overrides,
      drawVfx: (c: CanvasRenderingContext2D) => {
        if (st > 0.08) {
          const sa = 0.92 * st;
          drawSparkle(c, VFX_HCX - 58, VFX_OY - 186 - 14 * p, 7.2 * st, [112, 232, 188], sa);
          drawSparkle(c, VFX_HCX + 58, VFX_OY - 188 - 12 * p, 6.4 * st, [152, 214, 255], sa);
          drawSparkle(c, VFX_HCX + 2, VFX_OY - 214 - 10 * p, 5.4 * st, [255, 236, 146], sa);
        }
        if (p > 0.56 && p < 0.9) {
          const u = (p - 0.56) / 0.34;
          drawBlossom(c, VFX_HCX + 46, VFX_OY - 144 - 18 * u, 6.4, u * 2.2, 0.86 * Math.sin(u * Math.PI));
        }
      },
    };
  }

  private evalStarWish(rigs: RigBundle, p: number) {
    // Authentic official Magia f560..f605 upward sky-gazing pose with GENTLE side-profile faces:
    // dI=10 (serene closed-eye side wish) -> dI=4 (gentle calm-brow bright blue side gaze) + diagonal meteor shower!
    const r = rigs.r;
    const m = rigs.m;
    const crown = VFX_OY - 196;
    let tweens: Map<string, TweenState>;
    let overrides: Record<string, BoneOverride> | undefined;

    if (!m) {
      tweens = evalPoseTweens(r, "wait", (p * 80) % 99);
      overrides = {
        head: { dkx: 0.18 * Math.sin(p * Math.PI), dky: -0.18 * Math.sin(p * Math.PI) },
        Expression: { dI: p > 0.14 && p < 0.44 ? 8 : p >= 0.44 && p < 0.88 ? 7 : 0 },
      };
    } else if (p < 0.18) {
      tweens = crossBlendTweens(r, r, "wait", 0, m, "action_in", 560, p / 0.18, undefined, undefined, true);
      if (p > 0.1) overrides = { Expression: { dI: 10 } };
    } else if (p < 0.82) {
      const tM = 560 + ((p - 0.18) / 0.64) * (604 - 560);
      tweens = crossBlendTweens(r, m, "action_in", tM, r, "wait", 0, 0, undefined, undefined, true);
      // Serene closed-eye wish (dI=10) -> opens gentle bright blue eyes (dI=4) watching the meteors!
      overrides = { Expression: { dI: p < 0.42 ? 10 : 4 } };
    } else {
      const u = (p - 0.82) / 0.18;
      tweens = crossBlendTweens(r, m, "action_in", 604, r, "wait", 0, u, undefined, undefined, true);
      overrides = { Expression: { dI: u < 0.4 ? 4 : u < 0.65 ? 9 : 0 } };
    }

    const motes: [number, number, number, [number, number, number], number, number][] = [
      [VFX_HCX - 58, VFX_OY - 122, 6.2, [96, 198, 255], 0.06, 0.86],
      [VFX_HCX + 58, VFX_OY - 140, 5.4, [250, 206, 86], 0.14, 0.92],
      [VFX_HCX - 28, VFX_OY - 178, 4.6, [156, 224, 255], 0.22, 0.94],
      [VFX_HCX + 38, VFX_OY - 190, 5.8, [255, 224, 128], 0.18, 0.88],
      [VFX_HCX - 48, VFX_OY - 198, 3.8, [182, 174, 255], 0.3, 0.95],
    ];

    return {
      tweens,
      overrides,
      drawVfx: (c: CanvasRenderingContext2D) => {
        if (p > 0.1 && p < 0.72) {
          const u1 = (p - 0.1) / 0.62;
          drawShootingStar(c, VFX_HCX + 76, crown - 34, VFX_HCX - 64, crown + 6, u1, [250, 196, 62], Math.sin(u1 * Math.PI) * 0.96);
        }
        if (p > 0.34 && p < 0.92) {
          const u2 = (p - 0.34) / 0.58;
          drawShootingStar(c, VFX_HCX + 68, crown - 14, VFX_HCX - 48, crown + 22, u2, [82, 186, 255], Math.sin(u2 * Math.PI) * 0.92);
        }
        for (const [mx, my, msz, col, t0, t1] of motes) {
          if (p < t0 || p > t1) continue;
          const u = (p - t0) / (t1 - t0);
          const twinkle = 0.68 + 0.32 * Math.sin(u * Math.PI * 5);
          drawSparkle(c, mx + 6 * Math.sin(u * 4), my - 26 * u, msz * (0.75 + 0.3 * twinkle), col, Math.sin(u * Math.PI) * twinkle * 0.94);
        }
      },
    };
  }

  private evalDizzy(r: LoadedRig, p: number): {
    tweens: Map<string, TweenState>;
    overrides: Record<string, BoneOverride> | undefined;
    drawVfx: ((c: CanvasRenderingContext2D) => void) | undefined;
  } {
    const crownY = VFX_OY - 206;
    if (p < 0.21) {
      const u = p / 0.21;
      const tweens = evalPoseTweens(r, "damage", u * 40);
      const drawVfx = u > 0.55
        ? (c: CanvasRenderingContext2D) => {
            const uu = (u - 0.55) / 0.45;
            drawStar(c, VFX_HCX + 22, crownY + 6 - 6 * uu, 7.5, 3.4, uu * 2, [255, 224, 65], [218, 120, 15], 0.94 * uu);
          }
        : undefined;
      return { tweens, overrides: undefined, drawVfx };
    }
    if (p < 0.29) {
      const a = (p - 0.21) / 0.08;
      return {
        tweens: blendTweenMaps(r, evalPoseTweens(r, "damage", 40), evalPoseTweens(r, "wait", 0), a),
        overrides: { front: { dkx: 0.12 * a, dky: -0.12 * a }, head: { dkx: -0.18 * a, dky: 0.18 * a }, Expression: { dI: 3 } },
        drawVfx: undefined,
      };
    }
    if (p < 0.86) {
      const u = (p - 0.29) / 0.57;
      const tau2 = Math.PI * 4;
      const wb = 0.13 * Math.sin(u * tau2);
      const wh = 0.21 * Math.sin(u * tau2 + 0.85);
      const bob = 3 * Math.sin(u * tau2);
      return {
        tweens: evalPoseTweens(r, "wait", (u * 95) % 99),
        overrides: {
          front: { dkx: wb, dky: -wb, dx: 4.5 * Math.sin(u * tau2) },
          head: { dkx: wh, dky: -wh, dy: bob },
          L_shoulder: { dkx: 0.15 * Math.sin(u * tau2 + 1), dky: -0.15 * Math.sin(u * tau2 + 1) },
          R_shoulder: { dkx: -0.15 * Math.sin(u * tau2 + 1), dky: 0.15 * Math.sin(u * tau2 + 1) },
          hair_L: { dkx: -0.14 * Math.sin(u * tau2), dky: 0.14 * Math.sin(u * tau2) },
          hair_r: { dkx: -0.14 * Math.sin(u * tau2), dky: 0.14 * Math.sin(u * tau2) },
          Expression: { dI: 3 },
        },
        drawVfx: (c: CanvasRenderingContext2D) => {
          const cx = VFX_HCX + 6 * Math.sin(u * tau2);
          const cy = crownY + bob * 0.4;
          for (const [rx, ry, yo] of [[38, 10.5, 0], [27.4, 6.8, -4.5]]) {
            c.save();
            c.beginPath();
            c.ellipse(cx, cy + yo, rx, ry, 0, 0, Math.PI * 2);
            c.strokeStyle = "rgba(95,105,145,0.57)";
            c.lineWidth = 2.6;
            c.stroke();
            c.strokeStyle = "rgba(255,255,255,0.92)";
            c.lineWidth = 1.3;
            c.stroke();
            c.restore();
          }
          const stars = [0, 1, 2].map((sk) => {
            const ang = u * tau2 + (sk * Math.PI * 2) / 3;
            return { depth: Math.sin(ang), sx: cx + 38 * Math.cos(ang), sy: cy + 10.5 * Math.sin(ang), sz: 8.4 + 1.8 * Math.sin(ang), spin: ang * 1.4 };
          });
          stars.sort((a, b) => a.depth - b.depth);
          for (const s of stars) {
            drawStar(c, s.sx, s.sy, s.sz, s.sz * 0.44, s.spin, [255, 226, 62], [214, 118, 12], s.depth >= -0.2 ? 1 : 0.8);
          }
        },
      };
    }
    const u = 1 - (p - 0.86) / 0.14;
    const shake = 0.14 * u * Math.sin((1 - u) * 14);
    return {
      tweens: evalPoseTweens(r, "wait", 0),
      overrides: { front: { dkx: shake * 0.4, dky: -shake * 0.4 }, head: { dkx: shake, dky: -shake }, Expression: { dI: u > 0.35 ? 2 : 0 } },
      drawVfx: undefined,
    };
  }

  private evalAttackVFull(r: LoadedRig, p: number): Map<string, TweenState> {
    if (p < 0.48) return evalPoseTweens(r, "attackv_in", (p / 0.48) * 150);
    if (p < 0.53) return blendTweenMaps(r, evalPoseTweens(r, "attackv_in", 150), evalPoseTweens(r, "attackv_out", 24), (p - 0.48) / 0.05);
    if (p < 0.9) return evalPoseTweens(r, "attackv_out", 24 + ((p - 0.53) / 0.37) * (145 - 24));
    return blendTweenMaps(r, evalPoseTweens(r, "attackv_out", 145), evalPoseTweens(r, "wait", 0), (p - 0.9) / 0.1);
  }

  private renderDoppel(sink: RenRenderSink, rigs: RigBundle, anim: RenAnimKey, p: number): void {
    const dRig = rigs.d;
    const rRig = rigs.r;

    if (anim === "doppel_intro") {
      if (p < 0.67 || !dRig) {
        const u = Math.min(1, p / 0.67);
        if (u > 0.37) {
          const ga = 0.52 * Math.sin(((u - 0.37) / 0.63) * Math.PI);
          sink.drawPurpleGlow(DOPPEL_META_OX, DOPPEL_META_OY - 10, 62, 24, ga);
        }
        const items = assembleDrawItems(rRig, evalPoseTweens(rRig, "meta", u * 145));
        sink.drawSprites(rRig, items, DOPPEL_META_OX, DOPPEL_META_OY, DOPPEL_META_SCALE);
        return;
      }
      const u = (p - 0.67) / 0.33;
      const eu = smoothstep(u);
      if (u > 0.05 && u < 0.9) {
        const fa = 0.58 * Math.sin(((u - 0.05) / 0.85) * Math.PI);
        sink.drawPurpleGlow(DOPPEL_META_OX, DOPPEL_META_OY - 96, 72, 86, fa);
      }
      // Rising upper Doppel entity
      const dy = 28 * (1 - eu);
      const dTw = evalPoseTweens(dRig, "action_in", 820);
      const upperItems = assembleDrawItems(dRig, dTw, { excludeBones: EXCLUDE_REN_BODY, overrideDi: { graph: ECG_PATTERN[0] } });
      sink.drawSprites(dRig, upperItems, DOPPEL_HOVER_OX, DOPPEL_HOVER_OY + dy, DOPPEL_HOVER_SCALE, eu);
      // Crossfade meta silhouette -> sleeping Ren body
      if (1 - eu > 0.02) {
        const metaItems = assembleDrawItems(rRig, evalPoseTweens(rRig, "meta", 145));
        sink.drawSprites(rRig, metaItems, DOPPEL_META_OX, DOPPEL_META_OY, DOPPEL_META_SCALE, 1 - eu);
      }
      const sleepItems = assembleDrawItems(dRig, dTw, { onlyBones: REN_ONLY_SET });
      sink.drawSprites(dRig, sleepItems, DOPPEL_HOVER_OX, DOPPEL_HOVER_OY, DOPPEL_HOVER_SCALE, eu);
      return;
    }

    if (!dRig) {
      // Fallback silhouette while d rig finishes decoding (zero blank frame)
      sink.drawPurpleGlow(DOPPEL_META_OX, DOPPEL_META_OY - 40, 68, 48, 0.48);
      const items = assembleDrawItems(rRig, evalPoseTweens(rRig, "meta", 145));
      sink.drawSprites(rRig, items, DOPPEL_META_OX, DOPPEL_META_OY, DOPPEL_META_SCALE);
      return;
    }

    if (anim === "doppel_hover") {
      // Smooth ping-pong between action_in f820..f1000 + lively ECG heartbeat waveform
      const tri = p < 0.5 ? p * 2 : 2 - p * 2;
      const t = 820 + smoothstep(tri) * 180;
      const ecgIdx = Math.floor(p * 40) % ECG_PATTERN.length;
      const items = assembleDrawItems(dRig, evalPoseTweens(dRig, "action_in", t), { overrideDi: { graph: ECG_PATTERN[ecgIdx] } });
      sink.drawSprites(dRig, items, DOPPEL_HOVER_OX, DOPPEL_HOVER_OY, DOPPEL_HOVER_SCALE);
      return;
    }

    // doppel_shock: iconic electrocuted skeleton purification
    const t = 1520 + p * 220;
    const items = assembleDrawItems(dRig, evalPoseTweens(dRig, "action_in", t));
    sink.drawSprites(dRig, items, DOPPEL_SHOCK_OX, DOPPEL_SHOCK_OY, DOPPEL_SHOCK_SCALE);
  }
}
