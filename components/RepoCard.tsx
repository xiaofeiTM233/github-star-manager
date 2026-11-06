import { BookOpenText, FolderMinus, Star, StarOff } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import ListMenu from './ListMenu';
import { cn } from '../lib/utils';
import { languageColor } from '../lib/languages';
import { formatCount, formatDate } from '../lib/format';
import type { CardRepo, UserList } from '../lib/github/types';
import type { RepoLayout } from '../lib/storage';

/**
 * 卡片固定高度：虚拟滚动按行高计算位置，改这里必须同步 RepoGrid 的 rowHeight。
 * 数值与组件里的 h-[156px] / h-[108px] 保持一致。
 */
export const CARD_HEIGHT: Record<RepoLayout, number> = { grid: 164, list: 116 };

interface RepoCardProps {
  repo: CardRepo;
  lists: UserList[];
  memberListIds: string[];
  listNameById: Map<string, string>;
  busy: boolean;
  /** 归属快照是否可信；不可信时菜单只读提示（仍会展开，避免点击毫无反馈） */
  membershipReady: boolean;
  selectionMode: boolean;
  selected: boolean;
  /** 当前正查看的列表（列表视图下提供「移出本列表」） */
  currentListId: string | null;
  layout?: RepoLayout;
  onSelect: (checked: boolean) => void;
  onToggleList: (listId: string) => void;
  onUnstar: () => void;
  onRemoveFromList: (listId: string) => void;
}

const MAX_BADGES = 2;

/** 仓库卡片：网格与列表两种布局，共用同一套操作 */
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
  layout = 'grid',
  onSelect,
  onToggleList,
  onUnstar,
  onRemoveFromList,
}: RepoCardProps) {
  const isList = layout === 'list';
  const badges = memberListIds
    .map((id) => ({ id, name: listNameById.get(id) }))
    .filter((badge): badge is { id: string; name: string } => !!badge.name);
  const visibleBadges = badges.slice(0, MAX_BADGES);
  const hiddenBadgeCount = badges.length - visibleBadges.length;
  const starredAt = formatDate(repo.starredAt);
  const deepwikiUrl = `https://deepwiki.com/${repo.nameWithOwner}`;

  const renderBadges = () => (
    <>
      {visibleBadges.map((badge) => (
        <Badge
          key={badge.id}
          variant="muted"
          className="max-w-40 truncate px-2 py-0 text-[11px] font-normal"
          title={badge.name}
        >
          {badge.name}
        </Badge>
      ))}
      {hiddenBadgeCount > 0 && (
        <Badge
          variant="muted"
          className="shrink-0 px-2 py-0 text-[11px] font-normal text-muted-foreground"
          title={badges
            .slice(MAX_BADGES)
            .map((badge) => badge.name)
            .join('、')}
        >
          +{hiddenBadgeCount}
        </Badge>
      )}
    </>
  );

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border bg-card p-4 shadow-xs transition-all duration-150',
        isList ? 'h-[116px]' : 'h-[164px]',
        selected
          ? 'border-ring bg-accent ring-2 ring-ring/25'
          : 'border-border hover:border-foreground/25 hover:shadow-md',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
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
            className="truncate text-[15px] font-semibold leading-6 text-link hover:underline"
            title={repo.nameWithOwner}
          >
            {repo.nameWithOwner}
          </a>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="text-foreground/70 hover:bg-accent hover:text-foreground"
          >
            <a
              href={deepwikiUrl}
              target="_blank"
              rel="noreferrer"
              title="在 DeepWiki 打开"
              aria-label={`在 DeepWiki 打开 ${repo.nameWithOwner}`}
            >
              <BookOpenText className="size-4" />
            </a>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="取消星标"
            aria-label={`取消星标 ${repo.nameWithOwner}`}
            onClick={onUnstar}
            className="text-foreground/70 hover:bg-destructive/10 hover:text-destructive"
          >
            <StarOff className="size-4" />
          </Button>
          {currentListId && (
            <Button
              variant="ghost"
              size="icon-sm"
              title="从当前列表移除"
              aria-label={`从当前列表移除 ${repo.nameWithOwner}`}
              onClick={() => onRemoveFromList(currentListId)}
              className="text-foreground/70 hover:bg-amber-500/10 hover:text-amber-700"
            >
              <FolderMinus className="size-4" />
            </Button>
          )}
          <ListMenu
            lists={lists}
            memberListIds={memberListIds}
            busy={busy}
            membershipReady={membershipReady}
            onToggle={onToggleList}
          />
        </div>
      </div>

      <p
        className={cn(
          'mt-1.5 text-[13px] leading-[1.55] text-muted-foreground',
          isList ? 'line-clamp-1' : 'line-clamp-2',
        )}
      >
        {repo.description ?? <span className="text-muted-foreground/60">暂无描述</span>}
      </p>

      <div
        className={cn(
          'mt-auto flex items-center gap-x-3 pt-2 text-[13px] text-muted-foreground',
          // 列表布局高度固定 108px，元信息行必须单行不换行，否则会被裁掉
          isList ? 'overflow-hidden whitespace-nowrap' : 'flex-wrap gap-y-1.5',
        )}
      >
        {repo.primaryLanguage && (
          <span className="inline-flex min-w-0 max-w-[8.5rem] shrink-0 items-center gap-1.5">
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
          <Star className="size-3.5" />
          {formatCount(repo.stargazerCount)}
        </span>
        {starredAt && <span className="shrink-0">星标于 {starredAt}</span>}
        {isList && (
          <span className="flex min-w-0 shrink items-center gap-1 overflow-hidden">
            {renderBadges()}
          </span>
        )}
      </div>

      {!isList && (
        <div className="mt-1.5 flex h-5 items-center gap-1 overflow-hidden">{renderBadges()}</div>
      )}
    </div>
  );
}