export interface TradeActivity {
  proxyWallet: string;
  transactionHash: string;
  type: 'BUY' | 'SELL';
  side: 'BUY' | 'SELL';
  conditionId: string;
  asset: string;
  title: string;
  size: number;
  usdcSize: number;
  price: number;
  timestamp: Date;
  bot: boolean;
  botExcutedTime: number;
  myBoughtSize: number;
  outcome: string;
  name: string;
  bio: string;
  profileImage: string;
}

export interface UserProfile {
  address: string;
  name: string;
  bio: string;
  profileImage: string;
  positions: number;
  pnl: number;
}

export interface CopyStrategyConfig {
  strategy: 'PERCENTAGE' | 'FIXED' | 'ADAPTIVE';
  copySize: number;
  maxOrderSizeUsd: number;
  minOrderSizeUsd: number;
  tradeMultiplier: number;
  tieredMultipliers: TieredMultiplier[];
}

export interface TieredMultiplier {
  maxSize: number | null;
  multiplier: number;
}

export interface OrderRequest {
  type: 'BUY' | 'SELL' | 'MERGE';
  conditionId: string;
  asset: string;
  side: 'BUY' | 'SELL';
  size: number;
  price: number;
  title: string;
  outcome: string;
  traderAddress: string;
}

export interface AggregatedTrade {
  key: string;
  userAddress: string;
  conditionId: string;
  asset: string;
  side: 'BUY' | 'SELL';
  type: 'BUY' | 'SELL';
  totalUsdcSize: number;
  totalSize: number;
  trades: TradeActivity[];
  firstTimestamp: Date;
  title: string;
  outcome: string;
}

export interface PositionInfo {
  conditionId: string;
  asset: string;
  size: number;
  avgPrice: number;
  currentValue: number;
}

export interface MarketInfo {
  conditionId: string;
  title: string;
  outcomes: string[];
  active: boolean;
}
