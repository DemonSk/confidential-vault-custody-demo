import type { Address } from "viem";
import { sepolia } from "viem/chains";
import { useReadContracts } from "wagmi";
import { confidentialTokenAbi, usdcAbi } from "../config/abis";
import { contracts } from "../config/vault";

/** The public USDC balance, and the ciphertext handles of both confidential balances. */
export function useBalances(account: Address) {
  const shared = { chainId: sepolia.id, args: [account] } as const;
  return useReadContracts({
    allowFailure: false,
    contracts: [
      { ...shared, address: contracts.usdc, abi: usdcAbi, functionName: "balanceOf" },
      {
        ...shared,
        address: contracts.cUsdc,
        abi: confidentialTokenAbi,
        functionName: "confidentialBalanceOf",
      },
      {
        ...shared,
        address: contracts.cShare,
        abi: confidentialTokenAbi,
        functionName: "confidentialBalanceOf",
      },
    ],
    query: {
      refetchInterval: 12_000,
      select: ([usdc, cUsdcHandle, cShareHandle]) => ({ usdc, cUsdcHandle, cShareHandle }),
    },
  });
}
