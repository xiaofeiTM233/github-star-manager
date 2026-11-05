import { storage } from 'wxt/utils/storage';

/**
 * 存储键统一加 `ghsm` 前缀，避免与其它扩展/页面争用 `githubToken` 这类通用键名。
 * 旧版本写在 `local:githubToken`，读取时自动迁移。
 */
export const tokenItem = storage.defineItem<string>('local:ghsmToken', { fallback: '' });
const legacyTokenItem = storage.defineItem<string>('local:githubToken', { fallback: '' });

export async function loadToken(): Promise<string> {
  const current = await tokenItem.getValue();
  if (current) return current;

  const legacy = await legacyTokenItem.getValue();
  if (!legacy) return '';

  await tokenItem.setValue(legacy);
  await legacyTokenItem.removeValue();
  return legacy;
}

export async function saveToken(value: string): Promise<void> {
  const trimmed = value.trim();
  if (trimmed) {
    await tokenItem.setValue(trimmed);
  } else {
    await tokenItem.removeValue();
  }
  // 迁移期间两处可能并存，写新键后清掉旧键，避免下次启动再读回旧值
  if (await legacyTokenItem.getValue()) await legacyTokenItem.removeValue();
}

export interface MembershipCache {
  savedAt: number;
  /** listId -> 该列表包含的仓库 node id */
  lists: Record<string, string[]>;
}

/**
 * 列表归属快照。`updateUserListsForItem` 是全量覆盖语义，归类前必须知道仓库完整的归属集合，
 * 因此这份缓存的用途是「冷启动立即可交互」，而不是替代服务端读取：默认 10 分钟后过期重取。
 */
export const membershipItem = storage.defineItem<MembershipCache>('local:ghsmMembership', {
  fallback: { savedAt: 0, lists: {} },
});