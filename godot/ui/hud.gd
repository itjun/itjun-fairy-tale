extends Node2D

const C := preload("res://game/catalog.gd")
const Art := preload("res://ui/art.gd")
const Game := preload("res://game/adventure.gd")
const Actor := preload("res://game/actor.gd")
const Journey := preload("res://game/journey.gd")
const PAPER := Color("fff2d4")
const GOLD := Color("ffdc87")
const MINT := Color("b4efc8")
const EDGE := Color("fadc918a")
const INK := Color("183634")
const FRAME := Rect2(0,0,1200,750)
const TOWN_RECT := Rect2(30,67,900,600)
const CARD_POS := [Vector2(118,160),Vector2(612,160),Vector2(118,364),Vector2(612,364)]
var art: Art
var game: Game
var mode := "title"
var cover: Texture2D
var saved := {}
var best := {}
var slots := []
var cursor := 0
var selection := 0
var is_pad := false
var is_muted := false
var error := ""
var hover := ""
var map_id := 0
var fade := 0.0
var time := 0.0
var portraits := []
var is_bad_save := false
var saved_hint := 0.0
var ending: Texture2D

func _ready() -> void:
	for info in C.HEROES:
		var a := Actor.new(info.id,Vector2.ZERO,info.hp,info.speed,info.power,140)
		a.face=Vector2(0.5,1).normalized()
		portraits.append(a)
	if ResourceLoader.exists("res://art/cover.webp"):
		cover=load("res://art/cover.webp")
	else:
		cover=Art.TOWN

func _process(dt: float) -> void:
	time+=dt
	fade=maxf(0,fade-dt)
	saved_hint=maxf(0,saved_hint-dt)
	queue_redraw()

func screen(value: String) -> void:
	mode=value
	cursor=0
	hover=""
	slots.clear()
	if value=="map":
		map_id=game.goal_id+12 if game.is_home_goal else game.goal_id
	if value=="win" and not ending:
		ending=load("res://art/ending.webp")
	if value=="choose":
		cursor=selection
	queue_redraw()

func at(point: Vector2) -> String:
	for i in range(slots.size()-1,-1,-1):
		if slots[i].rect.has_point(point):
			return slots[i].id
	return ""

func selected() -> String:
	if mode=="map":
		return "mark"+str(map_id)
	if slots.is_empty():
		return ""
	return slots[clampi(cursor,0,slots.size()-1)].id

func navigate(x: int, y: int) -> void:
	hover=""
	if mode=="map":
		map_id=posmod(map_id+x+y*3,30)
	elif mode=="choose":
		var delta := x+2*y
		if cursor==4:
			cursor=selection
		elif y>0 and cursor>1:
			cursor=4
		else:
			cursor=posmod(cursor+delta,4)
		if cursor<4:
			selection=cursor
	elif slots.size()>0:
		cursor=posmod(cursor+y+x,slots.size())

func _key(key: String, pad: String) -> String:
	return pad if is_pad else key

func _text(text: String, x: float, y: float, size := 20, color := PAPER, center := false, outline := 0) -> void:
	art.label(self,text,Vector2(x,y),size,color,center,outline)

func _box(rect: Rect2, color := Art.DARK, radius := 14, edge := EDGE) -> void:
	art.panel(self,rect,color,radius,edge,1)

func _button(id: String, text: String, rect: Rect2, is_primary := false) -> void:
	var selected_now: bool = hover==id or (hover.is_empty() and slots.size()==cursor and mode not in ["play","map"])
	slots.append({"id":id,"rect":rect})
	var fill := GOLD if selected_now else (Color("2e725f") if is_primary else Color("173e3ce8"))
	art.panel(self,rect,fill,12,GOLD if selected_now or is_primary else Color("baac7c"),2)
	_text(text,rect.get_center().x,rect.get_center().y+8,22,INK if selected_now else PAPER,true)

