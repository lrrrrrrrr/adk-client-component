import { useCallback, useEffect, useMemo } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useChatStore } from '../store/chatStore';
import { ADKApiService } from '../services/adkApi';
import { OpenAIApiService } from '../services/openaiApi';

export function useChat() {
  const {
    config,
    messages,
    addMessage,
    updateMessage,
    setLoading,
    setStreaming,
    setError,
    setConnected,
  } = useChatStore();

  const adkApiService = useMemo(
    () => new ADKApiService(config.apiBaseUrl),
    [config.apiBaseUrl]
  );

  const openaiApiService = useMemo(
    () => new OpenAIApiService(config.apiBaseUrl, config.apiKey),
    [config.apiBaseUrl, config.apiKey]
  );

  const isOpenAIProvider = config.provider === 'openai';

  // Helper to extract text from ADK events (streaming and non-streaming)
  const extractText = (ev: unknown): string => {
    // Expected schema sample:
    // { content: { parts: [{ text: '...' }], role: 'model' }, partial?: boolean, ... }
    const event = ev as Record<string, unknown>;
    const parts = (event?.content as Record<string, unknown>)?.parts;
    if (Array.isArray(parts)) {
      return parts.map((p) => (p as Record<string, unknown>)?.text ?? '').join('');
    }
    // Fallbacks for alternative shapes
    const dataContent = (event?.data as Record<string, unknown>)?.content;
    if (typeof dataContent === 'string') return dataContent;
    const content = event?.content;
    if (typeof content === 'string') return content;
    return '';
  };

  // Initialize session (ADK only - OpenAI doesn't need sessions)
  const { data: session, isLoading: isSessionLoading, error: _sessionError } = useQuery({
    queryKey: ['session', config.provider, config.appName, config.userId, config.sessionId],
    queryFn: async () => {
      if (isOpenAIProvider) {
        // OpenAI doesn't need sessions - just verify connection
        const isHealthy = await openaiApiService.healthCheck();
        if (!isHealthy) {
          throw new Error('Cannot connect to OpenAI-compatible API');
        }
        return { id: 'openai-session', appName: config.openaiModel || 'gpt-3.5-turbo' };
      }
      try {
        return await adkApiService.getSession(config);
      } catch {
        // If session doesn't exist, create it
        return await adkApiService.createSession(config);
      }
    },
    retry: 2,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Handle session state
  useEffect(() => {
    if (session) {
      setConnected(true);
    } else if (_sessionError) {
      console.error('Session initialization failed:', _sessionError);
      setError(isOpenAIProvider ? 'Failed to connect to OpenAI-compatible API' : 'Failed to connect to ADK server');
      setConnected(false);
    }
  }, [session, _sessionError, setConnected, setError, isOpenAIProvider]);

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async (message: string) => {
      setError(null);
      setLoading(true);
      
      // Add user message immediately
      addMessage({
        role: 'user',
        content: message,
      });

      // Create assistant message placeholder
      const tempMessage = {
        role: 'assistant' as const,
        content: '',
        isStreaming: true,
      };
      addMessage(tempMessage);
      // Retrieve the id of the last message we just added
      const assistantMessageId = useChatStore.getState().messages.at(-1)?.id as string;
      const currentConfig = useChatStore.getState().config;
      const currentMessages = useChatStore.getState().messages.slice(0, -1); // Exclude the placeholder
      const isStreamMode = currentConfig.responseMode === 'stream';
      const useOpenAI = currentConfig.provider === 'openai';

      if (isStreamMode) {
        setStreaming(true);
      }
      
      try {
        let fullResponse = '';
        
        if (useOpenAI) {
          // OpenAI-compatible API
          if (isStreamMode) {
            await openaiApiService.sendMessageStreamingLegacy(
              currentConfig,
              currentMessages.filter(m => m.id !== assistantMessageId),
              message,
              (chunk) => {
                fullResponse += chunk;
                updateMessage(assistantMessageId, {
                  content: fullResponse,
                  isStreaming: true,
                });
              }
            );
          } else {
            fullResponse = await openaiApiService.sendMessageLegacy(
              currentConfig,
              currentMessages.filter(m => m.id !== assistantMessageId),
              message
            );
          }
        } else {
          // ADK API
          if (isStreamMode) {
            await adkApiService.sendMessageStreaming(currentConfig, message, (event) => {
              const chunk = extractText(event);
              if (chunk) {
                fullResponse += chunk;
                updateMessage(assistantMessageId, {
                  content: fullResponse,
                  isStreaming: true,
                });
              }
            });
          } else {
            // Non-streaming: send once, then update the message with the final content
            const events = await adkApiService.sendMessageLegacy(currentConfig, message);
            for (const ev of events) {
              const chunk = extractText(ev);
              if (chunk) fullResponse += chunk;
            }
          }
        }

        // Finalize the message
        updateMessage(assistantMessageId, {
          content: fullResponse || 'No response received',
          isStreaming: false,
        });
        
      } catch (error) {
        console.error('Failed to send message:', error);
        updateMessage(assistantMessageId, {
          content: 'Sorry, I encountered an error processing your message.',
          isStreaming: false,
        });
        setError(error instanceof Error ? error.message : 'Unknown error occurred');
      } finally {
        setLoading(false);
        if (isStreamMode) setStreaming(false);
      }
    },
  });

  // List available apps/models
  const { data: availableApps } = useQuery({
    queryKey: ['apps', config.provider, config.apiBaseUrl],
    queryFn: async () => {
      if (isOpenAIProvider) {
        return openaiApiService.listModels();
      }
      return adkApiService.listApps();
    },
    enabled: !!config.apiBaseUrl,
    staleTime: 1000 * 60 * 10, // 10 minutes
  });

  const sendMessage = useCallback((message: string) => {
    if (message.trim() && !sendMessageMutation.isPending) {
      sendMessageMutation.mutate(message);
    }
  }, [sendMessageMutation]);

  return {
    sendMessage,
    session,
    availableApps,
    isSessionLoading,
    isConnected: !isSessionLoading && !!session,
  };
}
