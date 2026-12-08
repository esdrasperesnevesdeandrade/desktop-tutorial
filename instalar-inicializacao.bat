@echo off
chcp 65001 >nul
title Guarda-volumes - iniciar junto com o Windows
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nao encontrado. Instale em https://nodejs.org e tente de novo. & pause & exit /b 1)
if not exist node_modules\oracledb (echo Instalando o driver do MV... & call npm install --omit=dev --no-audit --no-fund)

echo Configurando o guarda-volumes para iniciar escondido quando o Windows ligar...
set "VBS=%~dp0servidor-oculto.vbs"
set "PASTA=%~dp0"
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut([Environment]::GetFolderPath('Startup')+'\Guarda-volumes.lnk'); $s.TargetPath='wscript.exe'; $s.Arguments=[char]34+$env:VBS+[char]34; $s.WorkingDirectory=$env:PASTA; $s.Description='Guarda-volumes (servidor)'; $s.Save(); $d=[Environment]::GetFolderPath('Desktop')+'\Guarda-volumes.url'; Set-Content -Path $d -Value \"[InternetShortcut]`r`nURL=https://localhost:3001/\""
if errorlevel 1 (echo Nao consegui criar o atalho de inicializacao. & pause & exit /b 1)

rem Para a versao que estiver aberta (janela preta ou escondida) e inicia a escondida
call parar.bat silencioso >nul
ping -n 3 127.0.0.1 >nul
if exist dados\parar.flag del dados\parar.flag
wscript "%VBS%"
echo Iniciando...
ping -n 8 127.0.0.1 >nul

echo.
echo ============================================================
echo  Pronto! O guarda-volumes agora roda ESCONDIDO e inicia
echo  sozinho sempre que alguem entrar no Windows deste PC.
echo.
echo  - Neste PC: use o atalho "Guarda-volumes" na Area de Trabalho
echo    (https://localhost:3001)
echo  - Outros PCs da rede:
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { '      https://' + $_.IPAddress + ':3001' }"
echo  - Para parar: parar.bat   ^|  Para desfazer: remover-inicializacao.bat
echo  - Registro (log): dados\servidor.log
echo ============================================================
echo.
echo Se for a primeira vez com cadeado, o Windows pode perguntar se
echo confia no certificado "Guarda-volumes": clique em SIM.
echo Lembre de rodar o liberar-firewall.bat uma vez, se ainda nao rodou.
start "" https://localhost:3001/
pause
