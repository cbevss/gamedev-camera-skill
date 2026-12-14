// Third-person follow camera for Bevy 0.20-era APIs. Status: untested (not compiled; full `bevy` is too heavy to build here).
// Integrate: add `FollowCameraPlugin`, give the player `FollowTarget` and the camera `FollowCamera`.
// The target is moved in FixedUpdate; the camera runs in PostUpdate before transform propagation and samples the
// interpolated pose from `PreviousTransform` and `Transform` using the fixed-timestep overstep fraction.
use bevy::prelude::*;
use bevy::transform::TransformSystems;

#[derive(Component)]
pub struct FollowTarget;

/// Pose of the target at the previous fixed step; the player system must copy `Transform` here before moving.
#[derive(Component, Default)]
pub struct PreviousTransform(pub Vec3);

#[derive(Component)]
pub struct FollowCamera {
    pub offset: Vec3,
    pub half_life: f32,
    pub pivot: Vec3,
}

pub struct FollowCameraPlugin;

impl Plugin for FollowCameraPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(PostUpdate, follow.before(TransformSystems::Propagate));
    }
}

/// Exact exponential approach: the same result at any frame rate.
fn damp(from: Vec3, to: Vec3, half_life: f32, dt: f32) -> Vec3 {
    if dt <= 0.0 || half_life <= 0.0 {
        return if half_life <= 0.0 { to } else { from };
    }
    from.lerp(to, 1.0 - (-std::f32::consts::LN_2 / half_life * dt).exp())
}

fn follow(
    time: Res<Time>,
    fixed: Res<Time<Fixed>>,
    target: Single<(&Transform, &PreviousTransform), (With<FollowTarget>, Without<FollowCamera>)>,
    mut camera: Single<(&mut Transform, &mut FollowCamera)>,
) {
    let (current, previous) = *target;
    let shown = previous.0.lerp(current.translation, fixed.overstep_fraction().clamp(0.0, 1.0));
    let (transform, follow) = &mut *camera;
    follow.pivot = damp(follow.pivot, shown, follow.half_life, time.delta_secs());
    transform.translation = follow.pivot + follow.offset;
    transform.look_at(follow.pivot, Vec3::Y);
}
