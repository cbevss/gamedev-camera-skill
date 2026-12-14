# Camera architecture

Contents: pipeline and data flow, camera types and when each fits, the pose contract, follow and orbit design, framing and tracking, blending model, technology selection, extensibility.

## The pipeline

A camera is a function from game state to one pose per rendered frame: position, rotation, vertical field of view, near and far planes. Keep these stages separate, in this order, because each later stage must never feed back into an earlier one:

```text
input (look deltas, stick)          -> look state: yaw, pitch (clamped), roll
target pose (interpolated)          -> pivot: character position plus shoulder offset
follow / framing                    -> desired camera pose (springs, group framing)
obstruction                         -> corrected position (sphere sweep, hold, recovery)
blend stack                         -> pose shown to the player (cuts, interruptions)
post effects on the final pose only -> shake, recoil kick, head bob, FOV punch
render camera                       -> engine camera, projection rebuilt if fov or aspect changed
```

Why the order matters:

- Obstruction acts on the pose the follow stage wants. If shake were applied first, the sweep would start from a shaken pivot and the camera would jitter against walls.
- Aim rays, hit-scan and interaction prompts must use the unshaken pose (or an explicit aim pose). Shake is cosmetic; it must not move where a shot lands.
- The blend stack sits after obstruction on each source, so every behaviour is individually collision-safe before it is mixed. A blend between two safe poses can still intersect geometry on the straight line between them; use an arc round the focus point (`blendPose` in `examples/core/blend.ts`) and run a final cheap sweep for long blends.

## The pose contract

Every behaviour, cutscene shot and debug camera produces the same record. This is what makes blending, recording and replays possible.

| Field | Notes |
|---|---|
| position | World space, metres. Floating origin or world rebasing: carry spring state across with `warp(delta)`. |
| rotation | Unit quaternion. Never store only Euler angles for blending; interpolate quaternions on the short arc. |
| fov | Store one canonical form (vertical, radians). Convert to horizontal or to degrees at the engine boundary. |
| focus (optional) | Point of interest. Blends arc round it. Also drives depth of field and lock-on. |
| near / far | Constant per game where possible. Changing near per shot changes the obstruction probe radius. |

## Camera types

| Type | Position source | Rotation source | Main risks |
|---|---|---|---|
| First person | Head bone or eye offset from the character, not smoothed | Look state (yaw on body, pitch on head) | Nausea from bob, shake, low FOV, latency; clipping through walls with the near plane; weapon and body clipping (render the viewmodel with its own camera or FOV). |
| Third person follow | Pivot spring plus arm along the view direction | Look state, auto-recentre, lock-on | Obstruction, jitter from update order, pop on respawn, slopes making the pivot bob. |
| Orbit (inspect, strategy, free) | Sphere or rings round a target | Yaw, pitch, radius axes | Gimbal at the poles, radius limits, zoom to cursor. |
| Rail and dolly | Spline parameter, usually driven by the player's progress | Look-at target with damping | Speed discontinuities at spline joins; keep parameter smoothing separate from the spline. |
| Fixed-angle and side-scroll | Region-based volumes | Authored | Transitions between volumes: blend or cut deliberately. 2D: pixel snapping, dead zones, look-ahead. |
| Cinematic | Authored keys or procedural framing | Authored | Handing control back to gameplay without a pop; skippable; subtitles safe zone. |
| Top-down and isometric | Offset from the character, often orthographic | Fixed | Occluding walls: fade or cut away instead of moving the camera. |

First person is not a degenerate third person with zero distance. The eye is attached to the head, input maps straight to rotation with no smoothing, and anything between input and image adds latency that players feel as heaviness. Third person can be smoothed because the character, not the view, is what the player steers.

## Follow design

Decide the following explicitly rather than tuning them blind:

1. What is the pivot? Usually chest or head height, offset to the shoulder for aim cameras. A pivot on the feet makes the view bob on stairs and slopes. Smooth the vertical axis more heavily than the horizontal one (`PointSpring` takes two stiffnesses), and ignore short vertical changes such as jumps with a dead zone.
2. What lags and what does not? Position follow lags; rotation from player input never does. Auto-rotation (recentre behind the character, face the movement direction) starts after a delay with no look input and uses `dampAngle`.
3. What does the camera do when the player stops? A spring settles; an exponential approach never quite arrives, so snap below a threshold if a visible creep matters.
4. Teleport, respawn, level load: call a snap, not a blend, and reset obstruction hold state. Otherwise the camera streaks across the map.

## Smoothing choices

