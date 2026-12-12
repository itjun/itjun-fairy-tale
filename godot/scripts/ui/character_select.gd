extends Control

var _focus: int = 2 # 默认姐姐
var _ids: PackedStringArray = Characters.ids()
var _cards: Array[Button] = []
var _preview: TextureRect
var _detail: Label


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_build()
	var current := _ids.find(GameState.character_id)
	if current >= 0:
		_focus = current
	_update()


func _build() -> void:
	var bg := ColorRect.new()
	bg.color = Color(0.96, 0.9, 0.82)
	bg.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(bg)

	var title := Label.new()
	title.text = "选一位家人出发"
	ThemeUtil.style_label(title, 52)
	title.position = Vector2(56, 36)
	add_child(title)

	var world := Worlds.by_id(GameState.world_id)
	var world_line := Label.new()
	world_line.text = "这一关：%s · %s" % [world.name, world.subtitle]
	ThemeUtil.style_label(world_line, 26, Color(0.4, 0.3, 0.22))
	world_line.position = Vector2(56, 110)
	add_child(world_line)

	var row := HBoxContainer.new()
	row.position = Vector2(56, 180)
	row.add_theme_constant_override("separation", 18)
	add_child(row)

	for i in _ids.size():
		var id := _ids[i]
		var data: Dictionary = Characters.DATA[id]
		var btn := Button.new()
		btn.text = "%s\n%s" % [data.name, data.talent]
		btn.custom_minimum_size = Vector2(260, 150)
		ThemeUtil.style_button(btn, data.color.lightened(0.45))
		var captured := i
		btn.pressed.connect(func(): _focus = captured; _update(); _confirm())
		row.add_child(btn)
		_cards.append(btn)

	_preview = TextureRect.new()
	_preview.position = Vector2(56, 380)
	_preview.size = Vector2(360, 420)
	_preview.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_preview.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	add_child(_preview)

	_detail = Label.new()
	_detail.position = Vector2(460, 400)
	_detail.size = Vector2(900, 280)
	_detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ThemeUtil.style_label(_detail, 28)
	add_child(_detail)

	var go := Button.new()
	go.text = "出发！"
	ThemeUtil.style_button(go, Color(0.98, 0.7, 0.4))
	go.position = Vector2(460, 720)
	go.pressed.connect(_confirm)
	add_child(go)

	var back := Button.new()
	back.text = "回世界地图"
	ThemeUtil.style_button(back, Color(0.85, 0.8, 0.72))
	back.position = Vector2(740, 720)
	back.pressed.connect(func(): get_tree().change_scene_to_file("res://scenes/ui/world_map.tscn"))
	add_child(back)

	var preview_box := Label.new()
	preview_box.position = Vector2(460, 820)
	preview_box.size = Vector2(1000, 120)
	preview_box.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ThemeUtil.style_label(preview_box, 22, Color(0.35, 0.28, 0.22))
	preview_box.text = "出发预览：血瓶 %d 条 · 血量 %d · 难度 标准 · 初始武器 光刀 · 三把基础武器可随时用 Q 切换。" % [Characters.INITIAL_LIVES, Characters.INITIAL_HP]
	add_child(preview_box)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_tree().change_scene_to_file("res://scenes/ui/world_map.tscn")
	elif event.is_action_pressed("ui_left") or event.is_action_pressed("move_left"):
		_focus = (_focus + _ids.size() - 1) % _ids.size()
		_update()
	elif event.is_action_pressed("ui_right") or event.is_action_pressed("move_right"):
		_focus = (_focus + 1) % _ids.size()
		_update()
	elif event.is_action_pressed("ui_accept") or event.is_action_pressed("jump"):
		_confirm()


func _update() -> void:
	for i in _cards.size():
		_cards[i].modulate = Color(1.2, 1.15, 0.95) if i == _focus else Color(1, 1, 1)
	var id := _ids[_focus]
	var data: Dictionary = Characters.DATA[id]
	if ResourceLoader.exists(data.stand):
		_preview.texture = load(data.stand)
	_detail.text = "%s\n天赋：%s\n%s" % [data.name, data.talent, data.hint]
	_cards[_focus].grab_focus()


func _confirm() -> void:
	Sfx.play("door")
	GameState.start_new_run(_ids[_focus], GameState.world_id)
	get_tree().change_scene_to_file("res://scenes/world/level_runner.tscn")
