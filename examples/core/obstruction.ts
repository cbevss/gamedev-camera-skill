// Obstruction avoidance: sphere sweep from the pivot, instant pull-in, held and smoothed recovery, fade signal.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts (against an analytic wall and railing).
// Integrate: implement `Sweep` with your engine's sphere cast (physics query, BVH or analytic), call update() once
// per frame after the pivot has been placed and before shake is applied.

import { type Vec3, addScaled, assertFinite, clamp, length, normalize, sub, vec } from './math.ts';
import { dampFactor, rateFromHalfLife } from './smoothing.ts';
import { nearPlaneRadius } from './lens.ts';

export interface SweepHit {
  /** Distance at which the sphere first touches SOLID geometry. 0 means it already overlaps; Infinity means only thin props were hit. */
  distance: number;
  /** A thin prop (railing, foliage, wire) was crossed. It fades the view instead of pulling the camera in. */
  thin?: boolean;
}

/** Sweeps a sphere of `radius` from `origin` along unit `direction` for `maxDistance`. Returns null when it touches nothing.
 * Keep looking behind thin props: reporting only the nearest hit would hide a wall behind a railing. */
export type Sweep = (origin: Vec3, direction: Vec3, maxDistance: number, radius: number) => SweepHit | null;

export interface ObstructionSettings {
  /** Sphere radius in metres. Use probeRadius() so the near plane cannot reach geometry the sphere missed. */
  radius: number;
  /** Closest the camera may come to the pivot, metres. */
  minDistance: number;
  /** Seconds after the last obstruction before the camera may start moving out again. */
  holdSeconds: number;
  /** Seconds for the remaining recovery distance to halve once recovery starts. */
  recoverHalfLife: number;
  /** Distance range, as a fraction of the desired distance, over which the character fades out. */
  fadeNear: number;
  fadeFar: number;
}

export const DEFAULT_OBSTRUCTION: Omit<ObstructionSettings, 'radius'> = {
  minDistance: 0.4, holdSeconds: 0.25, recoverHalfLife: 0.2, fadeNear: 0.15, fadeFar: 0.35,
};

/** Probe radius: near-plane corner distance plus a margin, so the sphere encloses the whole near rectangle. */
export function probeRadius(near: number, verticalFov: number, aspect: number, margin = 0.05): number {
  return nearPlaneRadius(near, verticalFov, aspect) + margin;
}

export interface ObstructionResult {
  distance: number;
  position: Vec3;
  /** True when the view was shortened this frame by solid geometry. */
  blocked: boolean;
  /** True when the pivot itself overlaps geometry, so the sweep could not be trusted. */
  pivotInside: boolean;
  /** 0 fully visible character, 1 fully faded. Driven by how close the camera is, and by thin hits. */
  fade: number;
}

export class CameraObstruction {
  readonly settings: ObstructionSettings;
  #distance: number;
  #hold = 0;

  constructor(settings: ObstructionSettings, startDistance: number) {
    assertFinite('obstruction settings', ...Object.values(settings));
    if (!(settings.radius > 0) || !(settings.minDistance >= 0)) throw new RangeError('radius must be positive and minDistance non-negative');
    this.settings = settings;
    this.#distance = startDistance;
  }

  get distance(): number { return this.#distance; }

  /** Drop any held state, for a cut or a teleport. */
  reset(distance: number): void { this.#distance = distance; this.#hold = 0; }

  update(sweep: Sweep, pivot: Vec3, direction: Vec3, desiredDistance: number, dt: number): ObstructionResult {
    assertFinite('obstruction input', desiredDistance, dt);
    const s = this.settings;
    const dir = normalize(direction, vec(0, 0, 1));
    const wanted = Math.max(desiredDistance, s.minDistance);
    const step = Math.max(0, dt);

    const hit = sweep(pivot, dir, wanted, s.radius);
    const solid = hit && hit.distance < Infinity ? hit : null;
    // A hit at distance 0 means the sphere already overlaps something at the pivot: sweeps skip such colliders,
    // so the result is meaningless. Stay at the minimum distance and let the caller fix the pivot.
    const pivotInside = solid !== null && solid.distance <= 1e-4;
    const free = solid ? Math.max(s.minDistance, solid.distance) : wanted;

    if (free < this.#distance) {
      this.#distance = free; // never let the near plane see inside geometry: pull in at once
      this.#hold = s.holdSeconds;
    } else if (solid && free <= this.#distance + 1e-6) {
      this.#hold = s.holdSeconds; // still resting against the obstacle: the hold starts when it lets go
    } else {
      this.#hold = Math.max(0, this.#hold - step);
      if (this.#hold <= 0) {
        this.#distance += (free - this.#distance) * dampFactor(rateFromHalfLife(s.recoverHalfLife), step);
      }
    }
    const ratio = this.#distance / Math.max(wanted, 1e-6);
    const closeFade = 1 - clamp((ratio - s.fadeNear) / Math.max(1e-6, s.fadeFar - s.fadeNear), 0, 1);
    const fade = Math.max(closeFade, hit?.thin ? 0.6 : 0);
    const blocked = free < wanted;
    return { distance: this.#distance, position: addScaled(pivot, dir, this.#distance), blocked, pivotInside, fade };
  }
}

/** Distance from the character to the pivot, for choosing a pivot that is itself clear of geometry. */
export function pivotClearance(sweep: Sweep, character: Vec3, pivot: Vec3, radius: number): Vec3 {
  const d = sub(pivot, character);
  const l = length(d);
  if (l < 1e-6) return pivot;
  const hit = sweep(character, { x: d.x / l, y: d.y / l, z: d.z / l }, l, radius);
  return hit && hit.distance < Infinity ? addScaled(character, d, Math.max(0, hit.distance) / l) : pivot;
}
