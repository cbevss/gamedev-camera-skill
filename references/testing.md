# Testing

Contents: what to automate, test designs, measurable acceptance criteria, manual checks, running the shipped tests.

## Automate at the maths level first

Camera maths is deterministic given `dt` and inputs, so most of the risk can be pinned by plain unit tests with no engine. Design each test so a plausible bug fails it:

| Property | Test design | Bug it catches |
|---|---|---|
| Frame-rate independence | Run the same 1 s scenario at 30, 60 and 240 fps; compare end state within a tolerance | `lerp(k * dt)`, dt-scaled constants |
| Spring correctness | Compare `springStep` with a fine RK4 integration for `z` below, at and above 1, plus a large `dt` | Wrong closed form, instability |
| Splitting | One 0.5 s step equals sixty 1/120 s steps | Hidden dt dependence |
| Moving-target lag | Constant velocity target; steady lag equals `2 z v / w` at every fps | Position/velocity frame errors |
| Stair-step removal | A 50 Hz target sampled at 144 Hz: spread of per-frame deltas before and after interpolation | Interpolation or update order missing |
| Blend continuity | Interrupt at 50 %; first pose after the push equals the last displayed | Pop on interruption |
| Shortest arc | Quaternion with opposite sign; yaw across the seam | Long-way rotation |
| Obstruction | Wall at a known distance: instant pull-in distance, hold time, recovery at 30 and 240 fps, flicker travel below a threshold | Late pull-in, pumping, frame-rate dependent recovery |
| Pivot inside geometry | Sweep returns distance zero: result is the minimum distance and `pivotInside` is set | Camera at the pivot or NaN |
| FOV conversion | 90 degrees horizontal at 16:9 equals 58.7 vertical; 106.3 horizontal at 64:27; round trip | Axis mix-ups |
| Framing | For many layouts and aspects, every sphere inside the frustum | Clipping group members |
| Shake | Scale 0 gives exact identity; trauma clamped; decay by wall time; per-frame noise step bounded; rotation within limits | Unsafe shake, accessibility regression |
| Edge input | NaN, zero dt, huge dt, empty group, zero-sized canvas | Crashes, poisoned state |

Run them with `node --test tests/core.test.ts tests/threejs.test.ts` from the repository root after `npm ci --ignore-scripts`. `python tests/run.py --strict` runs the type-check, the tests and the GDScript syntax check.

## Engine-level tests

- Replay test: record input and target poses from a play session, replay at different frame caps in the engine, and compare camera trajectories (max positional difference under a stated tolerance, for example 5 cm after settling).
- Collision test level: a corridor, a corner, a railing row, a doorway, a low ceiling, a thin pole, a moving platform, a lift. A bot walks and looks around; assert that the near-plane corners never end inside blockers (query the four near corners with a point overlap each frame) and that the arm length changes by less than a threshold per frame while passing thin props.
- Teleport test: teleport 1 km and assert the camera pose equals the snapped pose on the next frame, with no velocity carried.
- Aspect test: render at 4:3, 16:9, 21:9, 32:9 and portrait; check that nothing important is cropped and the horizontal field of view stays within the clamp.
- Soak: ten minutes of random input, assert quaternion norms within 1e-6 and no NaN.

## Acceptance criteria (measurable)

1. At 30, 60 and 240 fps, the follow position after a 1 s scripted run differs by less than 1 mm.
2. A 50 Hz body at 144 Hz shows per-frame delta spread under 20 % of the mean step after interpolation.
3. The near-plane corner points never fall inside a blocker during the collision level run (zero frames).
4. After an obstruction ends, the arm does not move for the hold time and then reaches 90 % of the desired distance within 3 half-lives.
5. Interrupting a blend changes the displayed pose by no more than one frame of normal motion.
6. With shake at 0 %, the final pose equals the unshaken pose bit for bit.
7. All comfort options in `comfort.md` exist, persist, and apply live.
8. Zero managed allocations per frame from the camera path in a 60 s capture.

## Manual checks

- Put the camera on a moving platform, a slope, stairs and in a doorway at all supported refresh rates.
- Play with a gamepad, mouse and touch; verify look speeds match across frame rates.
- Have two sensitive players test 20 minutes with defaults and with options off.
