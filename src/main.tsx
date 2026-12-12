import "@fontsource-variable/archivo/wdth.css";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { DemoPage } from "./demo/DemoPage";
import { Shell } from "./ui/Shell";
import "./styles.css";

// The live page brings the wallet libraries and the Zama SDK. The demo must not load them.
const LivePage = lazy(() => import("./live/LivePage"));

const isLive = window.location.pathname.replace(/\/+$/, "") === "/live";
document.title = isLive
  ? "Live confidential deposit | Halverd Custody"
  : "Recorded confidential deposit | Halverd Custody";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <Shell page={isLive ? "live" : "demo"}>
      {isLive ? (
        <Suspense fallback={<p>Loading the live app…</p>}>
          <LivePage />
        </Suspense>
      ) : (
        <DemoPage />
      )}
    </Shell>
  </StrictMode>,
);
