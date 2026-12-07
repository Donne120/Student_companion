import { lazy, Suspense } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider as NextThemeProvider } from "next-themes";
import { MobileTabBar } from "./components/mobile/MobileTabBar";
import { InstallAppBanner } from "./components/mobile/InstallAppBanner";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import "./App.css";

// ── Route-level code splitting ────────────────────────────────────────────────
// Each page is loaded only when the user navigates to it, slashing the initial
// bundle from ~1.95 MB down to the critical path.
const Index            = lazy(() => import("./pages/Index"));
const Login            = lazy(() => import("./pages/Login"));
const Signup           = lazy(() => import("./pages/Signup"));
const ForgotPassword   = lazy(() => import("./pages/ForgotPassword"));
const Profile          = lazy(() => import("./pages/Profile"));
const Settings         = lazy(() => import("./pages/settings"));
const OfficeHours      = lazy(() => import("./pages/office-hours"));
const Opportunities    = lazy(() => import("./pages/Opportunities"));
const LandingPage      = lazy(() => import("./pages/LandingPage"));
const Pathfinder       = lazy(() => import("./pages/Pathfinder"));
const Parents          = lazy(() => import("./pages/Parents"));
const WhatsApp         = lazy(() => import("./pages/WhatsApp"));
const Embed            = lazy(() => import("./pages/Embed"));
const LegalPage        = lazy(() => import("./pages/LegalPage"));
const AnalyticsDashboard  = lazy(() => import("./pages/admin/AnalyticsDashboard"));
const ApiDocumentation    = lazy(() => import("./pages/admin/ApiDocumentation"));
const FeedbackDashboard   = lazy(() => import("./pages/admin/FeedbackDashboard"));
const SuggestionsDashboard = lazy(() => import("./pages/admin/SuggestionsDashboard"));

// ── Page title map ────────────────────────────────────────────────────────────
const TITLE_MAP: Record<string, string> = {
  "/privacy": "Privacy Policy — Student Companion AI",
  "/terms": "Terms of Use — Student Companion AI",
  "/":                   "Student Companion AI",
  "/login":              "Sign in — Student Companion AI",
  "/signup":             "Create account — Student Companion AI",
  "/forgot-password":    "Reset password — Student Companion AI",
  "/pathfinder":         "Pathfinder — Find your course | Student Companion AI",
  "/chat":               "Chat — Student Companion AI",
  "/embed":              "Student Companion AI",
  "/opportunities":      "Opportunities — Student Companion AI",
  "/profile":            "Profile — Student Companion AI",
  "/settings":           "Settings — Student Companion AI",
  "/office-hours":       "Office Hours — Student Companion AI",
  "/whatsapp":           "WhatsApp — Student Companion AI",
  "/admin/analytics":    "Analytics — SCA Admin",
  "/admin/api-docs":     "API Docs — SCA Admin",
  "/admin/feedback":     "Feedback — SCA Admin",
  "/admin/suggestions":  "Suggestions — SCA Admin",
};

// ── Thin fallback spinner shown while a lazy chunk loads ──────────────────────
const PageSpinner = () => (
  <div className="min-h-screen bg-white flex items-center justify-center">
    <svg
      className="h-7 w-7 animate-spin text-[#D4AF37]"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  </div>
);

// ── Per-route chrome (tab bar, floating chatbot, page title) ──────────────────
const APP_ROUTES = ["/chat", "/opportunities", "/profile", "/settings", "/office-hours", "/whatsapp"];

const Chrome = () => {
  const { pathname } = useLocation();

  // Update the document title on every navigation
  const titleKey = Object.keys(TITLE_MAP)
    .sort((a, b) => b.length - a.length) // most specific first
    .find((k) => pathname === k || pathname.startsWith(k + "/"));
  document.title = titleKey ? TITLE_MAP[titleKey] : "Student Companion AI";

  const showTabs = APP_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"));

  return (
    <>
      {showTabs && <MobileTabBar />}
      {/* Not on /chat, where it would sit over the message box. */}
      {(pathname === "/opportunities" || pathname === "/profile") && (
        <div className="fixed z-40 inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom))]">
          <InstallAppBanner />
        </div>
      )}
    </>
  );
};

// ── Root component ────────────────────────────────────────────────────────────
function App() {
  return (
    <AuthProvider>
      <NextThemeProvider attribute="class" defaultTheme="light" enableSystem>
        <Router>
          <Suspense fallback={<PageSpinner />}>
            <Routes>
              {/* Public */}
              <Route path="/"                element={<LandingPage />} />
              <Route path="/landing"         element={<Navigate to="/" replace />} />
              <Route path="/login"           element={<Login />} />
              <Route path="/signup"          element={<Signup />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              {/* Public, no account — free guidance for high-school leavers. */}
              <Route path="/pathfinder"      element={<Pathfinder />} />
              <Route path="/parents"         element={<Parents />} />
              <Route path="/privacy"         element={<LegalPage page="privacy" />} />
              <Route path="/terms"           element={<LegalPage page="terms" />} />

              {/* Protected app */}
              <Route path="/chat" element={<ProtectedRoute><Index /></ProtectedRoute>} />
              {/* The mini chat partner websites show (public/widget.js). */}
              <Route path="/embed" element={<ProtectedRoute><Embed /></ProtectedRoute>} />
              <Route path="/chatbot" element={<Navigate to="/chat" replace />} />
              <Route path="/news" element={<Navigate to="/chat" replace />} />
              <Route path="/opportunities" element={<ProtectedRoute><Opportunities /></ProtectedRoute>} />
              <Route path="/profile"       element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="/settings"      element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/office-hours"  element={<ProtectedRoute><OfficeHours /></ProtectedRoute>} />
              <Route path="/whatsapp"      element={<ProtectedRoute><WhatsApp /></ProtectedRoute>} />
              <Route path="/documents" element={<Navigate to="/chat" replace />} />

              {/* Admin */}
              <Route path="/admin/analytics" element={<ProtectedRoute><AnalyticsDashboard /></ProtectedRoute>} />
              <Route path="/admin/api-docs"  element={<ProtectedRoute><ApiDocumentation /></ProtectedRoute>} />
              <Route path="/admin/feedback"  element={<ProtectedRoute><FeedbackDashboard /></ProtectedRoute>} />
              <Route path="/admin/suggestions" element={<ProtectedRoute><SuggestionsDashboard /></ProtectedRoute>} />
            </Routes>
          </Suspense>
          <Chrome />
          <Toaster position="top-center" richColors />
        </Router>
      </NextThemeProvider>
    </AuthProvider>
  );
}

export default App;
