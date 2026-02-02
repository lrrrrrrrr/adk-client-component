export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

export interface Session {
  id: string;
  appName: string;
  userId: string;
  state: Record<string, unknown>;
  events: unknown[];
  lastUpdateTime: number;
}

export type ApiProvider = 'adk' | 'openai';

export interface ChatConfig {
  appName: string;
  userId: string;
  sessionId: string;
  apiBaseUrl: string;
  responseMode: ResponseMode;
  title?: string;
  emoji?: string;
  showSettings?: boolean;
  enableVoiceInput?: boolean;
  floatingButtonIcon?: 'default' | 'emoji' | string;
  floatingButtonColor?: string;
  apiKey?: string;
  // Provider selection
  provider: ApiProvider;
  // OpenAI-compatible settings
  openaiModel?: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

export type ChatMode = 'fullscreen' | 'widget';

export interface ChatState {
  messages: Message[];
  isLoading: boolean;
  isStreaming: boolean;
  error: string | null;
  mode: ChatMode;
  isConnected: boolean;
  isOpen: boolean;
  config: ChatConfig;
}

export interface ADKRunRequest {
  app_name: string;
  user_id: string;
  session_id: string;
  new_message: {
    role: 'user';
    parts: Array<{ text: string }>;
  };
  streaming?: boolean;
}

export type ResponseMode = 'stream' | 'standard';

export interface ADKEvent {
  type: string;
  data: unknown;
  timestamp: number;
  content?: {
    parts?: Array<{ text?: string }>;
    role?: string;
  };
  partial?: boolean;
}
