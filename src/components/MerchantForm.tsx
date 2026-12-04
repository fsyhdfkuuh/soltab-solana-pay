import { useState } from 'react';
import { Check, Copy, Globe2, Store, Wallet } from 'lucide-react';
import type { FiatCode, MerchantInvoice } from '../types';
import { encodeInvoiceToUrl, FIAT_CURRENCIES, formatFiat } from '../lib/checkoutMath';
import { connectSolanaWallet, isValidSolanaAddress } from '../lib/solana';

interface MerchantFormProps {
  invoice: MerchantInvoice;
  fxRatePerUsdc: number;
  onChange: (patch: Partial<MerchantInvoice>) => void;
}

const FEATURED_PRESETS: FiatCode[] = ['jpy', 'eur', 'gbp', 'ngn', 'php', 'myr'];

export function MerchantForm({ invoice, fxRatePerUsdc, onChange }: MerchantFormProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [walletMsg, setWalletMsg] = useState<string | null>(null);

  const addressValid = isValidSolanaAddress(invoice.recipientAddress);
  const usdcEquiv = fxRatePerUsdc > 0 ? invoice.fiatAmount / fxRatePerUsdc : 0;

  const handlePreset = (code: FiatCode) => {
    const meta = FIAT_CURRENCIES.find((c) => c.code === code);
    if (!meta) return;
    onChange({
      fiatCode: meta.code,
      fiatAmount: meta.sampleAmount,
      merchantName: meta.sampleMerchant,
      itemDescription: meta.sampleItem,
      invoiceId: `TAB-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    });
  };

  const handleCopyShareLink = async () => {
    const shareUrl = encodeInvoiceToUrl(invoice);
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // fallback ignored
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleConnectWallet = async () => {
    setWalletMsg(null);
    try {
      const addr = await connectSolanaWallet();
      onChange({ recipientAddress: addr });
    } catch (err) {
      setWalletMsg(err instanceof Error ? err.message : 'Wallet connect unavailable');
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm shadow-slate-200/60">
      <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Store className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Merchant Register</h2>
            <p className="text-xs text-slate-500">
              Price in your local currency — settle automatically in USDC on Solana.
            </p>
          </div>
        </div>
      </div>

      {/* Global Store Quick Presets */}
      <div className="mb-5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Globe2 className="h-3.5 w-3.5 text-emerald-600" />
          Try a real-world store in any currency:
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FEATURED_PRESETS.map((code) => {
            const meta = FIAT_CURRENCIES.find((c) => c.code === code)!;
            const active = invoice.fiatCode === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => handlePreset(code)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                {meta.country} · {formatFiat(meta.sampleAmount, meta.code)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        {/* Amount & Currency */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Local Currency
            </label>
            <select
              value={invoice.fiatCode}
              onChange={(e) => onChange({ fiatCode: e.target.value as FiatCode })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            >
              {FIAT_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code.toUpperCase()} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-7">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-700">Bill Amount</label>
              <span className="font-mono-num text-[11px] text-emerald-700">
                ≈ ${usdcEquiv.toFixed(2)} USDC
              </span>
            </div>
            <input
              type="number"
              min={0.01}
              step="any"
              value={invoice.fiatAmount}
              onChange={(e) =>
                onChange({ fiatAmount: Math.max(0, Number.parseFloat(e.target.value) || 0) })
              }
              className="font-mono-num w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base font-bold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Live CoinGecko FX Strip */}
        <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2 text-xs text-emerald-900">
          <span>Live CoinGecko FX Rate</span>
          <span className="font-mono-num font-semibold">
            1 USDC = {formatFiat(fxRatePerUsdc, invoice.fiatCode)} {invoice.fiatCode.toUpperCase()}
          </span>
        </div>

        {/* Merchant Name & Item */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Store / Merchant Name
            </label>
            <input
              type="text"
              value={invoice.merchantName}
              onChange={(e) => onChange({ merchantName: e.target.value })}
              placeholder="e.g. Koto Matcha Tokyo"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Item or Service
            </label>
            <input
              type="text"
              value={invoice.itemDescription}
              onChange={(e) => onChange({ itemDescription: e.target.value })}
              placeholder="e.g. Coffee & Pastry"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Merchant Solana Wallet */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label className="font-semibold text-slate-700">
              Merchant Solana Address (Receives Payment)
            </label>
            <button
              type="button"
              onClick={() => void handleConnectWallet()}
              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800"
            >
              <Wallet className="h-3 w-3" />
              Use My Wallet
            </button>
          </div>
          <input
            type="text"
            value={invoice.recipientAddress}
            onChange={(e) => onChange({ recipientAddress: e.target.value.trim() })}
            placeholder="Paste Solana base58 address..."
            className={`font-mono-num w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${
              addressValid
                ? 'border-slate-200 bg-slate-50/70 text-slate-800 focus:border-emerald-500 focus:bg-white'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          />
          {!addressValid && (
            <p className="mt-1 text-[11px] text-rose-600">
              Enter a valid Solana wallet address (32–44 base58 characters).
            </p>
          )}
          {walletMsg && <p className="mt-1 text-[11px] text-amber-700">{walletMsg}</p>}
        </div>

        {/* Shareable Checkout Link */}
        <div className="pt-2">
          <button
            type="button"
            disabled={!addressValid || invoice.fiatAmount <= 0}
            onClick={() => void handleCopyShareLink()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-40"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                Checkout Link Copied — Ready to Share!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Shareable Checkout Link
              </>
            )}
          </button>
          <p className="mt-2 text-center text-[11px] text-slate-500">
            Anyone who opens this link sees the live customer checkout on the right—no login needed.
          </p>
        </div>
      </div>
    </section>
  );
}
