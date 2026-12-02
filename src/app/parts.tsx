import clsx from 'clsx';
import { useModal } from 'connectkit';
import { Check, CircleDashed, Copy, ExternalLink } from 'lucide-react';
import { useEffect, useState, type AnchorHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import type { Hash, TransactionReceipt } from 'viem';
import { useAccount, useSwitchChain } from 'wagmi';
import { Button, buttonClass, StatusBadge } from '@/components/ui';
import { arc, txUrl } from '@/app/chain';
import { describeTxError, useTx } from '@/app/hooks';
import { navigate } from '@/lib/nav';

/** In-app link with client-side navigation. */
export function AppLink({ href, className, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.button !== 0) return;
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function linkButtonClass(variant: 'primary' | 'secondary' | 'ghost' = 'secondary') {
  return buttonClass(variant, 'md');
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${label} ${value}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          window.setTimeout(() => setDone(false), 1400);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
      className="inline-grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-white/[0.07] hover:text-fg"
    >
      {done ? <Check aria-hidden className="size-4 text-mint" /> : <Copy aria-hidden className="size-4" />}
    </button>
  );
}

export function ExplorerLink({ hash, children = 'View on explorer' }: { hash: Hash; children?: ReactNode }) {
  return (
    <a
      href={txUrl(hash)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-mint underline-offset-4 hover:underline"
    >
      {children}
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  );
}

interface TxButtonProps {
  label: string;
  send: () => Promise<Hash>;
  onSuccess?: (receipt: TransactionReceipt) => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  className?: string;
  successText?: string;
  /** Called with true while a signature or confirmation is pending, so a form can lock its fields. */
  onBusyChange?: (busy: boolean) => void;
}

/** A button that runs one wallet transaction and shows each real stage under it. */
export function TxButton({ label, send, onSuccess, variant = 'primary', disabled, className, successText = 'Confirmed on Arc.', onBusyChange }: TxButtonProps) {
  const { isConnected, chainId } = useAccount();
  const { setOpen } = useModal();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const [switchError, setSwitchError] = useState<string | null>(null);
  const wrongChain = isConnected && chainId !== arc.id;
  const { state, run, recheck, reset } = useTx();
  const [rechecking, setRechecking] = useState(false);
  const busy = state.phase === 'signing' || state.phase === 'confirming';
  const timedOut = state.phase === 'timeout';
  const locked = busy || timedOut;
  useEffect(() => {
    onBusyChange?.(locked);
  }, [locked, onBusyChange]);

  const text = state.phase === 'signing' ? 'Confirm in wallet…' : state.phase === 'confirming' ? 'Waiting for Arc…' : label;
  const spinner = <CircleDashed aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />;

  return (
    <div className={clsx('min-w-0', className)}>
      {wrongChain ? (
        <Button
          variant="secondary"
          className="w-full"
          disabled={switching}
          onClick={async () => {
            setSwitchError(null);
            try {
              await switchChainAsync({ chainId: arc.id });
            } catch (e) {
              const f = describeTxError(e);
              setSwitchError(f.cancelled ? null : f.message);
            }
          }}
        >
          {switching ? spinner : null}
          {switching ? 'Check your wallet…' : `Switch to ${arc.name}`}
        </Button>
      ) : isConnected && timedOut ? (
        <Button
          variant="secondary"
          className="w-full"
          disabled={rechecking}
          onClick={async () => {
            setRechecking(true);
            const receipt = await recheck();
            setRechecking(false);
            if (receipt) onSuccess?.(receipt);
          }}
        >
          {rechecking ? spinner : null}
          Check again
        </Button>
      ) : isConnected ? (
        <Button
          variant={variant}
          disabled={disabled || busy}
          className="w-full"
          onClick={async () => {
            const receipt = await run(send);
            if (receipt) onSuccess?.(receipt);
          }}
        >
          {busy ? spinner : null}
          {text}
        </Button>
      ) : (
        <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
          Connect wallet
        </Button>
      )}
      <div role="status" aria-live="polite" className="mt-2 min-h-[2.75rem] text-xs leading-relaxed">
        {state.phase === 'signing' ? (
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="neutral">Waiting for signature</StatusBadge>
            <span className="text-fg-muted">Confirm in your wallet.</span>
          </p>
        ) : null}
        {state.phase === 'confirming' && state.hash ? (
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="neutral">Submitted</StatusBadge>
            <span className="text-fg-muted">Waiting for Arc to confirm.</span>
            <ExplorerLink hash={state.hash}>
              <span className="num">{state.hash.slice(0, 10)}…</span>
            </ExplorerLink>
          </p>
        ) : null}
        {state.phase === 'success' && state.hash ? (
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="paid">Confirmed</StatusBadge>
            <span className="text-fg-muted">{successText}</span>
            <ExplorerLink hash={state.hash}>
              <span className="num">{state.hash.slice(0, 10)}…</span>
            </ExplorerLink>
          </p>
        ) : null}
        {state.phase === 'cancelled' ? (
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="neutral">Cancelled</StatusBadge>
            <span className="text-fg-muted">{state.message}</span>
          </p>
        ) : null}
        {timedOut && state.hash ? (
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="neutral">Submitted</StatusBadge>
            <span className="text-fg-muted">{state.message}</span>
            <ExplorerLink hash={state.hash}>
              <span className="num">{state.hash.slice(0, 10)}…</span>
            </ExplorerLink>
            <button type="button" className="underline underline-offset-2" onClick={reset}>
              Start over
            </button>
          </p>
        ) : null}
        {state.phase === 'reverted' && state.hash ? (
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="rejected">Failed</StatusBadge>
            <span className="text-fg-muted">{state.message}</span>
            <ExplorerLink hash={state.hash}>
              <span className="num">{state.hash.slice(0, 10)}…</span>
            </ExplorerLink>
          </p>
        ) : null}
        {state.phase === 'error' ? (
          <div>
            <p className="flex flex-wrap items-start gap-2">
              <StatusBadge kind="rejected">Failed</StatusBadge>
              <span className="min-w-0 flex-1 text-fg-muted">{state.message}</span>
            </p>
            {state.detail ? (
              <details className="mt-1.5 text-fg-dim">
                <summary className="cursor-pointer">Technical details</summary>
                <p className="num mt-1 break-words text-[0.7rem] leading-relaxed">{state.detail}</p>
              </details>
            ) : null}
          </div>
        ) : null}
        {wrongChain && switchError ? <span className="text-danger">{switchError}</span> : null}
        {wrongChain && !switchError && !switching ? (
          <span className="text-fg-muted">Your wallet is on another network. Switch first, then confirm the next step.</span>
        ) : null}
      </div>
    </div>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
  suffix?: string;
  mono?: boolean;
}

export function Field({ label, hint, error, suffix, mono, id, className, ...rest }: FieldProps) {
  const fieldId = id ?? `f-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="text-sm font-medium">
        {label}
      </label>
      <div
        className={clsx(
          'mt-2 flex min-h-12 items-center rounded-xl border bg-ink-2 px-3.5 transition-colors focus-within:border-mint/60 has-[:disabled]:opacity-60',
          error ? 'border-danger/60' : 'border-line-strong',
        )}
      >
        <input
          id={fieldId}
          aria-invalid={!!error}
          aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
          autoComplete="off"
          spellCheck={false}
          className={clsx(
            'min-w-0 flex-1 bg-transparent py-3 text-base text-fg outline-none placeholder:text-fg-dim',
            mono && 'num text-sm',
          )}
          {...rest}
        />
        {suffix ? <span className="num ml-2 text-sm text-fg-muted">{suffix}</span> : null}
      </div>
      {error ? (
        <p id={`${fieldId}-err`} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="mt-1.5 text-xs text-fg-dim">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Panel({ title, description, children, className }: { title?: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('card min-w-0 border-line-strong p-5 sm:p-6', className)}>
      {title ? <h2 className="text-lg font-semibold tracking-normal">{title}</h2> : null}
      {description ? <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-fg-muted">{description}</p> : null}
      <div className={title ? 'mt-5' : undefined}>{children}</div>
    </section>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1.5 max-w-[44ch] text-sm leading-relaxed text-fg-muted">{body}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
