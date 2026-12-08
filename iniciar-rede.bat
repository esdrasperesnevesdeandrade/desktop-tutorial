@echo off
rem Inicia o guarda-volumes aceitando acesso de outros computadores da rede local, com cadeado (HTTPS).
rem Na primeira vez, rode tambem o liberar-firewall.bat (uma vez so).
rem Em cada outro PC, abra http://IP-DESTE-PC:3001 uma vez e instale o cadeado (ou rode o instalar-certificado.bat).
set HOST=0.0.0.0
set HTTPS=1
call "%~dp0iniciar.bat"
