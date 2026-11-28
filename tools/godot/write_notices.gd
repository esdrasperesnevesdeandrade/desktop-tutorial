extends SceneTree
## Gera o arquivo de avisos de licença do Godot e componentes de terceiros
## (exigido pela licença MIT) a partir das informações do próprio motor.
## Uso: godot --headless -s tools/godot/write_notices.gd -- <arquivo_saida>

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	var out := args[0] if args.size() > 0 else "THIRD_PARTY_NOTICES.txt"
	var t := "Plantão PE — Simulador Médico 3D\nAvisos de licença de terceiros\n\n"
	t += "Este jogo usa o Godot Engine (https://godotengine.org).\n\n" + Engine.get_license_text() + "\n\n"
	t += "=== Componentes de terceiros incluídos no Godot Engine ===\n\n"
	for info in Engine.get_copyright_info():
		t += "- %s\n" % info["name"]
		for part in info["parts"]:
			t += "    Arquivos: %s\n    Copyright: %s\n    Licença: %s\n" % [", ".join(part["files"]), "; ".join(part["copyright"]), part["license"]]
	t += "\n=== Textos de licença ===\n\n"
	var lic := Engine.get_license_info()
	for k in lic:
		t += "----- %s -----\n%s\n\n" % [k, lic[k]]
	var f := FileAccess.open(out, FileAccess.WRITE)
	f.store_string(t)
	f.close()
	print("avisos gravados em ", out)
	quit()
