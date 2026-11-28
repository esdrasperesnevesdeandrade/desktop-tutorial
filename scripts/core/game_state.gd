extends Node
## Estado global da sessão: plantão atual, relógio, inventário e navegação
## entre cenas. Mantém apenas dados de sessão; a persistência de carreira
## (Fase 4) ficará em scripts/economy/save_system.gd.

signal minute_passed(total_minutes: int)
signal notify(text: String, kind: String)
signal inventory_changed
signal room_changed(room_id: String, room_name: String)

enum Mode { ESTUDANTE, PLANTONISTA }

const MAIN_MENU := "res://scenes/ui/main_menu.tscn"
const LOADING := "res://scenes/ui/loading_screen.tscn"
const DEFAULT_UPA := "res://scenes/hospitals/upa_caruaru.tscn"

## Minutos de jogo por segundo real (12 h de plantão ≈ 12 min reais).
@export var time_scale: float = 1.0

var mode: Mode = Mode.ESTUDANTE
var shift_kind: String = "diurno"          ## "diurno" | "noturno"
var shift_start_minute: int = 7 * 60       ## 07:00
var shift_length_minutes: int = 12 * 60
var shift_running: bool = false
var shift_day: int = 1
var elapsed_minutes: float = 0.0
var _last_whole_minute: int = -1

var current_upa_id: String = "caruaru_estadual"
var current_room_id: String = ""
var current_room_name: String = "Área externa"
var pending_scene: String = ""

var inventory: Array[Dictionary] = []      ## {id, nome, descricao}
var shift_results: Array[Dictionary] = []  ## avaliações dos atendimentos do plantão
var reputation := 0                        ## reputação acumulada (carreira: Fase 4)
var player_busy: bool = false              ## sentado no computador, menus abertos…


func _ready() -> void:
	# Autoteste de fumaça para builds exportadas:
	#   PlantaoPE.exe -- --autoteste
	# Inicia um plantão, aguarda a UPA carregar e encerra com código 0 (ou 1).
	if "--autoteste" in OS.get_cmdline_user_args():
		_smoke_test.call_deferred()


func _smoke_test() -> void:
	print("AUTOTESTE: iniciando plantão…")
	start_new_shift("diurno", Mode.ESTUDANTE)
	var t := 0.0
	while t < 60.0:
		await get_tree().create_timer(0.5).timeout
		t += 0.5
		var cs := get_tree().current_scene
		if cs and cs.scene_file_path == DEFAULT_UPA:
			await get_tree().create_timer(2.0).timeout
			var b = cs.get("builder")
			var d = cs.get("director")
			var cases := MedicalData.all_cases().size()
			var ok: bool = b != null and b.rooms.size() > 0 and b.doors.size() > 0 and b.warnings.is_empty() \
				and d != null and d.staff.size() >= 5 and cases >= 3
			print("AUTOTESTE: UPA carregada em %.1f s — salas=%d portas=%d objetos=%d avisos=%d equipe=%d casos=%d → %s" % [t,
				b.rooms.size(), b.doors.size(), b.props.size(), b.warnings.size(), d.staff.size() if d else 0, cases, "OK" if ok else "FALHA"])
			quit_game(0 if ok else 1)
			return
	print("AUTOTESTE: FALHA — a UPA não carregou em 60 s")
	quit_game(1)


## Encerra o jogo liberando a cena atual e os caches estáticos antes de sair
## (evita objetos vivos no encerramento, que podem derrubar a build release).
func quit_game(code: int = 0) -> void:
	shift_running = false
	get_tree().paused = false
	var cs := get_tree().current_scene
	if cs:
		cs.queue_free()
	for c in get_tree().root.get_children():
		if c != self and c.get_parent() == get_tree().root and not c in [Settings, Audio] and c != cs:
			c.queue_free()
	await get_tree().process_frame
	await get_tree().process_frame
	UPAMaterials.clear_cache()
	UITheme.clear_cache()
	Audio.clear_cache()
	await get_tree().process_frame
	get_tree().quit(code)


func start_new_shift(kind: String = "diurno", m: Mode = Mode.ESTUDANTE, upa_scene: String = DEFAULT_UPA) -> void:
	shift_kind = kind
	mode = m
	shift_start_minute = 7 * 60 if kind == "diurno" else 19 * 60
	elapsed_minutes = 0.0
	_last_whole_minute = -1
	inventory.clear()
	shift_results.clear()
	if has_meta("ultima_higiene_maos"):
		remove_meta("ultima_higiene_maos")
	current_room_id = ""
	current_room_name = "Área externa"
	shift_running = true
	go_to_scene(upa_scene)


func _process(delta: float) -> void:
	if not shift_running or get_tree().paused:
		return
	elapsed_minutes += delta * time_scale
	var whole := int(elapsed_minutes)
	if whole != _last_whole_minute:
		_last_whole_minute = whole
		minute_passed.emit(whole)
		if whole == shift_length_minutes:
			notify.emit("Fim do plantão! Você já pode passar o plantão (avaliação na Fase 2).", "info")


## Minuto do dia (0–1439) do relógio do plantão.
func clock_minute_of_day() -> int:
	return (shift_start_minute + int(elapsed_minutes)) % (24 * 60)


func clock_text() -> String:
	var m := clock_minute_of_day()
	return "%02d:%02d" % [m / 60, m % 60]


func remaining_text() -> String:
	var rem := maxi(0, shift_length_minutes - int(elapsed_minutes))
	return "%dh%02d restantes" % [rem / 60, rem % 60]


func is_night() -> bool:
	var m := clock_minute_of_day()
	return m >= 18 * 60 or m < 5 * 60 + 30


func set_room(room_id: String, room_name: String) -> void:
	if room_id == current_room_id:
		return
	current_room_id = room_id
	current_room_name = room_name
	room_changed.emit(room_id, room_name)


func register_encounter_result(res: Dictionary) -> void:
	shift_results.append(res)
	reputation += int(res.get("reputacao", 0))


func add_item(id: String, nome: String, descricao: String) -> bool:
	for it in inventory:
		if it.id == id:
			return false
	inventory.append({"id": id, "nome": nome, "descricao": descricao})
	inventory_changed.emit()
	notify.emit("%s adicionado ao inventário (TAB)." % nome, "item")
	return true


func has_item(id: String) -> bool:
	for it in inventory:
		if it.id == id:
			return true
	return false


func go_to_scene(path: String) -> void:
	get_tree().paused = false
	pending_scene = path
	get_tree().change_scene_to_file(LOADING)


func return_to_main_menu() -> void:
	shift_running = false
	player_busy = false
	get_tree().paused = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	get_tree().change_scene_to_file(MAIN_MENU)
