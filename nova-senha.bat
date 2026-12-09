@echo off
chcp 65001 >nul
cd /d "%~dp0"
call .venv\Scripts\activate.bat
set /p LOGIN=Login do usuario (ex.: admin): 
python -m camwatch nova-senha %LOGIN%
pause
