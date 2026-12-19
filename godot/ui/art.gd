extends RefCounted

const FONT := preload("res://art/story.ttf")
const TOWN := preload("res://art/town.webp")
const Actor := preload("res://game/actor.gd")
const ACTORS := ["sister","dad","mom","little","walker","pot","orange","runner","hopper","brute","drummer"]
const INK := Color("132e30")
const CREAM := Color("fff4d1")
const GOLD := Color("ffda7b")
const DARK := Color("102c2eeb")
var pages := {}
var boxes := {}
var regions := {}
var font := FontVariation.new()

func _init() -> void:
	font.base_font=FONT
	font.variation_embolden=0.32
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://art/atlas.json"))
	for name in layout:
		var folder := "actors" if name in ACTORS else "props"
		pages[name]=load("res://art/"+folder+"/"+name+".webp")
		var cells: Array[Rect2] = []
		for rect in layout[name]:
			cells.append(Rect2(rect[0],rect[1],rect[2],rect[3]))
		regions[name]=cells

func width(text: String, size: int) -> float:
	return font.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x

func label(node: CanvasItem, text: String, p: Vector2, size := 20, color := CREAM, center := false, stroke := 0) -> void:
	if center:
		p.x-=width(text,size)/2.0
	p=p.round()
	if stroke>0:
		node.draw_string_outline(font,p,text,HORIZONTAL_ALIGNMENT_LEFT,-1,size,stroke,INK)
	node.draw_string(font,p,text,HORIZONTAL_ALIGNMENT_LEFT,-1,size,color)

func panel(node: CanvasItem, rect: Rect2, color := DARK, radius := 12.0, edge := Color.TRANSPARENT, line := 1.5) -> void:
	var key := [color,radius,edge,line]
	if not boxes.has(key):
		var style := StyleBoxFlat.new()
		style.bg_color=color
		style.set_corner_radius_all(roundi(radius))
		if edge.a>0:
			style.border_color=edge
			style.set_border_width_all(roundi(line))
		boxes[key]=style
	node.draw_style_box(boxes[key],rect)

func sprite(node: CanvasItem, sheet: String, id: int, foot: Vector2, w: float, tint := Color.WHITE) -> void:
	var rect: Rect2 = regions[sheet][id]
	var span := Vector2(w,w*rect.size.y/rect.size.x)
	node.draw_texture_rect_region(pages[sheet],Rect2(foot-Vector2(span.x/2,span.y),span),rect,tint)

func item(node: CanvasItem, icon: int, pos: Vector2, size: float, angle := 0.0, tint := Color.WHITE) -> void:
	var src: Rect2 = regions.items[icon]
	var span := src.size * size / maxf(src.size.x,src.size.y)
	node.draw_set_transform(pos,angle)
	node.draw_texture_rect_region(pages.items,Rect2(-span/2,span),src,tint)
	node.draw_set_transform(Vector2.ZERO)

func person(node: CanvasItem, actor: Actor, at: Vector2, height: float, tint := Color.WHITE) -> void:
	var sheet := actor.sprite()
	if actor.kind=="pot" and actor.hp<=actor.maximum-38:
		sheet="walker"
	var frame := actor.frame()
	var src: Rect2 = regions[sheet][frame]
	var w := height * src.size.x/src.size.y
	var flip := -1.0 if actor.face.x<0 else 1.0
	node.draw_set_transform(at,0,Vector2(flip,1))
	node.draw_texture_rect_region(pages[sheet],Rect2(-w*0.5,-height,w,height),src,tint)
	node.draw_set_transform(Vector2.ZERO)
	if actor.kind=="door" and actor.expose<=0:
		item(node,13,at+Vector2(flip*height*0.27,-height*0.38),height*0.86,-0.11*flip)
