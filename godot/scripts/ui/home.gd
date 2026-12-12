extends Control

var _paper: TextureRect
var _title: Label
var _subtitle: Label
var _primary: Button
var _secondary: Button
var _hint: Label


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_build()
	_refresh()


func _build() -> void:
	var bg := ColorRect.new()
	bg.color = Color(0.98, 0.9, 0.8)
	bg.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(bg)

	_paper = TextureRect.new()
	_paper.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_paper.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_paper.stretch_mode = TextureRect.STRETCH_SCALE
	if ResourceLoader.exists("res://assets/textures/paper-texture.webp"):
		_paper.texture = load("res://assets/textures/paper-texture.webp")
	_paper.modulate = Color(1, 1, 1, 0.55)
	add_child(_paper)

	var atlas := TextureRect.new()
	atlas.set_anchors_preset(PRESET_TOP_RIGHT)
	atlas.offset_left = -820
	atlas.offset_top = 40
	atlas.offset_right = -40
	atlas.offset_bottom = 560
	atlas.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	atlas.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	if ResourceLoader.exists("res://assets/textures/adventure-china-atlas.webp"):
		atlas.texture = load("res://assets/textures/adventure-china-atlas.webp")
	atlas.modulate = Color(1, 1, 1, 0.9)
	add_child(atlas)

	_title = Label.new()
	_title.text = "花园王国"
	ThemeUtil.style_label(_title, 84, Color(0.45, 0.22, 0.28))
	_title.position = Vector2(72, 80)
	add_child(_title)

	_subtitle = Label.new()
	_subtitle.text = "Godot 4.8 · 2.5D 彩笔跳台"
	ThemeUtil.style_label(_subtitle, 28, Color(0.35, 0.28, 0.22))
	_subtitle.position = Vector2(78, 180)
	add_child(_subtitle)

	_primary = Button.new()
	_primary.position = Vector2(78, 320)
	ThemeUtil.style_button(_primary, Color(0.98, 0.72, 0.42))
	_primary.pressed.connect(_on_primary)
	add_child(_primary)

	_secondary = Button.new()
	_secondary.position = Vector2(78, 410)
	ThemeUtil.style_button(_secondary, Color(0.78, 0.88, 0.72))
	_secondary.text = "世界地图"
	_secondary.pressed.connect(func(): get_tree().change_scene_to_file("res://scenes/ui/world_map.tscn"))
	add_child(_secondary)

	var quit_btn := Button.new()
	quit_btn.position = Vector2(78, 500)
	ThemeUtil.style_button(quit_btn, Color(0.9, 0.82, 0.78))
	quit_btn.text = "退出"
	quit_btn.pressed.connect(func(): get_tree().quit())
	add_child(quit_btn)

	_hint = Label.new()
	_hint.position = Vector2(78, 620)
	_hint.size = Vector2(700, 120)
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ThemeUtil.style_label(_hint, 22, Color(0.35, 0.3, 0.25))
	_hint.text = "键盘 WASD 移动，空格跳，J 攻击，Q 换武器，Esc 暂停。\n手柄也可玩。旧 Electron 版仍留在仓库对照，发行目标是本 Godot 工程。"
	add_child(_hint)


func _refresh() -> void:
	if SaveManager.has_run() and GameState.survival.phase == "alive":
		_primary.text = "继续冒险"
	else:
		_primary.text = "世界地图"
		# 没有可继续的局时，主按钮也进世界地图
	Sfx.play("ui", 1.0, -8.0)


func _on_primary() -> void:
	Sfx.play("ui")
	if SaveManager.has_run() and GameState.survival.phase == "alive":
		get_tree().change_scene_to_file("res://scenes/world/level_runner.tscn")
	else:
		get_tree().change_scene_to_file("res://scenes/ui/world_map.tscn")
