import { describe, expect, test } from 'bun:test';
import { classifyWallet, FRESH_WALLET_WINDOW_MS, freshWindowExpired } from '@/app/probe';

const ok = { phase: 'success' as const };

describe('opening a wallet address', () => {
  test('an RPC error is never reported as "no contract"', () => {
    expect(classifyWallet({ code: { phase: 'error' }, reads: ok, tokenMatches: null }).kind).toBe('rpc-error');
  });
  test('a pending read is just loading', () => {
    expect(classifyWallet({ code: { phase: 'loading' }, reads: ok, tokenMatches: null }).kind).toBe('loading');
  });
  test('empty bytecode from a successful read means no contract', () => {
    expect(classifyWallet({ code: { phase: 'success', value: '0x' }, reads: ok, tokenMatches: null }).kind).toBe('no-contract');
    expect(classifyWallet({ code: { phase: 'success', value: null }, reads: ok, tokenMatches: null }).kind).toBe('no-contract');
  });
  test('a contract that fails the wallet reads is incompatible', () => {
    const r = classifyWallet({ code: { phase: 'success', value: '0x6080' }, reads: { phase: 'success', failedCalls: 3 }, tokenMatches: null });
    expect(r.kind).toBe('incompatible');
  });
  test('a transport failure on the wallet reads is an RPC error, not "incompatible"', () => {
    expect(classifyWallet({ code: { phase: 'success', value: '0x6080' }, reads: { phase: 'error' }, tokenMatches: null }).kind).toBe('rpc-error');
  });
  test('a wallet that holds another token is incompatible', () => {
    expect(classifyWallet({ code: { phase: 'success', value: '0x6080' }, reads: { phase: 'success', failedCalls: 0 }, tokenMatches: false }).kind).toBe('incompatible');
  });
  test('a healthy wallet is ready', () => {
    expect(classifyWallet({ code: { phase: 'success', value: '0x6080' }, reads: { phase: 'success', failedCalls: 0 }, tokenMatches: true }).kind).toBe('ready');
  });
});

describe('polling a wallet that was just deployed', () => {
  test('keeps polling inside the window, then offers a retry', () => {
    const t0 = 1_000_000;
    expect(freshWindowExpired(t0, t0 + FRESH_WALLET_WINDOW_MS - 1)).toBe(false);
    expect(freshWindowExpired(t0, t0 + FRESH_WALLET_WINDOW_MS)).toBe(true);
  });
});
