# Third-person follow camera for Godot 4.x (written against 4.8 docs). Status: syntax-checked with gdparse, not run in the editor.
# Integrate: attach to a top-level Camera3D, set `target` to the player's visual node (a node moved in _physics_process),
# and enable Physics Interpolation in project settings. The camera runs in _process and reads the interpolated target.
extends Camera3D

@export var target: Node3D
@export var pivot_offset := Vector3(0.0, 1.6, 0.0)
@export var distance := 4.0
@export var min_distance := 0.4
@export var probe_radius := 0.3
@export var follow_half_life := 0.12
@export var recover_half_life := 0.2
@export var hold_seconds := 0.25
@export_flags_3d_physics var collision_mask := 1
@export var min_pitch := deg_to_rad(-80.0)
@export var max_pitch := deg_to_rad(80.0)
@export var mouse_sensitivity := 0.0025
@export var shake_scale := 1.0 ## player setting, 0 disables

var _yaw := 0.0
var _pitch := -0.2
var _pivot := Vector3.ZERO
var _arm := 4.0
var _hold := 0.0
var _trauma := 0.0
var _time := 0.0
var _noise := FastNoiseLite.new()
var _shape := SphereShape3D.new()

func _ready() -> void:
	top_level = true
	_noise.seed = 7
	_noise.frequency = 1.0
	_shape.radius = probe_radius
	if target:
		_pivot = _target_pivot()
	_arm = distance

func add_trauma(amount: float) -> void:
	_trauma = clampf(_trauma + maxf(0.0, amount), 0.0, 1.0)

func snap_to_target() -> void: # call after a teleport or a cut
	_pivot = _target_pivot()
	_arm = distance
	_hold = 0.0

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_yaw -= event.relative.x * mouse_sensitivity # a displacement: never multiplied by delta
		_pitch = clampf(_pitch - event.relative.y * mouse_sensitivity, min_pitch, max_pitch)

func _target_pivot() -> Vector3:
	# The interpolated transform is what the player sees on screen this frame.
	return target.get_global_transform_interpolated().origin + pivot_offset

func _process(delta: float) -> void:
	if target == null or delta <= 0.0:
		return
	# Exact exponential follow: independent of frame rate.
	var follow_k := 1.0 - exp(-log(2.0) / follow_half_life * delta)
	_pivot = _pivot.lerp(_target_pivot(), follow_k)

	var basis_look := Basis.from_euler(Vector3(_pitch, _yaw, 0.0), EULER_ORDER_YXZ)
	var back := basis_look.z # Godot cameras look along -Z, so +Z is behind
	var free := _sweep(_pivot, back, distance)

	if free < _arm:
		_arm = free
		_hold = hold_seconds
	else:
		_hold = maxf(0.0, _hold - delta)
		if _hold <= 0.0:
			_arm = lerpf(_arm, free, 1.0 - exp(-log(2.0) / recover_half_life * delta))

	var xf := Transform3D(basis_look, _pivot + back * _arm)
	_time += delta
	_trauma = maxf(0.0, _trauma - delta / 1.0)
	var amount := _trauma * _trauma * clampf(shake_scale, 0.0, 1.0)
	if amount > 0.0:
		var t := _time * 12.0 # the shake only rotates the rendered view; the follow pose above is never fed the shaken result
		var shake := Basis.from_euler(Vector3(
			_noise.get_noise_1d(t) * 0.03 * amount,
			_noise.get_noise_1d(t + 100.0) * 0.03 * amount,
			_noise.get_noise_1d(t + 200.0) * 0.05 * amount), EULER_ORDER_YXZ)
		xf.basis = xf.basis * shake
	global_transform = xf

func _sweep(from: Vector3, direction: Vector3, length: float) -> float:
	var space := get_world_3d().direct_space_state
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = _shape
	query.transform = Transform3D(Basis.IDENTITY, from)
	query.motion = direction * length
	query.collision_mask = collision_mask
	if target is CollisionObject3D:
		query.exclude = [target.get_rid()]
	# A zero safe fraction (including a start overlap) clamps to min_distance below; verify this in your Godot version.
	var result := space.cast_motion(query)
	if result.size() < 2:
		return length
	return maxf(min_distance, length * result[0])
