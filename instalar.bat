@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Instalando o sistema de monitoramento ===
where python >nul 2>nul || (echo Python nao encontrado. Instale em https://www.python.org/downloads/ marcando "Add python.exe to PATH". & pause & exit /b 1)
if not exist .venv python -m venv .venv
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt || (echo Erro ao instalar dependencias. & pause & exit /b 1)
if not exist config.yaml copy config.exemplo.yaml config.yaml
python -m camwatch baixar-modelos
echo.
echo Instalacao concluida. Edite config.yaml e rode iniciar.bat
pause
