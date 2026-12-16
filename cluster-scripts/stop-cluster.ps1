# Shuts the cluster down cleanly: mongos first, then the shards, then the config servers.
#   powershell -ExecutionPolicy Bypass -File cluster-scripts\stop-cluster.ps1
#   powershell -ExecutionPolicy Bypass -File cluster-scripts\stop-cluster.ps1 -OnlyMongos   (for test D1-9)

param([switch]$OnlyMongos)

# Port 27017 is shut down only if it really is mongos (not the MongoDB Windows service)
$mongos = 'if (db.hello().msg === ''isdbgrid'') { db.adminCommand({ shutdown: 1, force: true }) } else { print(''27017 is not mongos - left running'') }'
$mongod = 'db.adminCommand({ shutdown: 1, force: true })'

$ports = if ($OnlyMongos) { @(27017) } else { @(27017, 27018, 27022, 27021, 27020, 27019) }

foreach ($p in $ports) {
    Write-Host "Shutting down process on port $p"
    $js = if ($p -eq 27017) { $mongos } else { $mongod }
    # The connection drops while the server shuts down, so an error message here is expected.
    mongosh --quiet --host localhost --port $p --eval $js 2>$null
}
Write-Host 'Done.' -ForegroundColor Green
