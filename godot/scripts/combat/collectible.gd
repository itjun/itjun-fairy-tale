extends Area3D
class_name CollectibleItem

var points: int = 10
var heal: int = 0
var is_taken: bool = false

var sprite: Sprite3D
var _pending_texture: String = ""


func setup(texture_path: String, x: float, y: float, pts: int, heal_amount: int) -> void:
	points = pts
	heal = heal_amount
	position = Vector3(x, y, 0.2)
	_pending_texture = texture_path
	collision_layer = 16
	collision_mask = 2
	monitoring = true
	if is_inside_tree():
		_apply_texture()


func _ready() -> void:
	sprite = $Sprite
	_apply_texture()
	body_entered.connect(_on_body_entered)


func _apply_texture() -> void:
	if sprite == null:
		sprite = get_node_or_null("Sprite")
	if sprite == null or _pending_texture == "":
		return
	if ResourceLoader.exists(_pending_texture):
		sprite.texture = load(_pending_texture)
		sprite.pixel_size = 0.9 / maxf(1.0, float(sprite.texture.get_height()))


func _physics_process(delta: float) -> void:
	if is_taken or GameState.is_paused:
		return
	position.y += sin(Time.get_ticks_msec() / 220.0 + position.x) * 0.004
	sprite.rotation.y += delta * 1.5


func _on_body_entered(body: Node) -> void:
	if is_taken:
		return
	if body is PlayerController:
		is_taken = true
		body.on_collect(points, heal)
		queue_free()
