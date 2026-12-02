import { describe, expect, test } from 'bun:test';
import { DEFAULT_RPC_URL, DEFAULT_USDC_ADDRESS, resolveArcConfig } from '@/app/config';

describe('Arc configuration', () => {
  test('uses valid defaults when nothing is set (a clean checkout has no .env)', () => {
    const c = resolveArcConfig({});
    expect(c.errors).toEqual([]);
    expect(c.rpcUrl).toBe(DEFAULT_RPC_URL);
    expect(c.usdc).toBe(DEFAULT_USDC_ADDRESS);
  });
  test('accepts a valid override', () => {
    const c = resolveArcConfig({ rpc: 'https://rpc.example.org/arc/', usdc: DEFAULT_USDC_ADDRESS });
    expect(c.errors).toEqual([]);
    expect(c.rpcUrl).toBe('https://rpc.example.org/arc');
  });
  test('reports a wrong value instead of silently replacing it', () => {
    expect(resolveArcConfig({ usdc: '0x123' }).errors.join()).toContain('VITE_ARC_USDC_ADDRESS');
    expect(resolveArcConfig({ rpc: 'not a url' }).errors.join()).toContain('VITE_ARC_TESTNET_RPC_URL');
    expect(resolveArcConfig({ rpc: 'http://rpc.example.org' }).errors.join()).toContain('https');
  });
  test('refuses an RPC URL that carries credentials, because frontend settings are public', () => {
    expect(resolveArcConfig({ rpc: 'https://user:pass@rpc.example.org' }).errors.length).toBe(1);
    expect(resolveArcConfig({ rpc: 'https://rpc.example.org/?apikey=abc' }).errors.length).toBe(1);
    expect(resolveArcConfig({ rpc: 'https://rpc.example.org/?token=abc' }).errors.length).toBe(1);
  });
});
