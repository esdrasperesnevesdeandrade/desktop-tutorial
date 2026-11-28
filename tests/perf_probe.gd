extends Node
## Sonda de desempenho: mede, em pontos fixos da UPA, chamadas de desenho,
## objetos e primitivas por quadro, memória e tempo de quadro.
## Uso: godot --path . res://tests/perf_probe.tscn  (requer renderização)
## Saída: tests/results/desempenho.json
## ATENÇÃO: o FPS só é significativo em hardware real com GPU.

const POINTS := [
	["fachada", Vector3(10, 0, 38.5), 0.0],
	["recepcao", Vector3(14.6, 0, 25.4), -35.0],
	["corredor", Vector3(1.2, 0, 14.5), 90.0],
	["sala_vermelha", Vector3(38.8, 0, 12.3), -35.0],
]


func _ready() -> void:
	get_tree().current_scene = null
	_run.call_deferred()


func _run() -> void:
	GameState.shift_kind = "diurno"
	GameState.shift_running = true
	var results := {}
	var t0 := Time.get_ticks_msec()
	var level: Node = load("res://scenes/hospitals/upa_caruaru.tscn").instantiate()
	get_tree().root.add_child(level)
	await get_tree().process_frame
	results["carregamento_nivel_ms"] = Time.get_ticks_msec() - t0
	results["construtor"] = level.builder.stats
	var player: Player = level.player
	player.input_enabled = false
	for preset in [0, 2, 3]:
		Settings.set_preset(preset)
		for p in POINTS:
			player.global_position = p[1] + Vector3(0, 0.02, 0)
			player.set_look(deg_to_rad(-float(p[2])), 0.0)
			for i in 20:
				await get_tree().process_frame
			var frames := 30
			var t1 := Time.get_ticks_usec()
			var dc := 0.0
			var obj := 0.0
			var prim := 0.0
			for i in frames:
				await get_tree().process_frame
				dc += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
				obj += Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME)
				prim += Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)
			var ms := (Time.get_ticks_usec() - t1) / 1000.0 / frames
			var key := "%s_%s" % [Settings.PRESETS[preset], p[0]]
			results[key] = {"draw_calls": roundi(dc / frames), "objetos": roundi(obj / frames),
				"primitivas": roundi(prim / frames), "ms_por_quadro_render_software": snappedf(ms, 0.1)}
			print(key, " ", results[key])
	results["memoria_estatica_mb"] = snappedf(Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0, 0.1)
	results["memoria_video_mb"] = snappedf(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0, 0.1)
	results["renderizador"] = RenderingServer.get_video_adapter_name() + " / " + RenderingServer.get_video_adapter_api_version()
	results["aviso"] = "Tempos medidos com renderização por software (CPU). Não representam desempenho em GPU."
	var f := FileAccess.open("res://tests/results/desempenho.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(results, "  "))
	f.close()
	print("desempenho gravado")
	GameState.quit_game(0)
