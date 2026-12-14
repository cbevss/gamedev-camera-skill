---
name: gamedev-camera
description: "Build game cameras: first and third person, orbit, rail and cinematic, frame-rate independent smoothing, obstruction avoidance, blending, shake, field of view, target framing, motion comfort. Use for camera jitter, clipping through walls, nauseating or sluggish cameras. Not for lighting shots (gamedev-cinematic-lighting)."
license: MIT
metadata:
  author: cbevss
  version: "1.0.0"
---

# Camera systems

Build and fix game cameras: first person, third person follow, orbit, rail and cinematic, with the smoothing, obstruction avoidance, blending, shake, field of view, framing and comfort options that make them feel right. The core principle: a camera is a pipeline of stages that each sample time and the target correctly, and every later stage (shake, blend) must be unable to feed back into an earlier one (follow, obstruction, aim).

## Settle first

Inspect the project before asking. Find: engine and version, existing camera code or Cinemachine/spring arm setup, how the player moves (kinematic in the frame loop, or a physics body at a fixed step), whether physics interpolation is on, supported aspect ratios and refresh rates, platforms (console certification, touch), and whether input is mouse, stick, touch or gyro. Ask only what changes the answer: usually "is this first person or third person" and "what is the shipping engine version".

## Choose the approach

| Need | Use | Avoid |
|---|---|---|
| Unity 6 standard third or first person | Cinemachine 3 (`CinemachineCamera`, `CinemachineThirdPersonFollow` or `CinemachineOrbitalFollow`, `CinemachineDeoccluder`, Impulse) | Cinemachine 2 names (`CinemachineVirtualCamera`, `CinemachineFreeLook`, `m_` fields) |
| Unreal, small team, under a year | `USpringArmComponent` + `APlayerCameraManager` behind a thin interface | Committing to Gameplay Cameras without checking its label in your version (documented as Experimental) |
| Godot 4 | `Camera3D` script reading the interpolated target; `SpringArm3D` for simple cases | `SpringArm3D` alone when you need recovery smoothing or thin-object handling |
| Three.js or Bevy | Own controller on the core maths in `examples/core` | `OrbitControls` for gameplay |
| Smooth following | Exact exponential damp or exact spring step | `lerp(a, b, k * dt)` |
| Wall avoidance | Sphere sweep, pull in at once, hold, recover slowly | A single centre ray; smoothed pull-in |
| Interrupted transitions | Blend stack, or blend from the displayed pose | Restarting from the old camera's target pose |
| Shake | Trauma squared, smooth noise by time, rotation first, on the final pose | Per-frame random offsets; translation in first person |

## Workflow

1. Establish the pose contract (position, quaternion, vertical FOV, optional focus) and the update order. Exit check: you can name the frame stage where the target moves and where the camera runs, and the camera runs after.
2. Make the target's rendered pose continuous (physics interpolation, interpolated transform). Exit check: log the target's per-frame delta at 144 Hz; no zero-zero-large pattern.
3. Implement input: pointer deltas unscaled, stick rates times dt, pitch clamped short of vertical. Exit check: constant mouse motion gives the same yaw per second at 30 and 144 fps.
4. Implement follow with exact damping or springs; pivot at chest or head, vertical axis smoother. Exit check: same position after a scripted second at 30, 60 and 240 fps.
5. Add obstruction: probe radius from the near-plane corner, instant pull-in, hold, eased recovery, thin-object handling, pivot-inside handling, player excluded. Exit check: near-plane corners never inside a blocker in a corridor and corner test.
6. Add blending and cuts through one stack; snap on teleport. Exit check: interrupt a blend at 50 % and the displayed pose is continuous.
7. Add framing, lock-on and shake as separate stages. Exit check: shake at 0 gives the identity; lock-on handles a target overhead and a dead target.
8. Expose comfort options (`references/comfort.md`) and the FOV policy. Exit check: each option works live and persists.
9. Test (`references/testing.md`) at two frame rates and two aspects. Exit check: all acceptance criteria below.

## Rules and reasons

