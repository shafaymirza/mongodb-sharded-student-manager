# Backend – Students REST API

Node.js + Express + the official `mongodb` driver. It connects **only to mongos**
(`mongodb://localhost:27017`), never to a shard.

## Install and run

```powershell
cd backend
npm install
copy .env.example .env
npm start
```

The API runs on http://localhost:5000. Start the cluster first.

## Environment (`.env`, ignored by git)

| Key | Value |
|---|---|
| PORT | 5000 |
| MONGODB_URI | mongodb://localhost:27017 (mongos) |
| DATABASE_NAME | UniversityDB |
| COLLECTION_NAME | students |
| CORS_ORIGINS | http://localhost:3000,http://127.0.0.1:3000 |

## Structure

| File | Purpose |
|---|---|
| src/server.js | Loads `.env`, starts Express on port 5000, connects to mongos |
| src/app.js | Express app: CORS, JSON body parser, `/api/health`, routes, error handlers |
| src/db/connection.js | One `MongoClient` (3 s timeouts), `getCollection()`, `ping()` |
| src/db/studentSchema.js | `$jsonSchema` validator used by the database |
| src/routes/studentRoutes.js | `/api/students` routes → controller |
| src/controllers/studentController.js | Async CRUD handlers |
| src/validation.js | Field rules (application-level constraints) |
| src/middleware/errorHandler.js | 400 / 404 / 409 / 500 / 503 mapping, no stack traces to client |
| netlify-functions/api.js | Same app as a Netlify Function |
| scripts/setup-db.js | Creates the collection + constraints on any MongoDB (used for Atlas) |

## Endpoints

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | /api/health | 200 | 503 (MongoDB unreachable) |
| GET | /api/students?name=&department=&page=&limit= | 200 | 400, 503 |
| GET | /api/students/:studentId | 200 | 400, 404 |
| POST | /api/students | 201 | 400, 409 |
| PUT | /api/students/:studentId | 200 | 400, 404 |
| DELETE | /api/students/:studentId | 200 | 400, 404 |
| GET | /api/students/stats/distribution | 200 | 503 (extra: documents per shard) |

## Validation (constraints)

| Field | Rule |
|---|---|
| studentId | required, positive integer, unique (also a unique index in MongoDB), cannot be changed |
| name | required, non-empty string, max 100 |
| department | required, non-empty string, max 50 |
| semester | required, integer 1–8 |
| email | required, valid email format (stored lower-case) |
| cgpa | required, number 0.00–4.00 (rounded to 2 decimals, stored as double) |

Unknown fields are rejected. The database enforces the same rules with a
`$jsonSchema` validator, so bad data is refused even if someone bypasses the API.

## Test with curl (PowerShell)

```powershell
curl.exe -s http://localhost:5000/api/health
curl.exe -s "http://localhost:5000/api/students?page=1&limit=3"
curl.exe -s -X POST http://localhost:5000/api/students -H "Content-Type: application/json" -d "@..\api-samples\create-student.json" -w "  HTTP %{http_code}`n"
curl.exe -s http://localhost:5000/api/students/1001
curl.exe -s -X PUT http://localhost:5000/api/students/1001 -H "Content-Type: application/json" -d "@..\api-samples\update-student.json" -w "  HTTP %{http_code}`n"
curl.exe -s -X POST http://localhost:5000/api/students -H "Content-Type: application/json" -d "@..\api-samples\invalid-student.json" -w "  HTTP %{http_code}`n"
curl.exe -s -X DELETE http://localhost:5000/api/students/1001 -w "  HTTP %{http_code}`n"
```

Or run every test case at once: `node ..\api-samples\run-api-tests.js`
