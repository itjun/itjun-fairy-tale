extends Area3D
class_name Projectile

var velocity: Vector3 = Vector3.ZERO
var damage: int = 10
var weapon_id: String = "moonblade"
var homing: float = 0.0
var life: float = 2.2
var hit_ids: Dictionary = {}

var mesh: MeshInstance3D
var _weapon_color: Color = Color.WHITE
var _pending_scale: Vector3 = Vector3.ONE


func setup(id: String, origin: Vector3, direction: Vector3, dmg: int, weapon: Dictionary) -> void:
	weapon_id = id
	damage = dmg
	homing = float(weapon.get("homing", 0.0))
	var speed := float(weapon.get("speed", 18.0))
	velocity = direction.normalized() * speed
	global_position = origin
	collision_layer = 8
	collision_mask = 4
	monitoring = true
	monitorable = true
	_weapon_color = weapon.color
	_pending_scale = Vector3(0.55, 0.55, 0.15) if id == "boomerang" else Vector3(0.7, 0.35, 0.12)
	if is_inside_tree():
		_apply_mesh()


func _ready() -> void:
	mesh = $Mesh
	_apply_mesh()
	area_entered.connect(_on_area_entered)


func _apply_mesh() -> void:
	if mesh == null:
		mesh = get_node_or_null("Mesh")
	if mesh == null:
		return
	var mat := StandardMaterial3D.new()
	mat.albedo_color = _weapon_color
	mat.emission_enabled = true
	mat.emission = _weapon_color
	mat.emission_energy_multiplier = 1.4
	mesh.material_override = mat
	mesh.scale = _pending_scale


func _physics_process(delta: float) -> void:
	if GameState.is_paused:
		return
	life -= delta
	if life <= 0.0:
		queue_free()
		return

	if homing > 0.0:
		var target := _nearest_enemy()
		if target:
			var desired := (target.global_position - global_position).normalized()
			velocity = velocity.lerp(desired * velocity.length(), clampf(homing * delta, 0.0, 1.0))

	global_position += velocity * delta
	rotation.z += delta * (14.0 if weapon_id == "boomerang" else 6.0)

	# 出屏消散（相对玩家大致范围）
	if absf(global_position.x) > 200.0 or global_position.y < -20.0 or global_position.y > 40.0:
		queue_free()


func _nearest_enemy() -> Node3D:
	var best: Node3D = null
	var best_d := 12.0
	for enemy in get_tree().get_nodes_in_group("enemies"):
		if not is_instance_valid(enemy) or enemy.is_defeated:
			continue
		var d: float = global_position.distance_to(enemy.global_position)
		if d < best_d:
			best_d = d
			best = enemy
	return best


func _on_area_entered(area: Area3D) -> void:
	if area is GardenEnemy and not area.is_defeated:
		var key := str(area.get_instance_id())
		if hit_ids.has(key):
			return
		hit_ids[key] = true
		area.take_hit(damage)
		# 命中后弹道消失（对齐 2026-11-16 规则）
		queue_free()
