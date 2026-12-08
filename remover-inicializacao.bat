@echo off
title Guarda-volumes - remover da inicializacao
cd /d "%~dp0"
powershell -NoProfile -Command "Remove-Item -ErrorAction SilentlyContinue ([Environment]::GetFolderPath('Startup')+'\Guarda-volumes.lnk')"
call parar.bat silencioso
echo.
echo O guarda-volumes nao inicia mais sozinho com o Windows.
echo Para usar de novo agora, abra o iniciar-rede.bat (ou o instalar-inicializacao.bat).
pause
