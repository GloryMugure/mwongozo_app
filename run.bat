@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Creating local Python environment...
  python -m venv .venv
  if errorlevel 1 goto :error
)
call ".venv\Scripts\activate.bat"
echo Installing requirements...
python -m pip install -r requirements.txt
if errorlevel 1 goto :error
echo Starting Mwongozo at http://127.0.0.1:5000
python app.py
goto :eof
:error
echo Setup failed. Check that Python is installed and try again.
pause
