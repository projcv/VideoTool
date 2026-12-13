@echo off
cd /d "%~dp0"
set "VIENEU_PY=d:\01. Code\03. TTS Tool\VieNeu-TTS\.venv\Scripts\python.exe"
if not exist "%VIENEU_PY%" (
  echo [ERROR] Khong tim thay Python venv cua VieNeu-TTS tai: %VIENEU_PY%
  pause
  exit /b 1
)
echo Dang khoi dong VieNeu-TTS Local Bridge tai http://127.0.0.1:8000 ...
"%VIENEU_PY%" -m uvicorn services.tts.app:app --host 127.0.0.1 --port 8000
