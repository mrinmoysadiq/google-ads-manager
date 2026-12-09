# Google Ads Manager — Project Intelligence

This file is read automatically by Claude Code at the start of every session.
It contains everything needed to work on this project safely without breaking anything.

---

## 1. What This App Is

An internal agency operations platform with multiple modules:

| Module | Route | Purpose |
|--------|-------|---------|
| **Google Ads** | `/google` | Daily checklist (`/google/audit`), action items, change log, audit history, settings |
| **Outreach CRM** | `/outreach` | Lead pipeline management (Kanban + Table) with dashboard analytics |
| **Facebook/Meta Ads** | `/facebook` | Meta ads audit checklist sessions |
| **Tracking Check** | `/tracking` | Daily conversion-tracking check (Google Ads + Meta) with screenshot proof, issues, manager overview |
| **App Admin** | `/admin-panel` | Manage app users (JWT auth) |

All routes are protected by JWT auth. Login at `/login`. Default superadmin: `admin` / `admin123`.

---

## 2. Tech Stack

### Frontend (`client/`)
- **React 18** + **Vite** + **React Router v6**
- **Tailwind CSS v3** (utility classes)
- **react-hot-toast** for notifications
- **react-select** for styled dropdowns
- **axios** for API calls (configured in `client/src/utils/`)
- **jspdf** + **jspdf-autotable** for client-side PDF export

### Backend (`server/`)
- **Node.js** + **Express**
- **better-sqlite3** — synchronous SQLite driver (no async/await needed for DB queries)
- **jsonwebtoken** — JWT auth, secret: `process.env.JWT_SECRET || 'infinix_secret_key_v2'`
- **bcryptjs** — password hashing
- **json2csv** — CSV export

### Database
- Single SQLite file: `server/db/ads_manager.db`
- On Render: stored at `/var/data/ads_manager.db` (persistent disk)
- Local dev: stored at `server/db/ads_manager.db`
- WAL mode enabled, foreign keys ON

---

## 3. Project Structure

```
google-ads-manager/
├── CLAUDE.md                    ← you are here
├── package.json                 ← root scripts (dev, install:all)
├── render.yaml                  ← Render deployment config
├── server/
│   ├── index.js                 ← Express app entry point, mounts all routers
│   ├── package.json
│   ├── db/
│   │   ├── database.js          ← ALL table creation + seeding (initializeDatabase)
│   │   └── ads_manager.db       ← SQLite database (local)
│   └── routes/
│       ├── auth.js              ← Login, register, profile (JWT)
│       ├── app-admin.js         ← Manage app_users
│       ├── outreach.js          ← ⭐ Outreach CRM (most complex — see section 6)
│       ├── sessions.js          ← Google Ads audit sessions
│       ├── slides.js            ← Slide responses (Google Ads checklist)
│       ├── changelog.js         ← Change log entries
│       ├── admin.js             ← Accounts & team members
│       ├── facebook.js          ← Facebook/Meta ads sessions
│       └── tracking.js          ← Daily tracking check (clients, steps, checks, issues, screenshots)
└── client/
    ├── index.html
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx              ← Routes, ProtectedRoute, AdminRoute, ErrorBoundary
        ├── index.css
        ├── components/          ← Shared: Navbar, Avatar, AutoSaveIndicator, etc.
        ├── hooks/
        │   ├── useDebounce.js   ← Debounce hook (350ms used for search)
        │   └── useAutoSave.js
        ├── utils/
        │   ├── auth.js          ← getToken(), getUser(), isAdmin() helpers
        │   ├── api.js           ← Base axios instance for Google Ads module
        │   ├── outreachApi.js   ← ⭐ All outreach API calls
        │   └── pdfGenerator.js
        └── pages/
            ├── outreach/        ← ⭐ Most recently worked on
            │   ├── OutreachHome.jsx         ← Main page (pipeline + dashboard tabs)
            │   ├── OutreachAdmin.jsx        ← Admin settings for outreach
            │   └── components/
            │       ├── Dashboard.jsx        ← Metric cards, funnel, overdue list
            │       ├── PipelineTable.jsx    ← Table view with filters/sort
            │       ├── PipelineKanban.jsx   ← Kanban board view
            │       ├── LeadDrawer.jsx       ← Slide-in detail panel for a lead
            │       ├── TouchpointQuickModal.jsx  ← Quick touchpoint logger
            │       └── ResponseQuickModal.jsx    ← Quick response logger
            ├── auth/
            ├── facebook/
            ├── tracking/
            └── slides/
```

---

## 4. How to Deploy to Live (Render)

**Deployment is 100% automatic via git push.**

```bash
git add <files>
git commit -m "your message"
git push
```

That's it. Render auto-deploys on every push to `main` because `render.yaml` is committed.

