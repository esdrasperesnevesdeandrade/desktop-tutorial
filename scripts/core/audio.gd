extends Node
## Utilitário de áudio: efeitos 2D/3D a partir de assets/audio.

const SFX := {
	"clique": "res://assets/audio/ui/clique.wav",
	"notificacao": "res://assets/audio/ui/notificacao.wav",
	"porta_abrir": "res://assets/audio/sfx/porta_abrir.wav",
	"porta_fechar": "res://assets/audio/sfx/porta_fechar.wav",
	"monitor_bipe": "res://assets/audio/sfx/monitor_bipe.wav",
	"monitor_alarme": "res://assets/audio/sfx/monitor_alarme.wav",
	"desfibrilador_carga": "res://assets/audio/sfx/desfibrilador_carga.wav",
	"desfibrilador_pronto": "res://assets/audio/sfx/desfibrilador_pronto.wav",
	"desfibrilador_choque": "res://assets/audio/sfx/desfibrilador_choque.wav",
}

var _cache: Dictionary = {}


func clear_cache() -> void:
	_cache.clear()


func stream(id: String) -> AudioStream:
	if not _cache.has(id):
		var path: String = SFX.get(id, id)
		_cache[id] = load(path) if ResourceLoader.exists(path) else null
	return _cache[id]


func play_ui(id: String, volume_db: float = -6.0) -> void:
	var s := stream(id)
	if s == null:
		return
	var p := AudioStreamPlayer.new()
	p.stream = s
	p.volume_db = volume_db
	p.process_mode = Node.PROCESS_MODE_ALWAYS
	add_child(p)
	p.play()
	p.finished.connect(p.queue_free)


func play_3d(id: String, at: Node3D, volume_db: float = 0.0, max_distance: float = 20.0) -> AudioStreamPlayer3D:
	var s := stream(id)
	if s == null or at == null or not at.is_inside_tree():
		return null
	var p := AudioStreamPlayer3D.new()
	p.stream = s
	p.volume_db = volume_db
	p.max_distance = max_distance
	p.unit_size = 3.0
	at.add_child(p)
	p.play()
	p.finished.connect(p.queue_free)
	return p
