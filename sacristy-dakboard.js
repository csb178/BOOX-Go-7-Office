/**
 * Cloudflare Worker: MSP → DAKboard
 * Baseline: Golden Master – Homilist Enabled (Final) + Confessor + Dynamic Roles
 *
 * Service label after the em dash:
 *   - If service name exists:
 *       Service Name (Description/Location)   // only if description non-empty
 *   - If service name is empty:
 *       fall back to Description/Location     // restores prior behavior for Daily Mass, etc.
 *   - If both empty:
 *       nothing after the em dash (and omit the em dash)
 */

const MSP_BASE = "https://api.ministryschedulerpro.com/2";

const BASE_ROLE_ORDER = [
  "Celebrant",
  "Deacon",
  "Homilist",
  "Confessor",
  "Lector",
  "EMHC",
  "Server(s)",
  "Sacristan",
  "Open/Close",
];

export default {
  async fetch(request, env) {
    try {
      if (!env.ACCESS_TOKEN) return textErr(500, "ACCESS_TOKEN not set");
      if (!env.MSP_API_KEY) return textErr(500, "MSP_API_KEY not set");

      const url = new URL(request.url);
      const token = url.searchParams.get("token") || "";
      const view = url.searchParams.get("view") === "1";
      const days = clampInt(url.searchParams.get("days"), 14, 1, 60);

      if (!timingSafeEqual(token, env.ACCESS_TOKEN)) {
        return textErr(401, "Unauthorized");
      }

      const masses = await mspList(
        env.MSP_API_KEY,
        "masses",
        buildMassesWhere(days),
        ["id","dateTime","dateTimeSeconds","name","description","positions"],
        500
      );

      const ministries = await safeMspList(
        env.MSP_API_KEY,
        "ministries",
        null,
        ["id","name"],
        2000
      );

      const volunteers = await safeMspList(
        env.MSP_API_KEY,
        "volunteers",
        null,
        ["id","firstName","lastName","title","isGroup","contactName"],
        5000
      );

      const ministryNameById = new Map(
        ministries.map(m => [String(m.id), String(m.name || "").trim()])
      );

      const volunteerNameById = new Map(
        volunteers.map(v => [String(v.id), formatVolunteerName(v)])
      );

      const baseRoles = BASE_ROLE_ORDER.map(label => ({ label }));
      const events = buildEvents(masses, ministryNameById, volunteerNameById);

      const allRoleLabels = collectAllRoleLabels(events);
      const roleList = buildRoleList(baseRoles, allRoleLabels);

      if (view) {
        return new Response(renderWebsiteHtml(events, roleList), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store"
          }
        });
      }

      return new Response(
        JSON.stringify({
          updated: new Date().toISOString(),
          days,
          scheduleHtml: renderInnerHtml(events, roleList),
        }),
        {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store"
          }
        }
      );
    } catch (err) {
      return textErr(500, err?.message || String(err));
    }
  }
};

// -------------------------
// Build events
// -------------------------
function buildEvents(masses, ministryNameById, volunteerNameById) {
  const sorted = [...masses].sort((a,b) => a.dateTimeSeconds - b.dateTimeSeconds);
  const events = [];

  for (const m of sorted) {
    // Pull “service name” + “description/location” from multiple possible fields
    const serviceName =
      cleanText(m?.name) ||
      cleanText(m?.serviceName) ||
      cleanText(m?.service?.name);

    const serviceDesc =
      cleanText(m?.description) ||
      cleanText(m?.serviceDescription) ||
      cleanText(m?.service?.description);

    // ✅ Restored fallback behavior when service name is empty
    const serviceLabel = formatServiceLabel(serviceName, serviceDesc);

    const titleLine = formatTitleLine(m.dateTime, serviceLabel);

    const assignedByBaseRole = new Map();

    for (const [ministryId, slots] of Object.entries(m.positions || {})) {
      const rawRole = ministryNameById.get(String(ministryId));
      const baseLabel = normalizeRoleLabel(rawRole);
      if (!baseLabel || !Array.isArray(slots)) continue;

      for (const s of slots) {
        const name = volunteerNameById.get(String(s.volunteerId || ""));
        if (!name) continue;

        if (!assignedByBaseRole.has(baseLabel)) assignedByBaseRole.set(baseLabel, []);
        assignedByBaseRole.get(baseLabel).push(name);
      }
    }

    for (const [k, arr] of assignedByBaseRole.entries()) {
      assignedByBaseRole.set(k, [...new Set(arr)].sort());
    }

    events.push({ titleLine, assignedByBaseRole });
  }

  return events;
}

// -------------------------
// Dynamic role list building
// -------------------------
function collectAllRoleLabels(events) {
  const set = new Set();
  for (const ev of events) {
    for (const k of ev.assignedByBaseRole.keys()) set.add(k);
  }
  return set;
}

function buildRoleList(baseRoles, allRoleLabels) {
  const baseSet = new Set(baseRoles.map(r => r.label));

  const extras = [...allRoleLabels]
    .filter(lbl => !baseSet.has(lbl))
    .sort((a,b) => a.localeCompare(b))
    .map(label => ({ label }));

  return [...baseRoles, ...extras];
}

