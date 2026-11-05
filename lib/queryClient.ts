import { QueryClient } from '@tanstack/react-query';
import { isTransientError } from './github/errors';

/**
 * dashboard 与 popup 共用同一套缓存策略：
 * - 只对 5xx / 网络类瞬时错误自动重试，权限与 Token 错误立即暴露给用户
 * - 不随窗口焦点刷新，避免后台标签页反复打 GitHub 配额
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        staleTime: 60_000,
        retry: (failureCount, error) => isTransientError(error) && failureCount < 3,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
      mutations: { retry: false },
    },
  });
}