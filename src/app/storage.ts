import { isAddress, type Address } from 'viem';

const KEY = 'agentpay:wallets';

/** Wallet contract addresses are public, so a plain list in localStorage is fine. */
export function loadWallets(): Address[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? (raw.filter((a) => typeof a === 'string' && isAddress(a)) as Address[]) : [];
  } catch {
    return [];
  }
}

export function rememberWallet(address: Address): void {
  const next = [address, ...loadWallets().filter((a) => a.toLowerCase() !== address.toLowerCase())].slice(0, 8);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the list is a convenience only */
  }
}

export function forgetWallet(address: Address): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(loadWallets().filter((a) => a.toLowerCase() !== address.toLowerCase())));
  } catch {
    /* ignore */
  }
}
