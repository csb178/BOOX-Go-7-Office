# DAKboard Sacristy Display  
**Ministry Scheduler Pro → DAKboard via Cloudflare Workers**

This project provides a secure, read-only **sacristy display** for parish ministry assignments by retrieving data from **Ministry Scheduler Pro (MSP API v2)** and rendering it for display in **DAKboard**.

This repository represents the **Golden Master** baseline and is treated as the authoritative source for all deployed versions.

---

## Features

- Pulls upcoming Masses from Ministry Scheduler Pro (API v2)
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
- Dynamic role support for additional MSP ministries (auto-appended)
- Output mode:
  - **Website Block (HTML)** for DAKboard (only)
- Roles with no assignments are automatically suppressed
- Names are normalized, deduplicated, and sorted
- Multiple ministers for the same role are stacked vertically
- Homilist row is visually highlighted and left-justified
- Service labels use name + description when available, with safe fallbacks
- No timezone math (uses MSP-provided date/time strings exactly)
- Token-protected, read-only access
- Designed for wall-mounted and tablet displays

---

## Architecture

This project intentionally uses a **simple, transparent architecture**:

- **Source of Truth:** GitHub repository [`csb178/sacristy-dakboard`](https://github.com/csb178/sacristy-dakboard)  
- **Runtime Environment:** Cloudflare Workers  
- **Display Layer:** DAKboard Website Block  

There is **no database**, **no state**, and **no write access** of any kind.  
All data is retrieved live from MSP and rendered for display only.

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

1. Edit `sacristy-dakboard.js` locally (Cursor / VS Code)
2. Commit and push changes to GitHub (version control and history)
3. Copy the **entire contents** of `sacristy-dakboard.js`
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

### Access Token

Access to the Worker is protected by a shared token.

- Define in Cloudflare:
  - `ACCESS_TOKEN` = shared secret token
- Requests must include the token as a query parameter:  
  `?token=your-shared-secret`
- Requests without a valid token return **401 Unauthorized**.

## DAKboard Usage

### Website Block (Only Mode)

Renders styled HTML optimized for wall-mounted and tablet displays.

This is the single supported display mode.

---

## Versioning and Baselines

This repository maintains named, working baselines.  
The current authoritative version is:

**Golden Master – Sacristy roles including Expose / Repose**

Changes are made deliberately and only after confirming display correctness in DAKboard.

---

## Guiding Principle

This project favors **reliability over cleverness** and **clarity over automation**.

It exists to serve parish ministry quietly, accurately, and without surprise.