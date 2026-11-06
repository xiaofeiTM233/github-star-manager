import { ChevronDown, Loader2, StarOff, X } from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import type { UserList } from '../lib/github/types';

interface SelectionBarProps {
  count: number;
  lists: UserList[];
  busy: boolean;
  onAddToList: (listId: string) => void;
  onUnstar: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}

/** 多选后的批量操作条（悬浮在网格底部） */
export default function SelectionBar({
  count,
  lists,
  busy,
  onAddToList,
  onUnstar,
  onSelectAll,
  onClear,
}: SelectionBarProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4">
      <div
        role="toolbar"
        aria-label="批量操作"
        className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-popover px-2 py-1.5 text-[13px] text-popover-foreground shadow-xl"
      >
        <span className="shrink-0 px-1.5 tabular-nums text-muted-foreground" aria-live="polite">
          已选 <span className="font-semibold text-foreground">{count}</span> 项
        </span>
        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={busy || lists.length === 0}>
            <Button variant="ghost" size="sm" className="shrink-0 px-2">
              {lists.length === 0 ? '还没有列表' : '归入列表'}
              <ChevronDown className="size-3.5 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>{count} 个仓库归入</DropdownMenuLabel>
            {lists.map((list) => (
              <DropdownMenuItem key={list.id} onSelect={() => onAddToList(list.id)}>
                <span className="truncate">{list.name}</span>
                <span className="ml-auto tabular-nums text-xs text-muted-foreground">
                  {list.itemCount.toLocaleString()}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button variant="ghost" size="sm" onClick={onSelectAll} disabled={busy}>
          全选已加载
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onUnstar}
          disabled={busy}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <StarOff className="size-3.5" />}
          取消星标
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          title="退出多选"
          aria-label="退出多选"
          onClick={onClear}
          disabled={busy}
          className="rounded-full text-muted-foreground"
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}