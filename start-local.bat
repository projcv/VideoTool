@echo off
setlocal
cd /d "%~dp0"

title Cartoon Studio (RenderVidTool)

if not exist "node_modules\" (
  echo [1/3] Chua thay node_modules. Dang cai dat dependencies...
  call npm install --legacy-peer-deps
  if errorlevel 1 (
    echo [ERROR] Cai dat npm that bai.
    pause
    exit /b 1
  )
)

if not exist "services\tts\.venv\Scripts\python.exe" (
  echo [WARN] Chua thay moi truong Python TTS tai services\tts\.venv
  echo        He thong van chay nhung se dung Gemini TTS neu co API key.
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo [INFO] Da tao tep .env tu .env.example
  )
)

echo.
echo Dang khoi dong Cartoon Studio tai http://localhost:3000
echo (VieNeu-TTS Local tu dong chay kem tai http://127.0.0.1:8000)
echo Nhan Ctrl+C de dung chuong trinh.
echo.

start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run dev
