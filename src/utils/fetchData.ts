import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import { logger } from './logger';

interface FetchOptions {
  maxRetries?: number;
  timeout?: number;
  headers?: Record<string, string>;
}

const DEFAULT_TIMEOUT = 10000;
const DEFAULT_MAX_RETRIES = 3;

export async function fetchData<T>(
  url: string,
  options: FetchOptions = {},
): Promise<T> {
  const { maxRetries = DEFAULT_MAX_RETRIES, timeout = DEFAULT_TIMEOUT, headers = {} } = options;

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const config: AxiosRequestConfig = {
        url,
        method: 'GET',
        timeout,
        headers: {
          'User-Agent': 'polymarket-copy-trading-bot/1.0',
          ...headers,
        },
        // Force IPv4
        family: 4,
      };

      const response: AxiosResponse<T> = await axios(config);
      return response.data;
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxRetries) {
        const delay = Math.pow(2, attempt - 1) * 1000; // 1s, 2s, 4s
        logger.warn(
          `Request to ${url} failed (attempt ${attempt}/${maxRetries}). Retrying in ${delay}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error(`Failed to fetch ${url} after ${maxRetries} attempts`);
}

export async function postData<T>(
  url: string,
  data: unknown,
  options: FetchOptions = {},
): Promise<T> {
  const { maxRetries = DEFAULT_MAX_RETRIES, timeout = DEFAULT_TIMEOUT, headers = {} } = options;

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const config: AxiosRequestConfig = {
        url,
        method: 'POST',
        data,
        timeout,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'polymarket-copy-trading-bot/1.0',
          ...headers,
        },
        family: 4,
      };

      const response: AxiosResponse<T> = await axios(config);
      return response.data;
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxRetries) {
        const delay = Math.pow(2, attempt - 1) * 1000;
        logger.warn(
          `POST to ${url} failed (attempt ${attempt}/${maxRetries}). Retrying in ${delay}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error(`Failed to POST ${url} after ${maxRetries} attempts`);
}
