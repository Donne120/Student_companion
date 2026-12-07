import { Button } from "@/components/ui/button";
import { Conversation } from "@/types/chat";
import {
  ChevronLeft,
  Briefcase,
  FileText,
  Bus,
  Home,
  MessageCircle,
  MessageSquarePlus,
  Settings,
  User,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import { useBranding } from "@/hooks/useBranding";
import { BrandLogo } from "@/components/BrandLogo";
import { useParent } from "@/hooks/useParent";
import { useMyRole } from "@/hooks/useMyRole";
import { ViewAsBar } from "./ViewAsBar";
import { SignOutButton } from "@/components/auth/SignOutButton";

// Each service in its own colour (tinted pill, coloured icon and name), like WhatsApp in green.
const SERVICES = [
  { label: "Careers", hint: "opportunities & courses", url: "https://career.studentcompanionai.rw", Icon: Briefcase,
    tone: "bg-[#E8F0FE] text-[#1E4FC2] hover:bg-[#D6E4FD]", icon: "text-[#2563EB]", sub: "text-[#1E4FC2]/70" },
  { label: "Resume builder", hint: "write your CV", url: "https://career.studentcompanionai.rw/resume", Icon: FileText,
    tone: "bg-[#F1EBFE] text-[#5B21B6] hover:bg-[#E4D9FD]", icon: "text-[#7C3AED]", sub: "text-[#5B21B6]/70" },
  { label: "KigaliHouz", hint: "housing", url: "https://www.kigalihouz.com", Icon: Home,
    tone: "bg-[#FFF0E5] text-[#B4410B] hover:bg-[#FFE2CC]", icon: "text-[#F97316]", sub: "text-[#B4410B]/70" },
  { label: "Itike", hint: "travel", url: "https://play.google.com/store/apps/details?id=rw.itike.app", Icon: Bus,
    tone: "bg-[#E3F6FA] text-[#0E6E85] hover:bg-[#CCEEF5]", icon: "text-[#0891B2]", sub: "text-[#0E6E85]/70" },
];

interface ConversationSidebarProps {
  conversations: Conversation[];
  currentConversationId: string;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
}

export const ConversationSidebar = ({
  conversations,
  currentConversationId,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
}: ConversationSidebarProps) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  // The university's logo and colours, when its plan includes branding.
  const branding = useBranding();
  // Parents: housing and travel links are useful, the student careers site and resume builder aren't.
  const parent = useParent();
  const role = useMyRole();
  const services = parent ? SERVICES.filter((s) => s.label !== "Careers" && s.label !== "Resume builder") : SERVICES;
  const darkBand = !!branding?.logo_url && branding.logo_background === "dark" && !isCollapsed;

  const getConversationTitle = (conversation: Conversation) => {
    if (conversation.messages.length <= 1) return "New chat";
    const firstUserMessage = conversation.messages.find((m) => !m.isAi);
    if (!firstUserMessage) return "New chat";
    const t = firstUserMessage.text.trim();
    return t.length > 32 ? t.slice(0, 32) + "…" : t;
  };

  const handleDeleteConversation = (convId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    onDeleteConversation(convId);
  };

  const sidebarWidth = isCollapsed ? "w-16" : "w-64";
  const initials =
    (currentUser?.displayName || currentUser?.email || "A")
      .split(/[\s@]/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join("") || "A";

  return (
    <aside
      className={`fixed left-0 top-0 h-full ${sidebarWidth} bg-[#FAFAF8] border-r border-[#EDEBE6] flex flex-col z-40 transition-all duration-300`}
    >
      {/* Brand */}
      <div
        className={`h-14 flex items-center px-3 border-b ${darkBand ? "border-transparent" : "border-[#EDEBE6]"}`}
        style={darkBand ? { backgroundColor: branding?.surface_dark } : undefined}
      >
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 hover:opacity-80 transition-opacity min-w-0"
        >
          {branding?.logo_url && !isCollapsed ? (
            <BrandLogo branding={branding} />
          ) : (
            <>
              <img
                src="/logo-icon.png"
                alt="Student Companion AI"
                className="w-7 h-7 object-contain flex-shrink-0"
              />
              {!isCollapsed && (
                <span className="font-semibold tracking-tight text-[#1C1B19] text-[14px]">
                  Student Companion
                </span>
              )}
            </>
          )}
        </button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`ml-auto h-7 w-7 ${
            darkBand
              ? "text-white/60 hover:bg-white/10 hover:text-white"
              : "text-[#1C1B19]/50 hover:bg-[#F4F3F0] hover:text-[#1C1B19]"
          }`}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronLeft
            className={`h-4 w-4 transition-transform duration-300 ${
              isCollapsed ? "rotate-180" : ""
            }`}
          />
        </Button>
      </div>

      {/* Platform admins: which university to view the chat as. */}
      {!isCollapsed && <ViewAsBar variant="sidebar" />}

      {/* New chat */}
      <div className="p-3">
        <button
          onClick={onNewChat}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E3DE] bg-white hover:border-[#C8C4BA] text-[#1C1B19] font-medium text-[13px] shadow-[0_1px_0_rgba(28,27,25,0.04)] transition-colors ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <MessageSquarePlus className="h-4 w-4 flex-shrink-0" />
          {!isCollapsed && <span>New chat</span>}
        </button>
      </div>

      {/* Conversations */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {!isCollapsed && conversations.length > 0 && (
          <div className="px-3 pt-3 pb-1.5 text-xs text-[#8C887F]">
            Recent
          </div>
        )}
        <div className="space-y-0.5">
          {conversations.map((conv) => {
            const isActive = conv.id === currentConversationId;
            return (
              <div key={conv.id} className="group relative">
                <button
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full px-3 py-1.5 rounded-md text-left text-[13px] truncate transition-colors ${
                    isActive
                      ? "bg-[#EDEBE6] text-[#1C1B19] font-medium"
                      : "text-[#4A4843] hover:bg-[#F1F0EC] hover:text-[#1C1B19]"
                  } ${isCollapsed ? "text-center" : ""}`}
                >
                  {isCollapsed ? "•" : getConversationTitle(conv)}
                </button>
                {!isCollapsed && (
                  <button
                    onClick={(e) => handleDeleteConversation(conv.id, e)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#E5E3DE] text-[#1C1B19]/60 hover:text-[#1C1B19] transition-opacity"
                    aria-label="Delete conversation"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Services from the Student Companion team */}
      <div className="px-2 pb-2">
        {!isCollapsed && (
          <div className="px-3 pt-2 pb-1.5 text-xs font-semibold text-[#1C1B19]">{parent ? "Useful services" : role === "student" ? "Student services" : "Services"}</div>
        )}
        {services.map(({ label, hint, url, Icon, tone, icon, sub }) => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${label}: ${hint}`}
            className={`mb-1 w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${tone} ${
              isCollapsed ? "justify-center" : ""
            }`}
          >
            <Icon className={`h-4 w-4 flex-shrink-0 ${icon}`} />
            {!isCollapsed && (
              <span className="truncate">
                {label} <span className={`font-normal ${sub}`}>· {hint}</span>
              </span>
            )}
          </a>
        ))}
      </div>

      {/* Footer: user + settings */}
      <div className="border-t border-[#EDEBE6] p-2">
        <button
          onClick={() => navigate("/whatsapp")}
          title="Ask the Companion on WhatsApp"
          className={`mb-1 w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-[#E7F8EE] text-[#0E7A3A] font-medium hover:bg-[#D2F2DF] hover:text-[#0B5E2D] text-sm transition-colors ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <MessageCircle className="h-4 w-4 flex-shrink-0 text-[#1EBE5A]" />
          {!isCollapsed && <span>WhatsApp</span>}
        </button>
        <button
          onClick={() => navigate("/settings")}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#1C1B19]/70 hover:bg-[#F4F3F0] hover:text-[#1C1B19] text-sm transition-colors ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <Settings className="h-4 w-4 flex-shrink-0" />
          {!isCollapsed && <span>Settings</span>}
        </button>
        <SignOutButton variant="menu" collapsed={isCollapsed} />
        <button
          onClick={() => navigate("/profile")}
          className={`w-full flex items-center gap-2 px-3 py-2 mt-1 rounded-lg text-[#1C1B19] hover:bg-[#F4F3F0] text-sm transition-colors ${
            isCollapsed ? "justify-center" : ""
          }`}
        >
          <div className="w-6 h-6 rounded-full bg-[#1C1B19] text-white flex items-center justify-center text-[10px] font-medium flex-shrink-0">
            {initials}
          </div>
          {!isCollapsed && (
            <div className="flex-1 min-w-0 text-left">
              <div className="truncate font-medium">
                {currentUser?.displayName || "Profile"}
              </div>
              {currentUser?.email && (
                <div className="truncate text-xs text-[#1C1B19]/50">
                  {currentUser.email}
                </div>
              )}
            </div>
          )}
        </button>
      </div>
    </aside>
  );
};
