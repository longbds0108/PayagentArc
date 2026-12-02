import type { Address } from 'viem';
import type { Req, Role, WalletState } from '@/app/hooks';

export interface PendingView {
  items: Req[];
  isLoading: boolean;
  /** The scan failed. Do not present the list as empty. */
  isError: boolean;
  /** False when the scan stopped early and may be missing requests. */
  complete: boolean;
  refetch: () => void;
}

/** Everything a wallet page needs, loaded once by WalletPage. */
export interface WalletCtx {
  wallet: Address;
  /** URL prefix for this wallet's pages, e.g. /app/w/0x… . */
  base: string;
  state: WalletState;
  role: Role;
  pending: PendingView;
  pendingCount: number;
  refresh: () => void;
}
