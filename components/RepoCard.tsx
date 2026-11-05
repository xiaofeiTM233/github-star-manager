import { FolderMinus, Star, StarOff } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import ListMenu from './ListMenu';
import { cn } from '../lib/utils';
import { languageColor } from '../lib/languages';
import { formatCount, formatDate } from '../lib/format';
import type { CardRepo, UserList } from '../lib/github/types';

interface RepoCardProps {
  repo: CardRepo;
  lists: UserList[];
  memberListIds: string[];
  listNameById: Map<string, string>;
  busy: boolean;
  /** 归属快照是否可信；不可信时禁止写入 */
  membershipReady: boolean;
  selectionMode: boolean;
  selected: boolean;
  /** 当前正查看的列表（列表视图下提供「移出本列表」） */
  currentListId: string | null;
  onSelect: (checked: boolean) => void;
  onToggleList: (listId: string) => void;
  onUnstar: () => void;
  onRemoveFromList: (listId: string) => void;
}

const MAX_BADGES = 2;

/** 仓库卡片：固定 132px 高，虚拟滚动依赖这个常量 */
export default function RepoCard({
  repo,
  lists,
  memberListIds,
  listNameById,
  busy,
  membershipReady,
  selectionMode,
  selected,
  currentListId,
  onSelect,
  onToggleList,
  onUnstar,
  onRemoveFromList,
}: RepoCardProps) {
  const badges = memberListIds
    .map((id) => ({ id, name: listNameById.get(id) }))
    .filter((badge): badge is { id: string; name: string } => !!badge.name);
  const visibleBadges = badges.slice(0, MAX_BADGES);
  const hiddenBadgeCount = badges.length - visibleBadges.length;
  const starredAt = formatDate(repo.starredAt);

  return (
    <div
      className={cn(
        'group relative flex h-[132px] flex-col overflow-hidden rounded-xl border p-3.5 transition-all duration-150',
        selected
          ? 'border-ring/60 bg-accent/70 ring-1 ring-ring/20'
          : 'border-border bg-card hover:border-ring/30 hover:shadow-sm',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {selectionMode && (
            <Checkbox
              checked={selected}
              onCheckedChange={(value) => onSelect(value === true)}
              aria-label={`选择 ${repo.nameWithOwner}`}
            />
          )}
          <a
            href={repo.url}
            target="_blank"
            rel="noreferrer"
            className="truncate text-sm font-semibold leading-5 text-link hover:underline"
            title={repo.nameWithOwner}
          >
            {repo.nameWithOwner}
          </a>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100">
          <Button
            variant="ghost"
            size="icon-sm"
            title="取消星标"
            aria-label={`取消星标 ${repo.nameWithOwner}`}
            onClick={onUnstar}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <StarOff className="size-3.5" />
          </Button>
          {currentListId && (
            <Button
              variant="ghost"
              size="icon-sm"
              title="从当前列表移除"
              aria-label={`从当前列表移除 ${repo.nameWithOwner}`}
              onClick={() => onRemoveFromList(currentListId)}
              className="text-muted-foreground hover:bg-amber-500/10 hover:text-amber-600"
            >
              <FolderMinus className="size-3.5" />
            </Button>
          )}
          <ListMenu
            lists={lists}
            memberListIds={memberListIds}
            busy={busy}
            disabled={!membershipReady}
            disabledReason="列表归属尚未加载完成，请稍候"
            onToggle={onToggleList}
          />
        </div>
      </div>

      <p className="mt-1 line-clamp-2 min-h-8 text-xs leading-4 text-muted-foreground">
        {repo.description ?? <span className="text-muted-foreground/60">暂无描述</span>}
      </p>

      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
        {repo.primaryLanguage && (
          <span className="inline-flex min-w-0 max-w-[7rem] items-center gap-1">
            <span
              className="lang-dot shrink-0"
              style={{ backgroundColor: languageColor(repo.primaryLanguage.name) }}
            />
            <span className="truncate">{repo.primaryLanguage.name}</span>
          </span>
        )}
        <span
          className="inline-flex shrink-0 items-center gap-1"
          title={`${repo.stargazerCount} stars`}
        >
          <Star className="size-3" />
          {formatCount(repo.stargazerCount)}
        </span>
        {starredAt && <span className="min-w-0 truncate">星标于 {starredAt}</span>}
      </div>

      <div className="mt-1 flex h-4 items-center gap-1 overflow-hidden">
        {visibleBadges.map((badge) => (
          <Badge
            key={badge.id}
            variant="muted"
            className="max-w-32 truncate px-1.5 py-0 text-[10px] font-normal"
            title={badge.name}
          >
            {badge.name}
          </Badge>
        ))}
        {hiddenBadgeCount > 0 && (
          <Badge
            variant="muted"
            className="shrink-0 px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
            title={badges
              .slice(MAX_BADGES)
              .map((badge) => badge.name)
              .join('、')}
          >
            +{hiddenBadgeCount}
          </Badge>
        )}
      </div>
    </div>
  );
}