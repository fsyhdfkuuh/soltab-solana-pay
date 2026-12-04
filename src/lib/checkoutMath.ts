import type {
  CheckoutQuote,
  FiatCode,
  FiatCurrency,
  LiquidityVerdictLevel,
  MerchantInvoice,
  PayTokenOption,
} from '../types';

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export const FIAT_CURRENCIES: FiatCurrency[] = [
  { code: 'eur', symbol: '€', name: 'Euro', country: 'EU', decimals: 2, sampleAmount: 18.5, sampleMerchant: 'Café Lumière Paris', sampleItem: '2× Espresso & Almond Croissant' },
  { code: 'gbp', symbol: '£', name: 'British Pound', country: 'UK', decimals: 2, sampleAmount: 24.0, sampleMerchant: 'Shoreditch Vinyl Co.', sampleItem: 'Limited Press LP Record' },
  { code: 'jpy', symbol: '¥', name: 'Japanese Yen', country: 'JP', decimals: 0, sampleAmount: 1500, sampleMerchant: 'Koto Matcha Tokyo', sampleItem: 'Ceremonial Matcha Latte & Mochi' },
  { code: 'usd', symbol: '$', name: 'US Dollar', country: 'US', decimals: 2, sampleAmount: 35.0, sampleMerchant: 'Pixel Studio NYC', sampleItem: 'Icon Pack Commercial License' },
  { code: 'cad', symbol: 'C$', name: 'Canadian Dollar', country: 'CA', decimals: 2, sampleAmount: 42.0, sampleMerchant: 'North Roast Coffee', sampleItem: '2× Single-Origin Whole Beans' },
  { code: 'aud', symbol: 'A$', name: 'Australian Dollar', country: 'AU', decimals: 2, sampleAmount: 28.0, sampleMerchant: 'Bondi Surf Shack', sampleItem: 'Board Wax & Rashguard Rental' },
  { code: 'myr', symbol: 'RM', name: 'Malaysian Ringgit', country: 'MY', decimals: 2, sampleAmount: 65.0, sampleMerchant: 'Kopi Kita KL', sampleItem: 'Team Lunch & Teh Tarik' },
  { code: 'ngn', symbol: '₦', name: 'Nigerian Naira', country: 'NG', decimals: 0, sampleAmount: 25000, sampleMerchant: 'Lagos Craft Studio', sampleItem: 'UI Design Sprint Deposit' },
  { code: 'php', symbol: '₱', name: 'Philippine Peso', country: 'PH', decimals: 0, sampleAmount: 1250, sampleMerchant: 'Manila CoWork Hub', sampleItem: 'Weekly Hot Desk Pass' },
  { code: 'sgd', symbol: 'S$', name: 'Singapore Dollar', country: 'SG', decimals: 2, sampleAmount: 19.8, sampleMerchant: 'Tiong Bahru Bakery', sampleItem: 'Kouign-Amann Box of 4' },
  { code: 'brl', symbol: 'R$', name: 'Brazilian Real', country: 'BR', decimals: 2, sampleAmount: 89.0, sampleMerchant: 'São Paulo Indie Press', sampleItem: 'Annual Digital Subscription' },
];

export function getFiatMeta(code: FiatCode): FiatCurrency {
  return FIAT_CURRENCIES.find((c) => c.code === code) ?? FIAT_CURRENCIES[0];
}

export function formatFiat(amount: number, code: FiatCode): string {
  const meta = getFiatMeta(code);
  if (!Number.isFinite(amount)) return `${meta.symbol}0`;
  return `${meta.symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  })}`;
}

export function formatTokenQty(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  if (amount >= 10_000) return amount.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (amount >= 100) return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (amount >= 1) return amount.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return amount.toFixed(6);
}

/**
 * Builds an RFC-compliant Solana Pay transfer request URI (`solana:<recipient>?...`).
 * Scannable directly by Phantom, Solflare, and Solana Pay compatible mobile wallets.
 */
