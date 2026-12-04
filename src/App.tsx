import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Smartphone,
  Zap,
} from 'lucide-react';
import type {
  CoinGeckoConfig,
  MerchantInvoice,
  PayTokenOption,
  ReceiptRecord,
  TokenChainSafety,
} from './types';
import {
  computeCheckoutQuote,
  decodeInvoiceFromSearch,
} from './lib/checkoutMath';
import {
  DEFAULT_PAY_TOKENS,
  fetchDefaultPayTokens,
  fetchMultiFiatFx,
  getDefaultCoinGeckoConfig,
  type FiatFxSnapshot,
} from './lib/coingecko';
import { checkTokenOnSolana } from './lib/solana';
import { MerchantForm } from './components/MerchantForm';
import { CustomerCheckout } from './components/CustomerCheckout';
import { ReceiptsPanel } from './components/ReceiptsPanel';
import { ApiKeyModal } from './components/ApiKeyModal';

const RECEIPTS_KEY = 'soltab_receipts_v1';
const DEFAULT_MERCHANT_ADDRESS = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';

function loadReceipts(): ReceiptRecord[] {
  try {
    const raw = localStorage.getItem(RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ReceiptRecord[]) : [];
  } catch {
    return [];
  }
}

function buildInitialInvoice(): MerchantInvoice {
  const fromUrl = decodeInvoiceFromSearch(window.location.search);
  return {
    merchantName: fromUrl?.merchantName ?? 'Koto Matcha Tokyo',
    recipientAddress: fromUrl?.recipientAddress ?? DEFAULT_MERCHANT_ADDRESS,
    fiatCode: fromUrl?.fiatCode ?? 'jpy',
    fiatAmount: fromUrl?.fiatAmount ?? 1500,
    itemDescription: fromUrl?.itemDescription ?? 'Ceremonial Matcha Latte & Mochi',
    invoiceId: fromUrl?.invoiceId ?? 'TAB-4821',
  };
}

function buildSkeletonTokens(): PayTokenOption[] {
  return DEFAULT_PAY_TOKENS.map((t) => ({
    ...t,
    priceUsd: t.isUsdc ? 1 : 0,
    priceChange24hPct: 0,
    topPoolTvlUsd: t.isUsdc ? 100_000_000 : 0,
    topPoolVolume24hUsd: 0,
    topPoolDex: t.isUsdc ? 'Direct USDC Transfer' : 'Loading…',
    topPoolAddress: null,
  }));
}

