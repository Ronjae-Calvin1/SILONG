# SILONG

Mobile-first website that helps people in Batangas City during a storm or
other emergency. It shows where the nearest hospitals, clinics and evacuation
centers are, and (once built) whether those places still have space. It also
shows the weather, warnings and emergency numbers, and has a chatbot that
gives short, clear answers.

- No accounts for the public. Anyone can use the map, report, and ask the
  chatbot right away, with no sign-up and no login.
- Admin accounts: **Admins** sign in (one role; every Admin can do everything). There is no
  public sign-up. The admin console has sign-in, Live map, Facilities, Content, Accounts (Admins,
  Blocked phones and Audit log) and Change password.
- Mobile first, but online only. There is no offline mode and the site is not
  meant to be installed on the home screen.
- Official advisories (PAGASA, NDRRMC, the city) always come first.
- This is a school project that runs on localhost. It is not deployed.

The full list of functions is in the project documentation (Websys - Project
documentation). `CHANGELOG.md` lists what changed in each update.

**Redesign in progress.** The screens and rules for the next version are in
[`docs/REDESIGN.md`](docs/REDESIGN.md). Until a part is built, this README
describes what the code does today, and the "Planned" rows below describe what
is designed but not built.

Frontend developer (user site): start with [`docs/FRONTEND_TODO.md`](docs/FRONTEND_TODO.md), one checklist for connecting the screens to the server and building the admin console.

Admin frontend developer: [`docs/ADMIN_FRONTEND_HANDOFF.md`](docs/ADMIN_FRONTEND_HANDOFF.md) lists, for every admin screen, the exact endpoints, fields, error codes and refresh rules, and what the server does not support yet.

## What the site does

| Function | What it does | Status |
| --- | --- | --- |
| Map | Shows hospitals, clinics and evacuation centers. All pins show automatically. Tap a pin for the name, address and a tap-to-call number. | Working |
| Capacity and availability | Tap a pin to see whether a place is open, busy or full and when that was last updated. Evacuation centers also show a capacity bar ("85 / 100 people", "15 spaces left"). Anyone can update it, with no login. Each update says who it came from: "Reported by a user" or "Confirmed by official" (a signed-in Admin). | Working. The server sends `source` and `source_label` in `/api/facilities` and the details panel shows the label |
| Evacuation center manager | A place a user adds waits for an Admin to approve it, and only its sender sees it until then. "Hide on this phone" only affects that phone. Removing a center for everyone is an admin action; it is kept 30 days (restorable), then deleted with its history. Only an Admin can delete one sooner. | Working. The server does add, approve, reject, remove, restore, 30-day purge and permanent delete. The user site sends the phone ID with an added place and shows it to its sender as waiting for approval. The admin console (Facilities) has approve, reject, edit, remove, restore and delete |
| Weather forecast | Current weather and a 5-day forecast for Batangas City from Open-Meteo, cached for 10 minutes. If Open-Meteo cannot be reached, the last good forecast is shown with the time it was received. | Working on the server (`GET /api/weather`). The user site reads it |
| Emergency contacts | Red phone button that opens numbers to call with one tap. An Admin edits the numbers; 911 and 143 Philippine Red Cross are filled in until the Batangas City CDRRMO confirms the others. | Working on the server (`GET /api/emergency-numbers`, Admin edit endpoints). The user site reads the server list and keeps a fixed 911 and 143 list only as a fallback |
| Early warning alerts | Bottom panel with weather, official warnings and updates. Advisories are posted by hand by an Admin and can be pinned; only sources on the official list count as official. Nothing is fetched automatically. | Working on the server (`GET /api/advisories`, Admin endpoints). The user site reads it |
| Incident report | Report an incident with a location from GPS or a point on the map. | Working. The form sends the report to the server (`POST /api/reports`, see the next rows). Only an unfinished form is kept on the phone |
| AI chatbot | One question in, one short answer out, from a checked guide only. No follow-ups and no live place status. Every answer ends with "AI-generated. Follow official advisories first." | **Placeholder by default; Gemini provider built but OFF.** `POST /api/chat` works and gives a fixed answer (Silo is not available yet, call 911, follow official advisories). With `CHAT_PROVIDER=gemini` and a key, the model only picks a guide entry and the answer is that entry's own text. No key or AI is needed for the default or the tests. The guide is the file `backend/app/chat_guide.json`, edited by a person in the repo (there is no editor in the admin console) |
| Help requests and hazard reports (replaces the incident report form) | "I need help" goes to Admins only and is never shown on the map. A hazard report shows to nearby people as an approximate spot, "Unconfirmed" after 3 reports from 3 phones, "Verified" once an admin checks it. | Working. The user site sends reports, shows My Reports and your own report pins, shows nearby Verified hazards on the map and has a "Hazards near me" button. The admin console Live map lists reports and has the actions |
| Admin side | Reports list, map, places and a resolve step. Phone and computer layouts. | The endpoints work on the server: reports (list, take, resolve, mark false, verify), places (approve, reject, remove, restore) and status corrections (override, capacity). The admin console has the screens for these: the Live map (reports) and Facilities (places and status corrections), on computer and phone (the phone has fewer place actions) |
| Admin accounts and sign in | Admin accounts (one role), sign in and out, lock after 5 wrong tries, sign out after 30 minutes idle, role checks on the server. | The admin console has sign in, session handling, idle sign-out, the Accounts screens for Admins and Blocked phones, and Change password on desktop and phone |
| Audit log | Every admin action is recorded with the person's name. Admins can review and filter the log. | The desktop Accounts tab has a newest-first Audit log with action, actor, person and date filters, paging and a total count (on a phone: More, then Audit log). The Audit log is the history; there is no separate "My recent actions" panel (removed in Update 53) |
| Admin side (content and accounts) | Reports, map, Facilities, advisories, emergency numbers, accounts and audit log. Computer and phone layouts where specified. | The admin console has Live map, Facilities, desktop Content and Accounts (Admins, Blocked phones, Audit log), and Change password. On a phone the bottom bar is Reports, Map, Facilities and More; More opens Content, Accounts (Admins, Blocked phones, Audit log) and Change password. Permanent delete of a place is in Facilities |
| FAQs, support and "My reports and places" | Menu pages. | Working. The menu has About SILONG, My Suggested Places, My Reports and FAQs and help, with Contact support (email and number read from the server). The FAQs are a fixed list in the code |

Status is based on the code in this repository. Anything marked "Not built
yet", "not wired" or "Planned" is designed or described in the documentation
but does not work yet.

Pins show the place type as a letter (H hospital, C clinic, E evacuation
center) with a matching shape (cross, circle-cross, house, tent), so the type
is never shown by color alone.

## Tech stack

- **Backend:** Python (FastAPI) + SQLite
- **Frontend:** React + TypeScript (Vite) + MapLibre GL (vector map)
- **Base map:** MapTiler (needs a free API key)

## Requirements

