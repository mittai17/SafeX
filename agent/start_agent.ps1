# CyberGuard Agent: run as Administrator for full visibility and prevention.
# Usage: Right-click start_agent.ps1 -> Run with PowerShell (as Administrator), or run from elevated PowerShell.

$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "Not running as Administrator. Re-launching elevated for full capability..."
    $scriptPath = $MyInvocation.MyCommand.Path
    $workDir = if (Split-Path $scriptPath) { (Resolve-Path (Split-Path $scriptPath)).Path } else { Get-Location }
    $argList = "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$scriptPath`""
    Start-Process powershell -ArgumentList $argList -Verb RunAs -WorkingDirectory $workDir -Wait
    exit $LASTEXITCODE
}

Write-Host "Starting CyberGuard Agent (Administrator)..."

if (-not (Test-Path "venv")) {
    Write-Host "Creating Python virtual environment..."
    python -m venv venv
    venv\Scripts\pip.exe install -r agent\requirements.txt
}

& venv\Scripts\python.exe agent\tracker.py
