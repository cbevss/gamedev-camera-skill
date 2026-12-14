# Implementation

Contents: update order and jitter, damping and spring derivations, input handling, obstruction, blending, rotation, shake code notes, framing, lock-on and edge cases, security and robustness.

All code referenced is in `examples/core/` and tested by `tests/core.test.ts`.

## Update order and physics interpolation jitter

Judder is almost always a sampling problem, not a smoothing problem. A body that changes pose at 50 Hz and a camera that samples it at 144 Hz sees the target move on some frames and not on others; the beat is visible as a stutter even when the camera is perfectly smooth.

Rules, in priority order:

1. Make the rendered pose of the target continuous first. Use the engine's physics interpolation (Unity `Rigidbody.interpolation = Interpolate`; Godot physics interpolation; Bevy: interpolate between the previous and current fixed-step pose with the overstep fraction; own engine: `FixedStepInterpolator`). Interpolation lags the simulation by up to one step, which is acceptable for display; extrapolation predicts and can overshoot at stops and collisions.
2. Read the interpolated transform, not the physics body, when computing the camera: `transform.position` rather than `rigidbody.position` in Unity; `get_global_transform_interpolated()` in Godot.
3. Run the camera after everything that moves the target and its visuals: `LateUpdate` in Unity, `_process` after the target in Godot, `PostUpdate` before transform propagation in Bevy, the camera manager's `UpdateCamera` in Unreal, after the animation update in Three.js.
4. Do not move the follow camera into the fixed step to "match" physics. It ties the view to the physics rate and removes interpolation. Raising the fixed rate to match the display (for example 144 Hz) hides the problem on that display only and fails on others and under frame-time variance.
5. Moving platforms and animated parents: the camera must read the same parent-relative transform the renderer will use, or the view slides against the platform.
6. Character controllers moved in `Update` (kinematic) need no interpolation; make sure the camera still runs after them.

Confirm with a trace: log the camera and target positions each frame at 144 Hz and examine the per-frame delta of the target. A stair-step in the target delta (zero, zero, large) means rule 1 is not met. `tests/core.test.ts` ("physics interpolation") reproduces this and checks that sampling interpolated state removes it.

## Frame-rate independent damping

Wrong: `x = lerp(x, target, k * dt)`. At 30 fps and 240 fps the same `k` gives different speed, and for `k * dt > 1` it overshoots and diverges.

Derivation. A target that is constant during the frame obeys `x' = k (T - x)`. The exact solution over a step is `x(t+dt) = T + (x - T) e^(-k dt)`, so remove the fraction `1 - e^(-k dt)` of the remaining error. Use `-expm1(-k dt)` for accuracy at small steps. It composes exactly: two steps of `dt/2` equal one step of `dt`. Parameterise by half-life `h` (`k = ln2 / h`): the distance halves every `h` seconds, which is easy to tune and to explain.

Moving target. Plain damping of a target that moves at speed `v` settles at a lag of about `v / k` only in the continuous limit; with a per-frame sampled target the lag depends on dt. Treat the target as moving linearly during the frame (`dampMoving`): `x_new = T1 - v/k + (x - T0 + v/k) e^(-k dt)` where `T0, T1` are the target at the start and end of the frame and `v = (T1 - T0)/dt`. The steady lag is then `v / k` at every frame rate (test: "dampMoving keeps the same steady lag").

Angles: wrap the difference to [-pi, pi) before applying the factor (`dampAngle`), or the camera takes the long way round at the seam.

## Springs

For `x'' = w^2 (T - x) - 2 z w x'` with frequency `w` and damping ratio `z`, the exact step is closed form with three cases:

- `z < 1` (underdamped): `wd = w sqrt(1 - z^2)`; `y(t) = e^(-z w t) (y0 cos wd t + ((v0 + z w y0)/wd) sin wd t)`, where `y = x - T`.
- `z = 1` (critical): `y(t) = (y0 + (v0 + w y0) t) e^(-w t)`. Fastest return without overshoot. Settle half-life is about `1.678 / w`.
- `z > 1` (overdamped): two real roots `r = -z w +/- w sqrt(z^2 - 1)`; solve the 2x2 for the coefficients.

