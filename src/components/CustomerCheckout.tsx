import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  CheckoutQuote,
  CoinGeckoConfig,
  MerchantInvoice,
  PayTokenOption,
  TokenChainSafety,
} from '../types';
import { formatFiat, formatTokenQty } from '../lib/checkoutMath';
import { searchCustomPayToken } from '../lib/coingecko';

interface CustomerCheckoutProps {
  invoice: MerchantInvoice;
  tokens: PayTokenOption[];
  selectedToken: PayTokenOption;
  quote: CheckoutQuote;
  tokenSafety: TokenChainSafety | null;
  loadingSafety: boolean;
  cgConfig: CoinGeckoConfig;
  onSelectToken: (token: PayTokenOption) => void;
  onCompletePayment: (mode: 'simulated' | 'qr') => void;
}

export function CustomerCheckout({
  invoice,
  tokens,
  selectedToken,
  quote,
  tokenSafety,
  loadingSafety,
  cgConfig,
  onSelectToken,
  onCompletePayment,
}: CustomerCheckoutProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PayTokenOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [justPaid, setJustPaid] = useState(false);

  const handleTokenSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const found = await searchCustomPayToken(searchQuery, cgConfig);
      setSearchResults(found);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(quote.solanaPayUri);
    } catch {
      // ignore
    }
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 2000);
  };

  const handleSimulatePay = () => {
    onCompletePayment('simulated');
    setJustPaid(true);
    setTimeout(() => setJustPaid(false), 3200);
  };

  const verdictStyles = {
    safe: {
      box: 'border-emerald-200 bg-emerald-50/80 text-emerald-950',
      icon: <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />,
      badge: 'bg-emerald-600 text-white',
    },
    caution: {
      box: 'border-amber-200 bg-amber-50/90 text-amber-950',
      icon: <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />,
      badge: 'bg-amber-600 text-white',
    },
    blocked: {
      box: 'border-rose-200 bg-rose-50/90 text-rose-950',
      icon: <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />,
      badge: 'bg-rose-600 text-white',
    },
  }[quote.verdict];

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-md shadow-slate-200/70">
      {/* Apple-Pay / Stripe-Style Invoice Banner */}
      <div className="border-b border-slate-100 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-6 py-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-emerald-300">
              {invoice.merchantName || 'SolTab Checkout'}
            </div>
            <div className="mt-0.5 text-sm text-slate-300">
              {invoice.itemDescription || 'Payment Request'}
            </div>
          </div>
          <span className="font-mono-num rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] text-slate-200">
            #{invoice.invoiceId}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-mono-num text-3xl font-bold tracking-tight text-white">
            {formatFiat(invoice.fiatAmount, invoice.fiatCode)}
            <span className="ml-1.5 text-sm font-medium uppercase text-slate-400">
              {invoice.fiatCode}
            </span>
          </div>
          <div className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-emerald-200">
            Merchant settles{' '}
            <strong className="font-mono-num text-white">
              ${quote.usdcSettlementAmount.toFixed(2)} USDC
            </strong>
          </div>
        </div>
      </div>

      <div className="space-y-3.5 p-5">
        {/* Step 1: Token Picker */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Pay With Any Solana Token
            </h3>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              <Search className="h-3.5 w-3.5" />
              {searchOpen ? 'Close Search' : 'Search Any Token'}
            </button>
          </div>

          {searchOpen && (
            <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <form onSubmit={(e) => void handleTokenSearch(e)} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type any Solana token symbol or mint (e.g. PENGU, FARTCOIN)..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {searching ? 'Checking…' : 'Find'}
                </button>
              </form>
              {searchResults.length > 0 && (
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {searchResults.map((tok) => (
                    <button
                      key={tok.mint}
                      type="button"
                      onClick={() => {
                        onSelectToken(tok);
                        setSearchOpen(false);
                      }}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs hover:border-emerald-400"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{tok.symbol}</span>
                        <span className="ml-1.5 text-[11px] text-slate-500">{tok.topPoolDex}</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-slate-600">
                        TVL ${tok.topPoolTvlUsd >= 1e6 ? `${(tok.topPoolTvlUsd / 1e6).toFixed(1)}M` : `${Math.round(tok.topPoolTvlUsd / 1e3)}K`}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tokens.map((tok) => {
              const active = selectedToken.mint === tok.mint;
              const estQty =
                tok.priceUsd > 0 ? quote.usdcSettlementAmount / tok.priceUsd : 0;
              return (
                <button
                  key={tok.mint}
                  type="button"
                  onClick={() => onSelectToken(tok)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    active
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{tok.symbol}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tok.badge}
                    </span>
                  </div>
                  <div className="font-mono-num mt-1 truncate text-xs font-semibold text-slate-700">
                    {active
                      ? `${formatTokenQty(quote.totalTokenAmountToPay)} ${tok.symbol}`
                      : estQty > 0
                        ? `${formatTokenQty(estQty)} ${tok.symbol}`
                        : 'Loading…'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Plain-English Liquidity & On-Chain Safety Verdict */}
        <div className={`rounded-xl border p-4 ${verdictStyles.box}`}>
          <div className="flex items-start gap-3">
            {verdictStyles.icon}
            <div className="flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold">{quote.verdictHeadline}</h4>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${verdictStyles.badge}`}>
                  {quote.verdict === 'safe'
                    ? 'Liquidity Verified'
                    : quote.verdict === 'caution'
                      ? 'Watch Slippage'
                      : 'Unsafe Pool'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                {quote.verdictExplanation}
              </p>

              {/* Solana On-Chain Mint Safety line */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-black/10 pt-2 text-[11px]">
                <span className="font-semibold">Solana On-Chain Check:</span>
                <span>
                  {loadingSafety
                    ? 'Checking token contract on Solana Mainnet…'
                    : tokenSafety?.plainSummary ?? 'Ready'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Step 3: Exact Pay Amount + Savings + Real Scannable Solana Pay QR */}
        <div className="grid grid-cols-1 items-center gap-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12">
          {/* Scannable QR Code */}
          <div className="flex flex-col items-center sm:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
              <QRCodeSVG
                value={quote.solanaPayUri}
                size={136}
                bgColor="#ffffff"
                fgColor="#0f172a"
                level="M"
              />
            </div>
            <span className="mt-2 text-[11px] font-medium text-slate-500">
              Scan with Phantom or Solflare
            </span>
          </div>

          {/* Payment Breakdown & Actions */}
          <div className="space-y-3 sm:col-span-7">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                You Pay Exactly
              </div>
              <div className="font-mono-num mt-0.5 text-2xl font-extrabold text-slate-900">
                {formatTokenQty(quote.totalTokenAmountToPay)}{' '}
                <span className="text-emerald-700">{selectedToken.symbol}</span>
              </div>
              <div className="font-mono-num text-xs text-slate-500">
                1 {selectedToken.symbol} = ${selectedToken.priceUsd < 0.01 ? selectedToken.priceUsd.toFixed(6) : selectedToken.priceUsd.toFixed(4)} USD · Solana fee ≈ ${quote.solanaNetworkFeeUsd.toFixed(4)}
              </div>
            </div>

            {/* Card Savings Comparison */}
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs">
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="text-slate-700">
                Saves merchant{' '}
                <strong className="font-mono-num text-emerald-700">
                  ${quote.merchantSavingsUsd.toFixed(2)}
                </strong>{' '}
                vs card + FX fee (${quote.creditCardFeeUsd.toFixed(2)})
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={quote.verdict === 'blocked'}
                onClick={handleSimulatePay}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {justPaid ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Paid! Digital Receipt Saved
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Pay {formatTokenQty(quote.totalTokenAmountToPay)} {selectedToken.symbol} (Demo Receipt)
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUri()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {copiedUri ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUri ? 'Copied URI' : 'Solana Pay URI'}
                </button>
                <a
                  href={quote.jupiterSwapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:text-emerald-800"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-600" />
                  Settle via Jupiter
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Attribution inside Checkout */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>Live FX &amp; liquidity checks update automatically.</span>
          <a
            href="https://www.coingecko.com/en/api?utm_source=soltab&utm_medium=referral"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
          >
            Rates &amp; pool liquidity provided by CoinGecko API
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </section>
  );
}
