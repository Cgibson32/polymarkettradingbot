import dotenv from 'dotenv';
dotenv.config();

import { ethers } from 'ethers';
import { PRIVATE_KEY, RPC_URL, PROXY_WALLET } from '../config/env';
import { logger } from '../utils/logger';
import { startSpinner, succeedSpinner, failSpinner } from '../utils/spinner';

const CTF_EXCHANGE = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';
const NEG_RISK_CTF_EXCHANGE = '0xC5d563A36AE78145C45a50134d48A1215220f80a';
const USDC_ADDRESS = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
];

async function setTokenAllowance(): Promise<void> {
  const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
  const usdc = new ethers.Contract(USDC_ADDRESS, ERC20_ABI, wallet);

  // Max uint256 approval
  const maxApproval = ethers.constants.MaxUint256;

  logger.info(`Setting USDC allowances for wallet: ${logger.maskAddress(PROXY_WALLET)}\n`);

  // Approve CTF Exchange
  startSpinner('Approving CTF Exchange...');
  try {
    const tx1 = await usdc.approve(CTF_EXCHANGE, maxApproval);
    await tx1.wait();
    succeedSpinner(`CTF Exchange approved. TX: ${tx1.hash}`);
  } catch (error) {
    const err = error as Error;
    failSpinner(`CTF Exchange approval failed: ${err.message}`);
  }

  // Approve Neg Risk CTF Exchange
  startSpinner('Approving Neg Risk CTF Exchange...');
  try {
    const tx2 = await usdc.approve(NEG_RISK_CTF_EXCHANGE, maxApproval);
    await tx2.wait();
    succeedSpinner(`Neg Risk CTF Exchange approved. TX: ${tx2.hash}`);
  } catch (error) {
    const err = error as Error;
    failSpinner(`Neg Risk CTF Exchange approval failed: ${err.message}`);
  }

  logger.success('\nToken allowances set successfully!');
  logger.info('Run `npm run check-allowance` to verify.');
}

setTokenAllowance().catch((error) => {
  logger.error(`Set allowance failed: ${error.message}`);
  process.exit(1);
});
