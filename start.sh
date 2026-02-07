
#!/bin/bash
echo "🚀 Starting CyberGuard SaaS Platform..."

# Load environment if present
if [ -f ".env" ]; then
    set -a
    source .env
    set +a
fi

# Check Python Venv
if [ ! -d "backend/venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv backend/venv
    backend/venv/bin/pip install -r backend/requirements.txt
fi

# Start Backend
echo "Starting Backend Server (Port 8000)..."
backend/venv/bin/uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000 &
BACKEND_PID=$!

# Start Frontend
echo "Starting Frontend Client (Port 3000)..."
cd frontend
npm run dev -- --hostname 127.0.0.1 --port 3000 &
FRONTEND_PID=$!
cd ..

echo "✅ Platform is running!"
echo "➡️  Dashboard: http://localhost:3000"
echo "➡️  API Docs:  http://localhost:8000/docs"
echo "Press Ctrl+C to stop."

# Wait for process
wait $BACKEND_PID $FRONTEND_PID
