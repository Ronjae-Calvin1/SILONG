# Change log

Short log of what changed in each update, newest first.

## Update 76 — Backend: the weather log names why a call failed
Log text only; no change to what people see. When the weather call fails, the warning in the backend log now says what kind of failure it was, and for an HTTP error the status number and the Retry-After wait if Open-Meteo gave one (for example `HTTPError 429 Too Many Requests, Retry-After 60`), so a 429 (too many requests, common from shared hosting addresses) can be told apart from a 403 or a timeout. It still never logs the web address or any reply text. New test: `test_a_failed_weather_call_is_logged_with_its_kind_and_http_status_only`.
Backend owner: please review `_why` in `backend/app/weather_service.py`.

## Update 75 — Deployment: Vercel config for the user site and the admin console
Config only, no code change. `frontend/vercel.json` and `admin/vercel.json` send every address to `index.html`, so reloading `/map` or `/live-map` does not give a 404 (both sites use page addresses). The admin file also sends `X-Robots-Tag: noindex, nofollow` so search engines do not list the console. The files hold no keys or secrets: the Gemini key goes only in the backend host's environment settings, and `VITE_API_URL`, `VITE_MAPTILER_KEY` and `VITE_MAPTILER_STYLE` go in each Vercel project's environment settings. Meant for the `deploy/demo` branch.

## Update 74 — Silo no longer shows where its answers come from
Text changes only. The answer card no longer shows the guide topic chip or the "From the SILONG guide" line (the `topic` field stays in the `POST /api/chat` answer; the screen just does not show it). The "How Silo answers" box says "Silo gives general typhoon safety tips. It can be wrong, so follow your local authorities first." The default and error texts say "follow advice from your local authorities" instead of naming PAGASA, NDRRMC and the CDRRMO, and "I don't have an answer for that" replaces "I don't have that in my guide" (`chat_service.py`, `AskSiloPanel.tsx`). The `hello` guide entry is now "Hi, I'm Silo. Ask me a question about staying safe in a typhoon." and lists no topics. The answers that name PAGASA, NDRRMC or the CDRRMO as where to get warnings (the wind signals and "Where to get official updates" entries) stay: they are advice, not a source note. The ending "AI-generated. Follow official advisories first." and the 911 line stay. The unused `.silo-topic` and `.silo-source` styles are removed. Test: the not-in-guide and placeholder texts name no source and do not say "guide".
Backend owner: please review `backend/app/chat_service.py`, `backend/app/chat_guide.json` (the `hello` entry) and `backend/tests/test_content.py`; frontend: `AskSiloPanel.tsx` and its CSS.

## Update 73: Warnings and Updates split, Refresh buttons (2026-12-05)
- Backend: every advisory has a `kind`, `"warning"` or `"update"`. `GET /api/advisories?kind=` filters by it; the admin create and edit accept it. An older database gets the column at start: official posts stay warnings, the others become updates. New tests in `test_content.py`.
- Admin console, Content: separate Warnings and Updates sections, "Add warning" and "Add update" (update form: Title, Summary, Source, Link to the original post; the link is still required), "Move to Updates" and "Move to Warnings".
- User site: the Warnings tab shows official warnings only, the Updates tab shows updates only. Both tabs get "Last checked" and a Refresh button; the list stays on screen while it refreshes.
- `docs/FRONTEND_TODO.md`: item U8.
  
## Update 72 — Docs: README admin tabs and the frontend to-do brought up to date
Docs only. README: the admin console list no longer mentions personal recent actions (removed in Update 53), the Audit log row says it is the history, and a new "The admin console tabs" paragraph describes the Live map (type tabs, status chips with Mine, the red new-help bar, unread dots), the "Map" box and pin box, the report actions (hazards are resolved with Resolve) and Facilities. `docs/FRONTEND_TODO.md`: boxes in sections 3 and 4 that the code already does are ticked, with what the code does (phone ID on every call that takes it, one advisories call split by `is_official`, chat answers from the guide, a report marked false shows as Resolved, only Verified hazards on the map); 4.12 is one line; Part 3 is split (admin console done, user site open); the "Later" list gains the seed test fix, the takeover improvements, the tablet layout and the route line. Rejected places, pending places in the list and the address lookup stay open.
Backend owner: no code change; please review `README.md` and `docs/FRONTEND_TODO.md`.

## Update 71 — Backend: Silo asks to try again when the AI is slow
When the Gemini provider times out, cannot be reached, or Google answers HTTP 429 or 5xx, Silo now answers "Silo is taking too long to answer right now. Please ask again in a moment. If you are in danger, call 911." (`BUSY_TEXT` in `chat_service.py`) instead of "Silo is not available yet". Every other failure (no key, a bad reply, HTTP 400 or 403) still gives the placeholder, and the default placeholder provider never says "busy". Nothing about the question is logged; the log line names only the provider and the error type. The answer still ends with the usual ending. Tests: the failure test is split, and a new test checks each "busy" case. Tip: `CHAT_TIMEOUT_SECONDS` in `backend/.env` (default 15) gives Gemini longer to answer.
Backend owner: please review `backend/app/chat_service.py` and `backend/tests/test_content.py`.

## Update 70 — Backend: Silo answers greetings, loosely worded questions and 10 more topics
The checked guide (`backend/app/chat_guide.json`) has 26 entries now (was 15). New: `hello`, the answer to a greeting, a thank-you or "what can you do?" (source SILONG, not safety advice), and ten safety topics: storm surge, trapped by rising water, during the storm, landslide warning signs, securing your house, generators and candles, leptospirosis after wading in floodwater, dengue after floods, boats and sea travel, and power outage. The Gemini instruction in `chat_service.py` now picks `hello` for greetings and picks the closest entry even when a question is worded loosely, has typos or is in Filipino, Tagalog or Taglish; questions about now and questions that are not about typhoon safety still get "not in my guide". The model still only CHOOSES an entry; the answer is always the entry's own text. `backend/tests/test_content.py` now allows 12 to 30 guide entries (was 12 to 16). The default placeholder provider is unchanged.
Backend owner: please read the 11 new entries in `chat_guide.json`: they are safety advice and must be checked by a person.

## Update 69 — Frontend: map Legend like the admin console's
The user map's color key is now a Legend built like the admin console's: a "Legend" header with a chevron that folds it, then three sections. **Facility status**: Open, Almost full, Full, Closed and No status yet (white with a dark edge). **Hazards**: one "Hazard" line (the amber "!"). **Your reports**: small copies of your own pins, the red "!" for a help request and the amber circle with a white triangle for a hazard report. On the computer it sits at the top right of the map, open at first; a side panel (Emergency, Report, Add evacuation center, Ask Silo) covers it while open. On a phone it is a "Legend" chip just above the weather strip, folded at first, and the list opens upward. Every color has its word beside it and matches the pins. Facility types (E, H, C), an Unconfirmed hazard line and "Waiting approval" are left out on purpose.
Backend owner: no backend change; please review `frontend/src/components/MapLegend.tsx` and `MapLegend.css`.

## Update 68 — Frontend: Early Warning Alerts tabs as one segmented control
The Weather, Warnings and Updates tabs in the Early Warning Alerts panel are now one segmented control, like the admin console's type tabs: a light track on the blue panel, white text and icons, and the chosen tab as a raised white segment with blue text. The icons stay beside the labels. Same on the computer and the phone; only `MapPage.css` changed (the phone sizes in `PanelUpdates.css` still apply).
Backend owner: no backend change; please review `frontend/src/pages/MapPage.css`.

## Update 67 — Admin computer: selected card color
The report you chose in the computer list is now filled with a light blue (stronger than the paler blue of a report not opened yet) and has a thin blue edge, instead of only a blue ring. The colored left edge (red help request, amber hazard) stays. A chosen report is always marked read, so the two blues never sit on the same card.
Backend owner: no backend change; admin owner, please review `admin.css`.

## Update 66 — Admin computer: Mine chip
The computer Live map status chips are now All, New, **Mine**, Being handled and Resolved, like the phone. Mine lists the reports you took that are still being handled (the server's `status=handling&mine=true`); its count shows on the All tab, like the others. Your own reports also show a "Mine" chip instead of "Being handled" on the computer cards (from Update 65's shared chip list).
Backend owner: no backend change; admin owner, please review `LiveMapPage.tsx` and `useReports.ts`.

## Update 65 — Admin computer: short box over a report pin
On the computer Live map, choosing a report (by its pin or its card in the list) now also opens a short box over its pin, like the facility box: the type, the chips, the title, the place and how long ago it was sent, and "Details and buttons are in the list." The full details and the buttons stay in the list card, which opens and scrolls into view as before. The box follows the selection, renews its text on every refresh, and stays closed after × until another report is chosen. The chip text now comes from one place (`reportChips` in `format.ts`) for the cards, the phone and this box.
Backend owner: no backend change; admin owner, please review `LiveMap.tsx`, `LiveMapPage.tsx`, `Chips.tsx`, `format.ts` and `admin.css`.

## Update 64 — Admin phone: More screen polish
The phone More screen starts with a name card: the initials in a blue circle, the name and "Admin". Content, Accounts and Audit log now open under the same white top bar as a report page (a large back chevron and the page name) instead of the "← Back to More" link, and the page name is not repeated below it. On the phone, Content's Refresh is a small round icon at the right of the description (on the computer it keeps the word, with an icon), and the section buttons (Advisories, Official sources, Emergency numbers, Contact settings; Admins, Blocked phones, Audit log) are bigger, in a 2 x 2 grid. The four Facilities tabs (Update 63) are also a 2 x 2 grid, so they fit on a 320 px screen.
Backend owner: no backend change; admin owner, please review `PhoneConsole.tsx`, `ContentPage.tsx` and `admin.css`.

## Update 63 — Admin phone: Facilities tabs like the computer
The phone Facilities screen now has the same four parts as the computer, as tabs: **Waiting** (for approval: Approve, Reject, Edit), **Removed** (Restore, and Delete now with the typed-name check), **Rejected** (Approve, Delete now) and **History**. History picks a facility on the map (one whose latest status was sent by a user comes first, as on the computer), shows its status now and its whole status history, and has Fix the status, Correct capacity and Remove (evacuation centers). This replaces the old "Fix a status" list. Editing the details of a facility already on the map stays on the computer.
Backend owner: no backend change; admin owner, please review `PhonePlaces.tsx` and `admin.css`.

