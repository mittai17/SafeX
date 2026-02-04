Write-Host "Updating CyberGuard..."

if (Test-Path ".git") {
    git pull --rebase
} else {
    Write-Host "No git repo found. Skipping git pull."
}

if (Test-Path "backend\\venv") {
    Write-Host "Updating backend dependencies..."
    backend\\venv\\Scripts\\pip.exe install -r backend\\requirements.txt
} else {
    Write-Host "Backend venv not found. Run .\\start.ps1 first."
}

if (Test-Path "frontend") {
    Write-Host "Updating frontend dependencies..."
    Push-Location frontend
    npm install
    Pop-Location
}

if (Test-Path "venv" -and (Test-Path "agent\\requirements.txt")) {
    Write-Host "Updating agent dependencies..."
    venv\\Scripts\\pip.exe install -r agent\\requirements.txt
}

Write-Host "Update complete."
