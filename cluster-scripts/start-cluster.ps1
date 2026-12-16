# Starts the whole sharded cluster: 3 config servers, 2 shards and mongos.
#
#   powershell -ExecutionPolicy Bypass -File cluster-scripts\start-cluster.ps1
#       -> every process opens in its own PowerShell window (best for the live demo)
#
#   powershell -ExecutionPolicy Bypass -File cluster-scripts\start-cluster.ps1 -Background
#       -> processes run hidden and write their logs to C:\mongo-cluster\logs
#
# Run setup-cluster.ps1 once after the very first start (it initiates the replica
# sets, adds the shards and creates the sharded collection).

param([switch]$Background)

$ErrorActionPreference = 'Stop'
$root = 'C:\mongo-cluster'
$logs = Join-Path $root 'logs'

# 1. The default "MongoDB" Windows service also uses port 27017 and clashes with mongos.
$svc = Get-Service MongoDB -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -eq 'Running') {
    Write-Host 'The MongoDB Windows service is running and uses port 27017.' -ForegroundColor Yellow
    Write-Host 'Stop it from an Administrator PowerShell:  Stop-Service MongoDB' -ForegroundColor Yellow
    exit 1
}

# 2. Data folders (safe to run again: -Force does not delete anything)
foreach ($d in 'cfg1', 'cfg2', 'cfg3', 'shard1', 'shard2', 'logs') {
    New-Item -ItemType Directory -Force -Path (Join-Path $root $d) | Out-Null
}

function Test-Port([int]$port) {
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect('127.0.0.1', $port); return $true } catch { return $false } finally { $c.Close() }
}

function Wait-Port([int]$port, [int]$seconds = 30) {
    for ($i = 0; $i -lt $seconds; $i++) {
        if (Test-Port $port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Start-Node([string]$name, [string]$exe, [string]$arguments, [int]$port) {
    if (Test-Port $port) {
        Write-Host ("{0,-8} port {1} already in use - skipped (already running?)" -f $name, $port) -ForegroundColor DarkYellow
        return
    }
    if ($Background) {
        $log = Join-Path $logs "$name.log"
        Start-Process -FilePath $exe -ArgumentList "$arguments --logpath $log --logappend" -WindowStyle Hidden
    } else {
        # conhost.exe = a classic console window of its own (not a tab in Windows Terminal)
        $title = "$name : $port"
        $cmd = "`$Host.UI.RawUI.WindowTitle = '$title'; & $exe $arguments"
        $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
        Start-Process conhost.exe -ArgumentList "powershell.exe -NoLogo -NoExit -EncodedCommand $enc"
    }
    Write-Host ("{0,-8} starting on port {1}" -f $name, $port)
}

Write-Host '--- Config server replica set (cfgRS) ---' -ForegroundColor Cyan
Start-Node 'cfg1' 'mongod' "--configsvr --replSet cfgRS --port 27019 --dbpath $root\cfg1 --bind_ip localhost" 27019
Start-Node 'cfg2' 'mongod' "--configsvr --replSet cfgRS --port 27020 --dbpath $root\cfg2 --bind_ip localhost" 27020
Start-Node 'cfg3' 'mongod' "--configsvr --replSet cfgRS --port 27021 --dbpath $root\cfg3 --bind_ip localhost" 27021

Write-Host '--- Shard replica sets (shard1RS, shard2RS) ---' -ForegroundColor Cyan
Start-Node 'shard1' 'mongod' "--shardsvr --replSet shard1RS --port 27018 --dbpath $root\shard1 --bind_ip localhost" 27018
Start-Node 'shard2' 'mongod' "--shardsvr --replSet shard2RS --port 27022 --dbpath $root\shard2 --bind_ip localhost" 27022

foreach ($p in 27019, 27020, 27021, 27018, 27022) {
    if (-not (Wait-Port $p)) { Write-Host "mongod on port $p did not start. Check its window/log." -ForegroundColor Red; exit 1 }
}

Write-Host '--- mongos router ---' -ForegroundColor Cyan
Start-Node 'mongos' 'mongos' '--configdb cfgRS/localhost:27019,localhost:27020,localhost:27021 --port 27017 --bind_ip localhost' 27017
if (-not (Wait-Port 27017 60)) { Write-Host 'mongos did not start. Check its window/log.' -ForegroundColor Red; exit 1 }

Write-Host ''
Write-Host 'Cluster is up. mongos is listening on localhost:27017.' -ForegroundColor Green
Write-Host 'First time only:  powershell -ExecutionPolicy Bypass -File cluster-scripts\setup-cluster.ps1'
