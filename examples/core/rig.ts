// First-person and third-person/orbit rigs built from the other modules.
// Target: TypeScript 5.8+ or Node 24+. Status: tested by tests/core.test.ts.
// Integrate: per frame, in this order: input -> target pose (interpolated) -> rig.update() -> shake on the final pose.
// Mouse deltas are displacements and are applied as-is; only stick input is a rate multiplied by dt.

import {
  type Vec3, type Quat, mul, add, assertFinite, clamp, fromYawPitchRoll, forwardOf, scale, sub, wrapAngle, yawPitchOf,
} from './math.ts';
import { type CameraPose } from './blend.ts';
import { PointSpring, dampAngle, rateFromHalfLife } from './smoothing.ts';
import { type ObstructionResult, type Sweep, CameraObstruction } from './obstruction.ts';
import { type ShakeOffset } from './shake.ts';

export interface LookInput {
  /** Mouse or touch delta this frame, radians, positive yaw turns left. Not multiplied by dt. */
  deltaYaw: number;
  deltaPitch: number;
  /** Stick deflection in [-1, 1]. */
  stickYaw: number;
  stickPitch: number;
}

export interface LookSettings {
  /** Radians per second at full stick deflection. */
  stickSpeed: number;
  minPitch: number;
  maxPitch: number;
}

export const DEFAULT_LOOK: LookSettings = { stickSpeed: 2.5, minPitch: -1.4, maxPitch: 1.4 };

/** Yaw and pitch accumulator shared by every rig. Pitch is clamped short of vertical so the basis never degenerates. */
export class LookState {
  yaw = 0;
  pitch = 0;
  readonly settings: LookSettings;

  constructor(settings: Partial<LookSettings> = {}) {
    this.settings = { ...DEFAULT_LOOK, ...settings };
    assertFinite('look settings', ...Object.values(this.settings));
    if (this.settings.minPitch >= this.settings.maxPitch) throw new RangeError('minPitch must be below maxPitch');
  }

  apply(input: LookInput, dt: number): void {
    assertFinite('look input', input.deltaYaw, input.deltaPitch, input.stickYaw, input.stickPitch, dt);
    const s = this.settings;
    const step = Math.max(0, dt);
    this.yaw = wrapAngle(this.yaw + input.deltaYaw + clamp(input.stickYaw, -1, 1) * s.stickSpeed * step);
    this.pitch = clamp(this.pitch + input.deltaPitch + clamp(input.stickPitch, -1, 1) * s.stickSpeed * step, s.minPitch, s.maxPitch);
  }

  get rotation(): Quat { return fromYawPitchRoll(this.yaw, this.pitch); }
}

/** Eye pose for first person. The head position comes from the character, never from a smoothed follower. */
export function firstPersonPose(look: LookState, eye: Vec3, fov: number, roll = 0): CameraPose {
  return { position: eye, rotation: fromYawPitchRoll(look.yaw, look.pitch, roll), fov };
}

export interface ThirdPersonSettings {
  /** Offset of the pivot from the character origin, in world axes (shoulder height). */
  pivotOffset: Vec3;
  distance: number;
  /** Follow stiffness: half-life of the pivot's horizontal and vertical lag, seconds. */
  horizontalHalfLife: number;
  verticalHalfLife: number;
  fov: number;
}

export interface ThirdPersonFrame {
  pose: CameraPose;
  obstruction: ObstructionResult;
}

export class ThirdPersonCamera {
  readonly look: LookState;
  readonly settings: ThirdPersonSettings;
  readonly obstruction: CameraObstruction;
  #pivot: PointSpring;

  constructor(settings: ThirdPersonSettings, obstruction: CameraObstruction, character: Vec3, look = new LookState()) {
    this.settings = settings;
    this.obstruction = obstruction;
    this.look = look;
    this.#pivot = new PointSpring(add(character, settings.pivotOffset));
    this.obstruction.reset(settings.distance);
  }

  /** Cut: forget all lag and held obstruction state. Use after a teleport or a hard camera cut. */
  snapTo(character: Vec3): void {
    this.#pivot.snap(add(character, this.settings.pivotOffset));
    this.obstruction.reset(this.settings.distance);
  }

  update(dt: number, character: Vec3, input: LookInput, sweep: Sweep): ThirdPersonFrame {
    const s = this.settings;
    this.look.apply(input, dt);
    const omega = (halfLife: number): number => 1.678 / halfLife; // critically damped: (1 + wt) * exp(-wt) = 0.5 at wt = 1.678
    const pivot = this.#pivot.update(add(character, s.pivotOffset), omega(s.horizontalHalfLife), omega(s.verticalHalfLife), dt);
    const rotation = this.look.rotation;
    const back = scale(forwardOf(rotation), -1);
    const result = this.obstruction.update(sweep, pivot, back, s.distance, dt);
    return { pose: { position: result.position, rotation, fov: s.fov, focus: pivot }, obstruction: result };
  }
}

/** Lock-on: turn the look state towards a target, along the short way, without ever flipping at the poles. */
export function lockOn(look: LookState, from: Vec3, target: Vec3, halfLife: number, dt: number): void {
  const wanted = yawPitchOf(sub(target, from), look.yaw);
  const rate = rateFromHalfLife(halfLife);
  look.yaw = dampAngle(look.yaw, wanted.yaw, rate, dt);
  look.pitch = clamp(look.pitch + (wanted.pitch - look.pitch) * (1 - Math.exp(-rate * Math.max(0, dt))), look.settings.minPitch, look.settings.maxPitch);
}

/** Apply a shake offset to a finished pose. The result is for rendering only. */
export function withShake(pose: CameraPose, shake: ShakeOffset): CameraPose {
  if (shake.intensity <= 0) return pose;
  return { ...pose, rotation: mul(pose.rotation, shake.rotation), position: add(pose.position, shake.position) };
}
