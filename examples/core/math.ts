// Engine-neutral camera core, vector and quaternion maths.
// Target: TypeScript 5.8+ or Node 24+ (erasable syntax only). Status: tested by tests/core.test.ts.
// Integrate: copy examples/core/ as a folder. Right-handed, Y up, cameras look along local -Z, angles in radians.

export interface Vec3 { readonly x: number; readonly y: number; readonly z: number }
export interface Quat { readonly x: number; readonly y: number; readonly z: number; readonly w: number }

export const UP: Vec3 = { x: 0, y: 1, z: 0 };
export const IDENTITY: Quat = { x: 0, y: 0, z: 0, w: 1 };

export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, s: number): Vec3 => vec(a.x * s, a.y * s, a.z * s);
export const addScaled = (a: Vec3, b: Vec3, s: number): Vec3 => vec(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 =>
  vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 =>
  vec(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Unit vector, or `fallback` when the input has no usable direction. */
export function normalize(a: Vec3, fallback: Vec3): Vec3 {
  const l = length(a);
  return l > 1e-9 ? scale(a, 1 / l) : fallback;
}

/** Wraps to [-pi, pi). */
export function wrapAngle(a: number): number {
  const t = (a + Math.PI) % (2 * Math.PI);
  return (t < 0 ? t + 2 * Math.PI : t) - Math.PI;
}

export const mul = (a: Quat, b: Quat): Quat => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});

export function axisAngle(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

/** Yaw about world up, then pitch about local right, then roll about the view axis. Positive pitch looks up. */
export function fromYawPitchRoll(yaw: number, pitch: number, roll = 0): Quat {
  return mul(mul(axisAngle(UP, yaw), axisAngle(vec(1, 0, 0), pitch)), axisAngle(vec(0, 0, 1), roll));
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const u = vec(q.x, q.y, q.z);
  const t = scale(cross(u, v), 2);
  return add(addScaled(v, t, q.w), cross(u, t));
}

export const forwardOf = (q: Quat): Vec3 => rotate(q, vec(0, 0, -1));
export const rightOf = (q: Quat): Vec3 => rotate(q, vec(1, 0, 0));
export const upOf = (q: Quat): Vec3 => rotate(q, UP);

/** Angle between two orientations, 0 to pi. Uses atan2 because acos loses precision near zero. */
export function angleBetween(a: Quat, b: Quat): number {
  const d = mul({ x: -a.x, y: -a.y, z: -a.z, w: a.w }, b);
  return 2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w));
}

/** Shortest-arc slerp. q and -q are the same orientation, so the sign is fixed before interpolating. */
export function slerp(a: Quat, b: Quat, t: number): Quat {
  let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  const sign = d < 0 ? -1 : 1;
  d = Math.min(1, d * sign);
  let wa = 1 - t;
  let wb = t;
  if (d < 0.9995) {
    const theta = Math.acos(d);
    wa = Math.sin(wa * theta) / Math.sin(theta);
    wb = Math.sin(wb * theta) / Math.sin(theta);
  }
  wb *= sign;
  const x = a.x * wa + b.x * wb;
  const y = a.y * wa + b.y * wb;
  const z = a.z * wa + b.z * wb;
  const w = a.w * wa + b.w * wb;
  const l = Math.hypot(x, y, z, w);
  return { x: x / l, y: y / l, z: z / l, w: w / l };
}

/**
 * Yaw and pitch that look along `direction`. Straight up or down leaves yaw undefined,
 * so the caller's current yaw is kept there instead of spinning the view.
 */
export function yawPitchOf(direction: Vec3, currentYaw: number): { yaw: number; pitch: number } {
  const flat = Math.hypot(direction.x, direction.z);
  const total = Math.hypot(flat, direction.y);
  if (total < 1e-9) return { yaw: currentYaw, pitch: 0 };
  return {
    yaw: flat / total < 1e-3 ? currentYaw : Math.atan2(-direction.x, -direction.z),
    pitch: Math.atan2(direction.y, flat),
  };
}

export function assertFinite(name: string, ...values: number[]): void {
  for (const v of values) if (!Number.isFinite(v)) throw new RangeError(`${name} must be finite, got ${v}`);
}
