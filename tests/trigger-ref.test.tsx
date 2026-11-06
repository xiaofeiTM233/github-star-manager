// @vitest-environment jsdom
import { act, createRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Button } from '../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';

/**
 * 回归护栏：Button 必须把 ref 转发到真实 DOM 节点。
 *
 * 背景（真实故障）：Button 曾是普通函数组件，Radix 的 DropdownMenuTrigger 用 asChild
 * 包它、靠 ref 拿锚点元素。ref 丢失后 anchor 为 null，Popper 的 isPositioned 永远是
 * false，弹层停在 `translate(0, -200%)`（视口外），用户看到的就是「点了完全没反应」。
 */

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom 缺少 Radix / floating-ui 依赖的浏览器 API
  class FakeResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
  // jsdom 不做布局，所有 rect 都是 0；给个稳定尺寸让 floating-ui 能算出坐标
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 100,
    bottom: 30,
    width: 100,
    height: 30,
    toJSON: () => ({}),
  };
  HTMLElement.prototype.getBoundingClientRect = () => rect as DOMRect;
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

let root: Root | undefined;

function render(ui: ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(ui);
  });
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
});

describe('Button ref 转发', () => {
  it('普通的 <Button ref> 能拿到 DOM 节点', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>按钮</Button>);
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
  });

  it('作为 DropdownMenuTrigger asChild 的子元素时，弹层不会停在视口外', async () => {
    const container = render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm">
            归类
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>菜单内容</DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = container.querySelector('button');
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
      // 等 floating-ui 的 computePosition promise 落地
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    const wrapper = document.querySelector<HTMLElement>('[data-radix-popper-content-wrapper]');
    expect(wrapper).not.toBeNull();
    // 锚点丢失时 Radix 会把弹层停在这个占位 transform 上（视口外）
    expect(wrapper?.style.transform).not.toBe('translate(0, -200%)');
  });

  it('对照：不转发 ref 的按钮会让弹层停在 translate(0, -200%)', async () => {
    function PlainButton(props: { children?: ReactNode }) {
      return <button {...props} />;
    }

    const container = render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <PlainButton>归类</PlainButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent>菜单内容</DropdownMenuContent>
      </DropdownMenu>,
    );

    await act(async () => {
      container
        .querySelector('button')
        ?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    const wrapper = document.querySelector<HTMLElement>('[data-radix-popper-content-wrapper]');
    expect(wrapper?.style.transform).toBe('translate(0, -200%)');
  });
});