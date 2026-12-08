@echo off
chcp 65001 >nul
rem Instala o cadeado (certificado) do Guarda-volumes neste computador. Rode uma vez em cada PC da rede.
setlocal
set /p SERVIDOR=Digite o IP do computador do guarda-volumes (ex.: 192.168.0.10): 
if "%SERVIDOR%"=="" goto :fim
set ARQ=%TEMP%\guarda-volumes-certificado.crt
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -Uri 'http://%SERVIDOR%:3001/certificado.crt' -OutFile '%ARQ%' } catch { exit 1 }"
if errorlevel 1 (
  echo Nao consegui baixar o certificado de http://%SERVIDOR%:3001
  echo Confira o IP, se o sistema esta aberto (iniciar-rede.bat) e se o firewall foi liberado.
  goto :fim
)
echo.
echo O Windows vai perguntar se voce confia no certificado "Guarda-volumes - certificado local". Clique em SIM.
certutil -user -addstore Root "%ARQ%"
if errorlevel 1 ( echo Nao foi instalado. ) else (
  echo.
  echo Pronto! Feche TODAS as janelas do Chrome/Edge e abra: https://%SERVIDOR%:3001
  start "" "https://%SERVIDOR%:3001"
)
:fim
pause
