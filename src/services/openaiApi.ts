import type { ChatConfig, Message } from '../types';
import type { IChatApiProvider, ChatRequestConfig, StreamCallback, ChatResponse } from './types';

export interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenAIChatCompletionRequest {
  model: string;
  messages: OpenAIMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
}

export interface OpenAIChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: OpenAIMessage;
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface OpenAIStreamChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string;
    };
    finish_reason: string | null;
  }>;
}

/**
 * OpenAI-Compatible API Service
 * 
 * Implements the IChatApiProvider interface for OpenAI and compatible APIs.
 * Works with: OpenAI, Ollama, LM Studio, vLLM, LocalAI, Together AI, Groq, etc.
 * 
 * @example
 * ```typescript
 * // OpenAI
 * const openai = new OpenAIApiService(
 *   'https://api.openai.com/v1',
 *   'sk-your-api-key'
 * );
 * 
 * // Ollama (local, no API key needed)
 * const ollama = new OpenAIApiService(
 *   'http://localhost:11434/v1'
 * );
 * 
 * // LM Studio (local, no API key needed)
 * const lmstudio = new OpenAIApiService(
 *   'http://localhost:1234/v1'
 * );
 * 
 * // Send a message
 * const response = await openai.sendMessage({
 *   messages: [{ role: 'user', content: 'Hello!' }],
 *   model: 'gpt-4',
 *   systemPrompt: 'You are a helpful assistant.',
 *   temperature: 0.7
 * });
 * ```
 */
export class OpenAIApiService implements IChatApiProvider {
  public readonly providerType = 'openai' as const;
  private baseUrl: string;
  private apiKey: string;
  private timeout: number;
  private abortControllers: Map<string, AbortController>;

  constructor(
    baseUrl: string = 'http://localhost:11434/v1',
    apiKey: string = '',
    timeout: number = 60000
  ) {
    // Ensure baseUrl ends properly for OpenAI-compatible endpoints
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.timeout = timeout;
    this.abortControllers = new Map();
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    return headers;
  }

