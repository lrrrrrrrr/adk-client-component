import { useQuery } from '@tanstack/react-query';
import { OpenAIApiService } from '../services/openaiApi';

interface UseAvailableModelsOptions {
  apiUrl: string;
  apiKey?: string;
  enabled?: boolean;
}

interface UseAvailableModelsReturn {
  models: string[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useAvailableModels({
  apiUrl,
  apiKey,
  enabled = true,
}: UseAvailableModelsOptions): UseAvailableModelsReturn {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['openai-models', apiUrl, apiKey],
    queryFn: async () => {
      const service = new OpenAIApiService(apiUrl, apiKey);
      return service.listModels();
    },
    enabled: enabled && !!apiUrl,
    staleTime: 1000 * 60 * 5, // 5 minutes
    retry: 1,
  });

  return {
    models: data || [],
    isLoading,
    error: error ? (error instanceof Error ? error.message : 'Failed to fetch models') : null,
    refetch,
  };
}
