' Inicia o guarda-volumes sem janela (usado pela inicializacao do Windows).
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
pasta = fs.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = pasta
sh.Run "cmd /c """"" & pasta & "\rodar-oculto.bat""""", 0, False