## Update 62 — Admin phone: My location, layer counts, alert to map
The phone map has a round **My location** button (bottom right): it asks the browser for the position, moves the map there and shows a blue dot; with location off it says "Turn on location to see where you are." The dot is drawn only on this phone. The layer buttons now show how many open reports are on the map: **Help N** and **Hazards N** (the first button was called "Reports" but only showed help requests). The red "New: Needs help" alert has a new **Map** button that opens the map on that pin with its card; **Open** still opens the report page.
Backend owner: no backend change; admin owner, please review `LiveMap.tsx`, `PhoneConsole.tsx` and `admin.css`.

## Update 61 — Admin phone: clearer map card
Tapping a pin on the phone map still opens the floating card, now with more to read: the type with its icon, the chip, the title, then Location, Distance from you, Same area (other open reports within 200 m, counted on the phone from the reports already on the map; the server only groups hazards), Reports (hazard: how many from how many phones) and Contact (help request). The buttons are the same as on the report page (Take it or Release, Call, Verify, Navigate, Resolve, Mark false) plus Open, in two columns; an odd last button takes the whole row. The card is at most about two thirds of the map and scrolls inside, and a × button closes it (the Legend comes back).
Backend owner: no backend change; admin owner, please review `PhoneConsole.tsx`, `ReportActions.tsx` and `admin.css`.

## Update 60 — Admin phone: map without zoom buttons, Legend that opens upward
The phone map no longer shows the + and − buttons (people zoom with two fingers), so they no longer cover the Reports layer button. A **Legend** chip at the bottom left, just above the bottom bar, opens a small card upward: Help request and Hazard colors, and the Evacuation center, Hospital and Clinic pins (faded when the Facilities layer is off). It is folded when the console opens and hidden while a report card is open. On the computer, the + and − buttons stay, now at the top left of the map, beside the report list. `docs/FRONTEND_TODO.md` also lists the new desktop parts D1 to D3 and the user-site part U6.
Backend owner: no backend change; admin owner, please review `LiveMap.tsx`, `PhoneConsole.tsx` and `admin.css`.

## Update 59 — Admin phone: Reports tabs and report detail fixes
The phone Reports screen now has the same type tabs as the computer: **All**, **Help requests** and **Hazards**, with the number of unread open reports on the last two. Under them, the status chips are All, New, Mine, Handling and Resolved, in one row that scrolls sideways (counts show on the All tab only, as on the computer). On a report: the buttons at the bottom no longer cover the bottom bar (they stay just above it), a help request now has **Call** there too, an odd last button takes the whole row, and a white top bar with a back chevron and the report number (for example "Report SIL-0008") replaces the "← Back to reports" link. Buttons are unchanged otherwise: Take it (Release after you take it), Call, Verify (hazard, until verified), Navigate, Resolve, Mark false.
Backend owner: no backend change; admin owner, please review `PhoneConsole.tsx`, the new `PhonePageBar.tsx`, `ReportActions.tsx` and `admin.css`.

## Update 58 — Admin: new report card look (computer and phone)
Report cards on the computer Live map and the phone Reports list now look the same: a white rounded card with a thicker colored left edge (red help request, amber hazard, grey closed) on a light grey list. The type label has an icon (warning sign for Needs help, megaphone for Hazard) and every chip has a small icon (clock New, person Mine or Being handled, question mark Unconfirmed or Pending, shield Verified, check Resolved, cross False or Cancelled). Unread cards keep the light blue background, the blue dot and the bold title. The selected card on the computer has a blue ring. The order is unchanged; its label is now "Help requests first, then longest waiting" (phone: "Help first · longest waiting first"), because the list is not ranked by danger.
Backend owner: no backend change; admin owner, please review `ReportCard.tsx`, `Chips.tsx`, the new `MiniIcon.tsx`, `LiveMapPage.tsx`, `PhoneConsole.tsx` and `admin.css`.

## Update 57 — Admin phone: one text size scale
On a phone, the admin console now uses one text scale: nothing smaller than 12 px, body text 15 to 16 px, card titles 17 to 18 px and page titles 20 to 22 px, growing a little from 320 px to 430 px wide. Buttons now use the page size (before, the browser made them about 13 px); main buttons are 44 px tall and chips 40 px. Inputs are 16 px so an iPhone does not zoom in. A long Admin name in the header ends with "…", and on a short screen the header and bottom bar are lower. `docs/FRONTEND_TODO.md` has a new section 9 with the agreed admin phone parts P0 to P7. Computer layout unchanged.
Backend owner: no backend change; admin owner, please review `admin.css`.

## Update 56 — Admin phone: "More" tab with Content, Accounts and Audit log
The last tab of the phone admin bottom bar is now **More** (three dots) instead of Me. It keeps the name, the sign-out time, the control-room call, Change password and Sign out, and adds a list: Content, Accounts and Audit log. Each opens the same screen as the desktop, with "← Back to More" at the top; on a phone the Accounts and Blocked phones tables show one card per row. The README line about the admin side is also corrected (the recent-actions panel was removed in Update 53), and `docs/ADMIN_FRONTEND_HANDOFF.md` is restored: in Update 55 it was replaced by a copy of `CHANGELOG.md` by mistake.
Backend owner: no backend change; admin owner, please review `PhoneConsole.tsx`, `BlockedPhonesPanel.tsx` and `admin.css`.

## Update 55 — Admin phone: bottom bar icons and "Facilities" name
The phone admin bottom bar now shows an icon above each label, a taller header, and new-item badges that screen readers can read (merged from `feature/fix-admins`). The third tab is now called **Facilities** instead of Places, the same name as the desktop tab and the user site. Also in `main` without a pull request: the All tab on the Live map no longer shows a count badge (`2d59373`), and the map zoom + and − buttons have a new look (`10f3eef`).
Backend owner: no backend change; admin owner, please review `PhoneConsole.tsx`, `LiveMapPage.tsx`, `admin.css` and `docs/ADMIN_FRONTEND_HANDOFF.md`.

## Update 54 — Admin: make the Audit log easier to read
Audit entries now show plain-language sentences with colored action tags, concise readable detail summaries, day grouping, and `SIL-0008` report references. Sensitive values remain redacted; unknown actions keep a readable fallback. Filters, paging and total counts are unchanged.
Backend owner: no backend change; admin owner, please review `AuditLogPanel.tsx`, `activityUtils.ts` and `admin.css`.

## Update 53 — Admin: remove My recent actions
Removed the My recent actions panel and its Handled today number from the desktop name menu and phone Me screen. Change password and Sign out remain. The backend activity endpoint remains available; the admin frontend no longer calls it. `activityUtils.ts` stays because the Audit log uses it.
Backend owner: no backend change; admin owner, please review `UserMenu.tsx`, `PhoneConsole.tsx`, `admin.css` and `admin/README.md`.

## Update 52 — Admin: unread map-pin pulses
New unread reports pulse on the admin map: help requests in red and hazards in softer amber. Pulsing stops when a report is opened or taken, or five minutes after it was created; reduced-motion users see a still ring. The original missing-pulse symptom was caused by reduced-motion settings: enabling Windows animation effects restored the pulse.
Backend owner: no backend change; please review `LiveMap.tsx`, `LiveMapPage.tsx`, `PhoneConsole.tsx` and `admin.css`.

## Update 51 — Admin: unread report indicators
Unread open reports are highlighted with a blue dot and stronger title. Opening a report marks it as read; unread counts appear on the Live map type tabs. Read ids are stored per browser in localStorage and pruned after reports leave the open list.
Backend owner: no backend change; please review `LiveMapPage.tsx`, `PhoneConsole.tsx`, `ReportCard.tsx`, `useReports.ts` and `admin.css`.

## Update 50 — Admin: Live map report type tabs
The Live map list now has All, Help requests and Hazards tabs with counts of open reports. A tab filters both the report list and map; the status chips and Show facilities control remain. Frontend only: `LiveMapPage.tsx`, `useReports.ts`, `admin.css`.
Backend owner: no backend change; admin owner, please review the listed admin files.

## Update 49 — Frontend: smooth menu exit
On phones, closing the menu now slides it off screen while the backdrop fades away. The menu stays mounted until the 200 ms exit finishes; when reduced motion is enabled, it closes immediately. Dashboard action-panel exits are unchanged.
Backend owner: no backend change; please review `HamburgerMenu.tsx`, `HamburgerMenu.css` and `MapPage.tsx`.

## Update 48 — Frontend: compact map legend, "facilities" wording
The map uses the same compact horizontal key on desktop and phones, above the weather strip. It labels the four facility status colors: Open, Almost Full, Full and Closed. It replaces the old color strip at the bottom of the map and in the side card (`StatusLegend.tsx` is removed). The two hazard colors are CSS variables (`--hazard-unconfirmed`, `--hazard-verified`) in `tokens.css`. Text a person reads now says "facilities" where it means hospitals, clinics and evacuation centers (the list count, the About text, two FAQ lines, one filter label). Frontend only: `MapLegend.tsx`, `MapLegend.css`, `MapPage.tsx`, `MapPage.css`, `FacilityList.tsx`, `FilterChips.tsx`, `MenuPages.tsx`, `NearbyHazards.css`, `tokens.css`; `StatusLegend.tsx` removed.
Backend owner: no backend change; please review the frontend files listed.

## Update 47 — Frontend: small fixes (menu heading, no pulse ring, tap again to close)
The menu header (logo and the SILONG meaning) has more space above and at the left. The pulsing ring behind the pin in "Add evacuation center" is removed (the hazard pulse on the map is not changed). On the map screen, tapping the Report button or the weather strip a second time now closes its panel, like the Emergency and Ask Silo buttons already did; the buttons and the strip also set `aria-expanded`. Frontend only: `HamburgerMenu.css`, `AddEvacCenter.css`, `AddEvacCenter.tsx`, `ActionRail.tsx`, `WeatherStrip.tsx`, `MapPage.tsx`.
Backend owner: no backend change; please review the frontend files listed.

