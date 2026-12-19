extends Node2D

const Adventure := preload("res://game/adventure.gd")
const Town := preload("res://game/town.gd")
const Journey := preload("res://game/journey.gd")
const C := preload("res://game/catalog.gd")
const Art := preload("res://ui/art.gd")
const World := preload("res://ui/world.gd")
const Hud := preload("res://ui/hud.gd")
const Combat := preload("res://game/combat.gd")

var world := World.new()
var hud := Hud.new()
var game: Adventure
var town: Town
var audio := []
var clips := {}
var music: Array[AudioStreamPlayer] = []
var options_path := "user://options.json"
var save_path := Journey.FILE
var best_path := Journey.BEST
var tapped := false
var is_mouse_fire := false
var is_button_fire := false
var is_transitioning := false
var stick_repeat := 0.0
var goal_walk := PackedVector2Array()
var last_switch := -1
var is_testing := false

func _ready() -> void:
	get_tree().auto_accept_quit=false
	var art := Art.new()
	world.art=art
	hud.art=art
	world.hide()
	add_child(world)
	add_child(hud)
	for j in range(10):
		var player := AudioStreamPlayer.new()
		player.volume_db=-12
		add_child(player)
		audio.append(player)
	for track in ["orchard","hurry"]:
		var tune := AudioStreamPlayer.new()
		tune.stream=load("res://sound/"+track+".mp3")
		tune.volume_db=-70
		add_child(tune)
		music.append(tune)
	var mute = Journey.read(options_path).get("mute",false)
	hud.is_muted=mute is bool and mute
	_home()

func _home() -> void:
	world.hide()
	world.game=null
	game=null
	hud.game=null
	var old := Journey.read(save_path)
	hud.is_bad_save=Journey.exists(save_path) and not Journey.new().restore(old)
	hud.saved={} if hud.is_bad_save else old
	hud.best=Journey.read(best_path)
	if not Journey.valid_seconds(hud.best.get("seconds")):
		hud.best={}
	if hud.is_bad_save:
		hud.error="进度文件打不开。开始新冒险前会再次提醒你。"

	hud.screen("title")

func _save() -> bool:
	if not game:
		return true
	if game.run.is_won and not game.run.record(best_path):
		hud.error="通关成绩未能保存"
		return false
	if not game.run.save(save_path):
		hud.error="保存失败，请检查磁盘空间后重试"
		return false
	game.is_dirty=false
	hud.saved_hint=1.7
	hud.error=""
	return true

func begin(progress: Journey) -> void:
	if not town:
		town=Town.new()
	game=Adventure.new(town,progress)
	hud.game=game
	world.game=game
	world.follow(0,true)
	world.show()
	hud.screen("play")
	goal_walk.clear()
	hud.fade=0.22
	hud.saved_hint=0
	tapped=false
	is_mouse_fire=false

func _sound(key: String) -> void:
	if hud.is_muted or is_testing:
		return
	if not clips.has(key):
		clips[key]=load("res://sound/"+key+".wav")
	for player in audio:
		if not player.playing:
			player.stream=clips[key]
			player.play()
			return

func _mix_music(dt: float) -> void:
	if is_testing:
		return
	var current := -1
	if not hud.is_muted and hud.mode=="play":
		current=1 if game.stage>=0 and not game.is_paused_wave else 0
	for i in music.size():
		var track := music[i]
		if i==current and not track.playing:
			track.play()
		if track.playing:
			var volume := 0.14 if i==current else 0.0
			track.volume_linear=move_toward(track.volume_linear,volume,dt*0.18)
			if track.volume_linear<=0.0005:
				track.stop()

func _activate(command: String) -> void:
	if command=="" or is_transitioning:
		return
	is_transitioning=true
	var before := hud.mode
	_execute(command)
	is_transitioning=false
	if before!=hud.mode:
		is_mouse_fire=false
		is_button_fire=false
		tapped=false
		last_switch=Engine.get_process_frames()
		_sound("tower-chime" if command=="start" else "block")

