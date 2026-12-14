// Field of view conversions, aspect policy and near-plane clearance.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts.
// Integrate: store one canonical value (vertical radians here) and convert at the engine boundary.

import { clamp } from './math.ts';

export const degrees = (radians: number): number => (radians * 180) / Math.PI;
export const radians = (deg: number): number => (deg * Math.PI) / 180;

function checkLens(fov: number, aspect: number): void {
  if (!(fov > 0 && fov < Math.PI)) throw new RangeError(`field of view must be between 0 and 180 degrees, got ${degrees(fov)}`);
  if (!(aspect > 0) || !Number.isFinite(aspect)) throw new RangeError(`aspect must be positive, got ${aspect}`);
}

export function verticalToHorizontal(vertical: number, aspect: number): number {
  checkLens(vertical, aspect);
  return 2 * Math.atan(Math.tan(vertical / 2) * aspect);
}

export function horizontalToVertical(horizontal: number, aspect: number): number {
  checkLens(horizontal, aspect);
  return 2 * Math.atan(Math.tan(horizontal / 2) / aspect);
}

export interface FovPolicy {
  /** Player setting: horizontal field of view in radians at `referenceAspect`. */
  horizontal: number;
  /** Aspect the setting is quoted at, normally 16 / 9. */
  referenceAspect: number;
  /** Upper limit for the real horizontal field of view on ultrawide and multi-monitor displays. */
  maxHorizontal: number;
  /** Lower limit for the real horizontal field of view on windows narrower than the reference. */
  minHorizontal: number;
}

/** Hor+ scaling (constant vertical field of view) with limits on the resulting horizontal view. */
export function resolveVerticalFov(policy: FovPolicy, aspect: number): number {
  const vertical = horizontalToVertical(policy.horizontal, policy.referenceAspect);
  const horizontal = verticalToHorizontal(vertical, aspect);
  const limited = clamp(horizontal, Math.min(policy.minHorizontal, policy.horizontal), policy.maxHorizontal);
  return limited === horizontal ? vertical : horizontalToVertical(limited, aspect);
}

/** Field of view that magnifies by `zoom` relative to `fov`. Zoom is a ratio of tangents, not of angles. */
export const zoomFov = (fov: number, zoom: number): number => 2 * Math.atan(Math.tan(fov / 2) / zoom);

/** Interpolates zoom geometrically, so equal time gives an equal ratio of magnification. */
export const lerpFov = (a: number, b: number, t: number): number =>
  2 * Math.atan(Math.tan(a / 2) ** (1 - t) * Math.tan(b / 2) ** t);

/** Distance from the eye to a near-plane corner: the smallest sphere round the eye that contains the near plane. */
export function nearPlaneRadius(near: number, vertical: number, aspect: number): number {
  checkLens(vertical, aspect);
  if (!(near > 0)) throw new RangeError(`near must be positive, got ${near}`);
  const h = near * Math.tan(vertical / 2);
  return Math.hypot(near, h, h * aspect);
}
