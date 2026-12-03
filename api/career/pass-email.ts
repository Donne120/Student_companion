/**
 * POST /api/career/pass-email: the emails about a CV pass bought on the
 * career site (career.studentcompanionai.rw):
 *   - "received": straight after a student says they paid by MoMo
 *     ("we're checking your payment");
 *   - "approved": when the team approves it, with a button that opens the
 *     Resume Builder ready to download;
 *   - "rejected": when it couldn't be confirmed, with the team's reason.
 *
 * Called by Student Companion AI's backend (career_billing.py) right away,
 * and by its worker every 15 minutes for any that didn't go out. Works
 * like the reminder emails (api/reminders/send.ts): nothing in the request
 * is trusted. The state link must be on the backend's own address; it says
 * whether the email is still due and gives the content, with a check for
 * the address. The email is claimed before sending, so it goes out once.
 *
 * Env: RESEND_API_KEY and LEAD_FROM_EMAIL (shared); CAREER_FROM_EMAIL to
 * send from another address; CAREER_LINK_BASE (optional, defaults to the
 * backend's /api/career/billing/mail/).
 */

import { createHash } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { methodGuard, rateLimit } from "../_shared.js";
import { button, callout, detailCard, esc, layout, paragraph, textFooter } from "../_email.js";

const FROM = process.env.CAREER_FROM_EMAIL || process.env.LEAD_FROM_EMAIL || "Student Companion AI <onboarding@resend.dev>";
const LINK_BASE = (process.env.CAREER_LINK_BASE || "https://api.studentcompanionai.rw/api/career/billing/mail/").replace(/\/?$/, "/");
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CAREER = "https://career.studentcompanionai.rw";

export interface PassState {
  type?: string;
  event?: "received" | "approved" | "rejected";
  due: boolean;
  amount?: number;
  reference?: string;
  paid_until?: string | null;
  note?: string;
  days?: number;
  email_check?: string;
}

const linkOk = (v: unknown): v is string =>
  typeof v === "string" && v.length < 400 && v.startsWith(LINK_BASE) && /^[\w:/.\-=]+$/.test(v);

const rwf = (n: unknown) => `RWF ${Number(n || 0).toLocaleString("en-US")}`;
const day = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kigali" }) : "";
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, n);

