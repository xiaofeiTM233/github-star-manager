import { ListPlus, Loader2, Lock } from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import type { UserList } from '../lib/github/types';

interface ListMenuProps {
  lists: UserList[];
  memberListIds: string[];
  busy?: boolean;
  /**
   * 归属数据是否就绪。未就绪时**不**禁用触发器（禁用会让点击毫无反馈，用户会以为坏了），
   * 而是照常展开菜单、把条目置灰并说明原因。
   */
  membershipReady?: boolean;
  onToggle: (listId: string) => void;
}

/** 仓库卡片右上角的「归类」菜单：可连续勾选多个列表，键盘与读屏由 Radix 负责 */
export default function ListMenu({
  lists,
  memberListIds,
  busy,
  membershipReady = true,
  onToggle,
}: ListMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          title="归类到列表"
          aria-label="归类到列表"
          className="text-foreground/70 hover:bg-accent hover:text-foreground"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ListPlus className="size-4" />}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={6} className="w-72">
        <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
          归类到列表
        </DropdownMenuLabel>
        {!membershipReady ? (
          <p className="flex items-center gap-2 px-2 py-2.5 text-[13px] leading-5 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            列表归属加载中，请稍候…
          </p>
        ) : lists.length === 0 ? (
          <p className="px-2 py-2.5 text-[13px] leading-5 text-muted-foreground">
            还没有列表，先在左侧「列表」处新建
          </p>
        ) : (
          lists.map((list) => (
            <DropdownMenuCheckboxItem
              key={list.id}
              checked={memberListIds.includes(list.id)}
              // 保持菜单打开，方便一次勾选多个列表
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => onToggle(list.id)}
              className="py-2 text-[13px]"
            >
              {list.isPrivate ? (
                <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="私有列表" />
              ) : (
                <span className="size-3.5 shrink-0" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate">{list.name}</span>
              <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                {list.itemCount.toLocaleString()}
              </span>
            </DropdownMenuCheckboxItem>
          ))
        )}
        {membershipReady && lists.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <p className="px-2 py-1.5 text-xs text-muted-foreground">可连续勾选多个列表</p>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
