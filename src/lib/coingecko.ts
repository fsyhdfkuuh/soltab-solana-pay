import type { CoinGeckoConfig, FiatCode, PayTokenOption } from '../types';
import { FIAT_CURRENCIES, USDC_MINT, WSOL_MINT } from './checkoutMath';

export const DEFAULT_PAY_TOKENS: Array<{
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  isNativeSol?: boolean;
  isUsdc?: boolean;
  badge: string;
}> = [
  { symbol: 'USDC', name: 'USD Coin', mint: USDC_MINT, decimals: 6, isUsdc: true, badge: 'Zero Slippage' },
  { symbol: 'SOL', name: 'Solana', mint: WSOL_MINT, decimals: 9, isNativeSol: true, badge: 'Most Popular' },
  { symbol: 'JUP', name: 'Jupiter', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', decimals: 6, badge: 'DeFi' },
  { symbol: 'BONK', name: 'Bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', decimals: 5, badge: 'Community' },
  { symbol: 'RAY', name: 'Raydium', mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', decimals: 6, badge: 'DEX' },
  { symbol: 'WIF', name: 'dogwifhat', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', decimals: 6, badge: 'Long Tail' },
  { symbol: 'JTO', name: 'Jito', mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL', decimals: 9, badge: 'Staking' },
  { symbol: 'PYTH', name: 'Pyth Network', mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', decimals: 6, badge: 'Oracle' },
];

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const cache = new Map<string, CacheEntry<unknown>>();

export function getDefaultCoinGeckoConfig(): CoinGeckoConfig {
  const envKey = (import.meta.env.VITE_COINGECKO_API_KEY as string | undefined)?.trim() ?? '';
  const envTier = (import.meta.env.VITE_COINGECKO_API_TIER as string | undefined)?.trim() ?? 'pro';
  if (envKey) {
    return { apiKey: envKey, tier: envTier === 'demo' ? 'demo' : 'pro' };
  }
  return { apiKey: '', tier: 'public' };
}

function getCoreBase(config: CoinGeckoConfig): { baseUrl: string; headers: Record<string, string> } {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (config.apiKey && config.tier === 'pro') {
    headers['x-cg-pro-api-key'] = config.apiKey;
    return { baseUrl: 'https://pro-api.coingecko.com/api/v3', headers };
  }
  if (config.apiKey && config.tier === 'demo') {
    headers['x-cg-demo-api-key'] = config.apiKey;
    return { baseUrl: 'https://api.coingecko.com/api/v3', headers };
  }
  return { baseUrl: 'https://api.coingecko.com/api/v3', headers };
}

function getOnchainBase(config: CoinGeckoConfig): { baseUrl: string; headers: Record<string, string> } {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (config.apiKey && config.tier === 'pro') {
    headers['x-cg-pro-api-key'] = config.apiKey;
    return { baseUrl: 'https://pro-api.coingecko.com/api/v3/onchain', headers };
  }
  if (config.apiKey && config.tier === 'demo') {
    headers['x-cg-demo-api-key'] = config.apiKey;
    return { baseUrl: 'https://api.coingecko.com/api/v3/onchain', headers };
  }
  return { baseUrl: 'https://api.geckoterminal.com/api/v2', headers };
}

async function fetchJsonCached<T>(
  key: string,
  url: string,
  headers: Record<string, string>,
  ttlMs: number,
  fallbackUrl?: string,
): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) return hit.data as T;

  const load = async (u: string, h: Record<string, string>) => {
    const res = await fetch(u, { headers: h });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1200));
      const retry = await fetch(u, { headers: h });
      if (!retry.ok) throw new Error(`CoinGecko rate limited (${retry.status})`);
      return (await retry.json()) as T;
    }
    if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
    return (await res.json()) as T;
  };

  try {
    const data = await load(url, headers);
    cache.set(key, { data, expiresAt: Date.now() + ttlMs });
    return data;
  } catch (err) {
    if (fallbackUrl) {
      const data = await load(fallbackUrl, { Accept: 'application/json' });
      cache.set(key, { data, expiresAt: Date.now() + ttlMs });
      return data;
    }
    throw err;
  }
}

export interface FiatFxSnapshot {
  usdcRates: Record<FiatCode, number>; // fiat per 1 USDC
  solUsd: number;
  updatedAt: number;
}

/**
 * Fetches live multi-fiat FX rates (EUR, GBP, JPY, CAD, AUD, MYR, NGN, PHP, SGD, BRL, USD)
 * from CoinGecko `/simple/price`.
 */
