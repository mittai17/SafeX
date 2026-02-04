@echo off
echo Updating CyberGuard...

if exist ".git" (
  git pull --rebase
) else (
  echo No git repo found. Skipping git pull.
)

if exist "backend\\venv" (
  echo Updating backend dependencies...
  backend\\venv\\Scripts\\pip.exe install -r backend\\requirements.txt
) else (
  echo Backend venv not found. Run start.cmd first.
)

if exist "frontend" (
  echo Updating frontend dependencies...
  pushd frontend
  npm install
  popd
)

if exist "venv" if exist "agent\\requirements.txt" (
  echo Updating agent dependencies...
  venv\\Scripts\\pip.exe install -r agent\\requirements.txt
)

echo Update complete.
