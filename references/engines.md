# Engine specifics

Contents: Unity 6 and Cinemachine 3, Unreal Engine 5.9, Godot 4.8, Three.js r187, Bevy 0.20, native and custom engines. Each section states what was verified against documentation on 2026-12-14 and what was not.

## Unity 6 (6000.3 LTS) and Cinemachine 3

Verified against the Cinemachine 3.1 manual (package version 3.1.8 shown on the pages) and the Unity 6000.3 scripting reference. The pages state that from Unity 6.6 Cinemachine ships as a core package and is not in the Package Manager, so check which form your editor uses.

Namespace `Unity.Cinemachine`. Cinemachine 3 replaced the monolithic virtual camera with a `CinemachineCamera` plus procedural components for position control, rotation control and extensions.

| Cinemachine 2 | Cinemachine 3 |
|---|---|
| `CinemachineVirtualCamera` | `CinemachineCamera` |
| Framing Transposer | `CinemachinePositionComposer` (screen-space framing, damping, camera distance) |
| Transposer | `CinemachineFollow` (fixed offset, binding mode, damping) |
| Composer | `CinemachineRotationComposer` |
| POV | `CinemachinePanTilt` |
| `CinemachineFreeLook` | `CinemachineCamera` + `CinemachineOrbitalFollow` (Orbit Style: Sphere or Three Ring) + a rotation component |
| 3rd person rig | `CinemachineThirdPersonFollow` (shoulder offset, camera distance, collision) |
| Collider extension | `CinemachineDeoccluder` |
| Confiner | `CinemachineConfiner2D`, `CinemachineConfiner3D` |
| `m_XAxis` and similar | Axes exposed on the component (for example `HorizontalAxis`, `VerticalAxis` on `CinemachineOrbitalFollow`), driven by `CinemachineInputAxisController` |
| Group composer | `CinemachineTargetGroup` plus `CinemachineGroupFraming` |
| Noise and impulse | `CinemachineBasicMultiChannelPerlin`, Impulse source and listener |

Notes:

- The upgrader (Cinemachine menu) converts data. The manual recommends referencing `CinemachineVirtualCameraBase` rather than the derived type in your scripts so the upgrader can preserve references, and notes `CINEMACHINE_NO_CM2_SUPPORT` removes the deprecated classes.
- Cinemachine cameras do not read input. Axes are driven by script, animation or `CinemachineInputAxisController`, which supports the Input System and the legacy manager, with gain and acceleration per axis. The `m_` field prefix is gone; check each name in the 3.1 scripting reference before porting code.
- `CinemachineBrain` Update Method: Fixed Update, Late Update, Smart Update (recommended; updates each camera according to how its target is updated) and Manual Update. Blend Update Method has Late Update and Fixed Update; the manual says to use the fixed option only if the brain runs in FixedUpdate and blends judder.
- Deoccluder settings read: Camera Radius, Strategy (Pull Camera Forward, Preserve Camera Height, Preserve Camera Distance), Smoothing Time, Minimum Occlusion Time, Damping and Damping When Occluded, Maximum Effort. These map to the hold and recovery behaviour in `implementation.md`: Minimum Occlusion Time is the hold, Damping is the recovery. Set Camera Radius from the near-plane corner distance.
- Impulse (`CinemachineImpulseSource` and the Impulse Listener extension) is the supported shake path for explosions: a source emits a shaped signal from a point, listeners react by distance. Use it instead of writing a second shake system unless you need the trauma model's stacking.
- `Rigidbody.interpolation` set to Interpolate makes Unity render the body between physics steps (its documentation says this is particularly useful for objects the camera follows). Read `transform.position` (not `rigidbody.position`) in the camera. The camera runs in LateUpdate, or Smart Update on the brain.
- `Physics.SphereCast` does not detect colliders the sphere overlaps at the start, and a zero radius gives undefined output. Pair it with `Physics.CheckSphere` (done in `examples/unity/SpringArmCamera.cs`).
- Own camera: `examples/unity/SpringArmCamera.cs`. Untested (no editor available when this skill was written).

## Unreal Engine 5.9

Names below were checked against the 5.9 API reference for [`USpringArmComponent`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpringArmComponent), [`APlayerCameraManager`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerCameraManager) and [`UCameraComponent`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCameraComponent). `UCameraComponent::FieldOfView` is horizontal, in degrees.

Spring arm (`USpringArmComponent`):

| Property | Use |
|---|---|
| `TargetArmLength`, `SocketOffset`, `TargetOffset` | Distance and shoulder offsets |
| `bDoCollisionTest`, `ProbeSize`, `ProbeChannel` | Sphere sweep of radius `ProbeSize` on the channel; the arm shortens at once and recovers through camera lag only |
| `bEnableCameraLag`, `CameraLagSpeed`, `CameraLagMaxDistance` | Positional lag (a first-order approach), capped by distance |
| `bEnableCameraRotationLag`, `CameraRotationLagSpeed` | Rotation lag; keep it off for player-driven looking |
| `bUseCameraLagSubstepping`, `CameraLagMaxTimeStep` | Substeps the lag so it stays stable and consistent at low or uneven frame rates; enable it |
| `bUsePawnControlRotation`, `bInheritPitch/Yaw/Roll` | Whether the arm follows the controller rotation |

Gaps to cover in game code: `bDoCollisionTest` has no hold or thin-object handling, so tag railings with a channel the probe ignores and fade; keep `ProbeSize` at the near-plane corner distance plus a margin; the arm's lag is Euler-style smoothing of position, so test at 30 fps and 240 fps.

