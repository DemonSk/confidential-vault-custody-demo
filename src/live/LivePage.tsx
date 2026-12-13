import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { useEffect, useState } from "react";
import { zeroHash, type Address } from "viem";
import { sepolia } from "viem/chains";
import { useConnection, WagmiProvider } from "wagmi";
import { wagmiConfig, zamaConfig } from "../config/web3";
import { shorten } from "../lib/format";
import { useRecord } from "../records/store";
import { useReceiptSync } from "../records/useReceiptSync";
import { Shell } from "../ui/Shell";
import { BatchStatus } from "./BatchStatus";
import { DecryptionPermitProvider } from "./DecryptionPermit";
import { DecryptTab } from "./DecryptTab";
import { DepositForm } from "./DepositForm";
import { PositionLedger } from "./PositionLedger";
import { recording } from "./recording";
import { claimOf, depositsOf } from "./run";
import { Steps, type Step } from "./Steps";
import { MintForm, WrapForm } from "./TokenFunding";
import { TransactionHistory } from "./TransactionHistory";
import { useBalances } from "./useBalances";
import { WalletButton } from "./WalletButton";
import { WalletSection } from "./WalletSection";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
});

const TITLES = {
  connect: "Connect a test wallet",
  mint: "Mint test USDC",
  wrap: "Wrap it into confidential USDC",
  deposit: "Deposit an encrypted amount",
  settle: "Wait for the batch to settle",
  access: "Decrypt your shares",
} as const;

export default function LivePage() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ZamaProvider config={zamaConfig}>
          <Shell page="live" nav={!recording} wallet={<WalletButton />}>
            <Live />
          </Shell>
        </ZamaProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

type Tab = "deposit" | "decrypt";
const TABS: { id: Tab; label: string }[] = [
  { id: "deposit", label: "Deposit" },
  { id: "decrypt", label: "Decrypt and check access" },
];

/** The tab is kept in the address, so a reload or a shared link opens the same one. */
function useTab() {
  const read = (): Tab => (window.location.hash === "#decrypt" ? "decrypt" : "deposit");
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const onHashChange = () => setTab(read());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const open = (next: Tab) => {
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search + (next === "decrypt" ? "#decrypt" : ""),
    );
    setTab(next);
    window.scrollTo({ top: 0 });
  };
  return [tab, open] as const;
}

function Live() {
  const { address, chainId, status } = useConnection();
  useReceiptSync();
  const ready = status === "connected" && address !== undefined && chainId === sepolia.id;
  const [tab, openTab] = useTab();

  return (
    <>
      <div className="intro">
        <h1>Deposit into a vault without publishing the amount</h1>
        <p>
          You will use a real wallet and send real Sepolia transactions. Your wallet asks you to
          approve each one.
        </p>
        {recording && (
          <p className="note warn">
            Recording mode. Every amount you decrypt here is saved in this browser as voluntarily
            disclosed demo data, and goes into Export JSON. Open <code>/live?record=off</code> to
            leave it.
          </p>
        )}
      </div>
      <div className="tabs" role="tablist" aria-label="Sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls="tab-panel"
            onClick={() => openTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {ready ? (
          // The key resets forms, pending state and the decryption permit when the account changes.
          <DecryptionPermitProvider key={address}>
            {tab === "deposit" ? (
              <ConnectedFlow account={address} openDecrypt={() => openTab("decrypt")} />
            ) : (
              <div className="live-layout">
                <DecryptTab account={address} />
                <PositionLedger account={address} authorizeHere={false} />
              </div>
            )}
          </DecryptionPermitProvider>
        ) : tab === "decrypt" ? (
          <DecryptTab account={undefined} />
        ) : (
          <div className="live-layout">
            <Steps
              currentId="connect"
              steps={Object.entries(TITLES).map(([id, title]) => ({
                id,
                title,
                done: false,
                body: id === "connect" ? <WalletSection /> : undefined,
              }))}
            />
          </div>
        )}
      </div>
      <TransactionHistory />
    </>
  );
}

function ConnectedFlow({ account, openDecrypt }: { account: Address; openDecrypt: () => void }) {
  const balances = useBalances(account).data;
  const record = useRecord();
  const deposit = depositsOf(record, account)[0];
  const delivered = deposit?.batchId
    ? claimOf(record, deposit.batchId, account) !== undefined
    : false;
  const wrapped = balances !== undefined && balances.cUsdcHandle !== zeroHash;

  const steps: Step[] = [
    {
      id: "connect",
      title: `Connected as ${shorten(account)}`,
      done: true,
      body: <WalletSection />,
    },
    {
      id: "mint",
      title: TITLES.mint,
      done: wrapped || (balances !== undefined && balances.usdc > 0n),
      body: <MintForm account={account} />,
    },
    {
      id: "wrap",
      title: TITLES.wrap,
      done: wrapped,
      body: <WrapForm account={account} />,
    },
    {
      id: "deposit",
      title: TITLES.deposit,
      done: deposit !== undefined,
      body: <DepositForm account={account} />,
    },
    {
      id: "settle",
      title: TITLES.settle,
      done: delivered,
      body: <BatchStatus account={account} />,
    },
    {
      id: "access",
      title: TITLES.access,
      done: false,
      body: (
        <>
          <p>
            Your shares have arrived, encrypted. Decrypt them, then switch wallets to see that no
            one else can.
          </p>
          <div className="actions">
            <button onClick={openDecrypt}>Open Decrypt and check access</button>
          </div>
        </>
      ),
    },
  ];
  // No step opens until the balances are known, so the page does not jump.
  const currentId = balances ? steps.find((step) => !step.done)?.id : undefined;

  return (
    <div className="live-layout">
      <Steps steps={steps} currentId={currentId} />
      <PositionLedger account={account} />
    </div>
  );
}
