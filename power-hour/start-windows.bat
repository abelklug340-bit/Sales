@echo off
setlocal
cd /d "%~dp0.."
set PYTHONIOENCODING=utf-8
where py >nul 2>nul
if errorlevel 1 (
  echo Python is not installed. Install Python 3.12 from https://www.python.org/downloads/
  echo and tick "Add python.exe to PATH" during setup. Then run this again.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  echo First run: installing the robot simulator and voice. This takes a few minutes...
  py -3.12 -m venv .venv 2>nul || py -3 -m venv .venv
  ".venv\Scripts\python.exe" -m pip install --upgrade pip
  ".venv\Scripts\python.exe" -m pip install -r power-hour\requirements.txt
  if errorlevel 1 (
    echo Install failed. Scroll up for the error.
    pause
    exit /b 1
  )
)
if not exist "power-hour\.env" (
  copy "power-hour\.env.example" "power-hour\.env" >nul
  echo Paste your OpenAI key after OPENAI_API_KEY= in the Notepad window, save, close it, and run this again.
  echo No key? Just close Notepad and run this again: it works with number keys instead of voice.
  notepad "power-hour\.env"
  exit /b 0
)
start "Reachy simulator" ".venv\Scripts\reachy-mini-daemon.exe" --sim
".venv\Scripts\python.exe" power-hour\power_hour.py --voice
pause