## Update 46 — Docs only: Chatbot tab and hazard buttons
The admin docs no longer say the console has a Chatbot tab. The chatbot guide is the file `backend/app/chat_guide.json`, edited by a person in the repo. `docs/ADMIN_FRONTEND_HANDOFF.md` and `docs/FRONTEND_TODO.md` now say that hazards have Take it and Release, and that the map reads `GET /api/hazards/verified` every 20 seconds. Docs only; please review the wording.
Backend owner: no backend change; please review the frontend files listed.

## Update 45 — Admin console: Chatbot tab removed
The admin console no longer has the "Planned" Chatbot tab or its route. The chatbot guide is a file in the repo (`backend/app/chat_guide.json`) that a person edits, so there is nothing to manage in the console. The phone Me tab text now says that accounts, emergency numbers and advisories are managed by an Admin on a computer. Frontend only.
Backend owner: no backend change; admin owner, please review `DesktopConsole.tsx` and `PhoneConsole.tsx`.

## Update 44 — Admin console: "May be gone" and Cancelled reports
A hazard that two or more different phones said "It is gone" now shows an amber "May be gone: please check again" chip in the admin console; with one phone it shows small text "1 said it is gone", and the details list how many phones said it. No phone id is shown. The hazard stays on the map until an Admin resolves it. A report cancelled by its sender shows a grey "Cancelled by sender" chip, has no action buttons, appears in the Resolved filter and as a grey pin on the live map. Frontend only; no route or field was added.
Backend owner: no backend change; admin owner, please review the admin files listed.

## Update 43 — Frontend: "It is gone" button for hazards
A hazard card of another person now has an "It is gone" button next to "I see this too". It sends the person's position once to `POST /api/hazards/{id}/gone` (not stored) and shows "Thanks. An Admin will check this again."; without location it shows "Turn on location to say a hazard is gone." and sends nothing. Server errors such as "You need to be near this hazard to say it is gone." are shown as written. The hazard is never hidden.
Backend owner: no backend change; please review the frontend files listed.

## Update 42 — Take it for hazards, and faster refresh on the user site
The hazard card in the admin console now has "Take it" and "Release", like a help request: taking a hazard marks its group as Being handled and the sender sees it in the tracker. The user site now reads its own reports and the Verified hazards every 20 seconds instead of every 60, so an Admin's Verify, Take it or Resolve shows up sooner (the server limit of 60 reads a minute per phone and per IP is not reached). No route or field changed.
Backend owner: no backend change; admin owner, please review `admin/src/components/ReportActions.tsx`.

## Update 41 — Frontend: Cancel a New report from My Reports
My Reports now has a "Cancel report" button on each report that is still New (and not verified). It asks "Cancel this report?" first, calls `POST /api/reports/{id}/cancel`, shows the server's message for 4 seconds, refreshes the list and takes the pin off the map. Server errors such as "An Admin is already handling this..." are shown as written, and the list is read again when the status moved.
Backend owner: no backend change; please review the frontend files listed.

## Update 40 — Frontend: Cancel a New report from the map
The card of your own pin now has a "Cancel report" button while the report is still New (and the hazard is not verified). It asks "Cancel this report?" first, then calls `POST /api/reports/{id}/cancel`, shows the server's message for 4 seconds and takes the pin off the map. A cancelled report shows as a grey "Cancelled" in My Reports, and server errors (for example "An Admin is already handling this...") are shown as written.
Backend owner: no backend change; please review the frontend files listed.

## Update 39 — Frontend: the map reads all Verified hazards
The user site map now asks `GET /api/hazards/verified` once at start and every 60 seconds, with no position and no new request when the map moves. "Hazards near me" is unchanged: a 1 km filter in the frontend with the dashed circle. A failed refresh keeps the hazards already on the map.
Backend owner: no backend change; please review the frontend files listed.

## Update 38 — Frontend: Silo chat tidy-up
The Ask Silo footer no longer repeats "AI-generated. Follow official advisories first.", because the server already ends every answer with it; the footer keeps only the offline line, and the "0 / 200" counter stays on the right. The suggested question "How do I report a flooded road?" (no guide entry) is now "Where do I get official updates?" (guide entry `official-updates`). No route or field changed.
Backend owner: no backend change; please review the frontend files listed.
The menu entry "My Suggested Places" is now "My Suggested Facilities" (menu row, page title, phone tab and the loading and empty texts). The to-do file has the finished user-site items ticked.

## Update 37 — Backend: Gemini provider (built, OFF by default)
Built `GeminiProvider` in `chat_service.py` (standard library only, no new package) and registered it as `gemini`. It is used only when `CHAT_PROVIDER=gemini` and `GEMINI_API_KEY` is set; the default stays the placeholder. The model only picks which guide entry matches the question (or none): it never writes text. The server checks the pick is exactly a guide id and answers with that entry's own text (`NOT_IN_GUIDE_TEXT` for none); a bad reply, HTTP error, timeout or missing key falls back to the placeholder. Only the question is sent; the question, the key and the reply are never logged or stored. New settings `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-3.1-flash-lite`), commented lines in `.env.example` (with the free-tier privacy note), and `backend/scripts/try_chat.py` to try it by hand. No key is needed for the tests or the default. The model call allows 512 output tokens, so a model that thinks before it answers cannot run out before it writes the choice. The chat tests ignore the owner's real `backend/.env` (provider, key, model), so a real key is never used by the tests. The route, its limits and the frontend are unchanged. The "provider not built" test now uses `not-built-provider`, and the provider-list assertion now includes `gemini`. Added tests with a fake model and updated the README.
Backend owner: please review `chat_service.py` and the new tests.

## Update 36 — Backend: checked chat guide file and loader
Added `backend/app/chat_guide.json`, a guide of 15 short typhoon-safety entries (`id`, `title`, `text`, `source`), and `load_guide()` and `NOT_IN_GUIDE_TEXT` in `chat_service.py`. The guide is read once and kept in memory; a missing or invalid file gives a clear error. No AI is connected and nothing calls the guide yet: there is no change to the route or to the answers. Added tests (entry count, ids, fields, length, no links or phone numbers, placeholder unchanged) and one README paragraph.
Backend owner: please read `chat_guide.json`: it is safety advice and must be checked by a person.

