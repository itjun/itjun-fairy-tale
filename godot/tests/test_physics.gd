extends Node
## 无界面核对物理常量与角色生命规则。请用 scenes/tests/physics.tscn 启动。


func _ready() -> void:
	var failed := 0
	failed += _expect(is_equal_approx(PhysicsRules.SPEED, 6.0), "SPEED=6")
	failed += _expect(is_equal_approx(PhysicsRules.GRAVITY, 23.0), "GRAVITY=23")
	failed += _expect(is_equal_approx(PhysicsRules.JUMP, 12.6), "JUMP=12.6")
	failed += _expect(is_equal_approx(PhysicsRules.COYOTE, 0.14), "COYOTE")
	failed += _expect(is_equal_approx(PhysicsRules.BUFFER, 0.16), "BUFFER")
	failed += _expect(PhysicsRules.landing_damage(0.0) == 0, "落地无伤")
	failed += _expect(PhysicsRules.landing_damage(8.5) == 0, "临界无伤")
	failed += _expect(PhysicsRules.landing_damage(10.0) == 6, "坠落扣血")
	failed += _expect(Characters.INITIAL_LIVES == 5, "默认5命")
	failed += _expect(Characters.INITIAL_HP == 100, "默认100血")
	failed += _expect(Weapons.BASIC.size() == 3, "三把基础武器")
	failed += _expect(Worlds.LIST.size() == 9, "九个世界")
	failed += _expect(Weapons.next_id("lightblade") == "moonblade", "Q循环")
	failed += _expect(Weapons.next_id("boomerang") == "lightblade", "Q循环回绕")

	var s := Characters.new_survival("dad")
	var r := Characters.take_damage(s, 10, false)
	failed += _expect(r == "shield", "爸爸护盾")
	r = Characters.take_damage(s, 100, false)
	failed += _expect(r == "death", "扣完血掉命")
	failed += _expect(int(s.lives) == 4, "剩4命")
	failed += _expect(Characters.revive(s), "复活")
	failed += _expect(s.phase == "alive", "复活后存活")

	var platform := {"id": "a", "x": 0.0, "y": 1.0, "width": 4.0, "slope": 0.0}
	var p := PhysicsRules.create_player_state(platform, 0.5)
	failed += _expect(is_equal_approx(float(p.x), 0.5), "出生x")
	failed += _expect(is_equal_approx(float(p.y), 1.0), "出生y")

	# Autoload 也可访问
	failed += _expect(GameState != null, "GameState autoload")
	failed += _expect(SaveManager != null, "SaveManager autoload")

	if failed == 0:
		print("TEST_OK physics+characters+weapons+worlds")
		get_tree().quit(0)
	else:
		print("TEST_FAIL count=", failed)
		get_tree().quit(1)


func _expect(cond: bool, label: String) -> int:
	if cond:
		print("  pass ", label)
		return 0
	print("  FAIL ", label)
	return 1
