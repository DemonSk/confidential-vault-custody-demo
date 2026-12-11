import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { memoryStorage } from "@zama-fhe/sdk";
import { sepolia as sepoliaFhe, type FheChain } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { sepolia } from "viem/chains";
import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { recordSdkEvent } from "../records/sdkEvents";

export const rpcUrl =
  import.meta.env.VITE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";

export const wagmiConfig = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: { [sepolia.id]: http(rpcUrl) },
});

const fheSepolia = { ...sepoliaFhe, network: rpcUrl } as const satisfies FheChain;

export const zamaConfig = createZamaConfig({
  wagmiConfig,
  chains: [fheSepolia],
  relayers: { [fheSepolia.id]: web() },
  // The decryption key pair and signed permits stay in memory, so nothing reusable is written to
  // disk. The cost is one new signature after a page reload.
  storage: memoryStorage,
  onEvent: (event) => recordSdkEvent(event, wagmiConfig),
});
