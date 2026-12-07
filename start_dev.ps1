# SprintFlow AI — One-Click Windows Local Development Launcher
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$PythonExe = Join-Path $BackendDir "venv\Scripts\python.exe"

if (-not (Test-Path $PythonExe)) {
    Write-Error "Backend virtual environment not found at $PythonExe"
    exit 1
}

Write-Host "Starting SprintFlow AI Backend on http://127.0.0.1:8002 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$BackendDir'; & '$PythonExe' -m uvicorn main:app --reload --host 127.0.0.1 --port 8002"
)

Write-Host "Starting SprintFlow AI Frontend on http://127.0.0.1:5173 ..." -ForegroundColor Magenta
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$FrontendDir'; npm run dev"
)

Write-Host "Both servers launched! Open http://127.0.0.1:5173 in your browser." -ForegroundColor Green
