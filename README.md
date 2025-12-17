# DAKboard Sacristy Display  
**Ministry Scheduler Pro → DAKboard via Cloudflare Workers**

This project provides a secure, read-only **sacristy display** for parish ministry assignments by retrieving data from **Ministry Scheduler Pro (MSP API v2)** and rendering it for display in **DAKboard**.

This repository represents the **Golden Master – Homilist Enabled** baseline.

---

## Features

- Pulls upcoming Masses from Ministry Scheduler Pro
- Displays assignments by role:
  - Celebrant  
  - Deacon  
  - Homilist (highlighted)  
  - Lector  
  - EMHC  
  - Server  
  - Sacristan  
  - Open / Close
- Two output modes:
  - Website Block (HTML) for DAKboard
  - Text & Fetch (JSON)
- Roles with no assignments are automatically suppressed
- Names are normalized, deduplicated, and sorted
- Homilist row is visually highlighted and left-justified
- No timezone math (uses MSP-provided date/time strings exactly)
- Token-protected access

---

## Architecture

---

## Deployment

### Cloudflare Worker
Create a Cloudflare Worker and paste the Worker code from this repository.

### Required Secrets
In **Settings → Variables and Secrets**, define:

| Variable | Description |
|---------|-------------|
| MSP_API_KEY | Ministry Scheduler Pro API v2 key |
| ACCESS_TOKEN | Shared access token used by DAKboard |

---

## Access Control

All requests must include the access token: sacristy-display-2025

Requests without a valid token return **401 Unauthorized**.

---

## DAKboard Usage

### Website Block (recommended)

Renders styled HTML optimized for wall and tablet displays.

### Text & Fetch Block

Example response:
```json
{
  "updated": "2025-01-01T12:00:00.000Z",
  "days": 14,
  "scheduleHtml": "<div>...</div>"
}
