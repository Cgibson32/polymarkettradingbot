import { COPY_STRATEGY_CONFIG } from './env';
import { TieredMultiplier } from '../interfaces/User';

function getMultiplier(orderSize: number, tieredMultipliers: TieredMultiplier[]): number {
  if (tieredMultipliers.length === 0) {
    return COPY_STRATEGY_CONFIG.tradeMultiplier;
  }

  const sorted = [...tieredMultipliers].sort((a, b) => {
    if (a.maxSize === null) return 1;
    if (b.maxSize === null) return -1;
    return a.maxSize - b.maxSize;
  });

  for (const tier of sorted) {
    if (tier.maxSize === null || orderSize <= tier.maxSize) {
      return tier.multiplier;
    }
  }

  return 1.0;
}

export function calculateOrderSize(
  traderOrderSizeUsd: number,
  availableBalanceUsd: number,
): number {
  const { strategy, copySize, maxOrderSizeUsd, minOrderSizeUsd, tieredMultipliers } =
    COPY_STRATEGY_CONFIG;

  let baseSize: number;

  switch (strategy) {
    case 'PERCENTAGE':
      baseSize = traderOrderSizeUsd * (copySize / 100);
      break;

    case 'FIXED':
      baseSize = copySize;
      break;

    case 'ADAPTIVE': {
      // Scale percentage based on order magnitude
      // Smaller orders get higher %, larger orders get lower %
      const minPct = copySize * 0.5;
      const maxPct = copySize * 1.5;
      const scaleFactor = Math.min(1, 100 / Math.max(traderOrderSizeUsd, 1));
      const adaptivePct = minPct + (maxPct - minPct) * scaleFactor;
      baseSize = traderOrderSizeUsd * (adaptivePct / 100);
      break;
    }

    default:
      baseSize = traderOrderSizeUsd * (copySize / 100);
  }

  // Apply multiplier
  const multiplier = getMultiplier(traderOrderSizeUsd, tieredMultipliers);
  let finalSize = baseSize * multiplier;

  // Cap at max order size
  finalSize = Math.min(finalSize, maxOrderSizeUsd);

  // Cap at available balance
  finalSize = Math.min(finalSize, availableBalanceUsd);

  // Enforce minimum
  if (finalSize < minOrderSizeUsd) {
    return 0; // Skip trade if below minimum
  }

  return Math.round(finalSize * 100) / 100; // Round to 2 decimal places
}
