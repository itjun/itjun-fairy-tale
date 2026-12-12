extends Area3D
class_name GardenEnemy

signal defeated(points: int)

var is_defeated: bool = false
var hp: int = 1
var points: int = 20
var patrol_half: float = 2.0
var origin_x: float = 0.0
var dir: float = 1.0
var speed: float = 1.8
var slow_until: float = 0.0

var sprite: Sprite3D
var _pending_texture: String = ""


func setup(texture_path: String, x: float, y: float, patrol: float = 2.0) -> void:
	origin_x = x
	patrol_half = patrol
	position = Vector3(x, y + 0.9, 0.05)
	_pending_texture = texture_path
	add_to_group("enemies")
	collision_layer = 4
	collision_mask = 2
	monitoring = true
	monitorable = true
	if is_inside_tree():
		_apply_texture()


func _ready() -> void:
	sprite = $Sprite
	_apply_texture()
	body_entered.connect(_on_body_entered)
	area_entered.connect(_on_area_entered)


func _apply_texture() -> void:
	if sprite == null:
		sprite = get_node_or_null("Sprite")
	if sprite == null or _pending_texture == "":
		return
	if ResourceLoader.exists(_pending_texture):
		sprite.texture = load(_pending_texture)
		sprite.pixel_size = 1.6 / maxf(1.0, float(sprite.texture.get_height()))


func _physics_process(delta: float) -> void:
	if is_defeated or GameState.is_paused:
		return
	var scale_speed := 0.45 if Time.get_ticks_msec() / 1000.0 < slow_until else 1.0
	position.x += dir * speed * scale_speed * delta
	if absf(position.x - origin_x) > patrol_half:
		dir *= -1.0
		sprite.flip_h = dir < 0.0
	position.y += sin(Time.get_ticks_msec() / 280.0 + origin_x) * 0.002


func take_hit(damage: int) -> void:
	if is_defeated:
		return
	hp -= damage
	Sfx.play("hit")
	# 普通小怪一击倒下
	is_defeated = true
	defeated.emit(points)
	GameState.add_score(points)
	# 彩笔碎屑粒子感：快速缩小后消失
	var tw := create_tween()
	tw.tween_property(sprite, "scale", Vector3(1.4, 0.2, 1.0), 0.12)
	tw.tween_callback(queue_free)


func apply_slow(seconds: float = 2.0) -> void:
	slow_until = Time.get_ticks_msec() / 1000.0 + seconds


func _on_body_entered(body: Node) -> void:
	if body is PlayerController and not is_defeated:
		body.on_enemy_touch(self)


func _on_area_entered(area: Node) -> void:
	pass
