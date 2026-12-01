/**
 * Real-time lifelike layer (refined subtle breeze tuning):
 * 1. Gentle cursor Look-At (subtle head & torso gaze tracking)
 * 2. High-damping restrained spring physics for ribbons, hair tips & skirt
 *    - Never rotates hair_back (prevents silhouette/crown seams)
 *    - Drag velocity feeds a bounded target sway (never accumulates/explodes)
 * 3. Organic random eye blinking (uses gentle flat-brow blink dI=9)
 */

import type { BoneOverride } from "./armatureEngine";

interface SpringState {
  pos: number;
  vel: number;
}

export class RenLifelikeSystem {
  private lookX = 0;
  private lookY = 0;
  private targetLookX = 0;
  private targetLookY = 0;

  private dragSwayX = 0;
  private dragSwayY = 0;

  private hairSpring: SpringState = { pos: 0, vel: 0 };
  private ribbonSpring: SpringState = { pos: 0, vel: 0 };
  private skirtSpring: SpringState = { pos: 0, vel: 0 };
  private bodyBounce: SpringState = { pos: 0, vel: 0 };

  private lastLookX = 0;
  private nextBlinkAt = 2400;
  private blinkEndAt = 0;
  private clockMs = 0;

  public setTargetLook(nx: number, ny: number): void {
    this.targetLookX = Math.max(-1, Math.min(1, nx));
    this.targetLookY = Math.max(-1, Math.min(1, ny));
  }

  public injectDragImpulse(vx: number, vy: number): void {
    // Smoothly map instantaneous drag velocity (px/s) into a bounded gentle breeze target (never += runaway!)
    const tx = Math.tanh(-vx / 1400);
    const ty = Math.tanh(-vy / 1600);
    this.dragSwayX = this.dragSwayX * 0.65 + tx * 0.35;
    this.dragSwayY = this.dragSwayY * 0.65 + ty * 0.35;
  }

  private stepSpring(
    s: SpringState,
    target: number,
    stiffness: number,
    damping: number,
    maxAbs: number,
    dt: number
  ): number {
    const force = (target - s.pos) * stiffness - s.vel * damping;
    s.vel += force * dt;
    s.pos += s.vel * dt;
    if (s.pos > maxAbs) {
      s.pos = maxAbs;
      if (s.vel > 0) s.vel *= 0.2;
    } else if (s.pos < -maxAbs) {
      s.pos = -maxAbs;
      if (s.vel < 0) s.vel *= 0.2;
    }
    return s.pos;
  }

  public update(
    dtSec: number,
    options: { allowLookAt: boolean; allowBlink: boolean; allowPhysics: boolean }
  ): { overrides: Record<string, BoneOverride>; autoBlink: boolean } {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.clockMs += dt * 1000;

    // Rapidly decay drag breeze back to rest once user stops dragging
    const dragDecay = Math.exp(-9.0 * dt);
    this.dragSwayX *= dragDecay;
    this.dragSwayY *= dragDecay;

    // 1. Subtle cursor look-at
    const goalX = options.allowLookAt ? this.targetLookX : 0;
    const goalY = options.allowLookAt ? this.targetLookY : 0;
    const lerpRate = 1 - Math.exp(-6.5 * dt);
    this.lookX += (goalX - this.lookX) * lerpRate;
    this.lookY += (goalY - this.lookY) * lerpRate;

    const lookVelX = Math.max(-2.5, Math.min(2.5, (this.lookX - this.lastLookX) / dt));
    this.lastLookX = this.lookX;

    // 2. Critically-damped, tightly bounded breeze physics (natural sway, zero clipping/seams)
    const hairTarget = options.allowPhysics
      ? -this.lookX * 0.028 - lookVelX * 0.006 + this.dragSwayX * 0.055
      : 0;
    const ribbonTarget = options.allowPhysics
      ? -this.lookX * 0.048 - lookVelX * 0.01 + this.dragSwayX * 0.13
      : 0;
    const skirtTarget = options.allowPhysics
      ? -this.lookX * 0.02 + this.dragSwayX * 0.04
      : 0;
    const bounceTarget = options.allowPhysics ? this.dragSwayY * 0.35 : 0;

    // Near-critical damping (2*sqrt(k)) ensures silky settling with zero frantic whipping
    const hair = this.stepSpring(this.hairSpring, hairTarget, 95, 17.5, 0.065, dt);
    const ribbon = this.stepSpring(this.ribbonSpring, ribbonTarget, 68, 13.5, 0.14, dt);
    const skirt = this.stepSpring(this.skirtSpring, skirtTarget, 110, 19.0, 0.045, dt);
    const bounce = this.stepSpring(this.bodyBounce, bounceTarget, 120, 20.0, 0.4, dt);

    // 3. Organic random eye blink every 3.2~5.8s
    let autoBlink = false;
    if (options.allowBlink) {
      if (this.clockMs >= this.nextBlinkAt) {
        this.blinkEndAt = this.clockMs + 125;
        this.nextBlinkAt = this.clockMs + 3200 + Math.random() * 2600;
      }
      autoBlink = this.clockMs < this.blinkEndAt;
    }

    const overrides: Record<string, BoneOverride> = {};

    if (options.allowLookAt || Math.abs(this.lookX) > 0.002 || Math.abs(this.lookY) > 0.002 || Math.abs(bounce) > 0.002) {
      const headRot = -this.lookX * 0.095 - this.lookY * 0.055;
      const bodyRot = -this.lookX * 0.026;
      overrides.front = { dkx: bodyRot, dky: -bodyRot, dy: bounce * 5.0 };
      overrides.head = { dkx: headRot, dky: -headRot, dy: -this.lookY * 1.4 };
    }

    if (options.allowPhysics) {
      // Only sway hair tips, ribbons & skirt; leave hair_back locked so crown silhouette never splits!
      overrides.hair_L = { dkx: hair, dky: -hair };
      overrides.hair_r = { dkx: hair * 0.9, dky: -hair * 0.9 };
      overrides.BlueRibon_L = { dkx: ribbon, dky: -ribbon };
      overrides.BlueRibon_R = { dkx: ribbon * 0.88, dky: -ribbon * 0.88 };
      overrides.skirtL = { dkx: skirt, dky: -skirt };
      overrides.skirtR = { dkx: skirt * 0.92, dky: -skirt * 0.92 };
    }

    return { overrides, autoBlink };
  }
}

export function mergeBoneOverrides(
  base: Record<string, BoneOverride> | undefined,
  extra: Record<string, BoneOverride>
): Record<string, BoneOverride> {
  const out: Record<string, BoneOverride> = {};
  if (base) {
    for (const [k, v] of Object.entries(base)) out[k] = { ...v };
  }
  for (const [k, v] of Object.entries(extra)) {
    const cur = out[k];
    if (!cur) {
      out[k] = { ...v };
    } else {
      out[k] = {
        dx: (cur.dx ?? 0) + (v.dx ?? 0),
        dy: (cur.dy ?? 0) + (v.dy ?? 0),
        scx: (cur.scx ?? 1) * (v.scx ?? 1),
        scy: (cur.scy ?? 1) * (v.scy ?? 1),
        dkx: (cur.dkx ?? 0) + (v.dkx ?? 0),
        dky: (cur.dky ?? 0) + (v.dky ?? 0),
        dI: cur.dI !== undefined ? cur.dI : v.dI,
        alphaMul: (cur.alphaMul ?? 1) * (v.alphaMul ?? 1),
      };
    }
  }
  return out;
}
