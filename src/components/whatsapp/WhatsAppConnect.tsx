import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Loader2, LogIn, MessageCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import {
  createWhatsAppLinkCode,
  disconnectWhatsApp,
  formatWhatsAppNumber,
  getWhatsAppStatus,
  isSignInAgain,
  whatsAppOpenLink,
  type WhatsAppLinkCode,
  type WhatsAppStatus,
} from "@/lib/whatsapp";

const POLL_MS = 5000;

type Load = { state: "loading" } | { state: "ready"; status: WhatsAppStatus } | { state: "error"; message: string };

function errorText(e: unknown): string {
  return e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.";
}

function clock(seconds: number): string {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Connect WhatsApp: the student's connected phones, a 6-digit code to send
 * to the bot, and Disconnect. Used on /whatsapp and, for parents, /parents.
 *
 * `returnTo` is where sign-in brings the person back when the backend asks
 * for a fresh sign-in first.
 */
export function WhatsAppConnect({ returnTo = "/whatsapp" }: { returnTo?: string }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [signInAgain, setSignInAgain] = useState(false);
  const [link, setLink] = useState<WhatsAppLinkCode | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState<{ message: string; retry: boolean } | null>(null);
  const [justConnected, setJustConnected] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Phones connected when the code was made: a new one means it worked.
  const connectedBefore = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const status = await getWhatsAppStatus();
      setLoad({ state: "ready", status });
      if (status.sign_in_again) setSignInAgain(true);
      return status;
    } catch (e) {
      if (isSignInAgain(e)) {
        setSignInAgain(true);
        return null;
      }
      setLoad({ state: "error", message: errorText(e) });
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const secondsLeft = link ? Math.ceil((expiresAt - now) / 1000) : 0;
  const codeLive = !!link && secondsLeft > 0 && !justConnected;

  // Countdown, once a second while a code is live.
  useEffect(() => {
    if (!codeLive) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [codeLive]);

  // While the code is live, ask every 5 seconds whether the phone is connected.
  useEffect(() => {
    if (!codeLive) return;
    let cancelled = false;
    const t = window.setInterval(async () => {
      try {
        const status = await getWhatsAppStatus();
        if (cancelled) return;
        setLoad({ state: "ready", status });
        if (status.connected.length > connectedBefore.current) {
          setJustConnected(true);
          setLink(null);
        }
      } catch {
        /* a missed check: the next one tries again */
      }
    }, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [codeLive]);

  async function getCode() {
    setCodeBusy(true);
    setCodeError(null);
    setJustConnected(false);
    try {
      const code = await createWhatsAppLinkCode();
      connectedBefore.current = load.state === "ready" ? load.status.connected.length : 0;
      setLink(code);
      setExpiresAt(Date.now() + Math.max(1, code.expires_in) * 1000);
      setNow(Date.now());
    } catch (e) {
      if (isSignInAgain(e)) {
        setSignInAgain(true);
      } else {
        const off = e instanceof Error && "code" in e && (e as { code?: string }).code === "whatsapp_off";
        setCodeError({ message: errorText(e), retry: !off });
      }
    } finally {
      setCodeBusy(false);
    }
  }

  async function signInAgainNow() {
    setLeaving(true);
    try {
      await logout();
    } catch {
      /* go to sign-in anyway */
    }
    navigate(`/login?next=${encodeURIComponent(returnTo)}`, { replace: true });
  }

  async function disconnect() {
    setDisconnecting(true);
    try {
      await disconnectWhatsApp();
      setLink(null);
      setJustConnected(false);
      toast.success("WhatsApp disconnected");
      await refresh();
    } catch (e) {
      if (isSignInAgain(e)) setSignInAgain(true);
      else toast.error(errorText(e));
    } finally {
      setDisconnecting(false);
    }
  }

  const card = "rounded-2xl border border-[#E8DDB0] bg-white p-5 md:p-6";

  if (signInAgain) {
    return (
      <div className={card}>
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#B8941F]" aria-hidden="true" />
          <p className="text-[15px] leading-relaxed text-[#1A1A1A]">
            For your security, please sign in again to connect WhatsApp.
          </p>
        </div>
        <button
          type="button"
          onClick={signInAgainNow}
          disabled={leaving}
          className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-[#0B3D1E] hover:bg-[#1EBE5A] disabled:opacity-60 sm:w-auto"
        >
          {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          Sign in again
        </button>
      </div>
    );
  }

  if (load.state === "loading") {
    return (
      <div className={`${card} flex items-center gap-2 text-sm text-[#1A1A1A]/60`}>
        <Loader2 className="h-4 w-4 animate-spin" /> Checking WhatsApp…
      </div>
    );
  }

  if (load.state === "error") {
    return (
      <div className={card}>
        <p role="alert" className="text-sm text-red-700">{load.message}</p>
        <button
          type="button"
          onClick={() => {
            setLoad({ state: "loading" });
            refresh();
          }}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-[#E8DDB0] bg-white px-4 text-sm font-medium text-[#1A1A1A] hover:bg-[#FBF7E9]"
        >
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  const { status } = load;
  if (!status.available) {
    return (
      <div className={card}>
        <p className="text-[15px] text-[#1A1A1A]/80">WhatsApp isn't available for your university yet.</p>
      </div>
    );
  }

  const number = formatWhatsAppNumber(link?.number || status.number);

  return (
    <div className="space-y-4">
      {justConnected ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          <p className="text-[15px] leading-relaxed text-emerald-900">
            <span className="font-semibold">Connected ✓</span> You can now ask me anything on WhatsApp.
          </p>
        </div>
      ) : null}

      {link && codeLive ? (
        <div className={card}>
          <p className="text-sm text-[#1A1A1A]/70">Send this code to the Companion on WhatsApp:</p>
          <p
            className="mt-3 select-all font-mono text-5xl font-semibold tracking-[0.2em] text-[#1A1A1A] sm:text-6xl"
            aria-label={`Your code is ${link.code.split("").join(" ")}`}
          >
            {link.code}
          </p>
          <p className="mt-2 text-sm text-[#1A1A1A]/60" aria-live="off">
            Expires in <span className="font-medium tabular-nums text-[#1A1A1A]">{clock(secondsLeft)}</span>
          </p>
          <a
            href={whatsAppOpenLink(link)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 text-base font-semibold text-[#0B3D1E] hover:bg-[#1EBE5A]"
          >
            <MessageCircle className="h-5 w-5" /> Open WhatsApp
          </a>
          <p className="mt-4 text-sm leading-relaxed text-[#1A1A1A]/70">
            Or send this code to <span className="whitespace-nowrap font-medium text-[#1A1A1A]">{number}</span> on
            WhatsApp.
          </p>
          <p className="mt-3 flex items-center gap-2 text-xs text-[#1A1A1A]/50">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Waiting for your message…
          </p>
        </div>
      ) : (
        <div className={card}>
          {link && !justConnected ? (
            <p className="mb-3 text-sm text-[#1A1A1A]/70">That code has expired.</p>
          ) : null}
          {status.connected.length === 0 || link ? (
            <p className="text-[15px] leading-relaxed text-[#1A1A1A]/80">
              Get a code, then send it to the Companion on WhatsApp to connect your phone.
            </p>
          ) : (
            <p className="text-[15px] leading-relaxed text-[#1A1A1A]/80">
              To connect another phone, get a code and send it from that phone.
            </p>
          )}
          <button
            type="button"
            onClick={getCode}
            disabled={codeBusy}
            className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1A1A1A] px-5 text-sm font-medium text-white hover:bg-black disabled:opacity-60 sm:w-auto"
          >
            {codeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
            {link ? "Get a new code" : "Connect WhatsApp"}
          </button>
          {codeError ? (
            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p>{codeError.message}</p>
              {codeError.retry ? (
                <button
                  type="button"
                  onClick={getCode}
                  disabled={codeBusy}
                  className="mt-2 inline-flex items-center gap-1.5 font-medium underline underline-offset-4"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Try again
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {status.connected.length > 0 ? (
        <div className={card}>
          <h2 className="text-sm font-semibold text-[#1A1A1A]">Connected</h2>
          <ul className="mt-3 space-y-2">
            {status.connected.map((phone, i) => (
              <li key={`${phone}-${i}`} className="flex items-center gap-2 text-[15px] text-[#1A1A1A]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span className="font-mono tabular-nums">{phone}</span>
              </li>
            ))}
          </ul>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                disabled={disconnecting}
                className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E8DDB0] bg-white px-5 text-sm font-medium text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-60 sm:w-auto"
              >
                {disconnecting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Disconnect
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Disconnect WhatsApp?</AlertDialogTitle>
                <AlertDialogDescription>
                  {status.connected.length === 1
                    ? "The Companion will stop answering this phone on WhatsApp."
                    : `The Companion will stop answering all ${status.connected.length} phones on WhatsApp.`}{" "}
                  You can connect again at any time.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={disconnect} className="bg-[#B42318] text-white hover:bg-[#912018]">
                  Disconnect
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
    </div>
  );
}
