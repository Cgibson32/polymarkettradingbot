import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../config/db';
import { USER_ADDRESSES, PROXY_WALLET } from '../config/env';
import { logger } from '../utils/logger';
import { getUserHistoryModel } from '../models/userHistory';
import { getUsdcBalance, getGasBalance } from '../utils/getMyBalance';

async function checkMyStats(): Promise<void> {
  await connectDatabase();

  console.log('\n=== Polymarket Copy Trading Bot - Stats ===\n');

  // Wallet balances
  try {
    const [usdc, gas] = await Promise.all([getUsdcBalance(), getGasBalance()]);
    console.log(`Wallet: ${logger.maskAddress(PROXY_WALLET)}`);
    console.log(`USDC Balance: $${usdc.toFixed(2)}`);
    console.log(`POL Balance: ${gas.toFixed(6)}`);
  } catch (error) {
    const err = error as Error;
    console.log(`Could not fetch wallet balances: ${err.message}`);
  }

  console.log('');

  // Per-trader stats
  for (const traderAddress of USER_ADDRESSES) {
    const Model = getUserHistoryModel(traderAddress);

    const allTrades = await Model.find({ bot: true });
    const executedTrades = allTrades.filter((t) => t.botExcutedTime > 1);
    const pendingTrades = allTrades.filter((t) => t.botExcutedTime === 0);

    const buyTrades = executedTrades.filter((t) => t.type === 'BUY');
    const sellTrades = executedTrades.filter((t) => t.type === 'SELL');

    const totalBuyVolume = buyTrades.reduce((sum, t) => sum + t.usdcSize, 0);
    const totalSellVolume = sellTrades.reduce((sum, t) => sum + t.usdcSize, 0);
    const totalTokensBought = buyTrades.reduce((sum, t) => sum + (t.myBoughtSize || 0), 0);

    const uniqueMarkets = new Set(allTrades.map((t) => t.conditionId)).size;

    console.log(`--- Trader: ${logger.maskAddress(traderAddress)} ---`);
    console.log(`  Total tracked trades: ${allTrades.length}`);
    console.log(`  Executed trades: ${executedTrades.length}`);
    console.log(`  Pending trades: ${pendingTrades.length}`);
    console.log(`  Buy volume: $${totalBuyVolume.toFixed(2)} (${buyTrades.length} trades)`);
    console.log(`  Sell volume: $${totalSellVolume.toFixed(2)} (${sellTrades.length} trades)`);
    console.log(`  Total tokens bought: ${totalTokensBought.toFixed(4)}`);
    console.log(`  Unique markets: ${uniqueMarkets}`);
    console.log(`  Realized P&L: $${(totalSellVolume - totalBuyVolume).toFixed(2)}`);
    console.log('');
  }

  await disconnectDatabase();
}

checkMyStats().catch((error) => {
  logger.error(`Check stats failed: ${error.message}`);
  process.exit(1);
});
