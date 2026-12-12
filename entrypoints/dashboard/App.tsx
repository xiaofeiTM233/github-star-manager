import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  CheckSquare,
  Columns3,
  FolderClosed,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Rows3,
  Search,
  Settings,
  Star,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { useViewPrefs } from '../../hooks/useViewPrefs';
import type { ContentWidth, SortOrder } from '../../lib/storage';
import Sidebar from '../../components/Sidebar';
import RepoGrid from '../../components/RepoGrid';
import SelectionBar from '../../components/SelectionBar';
import ConfirmDialog from '../../components/ConfirmDialog';
import SettingsPanel from '../../components/SettingsPanel';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useHashView } from '../../hooks/useHashView';
import { mapWithConcurrency } from '../../lib/concurrency';
import { describeError, type GhErrorInfo } from '../../lib/github/errors';
import {
  createList,
  deleteList,
  removeStar,
  updateItemLists,
  updateList,
} from '../../lib/github/mutations';
import {
  fetchAllListRepoIds,
  fetchListItemsPage,
  fetchLists,
  fetchStarredPage,
  fetchViewer,
} from '../../lib/github/queries';
import type { CardRepo, ListMembership, UserList } from '../../lib/github/types';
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
  toggledListIds,
} from '../../lib/membership';
import { membershipItem } from '../../lib/storage';

const PAGE_SIZE = 100;
/** 归属快照的客户端有效期：过期后打开页面会静默重取 */
const MEMBERSHIP_TTL = 10 * 60_000;
const BATCH_CONCURRENCY = 3;
/** 宽度档位 → 网格最大列数；列表视图在 RepoGrid 里强制 1 列 */
const MAX_COLUMNS: Record<ContentWidth, number> = { narrow: 1, standard: 2, wide: 4 };
const WIDTH_LABELS: Record<ContentWidth, string> = {
  narrow: '窄（单列）',
  standard: '标准（两列）',
  wide: '宽（最多四列）',
};
const SORT_LABELS: Record<SortOrder, string> = { newest: '最近在前', oldest: '最早在前' };
/** 列表视图按「加入列表时间」，星标视图按「星标时间」，两者语义不同但共用同一个控件 */
const SORT_SCOPE_LABELS = { list: '按加入列表时间', stars: '按星标时间' } as const;

interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  run: () => Promise<void>;
}

