param(
    [string]$Root = "C:\\cyberguard"
)

Write-Host "Installing CyberGuard Windows services..."

$backendExe = Join-Path $Root "backend\\venv\\Scripts\\uvicorn.exe"
$agentExe = Join-Path $Root "venv\\Scripts\\python.exe"

if (-not (Test-Path $backendExe)) {
    Write-Host "Backend venv not found: $backendExe"
    exit 1
}

if (-not (Test-Path $agentExe)) {
    Write-Host "Agent venv not found: $agentExe"
    exit 1
}

New-Service -Name "CyberGuardBackend" `
    -BinaryPathName "`"$backendExe`" backend.app.main:app --host 0.0.0.0 --port 8000" `
    -DisplayName "CyberGuard Backend" `
    -StartupType Automatic

New-Service -Name "CyberGuardAgent" `
    -BinaryPathName "`"$agentExe`" agent\\tracker.py" `
    -DisplayName "CyberGuard Agent" `
    -StartupType Automatic

Write-Host "Services installed. Start them with:"
Write-Host "  Start-Service CyberGuardBackend"
Write-Host "  Start-Service CyberGuardAgent"