- Python 3.10+ ([python.org](https://www.python.org/downloads/): check "Add to PATH" during install)
- Node.js LTS ([nodejs.org](https://nodejs.org): Windows Installer, defaults are fine)
- A free MapTiler account and API key (see "Map setup" below)

## How to run it

You need **two terminals** open at the same time: one for the backend, one
for the frontend. Both need to stay running while you use the app.

### 1. Backend (Terminal 1)

```
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Windows users: if `pip` isn't recognized, use `py -m pip install -r requirements.txt`
and `py -m uvicorn app.main:app --reload --port 8000` instead.

Check it worked: open `http://127.0.0.1:8000/api/facilities` in a browser.
You should see JSON data for the facilities.

### 2. Map setup (once per computer)

The map needs a MapTiler key. The key is **not** stored in this repository.

1. Make a free account at [cloud.maptiler.com](https://cloud.maptiler.com).
2. Go to **Account > API keys** and create a key.
   - **Name:** anything, for example `SILONG`.
   - **Allowed HTTP Origins:** `localhost` for testing. Type only the host
     name, without `http://`. Add your real domain here when the site goes
     online.
   - Leave **Allowed user-agent header** empty.
3. In the `frontend` folder, copy `.env.example` to `.env`.
4. Open `.env` and fill in:
   ```
   VITE_MAPTILER_KEY=your_key_here
   VITE_MAPTILER_STYLE=streets-v2
   ```
   `streets-v2` is MapTiler's standard Streets map. To use a custom map (for
   example one with the shop icons hidden and the names kept), put its map ID
   here instead. See "Using a custom map" below.

`.env` is ignored by Git, so your key will not be pushed. Never put the key in
`.env.example` or in any file that gets committed.

If `VITE_MAPTILER_KEY` is empty, the map falls back to plain OpenStreetMap so
the app still runs.

**Teammates:** each person sets up their own `.env` on their own computer. A
teammate can create their own key, but a key from a different MapTiler account
cannot load your custom map (it returns a 403 error). See "Using a custom map".

### 3. Frontend (Terminal 2: separate window, don't close Terminal 1)

```
cd frontend
npm install
npm run dev
```

Then open the URL it prints (usually `http://localhost:5173`). Restart
`npm run dev` after any change to `.env`, because Vite only reads it on start.

You should see a map of Batangas City with all the pins already on it. Tap a
pin to see its address and phone number.

### 4. Admin console and the two origins (CORS)

SILONG runs as **two frontends and one backend**:

| Part | Address |
| --- | --- |
| User site (the `frontend` folder) | `http://localhost:5173` |
| Admin console (a separate frontend) | `http://localhost:5174` |
| Backend (Terminal 1) | `http://127.0.0.1:8000` |

The browser only lets a site read the backend's answers if the backend allows that site (CORS). The backend allows
exactly the four addresses above (`localhost` and `127.0.0.1` on 5173 and 5174) and nothing else, so no other website
can use an Admin's browser to read data. Nothing to set up for this on your own computer.

To allow other addresses (for example when the sites go online), set `CORS_ORIGINS` in `backend/.env`, comma separated,
without a path or a trailing `/`:

```
CORS_ORIGINS=https://silong.example.ph,https://admin.silong.example.ph
```

Restart the backend after changing it. Not set, or empty, means the four default addresses. `CORS_ORIGINS=*` (any website)
is accepted **only if you write it yourself**; the backend then prints a warning at start. See `backend/.env.example`.

The Admin token is sent only in the `Authorization` header, only to the backend, and never put in a URL. Keep it out
of the user site.

- The two ports are examples. Any two free ports work, if both addresses are in `CORS_ORIGINS`.
- Both frontends call the same backend, so set `VITE_API_URL` the same way for each (default `http://127.0.0.1:8000/api`).
- The admin console is a separate frontend in the `admin` folder with its own link. Run it with `cd admin`, `npm install`, `npm run dev`
  (port 5174; see `admin/README.md`). The user site has no admin link, button or text, and the admin sign-in has no link back to the public map.
- A separate link only hides the door. The sign-in and the server's token check keep users out: no token, or an expired one, is
  401; an account that is locked or removed while its sign-in is still alive is 403.

**Create the first Admin** (once, from the `backend` folder): `py scripts/create_admin.py`. See "Admin accounts" below.

#### Testing on a phone over Wi-Fi

The phone opens the computer's address, not `localhost`, so the backend must be told to allow it. Say the computer's Wi-Fi
address is `192.168.1.20` (find it with `ipconfig` on Windows):

1. In `backend/.env`, list the default addresses and the phone's addresses (setting `CORS_ORIGINS` replaces the default list, so keep the four defaults):
   ```
   CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://192.168.1.20:5173,http://192.168.1.20:5174
   ```
   No path and no trailing `/`. Restart the backend.
2. Start the backend so other devices can reach it: `py -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`.
3. Start each frontend so other devices can reach it (`npm run dev -- --host`, and the second one with `--port 5174`), and set `VITE_API_URL=http://192.168.1.20:8000/api` in each frontend's `.env`. Restart `npm run dev` after changing `.env`.
4. On the phone open `http://192.168.1.20:5173` (user site) or `http://192.168.1.20:5174` (admin console). The computer and the phone must be on the same Wi-Fi, and the Windows firewall may ask to allow the three ports.

Limits: GPS needs a secure page and `http://192.168.x.x` is not one, so "My GPS location" does not work on that page (pick a point on the map instead). The MapTiler key was created for `localhost` only ("Map setup"), so on the phone's address the MapTiler map may be refused; add the computer's address to the key's allowed origins if you want it. For GPS on a real phone, use USB and forward ports 5173, 5174 and 8000 so the phone opens `localhost` (`docs/REDESIGN.md`, "Testing on a phone"); the default `CORS_ORIGINS` already covers that. Use `*` in `CORS_ORIGINS` only for a quick test, and never once real Admin accounts exist.

### 5. Run the tests

From the `backend` folder (once: `py -m pip install -r requirements-dev.txt`):

```
cd backend
py tests/run_all.py
```

`run_all.py` runs every `tests/test_*.py` file, each in its own process and with its own temporary database (your `typhoon.db` is
never touched), and says which ones failed. A single file runs on its own, for example `py tests/test_accounts.py`. The tests cover
accounts and sign in, reports, places, content, operations, the Admin console routes, the CORS rules, the token handling and that no public
answer leaks an Admin-only field. After changing a route or a field, also run `py scripts/generate_api_doc.py --check`
(it says whether `docs/API.md` is out of date; without `--check` it rewrites the file).

## Capacity and availability

Tap a pin to see its status, when it was last updated ("15 minutes ago") and,
for evacuation centers, how full it is. Tap **Update status** to report a new
one. The pin and the panel change right away, with no reload.

**Status** (what people can pick, and the pin color it gives):

| Status | Place | Pin |
| --- | --- | --- |
| Open - Space available | Evacuation center | Green |
| Almost full | Evacuation center | Orange |
| Full | Evacuation center | Red |
| Closed / Not in use | Evacuation center | Dark grey |
| Open - Accepting patients | Hospital, clinic | Green |
| Busy / Limited | Hospital, clinic | Orange |
| Full / Not accepting | Hospital, clinic | Red |
| Closed | Hospital, clinic | Dark grey |
| No status yet | Any | Hollow pin (never shown as "Open") |

Other pin looks: **dim with a dashed ring** means the last update is older than
6 hours ("May be outdated" in the panel). A **small blue ring** means the center
was added through the app. The letter in the pin is the type (H, C, E).

**Capacity** (evacuation centers only). The panel shows a bar when both the
maximum capacity and the people inside are known:

| People inside | Bar | Text |
| --- | --- | --- |
| Under 70% of capacity | Green | `30 / 100 people`, `70 spaces left` |
| 70% to 99% | Orange | `85 / 100 people`, `15 spaces left` |
| 100% or more | Red | `100 / 100 people`, `No spaces left` |

If the people inside are not known, only `Capacity: 100 people` is shown. A new
center has a capacity but no status yet, so it shows "No status yet" together
with its capacity. Older centers from OpenStreetMap or the manual file have no
capacity: the panel says "Capacity not set" with a small **Set capacity** button
(it opens the update form at the capacity field; a report always needs a status
too).

The update form for an evacuation center offers the four statuses above, and
optionally people inside, maximum capacity (filled in from the center), what is
available (space, food, water, power, toilets, medical) and a short note.
Hospitals and clinics keep their own form (status and a short note).

**Automatic "Full":** if the people inside reach the maximum capacity and the
status sent is "Open" or "Almost full", the server saves it as **Full** and the
page shows its message ("People inside (100) has reached the maximum capacity
(100), so this center was saved as full."). A report that leaves the capacity
out keeps the last known one. A people count of more than twice the capacity is
refused as a typo.

Every update is saved as history in SQLite; the newest one is the status. People
can only send status data, never a place's name, address or phone number.

**Settings to confirm** (`backend/app/config.py`, each can also be set with an
environment variable):

- `OUTDATED_AFTER`: 6 hours (`STATUS_OUTDATED_AFTER_HOURS`). The only place this
  number lives.
- `STATUS_COOLDOWN_SECONDS`: 60, one update per place per IP.
- `STATUS_IP_MAX_UPDATES` / `STATUS_IP_WINDOW_SECONDS`: 10 updates per IP per 10 minutes.

**Try it** (backend and frontend running as above):

1. Open the site, tap a pin, tap **Update status**, pick a status, **Submit**.
2. Refresh the page: the status is still there.
3. Update the same place again within a minute: you get a "please wait" message.
   For testing, start the backend with `STATUS_COOLDOWN_SECONDS=0` to turn that off.
4. See the 6-hour rule: backdate the latest update of a place, then refresh.
   ```
   cd backend
   py scripts/backdate_status.py --list          # which places have updates
   py scripts/backdate_status.py 3 --hours 7     # make place 3's update 7 hours old
   ```
5. Call the API directly (Mac/Linux/Git Bash):
   ```
   curl -X POST http://127.0.0.1:8000/api/facilities/3/status \
     -H "Content-Type: application/json" \
     -d '{"status": "busy", "note": "Long wait at the ER"}'
   ```
   Windows Command Prompt:
   ```
   curl.exe -X POST http://127.0.0.1:8000/api/facilities/3/status -H "Content-Type: application/json" -d "{\"status\": \"busy\", \"note\": \"Long wait at the ER\"}"
   ```
   A status that does not fit the place (for example `almost_full` for a
   hospital) returns 422. Also: `GET /api/facilities` (each place has `status`,
   or `null`) and `GET /api/facilities/3/status/history?limit=10`.

The current data file has no evacuation centers. Add one in the app (see
"Evacuation centers: add, approve, remove, restore" below), or add one to
`backend/data/manual_facilities.json` (see "Updating facility data").

**Who reported it, and corrections by Admins:** every status update records its
source. A normal update is `"source": "user"` (`"Reported by a user"`). When a
signed-in Admin sends the same update with their token
(`Authorization: Bearer ...`), it is `"source": "official"` (`"Confirmed by
official"`) with their name kept on the row, and it is not slowed down by the
per-place cooldown. Both fields are inside `status` in `GET /api/facilities`
(new fields only, nothing was renamed). A wrong or expired token counts as no
sign-in: the update is saved as a user report.

Admins can also correct a place (every one of these is audited with their name,
and none of them erases anything; each adds a row to the status history):

| Action | Endpoint | Who |
| --- | --- | --- |
| Override the latest status | `POST /api/admin/facilities/{id}/status-override` | Admin |
| Correct the maximum capacity | `POST /api/admin/facilities/{id}/capacity-correction` | Admin |
| Full history with Admin names | `GET /api/admin/facilities/{id}/status-history` | Admin |

An override takes the same fields as a user report (and the same "at capacity
means full" rule) plus an optional `reason`. A capacity correction needs a status
to sit on; it never makes an old status look fresh, and it is not a status in the
public history. After an official has set a center's capacity, a user report
cannot change it (the form always sends the number, so the server keeps the
official one and says so in `message`); a later official change can.

**Facility IDs:** each facility gets a permanent key (its OpenStreetMap
reference, type + name for manual entries, or `user:<n>` for centers added in
the app). On every start the backend matches the data file to the database by
that key instead of rebuilding the table, so a place keeps its ID and its
history when the file is re-fetched or reordered. A place that disappears from
the file is removed together with its history. Centers added in the app live in
their own table, so re-fetching the file never removes them.

## Evacuation centers: add, approve, remove, restore

**Add a center (anyone, no login)**

1. Tap **Add evacuation center** (bottom left), then tap the map to place the pin.
   Drag the pin to adjust it, then tap **Continue**.
2. Fill in the form: name, type (Permanent or Temporary) and **maximum capacity**
   are required; barangay, address, contact number and a short note are optional.
   The location must be inside Batangas City (a rough box set in
   `BATANGAS_CITY_BBOX` in `config.py`). Tap **Save evacuation center**.
3. The place starts as **pending** (`"approval_status": "pending"`). Only the phone
   that sent it sees it (the phone ID is the `X-Phone-Id` header, the same one the
   reports use, stored hashed). Nobody else gets it in `/api/facilities`, and nobody
   else can read or update it by guessing its number. It shows "No status yet" and
   "Capacity: N people" until someone reports.
4. An Admin approves it (everybody sees it from then on) or
   rejects it (nobody but Admins sees it). Admins see a list of pending places with
   the exact details.

A place with the same name within 30 m of an existing one (an approved one, one
still pending, or one that was removed) is **not refused**: it is flagged, and the
Admin list shows `possible_duplicate` with the other place, its distance and
whether it was removed. The same phone cannot send the same place twice while it
waits (409), and one phone can have at most 5 places waiting
(`PENDING_PLACES_PER_PHONE`).

**Hide on this phone** happens in the browser only. The server never hears about
it and it never hides a center for anybody else. Hospitals and clinics cannot be
hidden. Nothing a user does can remove a center for everyone.

**Remove for everyone (Admin):** an approved evacuation center
is hidden from the map for all users. Its data and status history are kept for
**30 days** (`REMOVED_CENTERS_KEEP_DAYS` in `config.py`, or the environment
variable of the same name). An Admin can restore it until then.
After 30 days it is **deleted together with its history** by the purge (below).
Only an Admin can delete one sooner. Hospitals and clinics cannot be removed.

| Action | Endpoint | Who |
| --- | --- | --- |
| Add (starts pending) | `POST /api/evacuation-centers` | Anyone (header `X-Phone-Id`, optional) |
| List places waiting for approval | `GET /api/admin/places` (`?status=rejected` for rejected ones) | Admin |
| Approve | `POST /api/admin/places/{id}/approve` | Admin |
| Reject (optional `reason`) | `POST /api/admin/places/{id}/reject` | Admin |
| Remove for everyone | `DELETE /api/evacuation-centers/{id}` | Admin |
| List removed centers (with the day each is deleted) | `GET /api/evacuation-centers/removed` | Admin |
| Restore | `POST /api/evacuation-centers/{id}/restore` | Admin |
| Delete for good, now (a removed center or a rejected place) | `DELETE /api/admin/places/{id}` | Admin |

Every approve, reject, remove, restore and delete is written to the audit log with
the person's name. Adding is written to `action_log` with a hashed IP address
(never the address itself) and limited to 10 adds per IP and per phone per 10
minutes (`MANAGE_MAX_ACTIONS`, `MANAGE_WINDOW_SECONDS`).

**The purge:** `purge_removed_centers` deletes every center that has been removed
for more than 30 days, with its status history, its removal history and its old
action-log lines. Places that were rejected more than 30 days ago go too. A center
that was restored is never touched, and pending places are not purged. It runs
when the backend starts and from a script (run it from the `backend` folder, for
example once a day):

```
py scripts/purge_removed_centers.py
```

A center that comes from a data file (OpenStreetMap or `manual_facilities.json`)
would be read from the file again on the next start, so its key is also written to
the `deleted_facilities` table and skipped. To bring such a center back, delete
its row from that table. The audit log is never purged.

**Older databases** are upgraded by themselves on the next start (new columns on
`user_evacuation_centers`, `facility_removals` and `status_updates`, new table
`deleted_facilities`): centers that were already on the map become "approved",
older status updates become user reports, nothing is lost.

**Try it** (backend and frontend running; start the backend with
`STATUS_COOLDOWN_SECONDS=0` so repeated updates are not delayed; sign in with
`POST /api/auth/sign-in` for the Admin steps):

1. Add a center with capacity 100. You see it, with a dashed blue ring once the
   screens show `approval_status`; open the map from another browser and you do not.
2. As an Admin, `GET /api/admin/places`, then approve it. Now everybody sees it.
3. Update status: **Almost full**, people inside 85. Orange pin, orange bar,
   "85 / 100 people", "15 spaces left".
4. Update status: **Open**, people inside 100. The page shows the "saved as
   full" message; the pin and bar turn red and the status is **Full**.
5. As an Admin, remove it, restart the backend, refresh: it stays hidden.
   `GET /api/evacuation-centers/removed` lists it with `days_left`; restore it.

## Admin accounts

One role: **Admin** (the admin console design: one role, every Admin sees every screen). Every Admin can do
everything: reports, places, status overrides, accounts, the audit log, blocked phones,
advisories, official sources, emergency numbers and permanent delete. Nothing is locked
by role. The public has no account, and there is no public sign-up. Sign-in is checked on
the server (`backend/app/auth.py`, `require_admin`), not only hidden in the screens.

**Upgrading an existing database.** Accounts made with the old roles (`responder`,
`super_admin`) become Admins when the backend starts. It is idempotent (a second start
changes nothing), never wipes anything, writes one audit entry per account
(`user.role_migrated`, by `(system)`, with the old role) and a line in the server log.
Older audit entries keep the role they had at the time.

**Create the first Admin** (once, from the backend folder):

```
cd backend
py scripts/create_admin.py
```

It asks for a name and a password (not shown while you type, at least 8
characters). It refuses to run when an Admin already exists. That Admin
then signs in and creates the other accounts. The script uses the same
database as the backend (`typhoon.db` in the folder you run it from).

**How sign in works.** `POST /api/auth/sign-in` with a name and password returns
a `token`. Send it on every later request as `Authorization: Bearer <token>`.
The name is not case sensitive. Wrong name and wrong password give the same
message. After **5 wrong tries in a row** the account is locked for **15
minutes** (even the right password is refused until then, unless an Admin
unlocks it). A session ends after **30 minutes without use**; each request
moves the timer forward.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/api/auth/sign-in` | Anyone with an account | Sign in, returns the token |
| POST | `/api/auth/sign-out` | Signed in | End this sign-in (safe to call twice) |
| POST | `/api/auth/change-password` | Signed in | Change your own password (`current_password`, `new_password`); your other sign-ins end |
| GET | `/api/me` | Admin | Who is signed in and their role |
| GET | `/api/admin/users` | Admin | List accounts and whether they are locked |
| POST | `/api/admin/users` | Admin | Create an Admin account (`name`, `password`). A `role` is still accepted for one release and ignored: every account is an Admin |
| POST | `/api/admin/users/{id}/lock` | Admin | Lock until unlocked; signs the person out |
| POST | `/api/admin/users/{id}/unlock` | Admin | Unlock (also clears a wrong-tries lock) |
| POST | `/api/admin/users/{id}/reset-password` | Admin | Set a new password for someone (`new_password`); they are signed out everywhere |
| DELETE | `/api/admin/users/{id}` | Admin | Remove the account (its audit entries stay) |
| GET | `/api/admin/audit-log` | Admin | Newest first. `limit`, `offset`, `before_id`, `action`, `actor` (exact name), `person` (part of a name), `from`, `to` (dates, `YYYY-MM-DD`, UTC). The number of matches is in the `X-Total-Count` header |

No token, an unknown one or an expired one gives 401. A sign-in that is still alive but whose
account is locked or gone gives 403. You cannot lock or remove your own account, and the
last active Admin cannot be locked or removed (409). The map and status endpoints and
`POST /api/evacuation-centers` need no sign-in; the removed-centers list, removing and
restoring a center need an Admin.

**Audit log.** Every admin action is saved with the person's name, their role,
what it was done to and the time (UTC). Sign in, sign out and automatic locks
are logged too. Passwords and tokens are never logged, the IP is stored hashed
only, and entries are never edited or deleted. Later parts add an entry from
their admin routes with one call:

```python
from . import audit
audit.record(db, user, "report.resolve", target="report:12", detail={"note": "Team sent"}, request=request)
db.commit()   # commit together with the change itself
```

**Security details.** Passwords are stored hashed with scrypt. A sign-in token
is random and only its hash is stored. Sign-in is also limited per IP (20
attempts per 10 minutes).

**Settings to confirm** (`backend/app/config.py`, each can also be set with an
environment variable):

- `STAFF_IDLE_MINUTES`: 30 (`STAFF_IDLE_MINUTES`)
- `SIGNIN_MAX_WRONG_TRIES`: 5 (`SIGNIN_MAX_WRONG_TRIES`)
- `SIGNIN_LOCK_MINUTES`: 15 (`SIGNIN_LOCK_MINUTES`)
- `SIGNIN_IP_MAX_ATTEMPTS` / `SIGNIN_IP_WINDOW_SECONDS`: 20 per IP per 10 minutes
- `MIN_PASSWORD_LENGTH`: 8

**Run the checks** (needs `pip install -r requirements-dev.txt` once):

```
cd backend
py tests/test_accounts.py
```

It uses its own temporary database. It checks lockout and unlock, the idle
timeout, 401 without a sign-in and 403 for a locked or removed account on every Admin route, the
role migration, and the audit entries.

**Passwords.** Anyone signed in can change their own password
(`POST /api/auth/change-password`): a wrong current password is refused with a 403 and
counts toward a limit per person (5 in 10 minutes) and per IP (20 in 10 minutes), then
the answer is 429. A new password follows the same rules as account creation and must
differ from the current one. Your other sign-ins end; the one you used stays. **A
forgotten password no longer means recreating the account:** an Admin sets a new one
with `POST /api/admin/users/{id}/reset-password`, tells the person, and the person is
signed out everywhere, with their wrong-try count and automatic lock cleared. A lock an
Admin set by hand stays until unlocked. An Admin cannot reset their own password
that way (use change-password). Both actions are audited; passwords are never logged or
sent back.

The admin console has sign-in, account management, the audit log and Change password. It has no placeholder tabs.

**The admin console tabs.** On a computer: Live map, Facilities, Content and Accounts. On a phone
the bottom bar is Reports, Map, Facilities and More (More opens Content, Accounts, Audit log and
Change password).

- **Live map** (computer): the report list on the left and the map on the right; the list refreshes
  about every 10 seconds. A red bar at the top shows a new help request, with Open. Filters: type
  tabs All, Help requests and Hazards (with counts), and status chips All, New, Mine, Being handled
  and Resolved (Mine = reports you took that are still being handled). Help requests come first,
  then the longest waiting (server order). Unread reports have a blue dot and a pulsing pin.
- **Map box**: the "Map" box at the top right of the map is the legend (Help request, Hazard,
  Resolved) with a "Show facilities" box for the facility pins. Clicking a report pin shows a short
  box (kind, chip, title, place and time); the full details and buttons stay in the list card.
- **Report actions** (open a card): Take it or Release, Navigate, Resolve and Mark false; a hazard
  also has Verify, and a help request has Call. Hazards are resolved with Resolve like help
  requests: it takes the hazard off the public map and nobody gets a strike. Mark false needs a
  reason and counts toward the 3-strike phone block.
- **Facilities**: Waiting for approval, Removed, Rejected and Status history (override a status,
  correct the capacity, edit details, remove).

## Help requests and hazard reports

Two kinds of report, sent without an account. There are **no photos and no name
field**. A report has a `category`, a location and a short optional `note`; a
help request also has a required `contact` (a phone number the Admins can
call) and optional `people` and `can_move`. The exact location and the contact are
visible only to Admins (`backend/app/report_service.py`).

| Field | Help request | Hazard |
| --- | --- | --- |
| `kind` | `"help"` | `"hazard"` |
| `category` | Required, 1 to 40 characters: what the need is (for example "Trapped") | Required, 1 to 40 characters: what the hazard is (for example "Flooded road") |
| `latitude`, `longitude` | Required, inside Batangas City | Required, inside Batangas City |
| `contact` | **Required** | Optional |
| `note` | Optional, up to 140 characters | Optional, up to 140 characters |
| `people` | Optional whole number, 1 to 999 | Refused (422) |
| `can_move` | Optional: `"yes"`, `"no"` or `"unsure"` | Refused (422) |

Any other field (a name, a photo) is refused with 422. The incident form in the
frontend sends its type as `kind`, its text as `details`, `people` and `canMove`;
the API names them `category`, `note`, `people` and `can_move`, and its own `kind`
is the form's help / hazard mode.

- **"I need help"** (`"kind": "help"`) goes to Admins only and is never
  public. The sender sees only their own reports and a status: **New**, **Being
  handled** or **Resolved**.
- **Hazard** (`"kind": "hazard"`): people within **1 km** see an approximate spot
  with no details. It shows as **Unconfirmed** once **3 different phones**
  reported it, and as **Verified** once an Admin verifies it.
  Before either, a hazard is visible only to Admins and to the phones that
  sent it.

**Phone ID.** The browser makes a random value (16 to 64 letters, digits, `-` or
`_`; a UUID works) and sends it on every request as the header `X-Phone-Id`. It
is used for "my reports". It is **not proof of identity**, and clearing browser
data gives the phone a new one. Only its SHA-256 hash is stored.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/api/reports` | Public (`X-Phone-Id`) | Send a report (fields above). 201 (200 if this phone already reported this hazard) |
| GET | `/api/reports/mine` | Public (`X-Phone-Id`) | This phone's own reports, newest first: its own location, its `category` and a status. No contact, no people, no handler, no reason |
| GET | `/api/hazards/verified` | Public | No position needed. Every open Verified hazard in the city: an approximate spot, a status and the `category`, nothing else. The user site map reads this; "Hazards near me" is a 1 km filter in the frontend |
| GET | `/api/admin/reports` | Admin | The list for the Admin screens (poll about every 10 seconds). `status` (new, handling, resolved, all), `include_closed`, `kind`, `mine`, `since` filters |
| POST | `/api/admin/reports/{id}/take` | Admin | New to Being handled. Another Admin's report is taken over (reassigned to you); 409 only if it is closed |
| POST | `/api/admin/reports/{id}/resolve` | Admin | Needs `what_was_done` |
| POST | `/api/admin/reports/{id}/mark-false` | Admin | Needs a `reason` |
| POST | `/api/admin/reports/{id}/verify` | Admin | Hazards only. The public then sees it as Verified |

Admin endpoints use the sign-in token from the accounts section
(`Authorization: Bearer <token>`). No token gives 401. Take, resolve, mark false
and verify are each written to the audit log with the person's name
(`report.take`, `report.resolve`, `report.mark_false`, `report.verify`).

**Admin list.** Each call returns `refresh_seconds` (10), `new_help_count`
and `has_new_help` (true while any help request is still New: show the red
"Needs help" alert), `latest_report_id`, and `items`. Help requests nobody has
taken come first, longest waiting first. An item has the exact `latitude` and
`longitude`, `category` (and `categories`, every different category sent for a
hazard), `people` and `can_move` (help requests only, empty on hazards),
`contacts` and `notes`, who took or closed it, and for a hazard its
`hazard_state` (`pending`, `unconfirmed`, `verified`) and how many different
`phones` sent it. Use an item's `id` in the action endpoints.

**How hazards are grouped.** A hazard report within **100 m** of the first report
of an open hazard counts as the same hazard, whatever its category. The public and
the Admin item show the category of the first report. One phone counts once per hazard
(sending it again returns the earlier report). Take, resolve, mark false and
verify on a hazard apply to all its reports. A resolved or false hazard is closed:
a new report at that place starts a new hazard.

**The approximate spot.** The public sees the middle of a 250 m square around the
real spot. The same hazard always gives the same spot, and the near-me distance is
measured to that spot, not to the real one. Your position in `/api/hazards/nearby`
is used for the answer only and is not stored.

**False reports.** After 3 reports from one phone are marked false, that phone is
blocked from sending reports (403, the message says to call 911 in an emergency).
It can still read its own reports. This slows casual pranks only. Marking a hazard
false counts as one false report for each phone in it. The count is taken over the
reports still kept, and a block is kept after the reports are deleted. A report
marked false shows to its sender as "Resolved", without the reason.

**Limits.** Sending a report is limited per phone (a 30 second cooldown per kind,
6 an hour) and per IP (30 an hour), with the same sliding-window style as the other
limits (`backend/app/rate_limit.py`). Reading "my reports" and nearby hazards is
limited to 60 a minute per IP and per phone. IP addresses are stored hashed only.

**Deleting old reports.** Reports are deleted 30 days after they were sent. This
runs each time the server starts, and by script:

```
cd backend
py scripts/purge_reports.py
```

A server that stays running does not purge by itself until the next start, so run
the script now and then (for example once a day) if it runs for weeks.

**Settings to confirm** (`backend/app/config.py`, each can also be set with an
environment variable of the same name):

| Setting | Value |
| --- | --- |
| `REPORTS_KEEP_DAYS` | 30 |
| `REMOVED_CENTERS_KEEP_DAYS` | 30 (removed centers are deleted with their history after this many days) |
| `PENDING_PLACES_PER_PHONE` | 5 |
| `HAZARD_UNCONFIRMED_PHONES` | 3 |
| `FALSE_REPORTS_BEFORE_BLOCK` | 3 |
| `NEAR_ME_KM` | 1 |
| `GONE_FLAGS_TO_REVIEW` | 2 (different phones that must say "It is gone" before an Admin's hazard line shows `may_be_gone`) |
| `RESPONDER_REFRESH_SECONDS` | 10 |
| `HAZARD_MERGE_METERS` | 100 |
| `HAZARD_APPROX_METERS` | 250 |
| `CHAT_PROVIDER` | `placeholder` (or `gemini`: the model only picks a guide entry) |
| `GEMINI_API_KEY` | empty (only used when `CHAT_PROVIDER=gemini`; never commit it) |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `CHAT_TIMEOUT_SECONDS` | 15 (the Gemini call gives up after this long) |
| `REPORT_PHONE_COOLDOWN_SECONDS` / `REPORT_PHONE_MAX` / `REPORT_IP_MAX` / `REPORT_WINDOW_SECONDS` | 30 / 6 / 30 / 3600 |
| `REPORT_READ_MAX` / `REPORT_READ_WINDOW_SECONDS` | 60 / 60 |

**Run the checks** (needs `pip install -r requirements-dev.txt` once):

```
cd backend
py tests/test_reports.py
```

It uses its own temporary database. It checks that a help request is never
public, that a hazard is hidden beyond 1 km, that 3 different phones (not 3 reports
from one phone) make it Unconfirmed, Verified, the false report block, the purge,
the limits and the role checks.

**Checking the places rules (update 10):**

```
cd backend
py tests/test_places.py
```

It checks that a pending place is seen only by its sender, approve, reject, that
a user cannot remove or restore for everyone, admin removal and restore, the
30-day purge (also from the script and on start), "Reported by a user" versus
"Confirmed by official", that an override and a capacity correction keep the
history and record the name, and upgrading an older database. To run all
test files one after the other: `py tests/run_all.py` (each file needs its own
process, so do not run them in one `pytest` call).

**Older databases.** The `category`, `people` and `can_move` columns are added to
an existing `reports` table automatically when the server starts (and when
`scripts/purge_reports.py` runs). Reports sent before that keep working and show
an empty category.

**Not built yet:** the Admin screens for blocked phones (the server can already
list and unblock them).

## Weather, advisories, emergency numbers and the chatbot placeholder

Redesign part 4 (the last one). The user site reads the weather, advisories,
emergency numbers and the chatbot from the server. The Admin screens to post
advisories and edit numbers are not built.

| Method and path | Who | What |
| --- | --- | --- |
| `GET /api/weather` | public | Batangas City forecast |
| `GET /api/advisories` | public | Advisories, pinned first then newest. `?official=true` for official sources only (the Warnings tab), `?limit=` |
| `POST /api/admin/advisories` | Admin | Create: `title`, `details`, `organization`, `source_url`, `pinned` |
| `PATCH /api/admin/advisories/{id}` | Admin | Change any of `title`, `details`, `organization`, `source_url` |
| `POST /api/admin/advisories/{id}/pin` and `/unpin` | Admin | Pin or unpin (safe to call twice) |
| `DELETE /api/admin/advisories/{id}` | Admin | Delete |
| `GET /api/admin/advisory-sources` | Admin | The names that count as official |
| `POST /api/admin/advisory-sources` | Admin | Add a name: `name` |
| `PATCH /api/admin/advisory-sources/{id}` | Admin | Rename |
| `DELETE /api/admin/advisory-sources/{id}` | Admin | Remove (its advisories stay, no longer official) |
| `GET /api/emergency-numbers` | public | In the order to show them |
| `POST /api/admin/emergency-numbers` | Admin | Add: `number`, `name`, `description` |
| `PATCH /api/admin/emergency-numbers/{id}` | Admin | Change any of them (`"description": null` clears it) |
| `PUT /api/admin/emergency-numbers/order` | Admin | `{ "ids": [...] }`: every id once, in the new order |
| `DELETE /api/admin/emergency-numbers/{id}` | Admin | Remove |
| `POST /api/chat` | public | `{ "question": "..." }` gives `{ "answer": "...", "topic": null }` |

No token gives 401. Any signed-in Admin can use every `/api/admin/...` route above.
Every admin change is written to the audit log with the person's name
(`advisory.*`, `advisory_source.*`, `emergency_number.*`).

**Weather.** Open-Meteo needs no key. The forecast is cached for
`WEATHER_CACHE_MINUTES` (10). If the call fails, the last good forecast is served
with `is_stale: true`, a plain `notice` and `fetched_at` (the time it was
received); a copy is kept in the database, so this also works after a restart.
If there has never been a good forecast the answer is a plain 503, never made-up
numbers. A reply with a missing value counts as a failed call. After a failed call
the server waits `WEATHER_RETRY_SECONDS` (30) before asking again. `cyclone` is
always `null`: there is no reliable source yet, and the screen says to check PAGASA.

**Advisories.** Posted by hand only. The source list starts with PAGASA, NDRRMC and
Batangas City CDRRMO (table `advisory_sources`, filled once when the table is made;
an Admin edits it). An advisory is official when its `organization` matches a
name on the list, ignoring case and extra spaces, so editing the list changes the
badge on older advisories too. `source_url` is required and must be an http or https
link (the Updates tab needs a link to the original on every card).

**Emergency numbers.** Stored in the database. 911 ("National Emergency") and 143 ("Philippine Red Cross") are
filled in for a new database; an existing database does not get 143 by itself. The user site reads this list (`CHANGELOG.md`, Update 11 and Update 18).

**Chatbot (placeholder by default; Gemini optional).** One question in, one answer out. Nothing
is stored about who asked or what they asked: no database row, no phone ID, no log
of the question. The only memory is a per-IP counter for the rate limit, kept in
memory with the IP hashed. The answer ends with "AI-generated. Follow official
advisories first." The default answer says Silo is not available yet, to call 911 in
an emergency and to follow advice from the local authorities. The screen does not show which guide entry
or source an answer came from (the `topic` field stays in the API answer). Settings (`config.py`, all with
environment overrides): `CHAT_PROVIDER` (`placeholder`), `CHAT_MAX_QUESTION_LENGTH`
(200, the same as the chat box), `CHAT_IP_MAX_QUESTIONS` / `CHAT_IP_WINDOW_SECONDS`
(15 per 10 minutes per IP), `CHAT_TIMEOUT_SECONDS` (15, for the provider call),
`GEMINI_API_KEY` (empty, read from the environment or `backend/.env` only) and `GEMINI_MODEL`
(`gemini-3.1-flash-lite`). With `CHAT_PROVIDER=gemini` the model only CHOOSES one entry of the
checked guide (or none); the server answers with that entry's own text. The model never writes
an answer.

**Checked guide.** The text Silo may answer from is `backend/app/chat_guide.json`: a list of
entries with four fields each. `id` is a short unique name (lowercase letters, digits and
hyphens), `title` is the topic, `text` is the full answer in plain English (under 450
characters), and `source` names where the advice comes from (PAGASA, NDRRMC, DOH, DILG, DENR-MGB,
Philippine Coast Guard, UNICEF Philippines or Philippine Red Cross). The `hello` entry (source
SILONG) is the answer to a greeting or "what can you do?"; it names no topics and is not
safety advice. An owner must read and check every entry before an AI is connected: it is safety advice.
`chat_service.load_guide()` reads the file once, and `NOT_IN_GUIDE_TEXT` is the answer for a
question the guide does not cover. They are used only by the Gemini provider; with the default
placeholder the answers have not changed.

### Plugging in an AI later

The Gemini provider is built (`GeminiProvider` in `backend/app/chat_service.py`) but **off by default**.

- **How it works:** the question is sent to Gemini together with the checked guide. The model must
  reply with `{"topic": "<guide id>"}` or `{"topic": null}`. The server checks that the topic is
  exactly one guide id (anything else counts as null) and answers with that entry's own text, or
  with `NOT_IN_GUIDE_TEXT` for null. **The model only chooses a guide entry and never writes text**:
  nothing it says is shown. Questions about now (weather, roads, a place, whether a shelter is
  open) and questions that are not about typhoon safety are meant to get null.
- **Turn it on:** put `GEMINI_API_KEY=...` and `CHAT_PROVIDER=gemini` in `backend/.env` (see
  `backend/.env.example`), then restart the backend. `GEMINI_MODEL` is optional (default
  `gemini-3.1-flash-lite`). The key is read from the environment only. Never write it in code and
  never commit it. No key, or any failure (bad reply, HTTP 400 or 403): the placeholder answer. If
  Gemini is only slow or unreachable for a moment (timeout, network error, HTTP 429 or 5xx), the
  answer is `BUSY_TEXT`: "Silo is taking too long to answer right now. Please ask again in a
  moment." A longer wait can be set with `CHAT_TIMEOUT_SECONDS` in `backend/.env`.
- **Test it by hand:** `cd backend` then `py scripts/try_chat.py "What should I put in a go-bag?"`.
  It prints the provider, the topic and the answer, using the real provider from `.env`, and never
  prints the key. The automated tests use a fake and need no key or network.
- **Privacy:** free-tier Gemini data may be used by Google to improve its products, so people must
  not type personal details. Only the question is sent (never the phone ID, the IP or a header),
  and nothing about the question, the key or the reply is stored or logged (only the error type).
- **Return** `ChatAnswer(answer=<text without the ending>, topic=<guide entry or None>)` from any
  other provider you add. The ending line is added in one place (`_with_ending`), so a provider
  cannot forget it. A provider that is not built, fails or answers with nothing falls back to the
  placeholder and never crashes the screen (an unknown `CHAT_PROVIDER` also logs one warning).
- **Cost:** real AI calls can cost money. Keep the per-IP rate limit and the question length
  limit, and check them before connecting a key.

**Older databases.** The new tables (`advisories`, `advisory_sources`,
`emergency_numbers`) are created on the next start. No existing table gets a new
column in part 4. The starting rows (the three official sources, 911) are made only
when their table is first created, so something an Admin removed does not come
back. The weather copy uses the existing `cached_responses` table.

**Run the checks** (needs `pip install -r requirements-dev.txt` once):

```
cd backend
py tests/test_content.py
```

It uses its own temporary database and never calls Open-Meteo (the network call is
replaced). It checks the last-good-forecast fallback and the plain error, that only
an Admin can change advisories, sources and numbers, that public reads work and
pinned comes first, the chat shape and ending line, that the chat code makes no
network call, the fallback from an unbuilt provider, the Gemini provider with a fake model (it only picks a guide entry; no key or network), the length limit, the rate limit,
that nothing about the asker is stored, the audit entries, and an older database.
All four test files: `py tests/run_all.py`.

## Operations: .env, phone blocks, place edits, cleanup, demo data, API reference

**`backend/.env` is read automatically.** `config.py` loads `backend/.env` when the backend starts
(skips blank lines and `#` comments, removes simple quotes, no extra package). A variable that is
**already set in the real environment always wins** over the file, and a missing file is fine.
`backend/.env` is ignored by Git (`.gitignore`). `backend/.env.example` lists every setting; copy it
to `backend/.env` to change one. `DATABASE_URL` can be set there too.

**Blocked phones.** A phone is blocked from sending reports after 3 false reports. Before, a block
could never be undone. Now an Admin can:

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/api/admin/blocked-phones` | Admin | List `id`, `blocked_at`, `false_reports`, `expires_at`. Never the phone ID or its hash |
| POST | `/api/admin/blocked-phones/{id}/unblock` | Admin | Let that phone send reports again (audited) |

An unblocked phone starts with a fresh false-report count (a table `forgiven_phones` remembers
the date, hashed ID only). `BLOCK_EXPIRES_DAYS` (default **0 = never**) ends a block by itself
after that many days.

**Correct place details.** `PATCH /api/admin/places/{id}` (Admin) changes the
`name`, `address`, `barangay`, `contact` or `note` of an evacuation center that was **added through
the app**. Same limits as adding; send only the fields to change; an empty text clears a field except
the name. A new name that matches another center within 30 m is refused (409). The audit entry
(`place.edit`) holds the old and new values. Edits survive a restart because the startup sync rebuilds
the map row from the center's own row. **Not editable here (409/422):** hospitals and clinics, and
any center that comes from the data files (`facilities.json`, `manual_facilities.json`), because those
files are read again at every start and would overwrite an edit. Today the data files hold no
evacuation centers, so every center can be edited.

**Scheduled cleanup.** One background task runs every `PURGE_INTERVAL_MINUTES` (default **60**,
**0 = off**): old reports, removed centers and rejected places, sign-ins idle past the limit and
expired phone blocks. One job failing does not stop the others. The log gets the job name and counts
only. It stops cleanly when the server stops. The startup purge and the scripts still work. With
several server processes each runs its own copy (safe).

**Demo data.** `py scripts/seed_demo.py --db demo.db` fills a **separate** database with clearly marked
DEMO help requests, hazards (one with 3 phones, one verified), approved and pending places, and
advisories (one pinned). Add `--with-demo-staff` to also make two demo Admins ("Demo Admin" and "Demo Admin 2");
the script prints their passwords once. It prints which database it uses and **refuses the real
`typhoon.db`** (or any non-SQLite database) unless you add `--force`. Running it twice adds nothing.
Start the backend on it with `DATABASE_URL=sqlite:///./demo.db` (or in `backend/.env`).

**API reference for the frontend.** `docs/API.md` is generated from the app's own OpenAPI schema:
`cd backend` then `py scripts/generate_api_doc.py`. It has an introduction (sign-in, phone ID, roles, error
codes, four example flows) and a table per area with request and response fields. Run it again after you
change a route or a field (`--check` tells you if it is out of date).

**Run every check:** `cd backend` then `py tests/run_all.py` (this part: `py tests/test_ops.py`).

## Using a custom map

A custom map lets you hide icons you do not want while keeping place names.

1. In MapTiler Cloud, copy a Streets map, edit it, and **Publish** it.
2. Copy its map ID: the part between `/maps/` and `/style.json` in the map's
   style link.
3. Put the ID in `frontend/.env` as `VITE_MAPTILER_STYLE`.

A custom map belongs to one MapTiler account, and the key must come from the
same account. If a teammate needs the custom map, either share the key and map
ID privately (not through GitHub), or each person uses `streets-v2` with their
own key. The map shows pin icons either way.

## Updating facility data

Facility coordinates come from OpenStreetMap (free, no API key). With internet:

```
cd backend
py scripts/fetch_facilities.py
```

This writes `backend/data/facilities.json`. Restart the backend to load it.
Open the file to review it and delete any wrong entries. OpenStreetMap coverage
is uneven in the Philippines, especially for evacuation centers, so confirm the
official list with the Batangas City CDRRMO. If the file is missing, the backend
uses a small hardcoded hospital list instead.

Cleaning the data (both files are in `backend/data/` and are kept when the
script is re-run):

- `exclude.txt`: facility names to drop (wrong, closed, or moved).
- `manual_facilities.json`: facilities to add by hand, such as evacuation
  centers. Each entry needs `name`, `type` (`hospital`, `clinic` or
  `evacuation_center`), `latitude` and `longitude`; `address`, `contact` and
  `notes` are optional.

The script also skips clinics named after individual doctors (M.D., Dr., ...)
and lists them in its output.

Map data (c) OpenStreetMap contributors. Base map (c) MapTiler.

## Stopping the servers

Press `Ctrl+C` in each terminal. On Windows, it may ask
`Terminate batch job (Y/N)?`. Type `Y` and press Enter.

## Project structure

```
SILONG/
├── backend/
│   ├── scripts/                # create_admin.py, seed_demo.py (DEMO data), generate_api_doc.py (docs/API.md), purge scripts, fetch/backdate helpers
│   ├── .env.example            # Optional backend settings; copy to backend/.env (read automatically, ignored by Git)
│   ├── tests/                  # test_accounts.py, test_reports.py, test_places.py, test_content.py, test_ops.py, test_console.py, test_security.py, test_public_leaks.py, run_all.py (runs them all)
│   └── app/
│       ├── main.py             # FastAPI app, loads facilities, /api/facilities and the status routes
│       ├── content_routes.py   # Weather, advisories, official sources, emergency numbers
│       ├── content_schemas.py  # Request/response shapes for the above and the chat
│       ├── content_service.py  # Advisory, source and emergency number rules, starting rows, audit
│       ├── chat_routes.py      # POST /api/chat (only calls chat_service.answer)
│       ├── chat_service.py     # Chatbot: placeholder (default) and the Gemini provider (off by default)
│       ├── evac_routes.py      # Add a place (public, starts pending); remove / restore / removed list (Admin)
│       ├── evac_service.py     # Center keys, duplicate check, what is hidden from whom, action log
│       ├── place_routes.py     # Admin: pending list, approve, reject, delete for good, status override, capacity correction
│       ├── place_service.py    # Approval and removal rules, 30-day purge, upgrade of older databases
│       ├── status_admin.py     # Status override and capacity correction (history rows, audited)
│       ├── models.py           # SQL tables (facilities, status updates, user centers, removals, action log, users, sessions, audit log, reports, blocked phones)
│       ├── schemas.py          # Request/response shapes and status rules
│       ├── config.py           # 6-hour outdated rule, rate limits, city area, duplicate distance, sign-in rules
│       ├── rate_limit.py       # Per-IP and per-phone limits (status updates, add/remove/restore, sign in, reports)
│       ├── account_routes.py   # Sign in/out, /api/me, accounts, audit log endpoints
│       ├── account_schemas.py  # Request/response shapes for the above
│       ├── accounts.py         # Create, sign in, sessions, lock/unlock/remove
│       ├── auth.py             # Role check for admin routes (require_admin, optional_staff)
│       ├── audit.py            # audit.record(...) helper for admin actions
│       ├── security.py         # Password hashing, token hashing
│       ├── report_routes.py    # Send a report, my reports, nearby hazards, Admin list and actions
│       ├── report_schemas.py   # Request/response shapes for reports
│       ├── report_service.py   # Report rules: hazard groups, approximate spot, false reports, purge
│       ├── status_service.py   # Latest status / history, source of an update, capacity rule (automatic "Full")
│       ├── ops_routes.py       # Blocked phones: list and unblock (Admin)
│       ├── console_routes.py   # Admin console helpers: badge numbers (/api/admin/summary) and my recent actions (/api/admin/me/activity)
│       ├── console_schemas.py  # Shapes for the above
│       ├── console_service.py  # Counts and recent actions for the above
│       ├── settings_routes.py  # Contact settings: control-room number, support email and number
│       ├── settings_schemas.py # Shapes for the above
│       ├── settings_service.py # Contact settings rules and audit
│       ├── maintenance.py      # Scheduled cleanup task (every PURGE_INTERVAL_MINUTES)
│       ├── database.py         # SQLite connection
│       └── weather_service.py  # Open-Meteo forecast, cache, last good forecast
├── docs/
│   ├── API.md                  # Every route with its fields (generated: backend/scripts/generate_api_doc.py)
│   ├── REDESIGN.md             # Rules, roles and build status
│   ├── FRONTEND_TODO.md        # Checklist for the user site and an overview of the admin console
│   └── ADMIN_FRONTEND_HANDOFF.md  # Per screen: endpoints, fields, errors, refresh. For the admin frontend developer
├── admin/                      # The admin console: a separate frontend on port 5174 (see admin/README.md)
└── frontend/                   # The user site
    ├── .env.example            # Copy to .env and add your MapTiler key
    └── src/
        ├── App.tsx             # Routes: landing page at /, map at /map
        ├── api/client.ts       # Talks to the backend (one request helper, adds X-Phone-Id)
        ├── api/phoneId.ts      # The anonymous phone ID, made once and kept in localStorage
        ├── api/convert.ts      # Server time to Date, id to string
        ├── pages/MapPage.tsx   # MapLibre map + facility pins
        └── components/         # Top bar, round buttons, alerts panel, incident form, plus:
            ├── FacilityPanel.tsx      # Details panel: status, last updated, "Hide on this phone" button
            ├── CapacityIndicator.tsx  # Capacity bar, "Capacity: N people", "Capacity not set"
            ├── StatusForm.tsx         # Update status form (own statuses for centers vs hospitals)
            ├── statusInfo.ts          # Status labels, time labels, capacity colors
            ├── AddEvacCenter.tsx      # "Add evacuation center" button, pin placement
            ├── EvacCenterForm.tsx     # Details form for a new center
            └── StatusPanel.css, EvacManager.css   # Styles for the above
```

## Next steps

Based on the project documentation (`docs/FRONTEND_TODO.md`, section 8) and `CHANGELOG.md`:

- Chatbot: the fixed placeholder answer works. The guide is a file in the repo (`backend/app/chat_guide.json`) that a person edits; a wrong-answer report needs backend support, followed by an AI provider (see "Plugging in an AI later").
- User site, Part 3: the phone layout, following the phone mockup.
- Verified hazards: the map reads `GET /api/hazards/verified`, so it no longer needs `NEAR_ME_KM=30` in `backend/.env`. "Hazards near me" is a 1 km filter in the frontend (`NEAR_ME_KM = 1` in `MapPage.tsx`).
- Cancel a report: the user site can cancel a report while it is New, from the map card and from My Reports.
- "It is gone" button for hazards: the user site has an "It is gone" button on a hazard card. It needs location on, asks an Admin to check the hazard again, never hides it, and does not keep the position. The admin console shows an amber "May be gone: please check again" chip when two or more phones said it, and the Admin decides whether to resolve the hazard.
