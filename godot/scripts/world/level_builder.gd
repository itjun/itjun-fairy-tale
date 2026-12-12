extends Node3D
class_name LevelBuilder
## 按世界主题生成 2.5D 分层横版关卡：前景岩台、中景树岛、远景山与天空。

signal level_ready(spawn: Vector3, goal: Vector3)

var world: Dictionary
var platforms: Array[Dictionary] = []
var enemies: Array[Node3D] = []
var collectibles: Array[Node3D] = []
var goal_pos: Vector3 = Vector3.ZERO

@onready var platforms_root: Node3D = $Platforms
@onready var decor_root: Node3D = $Decor
@onready var actors_root: Node3D = $Actors
@onready var parallax_root: Node3D = $Parallax
@onready var particles: GPUParticles3D = $AmbientParticles


func build(world_data: Dictionary, run_seed: int) -> void:
	world = world_data
	_clear_children(platforms_root)
	_clear_children(decor_root)
	_clear_children(actors_root)
	_clear_children(parallax_root)
	platforms.clear()
	enemies.clear()
	collectibles.clear()

	var rng := RandomNumberGenerator.new()
	rng.seed = run_seed

	_build_sky_and_parallax()
	_build_platforms(rng)
	_build_enemies(rng)
	_build_collectibles(rng)
	_setup_lighting()
	_setup_particles()

	var spawn := Vector3(float(platforms[0].x), float(platforms[0].y) + 0.05, 0.0)
	goal_pos = Vector3(float(platforms[platforms.size() - 1].x), float(platforms[platforms.size() - 1].y) + 1.2, 0.0)
	_spawn_goal_flag(goal_pos)
	level_ready.emit(spawn, goal_pos)


func _clear_children(node: Node) -> void:
	for child in node.get_children():
		child.queue_free()


func _build_sky_and_parallax() -> void:
	# 远景山（Z 更深）
	for i in 5:
		var mountain := MeshInstance3D.new()
		var mesh := CapsuleMesh.new()
		mesh.radius = 4.5 + i * 1.2
		mesh.height = 10.0 + i * 2.5
		mountain.mesh = mesh
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.62, 0.55, 0.72).lerp(Color(0.85, 0.78, 0.88), float(i) / 5.0)
		mat.roughness = 1.0
		mountain.material_override = mat
		mountain.position = Vector3(-8.0 + i * 18.0, 2.0 + i * 0.4, -28.0 - i * 3.0)
		mountain.scale = Vector3(2.8, 1.4, 1.0)
		parallax_root.add_child(mountain)

	# 中景树
	for i in 8:
		var tree := _make_crayon_tree(world.top)
		tree.position = Vector3(6.0 + i * 12.0 + (i % 3) * 2.0, 0.5, -12.0 - (i % 2) * 2.5)
		parallax_root.add_child(tree)

	# 背景板：女儿原画轮播裁切（立在 XY，朝向镜头）
	var backdrop := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(110, 48)
	backdrop.mesh = plane
	var bmat := StandardMaterial3D.new()
	if ResourceLoader.exists(str(world.backdrop)):
		bmat.albedo_texture = load(str(world.backdrop))
	bmat.albedo_color = Color(1, 1, 1, 1)
	bmat.roughness = 1.0
	bmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bmat.cull_mode = BaseMaterial3D.CULL_DISABLED
	backdrop.material_override = bmat
	backdrop.position = Vector3(48, 10, -42)
	parallax_root.add_child(backdrop)

	# 前景暗色雾底（躺在地上，增加纵深压暗）
	var mist := MeshInstance3D.new()
	var mist_mesh := BoxMesh.new()
	mist_mesh.size = Vector3(120, 0.4, 18)
	mist.mesh = mist_mesh
	var mmat := StandardMaterial3D.new()
	mmat.albedo_color = Color(0.25, 0.18, 0.35, 0.45)
	mmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mist.material_override = mmat
	mist.position = Vector3(40, -5.5, 3.5)
	parallax_root.add_child(mist)


func _make_crayon_tree(canopy: Color) -> Node3D:
	var root := Node3D.new()
	var trunk := MeshInstance3D.new()
	var tmesh := CylinderMesh.new()
	tmesh.top_radius = 0.25
	tmesh.bottom_radius = 0.4
	tmesh.height = 3.2
	trunk.mesh = tmesh
	var tmat := StandardMaterial3D.new()
	tmat.albedo_color = Color(0.35, 0.22, 0.14)
	trunk.material_override = tmat
	trunk.position.y = 1.6
	root.add_child(trunk)
	for j in 3:
		var leaf := MeshInstance3D.new()
		var lmesh := SphereMesh.new()
		lmesh.radius = 1.1 - j * 0.15
		lmesh.height = 1.8 - j * 0.2
		leaf.mesh = lmesh
		var lmat := StandardMaterial3D.new()
		lmat.albedo_color = canopy.darkened(0.05 * j)
		lmat.roughness = 0.85
		leaf.material_override = lmat
		leaf.position = Vector3((j - 1) * 0.7, 3.2 + j * 0.35, (j % 2) * 0.3)
		root.add_child(leaf)
	return root


