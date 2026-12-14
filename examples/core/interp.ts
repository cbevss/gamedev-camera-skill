// Fixed-step to render-rate interpolation for camera targets.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts (judder measurement).
// Integrate: call push() once per physics step with the new state, then sample(alpha) once per rendered frame,
// where alpha is the fraction of the next step already elapsed. Engines with built-in interpolation do this for you.

import { type Quat, type Vec3, lerpVec, slerp } from './math.ts';

export interface Snapshot { position: Vec3; rotation: Quat }

export class FixedStepInterpolator {
  #previous: Snapshot;
  #current: Snapshot;

  constructor(initial: Snapshot) {
    this.#previous = initial;
    this.#current = initial;
  }

  push(next: Snapshot): void {
    this.#previous = this.#current;
    this.#current = next;
  }

  /** The target teleported: forget the old state so the next frames do not streak across the map. */
  reset(to: Snapshot): void {
    this.#previous = to;
    this.#current = to;
  }

  /** `alpha` in [0, 1]; values outside are clamped, so a stalled accumulator never extrapolates. */
  sample(alpha: number): Snapshot {
    const t = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1;
    return {
      position: lerpVec(this.#previous.position, this.#current.position, t),
      rotation: slerp(this.#previous.rotation, this.#current.rotation, t),
    };
  }
}

/** Accumulator driver: advances `step` as many times as the frame needs and returns the leftover fraction. */
export class FixedClock {
  readonly stepSeconds: number;
  readonly maxStepsPerFrame: number;
  #accumulator = 0;

  constructor(stepSeconds: number, maxStepsPerFrame = 5) {
    if (!(stepSeconds > 0)) throw new RangeError('stepSeconds must be positive');
    this.stepSeconds = stepSeconds;
    this.maxStepsPerFrame = maxStepsPerFrame;
  }

  /** Returns alpha. Time beyond maxStepsPerFrame is discarded rather than spiralling. */
  advance(frameDt: number, step: () => void): number {
    this.#accumulator += Math.max(0, frameDt);
    let n = 0;
    while (this.#accumulator >= this.stepSeconds && n < this.maxStepsPerFrame) {
      step();
      this.#accumulator -= this.stepSeconds;
      n++;
    }
    if (n === this.maxStepsPerFrame) this.#accumulator = this.#accumulator % this.stepSeconds;
    return this.#accumulator / this.stepSeconds;
  }
}
