import { describe, expect, it } from 'vitest';
import {
  buildSolanaPayUri,
  computeCheckoutQuote,
  decodeInvoiceFromSearch,
  USDC_MINT,
  WSOL_MINT,
} from './checkoutMath';
import type { MerchantInvoice, PayTokenOption } from '../types';

const baseInvoice: MerchantInvoice = {
  merchantName: 'Koto Matcha Tokyo',
  recipientAddress: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  fiatCode: 'jpy',
  fiatAmount: 1600,
  itemDescription: 'Matcha Latte',
  invoiceId: 'INV-101',
};

describe('SolTab Multi-Currency Checkout & Solana Pay Engine', () => {
  it('converts local fiat to exact USDC settlement with zero swap fee for direct USDC', () => {
    const usdcToken: PayTokenOption = {
      symbol: 'USDC',
      name: 'USD Coin',
      mint: USDC_MINT,
      decimals: 6,
      isUsdc: true,
      badge: 'Stablecoin',
      priceUsd: 1,
      priceChange24hPct: 0,
      topPoolTvlUsd: 50_000_000,
      topPoolVolume24hUsd: 100_000_000,
      topPoolDex: 'Direct Transfer',
      topPoolAddress: null,
    };

    const quote = computeCheckoutQuote(baseInvoice, usdcToken, 160, 1);
    expect(quote.usdcSettlementAmount).toBeCloseTo(10, 6);
    expect(quote.totalTokenAmountToPay).toBeCloseTo(10, 6);
    expect(quote.swapFeeAndImpactPct).toBe(0);
    expect(quote.verdict).toBe('safe');
    expect(quote.merchantSavingsUsd).toBeGreaterThan(0.5);
  });

  it('quotes deep-liquidity SOL payment as safe and adds transparent tiny swap buffer', () => {
    const solToken: PayTokenOption = {
      symbol: 'SOL',
      name: 'Solana',
      mint: WSOL_MINT,
      decimals: 9,
      isNativeSol: true,
      badge: 'Native',
      priceUsd: 64,
      priceChange24hPct: -2.1,
      topPoolTvlUsd: 16_000_000,
      topPoolVolume24hUsd: 130_000_000,
      topPoolDex: 'Orca',
      topPoolAddress: 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE',
    };

    const quote = computeCheckoutQuote(baseInvoice, solToken, 160, 1);
    expect(quote.verdict).toBe('safe');
    expect(quote.rawTokenAmount).toBeCloseTo(10 / 64, 6);
    expect(quote.totalTokenAmountToPay).toBeGreaterThan(quote.rawTokenAmount);
    expect(quote.estimatedPriceImpactPct).toBeLessThan(0.01);
  });

  it('flags thin-liquidity long-tail tokens as blocked so merchants are protected', () => {
    const thinToken: PayTokenOption = {
      symbol: 'THIN',
      name: 'Thin Memecoin',
      mint: '11111111111111111111111111111111',
      decimals: 6,
      badge: 'Long Tail',
      priceUsd: 0.05,
      priceChange24hPct: -18,
      topPoolTvlUsd: 12_000,
      topPoolVolume24hUsd: 2_000,
      topPoolDex: 'Raydium',
      topPoolAddress: 'pool123',
    };

    const quote = computeCheckoutQuote(baseInvoice, thinToken, 160, 1);
    expect(quote.verdict).toBe('blocked');
  });

  it('builds spec-compliant Solana Pay URIs for both native SOL and SPL tokens', () => {
    const solUri = buildSolanaPayUri({
      recipient: baseInvoice.recipientAddress,
      amount: 0.15625,
      label: 'Koto Matcha',
      message: 'Matcha Latte',
      memo: 'SolTab:INV-101',
    });
    expect(solUri.startsWith(`solana:${baseInvoice.recipientAddress}?`)).toBe(true);
    expect(solUri).not.toContain('spl-token=');
    expect(solUri).toContain('amount=0.15625');

    const splUri = buildSolanaPayUri({
      recipient: baseInvoice.recipientAddress,
      amount: 10,
      splTokenMint: USDC_MINT,
      label: 'Koto Matcha',
      message: 'Matcha Latte',
      memo: 'SolTab:INV-101',
    });
    expect(splUri).toContain(`spl-token=${USDC_MINT}`);
  });

  it('decodes shared invoice query strings cleanly', () => {
    const parsed = decodeInvoiceFromSearch(
      '?m=Cafe+Paris&to=JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4&cur=eur&amt=18.5&item=Croissant&id=INV-99',
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.merchantName).toBe('Cafe Paris');
    expect(parsed?.fiatCode).toBe('eur');
    expect(parsed?.fiatAmount).toBe(18.5);
  });
});