func _build_platforms(rng: RandomNumberGenerator) -> void:
	# 开场地面
	_add_platform("start", 4.0, 0.0, 10.0, 0.0, true)
	# 分层跳台：主路 + 高路 + 低路，保留横版可达节奏
	var x := 12.0
	var y := 0.0
	var index := 1
	var room := 0
	while x < 95.0:
		room += 1
		# 主路
		var width := rng.randf_range(3.2, 5.6)
		var gap := rng.randf_range(1.4, 2.4)
		var rise := rng.randf_range(-1.2, 2.0)
		if room % 4 == 0:
			rise = 2.4 # 一层高度，对应 Electron LAYER=2.4
		y = clampf(y + rise, -2.0, 10.0)
		_add_platform("p%d" % index, x + width * 0.5, y, width, 0.0, true)
		index += 1

		# 高路支线
		if room % 3 == 0:
			var high_w := rng.randf_range(2.4, 3.6)
			_add_platform("h%d" % index, x + width * 0.5 + 1.0, y + 2.4, high_w, 0.0, true)
			index += 1
			# 装饰中景岛（不可踩，增加纵深）
			_add_decor_island(x + 4.0, y + 1.0, -3.5, rng)

		# 低路回廊（可回环感）
		if room % 5 == 0:
			_add_platform("l%d" % index, x + width * 0.5 + 2.0, y - 2.4, 4.5, 0.0, true)
			index += 1

		x += width + gap

	# 终点大平台
	_add_platform("goal", x + 4.0, maxf(y, 0.0), 10.0, 0.0, true)

	# 前景岩石侧沿（只显示，不碰撞）增加立体感
	for p in platforms:
		_spawn_platform_mesh(p)


func _add_platform(id: String, x: float, y: float, width: float, slope: float, enabled: bool) -> void:
	platforms.append({
		"id": id,
		"x": x,
		"y": y,
		"width": width,
		"slope": slope,
		"is_enabled": enabled,
	})


func _spawn_platform_mesh(platform: Dictionary) -> void:
	var body := StaticBody3D.new()
	body.name = str(platform.id)
	body.collision_layer = 1
	body.collision_mask = 0
	body.position = Vector3(float(platform.x), float(platform.y), 0.0)

	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(float(platform.width), 0.55, 2.2)
	shape.shape = box
	shape.position.y = -0.22
	body.add_child(shape)

	var mesh_i := MeshInstance3D.new()
	var box_mesh := BoxMesh.new()
	box_mesh.size = Vector3(float(platform.width), 0.9, 2.4)
	mesh_i.mesh = box_mesh
	mesh_i.position.y = -0.35
	var mat := StandardMaterial3D.new()
	mat.albedo_color = world.color
	mat.roughness = 0.92
	if ResourceLoader.exists("res://assets/textures/paper-texture.webp"):
		mat.albedo_texture = load("res://assets/textures/paper-texture.webp")
		mat.uv1_scale = Vector3(float(platform.width) * 0.35, 0.8, 1.0)
	mesh_i.material_override = mat
	body.add_child(mesh_i)

	# 草绿顶面
	var top := MeshInstance3D.new()
	var top_mesh := BoxMesh.new()
	top_mesh.size = Vector3(float(platform.width) * 0.98, 0.18, 2.35)
	top.mesh = top_mesh
	top.position.y = 0.12
	var tmat := StandardMaterial3D.new()
	tmat.albedo_color = world.top
	tmat.roughness = 0.88
	if ResourceLoader.exists("res://assets/textures/grass-texture.webp"):
		tmat.albedo_texture = load("res://assets/textures/grass-texture.webp")
	top.material_override = tmat
	body.add_child(top)

	# 岩层条纹（侧边彩笔感）
	var stripe := MeshInstance3D.new()
	var smesh := BoxMesh.new()
	smesh.size = Vector3(float(platform.width) * 0.99, 0.22, 2.42)
	stripe.mesh = smesh
	stripe.position.y = -0.55
	var smat := StandardMaterial3D.new()
	smat.albedo_color = world.side
	smat.roughness = 1.0
	stripe.material_override = smat
	body.add_child(stripe)

	platforms_root.add_child(body)


func _add_decor_island(x: float, y: float, z: float, rng: RandomNumberGenerator) -> void:
	var island := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = Vector3(rng.randf_range(2.5, 4.0), 1.2, 1.6)
	island.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(world.color).darkened(0.15)
	mat.roughness = 1.0
	island.material_override = mat
	island.position = Vector3(x, y, z)
	decor_root.add_child(island)
	var grass := MeshInstance3D.new()
	var gmesh := BoxMesh.new()
	gmesh.size = Vector3(mesh.size.x * 0.95, 0.2, mesh.size.z * 0.95)
	grass.mesh = gmesh
	var gmat := StandardMaterial3D.new()
	gmat.albedo_color = world.top.darkened(0.1)
	grass.material_override = gmat
	grass.position = Vector3(x, y + 0.65, z)
	decor_root.add_child(grass)


