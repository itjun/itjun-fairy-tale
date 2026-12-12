extends Node
## 仅在命令行带 --smoke 时跑冒烟。作为 Autoload 挂在 /root，换场景不会被卸。


func _ready() -> void:
	var args := OS.get_cmdline_args() + OS.get_cmdline_user_args()
	if not args.has("--smoke"):
		return
	await get_tree().process_frame
	await _run()


func _run() -> void:
	print("SMOKE start")
	get_tree().change_scene_to_file("res://scenes/ui/home.tscn")
	await get_tree().create_timer(0.7).timeout
	await _shot("01-home")

	GameState.start_new_run("sister", "meadow")
	get_tree().change_scene_to_file("res://scenes/world/level_runner.tscn")
	await get_tree().create_timer(1.4).timeout
	await _shot("02-level-meadow")

	GameState.switch_weapon()
	await get_tree().create_timer(0.35).timeout
	await _shot("03-weapon")

	get_tree().change_scene_to_file("res://scenes/ui/world_map.tscn")
	await get_tree().create_timer(0.7).timeout
	await _shot("04-world-map")

	print("SMOKE_OK")
	get_tree().quit(0)


func _shot(name: String) -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	var img: Image = get_viewport().get_texture().get_image()
	if img == null:
		print("SMOKE no image ", name)
		return
	var out_dir := ProjectSettings.globalize_path("res://export/screenshots")
	DirAccess.make_dir_recursive_absolute(out_dir)
	var dest := out_dir.path_join("%s.png" % name)
	print("SMOKE saved ", dest, " ", img.get_width(), "x", img.get_height(), " err=", img.save_png(dest))
