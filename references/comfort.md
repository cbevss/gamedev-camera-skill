# Motion comfort, shake and accessibility

Contents: causes of discomfort, options to expose, shake design and limits, field of view, head bob and sprint effects, checklist.

## Why cameras make people ill

Visually induced motion sickness comes from a mismatch between the motion the eyes report and what the vestibular system and the player's own control predict. Cameras make that mismatch worse by:

- Moving or rotating without the player's input (auto-recentre, cinematic turns, lock-on snaps, scripted shake).
- Adding latency or acceleration between input and rotation (heavy smoothing on a first-person view, mouse acceleration).
- Oscillating at body-scale frequencies (head bob, rolling shake, strong sprint FOV changes).
- Narrow fields of view and a low frame rate or uneven frame pacing, which exaggerate apparent motion.

The cybersickness literature is mixed on single parameters. One experiment that varied the rendered against the presented field of view hypothesised that a mismatch would raise sickness and found the opposite ([de Vries et al., VIMS 2007](https://www.ieda.ust.hk/dfaculty/so/pdf/Pages89-95-VIMS2007.pdf), abstract and conclusions read). Treat any claim of a universally safe FOV or bob amount as unverified, and expose the controls instead. Susceptibility differs widely between players, and the same player varies by day.

It is not a VR-only matter. Flat-screen first-person games regularly produce nausea reports, and screen shake and bob are the most common triggers. Offer options on every platform.

## Options to expose

| Option | Default | Notes |
|---|---|---|
| Field of view (horizontal, quoted at 16:9) | 90 on PC, 75 to 90 on console depending on viewing distance | Range 60 to 120. Convert with Hor+ and clamp the resulting horizontal angle on ultrawide (`resolveVerticalFov`). Say which axis the number means. |
| Camera shake intensity | 100 % | 0 to 100 %, and exactly zero must mean no shake at all, not a very small one. |
| Head bob and weapon sway | On, moderate | Separate toggle for view bob versus viewmodel sway. |
| Motion blur | Off or low | Per-object and camera blur separately if the engine allows. |
| Sprint or speed FOV change | Moderate | A toggle; keep the maximum change small. |
| Camera roll and lean | On | Toggle; roll is a stronger trigger than pitch or yaw. |
| Camera smoothing and auto-recentre | Moderate | Allow off. Auto-recentre should require a delay and never fight active input. |
| Look sensitivity, separate axes, invert Y | Per input device | Stick acceleration curve and dead zone are options too. |
| Look-assist and aim-assist strength | Per game | Not comfort, but players expect it in the same menu. |
| Fixed reference point | Off | A small centre dot or crosshair that does not move; reduces nausea for some players. |
| Screen flash and shake from damage | Reduced option | Photosensitivity: nothing should flash more than three times a second at large screen area; link to your photosensitivity policy. |
| Third person: camera distance, shoulder side swap | Per game | Shoulder swap also helps left-handed players and corner peeks. |

Persist these per profile, apply them live while a menu is open (preview), and test every combination of the extremes: 0 % shake, bob off, FOV at the limits, 21:9 and 4:3.

## Shake design

A trauma model (credited to Squirrel Eiserloh's GDC 2016 talk, [slides read, linked from the author's tutorial page](https://www.essentialmath.com/tutorial.htm)) keeps shake composable:

- Keep one scalar `trauma` in [0, 1]. Events add to it (about 0.2 for a light hit, 0.5 for a heavy one) and it falls linearly with time. Clamp at 1, so many simultaneous explosions saturate instead of exceeding a safe limit.
- Shake strength is `trauma^2` or `trauma^3`, so small hits stay subtle and large ones feel disproportionately strong.
- The offset comes from smooth noise sampled by time, never from a new random number each frame. Per-frame randomness changes character with frame rate and looks like jitter; smooth noise is repeatable and band-limited.
- Prefer rotation (yaw, pitch, and a little roll) to translation. Translation in first person can move the near plane through a wall and shifts the eye relative to the weapon. If you use translation, keep it to centimetres and run it through the obstruction sweep.
- Hard limits, as illustrative defaults: maximum yaw and pitch about 2 degrees each, roll about 3 degrees, noise frequency 8 to 15 Hz. Players sensitive to motion should be able to reduce them to zero.
- Distance falloff: explosions add `amount * falloff^2`, with a full-strength inner radius and zero beyond an outer radius (`addTraumaAt`).
- Apply shake to the final render pose only. Do not feed it back into follow, obstruction or aim.
- Time source: use game time that respects slow motion (shake slows with it) but never negative or zero-clamped dt. During hit-stop freeze the noise time and let trauma keep falling or freeze it, by design.

Cinemachine 3 offers the same idea as Impulse (a source emits, a listener on the camera reacts). It has gain and a reaction setting; the decay and distance behaviour are authored with curves rather than a single trauma value.

## Field of view

- Vertical field of view is what most engines store (`PerspectiveCamera.fov` is vertical, in degrees; Unity `Camera.fieldOfView` is vertical; Godot `Camera3D.fov` with `keep_aspect` selecting which axis it means; Unreal's `UCameraComponent::FieldOfView` is [horizontal](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCameraComponent)). Check the axis before trusting any number.
- Conversion: `h = 2 atan(tan(v/2) * aspect)`. 90 degrees horizontal at 16:9 is 58.7 degrees vertical; at 21:9 (64:27) the same vertical gives 106.3 degrees horizontal.
- Hor+ (keep vertical, widen horizontal) is the right default. Vert- crops the top and bottom on wide screens. Clamp very wide results to avoid edge stretch on ultrawide and triple-monitor setups, and offer an override.
- Zoom (aim down sights) is a magnification ratio of tangents, not of angles; blend it with `lerpFov` so equal times give equal ratios. Do not change near and far with it.
- Render the viewmodel (weapon) with a separate, fixed field of view so raising the world FOV does not distort the weapon.

## Head bob, sprint and landing effects

- Bob is a function of distance travelled, not time, so it stops when the player stops and scales with speed. Use low amplitude (millimetres to a couple of centimetres vertical), keep it off pitch and roll, and provide the toggle.
- Sprint FOV change: smooth with a spring, cap at a few degrees, and make it optional.
- Landing dip: an underdamped spring on the eye height, with amplitude proportional to fall speed, clamped.
- Never combine bob, strong sprint FOV, roll and constant shake without an off switch for each.

## Checklist

1. FOV slider with stated axis, range and 21:9 behaviour.
2. Shake at 0 gives the identity transform (verified by a test).
3. Bob, sway, roll, blur and sprint FOV each have a toggle.
4. Auto camera movement can be turned off, and never moves while the player is actively looking.
5. Frame pacing: target steady frame time; a locked 30 is more comfortable than an unstable 45.
6. Fixed reference (crosshair or dot) available.
7. Playtest with sensitive players and record time-to-discomfort at defaults.
