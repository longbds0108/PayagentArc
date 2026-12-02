import { BaseError, ContractFunctionRevertedError } from 'viem';
import { ARC_RPC_URL } from '@/app/chain';

/** An error whose message is already written for the user. */
export class AppError extends Error {}

const REVERT_TEXT: Record<string, string> = {
  UnauthorizedAgent: 'Only the active agent can send payments from this wallet.',
  WalletFrozen: 'The agent is frozen. Unfreeze it first.',
  AlreadyFrozen: 'The agent is already frozen.',
  NotFrozen: 'The agent is not frozen.',
  ZeroAmount: 'Enter an amount above zero.',
  ZeroAddress: 'That address is not valid.',
  RequestExpired: 'This request has expired.',
  RequestCancelled: 'This request was cancelled by a freeze or an agent change.',
  RequestNotPending: 'This request is no longer waiting for approval.',
  RecipientNotAllowed: 'The recipient is not on the approved list.',
  InsufficientBalance: 'The wallet does not have enough USDC.',
  OwnableUnauthorizedAccount: 'Only the wallet owner can do this.',
};

export interface TxFailure {
  /** True when the user closed the wallet prompt. Not an error. */
  cancelled: boolean;
  message: string;
  detail: string;
}

export const named = (e: BaseError, name: string) => e.walk((x) => (x as { name?: string }).name === name);

export function describeTxError(e: unknown): TxFailure {
  if (e instanceof AppError) return { cancelled: false, message: e.message, detail: '' };
  const detail =
    e instanceof BaseError ? [e.name, e.shortMessage, e.details].filter(Boolean).join(' | ').slice(0, 400) : e instanceof Error ? e.message.slice(0, 400) : '';

  if (e instanceof BaseError) {
    if (named(e, 'UserRejectedRequestError')) {
      return { cancelled: true, message: 'You cancelled the request in your wallet. Nothing was sent.', detail };
    }
    if (e.walk((x) => (x as { name?: string }).name === 'ResourceUnavailableRpcError' || (x as { code?: number }).code === -32002)) {
      return {
        cancelled: false,
        message: `Your wallet reported "resource not available". Either it has a request waiting (check the wallet extension and clear pending requests) or the Arc Testnet RPC saved in your wallet is not responding. Set that RPC URL to ${ARC_RPC_URL}, reload, and try again.`,
        detail,
      };
    }
    if (named(e, 'SwitchChainError') || named(e, 'ChainNotConfiguredError')) {
      return { cancelled: false, message: 'Could not switch your wallet to Arc Testnet. Add the network in your wallet, then try again.', detail };
    }
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data?.errorName) {
      return { cancelled: false, message: REVERT_TEXT[revert.data.errorName] ?? `The contract refused this (${revert.data.errorName}).`, detail };
    }
    const msg = e.shortMessage.toLowerCase();
    if (msg.includes('insufficient funds') || msg.includes('exceeds the balance')) {
      return { cancelled: false, message: 'Not enough USDC to pay the network fee. Get test USDC from the faucet.', detail };
    }
    return { cancelled: false, message: e.shortMessage, detail };
  }
  const m = e instanceof Error ? e.message : '';
  if (m.toLowerCase().includes('user rejected')) {
    return { cancelled: true, message: 'You cancelled the request in your wallet. Nothing was sent.', detail };
  }
  return { cancelled: false, message: m ? `Something went wrong: ${m.slice(0, 160)}` : 'Something went wrong. Please try again.', detail };
}

