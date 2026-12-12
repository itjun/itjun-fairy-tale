extends Node3D
## 一局跳台：搭关卡、放角色、HUD、暂停与死亡、通关。

var level: LevelBuilder
var player: PlayerController
var camera: Camera25D
var projectiles: Node3D

var hud: CanvasLayer
var pause_panel: PanelContainer
var death_panel: PanelContainer
var clear_panel: PanelContainer
var hp_bar: ProgressBar
var lives_label: Label
var score_label: Label
var weapon_label: Label
var world_label: Label
var message_label: Label
var continue_btn: Button
var death_title: Label

var _goal_connected: bool = false


func _ready() -> void:
	_build_world_nodes()
	_build_hud()
	GameState.survival_changed.connect(_refresh_hud)
	GameState.weapon_changed.connect(_refresh_hud)
	GameState.score_changed.connect(_refresh_hud)
	GameState.message.connect(_show_message)
	player.died.connect(_on_died)
	player.reached_goal.connect(_on_goal)
	player.scored.connect(func(p): _show_message("+%d" % p))
	_start_level()


func _build_world_nodes() -> void:
	level = preload("res://scenes/world/level.tscn").instantiate()
	add_child(level)
	player = preload("res://scenes/player/player.tscn").instantiate()
	add_child(player)
	camera = Camera25D.new()
	camera.name = "Camera25D"
	add_child(camera)
	projectiles = Node3D.new()
	projectiles.name = "Projectiles"
	add_child(projectiles)


func _build_hud() -> void:
	hud = CanvasLayer.new()
	add_child(hud)

	var top := HBoxContainer.new()
	top.position = Vector2(24, 18)
	top.add_theme_constant_override("separation", 18)
	hud.add_child(top)

	world_label = Label.new()
	ThemeUtil.style_label(world_label, 26)
	top.add_child(world_label)

	hp_bar = ProgressBar.new()
	hp_bar.custom_minimum_size = Vector2(220, 28)
	hp_bar.show_percentage = false
	top.add_child(hp_bar)

	lives_label = Label.new()
	ThemeUtil.style_label(lives_label, 26)
	top.add_child(lives_label)

	score_label = Label.new()
	ThemeUtil.style_label(score_label, 26)
	top.add_child(score_label)

	weapon_label = Label.new()
	ThemeUtil.style_label(weapon_label, 26)
	top.add_child(weapon_label)

	message_label = Label.new()
	message_label.position = Vector2(24, 70)
	message_label.size = Vector2(900, 48)
	ThemeUtil.style_label(message_label, 32, Color(0.55, 0.2, 0.2))
	message_label.modulate.a = 0.0
	hud.add_child(message_label)

	pause_panel = _make_panel("暂停", [
		["继续玩", _on_resume_pressed],
		["回世界地图", _on_world_map_pressed],
		["回花园", _on_home_pressed],
		["重新开始", _on_retry_pressed],
	])
	pause_panel.visible = false
	hud.add_child(pause_panel)

	death_panel = PanelContainer.new()
	death_panel.visible = false
	_center_panel(death_panel)
	var death_box := VBoxContainer.new()
	death_box.add_theme_constant_override("separation", 16)
	death_panel.add_child(death_box)
	death_title = Label.new()
	ThemeUtil.style_label(death_title, 40)
	death_box.add_child(death_title)
	continue_btn = Button.new()
	ThemeUtil.style_button(continue_btn)
	continue_btn.pressed.connect(_on_continue_pressed)
	death_box.add_child(continue_btn)
	var retry := Button.new()
	retry.text = "重来整次冒险"
	ThemeUtil.style_button(retry, Color(0.9, 0.75, 0.7))
	retry.pressed.connect(_on_retry_pressed)
	death_box.add_child(retry)
	var home := Button.new()
	home.text = "回花园"
	ThemeUtil.style_button(home, Color(0.85, 0.8, 0.72))
	home.pressed.connect(_on_home_pressed)
	death_box.add_child(home)
	hud.add_child(death_panel)

	clear_panel = _make_panel("过关啦！", [
		["去下一关", _on_next_world_pressed],
		["回花园", _on_home_pressed],
	])
	clear_panel.visible = false
	hud.add_child(clear_panel)


func _make_panel(title_text: String, actions: Array) -> PanelContainer:
	var panel := PanelContainer.new()
	_center_panel(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 14)
	panel.add_child(box)
	var title := Label.new()
	title.text = title_text
	ThemeUtil.style_label(title, 40)
	box.add_child(title)
	for action in actions:
		var btn := Button.new()
		btn.text = action[0]
		ThemeUtil.style_button(btn)
		btn.pressed.connect(action[1])
		box.add_child(btn)
	return panel


