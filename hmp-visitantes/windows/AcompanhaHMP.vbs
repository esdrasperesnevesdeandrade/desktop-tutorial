' AcompanhaHMP - inicia o servidor em segundo plano, sem janela preta.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = pasta
' 0 = janela oculta ; False = nao espera terminar
sh.Run "node servidor.mjs", 0, False
' Abre o navegador no sistema
WScript.Sleep 1500
sh.Run "http://localhost:3000", 1, False
