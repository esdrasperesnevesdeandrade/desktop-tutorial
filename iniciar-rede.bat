@echo off
rem Inicia o guarda-volumes aceitando acesso de outros computadores da rede local.
rem Na primeira vez, rode tambem o liberar-firewall.bat (uma vez so).
set HOST=0.0.0.0
call "%~dp0iniciar.bat"