func _center_panel(panel: PanelContainer) -> void:
	panel.anchor_left = 0.5
	panel.anchor_top = 0.5
	panel.anchor_right = 0.5
	panel.anchor_bottom = 0.5
	panel.offset_left = -220
	panel.offset_top = -180
	panel.offset_right = 220
	panel.offset_bottom = 180
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 0.95, 0.88, 0.95)
	sb.corner_radius_top_left = 22
	sb.corner_radius_top_right = 22
	sb.corner_radius_bottom_left = 22
	sb.corner_radius_bottom_right = 22
	sb.content_margin_left = 28
	sb.content_margin_right = 28
	sb.content_margin_top = 24
	sb.content_margin_bottom = 24
	sb.border_width_left = 3
	sb.border_width_top = 3
	sb.border_width_right = 3
	sb.border_width_bottom = 3
	sb.border_color = Color(0.25, 0.18, 0.12)
	panel.add_theme_stylebox_override("panel", sb)


func _start_level() -> void:
	var world := Worlds.by_id(GameState.world_id)
	world_label.text = "%s · %s" % [world.name, world.subtitle]
	level.build(world, GameState.run_seed)
	await get_tree().process_frame
	var spawn := Vector3(float(level.platforms[0].x), float(level.platforms[0].y), 0)
	player.setup(GameState.character_id, spawn, level.platforms, projectiles)
	camera.configure(player, 110.0)
	_connect_goal()
	_refresh_hud()
	GameState.is_paused = false
	SaveManager.save_run()


func _connect_goal() -> void:
	var goal := level.actors_root.get_node_or_null("GoalArea")
	if goal and goal is Area3D and not _goal_connected:
		goal.body_entered.connect(_on_goal_area)
		_goal_connected = true


func _on_goal_area(body: Node) -> void:
	if body is PlayerController:
		_on_goal()


func _process(_delta: float) -> void:
	if Input.is_action_just_pressed("pause") and GameState.survival.phase == "alive" and not clear_panel.visible:
		_toggle_pause()


func _toggle_pause() -> void:
	GameState.is_paused = not GameState.is_paused
	pause_panel.visible = GameState.is_paused
	if GameState.is_paused:
		SaveManager.save_run()
		Sfx.play("ui")


func _refresh_hud() -> void:
	hp_bar.max_value = float(GameState.survival.max_hp)
	hp_bar.value = float(GameState.survival.hp)
	lives_label.text = "命 × %d" % int(GameState.survival.lives)
	score_label.text = "分数 %d" % GameState.score
	var w: Dictionary = Weapons.DATA[GameState.weapon_id]
	weapon_label.text = "武器 %s · Q换" % w.short


func _show_message(text: String) -> void:
	message_label.text = text
	var tw := create_tween()
	message_label.modulate.a = 1.0
	tw.tween_interval(1.4)
	tw.tween_property(message_label, "modulate:a", 0.0, 0.4)


func _on_died(is_fall: bool) -> void:
	GameState.is_paused = true
	death_panel.visible = true
	if GameState.survival.phase == "over":
		death_title.text = "冒险结束了"
		continue_btn.disabled = true
		continue_btn.text = "没有命了"
	else:
		death_title.text = "掉下去了" if is_fall else "要休息一下吗？"
		continue_btn.disabled = false
		continue_btn.text = "从这里继续"
	SaveManager.save_run()


func _on_goal() -> void:
	if clear_panel.visible:
		return
	GameState.is_paused = true
	GameState.add_score(100)
	GameState.fragments += 12
	clear_panel.visible = true
	Sfx.play("door")
	SaveManager.save_run()


func _on_continue_pressed() -> void:
	if GameState.survival.phase == "over":
		return
	death_panel.visible = false
	player.revive_here()
	GameState.is_paused = false


func _on_retry_pressed() -> void:
	GameState.start_new_run(GameState.character_id, GameState.world_id)
	get_tree().reload_current_scene()


func _on_resume_pressed() -> void:
	GameState.is_paused = false
	pause_panel.visible = false


func _on_world_map_pressed() -> void:
	SaveManager.save_run()
	get_tree().change_scene_to_file("res://scenes/ui/world_map.tscn")


func _on_home_pressed() -> void:
	SaveManager.save_run()
	get_tree().change_scene_to_file("res://scenes/ui/home.tscn")


func _on_next_world_pressed() -> void:
	var idx := Worlds.index_of(GameState.world_id)
	var next: Dictionary = Worlds.LIST[(idx + 1) % Worlds.LIST.size()]
	GameState.world_id = next.id
	GameState.run_seed = int(next.seed) + int(Time.get_unix_time_from_system()) % 997
	GameState.is_paused = false
	get_tree().reload_current_scene()
