/**
 * vitest 下的 wxt storage 替身：内存 Map 实现 defineItem 的三个方法。
 * 只用于单元测试，不参与扩展构建。
 */
interface StorageItem<T> {
  getValue(): Promise<T>;
  setValue(value: T): Promise<void>;
  removeValue(): Promise<void>;
}

const store = new Map<string, unknown>();

export const storage = {
  defineItem<T>(key: string, options?: { fallback?: T }): StorageItem<T> {
    return {
      async getValue() {
        return (store.has(key) ? store.get(key) : options?.fallback) as T;
      },
      async setValue(value: T) {
        store.set(key, value);
      },
      async removeValue() {
        store.delete(key);
      },
    };
  },
};

/** 仅供测试清理，业务代码不依赖 */
export function __resetStorage(): void {
  store.clear();
}