func _build_enemies(rng: RandomNumberGenerator) -> void:
	var enemy_sprites := [
		"res://assets/enemies/enemy-jelly.webp",
		"res://assets/enemies/enemy-leaf.webp",
		"res://assets/enemies/enemy-puff.webp",
		"res://assets/enemies/enemy-mushroom.webp",
		"res://assets/enemies/monster-round.webp",
		"res://assets/enemies/monster-heart.webp",
		"res://assets/enemies/monster-cloud.webp",
		"res://assets/enemies/monster-box.webp",
		"res://assets/enemies/monster-tri.webp",
	]
	# 跳过起点，在主路上放 10～14 只小怪
	var count := rng.randi_range(10, 14)
	var candidates: Array = platforms.slice(2, platforms.size() - 2)
	for i in count:
		if candidates.is_empty():
			break
		var idx := rng.randi_range(0, candidates.size() - 1)
		var platform: Dictionary = candidates[idx]
		candidates.remove_at(idx)
		var enemy := preload("res://scenes/combat/enemy.tscn").instantiate()
		var sprite_path: String = enemy_sprites[rng.randi_range(0, enemy_sprites.size() - 1)]
		enemy.setup(sprite_path, float(platform.x) + rng.randf_range(-1.0, 1.0), float(platform.y), rng.randf_range(1.5, 2.8))
		actors_root.add_child(enemy)
		enemies.append(enemy)


func _build_collectibles(rng: RandomNumberGenerator) -> void:
	var kinds := [
		{"path": "res://assets/collectibles/collectible-heart.webp", "points": 25, "heal": 0},
		{"path": "res://assets/collectibles/collectible-star.webp", "points": 15, "heal": 0},
		{"path": "res://assets/collectibles/collectible-rainbow.webp", "points": 50, "heal": 0},
		{"path": "res://assets/collectibles/collectible-heart.webp", "points": 0, "heal": 50},
	]
	for i in mini(12, platforms.size() - 2):
		var platform: Dictionary = platforms[i + 1]
		if rng.randf() > 0.55:
			continue
		var kind: Dictionary = kinds[rng.randi_range(0, kinds.size() - 1)]
		var item := preload("res://scenes/combat/collectible.tscn").instantiate()
		item.setup(kind.path, float(platform.x), float(platform.y) + 1.1, int(kind.points), int(kind.heal))
		actors_root.add_child(item)
		collectibles.append(item)


func _spawn_goal_flag(pos: Vector3) -> void:
	var flag := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = Vector3(0.18, 2.6, 0.18)
	flag.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.85, 0.2, 0.25)
	flag.material_override = mat
	flag.position = pos
	var banner := MeshInstance3D.new()
	var bmesh := BoxMesh.new()
	bmesh.size = Vector3(1.2, 0.7, 0.08)
	banner.mesh = bmesh
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color(1.0, 0.85, 0.2)
	banner.material_override = bmat
	banner.position = pos + Vector3(0.6, 0.9, 0)
	actors_root.add_child(flag)
	actors_root.add_child(banner)
	var area := Area3D.new()
	area.name = "GoalArea"
	area.collision_layer = 0
	area.collision_mask = 2
	var shape := CollisionShape3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = 1.2
	shape.shape = sphere
	area.position = pos
	area.add_child(shape)
	actors_root.add_child(area)


func _setup_lighting() -> void:
	var sun := DirectionalLight3D.new()
	sun.light_color = Color(1.0, 0.92, 0.78)
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-35, 40, 0)
	add_child(sun)

	var fill := DirectionalLight3D.new()
	fill.light_color = Color(0.65, 0.7, 1.0)
	fill.light_energy = 0.35
	fill.rotation_degrees = Vector3(-10, -50, 0)
	add_child(fill)

	var env_node := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.98, 0.78, 0.68)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.9, 0.82, 0.95)
	env.ambient_light_energy = 0.55
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.glow_enabled = true
	env.glow_intensity = 0.35
	env.glow_bloom = 0.25
	env.fog_enabled = true
	env.fog_light_color = Color(0.95, 0.82, 0.9)
	env.fog_density = 0.004
	env_node.environment = env
	add_child(env_node)


func _setup_particles() -> void:
	if particles == null:
		return
	var mat := ParticleProcessMaterial.new()
	mat.direction = Vector3(0.2, 0.8, 0.1)
	mat.spread = 25.0
	mat.initial_velocity_min = 0.2
	mat.initial_velocity_max = 0.8
	mat.gravity = Vector3(0, -0.05, 0)
	mat.scale_min = 0.05
	mat.scale_max = 0.12
	mat.color = Color(1.0, 0.95, 0.85, 0.65)
	particles.process_material = mat
	var draw := SphereMesh.new()
	draw.radius = 0.08
	draw.height = 0.16
	particles.draw_pass_1 = draw
	particles.emitting = true
	particles.amount = 40
	particles.lifetime = 6.0
	particles.visibility_aabb = AABB(Vector3(-10, -5, -20), Vector3(120, 30, 40))
