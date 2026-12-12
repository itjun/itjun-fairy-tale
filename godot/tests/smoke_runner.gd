extends Node
## 挂到 /root 下跑冒烟，换场景时自己不会被卸掉。


func _ready() -> void:
	call_deferred("_boot")


func _boot() -> void:
	# 从 current_scene 挪到 root，和 Autoload 同级，后续 change_scene 不影响自己。
	var tree := get_tree()
	var root := tree.root
	if get_parent() != root:
		reparent(root)
	await tree.process_frame
	await _run()


func _run() -> void:
	print("SMOKE start")
	await _go("res://scenes/ui/home.tscn")
	await get_tree().create_timer(0.6).timeout
	await _shot("01-home")

	GameState.start_new_run("sister", "meadow")
	await _go("res://scenes/world/level_runner.tscn")
	await get_tree().create_timer(1.2).timeout
	await _shot("02-level-meadow")

	GameState.switch_weapon()
	await get_tree().create_timer(0.3).timeout
	await _shot("03-weapon")

	await _go("res://scenes/ui/world_map.tscn")
	await get_tree().create_timer(0.6).timeout
	await _shot("04-world-map")

	print("SMOKE_OK")
	await get_tree().process_frame
	get_tree().quit(0)


func _go(path: String) -> void:
	var err := get_tree().change_scene_to_file(path)
	print("SMOKE scene ", path, " err=", err)
	await get_tree().process_frame
	await get_tree().process_frame


func _shot(name: String) -> void:
	await get_tree().process_frame
	var vp := get_viewport()
	if vp == null:
		print("SMOKE no viewport ", name)
		return
	var tex: ViewportTexture = vp.get_texture()
	if tex == null:
		print("SMOKE no texture ", name)
		return
	var img: Image = tex.get_image()
	if img == null:
		print("SMOKE no image ", name)
		return
	var out_dir := ProjectSettings.globalize_path("res://export/screenshots")
	DirAccess.make_dir_recursive_absolute(out_dir)
	var dest := out_dir.path_join("%s.png" % name)
	var err := img.save_png(dest)
	print("SMOKE saved ", dest, " size=", img.get_width(), "x", img.get_height(), " err=", err)
