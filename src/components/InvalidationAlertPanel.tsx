/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * InvalidationAlertPanel: Configures audio & visual alerts for wave-count invalidation levels.
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriggerMode,
  InvalidationAlertConfig,
  evaluateInvalidationAlert,
  playInvalidationAlertSound
} from '../engine/invalidationAlertEngine';
import { PatternFamily, WaveDirection } from '../types/elliott';
import { getPatternLabelShort } from '../engine/patternDrawingTools';
import {
  Bell,
  BellOff,
  BellRing,
  Eye,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX
} from 'lucide-react';

interface InvalidationAlertPanelProps {
  activeScenarioId: string;
  activeScenarioName: string;
  activePatternType: PatternFamily;
  activeDirection: WaveDirection;
  activeInvalidationPrice: number | null;
  currentPrice: number | null;
  alerts: InvalidationAlertConfig[];
  onUpsertAlert: (alert: InvalidationAlertConfig) => void;
  onRemoveAlert: (id: string) => void;
  onResetAlertTrigger: (id: string) => void;
}

export const InvalidationAlertPanel: React.FC<InvalidationAlertPanelProps> = ({
  activeScenarioId,
  activeScenarioName,
  activePatternType,
  activeDirection,
  activeInvalidationPrice,
  currentPrice,
  alerts,
  onUpsertAlert,
  onRemoveAlert,
  onResetAlertTrigger
}) => {
  const existingForActive = alerts.find(a => a.scenarioId === activeScenarioId) || null;
  const [priceInput, setPriceInput] = useState<string>(
    existingForActive
      ? String(existingForActive.invalidationPrice)
      : activeInvalidationPrice !== null && Number.isFinite(activeInvalidationPrice)
      ? String(activeInvalidationPrice)
      : ''
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(existingForActive?.soundEnabled ?? true);
  const [visualEnabled, setVisualEnabled] = useState<boolean>(existingForActive?.visualEnabled ?? true);
  const [triggerMode, setTriggerMode] = useState<AlertTriggerMode>(
    existingForActive?.triggerMode ?? 'APPROACH_1PCT'
  );

  useEffect(() => {
    const match = alerts.find(a => a.scenarioId === activeScenarioId);
    if (match) {
      setPriceInput(String(match.invalidationPrice));
      setSoundEnabled(match.soundEnabled);
      setVisualEnabled(match.visualEnabled);
      setTriggerMode(match.triggerMode);
    } else {
      setPriceInput(
        activeInvalidationPrice !== null && Number.isFinite(activeInvalidationPrice)
          ? String(activeInvalidationPrice)
          : ''
      );
      setSoundEnabled(true);
      setVisualEnabled(true);
      setTriggerMode('APPROACH_1PCT');
    }
  }, [activeScenarioId, activeInvalidationPrice, alerts.length]);

  const parsedPrice = Number(priceInput);
  const isValidPrice = Number.isFinite(parsedPrice) && parsedPrice > 0;
  const livePreview =
    isValidPrice && currentPrice !== null && Number.isFinite(currentPrice)
      ? evaluateInvalidationAlert(
          {
            direction: activeDirection,
            invalidationPrice: parsedPrice,
            triggerMode,
            scenarioName: activeScenarioName
          },
          currentPrice
        )
      : null;

  const handleSaveAlert = () => {
    if (!isValidPrice) return;
    onUpsertAlert({
      id: existingForActive?.id || `alert-${activeScenarioId}`,
      scenarioId: activeScenarioId,
      scenarioName: activeScenarioName,
      patternType: activePatternType,
      direction: activeDirection,
      invalidationPrice: parsedPrice,
      enabled: true,
      soundEnabled,
      visualEnabled,
      triggerMode,
      triggeredStatus: null,
      triggeredAtIso: null,
      lastCheckedPrice: currentPrice
    });
  };

  return (
    <div className="p-2.5 space-y-3 text-[11px]" data-testid="invalidation-alert-panel">
      {/* Active Scenario Alert Setup */}
      <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                هشدار سطح ابطال موج‌شماری
              </h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {activeScenarioName} · {getPatternLabelShort(activePatternType)} ·{' '}
                {activeDirection === 'BULLISH' ? 'صعودی' : 'نزولی'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => playInvalidationAlertSound('BREACH')}
            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <Volume2 className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
            <span>تست صدا</span>
          </button>
        </div>

        {/* Price input + current price readout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
          <label className="space-y-1 block">
            <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300">
              سطح قیمتی نامعتبر شدن (Invalidation)
            </span>
            <input
              type="number"
              step="any"
              value={priceInput}
              onChange={e => setPriceInput(e.target.value)}
              placeholder="مثلاً 62450"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono tabular-nums text-xs text-slate-900 dark:text-white outline-none focus:border-amber-500"
            />
          </label>

          <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[10.5px] font-mono tabular-nums">
            <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">
              قیمت فعلی و فاصله تا ابطال
            </div>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {currentPrice !== null ? currentPrice.toLocaleString() : '—'}
              </span>
              {livePreview && (
                <span
                  className={`font-bold ${
                    livePreview.status === 'BREACHED'
                      ? 'text-rose-600 dark:text-rose-400'
                      : livePreview.status === 'APPROACHING'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {livePreview.status === 'BREACHED'
                    ? 'شکسته شده'
                    : `${livePreview.distancePct}٪ فاصله`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Trigger Mode & Audio/Visual toggles */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                ['BREAK', 'فقط شکست'],
                ['APPROACH_1PCT', 'نزدیک‌شدن ۱٪'],
                ['APPROACH_2PCT', 'نزدیک‌شدن ۲٪']
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTriggerMode(mode)}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                  triggerMode === mode
                    ? 'bg-amber-600 border-amber-500 text-white'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundEnabled(v => !v)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold border inline-flex items-center gap-1 transition-colors ${
                soundEnabled
                  ? 'bg-cyan-600/15 border-cyan-500/50 text-cyan-800 dark:text-cyan-300'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
              <span>صوتی</span>
            </button>
            <button
              type="button"
              onClick={() => setVisualEnabled(v => !v)}
              className={`px-2 py-1 rounded-md text-[10px] font-semibold border inline-flex items-center gap-1 transition-colors ${
                visualEnabled
                  ? 'bg-indigo-600/15 border-indigo-500/50 text-indigo-800 dark:text-indigo-300'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>بصری</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={!isValidPrice}
          onClick={handleSaveAlert}
          className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <Bell className="w-3.5 h-3.5" />
          <span>{existingForActive ? 'به‌روزرسانی هشدار سناریو' : 'ثبت و فعال‌سازی هشدار'}</span>
        </button>
      </div>

      {/* Active Alerts List */}
      <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-900 dark:text-white">
            هشدارهای ثبت‌شده
          </span>
          <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
            {alerts.length} مورد
          </span>
        </div>

        {alerts.length === 0 ? (
          <div className="p-3 text-center text-[10.5px] text-slate-500 dark:text-slate-400">
            هنوز هشداری تنظیم نشده است؛ از فرم بالا سطح ابطال سناریو را فعال کنید.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/75 max-h-60 overflow-y-auto">
            {alerts.map(alert => {
              const evalRes =
                currentPrice !== null
                  ? evaluateInvalidationAlert(alert, currentPrice)
                  : null;
              return (
                <div
                  key={alert.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          !alert.enabled
                            ? 'bg-slate-400'
                            : evalRes?.status === 'BREACHED'
                            ? 'bg-rose-500'
                            : evalRes?.status === 'APPROACHING'
                            ? 'bg-amber-400'
                            : 'bg-emerald-500'
                        }`}
                      />
                      <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {alert.scenarioName}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                      <span>سطح: {alert.invalidationPrice.toLocaleString()}</span>
                      <span>·</span>
                      <span>{alert.direction === 'BULLISH' ? 'صعودی' : 'نزولی'}</span>
                      <span>·</span>
                      <span>{alert.soundEnabled ? 'صوتی' : 'بی‌صدا'} / {alert.visualEnabled ? 'بصری' : 'بدون بنر'}</span>
                      {alert.triggeredStatus && (
                        <>
                          <span>·</span>
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            {alert.triggeredStatus === 'BREACHED' ? 'فعال‌شده (شکست)' : 'فعال‌شده (نزدیک)'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {alert.triggeredStatus && (
                      <button
                        type="button"
                        onClick={() => onResetAlertTrigger(alert.id)}
                        title="بازنشانی وضعیت هشدار"
                        className="p-1 rounded text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpsertAlert({ ...alert, enabled: !alert.enabled })}
                      title={alert.enabled ? 'غیرفعال کردن' : 'فعال کردن'}
                      className="p-1 rounded text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-300"
                    >
                      {alert.enabled ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveAlert(alert.id)}
                      aria-label="حذف هشدار"
                      className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
