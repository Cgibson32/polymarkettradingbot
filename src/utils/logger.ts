import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import moment from 'moment';

const LOG_DIR = path.join(process.cwd(), 'logs');

function ensureLogDir(): void {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function getLogFileName(): string {
  return `bot-${moment().format('YYYY-MM-DD')}.log`;
}

function writeToFile(level: string, message: string): void {
  ensureLogDir();
  const filePath = path.join(LOG_DIR, getLogFileName());
  const timestamp = moment().format('YYYY-MM-DD HH:mm:ss');
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}\n`;
  fs.appendFileSync(filePath, line);
}

function maskAddress(address: string): string {
  if (address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export const logger = {
  info(message: string): void {
    console.log(chalk.blue(`[INFO] ${message}`));
    writeToFile('INFO', message);
  },

  success(message: string): void {
    console.log(chalk.green(`[SUCCESS] ${message}`));
    writeToFile('SUCCESS', message);
  },

  warn(message: string): void {
    console.log(chalk.yellow(`[WARN] ${message}`));
    writeToFile('WARN', message);
  },

  error(message: string): void {
    console.error(chalk.red(`[ERROR] ${message}`));
    writeToFile('ERROR', message);
  },

  trade(message: string): void {
    console.log(chalk.cyan(`[TRADE] ${message}`));
    writeToFile('TRADE', message);
  },

  monitor(message: string): void {
    console.log(chalk.magenta(`[MONITOR] ${message}`));
    writeToFile('MONITOR', message);
  },

  logTradeExecution(params: {
    type: string;
    side: string;
    title: string;
    size: number;
    price: number;
    usdcSize: number;
    traderAddress: string;
    txHash?: string;
  }): void {
    const { type, side, title, size, price, usdcSize, traderAddress, txHash } = params;
    const maskedAddr = maskAddress(traderAddress);
    const msg = [
      `${type} ${side} | ${title}`,
      `Size: ${size.toFixed(4)} tokens @ $${price.toFixed(4)}`,
      `Value: $${usdcSize.toFixed(2)} | Trader: ${maskedAddr}`,
      txHash ? `TX: https://polygonscan.com/tx/${txHash}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    logger.trade(msg);
  },

  logPortfolio(params: {
    balance: number;
    positions: number;
    unrealizedPnl: number;
    realizedPnl: number;
  }): void {
    const { balance, positions, unrealizedPnl, realizedPnl } = params;
    const msg = [
      `Balance: $${balance.toFixed(2)}`,
      `Positions: ${positions}`,
      `Unrealized P&L: $${unrealizedPnl.toFixed(2)}`,
      `Realized P&L: $${realizedPnl.toFixed(2)}`,
    ].join(' | ');

    logger.info(msg);
  },

  startupBanner(params: { walletAddress: string; trackedTraders: string[] }): void {
    const { walletAddress, trackedTraders } = params;
    console.log(chalk.bold('\n=== Polymarket Copy Trading Bot ===\n'));
    console.log(chalk.white(`Wallet: ${maskAddress(walletAddress)}`));
    console.log(chalk.white(`Tracking ${trackedTraders.length} trader(s):`));
    trackedTraders.forEach((addr) => {
      console.log(chalk.gray(`  - ${maskAddress(addr)}`));
    });
    console.log('');
    writeToFile('INFO', `Bot started. Wallet: ${maskAddress(walletAddress)}, Tracking: ${trackedTraders.length} traders`);
  },

  maskAddress,
};
