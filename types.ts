
export interface Session {
  session_id: string;
  filename?: string;
  created_at?: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface AskRequest {
  session_id: string;
  question: string;
  k: number;
}

export interface AskResponse {
  answer: string;
  context?: string[];
}

export interface UploadResponse {
  session_id: string;
  filename: string;
  message: string;
}
