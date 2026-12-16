# Frontend – Student Manager

Plain HTML, CSS and JavaScript (no build step).

## Run

```powershell
cd frontend
node serve.js
```

Open http://localhost:3000. The backend must be running on port 5000.

`config.js` picks the API address: `http://localhost:5000/api` locally, `/api` on Netlify.

## Files

| File | Purpose |
|---|---|
| index.html | Layout: header with API status and live cluster map, search/filter, table, pager, sliding add/edit form, lookup, dialogs |
| style.css | Styling, responsive layout (single column under 960 px) |
| app.js | All API calls and UI logic |
| config.js | API base URL |
| serve.js | Small static file server on port 3000 |

## Features

- Status badge polls `GET /api/health` every 5 seconds (green / red).
- Table of students with search by name, department filter and Previous/Next pages.
- Add Student form (POST), Edit form pre-filled with current data (PUT), studentId locked while editing.
- View details by Student ID (GET by id), shows the 404 message for missing IDs.
- Delete asks for confirmation in a dialog; the row is removed only after the API confirms.
- Backend validation errors are listed and the wrong fields are outlined in red.
- Loading indicator; all buttons are disabled while a request runs (no double submit).
- Cluster map in the header: documents on shard1RS vs shard2RS, and whether the last request went to one shard or to all shards.
- Transitions on rows, form, dialogs, messages and shard sizes. They are switched off when the system asks for reduced motion.
- All API data is inserted with `textContent`, never `innerHTML`.
