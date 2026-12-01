' Remove o inicio automatico do AcompanhaHMP.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
startup = sh.SpecialFolders("Startup")
atalho = startup & "\AcompanhaHMP.lnk"
If fso.FileExists(atalho) Then fso.DeleteFile atalho
MsgBox "O AcompanhaHMP nao vai mais iniciar com o Windows.", 64, "AcompanhaHMP"
