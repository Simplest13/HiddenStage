[CmdletBinding()]
param(
    [switch]$StartBackend,
    [switch]$StartFrontend,
    [switch]$StartBrowserTests,
    [int]$PostgresPort = 5432,
    [int]$RedisPort = 6379,
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5200
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $repo 'hiddenstage-backend'
$frontend = Join-Path $repo 'hiddenstage-frontend'

# Deliberately do not load .env, .env.neon, or any other dotenv file.
$env:DJANGO_ENV_FILE = ''
$env:HIDDENSTAGE_LOCAL_RUNTIME = '1'
$env:POSTGRES_HOST = '127.0.0.1'
$env:POSTGRES_PORT = [string]$PostgresPort
$env:POSTGRES_DB = 'hiddenstage_local_dev'
$env:POSTGRES_USER = 'hiddenstage_local'
$env:HIDDENSTAGE_REDIS_URL = "redis://127.0.0.1:$RedisPort/15"
$env:DJANGO_DEBUG = '1'
$env:DJANGO_ALLOWED_HOSTS = '127.0.0.1,localhost'
$env:CORS_ALLOWED_ORIGINS = "http://127.0.0.1:$FrontendPort,http://localhost:$FrontendPort"
$env:CSRF_TRUSTED_ORIGINS = "http://127.0.0.1:$FrontendPort,http://localhost:$FrontendPort"
$env:FRONTEND_BASE_URL = "http://127.0.0.1:$FrontendPort"

function Assert-Loopback([string]$name, [string]$value) {
    if ($value -notin @('127.0.0.1', 'localhost', '::1')) { throw "$name must be loopback-only." }
}
function Show-Port([string]$name, [int]$port) {
    $listeners = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
    if ($listeners) { Write-Host "$name : LISTENING on loopback port $port (PID $($listeners[0].OwningProcess))" }
    else { Write-Host "$name : NOT LISTENING on expected port $port" }
}

Assert-Loopback 'POSTGRES_HOST' $env:POSTGRES_HOST
$redisHost = ([Uri]$env:HIDDENSTAGE_REDIS_URL).Host
Assert-Loopback 'HIDDENSTAGE_REDIS_URL' $redisHost
if ($env:DJANGO_ENV_FILE) { throw 'DJANGO_ENV_FILE must remain empty for local startup.' }

Write-Host 'HiddenStage local runtime (loopback-only; secrets suppressed)'
Write-Host "Database: PostgreSQL $($env:POSTGRES_HOST):$($env:POSTGRES_PORT)/$($env:POSTGRES_DB)"
Write-Host "Redis: $redisHost`:$RedisPort database 15"
Write-Host "Ports: backend $BackendPort, frontend $FrontendPort"
Show-Port 'PostgreSQL' $PostgresPort
Show-Port 'Redis' $RedisPort
Show-Port 'Django' $BackendPort
Show-Port 'Vite' $FrontendPort

if ($StartBackend) {
    $python = Join-Path $backend 'venv\Scripts\python.exe'
    if (-not (Test-Path $python)) { throw "Backend virtualenv missing: $python" }
    Start-Process -FilePath $python -WorkingDirectory $backend -ArgumentList @('manage.py','runserver',"127.0.0.1:$BackendPort") -WindowStyle Hidden
}
if ($StartFrontend) {
    Start-Process -FilePath 'npm.cmd' -WorkingDirectory $frontend -ArgumentList @('run','dev','--','--host','127.0.0.1','--port',"$FrontendPort") -WindowStyle Hidden
}
if ($StartBrowserTests) {
    Push-Location $frontend
    try { npm run test:e2e -- --project=chromium }
    finally { Pop-Location }
}

Write-Host 'This script never terminates unrelated processes.'
