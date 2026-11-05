import { describe, expect, it } from 'vitest';
import { mapWithConcurrency } from '../lib/concurrency';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('mapWithConcurrency', () => {
  it('保持结果顺序，允许并发', async () => {
    const result = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (n) => {
      await sleep(5);
      return n * 10;
    });
    expect(result).toEqual([10, 20, 30, 40, 50]);
  });

  it('在飞请求数不超过 limit', async () => {
    let inFlight = 0;
    let peak = 0;
    await mapWithConcurrency([1, 2, 3, 4, 5, 6], 3, async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await sleep(3);
      inFlight -= 1;
    });
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThan(1);
  });

  it('任一任务失败即停止派发新任务并抛出原错误', async () => {
    const dispatched: number[] = [];
    const boom = new Error('boom');

    await expect(
      mapWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (n) => {
        dispatched.push(n);
        await sleep(2);
        if (n === 2) throw boom;
        return n;
      }),
    ).rejects.toBe(boom);

    // 两个 worker 首轮各取一个，2 失败后不应再继续派发剩余 3..6
    expect(dispatched).toContain(2);
    expect(dispatched.length).toBeLessThan(6);
  });

  it('空数组直接返回空结果', async () => {
    await expect(mapWithConcurrency([], 3, async () => 1)).resolves.toEqual([]);
  });

  it('limit 超过任务数时不会多开 worker', async () => {
    let peak = 0;
    let inFlight = 0;
    await mapWithConcurrency([1, 2], 10, async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await sleep(3);
      inFlight -= 1;
    });
    expect(peak).toBe(2);
  });
});