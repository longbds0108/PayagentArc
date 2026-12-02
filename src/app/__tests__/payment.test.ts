import { describe, expect, test } from 'bun:test';
import { blockReason, describeResult, predictOutcome, type PayContext } from '@/app/payment';
import { Reason, Status } from '@/app/requests';

const U = (n: number) => BigInt(n) * 1_000_000n;
const OK = '0x00000000000000000000000000000000000000c3';
const ctx: PayContext = { isAgent: true, frozen: false, recipients: [OK], balance: U(16), perTxLimit: U(5), dailyLimit: U(10), spentToday: 0n };

describe('Pay form guards', () => {
  test('blocks the wrong role, a frozen agent, an unlisted recipient and a short balance', () => {
    expect(blockReason({ ...ctx, isAgent: false }, OK, U(1))).toContain('agent');
    expect(blockReason({ ...ctx, frozen: true }, OK, U(1))).toContain('frozen');
    expect(blockReason(ctx, '0x00000000000000000000000000000000000000d4', U(1))).toContain('approved list');
    expect(blockReason({ ...ctx, balance: U(1) }, OK, U(2))).toContain('enough USDC');
  });
  test('allows a valid payment', () => {
    expect(blockReason(ctx, OK.toUpperCase().replace('0X', '0x'), U(4))).toBeNull();
  });
});

describe('expected and final results', () => {
  test('the scenario amounts: 4 pays, 7 waits, then 1 waits for the daily limit', () => {
    expect(predictOutcome(ctx, U(4)).kind).toBe('paid');
    expect(predictOutcome(ctx, U(7)).kind).toBe('pending');
    expect(predictOutcome({ ...ctx, spentToday: U(10) }, U(1)).kind).toBe('pending');
  });
  test('a confirmed transaction can be paid, waiting or declined, and the UI tells them apart', () => {
    expect(describeResult(Status.PaidAuto, Reason.None).title).toBe('Paid');
    expect(describeResult(Status.Pending, Reason.OverPerTxLimit).title).toBe('Waiting for owner approval');
    expect(describeResult(Status.Declined, Reason.RecipientNotAllowed).title).toBe('Declined');
    expect(describeResult(Status.Pending, Reason.OverPerTxLimit).kind).toBe('pending');
    expect(describeResult(Status.Declined, Reason.InsufficientBalance).detail).toContain('did not hold enough');
  });
});

import { autoPayAvailable } from '@/app/payment';

describe('auto-pay available now', () => {
  const s = { frozen: false, balance: U(16), perTxLimit: U(5), dailyLimit: U(10), spentToday: 0n };
  test('is the per-payment limit when it is the smallest', () => {
    expect(autoPayAvailable(s)).toEqual({ amount: U(5), limitedBy: 'per-payment' });
  });
  test('shrinks to what is left of the daily limit', () => {
    expect(autoPayAvailable({ ...s, spentToday: U(8) })).toEqual({ amount: U(2), limitedBy: 'daily' });
    expect(autoPayAvailable({ ...s, spentToday: U(11) }).amount).toBe(0n);
  });
  test('is capped by the wallet balance', () => {
    expect(autoPayAvailable({ ...s, balance: U(3) })).toEqual({ amount: U(3), limitedBy: 'balance' });
    expect(autoPayAvailable({ ...s, balance: 0n })).toEqual({ amount: 0n, limitedBy: 'balance' });
  });
  test('is zero while frozen', () => {
    expect(autoPayAvailable({ ...s, frozen: true })).toEqual({ amount: 0n, limitedBy: 'frozen' });
  });
});
