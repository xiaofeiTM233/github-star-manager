import { useState } from 'react';
import { Check, FolderClosed, FolderOpen, Loader2, Lock, Pencil, Plus, Star, X } from 'lucide-react';
import type { UserList } from '../lib/github';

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
    } finally {
      setSubmitting(false);
    }
  };

  /** 焦点离开整个表单时：已填名称则自动提交，未填则收起表单 */
  const handleCreateBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (submitting) return;
    // 焦点仍在表单内部（如从名称框切到描述框）时不触发
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (name.trim()) void submitCreate();
    else setCreating(false);
  };

  const submitRename = async () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (trimmed) await onRename(renamingId, trimmed);
    setRenamingId(null);
  };

  return (
    <aside className="w-60 shrink-0 border-r border-neutral-200 bg-white">
      <div className="flex h-full flex-col p-2">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-sm ${
            selectedListId === null
              ? 'bg-neutral-800 text-white'
              : 'hover:bg-neutral-100'
          }`}
        >
          <span className="flex items-center gap-2">
            <Star size={14} />
            全部星标
          </span>
          {allCount !== undefined && (
            <span className={selectedListId === null ? 'text-neutral-300' : 'text-neutral-400'}>
              {allCount.toLocaleString()}
            </span>
          )}
        </button>

        <div className="mt-3 flex items-center justify-between px-2.5">
          <span className="text-xs font-medium text-neutral-400">列表</span>
          <button
            type="button"
            title="新建列表"
            onClick={() => setCreating((v) => !v)}
            className="text-neutral-400 hover:text-neutral-700"
          >
            <Plus size={14} />
          </button>
        </div>

        {creating && (
          <div
            className="mx-1 mt-2 space-y-1.5 rounded-lg border border-neutral-200 p-2"
            onBlur={handleCreateBlur}
          >
            <input
              value={name}
              placeholder="列表名称"
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
              className="w-full rounded-md border border-neutral-300 px-2 py-1 text-xs outline-none focus:border-neutral-500"
            />
            <input
              value={description}
              placeholder="描述（可选）"
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
              className="w-full rounded-md border border-neutral-300 px-2 py-1 text-xs outline-none focus:border-neutral-500"
            />
            <label className="flex items-center gap-1.5 text-xs text-neutral-600">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
              />
              私有列表
            </label>
            <div className="flex justify-end gap-1">
              <button
                type="button"
                title="取消"
                onClick={() => setCreating(false)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-neutral-100"
              >
                <X size={12} />
              </button>
              <button
                type="button"
                title="创建"
                disabled={submitting}
                onClick={submitCreate}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-neutral-800 text-white hover:bg-neutral-700 disabled:opacity-50"
              >
                {submitting ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
              </button>
            </div>
          </div>
        )}

        <nav className="mt-1 flex-1 space-y-0.5 overflow-y-auto">
          {loading && (
            <p className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-neutral-400">
              <Loader2 size={12} className="animate-spin" /> 加载中…
            </p>
          )}
          {lists.map((list) => {
            const selected = selectedListId === list.id;
            if (renamingId === list.id) {
              return (
                <div key={list.id} className="px-1.5 py-1">
                  <input
                    value={renameValue}
                    autoFocus
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={submitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitRename();
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="w-full rounded-md border border-neutral-300 px-2 py-1 text-xs outline-none focus:border-neutral-500"
                  />
                </div>
              );
            }
            return (
              <div key={list.id} className="group relative">
                <button
                  type="button"
                  onClick={() => onSelect(list.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm ${
                    selected ? 'bg-neutral-800 text-white' : 'hover:bg-neutral-100'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2" title={list.description ?? list.name}>
                    {selected ? <FolderOpen size={14} /> : <FolderClosed size={14} />}
                    <span className="truncate">{list.name}</span>
                    {list.isPrivate && <Lock size={11} className="shrink-0 opacity-60" />}
                  </span>
                  <span className={selected ? 'text-neutral-300' : 'text-neutral-400'}>
                    {list.itemCount.toLocaleString()}
                  </span>
                </button>
                <div
                  className={`absolute right-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md bg-white p-0.5 shadow-sm group-hover:flex ${
                    selected ? 'bg-neutral-700' : 'border border-neutral-200'
                  }`}
                >
                  <button
                    type="button"
                    title="重命名"
                    onClick={() => {
                      setRenamingId(list.id);
                      setRenameValue(list.name);
                    }}
                    className={`inline-flex h-5 w-5 items-center justify-center rounded ${
                      selected ? 'text-white hover:bg-neutral-600' : 'hover:bg-neutral-100'
                    }`}
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    type="button"
                    title="删除列表"
                    onClick={() => onDelete(list)}
                    className={`inline-flex h-5 w-5 items-center justify-center rounded ${
                      selected ? 'text-white hover:bg-neutral-600' : 'hover:bg-neutral-100'
                    }`}
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