func _draw() -> void:
	slots.clear()
	match mode:
		"title": _title()
		"choose": _choose()
		"play": _playing()
		"map": _map()
		"win": _end_card()
		"pause","lost","replace","help": _modal()
	if not error.is_empty():
		_box(Rect2(145,683,910,48),Color("712a28"))
		_text(error,600,715,21,PAPER,true)
	if fade>0:
		draw_rect(FRAME,Color(0.03,0.1,0.1,fade*4))

func _backdrop(painting: Texture2D=cover) -> void:
	var size := Vector2(1200.0,1200.0*painting.get_height()/painting.get_width())
	if size.y<750:
		size*=750/size.y
	draw_texture_rect(painting,Rect2((C.SCREEN-size)/2,size),false)

func _title() -> void:
	_backdrop()
	_box(Rect2(50,75,417,597),Color("0c2d2be9"),26)
	_box(Rect2(61,86,395,575),Color.TRANSPARENT,21,Color("d6c98782"))
	_text("苹  果  镇",258,158,30,GOLD,true)
	draw_line(Vector2(127,178),Vector2(388,178),EDGE,1.5)
	_text("四桥河谷",258,257,74,PAPER,true,3)
	_text("赶上末班车",258,307,25,MINT,true)
	var y := 332
	if not saved.is_empty():
		_button("continue","继续冒险",Rect2(104,y,307,57),true)
		var who: String = C.HEROES[int(saved.hero)].name
		_text(who+"　在"+C.ZONES[int(saved.checkpoint)][0],258,y+84,18,MINT,true)
		y+=93
	_button("new","新的冒险" if not saved.is_empty() else "开始冒险",Rect2(104,y,307,56),saved.is_empty())
	_button("help","怎么玩",Rect2(104,y+70,307,52))
	if not OS.has_feature("web"):
		_button("quit","退出游戏",Rect2(104,y+136,307,49))
	if not best.is_empty() and best.has("seconds"):
		_text("最快通关  "+clock(best.seconds),258,639,18,GOLD,true)
	else:
		_text("选一位家人，一起去点亮小镇",258,639,17,Color("daecd3"),true)
	_text(_key("方向键选择    回车确认    F 全屏","十字键选择    A 确认"),1160-art.width(_key("方向键选择    回车确认    F 全屏","十字键选择    A 确认"),18),651 if OS.has_feature("web") else 715,18,PAPER,false,5)

func _choose() -> void:
	_backdrop()
	draw_rect(FRAME,Color("0c2022bf"))
	_text("这次谁去冒险？",600,92,46,PAPER,true,5)
	_text("一路上都用这位家人的武器和大招",600,128,20,MINT,true)
	for i in 4:
		var origin: Vector2 = CARD_POS[i]
		var rect := Rect2(origin,Vector2(470,182))
		var h: Dictionary = C.HEROES[i]
		var is_selected := selection==i
		var is_focused := hover==("hero"+str(i)) or (hover=="" and cursor==i)
		slots.append({"id":"hero"+str(i),"rect":rect})
		art.panel(self,rect,Color("fcf0cc") if is_selected else Color("173e38f7"),19,GOLD if is_focused or is_selected else EDGE,4 if is_focused else 1)
		var color := INK if is_selected else PAPER
		var sub := Color("82572a") if is_selected else GOLD
		var avatar: Actor = portraits[i]
		avatar.is_walking=is_selected
		avatar.stride=fmod(time*1.65,1)
		art.person(self,avatar,origin+Vector2(78,160),141)
		art.item(self,h.icon,origin+Vector2(423,47),45)
		_text(h.name+"    "+h.weapon,origin.x+156,origin.y+51,27,color)
		_text("生命 %d    伤害 %d    %.2f 秒" % [h.hp,h.power,h.gap],origin.x+156,origin.y+86,18,color)
		_text(h.skill+"    "+str(h.cd)+" 秒",origin.x+156,origin.y+120,21,sub)
		_text(h.tip,origin.x+156,origin.y+151,17,color)
	_button("go","出发",Rect2(452,595,296,59),true)
	_button("back","返回",Rect2(42,34,105,43))
	_text(_key("方向键换人    回车出发    Esc 返回","十字键换人    A 出发    B 返回"),600,701,19,PAPER,true,4)

