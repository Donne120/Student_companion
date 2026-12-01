import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { fetchRole } from "@/lib/role";

/** Who the signed-in person is for the backend (audience.py): "student",
 * "alumni", "staff", "member" (not stated) or "parent". Read once per
 * account and shared, so the chat's welcome and menus can fit them.
 * null until known (or if it can't be read). */
const cache = new Map<string, Promise<string | null>>();

export function useMyRole(): string | null {
  const { currentUser } = useAuth();
  const email = (currentUser?.email || "").toLowerCase();
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    if (!email) {
      setRole(null);
      return;
    }
    let live = true;
    if (!cache.has(email)) cache.set(email, fetchRole().then((s) => s?.role ?? null));
    cache.get(email)!.then((r) => live && setRole(r));
    return () => {
      live = false;
    };
  }, [email]);

  return role;
}

/** After the person changes their role (sign-up or Settings), read it again. */
export function forgetMyRole(): void {
  cache.clear();
}
