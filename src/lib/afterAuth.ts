/**
 * Where to go after signing in. Normally the chat; inside the mini chat
 * (/embed, shown on partner websites) back to the mini chat, so the person
 * never lands on the full app inside a small window.
 */
export function afterAuthPath(): string {
  try {
    const saved = localStorage.getItem("redirectAfterAuth");
    if (saved && saved.startsWith("/embed")) {
      localStorage.removeItem("redirectAfterAuth");
      return saved;
    }
  } catch {
    /* storage blocked: fall through */
  }
  return "/chat";
}

/**
 * A `?next=` return address, only if it is a path on this site: it must
 * start with a single "/" (not "//" or "/\", which browsers read as another
 * site) and contain no spaces or control characters. Anything else gives
 * null, and the normal place after sign-in is used.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || next.length > 512) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  // Spaces, backslashes (read as "/" by browsers) and control characters.
  for (const ch of next) {
    const c = ch.charCodeAt(0);
    if (c <= 0x20 || c === 0x7f || ch === "\\") return null;
  }
  try {
    // Resolve against this site: anything that lands elsewhere is refused.
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

/** True inside the mini chat window on a partner website. */
export const IN_FRAME: boolean = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();
