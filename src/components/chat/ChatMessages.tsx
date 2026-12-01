import { Message } from "@/types/chat";
import { ChatMessage } from "../ChatMessage";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isUnknownResponse } from "./ChatMessageHandler";
import { TalkToAPerson } from "./SupportRequestDialog";
import { AnswerSuggestionForm } from "./AnswerSuggestionForm";
import { trendingService } from "@/services/trendingService";
import { useAuth } from "@/contexts/AuthContext";
import { useParent } from "@/hooks/useParent";
import { useMyRole } from "@/hooks/useMyRole";
import { sendFeedback, type FeedbackDetails } from "@/lib/feedback";

interface ChatMessagesProps {
  messages: Message[];
  isLoading: boolean;
  onEditMessage: (messageId: string, newText: string) => void;
  onSuggestPrompt?: (prompt: string) => void;
  activeModel?: string;
  /** Mini chat on a partner page: examples and intro for that page
   *  (embedSuggestions.ts); the university-wide "popular" list is hidden. */
  pageSuggestions?: { intro: string; suggestions: { title: string; prompt: string }[] } | null;
}

const STATIC_SUGGESTIONS = [
  {
    title: "Academics",
    prompt: "What is the grading policy?",
  },
  {
    title: "Dates",
    prompt: "When does the next term start?",
  },
  {
    title: "Opportunities",
    prompt: "Which opportunities can I apply to right now?",
  },
  {
    title: "Campus life",
    prompt: "How do I join a club or student society?",
  },
];

/** For parents and guardians: general questions about the university. */
const PARENT_SUGGESTIONS = [
  { title: "Fees", prompt: "How and when are tuition fees paid?" },
  { title: "Dates", prompt: "When does the next term start and end?" },
  { title: "Visas & travel", prompt: "What does my child need for a student visa?" },
  { title: "Wellbeing", prompt: "What support is there for students' wellbeing?" },
];

/** For alumni: the services graduates ask about most. */
const ALUMNI_SUGGESTIONS = [
  { title: "Recommendations", prompt: "How do I request a recommendation letter?" },
  { title: "Transcripts", prompt: "How do I get my transcript or degree verification?" },
  { title: "Network", prompt: "How do I join the alumni network and platform?" },
  { title: "Opportunities", prompt: "Where can I find jobs and opportunities for alumni?" },
];

/** For staff and faculty: policies, dates and where to send students. */
const STAFF_SUGGESTIONS = [
  { title: "Dates", prompt: "When does the next term start, and when is the assessment board?" },
  { title: "Referrals", prompt: "Where should I refer a student who needs wellbeing support?" },
  { title: "Policies", prompt: "What is the policy on late submissions and extensions?" },
  { title: "Contacts", prompt: "Who handles transcripts and student records?" },
];

/** Fire the companion:suggest event (populates ChatInput). */
const firePrompt = (prompt: string) => {
  window.dispatchEvent(new CustomEvent("companion:suggest", { detail: prompt }));
};

