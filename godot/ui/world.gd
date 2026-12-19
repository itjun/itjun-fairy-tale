extends Node2D

const C := preload("res://game/catalog.gd")
const Art := preload("res://ui/art.gd")
const Town := preload("res://game/town.gd")
const Actor := preload("res://game/actor.gd")
const Game := preload("res://game/adventure.gd")
const Combat := preload("res://game/combat.gd")
const PLANKS := preload("res://art/terrain/planks.webp")
const STONE := preload("res://art/terrain/stone.webp")
const WATER := preload("res://art/terrain/water.webp")
const VIEW := Rect2(-50,-50,1300,850)
const CONFETTI := [Color("ffc936"),Color("ff6767"),Color("44dfdd"),Color("a4d956"),Color("c57add")]
var art: Art
var game: Game
var camera := Vector2.ZERO
var floor_layer := Sprite2D.new()
var floor_shader := ShaderMaterial.new()
var inside: Texture2D
var current_room := -2
var t := 0.0
var is_debug := false

func _ready() -> void:
	floor_shader.shader=preload("res://art/terrain/valley.gdshader")
	for pair in [["stones","stone"],["water","water"],["dirt","earth"],["cliffs","cliff"],["grass","grass"]]:
		floor_shader.set_shader_parameter(pair[0],load("res://art/terrain/"+pair[1]+".webp"))
	floor_shader.set_shader_parameter("extent",C.SIZE)
	floor_layer.texture=preload("res://art/terrain/roads.png")
	floor_layer.centered=false
	floor_layer.scale=C.SIZE/floor_layer.texture.get_size()
	floor_layer.material=floor_shader
	floor_layer.show_behind_parent=true
	add_child(floor_layer)

func follow(dt: float, snap := false) -> void:
	if not game:
		return
	var battle := game.fight
	t=battle.time
	if game.room_id!=current_room:
		snap=true
		current_room=game.room_id
		floor_layer.visible=current_room<0
		if current_room>=0:
			inside=load("res://art/rooms/room%d.webp"%current_room)
		else:
			inside=null
	var end := battle.map.bounds.size-C.SCREEN
	var center := battle.hero.pos
	# 大脚怪在北侧时，给它的头部和脚下的预警圈都留出视野。
	if game.stage==11 and current_room<0 and not game.is_paused_wave:
		for enemy in battle.enemies:
			if enemy.kind=="boss" and enemy.is_awake:
				var delta := enemy.pos-center
				center.x+=clampf(delta.x*0.22,-119,119)
				center.y+=clampf(delta.y*0.55-52,-218,105)
				break
	var target := (center-C.SCREEN*0.5).clamp(Vector2.ZERO,end)
	if snap or target.distance_to(camera)>450:
		camera=target
	else:
		camera=camera.lerp(target,1.0-exp(-dt*14))
	floor_layer.position=-camera
	floor_shader.set_shader_parameter("phase",t)
	queue_redraw()

func _draw() -> void:
	if not game:
		return
	var battle := game.fight
	var items := []
	if current_room>=0:
		draw_texture(inside,-camera)
	else:
		_bridges()
		_millrace()
		_railway()
		items=game.town.visible(camera,C.SCREEN)
		for obj in items:
			if obj.depth<0:
				_prop(obj)
		_movable(items)
	_guidance()
	for z in battle.enemies:
		if z.is_awake and VIEW.has_point(z.pos-camera-Vector2(0,30)):
			items.append({"actor":z,"depth":z.pos.y})
	items.append({"actor":battle.hero,"depth":battle.hero.pos.y})
	items.sort_custom(func(a,b): return a.depth<b.depth)
	_skill_floor()
	for obj in items:
		if obj.has("actor") and obj.actor!=battle.hero:
			_danger(obj.actor)
	for obj in items:
		if obj.has("actor"):
			_actor(obj.actor)
		elif obj.depth>=0:
			_prop(obj)
	_markers()
	_shots()
	_magic()
	_particles()
	if is_debug:
		for rect in battle.map.obstacles:
			var view := Rect2(rect.position-camera,rect.size)
			if VIEW.intersects(view):
				draw_rect(view,Color(1,0,0,0.28))

