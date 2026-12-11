import { sepolia } from "viem/chains";
import { useConnection } from "wagmi";
import { AccessTest } from "./components/AccessTest";
import { BatchStatus } from "./components/BatchStatus";
import { DecryptionPermitProvider } from "./components/DecryptionPermit";
import { DepositForm } from "./components/DepositForm";
import { TokenBalances } from "./components/TokenBalances";
import { TokenFunding } from "./components/TokenFunding";
import { TransactionHistory } from "./components/TransactionHistory";
import { Section, Tag } from "./components/ui";
import { WalletSection } from "./components/WalletSection";
import { useReceiptSync } from "./records/useReceiptSync";

export function App() {
  const { address, chainId, status } = useConnection();
  useReceiptSync();

  return (
    <main>
      <header>
        <h1>Confidential vault deposit</h1>
        <p className="muted">
          Ethereum Sepolia testnet. Test tokens only. <Tag kind="public" /> values are readable by
          anyone on-chain. <Tag kind="confidential" /> values are encrypted on-chain.
        </p>
      </header>
      <WalletSection />
      {status === "connected" && address && chainId === sepolia.id ? (
        // The key resets forms and pending state when the wallet switches account.
        <DecryptionPermitProvider key={address}>
          <TokenBalances account={address} />
          <TokenFunding account={address} />
          <DepositForm account={address} />
          <BatchStatus account={address} />
          <AccessTest account={address} />
        </DecryptionPermitProvider>
      ) : (
        <Section title="Vault">
          <p className="muted">Connect a wallet on Sepolia to see balances and deposit.</p>
        </Section>
      )}
      <TransactionHistory />
    </main>
  );
}