export const ChatMessages = ({
  messages,
  isLoading,
  onEditMessage,
  pageSuggestions = null,
}: ChatMessagesProps) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [trendingTopics, setTrendingTopics] = useState<string[]>([]);
  const { currentUser } = useAuth();
  const firstName = (currentUser?.displayName || "").trim().split(/\s+/)[0];
  const parent = useParent();
  const role = useMyRole();

  useEffect(() => {
    // "end": keep the newest message just above the input. With a full-screen
    // minimum height on the list, a short chat used to scroll down to blank
    // space and hide the question and the progress line above the fold.
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isLoading]);

  // Load trending topics once when in empty state
  useEffect(() => {
    if (messages.length === 0) {
      trendingService.getTrendingTopics(6).then(setTrendingTopics);
    }
  }, [messages.length]);

  const handleFeedback = (
    messageId: string,
    type: "positive" | "negative",
    details?: FeedbackDetails
  ) => {
    const index = messages.findIndex((m) => m.id === messageId);
    const messageData = index >= 0 ? messages[index] : undefined;
    // The question this answer replied to: the person's last message before it.
    const question =
      [...messages.slice(0, Math.max(index, 0))].reverse().find((m) => !m.isAi)?.text || "";
    const answer = messageData?.text || "";

    // Sent to the university (anonymised, insights report) ...
    void sendFeedback({
      question,
      answer,
      rating: type === "positive" ? "up" : "down",
      reason: details?.reason,
      comment: details?.comment,
    });

    // ... and kept on this device for Settings > Recent feedback.
    try {
      const feedback = JSON.parse(localStorage.getItem("FEEDBACK") || "[]");
      feedback.push({
        id: crypto.randomUUID(),
        type,
        userQuery: question,
        message: answer,
        details: details ? [details.reason, details.comment].filter(Boolean).join(": ") : undefined,
        timestamp: new Date().toISOString(),
      });
      localStorage.setItem("FEEDBACK", JSON.stringify(feedback.slice(-200)));
    } catch {
      /* storage unavailable: the university still has it */
    }
  };

  // ── Empty state ───────────────────────────────────────────────────────────
  if (messages.length === 0) {
    // Parents don't see what students are asking.
    const showTrending = !parent && !pageSuggestions && trendingTopics.length > 0;
    const suggestions =
      pageSuggestions?.suggestions ??
      (parent
        ? PARENT_SUGGESTIONS
        : role === "alumni"
        ? ALUMNI_SUGGESTIONS
        : role === "staff"
        ? STAFF_SUGGESTIONS
        : STATIC_SUGGESTIONS);
    const intro =
      pageSuggestions?.intro ??
      (parent
        ? `Ask about ${parent.university}: fees and payments, key dates, visas and travel, accommodation, wellbeing and family events.`
        : role === "alumni"
        ? "Ask about alumni services: recommendation letters, transcripts, jobs and opportunities, events and the alumni network."
        : role === "staff"
        ? "Ask about policies, key dates, and where to refer students for support."
        : "Ask about courses, deadlines, campus services or opportunities at your university.");

    const hour = new Date().getHours();
    const timeGreeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    // Just joined with the parent code: welcome them to the university.
    const justJoined = !!parent && new URLSearchParams(window.location.search).get("joined") === "parent";
    const greeting = justJoined ? `Welcome to ${parent.university}` : timeGreeting;

    return (
      <div className="min-h-[calc(100dvh-260px)] md:min-h-[calc(100vh-200px)] flex flex-col justify-center px-4 md:px-8 py-10 bg-white">
        <div className="max-w-[44rem] w-full mx-auto">
          <h1 className="text-[26px] md:text-[32px] font-semibold text-[#1C1B19] tracking-[-0.02em] leading-tight">
            {greeting}{firstName ? `, ${firstName}` : ""}.
          </h1>
          <p className="mt-2 text-[15px] text-[#6B6862] leading-relaxed">
            {intro}
          </p>
          {parent ? (
            <p className="mt-2 text-[13px] text-[#8C887F] leading-relaxed">
              You joined as a parent or guardian. Answers are about the university in general: Student Companion can't
              see your child's grades, fees, attendance or other records.
            </p>
          ) : null}

          {/* Suggested questions */}
          <div className="mt-8 rounded-xl border border-[#E5E3DE] divide-y divide-[#EDEBE6] overflow-hidden">
            {suggestions.map(({ title, prompt }) => (
              <button
                key={title}
                onClick={() => firePrompt(prompt)}
                className="group w-full flex items-center gap-4 px-4 py-3.5 text-left bg-white hover:bg-[#F7F6F3] transition-colors"
              >
                <span className="hidden sm:block w-32 flex-shrink-0 text-[13px] text-[#8C887F]">{title}</span>
                <span className="flex-1 min-w-0 text-[14px] text-[#262521]">{prompt}</span>
                <ArrowRight className="h-4 w-4 text-[#B5B0A5] group-hover:text-[#1C1B19] group-hover:translate-x-0.5 transition-all flex-shrink-0" />
              </button>
            ))}
          </div>

          {/* What other students are asking */}
          {showTrending && (
            <div className="mt-8">
              <p className="text-[13px] text-[#8C887F] mb-2.5">Popular with students this week</p>
              <div className="flex flex-wrap gap-2">
                {trendingTopics.map((topic) => (
                  <button
                    key={topic}
                    onClick={() => firePrompt(topic)}
                    className="px-3 py-1.5 rounded-lg border border-[#E5E3DE] bg-white text-[13px] text-[#4A4843] hover:border-[#C8C4BA] hover:text-[#1C1B19] transition-colors"
                  >
                    {topic.length > 50 ? topic.slice(0, 50) + "…" : topic}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Message list ──────────────────────────────────────────────────────────
  return (
    <div className="bg-white overflow-x-hidden">
      {messages.map((message, idx) => {
        // Find the user question that preceded this AI message
        const precedingUserMsg =
          message.isAi && idx > 0 && !messages[idx - 1].isAi
            ? messages[idx - 1].text
            : null;

        return (
          <div key={message.id}>
            <ChatMessage
              message={message.text}
              isAi={message.isAi}
              attachments={message.attachments}
              sources={message.sources}
              onEdit={(newText) => onEditMessage(message.id, newText)}
              onFeedback={(type, details) => handleFeedback(message.id, type, details)}
              isLatest={idx === messages.length - 1 && !isLoading}
              pending={idx === messages.length - 1 && isLoading}
              status={message.status}
            />

            {/* Related topic chips — shown below finished AI messages */}
            {message.isAi &&
              message.relatedTopics &&
              message.relatedTopics.length > 0 && (
                <div className="px-4 md:px-8 pb-4">
                <div className="max-w-[44rem] mx-auto">
                  <p className="text-xs font-medium text-[#6B6862] mb-2">Related</p>
                  <div className="flex flex-wrap gap-2">
                    {message.relatedTopics.map((topic) => (
                      <button
                        key={topic}
                        onClick={() => firePrompt(topic)}
                        className="px-3 py-1.5 rounded-lg border border-[#E5E3DE] bg-white text-[13px] text-[#4A4843] hover:border-[#C8C4BA] hover:text-[#1C1B19] transition-colors"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>
                </div>
              )}

            {/* Talk to a person — under the newest answer, when the university has a team */}
            {message.isAi && idx === messages.length - 1 && !isLoading && message.text.trim() && (
              <TalkToAPerson conversation={messages} emphasize={isUnknownResponse(message.text)} />
            )}

            {/* Suggest-an-answer form — shown when bot doesn't know */}
            {message.isAi &&
              isUnknownResponse(message.text) &&
              precedingUserMsg && (
                <div className="px-4 md:px-8 pb-4 max-w-[44rem] mx-auto">
                  <AnswerSuggestionForm questionText={precedingUserMsg} />
                </div>
              )}
          </div>
        );
      })}

      {/* Before the answer's own placeholder exists (it shows the progress itself). */}
      {isLoading && !messages[messages.length - 1]?.isAi && (
        <div className="pt-5 pb-3 px-4 md:px-8 bg-white">
          <div className="max-w-[44rem] mx-auto">
            <div className="flex items-center gap-2 mb-2">
              <img src="/logo-icon.png" alt="" className="h-5 w-5 object-contain" />
              <span className="text-[13px] font-semibold text-[#1C1B19]">Student Companion</span>
            </div>
            <div className="flex items-center gap-1.5 h-6" aria-label="Writing an answer">
              <span className="h-1.5 w-1.5 rounded-full bg-[#9C978C] animate-bounce [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#9C978C] animate-bounce [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#9C978C] animate-bounce" />
            </div>
          </div>
        </div>
      )}
      {/* Room for the input box pinned over the bottom of the page. */}
      <div ref={messagesEndRef} className="scroll-mb-[190px] md:scroll-mb-[150px]" />
    </div>
  );
};
