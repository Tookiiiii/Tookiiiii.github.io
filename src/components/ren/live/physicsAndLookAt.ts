/**
 * Real-time lifelike layer:
 * 1. Cursor Look-At (gentle head & torso gaze tracking)
 * 2. Second-order spring physics for hair, ribbons, flower & skirt (reacts to gaze, motion & drag!)
 * 3. Organic random eye blinking (never interferes with closed-eye / happy-eye animations)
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
    // Convert screen drag velocity (px/s) into gentle hair/ribbon/skirt inertia
    const hx = Math.max(-1.6, Math.min(1.6, vx * 0.0018));
    const hy = Math.max(-1.2, Math.min(1.2, vy * 0.0015));
    this.hairSpring.vel += hx * 9.5;
    this.ribbonSpring.vel += hx * 14.5;
    this.skirtSpring.vel += hx * 7.5;
    this.bodyBounce.vel += hy * 10.0;
  }

  private stepSpring(s: SpringState, target: number, stiffness: number, damping: number, dt: number): number {
    const force = (target - s.pos) * stiffness - s.vel * damping;
    s.vel += force * dt;
    s.pos += s.vel * dt;
    // Clamp extreme excursions for neat silhouette
    if (s.pos > 0.65) { s.pos = 0.65; s.vel *= 0.3; }
    if (s.pos < -0.65) { s.pos = -0.65; s.vel *= 0.3; }
    return s.pos;
  }

  public update(
    dtSec: number,
    options: { allowLookAt: boolean; allowBlink: boolean; allowPhysics: boolean }
  ): { overrides: Record<string, BoneOverride>; autoBlink: boolean } {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.clockMs += dt * 1000;

    // 1. Smooth cursor look-at
    const goalX = options.allowLookAt ? this.targetLookX : 0;
    const goalY = options.allowLookAt ? this.targetLookY : 0;
    const lerpRate = 1 - Math.exp(-7.5 * dt);
    this.lookX += (goalX - this.lookX) * lerpRate;
    this.lookY += (goalY - this.lookY) * lerpRate;

    const lookVelX = (this.lookX - this.lastLookX) / dt;
    this.lastLookX = this.lookX;

    // 2. Second-order spring physics driven by gaze angular acceleration + drag impulses
    const hairTarget = options.allowPhysics ? -this.lookX * 0.065 - lookVelX * 0.012 : 0;
    const ribbonTarget = options.allowPhysics ? -this.lookX * 0.11 - lookVelX * 0.022 : 0;
    const skirtTarget = options.allowPhysics ? -this.lookX * 0.045 : 0;

    const hair = this.stepSpring(this.hairSpring, hairTarget, 78, 8.2, dt);
    const ribbon = this.stepSpring(this.ribbonSpring, ribbonTarget, 52, 5.4, dt);
    const skirt = this.stepSpring(this.skirtSpring, skirtTarget, 90, 9.5, dt);
    const bounce = this.stepSpring(this.bodyBounce, 0, 110, 10.5, dt);

    // 3. Organic random eye blink every 3.0~5.6s
    let autoBlink = false;
    if (options.allowBlink) {
      if (this.clockMs >= this.nextBlinkAt) {
        this.blinkEndAt = this.clockMs + 130;
        this.nextBlinkAt = this.clockMs + 3000 + Math.random() * 2600;
      }
      autoBlink = this.clockMs < this.blinkEndAt;
    }

    const overrides: Record<string, BoneOverride> = {};

    if (options.allowLookAt || Math.abs(this.lookX) > 0.002 || Math.abs(this.lookY) > 0.002 || Math.abs(bounce) > 0.002) {
      const headRot = -this.lookX * 0.145 - this.lookY * 0.085;
      const bodyRot = -this.lookX * 0.042;
      overrides.front = { dkx: bodyRot, dky: -bodyRot, dy: bounce * 8.0 };
      overrides.head = { dkx: headRot, dky: -headRot, dy: -this.lookY * 2.2 };
    }

    if (options.allowPhysics) {
      overrides.hair_L = { dkx: hair, dky: -hair };
      overrides.hair_r = { dkx: hair * 0.92, dky: -hair * 0.92 };
      overrides.hair_back = { dkx: hair * 0.6, dky: -hair * 0.6 };
      overrides.BlueRibon_L = { dkx: ribbon, dky: -ribbon };
      overrides.BlueRibon_R = { dkx: ribbon * 0.9, dky: -ribbon * 0.9 };
      overrides.skirtL = { dkx: skirt, dky: -skirt };
      overrides.skirtR = { dkx: skirt * 0.95, dky: -skirt * 0.95 };
      overrides.flower = { dkx: hair * 0.5, dky: -hair * 0.5 };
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
