/**
 * Money math for Arc. One pool of USDC is exposed two ways:
 *  - native view, 18 decimals: gas and msg.value (wallet balance reads, fee = gas * maxFeePerGas)
 *  - ERC-20 view, 6 decimals: every amount the user types or reads
 * They differ by 10^12. All math is bigint. Keep native values in `*Native` names and ERC-20 values in `*Usdc`.
 */
export const NATIVE_DECIMALS = 18;
export const USDC_DECIMALS = 6;
const SCALE = 10n ** BigInt(NATIVE_DECIMALS - USDC_DECIMALS);

/** Extra room added to the gas estimate for the gas limit that is sent. 13000 = 130%. */
export const GAS_LIMIT_BP = 13_000n;

export const usdcToNative = (usdc: bigint): bigint => usdc * SCALE;
/** Rounds down: never claims more USDC than the native balance holds. */
export const nativeToUsdcFloor = (native: bigint): bigint => native / SCALE;
/** Rounds up: a fee is never understated. */
export const nativeToUsdcCeil = (native: bigint): bigint => (native + SCALE - 1n) / SCALE;

export const gasLimitFor = (estimate: bigint): bigint => (estimate * GAS_LIMIT_BP) / 10_000n;

/** Highest fee the wallet can be charged: the wallet reserves gasLimit * maxFeePerGas up front. */
export const worstCaseFeeNative = (gasLimit: bigint, maxFeePerGas: bigint): bigint => gasLimit * maxFeePerGas;

/** True when the native balance covers the fee plus any USDC being moved in the same transaction. */
export function canAfford(nativeBalance: bigint, feeNative: bigint, spendUsdc = 0n): boolean {
  return usdcToNative(spendUsdc) + feeNative <= nativeBalance;
}

/**
 * Largest deposit that still leaves room for its own fee, in ERC-20 units (6 decimals), rounded down.
 * `nativeBalance` and `feeNative` are 18-decimals values. `erc20Balance` caps the result.
 */
export function maxDeposit(nativeBalance: bigint, feeNative: bigint, erc20Balance: bigint): bigint {
  if (nativeBalance <= feeNative) return 0n;
  const room = nativeToUsdcFloor(nativeBalance - feeNative);
  return room < erc20Balance ? room : erc20Balance;
}

/** Fees can move between the estimate and the send. "Use max" keeps this much extra back. 11000 = 110%. */
export const FEE_MARGIN_BP = 11_000n;
export const withFeeMargin = (feeNative: bigint): bigint => (feeNative * FEE_MARGIN_BP) / 10_000n;
