extends CharacterBody3D
class_name PlayerController
## 自定义横版物理，对齐 Electron physics.js；用 CharacterBody3D 仅做碰撞形状承载。

signal died(is_fall: bool)
signal hurt(amount: int)
signal scored(points: int)
signal healed(amount: int)
signal reached_goal

var character_id: String = "sister"
var state: Dictionary = {}
var platforms: Array[Dictionary] = []
var weapon_cooldown: float = 0.0
var is_attacking: bool = false
var attack_timer: float = 0.0
var fall_height: float = 0.0
var is_locked: bool = true
var is_ready_player: bool = false
var min_y: float = -7.0

@onready var sprite: Sprite3D = $Sprite
@onready var attack_sprite: Sprite3D = $AttackSprite
@onready var hitbox: Area3D = $MeleeHitbox
@onready var hurtbox: Area3D = $Hurtbox

var _stand_tex: Texture2D
var _attack_tex: Texture2D
var _projectiles_root: Node3D
var _accumulator: float = 0.0


func setup(character: String, spawn: Vector3, platform_list: Array[Dictionary], projectiles_root: Node3D) -> void:
	character_id = character
	platforms = platform_list
	_projectiles_root = projectiles_root
	var data: Dictionary = Characters.DATA[character_id]
	_stand_tex = load(data.stand)
	_attack_tex = load(data.attack)
	sprite.texture = _stand_tex
	attack_sprite.texture = _attack_tex
	attack_sprite.visible = false
	var height: float = float(data.height)
	sprite.pixel_size = height / maxf(1.0, float(_stand_tex.get_height()))
	attack_sprite.pixel_size = sprite.pixel_size
	sprite.position.y = height * 0.5
	attack_sprite.position.y = height * 0.5
	state = PhysicsRules.create_player_state(platforms[0], 0.0)
	global_position = Vector3(spawn.x, spawn.y, 0.0)
	state["x"] = spawn.x
	state["y"] = spawn.y
	is_ready_player = true
	is_locked = false
	_update_facing_visual()


func _physics_process(delta: float) -> void:
	if not is_ready_player or is_locked or GameState.is_paused:
		return
	if GameState.survival.phase != "alive":
		return

	_accumulator += delta
	while _accumulator >= PhysicsRules.STEP:
		_accumulator -= PhysicsRules.STEP
		_step(PhysicsRules.STEP)

	global_position = Vector3(float(state["x"]), float(state["y"]), 0.0)
	weapon_cooldown = maxf(0.0, weapon_cooldown - delta)
	if is_attacking:
		attack_timer -= delta
		if attack_timer <= 0.0:
			is_attacking = false
			attack_sprite.visible = false
			sprite.visible = true

	GameState.play_seconds += delta
	if float(GameState.survival.shield_remaining) > 0.0:
		GameState.survival.shield_remaining = maxf(0.0, float(GameState.survival.shield_remaining) - delta)

	_handle_actions()


func _step(dt: float) -> void:
	var direction := 0.0
	if Input.is_action_pressed("move_left"):
		direction -= 1.0
	if Input.is_action_pressed("move_right"):
		direction += 1.0
	var jump_pressed := Input.is_action_just_pressed("jump")

	state["protection"] = maxf(0.0, float(state["protection"]) - dt)
	state["drop_time"] = maxf(0.0, float(state["drop_time"]) - dt)

	if jump_pressed:
		state["buffer"] = PhysicsRules.BUFFER
	else:
		state["buffer"] = maxf(0.0, float(state["buffer"]) - dt)
	state["coyote"] = PhysicsRules.COYOTE if state["is_grounded"] else maxf(0.0, float(state["coyote"]) - dt)

	var target_vx := direction * PhysicsRules.SPEED
	state["vx"] = target_vx
	if absf(direction) > 0.0:
		state["facing"] = 1 if direction > 0.0 else -1
		_update_facing_visual()

	var is_jumped := false
	if float(state["buffer"]) > 0.0 and float(state["coyote"]) > 0.0:
		state["vy"] = PhysicsRules.JUMP
		state["buffer"] = 0.0
		state["coyote"] = 0.0
		state["is_grounded"] = false
		is_jumped = true
		Sfx.play("jump")
	elif jump_pressed and not state["is_grounded"] and not state["is_air_jump_used"] and float(state["drop_time"]) <= 0.0:
		var scale := PhysicsRules.LITTLE_AIR_JUMP_SCALE if character_id == "little" else 1.0
		state["vy"] = PhysicsRules.JUMP * scale
		state["buffer"] = 0.0
		state["coyote"] = 0.0
		state["is_air_jump_used"] = true
		is_jumped = true
		Sfx.play("jump", 1.12)

	state["vy"] = float(state["vy"]) - PhysicsRules.GRAVITY * dt
	if not state["is_grounded"] and float(state["vy"]) < 0.0:
		fall_height += absf(float(state["vy"]) * dt)

	var previous_x: float = float(state["x"])
	var previous_y: float = float(state["y"])
	state["x"] = float(state["x"]) + float(state["vx"]) * dt
	state["y"] = float(state["y"]) + float(state["vy"]) * dt

	var landing: Dictionary = {}
	state["is_grounded"] = false
	if float(state["vy"]) <= 0.0:
		for platform in platforms:
			if platform.get("is_enabled", true) == false:
				continue
			var py := PhysicsRules.platform_y(platform, float(state["x"]))
			var half := float(platform.width) * 0.5
			if previous_y >= PhysicsRules.platform_y(platform, previous_x) - 0.01 \
					and float(state["y"]) <= py \
					and absf(float(state["x"]) - float(platform.x)) < half + PhysicsRules.RADIUS:
				if landing.is_empty() or PhysicsRules.platform_y(platform, float(state["x"])) > PhysicsRules.platform_y(landing, float(state["x"])):
					landing = platform

	if not landing.is_empty():
		if not state["is_grounded"] and fall_height > 0.2:
			Sfx.play("land", 1.0, -4.0)
		var dmg := PhysicsRules.landing_damage(fall_height)
		if dmg > 0:
			_apply_damage(dmg, false)
		fall_height = 0.0
		state["y"] = PhysicsRules.platform_y(landing, float(state["x"]))
		state["vy"] = 0.0
		state["is_grounded"] = true
		state["is_air_jump_used"] = false
		state["ground_id"] = landing.id
		if absf(float(state["x"]) - float(landing.x)) < float(landing.width) * 0.5 - 0.35:
			state["safe_id"] = landing.id
			state["safe_x"] = float(state["x"])

	if float(state["y"]) < min_y:
		_fall_out()


