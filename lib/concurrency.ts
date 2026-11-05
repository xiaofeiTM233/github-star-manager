/**
 * 并发受限的批量执行。
 * GitHub GraphQL 配额是点数制，列表归属需要逐个列表拉取，全部并发会瞬间打满配额，
 * 因此所有批量请求都走这里（默认 3 路）。
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const size = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;
  let failure: unknown = null;

  const runners = Array.from({ length: size }, async () => {
    while (!failure && cursor < items.length) {
      const index = cursor++;
      try {
        results[index] = await worker(items[index] as T, index);
      } catch (error) {
        failure = error;
        throw error;
      }
    }
  });

  await Promise.all(runners);
  if (failure) throw failure;
  return results;
}