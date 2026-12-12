@echo off
chcp 65001 >nul
title Campeonato da Torcida
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo O Node.js nao esta instalado.
  echo Baixe a versao LTS em https://nodejs.org , instale e abra este arquivo de novo.
  echo.
  pause
  exit /b
)

if not exist node_modules (
  echo Instalando o necessario pela primeira vez, aguarde...
  call npm install --omit=dev
)

if exist usuario.txt (
  set /p USUARIO=<usuario.txt
) else (
  set /p USUARIO=Digite seu usuario do TikTok, sem o @: 
  call echo %%USUARIO%%>usuario.txt
)

node servidor.mjs %USUARIO%
pause
