@echo off
cd /d "%~dp0"
echo Iniciando AcompanhaHMP (modo diagnostico)...
echo Se aparecer erro, tire uma foto e envie ao desenvolvedor.
echo Feche esta janela para parar o sistema.
node servidor.mjs
pause
