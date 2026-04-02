import dotenv from 'dotenv';
import { CopyStrategyConfig, TieredMultiplier } from '../interfaces/User';

dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseAddresses(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Not JSON, try comma-separated
  }
  return raw.split(',').map((addr) => addr.trim()).filter(Boolean);
}

function parseTieredMultipliers(raw: string | undefined): TieredMultiplier[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

// Required
export const USER_ADDRESSES = parseAddresses(requireEnv('USER_ADDRESSES'));
export const PROXY_WALLET = requireEnv('PROXY_WALLET');
export const PRIVATE_KEY = requireEnv('PRIVATE_KEY');
export const MONGO_URI = requireEnv('MONGO_URI');
export const RPC_URL = requireEnv('RPC_URL');

// Copy strategy
const strategyRaw = (process.env.COPY_STRATEGY || 'PERCENTAGE').toUpperCase();
if (!['PERCENTAGE', 'FIXED', 'ADAPTIVE'].includes(strategyRaw)) {
  throw new Error(`Invalid COPY_STRATEGY: ${strategyRaw}. Must be PERCENTAGE, FIXED, or ADAPTIVE.`);
}

export const COPY_STRATEGY_CONFIG: CopyStrategyConfig = {
  strategy: strategyRaw as 'PERCENTAGE' | 'FIXED' | 'ADAPTIVE',
  copySize: parseFloat(process.env.COPY_SIZE || '10'),
  maxOrderSizeUsd: parseFloat(process.env.MAX_ORDER_SIZE_USD || '1000'),
  minOrderSizeUsd: parseFloat(process.env.MIN_ORDER_SIZE_USD || '1.0'),
  tradeMultiplier: parseFloat(process.env.TRADE_MULTIPLIER || '1.0'),
  tieredMultipliers: parseTieredMultipliers(process.env.TIERED_MULTIPLIERS),
};

// Operational
export const PREVIEW_MODE = process.env.PREVIEW_MODE === 'true';
export const FETCH_INTERVAL = parseInt(process.env.FETCH_INTERVAL || '5', 10);
export const AGGREGATION_WINDOW_SECONDS = parseInt(
  process.env.AGGREGATION_WINDOW_SECONDS || '30',
  10,
);
