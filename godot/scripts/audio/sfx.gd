extends Node
## 项目自有合成音效。明确不包含 FC《忍者龙剑传》或 Tecmo 素材。

const CLIPS := {
	"jump": "res://assets/audio/jump.wav",
	"land": "res://assets/audio/land.wav",
	"slash": "res://assets/audio/slash.wav",
	"crescent": "res://assets/audio/crescent.wav",
	"boomerang": "res://assets/audio/boomerang.wav",
	"hit": "res://assets/audio/hit.wav",
	"collect": "res://assets/audio/collect.wav",
	"hurt": "res://assets/audio/hurt.wav",
	"ui": "res://assets/audio/ui.wav",
	"door": "res://assets/audio/door.wav",
}

var _players: Array[AudioStreamPlayer] = []
var _streams: Dictionary = {}


func _ready() -> void:
	for key in CLIPS.keys():
		if ResourceLoader.exists(CLIPS[key]):
			_streams[key] = load(CLIPS[key])
	for i in 8:
		var player := AudioStreamPlayer.new()
		player.bus = "Master"
		add_child(player)
		_players.append(player)


func play(clip: String, pitch: float = 1.0, volume_db: float = 0.0) -> void:
	if not _streams.has(clip):
		return
	for player in _players:
		if not player.playing:
			player.stream = _streams[clip]
			player.pitch_scale = pitch
			player.volume_db = volume_db
			player.play()
			return
	_players[0].stream = _streams[clip]
	_players[0].pitch_scale = pitch
	_players[0].volume_db = volume_db
	_players[0].play()
