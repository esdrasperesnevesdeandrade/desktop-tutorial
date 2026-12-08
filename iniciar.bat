@echo off
title Guarda-volumes (porta 3001)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nao encontrado. Instale em https://nodejs.org e tente de novo. & pause & exit /b 1)
rem Encerra uma versao anterior do guarda-volumes que ainda esteja na porta 3001 (so se for Node)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":3001 .*LISTENING"') do (
  tasklist /fi "pid eq %%p" | find /i "node.exe" >nul && (
    echo Encerrando versao anterior na porta 3001 ^(processo %%p^)...
    taskkill /pid %%p /f >nul
    timeout /t 1 /nobreak >nul
  )
)
if not exist node_modules\oracledb (echo Instalando o driver do MV... & call npm install --omit=dev --no-audit --no-fund)
start "" http://localhost:3001
node server.js
pause
