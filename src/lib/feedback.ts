import { API_URL, authHeader } from "@/config/api";

/**
 * Ratings on answers and suggested answers, sent to the university (backend
 * answer_feedback.py): they show in its insights report, anonymised. Sending
 * never gets in the way of the chat: a failure is ignored.
 */
export type FeedbackReason = "wrong" | "outdated" | "not_what_i_asked" | "no_contact" | "too_long" | "other";

export const FEEDBACK_REASONS: { id: FeedbackReason; label: string }[] = [
  { id: "wrong", label: "Wrong or inaccurate" },
  { id: "outdated", label: "Out of date" },
  { id: "not_what_i_asked", label: "Didn't answer my question" },
  { id: "no_contact", label: "Couldn't find who to contact" },
  { id: "too_long", label: "Too long or unclear" },
  { id: "other", label: "Something else" },
];

export type FeedbackDetails = { reason?: FeedbackReason; comment?: string };

export async function sendFeedback(input: {
  question: string;
  answer: string;
  rating: "up" | "down";
  reason?: FeedbackReason;
  comment?: string;
}): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({
        question: input.question.slice(0, 4000),
        answer: input.answer.slice(0, 20000),
        rating: input.rating,
        reason: input.reason ?? null,
        comment: input.comment?.trim() ? input.comment.trim().slice(0, 2000) : null,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendSuggestion(question: string, suggestion: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/api/answer-suggestions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({ question: question.slice(0, 4000), suggestion: suggestion.trim().slice(0, 4000) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
