import type { ListMembership, RepoSummary, StarredRepo } from './github/types';
import type { MembershipCache } from './storage';

/** listId -> repoIds 展开成 repoId -> listIds，卡片徽标与勾选状态都读它 */
export function buildMembershipMap(membership: ListMembership): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const [listId, repoIds] of Object.entries(membership)) {
    for (const repoId of repoIds) {
      const existing = map.get(repoId);
      if (existing) existing.push(listId);
      else map.set(repoId, [listId]);
    }
  }
  return map;
}

export function membershipOf(map: Map<string, string[]>, repoId: string): string[] {
  return map.get(repoId) ?? [];
}

/**
 * 点击某个列表之后，该仓库应有的完整归属（服务端全量覆盖，所以必须给出全集）。
 * 这是纯函数：输入必须是**点击前**的归属，不能读乐观更新后的缓存 —— 那正是 P0-1 的成因。
 */
export function toggledListIds(current: readonly string[], listId: string): string[] {
  return current.includes(listId)
    ? current.filter((id) => id !== listId)
    : [...current, listId];
}

/**
 * 把某仓库的归属整体设为 next。乐观更新、服务端确认、回滚后的重放都用同一个函数，
 * 保证「界面显示」与「将要发给 GitHub 的全量 listIds」永远一致。
 */
export function setRepoLists(
  membership: ListMembership,
  repoId: string,
  next: readonly string[],
): ListMembership {
  const nextSet = new Set(next);
  let result = membership;

  for (const [listId, ids] of Object.entries(membership)) {
    const shouldContain = nextSet.has(listId);
    if (ids.has(repoId) === shouldContain) continue;
    const copy = new Set(ids);
    if (shouldContain) copy.add(repoId);
    else copy.delete(repoId);
    result = { ...result, [listId]: copy };
  }

  for (const listId of nextSet) {
    if (result[listId]?.has(repoId)) continue;
    const copy = new Set(result[listId] ?? []);
    copy.add(repoId);
    result = { ...result, [listId]: copy };
  }

  return result;
}

/** 只保留当前存在的列表，避免已删除列表的旧数据混进归属快照 */
export function pruneMembership(
  membership: ListMembership,
  listIds: readonly string[],
): ListMembership {
  const pruned: ListMembership = {};
  for (const listId of listIds) {
    if (membership[listId]) pruned[listId] = membership[listId];
  }
  return pruned;
}

/** 返回新的归属快照（只克隆目标列表的集合） */
export function toggleMembership(
  membership: ListMembership,
  repoId: string,
  listId: string,
  add: boolean,
): ListMembership {
  const next = new Set(membership[listId] ?? []);
  if (add) next.add(repoId);
  else next.delete(repoId);
  return { ...membership, [listId]: next };
}

/** 取消星标会让仓库从所有列表消失，本地快照要同步清掉 */
export function removeRepoFromMembership(
  membership: ListMembership,
  repoId: string,
): ListMembership {
  let changed = false;
  const next: ListMembership = {};
  for (const [listId, ids] of Object.entries(membership)) {
    if (ids.has(repoId)) {
      const copy = new Set(ids);
      copy.delete(repoId);
      next[listId] = copy;
      changed = true;
    } else {
      next[listId] = ids;
    }
  }
  return changed ? next : membership;
}

export function filterByQuery<T extends RepoSummary>(repos: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...repos];
  return repos.filter(
    (repo) =>
      repo.nameWithOwner.toLowerCase().includes(q) ||
      (repo.description ?? '').toLowerCase().includes(q) ||
      (repo.primaryLanguage?.name ?? '').toLowerCase().includes(q),
  );
}

export function flattenPages<T>(pages: readonly (readonly T[])[] | undefined): T[] {
  if (!pages) return [];
  const items: T[] = [];
  for (const page of pages) items.push(...page);
  return items;
}

/** 列表视图没有 starredAt（RepositoryConnection 不带），用全局星标页回填 */
export function buildStarredAtMap(
  pages: ReadonlyArray<readonly StarredRepo[]>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const page of pages) {
    for (const repo of page) {
      if (repo.starredAt) map.set(repo.id, repo.starredAt);
    }
  }
  return map;
}

export function serializeMembership(
  membership: ListMembership,
  savedAt = Date.now(),
): MembershipCache {
  const lists: Record<string, string[]> = {};
  for (const [listId, ids] of Object.entries(membership)) lists[listId] = [...ids];
  return { savedAt, lists };
}

export function deserializeMembership(cache: MembershipCache | null | undefined): {
  membership: ListMembership;
  savedAt: number;
} {
  const membership: ListMembership = {};
  if (cache) {
    for (const [listId, ids] of Object.entries(cache.lists)) {
      membership[listId] = new Set(ids);
    }
  }
  return { membership, savedAt: cache?.savedAt ?? 0 };
}