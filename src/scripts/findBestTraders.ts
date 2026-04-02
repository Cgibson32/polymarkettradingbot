import dotenv from 'dotenv';
dotenv.config();

import { fetchData } from '../utils/fetchData';
import { logger } from '../utils/logger';

const POLYMARKET_DATA_API = 'https://data-api.polymarket.com';

interface TraderProfile {
  address: string;
  name: string;
  positions: number;
  profit: number;
  volume: number;
  winRate: number;
  marketsTraded: number;
}

interface LeaderboardEntry {
  address: string;
  name?: string;
  bio?: string;
  profileImage?: string;
  positions?: number;
  profit?: number;
  volume?: number;
}

async function findBestTraders(): Promise<void> {
  logger.info('Searching for top-performing traders on Polymarket...\n');

  try {
    // Fetch leaderboard data
    const leaderboard = await fetchData<LeaderboardEntry[]>(
      `${POLYMARKET_DATA_API}/leaderboard?window=all&limit=50`,
    );

    if (!leaderboard || leaderboard.length === 0) {
      logger.warn('No leaderboard data found.');
      return;
    }

    const traders: TraderProfile[] = [];

    for (const entry of leaderboard) {
      // Fetch detailed activity for each trader
      try {
        const activities = await fetchData<{ type: string; usdcSize: string; conditionId: string }[]>(
          `${POLYMARKET_DATA_API}/activity?user=${entry.address}&type=TRADE&limit=100`,
        );

        const totalVolume = activities?.reduce(
          (sum, a) => sum + (parseFloat(a.usdcSize) || 0),
          0,
        ) || 0;

        traders.push({
          address: entry.address,
          name: entry.name || 'Unknown',
          positions: entry.positions || 0,
          profit: entry.profit || 0,
          volume: totalVolume,
          winRate: 0, // Would need resolved market data to calculate
          marketsTraded: new Set(activities?.map((a) => a.conditionId)).size,
        });
      } catch {
        // Skip traders we can't fetch data for
      }
    }

    // Sort by profit
    traders.sort((a, b) => b.profit - a.profit);

    // Display top traders
    console.log('\n=== Top Traders by Profit ===\n');
    console.log(
      'Rank | Address                    | Name            | Profit      | Volume      | Markets',
    );
    console.log('-'.repeat(95));

    traders.slice(0, 20).forEach((trader, i) => {
      const rank = (i + 1).toString().padStart(4);
      const addr = `${trader.address.slice(0, 6)}...${trader.address.slice(-4)}`;
      const name = trader.name.padEnd(15).slice(0, 15);
      const profit = `$${trader.profit.toFixed(2)}`.padStart(11);
      const volume = `$${trader.volume.toFixed(2)}`.padStart(11);
      const markets = trader.marketsTraded.toString().padStart(7);

      console.log(`${rank} | ${addr.padEnd(26)} | ${name} | ${profit} | ${volume} | ${markets}`);
    });

    console.log('\nTo copy a trader, add their address to USER_ADDRESSES in your .env file.');
  } catch (error) {
    const err = error as Error;
    logger.error(`Failed to find traders: ${err.message}`);
  }
}

findBestTraders().catch(console.error);
