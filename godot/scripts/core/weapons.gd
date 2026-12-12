extends RefCounted
class_name Weapons
## 三把基础武器。J 攻击当前武器，Q 循环切换。不含忍者龙剑传音效。

const BASIC := ["lightblade", "moonblade", "boomerang"]

const DATA := {
	"lightblade": {
		"name": "近战光刀",
		"short": "光刀",
		"damage": 96,
		"interval": 0.4,
		"is_melee": true,
		"range": 2.4,
		"sfx": "slash",
		"color": Color(0.95, 0.98, 1.0),
	},
	"moonblade": {
		"name": "圆月弯刀",
		"short": "弯刀",
		"damage": 48,
		"interval": 0.4,
		"is_melee": false,
		"speed": 18.0,
		"homing": 10.0,
		"sfx": "crescent",
		"color": Color(0.55, 0.75, 1.0),
	},
	"boomerang": {
		"name": "回旋星镖",
		"short": "星镖",
		"damage": 34,
		"interval": 0.8,
		"is_melee": false,
		"speed": 22.0,
		"homing": 7.0,
		"sfx": "boomerang",
		"color": Color(1.0, 0.85, 0.35),
	},
}


static func next_id(current: String) -> String:
	var i := BASIC.find(current)
	if i < 0:
		return BASIC[0]
	return BASIC[(i + 1) % BASIC.size()]
