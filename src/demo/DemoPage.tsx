import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatTime } from "../lib/format";
import type { TransactionType } from "../records/types";
import { Ledger, Opened, Sealed } from "../ui/Ledger";
import { AclCheck } from "../ui/AclCheck";
import { AddressLink, TxLink } from "../ui/links";
import {
  buildReplay,
  factsUpTo,
  senderName,
  type Cell,
  type ExportedRun,
  type ValueAccess,
} from "./replay";
// Replace this file with a new export from the live page to change the recording.
import run from "./run.json";

const replay = buildReplay(run as unknown as ExportedRun);

const hasDisclosures = run.voluntarilyDisclosedDemoData.values.length > 0;

/** The batch used to develop this page. The notice disappears once the final run replaces it. */
const REHEARSAL_BATCH = "2212";

const TRANSACTION_NAMES: Record<TransactionType, string> = {
  mint: "Mint test USDC",
  approve: "Approve the wrap",
  wrap: "Wrap into cUSDC",
  deposit: "Encrypted deposit",
  dispatch: "Close the batch",
  finalize: "Invest the batch total",
  claim: "Deliver the shares",
  quit: "Withdraw from the batch",
  transferAttempt: "Try to move the customer's shares",
  other: "Transaction",
};

function show(cell: Cell): ReactNode {
  switch (cell.kind) {
    case "plain":
      return cell.text;
    case "sealed":
      return <Sealed handle={cell.handle} />;
    case "opened":
      return <Opened>{cell.text}</Opened>;
    case "undisclosed":
      return <span className="quiet-text">Known to the customer, not disclosed here</span>;
    case "missing":
      return <span className="quiet-text">Not in this recording</span>;
  }
}

function AccessList({ access }: { access: ValueAccess }) {
  return (
    <div className="access">
      <h3>Who has access to {access.value}</h3>
      <ul>
        {access.holders.map((holder) => (
          <li key={holder.address ?? "anyone"}>
            <span className="who">
              {holder.name}
              {holder.address && (
                <>
                  {" "}
                  <AddressLink address={holder.address} />
                </>
              )}
            </span>
            <span className={holder.canDecrypt ? "can decrypt" : "can"}>
              {holder.canDecrypt ? "Can decrypt" : "Can only calculate"}
            </span>
            <span className="grant">
              Granted by {holder.grantedBy} in{" "}
              <TxLink hash={holder.grantedIn.hash}>{TRANSACTION_NAMES[holder.grantedIn.type]}</TxLink>
            </span>
          </li>
        ))}
      </ul>
      <p>{access.how}</p>
    </div>
  );
}

/** The step is kept in the address, so a reload or a shared link opens the same one. */
function stepFromAddress() {
  const index = replay.steps.findIndex((step) => `#${step.id}` === window.location.hash);
  return index === -1 ? 0 : index;
}

export function DemoPage() {
  const [index, setIndex] = useState(stepFromAddress);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = replay.steps[index]!;
  const previous = replay.steps[index - 1];
  const next = replay.steps[index + 1];
  const newFacts = new Set(step.facts.map((fact) => fact.id));

  useEffect(() => {
    const onHashChange = () => setIndex(stepFromAddress());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function goTo(target: number) {
    const id = replay.steps[target]?.id;
    if (!id) return;
    window.history.replaceState(null, "", `#${id}`);
    setIndex(target);
    // Announces the new step to screen readers without moving the page.
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <div className="intro">
        <h1>One vault deposit, seen from both sides</h1>
        <p>
          A recording of real transactions on Ethereum Sepolia, made on{" "}
          {new Date(replay.recordedAt).toLocaleDateString("en-GB", { dateStyle: "long" })}. Nothing
          is simulated, and you do not need a wallet.
        </p>
        {replay.batchId === REHEARSAL_BATCH && (
          <p className="note warn">
            This is the rehearsal recording. The final one will replace it.
          </p>
        )}
      </div>

      <nav className="replay-steps" aria-label="Steps of the deposit">
        <ol>
          {replay.steps.map((item, position) => (
            <li key={item.id} className={position < index ? "done" : undefined}>
              <button
                type="button"
                aria-current={position === index ? "step" : undefined}
                onClick={() => goTo(position)}
              >
                <span className="marker">{position + 1}</span>
                <span className="name">{item.name}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="replay">
        <section className="story">
          <h2 ref={heading} tabIndex={-1}>
            {step.title}
          </h2>
          <p>{step.text}</p>
          {step.access && <AccessList access={step.access} />}
          {step.refusal && (
            <dl className="attempt">
              <div className="row">
                <dt>Request signed by</dt>
                <dd>
                  <AddressLink address={step.refusal.requester} />
                </dd>
              </div>
              <div className="row">
                <dt>On-chain permission</dt>
                <dd>{step.refusal.requesterAllowed ? "Allowed" : "Not allowed"}</dd>
              </div>
              <div className="row">
                <dt>Result</dt>
                <dd className="refused">Refused ({step.refusal.errorCode})</dd>
              </div>
            </dl>
          )}
          {step.aclCheck && (
            <AclCheck handle={step.aclCheck.handle} accounts={step.aclCheck.accounts} />
          )}
          {step.transactions.length > 0 ? (
            <div className="evidence">
              <h3>Check it on Etherscan</h3>
              <ul>
                {step.transactions.map((tx) => (
                  <li key={tx.hash}>
                    <TxLink hash={tx.hash}>{TRANSACTION_NAMES[tx.type]}</TxLink>
                    {tx.status === "reverted" ? (
                      <span className="failed">Failed on-chain</span>
                    ) : (
                      tx.blockTimestamp && <span>{formatTime(tx.blockTimestamp)}</span>
                    )}
                    {tx.sender && (
                      <span className="sender">
                        Sent by {senderName(replay, tx)} <AddressLink address={tx.sender} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="quiet-text">This step sends no transaction.</p>
          )}
          <div className="actions">
            <button
              className="quiet"
              disabled={!previous}
              onClick={() => goTo(index - 1)}
            >
              Back
            </button>
            {next ? (
              <button onClick={() => goTo(index + 1)}>Next: {next.name.toLowerCase()}</button>
            ) : (
              <a className="button" href="/live">
                Try it live on Sepolia
              </a>
            )}
          </div>
        </section>

        <div className="position">
          <Ledger
            caption="What each side knows"
            ownerTitle="The customer sees"
            rows={factsUpTo(replay, index).map((fact) => ({
              id: fact.id,
              label: fact.label,
              everyone: show(fact.everyone),
              // The key restarts the reveal when a sealed value opens.
              owner: <span key={fact.owner.kind}>{show(fact.owner)}</span>,
              isNew: newFacts.has(fact.id),
            }))}
          />
          <p className="quiet-text">
            Customer wallet <AddressLink address={replay.customer} />
            {replay.otherWallets.length > 0 && (
              <>
                , with a second depositor{" "}
                {replay.otherWallets.map((address) => (
                  <AddressLink key={address} address={address} />
                ))}
              </>
            )}
            .{" "}
            {hasDisclosures &&
              "Underlined amounts were decrypted by their owner and disclosed for this demo."}
          </p>
        </div>
      </div>
    </>
  );
}
