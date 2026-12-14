# Examples

| File | Purpose | Status |
|---|---|---|
| `core/math.ts` | Vectors, quaternions, short-arc slerp, yaw and pitch extraction | Tested |
| `core/smoothing.ts` | `damp`, `dampAngle`, `dampMoving`, exact `springStep`, `PointSpring` | Tested |
| `core/interp.ts` | Fixed-step interpolation and accumulator clock | Tested |
| `core/obstruction.ts` | Sphere-sweep obstruction with hold, recovery, fade, thin hits, pivot-inside handling | Tested against an analytic wall |
| `core/blend.ts` | Short-arc pose blending and an interruptible blend stack | Tested |
| `core/shake.ts` | Trauma shake from smooth noise, accessibility scale | Tested |
| `core/lens.ts` | FOV conversion, Hor+ policy, tangent zoom, near-plane radius | Tested |
| `core/framing.ts` | Group framing with exact frustum fit | Tested |
| `core/rig.ts` | Look state, first-person pose, third-person camera, lock-on | Tested |
| `threejs/threeCamera.ts` | Ray-fan sweep, pose application, FOV for a canvas | Tested with real three.js in Node |
| `godot/follow_camera.gd` | Third-person follow with shape cast, hold, recovery, shake | Syntax-checked only |
| `unity/SpringArmCamera.cs` | Own-camera third person for Unity 6 | Untested |
| `unreal/FollowCameraManager.h` | Camera manager blend helper and spring arm setup | Untested |
| `bevy/follow_camera.rs` | Follow camera with fixed-step interpolation | Untested |

## Expected behaviour

The core is engine-neutral: right-handed, Y up, cameras look along local -Z, angles in radians, vertical FOV. Per frame: input -> `ThirdPersonCamera.update` (follow, then obstruction) -> `BlendStack` -> `withShake` -> engine camera. Call `snapTo` after teleports.

## Running

```text
npm ci --ignore-scripts
node --test tests/core.test.ts tests/threejs.test.ts
node node_modules/typescript/bin/tsc -p tests/tsconfig.json
python tests/run.py --strict
```

Node 24 or later runs the `.ts` files directly (erasable syntax only). The engine examples need their engines and are not run by the test suite.
