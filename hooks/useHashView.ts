import { useCallback, useEffect, useState } from 'react';

export type DashboardView = 'stars' | 'settings';

function readView(): DashboardView {
  return window.location.hash.includes('settings') ? 'settings' : 'stars';
}

function hashFor(view: DashboardView): string {
  return view === 'settings' ? '#settings' : '';
}

/**
 * 视图状态同步到 URL hash：刷新后停留在原视图，设置页链接可被直接打开，
 * 浏览器前进/后退（手动改 hash）也能生效。
 */
export function useHashView(): [DashboardView, (view: DashboardView) => void] {
  const [view, setView] = useState<DashboardView>(readView);

  useEffect(() => {
    const sync = () => setView(readView());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const navigate = useCallback((next: DashboardView) => {
    const nextHash = hashFor(next);
    if (window.location.hash !== nextHash) {
      // replaceState 不产生历史记录：来回切换主视图/设置不该污染后退栈
      const { pathname, search } = window.location;
      window.history.replaceState(null, '', `${pathname}${search}${nextHash}`);
    }
    setView(next);
  }, []);

  return [view, navigate];
}