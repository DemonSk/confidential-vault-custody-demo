import { parseAbi } from "viem";

// Signatures copied from the verified contract sources listed in RESEARCH.md.

export const usdcAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function balanceOf(address account) view returns (uint256)",
  "function decimals() view returns (uint8)",
]);

export const confidentialTokenAbi = parseAbi([
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function underlying() view returns (address)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function rate() view returns (uint256)",
  // Used only to show that a wallet without access cannot move someone else's shares.
  "function confidentialTransfer(address to, bytes32 amount) returns (bytes32)",
  "error ERC7984UnauthorizedUseOfEncryptedAmount(bytes32 amount, address user)",
]);

export const batcherAbi = parseAbi([
  "function fromToken() view returns (address)",
  "function toToken() view returns (address)",
  "function vault() view returns (address)",
]);

export const erc4626Abi = parseAbi([
  "function name() view returns (string)",
  "function asset() view returns (address)",
]);

/** Every event the recorder decodes from a receipt. */
export const recordedEventsAbi = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
  "event ConfidentialTransfer(address indexed from, address indexed to, bytes32 indexed amount)",
  "event Wrap(address indexed to, uint256 roundedAmount, bytes32 encryptedWrappedAmount)",
  "event UnwrapRequested(address indexed receiver, bytes32 indexed unwrapRequestId, bytes32 amount)",
  "event UnwrapFinalized(address indexed receiver, bytes32 indexed unwrapRequestId, bytes32 encryptedAmount, uint64 cleartextAmount)",
  "event Joined(uint256 indexed batchId, address indexed account, bytes32 amount)",
  "event Claimed(uint256 indexed batchId, address indexed account, bytes32 amount)",
  "event Quit(uint256 indexed batchId, address indexed account, bytes32 amount)",
  "event BatchDispatched(uint256 indexed batchId)",
  "event BatchFinalized(uint256 indexed batchId, uint64 exchangeRate)",
  "event BatchCanceled(uint256 indexed batchId)",
]);

/** Emitted by Zama's ACL when a contract grants access to an encrypted value. */
export const aclEventsAbi = parseAbi([
  "event Allowed(address indexed caller, address indexed account, bytes32 handle)",
  "event AllowedForDecryption(address indexed caller, bytes32[] handlesList)",
]);
