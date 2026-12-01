' Para o AcompanhaHMP que esta rodando em segundo plano.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
pidFile = pasta & "\servidor.pid"
If fso.FileExists(pidFile) Then
  pid = fso.OpenTextFile(pidFile, 1).ReadAll
  sh.Run "taskkill /PID " & pid & " /F", 0, True
  MsgBox "AcompanhaHMP foi parado.", 64, "AcompanhaHMP"
Else
  MsgBox "O sistema nao parece estar rodando.", 64, "AcompanhaHMP"
End If
