// Trauma-driven camera shake from smooth noise.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts.
// Integrate: add trauma from gameplay events, update once per frame with game dt, and apply the offset to the
// final render pose only. Never feed the shaken pose back into follow, obstruction or aim.

import { type Quat, type Vec3, IDENTITY, assertFinite, clamp, fromYawPitchRoll, vec } from './math.ts';

export interface ShakeSettings {
  /** Seconds for trauma to fall from 1 to 0. */
  decaySeconds: number;
  /** 2 or 3: higher keeps small hits subtle. */
  exponent: number;
  /** Noise lattice points per second. The fastest visible reversal is about half of this. */
  frequency: number;
  maxYaw: number;
  maxPitch: number;
  maxRoll: number;
  /** Metres. Keep at 0 for 3D first person; translation can push the near plane through a wall. */
  maxOffset: number;
}

export const DEFAULT_SHAKE: ShakeSettings = {
  decaySeconds: 1, exponent: 2, frequency: 12, maxYaw: 0.03, maxPitch: 0.03, maxRoll: 0.05, maxOffset: 0,
};

export interface ShakeOffset { rotation: Quat; position: Vec3; intensity: number }

function hash(n: number, seed: number): number {
  let h = Math.imul(n ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

/** Smooth 1D value noise in [-1, 1], repeatable for a given seed. First and second derivatives are continuous. */
export function noise1(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const s = f * f * f * (f * (f * 6 - 15) + 10);
  return (hash(i, seed) * (1 - s) + hash(i + 1, seed) * s) * 2 - 1;
}

export class TraumaShake {
  readonly settings: ShakeSettings;
  readonly #seed: number;
  #trauma = 0;
  #time = 0;

  constructor(settings: Partial<ShakeSettings> = {}, seed = 1) {
    this.settings = { ...DEFAULT_SHAKE, ...settings };
    assertFinite('shake settings', ...Object.values(this.settings));
    if (!(this.settings.decaySeconds > 0)) throw new RangeError('decaySeconds must be positive');
    this.#seed = seed * 16;
  }

  get trauma(): number { return this.#trauma; }

  /** 0.2 is a light hit, 0.5 a heavy one. Sources add up and saturate at 1. */
  addTrauma(amount: number): void {
    assertFinite('trauma', amount);
    this.#trauma = clamp(this.#trauma + Math.max(0, amount), 0, 1);
  }

  /** Full strength inside `inner`, none beyond `outer`, squared falloff between them. */
  addTraumaAt(amount: number, distance: number, inner: number, outer: number): void {
    const t = outer > inner ? clamp((outer - distance) / (outer - inner), 0, 1) : Number(distance <= inner);
    this.addTrauma(amount * t * t);
  }

  clear(): void { this.#trauma = 0; }

  /** `playerScale` is the accessibility setting, 0 to 1. At 0 the result is exactly the identity. */
  update(dt: number, playerScale: number): ShakeOffset {
    assertFinite('dt', dt);
    const step = Math.max(0, dt);
    this.#time += step;
    this.#trauma = Math.max(0, this.#trauma - step / this.settings.decaySeconds);
    const intensity = this.#trauma ** this.settings.exponent * clamp(playerScale, 0, 1);
    if (!(intensity > 0)) return { rotation: IDENTITY, position: vec(0, 0, 0), intensity: 0 };
    const s = this.settings;
    const n = (channel: number): number => noise1(this.#time * s.frequency, this.#seed + channel) * intensity;
    return {
      rotation: fromYawPitchRoll(n(0) * s.maxYaw, n(1) * s.maxPitch, n(2) * s.maxRoll),
      position: s.maxOffset > 0 ? vec(n(3) * s.maxOffset, n(4) * s.maxOffset, n(5) * s.maxOffset) : vec(0, 0, 0),
      intensity,
    };
  }
}
