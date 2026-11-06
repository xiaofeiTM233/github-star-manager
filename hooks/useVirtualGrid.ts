import { useCallback, useEffect, useState } from 'react';

export interface VirtualGridOptions {
  /** 卡片总数 */
  itemCount: number;
  /** 固定卡片高度：卡片内容用 line-clamp 约束，保证行高精确，虚拟化才不会错位 */
  rowHeight: number;
  gap: number;
  overscanRows?: number;
  /** 最大列数：列表视图固定 1，网格视图由宽度档位决定（窄 1 / 标准 2 / 宽 4） */
  maxColumns?: number;
}

export interface VirtualGridResult {
  columns: number;
  totalRows: number;
  totalHeight: number;
  /** 每行占用的垂直距离（行高 + 行间距） */
  stride: number;
  startRow: number;
  /** 开区间：渲染 startRow..endRow 之间的行 */
  endRow: number;
  /** 已滚动到接近底部，可用于触发下一页 */
  nearEnd: boolean;
  scrollToTop: () => void;
}

const MIN_COL_WIDTH = 380;

/**
 * 固定行高的网格虚拟化：只渲染视口内的行，10k 星标下 DOM 数量恒定。
 * 之所以不用 @tanstack/react-virtual：这里的行高是常量，几十行代码就够，且少一个依赖。
 */
export function useVirtualGrid(
  containerRef: { readonly current: HTMLElement | null },
  options: VirtualGridOptions,
): VirtualGridResult {
  const { itemCount, rowHeight, gap, overscanRows = 4, maxColumns = 4 } = options;
  const stride = rowHeight + gap;

  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      setScrollTop(element.scrollTop);
      setViewport((previous) => {
        const width = element.clientWidth;
        const height = element.clientHeight;
        return previous.width === width && previous.height === height
          ? previous
          : { width, height };
      });
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    measure();
    element.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(element);

    return () => {
      element.removeEventListener('scroll', schedule);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [containerRef]);

  // 宽度装得下几列就排几列，但不超过档位允许的上限
  const fits = Math.floor((viewport.width + gap) / (MIN_COL_WIDTH + gap));
  const columns = Math.max(1, Math.min(maxColumns, fits));

  const totalRows = Math.ceil(itemCount / columns);
  const totalHeight = totalRows > 0 ? totalRows * stride - gap : 0;
  const startRow = Math.max(0, Math.floor(scrollTop / stride) - overscanRows);
  const visibleRows = Math.max(1, Math.ceil(viewport.height / stride) + overscanRows * 2);
  const endRow = Math.min(totalRows, startRow + visibleRows);

  const scrollToTop = useCallback(() => {
    containerRef.current?.scrollTo({ top: 0 });
    setScrollTop(0);
  }, [containerRef]);

  return {
    columns,
    totalRows,
    totalHeight,
    stride,
    startRow,
    endRow,
    nearEnd: totalRows > 0 && endRow >= totalRows - 1,
    scrollToTop,
  };
}