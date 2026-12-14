# Troubleshooting

Contents: symptom table, debugging procedure, debug visualisation.

| Symptom | Confirm | Cause | Fix |
|---|---|---|---|
| Player model judders against the background at high refresh rates, fine at 60 | Log target position per frame; deltas go zero, zero, large | Camera samples a physics-rate body at render rate | Enable physics interpolation, read the interpolated transform, run the camera after the target (see `implementation.md`) |
| Judder only while moving, only with smoothing on | Disable the follow spring; judder vanishes | Smoothing on a stair-stepped target, or `lerp(k * dt)` with variable dt | Fix sampling first; use exact damping |
| Camera feels sluggish at 30 fps, twitchy at 144 | Change frame cap and compare time to reach 90 % | Frame-rate dependent lerp | `1 - exp(-k dt)` or an exact spring |
| Look speed changes with frame rate | Print yaw per second of constant mouse motion | Mouse delta multiplied by dt | Remove dt for pointer deltas; keep it for stick input |
| View pops inside a wall, then snaps out, in corners | Pause and step frames at the pop | Probe radius too small, so the near plane reaches geometry; or recovery runs before the hold | Probe radius from near-plane corner distance; pull in instantly; hold then recover |
| Camera pumps in and out passing a railing | Plot arm length over time; it flickers | Thin object in the sweep, no hold | Tag thin props, ignore in sweep and fade; add the hold |
| Camera clips when the player stands against a wall | Draw the sweep start; it is inside the collider | Start shape overlaps a collider, so the sweep skips it | Overlap test at the pivot; minimum distance; move the pivot out; exclude the player's own colliders |
| Camera streaks across the map after respawn | Check the frame after teleport | Spring state kept from the old position | `snap`, reset hold, reset physics interpolation on the target |
| View jumps to the old camera when a blend is interrupted | Interrupt at 50 % and compare poses across the call | Blend restarts from the old camera's target pose | Start from the displayed pose or use a stack |
| Camera spins the long way round during a blend or lock-on | Print yaw across the +-pi wrap | Euler lerp, or quaternion sign not fixed | Slerp with sign fix; `dampAngle` |
| Lock-on flips when the target is overhead | Target above the camera: yaw jumps | Yaw from `atan2` of a near-zero horizontal vector | Keep current yaw when horizontal length is tiny (`yawPitchOf`); clamp pitch |
| Shake changes feel between 30 and 144 fps | Compare traces | Per-frame random offsets | Smooth noise by time; decay by wall time |
| Shake makes aim miss | Compare hit position with and without shake | Aim ray taken from the shaken pose | Aim from the unshaken pose; shake the render only |
| Group camera zooms in and out when a member crosses the edge | Plot distance | Member added or removed without hysteresis | Weighted members, hysteresis, spring on the output |
| Field of view looks wrong on ultrawide or portrait | Print vertical and horizontal angles | Vert- scaling or the setting stored as the wrong axis | Store vertical; compute from the player's horizontal at a reference aspect; clamp |
| Zoom feels uneven | Plot FOV over time | Angle interpolated linearly | Interpolate tangents (`lerpFov`) |
| Weapon looks stretched when FOV rises | Visual | Viewmodel rendered with the world FOV | Separate viewmodel camera or FOV |
| Horizon tilts or camera rolls after pitch limits | Print the basis up vector | Pitch reached the pole | Clamp pitch short of vertical; build from yaw then pitch, not accumulated rotations |
| Camera drifts off over minutes | Print quaternion norm | Accumulated rotation without renormalising | Rebuild from yaw and pitch each frame, or normalise |
| Seams or flicker in far geometry at large coordinates | Move origin; flicker changes | Float precision at large world positions | Camera-relative rendering or origin shifting; carry spring state with `warp` |
| Camera inside the character head at minimum distance | Visual | Min distance too small and no fade | Fade character; raise min; switch presentation |
| Cinemachine blend judders | Brain Update Method, target interpolation | Brain updates in FixedUpdate while the target is interpolated, or blend update method mismatch | Smart or Late Update, interpolation on; the manual says the fixed blend method is only for fixed-update brains |
| Spring arm lags badly at low fps | Capture at 20 fps | Lag without substepping | Enable lag substepping and set a max time step (Unreal) |

## Debugging procedure

1. Reproduce at two frame rates: cap to 30 and 144 (or 10 and 240 when you can). Anything that differs is frame-rate dependence.
2. Disable layers from the end of the pipeline backwards: shake, then blend, then obstruction, then follow smoothing. The symptom disappears at the guilty stage.
3. Record target pose, desired pose, final pose and `dt` per frame to a buffer and dump it. Look at deltas, not positions.
4. Check order of update: print the frame index where the target and camera are updated.
5. Check scale and units: a pivot in centimetres treated as metres makes every half-life and radius wrong.
6. Check the teleport and cut paths on their own; most pops live there.

## Debug visualisation

Draw: the pivot, the sweep line and sphere at the probe radius, the hit point, the desired and final camera positions, the group bounds, the near-plane corner sphere, the blend weights as a bar per layer. Make a toggle in the debug menu; it pays for itself on the first bug report.