| Method | Behaviour | Use |
|---|---|---|
| Exponential damp, `1 - exp(-k dt)` | First order, no overshoot, lags a moving target at `v / k` | Pivot follow, FOV, simple recovery |
| Critically damped spring (exact solution) | Second order, no overshoot, velocity continuous, smoother start | Follow of moving targets, framing, anything with a visible start |
| Underdamped spring | Overshoots and rings | Recoil recovery, landing dip, deliberate bounce |
| Rate limit (max speed, max acceleration) | Constant-speed catch-up | Obstruction recovery, lock-on turn speed, anything that must be predictable |
| Look-ahead plus dead zone | Camera ignores small target motion | 2D platformers and side-scrollers |

`lerp(a, b, k * dt)` is wrong for follow: it is frame-rate dependent and unstable above `k * dt = 1` (see `implementation.md`). The derivations and the exact spring step are in `implementation.md`.

## Framing and tracking

- Composition is a screen-space target: where on screen the subject should sit (rule of thirds, lead room) with a soft zone (damped) and a hard zone (never leave). Cinemachine calls these the Position Composer's dead zone and soft zone; the idea is engine-independent.
- Group framing keeps several subjects visible. The robust method computes the distance at which every bounding sphere clears the four frustum side planes for the current aspect (`frameGroup`), then feeds that into the follow spring. Weight members so a distant straggler does not zoom the shot out forever, cap the distance, and decide what leaves the frame (drop the farthest first, or let a lead player stay centred).
- Co-op split-screen and shared-screen both need a rule for the member who falls behind: tether (the others are pulled), drop (member is removed from the group with a warning), or split the screen.
- Look-at targets die, despawn, teleport and pass directly overhead. A lock-on camera must keep its last yaw when the direction is vertical (`yawPitchOf`), release smoothly on death, and clamp pitch.

## Blending model

Blending is a function of two poses and a weight. The failure mode is not the maths; it is what the blend starts from when it is interrupted.

- Naive: restart from the old camera's pose to the new target. The view jumps to the old pose first.
- Correct and simple: start the new blend from the pose currently on screen. This is a frozen snapshot, so the blend loses the motion of the cameras underneath.
- Correct and live: keep a stack. Each new camera is laid over the composed result at weight zero; lower layers keep evaluating; when a layer reaches weight one everything under it is dropped (`BlendStack`). Cap the stack and freeze the composed pose when it overflows.
- Ease curves apply to the weight, not to each field separately. Interpolate rotation by slerp on the short arc, FOV by tangent (equal ratio of magnification per time), position by arc when both cameras have a focus point.
- A blend to a cut (duration 0) must also drop the stack.

## Technology selection

| Situation | Choice | Why |
|---|---|---|
| Unity 6, small team, standard third person or first person | Cinemachine 3 (`CinemachineCamera` + procedural components) | Maintained, brain handles blends and update methods; see `engines.md` |
| Unity, unusual camera, tight control over order | Own `LateUpdate` camera using the core maths | Fewer moving parts; you own testing |
| Unreal, ship in under a year, small team | `USpringArmComponent` plus `APlayerCameraManager` | Mature; the Gameplay Cameras plugin was labelled experimental in the documentation read for this skill |
| Unreal, long project, many camera modes, a camera programmer | Evaluate Gameplay Cameras behind your own interface | Camera rigs and blends are data assets; but expect API churn |
| Godot | `Camera3D` with your own script, `SpringArm3D` for simple arms, physics interpolation on | Built in; spring arm shortens instantly and has no recovery smoothing |
| Three.js | Own controller; `OrbitControls` for inspection only | Controls are not collision- or blend-aware |
| Bevy | Own systems in `PostUpdate` before transform propagation | The ecosystem has camera crates of varying maintenance; check one before depending on it |

Indie scale: one third-person rig, a sphere sweep, a trauma shake, a FOV and comfort menu. Large teams add a blend stack, a camera director that chooses rigs from game state, authored shot volumes, and replay-safe camera evaluation.

## Extensibility

- Behaviours implement one method: `evaluate(dt) -> pose`. Selection logic (which camera is live) is a separate component that calls `push()`.
- Modifiers (shake, recoil, breathing) are post stages that take a pose and return a pose, and are independent of the behaviour.
- Expose camera settings as data (half-lives, distances, limits) so designers can tune without code, and keep player-facing options in a separate settings object with accessibility defaults.
- For replays and kill-cams, record the pose stream or the inputs of the camera system; evaluate the camera from recorded state, never from live physics.
