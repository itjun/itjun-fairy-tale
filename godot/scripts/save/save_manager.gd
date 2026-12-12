extends Node
## 本地 JSON 存档。不依赖 Electron；路径在用户数据目录。

const SAVE_NAME := "garden_kingdom_run.json"
const SETTINGS_NAME := "garden_kingdom_settings.json"

var last_error: String = ""


func _ready() -> void:
	load_run()


func save_path() -> String:
	return OS.get_user_data_dir().path_join(SAVE_NAME)


func settings_path() -> String:
	return OS.get_user_data_dir().path_join(SETTINGS_NAME)


func save_run() -> bool:
	var payload := {
		"version": 1,
		"engine": "godot-4.8",
		"saved_at": Time.get_datetime_string_from_system(true),
		"run": GameState.to_dict(),
	}
	return _write_json(save_path(), payload)


func load_run() -> bool:
	var data := _read_json(save_path())
	if data.is_empty():
		return false
	var run: Dictionary = data.get("run", {})
	if run.is_empty():
		return false
	GameState.from_dict(run)
	return true


func has_run() -> bool:
	return FileAccess.file_exists(save_path())


func clear_run() -> void:
	if FileAccess.file_exists(save_path()):
		DirAccess.remove_absolute(save_path())


func _write_json(path: String, data: Dictionary) -> bool:
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		last_error = "无法写入存档：%s" % FileAccess.get_open_error()
		return false
	file.store_string(JSON.stringify(data, "\t"))
	return true


func _read_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		last_error = "无法读取存档"
		return {}
	var parsed: Variant = JSON.parse_string(file.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		last_error = "存档格式不对"
		return {}
	return parsed