## Update 35 — Backend: "It is gone" for hazards
New public route `POST /api/hazards/{hazard_id}/gone` (X-Phone-Id required; body: the person's `latitude` and `longitude`, checked like `/api/hazards/nearby` and never stored). It only asks an Admin to check again: it never hides or changes the hazard. Only an open Unconfirmed or Verified hazard can be flagged (anything else gives the same 404), the person must be within `NEAR_ME_KM` of the hazard's approximate spot (else 403), one phone counts once, and the answer is only `{"ok": true}`. New table `hazard_gone_flags` (created on start, also for older databases; the purge deletes the flags of hazards that no longer exist) and new setting `GONE_FLAGS_TO_REVIEW` (default 2). Admin hazard lines get `gone_reports` and `may_be_gone`. A new flag also makes the hazard line show up in an Admin poll with `?since`, without touching any report's `updated_at`. Hazards on the map are unchanged. The user site and the admin console still have to be switched to it. Added tests and regenerated `docs/API.md`.
Backend owner: please review `report_service.py`, `report_routes.py`, `models.py` and the new tests.

## Update 34 — Backend: a sender can cancel their own report
New public route `POST /api/reports/{report_id}/cancel` (X-Phone-Id required, no body). Only the phone that sent the report can cancel it, and only while it is New (for a hazard, also not yet Verified); a report of another phone or one that does not exist gives the same 404, and a report that is being handled, Verified or already closed gives a 409 with a plain message. Cancelling twice is safe. New report status `cancelled`: closed, not a false report, left out of the open counts, the New queue and the public hazard routes; the sender sees "Cancelled" in `GET /api/reports/mine`, and Admins see it with `include_closed` or `status=resolved` / `all`. A cancelled hazard report leaves its group without changing the hazard the public sees. Hazards on the map are otherwise unchanged. The user site and the admin console still have to be switched to it. Added tests and regenerated `docs/API.md`.
Backend owner: please review `report_service.py`, `report_routes.py` and the new tests.

## Update 33 — New public route: all Verified hazards
New public route `GET /api/hazards/verified`: every open hazard that an Admin verified, anywhere in the city, as an approximate spot with a status and no details; it needs no position and has the same read limit as the near-me route. `GET /api/hazards/nearby` and `NEAR_ME_KM` are unchanged. The user site still has to switch to the new route. Added a test, a read-limit test and the leak-sweep entry; added one line to `docs/FRONTEND_TODO.md` (4.14) and regenerated `docs/API.md`.
Backend owner: please review `report_service.py`, `report_routes.py` and the new test.

## Update 32 — Audit target privacy and wording
Blocked-phone audit targets now use the Blocked phones row id instead of a phone hash fragment; older audit rows keep their old target. Updated the test and the my-activity and my-reports wording in the docs.
Backend owner: please review `report_service.py` (the audit target) and its test.

## Update 31 — Admin console: audit log and activity
Added the desktop Audit log under Accounts with filters, paging and redacted detail, plus personal recent actions in the name menu and phone Me screen. Added Change password to phone Me. Updated the admin docs and status rows.

## Update 30 — Admin console: Accounts
Added the desktop Accounts tab with two sub-tabs. Admins: list, new account, lock, unlock, reset password, remove (a password is shown once, with a Copy button; a "Make one" button makes a strong one in the browser). Blocked phones: list and Unblock. Added Change password under the Admin's name in the top bar. Only `/admin`, docs and this file changed; the phone console is unchanged. The Audit log sub-tab is the next part.

## Update 29 — Admin console: Content
Added the desktop Content tab for advisories, official sources, emergency numbers and contact settings. The phone layout keeps its four handoff tabs. Updated the admin README and checked the completed Content items in `docs/FRONTEND_TODO.md`.

## Update 28 — README status text corrected (docs only)
No code, test, route, schema or config change. Only `README.md` and this file.
- Features table, "What the site does": incident report and help requests and hazard reports (the user site sends reports; My Reports, own pins, nearby Verified hazards and "Hazards near me"), capacity (the label is shown), evacuation center manager (the phone ID is sent; Facilities has approve, reject, remove, restore, delete), the admin rows (the admin console has sign-in, session, Live map and Facilities; Content, Accounts, Audit log, Blocked phones and Change password are not built), FAQs, support and My Reports.
- Intro line about the sign-in screens, the "Not built yet" lines under Admin accounts and Help requests, and the part 4 intro (the user site reads the server).
- Project structure: `RemovedCenters.tsx` removed from the tree (deleted in Update 18), `App.tsx` and `FacilityPanel.tsx` comments fixed, `admin/` added, the "not in this repository" note removed.
- "Next steps" rewritten: finished items removed, the real open items kept.

## Update 27 — Text fixes: emergency numbers and API doc intro (docs and wording only)
No behaviour, route, schema, test or config change.
- **Emergency numbers:** wording said "only 911"; the code ships 911 and 143 Philippine Red Cross (new databases only). Fixed in the `GET /api/emergency-numbers` docstring, `README.md`, `docs/ADMIN_FRONTEND_HANDOFF.md`, `docs/REDESIGN.md`. README status text for emergency numbers, weather and alerts now says the user site reads the server.
- **API doc intro** (text in `backend/scripts/generate_api_doc.py`): the 409 row lists only real cases (no "already handled" or "locked by someone else"); the 429 row and the hazard-report flow say a browser cannot read `Retry-After` and must use the wait written in `detail`. `docs/API.md` regenerated.
- **Backend owner: please review** the docstring change in `content_routes.py` and the generator text.

## Update 26 — User site, Part 2b: "Hazards near me" is a button
Only `/frontend` and docs changed. No backend code change.
- The row and list under the filter chips are gone. Chips are facilities only.
- One button on the map (computer: a round "!" that opens to "Hazards near me · N"; phone: a small round button with the number). Off: all Verified hazards are on the map. On: the map moves to the person, only Verified hazards within 1 km stay, with a dashed 1 km circle fixed where the person was (the middle of the map if location is off). Tap again: all come back.
- A white message (2.5 s) says "Location off: showing the middle of the map" when needed. Your own "Your report" pins stay visible.
- Setting (not committed): `NEAR_ME_KM=30` in `backend/.env` to see every Verified hazard in the city (default 1 km). `tests/test_reports.py` line 220 asserts the default of 1.
- Files: `HazardsNearMe.tsx`, `HazardsNearMe.css` (also holds the card and own-pin styles), `MapControls.tsx`, `MapPage.tsx`.
  
## Update 25 — One pin per hazard, "Your report", My Reports name
Backend (hand edit, needs review): `GET /api/reports/mine` has one new field, `hazard_id` (the id the public sees in `GET /api/hazards/nearby`; only for an open hazard, otherwise null). Nothing renamed, no database change. Files: `report_schemas.py`, `report_service.py`, `test_reports.py`, `test_public_leaks.py`, `docs/API.md` (regenerate).
- **One pin per hazard:** a hazard you reported is drawn only as your pin (at the approximate spot once Verified). The pulsing public pin for the same hazard is not drawn. Your pin never pulses. Tag text is "Your report".
- **One card for your pin:** tracker (New, Being handled, Resolved) plus category, nearest facility, distance, last reported and number of reports, and the Admin note. No "I see this too" on your own hazard.
- **After Resolved:** your pin stays calm for 60 minutes (`RESOLVED_PIN_MINUTES` in `useMyReports.ts`), then only My Reports. Others lose the hazard at once.
- **Hazards near me:** your own hazard is one row marked "Your report".
- **Menu:** "History" is "My Reports" again.

## Update 24 — User site, Part 2: new report flow and "Hazards near me"
Only `/frontend` and docs changed. No backend change (uses the fields from Update 23).
- **Report form:** the small map inside the form is gone. "Pick on map" moves the form aside and you tap the main map (Cancel puts the old spot back); "My GPS location" puts the pin on the main map. Under the buttons: "Near <nearest facility> (distance) · coordinates", worked out in the browser (no address lookup, the location is not sent anywhere else). New optional **Landmark** box; it is sent inside the note ("Landmark: …"), details and landmark together stay within 140 characters.
- **Your open reports on your map:** New and Being handled reports of this phone are pins only this phone sees (help = red circle "!", hazard = amber circle with a triangle, both tagged "You"). Tap: `SIL-xxxx`, a New → Being handled → Resolved bar, "Seen by people nearby" or "Not shown to others yet" for a hazard, Call 911 for help. Resolved reports leave the map. No Cancel (the server has no way to cancel).
- **My Reports is now History** in the menu.
- **Hazards near me:** a row under the filter chips with the number of Verified hazards, closed at first. Open: a dashed 1 km circle, Verified hazards as amber pins with ✓, and a "Hazards near you" list (nearest first, tap one to move the map), plus "Your open reports". Closed: Verified hazards stay on the map as the amber pulsing circle.
- **Hazard card** (replaces the small pop-up): category, nearest facility, distance, "Last reported 10 min ago (4:39 AM) · 3 reports" in Philippine time, "approximate spot", and **I see this too**, which opens the report form as a hazard with the same category at the approximate spot, with a note that a wrong report counts as a false report.
- Removed: `LocationPicker.tsx`, `LocationPicker.css`, `mapStyle.ts` (only the old small map used them).

## Update 23 — Backend: time and count on nearby hazards, "verified" on My Reports
Only fields were added; nothing was renamed or removed, and the database did not change.
- `GET /api/hazards/nearby`: each hazard also has `report_count` and `last_reported_at` (the newest report's time), so people can tell a fresh hazard from an old one. Still no names and no exact spot.
- `GET /api/reports/mine`: `verified` (true when an Admin verified the hazard, so people nearby can see it; always false for a help request).
- Tests: the field lists in `test_public_leaks.py` and `test_reports.py` allow the new fields on purpose. `docs/API.md` regenerated.
- **Please review (privacy test):** in `test_public_leaks.py`, the blocked-phone check looked for the word "false" anywhere in My Reports. `"verified": false` set it off, so the check now skips the `verified` field and is as strict as before everywhere else.
  
## Update 22 — User site: hospital and clinic icons, amber hazards, My Reports
Only `/frontend` and docs changed.
- **Pins:** hospitals show a house with a cross, clinics a first-aid kit (they looked the same before). Permanent and temporary centers did not change.
- **Hazards:** a Verified hazard is amber instead of red (red means "Full" and "Emergency" on the user site; the admin console uses amber).
- **My Reports:** a coloured line on the left (amber for a hazard, red for a help request) and the type label in the same colour. The reference reads `SIL-0008`, as in the admin console (also in the message after sending a report).
- `docs/FRONTEND_TODO.md` section 8: the agreed plan for the next parts, with short reasons.

## Update 21 — Admin console: Live map filters, hazard Resolve, "Facilities"
Only `/admin` changed. No backend or `/frontend` change.
- **Live map left panel** (wider, 420 px): a "Reports" heading and two rows of chips. **Status** (All, New, Being handled, Resolved) and **Type** (All, Help requests, Hazards; sent to the server as `kind`). The list and the map pins show the same reports. The Reports, Hazards and Resolved buttons on the map are gone; a small **Map** box keeps "Show facilities" and explains the pin colours.
- - **Later in the same update:** the Filters chips and the Map box can be folded; facilities are small pins with E, H or C (same colours as the user site) and open a box with their name and address; a New help request that nobody has taken pulses on the map (a steady red ring for people who turned off animations).
- **Resolve for hazards** (as planned in the frontend handoff): options "Hazard cleared", "No longer dangerous", "Other". The hazard leaves the public map, its reporters see "Resolved", and nobody gets a strike. Before, the only way to clear a hazard was Mark false, which gave every reporter a strike.
- **"Places" is now "Facilities"** in the admin console (desktop tab, phone tab, phone map button, texts). The address is `/facilities`; `/places` still works. File names and the handoff are unchanged.

## Update 20 — Admin console, Part A1: Places, and fixes from Part F3
Only `/admin` and docs changed. No backend, `/frontend` or `docs/API.md` change.
- **Places tab** (computer and phone). The computer screen follows the mockup's three panels: Waiting for approval (table, longest waiting first, Approve, Edit and Reject on each row; a possible duplicate shows its distance and Compare), Removed centers (days left, Restore, Delete now with "type the name") and Status history on the right (pick a place on the map; Override latest, Correct capacity, Edit details, Remove). Opening a row shows a small map with the place and its possible duplicate, and every detail. Rejected places are in a folded panel (Approve again, Delete now). Reject takes an optional reason (140); Edit changes only name, address, barangay, contact and note. Server texts are shown as written. The phone has Approval, Fix a status and Removed (Restore); Delete for good and the history stay on the computer.
- **Badges everywhere.** `GET /api/admin/summary` is polled once for the whole console (every 10 s, stops on sign-out), so the Places badge shows on the top bar and the phone bottom bar on every screen.
- **Fixes.** Trailing spaces removed in `tokens.css`. Dialogs no longer stick out of the screen on phones (`box-sizing`). The top bar stays on one line on narrow computer screens (768 to 1023 px). A comment and a README line explain why New, Being handled and Mine re-read the full list each poll.
- **Dev check.** `admin/scripts/dev-check.mjs` (Playwright, fake clock, fake backend answers) tests idle sign-out after 30 minutes and the sign-in 429 countdown. Nothing in the app was changed for it.
- `admin/README.md`: "First run" (`.env`, first Admin, demo database, the three ports), Places and the dev check. `docs/FRONTEND_TODO.md`: setup line about the admin folder fixed, Places items ticked.

## Update 19 — Admin console, Part F3: sign in, session and Live map (new `/admin` app)
A new frontend in `/admin` (`http://localhost:5174`). No backend, `/frontend` or `docs/API.md` change.
- **Own app.** Own `package.json`, Vite config, tsconfig, `.gitignore` and `.env.example`; React 19, TypeScript, Vite, maplibre-gl and react-router-dom at the versions of `/frontend`. It shares no files with the user site and has no link to it.
- **Sign in.** Name, password, show or hide, the static 5-tries line; shows the server's text for 401, 423, 429 (the button waits the minutes read from the text) and "can't connect".
- **Session.** One request helper (`src/api/client.ts`). The token is in `sessionStorage` of this site only and goes only in the `Authorization` header. Any 401 or 403 on an admin call drops the token, stops polling and shows "You were signed out". The console also signs out by itself after `idle_timeout_minutes` without the person's own click, tap or key press (polling does not count).
- **Live map.** Report list and MapLibre map (computer); filters All (open only), New, Being handled, Resolved; polling every `refresh_seconds` with `since`; summary counts; red "Needs help" alert; chips including False, Pending, Unconfirmed and Verified; the nearest place name worked out from `GET /api/facilities`.
- **Actions.** Take it (asks "<name> is handling this. Take over?" first when another Admin has it), Release, Call, Navigate (Google Maps), Resolve (options sent as one `what_was_done` text), Mark false (reason list, "Other" with a text box), Verify.
- **Phone layout.** Header, bottom bar (Reports, Map, Me), chips New, Mine, Handling and Resolved, report detail with fixed buttons, resolve sheet, new-help banner with Open, and Me with the control-room number. Places on the phone and everything under Places, Content, Chatbot and Accounts come in a later part.
- `docs/FRONTEND_TODO.md`: finished items ticked. README: one run line for the admin app.

## Update 18 — User site, Part F2: screens that send data (frontend only)
No backend, docs/API.md or admin code changed.
- **Incident form** sends `POST /api/reports` with the phone ID, then reads `GET /api/reports/mine` and shows the reference number and the status. Nothing is saved on the phone any more. Server errors (422, 429, a blocked phone) are shown as written. Form limits now match the server (category 40, note 140, contact 60).
- **Add place** shows the server's text as written (the message rewriting in `EvacCenterForm` is gone). The added place is "waiting for approval" and only this phone sees it: dashed blue pin and a note in the details panel.
- **Status form**: the first number field is now labelled "People inside". Server text is shown as written, including the per-place cooldown (429).
- **Map and details panel**: `approval_status`, `source` and `source_label` are typed and shown ("Reported by a user", "Confirmed by official"). The letter badge on each pin has its own colour for hospitals, clinics and evacuation centers; the pin fill is still the status colour.
- **Removed:** `RemovedCenters.tsx` (it was not mounted anywhere), the `RemovedCenter` type and the client methods `removeEvacuationCenter`, `getRemovedCenters` and `restoreEvacuationCenter` (all Admin-only routes). Unused `dexie`, `leaflet`, `react-leaflet` and `@types/leaflet`, and the Leaflet stylesheet link in `index.html`.

## Update 17 — Admin hand-off docs (docs only)
Documentation for the admin frontend developer and the move to one role in the docs. No code, test, path, field or answer changed.
- **New `docs/ADMIN_FRONTEND_HANDOFF.md`.** For every desktop screen (sign in, Live map, Places, Content, Chatbot, Accounts, Audit log, Blocked phones, Change password), every phone screen (Reports, Map, Places, Me, report detail, resolve sheet, new-help alert) and the shared behaviour ("You were signed out", lock after 5 wrong tries, sign-in rate limit, "Mark as false", "Delete for good"): the exact endpoints, query and body fields, response fields used, error codes and refresh rules. It states the take-over question ("<name> is handling this. Take over?"), that the Admin token must never be reachable from the user site or put in a URL, and that the sign-in has no link to the public map. Every screen or action the server does not support (chatbot guide, two-step sign in, texts or pages, advisory expiry, place names on reports, device and accuracy fields) is marked, and so is every endpoint with no designed screen.
- **Contradictions written down** (not fixed, no code changed): the admin console design says the backend allows any origin (since Update 16 only `CORS_ORIGINS`); polling keeps an Admin session alive, so "30 minutes without use" needs help from the screen; `Retry-After` cannot be read by the browser; `docs/API.md`'s intro still lists "already handled" under 409 and tells screens to read `Retry-After`.
- **Leftovers in the user site** listed with the change each needs (`HamburgerMenu.tsx`, `App.tsx`, `AdminSignInPage.tsx`, `TopBarNav.css`, `MenuPages.tsx`, `IncidentPanel.tsx`, `MapPage.tsx`). Not edited.
- **README.** One role, the two frontends and one backend with their ports, creating the first Admin, `CORS_ORIGINS` including testing from a phone over Wi-Fi, a "Run the tests" section, the new files in the project structure, and a few "staff" words changed to "Admin". The reference to a file that is not in the repository was replaced.
- **`docs/REDESIGN.md`.** Responder and Super admin replaced by Admin (roles table, rules, settings table); new "Two sites, one backend" section; the phone-testing note names the three ports and the Wi-Fi case.
- **`docs/FRONTEND_TODO.md`.** Responder and Super admin replaced by Admin; sections 5.2 and 5.3 merged into one "Admin console" section (now also covering `mine`, `release`, `since`, distance, `/api/admin/summary`, `/api/admin/me/activity`, contact settings and emergency number categories); 4.13 now removes the "Admin sign in" row and the `/admin` route from the user site; new 4.15 (support contact); stale lines fixed (CORS, support contact, take-over, hospital edit is 422).
- `docs/API.md` did not change (`py scripts/generate_api_doc.py --check` is up to date).

## Update 16 — Two-origin hardening (backend only)
Makes the two-frontend setup (user site 5173, admin console 5174, backend 8000) safe and proves it with tests. No path, method or
answer shape changed. The only behaviour change is CORS; the rest is new checks of things that already held.
- **CORS.** `main.py` allowed every origin (`"*"`). It now allows only the origins in `CORS_ORIGINS` (`backend/.env`, read in
  `config.py`, comma separated). Default: `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:5174`,
  `http://127.0.0.1:5174`. Not set or empty means the default. `*` works only if it is written in `CORS_ORIGINS`, and the backend
  logs a warning at start when it is. Allowed request headers are now `Authorization`, `X-Phone-Id` and `Content-Type` (before:
  all), allowed methods `GET HEAD POST PUT PATCH DELETE OPTIONS`; `X-Total-Count` is still exposed. Credentials stay off (the token
  is a header, not a cookie). Documented in `backend/.env.example`, README and `docs/API.md`.
- **Admin route sweep.** `test_accounts.py` found admin routes by reading six hand-listed router modules, so the four routes in
  `console_routes.py` and `settings_routes.py` (`/api/admin/summary`, `/api/admin/me/activity`, `/api/admin/contact-settings` GET
  and PATCH) were never checked for 401/403. It now reads every route of the app (`tests/route_helpers.py`), 44 admin routes instead
  of 40, and a new test checks that route list against the app's own OpenAPI list. New guard: a route under `/api/admin` without
  `require_admin` fails the test, by name. (The routes themselves were already protected.)
- **Public leak sweep.** New `tests/test_public_leaks.py`: seeded demo data (help requests with contacts, hazards, a pending place, a
  removed center, a report taken by an Admin, a blocked phone, Admin-written advisories and settings), every public GET called as no
  token, a phone ID, a wrong token, an expired Admin token and a locked Admin's token. It fails on a report contact, a phone ID or hash,
  an exact help or hazard coordinate, an Admin's name, the control-room number, an audit or internal field. It also checks the answers
  of the public routes that take an optional token (a wrong, expired or locked token counts as a user, never as an Admin). Nothing
  leaked; the sweep itself is tested against injected leaks.
- **Token handling.** New `tests/test_security.py`: the token is read only from the `Authorization` header (a query, a cookie or another
  header counts for nothing on any admin route; no route has a token parameter), it is not in the audit log, the audit-log answer or
  the server log, only its hash is stored, and sign-out, the idle limit, lock, removal, password reset and password change end the
  session on the server (the row is gone). Nothing needed fixing.
- Tests: `test_security.py` (17 checks), `test_public_leaks.py` (8), two new checks in `test_accounts.py` (route list complete, admin dependency guard) and the four routes added to its list. `docs/API.md` regenerated
  (a CORS paragraph in the introduction; no route changed).
- Not done: no frontend, CSS or chatbot changes. The admin console's own code is not in this repository.

## Update 15 — Takeover and the status filter (backend only)
Stops a report from getting stuck on an Admin who went offline, and adds the status filter the console design asks for. No path or
answer shape changed; the only new thing in an answer is the audit detail below.
- **Takeover.** `POST /api/admin/reports/{id}/take`: any Admin can take a report another Admin is handling; it is reassigned to the
  caller (a whole hazard group moves together). The audit entry `report.take` has `taken_over_from` (the previous Admin's name) in its
  detail. A second tap by the same Admin is still a no-op and logs nothing.
- **Release by anyone.** `POST /api/admin/reports/{id}/release`: any Admin can give an open report back to New, also one another Admin
  took. The audit entry `report.release` has `released_by` and `was_handled_by` in its detail. Already New: no-op, nothing logged.
- **Still 409:** only a closed report (resolved or marked false), for both take and release. The old "X is already handling this
  report" and "only they can release it" errors are gone.
- **Status filter.** `GET /api/admin/reports?status=new|handling|resolved|all` (anything else is 422). **`resolved` means every
  closed report, resolved and marked false**, the same grouping the sender sees and what `include_closed` already lists; **`all` is open
  and closed together**. Not given: open reports only, or everything with `include_closed`, exactly as before. When `status` is given it
  decides the statuses and `include_closed` adds nothing. It combines with `mine`, `kind`, `since` (only changed items, narrowed to the
  status) and `latitude`/`longitude`. `new_help_count`, `has_new_help` and `latest_report_id` still cover everything.
- **`handled_today`** (`GET /api/admin/me/activity`) now drops a report another Admin took over from you or released, so it is
  counted for the Admin who has it.
- Tests: new takeover, release, closed-409, audit detail, hazard group, `handled_today` and status-filter checks in `tests/test_console.py`;
  two old checks that expected the 409 for another Admin were changed. `docs/API.md` regenerated.
- Not done: no frontend, CSS or chatbot changes.

## Update 14 — Admin console gaps (backend only)
Filled the gaps between the admin console design (the 38-page mockup and its notes) and the API. Everything below is additive:
no path, method or answer shape that existed changed, and every public answer is the same plus, at most, new optional fields.
- **Mine and release.** `GET /api/admin/reports` takes `mine=true` (only reports you took; with `include_closed` also the ones you
  took and closed). Each item has `is_mine` for the "Mine" chip. New `POST /api/admin/reports/{id}/release`: Being handled -> New,
  nobody assigned; only the Admin who took it (409 for others, and for a closed report), safe to call twice, a whole hazard group
  moves together, audited as `report.release`. The assigned Admin's name was already in `taken_by`.
- **Badge counts.** New `GET /api/admin/summary`: `new_reports`, `being_handled`, `mine`, `pending_places`, `removed_centers`
  (a few COUNT queries, no lists; a hazard counts once for all its reports).
- **Recent activity.** New `GET /api/admin/me/activity` (`limit`, default 20, max 100): the signed-in Admin's own audit entries
  newest first (sign-ins and sign-outs left out) and `handled_today`: different reports they took (and did not release), resolved,
  marked false or verified since local midnight. Midnight uses `ADMIN_DAY_UTC_OFFSET_HOURS` (default 8; the Philippines has no
  daylight saving, so no time zone database is needed on Windows).
- **Contact settings.** New table `app_settings` (made by `create_all`; old databases need nothing). `GET /api/support-contact`
  (public) gives `support_email` and `support_number`; `GET` and `PATCH /api/admin/contact-settings` (Admin) also give and change
  `control_room_number`, which is never in a public answer. A value not set, or cleared (send `null` or an empty text), is `null`,
  never placeholder text. A real change is audited as `settings.contact_update` (changed fields and their old values); sending the
  same value again logs nothing. Numbers follow the emergency-number rules; the email is checked loosely (max 120 characters).
- **Emergency number categories.** New nullable column `emergency_numbers.category`: `medical`, `accident`, `flood`, `violence`,
  `missing_person`, or `null` for a general number. Added to an existing database on startup by `content_service.upgrade_number_columns`
  (idempotent, keeps every row; existing numbers, 911 included, stay untagged). `category` is accepted on `POST` and `PATCH
  /api/admin/emergency-numbers` (`null` clears it), is in every number's answer, and `GET /api/emergency-numbers?category=` filters
  (untagged numbers are only in the unfiltered list, so the sheet pins 911 itself).
- **Polling and distance.** `GET /api/admin/reports` takes `latitude` and `longitude` together (422 for one alone): each item gets
  `distance_m` (null otherwise; the order stays most urgent first). `since` (ISO 8601, no zone = UTC) returns only items that changed at
  or after it, **including closed ones**, so a screen can drop a report another Admin just closed; send the last answer's `server_time`
  (now taken before the query, so a change made while it runs is seen by the next poll). `new_help_count`, `has_new_help` and
  `latest_report_id` still cover everything. The answer echoes `since`.
- **Already there, not changed:** hazard detail for Admins (`report_count`, `phones`, `hazard_state` pending/unconfirmed/verified,
  `verified`, `verified_by`, and `verify` and `mark-false` on the same item), and the assigned Admin's name (`taken_by`).
- Tests: new `tests/test_console.py` (12 checks, including an old database with an emergency_numbers table that has no `category`,
  started twice). `docs/API.md` regenerated. New setting in `.env.example`.
- Not done: no frontend, CSS or chatbot changes. The admin console design asks for a mine/status filter on the list; only `mine` was
  asked for, so the Resolved filter still uses `include_closed`.

## Update 13 — One role: Admin (Admin console, backend part 1)
- **One role, `admin`.** The rank system, `require_responder` and `require_super_admin` are gone; `auth.require_admin` is the one
  check. `optional_staff` still gives a signed-in Admin (or None) to public routes, which count that Admin as an "official".
  Everything that was Super-admin-only (accounts, audit log, delete a center now, advisories, sources, emergency numbers,
  unblock phones, reset password) is open to every Admin. Nothing is locked by role.
- **Renamed, old paths removed (breaking):** `/api/responder/reports*`, `/api/responder/places*` and
  `/api/responder/facilities/{id}/{status-override,capacity-correction,status-history}` are now under `/api/admin/`. Same
  methods, bodies and answers. `/api/evacuation-centers/removed`, `DELETE /api/evacuation-centers/{id}` and `.../restore` keep their
  paths (Admin only, as before). Public endpoints are unchanged.
- **Migration on startup** (`accounts.migrate_roles`, called from `main.py`): accounts with role `responder` or `super_admin`
  become `admin`. Idempotent, never wipes anything, one audit entry per account (`user.role_migrated`, by `(system)`, with the old
  role) and a server log line. Old audit entries keep the role they had.
- **Safeguards:** you cannot lock or remove yourself, and the last active Admin cannot be locked or removed (409).
- **401 vs 403:** no token, an unknown token or an idle sign-in is 401. A sign-in that is still alive but whose account is locked or
  was removed is now 403 (and the sign-in is deleted). Locking or removing through the API still ends the sessions at once, so
  the old token then gets 401.
- **Bodies and answers:** `role` in `/api/me`, sign-in and the account list is always `"admin"`. `POST /api/admin/users` no longer
  needs `role`; a legacy `role` (`admin`, `responder`, `super_admin`) is **accepted and ignored for one release** (the answer's
  `message` says so), then it will be rejected. Public wording that said "responders" now says "Admins".
- **Scripts:** `create_super_admin.py` is replaced by `create_admin.py` (first Admin only, password prompt, same checks).
  `seed_demo.py --with-demo-staff` makes "Demo Admin" and "Demo Admin 2" (a second one so lock and remove can be tried).
  `generate_api_doc.py` and `docs/API.md` regenerated.
- Setting names `STAFF_IDLE_MINUTES` and `RESPONDER_REFRESH_SECONDS` are kept so existing `.env` files keep working.
- Tests: all five files use the single role. New: 401 on every admin route (found from the routes themselves), 403 for a locked or
  removed account on every admin route, the migration (in process and against an old database on startup), the last-Admin rule,
  the legacy `role` field, `create_admin.py`.
- **Frontend not changed** and still calls `/api/responder/*`: it needs the new paths. `ADMIN_CONSOLE.md` was not available while
  doing this; README, `docs/REDESIGN.md` and `docs/FRONTEND_TODO.md` got only the factual fixes and a pointer to it.

## Update 12 — Operations: .env, passwords, phone blocks, place edits, audit filters, cleanup, demo data, API reference (redesign part 5, backend only)
- **`backend/.env` is loaded automatically** by `config.py` (no new dependency). Blank lines and `#`
  comments are skipped, simple quotes removed, a real environment variable is never overridden, a missing file
  is fine. `database.py` now imports `config` first so `DATABASE_URL` can live in the file. `backend/.env` is
  ignored by Git; `.env.example` lists the new settings.
- **Passwords.** New `POST /api/auth/change-password` (signed in): wrong current password = 403 and counted per person
  and per IP (then 429); same minimum length as account creation; the new password must differ; the person's OTHER
  sessions end. New `POST /api/admin/users/{id}/reset-password` (Super admin): sets the password the admin typed, ends all
  that person's sessions, clears wrong tries and the automatic lock (a lock a Super admin set stays; not for your own
  account). Both audited (`auth.change_password`, `user.reset_password`); passwords are never logged or returned.
  README no longer says a forgotten password needs the account recreated.
- **Phone blocks.** New `GET /api/admin/blocked-phones` (id, blocked_at, false_reports, expires_at; never the phone ID or
  hash) and `POST /api/admin/blocked-phones/{id}/unblock` (audited as `report.phone_unblocked`), Super admin. New setting
  `BLOCK_EXPIRES_DAYS` (default 0 = never); expired blocks stop counting at once and are removed by the cleanup
  (`report.block_expired`). An unblocked or expired phone starts with a fresh false-report count (new table `forgiven_phones`,
  made automatically).
- **Place details.** New `PATCH /api/responder/places/{id}` (responder, Super admin): name, address, barangay, contact,
  note, same limits as adding; the 30 m duplicate rule is re-checked on a name change (409); audited as `place.edit`
  with old and new values. Only centers added through the app (they are rebuilt from their own row at startup, so
  edits stay). Centers from the data files, hospitals and clinics are refused with a plain message, because the data
  files overwrite them at every start.
- **Audit log.** `GET /api/admin/audit-log` keeps its shape and parameters and adds `person` (part of a name, any capitals),
  `from`, `to` (YYYY-MM-DD, UTC, `to` includes that day) and `offset`. The match count is in the `X-Total-Count` header
  (exposed to browsers in the CORS settings). A bad date is a plain 422.
- **Scheduled cleanup.** One background task (`app/maintenance.py`) runs the purges every `PURGE_INTERVAL_MINUTES` (default
  60, 0 = off): reports, removed centers and rejected places, idle sessions, expired blocks. A failing job does not stop
  the others; the log has job names and counts only; it stops cleanly with the server. Off in the tests.
- **Demo data.** `backend/scripts/seed_demo.py`: marked DEMO reports, hazards, pending and approved places, advisories, and with
  `--with-demo-staff` two demo accounts (passwords printed once). Refuses `typhoon.db` and non-SQLite databases without
  `--force`; prints the database; safe to run twice; `--db` or `DATABASE_URL` for a separate file.
- **`docs/API.md`** is generated by `backend/scripts/generate_api_doc.py` from `app.openapi()` (introduction, roles, error
  codes, four example flows, a table per area with request and response fields).
- New settings: `BLOCK_EXPIRES_DAYS`, `PURGE_INTERVAL_MINUTES`, `PASSWORD_CHANGE_MAX_WRONG`, `PASSWORD_CHANGE_IP_MAX_WRONG`,
  `PASSWORD_CHANGE_WINDOW_SECONDS`. New table `forgiven_phones` (created on start). No existing table changes. No new
  dependency. Every existing endpoint and response shape is unchanged. Frontend not changed.
- New test file `backend/tests/test_ops.py` (in `run_all.py`).

## Update 11 — Weather, advisories, emergency numbers, chatbot placeholder (redesign part 4 of 4, backend only)
- **Weather is real.** `GET /api/weather` reads Open-Meteo (no key) for Batangas City and
  caches it for 10 minutes (`WEATHER_CACHE_MINUTES`). If the call fails, the last good
  forecast is served with `is_stale: true`, a plain `notice` and `fetched_at` (a copy is
  kept in the database, so it also works after a restart). With no good forecast ever,
  the answer is a plain 503; numbers are never made up. Replaces the sample-data stub.
- **Advisories**, posted by hand by a Super admin (no automatic fetching): public
  `GET /api/advisories` (pinned first, then newest; `?official=true` for the Warnings tab),
  Super admin `POST /api/admin/advisories`, `PATCH`, `POST .../pin`, `POST .../unpin`,
  `DELETE`. Only sources on a list count as official: it starts with PAGASA, NDRRMC and
  Batangas City CDRRMO, and a Super admin edits it (`/api/admin/advisory-sources`).
- **Emergency numbers** in the database: public `GET /api/emergency-numbers`, Super admin
  add, edit, remove and `PUT /api/admin/emergency-numbers/order`. Only 911 is filled in.
- **Chatbot placeholder, AI not connected.** `POST /api/chat` takes `{ question }` and gives
  `{ answer, topic }`, which is what the chat screen reads. The answer is fixed text
  (not available yet, call 911, follow official advisories). No AI model, no external call,
  no key, no cost, no new dependency, nothing stored about who asked or what. Every answer
  ends with "AI-generated. Follow official advisories first.", added in one place for all
  providers. `chat_service.answer(question)` is the one entry point; a marked empty slot
  (`gemini`) is ready for later. `CHAT_PROVIDER` names the provider; an unbuilt name falls
  back to the placeholder with one warning. Limits: 200 characters per question and 15
  questions per 10 minutes per IP (settings in `config.py`). `backend/.env.example` is new,
  with a commented `GEMINI_API_KEY=` for later. README has "Plugging in an AI later".
- Every admin action above is audited with the person's name (`advisory.*`,
  `advisory_source.*`, `emergency_number.*`).
- **Removed:** `ai_service.py` and `routes.py` (never mounted; the old `/weather`,
  `/ai/prep-plan`, `/ai/weather-explainer`, `/ai/damage-report` and `/ai/ask` were stubs) and the
  schemas only they used. Nothing imported them.
- New tables, made automatically on the next start of an existing database: `advisories`,
  `advisory_sources`, `emergency_numbers`. No existing table gets a new column. The starting
  rows are made once, when a table is first created.
- **Frontend not changed. Things to know when connecting it** (the backend already fits
  the field names, shapes and limits the screens use; these are the places it cannot):
  - `EmergencyHotlines` / `hotlineData.ts` hardcode two numbers: 911 (National Emergency)
    and 143 (Philippine Red Cross). The database has 911 only. 143 is not confirmed
    and was not copied in.
  - The chat screen shows "AI-generated. Follow official advisories first." in its footer and
    the answer now ends with the same line, so it shows twice.
  - `UpdatesTab` sorts official first and ignores pinned, and always shows an
    "AI-summarized" chip and a "summaries are generated by AI" note. Advisories are written by
    a person. The server sends `pinned` and `is_official`.
  - `UpdatesTab` needs a link on every card, so `source_url` is required for an advisory.
  - Advisory `id` is a number; the screens type it as a string (convert with `String(id)`).
  - Times are ISO strings in UTC (`published_at`, `fetched_at`); the screens expect `Date`.
  - `AlertsSheet` still uses fixed "unavailable" states and sample updates; `WeatherStrip`
    takes `headline` and `detail`, which the server sends as `strip`.

## Update 10 — Places rules, status source, overrides (redesign part 3 of 4, backend only)
- **A place a user adds starts pending.** Only the phone that sent it (hashed
  `X-Phone-Id`, the same handling as the reports) sees it, in `GET /api/facilities`
  with `"approval_status": "pending"`. Nobody else can see it, read its history or
  update its status. A responder or Super admin approves it (public) or rejects it
  (staff only). The duplicate rule (same name within 30 m) is kept, but it now
  **flags** the place for the staff list (`possible_duplicate`) instead of refusing it.
  The same phone cannot send the same place twice while it waits (409) and can have
  at most 5 waiting (`PENDING_PLACES_PER_PHONE`).
- **Removing is staff only.** `DELETE /api/evacuation-centers/{id}`, `POST .../restore`
  and `GET /api/evacuation-centers/removed` now need a responder or Super admin
  sign-in (401 / 403 otherwise), are audited, and are no longer limited per IP.
  "Hide on this phone" stays in the browser; the server never hides a center for
  everyone because a user asked.
- **30 days, then deleted.** A removed center is kept `REMOVED_CENTERS_KEEP_DAYS`
  days (30, environment override), then deleted with its status history by
  `place_service.purge_removed_centers`: on start and with
  `py scripts/purge_removed_centers.py`. Places rejected that long ago are deleted
  too. A center from a data file is noted in the new `deleted_facilities` table so
  the next start does not bring it back. A Super admin can delete one sooner
  (`DELETE /api/admin/places/{id}`, only a removed center or a rejected place).
- **Where a status came from.** Every update has `source` (`user` or `official`) and
  `source_label` ("Reported by a user" / "Confirmed by official"), inside `status`
  in `/api/facilities`. It is official when a signed-in responder or Super admin
  sends it. A wrong or expired token counts as a user, not an error.
- **Overrides and capacity corrections** (responder or Super admin, audited with
  the name): `POST /api/responder/facilities/{id}/status-override`,
  `POST .../capacity-correction`, `GET .../status-history`. Each adds a row to the
  status history; nothing is erased. After an official sets a capacity, a user
  report cannot change it.
- New endpoints: `GET /api/responder/places`, `POST /api/responder/places/{id}/approve`,
  `POST /api/responder/places/{id}/reject`.
- New columns and table, added automatically to an existing database on the next
  start: `user_evacuation_centers` (`approval_status`, `phone_hash`, `reviewed_by`,
  `reviewed_at`, `reject_reason`), `facility_removals` (`removed_by`),
  `status_updates` (`source`, `kind`, `changed_by`), table `deleted_facilities`.
  Places already on the map become "approved"; old updates become user reports.
- `/api/facilities` only gained fields (`approval_status`, `status.source`,
  `status.source_label`). The removal response gained `removed_by`, `delete_after`,
  `days_left`.
- Docs: README and `docs/REDESIGN.md` now mark accounts, reports and the places
  rules as working (on the server).
- Tests: `py tests/test_places.py` (32 checks). `py tests/run_all.py` runs it with
  `test_accounts.py` and `test_reports.py` (each needs its own process).
  `test_accounts.py` had one check changed: the list of removed centers now
  answers 401 without a sign-in.
- Changed: `models.py`, `schemas.py`, `config.py`, `main.py`, `auth.py`,
  `evac_routes.py`, `evac_service.py`, `status_service.py`, `tests/test_accounts.py`.
  New: `place_service.py`, `place_routes.py`, `status_admin.py`,
  `scripts/purge_removed_centers.py`, `tests/test_places.py`, `tests/run_all.py`.
  No frontend change.

## Update 9b — Report fields: category, people, can move (backend only)
- Small change to the reports from update 9, to match the incident form.
- `POST /api/reports` now needs a **`category`** (1 to 40 characters: what the
  hazard or need is, for example "Flooded road" or "Trapped"). Help requests
  may also send **`people`** (whole number, 1 to 999) and **`can_move`**
  (`"yes"`, `"no"` or `"unsure"`). Both are refused with a clear 422 on a hazard.
  Any other field is still refused.
- **`contact` is now required for help requests** and stays optional for hazards.
- Responders see `category`, `people` and `can_move` in the list and in the
  take / resolve / mark-false / verify responses (a hazard also lists every
  different `categories`). The public hazard output (`/api/hazards/nearby`)
  gets `category` and nothing else. "My reports" shows the sender's own
  `category`. People and can move are never shown to the public.
- Hazards within 100 m still group together whatever the category; the first
  report's category is the one shown.
- New columns `category`, `people`, `can_move` on `reports`, added
  automatically to an existing database on the next start. Old reports keep
  their data and show an empty category.
- Tests: `py tests/test_reports.py` has new checks for all of the above,
  including upgrading a database made by update 9.
- Changed: `report_schemas.py`, `report_service.py`, `report_routes.py`,
  `models.py`, `config.py`, `main.py`, `scripts/purge_reports.py`,
  `tests/test_reports.py`. No frontend change.

## Update 9 — Help requests and hazard reports (redesign part 2 of 4, backend only)
- Two kinds of report, sent without an account: **"I need help"** and **hazard**.
  No photos and no name field. A report has a location, an optional short note and
  an optional contact. The exact location and the contact are visible only to
  responders and Super admins.
- **Phone ID**: a random value the browser sends as the header `X-Phone-Id`, used
  for "my reports". Not proof of identity. Only its hash is stored.
- Help requests go to responders only and are never public. The sender sees their
  own reports and a status: New, Being handled, Resolved (`GET /api/reports/mine`).
- Hazards: people within 1 km see an approximate spot with no details
  (`GET /api/hazards/nearby`). Unconfirmed after 3 reports from 3 different phones,
  Verified once a responder or Super admin verifies it. Reports about the same
  place (within 100 m) count as one hazard; one phone counts once.
- Responder actions, all in the audit log: take it, resolve (needs what was done),
  mark false (needs a reason), verify a hazard. After 3 false reports from one
  phone, that phone is blocked from sending reports.
- Responder list `GET /api/responder/reports` for polling about every 10 seconds,
  with `has_new_help` / `new_help_count` for the red "Needs help" alert.
- Reports are deleted after 30 days: when the server starts, and with
  `py scripts/purge_reports.py`.
- Per-phone and per-IP limits and cooldowns on the public report endpoints. IP
  addresses are stored hashed only.
- New tables: `reports`, `blocked_phones` (created on the next start; existing
  data is untouched).
- New settings in `backend/app/config.py` (each can be set with an environment
  variable): `REPORTS_KEEP_DAYS` (30), `HAZARD_UNCONFIRMED_PHONES` (3),
  `FALSE_REPORTS_BEFORE_BLOCK` (3), `NEAR_ME_KM` (1), `RESPONDER_REFRESH_SECONDS`
  (10), plus `HAZARD_MERGE_METERS`, `HAZARD_APPROX_METERS` and the `REPORT_*`
  limits.
- Tests: `py tests/test_reports.py` (uses its own temporary database).
- New files: `backend/app/report_routes.py`, `report_schemas.py`,
  `report_service.py`, `backend/scripts/purge_reports.py`,
  `backend/tests/test_reports.py`. Changed: `models.py`, `config.py`,
  `rate_limit.py`, `main.py`.
- Not in this part: the report and responder screens (the frontend is unchanged
  and the old incident form still saves on the phone only), places approval,
  weather, advisories, chatbot.

## Update 8 — Staff accounts and roles (redesign part 1 of 4, backend only)
- Staff accounts with two roles: **responder** and **super_admin**. The public
  still has no account and there is no public sign-up. A Super admin creates,
  locks, unlocks and removes accounts.
- Sign in with a name and password (`POST /api/auth/sign-in`) and sign out
  (`POST /api/auth/sign-out`). After 5 wrong tries in a row the account is locked
  for 15 minutes (a Super admin can unlock it sooner). A staff session ends after
  30 minutes without use. Passwords are stored hashed (scrypt); sign-in tokens
  are stored as hashes only.
- A reusable server-side role check for admin routes (`backend/app/auth.py`:
  `require_responder`, `require_super_admin`) and `GET /api/me`.
- Audit log: every admin action is written with the person's name
  (`backend/app/audit.py`, helper `audit.record(...)` for the next parts).
  Super admins read it at `GET /api/admin/audit-log`. Entries are never edited
  or deleted, and the IP is stored hashed only.
- New tables: `users`, `auth_sessions`, `audit_log`. They are created on the
  next start; existing data is untouched.
- New settings in `backend/app/config.py` (each can be set with an environment
  variable): `STAFF_IDLE_MINUTES` (30), `SIGNIN_MAX_WRONG_TRIES` (5),
  `SIGNIN_LOCK_MINUTES` (15), plus `SIGNIN_IP_MAX_ATTEMPTS` /
  `SIGNIN_IP_WINDOW_SECONDS` (20 per IP per 10 minutes) and `MIN_PASSWORD_LENGTH` (8).
- First Super admin: `py scripts/create_super_admin.py` (asks for a name and a password).
- Tests: `py tests/test_accounts.py` (uses its own temporary database).
- `/api/facilities`, the status routes and the evacuation center routes are
  unchanged and still need no sign-in (they get their role checks in later parts).
- New files: `backend/app/account_routes.py`, `account_schemas.py`, `accounts.py`,
  `auth.py`, `audit.py`, `security.py`, `backend/scripts/create_super_admin.py`,
  `backend/tests/test_accounts.py`, `backend/requirements-dev.txt`.
- Not in this part: reports, places approval, weather, advisories, chatbot, and
  any change to the frontend.

## Update 7 — Evacuation center manager
- Evacuation centers can be added, removed and restored in the app. **Add
  evacuation center** (bottom left): tap the map, drag the pin, fill in the form
  (name, type, maximum capacity, optional barangay/address/contact/note). The pin
  shows up right away with a small blue ring. **Remove from map** (in the details
  panel, with a confirmation step) hides a center; the menu button (top left)
  opens **Removed centers** with a **Restore** button for each.
- Removing is a soft delete: nothing is erased. The center and its status
  history stay in the database, a row in `facility_removals` hides it, and it
  stays hidden after a backend restart or a new `facilities.json`.
- Details panel for evacuation centers: status label (Open - Space available,
  Almost full, Full, Closed / Not in use), "Last updated" with a relative label,
  "May be outdated", and a capacity bar (under 70% green, 70-99% orange, 100% or
  more red) with "85 / 100 people" and "15 spaces left". Without a status it says
  "No status yet" together with "Capacity: N people" (never a fake default
  status). Without a capacity (older OpenStreetMap or manual centers) it says
  "Capacity not set" with a small **Set capacity** button.
- Update status form for evacuation centers: only open, almost full, full and
  closed; optional people inside, maximum capacity (filled in from the center),
  resources and a note. Hospitals and clinics keep their own form. If the server
  saves the report as full (people inside reached the capacity), the page shows
  its message. The pin and panel update immediately; if sending fails, what was
  typed is kept and the button says "Try again".
- Pins: green open, orange almost full, red full, grey closed, hollow for no
  status, dim with a dashed ring when older than 6 hours, and a small blue ring
  on centers added through the app. The type letters stay.
- Backend: `POST /api/evacuation-centers`, `DELETE /api/evacuation-centers/{id}`,
  `GET /api/evacuation-centers/removed`, `POST /api/evacuation-centers/{id}/restore`;
  new tables `user_evacuation_centers`, `facility_removals`, `action_log` (hashed
  IP only); `/api/facilities` hides removed centers and gives evacuation centers
  `people_inside`, `max_capacity`, `spaces_left`, `percent_full`, `source` and
  `center_type`; the status route saves "full" when people inside reach the
  maximum capacity and returns a `message`; duplicate names within 30 m are
  refused; the location must be inside Batangas City.
- New files: `backend/app/evac_routes.py`, `evac_service.py`, and in
  `frontend/src/components/` `AddEvacCenter.tsx`, `EvacCenterForm.tsx`,
  `evacCenterDraft.ts`, `CapacityIndicator.tsx`, `RemovedCenters.tsx`,
  `EvacManager.css`. `README.md` has the status table, the add/remove/restore
  steps and the project structure.
- To confirm with the documentation: the 70% / 100% bar colors, the automatic
  "full" rule, the limit of 10 add/remove/restore actions per IP per 10 minutes,
  the 30 m duplicate distance and the Batangas City area (`config.py`).
- Limits: there are no accounts, so anyone can remove or restore a center; the
  per-IP limit and the action log are the only protection. **Set capacity** opens
  the update form because the backend only accepts a capacity together with a
  status report. Not tried on a real phone yet.

## Update 6 — Capacity and availability
- Tap a pin to open a details panel: name, type, address, tap-to-call phone,
  status, "Last updated: <time> (15 minutes ago)", people inside ("85 / 100"),
  resources and note. **Update status** opens a phone-friendly form with big
  buttons; on success the pin and panel update immediately.
- Pins are colored by status (green open, orange almost full / busy, red full,
  grey closed, light grey no status yet, dim with dashed ring when older than
  6 hours). A letter in the pin shows the type (H, C, E).
- Backend: new `status_updates` table (history; newest = current), validation
  per facility type (422 with a clear message), `POST /api/facilities/{id}/status`,
  `GET /api/facilities/{id}/status/history`, and `/api/facilities` now includes
  each place's latest `status` (or `null`) with a server-computed `is_outdated`.
- Facility IDs are now stable: facilities carry a permanent `key` and are synced
  by key at startup instead of deleted and re-inserted.
- Spam protection without login: 1 update per place per IP per minute and 10 per
  IP per 10 minutes, in memory. The page shows the friendly "please wait" message.
- The page re-checks the server every minute and refreshes "x minutes ago" labels.
- New files: `backend/app/config.py` (6-hour rule and limits, to confirm),
  `rate_limit.py`, `status_service.py`, `scripts/backdate_status.py` (test the
  outdated rule), and `frontend/src/components/` `FacilityPanel.tsx`,
  `StatusForm.tsx`, `statusInfo.ts`, `StatusPanel.css`.
- Old databases are upgraded automatically (the facilities table is rebuilt once).
- To confirm with the documentation: the 6-hour threshold and the rate limits.

## Update 5 — Hospital list cleanup
- `backend/scripts/fetch_facilities.py`: removes same-name duplicate points
  within 100 m (Jesus of Nazareth was listed twice) and moves health centers and
  maternity/lying-in places tagged "hospital" into the clinic category. Both
  are printed when the script runs.
- `backend/data/exclude.txt`: prefilled. Active: a doctor's office and the Red
  Cross (both tagged hospital), laboratories, drug testing, skin/laser
  clinics. Commented out (your decision): other private clinics.
- Checked the 11 hospital entries against the Batangas City official list: all
  6 official hospitals are present.

## Update 4 — Cleaner clinic data
- `backend/scripts/fetch_facilities.py`: skips clinics whose names look like an
  individual doctor's office (M.D., Dr., Dra., DMD...), which caused stacked
  pins on one building. Prints every skipped name so the filter can be checked.
  Hospitals are never filtered.
- New `backend/data/exclude.txt`: names to always drop (wrong, closed, moved).
  Survives re-running the script.
- New `backend/data/manual_facilities.json`: facilities added by hand (for
  example evacuation centers). Merged in on every run.
- `README.md`: documented both files.
- Limits: the filter is a name-based guess and cannot tell if a place has moved
  or closed. Check the final pins against real life before submission.

## Update 3 — Fetch facilities from OpenStreetMap
- New `backend/scripts/fetch_facilities.py`: pulls hospitals, clinics and
  assembly points for Batangas City from the free Overpass API (OpenStreetMap)
  and saves them to `backend/data/facilities.json`. Standard library only.
- `backend/app/main.py`: loads `data/facilities.json` on startup if it exists,
  otherwise falls back to the hardcoded hospital list.
- `README.md`: added "Updating facility data".
- Not tested against the live API (no network access where this was written):
  run it, check the output, and report any errors.

## Update 2 — Batangas City map data + cleaner map
- `backend/app/main.py`: replaced the 3 made-up Rosario facilities with 5 real
  Batangas City hospitals (Batangas Medical Center, Golden Gate General,
  Jesus of Nazareth, St. Patrick's, United Doctors of St. Camillus de Lellis).
  Facilities are now reset from the list in code on every backend start.
- `frontend/src/pages/MapPage.tsx`: map starts with no pins; category buttons
  (Hospitals / Clinics / Evacuation centers) turn pins on and off. Map height
  now fits the screen instead of a fixed 500px. Popups show a tap-to-call number.
- `README.md`: updated for Batangas City.
- Known gaps: coordinates (except Batangas Medical Center) are approximate and
  need checking in Google Maps; no clinics or evacuation centers yet (need the
  official list from the Batangas City CDRRMO / barangay halls); Batangas
  Healthcare Specialists Medical Center is not added (no coordinates found).

## Update 1 — Initial backbone
- FastAPI + SQLite facilities API, React + TypeScript frontend, Leaflet map.
- Placeholder Rosario sample data (replaced in Update 2).