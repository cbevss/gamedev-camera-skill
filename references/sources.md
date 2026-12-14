# Sources

| Source | Version or date | Used for | Verified |
|---|---|---|---|
| [Cinemachine: Upgrade from 2.x](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineUpgradeFrom2.html) | 3.1.8 | Upgrade tool, base-class advice, 6.6 core package note | 2026-12-14 |
| [Cinemachine Brain](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineBrain.html) | 3.1.8 | Update Method and Blend Update Method values | 2026-12-14 |
| [Cinemachine Deoccluder](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineDeoccluder.html) | 3.1.8 | Obstruction settings and strategies | 2026-12-14 |
| [Cinemachine Orbital Follow](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineOrbitalFollow.html) | 3.1.8 | Sphere and Three Ring orbit styles | 2026-12-14 |
| [Cinemachine Third Person Follow](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineThirdPersonFollow.html) | 3.1.8 | Shoulder rig component | 2026-12-14 |
| [Cinemachine Group Framing](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineGroupFraming.html) and [Target Group](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineTargetGroup.html) | 3.1.8 | Group framing and weighted members | 2026-12-14 |
| [Cinemachine Input Axis Controller](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineInputAxisController.html) | 3.1.8 | Input moved out of cameras | 2026-12-14 |
| [Cinemachine Impulse](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineImpulse.html) | 3.1.8 | Source and listener shake model | 2026-12-14 |
| [Rigidbody.interpolation](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Rigidbody-interpolation.html) | Unity 6000.3 | Interpolation for camera targets | 2026-12-14 |
| [Physics.SphereCast](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Physics.SphereCast.html) | Unity 6000.3 | Start-overlap and zero-radius caveats | 2026-12-14 |
| [Gameplay Camera System quick start](https://dev.epicgames.com/documentation/unreal-engine/gameplay-camera-system-quick-start) | Epic docs, version not shown | Concepts, Experimental label | 2026-12-14 |
| [SpringArm3D](https://docs.godotengine.org/en/stable/classes/class_springarm3d.html) | Godot stable | Shape cast arm, properties | 2026-12-14 |
| [Camera3D](https://docs.godotengine.org/en/stable/classes/class_camera3d.html) | Godot stable | `keep_aspect`, projection helpers | 2026-12-14 |
| [Physics interpolation introduction](https://docs.godotengine.org/en/stable/tutorials/physics/interpolation/physics_interpolation_introduction.html) and [using physics interpolation](https://docs.godotengine.org/en/stable/tutorials/physics/interpolation/using_physics_interpolation.html) | Godot stable | Camera special case, `reset_physics_interpolation` | 2026-12-14 |
| [Node3D](https://docs.godotengine.org/en/stable/classes/class_node3d.html) and [PhysicsDirectSpaceState3D](https://docs.godotengine.org/en/stable/classes/class_physicsdirectspacestate3d.html) | Godot stable | `get_global_transform_interpolated`, `cast_motion` | 2026-12-14 |
| [PerspectiveCamera](https://threejs.org/docs/pages/PerspectiveCamera.html) | three r187 | Vertical `fov` in degrees, projection update | 2026-12-14 |
| [Bevy PerspectiveProjection](https://docs.rs/bevy/latest/bevy/camera/struct.PerspectiveProjection.html), [RunFixedMainLoopSystems](https://docs.rs/bevy/latest/bevy/app/enum.RunFixedMainLoopSystems.html), [TransformSystems](https://docs.rs/bevy/latest/bevy/transform/enum.TransformSystems.html), [Time](https://docs.rs/bevy/latest/bevy/time/struct.Time.html) | Bevy latest as served | Projection fields, fixed loop sets, overstep fraction | 2026-12-14 |
| [Eiserloh, Juicing Your Cameras With Math (GDC 2016)](https://www.essentialmath.com/tutorial.htm) | 2016 | Trauma model, noise versus random, rotation versus translation | 2026-12-14 |
| [de Vries et al., Internal and external field of view (VIMS 2007)](https://www.ieda.ust.hk/dfaculty/so/pdf/Pages89-95-VIMS2007.pdf) | 2007 | Evidence on field of view and cybersickness is mixed | 2026-12-14 |
| [USpringArmComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpringArmComponent) | Unreal Engine 5.9 | Spring arm property names | 2026-12-14 |
| [APlayerCameraManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerCameraManager) | Unreal Engine 5.9 | Update and view target functions | 2026-12-14 |
| [FViewTargetTransitionParams](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FViewTargetTransitionParams) | Unreal Engine 5.9 | Blend parameters and `bLockOutgoing` | 2026-12-14 |
| [UCameraComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCameraComponent) | Unreal Engine 5.9 | Horizontal field of view | 2026-12-14 |
| [Gameplay Camera System overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-camera-system-overview) | Unreal Engine 5.9 | Experimental status in 5.9 | 2026-12-14 |

Not verified: how `APlayerCameraManager::SetViewTarget` behaves when called during a blend, and what Godot `cast_motion` returns when the shape starts inside geometry.
