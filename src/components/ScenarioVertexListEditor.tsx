/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ScenarioVertexListEditor: Compact grid-based pivot & vertex editing dashboard
 * with live bidirectional price sliders, high/low candle extreme snaps, candle index
 * steppers, pattern-aware labeling, and instant two-way synchronization with the chart.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Candle,
  PatternFamily,
  WaveDirection,
  WaveRole,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import { PATTERN_LABELS_FA } from '../engine/rulesEngine';
import {
  buildNextAppendVertex,
  getLabelSequenceForPattern,
  relabelVerticesChronologically,
  snapVertexToCandleExtreme
} from '../engine/patternDrawingTools';
import type { ChartInteractionMode } from './ChartStudio';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Lock,
  Move,
  PenTool,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp
} from 'lucide-react';

interface ScenarioVertexListEditorProps {
  scenario: WaveScenario;
  candles: Candle[];
  parentRole?: WaveRole;
  interactionMode: ChartInteractionMode;
  onChangeInteractionMode?: (mode: ChartInteractionMode) => void;
  onUpdateVertices: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  onApplyPattern?: (pattern: PatternFamily, targetScenarioId?: string) => void;
  onDirectionChange?: (direction: WaveDirection) => void;
  onStartScratchDraw?: () => void;
  onValidate?: () => void;
  onUnlock?: () => void;
  availablePatterns?: PatternFamily[];
  validateButtonLabel?: string;
  compact?: boolean;
}

function roundPriceToStep(raw: number, span: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return raw;
  const decimals = span < 0.1 ? 5 : span < 2 ? 4 : span < 50 ? 2 : span < 500 ? 1 : 0;
  const factor = Math.pow(10, decimals);
  return Math.round(raw * factor) / factor;
}