func _execute(command: String) -> void:
	match command:
		"quit": _exit()
		"back": _home()
		"home":
			if _save():
				_home()
		"continue":
			var saved := Journey.new()
			if saved.restore(hud.saved):
				begin(saved)
			else:
				hud.error="无法继续，上次进度读取失败"
		"help": hud.screen("help")
		"new","choose":
			hud.error=""
			hud.screen("choose")
		"go":
			if Journey.exists(save_path):
				hud.screen("replace")
			else:
				_execute("start")
		"start":
			var fresh := Journey.new()
			fresh.hero_id=hud.selection
			if fresh.save(save_path):
				begin(fresh)
			else:
				hud.error="还不能保存进度，请检查磁盘空间"
		"play":
			hud.screen("play")
		"retry":
			game.retry()
			hud.screen("play")
			world.follow(0,true)
			goal_walk.clear()
		"map","pause":
			if game:
				hud.screen(command)
		"mute":
			hud.is_muted=not hud.is_muted
			if hud.is_muted:
				for player in audio+music:
					player.stop()
			if not Journey.write(options_path,{"mute":hud.is_muted}):
				hud.error="声音设置未能保存"
		"cast":
			if game and hud.mode=="play":
				game.fight.cast()
		"follow":
			game.select_goal()
			hud.screen("play")
		"interact": _interact()
		_:
			if command.begins_with("hero"):
				hud.selection=int(command.trim_prefix("hero"))
				hud.cursor=hud.selection
				_sound("block")
			elif command.begins_with("mark"):
				var index := int(command.trim_prefix("mark"))
				game.set_goal(index-12 if index>=12 else index,index>=12)
				game.message("已标记 "+game.target_name() if game.room_id<0 else "出门后跟随金色路标")
				hud.screen("play")

func _exit() -> void:
	if _save():
		get_tree().quit()
	elif game:
		hud.screen("pause")

func _notification(what: int) -> void:
	if what==NOTIFICATION_WM_CLOSE_REQUEST and is_node_ready():
		_exit()
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT and is_node_ready() and not is_testing:
		is_mouse_fire=false
		is_button_fire=false
		tapped=false
		if hud.mode=="play":
			hud.screen("pause")
			_save()

func _cancel() -> void:
	match hud.mode:
		"play":
			if game.fight.is_aiming:
				game.fight.cancel()
			else:
				_activate("pause")
		"map","pause": _activate("play")
		"choose","help": _activate("back")
		"replace": _activate("choose")

func _pad_axis() -> Vector2:
	var pads := Input.get_connected_joypads()
	if pads.is_empty():
		return Vector2.ZERO
	var v := Vector2(Input.get_joy_axis(pads[0],JOY_AXIS_LEFT_X),Input.get_joy_axis(pads[0],JOY_AXIS_LEFT_Y))
	return v.limit_length() if v.length()>0.20 else Vector2.ZERO

func _pressed(button: int) -> bool:
	for pad in Input.get_connected_joypads():
		if Input.is_joy_button_pressed(pad,button):
			return true
	return false

func _move(dt: float, fire: bool, sprint: bool) -> Vector2:
	var v := _pad_axis()
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT) or _pressed(JOY_BUTTON_DPAD_LEFT): v.x-=1
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT) or _pressed(JOY_BUTTON_DPAD_RIGHT): v.x+=1
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP) or _pressed(JOY_BUTTON_DPAD_UP): v.y-=1
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN) or _pressed(JOY_BUTTON_DPAD_DOWN): v.y+=1
	if not v.is_zero_approx():
		goal_walk.clear()
		return v.limit_length()
	if not goal_walk.is_empty():
		var delta := game.fight.map.steer(game.fight.hero.pos,goal_walk)
		return (delta/Combat.STRIDE/game.fight.stride_length(dt,fire,sprint)).limit_length()
	return Vector2.ZERO

func _interact() -> void:
	goal_walk.clear()
	game.interact()
	for key in game.fight.sounds:
		_sound(key)
	game.fight.sounds.clear()
	world.follow(0.01)
	if game.run.is_won:
		_save()
		hud.screen("win")

