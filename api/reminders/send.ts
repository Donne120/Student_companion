/**
 * POST /api/reminders/send: send one reminder email a university's staff
 * wrote in the dashboard ("We miss you…" to dormant students, a note to all
 * alumni, …).
 *
 * Called by Student Companion AI's backend (reminders.py) right after staff
 * press Send, and by its worker every 15 minutes for any that didn't go out.
 * Works exactly like the Pathfinder follow-ups (api/pathfinder/followup.ts):
 * nothing in the request is trusted. The state link must be on the backend's
 * own address; it says whether the reminder is still due and gives the
 * content, with a check for the address (the address is only used if the
 * check matches). The reminder is claimed before sending, so a repeat or
 * forged call sends nothing.
 *
 * Opens and clicks: the state gives a click link for the email's button and
 * a 1x1 open image, both on the backend's address (they are checked like the
 * state link); the dashboard shows how many opened, clicked and came back.
 *
 * Env: RESEND_API_KEY and LEAD_FROM_EMAIL (shared with Pathfinder);
 * REMINDER_FROM_EMAIL to send from another address; REMINDER_LINK_BASE
 * (optional, defaults to the backend's /api/reminders/).
 */

import { createHash } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { methodGuard, rateLimit } from "../_shared.js";
import { button, esc, layout, paragraph, textFooter } from "../_email.js";

const FROM = process.env.REMINDER_FROM_EMAIL || process.env.LEAD_FROM_EMAIL || "Student Companion AI <onboarding@resend.dev>";
const LINK_BASE = (process.env.REMINDER_LINK_BASE || "https://api.studentcompanionai.rw/api/reminders/").replace(/\/?$/, "/");
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CHAT = "https://chat.studentcompanionai.rw";

interface State {
  type?: string;
  due: boolean;
  subject?: string;
  message?: string;
  first_name?: string;
  university?: { name?: string; short_name?: string | null };
  chat_url?: string;
  click_url?: string;
  open_pixel?: string;
  stop?: string;
  email_check?: string;
}

const linkOk = (v: unknown, path: string): v is string =>
  typeof v === "string" && v.length < 400 && v.startsWith(LINK_BASE + path) && /^[\w:/.\-=]+$/.test(v);

/** "ALU via Student Companion AI <reminders@…>": the university's name in
 * front of the verified sending address. */
export function fromWith(university: string | undefined, from = FROM): string {
  const m = from.match(/<([^>]+)>\s*$/);
  const address = m ? m[1] : from.trim();
  const name = (university || "").replace(/["<>,;\\\r\n]/g, "").trim().slice(0, 60);
  return name ? `${name} via Student Companion AI <${address}>` : from;
}

export function reminderEmail(state: State) {
  const subject = String(state.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);
  const message = String(state.message || "").trim().slice(0, 2000);
  if (!subject || !message) return null;
  const uni = state.university?.short_name || state.university?.name || "Your university";
  const hello = state.first_name ? `Hi ${state.first_name},` : "Hello,";
  const stop = linkOk(state.stop, "stop/") ? state.stop : null;
  // The button goes through the backend's click link (it counts the click,
  // then opens the chat); without one, straight to the chat.
  const chat = linkOk(state.click_url, "c/") ? state.click_url : CHAT;
  const pixel = linkOk(state.open_pixel, "o/") ? state.open_pixel : null;
  const paragraphs = message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const html = layout({
    preheader: message.replace(/\s+/g, " ").slice(0, 110),
    title: subject,
    body:
      paragraph(esc(hello)) +
      paragraphs.map((p) => paragraph(esc(p).replace(/\n/g, "<br>"))).join("") +
      button(chat, "Open Student Companion") +
      paragraph(`Sent by ${esc(uni)} through Student Companion AI.`, "margin-top:18px;color:#6B6355;font-size:13px") +
      // Counts the open (approximate: some mail apps block images).
      (pixel ? `<img src="${esc(pixel)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">` : ""),
    footerNote:
      `You're getting this because you use Student Companion AI with ${esc(uni)}. ` +
      (stop ? `<a href="${esc(stop)}" style="color:#6B6355">Stop these reminders</a>.` : ""),
  });
  const text = [
    hello,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    `Open Student Companion: ${chat}`,
    "",
    `Sent by ${uni} through Student Companion AI.`,
    "",
    textFooter(`You use Student Companion AI with ${uni}.${stop ? ` Stop these reminders: ${stop}` : ""}`),
  ].join("\n");
  return { html, text, subject, stop };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!methodGuard(req, res)) return;
  // A reminder can go to a few hundred people; the backend sends them one
  // after another from the same address.
  if (!rateLimit(req, 600, 15 * 60 * 1000)) return res.status(429).json({ error: "Too many requests" });

  const body = (req.body || {}) as { state?: unknown; email?: unknown };
  const address = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!linkOk(body.state, "r/") || !EMAIL.test(address)) return res.status(400).json({ error: "Bad request" });
  const stateUrl = body.state;
  const token = stateUrl.slice(stateUrl.lastIndexOf("/") + 1);

  const key = process.env.RESEND_API_KEY;
  if (!key) return res.status(503).json({ error: "Email is not configured" });

  let state: State;
  try {
    const r = await fetch(stateUrl, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(404).json({ error: "Not found" });
    state = (await r.json()) as State;
  } catch {
    return res.status(502).json({ error: "Backend unavailable" });
  }

  const check = createHash("sha256").update(`${token}:${address}`).digest("hex");
  if (state.type !== "reminder" || !state.due || state.email_check !== check) {
    return res.status(200).json({ ok: true, sent: false });
  }
  const message = reminderEmail(state);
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
      from: fromWith(state.university?.short_name || state.university?.name || undefined),
      to: [address],
      replyTo: "info@studentcompanionai.rw",
      subject: message.subject,
      html: message.html,
      text: message.text,
      // One-click unsubscribe (RFC 8058): mail apps POST to the stop link.
      headers: message.stop
        ? { "List-Unsubscribe": `<${message.stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
        : undefined,
    }),
  });
  if (!r.ok) {
    console.error("[reminders/send] Resend", r.status, (await r.text().catch(() => "")).slice(0, 300));
    return res.status(502).json({ error: "Could not send" });
  }
  return res.status(200).json({ ok: true, sent: true });
}