export default function App() {
  const [cgConfig, setCgConfig] = useState<CoinGeckoConfig>(() => getDefaultCoinGeckoConfig());
  const [apiModalOpen, setApiModalOpen] = useState(false);

  const hasSharedUrl = Boolean(decodeInvoiceFromSearch(window.location.search));
  const [activeTab, setActiveTab] = useState<'studio' | 'customer' | 'receipts'>(
    hasSharedUrl ? 'customer' : 'studio',
  );

  const [invoice, setInvoice] = useState<MerchantInvoice>(() => buildInitialInvoice());
  const [fx, setFx] = useState<FiatFxSnapshot | null>(null);
  const [tokens, setTokens] = useState<PayTokenOption[]>(() => buildSkeletonTokens());
  const [selectedToken, setSelectedToken] = useState<PayTokenOption>(() => buildSkeletonTokens()[1]); // Default SOL
  const [loadingRates, setLoadingRates] = useState(true);
  const [ratesError, setRatesError] = useState<string | null>(null);

  const [tokenSafety, setTokenSafety] = useState<TokenChainSafety | null>(null);
  const [loadingSafety, setLoadingSafety] = useState(false);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>(() => loadReceipts());

  const refreshMarketData = useCallback(async () => {
    setLoadingRates(true);
    setRatesError(null);
    try {
      const [fxData, liveTokens] = await Promise.all([
        fetchMultiFiatFx(cgConfig),
        fetchDefaultPayTokens(cgConfig),
      ]);
      setFx(fxData);
      setTokens(liveTokens);
      setSelectedToken((prev) => {
        const match = liveTokens.find((t) => t.mint === prev.mint);
        return match ?? liveTokens[1] ?? liveTokens[0];
      });
    } catch (err) {
      setRatesError(err instanceof Error ? err.message : 'Could not load live CoinGecko FX rates.');
    } finally {
      setLoadingRates(false);
    }
  }, [cgConfig]);

  useEffect(() => {
    void refreshMarketData();
  }, [refreshMarketData]);

  // Verify selected payment token live on Solana Mainnet RPC
  useEffect(() => {
    let cancelled = false;
    setLoadingSafety(true);
    checkTokenOnSolana(selectedToken.mint, selectedToken.symbol)
      .then((res) => {
        if (!cancelled) setTokenSafety(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingSafety(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedToken.mint, selectedToken.symbol]);

  const fxRatePerUsdc = fx?.usdcRates[invoice.fiatCode] ?? 1;
  const usdcUsdPrice = fx?.usdcRates.usd ?? 1;

  const quote = useMemo(
    () => computeCheckoutQuote(invoice, selectedToken, fxRatePerUsdc, usdcUsdPrice),
    [invoice, selectedToken, fxRatePerUsdc, usdcUsdPrice],
  );

  const handleInvoiceChange = (patch: Partial<MerchantInvoice>) => {
    setInvoice((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectToken = (tok: PayTokenOption) => {
    setSelectedToken(tok);
    // If custom searched token, keep it visible in the grid if not already present
    if (!tokens.some((t) => t.mint === tok.mint)) {
      setTokens((prev) => [tok, ...prev.slice(0, 7)]);
    }
  };

  const handleCompletePayment = (mode: 'simulated' | 'qr') => {
    const rec: ReceiptRecord = {
      id: `${invoice.invoiceId}-${Date.now().toString(36).toUpperCase().slice(-4)}`,
      paidAt: new Date().toISOString(),
      merchantName: invoice.merchantName || 'SolTab Merchant',
      itemDescription: invoice.itemDescription || 'Payment',
      recipientAddress: invoice.recipientAddress,
      fiatCode: invoice.fiatCode,
      fiatAmount: invoice.fiatAmount,
      usdcSettled: quote.usdcSettlementAmount,
      paidTokenSymbol: selectedToken.symbol,
      paidTokenAmount: quote.totalTokenAmountToPay,
      priceImpactPct: quote.estimatedPriceImpactPct,
      savingsVsCardUsd: quote.merchantSavingsUsd,
      mode,
      solanaPayUri: quote.solanaPayUri,
    };
    setReceipts((prev) => {
      const next = [rec, ...prev];
      localStorage.setItem(RECEIPTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleDeleteReceipt = (id: string) => {
    setReceipts((prev) => {
      const next = prev.filter((r) => r.id !== id);
      localStorage.setItem(RECEIPTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleClearReceipts = () => {
    setReceipts([]);
    localStorage.removeItem(RECEIPTS_KEY);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean Consumer Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-600/25">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">SolTab</h1>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                  Solana Pay
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Price in any currency · Pay with any Solana token
              </p>
            </div>
          </div>

          {/* Simple Navigation */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'studio'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Checkout Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('customer')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'customer'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Customer View
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('receipts')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'receipts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Receipts
              <span className="font-mono-num rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800">
                {receipts.length}
              </span>
            </button>
          </div>

          {/* Right Status Pills */}
          <div className="flex items-center gap-2">
            <a
              href="https://www.coingecko.com/en/api?utm_source=soltab&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 md:inline-flex"
            >
              <span>Powered by CoinGecko API</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <button
              type="button"
              onClick={() => void refreshMarketData()}
              title="Refresh live FX & token prices"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-900"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRates ? 'animate-spin text-emerald-600' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
              <span>{cgConfig.apiKey ? 'CG Key Active' : 'API Key'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {ratesError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {ratesError}
          </div>
        )}

        {activeTab === 'receipts' ? (
          <ReceiptsPanel
            receipts={receipts}
            onDelete={handleDeleteReceipt}
            onClearAll={handleClearReceipts}
          />
        ) : activeTab === 'customer' ? (
          <div className="mx-auto max-w-xl">
            <CustomerCheckout
              invoice={invoice}
              tokens={tokens}
              selectedToken={selectedToken}
              quote={quote}
              tokenSafety={tokenSafety}
              loadingSafety={loadingSafety}
              cgConfig={cgConfig}
              onSelectToken={handleSelectToken}
              onCompletePayment={handleCompletePayment}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Simple Plain-English Value Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/80 px-5 py-3.5 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  11 Local Fiat Currencies
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Live Liquidity Safety Guard
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Real Solana Pay QR + USDC Settlement
                </span>
              </div>
              {tokenSafety?.slot && (
                <span className="font-mono-num text-[11px] text-slate-500">
                  Solana Mainnet Slot {tokenSafety.slot.toLocaleString()}
                </span>
              )}
            </div>

            {/* Two-Column Merchant -> Customer Live Checkout Studio */}
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <MerchantForm
                  invoice={invoice}
                  fxRatePerUsdc={fxRatePerUsdc}
                  onChange={handleInvoiceChange}
                />
              </div>
              <div className="lg:col-span-7">
                <CustomerCheckout
                  invoice={invoice}
                  tokens={tokens}
                  selectedToken={selectedToken}
                  quote={quote}
                  tokenSafety={tokenSafety}
                  loadingSafety={loadingSafety}
                  cgConfig={cgConfig}
                  onSelectToken={handleSelectToken}
                  onCompletePayment={handleCompletePayment}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer with Compliant CoinGecko Attribution */}
      <footer className="mt-10 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-slate-500 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">SolTab</span>
            <span>·</span>
            <span>Multi-currency Solana Pay checkout · Zero crypto jargon</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://www.coingecko.com/en/api?utm_source=soltab&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
            >
              Data powered by CoinGecko API
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://www.geckoterminal.com/solana/pools?utm_source=soltab&utm_medium=referral"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
            >
              Pool liquidity via GeckoTerminal
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>

      <ApiKeyModal
        open={apiModalOpen}
        config={cgConfig}
        onClose={() => setApiModalOpen(false)}
        onSave={setCgConfig}
      />
    </div>
  );
}