func _bridges() -> void:
	for b in C.BRIDGES:
		var center := C.world(b[0],b[1])-camera
		var size := C.world(b[2],b[3])
		var box := Rect2(center-size/2,size)
		if not VIEW.intersects(box.grow(380)):
			continue
		var is_wood: bool = b[1] in [393,521]
		for j in range(64):
			var p := center+Vector2(sin(j*14.5)*567,cos(j*3.5)*680)
			var shine := sin(t*2.8+j*51)
			if shine>0.6 and VIEW.has_point(p) and not box.has_point(p):
				_star(p,3.8+shine*2,Color(0.84,1,1,(shine-0.6)*2))
		draw_rect(Rect2(box.position+Vector2(9,34),box.size),Color("0f424363"))
		var count := ceili(size.x/(352.0 if is_wood else 760.0))
		var tile := Vector2(size.x/count,size.y)
		for i in count:
			draw_texture_rect(PLANKS if is_wood else STONE,Rect2(box.position+Vector2(tile.x*i,0),tile+Vector2(0.5,0)),false,Color("e0d1bd") if is_wood else Color("eaeaff"))
		if is_wood:
			for j in range(0,int(size.x),135):
				for dy in [14,size.y-14]:
					draw_circle(box.position+Vector2(j+25,dy),3,Color("704226"))
		else:
			for j in [17,size.y-17]:
				draw_line(box.position+Vector2(0,j),box.position+Vector2(size.x,j),Color("6a483994"),8)
				draw_line(box.position+Vector2(0,j-4),box.position+Vector2(size.x,j-4),Color("fff8cf"),3)
		for side in [-1,1]:
			draw_line(center+Vector2(-size.x/2,side*size.y/2),center+Vector2(size.x/2,side*size.y/2),Color("735339"),8)

func _millrace() -> void:
	var center := C.zone(7)-camera+Vector2(0,256)
	var rect := Rect2(center-Vector2(879,0),Vector2(1758,131))
	if not VIEW.intersects(rect):
		return
	var running: bool = game.cooldowns.get("valve",0)>3.0
	draw_texture_rect(WATER,rect,false)
	for j in 108:
		var p := rect.position+Vector2(fposmod(float(j*53)+t*82,rect.size.x),fposmod(j*17.1,122)+5)
		var alpha := 0.39+sin(j+t*2.7)*0.23
		draw_line(p,p+Vector2(35 if running else 12,1),Color(0.81,1,1,alpha),3 if running else 2,true)
	for y in [0,123]:
		for j in range(0,1758,52):
			var p := rect.position+Vector2(j,y)
			draw_rect(Rect2(p,Vector2(51,20)),Color("8e7256"))
			draw_rect(Rect2(p-Vector2(0,9),Vector2(51,18)),Color("e1be81").darkened(0.09*absf(sin(j))))
			draw_line(p-Vector2(0,9),p+Vector2(51,-9),Color("fff4d5"),3)
	draw_texture_rect(PLANKS,Rect2(center-Vector2(116,15),Vector2(232,170)),false,Color("f0e1cc"))
	for dir in [-1,1]:
		var side := center+Vector2(dir*116,0)
		draw_line(side-Vector2(0,11),side+Vector2(0,146),Color("653d28"),8)
		for dy in [0,120]:
			draw_circle(side+Vector2(0,dy),11,Color("935424"))
			draw_circle(side+Vector2(0,dy-3),8,Color("e9ae66"))

func _railway() -> void:
	var y := Town.RAIL_Y-camera.y
	if y>810:
		return
	draw_rect(Rect2(0,y-33,1200,90),Color("8e7d66"))
	for x in range(-int(camera.x)%43,1250,43):
		draw_rect(Rect2(x,y-32,26,88),Color("644231"))
	for dy in [-17,40]:
		draw_rect(Rect2(0,y+dy,1200,10),Color("383c44"))
		draw_rect(Rect2(0,y+dy,1200,4),Color("e2dcc7"))

func _movable(items: Array) -> void:
	for key in ["latch","garden"]:
		var point: Vector2 = game.town.movable[key]
		if game.town.gates.has(key) and VIEW.has_point(point-camera):
			items.append({"art":"rail","index":4,"pos":point,"width":150.0,"depth":point.y,"shadow":true,"tint":Color.WHITE})
	if not game.run.is_cart_moved and VIEW.has_point(game.town.movable.cart-camera):
		var p: Vector2 = game.town.movable.cart
		items.append({"art":"street","index":3,"pos":p,"width":168.0,"depth":p.y,"shadow":true,"tint":Color.WHITE})
	for bale in game.hay:
		if (bale.cd==0 or bale.life>0) and VIEW.has_point(bale.pos-camera):
			items.append({"art":"forest","index":12,"pos":bale.pos,"width":93.0,"depth":bale.pos.y,"shadow":true,"tint":Color.WHITE})

