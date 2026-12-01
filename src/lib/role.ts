import { API_URL, authHeader } from "@/config/api";
import { forgetMyRole } from "@/hooks/useMyRole";

/**
 * Who the signed-in person is (backend audience.py): a current student,
 * an alumnus or staff. Chosen at sign-up, or asked once after sign-in when
 * their email doesn't say, so the assistant can answer for the right person
 * (alumni routes for alumni, "on a student's behalf" for staff). The backend
 * decides what each email may choose (a student address can say alumni,
 * never staff).
 */
export type Role = "student" | "alumni" | "staff";
export type RoleStatus = { role: string; can_choose: boolean; needs_choice: boolean; choices: Role[] };

export const ROLE_OPTIONS: { id: Role; name: string; hint: string }[] = [
  { id: "student", name: "Current student", hint: "Studying here now" },
  { id: "alumni", name: "Alumni", hint: "I've graduated" },
  { id: "staff", name: "Staff or faculty", hint: "I work here" },
];

export async function fetchRole(): Promise<RoleStatus | null> {
  try {
    const res = await fetch(`${API_URL}/api/me/role`, { headers: { ...(await authHeader()) } });
    if (!res.ok) return null;
    return (await res.json()) as RoleStatus;
  } catch {
    return null;
  }
}

export async function saveRole(role: Role): Promise<RoleStatus | null> {
  try {
    const res = await fetch(`${API_URL}/api/me/role`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) return null;
    forgetMyRole(); // the chat's welcome and menus read it again
    return (await res.json()) as RoleStatus;
  } catch {
    return null;
  }
}

/** The choice made on the sign-up page, kept until the first sign-in
 * saves it (the account doesn't exist yet when it is made). */
const PENDING = "sc_signup_role";
const PENDING_DAYS = 7;

export function rememberSignupRole(role: Role): void {
  try {
    localStorage.setItem(PENDING, JSON.stringify({ role, at: Date.now() }));
  } catch {
    /* storage unavailable: they'll be asked after sign-in instead */
  }
}

export function takeSignupRole(): Role | null {
  try {
    const raw = localStorage.getItem(PENDING);
    localStorage.removeItem(PENDING);
    if (!raw) return null;
    const { role, at } = JSON.parse(raw) as { role: Role; at: number };
    if (Date.now() - at > PENDING_DAYS * 86400000) return null;
    return ROLE_OPTIONS.some((o) => o.id === role) ? role : null;
  } catch {
    return null;
  }
}
