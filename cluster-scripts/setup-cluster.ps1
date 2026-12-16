# First-time setup. Run after start-cluster.ps1 has started all six processes.
#   powershell -ExecutionPolicy Bypass -File cluster-scripts\setup-cluster.ps1
# Every step is safe to run again.

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Invoke-Step([string]$title, [int]$port, [string]$file) {
    Write-Host "`n=== $title ===" -ForegroundColor Cyan
    mongosh --quiet --host localhost --port $port --file (Join-Path $here $file)
    if ($LASTEXITCODE -ne 0) { Write-Host "Step failed: $title" -ForegroundColor Red; exit 1 }
}

Invoke-Step 'A3  Initiate config server replica set (cfgRS)' 27019 '01-init-config.js'
Invoke-Step 'A4  Initiate shard replica sets (shard1RS, shard2RS)' 27018 '02-init-shards.js'
Invoke-Step 'A5  Add shards through mongos' 27017 '03-add-shards.js'
Invoke-Step 'A6  Shard UniversityDB.students, add constraints, insert data' 27017 '04-setup-database.js'

Write-Host "`nSetup finished." -ForegroundColor Green
