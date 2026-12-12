extends RefCounted
class_name Worlds
## 九个跳台世界。布局保留横版房间节奏；Godot 侧用简化但可玩的分层地图表达设计。

const LIST := [
	{
		"id": "rainbow",
		"name": "彩虹花园",
		"subtitle": "花开成路",
		"region": "四川盆地",
		"description": "让雨水浇出一条路，在两岸和高渠之间往返。",
		"atlas": Vector2(0.468, 0.48),
		"color": Color(0.71, 0.36, 0.51),
		"side": Color(0.87, 0.71, 0.80),
		"top": Color(0.55, 0.78, 0.42),
		"backdrop": "res://assets/worlds/backdrop-01.webp",
		"seed": 101,
	},
	{
		"id": "family",
		"name": "家人小镇",
		"subtitle": "搭指针敲钟",
		"region": "东部平原",
		"description": "沿屋脊和钟楼换层。",
		"atlas": Vector2(0.747, 0.256),
		"color": Color(0.41, 0.53, 0.31),
		"side": Color(0.76, 0.82, 0.66),
		"top": Color(0.62, 0.72, 0.45),
		"backdrop": "res://assets/worlds/backdrop-02.webp",
		"seed": 202,
	},
	{
		"id": "sweet",
		"name": "甜甜城堡",
		"subtitle": "城堡甜点宴",
		"region": "江南丘陵",
		"description": "按订单取料，把甜点送上宴会桌。",
		"atlas": Vector2(0.678, 0.544),
		"color": Color(0.31, 0.56, 0.67),
		"side": Color(0.71, 0.85, 0.85),
		"top": Color(0.95, 0.72, 0.82),
		"backdrop": "res://assets/worlds/backdrop-03.webp",
		"seed": 303,
	},
	{
		"id": "beach",
		"name": "贝壳海边",
		"subtitle": "潮汐灯塔",
		"region": "东海海岸",
		"description": "乘木筏穿过浅滩，从灯塔内外绕一圈找贝壳。",
		"atlas": Vector2(0.855, 0.604),
		"color": Color(0.74, 0.47, 0.23),
		"side": Color(0.93, 0.83, 0.63),
		"top": Color(0.97, 0.84, 0.49),
		"backdrop": "res://assets/worlds/backdrop-04.webp",
		"seed": 404,
	},
	{
		"id": "meadow",
		"name": "风车草地",
		"subtitle": "借风送信",
		"region": "北方草原",
		"description": "跳进风带，让纸鸢带你飞过草沟。",
		"atlas": Vector2(0.316, 0.24),
		"color": Color(0.54, 0.55, 0.21),
		"side": Color(0.77, 0.86, 0.62),
		"top": Color(0.84, 0.94, 0.72),
		"backdrop": "res://assets/worlds/backdrop-05.webp",
		"seed": 505,
	},
	{
		"id": "snow",
		"name": "雪人乐园",
		"subtitle": "放雪球开道",
		"region": "北方雪山",
		"description": "跟着雪球翻过冰岭，把挡路的蓝冰撞开。",
		"atlas": Vector2(0.544, 0.196),
		"color": Color(0.45, 0.46, 0.73),
		"side": Color(0.74, 0.87, 0.91),
		"top": Color(0.93, 0.97, 1.0),
		"backdrop": "res://assets/worlds/backdrop-06.webp",
		"seed": 606,
	},
	{
		"id": "forest",
		"name": "蘑菇森林",
		"subtitle": "树冠救援",
		"region": "南方雨林",
		"description": "树冠和树根两条线，把猫头鹰宝宝送回巢。",
		"atlas": Vector2(0.325, 0.805),
		"color": Color(0.20, 0.49, 0.45),
		"side": Color(0.72, 0.77, 0.63),
		"top": Color(0.68, 0.84, 0.63),
		"backdrop": "res://assets/worlds/backdrop-07.webp",
		"seed": 707,
	},
	{
		"id": "cartoon",
		"name": "卡通梦工场",
		"subtitle": "玩具列车",
		"region": "玩具山谷",
		"description": "扳岔道、修轨桥，把礼物送往积木镇。",
		"atlas": Vector2(0.65, 0.84),
		"color": Color(0.71, 0.33, 0.42),
		"side": Color(0.86, 0.72, 0.91),
		"top": Color(0.94, 0.71, 0.87),
		"backdrop": "res://assets/worlds/backdrop-08.webp",
		"seed": 808,
	},
	{
		"id": "desert",
		"name": "沙漠绿洲",
		"subtitle": "攀岩寻泉",
		"region": "西部敦煌",
		"description": "贴墙攀爬，钻洞窟，点亮的光柱可以当桥走。",
		"atlas": Vector2(0.18, 0.52),
		"color": Color(0.67, 0.40, 0.25),
		"side": Color(0.91, 0.71, 0.44),
		"top": Color(0.96, 0.80, 0.51),
		"backdrop": "res://assets/worlds/backdrop-09.webp",
		"seed": 909,
	},
]


static func by_id(world_id: String) -> Dictionary:
	for world in LIST:
		if world.id == world_id:
			return world
	return LIST[0]


static func index_of(world_id: String) -> int:
	for i in LIST.size():
		if LIST[i].id == world_id:
			return i
	return 0
