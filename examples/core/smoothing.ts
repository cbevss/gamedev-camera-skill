// Frame-rate independent damping and springs, solved exactly instead of integrated.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts.
// Integrate: call once per rendered frame with that frame's dt in seconds. dt = 0 changes nothing; a huge dt lands on the target.

import { type Vec3, vec, wrapAngle } from './math.ts';

export interface SpringState { x: number; v: number }

/** Decay rate (1/s) that halves the remaining error every `halfLife` seconds. */
export const rateFromHalfLife = (halfLife: number): number => (halfLife <= 0 ? Infinity : Math.LN2 / halfLife);

/** Fraction of the remaining error to remove this frame. */
export const dampFactor = (rate: number, dt: number): number =>
  dt <= 0 || rate <= 0 ? 0 : -Math.expm1(-rate * dt);

/** Exponential approach to a target that is constant during the frame. */
export const damp = (x: number, target: number, rate: number, dt: number): number =>
  x + (target - x) * dampFactor(rate, dt);

/** Same, along the shorter way round. */
export const dampAngle = (a: number, target: number, rate: number, dt: number): number =>
  wrapAngle(a + wrapAngle(target - a) * dampFactor(rate, dt));

/**
 * Exponential approach to a target that moved in a straight line from `from` to `to` during the frame.
 * With plain damp() a follower of a moving target settles at a lag that depends on dt;
 * here the steady lag is speed / rate at every frame rate.
 */
export function dampMoving(x: number, from: number, to: number, rate: number, dt: number): number {
  if (dt <= 0 || rate <= 0) return x;
  if (rate === Infinity) return to;
  const lag = (to - from) / dt / rate;
  return to - lag + (x - from + lag) * Math.exp(-rate * dt);
}

/**
 * Exact step of x'' = omega^2 (target - x) - 2 zeta omega x'.
 * zeta = 1 is the fastest response without overshoot from rest; below 1 it rings; above 1 it crawls.
 * `targetVelocity` is the target's velocity during the frame and `target` its position at the END of the frame.
 * Unconditionally stable, unlike explicit integration, which diverges for large omega * dt.
 */
export function springStep(
  state: SpringState, target: number, omega: number, dt: number, zeta = 1, targetVelocity = 0,
): SpringState {
  if (!(omega > 0) || !(zeta > 0)) throw new RangeError('omega and zeta must be positive');
  if (dt <= 0) return { x: state.x, v: state.v };
  // Shift into a frame where the problem is a free spring decaying to zero.
  const lag = (2 * zeta * targetVelocity) / omega;
  const y0 = state.x - (target - targetVelocity * dt) + lag;
  const w0 = state.v - targetVelocity;
  const a = zeta * omega;
  let y: number;
  let w: number;
  if (Math.abs(zeta - 1) < 1e-5) {
    const c = w0 + omega * y0;
    const e = Math.exp(-omega * dt);
    y = (y0 + c * dt) * e;
    w = (w0 - omega * c * dt) * e;
  } else if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const e = Math.exp(-a * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const b = (w0 + a * y0) / wd;
    y = e * (y0 * cos + b * sin);
    w = e * (w0 * cos - (a * b + wd * y0) * sin);
  } else {
    const s = omega * Math.sqrt(zeta * zeta - 1);
    const r1 = -a + s;
    const r2 = -a - s;
    const c1 = (w0 - r2 * y0) / (2 * s);
    const c2 = y0 - c1;
    const e1 = c1 * Math.exp(r1 * dt);
    const e2 = c2 * Math.exp(r2 * dt);
    y = e1 + e2;
    w = r1 * e1 + r2 * e2;
  }
  return { x: y + target - lag, v: w + targetVelocity };
}

/** Critically damped follower for a moving point, with independent horizontal and vertical stiffness. */
export class PointSpring {
  #x: SpringState;
  #y: SpringState;
  #z: SpringState;
  #previous: Vec3;

  constructor(start: Vec3) {
    this.#x = { x: start.x, v: 0 };
    this.#y = { x: start.y, v: 0 };
    this.#z = { x: start.z, v: 0 };
    this.#previous = start;
  }

  get value(): Vec3 { return vec(this.#x.x, this.#y.x, this.#z.x); }

  update(target: Vec3, omegaHorizontal: number, omegaVertical: number, dt: number): Vec3 {
    if (dt > 0) {
      const p = this.#previous;
      this.#x = springStep(this.#x, target.x, omegaHorizontal, dt, 1, (target.x - p.x) / dt);
      this.#y = springStep(this.#y, target.y, omegaVertical, dt, 1, (target.y - p.y) / dt);
      this.#z = springStep(this.#z, target.z, omegaHorizontal, dt, 1, (target.z - p.z) / dt);
      this.#previous = target;
    }
    return this.value;
  }

  /** The target teleported, or the world origin moved: carry the state along so nothing smears. */
  warp(delta: Vec3): void {
    this.#x.x += delta.x;
    this.#y.x += delta.y;
    this.#z.x += delta.z;
    this.#previous = vec(this.#previous.x + delta.x, this.#previous.y + delta.y, this.#previous.z + delta.z);
  }

  snap(to: Vec3): void {
    this.#x = { x: to.x, v: 0 };
    this.#y = { x: to.y, v: 0 };
    this.#z = { x: to.z, v: 0 };
    this.#previous = to;
  }
}
