@echo off
title Liberar porta 3001 no Firewall do Windows
rem Precisa ser administrador do Windows: se nao for, pede permissao.
net session >nul 2>&1
if errorlevel 1 (
  echo Pedindo permissao de administrador do Windows...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
rem Libera a porta 3001 so para computadores da mesma rede local (localsubnet).
netsh advfirewall firewall delete rule name="Guarda-volumes (porta 3001)" >nul 2>&1
netsh advfirewall firewall add rule name="Guarda-volumes (porta 3001)" dir=in action=allow protocol=TCP localport=3001 remoteip=localsubnet profile=any
if errorlevel 1 (echo Nao consegui criar a regra no firewall. & pause & exit /b 1)
echo.
echo Pronto: porta 3001 liberada para computadores da rede local.
echo Agora inicie o sistema pelo iniciar-rede.bat.
echo.
echo Enderecos deste computador (use o IPv4 da rede do hospital):
ipconfig | findstr /i "IPv4"
echo.
pause
