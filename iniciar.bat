@echo off
setlocal
cd /d "%~dp0"

set "PY=%~dp0.venv\Scripts\python.exe"
set "PYW=%~dp0.venv\Scripts\pythonw.exe"

if not exist "%PYW%" (
  echo Preparando entorno virtual .venv...
  py -3.13 -m venv .venv 2>nul
  if not exist "%PY%" py -3.12 -m venv .venv 2>nul
  if not exist "%PY%" (
    echo No se encontro Python 3.12/3.13. Instala Python e intenta de nuevo.
    pause
    exit /b 1
  )
)

"%PY%" -c "import fastapi, uvicorn, pydantic, multipart, PIL, pypdfium2, openpyxl" >nul 2>&1
if errorlevel 1 (
  echo Instalando dependencias faltantes...
  "%PY%" -m pip install -r requirements.txt
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

start "" "%PYW%" "%~dp0run_server.py"
endlocal