func _shadow(p: Vector2, w: float, h: float, opacity := 0.22) -> void:
	draw_set_transform(p,0,Vector2(1,h/w))
	draw_circle(Vector2.ZERO,w*0.5,Color(0.15,0.095,0.04,opacity),true,-1,true)
	draw_circle(Vector2.ZERO,w*0.35,Color(0.15,0.095,0.04,opacity*0.6),true,-1,true)
	draw_set_transform(Vector2.ZERO)

func _prop(item: Dictionary) -> void:
	var pos: Vector2 = item.pos-camera
	var w: float = item.width
	var tint: Color = item.tint
	if item.shadow:
		_shadow(pos+Vector2(w*0.03,-w*0.035),w*0.93,minf(w*0.31,124.0))
	if item.depth>0:
		var rel: Vector2=game.fight.hero.pos-item.pos
		var src: Rect2 = art.regions[item.art][item.index]
		var height := w*src.size.y/src.size.x
		if rel.y<=0 and rel.y>-height-18 and absf(rel.x)<w*0.52+12:
			tint.a=0.37
		elif height>94 and w>84:
			for z in game.fight.enemies:
				if not z.is_awake or z.stage<0:
					continue
				var offset: Vector2=z.pos-item.pos
				if offset.y<=0 and offset.y>-height+8 and absf(offset.x)<w*0.48:
					tint.a=0.54
					break
	art.sprite(self,item.art,item.index,pos,w,tint)
	_machinery(item,pos,w,tint)

func _rotor(id: int, axle: Vector2, radius: float, angle: float, tint: Color) -> void:
	draw_set_transform(axle,angle)
	art.sprite(self,"moving",id,Vector2(0,radius),radius*2,tint)
	draw_set_transform(Vector2.ZERO)

func _machinery(item: Dictionary, p: Vector2, w: float, tint: Color) -> void:
	if item.art=="moving" and item.index==0:
		var angle := t*0.85 if game.run.lights.has(4) else 0.03*sin(t*1.3)
		_rotor(1,p+Vector2(0.091,-0.617)*w,w*0.61,angle,tint)
	elif item.art=="buildings" and item.index==2:
		var speed := 0.95 if game.run.lights.has(7) or game.cooldowns.get("valve",0)>3 else 0.0
		for side in [-1,1]:
			_rotor(2,p+Vector2(side*0.312,-0.163)*w,w*0.15,t*speed,tint)
	elif item.art=="buildings" and item.index==1 and game.run.lights.has(5):
		var dial := p+Vector2(0,-w*0.386)
		for j in 12:
			_star(dial+Vector2.RIGHT.rotated(TAU*j/12.0)*w*0.13,3.4+2*sin(t*4+j),Color("fffac1"))
	elif item.art=="major" and item.index==4 and game.run.is_fair:
		var axle := p+Vector2(0,-w*0.59)
		for j in 48:
			var dot := axle+Vector2.RIGHT.rotated(TAU*j/48.0)*w*0.355
			var phase := 0.5+sin(t*4-j*0.35)*0.5
			draw_circle(dot,8.0+phase*4,Color(1,0.9,0.31,0.12+0.15*phase))
			draw_circle(dot,3.0+phase*2,Color("fffddd"))
	elif item.art=="major" and item.index==0:
		for j in 13:
			var phase := fmod(j*0.22+t*0.81,1.0)
			var point := p+Vector2(sin(j*9.1)*phase*0.38,-0.37+phase*0.22-sin(phase*PI)*0.29)*w
			draw_circle(point,2.7,Color(0.79,1,1,0.84*sin(phase*PI)))

