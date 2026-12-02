import { isAddress, type Address } from 'viem';
import { arcTestnet } from 'viem/chains';

/**
 * Arc Testnet settings. Both values may be overridden at build time with public VITE_ variables.
 * Anything set but invalid is reported, never silently replaced. Nothing here may hold a secret:
 * the browser bundle is public.
 */

/** Arc's public Testnet RPC, from the Arc docs. */
export const DEFAULT_RPC_URL: string = arcTestnet.rpcUrls.default.http[0];
/** USDC is a fixed predeploy at the same address on every Arc network (Arc docs). ERC-20 view, 6 decimals. */
export const DEFAULT_USDC_ADDRESS: Address = '0x3600000000000000000000000000000000000000';

const SECRET_PARAM = /^(key|api[-_]?key|token|access[-_]?token|auth|secret|password|pk|private[-_]?key)$/i;

export interface ArcConfig {
  rpcUrl: string;
  usdc: Address;
  /** Plain-language problems with the supplied values. Empty when the config is usable. */
  errors: string[];
}

export function resolveArcConfig(env: { rpc?: string; usdc?: string }): ArcConfig {
  const errors: string[] = [];
  let rpcUrl = DEFAULT_RPC_URL;
  let usdc = DEFAULT_USDC_ADDRESS;

  const rpc = env.rpc?.trim();
  if (rpc) {
    try {
      const u = new URL(rpc);
      const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
      if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) {
        errors.push('VITE_ARC_TESTNET_RPC_URL must start with https://.');
      } else if (u.username || u.password) {
        errors.push('VITE_ARC_TESTNET_RPC_URL must not contain a username or password. Frontend settings are public.');
      } else if ([...u.searchParams.keys()].some((k) => SECRET_PARAM.test(k))) {
        errors.push('VITE_ARC_TESTNET_RPC_URL must not carry a key or token. Frontend settings are public.');
      } else {
        rpcUrl = u.toString().replace(/\/$/, '');
      }
    } catch {
      errors.push('VITE_ARC_TESTNET_RPC_URL is not a valid URL.');
    }
  }

  const token = env.usdc?.trim();
  if (token) {
    if (isAddress(token, { strict: false })) usdc = token as Address;
    else errors.push('VITE_ARC_USDC_ADDRESS is not a valid address.');
  }

  return { rpcUrl, usdc, errors };
}

export const arcConfig = resolveArcConfig({
  rpc: import.meta.env.VITE_ARC_TESTNET_RPC_URL,
  usdc: import.meta.env.VITE_ARC_USDC_ADDRESS,
});
