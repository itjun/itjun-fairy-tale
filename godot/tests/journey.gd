extends SceneTree

# 只向角色发方向、普攻、大招和互动，按真实的碰撞、波次、掉落条件走完全程。
const Town := preload("res://game/town.gd")
const Journey := preload("res://game/journey.gd")
const Adventure := preload("res://game/adventure.gd")
const C := preload("res://game/catalog.gd")
const Combat := preload("res://game/combat.gd")
const DT := 1.0/30.0
var game: Adventure
var town: Town
var checks := 0
var failures := 0
var dodge := Vector2.ZERO
var dodge_time := 0.0
var reached_wave := false

func check(ok: bool, label: String) -> bool:
	checks+=1
	if not ok:
		failures+=1
		printerr(label," at ",game.fight.hero.pos," hp ",game.fight.hero.hp," task ",game.objective()," time ",game.run.elapsed)
	return ok

func step(dir: Vector2) -> void:
	var f := game.fight
	if f.cooldown==0 and f.skill_time==0:
		for z in f.enemies:
			if z.is_awake and z.pos.distance_to(f.hero.pos)<game.run.hero().radius-15:
				f.cast()
				break
	game.update(DT,dir,true,false)
	f.sounds.clear()
	if game.wave==1:
		reached_wave=true

func walk(end: Vector2, name: String) -> bool:
	var f := game.fight
	var path := f.map.path(f.hero.pos,end)
	var last := f.hero.pos
	var wait := 0
	for n in 6200:
		if f.hero.hp<=0 or path.is_empty():
			break
		var motion := f.map.steer(f.hero.pos,path)
		step((motion/Combat.STRIDE/f.stride_length(DT,true,false)).limit_length())
		if f.hero.pos.distance_to(last)<0.01:
			wait+=1
			if wait>10:
				if game.interaction().get("action")=="cart":
					game.interact()
					wait=0
				else:
					break
		else:
			wait=0
		last=f.hero.pos
	return check(f.hero.pos.distance_to(end)<26 and f.hero.hp>0,"walk "+name+" to "+str(end))

func clear_fight(event: int) -> bool:
	var f := game.fight
	var home := C.zone(event)
	reached_wave=false
	dodge_time=0
	for n in 3600:
		if f.hero.hp<=0:
			break
		if event==0:
			if game.key_pos.is_finite() or game.run.is_key:
				return true
		elif game.stage<0:
			return check(event==11 or reached_wave,"second wave "+str(event))
		var p := f.hero.pos
		var move := Vector2.ZERO
		var nearest := INF
		var focus := p
		for z in f.enemies:
			if z.hp<=0 or not z.is_awake or z.stage!=event:
				continue
			var distance := p.distance_to(z.pos)
			if distance<nearest:
				nearest=distance
				focus=z.pos
			if z.windup<=0 or dodge_time>0:
				continue
			var danger: Vector2 = z.aim
			var is_line: bool = z.attack_kind in ["dash","rush"]
			if is_line:
				danger=Geometry2D.get_closest_point_to_segment(p,z.pos,z.aim)
			var radius := Combat.radius(z.attack_kind)
			if danger.distance_to(p)<radius+20:
				dodge=danger.direction_to(p)
				if is_line or dodge.is_zero_approx():
					dodge=z.face.orthogonal()
				if not f.map.can_see(p,p+dodge*175,f.map.BODY):
					dodge=-dodge
				dodge_time=0.58 if is_line else 0.87
		if dodge_time>0:
			dodge_time-=DT
			move=dodge
		elif p.distance_to(home)>595:
			move=p.direction_to(home)
		elif nearest<INF and (nearest>305 or not f.map.can_see(p,focus)):
			move=p.direction_to(f.map.ahead(p,f.map.path(p,focus)))
		elif nearest<155:
			move=focus.direction_to(p)
		step(move)
	for z in f.enemies:
		if z.stage==event:
			printerr("remaining ",z.kind," ",z.pos," hp ",z.hp," awake ",z.is_awake," path ",f.map.path(z.pos,f.hero.pos).size())
	return check(false,"timeout or defeated at "+str(event))

func run_route(id: int, order: Array) -> void:
	var progress := Journey.new()
	progress.hero_id=id
	game=Adventure.new(town,progress)
	game.random.seed=127+id
	game.fight.rng.seed=710+id
	if not walk(C.zone(0),"market") or not clear_fight(0):
		return
	if not progress.is_key and not walk(game.key_pos,"key"):
		return
	if not check(progress.is_key and progress.last==0,"key checkpoint"):
		return
	for station in order+[9]:
		game.set_goal(station)
		if not walk(town.devices[station],C.ZONES[station][0]):
			return
		game.interact()
		if not check(game.stage==station,"start "+str(station)) or not clear_fight(station):
			return
		if not check(progress.last==station,"checkpoint "+str(station)):
			return
		game.interact()
		check(game.stage<0,"cannot restart completed station")
	check(progress.is_fair and progress.lights==order,"fair and three lights")
	if not walk(C.zone(11),"station") or not clear_fight(11):
		return
	if not check(progress.is_boss and not progress.is_won,"boss checkpoint"):
		return
	if not walk(C.door(17),"hall"):
		return
	game.interact()
	if not check(game.room_id==17,"enter waiting room"):
		return
	if not walk(game.fight.map.side,"train"):
		return
	game.interact()
	check(progress.is_won and progress.retries==0,"board train")
	print(progress.hero().name," ",order," → ",progress.kills," kills · ",int(progress.elapsed),"s · HP ",game.fight.hero.hp)

func _initialize() -> void:
	town=Town.new()
	var orders := [[4,5,7],[5,7,4],[7,4,5],[5,4,7],[4,7,5],[7,5,4]]
	for i in orders.size():
		run_route(i%4,orders[i])
	print("Journey: ",checks," checks, ",failures," failures")
	quit(1 if failures else 0)
