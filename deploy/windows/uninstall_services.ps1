Write-Host "Removing CyberGuard Windows services..."
if (Get-Service -Name "CyberGuardBackend" -ErrorAction SilentlyContinue) {
    Stop-Service -Name "CyberGuardBackend" -ErrorAction SilentlyContinue
    sc.exe delete "CyberGuardBackend" | Out-Null
}
if (Get-Service -Name "CyberGuardAgent" -ErrorAction SilentlyContinue) {
    Stop-Service -Name "CyberGuardAgent" -ErrorAction SilentlyContinue
    sc.exe delete "CyberGuardAgent" | Out-Null
}
Write-Host "Services removed."
