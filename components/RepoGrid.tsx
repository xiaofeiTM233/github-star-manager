import { useEffect, useRef, type ReactNode } from 'react';
import { Loader2, Star } from 'lucide-react';
import RepoCard from './RepoCard';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { useVirtualGrid } from '../hooks/useVirtualGrid';
import type { CardRepo, UserList } from '../lib/github/types';

export const CARD_HEIGHT = 132;
export const CARD_GAP = 12;

interface RepoGridProps {
  repos: CardRepo[];
  lists: UserList[];
  listNameById: Map<string, string>;
  membershipMap: Map<string, string[]>;
  membershipReady: boolean;
  pendingRepoId: string | null;
  selectionMode: boolean;
  selection: Set<string>;
  currentListId: string | null;
  loading: boolean;
  emptyText: string;
  emptyHint?: ReactNode;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** 变化时回到顶部：切换列表、改搜索词都算 */
  resetKey: string;
  onFetchNextPage: () => void;
  onSelect: (repoId: string, checked: boolean) => void;
  onToggleList: (repo: CardRepo, listId: string) => void;
  onUnstar: (repo: CardRepo) => void;
  onRemoveFromList: (repo: CardRepo, listId: string) => void;
}

export default function RepoGrid({
  repos,
  lists,
  listNameById,
  membershipMap,
  membershipReady,
  pendingRepoId,
  selectionMode,
  selection,
  currentListId,
  loading,
  emptyText,
  emptyHint,
  hasNextPage,
  isFetchingNextPage,
  resetKey,
  onFetchNextPage,
  onSelect,
  onToggleList,
  onUnstar,
  onRemoveFromList,
}: RepoGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const grid = useVirtualGrid(scrollRef, {
    itemCount: repos.length,
    rowHeight: CARD_HEIGHT,
    gap: CARD_GAP,
  });
  const { scrollToTop, nearEnd } = grid;

  // 换列表/改搜索后视口里的数据整体变了，继续停在原来的滚动位置没有意义
  useEffect(() => {
    scrollToTop();
  }, [resetKey, scrollToTop]);

  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetchingNextPage) onFetchNextPage();
  }, [nearEnd, hasNextPage, isFetchingNextPage, onFetchNextPage]);

  const rows: number[] = [];
  for (let row = grid.startRow; row < grid.endRow; row += 1) rows.push(row);

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
      {loading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-[132px] rounded-xl" />
          ))}
        </div>
      )}

      {!loading && repos.length === 0 && (
        <div className="mx-auto mt-20 flex max-w-xs flex-col items-center text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Star className="size-5" />
          </div>
          <p className="mt-3 text-sm font-medium">{emptyText}</p>
          {emptyHint && <p className="mt-1 text-xs leading-5 text-muted-foreground">{emptyHint}</p>}
        </div>
      )}

      {!loading && repos.length > 0 && (
        <div className="relative" style={{ height: grid.totalHeight }}>
          {rows.map((row) => {
            const start = row * grid.columns;
            const rowRepos = repos.slice(start, start + grid.columns);
            return (
              <div
                key={row}
                className="absolute inset-x-0"
                style={{
                  top: row * grid.stride,
                  display: 'grid',
                  gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))`,
                  gap: CARD_GAP,
                }}
              >
                {rowRepos.map((repo) => (
                  <RepoCard
                    key={repo.id}
                    repo={repo}
                    lists={lists}
                    memberListIds={membershipMap.get(repo.id) ?? []}
                    listNameById={listNameById}
                    busy={pendingRepoId === repo.id}
                    membershipReady={membershipReady}
                    selectionMode={selectionMode}
                    selected={selection.has(repo.id)}
                    currentListId={currentListId}
                    onSelect={(checked) => onSelect(repo.id, checked)}
                    onToggleList={(listId) => onToggleList(repo, listId)}
                    onUnstar={() => onUnstar(repo)}
                    onRemoveFromList={(listId) => onRemoveFromList(repo, listId)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}

      {!loading && hasNextPage && (
        <div className="mt-5 flex justify-center">
          <Button
            variant="outline"
            size="sm"
            onClick={onFetchNextPage}
            disabled={isFetchingNextPage}
            className="rounded-full px-4"
          >
            {isFetchingNextPage ? (
              <>
                <Loader2 className="size-3 animate-spin" /> 加载中…
              </>
            ) : (
              '加载更多'
            )}
          </Button>
        </div>
      )}
    </div>
  );
}