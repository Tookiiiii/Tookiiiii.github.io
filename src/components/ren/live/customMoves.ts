/**
 * Continuous-time 60/120fps procedural skeletal moves & HiDPI Canvas vector VFX.
 * Evaluates smoothly at any fractional phase p in [0, 1] with zero frame-stepping jitter.
 */

import type { BoneOverride } from "./armatureEngine";
import { smoothstep } from "./armatureEngine";
import {
  drawExclaim,
  drawFallingPetal,
  drawHeart,
  drawMagicArc,
  drawMusicNote,
  drawNotebookBulb,
  drawSparkle,
  drawSweatdrop,
  drawTeacup,
  drawZzz,
  VFX_HCX,
  VFX_OX,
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
      const dI = (p > 0.16 && p < 0.23) || (p > 0.34 && p < 0.41) ? 9 : p > 0.54 && p < 0.85 ? 7 : 0;
      return {
        waitTime: (p * 94) % 99,
        overrides: {
          front: rot(bAng),
          head: rot(hAng),
          hair_L: rot(-hAng * 0.3),
          hair_r: rot(-hAng * 0.3),
          Expression: { dI },
        },
      };
    }

    case "pet_blush": {
      const env = Math.sin(p * Math.PI) ** 0.75;
      const nuzzle = Math.sin(p * Math.PI * 3) * env;
      const squish = Math.sin(p * Math.PI * 2) ** 2 * env;
      const dI = p > 0.09 && p < 0.46 ? 8 : p >= 0.46 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 86) % 99,
        overrides: {
          front: { dy: -4.5 * squish, ...rot(0.05 * nuzzle) },
          head: { dy: -2 * squish, ...rot(0.16 * nuzzle) },
          L_shoulder: rot(0.12 * env),
          R_shoulder: rot(-0.08 * env),
          hair_L: rot(-0.08 * nuzzle),
          hair_r: rot(-0.08 * nuzzle),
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
      const dI = p < 0.46 ? 8 : p < 0.94 ? 7 : 8;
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
          L_shoulder: rot(0.24 + 0.16 * Math.cos(beat)),
          R_shoulder: rot(0.22 + 0.2 * Math.sin(beat)),
          hair_L: rot(-0.1 * lag),
          hair_r: rot(-0.1 * lag),
          skirtL: rot(0.11 * lag),
          skirtR: rot(-0.11 * lag),
          BlueRibon_L: rot(-0.18 * lag),
          BlueRibon_R: rot(-0.16 * lag),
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
          hair_L: rot(0.07 + 0.02 * sway),
          hair_r: rot(0.07 + 0.02 * sway),
          BlueRibon_L: rot(0.08 * sway),
          BlueRibon_R: rot(0.08 * sway),
          Expression: { dI: 8 },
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
      // Dedicated symmetric two-hands-together teacup hold (Cup 2 verified: both lace sleeves meet level at chest!)
      const env = smoothstep(p / 0.16) * smoothstep((1 - p) / 0.18);
      const sip = Math.sin(Math.max(0, Math.min(1, (p - 0.22) / 0.36)) * Math.PI);
      const sigh = Math.sin(Math.max(0, Math.min(1, (p - 0.56) / 0.28)) * Math.PI);
      const dI = p > 0.24 && p < 0.58 ? 8 : p >= 0.58 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 80) % 99,
        overrides: {
          front: { dy: -2 * env - 1.5 * sip + 2.5 * sigh, ...rot(-0.03 * env) },
          head: { dy: -1.5 * env - 1.2 * sip, ...rot((-0.1 - 0.1 * sip + 0.08 * sigh) * env) },
          L_shoulder: rot((-0.24 + 0.14 * sip) * env),
          L_arm: { dI: 0, ...rot((0.28 + 0.08 * sip) * env) },
          L_hand: { dI: 3, ...rot(-0.2 * env) },
          R_shoulder: rot((-0.08 + 0.14 * sip) * env),
          R_arm: { dI: 0, ...rot((-1.24 + 0.12 * sip) * env) },
          R_hand: { dI: 3, ...rot(0.48 * env) },
          hair_L: rot(0.05 * sip),
          hair_r: rot(0.05 * sip),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          // Nestled squarely between both cupped hands, lifting smoothly to her lips on sip
          drawTeacup(ctx, hcx + 2.5, oy - 110 - 11 * sip, 0.94, p * 1.8, 0.96 * env);
          if (sigh > 0.08) {
            drawSparkle(ctx, hcx + 46, oy - 184 - 10 * sigh, 6.4, [132, 232, 196], 0.9 * sigh);
            drawSparkle(ctx, hcx - 48, oy - 172 - 8 * sigh, 5.2, [255, 228, 152], 0.9 * sigh);
          }
        },
      };
    }

    case "read_notes": {
      // Dedicated symmetric two-hands-together open notebook hold (Book 4 verified!)
      const env = smoothstep(p / 0.15) * smoothstep((1 - p) / 0.18);
      const nod = Math.sin(Math.max(0, Math.min(1, (p - 0.14) / 0.42)) * TAU) * env;
      const aha = Math.sin(Math.max(0, Math.min(1, (p - 0.52) / 0.34)) * Math.PI);
      const bulbU = p >= 0.5 ? Math.min(1, (p - 0.5) / 0.38) : 0;
      const dI = p > 0.1 && p < 0.51 ? 1 : p >= 0.51 && p < 0.88 ? 7 : 0;
      return {
        waitTime: (p * 88) % 99,
        overrides: {
          front: { dy: -2.5 * env + 4.5 * aha, ...rot(-0.04 * env + 0.05 * aha) },
          head: rot((-0.14 - 0.06 * nod + 0.2 * aha) * env),
          L_shoulder: rot((-0.18 + 0.08 * aha) * env),
          L_arm: { dI: 0, ...rot(0.22 * env) },
          L_hand: { dI: 3, ...rot(-0.15 * env) },
          R_shoulder: rot((-0.12 + 0.1 * aha) * env),
          R_arm: { dI: 0, ...rot(-1.1 * env) },
          R_hand: { dI: 3, ...rot(0.45 * env) },
          hair_L: rot(0.05 * env - 0.06 * aha),
          hair_r: rot(0.05 * env - 0.06 * aha),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          drawNotebookBulb(ctx, hcx + 2, oy - 110 - 3 * aha, 2.2 * Math.sin(p * 4 * Math.PI), bulbU, 0.96 * env);
        },
      };
    }

    case "shy_peek": {
      const env = smoothstep(p / 0.18) * smoothstep((1 - p) / 0.22);
      const p1 = Math.sin(Math.max(0, Math.min(1, (p - 0.16) / 0.26)) * Math.PI);
      const p2 = Math.sin(Math.max(0, Math.min(1, (p - 0.44) / 0.34)) * Math.PI);
      const peek = 0.75 * p1 + p2;
      const dI = (p > 0.22 && p < 0.27) || (p > 0.46 && p < 0.51) ? 9 : p > 0.53 && p < 0.83 ? 7 : 0;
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
      // 🌸 落花接瓣: stows staff, extends her right arm straight forward-left with gravity-draped bell sleeve (R_arm dI=4)
      // and bespoke palm-up catching hand (R_hand dI=6), gazes up at drifting sakura petals, catches a hero petal
      // right on her outstretched open palm, blinks softly, and smiles warmly as it drifts away on the breeze!
      const env = smoothstep(p / 0.14) * smoothstep((1 - p) / 0.18);
      const reach = smoothstep(Math.max(0, Math.min(1, (p - 0.08) / 0.24))) * smoothstep((1 - p) / 0.18);
      const lookDown = smoothstep(Math.max(0, Math.min(1, (p - 0.50) / 0.14))) * smoothstep((1 - p) / 0.18);
      const sway = Math.sin(p * TAU * 1.5) * env;
      const breath = Math.sin(p * TAU * 2) * env;

      // Soft upward gaze -> gentle blink right when petal lands -> warm smile gazing at her outstretched palm!
      const dI =
        p > 0.49 && p < 0.54
          ? 9
          : p >= 0.54 && p < 0.88
            ? 7
            : 0;

      // Arm reaches slightly higher while catching, then settles tenderly as she looks at the landed petal
      const upReach = 1 - lookDown;
      const rShoulderAng = (0.88 + 0.09 * upReach + 0.025 * breath) * reach;
      const rArmAng = (1.28 - 0.02 * upReach) * reach;
      const rHandAng = (1.20 - 0.02 * upReach) * reach;
      const frontDy = 2.0 * env + 1.0 * breath;
      const headPitch = (0.15 * upReach - 0.04 * lookDown) * env;

      // Switch to bespoke gravity-draped forward sleeve (R_arm dI=4) & palm-up catching hand (R_hand dI=6) once arm extends
      const extended = reach > 0.35;

      // Exact closed-form VFX coordinates matching R_hand palm hollow (verified via Python QA at 0.1px accuracy)
      const palmX = VFX_OX - 57.8;
      const palmY = VFX_OY - (114.4 + 4.8 * upReach + 0.78 * frontDy + 1.1 * breath);

      // 14 fluttering background sakura/white petals drifting diagonally down from upper-right to lower-left
      const petals: [number, number, number, number, number, number, boolean][] = [
        [hcx + 72, crown - 42, 6.2, 0.3, 0.00, 0.68, false],
        [hcx + 18, crown - 48, 5.4, -0.5, 0.04, 0.74, true],
        [hcx - 42, crown - 38, 6.6, 0.8, 0.08, 0.78, false],
        [hcx + 84, crown - 12, 5.0, -0.9, 0.12, 0.82, true],
        [hcx + 46, crown - 44, 6.8, 0.2, 0.16, 0.86, false],
        [hcx - 12, crown - 46, 5.6, -0.3, 0.20, 0.88, false],
        [hcx + 64, crown - 26, 4.8, 1.1, 0.24, 0.90, true],
        [hcx - 62, crown - 34, 6.0, -0.7, 0.28, 0.92, false],
        [hcx + 30, crown - 44, 5.2, 0.5, 0.32, 0.94, true],
        [hcx + 78, crown - 24, 6.4, -0.4, 0.36, 0.96, false],
        [hcx + 2, crown - 42, 5.8, 0.9, 0.42, 0.98, false],
        [hcx - 34, crown - 36, 4.9, -0.6, 0.48, 0.99, true],
        [hcx + 54, crown - 40, 6.1, 0.4, 0.54, 1.00, false],
        [hcx + 12, crown - 38, 5.3, -0.8, 0.60, 1.00, true],
      ];

      return {
        waitTime: (p * 86) % 99,
        overrides: {
          front: { dy: frontDy, ...rot((0.035 + 0.015 * upReach) * env + 0.015 * sway) },
          head: { dy: 1.0 * env, ...rot(headPitch) },
          // Left arm relaxes gracefully down along her right skirt
          L_shoulder: rot((-0.34 + 0.03 * sway) * reach),
          L_arm: { dI: 0, ...rot(-2.22 * reach) },
          L_hand: { dI: 1, ...rot(0.25 * reach) },
          // Right arm reaches straight out forward-left with downward-draped bell sleeve & palm-up catching hand!
          R_shoulder: { dI: 1, ...rot(rShoulderAng) },
          R_arm: { dI: extended ? 4 : 0, ...rot(rArmAng) },
          R_hand: { dI: extended ? 6 : 1, ...rot(rHandAng) },
          skirtL: rot(0.09 * env + 0.04 * sway),
          skirtR: rot(-0.09 * env + 0.04 * sway),
          BlueRibon_L: rot(-0.12 * env - 0.06 * sway),
          BlueRibon_R: rot(-0.10 * env - 0.06 * sway),
          hair_L: rot(-0.05 * env - 0.03 * sway),
          hair_r: rot(-0.05 * env - 0.03 * sway),
          Expression: { dI },
        },
        drawVfx: (ctx) => {
          // 1. Ambient drifting shower of 14 fluttering petals
          for (const [px0, py0, sz, ang0, t0, t1, pale] of petals) {
            if (p < t0 || p > t1) continue;
            const u = (p - t0) / (t1 - t0);
            const a = Math.sin(u * Math.PI) * 0.92;
            const px = px0 - 68 * u + 14 * Math.sin(u * 5.2 + ang0);
            const py = py0 + 215 * u;
            drawFallingPetal(ctx, px, py, sz, ang0 + u * 2.8, u * 6.5 + ang0, pale, a);
          }

          // 2. Hero petal: drifts gently from upper-right sky -> lands right onto her outstretched palm (p=0.52) ->
          //    rests softly on her cupped palm as she smiles -> lifts away on a gentle breeze (p=0.80..0.98)
          if (p >= 0.14 && p <= 0.98) {
            let hx = palmX;
            let hy = palmY;
            let hang = 0.22;
            let htumble = 0.14;
            let ha = 0.98;
            if (p < 0.52) {
              const u = (p - 0.14) / 0.38;
              const eu = smoothstep(u);
              hx = palmX + 64 * (1 - eu) + Math.sin(u * Math.PI * 2.5) * 11 * (1 - eu);
              hy = palmY - 122 * (1 - eu);
              hang = 0.22 + (1 - eu) * 2.4;
              htumble = (1 - eu) * 5.2;
              ha = smoothstep(u / 0.18) * 0.98;
            } else if (p <= 0.8) {
              const u = (p - 0.52) / 0.28;
              hx = palmX + Math.sin(u * Math.PI) * 1.1;
              hy = palmY - 1.0 * Math.sin(u * Math.PI * 2);
              hang = 0.2 + 0.08 * Math.sin(u * Math.PI * 2);
              htumble = 0.1;
            } else {
              const u = (p - 0.8) / 0.18;
              const eu = smoothstep(u);
              hx = palmX - 42 * eu - 8 * Math.sin(u * 4);
              hy = palmY - 16 * eu + 18 * eu * eu;
              hang = 0.2 - eu * 1.8;
              htumble = eu * 4.0;
              ha = (1 - eu) * 0.96;
            }
            drawFallingPetal(ctx, hx, hy, 7.2, hang, htumble, false, ha);
          }

          // 3. Soft pink-gold shimmer right as the hero petal settles in her outstretched palm (p=0.50..0.78)
          if (p > 0.5 && p < 0.78) {
            const su = (p - 0.5) / 0.28;
            const sa = Math.sin(su * Math.PI) * 0.92;
            drawSparkle(ctx, palmX - 11, palmY - 11 - 6 * su, 5.2, [255, 194, 224], sa);
            drawSparkle(ctx, palmX + 11, palmY - 7 - 8 * su, 4.2, [255, 240, 182], sa);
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
          Expression: { dI: p > 0.07 ? 8 : 0 },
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
          Expression: { dI: p < 0.89 ? 7 : p < 0.94 ? 9 : 0 },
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
