import { ClobClient, Side } from '@polymarket/clob-client';
import { logger } from './logger';
import { calculateOrderSize } from '../config/copyStrategy';
import { getUsdcBalance } from './getMyBalance';
import { PREVIEW_MODE } from '../config/env';
import { OrderRequest } from '../interfaces/User';
import { getUserHistoryModel } from '../models/userHistory';

const MAX_RETRIES = 10;
const SLIPPAGE_TOLERANCE = 0.05; // $0.05

interface OrderResult {
  success: boolean;
  tokensBought?: number;
  txHash?: string;
  error?: string;
}

export async function postOrder(
  client: ClobClient,
  order: OrderRequest,
): Promise<OrderResult> {
  switch (order.type) {
    case 'BUY':
      return handleBuyOrder(client, order);
    case 'SELL':
      return handleSellOrder(client, order);
    case 'MERGE':
      return handleMergeOrder(client, order);
    default:
      return { success: false, error: `Unknown order type: ${order.type}` };
  }
}

async function handleBuyOrder(
  client: ClobClient,
  order: OrderRequest,
): Promise<OrderResult> {
  const { asset, side, size, price, title, traderAddress } = order;

  // Check current market price for slippage
  try {
    const orderBook = await client.getOrderBook(asset);
    const bestAsk = orderBook.asks?.[0]?.price;
    if (bestAsk && parseFloat(bestAsk) > price + SLIPPAGE_TOLERANCE) {
      logger.warn(
        `Slippage protection: Market price $${bestAsk} exceeds trade price $${price.toFixed(4)} + tolerance. Skipping.`,
      );
      return { success: false, error: 'Slippage protection triggered' };
    }
  } catch {
    logger.warn('Could not check order book for slippage. Proceeding with order.');
  }

  // Get available balance
  const balance = await getUsdcBalance();
  const traderUsdcSize = size * price;

  // Calculate our order size
  const orderSizeUsd = calculateOrderSize(traderUsdcSize, balance);
  if (orderSizeUsd <= 0) {
    logger.warn(`Order size too small or insufficient balance. Skipping BUY for ${title}`);
    return { success: false, error: 'Order size below minimum or insufficient balance' };
  }

  const tokenCount = orderSizeUsd / price;

  if (tokenCount < 1.0) {
    logger.warn(`Token count ${tokenCount.toFixed(4)} below minimum 1.0. Skipping.`);
    return { success: false, error: 'Token count below minimum' };
  }

  logger.logTradeExecution({
    type: 'BUY',
    side,
    title,
    size: tokenCount,
    price,
    usdcSize: orderSizeUsd,
    traderAddress,
  });

  if (PREVIEW_MODE) {
    logger.info('[PREVIEW MODE] Order would be placed but not executed');
    return { success: true, tokensBought: tokenCount };
  }

  // Execute order with retries
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const orderPayload = await client.createOrder({
        tokenID: asset,
        price,
        side: side === 'BUY' ? Side.BUY : Side.SELL,
        size: tokenCount,
      });

      const result = await client.postOrder(orderPayload);
      logger.success(`BUY order placed successfully for ${title}`);
      return {
        success: true,
        tokensBought: tokenCount,
        txHash: (result as { transactionsHashes?: string[] })?.transactionsHashes?.[0],
      };
    } catch (error) {
      const err = error as Error;
      if (attempt < MAX_RETRIES) {
        logger.warn(`BUY attempt ${attempt}/${MAX_RETRIES} failed: ${err.message}. Retrying...`);
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      } else {
        logger.error(`BUY order failed after ${MAX_RETRIES} attempts: ${err.message}`);
        return { success: false, error: err.message };
      }
    }
  }

  return { success: false, error: 'Max retries exceeded' };
}

