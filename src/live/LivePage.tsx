import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { zeroHash, type Address } from "viem";
import { sepolia } from "viem/chains";
import { useConnection, WagmiProvider } from "wagmi";
import { wagmiConfig, zamaConfig } from "../config/web3";
import { shorten } from "../lib/format";
import { useRecord } from "../records/store";
import { useReceiptSync } from "../records/useReceiptSync";
import { AccessTest } from "./AccessTest";
import { BatchStatus } from "./BatchStatus";
import { DecryptionPermitProvider } from "./DecryptionPermit";
import { DepositForm } from "./DepositForm";
import { PositionLedger } from "./PositionLedger";
import { claimOf, depositsOf } from "./run";
import { Steps, type Step } from "./Steps";
import { MintForm, WrapForm } from "./TokenFunding";
import { TransactionHistory } from "./TransactionHistory";
import { useBalances } from "./useBalances";
import { WalletSection } from "./WalletSection";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

const TITLES = {
  connect: "Connect a test wallet",
  mint: "Mint test USDC",
  wrap: "Wrap it into confidential USDC",
  deposit: "Deposit an encrypted amount",
  settle: "Wait for the batch to settle",
  access: "Check who can read the shares",
} as const;

export default function LivePage() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ZamaProvider config={zamaConfig}>
          <Live />
        </ZamaProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

function Live() {
  const { address, chainId, status } = useConnection();
  useReceiptSync();
  const ready = status === "connected" && address !== undefined && chainId === sepolia.id;

  return (
    <>
      <div className="intro">
        <h1>Deposit into a vault without publishing the amount</h1>
        <p>
          You will use a real wallet and send real Sepolia transactions. Your wallet asks you to
          approve each one.
        </p>
      </div>
      {ready ? (
        // The key resets forms and pending state when the wallet switches account.
        <DecryptionPermitProvider key={address}>
          <ConnectedFlow account={address} />
        </DecryptionPermitProvider>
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
      <TransactionHistory />
    </>
  );
}

function ConnectedFlow({ account }: { account: Address }) {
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
    { id: "wrap", title: TITLES.wrap, done: wrapped, body: <WrapForm account={account} /> },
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
    { id: "access", title: TITLES.access, done: false, body: <AccessTest account={account} /> },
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
