# Connects the online (Netlify) version to MongoDB Atlas.
# Asks for the database user's password without showing it, then
#   1. creates the collection, constraints and 1,000 students on Atlas
#   2. saves the connection string as a secret variable of the Netlify site
# The password is never written to a file in this project.
param(
  [Parameter(Mandatory)][string]$ClusterHost,  # e.g. cluster0.xxxxx.mongodb.net (Atlas: Connect > Drivers)
  [Parameter(Mandatory)][string]$User,         # the Atlas database user
  [string]$NetlifyCli
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (-not $NetlifyCli) { $NetlifyCli = Join-Path (& npm.cmd root -g) 'netlify-cli\bin\run.js' }
if (-not (Test-Path $NetlifyCli)) { throw 'Netlify CLI not found. Run: npm install -g netlify-cli' }

# A small window, so that a multi-line paste cannot end up in the terminal
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$form = New-Object Windows.Forms.Form -Property @{ Text = 'Atlas database password'; ClientSize = '440,170'; StartPosition = 'CenterScreen'; TopMost = $true; FormBorderStyle = 'FixedDialog'; MaximizeBox = $false; MinimizeBox = $false; Font = (New-Object Drawing.Font 'Segoe UI', 10) }
$label = New-Object Windows.Forms.Label -Property @{ Text = "Paste the password of the database user '$User':"; Location = '20,18'; Size = '400,24' }
$box = New-Object Windows.Forms.TextBox -Property @{ Location = '20,48'; Size = '400,28'; UseSystemPasswordChar = $true; MaxLength = 500 }
$note = New-Object Windows.Forms.Label -Property @{ Location = '20,82'; Size = '400,24'; ForeColor = 'Firebrick' }
$ok = New-Object Windows.Forms.Button -Property @{ Text = 'Connect'; Location = '320,118'; Size = '100,34' }
$ok.Add_Click({
  if ($box.Text.Trim() -match '^[^\s<>:/@]{8,100}$') { $form.DialogResult = 'OK' }
  else { $box.Clear(); $note.Text = 'That is not the password. Copy it from Notepad again.' }
})
$form.AcceptButton = $ok
$form.Controls.AddRange(@($label, $box, $note, $ok))
$form.Add_Shown({ $form.Activate(); $box.Focus() })
Write-Host 'Waiting for the password in the small window...'
if ($form.ShowDialog() -ne 'OK') { throw 'Cancelled: no password was entered.' }
$password = $box.Text.Trim()
$form.Dispose()
$uri = "mongodb+srv://${User}:$([Uri]::EscapeDataString($password))@$ClusterHost/?retryWrites=true&w=majority"

try {
  $env:MONGODB_URI = $uri
  $env:DATABASE_NAME = 'UniversityDB'
  $env:COLLECTION_NAME = 'students'
  $env:DB_TIMEOUT_MS = '15000'
  Write-Host 'Setting up the Atlas database...'
  Push-Location "$root\backend"
  & node scripts\setup-db.js
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0) { throw 'Database setup failed. Check the password and Network Access in Atlas.' }

  Write-Host 'Saving the connection string in Netlify...'
  Push-Location $root
  # Netlify's API sometimes fails for a moment, so try up to 5 times
  foreach ($try in 1..5) {
    & node $NetlifyCli env:set MONGODB_URI $uri --context production --secret --force | Out-Null
    $code = $LASTEXITCODE
    if ($code -eq 0) { break }
    Write-Host "Netlify did not answer correctly (try $try of 5), trying again..."
    Start-Sleep -Seconds 4
  }
  Pop-Location
  if ($code -ne 0) { throw 'Netlify did not accept the variable.' }
  Write-Host 'DONE: the online database is ready.' -ForegroundColor Green
}
finally {
  Remove-Item Env:MONGODB_URI, Env:DATABASE_NAME, Env:COLLECTION_NAME, Env:DB_TIMEOUT_MS -ErrorAction SilentlyContinue
  $uri = $null; $password = $null
}
