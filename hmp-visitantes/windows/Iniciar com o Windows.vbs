' Faz o AcompanhaHMP iniciar sozinho quando o Windows liga.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
startup = sh.SpecialFolders("Startup")
Set lnk = sh.CreateShortcut(startup & "\AcompanhaHMP.lnk")
lnk.TargetPath = pasta & "\AcompanhaHMP.vbs"
lnk.WorkingDirectory = pasta
lnk.Description = "AcompanhaHMP"
lnk.Save
MsgBox "Pronto! O AcompanhaHMP vai iniciar junto com o Windows.", 64, "AcompanhaHMP"
