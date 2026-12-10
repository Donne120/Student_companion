import { Message, MessageSource } from "@/types/chat";
import { getEmbedPage } from "@/lib/embedPage";
import { API_URL, fetchWithTimeout, authHeader } from "@/config/api";

// Phase 2: hits the Claude + RAG endpoint on the HF backend.
// To revert to the legacy alu_brain + Groq fallback, change this back to `/api/chat`.
const CHAT_ENDPOINT = `${API_URL}/api/chat/claude`;
const CHAT_STREAM_ENDPOINT = `${API_URL}/api/chat/claude/stream`;

/** In the mini chat on a partner site: which page it was opened from. */
const pageField = () => {
  const page = getEmbedPage();
  return page ? { page } : {};
};
const HEALTH_CACHE_MS = 30_000;

/** A file attached to a question, as the backend expects it (base64 data). */
export type AttachmentPayload = { name: string; media_type: string; data: string };

/** The backend's message for a rejected request (e.g. a file it can't read). */
const errorDetail = async (res: Response, fallback: string): Promise<string> => {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    /* not JSON */
  }
  return fallback;
};

/** The daily question limit was reached (backend usage_limits.py): an Error
 * the caller shows as the answer, not as a failure. */
const usageLimitError = async (res: Response): Promise<Error | null> => {
  if (res.status !== 429) return null;
  try {
    const data = await res.clone().json();
    if (data?.detail?.code === "usage_limit" && typeof data.detail.message === "string") {
      return Object.assign(new Error(data.detail.message), { final: true, usageLimit: true });
    }
  } catch {
    /* not JSON */
  }
  return null;
};

export type StreamCallbacks = {
  onChunk: (text: string) => void;
  onSources?: (sources: MessageSource[]) => void;
  /** What the backend is doing before the first words ("Writing your answer"). */
  onStatus?: (text: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
  /** The student's daily question limit is used up; `message` explains when it resets. */
  onLimit?: (message: string) => void;
};

type Personality = {
  name?: string;
  traits?: string[];
  tone?: string;
  [key: string]: unknown;
};

type HealthCache = { status: boolean | null; timestamp: number };

const healthCache: HealthCache = { status: null, timestamp: 0 };

const isBackendAvailable = async (): Promise<boolean> => {
  const now = Date.now();
  if (healthCache.status !== null && now - healthCache.timestamp < HEALTH_CACHE_MS) {
    return healthCache.status;
  }
  try {
    const res = await fetchWithTimeout(API_URL, { method: "GET" }, 5000);
    healthCache.status = res.ok;
  } catch (error) {
    console.error("Backend health check failed:", error);
    healthCache.status = false;
  }
  healthCache.timestamp = now;
  return healthCache.status;
};

const getResponseFromBackend = async (
  query: string,
  conversationHistory: Message[],
  options: { personality?: Personality } = {},
  attachments: AttachmentPayload[] = []
): Promise<{ text: string; sources: MessageSource[] }> => {
  const history = conversationHistory.map((message) => ({
    role: message.isAi ? "assistant" : "user",
    content: message.text,
  }));

  const res = await fetchWithTimeout(
    CHAT_ENDPOINT,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({ message: query, history, options, attachments, ...pageField() }),
    },
    attachments.length ? 90_000 : 30_000
  );

  const limit = await usageLimitError(res);
  if (limit) throw limit;
  if (!res.ok) {
    throw new Error(
      res.status === 400 ? await errorDetail(res, "That file could not be read.") : `Backend response error: ${res.status}`
    );
  }

  const data = await res.json();
  return {
    text: data.response || "No response from backend",
    sources: Array.isArray(data.sources) ? data.sources : [],
  };
};

/**
 * Stream a response from the Claude endpoint. Resolves with the full
 * accumulated text once the stream completes. Falls back to a non-streaming
 * request if anything goes wrong mid-stream so the caller always gets a
 * usable string.
 */
