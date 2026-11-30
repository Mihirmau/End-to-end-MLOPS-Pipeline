$ErrorActionPreference = 'Stop'
$frontendRoot = Split-Path -Parent $PSScriptRoot
$backendRoot = Join-Path (Split-Path -Parent $frontendRoot) 'Fairlend-Backend'
$python = Join-Path $backendRoot '.venv\Scripts\python.exe'
$logRoot = Join-Path $env:TEMP 'fairlend-local-logs'
New-Item -ItemType Directory -Path $logRoot -Force | Out-Null

if (!(Test-Path -LiteralPath $python)) {
    throw "Backend Python environment is missing at $python"
}

if (!(Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath $python -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000') -WorkingDirectory $backendRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logRoot 'backend.log') -RedirectStandardError (Join-Path $logRoot 'backend-error.log') | Out-Null
}

$ready = $false
for ($attempt = 0; $attempt -lt 90; $attempt++) {
    try {
        $health = Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health' -TimeoutSec 2
        if ($health.status) { $ready = $true; break }
    } catch { Start-Sleep -Seconds 1 }
}
if (!$ready) { throw "The API did not start. Check $logRoot\backend-error.log" }

if (!(Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue)) {
    $node = (Get-Command node.exe).Source
    $vite = Join-Path $frontendRoot 'node_modules\vite\bin\vite.js'
    $env:VITE_API_BASE_URL = 'http://127.0.0.1:8000/api/v1'
    Start-Process -FilePath $node -ArgumentList @('"' + $vite + '"', '--host', '127.0.0.1', '--port', '5173', '--strictPort') -WorkingDirectory $frontendRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logRoot 'frontend.log') -RedirectStandardError (Join-Path $logRoot 'frontend-error.log') | Out-Null
}
Write-Output 'FairLend is available at http://127.0.0.1:5173'
Write-Output "Service logs are in $logRoot"
