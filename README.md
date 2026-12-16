# Student Manager – MongoDB Sharded Cluster + Full-Stack CRUD

**Live site:** https://universitydb-student-manager.netlify.app (online version on MongoDB Atlas, not sharded)

![Student Manager](screenshots/fig19-ui-initial-load.png)

A self-managed MongoDB sharded cluster on Windows (3 config servers, 2 shards, 1 mongos)
and a Student Manager app (Express API + HTML/CSS/JS frontend) that talks to the
cluster **only through mongos**.

```
Browser ──► Frontend :3000 ──► Express API :5000 ──► mongos :27017 ──┬──► shard1RS :27018
                                                        │             └──► shard2RS :27022
                                                        └── reads metadata from cfgRS :27019 / :27020 / :27021
```

| Component | Replica set | Port | Data folder |
|---|---|---|---|
| mongos router | – | 27017 | – (stateless) |
| Shard 1 | shard1RS | 27018 | C:\mongo-cluster\shard1 |
| Config server 1 | cfgRS | 27019 | C:\mongo-cluster\cfg1 |
| Config server 2 | cfgRS | 27020 | C:\mongo-cluster\cfg2 |
| Config server 3 | cfgRS | 27021 | C:\mongo-cluster\cfg3 |
| Shard 2 | shard2RS | 27022 | C:\mongo-cluster\shard2 |
| Backend API | – | 5000 | – |
| Frontend | – | 3000 | – |

## Folders

| Folder | Contents |
|---|---|
| cluster-scripts/ | Start/stop the cluster, one-time setup (A3–A6), constraint tests, verification (D2) |
| backend/ | Express REST API – see backend/README.md |
| frontend/ | Student Manager UI – see frontend/README.md |
| api-samples/ | Request JSON files and the automated API test script |
| netlify.toml | Netlify deployment (frontend + API as a Netlify Function) |
| Start-Demo.cmd | Starts the project and opens the app, Compass and the code |
| screenshots/ | Setup, API, frontend and failure tests |
| DEPLOY-NETLIFY.md | How to put the app online |

## How to run (every time)

Run these from this folder. Stop the default Windows service first if it is running
(Administrator PowerShell: `Stop-Service MongoDB`).

```powershell
powershell -ExecutionPolicy Bypass -File cluster-scripts\start-cluster.ps1
powershell -ExecutionPolicy Bypass -File run-app.ps1
```

The first command opens six windows (cfg1, cfg2, cfg3, shard1, shard2, mongos).
The second opens the backend and frontend and then http://localhost:3000.

**First time on a new machine only** (after start-cluster):

```powershell
powershell -ExecutionPolicy Bypass -File cluster-scripts\setup-cluster.ps1
```

## Database constraints

Enforced by MongoDB itself, on `UniversityDB.students`:

1. `$jsonSchema` validator (`validationLevel: strict`, `validationAction: error`): all six fields required,
   `studentId` int ≥ 1, `name`/`department` non-empty strings, `semester` int 1–8,
   `email` pattern, `cgpa` number 0–4, no extra fields.
2. Unique index `{ studentId: 1 }`, so a duplicate studentId is impossible, even from mongosh or Compass.
3. Hashed shard key `{ studentId: "hashed" }`.

Prove it: `mongosh --port 27017 --file cluster-scripts\constraint-tests.js`

## Stop

```powershell
powershell -ExecutionPolicy Bypass -File cluster-scripts\stop-cluster.ps1
```

This is a local lab cluster without authentication. All processes use `--bind_ip localhost`,
so nothing is reachable from other machines.
