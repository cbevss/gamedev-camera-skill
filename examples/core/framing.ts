// Group framing: dolly distance and centre so every tracked sphere stays inside the view.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts.
// Integrate: feed the result into the follow spring as the target pose; do not apply it directly, or members entering
// and leaving the group make the camera jump.

import { type Quat, type Vec3, add, assertFinite, dot, forwardOf, rightOf, upOf, scale, vec } from './math.ts';
import { verticalToHorizontal } from './lens.ts';

export interface Tracked { position: Vec3; radius: number; weight?: number }

export interface FramingResult {
  /** Camera position that frames every member. */
  position: Vec3;
  /** Distance behind the centre of the group along the view direction. */
  distance: number;
  centre: Vec3;
}

/**
 * The camera keeps `rotation`. The members' bounds are centred in the screen plane using the extents of the
 * members in view space, then the camera is pushed back until the tangent planes of the frustum clear every sphere.
 * Perspective makes the centring approximate, but feasibility is exact: every sphere ends inside the frustum.
 */
export function frameGroup(
  members: readonly Tracked[], rotation: Quat, verticalFov: number, aspect: number,
  opts: { margin?: number; minDistance?: number; maxDistance?: number } = {},
): FramingResult {
  if (members.length === 0) throw new RangeError('frameGroup needs at least one member');
  const margin = opts.margin ?? 1.1;
  const minDistance = opts.minDistance ?? 3;
  const maxDistance = opts.maxDistance ?? Infinity;
  const fwd = forwardOf(rotation);
  const right = rightOf(rotation);
  const up = upOf(rotation);
  const tv = Math.tan(verticalFov / 2);
  const hFov = verticalToHorizontal(verticalFov, aspect);
  const th = Math.tan(hFov / 2);

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, wSum = 0;
  let centreWorld = vec(0, 0, 0);
  for (const m of members) {
    assertFinite('member', m.position.x, m.position.y, m.position.z, m.radius);
    const x = dot(m.position, right), y = dot(m.position, up);
    minX = Math.min(minX, x - m.radius); maxX = Math.max(maxX, x + m.radius);
    minY = Math.min(minY, y - m.radius); maxY = Math.max(maxY, y + m.radius);
    const w = Math.max(0, m.weight ?? 1);
    centreWorld = add(centreWorld, scale(m.position, w));
    wSum += w;
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;

  // Largest forward coordinate the camera may have so that each sphere clears the four side planes.
  const cosH = Math.cos(hFov / 2), cosV = Math.cos(verticalFov / 2);
  let camF = Infinity;
  for (const m of members) {
    const f = dot(m.position, fwd);
    const needX = (Math.abs(dot(m.position, right) - cx) + m.radius / cosH) / th;
    const needY = (Math.abs(dot(m.position, up) - cy) + m.radius / cosV) / tv;
    camF = Math.min(camF, f - margin * Math.max(needX, needY));
  }
  // Distance is measured back from the group's weighted centre and clamped to the designer's range.
  const centreF = (dot(centreWorld, fwd)) / (wSum > 0 ? wSum : 1);
  const rawBack = centreF - camF;
  const distance = Math.min(maxDistance, Math.max(minDistance, rawBack));
  const camForward = centreF - distance;
  const position = add(add(scale(right, cx), scale(up, cy)), scale(fwd, camForward));
  return { position, distance, centre: scale(centreWorld, 1 / (wSum > 0 ? wSum : 1)) };
}
