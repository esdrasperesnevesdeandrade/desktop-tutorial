@echo off
title Diagnostico do MV - Guarda-volumes
cd /d "%~dp0"
echo === Diagnostico da conexao com o MV ===
echo.
where node >nul 2>nul || (echo Node.js nao encontrado. Instale em https://nodejs.org & pause & exit /b 1)
if not exist node_modules\oracledb (echo Driver do Oracle nao instalado. Instalando... & call npm install --omit=dev --no-audit --no-fund)
node server.js --testar-mv
echo.
echo Tire uma foto desta tela e envie. A senha NAO aparece aqui.
pause
