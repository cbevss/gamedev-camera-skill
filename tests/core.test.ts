// Tests for examples/core. Run: node --test tests/core.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vec, length, sub, fromYawPitchRoll, angleBetween, slerp, forwardOf, rightOf, upOf, dot, IDENTITY, yawPitchOf, type Vec3 } from '../examples/core/math.ts';
import { damp, dampMoving, dampAngle, springStep, rateFromHalfLife, PointSpring } from '../examples/core/smoothing.ts';
import { degrees, radians, verticalToHorizontal, horizontalToVertical, resolveVerticalFov, lerpFov, nearPlaneRadius } from '../examples/core/lens.ts';
import { TraumaShake, noise1 } from '../examples/core/shake.ts';
import { BlendStack, blendPose, type CameraPose } from '../examples/core/blend.ts';
import { CameraObstruction, probeRadius, DEFAULT_OBSTRUCTION, type Sweep } from '../examples/core/obstruction.ts';
import { frameGroup } from '../examples/core/framing.ts';
import { FixedStepInterpolator, FixedClock } from '../examples/core/interp.ts';
import { LookState, ThirdPersonCamera, lockOn, withShake } from '../examples/core/rig.ts';

const near = (a: number, b: number, eps: number, msg?: string) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b} (eps ${eps})`);

function run(fps: number, seconds: number, f: (dt: number, t: number) => void): void {
  const n = Math.round(fps * seconds);
  for (let i = 0; i < n; i++) f(1 / fps, (i + 1) / fps);
}

test('damp gives the same result at 30, 60 and 240 fps', () => {
  const out = [30, 60, 240].map((fps) => { let x = 0; run(fps, 1, (dt) => { x = damp(x, 10, rateFromHalfLife(0.25), dt); }); return x; });
  near(out[0]!, out[2]!, 1e-9); near(out[1]!, out[2]!, 1e-9);
  near(out[0]!, 10 * (1 - 2 ** -4), 1e-9, 'four half-lives');
});

test('naive lerp(a, b, k * dt) is frame-rate dependent: the bug the exact form avoids', () => {
  const naive = (fps: number) => { let x = 0; run(fps, 0.3, (dt) => { x += (10 - x) * 5 * dt; }); return x; };
  assert.ok(Math.abs(naive(10) - naive(240)) > 0.5);
});

test('damp edge cases: dt 0, huge dt, zero half-life', () => {
  assert.equal(damp(3, 9, 5, 0), 3);
  near(damp(3, 9, 5, 1e6), 9, 1e-12);
  assert.equal(damp(3, 9, rateFromHalfLife(0), 0.001), 9);
});

test('dampAngle takes the short way across the wrap', () => {
  const a = dampAngle(3.1, -3.1, 20, 0.05);
  assert.ok(a > 3.1 || a < -3.0, `moved the wrong way: ${a}`);
  near(dampAngle(0, Math.PI * 0.5, 1e6, 1), Math.PI * 0.5, 1e-9);
});

test('dampMoving keeps the same steady lag at every frame rate; plain damp does not', () => {
  const speed = 6, rate = 8;
  const lag = (fps: number, moving: boolean) => {
    let x = 0, target = 0;
    run(fps, 4, (dt) => { const from = target; target += speed * dt; x = moving ? dampMoving(x, from, target, rate, dt) : damp(x, target, rate, dt); });
    return target - x;
  };
  for (const fps of [20, 60, 240]) near(lag(fps, true), speed / rate, 1e-6, `fps ${fps}`);
  assert.ok(Math.abs(lag(20, false) - lag(240, false)) > 0.02);
});

function rk4Spring(x0: number, v0: number, target: number, omega: number, zeta: number, T: number): [number, number] {
  let x = x0, v = v0; const h = 1e-4;
  const a = (px: number, pv: number) => omega * omega * (target - px) - 2 * zeta * omega * pv;
  for (let i = 0; i < Math.round(T / h); i++) {
    const k1x = v, k1v = a(x, v);
    const k2x = v + 0.5 * h * k1v, k2v = a(x + 0.5 * h * k1x, k2x);
    const k3x = v + 0.5 * h * k2v, k3v = a(x + 0.5 * h * k2x, k3x);
    const k4x = v + h * k3v, k4v = a(x + h * k3x, k4x);
    x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x); v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  }
  return [x, v];
}

test('springStep matches a fine RK4 integration for under, critical and over damping', () => {
  for (const zeta of [0.3, 1, 1.00005, 2.5]) {
    const s = springStep({ x: 2, v: -3 }, 5, 7, 0.4, zeta);
    const [x, v] = rk4Spring(2, -3, 5, 7, zeta, 0.4);
    near(s.x, x, 1e-5, `x zeta ${zeta}`); near(s.v, v, 1e-4, `v zeta ${zeta}`);
  }
});

test('springStep is stable for dt far beyond 1/omega and splits exactly across frames', () => {
  const big = springStep({ x: 0, v: 100 }, 1, 400, 5, 1);
  near(big.x, 1, 1e-9); near(big.v, 0, 1e-9);
  let a = { x: 0, v: 2 }; run(240, 0.5, (dt) => { a = springStep(a, 3, 9, dt, 0.7); });
  let b = { x: 0, v: 2 }; run(30, 0.5, (dt) => { b = springStep(b, 3, 9, dt, 0.7); });
  near(a.x, b.x, 1e-9); near(a.v, b.v, 1e-9);
  assert.deepEqual(springStep({ x: 1, v: 2 }, 3, 5, 0), { x: 1, v: 2 });
  assert.throws(() => springStep({ x: 0, v: 0 }, 1, 0, 0.1), RangeError);
});

test('springStep with a moving target settles at the lag 2 zeta v / omega, independent of dt', () => {
  const lagAt = (fps: number) => {
    let s = { x: 0, v: 0 }, t = 0;
    run(fps, 5, (dt) => { t += 3 * dt; s = springStep(s, t, 6, dt, 1, 3); });
    return t - s.x;
  };
  near(lagAt(30), 2 * 3 / 6, 1e-6); near(lagAt(240), 2 * 3 / 6, 1e-6);
});

test('PointSpring warp keeps the relative offset; snap clears velocity', () => {
  const p = new PointSpring(vec(0, 0, 0));
  for (let i = 0; i < 30; i++) p.update(vec(i * 0.1, 0, 0), 8, 8, 1 / 60);
  const before = p.value; p.warp(vec(100, 0, 0));
  near(p.value.x - before.x, 100, 1e-12);
  p.snap(vec(1, 2, 3)); assert.deepEqual(p.value, vec(1, 2, 3));
});

test('field of view conversions: 90 horizontal at 16:9 is 58.7 vertical and 106.3 at 64:27', () => {
  const v = horizontalToVertical(radians(90), 16 / 9);
  near(degrees(v), 58.716, 0.01);
  near(degrees(verticalToHorizontal(v, 64 / 27)), 106.26, 0.05);
  near(horizontalToVertical(verticalToHorizontal(0.8, 1.6), 1.6), 0.8, 1e-12);
  assert.throws(() => verticalToHorizontal(Math.PI, 1.7), RangeError);
  assert.throws(() => verticalToHorizontal(1, 0), RangeError);
  assert.throws(() => verticalToHorizontal(NaN, 1.7), RangeError);
});

test('resolveVerticalFov keeps vertical fov (Hor+) and clamps the horizontal range', () => {
  const policy = { horizontal: radians(90), referenceAspect: 16 / 9, maxHorizontal: radians(120), minHorizontal: radians(75) };
  const v169 = resolveVerticalFov(policy, 16 / 9);
  near(v169, horizontalToVertical(radians(90), 16 / 9), 1e-12);
  const wide = resolveVerticalFov(policy, 32 / 9);
  near(degrees(verticalToHorizontal(wide, 32 / 9)), 120, 1e-9);
  const tall = resolveVerticalFov(policy, 1);
  near(degrees(verticalToHorizontal(tall, 1)), 75, 1e-9);
});

test('lerpFov interpolates magnification geometrically and nearPlaneRadius exceeds the near distance', () => {
  const mid = lerpFov(radians(60), radians(30), 0.5);
  near(Math.tan(mid / 2) ** 2, Math.tan(radians(30)) * Math.tan(radians(15)), 1e-12);
  assert.ok(nearPlaneRadius(0.1, radians(60), 16 / 9) > 0.1);
  assert.throws(() => nearPlaneRadius(0, 1, 1), RangeError);
});

test('slerp takes the short arc when the quaternions have opposite signs', () => {
  const a = fromYawPitchRoll(0.1, 0, 0);
  const b0 = fromYawPitchRoll(0.3, 0, 0);
  const b = { x: -b0.x, y: -b0.y, z: -b0.z, w: -b0.w };
  near(angleBetween(slerp(a, b, 0.5), fromYawPitchRoll(0.2, 0, 0)), 0, 1e-9);
  near(angleBetween(a, b), 0.2, 1e-9);
});

test('yawPitchOf keeps the current yaw looking straight up and down', () => {
  assert.equal(yawPitchOf(vec(0, 1, 0), 1.25).yaw, 1.25);
  const f = forwardOf(fromYawPitchRoll(0.7, 0.3));
  const r = yawPitchOf(f, 0); near(r.yaw, 0.7, 1e-9); near(r.pitch, 0.3, 1e-9);
});

test('shake: identity at player scale 0, deterministic, bounded, and trauma stacks to 1', () => {
  const s = new TraumaShake({}, 7); s.addTrauma(1);
  const off = s.update(1 / 60, 0);
  assert.deepEqual(off.rotation, IDENTITY); assert.equal(off.intensity, 0);
  const a = new TraumaShake({}, 3), b = new TraumaShake({}, 3);
  a.addTrauma(0.8); b.addTrauma(0.8);
  assert.deepEqual(a.update(0.016, 1).rotation, b.update(0.016, 1).rotation);
  const c = new TraumaShake(); c.addTrauma(0.7); c.addTrauma(0.7); assert.equal(c.trauma, 1);
  let maxAngle = 0; const d = new TraumaShake(); d.addTrauma(1);
  run(60, 0.9, (dt) => { maxAngle = Math.max(maxAngle, angleBetween(IDENTITY, d.update(dt, 1).rotation)); });
  assert.ok(maxAngle <= 0.03 + 0.03 + 0.05, `shake rotation exceeded its limits: ${maxAngle}`);
  assert.ok(maxAngle > 0.005);
});

test('shake: trauma decays by wall time, not by frame count', () => {
  const f = (fps: number) => { const s = new TraumaShake({ decaySeconds: 2 }); s.addTrauma(1); run(fps, 1, (dt) => s.update(dt, 1)); return s.trauma; };
  near(f(30), 0.5, 1e-9); near(f(240), 0.5, 1e-9);
});

test('shake: smooth noise changes little per frame at 240 fps and the squared curve keeps small hits small', () => {
  let worst = 0; for (let i = 0; i < 2000; i++) worst = Math.max(worst, Math.abs(noise1((i + 1) / 240 * 12, 1) - noise1(i / 240 * 12, 1)));
  assert.ok(worst < 0.2, `noise step ${worst}`);
  const light = new TraumaShake(); light.addTrauma(0.2);
  assert.ok(light.update(0, 1).intensity < 0.05);
  assert.throws(() => light.addTrauma(NaN), RangeError);
});

test('shake: distance falloff reaches zero beyond the outer radius', () => {
  const s = new TraumaShake(); s.addTraumaAt(1, 50, 5, 30); assert.equal(s.trauma, 0);
  s.addTraumaAt(1, 3, 5, 30); assert.equal(s.trauma, 1);
});

const pose = (x: number, yaw: number, fov = 1): CameraPose => ({ position: vec(x, 0, 0), rotation: fromYawPitchRoll(yaw, 0), fov });

test('blend stack: interrupting a blend does not pop', () => {
  const stack = new BlendStack(() => pose(0, 0));
  stack.push(() => pose(10, 1), { duration: 1 });
  let last = stack.evaluate(0.5);
  stack.push(() => pose(-5, -1), { duration: 1 });
  const first = stack.evaluate(0);
  near(first.position.x, last.position.x, 1e-9); near(angleBetween(first.rotation, last.rotation), 0, 1e-9);
  last = first;
  let worst = 0;
  for (let i = 0; i < 130; i++) { const p = stack.evaluate(1 / 120); worst = Math.max(worst, Math.abs(p.position.x - last.position.x)); last = p; }
  assert.ok(worst < 0.25, `step ${worst}`);
  near(last.position.x, -5, 1e-9); assert.equal(stack.depth, 1);
});

test('blend stack: many interruptions stay bounded and still continuous; zero duration cuts', () => {
  const stack = new BlendStack(() => pose(0, 0), 3);
  let prev = stack.evaluate(0);
  for (let i = 0; i < 10; i++) {
    stack.push(() => pose(i * 7, i), { duration: 2 });
    const p = stack.evaluate(0.1); near(p.position.x, prev.position.x, 3.5 * 1.0 + 7, 'bounded motion');
    prev = p; assert.ok(stack.depth <= 3);
  }
  stack.push(() => pose(99, 0), { duration: 0 });
  near(stack.evaluate(0).position.x, 99, 1e-12);
  assert.throws(() => stack.push(() => pose(0, 0), { duration: NaN }), RangeError);
});

test('blendPose goes the short way round in rotation and arcs round a shared focus', () => {
  const a = pose(0, 3.0), b = pose(0, -3.0);
  near(angleBetween(blendPose(a, b, 0.5).rotation, fromYawPitchRoll(Math.PI, 0)), 0, 1e-6);
  const f = vec(0, 0, 0);
  const p = blendPose({ ...a, position: vec(5, 0, 0), focus: f }, { ...b, position: vec(-5, 0, 0), focus: f }, 0.5);
  near(length(p.position), 5, 1e-9, 'stays on the orbit sphere, not through the focus');
  assert.ok(!Number.isNaN(p.position.x));
});

// An infinite wall at z = wallZ facing +z (solid for z < wallZ); sphere sweep is analytic.
const wall = (wallZ: number, thin = false): Sweep => (o, d, max, r) => {
  const startGap = o.z - wallZ - r;
  const hit = (t: number) => ({ distance: thin ? Infinity : t, thin });
  if (startGap < 0) return hit(0);
  if (d.z >= -1e-9) return null;
  const t = startGap / -d.z; return t <= max ? hit(t) : null;
};
const OPEN: Sweep = () => null;
const SETTINGS = { ...DEFAULT_OBSTRUCTION, radius: 0.2 };

test('obstruction: pulls in at once, holds, then recovers at the same speed at any frame rate', () => {
  const trace = (fps: number) => {
    const c = new CameraObstruction(SETTINGS, 4);
    const hitWall = wall(2.5); // camera path along -z from pivot at z=5? use pivot z=5, direction -z
    const pivot = vec(0, 0, 5);
    const first = c.update(hitWall, pivot, vec(0, 0, -1), 4, 1 / fps);
    near(first.distance, 5 - 2.5 - 0.2, 1e-9, 'instant pull-in');
    const samples: number[] = [];
    run(fps, 2, (dt, t) => { const r = c.update(OPEN, pivot, vec(0, 0, -1), 4, dt); if (Math.abs(t - 0.2) < 1e-9 || Math.abs(t - 1) < 1e-9) samples.push(r.distance); });
    return { samples, end: c.distance };
  };
  const a = trace(30), b = trace(240);
  near(a.samples[0]!, 2.3, 1e-9, 'held for 0.25 s');
  near(a.samples[1]!, b.samples[1]!, 0.05, 'same recovery at 30 and 240 fps');
  assert.ok(b.end > 3.9 && b.end <= 4);
});

test('obstruction: a railing flickering in and out does not pump the camera', () => {
  const c = new CameraObstruction(SETTINGS, 4); const pivot = vec(0, 0, 5);
  const solid = wall(2.5);
  let d0 = c.update(solid, pivot, vec(0, 0, -1), 4, 1 / 60).distance, travelled = 0, prev = d0;
  for (let i = 0; i < 120; i++) { const r = c.update(i % 6 < 2 ? solid : OPEN, pivot, vec(0, 0, -1), 4, 1 / 60); travelled += Math.abs(r.distance - prev); prev = r.distance; }
  assert.ok(travelled < 0.05, `camera pumped by ${travelled}`);
});

test('obstruction: thin hits fade but never pull in; a pivot inside geometry stays at the minimum distance', () => {
  const c = new CameraObstruction(SETTINGS, 4); const pivot = vec(0, 0, 5);
  const r = c.update(wall(2.5, true), pivot, vec(0, 0, -1), 4, 1 / 60);
  near(r.distance, 4, 1e-12); assert.ok(r.fade >= 0.6);
  const inside = new CameraObstruction(SETTINGS, 4).update(wall(5), vec(0, 0, 5), vec(0, 0, -1), 4, 1 / 60);
  assert.equal(inside.pivotInside, true); near(inside.distance, SETTINGS.minDistance, 1e-12);
  assert.throws(() => new CameraObstruction({ ...SETTINGS, radius: 0 }, 4), RangeError);
});

test('obstruction: probe radius covers the near plane corner', () => {
  const r = probeRadius(0.1, radians(60), 16 / 9, 0);
  near(r, Math.hypot(0.1, 0.1 * Math.tan(radians(30)), 0.1 * Math.tan(radians(30)) * 16 / 9), 1e-12);
  assert.ok(r > 0.1);
});

function inFrustum(p: Vec3, r: number, camPos: Vec3, q: ReturnType<typeof fromYawPitchRoll>, vfov: number, aspect: number): boolean {
  const rel = sub(p, camPos), f = dot(rel, forwardOf(q)), x = dot(rel, rightOf(q)), y = dot(rel, upOf(q));
  const tv = Math.tan(vfov / 2), th = tv * aspect, cv = Math.cos(vfov / 2), ch = Math.cos(Math.atan(th));
  return f > 0 && (f * tv - Math.abs(y)) * cv >= r - 1e-9 && (f * th - Math.abs(x)) * ch >= r - 1e-9;
}

test('group framing: every member ends inside the frustum, for scattered groups and several aspects', () => {
  const q = fromYawPitchRoll(0.4, -0.5);
  for (const aspect of [16 / 9, 4 / 3, 21 / 9, 0.6]) {
    const members = [vec(0, 0, 0), vec(14, 0, 3), vec(-6, 2, -9), vec(3, 0, 12)].map((position, i) => ({ position, radius: 0.5 + i * 0.2 }));
    const res = frameGroup(members, q, radians(50), aspect, { margin: 1, minDistance: 0 });
    for (const m of members) assert.ok(inFrustum(m.position, m.radius, res.position, q, radians(50), aspect), `aspect ${aspect}`);
  }
});

test('group framing: one member respects the minimum distance; empty and non-finite input throw', () => {
  const q = fromYawPitchRoll(0, 0);
  const r = frameGroup([{ position: vec(2, 1, 0), radius: 0.5 }], q, radians(60), 16 / 9, { minDistance: 6 });
  near(r.distance, 6, 1e-9);
  assert.throws(() => frameGroup([], q, 1, 1), RangeError);
  assert.throws(() => frameGroup([{ position: vec(NaN, 0, 0), radius: 1 }], q, 1, 1), RangeError);
  const far = frameGroup([{ position: vec(0, 0, 0), radius: 1 }, { position: vec(500, 0, 0), radius: 1 }], q, 1, 1.5, { maxDistance: 40 });
  assert.equal(far.distance, 40);
});

test('physics interpolation: sampling the interpolated target removes the 50 Hz stair-step at 144 Hz', () => {
  const speed = 8, clock = new FixedClock(1 / 50);
  const interp = new FixedStepInterpolator({ position: vec(0, 0, 0), rotation: IDENTITY });
  let simX = 0;
  const raw: number[] = [], smooth: number[] = [];
  for (let i = 0; i < 288; i++) {
    const alpha = clock.advance(1 / 144, () => { simX += speed / 50; interp.push({ position: vec(simX, 0, 0), rotation: IDENTITY }); });
    raw.push(simX); smooth.push(interp.sample(alpha).position.x);
  }
  const spread = (xs: number[]) => { const d = xs.slice(1).map((v, i) => v - xs[i]!).slice(10); return Math.max(...d) - Math.min(...d); };
  assert.ok(spread(raw) > speed / 144, 'raw target should stair-step');
  assert.ok(spread(smooth) < 0.2 * speed / 144, `interpolated spread ${spread(smooth)}`);
  interp.reset({ position: vec(50, 0, 0), rotation: IDENTITY });
  assert.equal(interp.sample(0.5).position.x, 50);
  assert.equal(interp.sample(NaN).position.x, 50);
});

test('fixed clock discards time beyond the step cap and rejects a bad step', () => {
  const c = new FixedClock(0.02, 3); let n = 0;
  const alpha = c.advance(10, () => n++);
  assert.equal(n, 3); assert.ok(alpha >= 0 && alpha < 1);
  assert.throws(() => new FixedClock(0), RangeError);
});

const input = (o: Partial<{ deltaYaw: number; deltaPitch: number; stickYaw: number; stickPitch: number }> = {}) => ({ deltaYaw: 0, deltaPitch: 0, stickYaw: 0, stickPitch: 0, ...o });

test('look state: mouse delta ignores dt, stick scales with dt, pitch clamps short of vertical', () => {
  const a = new LookState(), b = new LookState();
  a.apply(input({ deltaYaw: 0.1, stickYaw: 1 }), 1 / 30); b.apply(input({ deltaYaw: 0.1, stickYaw: 1 }), 1 / 240);
  near(a.yaw - 0.1, 2.5 / 30, 1e-12); near(b.yaw - 0.1, 2.5 / 240, 1e-12);
  a.apply(input({ deltaPitch: 50 }), 0.016); assert.ok(a.pitch < Math.PI / 2 && a.pitch === a.settings.maxPitch);
  assert.throws(() => a.apply(input({ deltaYaw: NaN }), 0.016), RangeError);
  assert.throws(() => new LookState({ minPitch: 1, maxPitch: 0 }), RangeError);
});

test('third person: steady lag behind a moving character is the same at 30 and 240 fps, and the camera never enters the wall', () => {
  const lag = (fps: number) => {
    const cam = new ThirdPersonCamera({ pivotOffset: vec(0, 1.5, 0), distance: 4, horizontalHalfLife: 0.15, verticalHalfLife: 0.1, fov: 1 },
      new CameraObstruction(SETTINGS, 4), vec(0, 0, 0));
    let x = 0, last = cam.update(1 / fps, vec(0, 0, 0), input(), OPEN);
    run(fps, 4, (dt) => { x += 5 * dt; last = cam.update(dt, vec(x, 0, 0), input(), OPEN); });
    return x - (last.pose.focus as Vec3).x;
  };
  near(lag(30), lag(240), 5e-3);
  const cam = new ThirdPersonCamera({ pivotOffset: vec(0, 0, 0), distance: 4, horizontalHalfLife: 0.1, verticalHalfLife: 0.1, fov: 1 }, new CameraObstruction(SETTINGS, 4), vec(0, 0, 5));
  const f = cam.update(1 / 60, vec(0, 0, 5), input(), wall(2.5));
  assert.ok(f.pose.position.z >= 2.5 + 0.2 - 1e-9, `camera at z ${f.pose.position.z}`);
});

test('lock-on overhead target and shake application do not produce NaN', () => {
  const look = new LookState({}); look.yaw = 0.5;
  lockOn(look, vec(0, 0, 0), vec(0, 10, 0), 0.1, 1 / 60);
  assert.ok(Number.isFinite(look.yaw) && Number.isFinite(look.pitch)); near(look.yaw, 0.5, 1e-9);
  lockOn(look, vec(0, 0, 0), vec(0, 0, 0), 0.1, 1 / 60); assert.ok(Number.isFinite(look.pitch));
  const s = new TraumaShake(); s.addTrauma(1);
  const p = withShake(pose(0, 0), s.update(0.1, 1)); assert.ok(Number.isFinite(p.rotation.w));
  assert.equal(withShake(pose(0, 0), new TraumaShake().update(0.1, 1)).position.x, 0);
});
