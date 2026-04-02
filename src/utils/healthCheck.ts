import { ethers } from 'ethers';
import { RPC_URL, PROXY_WALLET, USER_ADDRESSES } from '../config/env';
import { logger } from './logger';
import { startSpinner, succeedSpinner, failSpinner } from './spinner';
import { getUsdcBalance, getGasBalance } from './getMyBalance';

export async function runHealthChecks(): Promise<boolean> {
  let allPassed = true;

  // 1. Check RPC connectivity
  startSpinner('Checking RPC connectivity...');
  try {
    const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
    const network = await provider.getNetwork();
    if (network.chainId !== 137) {
      failSpinner(`RPC connected but wrong chain: ${network.chainId} (expected 137 Polygon)`);
      allPassed = false;
    } else {
      succeedSpinner(`RPC connected to Polygon (chain ID: ${network.chainId})`);
    }
  } catch (error) {
    const err = error as Error;
    failSpinner(`RPC connection failed: ${err.message}`);
    allPassed = false;
  }

  // 2. Check wallet balance
  startSpinner('Checking wallet balances...');
  try {
    const [usdcBalance, gasBalance] = await Promise.all([getUsdcBalance(), getGasBalance()]);

    succeedSpinner(
      `Wallet balances - USDC: $${usdcBalance.toFixed(2)} | POL: ${gasBalance.toFixed(6)}`,
    );

    if (gasBalance < 0.01) {
      logger.warn('Gas balance is very low. Transactions may fail.');
    }
    if (usdcBalance <= 0) {
      logger.warn('No USDC balance. Bot will not be able to place trades.');
    }
  } catch (error) {
    const err = error as Error;
    failSpinner(`Failed to check balances: ${err.message}`);
    allPassed = false;
  }

  // 3. Validate wallet addresses
  startSpinner('Validating wallet addresses...');
  try {
    if (!ethers.utils.isAddress(PROXY_WALLET)) {
      throw new Error(`Invalid proxy wallet address: ${PROXY_WALLET}`);
    }

    for (const addr of USER_ADDRESSES) {
      if (!ethers.utils.isAddress(addr)) {
        throw new Error(`Invalid trader address: ${addr}`);
      }
    }
    succeedSpinner(`All wallet addresses valid (${USER_ADDRESSES.length} traders to track)`);
  } catch (error) {
    const err = error as Error;
    failSpinner(`Address validation failed: ${err.message}`);
    allPassed = false;
  }

  // 4. Check Polymarket API
  startSpinner('Checking Polymarket API...');
  try {
    const response = await fetch('https://clob.polymarket.com/time', {
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      succeedSpinner('Polymarket CLOB API is reachable');
    } else {
      failSpinner(`Polymarket API returned status ${response.status}`);
      allPassed = false;
    }
  } catch (error) {
    const err = error as Error;
    failSpinner(`Polymarket API check failed: ${err.message}`);
    allPassed = false;
  }

  return allPassed;
}
