# Starts the whole app in Docker so other laptops on the same network can use it.
# Usage (from the project folder):  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1
# Add -Build after changing the code.
param([switch]$Build)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

# Docker Desktop installs per-user; make sure its CLI is on PATH in this window.
$dockerBin = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin'
if (Test-Path $dockerBin) { $env:Path = "$dockerBin;$env:Path" }

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Docker is not running. Start Docker Desktop, wait until the engine is running, then run this again.' -ForegroundColor Red
    exit 1
}

# Every IPv4 address of a connected, physical adapter (Wi-Fi, Ethernet, hotspot).
$ips = Get-NetIPConfiguration |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
    ForEach-Object { $_.IPv4Address.IPAddress }

$origins = @('http://localhost:8080') + ($ips | ForEach-Object { "http://${_}:8080" })
$env:FULL_WEB_ORIGIN = $origins -join ','

$composeArgs = @('compose', '--profile', 'full', 'up', '-d')
if ($Build) { $composeArgs += '--build' }
docker @composeArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ''
Write-Host 'SafeSpace is running.' -ForegroundColor Green
Write-Host '  On this laptop:    http://localhost:8080'
foreach ($ip in $ips) { Write-Host "  On other laptops:  http://${ip}:8080" }
Write-Host ''
Write-Host 'Stop it with:  docker compose --profile full down'
