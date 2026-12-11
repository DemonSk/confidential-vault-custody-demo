import { isAddressEqual } from "viem";
import { sepolia } from "viem/chains";
import { useReadContracts } from "wagmi";
import { batcherAbi, confidentialTokenAbi, erc4626Abi, usdcAbi } from "../config/abis";
import { contracts, TOKEN_DECIMALS } from "../config/vault";

/**
 * Reads the vault's wiring on-chain and confirms that it takes cUSDC, pays cShare, and that both
 * wrap the tokens this app expects. Deposits stay disabled until it passes.
 */
export function useVaultCheck() {
  const chainId = sepolia.id;
  const batcher = { chainId, address: contracts.depositBatcher, abi: batcherAbi } as const;
  const cUsdc = { chainId, address: contracts.cUsdc, abi: confidentialTokenAbi } as const;
  const cShare = { chainId, address: contracts.cShare, abi: confidentialTokenAbi } as const;
  const erc4626 = { chainId, address: contracts.erc4626Vault, abi: erc4626Abi } as const;

  return useReadContracts({
    allowFailure: false,
    contracts: [
      { ...erc4626, functionName: "name" },
      { ...cShare, functionName: "symbol" },
      { ...batcher, functionName: "fromToken" },
      { ...batcher, functionName: "toToken" },
      { ...batcher, functionName: "vault" },
      { ...erc4626, functionName: "asset" },
      { ...cUsdc, functionName: "underlying" },
      { ...cShare, functionName: "underlying" },
      { chainId, address: contracts.usdc, abi: usdcAbi, functionName: "decimals" },
      { ...cUsdc, functionName: "decimals" },
      { ...cShare, functionName: "decimals" },
      { ...cUsdc, functionName: "rate" },
    ],
    query: {
      staleTime: Infinity,
      select: ([
        name,
        shareSymbol,
        fromToken,
        toToken,
        vault,
        asset,
        cUsdcUnderlying,
        cShareUnderlying,
        usdcDecimals,
        cUsdcDecimals,
        cShareDecimals,
        wrapRate,
      ]) => ({
        name,
        shareSymbol,
        verified:
          isAddressEqual(fromToken, contracts.cUsdc) &&
          isAddressEqual(toToken, contracts.cShare) &&
          isAddressEqual(vault, contracts.erc4626Vault) &&
          isAddressEqual(asset, contracts.usdc) &&
          isAddressEqual(cUsdcUnderlying, contracts.usdc) &&
          isAddressEqual(cShareUnderlying, contracts.erc4626Vault) &&
          [usdcDecimals, cUsdcDecimals, cShareDecimals].every((d) => d === TOKEN_DECIMALS) &&
          wrapRate === 1n,
      }),
    },
  });
}
