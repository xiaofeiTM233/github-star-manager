import { useMemo, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, RefreshCw, Search, Settings } from 'lucide-react';
import Sidebar from '../../components/Sidebar';
import RepoCard from '../../components/RepoCard';
import SettingsPanel from '../../components/SettingsPanel';
import {
  createList,
  deleteList,
  fetchLists,
  fetchStarredPage,
  fetchViewer,
  formatError,
  updateItemLists,
  updateList,
  type StarredRepo,
  type UserList,
} from '../../lib/github';

type View = 'main' | 'settings';

export default function App() {
  const [view, setView] = useState<View>(
    location.hash.includes('settings') ? 'settings' : 'main',
  );
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [pendingRepoId, setPendingRepoId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const qc = useQueryClient();

  const viewerQ = useQuery({ queryKey: ['viewer'], queryFn: fetchViewer, retry: false });
  const listsQ = useQuery({ queryKey: ['lists'], queryFn: fetchLists });
  const starsQ = useInfiniteQuery({
    queryKey: ['stars'],
    queryFn: ({ pageParam }) => fetchStarredPage(100, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pageInfo.hasNextPage ? last.pageInfo.endCursor : undefined),
  });

  const lists = listsQ.data ?? [];

  /** 已加载的星标仓库（按页拼接） */
  const allRepos: StarredRepo[] = useMemo(
    () => starsQ.data?.pages.flatMap((p) => p.repos) ?? [],
    [starsQ.data],
  );

  /** repo node id -> 所属列表 id */
  const membership = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const list of lists) {
      for (const repoId of list.repoIds) {
        const arr = map.get(repoId);
        if (arr) arr.push(list.id);
        else map.set(repoId, [list.id]);
      }
    }
    return map;
  }, [lists]);

  const listNameById = useMemo(
    () => new Map(lists.map((l) => [l.id, l.name])),
    [lists],
  );

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['lists'] }),
      qc.invalidateQueries({ queryKey: ['viewer'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (v: { name: string; description: string; isPrivate: boolean }) =>
      createList(v.name, v.description, v.isPrivate),
    onSuccess: invalidate,
    onError: (e) => setActionError(formatError(e)),
  });

  const renameMutation = useMutation({
    mutationFn: (v: { listId: string; name: string }) => updateList(v.listId, { name: v.name }),
    onSuccess: invalidate,
    onError: (e) => setActionError(formatError(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (listId: string) => deleteList(listId),
    onSuccess: async () => {
      if (selectedListId) setSelectedListId(null);
      await invalidate();
    },
    onError: (e) => setActionError(formatError(e)),
  });

  const toggleMutation = useMutation({
    mutationFn: (v: { repoId: string; listId: string }) => {
      // 读取乐观更新后的最新归属，避免连续勾选时相互覆盖
      const current = (qc.getQueryData<UserList[]>(['lists']) ?? [])
        .filter((l) => l.repoIds.has(v.repoId))
        .map((l) => l.id);
      const next = current.includes(v.listId)
        ? current.filter((id) => id !== v.listId)
        : [...current, v.listId];
      return updateItemLists(v.repoId, next);
    },
    // 乐观更新：点击瞬间改本地缓存，复选框立即反映勾选状态
    onMutate: async ({ repoId, listId }) => {
      await qc.cancelQueries({ queryKey: ['lists'] });
      const prev = qc.getQueryData<UserList[]>(['lists']);
      qc.setQueryData<UserList[]>(['lists'], (old) =>
        (old ?? []).map((l) => {
          if (l.id !== listId) return l;
          const has = l.repoIds.has(repoId);
          const repoIds = new Set(l.repoIds);
          if (has) repoIds.delete(repoId);
          else repoIds.add(repoId);
          return { ...l, repoIds, itemCount: l.itemCount + (has ? -1 : 1) };
        }),
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(['lists'], ctx.prev);
      setActionError(formatError(e));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['lists'] }),
  });

  const handleToggle = (repoId: string, listId: string) => {
    setPendingRepoId(repoId);
    setActionError(null);
    toggleMutation.mutate(
      { repoId, listId },
      { onSettled: () => setPendingRepoId(null) },
    );
  };

  const selectedList = lists.find((l) => l.id === selectedListId) ?? null;

  const filtered: StarredRepo[] = useMemo(() => {
    let result = allRepos;
    if (selectedList) result = result.filter((r) => selectedList.repoIds.has(r.id));
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (r) =>
          r.nameWithOwner.toLowerCase().includes(q) ||
          (r.description ?? '').toLowerCase().includes(q),
      );
    }
    return result;
  }, [allRepos, selectedList, search]);

  if (view === 'settings') {
    return (
      <div className="min-h-screen">
        <header className="flex items-center gap-3 border-b border-neutral-200 bg-white px-4 py-3">
          <button
            type="button"
            title="返回"
            onClick={() => setView('main')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-neutral-100"
          >
            <ArrowLeft size={16} />
          </button>
          <h1 className="text-sm font-semibold">GitHub Star 管理器 · 设置</h1>
        </header>
        <SettingsPanel />
      </div>
    );
  }

  const total = allRepos.length;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-neutral-200 bg-white px-4 py-3">
        <h1 className="text-sm font-semibold">GitHub Star 管理器</h1>
        {viewerQ.isSuccess && (
          <span className="flex items-center gap-1.5 text-xs text-neutral-500">
            <img src={viewerQ.data.avatarUrl} alt="" className="h-4 w-4 rounded-full" />
            {viewerQ.data.login}
          </span>
        )}
        <div className="relative ml-auto w-64">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索仓库…"
            className="w-full rounded-lg border border-neutral-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-neutral-500"
          />
        </div>
        <button
          type="button"
          title="刷新"
          onClick={() => {
            void qc.invalidateQueries();
          }}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
        >
          <RefreshCw size={15} className={starsQ.isFetching ? 'animate-spin' : ''} />
        </button>
        <button
          type="button"
          title="设置"
          onClick={() => setView('settings')}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
        >
          <Settings size={15} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar
          lists={lists}
          loading={listsQ.isLoading}
          allCount={viewerQ.data?.starredTotal}
          selectedListId={selectedListId}
          onSelect={setSelectedListId}
          onCreate={(name, description, isPrivate) =>
            createMutation.mutateAsync({ name, description, isPrivate })
          }
          onRename={(listId, name) => renameMutation.mutateAsync({ listId, name })}
          onDelete={(list) => {
            if (window.confirm(`确定删除列表「${list.name}」？其中的仓库不会被取消星标。`)) {
              setActionError(null);
              deleteMutation.mutate(list.id);
            }
          }}
        />

        <main className="min-w-0 flex-1 overflow-y-auto p-4">
          {(actionError || starsQ.isError || listsQ.isError || viewerQ.isError) && (
            <div className="mb-3 break-all rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {actionError ??
                formatError(starsQ.error ?? listsQ.error ?? viewerQ.error)}
            </div>
          )}

          {starsQ.isLoading ? (
            <p className="flex items-center gap-1.5 text-sm text-neutral-500">
              <Loader2 size={14} className="animate-spin" /> 正在加载星标仓库…
            </p>
          ) : (
            <>
              <div className="mb-3 text-xs text-neutral-500">
                {selectedList ? (
                  <>
                    列表「{selectedList.name}」共 {selectedList.itemCount.toLocaleString()} 个仓库
                    {total > 0 && `，已加载 ${total.toLocaleString()} 个`}
                  </>
                ) : (
                  <>已加载 {total.toLocaleString()} 个星标仓库{viewerQ.data && ` / 共 ${viewerQ.data.starredTotal.toLocaleString()} 个`}</>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
                {filtered.map((repo) => (
                  <RepoCard
                    key={repo.id}
                    repo={repo}
                    lists={lists}
                    memberListIds={membership.get(repo.id) ?? []}
                    listNameById={listNameById}
                    busy={pendingRepoId === repo.id}
                    onToggle={(listId) => handleToggle(repo.id, listId)}
                  />
                ))}
              </div>
              {starsQ.hasNextPage && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={() => void starsQ.fetchNextPage()}
                    disabled={starsQ.isFetchingNextPage}
                    className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs hover:bg-neutral-100 disabled:opacity-60"
                  >
                    {starsQ.isFetchingNextPage ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 size={13} className="animate-spin" /> 加载中…
                      </span>
                    ) : (
                      '加载更多'
                    )}
                  </button>
                </div>
              )}
              {!starsQ.isLoading && filtered.length === 0 && (
                <p className="mt-8 text-center text-sm text-neutral-400">
                  {search ? '没有匹配的仓库' : selectedList ? '该列表暂无仓库，可在仓库卡片右上角归类添加' : '暂无星标仓库'}
                </p>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
