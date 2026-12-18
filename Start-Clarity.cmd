@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || py -3.11 -m venv .venv || goto fail
)
if not exist ".venv\clarity-compute-ready" (
  ".venv\Scripts\python.exe" -m pip install -r local\models.txt || goto fail
  type nul > ".venv\clarity-compute-ready"
)
if not exist "vendor\pdf.min.mjs" (
  call npm ci --ignore-scripts --no-audit --no-fund || goto fail
  call npm run build || goto fail
)
echo Open http://127.0.0.1:8765 in your browser after the server starts.
".venv\Scripts\python.exe" local\server.py
if errorlevel 1 goto fail
exit /b 0
:fail
echo Setup stopped. Check Python 3.12 or 3.11, Node 22 or 24, your connection and free disk space.
pause
exit /b 1
