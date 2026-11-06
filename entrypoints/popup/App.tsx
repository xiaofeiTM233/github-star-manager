import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, Loader2, Settings, Star } from 'lucide-react';
import { describeError } from '../../lib/github/errors';
import { fetchLists, fetchViewer } from '../../lib/github/queries';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';

function openDashboard(hash = ''): void {
  void browser.tabs.create({ url: browser.runtime.getURL(`/dashboard.html${hash}`) });
  window.close();
}

export default function App() {
  const viewerQ = useQuery({ queryKey: ['viewer'], queryFn: fetchViewer, retry: false });
  const listsQ = useQuery({ queryKey: ['lists'], queryFn: fetchLists, retry: false });
  const viewerError = viewerQ.error ? describeError(viewerQ.error) : null;

  return (
    <div className="w-[340px] bg-background p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <Star className="size-4" fill="currentColor" strokeWidth={0} />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold leading-tight">GitHub Star 管理器</h1>
          <p className="text-[13px] text-muted-foreground">浏览 Stars，归类到 Lists</p>
        </div>
      </div>

      <Card className="mt-3">
        <CardContent className="p-3">
          {viewerQ.isLoading && (
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> 正在连接 GitHub…
            </p>
          )}

          {viewerError && (
            <div className="text-[13px]">
              <p className="font-medium text-destructive">{viewerError.title}</p>
              {viewerError.hint && (
                <p className="mt-0.5 break-words leading-5 text-muted-foreground">
                  {viewerError.hint}
                </p>
              )}
              {(viewerError.kind === 'no-token' || viewerError.kind === 'auth') && (
                <Button size="sm" className="mt-2" onClick={() => openDashboard('#settings')}>
                  去设置填写 Token
                </Button>
              )}
            </div>
          )}

          {viewerQ.isSuccess && (
            <>
              <div className="flex items-center gap-2.5">
                <img
                  src={viewerQ.data.avatarUrl}
                  alt=""
                  className="size-9 rounded-full ring-1 ring-border"
                />
                <div className="min-w-0 text-[13px]">
                  <p className="truncate font-semibold">{viewerQ.data.login}</p>
                  <p className="mt-0.5 text-muted-foreground">已连接 GitHub</p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Badge variant="muted">
                  星标 {viewerQ.data.starredTotal.toLocaleString()}
                </Badge>
                {listsQ.data && (
                  <Badge variant="muted">列表 {listsQ.data.length.toLocaleString()}</Badge>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={() => openDashboard()}>
          <LayoutGrid className="size-3.5" />
          管理面板
        </Button>
        <Button variant="outline" className="flex-1" onClick={() => openDashboard('#settings')}>
          <Settings className="size-3.5" />
          设置
        </Button>
      </div>
    </div>
  );
}