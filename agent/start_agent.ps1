Write-Host "Starting CyberGuard Agent..."

if (-not (Test-Path "venv")) {
    Write-Host "Creating Python virtual environment..."
    python -m venv venv
    venv\Scripts\pip.exe install -r agent\requirements.txt
}

venv\Scripts\python.exe agent\tracker.py
