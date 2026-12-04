import { useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import type { ApiTier, CoinGeckoConfig } from '../types';

interface ApiKeyModalProps {
  open: boolean;
  config: CoinGeckoConfig;
  onClose: () => void;
  onSave: (cfg: CoinGeckoConfig) => void;
}

export function ApiKeyModal({ open, config, onClose, onSave }: ApiKeyModalProps) {
  const [tier, setTier] = useState<ApiTier>(config.tier);
  const [apiKey, setApiKey] = useState(config.apiKey);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = apiKey.trim();
    onSave({
      apiKey: cleaned,
      tier: cleaned ? (tier === 'public' ? 'pro' : tier) : 'public',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">CoinGecko API Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p className="leading-relaxed">
              SolTab runs live out of the box with zero keys. Optionally enter a CoinGecko Analyst / Pro / Demo API key for higher rate limits (kept strictly in browser session memory).
            </p>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">API Tier</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as ApiTier)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            >
              <option value="public">Public CoinGecko &amp; GeckoTerminal (Free)</option>
              <option value="pro">CoinGecko Analyst / Lite / Pro (pro-api.coingecko.com)</option>
              <option value="demo">CoinGecko Demo API (api.coingecko.com)</option>
            </select>
          </div>

          {tier !== 'public' && (
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                API Key (x-cg-{tier === 'pro' ? 'pro' : 'demo'}-api-key)
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="CG-xxxxxxxxxxxxxxxxxxxxxxxx"
                className="font-mono-num w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
