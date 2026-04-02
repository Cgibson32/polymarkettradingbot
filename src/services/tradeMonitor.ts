import { USER_ADDRESSES, PROXY_WALLET, FETCH_INTERVAL } from '../config/env';
import { fetchData } from '../utils/fetchData';
import { logger } from '../utils/logger';
import { getUserHistoryModel, IUserHistory } from '../models/userHistory';

const POLYMARKET_DATA_API = 'https://data-api.polymarket.com';

interface PolymarketActivity {
  transactionHash: string;
  type: string;
  side: string;
  conditionId: string;
  asset: string;
  title: string;
  size: string;
  usdcSize: string;
  price: string;
  timestamp: string;
  outcome: string;
  name?: string;
  bio?: string;
  profileImage?: string;
}

// Track whether initial fetch has been done per trader
const initialFetchDone: Map<string, boolean> = new Map();

let isRunning = false;
let monitorInterval: NodeJS.Timeout | null = null;

export async function startTradeMonitor(): Promise<void> {
  if (isRunning) {
    logger.warn('Trade monitor is already running');
    return;
  }

  isRunning = true;
  logger.info(`Starting trade monitor for ${USER_ADDRESSES.length} trader(s)`);
  logger.info(`Polling interval: ${FETCH_INTERVAL} seconds`);

  // Run immediately, then on interval
  await monitorCycle();
  monitorInterval = setInterval(monitorCycle, FETCH_INTERVAL * 1000);
}

export function stopTradeMonitor(): void {
  isRunning = false;
  if (monitorInterval) {
    clearInterval(monitorInterval);
    monitorInterval = null;
  }
  logger.info('Trade monitor stopped');
}

async function monitorCycle(): Promise<void> {
  if (!isRunning) return;

  for (const traderAddress of USER_ADDRESSES) {
    try {
      await fetchTraderActivity(traderAddress);
    } catch (error) {
      const err = error as Error;
      logger.error(`Error monitoring trader ${logger.maskAddress(traderAddress)}: ${err.message}`);
    }
  }
}

async function fetchTraderActivity(traderAddress: string): Promise<void> {
  const url = `${POLYMARKET_DATA_API}/activity?user=${traderAddress}&type=TRADE`;

  const activities = await fetchData<PolymarketActivity[]>(url);

  if (!activities || activities.length === 0) {
    return;
  }

  const Model = getUserHistoryModel(traderAddress);
  const isFirstFetch = !initialFetchDone.get(traderAddress);

  let newTradesCount = 0;

  for (const activity of activities) {
    // Check for duplicate via transaction hash
    const existing = await Model.findOne({
      transactionHash: activity.transactionHash,
    });

    if (existing) continue;

    // Store the trade
    const tradeDoc: Partial<IUserHistory> = {
      proxyWallet: PROXY_WALLET,
      transactionHash: activity.transactionHash,
      type: activity.type === 'SELL' ? 'SELL' : 'BUY',
      side: activity.side === 'SELL' ? 'SELL' : 'BUY',
      conditionId: activity.conditionId,
      asset: activity.asset,
      title: activity.title || '',
      size: parseFloat(activity.size) || 0,
      usdcSize: parseFloat(activity.usdcSize) || 0,
      price: parseFloat(activity.price) || 0,
      timestamp: new Date(activity.timestamp),
      bot: !isFirstFetch, // First fetch = historical data, not tracked by bot
      botExcutedTime: 0,
      myBoughtSize: 0,
      outcome: activity.outcome || '',
      name: activity.name || '',
      bio: activity.bio || '',
      profileImage: activity.profileImage || '',
    };

    await Model.create(tradeDoc);
    newTradesCount++;

    if (!isFirstFetch) {
      logger.monitor(
        `New trade detected from ${logger.maskAddress(traderAddress)}: ` +
          `${activity.type} ${activity.side} ${activity.title} ` +
          `$${parseFloat(activity.usdcSize).toFixed(2)} @ $${parseFloat(activity.price).toFixed(4)}`,
      );
    }
  }

  if (isFirstFetch) {
    initialFetchDone.set(traderAddress, true);
    logger.info(
      `Initial fetch for ${logger.maskAddress(traderAddress)}: ${newTradesCount} historical trades loaded`,
    );
  } else if (newTradesCount > 0) {
    logger.info(
      `${newTradesCount} new trade(s) detected from ${logger.maskAddress(traderAddress)}`,
    );
  }
}

export async function getTraderMetrics(
  traderAddress: string,
): Promise<{
  totalTrades: number;
  buyCount: number;
  sellCount: number;
  totalVolume: number;
  uniqueMarkets: number;
}> {
  const Model = getUserHistoryModel(traderAddress);
  const trades = await Model.find({});

  const buyTrades = trades.filter((t) => t.type === 'BUY');
  const sellTrades = trades.filter((t) => t.type === 'SELL');
  const totalVolume = trades.reduce((sum, t) => sum + t.usdcSize, 0);
  const uniqueMarkets = new Set(trades.map((t) => t.conditionId)).size;

  return {
    totalTrades: trades.length,
    buyCount: buyTrades.length,
    sellCount: sellTrades.length,
    totalVolume,
    uniqueMarkets,
  };
}
