import type { ReactNode } from "react";

export function Shell({
  page,
  wallet,
  nav = true,
  children,
}: {
  page: "demo" | "live";
  /** The wallet control, on the live page only. */
  wallet?: ReactNode;
  /** False hides the page links, so a recording shows only the live page. */
  nav?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <a className="wordmark" href={nav ? "/" : "/live"}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M3 2h5v8h8V2h5v20h-5v-8H8v8H3z" fill="currentColor" />
            </svg>
            Halverd Custody
          </a>
          <div className="header-end">
            {nav && (
              <nav aria-label="Pages">
                <a href="/" aria-current={page === "demo" ? "page" : undefined}>
                  Recorded demo
                </a>
                <a href="/live" aria-current={page === "live" ? "page" : undefined}>
                  Live on Sepolia
                </a>
              </nav>
            )}
            {wallet}
          </div>
        </div>
      </header>
      <main className="wrap">{children}</main>
      <footer className="site-footer">
        <div className="wrap">
          <p>
            Halverd Custody is a fictional company. This is a demonstration of Zama confidential
            vaults on the Ethereum Sepolia testnet. The tokens have no value and no yield is shown.
          </p>
          <p>
            Amounts are private. Wallet addresses, timing, the chosen vault and each batch total are
            public.
          </p>
        </div>
      </footer>
    </>
  );
}
