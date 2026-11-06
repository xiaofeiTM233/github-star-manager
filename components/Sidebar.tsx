import { useState, type FocusEvent } from 'react';
import { Check, FolderClosed, FolderOpen, Loader2, Lock, Pencil, Plus, Star, X } from 'lucide-react';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import { cn } from '../lib/utils';
import type { UserList } from '../lib/github/types';

interface SidebarProps {
  lists: UserList[];
  loading: boolean;
  allCount: number | undefined;
  selectedListId: string | null;
  onSelect: (id: string | null) => void;
  onCreate: (name: string, description: string, isPrivate: boolean) => Promise<void>;
  onRename: (listId: string, name: string) => Promise<void>;
  onDelete: (list: UserList) => void;
}

/** 左侧列表栏：全部星标 + 列表管理 */
export default function Sidebar({
  lists,
  loading,
  allCount,
  selectedListId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: SidebarProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const submitCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCreate(trimmed, description.trim(), isPrivate);
      setCreating(false);
      setName('');
      setDescription('');
      setIsPrivate(false);
    } catch {
      // 错误由上层横幅展示；表单保持展开，用户改完可以直接重试
    } finally {
      setSubmitting(false);
    }
  };

  /** 焦点离开整个表单时：已填名称则自动提交，未填则收起表单 */
  const handleCreateBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (submitting) return;
    // 焦点仍在表单内部（如从名称框切到描述框、点到取消按钮）时不触发
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (name.trim()) void submitCreate();
    else setCreating(false);
  };

  const submitRename = async () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    try {
      await onRename(renamingId, trimmed);
      setRenamingId(null);
    } catch {
      // 保持编辑态，错误由上层横幅展示
    }
  };

  const rowClass = (selected: boolean) =>
    cn(
      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
      selected
        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
        : 'text-foreground/75 hover:bg-sidebar-accent/70 hover:text-foreground',
    );

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
      <div className="px-2 pt-3">
        <button type="button" onClick={() => onSelect(null)} className={rowClass(selectedListId === null)}>
          <span className="flex min-w-0 items-center gap-2">
            <Star className="size-4 shrink-0" />
            <span className="truncate">全部星标</span>
          </span>
          {allCount !== undefined && (
            <span className="shrink-0 tabular-nums text-xs font-normal text-muted-foreground">
              {allCount.toLocaleString()}
            </span>
          )}
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between px-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          列表
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          title="新建列表"
          aria-label="新建列表"
          onClick={() => setCreating((value) => !value)}
          className="text-muted-foreground"
        >
          <Plus className="size-4" />
        </Button>
      </div>

      {creating && (
        <div
          className="mx-2 mt-1.5 space-y-2 rounded-lg border border-border bg-card p-2.5 shadow-xs"
          onBlur={handleCreateBlur}
        >
          <Input
            value={name}
            placeholder="列表名称"
            aria-label="列表名称"
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submitCreate();
              if (event.key === 'Escape') setCreating(false);
            }}
            className="h-8 text-sm"
          />
          <Input
            value={description}
            placeholder="描述（可选）"
            aria-label="列表描述"
            onChange={(event) => setDescription(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submitCreate();
              if (event.key === 'Escape') setCreating(false);
            }}
            className="h-8 text-sm"
          />
          <label className="flex items-center gap-2 text-[13px] text-foreground/80">
            <Checkbox
              checked={isPrivate}
              onCheckedChange={(value) => setIsPrivate(value === true)}
              aria-label="私有列表"
            />
            私有列表
          </label>
          <div className="flex justify-end gap-1.5">
            <Button
              variant="outline"
              size="sm"
              title="取消"
              aria-label="取消新建列表"
              onClick={() => setCreating(false)}
            >
              <X className="size-3.5" /> 取消
            </Button>
            <Button
              size="sm"
              title="创建"
              aria-label="创建列表"
              disabled={submitting}
              onClick={() => void submitCreate()}
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              创建
            </Button>
          </div>
        </div>
      )}

      <nav aria-label="列表" className="mt-1 flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {loading && (
          <p className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> 加载中…
          </p>
        )}

        {lists.map((list) => {
          const selected = selectedListId === list.id;
          if (renamingId === list.id) {
            return (
              <div key={list.id} className="px-1 py-1">
                <Input
                  value={renameValue}
                  aria-label={`重命名列表 ${list.name}`}
                  autoFocus
                  onChange={(event) => setRenameValue(event.target.value)}
                  onBlur={() => void submitRename()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void submitRename();
                    if (event.key === 'Escape') setRenamingId(null);
                  }}
                  className="h-8 text-sm"
                />
              </div>
            );
          }
          return (
            <div key={list.id} className="group relative">
              <button
                type="button"
                onClick={() => onSelect(list.id)}
                className={rowClass(selected)}
                title={list.description ?? list.name}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {selected ? (
                    <FolderOpen className="size-4 shrink-0" />
                  ) : (
                    <FolderClosed className="size-4 shrink-0" />
                  )}
                  <span className="truncate">{list.name}</span>
                  {list.isPrivate && <Lock className="size-3 shrink-0 opacity-70" />}
                </span>
                <span className="shrink-0 tabular-nums text-xs font-normal text-muted-foreground group-hover:opacity-0">
                  {list.itemCount.toLocaleString()}
                </span>
              </button>

              {/* 悬停操作条：用 popover 底色，避免与选中态背景冲突 */}
              <div className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 shadow-sm group-hover:flex group-focus-within:flex">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="重命名"
                  aria-label={`重命名列表 ${list.name}`}
                  onClick={() => {
                    setRenamingId(list.id);
                    setRenameValue(list.name);
                  }}
                  className="size-7 rounded text-foreground/70"
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="删除列表"
                  aria-label={`删除列表 ${list.name}`}
                  onClick={() => onDelete(list)}
                  className="size-7 rounded text-foreground/70 hover:bg-destructive/10 hover:text-destructive"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}