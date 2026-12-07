/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView-Style Guided Custom Scenario & Pattern Drawing HUD
 * Provides one-click Elliott/Pattern template selection, live step-by-step vertex rail,
 * direction switch, magnet snap, undo-last-point, and rule evaluation.
 */

import React from 'react';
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
  CheckCircle2
} from 'lucide-react';
import {
  PatternFamily,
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
  mode: 'DRAW_SCRATCH' | 'ADD_VERTEX' | 'PATTERN_TOOL' | 'NONE';
  activeScenario: WaveScenario;
  activeTemplateId: ScratchScenarioTemplateId;
  onSelectTemplate: (templateId: ScratchScenarioTemplateId) => void;
  onChangeDirection?: (dir: WaveDirection) => void;
  onUndoScenarioPoint: () => void;
  onFinishAndValidate?: () => void;
  onCancelScenarioDraw: () => void;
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
  onFinishAndValidate,
  onCancelScenarioDraw,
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
  // 1. Selected Drawing Quick Action Bar (when user clicks a placed XABCD / Cypher / H&S / Elliott drawing)
  if (mode === 'NONE' && selectedDrawing) {
    const meta = getPatternToolMeta(selectedDrawing.kind);
    const isElliott = isElliottPatternTool(selectedDrawing.kind);

    return (
      <div
        data-testid="selected-drawing-toolbar"
        onClick={e => e.stopPropagation()}
        className="absolute top-2 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-0.75rem)] sm:max-w-[calc(100%-1.5rem)] bg-[#080f1f]/95 backdrop-blur-md border border-slate-700/90 rounded-xl px-2.5 sm:px-3 py-1.5 shadow-2xl flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px]"
      >
        <span className="font-bold text-white whitespace-nowrap">
          {meta ? meta.nameEn : selectedDrawing.kind}
        </span>
        <span className="text-slate-600">·</span>

        <div className="flex items-center gap-1">
          {DRAWING_PALETTE.map(hex => (
            <button
              key={hex}
              type="button"
              onClick={() => onRecolorSelectedDrawing(hex)}
              className={`w-4 h-4 rounded-full border transition-transform ${
                selectedDrawing.color === hex ? 'border-white scale-110' : 'border-white/25 hover:scale-105'
              }`}
              style={{ backgroundColor: hex }}
              title="تغییر رنگ الگو"
            />
          ))}
        </div>

        {isElliott && onConvertSelectedElliottToScenario && (
          <>
            <span className="text-slate-700">|</span>
            <button
              type="button"
              onClick={onConvertSelectedElliottToScenario}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>تبدیل به سناریوی تحلیلی</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onDeleteSelectedDrawing}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/35 text-rose-200 whitespace-nowrap transition-colors"
          title="حذف این الگو"
        >
          <Trash2 className="w-3 h-3" />
          <span>حذف</span>
        </button>

        <button
          type="button"
          onClick={onClearSelectedDrawing}
          className="p-1 text-slate-400 hover:text-white rounded-md"
          title="بستن"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (mode === 'NONE') return null;

  // 2. Active TradingView Pattern / Elliott Tool Guided Bar
  if (mode === 'PATTERN_TOOL' && isPatternDrawingTool(drawingTool)) {
    const meta = getPatternToolMeta(drawingTool)!;
    const placedCount = pendingDrawPoints.length;
    const nextIdx = Math.min(meta.pointCount - 1, placedCount);

    return (
      <div
        data-testid="pattern-tool-draw-hud"
        onClick={e => e.stopPropagation()}
        className="absolute top-2 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-0.75rem)] sm:w-[min(680px,calc(100%-1.5rem))] bg-[#080f1f]/95 backdrop-blur-md border border-slate-700/90 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xl space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: meta.defaultColor }}
            />
            <span dir="ltr" className="font-bold text-white truncate">
              {meta.nameEn}
            </span>
            <span className="text-slate-500 hidden sm:inline">·</span>
            <span className="text-slate-400 hidden sm:inline truncate">{meta.nameFa}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleSnap}
              className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] transition-colors whitespace-nowrap ${
                snapToCandleExtreme
                  ? 'bg-cyan-500/20 border-cyan-500/45 text-cyan-200 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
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
                  ? 'bg-indigo-500/20 border-indigo-500/45 text-indigo-200 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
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
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-[10.5px] disabled:opacity-35 whitespace-nowrap"
              title="حذف آخرین نقطه ثبت‌شده"
            >
              <Undo2 className="w-3 h-3" />
              <span>واگرد</span>
            </button>

            <button
              type="button"
              onClick={onCancelDrawingTool}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10.5px] whitespace-nowrap"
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
                      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300 font-bold'
                      : isNext
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-500'
                  }`}
                >
                  {isDone ? `✓ ${displayLbl}` : isNext ? `▶ ${displayLbl}` : displayLbl}
                </div>
                {idx < meta.pointLabels.length - 1 && (
                  <span className="text-slate-700 text-[10px] shrink-0">→</span>
                )}
              </React.Fragment>
            );
          })}
          <span className="mr-auto text-[10px] font-mono tabular-nums text-slate-400 whitespace-nowrap pr-2">
            {placedCount}/{meta.pointCount} نقطه
          </span>
        </div>
      </div>
    );
  }

  // 3. Guided Custom Scenario Drawing Console (DRAW_SCRATCH / ADD_VERTEX)
  if (mode === 'DRAW_SCRATCH' || mode === 'ADD_VERTEX') {
    const activeTemplate =
      SCRATCH_SCENARIO_TEMPLATES.find(t => t.id === activeTemplateId) || SCRATCH_SCENARIO_TEMPLATES[0];
    const verts: WaveVertex[] = activeScenario.vertices;
    const stepLabels = activeTemplate.labels;
    const stepDisplay = activeTemplate.displayLabels || activeTemplate.labels;
    const placedCount = verts.length;
    const isComplete = activeTemplate.targetCount !== null && placedCount >= activeTemplate.targetCount;

    return (
      <div
        data-testid="custom-scenario-draw-hud"
        onClick={e => e.stopPropagation()}
        className="absolute top-2 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-0.75rem)] sm:w-[min(780px,calc(100%-1.5rem))] bg-[#080f1f]/95 backdrop-blur-md border border-cyan-500/35 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xl space-y-1.5 sm:space-y-2"
      >
        {/* Row 1: Template Chooser + Direction + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Template Selector (Elliott 12345 / ABC / ABCDE / WXY / WXYXZ / Free) */}
          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5 overflow-x-auto scrollbar-none max-w-full">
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
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
                  }`}
                >
                  {tpl.shortCode}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {onChangeDirection && (
              <button
                type="button"
                onClick={() =>
                  onChangeDirection(activeScenario.direction === 'BULLISH' ? 'BEARISH' : 'BULLISH')
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                  activeScenario.direction === 'BULLISH'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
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
                  ? 'bg-cyan-500/20 border-cyan-500/45 text-cyan-200 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
              title="آهنربای High/Low کندل"
            >
              <Magnet className="w-3 h-3" />
              <span className="hidden sm:inline">آهنربا</span>
            </button>

            <button
              type="button"
              onClick={onUndoScenarioPoint}
              disabled={verts.length === 0}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-[10.5px] disabled:opacity-35 whitespace-nowrap"
              title="حذف آخرین نقطه ثبت‌شده (Ctrl+Z)"
            >
              <Undo2 className="w-3 h-3" />
              <span>واگرد نقطه</span>
            </button>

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
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10.5px] whitespace-nowrap"
            >
              <X className="w-3 h-3" />
              <span>پایان رسم</span>
            </button>
          </div>
        </div>

        {/* Row 2: Live Step-by-Step Vertex Rail */}
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {stepLabels.slice(0, activeTemplate.targetCount ?? Math.max(6, placedCount + 1)).map((rawLbl, idx) => {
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
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300 font-bold'
                        : isNext
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-500'
                    }`}
                  >
                    {isDone ? `✓ ${disp}` : isNext ? `▶ ${disp}` : disp}
                  </div>
                  {idx < (activeTemplate.targetCount ?? Math.max(6, placedCount + 1)) - 1 && (
                    <span className="text-slate-700 text-[10px] shrink-0">→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
            {isComplete ? (
              <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>الگو تکمیل شد</span>
              </span>
            ) : (
              <span>
                کلیک بعدی:{' '}
                <strong className="text-cyan-300">
                  {stepDisplay[placedCount] || `W${placedCount}`}
                </strong>
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
