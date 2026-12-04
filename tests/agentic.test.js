import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { handleAgentic, alertText } from "../api/_agentic_core.js";

// Agentic AI masterclass registrations (agentic.genomachub.com -> api/agentic.js). Saves go to a real
// in-memory Postgres with the same enquiries columns as api/_lib.js.
const db = new PGlite();
await db.query(`CREATE TABLE enquiries (id BIGSERIAL PRIMARY KEY, source TEXT NOT NULL, enquiry_type TEXT, name TEXT,
  organization TEXT, email TEXT, country TEXT, title TEXT, service TEXT, data JSONB NOT NULL)`);
const save = async (f, source) =>
  db.query(
    `INSERT INTO enquiries (source, enquiry_type, name, organization, email, country, title, service, data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
    [source, f.enquiryType, f.name, f.organization, f.email, f.country, f.title, f.service, JSON.stringify(f)],
  );

const ORIGIN = "https://agentic.genomachub.com";
const good = {
  name: "Ada Obi",
  email: "ada@example.org",
  phone: "+234 800 000 0000",
  country: "Nigeria",
  role: "Researcher",
  institution: "University of Lagos",
  track: "Live cohort + self-paced",
  automate: "RNA-seq differential expression",
  heardFrom: "LinkedIn",
  consent: true,
};

const run = async (req, over = {}) => {
  const res = { code: 0, headers: {}, body: null };
  res.setHeader = (k, v) => (res.headers[k] = v);
  res.status = (c) => ((res.code = c), res);
  res.json = (b) => ((res.body = b), res);
  res.end = () => res;
  const alerts = [];
  const deps = {
    dbConfigured: () => true,
    save,
    alert: async (f) => (alerts.push(f), true),
    hits: new Map(),
    now: () => 1_800_000_000_000,
    ...over,
  };
  await handleAgentic({ method: "POST", headers: { origin: ORIGIN, "x-forwarded-for": "9.9.9.9" }, ...req }, res, deps);
  return { res, alerts };
};
const count = async () => (await db.query(`SELECT count(*)::int AS n FROM enquiries`)).rows[0].n;

test("a good registration is saved under agentic-ai and alerts the team", async () => {
  const { res, alerts } = await run({ body: good });
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { ok: true, emailed: true });
  assert.equal(res.headers["Access-Control-Allow-Origin"], ORIGIN);
  const row = (await db.query(`SELECT * FROM enquiries ORDER BY id DESC LIMIT 1`)).rows[0];
  assert.equal(row.source, "agentic-ai");
  assert.equal(row.email, "ada@example.org");
  assert.equal(row.organization, "University of Lagos");
  assert.equal(row.data.phone, "+234 800 000 0000");
  assert.equal(row.data.track, "Live cohort + self-paced");
  assert.match(row.data.consent, /WhatsApp group/);
  assert.equal(alerts.length, 1);
  assert.match(alertText(alerts[0]), /Phone \/ WhatsApp: \+234/);
});

test("a JSON string body works too", async () => {
  const { res } = await run({ body: JSON.stringify(good) });
  assert.equal(res.code, 200);
});

test("other sites are refused and nothing is saved", async () => {
  const before = await count();
  const { res } = await run({ body: good, headers: { origin: "https://evil.example" } });
  assert.equal(res.code, 403);
  assert.equal(res.headers["Access-Control-Allow-Origin"], undefined);
  assert.equal(await count(), before);
});

test("preflight answers 204 for the allowed origin", async () => {
  const { res } = await run({ method: "OPTIONS" });
  assert.equal(res.code, 204);
  assert.equal(res.headers["Access-Control-Allow-Methods"], "POST, OPTIONS");
});

test("missing phone, bad email, unknown track or no consent are refused", async () => {
  const before = await count();
  for (const bad of [{ phone: "" }, { email: "nope" }, { track: "VIP" }, { role: "Wizard" }, { consent: false }, { consent: "true" }]) {
    const { res } = await run({ body: { ...good, ...bad } });
    assert.equal(res.code, 400, JSON.stringify(bad));
  }
  assert.equal(await count(), before);
});

test("the bot trap pretends success but saves nothing", async () => {
  const before = await count();
  const { res } = await run({ body: { ...good, botcheck: "x" } });
  assert.equal(res.code, 200);
  assert.equal(await count(), before);
});

test("a sixth registration from one address within 10 minutes is slowed down", async () => {
  const hits = new Map();
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await run({ body: good }, { hits })).res.code);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);
});

test("a failed save is reported (so the page does not send them to WhatsApp)", async () => {
  const { res } = await run({ body: good }, { save: async () => { throw new Error("db down"); } });
  assert.equal(res.code, 502);
});

test("a failed alert still counts as registered", async () => {
  const { res } = await run({ body: good }, { alert: async () => { throw new Error("mail down"); } });
  assert.equal(res.code, 200);
  assert.equal(res.body.emailed, false);
});

test("no database configured answers 503", async () => {
  const { res } = await run({ body: good }, { dbConfigured: () => false });
  assert.equal(res.code, 503);
});