### What Render does automatically:
- **Backend** (`google-ads-manager-api`): runs `npm install` then `node index.js` in `server/`
- **Frontend** (`google-ads-manager-ui`): runs `npm install && npm run build` in `client/`, serves `dist/`

### Render environment variables (set in Render dashboard, NOT in code):
- `CORS_ORIGIN` — backend service: set to the frontend URL (e.g. `https://google-ads-manager-ui.onrender.com`)
- `VITE_API_URL` — frontend service: set to `https://google-ads-manager-api.onrender.com/api`
- `JWT_SECRET` — backend: set to a strong secret (optional, defaults to `infinix_secret_key`)

### Git remote:
```
origin  git@github.com:mrinmoysadiq/google-ads-manager.git
```

### Safe deploy checklist:
1. Test locally if possible (`npm run dev` from root)
2. Never modify `render.yaml` unless you know what you're doing
3. Database migrations are handled automatically at startup via `columnMigrations` in `database.js`
4. Never add `DROP TABLE` or destructive SQL to `database.js` — always use `ALTER TABLE ADD COLUMN` with try/catch

---

## 5. Authentication System

- JWT stored in `localStorage` as `app_token`
- User info stored in `localStorage` as `app_user` (JSON: `{ id, name, role, username, designation }`)
- Token payload: `{ id, username, role }`
- Roles: `'admin'` (full access) or `'user'` (restricted)
- Helper functions in `client/src/utils/auth.js`:
  - `getToken()` — returns JWT string
  - `getUser()` — returns parsed user object
  - `isAdmin()` — returns boolean

### Server-side enforcement in Outreach CRM:
Non-admin users are automatically scoped to their own leads. The server matches the JWT user's `name` to an `outreach_specialists` record and enforces `specialist_id` filtering on all queries — clients cannot override this.

```js
// In outreach.js routes
function getRequestUser(req) { /* decodes JWT */ }
function resolveSpecialistForUser(reqUser) {
  // admin → null (no restriction)
  // non-admin with matching specialist → specialist.id
  // non-admin with no specialist → -1 (return empty results)
}
```

---

## 6. Outreach CRM — Full Detail

This is the most complex and most recently worked-on module.

### Data Model

```
outreach_specialists     — sales reps (name, manager_id, active)
outreach_industries      — industry categories
outreach_leads           — core lead record (specialist_id=primary, status, etc.)
outreach_lead_specialists — junction table: many leads ↔ many specialists
outreach_touchpoints     — up to N touchpoints per lead (UNIQUE lead_id + touchpoint_number)
outreach_status_history  — log of every status change
outreach_lead_responses  — logged responses from leads (Interested/Not Interested moves)
outreach_pipeline_stages — stage definitions (seeded with 14 default stages)
outreach_settings        — key/value settings (e.g. max_touchpoints=5)
outreach_dashboard_cards — custom metric card definitions (formula-based)
```

### Lead Fields
`id, specialist_id (primary), company_name, contact_name, job_title, website, industry_id, location, status, next_followup_date, status_updated_at, created_at, source_url, source_image (base64 — heavy!), email, phone, fb_page_url, ig_url`

⚠️ **IMPORTANT**: `source_image` is excluded from the `/leads` list endpoint to keep bulk loads fast. It is only returned by `GET /leads/:id`.

### Pipeline Stages (seeded defaults, DB-driven)
```
New Lead → Touchpoint 1 → Touchpoint 2 → Touchpoint 3 → Touchpoint 4 → Touchpoint 5
→ Responded → Interested → Appointment Booked → No Show
→ Meeting Done - Not Interested → Started Trial → Closed / Booked as Client
→ Disqualified / Dead
```

