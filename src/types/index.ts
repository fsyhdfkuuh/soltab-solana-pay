export type ApiTier = 'public' | 'demo' | 'pro';

export interface CoinGeckoConfig {
  apiKey: string;
  tier: ApiTier;
}

export type FiatCode =
  | 'usd'
  | 'eur'
  | 'gbp'
  | 'jpy'
  | 'cad'
  | 'aud'
  | 'myr'
  | 'ngn'
  | 'php'
  | 'sgd'
  | 'brl';

export interface FiatCurrency {
  code: FiatCode;
  symbol: string;
  name: string;
  country: string;
  decimals: number;
  sampleAmount: number;
  sampleMerchant: string;
  sampleItem: string;
}

export interface MerchantInvoice {
  merchantName: string;
  recipientAddress: string;
  fiatCode: FiatCode;
  fiatAmount: number;
  itemDescription: string;
  invoiceId: string;
}

export interface PayTokenOption {
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  isNativeSol?: boolean;
  isUsdc?: boolean;
  badge: string;
  priceUsd: number;
  priceChange24hPct: number;
  topPoolTvlUsd: number;
  topPoolVolume24hUsd: number;
  topPoolDex: string;
  topPoolAddress: string | null;
}

export type LiquidityVerdictLevel = 'safe' | 'caution' | 'blocked';

export interface CheckoutQuote {
  fiatAmount: number;
  fiatCode: FiatCode;
  fxRatePerUsdc: number; // how much fiat = 1 USDC (e.g. 160.47 JPY)
  usdcSettlementAmount: number;
  tokenPriceUsd: number;
  rawTokenAmount: number;
  swapFeeAndImpactPct: number;
  estimatedPriceImpactPct: number;
  totalTokenAmountToPay: number;
  totalUsdPaidByCustomer: number;
  solanaNetworkFeeUsd: number;
  creditCardFeeUsd: number;
  merchantSavingsUsd: number;
  verdict: LiquidityVerdictLevel;
  verdictHeadline: string;
  verdictExplanation: string;
  solanaPayUri: string;
  jupiterSwapUrl: string;
}

export interface TokenChainSafety {
  mintAddress: string;
  symbol: string;
  verifiedOnSolana: boolean;
  mintAuthorityRevoked: boolean;
  freezeAuthorityRevoked: boolean;
  isToken2022: boolean;
  decimals: number | null;
  slot: number | null;
  plainSummary: string;
}

export interface ReceiptRecord {
  id: string;
  paidAt: string;
  merchantName: string;
  itemDescription: string;
  recipientAddress: string;
  fiatCode: FiatCode;
  fiatAmount: number;
  usdcSettled: number;
  paidTokenSymbol: string;
  paidTokenAmount: number;
  priceImpactPct: number;
  savingsVsCardUsd: number;
  mode: 'wallet' | 'simulated' | 'qr';
  solanaPayUri: string;
}