static func clock(seconds: float) -> String:
	return "%02d:%02d" % [int(seconds)/60,int(seconds)%60]

func _hint(text: String, center: Vector2, large := false, color := PAPER) -> void:
	var size := 22 if large else 18
	var rect := Rect2(Vector2.ZERO,Vector2(art.width(text,size)+32,43 if large else 35))
	rect.position=center-rect.size/2
	_box(rect,Color("0e302ef0"),14,Color("e8c273bf"))
	art.label(self,text,center+Vector2(0,size*0.35),size,color,true)

func _playing() -> void:
	var f := game.fight
	var run := game.run
	var h := run.hero()
	if f.hero.hurt>0:
		draw_rect(FRAME,Color(1,0,0,f.hero.hurt*0.48))
	_box(Rect2(18,17,276,78))
	_text(h.name,37,49,22)
	_text("%d / %d" % [f.hero.hp,f.hero.maximum],111,49,19,PAPER)
	if run.shields:
		art.item(self,6,Vector2(240,41),29)
		_text(str(run.shields),261,48,17,GOLD)
	_box(Rect2(37,63,237,14),Color("020f16"),6,Color.TRANSPARENT)
	if f.hero.hp>0:
		_box(Rect2(39,65,233.0*f.hero.hp/f.hero.maximum,10),Color("ff685e") if f.hero.hp>30 else Color("f5ad42"),4,Color.TRANSPARENT)
	var place: String = C.HOUSES[game.room_id][0] if game.room_id>=0 else C.ZONES[game.zone][0]
	if game.stage!=11 or game.is_paused_wave:
		_hint(place,Vector2(96,121))
	if saved_hint>0 and game.stage!=11:
		_hint("已保存",Vector2(225,121),false,MINT)
	var has_boss := false
	var distance := int(f.hero.pos.distance_to(game.target())/100.0)
	var subtitle := "前往"+game.target_name()
	if game.stage>=0 and not game.is_paused_wave:
		subtitle=C.ZONES[game.stage][3]
	elif distance>=2:
		subtitle+="   "+str(distance)+" 米"
	else:
		subtitle+="   就在附近"
	if game.stage==11 and not game.is_paused_wave:
		for z in f.enemies:
			if z.kind=="boss":
				has_boss=true
				subtitle="躲开冲锋，等它喘气"
				if z.expose>0:
					subtitle="大脚怪在喘气，快反击！"
				elif z.windup>0:
					if z.attack_kind=="rush":
						subtitle="要冲过来了，朝两边跑！"
					elif z.attack_kind=="echo":
						subtitle="再踩一次，别急着回来！"
					else:
						subtitle="要跺脚了，跑出红圈！"
				_box(Rect2(18,103,276,37))
				draw_rect(Rect2(26,113,260.0*z.hp/z.maximum,17),Color("e75449"))
				_text("大脚怪   "+str(z.hp),156,127,17,PAPER,true,3)
	if has_boss:
		_hint(subtitle,Vector2(156,166),false,GOLD)
	else:
		_box(Rect2(373,17,454,75))
		_text(game.objective(),600,48,22,GOLD,true)
		_text(subtitle,600,77,17,MINT,true)
	_minimap()
	if game.stage>=0 and not game.is_paused_wave:
		_enemy_direction()
	var choice := game.interaction()
	if not choice.is_empty():
		var key := _key("E","A")
		var action_text: String = key+"   "+choice.text
		_hint(action_text,Vector2(600,631),true,GOLD)
		var width := art.width(action_text,22)+36
		slots.append({"id":"interact","rect":Rect2(600-width/2.0,607,width,48)})
	if f.is_aiming:
		_hint(_key("再按 K 释放     Esc 取消","再按 Y 释放     B 取消"),Vector2(600,702),true,GOLD)
	elif game.toast_time>0:
		_hint(game.toast,Vector2(600,693),false,GOLD)
	elif f.time<10:
		_hint(_key("按住 J 连打   K 看范围   E 互动","按住 X 连打    Y 看范围    A 互动"),Vector2(600,694))
	elif f.time<17:
		_hint(_key("方向键移动   Shift 跑   右键连打","摇杆移动    右肩跑    A 互动"),Vector2(600,694))
	_hint(_key("M  全图","视图  全图"),Vector2(84,705))
	slots.append({"id":"map","rect":Rect2(19,680,124,54)})
	_hint(_key("Esc  暂停","菜单  暂停"),Vector2(213,705))
	slots.append({"id":"pause","rect":Rect2(149,680,130,54)})
	# 内嵌页面右下角有宿主工具条，给右侧操作键留出空间。
	var row := 601 if OS.has_feature("web") else 664
	_box(Rect2(884,row,298,67))
	art.item(self,h.icon,Vector2(915,row+33),44)
	_text(_key("J","X")+" "+h.weapon,946,row+41,19,PAPER)
	draw_line(Vector2(1032,row+13),Vector2(1032,row+54),EDGE,1)
	var skill: String = _key("K","Y")+" "+h.skill
	if f.cooldown>0:
		skill=_key("K","Y")+"  "+str(ceili(f.cooldown))+" 秒"
	_text(skill,1106,row+41,19,GOLD if f.cooldown==0 else MINT,true)
	slots.append({"id":"fire","rect":Rect2(884,row,151,67)})
	slots.append({"id":"cast","rect":Rect2(1036,row,146,67)})
	if game.transition>0:
		draw_rect(FRAME,Color(0.04,0.12,0.13,game.transition*2.8))

