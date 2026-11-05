import type { ClientError } from 'graphql-request';
import { describe, expect, it } from 'vitest';
import { MissingTokenError } from '../lib/github/client';
import {
  describeError,
  formatError,
  isTransientError,
} from '../lib/github/errors';

interface FakeOptions {
  message?: string;
  headers?: Record<string, string>;
  errors?: Array<{ message: string; type?: string }>;
}

/** 伪造 graphql-request 的 ClientError：errors.ts 只依赖 response.status/headers/errors */
function clientError(status: number, options: FakeOptions = {}): ClientError {
  const error = new Error(options.message ?? `HTTP ${status}`);
  Object.assign(error, {
    response: {
      status,
      headers: new Headers(options.headers ?? {}),
      errors: options.errors ?? [],
      data: undefined,
      body: '',
    },
  });
  return error as unknown as ClientError;
}

describe('describeError', () => {
  it('未配置 Token 时归为 no-token 并给设置建议', () => {
    const info = describeError(new MissingTokenError());
    expect(info.kind).toBe('no-token');
    expect(info.retryable).toBe(false);
    expect(info.hint).toContain('Token');
  });

  it('401 归为 auth', () => {
    expect(describeError(clientError(401)).kind).toBe('auth');
  });

  it('403 + 配额为 0 归为 rate-limit，并带恢复时间', () => {
    const reset = Math.floor(Date.now() / 1000) + 3600;
    const info = describeError(
      clientError(403, { headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } }),
    );
    expect(info.kind).toBe('rate-limit');
    expect(info.hint).toContain('恢复');
  });

  it('403 且 GraphQL 标记 RATE_LIMITED 同样归为 rate-limit', () => {
    const info = describeError(
      clientError(403, { errors: [{ message: 'nope', type: 'RATE_LIMITED' }] }),
    );
    expect(info.kind).toBe('rate-limit');
  });

  it('普通 403 归为 scope', () => {
    expect(describeError(clientError(403)).kind).toBe('scope');
  });

  it('404 / 422 / 502 / 500 分类正确，5xx 可重试', () => {
    expect(describeError(clientError(404)).kind).toBe('not-found');

    const validation = describeError(clientError(422, { message: 'Name has already been taken' }));
    expect(validation.kind).toBe('validation');
    expect(validation.hint).toContain('Name has already been taken');

    const bad = describeError(clientError(502));
    expect(bad.kind).toBe('server');
    expect(bad.retryable).toBe(true);

    expect(describeError(clientError(500)).retryable).toBe(true);
  });

  it('HTTP 200 但 GraphQL 返回 errors 时归为 graphql', () => {
    const info = describeError(
      clientError(200, { errors: [{ message: 'Could not resolve to a UserList' }] }),
    );
    expect(info.kind).toBe('graphql');
    expect(info.title).toContain('Could not resolve');
  });

  it('网络失败（status 0 / TypeError）归为 network 且可重试', () => {
    expect(describeError(clientError(0)).kind).toBe('network');
    expect(describeError(new TypeError('Failed to fetch'))).toMatchObject({
      kind: 'network',
      retryable: true,
    });
  });

  it('未知错误保留原始信息', () => {
    expect(describeError(new Error('boom')).title).toBe('boom');
  });
});

describe('formatError / isTransientError', () => {
  it('formatError 用 · 拼接结论与建议', () => {
    expect(formatError(clientError(401))).toContain(' · ');
  });

  it('只有 5xx 与网络错误算瞬时错误', () => {
    expect(isTransientError(clientError(500))).toBe(true);
    expect(isTransientError(clientError(502))).toBe(true);
    expect(isTransientError(clientError(0))).toBe(true);
    expect(isTransientError(clientError(401))).toBe(false);
    expect(isTransientError(clientError(403))).toBe(false);
    expect(isTransientError(new Error('x'))).toBe(false);
  });
});