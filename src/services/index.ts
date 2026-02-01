/**
 * API Services - Unified exports
 * 
 * This module exports all API services and provides a factory function
 * for creating the appropriate provider based on configuration.
 */

export { ADKApiService } from './adkApi';
export { OpenAIApiService } from './openaiApi';
export type {
  IChatApiProvider,
  ChatRequestConfig,
  StreamCallback,
  ChatResponse,
  ProviderConfig,
  ChatApiProviderFactory,
} from './types';

import { ADKApiService } from './adkApi';
import { OpenAIApiService } from './openaiApi';
import type { IChatApiProvider, ProviderConfig } from './types';

/**
 * Factory function to create the appropriate API provider
 * 
 * @example
 * ```typescript
 * // ADK Provider
 * const adkProvider = createChatApiProvider('adk', {
 *   baseUrl: 'http://localhost:8000'
 * });
 * 
 * // OpenAI Provider
 * const openaiProvider = createChatApiProvider('openai', {
 *   baseUrl: 'https://api.openai.com/v1',
 *   apiKey: 'sk-...'
 * });
 * 
 * // Ollama Provider (OpenAI-compatible)
 * const ollamaProvider = createChatApiProvider('openai', {
 *   baseUrl: 'http://localhost:11434/v1'
 * });
 * ```
 */
export function createChatApiProvider(
  type: 'adk' | 'openai',
  config: ProviderConfig
): IChatApiProvider {
  switch (type) {
    case 'adk':
      return new ADKApiService(config.baseUrl, config.timeout);
    case 'openai':
      return new OpenAIApiService(config.baseUrl, config.apiKey, config.timeout);
    default:
      throw new Error(`Unknown provider type: ${type}`);
  }
}
