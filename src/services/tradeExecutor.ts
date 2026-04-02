import { USER_ADDRESSES, AGGREGATION_WINDOW_SECONDS } from '../config/env';
import { logger } from '../utils/logger';
import { postOrder } from '../utils/postOrder';
import { getUserHistoryModel } from '../models/userHistory';
import { getClobClient } from './createClobClient';
import { AggregatedTrade, OrderRequest, TradeActivity } from '../interfaces/User';

const EXECUTOR_POLL_MS = 300;
const MIN_AGGREGATION_VOLUME = 1.0; // $1 minimum before executing aggregated trades

let isRunning = false;
let executorInterval: NodeJS.Timeout | null = null;

// Aggregation buffer: key -> AggregatedTrade
const aggregationBuffer: Map<string, AggregatedTrade> = new Map();

export async function startTradeExecutor(): Promise<void> {
  if (isRunning) {
    logger.warn('Trade executor is already running');
    return;
  }

  isRunning = true;
  logger.info('Starting trade executor (polling every 300ms)');

  executorInterval = setInterval(executionCycle, EXECUTOR_POLL_MS);
}

export function stopTradeExecutor(): void {
  isRunning = false;
  if (executorInterval) {
    clearInterval(executorInterval);
    executorInterval = null;
  }
  logger.info('Trade executor stopped');
}

async function executionCycle(): Promise<void> {
  if (!isRunning) return;

  try {
    // Process unexecuted trades for each tracked trader
    for (const traderAddress of USER_ADDRESSES) {
      await processTradesForTrader(traderAddress);
    }

    // Check and execute aggregated trades whose window has expired
    await processAggregationBuffer();
  } catch (error) {
    const err = error as Error;
    logger.error(`Executor cycle error: ${err.message}`);
  }
}

async function processTradesForTrader(traderAddress: string): Promise<void> {
  const Model = getUserHistoryModel(traderAddress);

  // Find trades that are tracked by the bot but not yet executed
  const unprocessedTrades = await Model.find({
    bot: true,
    botExcutedTime: 0,
  }).sort({ timestamp: 1 });

  if (unprocessedTrades.length === 0) return;

  for (const trade of unprocessedTrades) {
    if (AGGREGATION_WINDOW_SECONDS > 0 && trade.usdcSize < MIN_AGGREGATION_VOLUME * 10) {
      // Small trade -> add to aggregation buffer
      addToAggregationBuffer(traderAddress, trade);
      // Mark as processing (use timestamp to prevent re-processing)
      await Model.updateOne(
        { _id: trade._id },
        { botExcutedTime: 1 },
      );
    } else {
      // Large trade -> execute immediately
      await executeTradeImmediately(traderAddress, trade);
    }
  }
}

function addToAggregationBuffer(
  traderAddress: string,
  trade: {
    conditionId: string;
    asset: string;
    side: string;
    type: string;
    usdcSize: number;
    size: number;
    title: string;
    outcome: string;
    timestamp: Date;
  },
): void {
  const key = `${traderAddress}:${trade.conditionId}:${trade.asset}:${trade.side}`;

  const existing = aggregationBuffer.get(key);

  if (existing) {
    existing.totalUsdcSize += trade.usdcSize;
    existing.totalSize += trade.size;
    existing.trades.push(trade as TradeActivity);
  } else {
    aggregationBuffer.set(key, {
      key,
      userAddress: traderAddress,
      conditionId: trade.conditionId,
      asset: trade.asset,
      side: trade.side as 'BUY' | 'SELL',
      type: trade.type as 'BUY' | 'SELL',
      totalUsdcSize: trade.usdcSize,
      totalSize: trade.size,
      trades: [trade as TradeActivity],
      firstTimestamp: trade.timestamp,
      title: trade.title,
      outcome: trade.outcome,
    });
  }
}

async function processAggregationBuffer(): Promise<void> {
  const now = Date.now();

  for (const [key, aggregated] of aggregationBuffer.entries()) {
    const elapsed = (now - aggregated.firstTimestamp.getTime()) / 1000;

    // Execute if window expired OR minimum volume reached
    if (
      elapsed >= AGGREGATION_WINDOW_SECONDS ||
      aggregated.totalUsdcSize >= MIN_AGGREGATION_VOLUME
    ) {
      await executeAggregatedTrade(aggregated);
      aggregationBuffer.delete(key);
    }
  }
}

async function executeAggregatedTrade(aggregated: AggregatedTrade): Promise<void> {
  // Weighted-average price
  const weightedAvgPrice =
    aggregated.totalSize > 0 ? aggregated.totalUsdcSize / aggregated.totalSize : 0;

  if (weightedAvgPrice <= 0) {
    logger.warn(`Invalid weighted average price for aggregated trade. Skipping.`);
    return;
  }

  logger.info(
    `Executing aggregated ${aggregated.type}: ${aggregated.trades.length} trades, ` +
      `$${aggregated.totalUsdcSize.toFixed(2)} total, avg price $${weightedAvgPrice.toFixed(4)}`,
  );

  const order: OrderRequest = {
    type: aggregated.type,
    conditionId: aggregated.conditionId,
    asset: aggregated.asset,
    side: aggregated.side,
    size: aggregated.totalSize,
    price: weightedAvgPrice,
    title: aggregated.title,
    outcome: aggregated.outcome,
    traderAddress: aggregated.userAddress,
  };

  try {
    const client = await getClobClient();
    const result = await postOrder(client, order);

    if (result.success) {
      // Update records with execution info
      const Model = getUserHistoryModel(aggregated.userAddress);
      for (const trade of aggregated.trades) {
        await Model.updateOne(
          { transactionHash: trade.transactionHash },
          {
            botExcutedTime: Date.now(),
            myBoughtSize: result.tokensBought
              ? (result.tokensBought / aggregated.trades.length)
              : 0,
          },
        );
      }
    }
  } catch (error) {
    const err = error as Error;
    logger.error(`Failed to execute aggregated trade: ${err.message}`);
  }
}

async function executeTradeImmediately(
  traderAddress: string,
  trade: {
    _id: unknown;
    transactionHash: string;
    conditionId: string;
    asset: string;
    side: string;
    type: string;
    size: number;
    price: number;
    usdcSize: number;
    title: string;
    outcome: string;
  },
): Promise<void> {
  const Model = getUserHistoryModel(traderAddress);

  // Mark as processing
  await Model.updateOne(
    { _id: trade._id },
    { botExcutedTime: 1 },
  );

  const order: OrderRequest = {
    type: trade.type as 'BUY' | 'SELL',
    conditionId: trade.conditionId,
    asset: trade.asset,
    side: trade.side as 'BUY' | 'SELL',
    size: trade.size,
    price: trade.price,
    title: trade.title,
    outcome: trade.outcome,
    traderAddress,
  };

  try {
    const client = await getClobClient();
    const result = await postOrder(client, order);

    if (result.success) {
      await Model.updateOne(
        { _id: trade._id },
        {
          botExcutedTime: Date.now(),
          myBoughtSize: result.tokensBought || 0,
        },
      );
      logger.success(`Trade executed for ${trade.title}`);
    } else {
      logger.warn(`Trade execution failed for ${trade.title}: ${result.error}`);
      // Reset so it can be retried
      await Model.updateOne(
        { _id: trade._id },
        { botExcutedTime: 0 },
      );
    }
  } catch (error) {
    const err = error as Error;
    logger.error(`Error executing trade for ${trade.title}: ${err.message}`);
    // Reset for retry
    await Model.updateOne(
      { _id: trade._id },
      { botExcutedTime: 0 },
    );
  }
}
