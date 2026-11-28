# Starts the whole app in Docker for a demo.
#
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1            other laptops on the same Wi-Fi
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Public    anyone, via a random https link
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Domain safespaced.site
#                                                                       anyone, on your own domain
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Stop      stop everything
#
# Add -Build after changing the code. -Public and -Domain need cloudflared:
#   winget install --id Cloudflare.cloudflared
# -Domain also needs a one-time setup of a named tunnel (default name "safespace"):
#   cloudflared tunnel login
#   cloudflared tunnel create safespace
#   cloudflared tunnel route dns safespace <your domain>
param([switch]$Build, [switch]$Public, [string]$Domain, [string]$Tunnel = 'safespace', [switch]$Stop)
if ($Domain) { $Public = $true }

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$tunnelLog = Join-Path $env:TEMP 'safespace-tunnel.log'
$tunnelPid = Join-Path $env:TEMP 'safespace-tunnel.pid'

function Stop-Tunnel {
    if (Test-Path $tunnelPid) {
        $id = Get-Content $tunnelPid
        Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
        Remove-Item $tunnelPid -ErrorAction SilentlyContinue
    }
}

# Docker Desktop installs per-user; make sure its CLI is on PATH in this window.
$dockerBin = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin'
if (Test-Path $dockerBin) { $env:Path = "$dockerBin;$env:Path" }

if ($Stop) {
    Stop-Tunnel
    docker compose --profile full down
    Write-Host 'Stopped.' -ForegroundColor Green
    exit 0
}

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Docker is not running. Start Docker Desktop, wait until the engine is running, then run this again.' -ForegroundColor Red
    exit 1
}

# Every IPv4 address of a connected adapter (Wi-Fi, Ethernet, hotspot).
$ips = Get-NetIPConfiguration |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
    ForEach-Object { $_.IPv4Address.IPAddress }
$origins = @('http://localhost:8080') + ($ips | ForEach-Object { "http://${_}:8080" })

Stop-Tunnel
$publicUrl = $null
if ($Public) {
    $cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
    if (-not $cloudflared) {
        $cloudflared = @(
            "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe",
            "$env:ProgramFiles\cloudflared\cloudflared.exe"
        ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    }
    if (-not $cloudflared) {
        Write-Host 'cloudflared is not installed. Run:  winget install --id Cloudflare.cloudflared' -ForegroundColor Red
        Write-Host 'Then open a new terminal and run this script again.'
        exit 1
    }

    Write-Host 'Opening a public tunnel...'
    Remove-Item $tunnelLog -ErrorAction SilentlyContinue
    # cloudflared writes its own log file: redirecting its output instead would
    # hand it this terminal's handles and keep the script from returning.
    $tunnelArgs = @('tunnel', '--no-autoupdate', '--logfile', "`"$tunnelLog`"")
    if ($Domain) { $tunnelArgs += @('run', '--url', 'http://localhost:8080', $Tunnel) }
    else { $tunnelArgs += @('--url', 'http://localhost:8080') }
    $proc = Start-Process $cloudflared -PassThru -WindowStyle Hidden -ArgumentList $tunnelArgs
    $proc.Id | Set-Content $tunnelPid

    for ($i = 0; $i -lt 60 -and -not $publicUrl; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Path $tunnelLog) {
            if ($Domain) {
                if (Select-String -Path $tunnelLog -Pattern 'Registered tunnel connection' -Quiet) { $publicUrl = "https://$Domain" }
            } else {
                $m = Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
                if ($m) { $publicUrl = $m.Matches[0].Value }
            }
        }
        if ($proc.HasExited) { break }
    }
    if (-not $publicUrl) {
        Stop-Tunnel
        Write-Host "Could not open the tunnel. Details: $tunnelLog" -ForegroundColor Red
        exit 1
    }

    $origins += $publicUrl
    # Visitors arrive through cloudflared and Caddy; keep their real address for rate limits.
    $env:CADDY_TRUSTED_PROXIES = 'private_ranges'
    $env:FULL_TRUST_PROXY_HOPS = '2'
}

$env:FULL_WEB_ORIGIN = $origins -join ','

$composeArgs = @('compose', '--profile', 'full', 'up', '-d')
if ($Build) { $composeArgs += '--build' }
docker @composeArgs
if ($LASTEXITCODE -ne 0) { Stop-Tunnel; exit $LASTEXITCODE }

Write-Host ''
Write-Host 'SafeSpace is running.' -ForegroundColor Green
Write-Host '  On this laptop:          http://localhost:8080'
foreach ($ip in $ips) { Write-Host "  Same Wi-Fi:              http://${ip}:8080" }
if ($publicUrl) {
    Write-Host "  Anyone, any internet:    $publicUrl" -ForegroundColor Cyan
    if (-not $Domain) { Write-Host '  (the link changes every time you run -Public; it can take ~30 s to start working)' }
}
Write-Host ''
Write-Host 'Stop everything with:  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Stop'
