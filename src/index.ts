import { USER_ADDRESSES, PROXY_WALLET, PREVIEW_MODE, FETCH_INTERVAL } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/db';
import { logger } from './utils/logger';
import { runHealthChecks } from './utils/healthCheck';
import { getClobClient } from './services/createClobClient';
import { startTradeMonitor, stopTradeMonitor } from './services/tradeMonitor';
import { startTradeExecutor, stopTradeExecutor } from './services/tradeExecutor';

let isShuttingDown = false;

async function main(): Promise<void> {
  logger.startupBanner({
    walletAddress: PROXY_WALLET,
    trackedTraders: USER_ADDRESSES,
  });

  if (PREVIEW_MODE) {
    logger.warn('PREVIEW MODE is enabled. Trades will be logged but NOT executed.');
  }

  // Step 1: Connect to MongoDB
  logger.info('Connecting to MongoDB...');
  await connectDatabase();

  // Step 2: Run health checks
  logger.info('Running health checks...');
  const healthOk = await runHealthChecks();
  if (!healthOk) {
    logger.warn('Some health checks failed. Bot may not function correctly.');
  }

  // Step 3: Initialize CLOB client
  logger.info('Initializing Polymarket CLOB client...');
  await getClobClient();

  // Step 4: Start services
  logger.info('Starting trade monitor and executor...');
  await startTradeMonitor();
  await startTradeExecutor();

  logger.success('Bot is running! Press Ctrl+C to stop.');
  logger.info(`Monitoring ${USER_ADDRESSES.length} trader(s) every ${FETCH_INTERVAL}s`);
}

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`\nReceived ${signal}. Shutting down gracefully...`);

  try {
    stopTradeMonitor();
    stopTradeExecutor();
    await disconnectDatabase();
    logger.success('Shutdown complete. Goodbye!');
  } catch (error) {
    const err = error as Error;
    logger.error(`Error during shutdown: ${err.message}`);
  }

  process.exit(0);
}

// Register shutdown handlers
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error(`Uncaught exception: ${error.message}`);
  gracefulShutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${reason}`);
});

// Start the bot
main().catch((error) => {
  logger.error(`Fatal error: ${error.message}`);
  process.exit(1);
});
