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
  /** 归属数据未就绪时禁用：此时勾选状态不可信，写入会覆盖掉未知归属 */
  disabled?: boolean;
  disabledReason?: string;
  onToggle: (listId: string) => void;
}

/** 仓库卡片右上角的「归类」菜单：可连续勾选多个列表，键盘与读屏由 Radix 负责 */
export default function ListMenu({
  lists,
  memberListIds,
  busy,
  disabled,
  disabledReason,
  onToggle,
}: ListMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button
          variant="ghost"
          size="icon-sm"
          title={disabled ? disabledReason : '归类到列表'}
          aria-label="归类到列表"
          className="text-muted-foreground hover:text-foreground"
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ListPlus className="size-4" />
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>归类到列表</DropdownMenuLabel>
        {lists.length === 0 && (
          <p className="px-2 py-2 text-xs text-muted-foreground">还没有列表，先在左侧新建</p>
        )}
        {lists.map((list) => (
          <DropdownMenuCheckboxItem
            key={list.id}
            checked={memberListIds.includes(list.id)}
            // 保持菜单打开，方便一次勾选多个列表
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() => onToggle(list.id)}
          >
            <span className="truncate">{list.name}</span>
            {list.isPrivate && (
              <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="私有列表" />
            )}
          </DropdownMenuCheckboxItem>
        ))}
        {lists.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <p className="px-2 py-1 text-[10px] text-muted-foreground">可连续勾选多个列表</p>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}