func _actor(a: Actor) -> void:
	var battle := game.fight
	var hero := battle.hero
	var p := a.pos-camera
	var h := a.height
	var is_hero := a==hero
	if is_hero:
		draw_set_transform(p,0,Vector2(1,0.47))
		draw_arc(Vector2.ZERO,42,0,TAU,48,Color("fff7be"),4,true)
		draw_set_transform(Vector2.ZERO)
	if a.kind=="frog" and a.windup>0 and a.windup<0.51:
		var progress := 1.0-a.windup/0.51
		p=p.lerp(a.aim-camera,progress)
		_shadow(p,h*0.57,h*0.18,0.25)
		p.y-=sin(progress*PI)*115
	else:
		_shadow(p,h*0.62,h*0.19,0.3)
	if a.is_walking:
		p.y-=absf(sin(a.stride*TAU))*h*0.037
	elif a.freeze<=0:
		h+=sin(t*3.6+a.origin.x)*1.3
	var tint := Color.WHITE
	if a.freeze>0:
		tint=Color("95eaff")
	if a.hurt>0:
		tint=Color(1.75,0.67,0.56)
	if is_hero and battle.invulnerable>0 and battle.invulnerable<=1.5:
		tint.a=0.60+absf(sin(t*16))*0.4
	art.person(self,a,p,h,tint)
	if is_hero:
		var hero_info := game.run.hero()
		if a.attack<=0 and (game.run.hero_id!=0 or battle.shots.is_empty()):
			var offset := Vector2(0.27 if a.face.x>=0 else -0.27,-0.41)
			art.item(self,hero_info.icon,p+offset*h,h*0.31,sin(t*2)*0.18)
		if game.run.shields>0:
			draw_arc(p-Vector2(0,h*0.45),h*0.55,0,TAU,48,Color("96fcffb0"),3,true)
	elif a.kind!="boss" and (a.hp<a.maximum or a.is_elite):
		var w := h*0.59
		var bar := p-Vector2(w/2,h+12)
		draw_rect(Rect2(bar-Vector2(2,2),Vector2(w+4,9)),Art.INK)
		draw_rect(Rect2(bar,Vector2(w*float(a.hp)/a.maximum,5)),Color("ffcd43") if a.is_elite else Color("f86556"))
	if a.expose>0 or a.freeze>0:
		for j in range(3):
			var angle := j*TAU/3.0+t*5.0
			_star(p+Vector2(cos(angle)*26,-h-18+sin(angle)*8),8,Art.GOLD if a.freeze<=0 else Color("86ecff"))
	if a.kind=="drum" and a.freeze<=0:
		for j in range(2):
			var wave := fmod(t*1.8+j*0.5,1.0)
			draw_arc(p-Vector2(0,h*0.47),21+wave*41,-1.2,0.42,16,Color(1,0.57,0.12,1-wave),4,true)

func _danger(z: Actor) -> void:
	if z.windup<=0:
		return
	var radius := Combat.radius(z.attack_kind)
	var fraction := 1.0-z.windup/z.duration
	var a := z.pos-camera
	var b := z.aim-camera
	var red := Color("ed3626")
	if z.attack_kind in ["rush","dash"] and a.distance_to(b)>0.5:
		var n := a.direction_to(b).orthogonal()*radius
		draw_colored_polygon(PackedVector2Array([a+n,b+n,b-n,a-n]),Color(1,0.09,0.01,0.21+fraction*0.20))
		draw_line(a+n,b+n,red,4,true)
		draw_line(a-n,b-n,red,4,true)
		draw_line(a,a.lerp(b,fraction),Color("ffebad"),4,true)
	else:
		draw_circle(b,radius,Color(0.98,0.1,0.05,0.15+fraction*0.13))
		draw_arc(b,radius,0,TAU,80,red,4,true)
		draw_arc(b,radius-6,-PI/2,-PI/2+TAU*fraction,80,Color("fff0bf"),4,true)
		if z.attack_kind=="orange":
			art.item(self,15,a.lerp(b,fraction)-Vector2(0,sin(fraction*PI)*142+45*(1-fraction)),41,fraction*5)

func _skill_floor() -> void:
	var f := game.fight
	if not f.is_aiming and f.skill_time<=0:
		return
	var h := game.run.hero()
	var pos := f.hero.pos-camera
	var color := Color(h.color)
	draw_circle(pos,h.radius,Color(color,0.17))
	draw_arc(pos,h.radius,0,TAU,120,color,5,true)
	draw_arc(pos,h.radius-6,0,TAU,120,Color("fffcecd0"),2,true)
	for i in range(24):
		var n := Vector2.RIGHT.rotated(i*TAU/24.0+t*0.35)
		draw_line(pos+n*(h.radius-17),pos+n*(h.radius-9),Color.WHITE,2,true)