func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		hud.hover=hud.at(event.position)
		return
	if event is InputEventMouseButton:
		if event.button_index==MOUSE_BUTTON_RIGHT:
			is_mouse_fire=event.pressed and hud.mode=="play"
		if event.button_index==MOUSE_BUTTON_LEFT:
			is_button_fire=false
			if not event.pressed:
				return
			var command := hud.at(event.position)
			if command=="fire":
				is_button_fire=true
				tapped=true
			elif command!="":
				_activate(command)
			elif hud.mode=="play" and not hud.slots.is_empty():
				var position_on_map: Vector2 = world.camera+event.position
				goal_walk=game.fight.map.path(game.fight.hero.pos,position_on_map)
		return
	if not event.is_pressed() or event.is_echo():
		return
	var key: int = 0
	var btn: int = -1
	if event is InputEventKey:
		key=event.keycode
		hud.is_pad=false
	elif event is InputEventJoypadButton:
		btn=event.button_index
		hud.is_pad=true
	else:
		return
	if key==KEY_F or key==KEY_F11:
		var full := DisplayServer.window_get_mode()==DisplayServer.WINDOW_MODE_FULLSCREEN
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if full else DisplayServer.WINDOW_MODE_FULLSCREEN)
		return
	if key==KEY_ESCAPE or btn==JOY_BUTTON_B or btn==JOY_BUTTON_START:
		_cancel()
		return
	if key==KEY_M or btn==JOY_BUTTON_BACK:
		if hud.mode in ["map","play"]:
			_activate("map" if hud.mode=="play" else "play")
		return
	if hud.mode=="map" and (key==KEY_J or btn==JOY_BUTTON_X):
		_activate("follow")
		return
	if hud.mode=="play":
		if key==KEY_K or btn==JOY_BUTTON_Y:
			_activate("cast")
		elif key==KEY_J or btn==JOY_BUTTON_X:
			tapped=true
		elif key==KEY_E or btn==JOY_BUTTON_A:
			_interact()
		return
	if key in [KEY_ENTER,KEY_KP_ENTER,KEY_SPACE] or btn==JOY_BUTTON_A:
		if last_switch!=Engine.get_process_frames():
			if hud.mode=="choose":
				_activate("go")
			else:
				_activate(hud.selected())
	elif key in [KEY_LEFT,KEY_A] or btn==JOY_BUTTON_DPAD_LEFT:
		hud.navigate(-1,0)
	elif key in [KEY_RIGHT,KEY_D] or btn==JOY_BUTTON_DPAD_RIGHT:
		hud.navigate(1,0)
	elif key in [KEY_UP,KEY_W] or btn==JOY_BUTTON_DPAD_UP:
		hud.navigate(0,-1)
	elif key in [KEY_DOWN,KEY_S] or btn==JOY_BUTTON_DPAD_DOWN:
		hud.navigate(0,1)

func _physics_process(dt: float) -> void:
	_mix_music(dt)
	if hud.mode!="play":
		stick_repeat-=dt
		var stick := _pad_axis()
		if stick_repeat<=0 and stick.length()>0.62:
			hud.is_pad=true
			stick_repeat=0.24
			if absf(stick.x)>absf(stick.y):
				hud.navigate(signi(int(signf(stick.x))),0)
			else:
				hud.navigate(0,signi(int(signf(stick.y))))
		return
	var fire := tapped or Input.is_key_pressed(KEY_J) or _pressed(JOY_BUTTON_X) or is_mouse_fire or is_button_fire
	tapped=false
	var sprint := Input.is_key_pressed(KEY_SHIFT) or _pressed(JOY_BUTTON_RIGHT_SHOULDER)
	game.update(dt,_move(dt,fire,sprint),fire,sprint)
	for key in game.fight.sounds:
		_sound(key)
	game.fight.sounds.clear()
	if game.is_dirty:
		game.is_dirty=false
		_save()
	if game.fight.hero.hp<=0:
		hud.screen("lost")
		_sound("life-lost")
	world.follow(dt)
