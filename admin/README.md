# SILONG admin console

A separate app for Admins: sign in, then handle reports on the Live map and review places. It has its own link
(`http://localhost:5174`), shares no files with the user site (`../frontend`) and talks to the same backend.

## First run

Three servers run side by side, each in its own terminal:

| What | Folder | Address |
| --- | --- | --- |
| Backend | `backend` | `http://127.0.0.1:8000` |
| User site | `frontend` | `http://localhost:5173` |
| Admin console (this app) | `admin` | `http://localhost:5174` |

1. In this folder, copy `.env.example` to `.env` (`.env` is never committed). The map key in it is optional:
   empty means the plain OpenStreetMap map.
2. Create the first Admin account once, from the `backend` folder: `py scripts/create_admin.py`.
   It is saved in `typhoon.db` in the folder you run it from.
3. Start the backend (see the main README), then in this folder:

   ```
   npm install
   npm run dev
   ```

4. Open `http://localhost:5174` and sign in with the Admin name and password.

**Demo data instead.** `py scripts/seed_demo.py --db demo.db --with-demo-staff` (in `backend`) writes a
separate file, `demo.db`, with the accounts "Demo Admin" and "Demo Admin 2" (their passwords are printed once).
Those accounts exist only in `demo.db`. The backend uses one database at a time, so start it on the demo file:
in Windows cmd `set DATABASE_URL=sqlite:///demo.db` (PowerShell: `$env:DATABASE_URL="sqlite:///demo.db"`),
then start the backend in that same terminal. Without it, the backend uses `typhoon.db` and the demo names are wrong.

The backend's `CORS_ORIGINS` (in `backend/.env`) must include `http://localhost:5174`. The default does.
Restart `npm run dev` after changing `.env`.

Other commands: `npm run build` (type check and build) and `npm run lint`.

## Rules this app follows

- One role (Admin). No role label, no locked tabs, no link to the user site.
- The sign-in token is kept in `sessionStorage` of this site only and is sent only in the `Authorization` header.
- After the number of idle minutes the server reports at sign-in (30), the console signs the Admin out by itself.
- The badge counts (`GET /api/admin/summary`) are polled every 10 seconds for the whole console, so the Places
  badge shows on every screen. Polling stops when the Admin signs out or is signed out.
- Report lists: `since` does not return items that left a status filter, so New, Being handled and Mine re-read
  the full list on every poll. This is intended. All (open reports) and Resolved are merged with `since`.
- Built so far: sign in, session handling, the top bar, the Live map and Facilities (computer and phone layout),
  desktop Content management for advisories, official sources, emergency numbers and contact settings, and desktop
  Accounts (Admins, Blocked phones, Audit log) with Change password. Content, Accounts and Audit log are computer-only,
  as specified in the handoff.

## Content

The desktop Content tab manages advisories (including pinning), official sources, emergency-number details and order,
and contact settings. Advisories marked Official match the official-source list. The phone console does not show Content.

## Accounts

The desktop Accounts tab has three sub-tabs.

- **Admins** (`GET /api/admin/users`): status (Active, Locked by an Admin, Locked: wrong tries with the time), who created the
  account, last sign-in. **New Admin** (name 2 to 50 characters, password at least 8; the server decides), **Lock** (signs the
  person out; Unlock undoes it), **Reset password**, **Remove** (type the name; it cannot be undone, the audit entries stay).
  The server never sends a password back: the Admin types it, or presses **Make one** (made in the browser). After Create and
  after Reset a dialog shows the password once, with a Copy button; only **Done** closes it. Lock, Reset password and Remove
  are disabled on your own row, and Lock and Remove on the last active Admin. After a 404 or 409 the list is read again.
- **Blocked phones** (`GET /api/admin/blocked-phones`): row number, blocked date, false reports, when the block ends. The server
  sends no phone ID or hash, so there is none to show. **Unblock** asks first; the false-report count starts again.
- **Audit log** (`GET /api/admin/audit-log`): plain-language action sentences grouped by day, newest first, with action,
  actor, person and date filters. Reports use `SIL-0008` references. Colored action tags and concise, readable detail
  summaries replace the raw technical-data view; sensitive values remain redacted. Paging uses the `X-Total-Count`
  response header. The phone does not show the Accounts tabs.
- **Change password**: click your name in the top bar. A wrong current password (403) is counted by the server and does not
  sign you out; a 429 disables the button with a "Wait N min" countdown. On success your other sign-ins end and this one stays.

The name menu contains **Change password**; **Sign out** remains in the desktop top bar and the phone More screen.
The **My recent actions** panel and its **Handled today** number were removed from both the name menu and phone Me
screen. The backend endpoint
`GET /api/admin/me/activity` remains available, but the admin frontend no longer calls it. Accounts, Audit log and
Blocked phones stay computer-only.

## Places

The computer screen follows the admin console mockup: three panels.

- **Waiting for approval** (`GET /api/admin/places`, longest waiting first): a table with Approve, Edit and
  Reject on every row. A row with a possible duplicate shows the distance and **Compare** instead of Approve.
  Clicking a name (or Compare) opens the row: a small map (this place and the other one), the duplicate, every
  detail, and Approve or Edit details.
- **Removed centers** (`GET /api/evacuation-centers/removed`): days left, Restore, Delete now (type the name).
- **Rejected** (folded, `status=rejected`): Approve (brings it back), Delete now.
- **Status history** (right): pick any place on the map (`GET /api/facilities`, the public list); its history,
  Override latest, Correct capacity, Edit details (only centers added through the app) and Remove (kept 30 days).
- The phone has Approval (Approve, Reject, Edit), Fix a status and Removed (Restore). Delete for good and the
  status history are on the computer only.

## Dev check (idle sign-out and the 429 countdown)

`scripts/dev-check.mjs` drives a real browser with Playwright. It moves the page's clock (`page.clock`) and
answers the backend calls itself (`page.route`), so the backend does not need to run, and nothing in the app is
changed for it. With `npm run dev` running in another terminal:

```
npm install --no-save playwright
npx playwright install chromium
node scripts/dev-check.mjs
```

It prints PASS or FAIL for each step. `--no-save` keeps `package.json` and `package-lock.json` unchanged.
