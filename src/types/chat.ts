
export interface MessageSource {
  title: string;
  source?: string;
  url?: string;
}

export interface Message {
  id: string;
  text: string;
  isAi: boolean;
  timestamp: number;
  attachments?: Array<{
    type: 'image' | 'file';
    url: string;
    name: string;
  }>;
  /** Citations for AI answers: knowledge-base links or Gmail deep links. */
  sources?: MessageSource[];
  /** Related topic chips shown below an AI response. */
  relatedTopics?: string[];
  /** While an answer is being prepared: what the Companion is doing. */
  status?: string;
}

export interface Conversation {
  id: string;
  title: string;
  /** A name the student gave the chat; shown instead of its first question. */
  customTitle?: string;
  messages: Message[];
  timestamp: number;
  createdAt?: Date;
  updatedAt?: Date;
}
