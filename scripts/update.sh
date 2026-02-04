#!/bin/bash
set -e

echo "Updating CyberGuard..."

if [ ! -d ".git" ]; then
  echo "No git repo found. Skipping git pull."
else
  git pull --rebase
fi

if [ -d "backend/venv" ]; then
  echo "Updating backend dependencies..."
  backend/venv/bin/pip install -r backend/requirements.txt
else
  echo "Backend venv not found. Run ./start.sh first."
fi

if [ -d "frontend" ]; then
  echo "Updating frontend dependencies..."
  (cd frontend && npm install)
fi

if [ -d "venv" ] && [ -f "agent/requirements.txt" ]; then
  echo "Updating agent dependencies..."
  venv/bin/pip install -r agent/requirements.txt
fi

echo "Update complete."
