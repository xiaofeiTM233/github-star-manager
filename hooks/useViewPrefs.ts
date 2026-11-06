import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_VIEW_PREFS, viewPrefsItem, type ViewPrefs } from '../lib/storage';

/** 视图偏好（网格/列表、内容宽度）：启动读一次，改动即时生效并落盘 */
export function useViewPrefs(): readonly [ViewPrefs, (patch: Partial<ViewPrefs>) => void] {
  const [prefs, setPrefs] = useState<ViewPrefs>(DEFAULT_VIEW_PREFS);

  useEffect(() => {
    let cancelled = false;
    void viewPrefsItem
      .getValue()
      .then((stored) => {
        if (!cancelled && stored) setPrefs({ ...DEFAULT_VIEW_PREFS, ...stored });
      })
      .catch(() => {
        // 读偏好失败不算错误，用默认值继续
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback((patch: Partial<ViewPrefs>) => {
    setPrefs((previous) => {
      const next = { ...previous, ...patch };
      void viewPrefsItem.setValue(next).catch(() => undefined);
      return next;
    });
  }, []);

  return [prefs, update] as const;
}