# Deploying to Netlify

**Live site: https://universitydb-student-manager.netlify.app** (published 16 December 2026)

- Database: MongoDB Atlas, free cluster, with a database user that can only read and write.
- The connection string is stored only in Netlify, as the secret variable `MONGODB_URI`.
- After changing the code, publish again from the project root: `netlify deploy --prod`
  (first time: `npm install -g netlify-cli`, then `netlify login`).
- After changing the database password in Atlas, run `connect-online-db.ps1` (it asks for the cluster address, user and password), then publish again.

The steps below explain how it was set up.

## Why the online version uses MongoDB Atlas

Netlify runs the API in the cloud. It **cannot** reach the sharded cluster on your laptop
(`localhost:27017` on Netlify means Netlify's own machine), and the assignment says the
unsecured lab cluster must never be exposed to the internet. So the online version uses
the **same code** with a free **MongoDB Atlas** database:

| | Local (live demo) | Netlify (online) |
|---|---|---|
| Frontend | node serve.js :3000 | Netlify static site |
| API | Express :5000 | Same Express app as a Netlify Function |
| Database | Your sharded cluster via mongos | MongoDB Atlas (free M0, a 3-member replica set) |
| Constraints | $jsonSchema + unique index | Same, created by `npm run setup-db` |

Free Atlas clusters cannot be sharded. Tell your teacher the sharding demo is the local
cluster, and the Netlify site shows the same application running online.

## Step 1 – Create the Atlas database (about 5 minutes)

1. Sign up at https://www.mongodb.com/cloud/atlas/register and create a **free M0** cluster.
2. **Database Access** → Add a database user (username + a generated password). Keep the password.
3. **Network Access** → Add IP Address → **Allow access from anywhere (0.0.0.0/0)**.
   Netlify Functions have no fixed IP address, so this is required.
4. **Connect** → Drivers → copy the connection string. It looks like
   `mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`

## Step 2 – Create the collection with constraints and 1,000 students on Atlas

From the `backend` folder, run with the Atlas string **only for this command**.
It is not saved to `.env`, so your local setup keeps using mongos.

```powershell
cd backend
$env:MONGODB_URI = 'mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/'
npm run setup-db
Remove-Item Env:MONGODB_URI
```

## Step 3 – Deploy

### Option A – Netlify CLI (no GitHub needed)

```powershell
npm install -g netlify-cli
netlify login
netlify init
netlify env:set MONGODB_URI "mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/"
netlify env:set DATABASE_NAME UniversityDB
netlify env:set COLLECTION_NAME students
netlify deploy --build --prod
```

Run these from the project root (the folder with `netlify.toml`). When `netlify init` asks,
choose "Create & configure a new site".

### Option B – GitHub + Netlify website

1. Push this folder to a GitHub repository. `.env` and `node_modules` are already in `.gitignore`.
2. On https://app.netlify.com: **Add new site → Import an existing project → GitHub** and pick the repo.
   The build settings are read from `netlify.toml`. Leave the form as it is.
3. **Site configuration → Environment variables**: add `MONGODB_URI`, `DATABASE_NAME=UniversityDB`,
   `COLLECTION_NAME=students`.
4. **Deploys → Trigger deploy**.

## Step 4 – Check

- `https://YOUR-SITE.netlify.app/api/health` should return `"mongodb": "reachable"`.
- Open the site: it lists 1,000 students, and add/edit/delete work.
- The header badge says `(replica set)` instead of `(mongos)` and the map shows one box. That is expected: Atlas M0 is not sharded.
