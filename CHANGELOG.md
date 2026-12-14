# Changelog

## [1.0.0] - 2026-12-14

- Skill covering first-person, third-person, orbit, rail and cinematic cameras: update order and physics interpolation judder, frame-rate independent damping and exact springs, sphere-sweep obstruction with hold and asymmetric recovery, blend stacks that survive interruption, trauma shake with limits, vertical and horizontal field of view with aspect policy, group framing, lock-on, and motion comfort options.
- Engine guidance for Unity 6 with Cinemachine 3 (including the Cinemachine 2 upgrade map), Unreal spring arm and camera manager with the Gameplay Cameras status, Godot 4.8, Three.js r187, Bevy 0.20, and native engines.
- Tested engine-neutral TypeScript core (`examples/core`) with 38 behaviour tests, including frame-rate independence, spring accuracy against RK4, blend continuity, obstruction and framing invariants; a Three.js integration tested against real three.js in Node.
- Untested engine examples: Unity C#, Unreal C++, Bevy Rust; a Godot GDScript example checked for syntax only.
- Eight reference files, an eval set of triggers and tasks, and a compatibility matrix that states what is tested and what is only documented.