func _enemy_direction() -> void:
	# 只在视野里已没有守军时指向最近一只，避免战斗中到处都是箭头。
	var pos := game.fight.hero.pos
	var delta := Vector2.INF
	for enemy in game.fight.enemies:
		if enemy.stage!=game.stage or enemy.hp<=0:
			continue
		var to := enemy.pos-pos
		if absf(to.x)<565 and absf(to.y)<341:
			return
		if to.length_squared()<delta.length_squared():
			delta=to
	if not delta.is_finite():
		return
	var center := C.SCREEN/2
	var v := delta.normalized()
	var target := center+v/maxf(absf(v.x)/517.0,absf(v.y)/206.0)
	var tip := target+v*18
	var base := target-v*4
	draw_circle(target,20,INK)
	draw_colored_polygon(PackedVector2Array([tip,base+v.orthogonal()*11,base-v.orthogonal()*11]),Color("ff8864"))
	_text("追兵",target.x,target.y+42,17,PAPER,true,4)

func _minimap() -> void:
	var p := C.door(game.room_id) if game.room_id>=0 else game.fight.hero.pos
	var rect := Rect2(999,22,177,118)
	var span := Vector2(188,126)
	var start := (p/C.SCALE-span/2).clamp(Vector2.ZERO,C.MAP_IMAGE-span)
	_box(rect.grow(6),Art.DARK,9)
	draw_texture_rect_region(Art.TOWN,rect,Rect2(start,span))
	var ratio := rect.size/span
	if game.room_id<0:
		for j in range(0,game.guide.size(),4):
			var dot := rect.position+(game.guide[j]/C.SCALE-start)*ratio
			if rect.has_point(dot):
				draw_circle(dot,2,Color("ffea72"))
		for z in game.fight.enemies:
			if z.is_awake:
				var pos := rect.position+(z.pos/C.SCALE-start)*ratio
				if rect.has_point(pos):
					draw_circle(pos,3.4,Color("c32425"))
		for id in C.HOUSES.size():
			var pin := rect.position+(C.door(id)/C.SCALE-start)*ratio
			if rect.has_point(pin):
				draw_rect(Rect2(pin-Vector2(4,4),Vector2(8,8)),INK)
				draw_rect(Rect2(pin-Vector2(3,3),Vector2(6,6)),GOLD if not game.run.supplies.has(id) else MINT)
	if game.room_id<0:
		var view := Rect2(rect.position+((p-C.SCREEN*0.5)/C.SCALE-start)*ratio,C.SCREEN/C.SCALE*ratio)
		draw_rect(view.intersection(rect),Color("ffffdca1"),false,1.2,true)
	_dot(rect.position+(p/C.SCALE-start)*ratio)
	slots.append({"id":"map","rect":rect.grow(6)})

