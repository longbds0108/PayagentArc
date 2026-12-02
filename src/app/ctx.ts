import type { Address } from 'viem';
import type { Req, Role, WalletState } from '@/app/hooks';

/** Everything a wallet page needs, loaded once by the wallet layout. */
export interface WalletCtx {
  wallet: Address;
  /** URL prefix for this wallet's pages, e.g. /app/w/0x… . */
  base: string;
  state: WalletState;
  role: Role;
  requests: Req[];
  pendingCount: number;
  refresh: () => void;
}
