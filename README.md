# DAKboard Sacristy Display  
**Ministry Scheduler Pro → DAKboard via Cloudflare Workers**

This project provides a secure, read-only **sacristy display** for parish ministry assignments by retrieving data from **Ministry Scheduler Pro (MSP API v2)** and rendering it for display in **DAKboard**.

This repository represents the **Golden Master – Homilist + Driver Enabled** baseline and is treated as the authoritative source for all deployed versions.

---

## Features

- Pulls upcoming Masses from Ministry Scheduler Pro (API v2)
- Displays assignments by role:
  - Celebrant  
  - **Driver (under Celebrant)**  
  - Deacon  
  - **Homilist (highlighted)**  
  - Confessor  
  - Lector  
  - EMHC  
  - Server(s)  
  - Sacristan  
  - Open / Close
- **Driver phone number support** (via MSP custom field named `Contact Number`)
- Output mode:
  - **Website Block (HTML)** for DAKboard (only)
- Roles with no assignments are automatically suppressed
- Names are normalized, deduplicated, and sorted
- Multiple ministers for the same role are stacked vertically
- Homilist row is visually highlighted and left-justified
- No timezone math (uses MSP-provided date/time strings exactly)
- Token-protected, read-only access
- Designed for wall-mounted and tablet displays

---

## Architecture

This project intentionally uses a **simple, transparent architecture**:

- **Source of Truth:** GitHub repository  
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
  `?token=sacristy-display-2025`
- Requests without a valid token return **401 Unauthorized**.

### Custom Fields

To display the Driver's phone number:

- In MSP, add a **Custom Field** called `Contact Number`
- Make sure it's populated per volunteer
- The Worker code looks for this exact field name
- If present, Driver names will show:  
  `Jane Doe (123-456-7890)`  
  If absent, it just shows the name

---

## DAKboard Usage

### Website Block (Only Mode)

Renders styled HTML optimized for wall-mounted and tablet displays.

This is the single supported display mode.

---

## Versioning and Baselines

This repository maintains named, working baselines.  
The current authoritative version is:

**Golden Master – Homilist + Driver Enabled**

Changes are made deliberately and only after confirming display correctness in DAKboard.

---

## Guiding Principle

This project favors **reliability over cleverness** and **clarity over automation**.

It exists to serve parish ministry quietly, accurately, and without surprise.