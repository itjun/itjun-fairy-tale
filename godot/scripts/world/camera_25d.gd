extends Camera3D
class_name Camera25D
## 正交侧视镜头，略带纵深偏角；跟随逻辑对齐 engine.js 的 damp 跟拍。

var target: Node3D
var look_ahead: float = 3.5
var camera_x: float = 0.0
var camera_y: float = 4.0
var half_width: float = 16.0
var min_x: float = 0.0
var max_x: float = 120.0


func _ready() -> void:
	projection = PROJECTION_ORTHOGONAL
	size = 18.0
	near = 0.05
	far = 200.0
	current = true


func configure(follow_target: Node3D, level_span: float) -> void:
	target = follow_target
	max_x = level_span
	if target:
		camera_x = target.global_position.x + 2.0
		camera_y = target.global_position.y + 2.4
		_apply_pose()


func _process(delta: float) -> void:
	if target == null or GameState.is_paused:
		return
	var facing := 1.0
	if target is PlayerController:
		facing = float(target.state.facing)
	var desired_x := target.global_position.x + look_ahead * facing * 0.45
	var desired_y := target.global_position.y + 2.4
	desired_x = clampf(desired_x, min_x + half_width * 0.35, max_x - 4.0)
	camera_x = lerpf(camera_x, desired_x, 1.0 - exp(-4.0 * delta))
	camera_y = lerpf(camera_y, desired_y, 1.0 - exp(-3.2 * delta))
	_apply_pose()

	# 正交半宽随窗口比例微调
	var aspect := get_viewport().get_visible_rect().size.aspect()
	size = 18.0
	half_width = size * aspect * 0.5


func _apply_pose() -> void:
	# 略抬高并后移，带一点俯视，做出 2.5D 纵深，同时横版玩法轴仍在 X/Y
	position = Vector3(camera_x + 0.6, camera_y + 3.3, 28.0)
	look_at(Vector3(camera_x, camera_y, 0.0), Vector3.UP)
