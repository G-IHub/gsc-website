// Registrations for the "Agentic AI for Genomics and Bioinformatics" masterclass (agentic.genomachub.com).
// The page lives on another site, so only the origins below may post. Registrations are saved to the
// enquiries table with source "agentic-ai" and appear in the admin page under their own filter.
// The leading underscore keeps Vercel from publishing this file as its own endpoint; api/agentic.js wires it up.

export const ALLOWED_ORIGINS = [
  "https://agentic.genomachub.com",
  "https://genomac-agentic.vercel.app",
];

export const ROLES = ["Student", "Researcher", "Clinician", "Industry professional", "Lecturer or educator", "Other"];
// "Live cohort" is the earlier name of "Live cohort + self-paced", kept so an old open page still works
export const TRACKS = ["Live cohort + self-paced", "Self-paced", "Not sure yet", "Live cohort"];
const MAX = { short: 200, long: 2000 };
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 5;

const clean = (v, max) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const oneLine = (v, max) => clean(v, max).replace(/\s+/g, " ");

const safeParse = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
};

// deps: { dbConfigured(), save(record, source), alert(fields) -> bool, hits: Map, now() }
export async function handleAgentic(req, res, deps) {
  const origin = String(req.headers.origin ?? "");
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ error: "Not allowed" });
  if (!deps.dbConfigured()) return res.status(503).json({ error: "Registrations are not connected yet" });

  const body = typeof req.body === "string" ? safeParse(req.body) : req.body ?? {};

  // Hidden field people never see; bots fill it in. Pretend success so they move on.
  if (clean(body.botcheck, 50)) return res.status(200).json({ ok: true });

  const ip = String(req.headers["x-forwarded-for"] ?? "unknown").split(",")[0].trim();
  const now = deps.now();
  const recent = (deps.hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  deps.hits.set(ip, recent);
  if (recent.length > LIMIT) return res.status(429).json({ error: "Too many registrations. Please try again later." });

  const f = {
    name: oneLine(body.name, MAX.short),
    email: oneLine(body.email, MAX.short),
    phone: oneLine(body.phone, MAX.short),
    country: oneLine(body.country, MAX.short),
    role: oneLine(body.role, MAX.short),
    institution: oneLine(body.institution, MAX.short),
    track: oneLine(body.track, MAX.short),
    automate: clean(body.automate, MAX.long),
    heardFrom: oneLine(body.heardFrom, MAX.short),
  };

  const missing = ["name", "email", "phone", "country", "role", "track"].filter((k) => !f[k]);
  if (
    missing.length ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) ||
    !ROLES.includes(f.role) ||
    !TRACKS.includes(f.track) ||
    body.consent !== true
  ) {
    return res.status(400).json({ error: "Please complete the required fields with a valid email." });
  }

  // Fill the shared columns the admin list shows (organization, title, service)
  const record = {
    ...f,
    enquiryType: "Agentic AI masterclass registration",
    organization: f.institution || f.role,
    title: `Agentic AI masterclass: ${f.name} (${f.track})`,
    service: "Agentic AI for Genomics and Bioinformatics",
    consent: `Agreed to be contacted and added to the WhatsApp group (${new Date(now).toISOString()})`,
  };

  try {
    await deps.save(record, "agentic-ai");
  } catch (err) {
    console.error("Agentic registration save failed:", err?.message);
    return res.status(502).json({ error: "Your registration could not be sent." });
  }

  let emailed = false;
  try {
    emailed = await deps.alert(f);
  } catch (err) {
    console.error("Agentic registration alert failed:", err?.message);
  }
  return res.status(200).json({ ok: true, emailed });
}

export const alertText = (f) =>
  [
    "Someone registered for the Agentic AI for Genomics and Bioinformatics masterclass.",
    "",
    `Name: ${f.name}`,
    `Email: ${f.email}`,
    `Phone / WhatsApp: ${f.phone}`,
    `Country: ${f.country}`,
    `Role: ${f.role}`,
    `Institution: ${f.institution || "—"}`,
    `Track: ${f.track}`,
    `How they heard about us: ${f.heardFrom || "—"}`,
    "",
    "What they want to automate:",
    f.automate || "—",
    "",
    "Reply to this email to answer them directly.",
    "Manage registrations: https://www.genomacsc.com/admin (filter: Agentic AI masterclass)",
  ].join("\n");