export function passEmail(state: PassState) {
  const reference = clean(state.reference, 40);
  const amount = rwf(state.amount);
  const days = Number(state.days) || 30;
  const builder = `${CAREER}/resume.html`;
  const download = `${CAREER}/resume.html?download=1`;
  const foot = "You're getting this because you bought a CV pass on SCA Opportunities.";
  const help = paragraph(
    `Questions? Reply to this email or write to <a href="mailto:info@studentcompanionai.rw" style="color:#9A7B2C">info@studentcompanionai.rw</a>.`,
    "margin-top:18px;color:#6B6355;font-size:13px",
  );

  if (state.event === "received") {
    const subject = "We're checking your CV pass payment";
    const html = layout({
      preheader: `We received your ${amount} payment details. We'll switch on downloads as soon as it's confirmed.`,
      title: subject,
      body:
        paragraph("Thank you! We've received your Mobile Money payment details for a CV pass.") +
        detailCard([["Amount", amount], ["Transaction ID", reference], ["Pass", `${days} days of PDF and Word downloads`]]) +
        paragraph("We check payments by hand for now, usually within a few hours. We'll email you as soon as your downloads are switched on. Your CV stays saved in the Resume Builder meanwhile.", "margin-top:16px") +
        button(builder, "Open the Resume Builder") +
        help,
      footerNote: foot,
    });
    const text = [
      subject, "",
      "Thank you! We've received your Mobile Money payment details for a CV pass.",
      `Amount: ${amount}`, `Transaction ID: ${reference}`, `Pass: ${days} days of PDF and Word downloads`, "",
      "We check payments by hand for now, usually within a few hours. We'll email you as soon as your downloads are switched on.", "",
      `Resume Builder: ${builder}`, "", textFooter(foot),
    ].join("\n");
    return { subject, html, text };
  }

  if (state.event === "approved") {
    const until = day(state.paid_until);
    const subject = "Your CV pass is active: download your CV";
    const html = layout({
      preheader: `Payment confirmed. Download your CV as PDF or Word${until ? ` until ${until}` : ""}.`,
      title: "Your CV pass is active",
      body:
        paragraph(`Your payment is confirmed. You can now download your CV as <strong>PDF</strong> and <strong>Word</strong> as often as you like${until ? ` until <strong>${esc(until)}</strong>` : ""}.`) +
        button(download, "Download your CV") +
        callout("Open the link on the phone or computer where you built your CV: it's saved in that browser. You can also go to the Resume Builder any time, open <strong>Preview</strong> and press <strong>Download</strong>.") +
        detailCard([["Amount", amount], ["Transaction ID", reference], ["Pass valid until", until]]) +
        help,
      footerNote: foot,
    });
    const text = [
      "Your CV pass is active", "",
      `Your payment is confirmed. You can now download your CV as PDF and Word as often as you like${until ? ` until ${until}` : ""}.`, "",
      `Download your CV: ${download}`,
      "Open the link on the phone or computer where you built your CV: it's saved in that browser.", "",
      `Amount: ${amount}`, `Transaction ID: ${reference}`, "", textFooter(foot),
    ].join("\n");
    return { subject, html, text };
  }

  if (state.event === "rejected") {
    const note = clean(state.note, 300);
    const subject = "We couldn't confirm your CV pass payment";
    const html = layout({
      preheader: note || "Please check the transaction ID in your MoMo SMS and try again.",
      title: subject,
      body:
        paragraph(`We couldn't match transaction ID <strong>${esc(reference)}</strong> to a ${esc(amount)} payment.`) +
        (note ? callout(`<strong>Reason:</strong> ${esc(note)}`) : "") +
        paragraph("Please check the confirmation SMS from MoMo and send the transaction ID again from the Resume Builder (Preview, then Download). If you think this is a mistake, reply to this email with a screenshot of the SMS.", "margin-top:16px") +
        button(download, "Try again") +
        help,
      footerNote: foot,
    });
    const text = [
      subject, "",
      `We couldn't match transaction ID ${reference} to a ${amount} payment.`,
      note ? `Reason: ${note}` : "", "",
      "Please check the confirmation SMS from MoMo and send the transaction ID again from the Resume Builder.",
      `Try again: ${download}`, "", textFooter(foot),
    ].join("\n");
    return { subject, html, text };
  }
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!methodGuard(req, res)) return;
  if (!rateLimit(req, 300, 15 * 60 * 1000)) return res.status(429).json({ error: "Too many requests" });

  const body = (req.body || {}) as { state?: unknown; email?: unknown };
  const address = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!linkOk(body.state) || !EMAIL.test(address)) return res.status(400).json({ error: "Bad request" });
  const stateUrl = body.state;
  const token = stateUrl.slice(stateUrl.lastIndexOf("/") + 1);

  const key = process.env.RESEND_API_KEY;
  if (!key) return res.status(503).json({ error: "Email is not configured" });

  let state: PassState;
  try {
    const r = await fetch(stateUrl, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(404).json({ error: "Not found" });
    state = (await r.json()) as PassState;
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }

  const check = createHash("sha256").update(`${token}:${address}`).digest("hex");
  if (state.type !== "cv-pass" || !state.due || state.email_check !== check) {
    return res.status(200).json({ ok: true, sent: false });
  }
  const message = passEmail(state);
  if (!message) return res.status(200).json({ ok: true, sent: false });

  // Claim it first: only one caller can, so it is sent once.
  try {
    const c = await fetch(`${stateUrl}/sent`, { method: "POST", signal: AbortSignal.timeout(8000) });
    const claimed = c.ok && ((await c.json()) as { claimed?: boolean }).claimed;
    if (!claimed) return res.status(200).json({ ok: true, sent: false });
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from: FROM,
      to: [address],
      replyTo: "info@studentcompanionai.rw",
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });
  if (!r.ok) {
    console.error("[career/pass-email] Resend", r.status, (await r.text().catch(() => "")).slice(0, 300));
    return res.status(502).json({ error: "Could not send" });
  }
  return res.status(200).json({ ok: true, sent: true });
}
