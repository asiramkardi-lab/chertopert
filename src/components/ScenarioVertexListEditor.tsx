/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ScenarioVertexListEditor: Unified decimal-safe pivot & scenario editor
 * used across ScenarioManager, WizardStep2Scenarios, and WizardStep3DrillDown.
 * Supports buffered decimal price editing, candle index +/- steppers, high/low extreme snap,
 * pattern-aware sequential labeling, scratch drawing, and 1-click lock recovery.
 */

import React, { useEffect, useState } from 'react';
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
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Lock,
  Move,
  PenTool,
  Plus,
  ShieldCheck,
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
        <div className="p-2 rounded-xl bg-amber-950/35 border border-amber-500/45 text-[11px] text-amber-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 min-w-0">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">سناریو قفل است؛ برای ویرایش نقاط قفل را باز کنید.</span>
          </span>
          {onUnlock && (
            <button
              type="button"
              onClick={onUnlock}
              className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10.5px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              باز کردن قفل
            </button>
          )}
        </div>
      )}

      {/* Mode Switcher */}
      {onChangeInteractionMode && (
        <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
          <button
            type="button"
            onClick={() => onChangeInteractionMode('EDIT')}
            className={`min-h-[34px] sm:min-h-0 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] whitespace-nowrap transition-colors ${
              interactionMode === 'EDIT'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Move className="w-3 h-3 shrink-0" />
            <span>جابجایی</span>
          </button>
          <button
            type="button"
            disabled={scenario.isLocked}
            onClick={() => onChangeInteractionMode('ADD_VERTEX')}
            className={`min-h-[34px] sm:min-h-0 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] whitespace-nowrap disabled:opacity-40 transition-colors ${
              interactionMode === 'ADD_VERTEX'
                ? 'bg-cyan-600 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plus className="w-3 h-3 shrink-0" />
            <span>افزودن نقطه</span>
          </button>
          <button
            type="button"
            disabled={scenario.isLocked}
            onClick={handleTriggerScratch}
            className={`min-h-[34px] sm:min-h-0 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md text-[10.5px] whitespace-nowrap disabled:opacity-40 transition-colors ${
              interactionMode === 'DRAW_SCRATCH'
                ? 'bg-emerald-600 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PenTool className="w-3 h-3 shrink-0" />
            <span>رسم از صفر</span>
          </button>
        </div>
      )}

      {/* Direction, Pattern & Validate Bar */}
      {(onDirectionChange || onApplyPattern || onValidate) && (
        <div className="space-y-1.5">
          {onDirectionChange && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-400">جهت موج:</span>
              <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                <button
                  type="button"
                  disabled={scenario.isLocked}
                  onClick={() => onDirectionChange('BULLISH')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold transition-colors disabled:opacity-50 ${
                    scenario.direction === 'BULLISH'
                      ? 'bg-emerald-600/25 text-emerald-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <TrendingUp className="w-3 h-3" />
                  <span>صعودی</span>
                </button>
                <button
                  type="button"
                  disabled={scenario.isLocked}
                  onClick={() => onDirectionChange('BEARISH')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold transition-colors disabled:opacity-50 ${
                    scenario.direction === 'BEARISH'
                      ? 'bg-rose-600/25 text-rose-300'
                      : 'text-slate-400 hover:text-slate-200'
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
                  className="flex-1 min-w-[140px] w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 disabled:opacity-50"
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
                  className="min-h-[34px] sm:min-h-0 flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{validateButtonLabel}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Vertex List Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
        <span className="text-[11px] text-slate-400 font-medium">
          نقاط پیوت ({scenario.vertices.length}){parentRole === 'CORRECTIVE' ? ' · اصلاحی' : ''}:
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {scenario.vertices.length >= 2 && (
            <button
              type="button"
              disabled={scenario.isLocked}
              onClick={handleRelabelAll}
              title="چینش و نام‌گذاری خودکار نقاط مطابق ترتیب زمانی و الگوی انتخاب‌شده"
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-300 hover:text-cyan-300 disabled:opacity-40 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>برچسب‌چینی</span>
            </button>
          )}
          <button
            type="button"
            disabled={scenario.isLocked}
            onClick={handleAppendPoint}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-[10.5px] text-cyan-300 font-bold disabled:opacity-40 transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>افزودن نقطه</span>
          </button>
        </div>
      </div>

      {/* Vertex Rows */}
      {scenario.vertices.length === 0 ? (
        <div className="p-3 rounded-xl bg-slate-950/75 border border-dashed border-slate-800 text-center space-y-2 text-[11px] text-slate-400">
          <p>هنوز هیچ نقطه‌ای ثبت نشده است؛ روی کندل‌های چارت کلیک کنید یا نقطه بسازید.</p>
        </div>
      ) : (
        <div className={`space-y-1.5 overflow-y-auto overflow-x-hidden pr-0.5 ${compact ? 'max-h-56' : 'max-h-80'}`}>
          {scenario.vertices.map((v, idx) => (
            <div
              key={`v-row-${idx}`}
              className="flex items-center gap-1 bg-slate-950/90 border border-slate-800 rounded-lg px-1.5 py-1 min-w-0"
            >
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
                className="w-10 shrink-0 bg-slate-900 border border-slate-700 rounded px-1 py-1 text-xs font-mono font-bold text-center text-cyan-300 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
              />

              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={priceDrafts[idx] ?? String(v.price)}
                disabled={scenario.isLocked}
                onChange={e => {
                  const raw = e.target.value;
                  setPriceDrafts(prev => ({ ...prev, [idx]: raw }));
                  // Live-commit valid complete positive floats immediately while preserving incomplete decimals like "1.0"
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
                className="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
              />

              {/* Candle Index Stepper */}
              <div
                dir="ltr"
                className="flex items-center bg-slate-900 border border-slate-800 rounded shrink-0"
              >
                <button
                  type="button"
                  disabled={scenario.isLocked || candles.length === 0 || v.candleIndex <= 0}
                  onClick={() => handleStepCandle(idx, -1)}
                  title="کندل قبلی"
                  className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <span className="text-[10px] text-slate-300 font-mono tabular-nums px-1 min-w-[28px] text-center">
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
                  className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>

              {/* Snap High / Low */}
              <div className="flex items-center gap-0.5 shrink-0">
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
                  className="p-1 rounded bg-slate-900 hover:bg-emerald-600/25 border border-slate-800 text-slate-400 hover:text-emerald-300 disabled:opacity-30 transition-colors"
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
                  className="p-1 rounded bg-slate-900 hover:bg-rose-600/25 border border-slate-800 text-slate-400 hover:text-rose-300 disabled:opacity-30 transition-colors"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>

              {/* Delete Vertex */}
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
                className="p-1 text-slate-500 hover:text-rose-400 disabled:opacity-30 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