func _magic() -> void:
	var f := game.fight
	if f.skill_time<=0:
		return
	var h := game.run.hero()
	var color := Color(h.color)
	var p := f.hero.pos-camera
	var r: float = h.radius
	match game.run.hero_id:
		0:
			for i in range(5):
				var a := i*TAU/5+t*3.8
				var rad := r-14-26*(i%3)
				draw_arc(p,rad,a-1,a,38,Color(color,0.84),10,true)
				draw_arc(p,rad-9,a-0.7,a,26,Color.WHITE,3,true)
				art.item(self,0,p+Vector2.RIGHT.rotated(a)*rad,65,a+t*12)
		1:
			for i in range(14):
				var p1 := p+Vector2.RIGHT.rotated(i*TAU/14+t*0.25)*(r-39)
				art.item(self,1,p1,43+8*sin(i+t*6.4),t*2+i)
			draw_arc(p,r*fmod(t*0.84,1),0,TAU,90,color,3,true)
		2:
			for i in range(28):
				var a := i*TAU/28+t*0.74
				var q := p+Vector2.RIGHT.rotated(a)*(r-32+sin(t*8+i)*11)
				art.item(self,2,q,37+14*sin(t*9.5+i),0.26*sin(t*9+i))
		3:
			for i in range(3):
				var a := i*TAU/3+t*2.7
				art.item(self,3,p+Vector2.RIGHT.rotated(a)*(r-60),105,a)
				draw_arc(p,r-24,a-1.5,a,67,color,7,true)
				draw_arc(p,r-36,a-1,a,61,Color("ffe79a"),5,true)
	for i in range(38):
		var q := p+Vector2.RIGHT.rotated(i*2.4+t*0.5)*lerpf(79,r-10,fmod(i*0.315+t*0.66,1.0))
		_star(q,3+sin(i+t*6)*2,color)

func _shots() -> void:
	var info := game.run.hero()
	for shot in game.fight.shots:
		var v: Vector2 = shot.velocity.normalized()
		var p: Vector2 = shot.pos-camera-Vector2(0,56)
		for j in range(1,6):
			draw_circle(p-v*float(j*9),12.0-j*1.75,Color(Color(info.color),0.54-j*0.08))
		art.item(self,info.icon,p,63 if info.icon==0 else 47,shot.age*14 if info.icon!=2 else 0.0)

func _star(p: Vector2, size: float, col: Color) -> void:
	draw_colored_polygon(PackedVector2Array([p+Vector2(0,-size),p+Vector2(size*0.23,-size*0.24),p+Vector2(size,0),p+Vector2(size*0.23,size*0.24),p+Vector2(0,size),p+Vector2(-size*0.23,size*0.24),p+Vector2(-size,0),p+Vector2(-size*0.23,-size*0.24)]),col)

func _particles() -> void:
	for fx in game.fight.effects:
		var p: Vector2 = fx.pos-camera
		var f: float = 1.0-fx.life/fx.duration
		var col := Color(fx.color,minf(1.0,fx.life*6))
		match fx.kind:
			"ring":
				draw_arc(p,fx.size*sqrt(f),0,TAU,72,col,4,true)
			"flash":
				_star(p,fx.size*(1-f),col)
			"text":
				art.label(self,fx.label,p-Vector2(0,43*f),int(fx.size),col,true,5)
			"paper":
				for n in range(20):
					var a: float = n*2.4+fx.seed
					var pt: Vector2 = p+Vector2.RIGHT.rotated(a)*(0.4+n%5*0.17)*fx.size*sqrt(f)+Vector2(0,128*f*f-70*f)
					draw_set_transform(pt,a+f*10)
					draw_rect(Rect2(-4,-3,9,6),Color(CONFETTI[n%5],col.a))
				draw_set_transform(Vector2.ZERO)

func _guidance() -> void:
	if game.guide.is_empty():
		return
	var from := game.fight.hero.pos
	var start := 0
	var distance := INF
	for j in mini(24,game.guide.size()):
		var d := game.guide[j].distance_squared_to(from)
		if d<distance:
			distance=d
			start=j
	for j in range(start+1,mini(game.guide.size(),start+25),2):
		var pos: Vector2 = game.guide[j]-camera
		if not VIEW.has_point(pos):
			continue
		var v := game.guide[j-1].direction_to(game.guide[j])
		var side := v.orthogonal()
		var length := 7.0+sin(j*0.8-t*5)*1.4
		var arrow := PackedVector2Array([pos+(side-v)*length,pos,pos-(side+v)*length])
		draw_polyline(arrow,Color("6643229a"),7,true)
		draw_polyline(arrow,Color("fff097"),3,true)

