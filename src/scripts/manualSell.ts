import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../config/db';
import { USER_ADDRESSES } from '../config/env';
import { logger } from '../utils/logger';
import { getClobClient } from '../services/createClobClient';
import { getUserHistoryModel } from '../models/userHistory';
import { postOrder } from '../utils/postOrder';
import { OrderRequest } from '../interfaces/User';

async function manualSell(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.log('Usage: npm run manual-sell -- <conditionId> [asset]');
    console.log('\nSells your position in the specified market.');
    console.log('If asset is not specified, sells all assets for the condition.');
    process.exit(1);
  }

  const conditionId = args[0];
  const assetFilter = args[1];

  await connectDatabase();
  const client = await getClobClient();

  logger.info(`Manual sell for condition: ${conditionId}`);

  for (const traderAddress of USER_ADDRESSES) {
    const Model = getUserHistoryModel(traderAddress);

    const query: Record<string, unknown> = {
      conditionId,
      type: 'BUY',
      bot: true,
      myBoughtSize: { $gt: 0 },
    };

    if (assetFilter) {
      query.asset = assetFilter;
    }

    const positions = await Model.find(query);

    if (positions.length === 0) {
      logger.info(`No positions found for condition ${conditionId}`);
      continue;
    }

    // Group by asset
    const assetPositions = new Map<string, number>();
    for (const pos of positions) {
      const current = assetPositions.get(pos.asset) || 0;
      assetPositions.set(pos.asset, current + pos.myBoughtSize);
    }

    for (const [asset, totalTokens] of assetPositions.entries()) {
      logger.info(`Selling ${totalTokens.toFixed(4)} tokens of asset ${asset.slice(0, 10)}...`);

      const order: OrderRequest = {
        type: 'MERGE',
        conditionId,
        asset,
        side: 'SELL',
        size: totalTokens,
        price: 0, // Will be determined by best bid
        title: positions[0]?.title || 'Unknown',
        outcome: positions[0]?.outcome || '',
        traderAddress,
      };

      const result = await postOrder(client, order);

      if (result.success) {
        logger.success(`Sold ${totalTokens.toFixed(4)} tokens successfully`);
      } else {
        logger.error(`Failed to sell: ${result.error}`);
      }
    }
  }

  await disconnectDatabase();
  logger.info('Manual sell complete');
}

manualSell().catch((error) => {
  logger.error(`Manual sell failed: ${error.message}`);
  process.exit(1);
});