async function handleSellOrder(
  client: ClobClient,
  order: OrderRequest,
): Promise<OrderResult> {
  const { conditionId, asset, side, size, price, title, traderAddress } = order;

  // Get previous buys to calculate proportional exit
  const Model = getUserHistoryModel(traderAddress);
  const previousBuys = await Model.find({
    conditionId,
    asset,
    type: 'BUY',
    bot: true,
    myBoughtSize: { $gt: 0 },
  });

  const totalBoughtTokens = previousBuys.reduce(
    (sum, buy) => sum + (buy.myBoughtSize || 0),
    0,
  );

  if (totalBoughtTokens <= 0) {
    logger.info(`No position to sell for ${title}. Skipping.`);
    return { success: false, error: 'No position to sell' };
  }

  // Calculate sell proportionally
  const traderUsdcSize = size * price;
  const sellRatio = Math.min(1, traderUsdcSize / (totalBoughtTokens * price));
  let tokensToSell = totalBoughtTokens * sellRatio;

  // Cap at what we actually hold
  tokensToSell = Math.min(tokensToSell, totalBoughtTokens);

  if (tokensToSell < 1.0) {
    logger.warn(`Sell size ${tokensToSell.toFixed(4)} tokens below minimum. Skipping.`);
    return { success: false, error: 'Sell size below minimum' };
  }

  logger.logTradeExecution({
    type: 'SELL',
    side,
    title,
    size: tokensToSell,
    price,
    usdcSize: tokensToSell * price,
    traderAddress,
  });

  if (PREVIEW_MODE) {
    logger.info('[PREVIEW MODE] Sell order would be placed but not executed');
    return { success: true, tokensBought: -tokensToSell };
  }

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const orderPayload = await client.createOrder({
        tokenID: asset,
        price,
        side: Side.SELL,
        size: tokensToSell,
      });

      const result = await client.postOrder(orderPayload);
      logger.success(`SELL order placed successfully for ${title}`);
      return {
        success: true,
        tokensBought: -tokensToSell,
        txHash: (result as { transactionsHashes?: string[] })?.transactionsHashes?.[0],
      };
    } catch (error) {
      const err = error as Error;
      if (attempt < MAX_RETRIES) {
        logger.warn(`SELL attempt ${attempt}/${MAX_RETRIES} failed: ${err.message}. Retrying...`);
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      } else {
        logger.error(`SELL order failed after ${MAX_RETRIES} attempts: ${err.message}`);
        return { success: false, error: err.message };
      }
    }
  }

  return { success: false, error: 'Max retries exceeded' };
}

async function handleMergeOrder(
  client: ClobClient,
  order: OrderRequest,
): Promise<OrderResult> {
  const { asset, title, traderAddress } = order;

  // Merge = sell by matching the best bid
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const orderBook = await client.getOrderBook(asset);
      const bestBid = orderBook.bids?.[0];

      if (!bestBid) {
        logger.warn(`No bids available for ${title}. Cannot merge.`);
        return { success: false, error: 'No bids available' };
      }

      const bidPrice = parseFloat(bestBid.price);
      const bidSize = parseFloat(bestBid.size);

      // Get our position
      const Model = getUserHistoryModel(traderAddress);
      const previousBuys = await Model.find({
        asset,
        type: 'BUY',
        bot: true,
        myBoughtSize: { $gt: 0 },
      });

      const totalTokens = previousBuys.reduce(
        (sum, buy) => sum + (buy.myBoughtSize || 0),
        0,
      );

      if (totalTokens <= 0) {
        return { success: false, error: 'No position to merge' };
      }

      const sellSize = Math.min(totalTokens, bidSize);

      logger.logTradeExecution({
        type: 'MERGE',
        side: 'SELL',
        title,
        size: sellSize,
        price: bidPrice,
        usdcSize: sellSize * bidPrice,
        traderAddress,
      });

      if (PREVIEW_MODE) {
        return { success: true, tokensBought: -sellSize };
      }

      const orderPayload = await client.createOrder({
        tokenID: asset,
        price: bidPrice,
        side: Side.SELL,
        size: sellSize,
      });

      const result = await client.postOrder(orderPayload);
      logger.success(`MERGE order placed for ${title}`);
      return {
        success: true,
        tokensBought: -sellSize,
        txHash: (result as { transactionsHashes?: string[] })?.transactionsHashes?.[0],
      };
    } catch (error) {
      const err = error as Error;
      if (attempt < MAX_RETRIES) {
        logger.warn(`MERGE attempt ${attempt}/${MAX_RETRIES} failed: ${err.message}. Retrying...`);
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      } else {
        logger.error(`MERGE failed after ${MAX_RETRIES} attempts: ${err.message}`);
        return { success: false, error: err.message };
      }
    }
  }

  return { success: false, error: 'Max retries exceeded' };
}