Why not explicit Euler or semi-implicit integration with `dt` steps: they are stable only for `w dt` below about 2 and lose energy or gain it depending on dt; the closed form is unconditionally stable and gives the same result at any frame rate (`springStep`, tested against a fine RK4 integration and for dt = 5 s). Switching between the cases near `z = 1` needs a small tolerance (1e-5 here); a larger one introduces visible error.

A spring following a moving target settles at lag `2 z v / w`. To remove the steady-state lag when you do not want it, pass the target velocity (`targetVelocity` in `springStep`), which shifts the frame of reference; the code does this in `PointSpring`.

Cameras need independent horizontal and vertical stiffness (`PointSpring.update(target, omegaH, omegaV, dt)`), a way to carry state across a world shift (`warp`) and a hard `snap`.

## Input

- Mouse and touch deltas are displacements per event or per frame. Add them to yaw and pitch directly. Multiplying by `dt` makes the look speed fall as the frame rate rises. Accumulate all deltas received since the last update (some engines deliver several per frame).
- Stick input is a rate: `angle += stick * speed * dt`. Apply a radial dead zone, then a response curve (power 1.5 to 2), then the scale.
- Clamp pitch short of the poles (about 80 degrees), so the yaw/pitch basis never degenerates and the up vector never flips.
- Keep raw look input unsmoothed in first person. If a smoothing option exists, it is a separate comfort setting (see `comfort.md`) and must be able to reach zero.
- Gamepad gyro and touch drag need their own sensitivity; do not share the mouse scale.
- Wrap yaw to [-pi, pi) to keep float precision over long sessions.

## Obstruction avoidance

Use a sphere sweep, not a ray, from the pivot (the thing the camera must see) to the desired camera position.

1. Radius. The near-plane rectangle is a wide rectangle, not a point. Its farthest corner from the eye is `sqrt(n^2 + (n tan(v/2))^2 + (n tan(v/2) aspect)^2)`, for near distance `n`, vertical field of view `v`. Use at least that, plus a margin (`probeRadius`). Recompute when the field of view, aspect or near plane changes; ultrawide makes it larger. Example: near 0.1, vertical 60 degrees, 16:9 gives about 0.155 m before margin (computed by `nearPlaneRadius`).
2. Pull in at once. Any delay lets the near plane see inside the wall for a frame or more. The sweep hit distance becomes the new arm length immediately.
3. Recover slowly and later. After a pull-in, hold the short arm for a delay (about 0.25 s), then ease out (half-life about 0.2 s, or a rate limit). Without the hold, a camera passing a lamp post or a railing pumps in and out. The hold restarts every time the sweep touches again (test: "railing flickering").
4. Thin things. Railings, foliage, fences and wires should not move the camera. Tag them (or filter by size or by collision layer), let them fade or dither instead (`thin` in `Sweep`), and keep looking behind them: a sweep that stops at the nearest hit and discards it because it is thin misses the wall behind a railing. Whiskers, extra short rays at an angle, help in corridors: if a side whisker touches, bias the arm early rather than waiting for a wall to enter the near plane.
5. The pivot inside geometry. Sweeps in most physics engines skip colliders the start shape already overlaps (Unity documents this for `SphereCast`; check how your engine's shape cast reports a start overlap, for example Godot's `cast_motion`, and test it). Check the start with an overlap test, clamp to the minimum distance, and move the pivot out. A pivot that slides along the character, not through it, comes from sweeping from the character to the pivot first (`pivotClearance`).
6. Exclude the player, held items, triggers and the camera's own colliders. Use a dedicated camera collision layer or channel so props can opt out.
7. Minimum distance. Below about 0.4 m, third person turns into a view of the inside of the character's head: fade the character to zero, or switch to a first-person-like presentation.
8. Corners. A cornered camera pulls in on two walls at once and the swept sphere can sit between them with no valid position. Clamp to the minimum distance and prefer rotating the yaw gently away from the wall (an auto-yaw nudge) over squeezing.
9. Fade. Drive character or occluder alpha from `distance / desired`: fully visible beyond about 35 %, fully faded at 15 %, linear between (illustrative; tune per game).

## Blending

