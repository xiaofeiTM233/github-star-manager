import { describe, expect, it } from 'vitest';
import type { ListMembership, RepoSummary, StarredRepo } from '../lib/github/types';
import {
  buildMembershipMap,
  buildStarredAtMap,
  deserializeMembership,
  filterByQuery,
  flattenPages,
  membershipOf,
  pruneMembership,
  removeRepoFromMembership,
  serializeMembership,
  setRepoLists,
  toggleMembership,
  toggledListIds,
} from '../lib/membership';

function repo(id: string, name: string, description: string | null = null): RepoSummary {
  return {
    id,
    nameWithOwner: name,
    description,
    stargazerCount: 0,
    url: `https://github.com/${name}`,
    primaryLanguage: null,
  };
}

/** 取某个列表的集合；缺失即测试失败，避免非空断言掩盖逻辑错误 */
function listSet(membership: ListMembership, listId: string): Set<string> {
  const value = membership[listId];
  if (!value) throw new Error(`列表 ${listId} 不存在`);
  return value;
}

describe('buildMembershipMap / membershipOf', () => {
  it('把 listId -> repoIds 反建成 repoId -> listIds', () => {
    const map = buildMembershipMap({ A: new Set(['r1', 'r2']), B: new Set(['r2']) });
    expect(map.get('r1')).toEqual(['A']);
    expect(map.get('r2')).toEqual(['A', 'B']);
  });

  it('未知仓库返回空数组而不是 undefined', () => {
    expect(membershipOf(buildMembershipMap({}), 'nope')).toEqual([]);
  });
});

describe('toggledListIds', () => {
  it('不在归属中则追加，已在归属中则移除', () => {
    expect(toggledListIds(['A'], 'B')).toEqual(['A', 'B']);
    expect(toggledListIds(['A', 'B'], 'A')).toEqual(['B']);
    expect(toggledListIds([], 'A')).toEqual(['A']);
  });

  it('不修改入参，返回新数组', () => {
    const current = ['A'];
    const next = toggledListIds(current, 'B');
    expect(current).toEqual(['A']);
    expect(next).not.toBe(current);
  });
});

describe('setRepoLists', () => {
  it('补齐新增列表，同时清掉不在 next 里的列表', () => {
    const before: ListMembership = { A: new Set(['r1']), B: new Set() };
    const after = setRepoLists(before, 'r2', ['A', 'B']);

    expect(listSet(after, 'A').has('r2')).toBe(true);
    expect(listSet(after, 'B').has('r2')).toBe(true);
    // 原快照不可变，乐观更新出错时靠它回滚
    expect(listSet(before, 'A').has('r2')).toBe(false);
    expect(listSet(before, 'B').has('r2')).toBe(false);
  });

  it('next 为空时从所有列表移除，并保留其他仓库', () => {
    const after = setRepoLists({ A: new Set(['r1', 'r2']), B: new Set(['r2']) }, 'r2', []);
    expect(listSet(after, 'A').has('r2')).toBe(false);
    expect(listSet(after, 'A').has('r1')).toBe(true);
    expect(listSet(after, 'B').has('r2')).toBe(false);
  });

  it('next 里的新列表即使快照中不存在也会被创建', () => {
    const after = setRepoLists({}, 'r1', ['New']);
    expect(listSet(after, 'New').has('r1')).toBe(true);
  });
});

describe('toggleMembership / removeRepoFromMembership / pruneMembership', () => {
  it('toggleMembership 只动目标列表', () => {
    const before: ListMembership = { A: new Set(['r1']), B: new Set(['r2']) };
    const added = toggleMembership(before, 'r3', 'A', true);
    expect(listSet(added, 'A').has('r3')).toBe(true);
    expect(listSet(before, 'A').has('r3')).toBe(false);

    const removed = toggleMembership(added, 'r1', 'A', false);
    expect(listSet(removed, 'A').has('r1')).toBe(false);
    expect(listSet(removed, 'B')).toEqual(new Set(['r2']));
  });

  it('removeRepoFromMembership 从所有列表移除；无变化时返回原引用', () => {
    const before: ListMembership = { A: new Set(['r1', 'r2']), B: new Set(['r2']) };
    const after = removeRepoFromMembership(before, 'r2');
    expect(listSet(after, 'A').has('r2')).toBe(false);
    expect(listSet(after, 'A').has('r1')).toBe(true);
    expect(listSet(after, 'B').has('r2')).toBe(false);

    expect(removeRepoFromMembership(after, 'zzz')).toBe(after);
  });

  it('pruneMembership 丢掉已删除列表的旧数据', () => {
    const pruned = pruneMembership(
      { alive: new Set(['r1']), dead: new Set(['r2']) },
      ['alive', 'missing'],
    );
    expect(Object.keys(pruned)).toEqual(['alive']);
    expect(pruned.dead).toBeUndefined();
  });
});

describe('filterByQuery', () => {
  const repos = [repo('1', 'facebook/react', 'UI library'), repo('2', 'vuejs/core', '渐进式框架')];

  it('空查询返回全部（新数组）', () => {
    const result = filterByQuery(repos, '  ');
    expect(result).toHaveLength(2);
    expect(result).not.toBe(repos);
  });

  it('大小写不敏感地匹配仓库名与描述', () => {
    expect(filterByQuery(repos, 'REACT').map((r) => r.id)).toEqual(['1']);
    expect(filterByQuery(repos, '渐进式').map((r) => r.id)).toEqual(['2']);
    expect(filterByQuery(repos, 'nothing')).toEqual([]);
  });

  it('描述为 null 时不抛错', () => {
    expect(filterByQuery([repo('3', 'a/b')], 'a/b')).toHaveLength(1);
  });

  it('也能按主要语言匹配', () => {
    const typed: RepoSummary = {
      ...repo('4', 'rust-lang/rust', null),
      primaryLanguage: { name: 'Rust' },
    };
    expect(filterByQuery([typed], 'rust').map((r) => r.id)).toEqual(['4']);
    expect(filterByQuery([repo('5', 'x/y')], 'rust')).toEqual([]);
  });
});

describe('flattenPages / buildStarredAtMap', () => {
  it('flattenPages 展开无限查询的 pages，undefined 视为空', () => {
    expect(flattenPages([[1, 2], [3]])).toEqual([1, 2, 3]);
    expect(flattenPages(undefined)).toEqual([]);
  });

  it('buildStarredAtMap 只收录带日期的仓库', () => {
    const items: StarredRepo[] = [
      { ...repo('1', 'a/b'), starredAt: '2026-01-01T00:00:00Z' },
    ];
    const map = buildStarredAtMap([items]);
    expect(map.get('1')).toBe('2026-01-01T00:00:00Z');
    expect(map.size).toBe(1);
  });
});

describe('serializeMembership / deserializeMembership', () => {
  it('Set 与 string[] 之间往返，保留 savedAt', () => {
    const cache = serializeMembership({ A: new Set(['r1', 'r2']) }, 123);
    expect(cache).toEqual({ savedAt: 123, lists: { A: ['r1', 'r2'] } });

    const { membership, savedAt } = deserializeMembership(cache);
    expect(savedAt).toBe(123);
    expect(membership.A).toEqual(new Set(['r1', 'r2']));
  });

  it('空缓存返回空快照与 0', () => {
    expect(deserializeMembership(null)).toEqual({ membership: {}, savedAt: 0 });
  });
});