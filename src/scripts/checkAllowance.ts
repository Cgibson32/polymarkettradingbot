import dotenv from 'dotenv';
dotenv.config();

import { ethers } from 'ethers';
import { PROXY_WALLET, RPC_URL } from '../config/env';
import { logger } from '../utils/logger';

// Polymarket CTF Exchange contract on Polygon
const CTF_EXCHANGE = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';
const NEG_RISK_CTF_EXCHANGE = '0xC5d563A36AE78145C45a50134d48A1215220f80a';
const USDC_ADDRESS = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';

const ERC20_ABI = [
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
];

async function checkAllowance(): Promise<void> {
  const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
  const usdc = new ethers.Contract(USDC_ADDRESS, ERC20_ABI, provider);

  logger.info(`Checking USDC allowances for wallet: ${logger.maskAddress(PROXY_WALLET)}\n`);

  const balance = await usdc.balanceOf(PROXY_WALLET);
  const balanceFormatted = ethers.utils.formatUnits(balance, 6);
  console.log(`USDC Balance: $${parseFloat(balanceFormatted).toFixed(2)}\n`);

  // Check CTF Exchange allowance
  const ctfAllowance = await usdc.allowance(PROXY_WALLET, CTF_EXCHANGE);
  const ctfFormatted = ethers.utils.formatUnits(ctfAllowance, 6);
  console.log(`CTF Exchange Allowance: $${parseFloat(ctfFormatted).toFixed(2)}`);
  console.log(`  Contract: ${CTF_EXCHANGE}`);

  // Check Neg Risk CTF Exchange allowance
  const negRiskAllowance = await usdc.allowance(PROXY_WALLET, NEG_RISK_CTF_EXCHANGE);
  const negRiskFormatted = ethers.utils.formatUnits(negRiskAllowance, 6);
  console.log(`\nNeg Risk CTF Exchange Allowance: $${parseFloat(negRiskFormatted).toFixed(2)}`);
  console.log(`  Contract: ${NEG_RISK_CTF_EXCHANGE}`);

  // Recommendations
  const ctfAmount = parseFloat(ctfFormatted);
  const negRiskAmount = parseFloat(negRiskFormatted);

  if (ctfAmount < 1000 || negRiskAmount < 1000) {
    console.log(
      '\nWarning: Allowances may be too low for trading. Run `npm run set-token-allowance` to increase.',
    );
  } else {
    console.log('\nAllowances look good!');
  }
}

checkAllowance().catch((error) => {
  logger.error(`Check allowance failed: ${error.message}`);
  process.exit(1);
});
