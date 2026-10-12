import { useQuery } from '@tanstack/react-query';
import { Loader2, Settings, Star } from 'lucide-react';
import { fetchViewer, fetchLists, formatError } from '../../lib/github';

function openDashboard(hash = ''): void {
  browser.tabs.create({ url: browser.runtime.getURL(`/dashboard.html${hash}`) });
  window.close();
}

export default function App() {
  const viewerQ = useQuery({ queryKey: ['viewer'], queryFn: fetchViewer, retry: false });
  const listsQ = useQuery({ queryKey: ['lists'], queryFn: fetchLists });

  return (
    <div className="w-[340px] p-4">
      <div className="flex items-center gap-2">
        <Star size={18} className="text-amber-500" />
        <h1 className="text-sm font-semibold">GitHub Star 管理器</h1>
      </div>

      <div className="mt-3 rounded-lg border border-neutral-200 bg-white p-3">
        {viewerQ.isLoading && (
          <p className="flex items-center gap-1.5 text-xs text-neutral-500">
            <Loader2 size={13} className="animate-spin" /> 正在连接 GitHub…
          </p>
        )}

        {viewerQ.isError && (
          <p className="break-all text-xs text-red-600">{formatError(viewerQ.error)}</p>
        )}

        {viewerQ.isSuccess && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <img
                src={viewerQ.data.avatarUrl}
                alt=""
                className="h-8 w-8 rounded-full"
              />
              <div className="text-xs">
                <div className="font-medium">{viewerQ.data.login}</div>
                <div className="text-neutral-500">
                  星标 {viewerQ.data.starredTotal.toLocaleString()}
                  {listsQ.data && ` · 列表 ${listsQ.data.length}`}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => openDashboard()}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-neutral-800 px-3 py-2 text-xs font-medium text-white hover:bg-neutral-700"
        >
          <Star size={13} />
          管理面板
        </button>
        <button
          type="button"
          onClick={() => openDashboard('#settings')}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium hover:bg-neutral-100"
        >
          <Settings size={13} />
          设置
        </button>
      </div>
    </div>
  );
}
