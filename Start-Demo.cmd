@echo off
rem Double-click this file to start the project and open everything for the demo.
title Start Demo
cd /d "%~dp0"

echo [1/5] Starting the sharded cluster...
powershell -NoProfile -ExecutionPolicy Bypass -File cluster-scripts\start-cluster.ps1
if errorlevel 1 (
  echo The cluster did not start. Read the message above.
  pause
  exit /b 1
)

echo [2/5] Starting the backend and the frontend...
netstat -ano | findstr "LISTENING" | findstr ":5000 " >nul
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -File run-app.ps1
) else (
  start "" http://localhost:3000
)
start "" https://universitydb-student-manager.netlify.app

echo [3/5] Opening MongoDB Compass...
if exist "C:\Program Files\MongoDB Compass\MongoDBCompass.exe" start "" "C:\Program Files\MongoDB Compass\MongoDBCompass.exe" "mongodb://localhost:27017"

echo [4/5] Opening the code, the guide and the report...
call code . backend\src\validation.js backend\src\controllers\studentController.js cluster-scripts\04-setup-database.js backend\src\db\connection.js
if exist "..\Assignment3_Report_New_Design.pdf" start "" "..\Assignment3_Report_New_Design.pdf"

echo [5/5] Showing the cluster status...
start "Cluster status" powershell -NoLogo -NoExit -ExecutionPolicy Bypass -Command "mongosh --quiet --port 27017 --file cluster-scripts\verify-cluster.js"
echo Done. You can close this window.
timeout /t 8 >nul
