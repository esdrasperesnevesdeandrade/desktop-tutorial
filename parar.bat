@echo off
rem Para o guarda-volumes (inclusive o que roda escondido).
cd /d "%~dp0"
if not exist dados mkdir dados
echo parar> dados\parar.flag
set ACHOU=
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":3001 .*LISTENING"') do (
  tasklist /fi "pid eq %%p" | find /i "node.exe" >nul && (taskkill /pid %%p /f >nul & set ACHOU=1)
)
if defined ACHOU (echo Guarda-volumes parado.) else (echo O guarda-volumes nao estava rodando.)
if /i not "%~1"=="silencioso" timeout /t 3 >nul
