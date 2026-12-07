import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getWhatsAppStatus } from "@/lib/whatsapp";

const DISMISSED = "sc_wa_banner_dismissed:";
// Asked once per account per page load, not on every visit to the chat.
const checked = new Map<string, boolean>();

/**
 * A small "Connect WhatsApp" line above the chat, for people whose
 * university has WhatsApp and who haven't connected a phone yet. It can be
 * closed, and stays closed on this device.
 */
export function WhatsAppBanner() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || "";
  const [show, setShow] = useState(() => (uid ? checked.get(uid) ?? false : false));

  useEffect(() => {
    if (!uid) return;
    try {
      if (localStorage.getItem(DISMISSED + uid)) return;
    } catch {
      /* storage blocked: still show it */
    }
    if (checked.has(uid)) {
      setShow(checked.get(uid)!);
      return;
    }
    let cancelled = false;
    getWhatsAppStatus()
      .then((s) => {
        const offer = s.available && s.connected.length === 0;
        checked.set(uid, offer);
        if (!cancelled) setShow(offer);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    checked.set(uid, false);
    try {
      localStorage.setItem(DISMISSED + uid, "1");
    } catch {
      /* storage blocked */
    }
  };

  return (
    <div className="px-4 md:px-8 pt-3">
      <div className="max-w-[44rem] mx-auto flex items-center gap-3 rounded-xl border border-[#B9E8CB] bg-[#E7F8EE] px-3 py-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
          <MessageCircle className="h-4 w-4" />
        </span>
        <p className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-[#0B5E2D]">Ask me on WhatsApp too.</p>
        <Link
          to="/whatsapp"
          className="shrink-0 rounded-lg bg-[#25D366] px-3 py-1.5 text-[13px] font-semibold text-[#0B3D1E] hover:bg-[#1EBE5A]"
        >
          Connect WhatsApp
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0E7A3A]/70 hover:bg-white hover:text-[#0B5E2D]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
