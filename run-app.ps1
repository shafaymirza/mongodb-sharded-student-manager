# Opens the backend (port 5000) and the frontend (port 3000) in their own windows
# and opens the app in the browser. Start the cluster first (cluster-scripts\start-cluster.ps1).
#   powershell -ExecutionPolicy Bypass -File run-app.ps1

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

if (-not (Test-Path (Join-Path $backend 'node_modules'))) {
    Write-Host 'Installing backend packages...'
    Push-Location $backend; npm install --no-audit --no-fund; Pop-Location
}
if (-not (Test-Path (Join-Path $backend '.env'))) {
    Copy-Item (Join-Path $backend '.env.example') (Join-Path $backend '.env')
}

function Start-Window([string]$title, [string]$dir, [string]$command) {
    $cmd = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$dir'; $command"
    $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
    Start-Process conhost.exe -ArgumentList "powershell.exe -NoLogo -NoExit -EncodedCommand $enc"
}

Start-Window 'Backend API : 5000' $backend 'npm start'
Start-Window 'Frontend : 3000' $frontend 'node serve.js'
Start-Sleep -Seconds 3
Start-Process 'http://localhost:3000'