- Rotation: quaternion slerp on the short arc. `q` and `-q` are the same orientation, so flip the sign when the dot product is negative before interpolating (the test "slerp takes the short arc" covers this). Euler lerp across the wrap spins the view the long way.
- Position: lerp is fine for similar framings. Between two orbit-like cameras with different sides of the target, arc round the focus point so the path does not cut through the subject (`blendPose`). For opposite sides the arc has no unique direction; the code picks world up.
- FOV: interpolate the tangent geometrically (`lerpFov`) so magnification changes at a constant ratio. Do not interpolate the angle for zoom.
- Interrupting: see the stack in `architecture.md`. Test by pushing a new camera at the midpoint of a blend and asserting that the first evaluated pose equals the last one displayed.
- Cuts: reset follow springs and obstruction hold on the incoming camera, or the first frames carry state from a different place.
- Ease: use smoothstep for most blends; quintic smootherstep when the velocity at both ends must be zero. A blend whose ends have non-zero velocity differences from the cameras visibly "kicks" at the start and end; a spring-based blend of the weight avoids that.

## Shake

The implementation is `TraumaShake`. Points the code enforces: trauma clamps at 1 and decays by wall time (not by frame count), exact identity at player scale zero, noise is smooth quintic value noise sampled at game time, rotation limits are constants, position offset defaults to zero. See `comfort.md` for the design rules.

## Group framing

`frameGroup` places the camera so every bounding sphere clears the four frustum side planes: each sphere needs depth at least `(|lateral offset| + r / cos(half fov)) / tan(half fov)` per axis. The camera is centred on the extents of the members in view space; perspective makes that centring approximate, but the fit is exact (test: scattered members at four aspects). Feed the result into a spring; never apply it directly. Add hysteresis to member changes, because a member entering or leaving otherwise causes a step that the spring only softens.

## Lock-on and look-at

`lockOn` turns yaw and pitch toward a target with `dampAngle` and clamps pitch. Handle: target dead or despawned (release, hold yaw, ease back to free look), target overhead (yaw undefined; keep current yaw, pitch clamps), target out of range or behind a wall (drop after a delay, not instantly), switching targets (blend the focus point, not the camera), and a zero-length direction.

## Robustness and security

- Validate every public number: NaN and infinity propagate through springs and never recover. The core throws `RangeError` at the boundary; engine code should clamp and log once.
- A hitch of several seconds must not teleport springs or explode integrators: the exact formulas land on the target; clamp `dt` for logic that is not exact (hold timers) to about 0.1 s.
- Remote or modded data (camera settings in mod files, replay streams, console variables) can contain zero half-lives, negative distances or huge ranges. Parse into typed ranges with clamps; reject non-finite values.
- Camera state in networked games is client-local presentation. Do not replicate the shaken or smoothed pose as authority; replicate aim and look direction, and keep hit-scan on the server's aim ray (not the client's view pose).
- Spectator and kill cams can see through walls the player cannot: restrict what they render if map secrecy matters (anti-wallhack is a server rendering and visibility problem; a camera cannot hide data the client already holds).
- Floating-point: render in camera-relative coordinates for worlds beyond a few kilometres; the pose in double precision, the render transform relative to the camera.

## Rail, cinematic and fixed cameras

- Rail and dolly: separate the spline parameter from the camera. The parameter follows the player's progress (project the player onto the spline, then damp the parameter with a rate limit); the camera pose is read from the spline at the damped parameter. Damping the world position instead cuts corners and leaves the rail. Re-project with a search window around the previous parameter so a loop or a switchback does not jump to the wrong segment.
- Cinematic shots: evaluate shots as poses from the same contract, and enter and leave them through the blend stack. Hand control back by pushing the gameplay camera with a blend whose duration matches the player's expectation (0.3 to 1 s), after snapping its look state to the direction the shot ended on, so the first player input does not turn the view.
- Skippable cutscenes must leave the camera, FOV, post-processing and time scale in the state a normal ending would. Test the skip at every frame of every shot.
- Fixed-angle volumes: choose the camera by priority and a hysteresis margin at volume boundaries. A character standing on a boundary otherwise flips cameras every frame. Cut, or blend for 0.3 to 0.6 s, and make the player's input frame of reference change only after the transition, so a held stick does not reverse mid-cut.
- Letterboxing and subtitles: keep a title-safe area; cinematic aspect bars change the aspect the group framing and probe radius should use.
