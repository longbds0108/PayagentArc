/** Contract enums, mirrored from AgentPayWallet.sol. */
export const Status = { Pending: 0, PaidAuto: 1, PaidApproved: 2, Rejected: 3, Declined: 4, Expired: 5, Cancelled: 6 } as const;
export const Reason = { None: 0, OverPerTxLimit: 1, OverDailyLimit: 2, RecipientNotAllowed: 3, InsufficientBalance: 4 } as const;

/** A payment request as the wallet contract reports it, with its effective status. */
export interface Req {
  id: number;
  to: `0x${string}`;
  amount: bigint;
  createdAt: bigint;
  expiresAt: bigint;
  status: number;
  reason: number;
}

/** Requests expire 24 hours after creation, so anything older than this can no longer be pending. */
export const REQUEST_LIFETIME_SECONDS = 24 * 60 * 60;
const SAFETY_MARGIN_SECONDS = 60 * 60;

/** Bounds of the next page when walking requests from newest to oldest. `end` is exclusive. */
export function pageBounds(end: number, size: number): { offset: number; limit: number } {
  const offset = Math.max(0, end - size);
  return { offset, limit: end - offset };
}

export interface PendingScan {
  items: Req[];
  /** False when the scan stopped early. The list may then be missing requests. */
  complete: boolean;
}

/**
 * Finds every request still waiting for the owner, walking from the newest page backward.
 * Requests are stored in creation order, so once a page starts with a request older than its lifetime,
 * nothing earlier can still be pending. A failed page read throws: callers must show an error, not an empty list.
 */
export async function scanPending(opts: {
  count: number;
  pageSize: number;
  pendingStatus: number;
  nowSeconds: number;
  fetchPage: (offset: number, limit: number) => Promise<Req[]>;
  maxPages?: number;
}): Promise<PendingScan> {
  const { count, pageSize, pendingStatus, nowSeconds, fetchPage, maxPages = 100 } = opts;
  const items: Req[] = [];
  let end = count;
  for (let i = 0; i < maxPages && end > 0; i++) {
    const { offset, limit } = pageBounds(end, pageSize);
    const page = await fetchPage(offset, limit);
    for (const r of page) if (r.status === pendingStatus) items.push(r);
    const oldest = page[0];
    const cutoff = BigInt(nowSeconds - REQUEST_LIFETIME_SECONDS - SAFETY_MARGIN_SECONDS);
    if (offset === 0 || (oldest && oldest.createdAt < cutoff)) return { items: items.sort((a, b) => b.id - a.id), complete: true };
    end = offset;
  }
  return { items: items.sort((a, b) => b.id - a.id), complete: end === 0 };
}

export interface HashMaps {
  requestTx: Map<number, `0x${string}`>;
  resolveTx: Map<number, `0x${string}`>;
}

/**
 * The transaction that matches what a history row says: the approval for "Owner approved", the rejection
 * for "Rejected", and the original request for everything else. Never a different transaction as a stand-in.
 */
export function linkFor(status: number, id: number, hashes: HashMaps | undefined): { hash: `0x${string}`; label: string } | null {
  if (!hashes) return null;
  if (status === Status.PaidApproved || status === Status.Rejected) {
    const h = hashes.resolveTx.get(id);
    return h ? { hash: h, label: status === Status.PaidApproved ? 'approval' : 'rejection' } : null;
  }
  const h = hashes.requestTx.get(id);
  return h ? { hash: h, label: 'request' } : null;
}
