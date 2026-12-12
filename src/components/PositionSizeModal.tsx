/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Live Position Size & Risk/Reward (R:R) Calculator Modal for Elliott Wave Traders
 * Auto-seeds entry/invalidation from the active scenario and computes exact sizing in real time.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, X, TrendingUp, TrendingDown, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface PositionSizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  assetSymbol: string;
  initialEntryPrice?: number;
  initialStopPrice?: number;
  initialTargetPrice?: number;
}

function formatNum(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals
  });
}

export const PositionSizeModal: React.FC<PositionSizeModalProps> = ({
  isOpen,
  onClose,
  assetSymbol,
  initialEntryPrice,
  initialStopPrice,
  initialTargetPrice
}) => {
  const [balance, setBalance] = useState('10000');
  const [riskPct, setRiskPct] = useState('1');
  const [entry, setEntry] = useState('');
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const baseEntry =
      initialEntryPrice && Number.isFinite(initialEntryPrice) && initialEntryPrice > 0
        ? initialEntryPrice
        : 100;
    const baseStop =
      initialStopPrice && Number.isFinite(initialStopPrice) && initialStopPrice > 0 && initialStopPrice !== baseEntry
        ? initialStopPrice
        : baseEntry * 0.96;
    const dist = Math.abs(baseEntry - baseStop);
    const isLong = baseEntry > baseStop;
    const baseTarget =
      initialTargetPrice && Number.isFinite(initialTargetPrice) && initialTargetPrice > 0
        ? initialTargetPrice
        : isLong
        ? baseEntry + dist * 2.5
        : Math.max(0.0001, baseEntry - dist * 2.5);

    setEntry(String(Number(baseEntry.toFixed(4))));
    setStop(String(Number(baseStop.toFixed(4))));
    setTarget(String(Number(baseTarget.toFixed(4))));
  }, [isOpen, initialEntryPrice, initialStopPrice, initialTargetPrice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const metrics = useMemo(() => {
    const bal = parseFloat(balance);
    const rPct = parseFloat(riskPct);
    const ePrice = parseFloat(entry);
    const sPrice = parseFloat(stop);
    const tPrice = parseFloat(target);

    if (
      !Number.isFinite(bal) ||
      bal <= 0 ||
      !Number.isFinite(rPct) ||
      rPct <= 0 ||
      !Number.isFinite(ePrice) ||
      ePrice <= 0 ||
      !Number.isFinite(sPrice) ||
      sPrice <= 0 ||
      ePrice === sPrice
    ) {
      return null;
    }

    const isLong = ePrice > sPrice;
    const riskPerUnit = Math.abs(ePrice - sPrice);
    const riskAmount = bal * (rPct / 100);
    const qty = riskAmount / riskPerUnit;
    const notional = qty * ePrice;
    const stopDistancePct = (riskPerUnit / ePrice) * 100;
    const leverageNeeded = notional / bal;

    const validTarget =
      Number.isFinite(tPrice) &&
      tPrice > 0 &&
      (isLong ? tPrice > ePrice : tPrice < ePrice);

    const rewardPerUnit = validTarget ? Math.abs(tPrice - ePrice) : 0;
    const rewardAmount = validTarget ? rewardPerUnit * qty : 0;
    const rrRatio = validTarget && riskPerUnit > 0 ? rewardPerUnit / riskPerUnit : null;

    return {
      isLong,
      riskAmount,
      qty,
      notional,
      stopDistancePct,
      leverageNeeded,
      rewardAmount,
      rrRatio,
      isHighRisk: rPct > 3 || leverageNeeded > 10
    };
  }, [balance, riskPct, entry, stop, target]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center p-3 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs fei-audit-backdrop-in"
      onClick={onClose}
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="ماشین‌حساب مدیریت سرمایه و ریسک به ریوارد"
      data-testid="position-size-modal"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700/85 shadow-2xl overflow-hidden fei-audit-enter-float"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
              <Calculator className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-slate-100">
                ماشین‌حساب مدیریت سرمایه و R:R
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                نماد فعال: <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{assetSymbol}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن ماشین‌حساب"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                موجودی حساب (دلار / واحد)
              </span>
              <input
                type="number"
                dir="ltr"
                value={balance}
                onChange={e => setBalance(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                درصد ریسک مجاز (%)
              </span>
              <input
                type="number"
                step="0.25"
                dir="ltr"
                value={riskPct}
                onChange={e => setRiskPct(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                قیمت ورود (Entry)
              </span>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={entry}
                onChange={e => setEntry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-cyan-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                حد ضرر / ابطال موج
              </span>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={stop}
                onChange={e => setStop(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-rose-50/40 dark:bg-rose-950/20 border border-rose-300 dark:border-rose-500/40 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-rose-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                حد سود (TP)
              </span>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={target}
                onChange={e => setTarget(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-500/40 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          {metrics ? (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold">
                  {metrics.isLong ? (
                    <>
                      <TrendingUp className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-700 dark:text-emerald-400">پوزیشن خرید (Long)</span>
                    </>
                  ) : (
                    <>
                      <TrendingDown className="w-4 h-4 text-rose-500" />
                      <span className="text-rose-700 dark:text-rose-400">پوزیشن فروش (Short)</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">فاصله حد ضرر:</span>
                  <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-100">
                    {formatNum(metrics.stopDistancePct, 2)}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">حجم مجاز (Qty)</div>
                  <div dir="ltr" className="font-mono text-sm font-black text-cyan-700 dark:text-cyan-300 mt-0.5 tabular-nums">
                    {formatNum(metrics.qty, metrics.qty < 1 ? 6 : 3)}
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">ارزش پوزیشن</div>
                  <div dir="ltr" className="font-mono text-sm font-black text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {formatNum(metrics.notional, 2)}
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">اهرم مؤثر</div>
                  <div dir="ltr" className="font-mono text-sm font-black text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {formatNum(metrics.leverageNeeded, 2)}x
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-500/30">
                  <div className="text-[10.5px] text-rose-700 dark:text-rose-300">حداکثر زیان</div>
                  <div dir="ltr" className="font-mono text-sm font-black text-rose-700 dark:text-rose-300 mt-0.5 tabular-nums">
                    -{formatNum(metrics.riskAmount, 2)}
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30">
                  <div className="text-[10.5px] text-emerald-700 dark:text-emerald-300">سود هدف</div>
                  <div dir="ltr" className="font-mono text-sm font-black text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                    {metrics.rrRatio !== null ? `+${formatNum(metrics.rewardAmount, 2)}` : '—'}
                  </div>
                </div>
                <div className="rounded-xl p-2.5 bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-500/30">
                  <div className="text-[10.5px] text-indigo-700 dark:text-indigo-300">نسبت R:R</div>
                  <div dir="ltr" className="font-mono text-sm font-black text-indigo-700 dark:text-indigo-300 mt-0.5 tabular-nums">
                    {metrics.rrRatio !== null ? `1 : ${formatNum(metrics.rrRatio, 2)}` : 'نامعتبر'}
                  </div>
                </div>
              </div>

              {metrics.isHighRisk ? (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>ریسک معامله یا اهرم مؤثر بالا است؛ کاهش درصد ریسک توصیه می‌شود.</span>
                </div>
              ) : metrics.rrRatio !== null && metrics.rrRatio >= 2 ? (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-[11px]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>نسبت ریسک به ریوارد مطلوب (۲ یا بالاتر) مطابق اصول مدیریت سرمایه حرفه‌ای.</span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              لطفاً مقادیر معتبر و متفاوت برای قیمت ورود و حد ضرر وارد کنید.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
