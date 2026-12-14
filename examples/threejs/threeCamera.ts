// Three.js integration: pose application, aspect and Hor+ handling, and a ray-fan approximation of a sphere sweep.
// Target: three 0.187.0 (r187), TypeScript 5.8+. Status: tested by tests/threejs.test.ts in Node, without WebGL.
// Integrate: build a ThreeSweep over the meshes that should block the camera (simplified collision proxies, not
// render meshes), pass it to ThirdPersonCamera.update(), then call applyPose() on your PerspectiveCamera.

import { Object3D, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import type { Intersection } from 'three';
import { type Vec3, vec, normalize, cross, scale, add, UP } from '../core/math.ts';
import type { Sweep, SweepHit } from '../core/obstruction.ts';
import type { CameraPose } from '../core/blend.ts';
import { type FovPolicy, resolveVerticalFov, degrees } from '../core/lens.ts';

/** three.js has no sphere cast. A centre ray plus a ring of parallel rays one radius out stands in for it. */
export class ThreeSweep {
  readonly #raycaster = new Raycaster();
  readonly #blockers: Object3D[];
  readonly #ringRays: number;
  /** Objects whose userData.thin is true fade the view instead of pulling the camera in. */
  constructor(blockers: Object3D[], ringRays = 8) {
    if (ringRays < 3) throw new RangeError('ringRays must be at least 3');
    this.#blockers = blockers;
    this.#ringRays = ringRays;
  }

  readonly sweep: Sweep = (origin, direction, maxDistance, radius): SweepHit | null => {
    const dir = normalize(direction, vec(0, 0, 1));
    const side = normalize(cross(dir, Math.abs(dir.y) > 0.99 ? vec(1, 0, 0) : UP), vec(1, 0, 0));
    const above = cross(side, dir);
    let solid = Infinity;
    let thin = false;
    for (let i = -1; i < this.#ringRays; i++) {
      const a = (i / this.#ringRays) * Math.PI * 2;
      const offset = i < 0 ? vec(0, 0, 0) : add(scale(side, Math.cos(a) * radius), scale(above, Math.sin(a) * radius));
      const o = add(origin, offset);
      this.#raycaster.set(new Vector3(o.x, o.y, o.z), new Vector3(dir.x, dir.y, dir.z));
      this.#raycaster.far = maxDistance;
      const hits: Intersection[] = this.#raycaster.intersectObjects(this.#blockers, true);
      for (const hit of hits) {
        if (hit.object.userData['thin'] === true) { thin = true; continue; }
        solid = Math.min(solid, hit.distance);
        break; // hits are sorted by distance, so nothing nearer follows
      }
    }
    return thin || solid < Infinity ? { distance: solid, thin } : null;
  };
}

/** Writes a pose into a three.js camera. The projection is rebuilt only when the field of view or aspect changed. */
export function applyPose(camera: PerspectiveCamera, pose: CameraPose, aspect: number): void {
  camera.position.set(pose.position.x, pose.position.y, pose.position.z);
  camera.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
  const fovDegrees = degrees(pose.fov);
  if (camera.fov !== fovDegrees || camera.aspect !== aspect) {
    camera.fov = fovDegrees; // three.js stores the vertical field of view in degrees
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
}

/** Player setting in, vertical radians out, for a canvas of the given size. Guards against zero-sized canvases. */
export function verticalFovForCanvas(policy: FovPolicy, width: number, height: number): number {
  if (!(width > 0 && height > 0)) throw new RangeError(`canvas size must be positive, got ${width}x${height}`);
  return resolveVerticalFov(policy, width / height);
}

export const toVec3 = (v: Vector3): Vec3 => vec(v.x, v.y, v.z);
