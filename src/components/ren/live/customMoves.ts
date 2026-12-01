/**
 * Continuous-time 60/120fps procedural skeletal moves & HiDPI Canvas vector VFX.
 * Evaluates smoothly at any fractional phase p in [0, 1] with zero frame-stepping jitter.
 */

import type { BoneOverride } from "./armatureEngine";
import { smoothstep } from "./armatureEngine";
import {
  drawBlossom,
  drawExclaim,
  drawHeart,
  drawMagicArc,
  drawMusicNote,
  drawNotebookBulb,
  drawSparkle,
  drawStar,
  drawSweatdrop,
  drawTeacup,
  drawZzz,
  VFX_HCX,
  VFX_OY,
} from "./liveVfx";

export interface CustomMoveFrame {
  waitTime: number;
  overrides: Record<string, BoneOverride>;
  allowBlink?: boolean;
  drawVfx?: (ctx: CanvasRenderingContext2D) => void;
}

const TAU = Math.PI * 2;
const rot = (a: number): BoneOverride => ({ dkx: a, dky: -a });

export function evalCustomMove(key: string, pRaw: number): CustomMoveFrame | null {
  const p = Math.max(0, Math.min(1, pRaw));
  const hcx = VFX_HCX;
  const oy = VFX_OY;
  const crown = oy - 196;

  switch (key) {
    case "idle_look": {
      const tiltL = Math.sin(Math.max(0, Math.min(1, p / 0.48)) * Math.PI);
      const tiltR = Math.sin(Math.max(0, Math.min(1, (p - 0.45) / 0.5)) * Math.PI);
      const hAng = 0.14 * tiltL - 0.11 * tiltR;
      const bAng = 0.04 * tiltL - 0.03 * tiltR;
      const dI = (p > 0.16 && p < 0.23) || (p > 0.34 && p < 0.41) ? 2 : p > 0.54 && p < 0.85 ? 7 : 0;
      return {
        waitTime: (p * 94) % 99,
        overrides: {
          front: rot(bAng),
          head: rot(hAng),
          hair_L: rot(-hAng * 0.35),
          hair_r: rot(-hAng * 0.35),
          Expression: { dI },
        },
      };
    }

    case "pet_blush": {
      const env = Math.sin(p * Math.PI) ** 0.75;
      const nuzzle = Math.sin(p * Math.PI * 3) * env;
      const squish = Math.sin(p * Math.PI * 2) ** 2 * env;
      const dI = p > 0.09 && p < 0.46 ? 2 : p >= 0.46 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 86) % 99,
        overrides: {
          front: { dy: -4.5 * squish, ...rot(0.05 * nuzzle) },
          head: { dy: -2 * squish, ...rot(0.17 * nuzzle) },
          L_shoulder: rot(0.14 * env),
          R_shoulder: rot(-0.1 * env),
          hair_L: rot(-0.1 * nuzzle),
          hair_r: rot(-0.1 * nuzzle),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          const cy = oy - 204;
          const a1 = Math.sin(Math.max(0, Math.min(1, (p - 0.08) / 0.65)) * Math.PI) * 0.92;
          drawHeart(ctx, hcx + 56 + 6 * Math.sin(p * 6), cy + 22 - 26 * p, 7.5, -0.18 + 0.12 * Math.sin(p * 5), a1);
          const a2 = Math.sin(Math.max(0, Math.min(1, (p - 0.25) / 0.68)) * Math.PI) * 0.84;
          drawHeart(ctx, hcx - 60 - 5 * Math.cos(p * 5), cy + 30 - 24 * p, 6.2, 0.22, a2);
          const sa = 0.9 * env;
          drawSparkle(ctx, hcx - 50, cy + 6 - 8 * p, 6.5 * (0.7 + 0.4 * Math.sin(p * 10)), [165, 210, 255], sa);
          drawSparkle(ctx, hcx + 66, cy + 8 - 10 * p, 5.5 * (0.7 + 0.4 * Math.cos(p * 10)), [255, 190, 225], sa);
          drawSparkle(ctx, hcx + 6, cy - 6 - 6 * p, 5 * env, [255, 240, 175], sa);
        },
      };
    }

    case "music_vibe": {
      const beat = p * TAU * 2;
      const sway = Math.sin(beat);
      const bounce = Math.sin(beat) ** 2;
      const lag = Math.sin(beat - 0.65);
      const dI = p < 0.46 ? 2 : p < 0.94 ? 7 : 2;
      const notes: [number, number, number, boolean, [number, number, number], number][] = [
        [hcx - 56, crown + 24, 9.2, false, [96, 178, 255], 0.0],
        [hcx + 56, crown + 28, 9.6, true, [176, 132, 255], 0.25],
        [hcx - 40, crown + 18, 8.6, true, [255, 134, 188], 0.5],
        [hcx + 44, crown + 22, 9.0, false, [92, 214, 232], 0.75],
      ];
      return {
        waitTime: p * 99,
        overrides: {
          front: { dy: -5.5 * bounce, ...rot(0.085 * sway) },
          head: { dy: -2.2 * bounce, ...rot(0.16 * sway - 0.05 * bounce) },
          L_shoulder: rot(0.26 + 0.18 * Math.cos(beat)),
          R_shoulder: rot(0.24 + 0.22 * Math.sin(beat)),
          hair_L: rot(-0.13 * lag),
          hair_r: rot(-0.13 * lag),
          skirtL: rot(0.11 * lag),
          skirtR: rot(-0.11 * lag),
          BlueRibon_L: rot(-0.22 * lag),
          BlueRibon_R: rot(-0.2 * lag),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          for (const [nx0, ny0, nsz, dbl, col, phase] of notes) {
            const u = (p + phase) % 1;
            const a = 0.95 * Math.sin(u * Math.PI);
            drawMusicNote(ctx, nx0 + 10 * Math.sin(u * TAU), ny0 - 38 * u, nsz, dbl, col, a);
          }
        },
      };
    }

    case "sleep_nap": {
      const breath = Math.sin(p * TAU);
      const sway = Math.sin(p * TAU - 0.5);
      const cy = oy - 190;
      const zzzs: [number, number, number, number][] = [
        [hcx + 30, cy + 12, 8.2, 0.0],
        [hcx + 42, cy + 8, 9.6, 0.333],
        [hcx + 52, cy + 4, 10.8, 0.667],
      ];
      return {
        waitTime: p * 99,
        overrides: {
          front: { dy: -5.5 - 2.2 * breath, ...rot(-0.075 + 0.018 * breath) },
          head: { dy: -2.5 - 1.2 * breath, ...rot(-0.22 - 0.045 * breath) },
          L_shoulder: rot(-0.08 + 0.02 * breath),
          R_shoulder: rot(-0.06 - 0.015 * breath),
          hair_L: rot(0.1 + 0.025 * sway),
          hair_r: rot(0.1 + 0.025 * sway),
          BlueRibon_L: rot(0.08 * sway),
          BlueRibon_R: rot(0.08 * sway),
          Expression: { dI: 2 },
        },
        drawVfx: (ctx) => {
          for (const [zx0, zy0, zsz, phase] of zzzs) {
            const u = (p + phase) % 1;
            drawZzz(ctx, zx0 + 12 * u, zy0 - 28 * u, zsz * (0.82 + 0.28 * u), 0.91 * Math.sin(u * Math.PI));
          }
          const su = (p + 0.15) % 1;
          drawSparkle(ctx, hcx - 48, cy + 18 - 12 * su, 4.8, [186, 178, 255], 0.7 * Math.sin(su * Math.PI));
        },
      };
    }

    case "staff_spin": {
      const env = smoothstep(p / 0.16) * smoothstep((1 - p) / 0.2);
      const spinU = smoothstep(Math.max(0, Math.min(1, (p - 0.14) / 0.62)));
      const spinAng = spinU * TAU;
      const catchPop = Math.sin(Math.max(0, Math.min(1, (p - 0.72) / 0.2)) * Math.PI);
      const dI = p > 0.11 && p < 0.68 ? 1 : p >= 0.68 && p < 0.92 ? 7 : 0;
      return {
        waitTime: (p * 95) % 99,
        overrides: {
          front: { dy: 4 * env + 4.5 * catchPop, ...rot(-0.06 * env + 0.08 * catchPop) },
          head: rot(0.1 * env - 0.06 * catchPop),
          L_shoulder: rot(0.68 * env),
          L_arm: rot(-0.35 * env),
          weapon_L_kaiten: rot(spinAng),
          R_shoulder: rot(-0.3 * env - 0.18 * catchPop),
          hair_L: rot(-0.14 * env),
          hair_r: rot(-0.14 * env),
          BlueRibon_L: rot(-0.26 * env),
          BlueRibon_R: rot(-0.22 * env),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          if (p > 0.16 && p < 0.76) {
            const aa = 0.92 * Math.sin(((p - 0.16) / 0.6) * Math.PI);
            const sRad = spinU * TAU - 1.65;
            drawMagicArc(ctx, hcx - 26, oy - 122, 56, sRad, 2.18, aa);
            drawMagicArc(ctx, hcx - 26, oy - 122, 44, sRad + 3.1, 1.65, aa * 0.78);
          }
          if (catchPop > 0.05) {
            drawSparkle(ctx, hcx - 32, oy - 170, 9.2 * catchPop, [130, 232, 255], 0.96 * catchPop);
            drawSparkle(ctx, hcx + 42, oy - 186, 6.2 * catchPop, [255, 240, 165], 0.96 * catchPop);
          }
        },
      };
    }

    case "tea_sip": {
      const env = smoothstep(p / 0.16) * smoothstep((1 - p) / 0.18);
      const sip = Math.sin(Math.max(0, Math.min(1, (p - 0.22) / 0.36)) * Math.PI);
      const sigh = Math.sin(Math.max(0, Math.min(1, (p - 0.56) / 0.28)) * Math.PI);
      const dI = p > 0.24 && p < 0.58 ? 2 : p >= 0.58 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 80) % 99,
        overrides: {
          front: { dy: -3.5 * env - 2 * sip + 2.5 * sigh, ...rot(-0.05 * env) },
          head: { dy: -1.5 * sip, ...rot((-0.1 - 0.13 * sip + 0.08 * sigh) * env) },
          R_shoulder: rot((0.48 + 0.22 * sip) * env),
          R_arm: rot(-0.42 * env),
          L_shoulder: rot(0.16 * env),
          hair_L: rot(0.07 * sip),
          hair_r: rot(0.07 * sip),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          drawTeacup(ctx, hcx - 18 + 6 * sip, oy - 118 - 16 * sip, 0.96, p * 1.8, 0.96 * env);
          if (sigh > 0.08) {
            drawSparkle(ctx, hcx + 46, oy - 184 - 10 * sigh, 6.4, [132, 232, 196], 0.9 * sigh);
            drawSparkle(ctx, hcx - 48, oy - 172 - 8 * sigh, 5.2, [255, 228, 152], 0.9 * sigh);
          }
        },
      };
    }

    case "stretch_refresh": {
      const st = Math.sin(Math.max(0, Math.min(1, (p - 0.06) / 0.6)) * Math.PI) ** 0.85;
      const se = Math.sin(Math.max(0, Math.min(1, (p - 0.64) / 0.28)) * Math.PI);
      const wig = Math.sin(p * 6 * Math.PI) * st;
      const dI = p > 0.1 && p < 0.48 ? 2 : p >= 0.48 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 88) % 99,
        overrides: {
          front: { dy: 11.5 * st - 3 * se, ...rot(0.06 * st + 0.03 * wig) },
          head: { dy: 2.8 * st, ...rot(0.14 * st + 0.05 * wig) },
          L_shoulder: rot(0.92 * st),
          L_arm: rot(-0.22 * st),
          R_shoulder: rot(1.05 * st),
          R_arm: rot(-0.2 * st),
          hair_L: rot(-0.18 * st),
          hair_r: rot(-0.18 * st),
          BlueRibon_L: rot(-0.32 * st),
          BlueRibon_R: rot(-0.28 * st),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          if (st > 0.12) {
            const sa = 0.92 * st;
            drawSparkle(ctx, hcx - 56, oy - 182 - 16 * p, 7.2 * st, [112, 232, 188], sa);
            drawSparkle(ctx, hcx + 58, oy - 190 - 14 * p, 6.4 * st, [152, 214, 255], sa);
            drawSparkle(ctx, hcx + 4, oy - 216 - 10 * p, 5.4 * st, [255, 236, 146], sa);
          }
          if (se > 0.1) drawBlossom(ctx, hcx + 48, oy - 146 - 16 * se, 6.2, se * 2, 0.86 * se);
        },
      };
    }

    case "read_notes": {
      const env = smoothstep(p / 0.15) * smoothstep((1 - p) / 0.18);
      const nod = Math.sin(Math.max(0, Math.min(1, (p - 0.14) / 0.42)) * TAU) * env;
      const aha = Math.sin(Math.max(0, Math.min(1, (p - 0.52) / 0.34)) * Math.PI);
      const bulbU = p >= 0.5 ? Math.min(1, (p - 0.5) / 0.38) : 0;
      const dI = p > 0.1 && p < 0.51 ? 1 : p >= 0.51 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 88) % 99,
        overrides: {
          front: { dy: -3 * env + 5.5 * aha, ...rot(-0.06 * env + 0.07 * aha) },
          head: rot((-0.15 - 0.07 * nod + 0.24 * aha) * env),
          R_shoulder: rot((0.38 + 0.36 * aha) * env),
          R_arm: rot(-0.34 * env),
          L_shoulder: rot(0.18 * env),
          hair_L: rot(0.08 * env - 0.12 * aha),
          hair_r: rot(0.08 * env - 0.12 * aha),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          drawNotebookBulb(ctx, hcx - 56, oy - 122, 3.5 * Math.sin(p * 4 * Math.PI), bulbU, 0.96 * env);
        },
      };
    }

    case "peek_wave": {
      const env = smoothstep(p / 0.14) * smoothstep((1 - p) / 0.18);
      const wave = Math.sin(p * TAU * 3) * env;
      const hop = Math.sin(p * Math.PI) ** 1.2 * 5;
      const dI = p > 0.45 && p < 0.53 ? 2 : p > 0.08 && p < 0.86 ? 7 : 0;
      return {
        waitTime: (p * 92) % 99,
        overrides: {
          front: { dx: -8 * env, dy: hop, ...rot(0.08 * env + 0.03 * wave) },
          head: rot(0.15 * env + 0.06 * wave),
          R_shoulder: rot((1.26 + 0.34 * wave) * env),
          R_arm: rot((-0.24 + 0.38 * wave) * env),
          L_shoulder: rot(-0.14 * env),
          hair_L: rot(-0.1 * env - 0.06 * wave),
          hair_r: rot(-0.1 * env - 0.06 * wave),
          BlueRibon_L: rot(-0.22 * env),
          BlueRibon_R: rot(-0.18 * env),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          const sa = 0.93 * env;
          drawSparkle(ctx, hcx - 58, crown + 18 - 12 * p, 7.2 * (0.75 + 0.3 * Math.sin(p * 10)), [255, 198, 112], sa);
          drawSparkle(ctx, hcx + 52, crown + 12 - 10 * p, 5.8, [132, 218, 255], sa);
          if (p > 0.2 && p < 0.85) {
            const hu = (p - 0.2) / 0.65;
            drawHeart(ctx, hcx - 44 - 6 * hu, crown + 8 - 22 * hu, 6.2, 0.18, 0.88 * Math.sin(hu * Math.PI));
          }
        },
      };
    }

    case "star_wish": {
      const env = smoothstep(p / 0.18) * smoothstep((1 - p) / 0.2);
      const fy = 6.5 * env + 2.5 * Math.sin(p * TAU) * env;
      const dI = p > 0.14 && p < 0.46 ? 2 : p >= 0.46 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 80) % 99,
        overrides: {
          front: { dy: fy, ...rot(0.045 * env) },
          head: { dy: 1.8 * env, ...rot(0.18 * env) },
          L_shoulder: rot(0.42 * env),
          L_arm: rot(-0.52 * env),
          R_shoulder: rot(0.5 * env),
          R_arm: rot(-0.56 * env),
          hair_L: rot(-0.14 * env),
          hair_r: rot(-0.14 * env),
          skirtL: rot(0.1 * env),
          skirtR: rot(-0.1 * env),
          BlueRibon_L: rot(-0.28 * env),
          BlueRibon_R: rot(-0.24 * env),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          const a = 0.95 * env;
          if (a <= 0.02) return;
          const cx = hcx;
          const cy = crown - 6;
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(cx, cy, 54, 14, 0, 0, TAU);
          ctx.strokeStyle = `rgba(56,148,224,${(a * 0.72).toFixed(3)})`;
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.strokeStyle = `rgba(255,222,110,${(a * 0.95).toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
          for (let sk = 0; sk < 3; sk++) {
            const ang = p * TAU * 1.5 + (sk * TAU) / 3;
            const sx = cx + 54 * Math.cos(ang);
            const sy = cy + 14 * Math.sin(ang);
            const sz = 8.0 + 1.8 * Math.sin(ang);
            drawStar(ctx, sx, sy, sz, sz * 0.44, ang, sk % 2 === 0 ? [255, 212, 68] : [92, 196, 255], sk % 2 === 0 ? [186, 112, 16] : [36, 114, 196], a);
          }
          drawSparkle(ctx, hcx - 58, oy - 120 - 24 * p, 6.8, [78, 184, 245], a);
          drawSparkle(ctx, hcx + 60, oy - 134 - 20 * p, 6.2, [245, 192, 58], a);
        },
      };
    }

    case "shy_peek": {
      const env = smoothstep(p / 0.18) * smoothstep((1 - p) / 0.22);
      const p1 = Math.sin(Math.max(0, Math.min(1, (p - 0.16) / 0.26)) * Math.PI);
      const p2 = Math.sin(Math.max(0, Math.min(1, (p - 0.44) / 0.34)) * Math.PI);
      const peek = 0.75 * p1 + p2;
      const dI = (p > 0.22 && p < 0.27) || (p > 0.46 && p < 0.51) ? 2 : p > 0.53 && p < 0.83 ? 7 : 0;
      return {
        waitTime: (p * 74) % 99,
        overrides: {
          front: { dx: 9 * env, dy: (-9.5 + 3.5 * peek) * env, ...rot(-0.075 * env) },
          head: { dy: -2 * env + 2.5 * peek, ...rot((-0.17 + 0.2 * peek) * env) },
          L_shoulder: rot(0.46 * env),
          L_arm: rot(-0.34 * env),
          R_shoulder: rot(0.22 * env),
          hair_L: rot(0.08 * env - 0.07 * peek),
          hair_r: rot(0.08 * env - 0.07 * peek),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          const cy = oy - 190;
          if (p > 0.14 && p < 0.78) {
            const u = (p - 0.14) / 0.64;
            drawSweatdrop(ctx, hcx + 46, cy + 18 + 16 * u, 6.2, 0.94 * Math.sin(u * Math.PI));
          }
          if (p > 0.48 && p < 0.88) {
            const u2 = (p - 0.48) / 0.4;
            const pa = 0.92 * Math.sin(u2 * Math.PI);
            drawSparkle(ctx, hcx - 48, cy + 12 - 10 * u2, 6.4, [255, 168, 210], pa);
            drawSparkle(ctx, hcx + 58, cy + 28 - 8 * u2, 5.2, [255, 198, 226], pa);
          }
        },
      };
    }

    case "twirl_happy": {
      const env = smoothstep(p / 0.15) * smoothstep((1 - p) / 0.2);
      const h1 = Math.sin(Math.max(0, Math.min(1, (p - 0.1) / 0.34)) * Math.PI);
      const h2 = Math.sin(Math.max(0, Math.min(1, (p - 0.42) / 0.36)) * Math.PI);
      const lift = 15 * h1 + 11 * h2;
      const squash = Math.sin(Math.max(0, Math.min(1, p / 0.14)) * Math.PI) * 4.5;
      const sway = Math.sin(p * TAU * 2) * env;
      const flare = Math.max(h1, h2) * env;
      const dI = p > 0.07 && p < 0.82 ? 7 : p >= 0.84 && p < 0.9 ? 2 : 0;
      const blossoms: [number, number, number, number, number, number][] = [
        [hcx - 64, oy - 78, 8.2, 0.2, 0.08, 0.78],
        [hcx + 68, oy - 86, 7.8, -0.5, 0.14, 0.84],
        [hcx - 44, oy - 134, 6.8, 0.9, 0.22, 0.88],
        [hcx + 50, oy - 142, 7.2, -0.8, 0.28, 0.9],
        [hcx + 2, oy - 168, 8.6, 0.1, 0.34, 0.92],
        [hcx - 20, oy - 106, 6.4, 0.6, 0.4, 0.92],
      ];
      return {
        waitTime: (p * 110) % 99,
        overrides: {
          front: { dy: lift - squash, ...rot(0.095 * sway) },
          head: rot(0.13 * sway + 0.05 * flare),
          L_shoulder: rot(0.56 * env + 0.16 * flare),
          L_arm: rot(-0.42 * env),
          R_shoulder: rot(0.62 * env + 0.18 * flare),
          R_arm: rot(-0.46 * env),
          skirtL: rot(0.24 * flare + 0.08 * sway),
          skirtR: rot(-0.24 * flare + 0.08 * sway),
          BlueRibon_L: rot(-0.44 * flare - 0.14 * sway),
          BlueRibon_R: rot(-0.4 * flare - 0.14 * sway),
          hair_L: rot(-0.18 * flare - 0.1 * sway),
          hair_r: rot(-0.18 * flare - 0.1 * sway),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          for (const [bx0, by0, rad, ang0, t0, t1] of blossoms) {
            if (p < t0 || p > t1) continue;
            const u = (p - t0) / (t1 - t0);
            drawBlossom(ctx, bx0 + 16 * Math.sin(u * 4.5 + ang0), by0 - 68 * u, rad, ang0 + u * 2.6, 0.95 * Math.sin(u * Math.PI));
          }
          if (p > 0.12 && p < 0.88) {
            const su = (p - 0.12) / 0.76;
            const sa = 0.88 * Math.sin(su * Math.PI);
            drawSparkle(ctx, hcx - 56 + 10 * Math.cos(su * 7), oy - 188 - 18 * su, 6.8, [150, 212, 255], sa);
            drawSparkle(ctx, hcx + 58 - 10 * Math.sin(su * 7), oy - 196 - 14 * su, 5.8, [255, 224, 150], sa);
          }
        },
      };
    }

    case "sleepy_yawn": {
      let overrides: Record<string, BoneOverride>;
      if (p <= 0.57) {
        const u = p / 0.57;
        const doze = smoothstep(u / 0.32);
        const dip = 0.08 * Math.sin(u * Math.PI * 3) * doze;
        overrides = {
          front: { dy: -5.5 * doze - 1.5 * Math.sin(u * 4 * Math.PI) * doze, ...rot(-0.08 * doze) },
          head: { dy: -2.5 * doze, ...rot((-0.23 - dip) * doze) },
          L_shoulder: rot(-0.08 * doze),
          R_shoulder: rot(-0.06 * doze),
          hair_L: rot(0.1 * doze),
          hair_r: rot(0.1 * doze),
          Expression: { dI: p > 0.07 ? 2 : 0 },
        };
      } else if (p <= 0.7) {
        const jolt = Math.sin(((p - 0.57) / 0.13) * Math.PI);
        overrides = {
          front: { dy: 11.5 * jolt, ...rot(0.09 * jolt) },
          head: { dy: 3 * jolt, ...rot(0.17 * jolt) },
          L_shoulder: rot(0.44 * jolt),
          R_shoulder: rot(0.44 * jolt),
          hair_L: rot(-0.2 * jolt),
          hair_r: rot(-0.2 * jolt),
          skirtL: rot(0.12 * jolt),
          skirtR: rot(-0.12 * jolt),
          Expression: { dI: 0 },
        };
      } else {
        const u = (p - 0.7) / 0.3;
        const env = 1 - smoothstep(u);
        const sway = Math.sin(u * Math.PI * 2.5) * env;
        overrides = {
          front: { dy: -2 * env, ...rot(0.045 * sway) },
          head: rot(0.12 * sway),
          L_shoulder: rot(0.16 * env),
          hair_L: rot(-0.08 * sway),
          hair_r: rot(-0.08 * sway),
          Expression: { dI: p < 0.89 ? 7 : p < 0.94 ? 2 : 0 },
        };
      }
      const zzzs: [number, number, number, number, number][] = [
        [hcx + 34, crown + 10, 8.8, 0.1, 0.44],
        [hcx + 46, crown + 4, 10.4, 0.22, 0.56],
        [hcx + 56, crown - 2, 11.8, 0.34, 0.6],
      ];
      return {
        waitTime: (p * 84) % 99,
        overrides,
        drawVfx: (ctx) => {
          for (const [zx0, zy0, zsz, t0, t1] of zzzs) {
            if (p < t0 || p > t1) continue;
            const u = (p - t0) / (t1 - t0);
            drawZzz(ctx, zx0 + 10 * u, zy0 - 26 * u, zsz * (0.85 + 0.25 * u), 0.92 * Math.sin(u * Math.PI));
          }
          if (p >= 0.57 && p <= 0.72) {
            const eu = (p - 0.57) / 0.15;
            drawExclaim(ctx, hcx + 50, crown + 10 - 12 * eu, 11.5 * (0.85 + 0.25 * Math.sin(eu * Math.PI)), Math.sin(eu * Math.PI));
          }
          if (p >= 0.72 && p <= 0.92) {
            const su = (p - 0.72) / 0.2;
            drawSweatdrop(ctx, hcx + 44, crown + 20 + 14 * su, 5.6, 0.88 * Math.sin(su * Math.PI));
          }
        },
      };
    }

    default:
      return null;
  }
}