### Stage Types (CRITICAL)
Stage *names* are free text; behaviour comes from `outreach_pipeline_stages.stage_type`
(`new, touchpoint, in_progress, interested, not_interested, booked, no_show, meeting_lost, trial, won, dead`),
set per stage in Admin. Server: `STAGE_TYPES` / `TYPE_GROUPS` in `outreach.js`; client: `pages/outreach/stageTypes.js`.
- **Responded** = types `interested, not_interested, booked, no_show, meeting_lost, trial, won` (not `in_progress`, so a stage named "Responded" doesn't count)
- **Never overdue** = `won, dead, meeting_lost, not_interested`
- **Touchpoint logger** opens for `touchpoint` stages. With several touchpoint stages they're numbered 1..n in pipeline order
  (`touchpoint_number` from `GET /pipeline-stages`); with a single one (the current setup), every touchpoint lands in it and the
  number comes from the lead — next = last logged + 1 (`touchpointNumberForMove` / `touchpointStageName` in `stageTypes.js`)
- **Response logger** opens for `interested, not_interested, meeting_lost`
- New leads start in the first active `new` stage
- Renaming a stage carries leads, status history and dashboard cards along; deleting a stage that has leads takes
  `?move_to=<stage>` and merges it the same way (no stage moves logged, days-in-stage kept)
Never match stage names in code — use the type helpers.

### Lead Fields (form layout)
`outreach_custom_fields` holds built-in fields (`is_builtin = 1`, values in `outreach_leads` columns, type fixed)
and custom fields (values in `outreach_lead_custom_values`) in one ordered list. `GET /fields` returns the layout;
`LeadDrawer` renders it via `components/LeadFields.jsx`. Admin → Lead Fields manages label, order, width, help text,
required, hide (built-ins) / archive (custom, values kept). Only `specialist_ids` is locked.
**Company name is optional**: a lead needs at least a company, contact name, email or phone (`hasIdentity` in `outreach.js`);
an empty company is stored as `''` (column is NOT NULL). Show a lead's name with `leadTitle()` / `leadSubtitle()` from
`pages/outreach/leadDisplay.js` (company → contact → email → phone) — never `lead.company_name` directly.
`LeadFields` renders fields in groups (`FIELD_GROUPS`: contact person, company, ownership, where found, more/custom) with
fill counts; `FieldGrid` renders a plain list. The new-lead form (`drawer/NewLeadForm.jsx`) shows paired essentials
(+ any required field) and folds the rest; "Create & add another" keeps source and specialists.
New built-in columns must also be added to `OUTREACH_BUILTIN_FIELDS` in `database.js` (and to a `FIELD_GROUPS` entry).

### Lead Drawer (`components/LeadDrawer.jsx` + `components/drawer/`)
Edit mode is one page, not tabs: `DrawerHeader` (stage, follow-up chip, contact links with copy, ⋯ menu for copy summary /
move to trash), `QuickLog` (log a touchpoint — next number automatic, channel + message **or** note required, sets next
follow-up; their reply with optional stage move; a dated note), `ActivityTimeline` (touchpoints, replies, notes and stage
changes merged newest-first, filterable, edit in place), then a collapsible "Lead details" form (`LeadFields`).
Notes live in `outreach_lead_notes` (`/leads/:id/notes`, author = signed-in user, edit/delete by author or admin) and come
back in `GET /leads/:id` as `notes`. The touchpoint upsert rejects a touchpoint with neither message nor note.
Working a queue: the drawer steps through leads in the order on screen (`navIds` from OutreachHome — the Kanban reports its
filtered/sorted order via `onVisibleOrder`, the table uses its rows); ‹ › in the header, J / K, Esc closes. Every quick-log
form has "… & next" (⇧⌘↵). Unsaved quick-log text triggers a discard confirm on close / switching leads. The last channel
used is remembered (`outreach_last_channel`) and "Reuse TPn message" copies the previous message.

### Lead Sources
`outreach_lead_sources` (name, colour, active) — where a lead came from. `outreach_leads.source_id` → built-in
"Lead Source" field. List/detail responses include `source_name` + `source_color`; Kanban cards and table rows are
tinted with it. Managed in Admin → Lead Sources (`/api/outreach/sources`); in-use sources can only be turned off.

### Channels
`outreach_channels` (name, colour, sort_order) — where a touchpoint or reply happened. Touchpoints and responses
store the channel **by name**, so `PATCH /channels/:id` with a new name rewrites those rows; deleting a channel leaves
logged rows with the old name. Anyone can add (type a new name in the channel picker); rename/recolour/delete are admin-only
(✎ next to Channel in the drawer/quick modals, or Admin → Channels). Client: `pages/outreach/channels.js`
(`useChannels`, `useChannelColors`) + `components/ChannelSelect.jsx` — never hardcode a channel list.

### Status Change Flow (OutreachHome.jsx)
```
handleStatusChange(leadId, newStatus)
  ├── Touchpoint stage (e.g. "Touchpoint 2") → opens TouchpointQuickModal
  │     → on save: upsertTouchpoint + updateLead + bumpDashboard()
  ├── Response-required stage (Interested/Not Interested/Meeting Done - Not Interested)
  │     → opens ResponseQuickModal
  │     → on save: createLeadResponse + updateLead + bumpDashboard()
  └── All other stages → optimistic update + updateLead + bumpDashboard()
```

### Dashboard Refresh Pattern (bumpDashboard)
```js
// In OutreachHome.jsx
const bumpDashboard = () => setDashboardRefreshKey(k => k + 1)
// Dashboard.jsx re-fetches when refreshKey prop changes
useEffect(() => { fetchData(); }, [refreshKey]);
```
`bumpDashboard()` must be called after EVERY lead status change, save, or delete.

### Kanban board (`components/PipelineKanban.jsx` + `components/kanban/`)
A daily work surface, not just a stage view. Columns are grouped into phases by stage type (`PHASES` in `stageTypes.js`);
Closed-phase and empty columns fold into rails (still drop targets; user overrides saved in localStorage). Per-lead signals
(follow-up state, last activity, days in stage, next touchpoint) come from `leadSignals()` in `kanban/boardModel.js`, which
also defines the focus filters (Overdue, Due today, Not contacted, Going cold, Hot) and column sorts (default Priority).
Cards: follow-up chip → `FollowUpMenu`, progress dots → `TouchpointPeek`, `+ TPn` → touchpoint logger, → `MoveMenu`.
The touchpoint logger also sets the next follow-up (default +3 days).
**Custom order:** sort "Custom order" uses `outreach_leads.board_position` (shared by everyone). Dragging a card within a column
switches to it and saves the column via `POST /leads/reorder { ids }`; in Custom order a cross-column drop lands at the drop spot
(`handleStatusChange(leadId, status, afterMove)`). Any stage change clears `board_position`, so the lead arrives at the top. The leads list returns `last_touchpoint_channel`,
`last_touchpoint_number`, `last_response_date` and `linkedin_url` for the cards.

### Table column order
Drag a header onto another to move a column (`client/src/hooks/useColumnDrag.js`: `useColumnDrag` for the header, pointer events so a
plain click still sorts; `useStoredColumnOrder` keeps a per-person order in localStorage). The pipeline table (`outreach_table_columns`,
`#` stays first) and the LinkedIn table (`linkedin_table_columns`) render cells from a key → cell map in `orderedColumns` order, and
show "Reset column order" once customised. Add a new column to `columns` **and** the `cells` map.

### Kanban vs Table Fetch Difference
```js
// Kanban: loads up to 500 leads (no pagination, needs all leads for columns)
limit: isKanban ? 500 : 25
// Table: paginated at 25/page
```
This is intentional — Kanban needs all leads to populate columns correctly.

### Default Sort
```js
sort_by: 'status_updated_at', sort_dir: 'DESC'
```
This ensures recently-moved leads appear at the top (not buried by `created_at` order).

### Custom Dashboard Metric Cards
Cards are stored in `outreach_dashboard_cards`:
- `card_type`: `'count'` or `'rate'`
- `numerator_statuses`: JSON array of pipeline stages to count
- `denominator`: `'total'` or JSON array of stages
- Values are computed CLIENT-SIDE in `Dashboard.jsx` from `by_status` map returned by `/dashboard`
- Edit/Delete UI: click ✏️ on hover → opens CardModal → Delete Card button is inside the modal footer (not on the card itself — moved to prevent accidental deletion)

### Search
Search is debounced (350ms) in a global search bar above the pipeline.
Server searches 7 fields: `company_name, contact_name, email, phone, location, job_title, website`

### API Endpoints (all under `/api/outreach/`)
```
GET    /specialists
POST   /specialists
PATCH  /specialists/:id
GET    /specialists/:id/is-manager

GET    /industries
POST   /industries
PATCH  /industries/:id
DELETE /industries/:id

GET    /leads                    ← paginated, many filters, excludes source_image
POST   /leads
GET    /leads/:id                ← includes source_image, touchpoints, history, responses
PATCH  /leads/:id
DELETE /leads/:id

GET    /leads/:leadId/touchpoints
PUT    /leads/:leadId/touchpoints/:number   ← upsert

GET    /leads/:leadId/responses
POST   /leads/:leadId/responses
DELETE /leads/:leadId/responses/:id

GET    /dashboard                ← metrics + by_status map
GET    /overdue                  ← overdue follow-up leads
GET    /dashboard/cards          ← custom metric card definitions
POST   /dashboard/cards
PATCH  /dashboard/cards/:id
DELETE /dashboard/cards/:id

GET    /export/csv
GET    /export/pdf               ← returns HTML page for browser printing

GET    /pipeline-stages
POST   /pipeline-stages
PATCH  /pipeline-stages/:id
DELETE /pipeline-stages/:id

GET    /settings
PATCH  /settings
```

### Claude Connector (remote MCP server)
`server/mcp/outreach-mcp.js` exposes the Outreach CRM to the Claude app as tools (search/get/create/update/delete lead, move stage, log touchpoint/response, dashboard, overdue, activity).
- Endpoint: `POST /mcp/:token` (mounted in `server/index.js`, outside `/api`). Stateless Streamable HTTP.
- Tokens: users create/revoke them on the Profile page ("Connect to Claude"); stored hashed in `mcp_tokens`; API at `/api/auth/mcp-tokens`.
- Every tool forwards to the existing `/api/outreach` REST routes with a short-lived JWT for the token's user, so validation, duplicate detection and non-admin scoping are reused — add new behaviour to the REST route, then expose it as a tool.
- Status changes made via Claude are recorded with `performed_by = "<name> (via Claude)"`.

---

## 6a. Google Ads module

- Routes: `/google` (overview), `/google/audit` (SessionStart — daily checklist; the session itself stays at `/checklist/:id`
  and `/complete/:id`), `/google/actions` + `/google/changelog` (one component, `GadsChangeLog`), `/google/audit-history`
  (the old session-based `ChangeLog.jsx`), `/google/admin` (old `Admin.jsx`). Old `/audit`, `/changelog`, `/admin` redirect.
  Every page shows `pages/google/shared/GadsNav.jsx`.
- Server: `server/routes/google.js` at `/api/google`. Clients are the audit's `accounts` table (+ `folder_id` → `gads_folders`),
  people are `team_members`. Tables: `gads_folders`, `gads_change_log`, `gads_action_items`, `gads_saved_names`.
  History rows store the account **by name** — renames (here or via `/api/admin/accounts/:id`) rewrite sessions, change_log and gads tables.
- Change log fields are Google-specific: `campaign_type` (Search, Performance Max, …), level (Account / Campaign / Ad group /
  Ad / asset / Keyword), `ad_group_name` (shown as "Asset group" for PMax), `ad_name` (ad, asset or keyword), Google change types,
  and `before_value` → `after_value` for budget / bid changes. Vocabulary lives in `pages/google/shared/gUi.js`.
- Saved names (`gads_saved_names`, kinds `campaign | ad_group | ad`): a campaign also remembers its campaign type, so picking a
  campaign, ad group or ad fills in what sits above it (`parentsFor` in `pages/google/shared/names.js`).
- Client code is a copy of the Meta change-log pages adapted for Google (`pages/google/changelog/`, `actions/`, `shared/`);
  the generic `SheetGrid`, `NameCombo`, `Modal` and `actionUi` are imported from `pages/facebook/`.

## 6b. Meta (Facebook) Ads module

- **Client folders**: `fb_folders` (name, color, notes) — one per agency; `fb_ad_accounts.folder_id` (NULL = no folder).
  Deleting a folder only un-files its accounts. API: `/api/facebook/folders`, `POST /ad-accounts/move { ids, folder_id }`.
- History rows (`fb_change_log`, `fb_audit_sessions`) reference accounts **by name** — `PATCH /ad-accounts/:id` with a new
  name rewrites them. Change levels are always `'Account Level' | 'Campaign Level' | 'Ad Set Level' | 'Ad Level'`.
- Accounts can be added from anywhere: `shared/AccountSelect.jsx` (type a new name) and `shared/QuickAccountModal.jsx`
  (can also create a folder inline). A non-admin who adds an account is auto-assigned to it as media buyer.
- Shared client code lives in `pages/facebook/shared/` (`fbApi.js`, `fbUi.js` = colours/levels/change types/select styles,
  `FbNav.jsx` = module tab bar on every page, `useFbDirectory.js`). Change log UI is `FbChangeLog.jsx` + `changelog/`
  (client sidebar, day-grouped timeline, slide-in form). Scope is in the URL: `?folder=<id>`, `?account=<name>`, `?unfiled=1`.
- **Action items** (`fb_action_items`): client requests with status `todo | in_progress | done`, priority `low | normal | high`,
  due date, assignee (media buyer name), stored by account **name**. Page `/facebook/actions` (same component as `/facebook/changelog`,
  tab chosen by path; Table/Board view per tab saved in localStorage). Done is only reachable through
  `POST /action-items/:id/complete { change }`, which writes the change-log entry in the same transaction (`change: null` closes it
  without logging). Moving a done item back to To do / In progress deletes the change it logged and clears `change_log_id`
  (the PATCH response carries `removed_change_id` so the page reloads the log); the same applies in the Google module.
  Deleting an item keeps its change; deleting the change unlinks the item. Client: `pages/facebook/actions/`; the mark-done form is
  `ChangeDrawer` in `mode="complete"`.
- Default view on both tabs is a spreadsheet (`shared/SheetGrid.jsx`, configured in `changelog/LogSheets.jsx`): cells save on
  commit (one-field PATCH); neither sheet has a draft row (add with "+ Action item" / "Log change"), ticking an action item
  completes it instantly with a change built by `changeSeedFromAction`. Change **level is optional** (`''` stored; column is NOT NULL); **Why is required**.
- **Saved names**: `fb_saved_names` (ad_account, kind `campaign|ad_set|ad`, name, parent, hidden) — every logged change saves its
  campaign / ad set / ad names (`rememberNames` in `facebook.js`); seeded from the change log at startup. `GET /change-log/suggestions`
  returns them (`items` with parent); `POST /saved-names/hide` takes one off the pick list. Client: `shared/NameCombo.jsx`
  (`useSavedNames`, `nameOptions`, the `NameCombo` input) — used by the drawer and by SheetGrid's `combo` cell type.
- `GET /change-log/stats` respects the current filters; `/change-log/account-counts` feeds sidebar counts;
  `/change-log/suggestions?ad_account=` returns previously used campaign / ad set / ad names.

---

## 6b-2. Sheet columns (Meta + Google change log and action items)

- Layout lives in `sheet_columns` (module `meta|google`, sheet `changes|actions`): label, order, width, `hidden` (sheet),
  `hidden_form` (drawer), `is_builtin`. Built-ins are seeded lazily by `GET /api/sheet-columns` from `BUILTINS` in
  `server/routes/sheet-columns.js`; `LOCKED` keys (account, update/title, date) can't be hidden. Shared by everyone.
- Custom columns have keys `cf_<id>` and types text, longtext, number, date, select (options), check. Values sit in the row's
  `custom_fields` JSON (`fb_change_log`, `fb_action_items`, `gads_change_log`, `gads_action_items`); every create / PATCH /
  complete route calls `applyCustom` (empty values are removed). Deleting a column keeps old values.
- Client: `pages/facebook/shared/sheetColumns.jsx` (`useSheetColumns` store, `layoutColumns`, `withCustom`, `customPatch`,
  `formLayout`), `ColumnsManager.jsx` (rename, drag/arrow reorder, Sheet / Form toggles, add / delete) and `CustomFields.jsx`.
  The sheets open the manager from the "+" header cell, resize columns by dragging header edges (`SheetGrid` `onResize`) and move them by
  dragging a header onto another (`onReorder` → `layout.reorderKeys`, shared layout; hidden columns keep their slots);
  drawers have "Customize fields". A drawer keeps its own wording for a built-in field until the column is renamed.
- Action items have an editable **Added** date (`added_date`, defaults to today; old rows backfilled from `created_at`;
  clearing it keeps the old value). The change log's own `date` plays that role there (defaults to today, editable). A built-in added to `BUILTINS` later is slotted in
  right after the built-in before it in existing layouts.
- A new built-in field needs an entry in `BUILTINS`, a def in `LogSheets.jsx` and an `L.shows(key)` guard in its drawer.
- Action items have read-only **Added by** (`created_by`) and **Done by** (`completed_by`, with the completion date) columns,
  set by the server from the signed-in user. They're `SHEET_ONLY` in `sheet-columns.js` (no form toggle; defs use `editable: false`).
  Board cards show both names too.
- Action items have their own **Why** (`why` column, built-in sheet column after Notes, drawer field). It is linked to the change the item
  logs: marking done seeds the change's Why from it (`changeSeedFromAction`; the server falls back to it when the change has no
  `why_changed` key), editing the item's Why updates the linked change, and editing the change's Why (`PATCH /change-log/:id`) updates the
  item. The change-log pages mirror this in local state (`upsertAction` / `syncWhyToAction`). Nothing else is copied into the Why.
