import { useEffect, useRef, useState } from 'react';
import { ListPlus, Loader2 } from 'lucide-react';
import type { UserList } from '../lib/github';

interface ListMenuProps {
  lists: UserList[];
  memberListIds: string[];
  busy?: boolean;
  onToggle: (listId: string) => void;
}

/** 仓库卡片右上角的「归类」下拉菜单 */
export default function ListMenu({ lists, memberListIds, busy, onToggle }: ListMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        title="归类到列表"
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-200 hover:text-neutral-800"
        onClick={() => setOpen((v) => !v)}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <ListPlus size={15} />}
      </button>
      {open && (
        <div className="absolute right-0 top-8 z-20 w-56 rounded-lg border border-neutral-200 bg-white py-1 shadow-lg">
          {lists.length === 0 && (
            <div className="px-3 py-2 text-xs text-neutral-500">还没有列表，先在左侧新建</div>
          )}
          {lists.map((list) => {
            const checked = memberListIds.includes(list.id);
            return (
              <button
                key={list.id}
                type="button"
                className="flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-neutral-100"
                onClick={() => onToggle(list.id)}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span className="truncate">{list.name}</span>
                  {list.isPrivate && <span className="text-[10px] text-neutral-400">私有</span>}
                </span>
                <span
                  className={`ml-2 h-4 w-4 shrink-0 rounded border ${
                    checked
                      ? 'border-neutral-700 bg-neutral-700 text-white'
                      : 'border-neutral-300'
                  } flex items-center justify-center text-[10px] leading-none`}
                >
                  {checked ? '✓' : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