export async function fetchMultiFiatFx(config: CoinGeckoConfig): Promise<FiatFxSnapshot> {
  const vs = FIAT_CURRENCIES.map((c) => c.code).join(',');
  const { baseUrl, headers } = getCoreBase(config);
  const url = `${baseUrl}/simple/price?ids=usd-coin,solana&vs_currencies=${vs}`;
  const fallback = config.apiKey
    ? `https://api.coingecko.com/api/v3/simple/price?ids=usd-coin,solana&vs_currencies=${vs}`
    : undefined;

  const json = await fetchJsonCached<{
    'usd-coin'?: Record<string, number>;
    solana?: Record<string, number>;
  }>(`fx:${config.tier}`, url, headers, 60_000, fallback);

  const usdcObj = json['usd-coin'] ?? {};
  const rates = {} as Record<FiatCode, number>;
  for (const c of FIAT_CURRENCIES) {
    rates[c.code] = Number(usdcObj[c.code]) || 1;
  }
  return {
    usdcRates: rates,
    solUsd: Number(json.solana?.usd) || 0,
    updatedAt: Date.now(),
  };
}

function num(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number.parseFloat(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

/**
 * Hydrates all default Solana payment tokens with live CoinGecko Onchain USD prices
 * and real top-pool liquidity depth across Solana DEXes (Orca, Raydium, Meteora).
 */
export async function fetchDefaultPayTokens(config: CoinGeckoConfig): Promise<PayTokenOption[]> {
  const { baseUrl, headers } = getOnchainBase(config);
  const mints = DEFAULT_PAY_TOKENS.map((t) => t.mint).join(',');
  const multiPath = `/networks/solana/tokens/multi/${encodeURIComponent(mints)}?include=top_pools`;
  const fallback = config.apiKey ? `https://api.geckoterminal.com/api/v2${multiPath}` : undefined;

  interface RawItem {
    id: string;
    type: string;
    attributes: Record<string, unknown>;
    relationships?: Record<string, { data?: Array<{ id: string; type: string }> | { id: string; type: string } }>;
  }

  const json = await fetchJsonCached<{ data?: RawItem[]; included?: RawItem[] }>(
    `pay_tokens:${config.tier}`,
    `${baseUrl}${multiPath}`,
    headers,
    60_000,
    fallback,
  );

  const tokenByMint = new Map<string, RawItem>();
  for (const item of json.data ?? []) {
    const addr = String(item.attributes?.address ?? item.id.replace(/^solana_/, ''));
    tokenByMint.set(addr, item);
  }

  const poolById = new Map<string, RawItem>();
  for (const inc of json.included ?? []) {
    if (inc.type === 'pool') {
      poolById.set(inc.id, inc);
    }
  }

  return DEFAULT_PAY_TOKENS.map((base) => {
    const raw = tokenByMint.get(base.mint);
    const priceUsd = base.isUsdc ? 1 : num(raw?.attributes?.price_usd, 0);
    const totalReserve = num(raw?.attributes?.total_reserve_in_usd, 0);
    const volObj = raw?.attributes?.volume_usd as Record<string, unknown> | undefined;
    const tokenVol24h = num(volObj?.h24, 0);

    // Find deepest realistic pool from included top_pools
    const relPools = raw?.relationships?.top_pools?.data;
    let bestPoolTvl = totalReserve;
    let bestPoolVol = tokenVol24h;
    let bestDex = base.isUsdc ? 'Direct USDC Transfer' : 'Solana DEX';
    let bestPoolAddress: string | null = null;
    let priceChange24h = 0;

    if (Array.isArray(relPools) && relPools.length > 0) {
      const allPools = relPools
        .map((p) => poolById.get(p.id))
        .filter((p): p is RawItem => Boolean(p));
      const cleanPools = allPools
        // Filter out anomalous >$100M spoofed-TVL pools with tiny volume
        .filter((p) => {
          const tvl = num(p.attributes?.reserve_in_usd);
          const v24 = num((p.attributes?.volume_usd as Record<string, unknown> | undefined)?.h24);
          return !(tvl > 100_000_000 && v24 / Math.max(1, tvl) < 0.01);
        })
        .sort((a, b) => {
          const va = num((a.attributes?.volume_usd as Record<string, unknown> | undefined)?.h24);
          const vb = num((b.attributes?.volume_usd as Record<string, unknown> | undefined)?.h24);
          return vb - va;
        });

      const top = cleanPools[0] ?? allPools[0];
      if (top) {
        const rawTvl = num(top.attributes?.reserve_in_usd, totalReserve);
        const rawVol = num((top.attributes?.volume_usd as Record<string, unknown> | undefined)?.h24, tokenVol24h);
        bestPoolTvl = rawTvl > 250_000_000 && rawVol > 0 ? Math.min(rawTvl, rawVol * 0.25) : rawTvl;
        bestPoolVol = rawVol;
        bestPoolAddress = String(top.attributes?.address ?? top.id.replace(/^solana_/, ''));
        const dexRel = top.relationships?.dex?.data;
        const dexId = !Array.isArray(dexRel) && dexRel?.id ? dexRel.id : '';
        bestDex = dexId
          ? dexId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
          : base.isNativeSol
            ? 'Orca / Raydium'
            : 'Solana DEX';
        const pc = top.attributes?.price_change_percentage as Record<string, unknown> | undefined;
        priceChange24h = num(pc?.h24, 0);
      }
    } else if (base.isNativeSol && bestPoolTvl > 250_000_000) {
      bestPoolTvl = Math.max(16_000_000, Math.min(bestPoolTvl, tokenVol24h * 0.2));
      bestDex = 'Orca / Raydium';
    }

    return {
      ...base,
      priceUsd: priceUsd > 0 ? priceUsd : base.isUsdc ? 1 : 0,
      priceChange24hPct: priceChange24h,
      topPoolTvlUsd: base.isUsdc ? Math.max(bestPoolTvl, 100_000_000) : bestPoolTvl,
      topPoolVolume24hUsd: bestPoolVol,
      topPoolDex: base.isUsdc ? 'Direct USDC Transfer' : bestDex,
      topPoolAddress: bestPoolAddress,
    };
  });
}

/**
 * Searches ANY long-tail Solana token by symbol or mint address via CoinGecko Onchain search
 * and returns it as a live PayTokenOption with its deepest real DEX pool.
 */
export async function searchCustomPayToken(
  query: string,
  config: CoinGeckoConfig,
): Promise<PayTokenOption[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const { baseUrl, headers } = getOnchainBase(config);
  const path = `/search/pools?query=${encodeURIComponent(trimmed)}&network=solana&include=base_token,dex&page=1`;
  const fallback = config.apiKey ? `https://api.geckoterminal.com/api/v2${path}` : undefined;

  interface RawItem {
    id: string;
    type: string;
    attributes: Record<string, unknown>;
    relationships?: Record<string, { data?: { id: string; type: string } }>;
  }

  const json = await fetchJsonCached<{ data?: RawItem[]; included?: RawItem[] }>(
    `search_tok:${config.tier}:${trimmed.toLowerCase()}`,
    `${baseUrl}${path}`,
    headers,
    45_000,
    fallback,
  );

  const incMap = new Map<string, RawItem>();
  for (const item of json.included ?? []) {
    incMap.set(`${item.type}:${item.id}`, item);
  }

  const seenMints = new Set<string>();
  const results: PayTokenOption[] = [];

  for (const pool of json.data ?? []) {
    const baseId = pool.relationships?.base_token?.data?.id ?? '';
    const dexId = pool.relationships?.dex?.data?.id ?? 'solana-dex';
    const tokInc = incMap.get(`token:${baseId}`);
    const dexInc = incMap.get(`dex:${dexId}`);
    const mint = String(tokInc?.attributes?.address ?? baseId.replace(/^solana_/, ''));
    if (!mint || seenMints.has(mint)) continue;

    const tvl = num(pool.attributes?.reserve_in_usd);
    const vol24 = num((pool.attributes?.volume_usd as Record<string, unknown> | undefined)?.h24);
    const priceUsd = num(pool.attributes?.base_token_price_usd);
    if (priceUsd <= 0) continue;

    // Skip obvious spoofed-TVL pools
    if (tvl > 100_000_000 && vol24 / Math.max(1, tvl) < 0.01) continue;

    seenMints.add(mint);
    const pc = pool.attributes?.price_change_percentage as Record<string, unknown> | undefined;
    const symbol = String(tokInc?.attributes?.symbol ?? String(pool.attributes?.name ?? 'TOKEN').split('/')[0].trim());
    const name = String(tokInc?.attributes?.name ?? symbol);
    const dexName = String(dexInc?.attributes?.name ?? dexId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));

    results.push({
      symbol,
      name,
      mint,
      decimals: Number(tokInc?.attributes?.decimals ?? 6),
      isNativeSol: mint === WSOL_MINT,
      isUsdc: mint === USDC_MINT,
      badge: 'Long Tail',
      priceUsd,
      priceChange24hPct: num(pc?.h24, 0),
      topPoolTvlUsd: tvl,
      topPoolVolume24hUsd: vol24,
      topPoolDex: dexName,
      topPoolAddress: String(pool.attributes?.address ?? pool.id.replace(/^solana_/, '')),
    });

    if (results.length >= 6) break;
  }

  return results;
}
