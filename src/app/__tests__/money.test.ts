import { describe, expect, test } from 'bun:test';
import { canAfford, gasLimitFor, maxDeposit, nativeToUsdcCeil, nativeToUsdcFloor, usdcToNative, withFeeMargin, worstCaseFeeNative } from '@/app/money';

const USDC = (n: number) => BigInt(Math.round(n * 1_000_000));
const NATIVE = (n: number) => usdcToNative(USDC(n));

describe('native (18 decimals) and ERC-20 (6 decimals) units', () => {
  test('differ by 10^12', () => {
    expect(usdcToNative(1n)).toBe(10n ** 12n);
    expect(nativeToUsdcFloor(10n ** 18n)).toBe(1_000_000n);
  });
  test('floor never claims more than is held, ceil never understates a fee', () => {
    expect(nativeToUsdcFloor(10n ** 12n - 1n)).toBe(0n);
    expect(nativeToUsdcCeil(10n ** 12n + 1n)).toBe(2n);
    expect(nativeToUsdcCeil(0n)).toBe(0n);
  });
});

describe('Use max for a deposit (regression: it used the whole balance and the fee made the deposit fail)', () => {
  const balance = NATIVE(84.922704);
  const fee = worstCaseFeeNative(gasLimitFor(1_300_000n), 29_000_000_000n);

  test('leaves room for the fee: amount plus fee fits in the balance', () => {
    const max = maxDeposit(balance, fee, USDC(84.922704));
    expect(max).toBeLessThan(USDC(84.922704));
    expect(canAfford(balance, fee, max)).toBe(true);
  });
  test('is rounded down to a whole ERC-20 unit', () => {
    const max = maxDeposit(NATIVE(5) + 999_999_999_999n, 0n, USDC(10));
    expect(max).toBe(USDC(5));
  });
  test('one unit more than max no longer fits', () => {
    const max = maxDeposit(balance, fee, USDC(84.922704));
    expect(canAfford(balance, fee, max + 1n)).toBe(false);
  });
  test('stays safe when fees rise a little before sending (margin)', () => {
    const max = maxDeposit(balance, withFeeMargin(fee), USDC(84.922704));
    const higherFee = (fee * 105n) / 100n;
    expect(canAfford(balance, higherFee, max)).toBe(true);
  });
  test('is zero when the balance cannot even pay the fee', () => {
    expect(maxDeposit(fee, fee, USDC(1))).toBe(0n);
    expect(maxDeposit(fee - 1n, fee, USDC(1))).toBe(0n);
  });
  test('never exceeds the ERC-20 balance', () => {
    expect(maxDeposit(NATIVE(100), 0n, USDC(7))).toBe(USDC(7));
  });
});

describe('withdraw fee check', () => {
  test('needs the fee but no extra USDC', () => {
    expect(canAfford(100n, 100n)).toBe(true);
    expect(canAfford(99n, 100n)).toBe(false);
  });
});
