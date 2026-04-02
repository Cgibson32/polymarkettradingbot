import { ClobClient } from '@polymarket/clob-client';
import { createClobClient as initClobClient } from '../utils/createClobClient';
import { logger } from '../utils/logger';

let clientInstance: ClobClient | null = null;

export async function getClobClient(): Promise<ClobClient> {
  if (clientInstance) {
    return clientInstance;
  }

  clientInstance = await initClobClient();
  logger.success('CLOB client initialized and ready');
  return clientInstance;
}

export function resetClobClient(): void {
  clientInstance = null;
}
