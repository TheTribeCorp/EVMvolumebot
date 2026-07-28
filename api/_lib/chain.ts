// LadyChain constants and contract addresses

export const LADY_CHAIN = {
  rpcUrl: "https://ladyrpc.us",
  chainId: 589,
  symbol: "LADY",
  name: "LadyChain",
  blockExplorer: "https://ladyscan.us",
} as const;

// HODL token — gating requirement: wallet must hold ≥ 10 HODL to run volume
export const HODL_TOKEN = "0xAa3fA02cF04A97343131E875081fd62aBD9B6515";
export const HODL_MIN_AMOUNT = 10; // minimum HODL tokens required

export const CONTRACTS = {
  // V2
  factory: "0x224531f8130A7F639444E17e1D43966dB1dEa431",
  router: "0xDe4b9879B56187D13B2c41Da24c72Ff100A5AC9A",
  router2: "0x65b2712f23adD564368c2E652CC12C291f1D34F8",
  factory2: "0x8e8Db0Baf81817c4841e10d706699EE0566d311a",
  wlady: "0x1bb40d060eC9252fb8b0188F74Ed026a66A703D4",
  // V3
  v3Factory: "0x3BAa2D1159cEF545137Ad78465569A52E8B33A2B",
  swapRouter: "0x9D089197dDA0Ca642e06fBbD16b36eA2C6F0D1b1",
  positionManager: "0x4036D7BdD9B533D7CB44d738C77671A856fC497D",
  quoter: "0x79315831c1Daa19Bf43b1e3735786037B90f122e",
  quoterV2: "0xE96E09F1C118AAA43FD010d6ea0e0243B8C4c3ea",
} as const;

// Minimal ABI for Uniswap V2 Router
export const V2_ROUTER_ABI = [
  {
    name: "swapExactETHForTokensSupportingFeeOnTransferTokens",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "amountOutMin", type: "uint256" },
      { name: "path", type: "address[]" },
      { name: "to", type: "address" },
      { name: "deadline", type: "uint256" },
    ],
    outputs: [],
  },
  {
    name: "swapExactTokensForETHSupportingFeeOnTransferTokens",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "amountIn", type: "uint256" },
      { name: "amountOutMin", type: "uint256" },
      { name: "path", type: "address[]" },
      { name: "to", type: "address" },
      { name: "deadline", type: "uint256" },
    ],
    outputs: [],
  },
  {
    name: "getAmountsOut",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "amountIn", type: "uint256" },
      { name: "path", type: "address[]" },
    ],
    outputs: [{ name: "amounts", type: "uint256[]" }],
  },
] as const;

export const ERC20_ABI = [
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "allowance",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "decimals",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

export function getRouterAddress(version: string): string {
  switch (version) {
    case "v2alt":
      return CONTRACTS.router2;
    case "v3":
      return CONTRACTS.swapRouter;
    default:
      return CONTRACTS.router;
  }
}

/**
 * Checks whether an address holds at least HODL_MIN_AMOUNT (10) HODL tokens.
 * Returns hodlBalance (formatted) and hodlGated (true = passes gate).
 */
export async function checkHodlGate(
  address: string,
  provider: import("ethers").JsonRpcProvider,
): Promise<{ hodlBalance: string; hodlGated: boolean }> {
  const { ethers } = await import("ethers");
  const hodl = new ethers.Contract(HODL_TOKEN, ERC20_ABI, provider);
  try {
    const [rawBalance, decimals] = await Promise.all([
      (hodl as any).balanceOf(address) as Promise<bigint>,
      (hodl as any).decimals() as Promise<number>,
    ]);
    // Require >= 10 HODL (HODL_MIN_AMOUNT * 10^decimals)
    const minBalance = BigInt(HODL_MIN_AMOUNT) * BigInt(10) ** BigInt(decimals);
    const hodlGated = (rawBalance as bigint) >= minBalance;
    const hodlBalance = ethers.formatUnits(rawBalance as bigint, decimals);
    return { hodlBalance, hodlGated };
  } catch {
    return { hodlBalance: "0", hodlGated: false };
  }
}
