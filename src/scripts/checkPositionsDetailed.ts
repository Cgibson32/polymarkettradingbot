import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../config/db';
import { USER_ADDRESSES } from '../config/env';
import { logger } from '../utils/logger';
import { getUserHistoryModel } from '../models/userHistory';

interface PositionSummary {
  conditionId: string;
  asset: string;
  title: string;
  outcome: string;
  tokensBought: number;
  tokensSold: number;
  netTokens: number;
  avgBuyPrice: number;
  totalBuyCost: number;
  totalSellRevenue: number;
  realizedPnl: number;
}

async function checkPositionsDetailed(): Promise<void> {
  await connectDatabase();

  console.log('\n=== Detailed Position Breakdown ===\n');

  for (const traderAddress of USER_ADDRESSES) {
    const Model = getUserHistoryModel(traderAddress);

    const trades = await Model.find({
      bot: true,
      botExcutedTime: { $gt: 1 },
    });

    if (trades.length === 0) {
      console.log(`No executed trades for trader ${logger.maskAddress(traderAddress)}`);
      continue;
    }

    // Group by conditionId + asset
    const positionMap = new Map<string, PositionSummary>();

    for (const trade of trades) {
      const key = `${trade.conditionId}:${trade.asset}`;
      let pos = positionMap.get(key);

      if (!pos) {
        pos = {
          conditionId: trade.conditionId,
          asset: trade.asset,
          title: trade.title,
          outcome: trade.outcome,
          tokensBought: 0,
          tokensSold: 0,
          netTokens: 0,
          avgBuyPrice: 0,
          totalBuyCost: 0,
          totalSellRevenue: 0,
          realizedPnl: 0,
        };
        positionMap.set(key, pos);
      }

      if (trade.type === 'BUY' && trade.myBoughtSize > 0) {
        pos.tokensBought += trade.myBoughtSize;
        pos.totalBuyCost += trade.myBoughtSize * trade.price;
      } else if (trade.type === 'SELL') {
        pos.tokensSold += trade.size;
        pos.totalSellRevenue += trade.size * trade.price;
      }
    }

    // Calculate derived values
    const positions = Array.from(positionMap.values()).map((pos) => {
      pos.netTokens = pos.tokensBought - pos.tokensSold;
      pos.avgBuyPrice = pos.tokensBought > 0 ? pos.totalBuyCost / pos.tokensBought : 0;
      pos.realizedPnl = pos.totalSellRevenue - (pos.tokensSold * pos.avgBuyPrice);
      return pos;
    });

    // Sort by net tokens (open positions first)
    positions.sort((a, b) => Math.abs(b.netTokens) - Math.abs(a.netTokens));

    console.log(`--- Trader: ${logger.maskAddress(traderAddress)} ---\n`);

    const openPositions = positions.filter((p) => p.netTokens > 0.01);
    const closedPositions = positions.filter((p) => p.netTokens <= 0.01);

    if (openPositions.length > 0) {
      console.log('Open Positions:');
      console.log(
        'Market'.padEnd(40) +
          ' | ' +
          'Outcome'.padEnd(10) +
          ' | ' +
          'Tokens'.padStart(10) +
          ' | ' +
          'Avg Price'.padStart(10) +
          ' | ' +
          'Cost Basis'.padStart(12),
      );
      console.log('-'.repeat(95));

      for (const pos of openPositions) {
        const title = pos.title.slice(0, 38).padEnd(40);
        const outcome = pos.outcome.slice(0, 8).padEnd(10);
        const tokens = pos.netTokens.toFixed(2).padStart(10);
        const avgPrice = `$${pos.avgBuyPrice.toFixed(4)}`.padStart(10);
        const cost = `$${(pos.netTokens * pos.avgBuyPrice).toFixed(2)}`.padStart(12);
        console.log(`${title} | ${outcome} | ${tokens} | ${avgPrice} | ${cost}`);
      }
    }

    if (closedPositions.length > 0) {
      console.log(`\nClosed Positions: ${closedPositions.length}`);
      const totalRealizedPnl = closedPositions.reduce((sum, p) => sum + p.realizedPnl, 0);
      console.log(`Total Realized P&L: $${totalRealizedPnl.toFixed(2)}`);
    }

    console.log('');
  }

  await disconnectDatabase();
}

checkPositionsDetailed().catch((error) => {
  logger.error(`Check positions failed: ${error.message}`);
  process.exit(1);
});
