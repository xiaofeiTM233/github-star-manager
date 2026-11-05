import { describe, expect, it } from 'vitest';
import { formatCount, formatDate, maskToken } from '../lib/format';

describe('formatDate', () => {
  it('ISO 转本地 YYYY-MM-DD', () => {
    expect(formatDate('2026-01-05T10:00:00Z')).toBe('2026-01-05');
  });

  it('空值与非法值返回空串', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
    expect(formatDate('not-a-date')).toBe('');
  });
});

describe('formatCount', () => {
  it('千位以下原样展示', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
  });

  it('千位以上压缩成 k', () => {
    expect(formatCount(1000)).toBe('1.0k');
    expect(formatCount(1234)).toBe('1.2k');
    expect(formatCount(12345)).toBe('12k');
    expect(formatCount(123456)).toBe('123k');
  });

  it('非法数字兜底为 0', () => {
    expect(formatCount(Number.NaN)).toBe('0');
    expect(formatCount(-1)).toBe('0');
  });
});

describe('maskToken', () => {
  it('保留首尾各 4 位', () => {
    expect(maskToken('ghp_1234567890abcdef')).toBe('ghp_••••cdef');
  });

  it('太短的 Token 全部遮掉', () => {
    expect(maskToken('abc')).toBe('••••');
    expect(maskToken('12345678')).toBe('••••');
  });

  it('空值返回空串', () => {
    expect(maskToken('   ')).toBe('');
  });
});