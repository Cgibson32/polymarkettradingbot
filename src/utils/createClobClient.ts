import { ClobClient } from '@polymarket/clob-client';
import { ethers } from 'ethers';
import { PRIVATE_KEY, RPC_URL, PROXY_WALLET } from '../config/env';
import { logger } from './logger';

const CLOB_API_URL = 'https://clob.polymarket.com';
const CHAIN_ID = 137; // Polygon mainnet

export async function createClobClient(): Promise<ClobClient> {
  const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

  logger.info(`Initializing CLOB client for wallet: ${logger.maskAddress(wallet.address)}`);

  // Detect wallet type (EOA vs Gnosis Safe / proxy)
  const isProxy = wallet.address.toLowerCase() !== PROXY_WALLET.toLowerCase();
  const sigType = isProxy ? 1 : 0; // 0 = EOA, 1 = POLY_GNOSIS_SAFE

  const client = new ClobClient(CLOB_API_URL, CHAIN_ID, wallet, undefined, sigType);

  // Try to derive existing API key, create new one if needed
  try {
    const apiCreds = await client.deriveApiKey();
    if (apiCreds && apiCreds.key) {
      logger.info('Derived existing API credentials');
      return new ClobClient(
        CLOB_API_URL,
        CHAIN_ID,
        wallet,
        apiCreds,
        sigType,
      );
    }
  } catch {
    logger.info('No existing API key found, creating new one...');
  }

  try {
    const apiCreds = await client.createApiKey();
    logger.success('Created new API credentials');
    return new ClobClient(
      CLOB_API_URL,
      CHAIN_ID,
      wallet,
      apiCreds,
      sigType,
    );
  } catch (error) {
    const err = error as Error;
    logger.error(`Failed to create API credentials: ${err.message}`);
    throw error;
  }
}

export function getProvider(): ethers.providers.JsonRpcProvider {
  return new ethers.providers.JsonRpcProvider(RPC_URL);
}

export function getWallet(): ethers.Wallet {
  const provider = getProvider();
  return new ethers.Wallet(PRIVATE_KEY, provider);
}