export function buildSolanaPayUri(params: {
  recipient: string;
  amount: number;
  splTokenMint?: string;
  label: string;
  message: string;
  memo: string;
}): string {
  const query = new URLSearchParams();
  // Format amount cleanly without scientific notation
  const rounded = params.amount >= 1 ? params.amount.toFixed(6) : params.amount.toFixed(8);
  query.set('amount', Number(rounded).toString());
  if (params.splTokenMint) {
    query.set('spl-token', params.splTokenMint);
  }
  if (params.label) query.set('label', params.label);
  if (params.message) query.set('message', params.message);
  if (params.memo) query.set('memo', params.memo);
  return `solana:${params.recipient.trim()}?${query.toString()}`;
}

export function buildJupiterSwapUrl(inputMint: string): string {
  if (inputMint === USDC_MINT) {
    return `https://jup.ag/swap/SOL-${USDC_MINT}`;
  }
  return `https://jup.ag/swap/${inputMint}-${USDC_MINT}`;
}

/**
 * Computes live multi-fiat checkout quote, DEX liquidity price-impact check,
 * merchant USDC settlement protection buffer, and credit-card fee savings.
 */
export function computeCheckoutQuote(
  invoice: MerchantInvoice,
  token: PayTokenOption,
  fxRatePerUsdc: number,
  usdcUsdPrice = 1,
): CheckoutQuote {
  const safeFx = fxRatePerUsdc > 0 ? fxRatePerUsdc : 1;
  const safeFiat = Math.max(0, invoice.fiatAmount);
  const usdcSettlementAmount = safeFiat / safeFx;
  const settlementUsdValue = usdcSettlementAmount * (usdcUsdPrice > 0 ? usdcUsdPrice : 1);

  const safeTokenPrice = token.priceUsd > 0 ? token.priceUsd : 1;
  const rawTokenAmount = settlementUsdValue / safeTokenPrice;

  // Direct USDC settlement needs zero DEX swap
  const isDirectUsdc = Boolean(token.isUsdc || token.mint === USDC_MINT);
  const poolTvl = Math.max(0, token.topPoolTvlUsd);

  let estimatedPriceImpactPct = 0;
  let swapFeePct = 0;

  if (!isDirectUsdc) {
    swapFeePct = token.isNativeSol ? 0.05 : 0.25;
    // Constant-product impact approximation against one side (~50% of pool TVL)
    const halfReserve = Math.max(1, poolTvl * 0.5);
    estimatedPriceImpactPct = poolTvl > 0 ? (settlementUsdValue / (halfReserve + settlementUsdValue)) * 100 : 99;
  }

  const swapFeeAndImpactPct = isDirectUsdc ? 0 : swapFeePct + estimatedPriceImpactPct;
  const bufferMultiplier = 1 + swapFeeAndImpactPct / 100;
  const totalTokenAmountToPay = rawTokenAmount * bufferMultiplier;
  const totalUsdPaidByCustomer = totalTokenAmountToPay * safeTokenPrice;

  // Typical Solana transfer + swap network cost
  const solanaNetworkFeeUsd = isDirectUsdc ? 0.0005 : 0.002;

  // Traditional merchant card processing: 2.9% + $0.30 (+ 1.5% cross-border FX for non-USD)
  const cardPct = invoice.fiatCode === 'usd' ? 0.029 : 0.044;
  const creditCardFeeUsd = settlementUsdValue > 0 ? settlementUsdValue * cardPct + 0.3 : 0;
  const ourTotalOverheadUsd = (totalUsdPaidByCustomer - settlementUsdValue) + solanaNetworkFeeUsd;
  const merchantSavingsUsd = Math.max(0, creditCardFeeUsd - ourTotalOverheadUsd);

  // Plain-English Consumer Liquidity Safety Verdict
  let verdict: LiquidityVerdictLevel = 'safe';
  let verdictHeadline = 'Ready to Pay — Instant Settlement';
  let verdictExplanation = `Direct USDC payment on Solana. The merchant receives the full ${usdcSettlementAmount.toFixed(2)} USDC with zero swap slippage.`;

  if (!isDirectUsdc) {
    if (poolTvl < 30_000 || estimatedPriceImpactPct >= 2.5) {
      verdict = 'blocked';
      verdictHeadline = 'Low Liquidity — Pick Another Token';
      verdictExplanation =
        poolTvl < 30_000
          ? `This token's top Solana pool only has $${Math.round(poolTvl).toLocaleString()} in liquidity. Swapping it into USDC may fail or lose significant value.`
          : `Paying $${settlementUsdValue.toFixed(2)} in ${token.symbol} would cause ~${estimatedPriceImpactPct.toFixed(2)}% price impact on ${token.topPoolDex}. Try SOL, USDC, or JUP instead.`;
    } else if (poolTvl < 250_000 || estimatedPriceImpactPct >= 0.5) {
      verdict = 'caution';
      verdictHeadline = 'Moderate Liquidity — Small Slippage Added';
      verdictExplanation = `Top pool on ${token.topPoolDex} holds $${Math.round(poolTvl).toLocaleString()}. We added a transparent ${swapFeeAndImpactPct.toFixed(2)}% buffer so the merchant still receives the full ${usdcSettlementAmount.toFixed(2)} USDC.`;
    } else {
      verdict = 'safe';
      verdictHeadline = 'Safe to Pay — Deep Solana Liquidity';
      const tvlLabel =
        poolTvl >= 1e9
          ? `$${(poolTvl / 1e9).toFixed(2)}B`
          : `$${(poolTvl / 1e6).toFixed(2)}M`;
      verdictExplanation = `Verified ${tvlLabel} liquidity pool on ${token.topPoolDex}. Estimated swap impact is only ${estimatedPriceImpactPct.toFixed(3)}%, settling ${usdcSettlementAmount.toFixed(2)} USDC cleanly.`;
    }
  }

  const solanaPayUri = buildSolanaPayUri({
    recipient: invoice.recipientAddress,
    amount: totalTokenAmountToPay,
    splTokenMint: token.isNativeSol ? undefined : token.mint,
    label: invoice.merchantName,
    message: `${invoice.itemDescription} (${formatFiat(invoice.fiatAmount, invoice.fiatCode)})`,
    memo: `SolTab:${invoice.invoiceId}`,
  });

  return {
    fiatAmount: safeFiat,
    fiatCode: invoice.fiatCode,
    fxRatePerUsdc: safeFx,
    usdcSettlementAmount,
    tokenPriceUsd: safeTokenPrice,
    rawTokenAmount,
    swapFeeAndImpactPct,
    estimatedPriceImpactPct,
    totalTokenAmountToPay,
    totalUsdPaidByCustomer,
    solanaNetworkFeeUsd,
    creditCardFeeUsd,
    merchantSavingsUsd,
    verdict,
    verdictHeadline,
    verdictExplanation,
    solanaPayUri,
    jupiterSwapUrl: buildJupiterSwapUrl(token.mint),
  };
}