- **Why is mandatory** on changes (`why_changed`) and action items (`why`): required on create and on complete (the change's Why, or for
  "Done, don't log" the item's Why / `why` in the body), and it can't be cleared. Edits that don't touch it skip the check, so older rows
  without a Why stay editable cell by cell. Both columns are `LOCKED` (always shown in sheet and form). Ticking an item with no Why opens
  the mark-done form instead of completing it.

## 6c. Tracking check (`/tracking`)

Replaces the old tracking audit (GA4 / Google Ads / Meta checklists + PDF) and the Learning/LMS module, both removed in
Dec 2026 — their data was purged once at startup (`purge_old_tracking_and_learning` in `app_migrations`; tables left empty).
- Purpose: every workday the tracking specialist proves, client by client, that Google Ads and Meta conversion tracking still
  works. **Every step needs at least one screenshot** (enforced server-side in `PUT /api/tracking/checks`); Broken needs a note.
- A tracking client links an optional Google Ads account (`accounts`) and/or Meta ad account (`fb_ad_accounts`). Steps have a
  platform: `site` steps apply to every client, `google` / `meta` steps only when that account is linked (`stepApplies`).
- **Phone number match** steps (`trk_steps.kind = 'phone_match'`, seeded once as "Call tracking numbers match", Google):
  the specialist enters the landing-page number, the Google Ads call asset number and the GHL tracking number
  (`trk_checks.numbers` JSON `{ landing, ads, ghl }`) with at least one screenshot each (`trk_shots.slot`). Numbers are
  compared on their last 10 digits; Working is refused unless all three match. Saved Broken without a note gets an
  automatic "Numbers don't match: …" note. Admin → Settings → step "Proof" switches a step between Screenshot and this.
- Broken step → opens a `trk_issues` row (or reuses the open one for that client + step). The UI then demands
  "Inform <inform_name> on ClickUp now" (copy message + "I've informed" → `informed_at`; no ClickUp API). Checking the step
  Working again (any day) closes the issue; the Issues page can also close it with a fix screenshot.
- Screenshots are compressed in the browser (canvas → WebP, max 1800px) and sent as data URLs; the server writes files to
  `/var/data/tracking-shots` on Render (`server/uploads/tracking-shots` locally, gitignored) and serves them at
  `GET /api/tracking/shots/:file` (no auth — random UUID names). Files older than `retention_days` are deleted unless they
  belong to an issue (row kept, `file = NULL`).
- Pages (`client/src/pages/tracking/`): `TrkToday` (specialist's queue: clients left, steps right, ⌘V pastes into the active
  step, auto-advances), `TrkOverview` (manager view of one day: clients × steps grid with Needs attention / Not finished filters; admins drag step headers to reorder the steps for everyone, ⚡ flags steps saved
  < 20s after the previous one, activity log), `TrkHistory` (month calendar, labelled cells), `TrkClientDay` (side panel: one client on one
  day — every step's result, note, screenshots, issue; ← → change day; opened from a History square or an Overview client name), `TrkIssues`, `TrkSettings` (admin: clients, steps, due time, workdays).
  Shared bits in `TrkParts.jsx`, helpers in `trkUi.js`, API in `trkApi.js`. Dates are the browser's local date.
- Clean-up (admin): Settings → "Clean up submissions" (`POST /api/tracking/cleanup { from, to | all, client_id, dry_run }`) and
  Delete on a saved check (`DELETE /api/tracking/checks/:id`). Both use `purgeChecks` in `tracking.js`: checks + their screenshot
  files go, issues those checks opened are deleted, issues they closed are reopened.

## 7. Database Schema Quick Reference

### App Users (JWT auth)
```sql
app_users: id, name, username, password_hash, designation, role, avatar_url, active, created_at
```

### Google Ads Audit
```sql
sessions: id, team_member, account_name, date, status, created_at
slide_responses: id, session_id, slide_number, section_name, field_key, field_value, saved_at
change_log: id, session_id, team_member, account_name, date, section, change_type, ...many fields
accounts: id, name, active, created_at
team_members: id, name, active, created_at
```

### Facebook/Meta
```sql
fb_media_buyers: id, name, active
fb_ad_accounts: id, name, active
```

### Tracking check
```sql
trk_clients: id, name, gads_account_id → accounts, meta_account_id → fb_ad_accounts, website, test_notes, active
trk_steps: id, label, platform (site|google|meta), kind (standard|phone_match), help, sort_order, active
trk_checks: id, date, client_id, step_id, status (working|broken), note, numbers (JSON, phone_match), checked_by, checked_at, issue_id — UNIQUE(date, client_id, step_id)
trk_shots: id, check_id, issue_id, kind (check|fix), status, slot (landing|ads|ghl), file, uploaded_by, created_at
trk_issues: id, client_id, step_id, status (open|fixed), opened_date/at/by, note, informed_at/by, fixed_at/by, fix_note
trk_settings: key/value (due_time, workdays, retention_days, inform_name)
app_migrations: name — one-time data migrations that already ran
```

### Migrations
New columns are added safely at startup:
```js
// In database.js — wrap every ALTER TABLE in try/catch
try { db.exec(`ALTER TABLE outreach_leads ADD COLUMN email TEXT`); } catch(e) { /* already exists */ }
```
**Always use this pattern when adding new columns.** Never use `DROP TABLE` or `DROP COLUMN`.

---

## 8. Critical Patterns & Gotchas

### ❌ Never Do This
- Don't add `DROP TABLE` anywhere in `database.js`
- Don't change the `CORS_ORIGIN` or `VITE_API_URL` in `render.yaml` — they're set manually in Render dashboard
- Don't include `source_image` in bulk lead list queries (it's a base64 string that makes responses huge)
- Don't hardcode pipeline stage names anywhere — use stage types (`stageTypes.js` / `TYPE_GROUPS`)

### ✅ Always Do This
- Call `bumpDashboard()` after any lead status change, create, or delete
- Use `status_updated_at` (not `created_at`) as the default sort for leads
- For Kanban view, fetch with `limit: 500` to get all leads for all columns
- Wrap new DB column additions in try/catch
- Use `parseCard()` helper when reading dashboard cards from DB (parses JSON fields)
- Use `serializeDenominator()` when writing denominator to DB

### Dates: always "2nd Dec'26"
Show dates with `fmtDate` / `fmtDateTime` / `shortStamp` from `client/src/utils/dates.js` — never `toLocaleDateString`.
For date fields use `components/DateInput.jsx` (drop-in for `<input type="date">`: same value / onChange(e) props,
shows the formatted date, opens the native calendar on click) — never a bare `<input type="date">`.

### Date filter param names
Frontend sends `date_from` / `date_to`. Server expects `date_from` / `date_to`.
(Was a bug previously where frontend sent `from`/`to` — already fixed.)

### React: Dashboard tab doesn't remount
The Dashboard component stays mounted when switching tabs (tab state controlled in OutreachHome). The `refreshKey` prop is used to trigger re-fetch rather than remounting.

### STATUS_COLORS in PipelineTable
Uses a `DEFAULT_STATUS_COLOR` fallback for any unknown status:
```js
const DEFAULT_STATUS_COLOR = { bg: 'rgba(138,134,128,0.15)', color: '#8a8680' };
function getStatusColor(status) {
  return STATUS_COLORS[status] || DEFAULT_STATUS_COLOR;
}
```

### old 'Contacted' status
Old data had `status = 'Contacted'`. This was migrated to `'New Lead'` at startup:
```js
db.exec("UPDATE outreach_leads SET status = 'New Lead' WHERE status = 'Contacted'");
```
Don't add 'Contacted' back anywhere.

---

## 9. Local Development

```bash
# Install all dependencies
npm run install:all

# Start both server and client
npm run dev

# Server runs on: http://localhost:5001
# Client runs on: http://localhost:5173
# API base URL: http://localhost:5173/api (proxied via Vite to :5001)
```

Vite proxies `/api` requests to the server in dev mode (configured in `client/vite.config.js`).

---

## 10. Recent Changes (Latest First)

| Commit | What Changed |
|--------|-------------|
| `4d47271` | Delete button moved from MetricCard hover overlay into Edit modal footer (prevent accidental deletion) |
| `217acdc` | Kanban now loads 500 leads; status dropdown uses DB stages; STATUS_COLORS has safe fallback |
| `0d9d7d5` | Dashboard now refreshes on ALL lead changes (added bumpDashboard to touchpoint/response/update handlers) |
| `d6b2528` | Global search bar added above pipeline (debounced, 7 fields, result count) |
| `ac65f94` | Custom editable dashboard metric cards with formula builder (DB-stored, computed client-side) |
| `3d8ed8f` | Dashboard metrics fixed: accurate current-status-based metrics, date filter fixed (date_from/date_to) |
| `a0df01f` | Server-side JWT enforcement: non-admins only see their own leads |

---

## 11. Design System

Every page uses **Notion's dark palette**: page `#191919`, cards `#202020`, popovers / raised fills `#252525`,
text `#e3e2e0`, muted `#a6a5a1`, faint `#8b8a86`, hairlines `rgba(255,255,255,0.094)` / `0.16`, hover `rgba(255,255,255,0.055)`.
No glows, gradients or lift-on-hover (`.pm-ambient` is hidden, `.pm-lift` only changes border/background).

**Meta (`/facebook`), Google (`/google`, `/checklist`, `/complete`) and Tracking (`/tracking`)** also get `body.theme-notion`
(`isNotionPath` in `client/src/utils/theme.js`; App.jsx toggles it): serif page titles, blue focus rings, larger small text.
- Tokens live in `pages/facebook/shared/fbUi.js` (`C`, `btn`, `inputStyle`, `selectStyles`, `TAGS` / `tagStyle(color)`);
  `gUi.js` and `trkUi.js` re-export / extend them. Never hardcode light colours in these modules.
- Accent `#2383e2`; status text green `#529e72`, red `#df5452`, yellow `#ca9849`, blue `#529cca`, purple `#9d68d3`, orange `#c77d48`, pink `#d15796`.
  Tags are Notion dark select colours (`TAGS`: light text on `#373737`, `#2b593f`, `#6e3630`, …); `tagName` also maps older stored hexes.
  Inputs are translucent (`rgba(255,255,255,0.055)`), popovers use `C.shadowLg` (a white hairline ring + dark shadow).
- Shared chrome: `components/ModuleChrome.jsx` (flat tab bar, `PageHeader`, `HubHero`, `HubCard`). `Navbar`, `DateInput` and the toasts are shared by every module.

**Home, Outreach, LinkedIn, Admin, Profile** keep their own components and the indigo accent `#575ECF`, on the same Notion dark greys
(`#191919` page, `#202020` cards, `#252525` inputs, text `#e3e2e0`, muted `#a6a5a1`). Status colours: success `#22c55e`, warning `#f59e0b`, error `#ef4444`.

All inline styles (no Tailwind for most components built after the initial scaffold). Use the colour values above to stay consistent.

---

## 12. How to Make Changes Safely

1. **Read the relevant file(s) first** before editing
2. **Make targeted edits** using the Edit tool — never rewrite a whole file unless truly necessary
3. **Check for `bumpDashboard()` calls** when touching lead save/update/delete flows
4. **Test the logic** by tracing through the code mentally before committing
5. **Commit with a clear message** and `git push` — Render deploys automatically
6. **New DB columns**: always use `ALTER TABLE ADD COLUMN` wrapped in try/catch inside `database.js`
7. **New API routes**: add to `server/routes/outreach.js` (or relevant route file) AND add API helper function to `client/src/utils/outreachApi.js`
