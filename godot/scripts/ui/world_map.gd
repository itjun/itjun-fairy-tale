extends Control

var _focus: int = 0
var _cards: Array[Button] = []


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_build()
	_focus = Worlds.index_of(GameState.world_id)
	_update_focus()


func _build() -> void:
	var bg := ColorRect.new()
	bg.color = Color(0.93, 0.86, 0.74)
	bg.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(bg)

	var atlas := TextureRect.new()
	atlas.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	atlas.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	atlas.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	if ResourceLoader.exists("res://assets/textures/adventure-china-atlas.webp"):
		atlas.texture = load("res://assets/textures/adventure-china-atlas.webp")
	atlas.modulate = Color(1, 1, 1, 0.72)
	add_child(atlas)

	var title := Label.new()
	title.text = "世界地图"
	ThemeUtil.style_label(title, 56, Color(0.3, 0.18, 0.14))
	title.position = Vector2(48, 28)
	add_child(title)

	var back := Button.new()
	back.text = "回花园"
	ThemeUtil.style_button(back, Color(0.9, 0.8, 0.7))
	back.position = Vector2(48, 980)
	back.pressed.connect(func(): get_tree().change_scene_to_file("res://scenes/ui/home.tscn"))
	add_child(back)

	var grid := GridContainer.new()
	grid.columns = 3
	grid.position = Vector2(48, 120)
	grid.add_theme_constant_override("h_separation", 18)
	grid.add_theme_constant_override("v_separation", 18)
	add_child(grid)

	for i in Worlds.LIST.size():
		var world: Dictionary = Worlds.LIST[i]
		var btn := Button.new()
		btn.text = "%s\n%s" % [world.name, world.subtitle]
		btn.custom_minimum_size = Vector2(360, 140)
		ThemeUtil.style_button(btn, world.side)
		btn.add_theme_font_size_override("font_size", 26)
		var captured := i
		btn.pressed.connect(func(): _choose(captured))
		btn.focus_entered.connect(func(): _focus = captured; _update_focus())
		grid.add_child(btn)
		_cards.append(btn)

	var tip := Label.new()
	tip.text = "方向键／摇杆选地标，A／回车出发去选角色。"
	ThemeUtil.style_label(tip, 24)
	tip.position = Vector2(48, 920)
	add_child(tip)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_tree().change_scene_to_file("res://scenes/ui/home.tscn")
		return
	if event.is_action_pressed("ui_left") or event.is_action_pressed("move_left"):
		_focus = (_focus + Worlds.LIST.size() - 1) % Worlds.LIST.size()
		_update_focus()
	elif event.is_action_pressed("ui_right") or event.is_action_pressed("move_right"):
		_focus = (_focus + 1) % Worlds.LIST.size()
		_update_focus()
	elif event.is_action_pressed("ui_up") or event.is_action_pressed("move_up"):
		_focus = (_focus + Worlds.LIST.size() - 3) % Worlds.LIST.size()
		_update_focus()
	elif event.is_action_pressed("ui_down") or event.is_action_pressed("move_down"):
		_focus = (_focus + 3) % Worlds.LIST.size()
		_update_focus()
	elif event.is_action_pressed("ui_accept") or event.is_action_pressed("jump"):
		_choose(_focus)


func _update_focus() -> void:
	for i in _cards.size():
		_cards[i].modulate = Color(1.15, 1.1, 0.9) if i == _focus else Color(1, 1, 1)
	if _focus >= 0 and _focus < _cards.size():
		_cards[_focus].grab_focus()


func _choose(index: int) -> void:
	Sfx.play("ui")
	GameState.world_id = Worlds.LIST[index].id
	get_tree().change_scene_to_file("res://scenes/ui/character_select.tscn")
