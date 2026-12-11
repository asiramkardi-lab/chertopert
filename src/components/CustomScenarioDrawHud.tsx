/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView-Style Docked Guided Custom Scenario & Pattern Drawing Console
 * Docked cleanly outside the candle plot area so it never blocks peaks/clicks,
 * supports vertex drag + click placement, lock-guard recovery, quick zoom/fit,
 * and single-vertex chart repositioning.
 */

import React, { useState } from 'react';
import {
  Magnet,
  Undo2,
  ShieldCheck,
  X,
  TrendingUp,
  TrendingDown,
  Pin,
  Trash2,
  Sparkles,
  CheckCircle2,
  LockOpen,
  RotateCcw,
  Maximize,
  Crosshair,
  ChevronUp,
  ChevronDown,
  ListOrdered
} from 'lucide-react';
import {
  WaveDirection,
  WaveScenario,
  WaveVertex
} from '../types/elliott';
import { ChartDrawing, DrawingPoint, DrawingToolKind } from '../engine/chartToolsEngine';
import {
  getPatternToolMeta,
  isElliottPatternTool,
  isPatternDrawingTool,
  SCRATCH_SCENARIO_TEMPLATES,
  ScratchScenarioTemplateId
} from '../engine/patternDrawingTools';

interface CustomScenarioDrawHudProps {
  mode: 'DRAW_SCRATCH' | 'ADD_VERTEX' | 'PATTERN_TOOL' | 'REPOSITION_VERTEX' | 'NONE';
  activeScenario: WaveScenario;
  activeTemplateId: ScratchScenarioTemplateId;
  onSelectTemplate: (templateId: ScratchScenarioTemplateId) => void;
  onChangeDirection?: (dir: WaveDirection) => void;
  onUndoScenarioPoint: () => void;
  onClearScenarioPoints?: () => void;
  onRelabelScenarioPoints?: () => void;
  onUnlockScenario?: () => void;
  onFinishAndValidate?: () => void;
  onCancelScenarioDraw: () => void;
  onFitChart?: () => void;
  repositionVertexIndex?: number | null;
  onCancelReposition?: () => void;
  snapToCandleExtreme: boolean;
  onToggleSnap: () => void;
  // Pattern tool mode
  drawingTool: DrawingToolKind;
  pendingDrawPoints: DrawingPoint[];
  stayInDrawMode: boolean;
  onToggleStayInDrawMode: () => void;
  onUndoPendingDrawPoint: () => void;
  onCancelDrawingTool: () => void;
  // Selected drawing inspector bar
  selectedDrawing: ChartDrawing | null;
  onRecolorSelectedDrawing: (color: string) => void;
  onDeleteSelectedDrawing: () => void;
  onConvertSelectedElliottToScenario?: () => void;
  onClearSelectedDrawing: () => void;
}

const DRAWING_PALETTE = ['#38bdf8', '#fbbf24', '#10b981', '#f43f5e', '#c084fc', '#f8fafc'];