  /**
   * Convert internal messages to OpenAI format
   */
  private convertToOpenAIMessages(
    messages: Message[],
    systemPrompt?: string
  ): OpenAIMessage[] {
    const openaiMessages: OpenAIMessage[] = [];

    if (systemPrompt) {
      openaiMessages.push({
        role: 'system',
        content: systemPrompt,
      });
    }

    for (const msg of messages) {
      openaiMessages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content,
      });
    }

    return openaiMessages;
  }

  /**
   * Cancel all pending requests
   */
  public cancelAllRequests(): void {
    this.abortControllers.forEach(controller => controller.abort());
    this.abortControllers.clear();
  }

  /**
   * IChatApiProvider implementation - Cancel requests
   */
  public cancelRequests(): void {
    this.cancelAllRequests();
  }

  /**
   * IChatApiProvider implementation - List available models
   */
  public async listAvailable(): Promise<string[]> {
    return this.listModels();
  }

  /**
   * IChatApiProvider implementation - Send message (non-streaming)
   */
  public async sendMessage(config: ChatRequestConfig): Promise<ChatResponse> {
    const controller = new AbortController();
    const requestId = crypto.randomUUID();
    this.abortControllers.set(requestId, controller);

    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const request: OpenAIChatCompletionRequest = {
        model: config.model || 'gpt-3.5-turbo',
        messages: this.convertToOpenAIMessages(config.messages, config.systemPrompt),
        stream: false,
      };
      if (config.temperature !== undefined) {
        request.temperature = config.temperature;
      }
      if (config.maxTokens !== undefined) {
        request.max_tokens = config.maxTokens;
      }

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorData.message || errorMessage;
        } catch {
          // Ignore JSON parse errors
        }
        throw new Error(errorMessage);
      }

      const data: OpenAIChatCompletionResponse = await response.json();

      if (!data.choices || data.choices.length === 0) {
        throw new Error('No response from model');
      }

      return {
        content: data.choices[0].message.content,
        role: 'assistant',
      };
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Request timeout');
      }

      throw error;
    } finally {
      this.abortControllers.delete(requestId);
    }
  }

  /**
   * IChatApiProvider implementation - Send message with streaming
   */
  public async sendMessageStream(
    config: ChatRequestConfig,
    onChunk: StreamCallback
  ): Promise<void> {
    const controller = new AbortController();
    const requestId = crypto.randomUUID();
    this.abortControllers.set(requestId, controller);

    try {
      const request: OpenAIChatCompletionRequest = {
        model: config.model || 'gpt-3.5-turbo',
        messages: this.convertToOpenAIMessages(config.messages, config.systemPrompt),
        stream: true,
      };
      if (config.temperature !== undefined) {
        request.temperature = config.temperature;
      }
      if (config.maxTokens !== undefined) {
        request.max_tokens = config.maxTokens;
      }

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorData.message || errorMessage;
        } catch {
          // Ignore JSON parse errors
        }
        throw new Error(errorMessage);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Failed to get response reader');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;

            const data = trimmedLine.slice(6);
            if (data === '[DONE]') {
              onChunk('', true);
              return;
            }

            try {
              const chunk: OpenAIStreamChunk = JSON.parse(data);
              const content = chunk.choices?.[0]?.delta?.content;
              if (content) {
                onChunk(content, false);
              }
            } catch {
              // Skip malformed chunks
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
      onChunk('', true);
    } finally {
      this.abortControllers.delete(requestId);
    }
  }

  /**
   * Legacy method - Send a chat completion request (non-streaming)
   * @deprecated Use sendMessage(ChatRequestConfig) instead
   */
  async sendMessageLegacy(
    config: ChatConfig,
    messages: Message[],
    userMessage: string
  ): Promise<string> {
    const controller = new AbortController();
    const requestId = crypto.randomUUID();
    this.abortControllers.set(requestId, controller);

    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const allMessages = [
        ...messages,
        { id: 'temp', role: 'user' as const, content: userMessage, timestamp: new Date() },
      ];

      const request: OpenAIChatCompletionRequest = {
        model: config.openaiModel || 'gpt-3.5-turbo',
        messages: this.convertToOpenAIMessages(allMessages, config.systemPrompt),
        stream: false,
      };
      if (config.temperature !== undefined) {
        request.temperature = config.temperature;
      }
      if (config.maxTokens !== undefined) {
        request.max_tokens = config.maxTokens;
      }

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorData.message || errorMessage;
        } catch {
          // Ignore JSON parse errors
        }
        throw new Error(errorMessage);
      }

      const data: OpenAIChatCompletionResponse = await response.json();

      if (!data.choices || data.choices.length === 0) {
        throw new Error('No response from model');
      }

      return data.choices[0].message.content;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Request timeout');
      }

      throw error;
    } finally {
      this.abortControllers.delete(requestId);
    }
  }

  /**
   * Legacy method - Send a streaming chat completion request
   * @deprecated Use sendMessageStream(ChatRequestConfig, StreamCallback) instead
   */
  async sendMessageStreamingLegacy(
    config: ChatConfig,
    messages: Message[],
    userMessage: string,
    onChunk: (chunk: string) => void,
    onError?: (error: Error) => void
  ): Promise<void> {
    const controller = new AbortController();
    const requestId = crypto.randomUUID();
    this.abortControllers.set(requestId, controller);

    try {
      const allMessages = [
        ...messages,
        { id: 'temp', role: 'user' as const, content: userMessage, timestamp: new Date() },
      ];

      const request: OpenAIChatCompletionRequest = {
        model: config.openaiModel || 'gpt-3.5-turbo',
        messages: this.convertToOpenAIMessages(allMessages, config.systemPrompt),
        stream: true,
      };
      if (config.temperature !== undefined) {
        request.temperature = config.temperature;
      }
      if (config.maxTokens !== undefined) {
        request.max_tokens = config.maxTokens;
      }

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorData.message || errorMessage;
        } catch {
          // Ignore JSON parse errors
        }
        throw new Error(errorMessage);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Failed to get response reader');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;

            const data = trimmedLine.slice(6);
            if (data === '[DONE]') {
              return;
            }

            try {
              const chunk: OpenAIStreamChunk = JSON.parse(data);
              const content = chunk.choices?.[0]?.delta?.content;
              if (content) {
                onChunk(content);
              }
            } catch {
              // Skip malformed chunks
              console.warn('Failed to parse SSE chunk:', data);
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          return; // Cancelled, not an error
        }
        if (onError) {
          onError(error);
        }
      }
      throw error;
    } finally {
      this.abortControllers.delete(requestId);
    }
  }

  /**
   * List available models (OpenAI-compatible endpoint)
   */
  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.getHeaders(),
      });

      if (!response.ok) {
        return [];
      }

      const data = await response.json();

      if (Array.isArray(data.data)) {
        return data.data.map((model: { id: string }) => model.id);
      }

      return [];
    } catch {
      return [];
    }
  }

  /**
   * Health check - try to list models
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.getHeaders(),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}
