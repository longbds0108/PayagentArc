import { describe, expect, test } from 'bun:test';
import { linkFor, pageBounds, Reason, REQUEST_LIFETIME_SECONDS, scanPending, Status, type Req } from '@/app/requests';

const NOW = 1_800_000_000;
const to = '0x00000000000000000000000000000000000000b2' as const;

/** Builds a history of n requests, one per minute, all in the last hours unless `ageOf` says otherwise. */
function history(n: number, statusOf: (id: number) => number, ageOf: (id: number) => number = (id) => (n - id) * 60): Req[] {
  return Array.from({ length: n }, (_, id) => ({
    id,
    to,
    amount: 1_000_000n,
    createdAt: BigInt(NOW - ageOf(id)),
    expiresAt: BigInt(NOW - ageOf(id) + REQUEST_LIFETIME_SECONDS),
    status: statusOf(id),
    reason: Reason.None,
  }));
}
const pager = (all: Req[], calls?: number[]) => async (offset: number, limit: number) => {
  calls?.push(offset);
  return all.slice(offset, offset + limit);
};

describe('requests waiting for approval', () => {
  test('finds a pending request that is older than the 60 newest (regression: only the latest 60 were read)', async () => {
    const all = history(250, (id) => (id === 5 ? Status.Pending : Status.PaidAuto));
    const r = await scanPending({ count: 250, pageSize: 100, pendingStatus: Status.Pending, nowSeconds: NOW, fetchPage: pager(all) });
    expect(r.complete).toBe(true);
    expect(r.items.map((x) => x.id)).toEqual([5]);
  });

  test('returns every pending request, newest first', async () => {
    const all = history(120, (id) => (id % 40 === 0 ? Status.Pending : Status.PaidAuto));
    const r = await scanPending({ count: 120, pageSize: 50, pendingStatus: Status.Pending, nowSeconds: NOW, fetchPage: pager(all) });
    expect(r.items.map((x) => x.id)).toEqual([80, 40, 0]);
  });

  test('stops early once requests are older than their 24h lifetime', async () => {
    const calls: number[] = [];
    // ids 0..199 are two days old, ids 200..299 are recent.
    const all = history(300, () => Status.PaidAuto, (id) => (id < 200 ? 2 * 86_400 : 600));
    const r = await scanPending({ count: 300, pageSize: 100, pendingStatus: Status.Pending, nowSeconds: NOW, fetchPage: pager(all, calls) });
    expect(r.complete).toBe(true);
    expect(calls).toEqual([200, 100]);
  });

  test('a failed page read rejects instead of returning an empty list', async () => {
    const failing = async () => {
      throw new Error('rpc down');
    };
    await expect(scanPending({ count: 10, pageSize: 5, pendingStatus: Status.Pending, nowSeconds: NOW, fetchPage: failing })).rejects.toThrow('rpc down');
  });

  test('says so when the scan stops before it is done', async () => {
    const all = history(500, () => Status.PaidAuto);
    const r = await scanPending({ count: 500, pageSize: 10, pendingStatus: Status.Pending, nowSeconds: NOW, fetchPage: pager(all), maxPages: 3 });
    expect(r.complete).toBe(false);
  });
});

describe('history paging', () => {
  test('walks from newest to oldest with no overlap', () => {
    expect(pageBounds(45, 20)).toEqual({ offset: 25, limit: 20 });
    expect(pageBounds(25, 20)).toEqual({ offset: 5, limit: 20 });
    expect(pageBounds(5, 20)).toEqual({ offset: 0, limit: 5 });
    expect(pageBounds(0, 20)).toEqual({ offset: 0, limit: 0 });
  });
});

describe('transaction links match the status shown', () => {
  const requestTx = new Map([[7, '0xreq' as `0x${string}`]]);
  const resolveTx = new Map([[7, '0xres' as `0x${string}`]]);
  const maps = { requestTx, resolveTx };
  test('owner approved and rejected point at the resolving transaction', () => {
    expect(linkFor(Status.PaidApproved, 7, maps)?.hash).toBe('0xres');
    expect(linkFor(Status.Rejected, 7, maps)?.hash).toBe('0xres');
  });
  test('auto paid, waiting, declined, expired, cancelled point at the request transaction', () => {
    for (const s of [Status.PaidAuto, Status.Pending, Status.Declined, Status.Expired, Status.Cancelled]) {
      expect(linkFor(s, 7, maps)?.hash).toBe('0xreq');
    }
  });
  test('never falls back to the request transaction for an approval', () => {
    expect(linkFor(Status.PaidApproved, 7, { requestTx, resolveTx: new Map() })).toBeNull();
  });
});
