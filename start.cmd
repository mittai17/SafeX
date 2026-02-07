@echo off
echo Starting CyberGuard SaaS Platform...

if exist .env (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if not "%%A"=="" set %%A=%%B
  )
)

if not exist "backend\\venv" (
  echo Creating Python virtual environment...
  python -m venv backend\\venv
  backend\\venv\\Scripts\\pip.exe install -r backend\\requirements.txt
)

echo Starting Backend Server (Port 8000)...
start "" backend\\venv\\Scripts\\uvicorn.exe backend.app.main:app --reload --host 127.0.0.1 --port 8000

echo Starting Frontend Client (Port 3000)...
start "" /D frontend npm run dev -- --hostname 127.0.0.1 --port 3000

echo Platform is running!
echo Dashboard: http://localhost:3000
echo API Docs:  http://localhost:8000/docs
