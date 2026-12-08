/**
 * Student Companion on WhatsApp (whatsapp.py in the backend).
 *
 * A student or parent signed in here connects their phone once: they get a
 * 6-digit code and send it to the bot. From then on their WhatsApp answers
 * as them. The backend decides everything: whether WhatsApp is on for their
 * university, and whether their sign-in is recent enough to connect a phone
 * (a sign-in from before WhatsApp launched must be renewed first).
 */
import { API_URL, authHeader } from "@/config/api";

export interface WhatsAppStatus {
  available: boolean;
  number: string | null;
  /** Connected phones, masked, e.g. "+250 7•• ••• 123". */
  connected: string[];
  /** The sign-in is too old to connect a phone: sign in again first. */
  sign_in_again?: boolean;
}

export interface WhatsAppLinkCode {
  code: string;
  expires_in: number;
  number: string;
  wa_link: string;
}

/** The bot's number as students see it, when the backend doesn't send one. */
export const WHATSAPP_NUMBER_FALLBACK = "250734573499";

export class WhatsAppError extends Error {
  status: number;
  code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call<T>(path: string, method = "GET"): Promise<T> {
  // A phone always connects to the person's own account. So a platform
  // admin who is viewing the chat as a university still connects as
  // themselves: send only the sign-in, never X-View-As-Org (the backend
  // refuses to link a phone while viewing as a university).
  const { Authorization } = await authHeader();
  const res = await fetch(`${API_URL}${path}`, { method, headers: { Authorization } });
  const data = (await res.json().catch(() => ({}))) as { detail?: unknown };
  if (res.ok) return data as T;
  const detail = data.detail as { code?: string; message?: string } | string | undefined;
  const message = typeof detail === "string" ? detail : detail?.message;
  const code = typeof detail === "object" && detail ? detail.code ?? null : null;
  throw new WhatsAppError(message || "Something went wrong. Please try again.", res.status, code);
}

export const getWhatsAppStatus = () => call<WhatsAppStatus>("/api/whatsapp/status");
export const createWhatsAppLinkCode = () => call<WhatsAppLinkCode>("/api/whatsapp/link-code", "POST");
export const disconnectWhatsApp = () => call<unknown>("/api/whatsapp/link", "DELETE");

/** The backend asks for a fresh sign-in before a phone can be connected. */
export const isSignInAgain = (e: unknown): boolean =>
  e instanceof WhatsAppError && e.status === 401 && e.code === "sign_in_again";

/** "250734573499" -> "+250 734 573 499"; other numbers just get a "+". */
export function formatWhatsAppNumber(number: string | null | undefined): string {
  const digits = (number || WHATSAPP_NUMBER_FALLBACK).replace(/\D/g, "");
  const rw = digits.match(/^(250)(\d{3})(\d{3})(\d{3})$/);
  return rw ? `+${rw[1]} ${rw[2]} ${rw[3]} ${rw[4]}` : `+${digits}`;
}

/** The link that opens WhatsApp with "Code 123456" typed. Only a WhatsApp
 * address from the backend is used; otherwise it is built here. */
export function whatsAppOpenLink(link: WhatsAppLinkCode): string {
  try {
    const url = new URL(link.wa_link);
    if (url.protocol === "https:" && (url.hostname === "wa.me" || url.hostname === "api.whatsapp.com")) {
      return url.toString();
    }
  } catch {
    /* not a URL: build it below */
  }
  const digits = (link.number || WHATSAPP_NUMBER_FALLBACK).replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Code ${link.code}`)}`;
}