export function encodeInvoiceToUrl(invoice: MerchantInvoice): string {
  const url = new URL(window.location.href.split('?')[0]);
  url.searchParams.set('m', invoice.merchantName);
  url.searchParams.set('to', invoice.recipientAddress);
  url.searchParams.set('cur', invoice.fiatCode);
  url.searchParams.set('amt', String(invoice.fiatAmount));
  url.searchParams.set('item', invoice.itemDescription);
  url.searchParams.set('id', invoice.invoiceId);
  return url.toString();
}

export function decodeInvoiceFromSearch(search: string): Partial<MerchantInvoice> | null {
  const params = new URLSearchParams(search);
  const amt = Number.parseFloat(params.get('amt') ?? '');
  const cur = params.get('cur')?.toLowerCase() as FiatCode | undefined;
  const to = params.get('to') ?? '';
  if (!Number.isFinite(amt) || amt <= 0 || !cur || !FIAT_CURRENCIES.some((c) => c.code === cur)) {
    return null;
  }
  return {
    merchantName: params.get('m') || 'SolTab Merchant',
    recipientAddress: to || undefined,
    fiatCode: cur,
    fiatAmount: amt,
    itemDescription: params.get('item') || 'Checkout Payment',
    invoiceId: params.get('id') || `INV-${Date.now().toString(36).toUpperCase().slice(-5)}`,
  };
}
