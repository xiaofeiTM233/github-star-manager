const pad = (value: number): string => String(value).padStart(2, '0');

/** ISO -> YYYY-MM-DD；解析失败返回空串，交给调用方决定是否渲染 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 1234 -> 1.2k，避免卡片上的数字撑开布局 */
export function formatCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value < 1000) return String(value);
  return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
}

/** Token 只展示首尾各 4 位，既能核对是哪一个又不会整串暴露 */
export function maskToken(token: string): string {
  const value = token.trim();
  if (!value) return '';
  if (value.length <= 8) return '••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}