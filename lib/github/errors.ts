import type { ClientError } from 'graphql-request';
import { MissingTokenError } from './client';

export type GhErrorKind =
  | 'no-token'
  | 'auth'
  | 'scope'
  | 'rate-limit'
  | 'not-found'
  | 'validation'
  | 'server'
  | 'network'
  | 'graphql'
  | 'unknown';

export interface GhErrorInfo {
  kind: GhErrorKind;
  /** 面向用户的一句话结论 */
  title: string;
  /** 可执行建议；没有可说的就不给 */
  hint?: string;
  /** 是否值得原样重试（5xx / 网络） */
  retryable: boolean;
}

const TOKEN_HELP =
  '设置页填入 Personal Access Token（classic 勾 repo + user，或细粒度勾 Starring 读写）后会自动重试';

function isClientError(value: unknown): value is ClientError {
  if (typeof value !== 'object' || value === null) return false;
  const response = (value as { response?: unknown }).response;
  return !!response && typeof (response as { status?: unknown }).status === 'number';
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function headerOf(error: ClientError, name: string): string | null {
  try {
    return error.response.headers?.get?.(name) ?? null;
  } catch {
    return null;
  }
}

function rateLimitResetLabel(error: ClientError): string | undefined {
  const raw = headerOf(error, 'x-ratelimit-reset');
  if (!raw) return undefined;
  const epochSeconds = Number(raw);
  if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) return undefined;
  return new Date(epochSeconds * 1000).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isRateLimited(error: ClientError): boolean {
  const gqlErrors = error.response.errors ?? [];
  if (gqlErrors.some((e) => (e as { type?: string }).type === 'RATE_LIMITED')) return true;
  if (headerOf(error, 'x-ratelimit-remaining') === '0') return true;
  const text = [error.message, ...gqlErrors.map((e) => e.message)].join(' ');
  return /rate limit|abuse detection/i.test(text);
}

/**
 * 把 GitHub GraphQL 的错误翻译成「发生了什么 + 该做什么」。
 * 原始 message 只作为兜底，不直接当作结论展示 —— 用户看不懂 `Something went wrong`。
 */
export function describeError(error: unknown): GhErrorInfo {
  if (error instanceof MissingTokenError) {
    return { kind: 'no-token', title: '未配置 GitHub Token', hint: TOKEN_HELP, retryable: false };
  }

  if (!isClientError(error)) {
    if (error instanceof TypeError) {
      return {
        kind: 'network',
        title: '网络请求失败',
        hint: '检查网络或代理后重试；扩展需要访问 api.github.com',
        retryable: true,
      };
    }
    return { kind: 'unknown', title: messageOf(error) || '未知错误', retryable: false };
  }

  const status = error.response.status;
  const gqlErrors = error.response.errors ?? [];
  const rawMessage = gqlErrors.map((e) => e.message).join('；') || messageOf(error);
  const window = rateLimitResetLabel(error);

  if (status === 0) {
    return {
      kind: 'network',
      title: '无法连接 GitHub',
      hint: '检查网络或代理后重试',
      retryable: true,
    };
  }

  if (isRateLimited(error)) {
    return {
      kind: 'rate-limit',
      title: '请求配额已用尽',
      hint: window ? `将于 ${window} 恢复，期间无法读写` : '请稍后重试',
      retryable: false,
    };
  }

  if (status === 401) {
    return {
      kind: 'auth',
      title: 'Token 无效或已过期',
      hint: '到设置页重新填入 Token',
      retryable: false,
    };
  }

  if (status === 403) {
    return {
      kind: 'scope',
      title: 'Token 权限不足',
      hint: 'Lists 相关接口需要 classic Token 的 repo + user scope，或细粒度 Token 的 Starring 读写权限',
      retryable: false,
    };
  }

  if (status === 404) {
    return {
      kind: 'not-found',
      title: '目标不存在或不可见',
      hint: '列表可能已被删除，或 Token 无权访问',
      retryable: false,
    };
  }

  if (status === 422) {
    return {
      kind: 'validation',
      title: '请求参数被 GitHub 拒绝',
      hint: rawMessage,
      retryable: false,
    };
  }

  if (status === 502) {
    return {
      kind: 'server',
      title: 'GitHub 网关错误（502）',
      hint: '可能是 GitHub 临时故障，稍后重试；细粒度 Token 漏勾 Starring 读写也会报这个错',
      retryable: true,
    };
  }

  if (status >= 500) {
    return {
      kind: 'server',
      title: `GitHub 服务异常（${status}）`,
      hint: '属于临时故障，稍后重试',
      retryable: true,
    };
  }

  if (status >= 200 && status < 300) {
    // HTTP 成功但 GraphQL 返回 errors：业务层校验失败，重试无意义
    return { kind: 'graphql', title: rawMessage || 'GraphQL 请求被拒绝', retryable: false };
  }

  return {
    kind: 'unknown',
    title: rawMessage || `请求失败（${status}）`,
    retryable: false,
  };
}

/** 单行拼接，用于日志、按钮 title 等紧凑位置 */
export function formatError(error: unknown): string {
  const info = describeError(error);
  return info.hint ? `${info.title} · ${info.hint}` : info.title;
}

/** 5xx 网关类错误属于瞬时故障，可安全重试 */
export function isTransientError(error: unknown): boolean {
  if (!isClientError(error)) return false;
  const status = error.response.status;
  return status >= 500 || status === 0;
}