const MSP_BASE = "https://api.ministryschedulerpro.com/2";

const BASE_ROLE_ORDER = [
  "Celebrant",
  "Driver",
  "Deacon",
  "Homilist",
  "Confessor",
  "Lector",
  "Lector Weekday",
  "EMHC",
  "Server",
  "Sacristan",
  "Funeral Home",
  "Open/Close",
  "Open",
  "Expose",
  "Repose",
  "Close",
];

const CONTACT_FIELD_ID = "a019b80f129ce50000";

export default {
  async fetch(request, env) {
    try {
      if (!env.ACCESS_TOKEN) return textErr(500, "ACCESS_TOKEN not set");
      if (!env.MSP_API_KEY) return textErr(500, "MSP_API_KEY not set");

      const url = new URL(request.url);
      const token = url.searchParams.get("token") || "";
      const view = url.searchParams.get("view") === "1";
      const boox = url.searchParams.get("boox") === "1";
      const days = clampInt(url.searchParams.get("days"), 14, 1, 60);

      if (!timingSafeEqual(token, env.ACCESS_TOKEN)) {
        return textErr(401, "Unauthorized");
      }

      const masses = await mspList(
        env.MSP_API_KEY,
        "masses",
        buildMassesWhere(days),
        ["id", "dateTime", "dateTimeSeconds", "name", "description", "positions"],
        500
      );

      const ministries = await safeMspList(
        env.MSP_API_KEY,
        "ministries",
        null,
        ["id", "name"],
        2000
      );

      const volunteers = await safeMspList(
        env.MSP_API_KEY,
        "volunteers",
        null,
        ["id", "firstName", "lastName", "title", "isGroup", "contactName", "customFieldValues"],
        5000
      );

      const ministryNameById = new Map(
        ministries.map(m => [String(m.id), String(m.name || "").trim()])
      );

      const volunteerMap = new Map(
        volunteers.map(v => [String(v.id), v])
      );

      const baseRoles = BASE_ROLE_ORDER.map(label => ({ label }));
      const events = buildEvents(masses, ministryNameById, volunteerMap);
      const allRoleLabels = collectAllRoleLabels(events);
      const roleList = buildRoleList(baseRoles, allRoleLabels);

      if (boox) {
        return new Response(renderBooxHtml(events, roleList, days), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
            "pragma": "no-cache",
            "expires": "0"
          }
        });
      }

      if (view) {
        return new Response(renderWebsiteHtml(events, roleList), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
            "pragma": "no-cache",
            "expires": "0"
          }
        });
      }

      return new Response(
        JSON.stringify({
          updated: new Date().toISOString(),
          updatedText: formatUpdatedText(),
          days,
          scheduleHtml: renderBooxInnerHtml(events, roleList),
        }),
        {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
            "pragma": "no-cache",
            "expires": "0"
          }
        }
      );
    } catch (err) {
      return textErr(500, err?.message || String(err));
    }
  }
};

