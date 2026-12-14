# Compatibility

Status words: `Tested` means a check in `tests/tests.json` compiles or runs it. Everything else is documentation-checked or conceptual.

| Target | Version | Status | Evidence |
|---|---|---|---|
| Core maths and behaviours (TypeScript) | Node 24+, TypeScript 5.8+ (checked with 7.0.2) | Tested | `tests/core.test.ts`, type-check step in `tests/tests.json` |
| Three.js integration | three 0.187.0 | Tested | `tests/threejs.test.ts` runs real `Raycaster`, `Mesh`, `PerspectiveCamera` in Node, no WebGL |
| Three.js in a browser with WebGL or WebGPU | r187 | Documented, not tested | Camera API pages read; no render test |
| Godot GDScript follow camera | Godot 4.8 | Documented, not tested | Syntax-checked with `gdparse`; not run in the editor |
| Godot C# | Godot 4.8 | Conceptual | No C# example shipped; same structure as the GDScript |
| Unity 6 own-camera example | Unity 6000.3 | Documented, not tested | `SpringArmCamera.cs` not compiled (no editor); API names read in the 6000.3 scripting reference |
| Cinemachine 3 | 3.1.x (Unity 6.6 and later ships it as a core package) | Documented, not tested | Manual pages read; no project run |
| Cinemachine 2 | 2.x | Unsupported | Deprecated; upgrade path described in `engines.md` |
| Unreal spring arm and camera manager | UE 5.9 | Documented, not tested | Names checked against the 5.9 API reference; `FollowCameraManager.h` not compiled |
| Unreal Gameplay Cameras | UE 5.9 plugin | Conceptual | The 5.9 overview labels it Experimental; no example provided |
| Bevy follow camera | Bevy 0.20 | Documented, not tested | docs.rs symbols read; example not compiled |
| Native and custom engines | Any | Conceptual | Port `examples/core` |

## Platforms

| Platform | Notes |
|---|---|
| Windows, macOS, Linux | No platform dependence in the camera maths. Mouse delta sources differ (raw input versus pointer lock); do not scale by dt. |
| Web | Frame times are quantised to the display refresh and can be throttled in background tabs: clamp dt, and reset on `visibilitychange`. Pointer lock gives raw deltas; touch needs its own look scheme. |
| Mobile | Variable refresh (60, 90, 120 Hz) and thermal throttling make frame-rate independence essential. Gyro look needs its own scale and a calibration. Thumb zones: leave the lower corners free for the look stick. |
| Consoles | Needs platform-holder documentation for display modes, certification on comfort and photosensitivity, and any native camera or capture APIs. Not covered here; no console API is named by this skill. |
| VR and XR | Out of scope: head pose is the camera. Do not smooth, shake or move the VR camera from script; use comfort locomotion options. |

## Runtime requirements for the examples

- Core and Three.js: Node 24 or later (type stripping runs `.ts` directly), `npm ci --ignore-scripts` in the repository root for test dependencies.
- Godot example: Godot 4.x with Physics Interpolation enabled for smooth results.
- Unity example: Unity 6 (6000.x), built-in physics, a layer mask for blockers.
