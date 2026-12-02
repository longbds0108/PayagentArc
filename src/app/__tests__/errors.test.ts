import { describe, expect, test } from 'bun:test';
import { BaseError, ResourceUnavailableRpcError, UserRejectedRequestError } from 'viem';
import { AppError, describeTxError } from '@/app/errors';

describe('wallet and RPC errors', () => {
  test('a cancelled signature is reported as cancelled, not as a failure', () => {
    const r = describeTxError(new UserRejectedRequestError(new Error('User rejected the request.')));
    expect(r.cancelled).toBe(true);
    expect(r.message).toContain('Nothing was sent');
  });
  test('"resource not available" explains both causes and names the RPC to set', () => {
    const r = describeTxError(new ResourceUnavailableRpcError(new Error('Requested resource not available.')));
    expect(r.cancelled).toBe(false);
    expect(r.message).toContain('request waiting');
    expect(r.message).toContain('https://');
    expect(r.detail.length).toBeGreaterThan(0);
  });
  test('not enough funds for the fee points at the faucet', () => {
    const r = describeTxError(new BaseError('insufficient funds for gas * price + value'));
    expect(r.message).toContain('Not enough USDC');
  });
  test('app errors keep their own message', () => {
    expect(describeTxError(new AppError('Switch your wallet to Arc Testnet first.')).message).toBe('Switch your wallet to Arc Testnet first.');
  });
});