// -----------------------------------------------------------------------------
// Data Builders
// -----------------------------------------------------------------------------
function buildEvents(masses, ministryNameById, volunteerMap) {
  const sorted = [...masses].sort((a, b) => a.dateTimeSeconds - b.dateTimeSeconds);
  const events = [];

  for (const m of sorted) {
    const serviceName =
      cleanText(m?.name) ||
      cleanText(m?.serviceName) ||
      cleanText(m?.service?.name);

    const serviceDesc =
      cleanText(m?.description) ||
      cleanText(m?.serviceDescription) ||
      cleanText(m?.service?.description);

    const serviceLabel = formatServiceLabel(serviceName, serviceDesc);
    const titleLine = formatTitleLine(m.dateTime, serviceLabel);

    const assignedByBaseRole = new Map();

    for (const [ministryId, slots] of Object.entries(m.positions || {})) {
      const rawRole = ministryNameById.get(String(ministryId));
      const baseLabel = normalizeRoleLabel(rawRole);
      if (!baseLabel || !Array.isArray(slots)) continue;

      for (const s of slots) {
        const v = volunteerMap.get(String(s.volunteerId || ""));
        if (!v) continue;

        const name = formatVolunteerName(v, baseLabel);
        if (!name) continue;

        if (!assignedByBaseRole.has(baseLabel)) {
          assignedByBaseRole.set(baseLabel, []);
        }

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

// -----------------------------------------------------------------------------
// BOOX Rendering — e-ink white background
// -----------------------------------------------------------------------------
function renderBooxHtml(events, baseRoles, days) {
  const updatedText = formatUpdatedText();

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">

<!-- Webpage auto refresh every 2 minutes -->
<meta http-equiv="refresh" content="120">

<title>Parish Schedule</title>
<style>
html,
body {
  margin: 0;
  padding: 0;
  background: #ffffff;
  color: #000000;
  font-family: Arial, Helvetica, sans-serif;
  font-size: 18px;
  line-height: 1.28;
  min-height: 100%;
}

body {
  padding: 14px 16px;
  min-height: 100vh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.topline {
  color: #555555;
  font-size: 13px;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid #999999;
}

.event {
  margin-bottom: 34px;
  page-break-inside: avoid;
}

.title {
  display: inline-block;
  color: #000000;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.18;
  margin-bottom: 8px;
  padding-bottom: 4px;
  border-bottom: 2px solid #555555;
}

.line {
  display: grid;
  grid-template-columns: max-content 1fr;
  column-gap: 9px;
  font-size: 21px;
  line-height: 1.32;
  margin: 2px 0;
  align-items: baseline;
}

.role {
  font-weight: 700;
  white-space: nowrap;
  color: #000000;
}

.names {
  font-weight: 400;
  color: #000000;
  white-space: normal;
}

.names br {
  display: block;
  content: "";
  margin-bottom: 2px;
}

.hlwrap {
  background: #000000;
  color: #ffffff;
  padding: 0 6px 1px 6px;
  margin-left: -6px;
  display: inline-grid;
  grid-template-columns: max-content 1fr;
  column-gap: 9px;
  align-items: baseline;
}

.hlwrap .role,
.hlwrap .names {
  color: #ffffff;
}

.hlwrap .role {
  font-weight: 700;
}

.hlwrap .names {
  font-weight: 400;
}

.footer {
  color: #666666;
  font-size: 11px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid #999999;
}

#schedule {
  min-height: 90vh;
}

@media (max-width: 430px) {
  body {
    padding: 12px 14px;
    font-size: 17px;
  }

  .topline {
    font-size: 12px;
  }

  .event {
    margin-bottom: 30px;
  }

  .title {
    font-size: 22px;
  }

  .line {
    font-size: 19px;
    column-gap: 8px;
  }

  .hlwrap {
    column-gap: 8px;
    padding: 0 5px 1px 5px;
    margin-left: -5px;
  }
}
</style>
</head>
<body>
<div class="topline" id="topline">Parish Schedule • Updated: ${escapeHtml(updatedText)}</div>

<div id="schedule">
${events.length ? renderBooxInnerHtml(events, baseRoles) : `<p>No scheduled liturgies found.</p>`}
</div>

<div class="footer">Updated automatically from Ministry Scheduler Pro</div>

<script>
(function () {
  function forceBooxRepaint() {
    requestAnimationFrame(() => {
      document.body.style.opacity = "0.99";
      document.body.offsetHeight;
      document.body.style.opacity = "1";

      const y = window.scrollY || 0;
      window.scrollTo(0, y + 1);

      setTimeout(() => {
        window.scrollTo(0, y);
      }, 80);
    });
  }

  window.addEventListener("load", () => {
    setTimeout(forceBooxRepaint, 400);
  });

  window.addEventListener("focus", () => {
    setTimeout(forceBooxRepaint, 400);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      setTimeout(forceBooxRepaint, 400);
    }
  });
})();
</script>
</body>
</html>`;
}

function renderBooxInnerHtml(events, baseRoles) {
  let out = "";

  for (const ev of events) {
    out += `<div class="event">`;
    out += `<div class="title">${escapeHtml(ev.titleLine)}</div>`;

    for (const r of baseRoles) {
      const names = ev.assignedByBaseRole.get(r.label);
      if (!names || !names.length) continue;

      const namesHtml = names.map(n => escapeHtml(n)).join("<br>");
      const isHomilist = r.label === "Homilist";

      const displayRoleLabel =
        r.label === "Lector Weekday" ? "Lector" : r.label;

      if (isHomilist) {
        out += `<div class="line"><span class="hlwrap"><span class="role">${escapeHtml(displayRoleLabel)}:</span><span class="names">${namesHtml}</span></span></div>`;
      } else {
        out += `<div class="line"><span class="role">${escapeHtml(displayRoleLabel)}:</span><span class="names">${namesHtml}</span></div>`;
      }
    }

    out += `</div>`;
  }

  return out;
}

// -----------------------------------------------------------------------------
// Original DAKboard / Website Rendering
// -----------------------------------------------------------------------------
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
.role { font-weight: 700; white-space: nowrap; }
.names { white-space: pre-line; }

.hlwrap {
  background: #fff3b0;
  color: #000;
  border-radius: 8px;
  padding: 2px 10px;
  display: inline;
}
.hlgrid {
  grid-column: 1 / 3;
  justify-self: start;
  display: inline-flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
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

function renderInnerHtml(events, baseRoles) {
  let out = "";

  for (const ev of events) {
    out += `<div class="event">`;
    out += `<div class="title">${escapeHtml(ev.titleLine)}</div>`;

    for (const r of baseRoles) {
      const names = ev.assignedByBaseRole.get(r.label);
      if (!names || !names.length) continue;

      const namesHtml = names.map(n => escapeHtml(n)).join("<br>");
      const isHomilist = r.label === "Homilist";

      const displayRoleLabel =
        r.label === "Lector Weekday" ? "Lector" : r.label;

      out += `<div class="line">`;

      if (isHomilist) {
        out += `<span class="hlwrap hlgrid"><span class="role">${escapeHtml(displayRoleLabel)}:</span><span class="names">${namesHtml}</span></span>`;
      } else {
        out += `<span class="role">${escapeHtml(displayRoleLabel)}:</span><span class="names">${namesHtml}</span>`;
      }

      out += `</div>`;
    }

    out += `</div>`;
  }

  return out;
}

// -----------------------------------------------------------------------------
// Utilities
// -----------------------------------------------------------------------------
function cleanText(s) {
  return (s ?? "").toString().replace(/\s+/g, " ").trim();
}

function normalizeRoleLabel(label) {
  if (!label) return null;
  const l = label.toLowerCase();

  if (l === "emhc" || l.includes("extraordinary minister") || l.includes("eucharistic minister")) return "EMHC";
  if (l.includes("altar server") || l.startsWith("server")) return "Server";
  if (l.startsWith("sacristan")) return "Sacristan";
  if (l.startsWith("confessor")) return "Confessor";
  if (l.startsWith("open/close") || l.startsWith("open / close") || l.startsWith("open and close")) return "Open/Close";
  if (l === "open" || l.startsWith("open ")) return "Open";
  if (l === "expose" || l.startsWith("expose ")) return "Expose";
  if (l === "repose" || l.startsWith("repose ")) return "Repose";
  if (l === "close" || l.startsWith("close ")) return "Close";

  if (l === "lector weekday" || l.startsWith("lector weekday")) return "Lector Weekday";

  return label.trim();
}

function formatVolunteerName(v, roleLabel) {
  let name;

  if (v?.isGroup && v?.contactName) {
    name = v.contactName.trim();
  } else {
    name = [v?.title, v?.firstName, v?.lastName].filter(Boolean).join(" ").trim();
  }

  if (roleLabel === "Driver" && v?.customFieldValues?.[CONTACT_FIELD_ID]) {
    const raw = String(v.customFieldValues[CONTACT_FIELD_ID]).trim();
    if (raw) return `${name} (${raw})`;
  }

  return name;
}

function collectAllRoleLabels(events) {
  const set = new Set();

  for (const ev of events) {
    for (const k of ev.assignedByBaseRole.keys()) {
      set.add(k);
    }
  }

  return set;
}

function buildRoleList(baseRoles, allRoleLabels) {
  const baseSet = new Set(baseRoles.map(r => r.label));

  const extras = [...allRoleLabels]
    .filter(lbl => !baseSet.has(lbl))
    .sort()
    .map(label => ({ label }));

  return [...baseRoles, ...extras];
}

function formatServiceLabel(name, desc) {
  name = cleanText(name);
  desc = cleanText(desc);

  if (name) return desc ? `${name} (${desc})` : name;

  return desc || "";
}

function formatTitleLine(dt, desc) {
  const [ymd, hms] = dt.split(" ");
  const [Y, M, D] = ymd.split("-").map(Number);
  const [H, Min] = hms.split(":").map(Number);

  const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const wd = weekdays[new Date(Date.UTC(Y, M - 1, D)).getUTCDay()];
  const ampm = H >= 12 ? "PM" : "AM";
  const h12 = H % 12 || 12;

  const left = `${wd}, ${D} ${months[M - 1]}, ${h12}:${String(Min).padStart(2, "0")} ${ampm}`;

  return desc ? `${left} — ${desc}` : left;
}

function formatUpdatedText() {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).formatToParts(now);

  const get = type => parts.find(p => p.type === type)?.value || "";

  const month = get("month");
  const day = get("day");
  const hour = get("hour");
  const minute = get("minute");
  const dayPeriod = get("dayPeriod");

  return `${month} ${day}, ${hour}:${minute} ${dayPeriod}`;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildMassesWhere(days) {
  const now = Math.floor(Date.now() / 1000);

  return {
    dateTimeSeconds: {
      comparator: "isBetween",
      value: [now, now + days * 86400]
    }
  };
}

async function mspList(apiKey, collection, whereObj, fieldsArr, limit) {
  const resp = await fetch(`${MSP_BASE}/${collection}/list`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      limit,
      fields: fieldsArr,
      where: whereObj
    })
  });

  if (!resp.ok) {
    throw new Error(await resp.text());
  }

  return await resp.json();
}

async function safeMspList(...args) {
  try {
    return await mspList(...args);
  } catch {
    return [];
  }
}

function textErr(status, msg) {
  return new Response(msg, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8"
    }
  });
}

function clampInt(v, f, min, max) {
  const n = parseInt(v, 10);

  return Number.isFinite(n)
    ? Math.min(max, Math.max(min, n))
    : f;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;

  let r = 0;

  for (let i = 0; i < a.length; i++) {
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return r === 0;
}