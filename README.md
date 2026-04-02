# Polymarket Copy Trading Bot

Automated copy trading bot for [Polymarket](https://polymarket.com/) prediction markets. Monitor successful traders and automatically replicate their trades proportionally to your capital.

## Features

- **Multi-trader monitoring** - Track multiple traders simultaneously
- **Three copy strategies** - Percentage, Fixed, or Adaptive sizing
- **Trade aggregation** - Buffer small trades to reduce transaction costs
- **Slippage protection** - $0.05 tolerance prevents unfavorable fills
- **Preview mode** - Test trade detection without executing
- **Comprehensive logging** - File + console logging with daily rotation
- **Graceful shutdown** - Clean exit on SIGTERM/SIGINT

## Prerequisites

- Node.js >= 18.0.0
- MongoDB instance
- Polygon wallet with USDC and POL (for gas)
- Polymarket account

## Setup

1. **Clone and install:**
   ```bash
   git clone <repo-url>
   cd polymarket-copy-trading-bot
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

3. **Set token allowances** (first time only):
   ```bash
   npm run set-token-allowance
   ```

4. **Start the bot:**
   ```bash
   # Development (with auto-reload)
   npm run dev

   # Production
   npm run build
   npm start
   ```

## Configuration

### Required Environment Variables

| Variable | Description |
|----------|-------------|
| `USER_ADDRESSES` | Comma-separated trader wallet addresses to copy |
| `PROXY_WALLET` | Your Polygon wallet address |
| `PRIVATE_KEY` | Your wallet's private key (without 0x prefix) |
| `MONGO_URI` | MongoDB connection string |
| `RPC_URL` | Polygon RPC endpoint |

### Copy Strategy

| Variable | Default | Description |
|----------|---------|-------------|
| `COPY_STRATEGY` | `PERCENTAGE` | Strategy type: `PERCENTAGE`, `FIXED`, or `ADAPTIVE` |
| `COPY_SIZE` | `10` | Strategy parameter (% for PERCENTAGE, USD for FIXED) |
| `MAX_ORDER_SIZE_USD` | `1000` | Maximum single order size |
| `MIN_ORDER_SIZE_USD` | `1.0` | Minimum order threshold |

### Operational Settings

| Variable | Default | Description |
|----------|---------|-------------|
| `PREVIEW_MODE` | `true` | Log trades without executing |
| `FETCH_INTERVAL` | `5` | Polling interval in seconds |
| `AGGREGATION_WINDOW_SECONDS` | `30` | Buffer window for small trades |

## Copy Strategies

### Percentage (default)
Copies a fixed percentage of the trader's order size.
```
Your order = Trader's order * (COPY_SIZE / 100)
```

### Fixed
Trades a fixed dollar amount regardless of trader's order size.
```
Your order = COPY_SIZE (in USD)
```

### Adaptive
Dynamically adjusts percentage based on order magnitude. Smaller orders get a higher percentage, larger orders get lower.

## Utility Scripts

| Command | Description |
|---------|-------------|
| `npm run find-traders` | Discover top-performing traders |
| `npm run manual-sell` | Manually close positions |
| `npm run check-allowance` | Check USDC token allowances |
| `npm run set-token-allowance` | Approve USDC spending |
| `npm run check-stats` | View bot performance stats |
| `npm run check-positions` | Detailed position breakdown |

## Architecture

```
src/
├── index.ts              # Entry point & orchestration
├── config/               # Environment, DB, strategy config
├── interfaces/           # TypeScript type definitions
├── models/               # MongoDB schemas
├── services/             # Trade monitor & executor
├── utils/                # Shared utilities
└── scripts/              # CLI utility scripts
```

### How It Works

1. **Trade Monitor** polls Polymarket API for each tracked trader's activity
2. New trades are stored in MongoDB (per-trader collections)
3. **Trade Executor** reads unprocessed trades every 300ms
4. Orders are sized according to your copy strategy
5. Small trades are optionally aggregated before execution
6. Orders are posted to Polymarket CLOB with retry logic

## Safety Features

- Price slippage protection ($0.05 tolerance)
- Minimum/maximum order size enforcement
- Gas token balance validation
- Duplicate trade detection via transaction hash
- Preview mode for testing without real trades

## Disclaimer

This software is for educational purposes only. Trading carries substantial financial risk. The developers disclaim responsibility for any losses users may experience. Use at your own risk.

## License

MIT
