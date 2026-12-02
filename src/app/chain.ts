import { formatUnits, parseUnits, type Address, type Hash } from 'viem';
import { arcTestnet } from 'viem/chains';

/** Arc Testnet facts. Values come from the Arc docs; configurable ones live in .env. */
export const arc = arcTestnet;

export const ARC_RPC_URL: string = import.meta.env.VITE_ARC_TESTNET_RPC_URL || arcTestnet.rpcUrls.default.http[0];

/** USDC ERC-20 view on Arc: 6 decimals. The native gas view has 18 and is never used for amounts here. */
export const USDC_ADDRESS = (import.meta.env.VITE_ARC_USDC_ADDRESS ?? '') as Address;
export const USDC_DECIMALS = 6;

export const FAUCET_URL = 'https://faucet.circle.com';

const explorer = arcTestnet.blockExplorers.default.url;
export const txUrl = (hash: Hash) => `${explorer}/tx/${hash}`;
export const addressUrl = (address: Address) => `${explorer}/address/${address}`;

export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** 1234500000n -> "1,234.50". Keeps up to 6 decimals, never fewer than 2. */
export function fmtUsdc(raw: bigint): string {
  const [i = '0', f = ''] = formatUnits(raw, USDC_DECIMALS).split('.');
  const frac = f.replace(/0+$/, '').padEnd(2, '0');
  return `${BigInt(i).toLocaleString('en-US')}.${frac}`;
}

/** "12.5" -> 12500000n. Returns null for anything that is not a plain USDC amount. */
export function parseUsdc(input: string): bigint | null {
  const s = input.trim();
  if (!/^\d{1,12}(\.\d{1,6})?$/.test(s)) return null;
  return parseUnits(s, USDC_DECIMALS);
}

export function fmtDateTime(seconds: bigint | number): string {
  return new Date(Number(seconds) * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Contract enums, mirrored from AgentPayWallet.sol. */
export const Status = {
  Pending: 0,
  PaidAuto: 1,
  PaidApproved: 2,
  Rejected: 3,
  Declined: 4,
  Expired: 5,
  Cancelled: 6,
} as const;

export const Reason = {
  None: 0,
  OverPerTxLimit: 1,
  OverDailyLimit: 2,
  RecipientNotAllowed: 3,
  InsufficientBalance: 4,
} as const;

export type StatusKind = 'paid' | 'pending' | 'rejected' | 'neutral';

export function statusInfo(status: number): { label: string; kind: StatusKind } {
  switch (status) {
    case Status.Pending:
      return { label: 'Needs approval', kind: 'pending' };
    case Status.PaidAuto:
      return { label: 'Paid · Auto', kind: 'paid' };
    case Status.PaidApproved:
      return { label: 'Paid · Owner approved', kind: 'paid' };
    case Status.Rejected:
      return { label: 'Rejected', kind: 'rejected' };
    case Status.Declined:
      return { label: 'Declined', kind: 'rejected' };
    case Status.Expired:
      return { label: 'Expired', kind: 'neutral' };
    case Status.Cancelled:
      return { label: 'Cancelled', kind: 'neutral' };
    default:
      return { label: 'Unknown', kind: 'neutral' };
  }
}

export function reasonText(reason: number): string {
  switch (reason) {
    case Reason.OverPerTxLimit:
      return 'Over the per-payment limit';
    case Reason.OverDailyLimit:
      return 'Would pass the daily limit';
    case Reason.RecipientNotAllowed:
      return 'Recipient is not on the approved list';
    case Reason.InsufficientBalance:
      return 'Not enough USDC in the wallet';
    default:
      return '';
  }
}
