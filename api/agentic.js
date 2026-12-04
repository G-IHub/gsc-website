import nodemailer from "nodemailer";
import { dbConfigured, saveEnquiry } from "./_lib.js";
import { handleAgentic, alertText } from "./_agentic_core.js";

// Receives registrations from the Agentic AI masterclass page (agentic.genomachub.com); see api/_agentic_core.js.
// Needs DATABASE_URL (see api/_lib.js). Email alerts use the same settings as api/apply.js; they go to
// AGENTIC_TO if set, else APPLY_TO, else ENQUIRY_TO, else info@genomacsc.com (Resend) / SMTP_USER.
// A failed alert never fails the registration: it is already saved.

const hits = new Map(); // per server instance only, so this is a basic brake rather than a guarantee

export default function handler(req, res) {
  return handleAgentic(req, res, { dbConfigured, save: saveEnquiry, alert: sendAlert, hits, now: () => Date.now() });
}

async function sendAlert(f) {
  const { RESEND_API_KEY, ALERT_FROM, SMTP_USER, SMTP_PASS, SMTP_HOST = "smtp.zoho.com", AGENTIC_TO, APPLY_TO, ENQUIRY_TO } = process.env;
  if (!RESEND_API_KEY && !(SMTP_USER && SMTP_PASS)) return false;

  const subject = `New Agentic AI masterclass registration: ${f.name} (${f.track})`.slice(0, 200);
  const replyTo = `"${f.name.replace(/"/g, "")}" <${f.email}>`;
  const text = alertText(f);

  if (RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: ALERT_FROM || "GSC Website <notifications@genomacsc.com>",
        to: [AGENTIC_TO || APPLY_TO || ENQUIRY_TO || "info@genomacsc.com"],
        reply_to: replyTo,
        subject,
        text,
      }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return true;
  }

  const transport = nodemailer.createTransport({ host: SMTP_HOST, port: 465, secure: true, auth: { user: SMTP_USER, pass: SMTP_PASS } });
  await transport.sendMail({ from: `"GSC Website" <${SMTP_USER}>`, to: AGENTIC_TO || APPLY_TO || ENQUIRY_TO || SMTP_USER, replyTo, subject, text });
  return true;
}