export const CustomScenarioDrawHud: React.FC<CustomScenarioDrawHudProps> = ({
  mode,
  activeScenario,
  activeTemplateId,
  onSelectTemplate,
  onChangeDirection,
  onUndoScenarioPoint,
  onClearScenarioPoints,
  onRelabelScenarioPoints,
  onUnlockScenario,
  onFinishAndValidate,
  onCancelScenarioDraw,
  onFitChart,
  repositionVertexIndex = null,
  onCancelReposition,
  snapToCandleExtreme,
  onToggleSnap,
  drawingTool,
  pendingDrawPoints,
  stayInDrawMode,
  onToggleStayInDrawMode,
  onUndoPendingDrawPoint,
  onCancelDrawingTool,
  selectedDrawing,
  onRecolorSelectedDrawing,
  onDeleteSelectedDrawing,
  onConvertSelectedElliottToScenario,
  onClearSelectedDrawing
}) => {
  const [compactHud, setCompactHud] = useState(false);

  // 1. Selected Drawing Quick Action Bar (docked non-blocking bar)
  if (mode === 'NONE' && selectedDrawing) {
    const meta = getPatternToolMeta(selectedDrawing.kind);
    const isElliott = isElliottPatternTool(selectedDrawing.kind);

    return (
      <div
        data-testid="selected-drawing-toolbar"
        onClick={e => e.stopPropagation()}
        className="shrink-0 w-full bg-slate-50 dark:bg-[#091122] border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">
            {meta ? meta.nameEn : selectedDrawing.kind}
          </span>
          <span className="text-slate-400 dark:text-slate-600">·</span>
          <div className="flex items-center gap-1">
            {DRAWING_PALETTE.map(hex => (
              <button
                key={hex}
                type="button"
                onClick={() => onRecolorSelectedDrawing(hex)}
                className={`w-4 h-4 rounded-full border transition-transform ${
                  selectedDrawing.color === hex
                    ? 'border-cyan-600 dark:border-white scale-110 ring-1 ring-cyan-500/40 dark:ring-0'
                    : 'border-slate-400 dark:border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: hex }}
                title="تغییر رنگ الگو"
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isElliott && onConvertSelectedElliottToScenario && (
            <button
              type="button"
              onClick={onConvertSelectedElliottToScenario}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>تبدیل به سناریوی تحلیلی</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDeleteSelectedDrawing}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 border border-rose-300 dark:border-rose-500/35 text-rose-700 dark:text-rose-200 whitespace-nowrap transition-colors"
            title="حذف این الگو"
          >
            <Trash2 className="w-3 h-3" />
            <span>حذف</span>
          </button>

          <button
            type="button"
            onClick={onClearSelectedDrawing}
            className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md"
            title="بستن"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'NONE') return null;

  // 2. Single-Vertex Reposition Banner
  if (mode === 'REPOSITION_VERTEX' && repositionVertexIndex !== null) {
    const targetVertex = activeScenario.vertices[repositionVertexIndex];
    return (
      <div
        data-testid="reposition-vertex-hud"
        onClick={e => e.stopPropagation()}
        className="shrink-0 w-full bg-amber-50 dark:bg-[#091326] border-b border-amber-300 dark:border-amber-500/40 px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
      >
        <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-100">
          <Crosshair className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="truncate font-semibold">
            جاگذاری نقطه «{targetVertex?.label || `#${repositionVertexIndex + 1}`}»: روی کندل و قیمت دلخواه در نمودار کلیک کنید.
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSnap}
            className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] transition-colors whitespace-nowrap ${
              snapToCandleExtreme
                ? 'bg-cyan-100 border-cyan-300 text-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/45 dark:text-cyan-200 font-semibold'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>آهنربا</span>
          </button>
          {onCancelReposition && (
            <button
              type="button"
              onClick={onCancelReposition}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10.5px] whitespace-nowrap"
            >
              <X className="w-3 h-3" />
              <span>لغو</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. Active TradingView Pattern / Elliott Tool Guided Bar (Docked cleanly above chart)
  if (mode === 'PATTERN_TOOL' && isPatternDrawingTool(drawingTool)) {
    const meta = getPatternToolMeta(drawingTool)!;
    const placedCount = pendingDrawPoints.length;
    const nextIdx = Math.min(meta.pointCount - 1, placedCount);

    return (
      <div
        data-testid="pattern-tool-draw-hud"
        onClick={e => e.stopPropagation()}
        className="shrink-0 w-full bg-slate-50 dark:bg-[#091122] border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-3 py-1.5 space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: meta.defaultColor }}
            />
            <span dir="ltr" className="font-bold text-slate-900 dark:text-white truncate">
              {meta.nameEn}
            </span>
            <span className="text-slate-400 dark:text-slate-500 hidden sm:inline">·</span>
            <span className="text-slate-600 dark:text-slate-400 hidden sm:inline truncate">{meta.nameFa}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onToggleSnap}
              className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] transition-colors whitespace-nowrap ${
                snapToCandleExtreme
                  ? 'bg-cyan-100 border-cyan-300 text-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/45 dark:text-cyan-200 font-semibold'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
              title="چسبندگی آهنربایی به سقف و کف کندل"
            >
              <Magnet className="w-3 h-3" />
              <span className="hidden sm:inline">آهنربا</span>
            </button>

            <button
              type="button"
              onClick={onToggleStayInDrawMode}
              className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] transition-colors whitespace-nowrap ${
                stayInDrawMode
                  ? 'bg-indigo-100 border-indigo-300 text-indigo-800 dark:bg-indigo-500/20 dark:border-indigo-500/45 dark:text-indigo-200 font-semibold'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
              title="باقی ماندن در ابزار پس از تکمیل الگو"
            >
              <Pin className="w-3 h-3" />
              <span className="hidden sm:inline">ادامه</span>
            </button>

            <button
              type="button"
              onClick={onUndoPendingDrawPoint}
              disabled={placedCount === 0}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-[10.5px] disabled:opacity-35 whitespace-nowrap"
              title="حذف آخرین نقطه ثبت‌شده"
            >
              <Undo2 className="w-3 h-3" />
              <span>واگرد</span>
            </button>

            <button
              type="button"
              onClick={onCancelDrawingTool}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10.5px] whitespace-nowrap"
              title="خروج از ابزار (Esc)"
            >
              <X className="w-3 h-3" />
              <span>لغو</span>
            </button>
          </div>
        </div>

        {/* Step-by-Step Vertex Progress Rail */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pt-0.5">
          {meta.pointLabels.map((rawLbl, idx) => {
            const displayLbl = meta.displayLabels ? meta.displayLabels[idx] || `P${idx + 1}` : rawLbl;
            const isDone = idx < placedCount;
            const isNext = idx === nextIdx;
            return (
              <React.Fragment key={`${rawLbl}-${idx}`}>
                <div
                  className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] tabular-nums whitespace-nowrap shrink-0 border transition-colors ${
                    isDone
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/45 dark:text-emerald-300 font-bold'
                      : isNext
                      ? 'bg-cyan-50 border-cyan-400 text-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-400 dark:text-cyan-200 font-bold'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {isDone ? `✓ ${displayLbl}` : isNext ? `▶ ${displayLbl}` : displayLbl}
                </div>
                {idx < meta.pointLabels.length - 1 && (
                  <span className="text-slate-300 dark:text-slate-700 text-[10px] shrink-0">→</span>
                )}
              </React.Fragment>
            );
          })}
          <span className="mr-auto text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap pr-2">
            {placedCount}/{meta.pointCount} نقطه
          </span>
        </div>
      </div>
    );
  }

  // 4. Guided Custom Scenario Drawing Console (DRAW_SCRATCH / ADD_VERTEX)
  if (mode === 'DRAW_SCRATCH' || mode === 'ADD_VERTEX') {
    const activeTemplate =
      SCRATCH_SCENARIO_TEMPLATES.find(t => t.id === activeTemplateId) || SCRATCH_SCENARIO_TEMPLATES[0];
    const verts: WaveVertex[] = activeScenario.vertices;
    const stepLabels = activeTemplate.labels;
    const stepDisplay = activeTemplate.displayLabels || activeTemplate.labels;
    const placedCount = verts.length;
    const isComplete =
      mode === 'DRAW_SCRATCH' &&
      activeTemplate.targetCount !== null &&
      placedCount >= activeTemplate.targetCount;

    if (activeScenario.isLocked) {
      return (
        <div
          data-testid="custom-scenario-draw-hud"
          onClick={e => e.stopPropagation()}
          className="shrink-0 w-full bg-amber-50 dark:bg-amber-950/50 border-b border-amber-300 dark:border-amber-500/40 px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <span className="text-amber-900 dark:text-amber-200 font-semibold truncate">
            سناریوی «{activeScenario.name}» قفل است؛ برای افزودن یا ویرایش نقطه ابتدا قفل را باز کنید.
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onUnlockScenario && (
              <button
                type="button"
                onClick={onUnlockScenario}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold whitespace-nowrap"
              >
                <LockOpen className="w-3 h-3" />
                <span>باز کردن قفل</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelScenarioDraw}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <X className="w-3 h-3" />
              <span>بازگشت</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        data-testid="custom-scenario-draw-hud"
        onClick={e => e.stopPropagation()}
        className="shrink-0 w-full bg-slate-50 dark:bg-[#091122] border-b border-cyan-300 dark:border-cyan-500/35 px-2.5 sm:px-3 py-1.5 space-y-1.5"
      >
        {/* Row 1: Mode Status + Template Selector + Direction + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0 max-w-full overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300 whitespace-nowrap shrink-0">
              {mode === 'DRAW_SCRATCH' ? 'رسم سناریوی جدید' : 'افزودن و ویرایش نقطه'}
            </span>
            {mode === 'DRAW_SCRATCH' && (
              <div className="flex items-center gap-0.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 shrink-0">
                {SCRATCH_SCENARIO_TEMPLATES.map(tpl => {
                  const active = tpl.id === activeTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      data-testid={`scratch-tpl-${tpl.id}`}
                      onClick={() => onSelectTemplate(tpl.id)}
                      title={`${tpl.labelEn} — ${tpl.labelFa}`}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-mono font-bold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-cyan-600 text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900'
                      }`}
                    >
                      {tpl.shortCode}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 flex-wrap shrink-0">
            {onChangeDirection && (
              <button
                type="button"
                onClick={() =>
                  onChangeDirection(activeScenario.direction === 'BULLISH' ? 'BEARISH' : 'BULLISH')
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                  activeScenario.direction === 'BULLISH'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300'
                    : 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-500/15 dark:border-rose-500/40 dark:text-rose-300'
                }`}
                title="تغییر جهت سناریو (صعودی / نزولی)"
              >
                {activeScenario.direction === 'BULLISH' ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                <span>{activeScenario.direction === 'BULLISH' ? 'صعودی' : 'نزولی'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSnap}
              className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] transition-colors whitespace-nowrap ${
                snapToCandleExtreme
                  ? 'bg-cyan-100 border-cyan-300 text-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-500/45 dark:text-cyan-200 font-semibold'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
              title="آهنربای High/Low کندل"
            >
              <Magnet className="w-3 h-3" />
              <span className="hidden sm:inline">آهنربا</span>
            </button>

            {onFitChart && (
              <button
                type="button"
                onClick={onFitChart}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-[10.5px] whitespace-nowrap"
                title="نمایش کل کندل‌ها (Fit)"
              >
                <Maximize className="w-3 h-3" />
                <span className="hidden md:inline">کل چارت</span>
              </button>
            )}

            {mode === 'ADD_VERTEX' && onRelabelScenarioPoints && verts.length >= 2 && (
              <button
                type="button"
                onClick={onRelabelScenarioPoints}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-[10.5px] whitespace-nowrap"
                title="مرتب‌سازی برچسب‌های موج به ترتیب زمانی الگوی فعلی"
              >
                <ListOrdered className="w-3 h-3" />
                <span className="hidden sm:inline">چیدمان برچسب</span>
              </button>
            )}

            <button
              type="button"
              onClick={onUndoScenarioPoint}
              disabled={verts.length === 0}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-[10.5px] disabled:opacity-35 whitespace-nowrap"
              title="حذف آخرین نقطه ثبت‌شده (Ctrl+Z)"
            >
              <Undo2 className="w-3 h-3" />
              <span>واگرد</span>
            </button>

            {mode === 'DRAW_SCRATCH' && onClearScenarioPoints && verts.length > 0 && (
              <button
                type="button"
                onClick={onClearScenarioPoints}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/60 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-200 text-[10.5px] whitespace-nowrap"
                title="پاک کردن تمام نقاط و شروع مجدد رسم"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">پاک‌سازی</span>
              </button>
            )}

            {onFinishAndValidate && verts.length >= 2 && (
              <button
                type="button"
                onClick={onFinishAndValidate}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-bold whitespace-nowrap transition-colors"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>اتمام و ممیزی</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCancelScenarioDraw}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10.5px] whitespace-nowrap"
            >
              <X className="w-3 h-3" />
              <span>پایان رسم</span>
            </button>

            <button
              type="button"
              onClick={() => setCompactHud(v => !v)}
              title={compactHud ? 'نمایش نوار راهنمای نقاط' : 'جمع کردن نوار راهنما'}
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              {compactHud ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Row 2: Live Step-by-Step Vertex Rail (Collapsible) */}
        {!compactHud && (
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
              {mode === 'DRAW_SCRATCH'
                ? stepLabels
                    .slice(0, activeTemplate.targetCount ?? Math.max(6, placedCount + 1))
                    .map((rawLbl, idx) => {
                      const disp = stepDisplay[idx] || rawLbl;
                      const vPlaced = verts[idx];
                      const isDone = Boolean(vPlaced);
                      const isNext = idx === placedCount && !isComplete;
                      return (
                        <React.Fragment key={`step-${rawLbl}-${idx}`}>
                          <div
                            title={vPlaced ? `${disp}: ${vPlaced.price.toLocaleString()}` : `نقطه ${disp}`}
                            className={`px-2 py-0.5 rounded-md font-mono tabular-nums whitespace-nowrap shrink-0 border transition-colors ${
                              isDone
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/45 dark:text-emerald-300 font-bold'
                                : isNext
                                ? 'bg-cyan-50 border-cyan-400 text-cyan-800 dark:bg-cyan-500/20 dark:border-cyan-400 dark:text-cyan-200 font-bold'
                                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {isDone ? `✓ ${disp}` : isNext ? `▶ ${disp}` : disp}
                          </div>
                          {idx < (activeTemplate.targetCount ?? Math.max(6, placedCount + 1)) - 1 && (
                            <span className="text-slate-300 dark:text-slate-700 text-[10px] shrink-0">→</span>
                          )}
                        </React.Fragment>
                      );
                    })
                : verts.map((v, idx) => (
                    <React.Fragment key={`placed-${idx}`}>
                      <span className="px-2 py-0.5 rounded-md font-mono tabular-nums whitespace-nowrap shrink-0 bg-emerald-50 border border-emerald-300 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300 font-bold">
                        {v.label}
                      </span>
                      {idx < verts.length - 1 && <span className="text-slate-300 dark:text-slate-700 text-[10px] shrink-0">→</span>}
                    </React.Fragment>
                  ))}
            </div>

            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {isComplete ? (
                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>الگو تکمیل شد</span>
                </span>
              ) : (
                <span className="font-sans">
                  {mode === 'DRAW_SCRATCH' ? (
                    <>
                      کلیک بعدی:{' '}
                      <strong className="text-cyan-700 dark:text-cyan-300 font-mono">
                        {stepDisplay[placedCount] || `W${placedCount}`}
                      </strong>
                    </>
                  ) : (
                    'روی چارت کلیک کنید یا نقاط را بکشید'
                  )}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
};