export const ScenarioVertexListEditor: React.FC<ScenarioVertexListEditorProps> = ({
  scenario,
  candles,
  parentRole = 'ROOT',
  interactionMode,
  onChangeInteractionMode,
  onUpdateVertices,
  onApplyPattern,
  onDirectionChange,
  onStartScratchDraw,
  onValidate,
  onUnlock,
  availablePatterns,
  validateButtonLabel = 'اعتبارسنجی قوانین',
  compact = false
}) => {
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    const next: Record<number, string> = {};
    scenario.vertices.forEach((v, idx) => {
      next[idx] = String(v.price);
    });
    setPriceDrafts(next);
  }, [scenario.id, scenario.vertices]);

  const patternsToShow =
    availablePatterns && availablePatterns.length > 0
      ? availablePatterns
      : (Object.keys(PATTERN_LABELS_FA) as PatternFamily[]);

  const hasChronoWarning = useMemo(() => {
    for (let i = 1; i < scenario.vertices.length; i++) {
      if (scenario.vertices[i].candleIndex <= scenario.vertices[i - 1].candleIndex) {
        return true;
      }
    }
    return false;
  }, [scenario.vertices]);

  const marketBounds = useMemo(() => {
    let minP = Number.POSITIVE_INFINITY;
    let maxP = Number.NEGATIVE_INFINITY;
    for (const c of candles) {
      if (Number.isFinite(c.low) && c.low < minP) minP = c.low;
      if (Number.isFinite(c.high) && c.high > maxP) maxP = c.high;
    }
    for (const v of scenario.vertices) {
      if (Number.isFinite(v.price) && v.price > 0) {
        if (v.price < minP) minP = v.price;
        if (v.price > maxP) maxP = v.price;
      }
    }
    if (!Number.isFinite(minP) || !Number.isFinite(maxP) || minP <= 0 || maxP <= 0) {
      return { min: 1, max: 100 };
    }
    const span = Math.max(maxP - minP, minP * 0.04, 1e-6);
    const pad = span * 0.1;
    const min = Math.max(1e-8, minP - pad);
    const max = Math.max(min + 1e-6, maxP + pad);
    return { min, max };
  }, [candles, scenario.vertices]);

  const commitPriceDraft = (idx: number, raw: string) => {
    const cleaned = raw.trim().replace(/,/g, '');
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPriceDrafts(prev => ({
        ...prev,
        [idx]: String(scenario.vertices[idx]?.price ?? '')
      }));
      return;
    }
    const next = scenario.vertices.map((item, i) =>
      i === idx ? { ...item, price: parsed } : item
    );
    onUpdateVertices(next, scenario.id);
  };

  const handleStepCandle = (idx: number, delta: number) => {
    if (scenario.isLocked || candles.length === 0) return;
    const v = scenario.vertices[idx];
    if (!v) return;
    const nextIdx = Math.max(0, Math.min(candles.length - 1, v.candleIndex + delta));
    const candle = candles[nextIdx];
    const next = scenario.vertices.map((item, i) =>
      i === idx
        ? {
            ...item,
            candleIndex: nextIdx,
            timestamp: candle ? candle.timestamp : item.timestamp
          }
        : item
    );
    onUpdateVertices(next, scenario.id);
  };

  const handleAppendPoint = () => {
    if (scenario.isLocked) return;
    const newVertex = buildNextAppendVertex({
      vertices: scenario.vertices,
      candles,
      patternType: scenario.patternType,
      direction: scenario.direction,
      parentRole
    });
    onUpdateVertices([...scenario.vertices, newVertex], scenario.id);
  };

  const handleRelabelAll = () => {
    if (scenario.isLocked || scenario.vertices.length === 0) return;
    const labels = getLabelSequenceForPattern(
      scenario.patternType,
      parentRole,
      scenario.vertices.map(v => v.label)
    );
    const relabeled = relabelVerticesChronologically(scenario.vertices, labels);
    onUpdateVertices(relabeled, scenario.id);
  };

  const handleTriggerScratch = () => {
    if (onStartScratchDraw) {
      onStartScratchDraw();
    } else if (onChangeInteractionMode) {
      onChangeInteractionMode('DRAW_SCRATCH');
    }
  };

  const suggestedLabels = getLabelSequenceForPattern(scenario.patternType);
  const labelDatalistId = `vertex-labels-${scenario.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  return (
    <div className="space-y-2.5 min-w-0 max-w-full">
      <datalist id={labelDatalistId}>
        {suggestedLabels.map(lbl => (
          <option key={lbl} value={lbl} />
        ))}
      </datalist>

      {scenario.isLocked && (
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/45 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 min-w-0">
            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">سناریو قفل است؛ برای ویرایش نقاط قفل را باز کنید.</span>
          </span>
          {onUnlock && (
            <button
              type="button"
              onClick={onUnlock}
              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10.5px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              باز کردن قفل
            </button>
          )}
        </div>
      )}

      {/* Unified Editor Configuration Dock */}
      {(onChangeInteractionMode || onDirectionChange || onApplyPattern || onValidate) && (
        <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 p-2.5 space-y-2 shadow-sm dark:shadow-none">
          {onChangeInteractionMode && (
            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-1">
              <button
                type="button"
                onClick={() => onChangeInteractionMode('EDIT')}
                className={`min-h-[32px] flex items-center justify-center gap-1 px-1.5 rounded-md text-[10.5px] whitespace-nowrap transition-colors ${
                  interactionMode === 'EDIT'
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Move className="w-3 h-3 shrink-0" />
                <span>جابجایی</span>
              </button>
              <button
                type="button"
                disabled={scenario.isLocked}
                onClick={() => onChangeInteractionMode('ADD_VERTEX')}
                className={`min-h-[32px] flex items-center justify-center gap-1 px-1.5 rounded-md text-[10.5px] whitespace-nowrap disabled:opacity-40 transition-colors ${
                  interactionMode === 'ADD_VERTEX'
                    ? 'bg-cyan-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Plus className="w-3 h-3 shrink-0" />
                <span>افزودن نقطه</span>
              </button>
              <button
                type="button"
                disabled={scenario.isLocked}
                onClick={handleTriggerScratch}
                className={`min-h-[32px] flex items-center justify-center gap-1 px-1.5 rounded-md text-[10.5px] whitespace-nowrap disabled:opacity-40 transition-colors ${
                  interactionMode === 'DRAW_SCRATCH'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <PenTool className="w-3 h-3 shrink-0" />
                <span>رسم از صفر</span>
              </button>
            </div>
          )}

          {(onDirectionChange || onApplyPattern || onValidate) && (
            <div className="space-y-2">
              {onDirectionChange && (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">جهت ساختار موج:</span>
                  <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-0.5">
                    <button
                      type="button"
                      disabled={scenario.isLocked}
                      onClick={() => onDirectionChange('BULLISH')}
                      className={`min-h-[28px] flex items-center justify-center gap-1 px-2.5 rounded-md text-[10.5px] font-semibold transition-colors disabled:opacity-50 ${
                        scenario.direction === 'BULLISH'
                          ? 'bg-emerald-100 dark:bg-emerald-600/25 text-emerald-800 dark:text-emerald-300'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <TrendingUp className="w-3 h-3" />
                      <span>صعودی</span>
                    </button>
                    <button
                      type="button"
                      disabled={scenario.isLocked}
                      onClick={() => onDirectionChange('BEARISH')}
                      className={`min-h-[28px] flex items-center justify-center gap-1 px-2.5 rounded-md text-[10.5px] font-semibold transition-colors disabled:opacity-50 ${
                        scenario.direction === 'BEARISH'
                          ? 'bg-rose-100 dark:bg-rose-600/25 text-rose-800 dark:text-rose-300'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <TrendingDown className="w-3 h-3" />
                      <span>نزولی</span>
                    </button>
                  </div>
                </div>
              )}

              {(onApplyPattern || onValidate) && (
                <div className="flex items-center flex-wrap sm:flex-nowrap gap-1.5 min-w-0">
                  {onApplyPattern && (
                    <select
                      value={scenario.patternType}
                      disabled={scenario.isLocked}
                      onChange={e => onApplyPattern(e.target.value as PatternFamily, scenario.id)}
                      aria-label="نوع الگوی سناریوی فعال"
                      className="flex-1 min-w-[140px] w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                    >
                      {patternsToShow.map(pf => (
                        <option key={pf} value={pf}>
                          {PATTERN_LABELS_FA[pf]}
                        </option>
                      ))}
                    </select>
                  )}
                  {onValidate && (
                    <button
                      type="button"
                      onClick={onValidate}
                      className="min-h-[34px] flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{validateButtonLabel}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Compact Grid-Based Pivot Dashboard */}
      <div className="rounded-xl bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 overflow-hidden shadow-sm dark:shadow-none">
        {/* Matrix Header */}
        <div className="px-2.5 py-2 bg-slate-50 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="text-[11px] text-slate-900 dark:text-slate-100 font-bold">
              شبکه کنترل اسلایدر پیوت‌ها
            </span>
            <span className="font-mono text-[10.5px] text-cyan-700 dark:text-cyan-300 tabular-nums font-bold">
              ({scenario.vertices.length})
            </span>
            {parentRole === 'CORRECTIVE' && (
              <span className="text-[10px] text-amber-700 dark:text-amber-300">· اصلاحی</span>
            )}
            {hasChronoWarning && (
              <span className="inline-flex items-center gap-1 text-[10px] text-rose-700 dark:text-rose-300 font-semibold">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>ترتیب زمانی نامرتب</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {scenario.vertices.length >= 2 && (
              <button
                type="button"
                disabled={scenario.isLocked}
                onClick={handleRelabelAll}
                title="چینش و نام‌گذاری خودکار نقاط مطابق ترتیب زمانی و الگوی انتخاب‌شده"
                className="min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-[10px] text-slate-700 dark:text-slate-300 hover:text-cyan-700 dark:hover:text-cyan-300 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>برچسب‌چینی</span>
              </button>
            )}
            <button
              type="button"
              disabled={scenario.isLocked}
              onClick={handleAppendPoint}
              className="min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 border border-cyan-300 dark:border-cyan-500/40 text-[10.5px] text-cyan-800 dark:text-cyan-200 font-bold disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>افزودن نقطه</span>
            </button>
          </div>
        </div>

        {/* Responsive Auto-Fit Pivot Slider Cards */}
        {scenario.vertices.length === 0 ? (
          <div className="p-4 text-center space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <p>هنوز هیچ نقطه‌ای ثبت نشده است؛ روی کندل‌های چارت کلیک کنید یا نقطه بسازید.</p>
          </div>
        ) : (
          <div
            data-testid="vertex-grid-dashboard"
            className={`p-2 grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto overflow-x-hidden overscroll-contain ${
              compact ? 'max-h-[300px]' : 'max-h-[420px]'
            }`}
          >
            {scenario.vertices.map((v, idx) => {
              const prevV = idx > 0 ? scenario.vertices[idx - 1] : null;
              const prevCandleIdx = prevV ? prevV.candleIndex : -1;
              const isOrderInvalid = idx > 0 && v.candleIndex <= prevCandleIdx;
              const spanFromPrev =
                idx > 0 && v.candleIndex > prevCandleIdx
                  ? v.candleIndex - prevCandleIdx
                  : null;
              const legChangePct =
                prevV && Number.isFinite(prevV.price) && prevV.price > 0 && Number.isFinite(v.price)
                  ? ((v.price - prevV.price) / prevV.price) * 100
                  : null;

              const safePrice =
                Number.isFinite(v.price) && v.price > 0 ? v.price : (marketBounds.min + marketBounds.max) / 2;
              const sliderMin = Math.max(1e-8, Math.min(marketBounds.min, safePrice * 0.96));
              const sliderMax = Math.max(sliderMin + 1e-6, Math.max(marketBounds.max, safePrice * 1.04));
              const sliderSpan = Math.max(1e-6, sliderMax - sliderMin);
              const sliderStep = Math.max(1e-8, sliderSpan / 400);

              return (
                <div
                  key={`v-card-${idx}`}
                  data-testid={`vertex-slider-card-${idx}`}
                  className={`rounded-lg border p-2 space-y-1.5 transition-colors flex flex-col justify-between ${
                    isOrderInvalid
                      ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-500/45'
                      : 'bg-slate-50 dark:bg-slate-950/90 border-slate-200 dark:border-slate-800/85 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Card Top Row: Index + Editable Label + Delta % + Delete */}
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-[9.5px] font-mono text-slate-500 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        list={labelDatalistId}
                        value={v.label}
                        disabled={scenario.isLocked}
                        onChange={e => {
                          const next = scenario.vertices.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          );
                          onUpdateVertices(next, scenario.id);
                        }}
                        aria-label={`برچسب نقطه ${idx + 1}`}
                        className="w-10 shrink-0 bg-white dark:bg-[#0b1326] border border-slate-300 dark:border-slate-700/80 rounded px-1 py-0.5 text-[11px] font-mono font-bold text-center text-cyan-700 dark:text-cyan-300 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                      />
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {legChangePct !== null && (
                        <span
                          dir="ltr"
                          className={`text-[9.5px] font-mono font-bold tabular-nums inline-flex items-center gap-0.5 ${
                            legChangePct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {legChangePct >= 0 ? (
                            <TrendingUp className="w-2.5 h-2.5 shrink-0" />
                          ) : (
                            <TrendingDown className="w-2.5 h-2.5 shrink-0" />
                          )}
                          <span>
                            {legChangePct >= 0 ? '+' : ''}
                            {legChangePct.toFixed(1)}%
                          </span>
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={scenario.isLocked || scenario.vertices.length === 0}
                        onClick={() =>
                          onUpdateVertices(
                            scenario.vertices.filter((_, i) => i !== idx),
                            scenario.id
                          )
                        }
                        title="حذف نقطه"
                        className="p-1 rounded text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/35 disabled:opacity-30 shrink-0 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Direct Decimal Input + Candle High/Low Snap Buttons */}
                  <div className="flex items-center gap-1 min-w-0">
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={priceDrafts[idx] ?? String(v.price)}
                      disabled={scenario.isLocked}
                      onChange={e => {
                        const raw = e.target.value;
                        setPriceDrafts(prev => ({ ...prev, [idx]: raw }));
                        if (/^\d+(\.\d*[1-9])?$/.test(raw.trim())) {
                          const num = Number(raw.trim());
                          if (Number.isFinite(num) && num > 0) {
                            const next = scenario.vertices.map((item, i) =>
                              i === idx ? { ...item, price: num } : item
                            );
                            onUpdateVertices(next, scenario.id);
                          }
                        }
                      }}
                      onBlur={e => commitPriceDraft(idx, e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          commitPriceDraft(idx, (e.target as HTMLInputElement).value);
                        }
                      }}
                      aria-label={`قیمت نقطه ${v.label}`}
                      className="flex-1 min-w-0 bg-white dark:bg-[#0b1326] border border-slate-300 dark:border-slate-800 rounded px-2 py-1 text-[11.5px] font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
                    />

                    <button
                      type="button"
                      disabled={scenario.isLocked || candles.length === 0}
                      onClick={() =>
                        onUpdateVertices(
                          scenario.vertices.map((item, i) =>
                            i === idx ? snapVertexToCandleExtreme(item, candles, 'HIGH') : item
                          ),
                          scenario.id
                        )
                      }
                      title="چسباندن به سقف کندل"
                      className="p-1 rounded bg-white dark:bg-[#0b1326] hover:bg-emerald-50 dark:hover:bg-emerald-600/20 border border-slate-300 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500/40 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-30 transition-colors shrink-0"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={scenario.isLocked || candles.length === 0}
                      onClick={() =>
                        onUpdateVertices(
                          scenario.vertices.map((item, i) =>
                            i === idx ? snapVertexToCandleExtreme(item, candles, 'LOW') : item
                          ),
                          scenario.id
                        )
                      }
                      title="چسباندن به کف کندل"
                      className="p-1 rounded bg-white dark:bg-[#0b1326] hover:bg-rose-50 dark:hover:bg-rose-600/20 border border-slate-300 dark:border-slate-800 hover:border-rose-400 dark:hover:border-rose-500/40 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 disabled:opacity-30 transition-colors shrink-0"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Interactive Real-Time Price Slider (Bidirectional with Chart Dragging) */}
                  <div className="space-y-0.5 pt-0.5" dir="ltr">
                    <input
                      type="range"
                      min={sliderMin}
                      max={sliderMax}
                      step={sliderStep}
                      value={Math.min(sliderMax, Math.max(sliderMin, safePrice))}
                      disabled={scenario.isLocked}
                      aria-label={`اسلایدر قیمت نقطه ${v.label}`}
                      onChange={e => {
                        const rawVal = Number(e.target.value);
                        if (!Number.isFinite(rawVal) || rawVal <= 0) return;
                        const nextPrice = roundPriceToStep(rawVal, sliderSpan);
                        setPriceDrafts(prev => ({ ...prev, [idx]: String(nextPrice) }));
                        const next = scenario.vertices.map((item, i) =>
                          i === idx ? { ...item, price: nextPrice } : item
                        );
                        onUpdateVertices(next, scenario.id);
                      }}
                      className="w-full h-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 accent-cyan-600 dark:accent-cyan-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                    <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{roundPriceToStep(sliderMin, sliderSpan).toLocaleString()}</span>
                      <span>{roundPriceToStep(sliderMax, sliderSpan).toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Footer: Candle Index Stepper + Span / Chrono State */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800/70">
                    <div
                      dir="ltr"
                      className={`inline-flex items-center bg-white dark:bg-[#0b1326] border rounded shrink-0 ${
                        isOrderInvalid ? 'border-rose-400 dark:border-rose-500/50' : 'border-slate-300 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={scenario.isLocked || candles.length === 0 || v.candleIndex <= 0}
                        onClick={() => handleStepCandle(idx, -1)}
                        title="کندل قبلی"
                        className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <span className="text-[10px] text-slate-800 dark:text-slate-200 font-mono tabular-nums px-1 min-w-[30px] text-center">
                        #{v.candleIndex + 1}
                      </span>
                      <button
                        type="button"
                        disabled={
                          scenario.isLocked ||
                          candles.length === 0 ||
                          v.candleIndex >= candles.length - 1
                        }
                        onClick={() => handleStepCandle(idx, 1)}
                        title="کندل بعدی"
                        className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    {spanFromPrev !== null ? (
                      <span className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                        +{spanFromPrev} کندل
                      </span>
                    ) : isOrderInvalid ? (
                      <span className="text-[9.5px] text-rose-700 dark:text-rose-300 font-semibold truncate">
                        تداخل زمانی
                      </span>
                    ) : (
                      <span className="text-[9.5px] text-slate-500 truncate">مبدأ موج</span>
                    )}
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
