// Tests for examples/threejs against real three.js (no WebGL). Run: node --test tests/threejs.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { ThreeSweep, applyPose, verticalFovForCanvas } from '../examples/threejs/threeCamera.ts';
import { vec, fromYawPitchRoll } from '../examples/core/math.ts';
import { radians, degrees, verticalToHorizontal } from '../examples/core/lens.ts';
import { CameraObstruction, DEFAULT_OBSTRUCTION, probeRadius } from '../examples/core/obstruction.ts';
import { ThirdPersonCamera } from '../examples/core/rig.ts';

function box(x: number, y: number, z: number, w: number, h: number, d: number, thin = false): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial());
  m.position.set(x, y, z); m.userData['thin'] = thin; m.updateMatrixWorld(true);
  return m;
}

test('ray fan finds a post that a single centre ray would miss', () => {
  const post = box(0.2, 0, -2, 0.1, 4, 0.1);
  const hit = new ThreeSweep([post]).sweep(vec(0, 0, 0), vec(0, 0, -1), 5, 0.3);
  assert.ok(hit && Math.abs(hit.distance - 1.95) < 1e-6, JSON.stringify(hit));
  assert.equal(new ThreeSweep([post]).sweep(vec(0, 0, 0), vec(0, 0, -1), 5, 0.01), null);
});

test('a wall behind a railing still blocks the camera, and the railing still fades', () => {
  const railing = box(0, 0, -2, 4, 1, 0.05, true), solid = box(0, 0, -3, 4, 4, 0.2);
  const hit = new ThreeSweep([railing, solid]).sweep(vec(0, 0, 0), vec(0, 0, -1), 5, 0.2);
  assert.equal(hit?.thin, true);
  assert.ok(Math.abs(hit!.distance - 2.9) < 1e-6, `solid distance ${hit!.distance}`);
  const r = new CameraObstruction({ ...DEFAULT_OBSTRUCTION, radius: 0.2 }, 5).update(() => hit, vec(0, 0, 0), vec(0, 0, -1), 5, 1 / 60);
  assert.ok(r.distance <= 2.9 + 1e-6 && r.blocked && r.fade >= 0.6);
});

test('thin flag is carried through; hits beyond max distance are ignored', () => {
  const s = new ThreeSweep([box(0, 0, -2, 4, 1, 0.05, true)]);
  assert.equal(s.sweep(vec(0, 0, 0), vec(0, 0, -1), 5, 0.2)?.thin, true);
  assert.equal(s.sweep(vec(0, 0, 0), vec(0, 0, -1), 1, 0.2), null);
  assert.throws(() => new ThreeSweep([], 2), RangeError);
});

test('third person camera with real three.js geometry stays in front of a wall behind it', () => {
  const wall = box(0, 1, 3, 20, 6, 0.2);
  const cam = new ThirdPersonCamera({ pivotOffset: vec(0, 1.5, 0), distance: 4, horizontalHalfLife: 0.1, verticalHalfLife: 0.1, fov: radians(60) },
    new CameraObstruction({ ...DEFAULT_OBSTRUCTION, radius: probeRadius(0.1, radians(60), 16 / 9) }, 4), vec(0, 0, 0));
  const f = cam.update(1 / 60, vec(0, 0, 0), { deltaYaw: 0, deltaPitch: 0, stickYaw: 0, stickPitch: 0 }, new ThreeSweep([wall]).sweep);
  assert.ok(f.pose.position.z <= 2.9 + 1e-6, `camera z ${f.pose.position.z}`);
  assert.equal(f.obstruction.blocked, true);
});

test('applyPose writes degrees and rebuilds the projection only when needed', () => {
  const c = new PerspectiveCamera(50, 1, 0.1, 100);
  const pose = { position: vec(1, 2, 3), rotation: fromYawPitchRoll(0.5, 0.1), fov: radians(70) };
  applyPose(c, pose, 16 / 9);
  assert.ok(Math.abs(c.fov - 70) < 1e-9 && Math.abs(c.aspect - 16 / 9) < 1e-12);
  const before = c.projectionMatrix.clone();
  applyPose(c, pose, 16 / 9);
  assert.ok(c.projectionMatrix.equals(before));
  assert.ok(Math.abs(c.quaternion.y - pose.rotation.y) < 1e-12);
});

test('verticalFovForCanvas keeps Hor+ and rejects empty canvases', () => {
  const policy = { horizontal: radians(90), referenceAspect: 16 / 9, maxHorizontal: radians(110), minHorizontal: radians(70) };
  assert.ok(Math.abs(degrees(verticalToHorizontal(verticalFovForCanvas(policy, 1920, 1080), 16 / 9)) - 90) < 1e-9);
  assert.ok(Math.abs(degrees(verticalToHorizontal(verticalFovForCanvas(policy, 5120, 1080), 5120 / 1080)) - 110) < 1e-9);
  assert.throws(() => verticalFovForCanvas(policy, 0, 600), RangeError);
});
