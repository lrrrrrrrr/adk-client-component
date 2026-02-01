/**
 * Common types and interfaces for API providers
 * Uses Strategy Pattern to abstract different API implementations
 */

import type { Message } from '../types';

/**
 * Configuration for chat requests
 */
export interface ChatRequestConfig {
  messages: Message[];
  // ADK-specific
  appName?: string;
  userId?: string;
  sessionId?: string;
  // OpenAI-specific
  model?: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

/**
 * Streaming callback for real-time responses
 */
export type StreamCallback = (chunk: string, done: boolean) => void;

/**
 * Response from a chat request
 */
export interface ChatResponse {
  content: string;
  role: 'assistant';
}

/**
 * Common interface for all chat API providers
 * Implements Strategy Pattern for interchangeable API backends
 */
export interface IChatApiProvider {
  /**
   * Unique identifier for this provider
   */
  readonly providerType: 'adk' | 'openai';

  /**
   * Send a message and get a complete response
   */
  sendMessage(config: ChatRequestConfig): Promise<ChatResponse>;

  /**
   * Send a message with streaming response
   */
  sendMessageStream(
    config: ChatRequestConfig,
    onChunk: StreamCallback
  ): Promise<void>;

  /**
   * Check if the API is reachable
   */
  healthCheck(): Promise<boolean>;

  /**
   * List available models/agents
   */
  listAvailable(): Promise<string[]>;

  /**
   * Cancel any pending requests
   */
  cancelRequests(): void;
}

/**
 * Factory function type for creating providers
 */
export type ChatApiProviderFactory = (config: ProviderConfig) => IChatApiProvider;

/**
 * Configuration for provider instantiation
 */
export interface ProviderConfig {
  baseUrl: string;
  apiKey?: string;
  timeout?: number;
}