// -------------------------
// Rendering
// -------------------------
function renderWebsiteHtml(events, baseRoles) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
html, body { margin: 0; padding: 0; background: transparent; }
.wrap { font-family: Arial, Helvetica, sans-serif; color: #fff; padding: 18px 22px; }

.event { margin-bottom: 44px; }

.title {
  display: inline-block;
  font-size: 32px;
  font-weight: 700;
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 2px solid rgba(255,255,255,0.35);
}

.line {
  display: grid;
  grid-template-columns: max-content 1fr;
  column-gap: 12px;
  font-size: 26px;
  line-height: 1.35;
  margin: 4px 0;
}

.role {
  font-weight: 700;
  white-space: nowrap;
}

.names {
  min-width: 0;
  white-space: pre-line;
}

.hlwrap {
  grid-column: 1 / -1;
  justify-self: start;
  align-self: start;

  display: inline-grid;
  grid-template-columns: max-content 1fr;
  column-gap: 12px;

  background: #fff3b0;
  color: #000;
  border-radius: 8px;

  padding: 2px 10px;
  margin-left: -10px;
}
</style>
</head>
<body>
<div class="wrap">
${renderInnerHtml(events, baseRoles)}
</div>
</body>
</html>`;
}

function renderNamesStacked(names) {
  return names.map(n => escapeHtml(n)).join("<br>");
}

function renderInnerHtml(events, baseRoles) {
  let out = "";

  for (const ev of events) {
    out += `<div class="event">`;
    out += `<div class="title">${escapeHtml(ev.titleLine)}</div>`;

    for (const r of baseRoles) {
      const names = ev.assignedByBaseRole.get(r.label);
      if (!names || !names.length) continue;

      const isHomilist = r.label === "Homilist";
      const namesHtml = renderNamesStacked(names);

      if (isHomilist) {
        out += `
          <div class="line">
            <span class="hlwrap">
              <span class="role">${escapeHtml(r.label)}:</span>
              <span class="names">${namesHtml}</span>
            </span>
          </div>`;
      } else {
        out += `
          <div class="line">
            <span class="role">${escapeHtml(r.label)}:</span>
            <span class="names">${namesHtml}</span>
          </div>`;
      }
    }

    out += `</div>`;
  }

  return out;
}

// -------------------------
// Helpers
// -------------------------
function cleanText(s) {
  return (s ?? "").toString().replace(/\s+/g, " ").trim();
}

// ✅ Updated per your request:
// - If name exists: "Name (Desc)" when desc exists, else "Name"
// - If name missing: fall back to "Desc" (restores old behavior)
// - If both missing: ""
function formatServiceLabel(serviceName, description) {
  const name = cleanText(serviceName);
  const desc = cleanText(description);

  if (name) return desc ? `${name} (${desc})` : name;
  if (desc) return desc;        // fallback restores labels for records with blank name
  return "";
}

function stripDaySuffix(label) {
  const s = String(label || "").trim();
  if (!s) return s;

  const m = s.match(/^(.*?)(?:\s*[-–]\s*)(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\s*$/i);
  return m ? m[1].trim() : s;
}

function normalizeRoleLabel(label) {
  if (!label) return null;

  const cleaned = stripDaySuffix(label);
  const l = cleaned.toLowerCase();

  // ✅ EMHC normalization (aggressive)
  if (
    l === "emhc" ||
    l.includes("extraordinary minister") ||
    l.includes("eucharistic minister") ||
    l.includes("holy communion")
  ) return "EMHC";

  // ✅ Server normalization (aggressive)
  if (
    l.includes("altar server") ||
    l.startsWith("server")
  ) return "Server(s)";

  if (l.startsWith("sacristan")) return "Sacristan";
  if (l.startsWith("confessor")) return "Confessor";
  if (l.startsWith("open/close") || l.startsWith("open / close") || l.startsWith("open and close"))
    return "Open/Close";

  return cleaned;
}

function formatVolunteerName(v) {
  if (v?.isGroup && v?.contactName) return v.contactName.trim();
  return [v?.title, v?.firstName, v?.lastName].filter(Boolean).join(" ").trim();
}

// If desc is empty, omit the em dash entirely.
function formatTitleLine(dt, desc) {
  const [ymd, hms] = dt.split(" ");
  const [Y,M,D] = ymd.split("-").map(Number);
  const [H,Min] = hms.split(":").map(Number);

  const weekdays = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  const wd = weekdays[new Date(Date.UTC(Y, M-1, D)).getUTCDay()];
  const ampm = H >= 12 ? "PM" : "AM";
  const h12 = H % 12 || 12;

  const left = `${wd}, ${D} ${months[M-1]}. ${h12}:${pad(Min)} ${ampm}`;
  const right = String(desc || "").trim();

  return right ? `${left} — ${right}` : left;
}

function pad(n) { return String(n).padStart(2,"0"); }

function escapeHtml(s) {
  return String(s)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#39;");
}

function buildMassesWhere(days) {
  const now = Math.floor(Date.now()/1000);
  return { dateTimeSeconds: { comparator: "isBetween", value: [now, now + days*86400] }};
}

async function mspList(apiKey, collection, whereObj, fieldsArr, limit) {
  const resp = await fetch(`${MSP_BASE}/${collection}/list`, {
    method: "POST",
    headers: {
      "Content-Type":"application/json",
      "Authorization":`Bearer ${apiKey}`
    },
    body: JSON.stringify({ limit, fields: fieldsArr, where: whereObj })
  });
  if (!resp.ok) throw new Error(await resp.text());
  return await resp.json();
}

async function safeMspList(...args) {
  try { return await mspList(...args); } catch { return []; }
}

function textErr(status, msg) {
  return new Response(msg, { status, headers: { "content-type":"text/plain" }});
}

function clampInt(v,f,min,max) {
  const n = parseInt(v,10);
  return Number.isFinite(n) ? Math.min(max,Math.max(min,n)) : f;
}

function timingSafeEqual(a,b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i=0;i<a.length;i++) r |= a.charCodeAt(i)^b.charCodeAt(i);
  return r === 0;
}