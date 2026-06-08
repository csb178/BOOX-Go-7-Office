# Parish Schedule Display
**Ministry Scheduler Pro → Cloudflare Worker → DAKboard / BOOX e-ink**

This project provides a secure, read-only **parish ministry schedule display** by retrieving data from **Ministry Scheduler Pro (MSP API v2)** and rendering it for display on **DAKboard** and on **BOOX e-ink tablets** (e.g. BOOX Go 7).

This repository represents the **Golden Master** baseline and is treated as the authoritative source for all deployed versions.

---

## Features

- Pulls upcoming Masses from Ministry Scheduler Pro (API v2)
- Configurable lookahead window via `days` query parameter (default **14**, clamped between **1** and **60**)
- Displays assignments by role (fixed order when present):
  - Celebrant
  - Driver (optional contact field appended when configured)
  - Deacon
  - **Homilist (highlighted)**
  - Confessor
  - Lector
  - Lector Weekday (shown on the board as **Lector**)
  - EMHC
  - Server(s)
  - Sacristan
  - Funeral Home
  - Open/Close (combined ministry name)
  - Open
  - Expose
  - Repose (always listed before Close when both appear)
  - Close
- Dynamic role support for additional MSP ministries (auto-appended, alphabetized)
- Three output modes (selected by query parameter):
  - **JSON** (default) — lightweight payload used for live in-page refresh
  - **Website Block (HTML)** for DAKboard — `?view=1`
  - **BOOX e-ink (HTML)** for wall-mounted / tablet displays — `?boox=1`
- Roles with no assignments are automatically suppressed
- Names are normalized, deduplicated, and sorted
- Multiple ministers for the same role are stacked vertically
- Homilist row is visually highlighted
- Service labels use name + description when available, with safe fallbacks
- No timezone math for service times (uses MSP-provided date/time strings exactly)
- "Updated" timestamp rendered in **America/New_York**
- Token-protected, read-only access
- Designed for wall-mounted and tablet displays

---

## Output Modes

The Worker selects its response based on query parameters:

| Mode | Query | Content-Type | Purpose |
|------|-------|--------------|---------|
| JSON (default) | _none_ | `application/json` | Machine-readable payload. Returns `updated`, `updatedText`, `days`, and `scheduleHtml`. |
| Website Block | `?view=1` | `text/html` | Transparent-background styled HTML for the DAKboard Website Block. |
| BOOX e-ink | `?boox=1` | `text/html` | White-background, high-contrast HTML tuned for e-ink. |

All responses are sent with aggressive no-cache headers (`no-store`, `no-cache`, `must-revalidate`, etc.).

### BOOX e-ink behavior

The BOOX page is rendered fresh from MSP on each request and is tuned for e-ink panels:

- Auto-reloads the full page every **2 minutes** via a `<meta http-equiv="refresh" content="120">` tag, so the schedule and "Updated" time stay current
- Performs a forced e-ink "repaint" (opacity nudge + 1px scroll) to clear ghosting
- Repaints on page load, on window focus, and when the tab becomes visible again
- The default JSON response (`scheduleHtml`) mirrors the BOOX inner markup and is available for any external consumer that wants the schedule programmatically

---

## Architecture

This project intentionally uses a **simple, transparent architecture**:

- **Source of Truth:** GitHub repository (this repo)
- **Runtime Environment:** Cloudflare Workers
- **Display Layer:** DAKboard Website Block and/or BOOX e-ink browser

There is **no database**, **no state**, and **no write access** of any kind.
All data is retrieved live from MSP and rendered for display only.

### Data flow

1. Validate `ACCESS_TOKEN` and `MSP_API_KEY` are configured
2. Verify the request `token` against `ACCESS_TOKEN` (timing-safe comparison)
3. Fetch from MSP API v2:
   - `masses` — within the requested date window
   - `ministries` — id → name lookup (best-effort)
   - `volunteers` — id → person/group lookup (best-effort)
4. Build per-event role assignments, normalizing role labels and volunteer names
5. Render the requested output mode (JSON / Website / BOOX)

`ministries` and `volunteers` are fetched defensively; if either call fails, the Worker degrades gracefully rather than erroring out.

---

## Deployment Philosophy

This repository is designed around **clarity, stability, and intentional control**.

For that reason, this project **does not use Wrangler, CLI tooling, or automated deployment pipelines**. While powerful, those tools introduced unnecessary complexity for a single, mission-critical parish display.

Instead, this project favors a **manual, deliberate deployment process** that ensures every change is reviewed, understood, and intentional.

This approach prioritizes:
- Fewer moving parts
- Predictable behavior
- Clear accountability
- Long-term maintainability

---

## Deployment

### Cloudflare Worker (Manual)

Deployment is performed **manually via the Cloudflare Dashboard**.

**Workflow:**

1. Edit `worker.js` locally (Cursor / VS Code)
2. Commit and push changes to GitHub (version control and history)
3. Copy the **entire contents** of `worker.js`
4. Paste the code into the Cloudflare Workers web editor
5. Deploy from the dashboard

GitHub is treated as the **authoritative source (“Golden Master”)**.
Cloudflare is treated strictly as the **runtime environment**.

---

## Configuration

### MSP API Key

The Worker requires an MSP API v2 key configured in Cloudflare:

- Cloudflare → Worker → Settings → Variables and Secrets
- Set:
  - `MSP_API_KEY` = your Ministry Scheduler Pro API v2 key

If `MSP_API_KEY` is not set, the Worker returns **500**.

### Access Token

Access to the Worker is protected by a shared token.

- Define in Cloudflare:
  - `ACCESS_TOKEN` = shared secret token
- Requests must include the token as a query parameter:
  `?token=your-shared-secret`
- Requests without a valid token return **401 Unauthorized**.
- If `ACCESS_TOKEN` is not set, the Worker returns **500**.

### Driver Contact Field (optional)

The constant `CONTACT_FIELD_ID` in `worker.js` maps to an MSP custom field. When a volunteer in the **Driver** role has a value in that field, it is appended to their name as `Name (contact)`.

---

## Query Parameters

| Parameter | Values | Default | Description |
|-----------|--------|---------|-------------|
| `token` | string | _(required)_ | Shared access token; must match `ACCESS_TOKEN`. |
| `view` | `1` | off | Render the DAKboard Website Block HTML. |
| `boox` | `1` | off | Render the BOOX e-ink HTML page. |
| `days` | `1`–`60` | `14` | Number of days of upcoming Masses to include. |

Example URLs:

- DAKboard Website Block: `https://your-worker.example.workers.dev/?token=SECRET&view=1`
- BOOX e-ink display: `https://your-worker.example.workers.dev/?token=SECRET&boox=1&days=21`
- JSON payload: `https://your-worker.example.workers.dev/?token=SECRET`

---

## Versioning and Baselines

This repository maintains named, working baselines.
The current authoritative version is:

**Golden Master – BOOX e-ink + DAKboard, sacristy roles including Expose / Repose**

Changes are made deliberately and only after confirming display correctness on DAKboard and the BOOX display.

---

## Guiding Principle

This project favors **reliability over cleverness** and **clarity over automation**.

It exists to serve parish ministry quietly, accurately, and without surprise.
