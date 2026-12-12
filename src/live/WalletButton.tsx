import { useEffect, useRef, useState } from "react";
import { formatEther } from "viem";
import { sepolia } from "viem/chains";
import {
  useBalance,
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
  useSwitchChain,
} from "wagmi";
import { addressUrl, shorten } from "../lib/format";
import { describeError, isUserRejection } from "../lib/errors";

/** Wallets that announce themselves (EIP-6963) replace the generic browser wallet entry. */
function useWalletChoices() {
  const connectors = useConnectors();
  const announced = connectors.filter((connector) => connector.id !== "injected");
  return announced.length > 0 ? announced : connectors;
}

/** Closes a popover on Escape or a click outside it. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

/** The wallet control in the page header: connect, switch account, switch network, disconnect. */
export function WalletButton() {
  const { address, chainId, connector, status } = useConnection();
  const choices = useWalletChoices();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();
  const balance = useBalance({
    address,
    chainId: sepolia.id,
    query: { refetchInterval: 15_000 },
  });
  const [open, setOpen] = useState(false);
  const [switchError, setSwitchError] = useState<unknown>(null);
  const close = () => setOpen(false);
  const ref = useDismiss(open, close);

  const connectWith = (choice: (typeof choices)[number]) => {
    close();
    connect.mutate({ connector: choice, chainId: sepolia.id });
  };

  /** Opens the wallet's own account picker. The app follows whichever account is chosen. */
  async function switchAccount() {
    setSwitchError(null);
    try {
      const provider = (await connector?.getProvider()) as
        | {
            request(args: { method: string; params?: unknown[] }): Promise<unknown>;
          }
        | undefined;
      if (!provider) throw new Error("The wallet is not available.");
      await provider.request({
        method: "wallet_requestPermissions",
        params: [{ eth_accounts: {} }],
      });
      close();
    } catch (error) {
      if (!isUserRejection(error)) setSwitchError(error);
    }
  }

  if (status === "reconnecting" || status === "connecting") {
    return (
      <div className="wallet">
        <button type="button" className="wallet-button" disabled>
          {status === "connecting" ? "Check your wallet…" : "Reconnecting…"}
        </button>
      </div>
    );
  }

  if (!address) {
    return (
      <div className="wallet" ref={ref}>
        <button
          type="button"
          className="wallet-button"
          aria-expanded={choices.length > 1 ? open : undefined}
          onClick={() => (choices.length === 1 ? connectWith(choices[0]!) : setOpen(!open))}
        >
          Connect wallet
        </button>
        {open && (
          <div className="wallet-menu" role="menu">
            {choices.map((choice) => (
              <button key={choice.uid} role="menuitem" onClick={() => connectWith(choice)}>
                {choice.id === "injected" ? "Browser wallet" : choice.name}
              </button>
            ))}
          </div>
        )}
        {connect.error && !isUserRejection(connect.error) && (
          <p className="wallet-error" role="alert">
            {describeError(connect.error)}
          </p>
        )}
      </div>
    );
  }

  const wrongNetwork = chainId !== sepolia.id;
  return (
    <div className="wallet" ref={ref}>
      <button
        type="button"
        className={wrongNetwork ? "wallet-button warn" : "wallet-button"}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
      >
        {wrongNetwork ? "Wrong network" : shorten(address)}
      </button>
      {open && (
        <div className="wallet-menu" role="menu">
          <div className="wallet-summary">
            <code>{address}</code>
            <span>
              {wrongNetwork ? `Network: chain ${chainId}` : "Sepolia"}
              {balance.data &&
                `, ${Number(formatEther(balance.data.value)).toFixed(4)} ETH for gas`}
            </span>
          </div>
          {wrongNetwork && (
            <button
              role="menuitem"
              disabled={switchChain.isPending}
              onClick={() => switchChain.mutate({ chainId: sepolia.id })}
            >
              Switch to Sepolia
            </button>
          )}
          <button role="menuitem" onClick={() => void switchAccount()}>
            Switch account
          </button>
          <a role="menuitem" href={addressUrl(address)} target="_blank" rel="noreferrer">
            View on Etherscan
          </a>
          <button
            role="menuitem"
            onClick={() => {
              close();
              disconnect.mutate({});
            }}
          >
            Disconnect
          </button>
          {(switchError ?? switchChain.error) !== null && (
            <p className="wallet-error" role="alert">
              {describeError(switchError ?? switchChain.error)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
