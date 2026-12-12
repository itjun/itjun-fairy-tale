extends Node
## 全局冒险状态：角色、世界、生命、武器、分数。

signal survival_changed
signal weapon_changed
signal score_changed
signal message(text: String)

var character_id: String = "sister"
var world_id: String = "rainbow"
var survival: Dictionary = Characters.new_survival("sister")
var weapon_id: String = "lightblade"
var weapon_ranks: Dictionary = {"lightblade": 1, "moonblade": 1, "boomerang": 1}
var score: int = 0
var fragments: int = 0
var is_paused: bool = false
var play_seconds: float = 0.0
var run_seed: int = 1


func start_new_run(chosen_character: String, chosen_world: String) -> void:
	character_id = chosen_character if Characters.DATA.has(chosen_character) else "sister"
	world_id = chosen_world if Worlds.by_id(chosen_world).id == chosen_world else "rainbow"
	survival = Characters.new_survival(character_id)
	weapon_id = "lightblade"
	weapon_ranks = {"lightblade": 1, "moonblade": 1, "boomerang": 1}
	score = 0
	fragments = 0
	play_seconds = 0.0
	run_seed = Worlds.by_id(world_id).seed + int(Time.get_unix_time_from_system()) % 997
	is_paused = false
	survival_changed.emit()
	weapon_changed.emit()
	score_changed.emit()
	SaveManager.save_run()


func switch_weapon() -> void:
	weapon_id = Weapons.next_id(weapon_id)
	weapon_changed.emit()
	Sfx.play("ui")


func add_score(amount: int) -> void:
	score += amount
	score_changed.emit()


func weapon_damage() -> int:
	var base: int = int(Weapons.DATA[weapon_id].damage)
	var rank: int = int(weapon_ranks.get(weapon_id, 1))
	return int(round(base * (1.0 + 0.12 * float(rank - 1))))


func shot_count() -> int:
	return int(weapon_ranks.get(weapon_id, 1))


func to_dict() -> Dictionary:
	return {
		"character_id": character_id,
		"world_id": world_id,
		"survival": survival.duplicate(true),
		"weapon_id": weapon_id,
		"weapon_ranks": weapon_ranks.duplicate(true),
		"score": score,
		"fragments": fragments,
		"play_seconds": play_seconds,
		"run_seed": run_seed,
	}


func from_dict(data: Dictionary) -> void:
	if data.is_empty():
		return
	character_id = str(data.get("character_id", "sister"))
	world_id = str(data.get("world_id", "rainbow"))
	survival = data.get("survival", Characters.new_survival(character_id))
	weapon_id = str(data.get("weapon_id", "lightblade"))
	weapon_ranks = data.get("weapon_ranks", {"lightblade": 1, "moonblade": 1, "boomerang": 1})
	score = int(data.get("score", 0))
	fragments = int(data.get("fragments", 0))
	play_seconds = float(data.get("play_seconds", 0.0))
	run_seed = int(data.get("run_seed", 1))
	survival_changed.emit()
	weapon_changed.emit()
	score_changed.emit()
