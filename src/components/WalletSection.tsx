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
import { ErrorNote, Row, Section, Tag } from "./ui";

export function WalletSection() {
  const { address, chainId, status } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();
  const balance = useBalance({ address, chainId: sepolia.id, query: { refetchInterval: 15_000 } });

  // Wallets that announce themselves (EIP-6963) replace the generic browser wallet entry.
  const announced = connectors.filter((connector) => connector.id !== "injected");
  const choices = announced.length > 0 ? announced : connectors;

  if (status === "reconnecting") {
    return (
      <Section title="Wallet connection">
        <p>Reconnecting…</p>
      </Section>
    );
  }

  if (!address) {
    return (
      <Section title="Wallet connection">
        <div className="actions">
          {choices.map((connector) => (
            <button
              key={connector.uid}
              disabled={connect.isPending}
              onClick={() => connect.mutate({ connector, chainId: sepolia.id })}
            >
              Connect {connector.id === "injected" ? "browser wallet" : connector.name}
            </button>
          ))}
        </div>
        <p className="muted">
          Use a test wallet that never held real funds. This app never asks for a private key or
          seed phrase.
        </p>
        <ErrorNote error={connect.error} />
      </Section>
    );
  }

  return (
    <Section title="Wallet connection">
      <dl>
        <Row label="Address" kind="public">
          <code className="break">{address}</code>
        </Row>
        <Row label="Network">
          {chainId === sepolia.id ? "Sepolia" : `Wrong network (chain ${chainId})`}
        </Row>
        <Row label="Sepolia ETH for gas" kind="public">
          {balance.data
            ? Number(formatEther(balance.data.value)).toFixed(5)
            : balance.isError
              ? "Could not be read"
              : "Loading…"}
        </Row>
      </dl>
      {balance.data?.value === 0n && (
        <p className="error">This wallet has no Sepolia ETH. Fund it from a faucet first.</p>
      )}
      <div className="actions">
        {chainId !== sepolia.id && (
          <button
            disabled={switchChain.isPending}
            onClick={() => switchChain.mutate({ chainId: sepolia.id })}
          >
            Switch to Sepolia
          </button>
        )}
        <button className="secondary" onClick={() => disconnect.mutate({})}>
          Disconnect
        </button>
      </div>
      <p className="muted">
        To use the second test wallet, switch account in your wallet extension. If the address does
        not change here, connect that account to this site in the extension. <Tag kind="confidential" />{" "}
        values of the previous account are cleared from memory.
      </p>
      <ErrorNote error={switchChain.error} />
    </Section>
  );
}