const streamResponseFromBackend = async (
  query: string,
  conversationHistory: Message[],
  callbacks: StreamCallbacks,
  attachments: AttachmentPayload[] = []
): Promise<string> => {
  const history = conversationHistory.map((message) => ({
    role: message.isAi ? "assistant" : "user",
    content: message.text,
  }));

  const res = await fetch(CHAT_STREAM_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(await authHeader()),
    },
    body: JSON.stringify({ message: query, history, attachments, ...pageField() }),
  });

  if (res.status === 400) {
    // A file the backend can't read: retrying without streaming won't help.
    throw Object.assign(new Error(await errorDetail(res, "That file could not be read.")), { final: true });
  }
  if (res.status === 422) {
    // The request itself was refused (usually a message over the length
    // limit): the non-streaming route would refuse it too.
    throw Object.assign(
      new Error("That message is too long to send. Shorten it, or save it as a file and attach it."),
      { final: true }
    );
  }
  const limit = await usageLimitError(res);
  if (limit) throw limit;
  if (!res.ok || !res.body) {
    throw new Error(`Stream request failed: ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let streamErrorMessage: string | null = null;

  // SSE frames are separated by "\n\n". We accumulate raw bytes and split.
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let separator: number;
    while ((separator = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      if (!frame.startsWith("data:")) continue;

      const payload = frame.slice(5).trim();
      if (!payload) continue;

      try {
        const event = JSON.parse(payload);
        if (event.type === "chunk" && typeof event.text === "string") {
          accumulated += event.text;
          callbacks.onChunk(event.text);
        } else if (event.type === "sources" && Array.isArray(event.sources)) {
          callbacks.onSources?.(event.sources);
        } else if (event.type === "status" && typeof event.text === "string") {
          callbacks.onStatus?.(event.text);
        } else if (event.type === "done") {
          callbacks.onDone?.();
        } else if (event.type === "error") {
          streamErrorMessage = event.message ?? "Stream error";
        }
      } catch (e) {
        console.warn("Bad SSE frame", payload, e);
      }
    }
  }

  // Throw if the stream signaled an error OR ended without any text — the
  // outer streamResponse() catches this and retries via the non-streaming
  // endpoint, which falls back to Groq server-side.
  if (streamErrorMessage || !accumulated) {
    throw new Error(streamErrorMessage ?? "Stream ended with no content");
  }

  return accumulated;
};

export const aiService = {
  async generateResponse(
    query: string,
    conversationHistory: Message[] = [],
    options: { personality?: Personality } = {}
  ): Promise<string> {
    if (!(await isBackendAvailable())) {
      throw new Error("Backend service is currently unavailable");
    }
    try {
      return (await getResponseFromBackend(query, conversationHistory, options)).text;
    } catch (error) {
      console.error("Error generating response:", error);
      return "I'm sorry, I'm having trouble connecting to the knowledge base right now. Please try again later.";
    }
  },

  /**
   * Streaming version of generateResponse. Calls onChunk for each text
   * piece as it arrives. Resolves with the full accumulated text.
   *
   * If streaming fails for any reason, falls back to the non-streaming
   * endpoint and delivers the whole answer in a single onChunk call so
   * the UI doesn't need separate failure handling.
   */
  async streamResponse(
    query: string,
    conversationHistory: Message[] = [],
    callbacks: StreamCallbacks,
    attachments: AttachmentPayload[] = []
  ): Promise<string> {
    try {
      return await streamResponseFromBackend(query, conversationHistory, callbacks, attachments);
    } catch (error) {
      if ((error as { usageLimit?: boolean })?.usageLimit) {
        callbacks.onLimit?.((error as Error).message);
        return "";
      }
      if ((error as { final?: boolean })?.final) {
        callbacks.onError?.((error as Error).message);
        return "";
      }
      console.warn("Stream failed, falling back to non-streaming:", error);
      try {
        const full = await getResponseFromBackend(query, conversationHistory, {}, attachments);
        if (full.sources.length) callbacks.onSources?.(full.sources);
        callbacks.onChunk(full.text);
        callbacks.onDone?.();
        return full.text;
      } catch (fallbackError) {
        if ((fallbackError as { usageLimit?: boolean })?.usageLimit) {
          callbacks.onLimit?.((fallbackError as Error).message);
          return "";
        }
        const message =
          fallbackError instanceof Error
            ? fallbackError.message
            : "Unable to reach the Companion right now.";
        callbacks.onError?.(message);
        return "";
      }
    }
  },

  isBackendAvailable,

  async getBackendStatus(): Promise<{ status: "online" | "offline"; message: string }> {
    const available = await isBackendAvailable();
    return {
      status: available ? "online" : "offline",
      message: available ? "Knowledge base connected" : "Knowledge base unavailable",
    };
  },

  async getNypthoStatus(): Promise<{
    ready: boolean;
    learning: { observation_count: number; learning_rate: number };
  }> {
    try {
      const res = await fetchWithTimeout(`${API_URL}/nyptho/status`, { method: "GET" }, 2000);
      if (!res.ok) return { ready: false, learning: { observation_count: 0, learning_rate: 0 } };
      const data = await res.json();
      return {
        ready: !!data.ready,
        learning: data.learning || { observation_count: 0, learning_rate: 0 },
      };
    } catch (error) {
      console.error("Error getting Nyptho status:", error);
      return { ready: false, learning: { observation_count: 0, learning_rate: 0 } };
    }
  },
};
