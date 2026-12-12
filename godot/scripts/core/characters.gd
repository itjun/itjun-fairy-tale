extends RefCounted
class_name Characters
## 四位家人：天赋与素材路径。保留女儿原画身份。

const INITIAL_LIVES := 5
const INITIAL_HP := 100

const DATA := {
	"dad": {
		"name": "爸爸",
		"talent": "彩虹护盾",
		"hint": "抵挡一次伤害，游玩 20 秒后恢复。",
		"height": 2.65,
		"color": Color(0.25, 0.45, 0.85),
		"stand": "res://assets/characters/dad-player.webp",
		"attack": "res://assets/characters/dad-attack.webp",
	},
	"mom": {
		"name": "妈妈",
		"talent": "花朵缠绕",
		"hint": "每攻击四次，花朵让小怪慢下来。",
		"height": 2.5,
		"color": Color(0.22, 0.55, 0.32),
		"stand": "res://assets/characters/mom-player.webp",
		"attack": "res://assets/characters/mom-attack.webp",
	},
	"sister": {
		"name": "姐姐",
		"talent": "星雨连击",
		"hint": "每第四轮武器攻击附上星光，伤害提高 25%。",
		"height": 2.2,
		"color": Color(0.94, 0.33, 0.6),
		"stand": "res://assets/characters/sister-player.webp",
		"attack": "res://assets/characters/sister-attack.webp",
	},
	"little": {
		"name": "妹妹",
		"talent": "更高的二段跳",
		"hint": "大家都能再跳一次，妹妹这一下跳得更高。",
		"height": 1.9,
		"color": Color(0.76, 0.09, 0.36),
		"stand": "res://assets/characters/little-player.webp",
		"attack": "res://assets/characters/little-attack.webp",
	},
}

static func ids() -> PackedStringArray:
	return PackedStringArray(["dad", "mom", "sister", "little"])


static func new_survival(character: String = "sister") -> Dictionary:
	return {
		"version": 5,
		"character": character if DATA.has(character) else "sister",
		"lives": INITIAL_LIVES,
		"hp": INITIAL_HP,
		"max_hp": INITIAL_HP,
		"phase": "alive",
		"shield_remaining": 0.0,
		"attacks": 0,
	}


static func take_damage(survival: Dictionary, amount: int, is_fall: bool = false) -> String:
	if survival.phase != "alive":
		return "blocked"
	if not is_fall and survival.character == "dad" and float(survival.shield_remaining) <= 0.0:
		survival.shield_remaining = 20.0
		return "shield"
	survival.hp = maxi(0, int(survival.hp) - maxi(1, amount))
	if int(survival.hp) <= 0:
		survival.lives = maxi(0, int(survival.lives) - 1)
		survival.phase = "fallen" if int(survival.lives) > 0 else "over"
		survival.hp = 0
		return "death"
	return "hurt"


static func revive(survival: Dictionary) -> bool:
	if survival.phase != "fallen" or int(survival.lives) <= 0:
		return false
	survival.phase = "alive"
	survival.hp = int(survival.max_hp)
	return true