func _dot(pos: Vector2) -> void:
	draw_circle(pos,10+1.5*sin(time*5),Color("193549"))
	draw_circle(pos,7.5,Color.WHITE)
	draw_circle(pos,5,Color("00ade8"))

func _map() -> void:
	draw_rect(FRAME,Color("0b2527f9"))
	_text("四桥河谷",33,49,32,GOLD)
	_text("深绿地名是街区，数字是可以进去的房子",249,45,18,MINT)
	_box(TOWN_RECT.grow(5))
	draw_texture_rect(Art.TOWN,TOWN_RECT,false)
	var ratio := TOWN_RECT.size/C.MAP_IMAGE
	var start := TOWN_RECT.position
	if game.room_id<0 and game.guide.size()>1:
		var line := PackedVector2Array()
		for j in range(0,game.guide.size(),3):
			line.append(start+game.guide[j]/C.SCALE*ratio)
		if line.size()>1:
			draw_polyline(line,INK,6,true)
			draw_polyline(line,GOLD,3,true)
	var preview := int(hover.trim_prefix("mark")) if hover.begins_with("mark") else map_id
	for i in 30:
		var home := i>=12
		var p := C.door(i-12) if home else C.zone(i)
		if i==10:
			p=C.world(537,655)
		if i==11:
			p=C.world(710,951)
		var pos := start+p/C.SCALE*ratio
		var label := str(i-11) if home else str(C.ZONES[i][0])
		var w := 28 if home else 79
		var box := Rect2(pos-Vector2(w/2.0,14),Vector2(w,28))
		var marked := preview==i
		var done := game.run.supplies.has(i-12) if home else game.run.lights.has(i)
		if i==0: done=game.run.is_key
		if i==9: done=game.run.is_fair
		if i==11: done=game.run.is_boss
		var color := GOLD if home else INK
		if done: color=MINT
		if marked: color=Color("c34727")
		_box(box,color,14 if home else 7,PAPER if marked else Color("513616"))
		_text(label,pos.x,pos.y+6,15,INK if (done or home) and not marked else PAPER,true)
		slots.append({"id":"mark"+str(i),"rect":box})
	var player := C.door(game.room_id) if game.room_id>=0 else game.fight.hero.pos
	_dot(start+player/C.SCALE*ratio)
	var home := preview>=12
	var point: Array = C.HOUSES[preview-12] if home else C.ZONES[preview]
	_text("房屋 "+str(preview-11) if home else "街区",964,99,18,MINT)
	_text(point[0],964,139,28,GOLD)
	var desc: String = point[3]
	if home:
		if preview==29:
			desc="打败大脚怪后，从站台门上车"
		else:
			desc=("已拿到" if game.run.supplies.has(preview-12) else "可以找到")+point[3]
	for j in range(0,desc.length(),10):
		_text(desc.substr(j,10),964,176+25*(j/10),18)
	_text("点亮小镇",964,274,23,GOLD)
	var names := ["金钥匙","双风车田","钟楼高台","双轮工坊","星灯乐园","大脚怪"]
	var found := [game.run.is_key,game.run.lights.has(4),game.run.lights.has(5),game.run.lights.has(7),game.run.is_fair,game.run.is_boss]
	for j in 6:
		var pos := Vector2(972,308+34*j)
		draw_circle(pos,7,MINT if found[j] else Color("466662"))
		_text(names[j],993,pos.y+6,19,MINT if found[j] else PAPER)
	_text("走进房子找补给",964,531,18,MINT)
	_text("已经拿到 %d 份" % game.run.supplies.size(),964,559,18)
	_button("follow","跟随任务",Rect2(959,581,186,45))
	_button("play","回到游戏",Rect2(959,636,186,43),true)
	_text(_key("点击地点，或用方向键选择后按回车。J 跟随任务，蓝点是你。","十字键选择，A 标记路线，X 跟随任务，B 返回。蓝点是你。"),30,715,20)