func _tag(text: String, at: Vector2, color := Art.GOLD) -> void:
	var width := art.width(text,17)+20
	art.panel(self,Rect2(at-Vector2(width/2,20),Vector2(width,28)),Art.DARK,9,color,1)
	art.label(self,text,at,17,color,true)

func _markers() -> void:
	var battle := game.fight
	if game.room_id>=0:
		_tag("正门",battle.map.front-camera+Vector2(0,42))
		_tag("上车" if game.room_id==17 and game.run.is_boss else "侧门",battle.map.side-camera-Vector2(0,36))
		if game.room_id!=17 and not game.run.supplies.has(game.room_id):
			var spot: Vector2 = battle.map.loot-camera
			art.sprite(self,"street",12,spot,68)
			_star(spot+Vector2(0,-66),10+sin(t*5)*4,Art.GOLD)
			_tag(C.HOUSES[game.room_id][3],spot-Vector2(0,88))
		return
	if not game.run.is_latch_open and VIEW.has_point(game.town.movable.latch-camera):
		_star(game.town.movable.latch-camera-Vector2(0,49),10+sin(t*5)*3,Art.GOLD)
	if game.town.gates.has("garden") and VIEW.has_point(game.town.movable.garden-camera):
		_tag("需要庭院钥匙",game.town.movable.garden-camera-Vector2(0,77))
	for j in C.HOUSES.size():
		var pos := C.door(j)-camera
		if VIEW.has_point(pos):
			var label := pos-Vector2(0,176)
			if label.x>934 and label.y<158:
				label.y=165
			_tag(C.HOUSES[j][0],label)
			_star(pos-Vector2(0,11),9+sin(t*4)*3,Art.GOLD)
		var side := game.town.back_doors[j]-camera
		if VIEW.has_point(side):
			_star(side,10,Color("87fef4"))
			if battle.hero.pos.distance_to(game.town.back_doors[j])<202:
				_tag("侧门",side-Vector2(0,31),Color("87fef4"))
	for id in C.STATIONS+[9]:
		var corner: Vector2 = game.town.devices[id]-camera
		if not VIEW.has_point(corner):
			continue
		var done: bool = game.run.lights.has(id) or (id==9 and game.run.is_fair)
		_tag("已点亮" if done else ("总开关" if id==9 else "电箱"),corner-Vector2(0,149),Color("94ffad") if done else Art.GOLD)
		if done:
			_star(corner-Vector2(0,76),18+sin(t*6)*3,Color("97ffd0"))
	if not game.run.is_key:
		for z in battle.enemies:
			if z.kind=="pot" and z.stage==0 and z.is_awake:
				art.item(self,4,z.pos-camera-Vector2(0,z.height+49+sin(t*4)*6),49)
	if game.zone==4:
		for bale in game.hay:
			if bale.cd==0 and VIEW.has_point(bale.pos-camera):
				_star(bale.pos-camera-Vector2(0,101),8+sin(t*4)*3,Art.GOLD)
	if game.zone in [5,7]:
		var is_valve := game.zone==7
		var key := "valve" if is_valve else "bell"
		var pos: Vector2 = game.town.devices[key]-camera
		if VIEW.has_point(pos):
			var cd: int = ceili(game.cooldowns.get(key,0))
			var hint := "开闸" if is_valve else "踩响金钟"
			_tag(str(cd)+" 秒" if cd>0 else hint,pos+Vector2(0,38),Art.CREAM if cd>0 else Art.GOLD)
	if game.key_pos.is_finite():
		art.item(self,4,game.key_pos-camera-Vector2(0,28+sin(t*4)*8),74)
		_star(game.key_pos-camera-Vector2(21,39),9,Color.WHITE)
	if game.zone==6:
		for j in C.RUINS.size():
			var p: Vector2 = C.zone(6)+C.RUINS[j]-camera
			_tag("已亮" if game.run.lanterns>j else str(j+1),p-Vector2(0,186),Color("bcfffe") if game.run.lanterns>=j else Art.CREAM)
