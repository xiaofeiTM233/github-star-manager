import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, Eye, EyeOff, Loader2, LogOut } from 'lucide-react';
import { fetchViewer } from '../lib/github/queries';
import { describeError } from '../lib/github/errors';
import { maskToken } from '../lib/format';
import { loadToken, saveToken } from '../lib/storage';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';

interface SettingsPanelProps {
  /** Token 变更后由上层决定刷新哪些缓存 */
  onSaved: () => void;
}

const CREATE_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=repo,user&description=GitHub%20Star%20%E7%AE%A1%E7%90%86%E5%99%A8';
const CREATE_FINE_GRAINED_URL =
  'https://github.com/settings/personal-access-tokens/new?name=GitHub%20Star%20%E7%AE%A1%E7%90%86%E5%99%A8&description=%E7%AE%A1%E7%90%86%20GitHub%20%E6%98%9F%E6%A0%87%E4%B8%8E%E5%88%97%E8%A1%A8&starring=write&expires_in=none';

/** 设置面板：管理 GitHub Token */
export default function SettingsPanel({ onSaved }: SettingsPanelProps) {
  const [token, setToken] = useState('');
  const [initialToken, setInitialToken] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const viewerQ = useQuery({ queryKey: ['viewer'], queryFn: fetchViewer, retry: false });
  const viewerError = viewerQ.error ? describeError(viewerQ.error) : null;

  useEffect(() => {
    let cancelled = false;
    loadToken()
      .then((value) => {
        if (cancelled) return;
        setToken(value);
        setInitialToken(value);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistToken = async (value: string) => {
    setSaving(true);
    setSaveError(null);
    try {
      await saveToken(value);
      setInitialToken(value.trim());
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1500);
      onSaved();
    } catch (error) {
      setSaveError(describeError(error).title);
    } finally {
      setSaving(false);
    }
  };

  const handleBlur = () => {
    if (!loaded || saving) return;
    if (token.trim() === initialToken.trim()) return;
    void persistToken(token);
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-[13px]">Personal Access Token</CardTitle>
            <CardDescription>
              classic 与细粒度都可用，细粒度权限更小。Token 只存本机扩展存储，粘贴后失焦自动保存。
            </CardDescription>
          </div>
          {initialToken ? (
            <Badge variant="success">已保存</Badge>
          ) : (
            <Badge variant="muted">未填写</Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          <div className="relative">
            <Input
              id="token-input"
              type={show ? 'text' : 'password'}
              value={token}
              placeholder="ghp_xxxx 或 github_pat_xxxx"
              aria-label="GitHub Personal Access Token"
              autoComplete="off"
              spellCheck={false}
              disabled={!loaded}
              onChange={(event) => setToken(event.target.value)}
              onBlur={handleBlur}
              className="h-9 pr-9 font-mono text-[13px]"
            />
            <Button
              variant="ghost"
              size="icon-sm"
              title={show ? '隐藏' : '显示'}
              aria-label={show ? '隐藏 Token' : '显示 Token'}
              onClick={() => setShow((value) => !value)}
              className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
          </div>

          {/* 两种 Token 的权限与创建入口并排常驻，不用展开折叠块才看得到 */}
          <div className="grid gap-2 sm:grid-cols-2">
            <a
              href={CREATE_TOKEN_URL}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col gap-1 rounded-lg border border-border bg-secondary/30 p-3 transition-colors hover:border-ring/40 hover:bg-secondary/60"
            >
              <span className="flex items-center justify-between gap-2 text-[13px] font-medium">
                classic Token
                <ArrowUpRight className="size-3.5 text-muted-foreground transition-colors group-hover:text-foreground" />
              </span>
              <span className="text-[12px] leading-5 text-muted-foreground">
                勾选 <code className="rounded bg-muted px-1">repo</code> 与{' '}
                <code className="rounded bg-muted px-1">user</code>
              </span>
            </a>
            <a
              href={CREATE_FINE_GRAINED_URL}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col gap-1 rounded-lg border border-border bg-secondary/30 p-3 transition-colors hover:border-ring/40 hover:bg-secondary/60"
            >
              <span className="flex items-center justify-between gap-2 text-[13px] font-medium">
                细粒度 Token
                <ArrowUpRight className="size-3.5 text-muted-foreground transition-colors group-hover:text-foreground" />
              </span>
              <span className="text-[12px] leading-5 text-muted-foreground">
                只勾 <code className="rounded bg-muted px-1">Starring</code>（读写）
              </span>
            </a>
          </div>

          <div className="flex min-h-5 items-center gap-2 text-[13px]">
            {saving && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> 保存中…
              </span>
            )}
            {saved && (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <Check className="size-3" /> 已保存
              </span>
            )}
            {saveError && <span className="text-destructive">{saveError}</span>}
          </div>
        </CardContent>

        {initialToken && !saving && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5">
            <span
              className="min-w-0 truncate font-mono text-[11px] text-muted-foreground"
              title="当前已保存的 Token"
            >
              {maskToken(initialToken)}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 text-muted-foreground hover:text-destructive"
              onClick={() => {
                setToken('');
                void persistToken('');
              }}
            >
              <LogOut className="size-3" /> 清除 Token
            </Button>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">连接状态</CardTitle>
          <CardDescription>保存 Token 后会自动验证一次。</CardDescription>
        </CardHeader>
        <CardContent className="pt-3">
          {viewerQ.isLoading && (
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> 正在验证…
            </p>
          )}
          {viewerError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[13px]">
              <p className="font-medium text-destructive">{viewerError.title}</p>
              {viewerError.hint && (
                <p className="mt-0.5 leading-5 text-destructive/80">{viewerError.hint}</p>
              )}
            </div>
          )}
          {viewerQ.isSuccess && (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5">
              <img
                src={viewerQ.data.avatarUrl}
                alt=""
                className="size-9 shrink-0 rounded-full ring-1 ring-border"
              />
              <div className="min-w-0 text-[13px]">
                <p className="truncate font-medium">{viewerQ.data.login}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  星标 {viewerQ.data.starredTotal.toLocaleString()} 个
                </p>
              </div>
              <Badge variant="success" className="ml-auto">
                已连接
              </Badge>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}