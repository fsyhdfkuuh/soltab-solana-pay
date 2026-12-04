import { Download, ReceiptText, Sparkles, Trash2 } from 'lucide-react';
import type { ReceiptRecord } from '../types';
import { formatFiat, formatTokenQty } from '../lib/checkoutMath';

interface ReceiptsPanelProps {
  receipts: ReceiptRecord[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function ReceiptsPanel({ receipts, onDelete, onClearAll }: ReceiptsPanelProps) {
  const totalUsdc = receipts.reduce((s, r) => s + r.usdcSettled, 0);
  const totalSaved = receipts.reduce((s, r) => s + r.savingsVsCardUsd, 0);

  const exportCsv = () => {
    const headers = [
      'paidAt',
      'id',
      'merchantName',
      'itemDescription',
      'fiatAmount',
      'fiatCode',
      'usdcSettled',
      'paidTokenSymbol',
      'paidTokenAmount',
      'priceImpactPct',
      'savingsVsCardUsd',
      'solanaPayUri',
    ];
    const rows = receipts.map((r) =>
      headers
        .map((h) => `"${String((r as unknown as Record<string, unknown>)[h] ?? '').replace(/"/g, '""')}"`)
        .join(','),
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soltab-receipts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Completed Receipts
          </div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-slate-900">
            {receipts.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Merchant USDC Settled
          </div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-emerald-700">
            ${totalUsdc.toFixed(2)} USDC
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800">
            <Sparkles className="h-3.5 w-3.5" />
            Saved vs Card + FX Fees
          </div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-emerald-700">
            ${totalSaved.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">
              Merchant Settlement &amp; Receipt Ledger
            </h2>
          </div>

          {receipts.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {receipts.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No receipts yet. Try paying an invoice on the <strong>Checkout Studio</strong> tab to generate your first instant Solana Pay receipt.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="px-2 py-2 font-semibold">Merchant &amp; Item</th>
                  <th className="px-2 py-2 text-right font-semibold">Billed</th>
                  <th className="px-2 py-2 text-right font-semibold">Customer Paid</th>
                  <th className="px-2 py-2 text-right font-semibold">USDC Settled</th>
                  <th className="px-2 py-2 text-right font-semibold">Saved vs Card</th>
                  <th className="py-2 pl-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="font-mono-num py-2.5 pr-3 text-[11px] text-slate-500">
                      {new Date(r.paidAt).toLocaleString()}
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="font-semibold text-slate-900">{r.merchantName}</div>
                      <div className="text-[11px] text-slate-500">{r.itemDescription}</div>
                    </td>
                    <td className="font-mono-num px-2 py-2.5 text-right font-semibold text-slate-800">
                      {formatFiat(r.fiatAmount, r.fiatCode)} {r.fiatCode.toUpperCase()}
                    </td>
                    <td className="font-mono-num px-2 py-2.5 text-right text-slate-700">
                      {formatTokenQty(r.paidTokenAmount)} {r.paidTokenSymbol}
                    </td>
                    <td className="font-mono-num px-2 py-2.5 text-right font-bold text-emerald-700">
                      ${r.usdcSettled.toFixed(2)}
                    </td>
                    <td className="font-mono-num px-2 py-2.5 text-right font-semibold text-emerald-600">
                      +${r.savingsVsCardUsd.toFixed(2)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => onDelete(r.id)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                        title="Delete receipt"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
