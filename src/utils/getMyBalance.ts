import { ethers } from 'ethers';
import { getProvider, getWallet } from './createClobClient';
import { PROXY_WALLET } from '../config/env';
import { logger } from './logger';

// USDC contract on Polygon
const USDC_ADDRESS = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';
const USDC_ABI = ['function balanceOf(address) view returns (uint256)'];
const USDC_DECIMALS = 6;

// MATIC/POL for gas
const MIN_GAS_BALANCE = 0.01; // Minimum POL needed for transactions

export async function getUsdcBalance(address?: string): Promise<number> {
  const provider = getProvider();
  const targetAddress = address || PROXY_WALLET;

  const usdcContract = new ethers.Contract(USDC_ADDRESS, USDC_ABI, provider);
  const balance = await usdcContract.balanceOf(targetAddress);

  return parseFloat(ethers.utils.formatUnits(balance, USDC_DECIMALS));
}

export async function getGasBalance(address?: string): Promise<number> {
  const provider = getProvider();
  const targetAddress = address || PROXY_WALLET;

  const balance = await provider.getBalance(targetAddress);
  return parseFloat(ethers.utils.formatEther(balance));
}

export async function checkBalances(): Promise<{
  usdc: number;
  gas: number;
  hasEnoughGas: boolean;
}> {
  const [usdc, gas] = await Promise.all([getUsdcBalance(), getGasBalance()]);

  const hasEnoughGas = gas >= MIN_GAS_BALANCE;

  if (!hasEnoughGas) {
    logger.warn(
      `Low gas balance: ${gas.toFixed(6)} POL. Minimum recommended: ${MIN_GAS_BALANCE} POL`,
    );
  }

  return { usdc, gas, hasEnoughGas };
}

export async function getWalletAddress(): Promise<string> {
  const wallet = getWallet();
  return wallet.address;
}
