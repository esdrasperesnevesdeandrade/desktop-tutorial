@echo off
rem Roda o guarda-volumes escondido, com acesso pela rede e cadeado (HTTPS).
rem Nao abra este arquivo direto: use o instalar-inicializacao.bat. Para parar: parar.bat
cd /d "%~dp0"
if not exist dados mkdir dados
if exist dados\parar.flag del dados\parar.flag
set HOST=0.0.0.0
set HTTPS=1
set LOG=dados\servidor.log
if not exist node_modules\oracledb call npm install --omit=dev --no-audit --no-fund >> "%LOG%" 2>&1
:loop
if exist "%LOG%" for %%A in ("%LOG%") do if %%~zA GTR 5000000 move /y "%LOG%" "dados\servidor-anterior.log" >nul
echo. >> "%LOG%"
echo ===== %date% %time% iniciando ===== >> "%LOG%"
node server.js >> "%LOG%" 2>&1
if exist dados\parar.flag (del dados\parar.flag & exit /b)
rem Se o sistema cair, volta sozinho depois de 10 segundos
echo ===== %date% %time% parou, reiniciando em 10s ===== >> "%LOG%"
ping -n 11 127.0.0.1 >nul
if exist dados\parar.flag (del dados\parar.flag & exit /b)
goto loop
