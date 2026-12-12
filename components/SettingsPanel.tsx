import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Eye, EyeOff, Loader2, LogOut } from 'lucide-react';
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
    <div className="mx-auto w-full max-w-2xl space-y-5 px-6 py-8">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">设置</h2>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
          Token 只保存在本机浏览器的扩展存储中，不会上传到任何服务器。
        </p>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>GitHub Personal Access Token</CardTitle>
            <CardDescription>
              两种 Token 都可用：classic 需勾选 <code className="rounded bg-muted px-1">repo</code> 与{' '}
              <code className="rounded bg-muted px-1">user</code>，细粒度只需勾{' '}
              <code className="rounded bg-muted px-1">Starring</code>（读写）。创建页已预填所需权限，选有效期后生成并粘贴到这里，失焦自动保存。
            </CardDescription>
          </div>
          {initialToken && (
            <Badge variant="outline" className="shrink-0 font-mono font-normal" title="当前已保存的 Token">
              {maskToken(initialToken)}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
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
            <Button variant="outline" size="default" asChild className="h-9 shrink-0">
              <a href={CREATE_TOKEN_URL} target="_blank" rel="noreferrer">
                创建 Token
              </a>
            </Button>
          </div>

          <div className="flex min-h-6 items-center gap-2 text-[13px]">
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
            {initialToken && !saving && (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto text-muted-foreground hover:text-destructive"
                onClick={() => {
                  setToken('');
                  void persistToken('');
                }}
              >
                <LogOut className="size-3" /> 清除 Token
              </Button>
            )}
          </div>

          <details className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
            <summary className="cursor-pointer font-medium text-foreground/80">
              用细粒度 Token（权限更小）
            </summary>
            <p className="mt-1.5 leading-5">
              细粒度 Token 只需 <code className="rounded bg-muted px-1">Starring</code>{' '}
              读写：星标读取、Lists 查询与归类写入都覆盖，不用勾任何仓库权限。
            </p>
            <a
              href={CREATE_FINE_GRAINED_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-link hover:underline"
            >
              创建细粒度 Token（勾 Starring 读写）↗
            </a>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>连接状态</CardTitle>
          <CardDescription>保存 Token 后会自动验证一次。</CardDescription>
        </CardHeader>
        <CardContent className="pt-3">
          {viewerQ.isLoading && (
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> 正在验证…
            </p>
          )}
          {viewerError && (
            <div className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-[13px]">
              <p className="font-medium text-destructive">{viewerError.title}</p>
              {viewerError.hint && (
                <p className="mt-0.5 leading-5 text-destructive/80">{viewerError.hint}</p>
              )}
            </div>
          )}
          {viewerQ.isSuccess && (
            <div className="flex items-center gap-2.5">
              <img src={viewerQ.data.avatarUrl} alt="" className="size-8 rounded-full ring-1 ring-border" />
              <div className="text-[13px]">
                <p className="font-medium">{viewerQ.data.login}</p>
                <p className="mt-0.5 text-muted-foreground">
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