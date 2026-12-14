// Camera blending that can be interrupted at any moment without a pop.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts.
// Integrate: every behaviour produces a CameraPose each frame; push() the one that should take over, evaluate() once.

import { type Quat, type Vec3, add, length, lerp, lerpVec, normalize, scale, slerp, sub, vec } from './math.ts';
import { lerpFov } from './lens.ts';

export interface CameraPose {
  position: Vec3;
  rotation: Quat;
  /** Vertical field of view in radians. */
  fov: number;
  /** Point of interest. When both poses have one, the position blend arcs round it instead of cutting through. */
  focus?: Vec3;
}

export type Ease = (t: number) => number;
export const smoothstep: Ease = (t) => t * t * (3 - 2 * t);
export const smootherstep: Ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export interface BlendOptions { duration: number; ease?: Ease }

/** Great-circle interpolation of an offset; length is interpolated separately. Opposite offsets go over the top. */
function arc(a: Vec3, b: Vec3, t: number): Vec3 {
  const la = length(a);
  const lb = length(b);
  if (la < 1e-6 || lb < 1e-6) return lerpVec(a, b, t);
  const ua = scale(a, 1 / la);
  const ub = scale(b, 1 / lb);
  const cos = Math.min(1, Math.max(-1, ua.x * ub.x + ua.y * ub.y + ua.z * ub.z));
  // Direction at right angles to ua, towards ub; world up when they are opposite.
  const towards = cos < -0.9999 ? vec(0, 1, 0) : ub;
  const along = ua.x * towards.x + ua.y * towards.y + ua.z * towards.z;
  const side = normalize(sub(towards, scale(ua, along)), vec(1, 0, 0));
  const angle = Math.acos(cos) * t;
  return scale(add(scale(ua, Math.cos(angle)), scale(side, Math.sin(angle))), lerp(la, lb, t));
}

export function blendPose(a: CameraPose, b: CameraPose, t: number): CameraPose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const focus = a.focus && b.focus ? lerpVec(a.focus, b.focus, t) : undefined;
  return {
    position: focus
      ? add(focus, arc(sub(a.position, a.focus!), sub(b.position, b.focus!), t))
      : lerpVec(a.position, b.position, t),
    rotation: slerp(a.rotation, b.rotation, t),
    fov: lerpFov(a.fov, b.fov, t),
    ...(focus && { focus }),
  };
}

interface Layer { evaluate: () => CameraPose; elapsed: number; duration: number; ease: Ease }

/**
 * Each push() lays a new behaviour, at weight zero, over whatever is on screen. Lower layers stay live, so an
 * interrupted blend keeps moving underneath and the view never jumps. When a layer reaches full weight,
 * everything below it is dropped.
 */
export class BlendStack {
  readonly #maxLayers: number;
  #layers: Layer[];

  constructor(initial: () => CameraPose, maxLayers = 6) {
    if (!(maxLayers >= 2)) throw new RangeError('maxLayers must be at least 2');
    this.#maxLayers = maxLayers;
    this.#layers = [{ evaluate: initial, elapsed: 0, duration: 0, ease: smoothstep }];
  }

  get depth(): number { return this.#layers.length; }

  push(evaluate: () => CameraPose, { duration, ease = smoothstep }: BlendOptions): void {
    if (!Number.isFinite(duration)) throw new RangeError('duration must be finite');
    const layer: Layer = { evaluate, elapsed: 0, duration, ease };
    if (duration <= 0) {
      this.#layers = [layer];
      return;
    }
    if (this.#layers.length >= this.#maxLayers) {
      // Too many interruptions to keep alive: freeze what is on screen now and blend from that.
      const frozen = this.#compose();
      this.#layers = [{ evaluate: () => frozen, elapsed: 0, duration: 0, ease }];
    }
    this.#layers.push(layer);
  }

  evaluate(dt: number): CameraPose {
    let base = 0;
    this.#layers.forEach((layer, i) => {
      if (i > 0) layer.elapsed += Math.max(0, dt);
      if (layer.elapsed >= layer.duration) base = i;
    });
    if (base > 0) this.#layers.splice(0, base);
    return this.#compose();
  }

  #compose(): CameraPose {
    let pose = this.#layers[0]!.evaluate();
    for (const layer of this.#layers.slice(1)) {
      pose = blendPose(pose, layer.evaluate(), layer.ease(Math.min(1, layer.elapsed / layer.duration)));
    }
    return pose;
  }
}
