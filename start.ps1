Write-Host "Starting CyberGuard SaaS Platform..."

# Load .env if present
if (Test-Path ".env") {
    Get-Content ".env" | ForEach-Object {
        if ($_ -match "^\s*#") { return }
        if ($_ -match "^\s*$") { return }
        $parts = $_ -split "=", 2
        if ($parts.Length -eq 2) {
            $name = $parts[0].Trim()
            $value = $parts[1].Trim()
            [System.Environment]::SetEnvironmentVariable($name, $value)
        }
    }
}

# Backend venv
if (-not (Test-Path "backend\venv")) {
    Write-Host "Creating Python virtual environment..."
    python -m venv backend\venv
    backend\venv\Scripts\pip.exe install -r backend\requirements.txt
}

# Start backend
Write-Host "Starting Backend Server (Port 8000)..."
Start-Process -FilePath "backend\venv\Scripts\uvicorn.exe" -ArgumentList "backend.app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000"

# Start frontend
Write-Host "Starting Frontend Client (Port 3000)..."
Start-Process -FilePath "npm" -ArgumentList "run", "dev", "--", "--hostname", "127.0.0.1", "--port", "3000" -WorkingDirectory "frontend"

Write-Host "Platform is running!"
Write-Host "Dashboard: http://localhost:3000"
Write-Host "API Docs:  http://localhost:8000/docs"
