extends Interactable
## Cardioversor/desfibrilador: máquina de estados de manuseio do aparelho.
## DESLIGADO → LIGADO → CARREGANDO → PRONTO → (choque) → LIGADO
## Sem paciente conectado nesta fase: serve para treinar o fluxo do aparelho.

enum S { DESLIGADO, LIGADO, CARREGANDO, PRONTO }

const SHADER := preload("res://assets/shaders/monitor_ecg.gdshader")

var state: S = S.DESLIGADO
var energy_j := 200
var shocks := 0
var _mat: ShaderMaterial
var _t := 0.0
var _label: Label3D
var _flash: OmniLight3D
var _ready_player: AudioStreamPlayer3D


func _setup() -> void:
	_mat = ShaderMaterial.new()
	_mat.shader = SHADER
	_mat.set_shader_parameter("trace_width", 1.0)
	_mat.set_shader_parameter("rhythm", 2)
	var q := make_screen_quad("screen", _mat)
	if q:
		_label = Label3D.new()
		_label.font_size = 28
		_label.pixel_size = 0.0004
		_label.shaded = false
		_label.modulate = Color(1, 0.95, 0.3)
		_label.position = q.position + Vector3(0, -(q.mesh as QuadMesh).size.y * 0.38, 0.002)
		add_child(_label)
	_flash = OmniLight3D.new()
	_flash.light_color = Color(0.7, 0.8, 1.0)
	_flash.omni_range = 3.0
	_flash.light_energy = 0.0
	_flash.position = Vector3(0, 0.4, 0)
	add_child(_flash)
	_refresh()


func _process(delta: float) -> void:
	if state != S.DESLIGADO:
		_t += delta
		_mat.set_shader_parameter("sim_time", _t)


func _use_label() -> String:
	match state:
		S.DESLIGADO: return "Ligar"
		S.LIGADO: return "Carregar %d J" % energy_j
		S.CARREGANDO: return "Carregando…"
		S.PRONTO: return "CHOQUE"
	return ""


func use(_player: Node) -> void:
	match state:
		S.DESLIGADO:
			state = S.LIGADO
			Audio.play_3d("clique", self, -4.0)
		S.LIGADO:
			state = S.CARREGANDO
			Audio.play_3d("desfibrilador_carga", self, -4.0)
			get_tree().create_timer(2.2).timeout.connect(_on_charged)
		S.PRONTO:
			_shock()
	_refresh()


func interact(_player: Node) -> void:
	if state == S.LIGADO or state == S.PRONTO:
		# E desarma/desliga com segurança
		if state == S.PRONTO:
			state = S.LIGADO
			toast("Carga descarregada internamente (desarmado).")
		else:
			state = S.DESLIGADO
		_stop_ready_tone()
		_refresh()
		return
	show_info("Estado: %s · Energia selecionada: %d J · Choques aplicados: %d\n[i]Treino de manuseio do equipamento; nenhum paciente conectado. Protocolos clínicos dependem de conteúdo revisado (CLINICAL_VALIDATION.md).[/i]" % [S.keys()[state], energy_j, shocks])


func _primary_label() -> String:
	match state:
		S.LIGADO: return "Desligar"
		S.PRONTO: return "Desarmar"
	return "Examinar"


func _on_charged() -> void:
	if state != S.CARREGANDO:
		return
	state = S.PRONTO
	_ready_player = Audio.play_3d("desfibrilador_pronto", self, -8.0)
	_refresh()


func _shock() -> void:
	_stop_ready_tone()
	state = S.LIGADO
	shocks += 1
	Audio.play_3d("desfibrilador_choque", self, 0.0)
	var tw := create_tween()
	_flash.light_energy = 6.0
	tw.tween_property(_flash, "light_energy", 0.0, 0.35)
	toast("Choque de %d J aplicado (demonstração, sem paciente). Afaste-se do leito antes de cada choque." % energy_j, "aviso")


func _stop_ready_tone() -> void:
	if is_instance_valid(_ready_player):
		_ready_player.stop()
		_ready_player.queue_free()


func _refresh() -> void:
	_mat.set_shader_parameter("powered", 0.0 if state == S.DESLIGADO else 1.0)
	_mat.set_shader_parameter("alarm", 1.0 if state == S.PRONTO else 0.0)
	if _label:
		_label.visible = state != S.DESLIGADO
		_label.text = {S.LIGADO: "%d J" % energy_j, S.CARREGANDO: "CARREGANDO", S.PRONTO: "PRONTO %d J" % energy_j}.get(state, "")
