@echo off
title Guarda-volumes (porta 3001)
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nao encontrado. Instale em https://nodejs.org e tente de novo. & pause & exit /b 1)
start "" http://localhost:3001
node server.js
pause