export default function App() {
  const [view, navigate] = useHashView();
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [actionError, setActionError] = useState<GhErrorInfo | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [viewPrefs, updateViewPrefs] = useViewPrefs();
  const layout = viewPrefs.layout;
  const maxColumns = MAX_COLUMNS[viewPrefs.width];

  const qc = useQueryClient();

  // ---------- 基础数据 ----------

  const viewerQ = useQuery({ queryKey: ['viewer'], queryFn: fetchViewer, retry: false });
  const listsQ = useQuery({ queryKey: ['lists'], queryFn: fetchLists });
  const lists = useMemo<UserList[]>(() => listsQ.data ?? [], [listsQ.data]);
  const listsKey = useMemo(() => lists.map((list) => list.id).sort().join(','), [lists]);

  /** 冷启动先用本地快照渲染，避免每次打开都要等 N 个列表请求 */
  const [membershipSeed, setMembershipSeed] = useState<{
    savedAt: number;
    membership: ListMembership;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    membershipItem
      .getValue()
      .then((cache) => {
        if (!cancelled) setMembershipSeed(deserializeMembership(cache));
      })
      .catch(() => {
        if (!cancelled) setMembershipSeed({ savedAt: 0, membership: {} });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const membershipQ = useQuery<ListMembership>({
    queryKey: ['membership', listsKey],
    enabled: listsQ.isSuccess && membershipSeed !== null,
    staleTime: MEMBERSHIP_TTL,
    gcTime: MEMBERSHIP_TTL * 3,
    initialData: membershipSeed ? pruneMembership(membershipSeed.membership, listsKey.split(',')) : undefined,
    initialDataUpdatedAt: membershipSeed?.savedAt ?? 0,
    queryFn: async () => {
      const fetched = await fetchAllListRepoIds(lists.map((list) => list.id));
      await membershipItem.setValue(serializeMembership(fetched));
      return fetched;
    },
  });

  const sort = viewPrefs.sort;
  const starsDirection = sort === 'oldest' ? 'ASC' : 'DESC';

  const starsQ = useInfiniteQuery({
    queryKey: ['stars', sort],
    queryFn: ({ pageParam }) => fetchStarredPage(PAGE_SIZE, pageParam, starsDirection),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.pageInfo.hasNextPage ? lastPage.pageInfo.endCursor : undefined,
  });

  const listItemsQ = useInfiniteQuery({
    queryKey: ['list-items', selectedListId, sort],
    queryFn: ({ pageParam }) =>
      fetchListItemsPage(selectedListId as string, PAGE_SIZE, pageParam, sort),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined,
    enabled: !!selectedListId,
  });

  // ---------- 派生数据 ----------

  const membership = useMemo<ListMembership>(() => membershipQ.data ?? {}, [membershipQ.data]);
  const membershipReady = membershipQ.isSuccess;
  const membershipMap = useMemo(() => buildMembershipMap(membership), [membership]);
  const listNameById = useMemo(
    () => new Map(lists.map((list) => [list.id, list.name])),
    [lists],
  );
  const starredAtMap = useMemo(
    () => buildStarredAtMap(starsQ.data?.pages.map((page) => page.repos) ?? []),
    [starsQ.data],
  );

  const repos: CardRepo[] = useMemo(() => {
    if (selectedListId) {
      const items = flattenPages(listItemsQ.data?.pages.map((page) => page.repos));
      return items.map((repo) => ({ ...repo, starredAt: starredAtMap.get(repo.id) ?? null }));
    }
    return flattenPages(starsQ.data?.pages.map((page) => page.repos));
  }, [selectedListId, listItemsQ.data, starsQ.data, starredAtMap]);

  const filtered = useMemo(() => filterByQuery(repos, search), [repos, search]);
  const selectedList = lists.find((list) => list.id === selectedListId) ?? null;
  const selectedRepos = useMemo(
    () => filtered.filter((repo) => selection.has(repo.id)),
    [filtered, selection],
  );
  const activeError = actionError ?? inferError();

  function inferError(): GhErrorInfo | null {
    const error =
      (selectedListId ? listItemsQ.error : starsQ.error) ??
      listsQ.error ??
      viewerQ.error ??
      membershipQ.error;
    return error ? describeError(error) : null;
  }

  const loading = selectedListId ? listItemsQ.isLoading : starsQ.isLoading;
  const hasNextPage = selectedListId ? !!listItemsQ.hasNextPage : !!starsQ.hasNextPage;
  const isFetchingNextPage = selectedListId
    ? listItemsQ.isFetchingNextPage
    : starsQ.isFetchingNextPage;
  const { fetchNextPage: fetchNextStarsPage } = starsQ;
  const { fetchNextPage: fetchNextListItemsPage } = listItemsQ;
  // 依赖稳定的 fetchNextPage 引用：query 结果对象每次渲染都会重建，直接把它放进依赖会让 effect 每帧重跑
  const fetchNext = useCallback(() => {
    if (selectedListId) void fetchNextListItemsPage();
    else void fetchNextStarsPage();
  }, [selectedListId, fetchNextListItemsPage, fetchNextStarsPage]);

  const refreshAll = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['viewer'] });
    void qc.invalidateQueries({ queryKey: ['lists'] });
    void qc.invalidateQueries({ queryKey: ['membership'] });
    void qc.invalidateQueries({ queryKey: ['stars'] });
    void qc.invalidateQueries({ queryKey: ['list-items'] });
  }, [qc]);

  // ---------- 归类（P0-1：绝不从乐观更新后的缓存推导 listIds） ----------

  const toggleMutation = useMutation({
    mutationFn: (vars: { repoId: string; next: string[] }) =>
      updateItemLists(vars.repoId, vars.next),
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: ['membership'] });
      const previous = qc.getQueryData<ListMembership>(['membership', listsKey]) ?? {};
      qc.setQueryData<ListMembership>(['membership', listsKey], (old) =>
        setRepoLists(old ?? {}, vars.repoId, vars.next),
      );
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) {
        qc.setQueryData(['membership', listsKey], context.previous);
      }
      setActionError(describeError(error));
    },
    onSuccess: (_data, vars) => {
      const updated = setRepoLists(
        qc.getQueryData<ListMembership>(['membership', listsKey]) ?? {},
        vars.repoId,
        vars.next,
      );
      qc.setQueryData(['membership', listsKey], updated);
      void membershipItem.setValue(serializeMembership(updated));
    },
    onSettled: () => {
      // 只刷新列表计数；整个归属表重取太贵，当前仓库的归属已经在 onSuccess 里定稿
      void qc.invalidateQueries({ queryKey: ['lists'] });
    },
  });

  const handleToggleList = (repo: CardRepo, listId: string) => {
    const previous = membershipOf(membershipMap, repo.id);
    setActionError(null);
    toggleMutation.mutate({ repoId: repo.id, next: toggledListIds(previous, listId) });
  };

  const handleRemoveFromList = (repo: CardRepo, listId: string) => {
    const previous = membershipOf(membershipMap, repo.id);
    if (!previous.includes(listId)) return;
    setActionError(null);
    toggleMutation.mutate({
      repoId: repo.id,
      next: previous.filter((id) => id !== listId),
    });
  };

  // ---------- 批量操作 ----------

  const addSelectionToList = async (listId: string) => {
    const targets = selectedRepos;
    if (targets.length === 0) return;
    setBatchBusy(true);
    setActionError(null);
    try {
      await mapWithConcurrency(targets, BATCH_CONCURRENCY, async (repo) => {
        const previous = membershipOf(membershipMap, repo.id);
        if (previous.includes(listId)) return;
        await updateItemLists(repo.id, [...previous, listId]);
      });
      await qc.invalidateQueries({ queryKey: ['membership'] });
      setSelection(new Set());
    } catch (error) {
      setActionError(describeError(error));
      void qc.invalidateQueries({ queryKey: ['membership'] });
    } finally {
      setBatchBusy(false);
      void qc.invalidateQueries({ queryKey: ['lists'] });
    }
  };

  const requestUnstar = (targets: CardRepo[]) => {
    if (targets.length === 0) return;
    setConfirmRequest({
      title:
        targets.length === 1
          ? `取消星标「${targets[0]?.nameWithOwner}」？`
          : `取消星标 ${targets.length} 个仓库？`,
      description: '取消星标会把这些仓库从 Stars 与所有列表中移除，无法撤销（之后可以重新星标）。',
      confirmLabel: '取消星标',
      danger: true,
      run: async () => {
        await mapWithConcurrency(targets, BATCH_CONCURRENCY, (repo) => removeStar(repo.id));

        // 取消星标后仓库会从所有列表消失：先清掉本地快照里的幽灵条目，
        // 否则归属缓存过期前再归类会把「已不存在的仓库」写进 listIds，服务端会直接报错
        const current = qc.getQueryData<ListMembership>(['membership', listsKey]);
        if (current) {
          const cleaned = targets.reduce(
            (membership, repo) => removeRepoFromMembership(membership, repo.id),
            current,
          );
          qc.setQueryData(['membership', listsKey], cleaned);
          await membershipItem.setValue(serializeMembership(cleaned));
        }

        setSelection(new Set());
        setSelectionMode(false);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['stars'] }),
          qc.invalidateQueries({ queryKey: ['list-items'] }),
          qc.invalidateQueries({ queryKey: ['membership'] }),
          qc.invalidateQueries({ queryKey: ['lists'] }),
          qc.invalidateQueries({ queryKey: ['viewer'] }),
        ]);
      },
    });
  };

  const requestDeleteList = (list: UserList) => {
    setConfirmRequest({
      title: `删除列表「${list.name}」？`,
      description: '列表会被删除，里面的仓库不会被取消星标。',
      confirmLabel: '删除',
      danger: true,
      run: async () => {
        await deleteList(list.id);
        if (selectedListId === list.id) setSelectedListId(null);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['lists'] }),
          qc.invalidateQueries({ queryKey: ['membership'] }),
        ]);
      },
    });
  };

  const runConfirm = async () => {
    if (!confirmRequest) return;
    setConfirmBusy(true);
    try {
      await confirmRequest.run();
      setConfirmRequest(null);
    } catch (error) {
      setConfirmRequest(null);
      setActionError(describeError(error));
    } finally {
      setConfirmBusy(false);
    }
  };

  // ---------- 列表管理 ----------

  const handleCreateList = async (name: string, description: string, isPrivate: boolean) => {
    setActionError(null);
    try {
      await createList(name, description, isPrivate);
      await qc.invalidateQueries({ queryKey: ['lists'] });
    } catch (error) {
      setActionError(describeError(error));
      throw error;
    }
  };

  const handleRenameList = async (listId: string, name: string) => {
    setActionError(null);
    try {
      await updateList(listId, { name });
      await qc.invalidateQueries({ queryKey: ['lists'] });
    } catch (error) {
      setActionError(describeError(error));
      throw error;
    }
  };

  // ---------- 选择 ----------

  const clearSelection = () => {
    setSelection(new Set());
    setSelectionMode(false);
  };

  const toggleSelectionMode = () => {
    if (selectionMode) clearSelection();
    else setSelectionMode(true);
  };

  const selectRepo = (repoId: string, checked: boolean) => {
    setSelection((previous) => {
      const next = new Set(previous);
      if (checked) next.add(repoId);
      else next.delete(repoId);
      return next;
    });
  };

  // ---------- 渲染 ----------

  if (view === 'settings') {
    return (
      <div className="min-h-screen">
        <header className="sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur">
          <div className="flex h-14 items-center gap-3 px-4">
            <Button
              variant="ghost"
              size="icon-sm"
              title="返回星标列表"
              aria-label="返回星标列表"
              onClick={() => navigate('stars')}
              className="text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
            </Button>
            <span className="flex min-w-0 flex-col">
              <h1 className="text-[13px] font-semibold leading-tight tracking-tight">设置</h1>
              <span className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
                Token 与连接状态
              </span>
            </span>
          </div>
        </header>
        <SettingsPanel onSaved={refreshAll} />
      </div>
    );
  }

  const loadedCount = filtered.length;
  const needsToken = activeError?.kind === 'no-token' || activeError?.kind === 'auth';

  return (
    <div className="flex h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <div className="flex min-w-0 shrink-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground shadow-xs">
              <Star className="size-4" fill="currentColor" strokeWidth={0} />
            </span>
            <span className="flex min-w-0 flex-col">
              <h1 className="truncate text-[13px] font-semibold leading-tight tracking-tight">
                GitHub Star 管理器
              </h1>
              <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] leading-tight text-muted-foreground">
                {viewerQ.isSuccess ? (
                  <>
                    <img
                      src={viewerQ.data.avatarUrl}
                      alt=""
                      className="size-3.5 shrink-0 rounded-full"
                    />
                    <span className="truncate">@{viewerQ.data.login}</span>
                  </>
                ) : (
                  <span className="truncate">未连接 GitHub</span>
                )}
              </span>
            </span>
          </div>

          <div className="flex min-w-0 flex-1 justify-center">
            <div className="relative w-full max-w-xl">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="搜索仓库名、描述或语言…"
                aria-label="搜索仓库"
                className="h-8 rounded-lg bg-background pl-8 pr-8 text-[13px]"
              />
              {search && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="清空搜索"
                  aria-label="清空搜索"
                  onClick={() => setSearch('')}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              title="刷新全部数据"
              aria-label="刷新全部数据"
              onClick={refreshAll}
              className="text-muted-foreground hover:text-foreground"
            >
              <RefreshCw
                className={`size-4 ${
                  starsQ.isFetching || membershipQ.isFetching ? 'animate-spin' : ''
                }`}
              />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              title={selectionMode ? '退出多选' : '多选'}
              aria-label="多选"
              aria-pressed={selectionMode}
              onClick={toggleSelectionMode}
              className={
                selectionMode
                  ? 'bg-secondary text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }
            >
              <CheckSquare className="size-4" />
            </Button>
            <span className="mx-1 h-5 w-px bg-border" />
            <Button
              variant="ghost"
              size="icon-sm"
              title="设置"
              aria-label="设置"
              onClick={() => navigate('settings')}
              className="text-muted-foreground hover:text-foreground"
            >
              <Settings className="size-4" />
            </Button>
          </div>
        </div>

        {/* 第二行：当前范围摘要 + 展示控件；计数常驻这里，滚动时不丢上下文 */}
        <div className="flex h-11 items-center gap-3 border-t border-border/70 bg-secondary/30 px-4">
          <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
              {selectedList ? (
                <FolderClosed className="size-3.5 shrink-0" />
              ) : (
                <Star className="size-3.5 shrink-0" fill="currentColor" strokeWidth={0} />
              )}
              <span className="truncate">{selectedList ? selectedList.name : '全部星标'}</span>
            </span>
            <span className="truncate tabular-nums">
              {selectedList
                ? `共 ${selectedList.itemCount.toLocaleString()} 个仓库${repos.length > 0 ? `，已加载 ${repos.length.toLocaleString()} 个` : ''}`
                : `已加载 ${repos.length.toLocaleString()} 个${viewerQ.data ? ` / 共 ${viewerQ.data.starredTotal.toLocaleString()} 个` : ''}`}
            </span>
            {search && (
              <span className="shrink-0 tabular-nums text-foreground/80">
                匹配 {loadedCount.toLocaleString()} 个
              </span>
            )}
            {lists.length > 0 && !membershipReady && (
              <span className="flex shrink-0 items-center gap-1.5 font-medium text-amber-700">
                <Loader2 className="size-3.5 animate-spin" />
                归属加载中…
              </span>
            )}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 shadow-xs">
            <div role="group" aria-label="布局" className="flex items-center">
              <Button
                variant={layout === 'grid' ? 'secondary' : 'ghost'}
                size="icon-sm"
                title="网格视图"
                aria-label="网格视图"
                aria-pressed={layout === 'grid'}
                onClick={() => updateViewPrefs({ layout: 'grid' })}
                className={layout === 'grid' ? 'text-foreground' : 'text-muted-foreground'}
              >
                <LayoutGrid className="size-4" />
              </Button>
              <Button
                variant={layout === 'list' ? 'secondary' : 'ghost'}
                size="icon-sm"
                title="列表视图"
                aria-label="列表视图"
                aria-pressed={layout === 'list'}
                onClick={() => updateViewPrefs({ layout: 'list' })}
                className={layout === 'list' ? 'text-foreground' : 'text-muted-foreground'}
              >
                <Rows3 className="size-4" />
              </Button>
            </div>

            <span className="mx-0.5 h-4 w-px bg-border" />

            {/* 排序方向：控件本身不管视图差异，标题按当前视图给出实际语义 */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1 px-2 text-[12px] font-medium">
                  <ArrowDownUp className="size-3.5 text-muted-foreground" />
                  <span>{SORT_LABELS[viewPrefs.sort]}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>
                  {selectedListId ? SORT_SCOPE_LABELS.list : SORT_SCOPE_LABELS.stars}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={viewPrefs.sort}
                  onValueChange={(value) => updateViewPrefs({ sort: value as SortOrder })}
                >
                  {(Object.keys(SORT_LABELS) as SortOrder[]).map((order) => (
                    <DropdownMenuRadioItem key={order} value={order} className="text-[13px]">
                      {SORT_LABELS[order]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <span className="mx-0.5 h-4 w-px bg-border" />

            {/* 宽度档位：网格最多排几列 */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1 px-2 text-[12px] font-medium">
                  <Columns3 className="size-3.5 text-muted-foreground" />
                  <span className="hidden md:inline">{WIDTH_LABELS[viewPrefs.width]}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>内容宽度</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={viewPrefs.width}
                  onValueChange={(value) => updateViewPrefs({ width: value as ContentWidth })}
                >
                  {(Object.keys(WIDTH_LABELS) as ContentWidth[]).map((width) => (
                    <DropdownMenuRadioItem key={width} value={width} className="text-[13px]">
                      {WIDTH_LABELS[width]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar
          lists={lists}
          loading={listsQ.isLoading}
          allCount={viewerQ.data?.starredTotal}
          selectedListId={selectedListId}
          onSelect={(listId) => {
            setSelectedListId(listId);
            clearSelection();
          }}
          onCreate={handleCreateList}
          onRename={handleRenameList}
          onDelete={requestDeleteList}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {activeError && (
            <div className="mx-4 mt-3 flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13px] text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{activeError.title}</p>
                {activeError.hint && (
                  <p className="mt-1 break-words leading-5 text-destructive/85">
                    {activeError.hint}
                  </p>
                )}
              </div>
              {needsToken && (
                <Button
                  size="sm"
                  variant="destructive"
                  className="shrink-0"
                  onClick={() => navigate('settings')}
                >
                  去设置
                </Button>
              )}
              {actionError && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="关闭提示"
                  aria-label="关闭提示"
                  onClick={() => setActionError(null)}
                  className="shrink-0 text-destructive hover:bg-destructive/10"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          )}

          <RepoGrid
            repos={filtered}
            lists={lists}
            listNameById={listNameById}
            membershipMap={membershipMap}
            membershipReady={membershipReady}
            pendingRepoId={toggleMutation.isPending ? (toggleMutation.variables?.repoId ?? null) : null}
            selectionMode={selectionMode}
            selection={selection}
            currentListId={selectedListId}
            loading={loading}
            layout={layout}
            maxColumns={maxColumns}
            emptyText={
              search
                ? '没有匹配的仓库'
                : selectedList
                  ? '该列表暂无仓库'
                  : '暂无星标仓库'
            }
            emptyHint={
              !search && selectedList
                ? '在任意仓库卡片右上角的「归类」菜单里把仓库加进这个列表'
                : undefined
            }
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            resetKey={`${selectedListId ?? 'all'}|${search}|${layout}|${viewPrefs.width}|${viewPrefs.sort}`}
            onFetchNextPage={fetchNext}
            onSelect={selectRepo}
            onToggleList={handleToggleList}
            onUnstar={(repo) => requestUnstar([repo])}
            onRemoveFromList={handleRemoveFromList}
          />

          {selectionMode && (
            <SelectionBar
              count={selectedRepos.length}
              lists={lists}
              busy={batchBusy}
              onAddToList={addSelectionToList}
              onUnstar={() => requestUnstar(selectedRepos)}
              onSelectAll={() => setSelection(new Set(filtered.map((repo) => repo.id)))}
              onClear={clearSelection}
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmRequest}
        title={confirmRequest?.title ?? ''}
        description={confirmRequest?.description}
        confirmLabel={confirmRequest?.confirmLabel}
        danger={confirmRequest?.danger}
        busy={confirmBusy}
        onConfirm={() => void runConfirm()}
        onCancel={() => {
          if (!confirmBusy) setConfirmRequest(null);
        }}
      />
    </div>
  );
}