- Interpolate before you smooth. Smoothing a stair-stepped target keeps the stair-steps. Do not raise the fixed timestep or move the camera into the physics step to cure judder.
- Damp with `1 - exp(-k dt)` or an exact spring, parameterised by half-life. `lerp(k dt)` changes speed with frame rate and diverges when `k dt` exceeds one.
- Pointer deltas are displacements; never multiply by dt. Stick input is a rate; always multiply.
- Pull in instantly, recover late and slowly. A delayed pull-in lets the near plane see inside walls; an immediate recovery pumps.
- Probe radius at least the near-plane corner distance plus a margin, recomputed on FOV, aspect or near change. Otherwise the near plane clips through geometry the centre ray missed.
- Check the sweep start for overlap. Most engines skip colliders the shape already overlaps, so the camera ends up inside the wall.
- Shake is cosmetic: apply it to the final render pose, derive aim from the unshaken pose, and make 0 exact.
- Store vertical FOV, convert at the boundary, scale Hor+ with limits. Blend FOV by tangent.
- Slerp on the short arc (fix the sign of the quaternion dot product). Euler lerp spins the long way.
- Validate and clamp: NaN poisons springs permanently, and zero half-lives or radii come from data files.
- Comfort options are for flat-screen games too. Do not accept "that is a VR thing".
- Check engine API names in the current docs; engines rename these systems (Cinemachine 3, Gameplay Cameras status) between versions.

## Failure, cause, fix

| Failure | Cause | Fix |
|---|---|---|
| Model judders at 144 Hz, fine at 60 | Camera samples a 50 Hz body | Physics interpolation, read interpolated transform, camera in late update |
| Sluggish at 30 fps, twitchy at 144 | `lerp(k dt)` | Exact damping |
| Pops into the wall in corners | Probe too small, or recovery too eager | Radius from near plane, instant pull-in, hold |
| Pumps past railings | Thin props in the sweep | Ignore and fade thin props, hold timer |
| Jumps when interrupting a blend | Restart from old target pose | Stack or displayed-pose blend |
| Streaks after respawn | Spring and interpolation state kept | Snap, reset hold, reset physics interpolation |
| Flips at lock-on overhead | `atan2` of a near-zero vector | Keep current yaw; clamp pitch |
| Aim misses during shake | Aim from shaken pose | Aim from unshaken pose |
| Nausea reports | Bob, shake, roll, narrow FOV, smoothing | Options in `references/comfort.md` |

More rows in `references/troubleshooting.md`.

## Acceptance criteria

- Follow position after a one-second script differs by under 1 mm between 30, 60 and 240 fps.
- A 50 Hz target sampled at 144 Hz has a per-frame delta spread under 20 % of the mean step after interpolation.
- Near-plane corners are inside a blocker in zero frames of the collision level run.
- After an obstruction ends the arm holds still for the hold time, then reaches 90 % in three half-lives.
- Displayed pose change across a blend interruption is at most one frame of normal motion.
- Shake at 0 % leaves the pose bit-identical; 21:9 and 16:9 both stay within the stated horizontal FOV clamp.
- No managed allocations per frame from the camera path.

## Read when

| File | Open when |
|---|---|
| `references/architecture.md` | Choosing camera type, pipeline order, blending model, engine or tool |
| `references/implementation.md` | Writing damping, springs, input, obstruction, blending, framing, lock-on; judder diagnosis; rail and cinematic |
| `references/comfort.md` | Shake design, FOV, bob, accessibility options, nausea reports |
| `references/engines.md` | Any Unity, Unreal, Godot, Three.js, Bevy or native work; Cinemachine 2 to 3 upgrades |
| `references/compatibility.md` | Platform questions, or what is tested versus documented |
| `references/performance.md` | Sweep cost, allocation, budgets, profiling |
| `references/troubleshooting.md` | A symptom is reported |
| `references/testing.md` | Writing tests or acceptance checks |
| `references/sources.md` | Checking where a claim came from |
| `examples/core/` | Porting maths: `smoothing.ts` (damp, spring), `obstruction.ts`, `blend.ts`, `shake.ts`, `lens.ts`, `framing.ts`, `rig.ts`, `interp.ts` |
| `examples/threejs/threeCamera.ts` | Three.js integration |
| `examples/unity/`, `examples/godot/`, `examples/unreal/`, `examples/bevy/` | Engine-specific starting points (untested except where `examples/README.md` says otherwise) |

## Related skills

- `gamedev-cinematic-lighting`: lighting a shot, not framing it. If not installed, keep to composition and lens, and say lighting is out of scope.
- Neighbours for character movement, aim and recoil (for example a character controller or weapon skill) own those systems. If not installed, state the interface the camera needs: a continuous target pose, an aim direction, and a recoil offset applied after follow.