func _handle_actions() -> void:
	if Input.is_action_just_pressed("switch_weapon"):
		GameState.switch_weapon()
	if Input.is_action_pressed("attack") and weapon_cooldown <= 0.0:
		_fire_weapon()


func _fire_weapon() -> void:
	var weapon: Dictionary = Weapons.DATA[GameState.weapon_id]
	weapon_cooldown = float(weapon.interval)
	Sfx.play(str(weapon.sfx))
	is_attacking = true
	attack_timer = 0.18
	sprite.visible = false
	attack_sprite.visible = true

	if weapon.get("is_melee", false):
		_do_melee(weapon)
	else:
		var shots := GameState.shot_count()
		for i in shots:
			_spawn_projectile(weapon, i, shots)


func _do_melee(weapon: Dictionary) -> void:
	var facing := int(state["facing"])
	var origin := Vector3(float(state["x"]) + facing * 1.2, float(state["y"]) + 1.0, 0.0)
	var damage := GameState.weapon_damage()
	for enemy in get_tree().get_nodes_in_group("enemies"):
		if not is_instance_valid(enemy) or enemy.is_defeated:
			continue
		var dx: float = enemy.global_position.x - origin.x
		var dy: float = enemy.global_position.y - origin.y
		if absf(dy) < 1.4 and dx * facing >= 0.0 and absf(dx) < float(weapon.range):
			enemy.take_hit(damage)
	# 近战刀光
	var flash := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = Vector3(2.2, 1.4, 0.15)
	flash.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(1, 1, 1, 0.75)
	mat.emission_enabled = true
	mat.emission = Color(0.9, 0.95, 1.0)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	flash.material_override = mat
	flash.position = origin + Vector3(facing * 0.4, 0, 0.2)
	_projectiles_root.add_child(flash)
	get_tree().create_timer(0.12).timeout.connect(flash.queue_free)


func _spawn_projectile(weapon: Dictionary, index: int, total: int) -> void:
	var proj := preload("res://scenes/combat/projectile.tscn").instantiate()
	var facing := float(state["facing"])
	var spread := (float(index) - float(total - 1) * 0.5) * 0.35
	var origin := Vector3(float(state["x"]) + facing * 0.8, float(state["y"]) + 1.1 + spread, 0.1)
	proj.setup(GameState.weapon_id, origin, Vector3(facing, spread * 0.15, 0).normalized(), GameState.weapon_damage(), weapon)
	_projectiles_root.add_child(proj)


func _apply_damage(amount: int, is_fall: bool) -> void:
	if float(state["protection"]) > 0.0 and not is_fall:
		return
	var result := Characters.take_damage(GameState.survival, amount, is_fall)
	GameState.survival_changed.emit()
	if result == "shield":
		Sfx.play("ui", 0.8)
		GameState.message.emit("彩虹护盾挡住了！")
		return
	if result == "hurt":
		Sfx.play("hurt")
		state["protection"] = 1.0
		hurt.emit(amount)
		return
	if result == "death":
		Sfx.play("hurt", 0.85)
		died.emit(is_fall)


func _fall_out() -> void:
	_apply_damage(25, true)
	# 回到最后站稳处
	var safe := _find_platform(str(state["safe_id"]))
	if safe.is_empty():
		safe = platforms[0]
	state["x"] = float(state["safe_x"])
	state["y"] = PhysicsRules.platform_y(safe, float(state["x"]))
	state["vx"] = 0.0
	state["vy"] = 0.0
	state["is_grounded"] = true
	state["protection"] = 2.0
	fall_height = 0.0
	global_position = Vector3(float(state["x"]), float(state["y"]), 0.0)


func revive_here() -> void:
	if not Characters.revive(GameState.survival):
		return
	state["protection"] = 2.0
	state["vx"] = 0.0
	state["vy"] = 0.0
	GameState.survival_changed.emit()
	SaveManager.save_run()


func _find_platform(id: String) -> Dictionary:
	for platform in platforms:
		if str(platform.id) == id:
			return platform
	return {}


func _update_facing_visual() -> void:
	var facing := int(state["facing"])
	sprite.flip_h = facing < 0
	attack_sprite.flip_h = facing < 0


func on_enemy_touch(enemy: Node) -> void:
	if float(state["protection"]) > 0.0:
		return
	_apply_damage(10, false)
	state["vx"] = -float(state["facing"]) * 4.0
	state["protection"] = 1.2


func on_collect(points: int, heal: int) -> void:
	if points > 0:
		GameState.add_score(points)
		scored.emit(points)
	if heal > 0:
		GameState.survival.hp = mini(int(GameState.survival.max_hp), int(GameState.survival.hp) + heal)
		GameState.survival_changed.emit()
		healed.emit(heal)
	Sfx.play("collect")


func on_goal() -> void:
	reached_goal.emit()
