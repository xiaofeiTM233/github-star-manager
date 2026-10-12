import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { tokenItem } from '../lib/storage';
import { fetchViewer, formatError } from '../lib/github';

/** 设置面板：管理 GitHub Token */
export default function SettingsPanel() {
  const qc = useQueryClient();
  const [token, setToken] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);

  const viewerQ = useQuery({ queryKey: ['viewer'], queryFn: fetchViewer, retry: false });

  useEffect(() => {
    tokenItem.getValue().then((v) => {
      setToken(v);
      setLoaded(true);
    });
  }, []);

  const saveToken = async () => {
    await tokenItem.setValue(token.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    await qc.invalidateQueries();
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 p-6">
      <h2 className="text-base font-semibold">设置</h2>

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <label className="text-sm font-medium" htmlFor="token-input">
          GitHub Personal Access Token
        </label>
        <p className="mt-1 text-xs leading-5 text-neutral-500">
          点击下方「创建 Token」，权限已预选好（经典 Token，<code className="mx-1 rounded bg-neutral-100 px-1">repo</code>
          +
          <code className="mx-1 rounded bg-neutral-100 px-1">user</code>
          scope，归类仓库到列表的写入操作必需
          <code className="mx-1 rounded bg-neutral-100 px-1">user</code>
          ），进入后无需勾选任何选项，选一个有效期，点页面底部「Generate
          token」，复制生成的令牌粘贴到输入框（失焦自动保存）。Token 仅保存在本机浏览器中。
        </p>
        <div className="mt-2 flex items-center gap-2">
          <div className="relative flex-1">
            <input
              id="token-input"
              type={show ? 'text' : 'password'}
              value={token}
              placeholder="ghp_xxxx 或 github_pat_xxxx"
              disabled={!loaded}
              onChange={(e) => setToken(e.target.value)}
              onBlur={saveToken}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 pr-9 font-mono text-xs outline-none focus:border-neutral-500"
            />
            <button
              type="button"
              title={show ? '隐藏' : '显示'}
              onClick={() => setShow((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
            >
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <a
            href="https://github.com/settings/tokens/new?scopes=repo,user&description=GitHub%20Star%20%E7%AE%A1%E7%90%86%E5%99%A8"
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-lg border border-neutral-300 px-3 py-2 text-xs hover:bg-neutral-100"
          >
            创建 Token
          </a>
        </div>
        <details className="mt-2 text-xs text-neutral-500">
          <summary className="cursor-pointer hover:text-neutral-700">
            想用更小权限的细粒度 Token？
          </summary>
          <p className="mt-1">
            实测细粒度 Token 仅勾 Starring 权限时，Lists 相关 GraphQL 查询会返回 502（GitHub
            服务端兼容问题），不建议使用。
          </p>
          <a
            href="https://github.com/settings/personal-access-tokens/new?name=GitHub%20Star%20%E7%AE%A1%E7%90%86%E5%99%A8&description=%E7%AE%A1%E7%90%86%20GitHub%20%E6%98%9F%E6%A0%87%E4%B8%8E%E5%88%97%E8%A1%A8&starring=write&expires_in=none"
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-sky-700 hover:underline"
          >
            创建细粒度 Token（仅 Starring，可能 502）↗
          </a>
        </details>
        {saved && <p className="mt-2 text-xs text-emerald-600">已保存</p>}
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <h3 className="text-sm font-medium">连接状态</h3>
        {viewerQ.isLoading && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <Loader2 size={13} className="animate-spin" /> 正在验证…
          </p>
        )}
        {viewerQ.isError && (
          <p className="mt-2 break-all text-xs text-red-600">{formatError(viewerQ.error)}</p>
        )}
        {viewerQ.isSuccess && (
          <p className="mt-2 flex items-center gap-2 text-xs text-neutral-700">
            <img src={viewerQ.data.avatarUrl} alt="" className="h-5 w-5 rounded-full" />
            已登录：{viewerQ.data.login}
            （星标 {viewerQ.data.starredTotal.toLocaleString()} 个）
          </p>
        )}
      </div>
    </div>
  );
}