Camera manager: `APlayerCameraManager::SetViewTarget` accepts `FViewTargetTransitionParams` (blend time, blend function such as `VTBlend_Cubic`, exponent, `bLockOutgoing`). Whether a second `SetViewTarget` during a blend continues from the pose on screen or restarts is not something this skill verified: test it in your version (interrupt at the midpoint and compare the pose before and after the call), and if it pops, run your own blend stack over a single custom view target. Override `UpdateViewTarget` or use camera modifiers (`UCameraModifier`) for shake and recoil, and `UCameraShakeBase` (with the Camera Shake patterns) for authored shake; apply scale from the player setting.

Gameplay Cameras: the plugin ("Gameplay Camera System") has camera assets containing camera rigs built from nodes (boom arm, field of view, damping nodes), a camera director that selects the active rig, rig transitions and blends, and a `GameplayCameraComponent`. The [5.9 overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-camera-system-overview) still labels it Experimental and advises caution when shipping with it. Recommendation: for a ten-month schedule with two programmers, default to spring arm plus camera manager behind a thin interface of your own (`SetMode`, `PushBlend`, `GetPose`), so a later move is local.

Lock-on in Unreal: drive the controller rotation from the target with a rotation interpolation (`FMath::QInterpTo` or your own exact damping), release on `EndPlay` of the target, and clamp pitch.

Examples: `examples/unreal/FollowCameraManager.h`, untested.

## Godot 4.8

Verified against the 4.8-era stable class reference and physics interpolation pages.

- `Camera3D`: `fov` with `keep_aspect` (`KEEP_WIDTH` preserves the horizontal aspect and is the default; `KEEP_HEIGHT` preserves the vertical), `h_offset`, `v_offset`, `near`, `far`, `get_camera_projection()`, `is_position_behind()`.
- `SpringArm3D`: casts a ray or a shape along its Z axis and moves its direct children to the collision point, with `margin`, `shape`, `spring_length`, `collision_mask`, `add_excluded_object()`, `get_hit_length()`. The class text advises excluding the player's collider. It has no recovery smoothing; add it by smoothing the child camera's offset, or write your own arm as in `examples/godot/follow_camera.gd`.
- Physics interpolation (project setting, per-node mode): objects moved in `_physics_process` are interpolated for rendering. Cameras are special: the docs say a camera updated in `_process` should read the target's interpolated transform (`Node3D.get_global_transform_interpolated()`) or use its own interpolation. After teleporting a node, set the transform and call `reset_physics_interpolation()` in that order, or you get streaking. The docs suggest lowering the physics tick rate temporarily to find places that need a reset.
- Sweeping: `PhysicsDirectSpaceState3D.cast_motion(PhysicsShapeQueryParameters3D)` returns safe and unsafe fractions of the motion; test what it returns when the shape starts overlapping (the example treats a zero safe fraction as blocked and clamps to the minimum distance). The reference also lists `cast_motion_into` with a result object; check which suits your minimum version.
- Update order: nodes run in tree order; put the camera script after the target in the tree, or read the interpolated transform so order does not matter.
- Godot C# is possible with the same structure; this skill's C# example is Unity-only.
- Example: `examples/godot/follow_camera.gd`, syntax-checked with `gdparse` only.

## Three.js r187

Verified against the `PerspectiveCamera` documentation: `fov` is the vertical field of view in degrees, `aspect` is width over height, and `updateProjectionMatrix()` must be called after changing either.

- No sphere cast: use a centre ray plus a ring of rays (`ThreeSweep`) against simplified collision meshes, or a BVH library for large static scenes. Ray fans have gaps between rays; with eight rays at radius `r` the gap between neighbours is about `0.77 r`, so thin posts narrower than that can be missed. Raise the ring count or add a second ring at half radius for thin geometry that matters.
- Raycasting 2,000 render meshes every frame is too slow; raycast simplified proxies, or use a spatial index, and cache the blockers list.
- `OrbitControls` is for inspection; its damping is frame-dependent in older versions. Own controller for games.
- Resize: update `camera.aspect` and the renderer size together, from `ResizeObserver` on the canvas, and recompute the probe radius.
- Tested in Node without WebGL: `tests/threejs.test.ts`.

## Bevy 0.20

Verified on docs.rs: `Projection` (`Perspective`, `Orthographic`, `Custom`), `PerspectiveProjection { fov, aspect_ratio, near, far, ... }`, `Camera.order`, `TransformSystems::Propagate`, `RunFixedMainLoopSystems` (`BeforeFixedMainLoop`, `FixedMainLoop`, `AfterFixedMainLoop`), `Time<Fixed>::overstep_fraction`.

- Run camera systems in `PostUpdate` before `TransformSystems::Propagate`, so the camera and its children use this frame's transform.
- Physics in `FixedUpdate`: keep the previous fixed-step pose and interpolate with `overstep_fraction()` (see `examples/bevy/follow_camera.rs`, untested). Some physics plugins ship their own transform interpolation; use one mechanism.
- `PerspectiveProjection::fov` is vertical, in radians.
- Collision queries come from your physics plugin; the sweep is a `Sweep` closure over its shape-cast API.
- Full `bevy` was not compiled for this skill; the Bevy example is documentation-checked only.

## Native and custom engines

Use `examples/core` as the reference and port the maths. Requirements on the host: a sphere or capsule sweep against collision geometry, a fixed-step interpolation of the target, a place to run after animation and before render, and a quaternion type with a short-arc slerp. For a right-handed Y-up engine the code works as written; for Z-up or left-handed, convert at the pose boundary, not inside the maths.

Consoles: camera maths needs no platform API. Frame pacing and refresh rates (30, 60, 120 Hz, variable refresh) are platform and certification matters; test the damping at each, and read the platform holder's documentation for display and comfort requirements. This skill names no console APIs.