func _modal() -> void:
	if mode=="help" or mode=="replace":
		_backdrop()
	draw_rect(FRAME,Color("0819189f"))
	if mode=="help":
		_box(Rect2(215,69,770,610),Color("103530f7"),22)
		_text("赶上末班车",600,141,38,GOLD,true)
		var lines := ["去喷泉集市打败铁锅怪，捡起金钥匙。",
			"去风车、钟楼和水车开电箱，先去哪儿都行。",
			"三座电站都亮了，去乐园开灯，再到车站打大脚怪。",
			"走近门口按 E 进屋。家具挡路，僵尸也会跟进来。",
			"方向键或 WASD 走，按住 Shift 跑，按住 J 连续攻击。",
			"按 K 看范围，再按 K 放大招。按 Esc 取消或暂停。",
			"M 看地图。鼠标左键点地走，右键按住连续攻击。",
			"手柄左摇杆走，X 攻击，Y 大招，A 互动，B 取消。"]
		for j in lines.size():
			_text(lines[j],600,201+j*48,22,MINT if j<3 else PAPER,true)
		_button("back","知道了",Rect2(475,585,250,57),true)
		return
	_box(Rect2(344,109,512,532),Color("0f302ef5"),24)
	if mode=="replace":
		_text("开始新的冒险？",600,208,36,GOLD,true)
		_text("出发后，原来的进度会被替换。",600,287,22,PAPER,true)
		_button("choose","先返回",Rect2(441,365,318,62))
		_button("start","重新出发",Rect2(441,461,318,62))
		return
	var title := "休息一下" if mode=="pause" else "再试一次"
	_text(title,600,184,40,GOLD,true)
	_text("用时 %s     击败 %d 只     亮灯 %d / 3" % [clock(game.run.elapsed),game.run.kills,game.run.lights.size()],600,234,21,MINT,true)
	if mode=="pause":
		_button("play","继续",Rect2(451,279,298,55),true)
		_button("map","全镇地图",Rect2(451,350,298,55))
		_button("mute","打开声音" if is_muted else "关闭声音",Rect2(451,421,298,55))
		_button("home","保存并返回首页",Rect2(451,492,298,55))
		_text("下次从"+C.ZONES[game.run.last][0]+"开始，未打完的波次重来",600,595,18,PAPER,true)
	elif mode=="lost":
		_text("回到"+C.ZONES[game.run.last][0]+"，恢复全部生命。",600,306,23,PAPER,true)
		_text("拿到的钥匙和点亮的灯都还在。",600,349,21,PAPER,true)
		_button("retry","继续冒险",Rect2(451,417,298,55),true)
		_button("home","返回首页",Rect2(451,494,298,55))

func _end_card() -> void:
	_backdrop(ending)
	_box(Rect2(48,81,422,588),Color("0c2d2bf2"),27)
	_box(Rect2(59,92,400,566),Color.TRANSPARENT,21,Color("d6c98796"))
	_text("赶上末班车了！",263,187,44,GOLD,true)
	_text("全家一起坐上了回家的火车",259,235,21,PAPER,true)
	draw_line(Vector2(117,267),Vector2(401,267),EDGE,1.5)
	_text(game.run.hero().name+"    "+clock(game.run.elapsed),259,328,32,PAPER,true)
	_text("点亮 %d 座电站    击败 %d 只" % [game.run.lights.size(),game.run.kills],259,384,22,MINT,true)
	_text("找到 %d 份物资    重试 %d 次" % [game.run.supplies.size(),game.run.retries],259,429,22,MINT,true)
	_button("new","再来一局",Rect2(111,492,296,56),true)
	_button("home","返回首页",Rect2(111,566,296,53))
