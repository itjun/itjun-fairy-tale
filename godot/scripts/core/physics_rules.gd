extends RefCounted
class_name PhysicsRules
## 与 Electron 版 src/game/physics.js 的 RULES 对齐，固定 120 Hz。

const SPEED := 6.0
const GRAVITY := 23.0
const JUMP := 12.6
const RADIUS := 0.28
const COYOTE := 0.14
const BUFFER := 0.16
const STEP := 1.0 / 120.0
const LITTLE_AIR_JUMP_SCALE := 1.16
const FALL_DAMAGE_START := 8.5
const FALL_DAMAGE_RATE := 4.0

static func landing_damage(height: float) -> int:
	# 必须用 maxf：maxi 会把小数截成整数，和 JS Math.ceil(max(0, h-8.5)*4) 对不上。
	return mini(100, int(ceil(maxf(0.0, height - FALL_DAMAGE_START) * FALL_DAMAGE_RATE)))


static func platform_y(platform: Dictionary, x: float) -> float:
	var half := float(platform.width) * 0.5
	var offset := clampf(x - float(platform.x), -half, half)
	return float(platform.y) + float(platform.get("slope", 0.0)) * offset


static func create_player_state(platform: Dictionary, offset: float = 0.0) -> Dictionary:
	var x := float(platform.x) + offset
	return {
		"x": x,
		"y": platform_y(platform, x),
		"vx": 0.0,
		"vy": 0.0,
		"is_grounded": true,
		"ground_id": platform.id,
		"coyote": COYOTE,
		"buffer": 0.0,
		"safe_id": platform.id,
		"safe_x": x,
		"facing": 1,
		"protection": 0.0,
		"is_air_jump_used": false,
		"drop_time": 0.0,
		"ignored_platform": "",
	}
