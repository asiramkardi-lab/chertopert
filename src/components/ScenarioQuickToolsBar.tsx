/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ScenarioQuickToolsBar: Ultra-compact single-row bar for per-scenario Analytical Layers
 * (collapsible drawer, off by default) and 1-click Wave Confirmation Report trigger.
 * Keeps scenario lists and fractal trees spacious without vertical header bloat.
 */

import React, { useState } from 'react';
import { ChevronDown, ClipboardCheck, Layers } from 'lucide-react';
import {
  DEFAULT_SCENARIO_OVERLAY_FLAGS,
  ScenarioChartOverlayFlags,
  WaveScenario
} from '../types/elliott';
import type { WaveConfirmationStatus } from '../engine/rulesEngine';

interface ScenarioQuickToolsBarProps {
  scenario: WaveScenario;
  overlayFlags?: ScenarioChartOverlayFlags;
  onToggleScenarioOverlay?: (layer: keyof ScenarioChartOverlayFlags, scenarioId?: string) => void;
  onResetScenarioOverlays?: (scenarioId?: string) => void;
  confirmationScore?: number;
  confirmationStatus?: WaveConfirmationStatus;
  onOpenConfirmationReport: (scenarioId: string) => void;
  reportButtonTestId?: string;
  przRangeText?: string | null;
  tmvRangeText?: string | null;
  className?: string;
}

const LAYER_ITEMS: ReadonlyArray<{
  key: keyof ScenarioChartOverlayFlags;
  label: string;
  activeCls: string;
}> = [
  { key: 'prz', label: 'PRZ', activeCls: 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/45 dark:text-amber-200' },
  { key: 'tmv', label: 'TMV', activeCls: 'bg-sky-50 border-sky-300 text-sky-800 dark:bg-sky-500/15 dark:border-sky-500/45 dark:text-sky-200' },
  { key: 'fibLayers', label: 'فیبو', activeCls: 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/45 dark:text-emerald-200' },
  { key: 'fibTimeZones', label: 'زمان فیبو', activeCls: 'bg-teal-50 border-teal-300 text-teal-800 dark:bg-teal-500/15 dark:border-teal-500/45 dark:text-teal-200' },
  { key: 'targets', label: 'اهداف', activeCls: 'bg-indigo-50 border-indigo-300 text-indigo-800 dark:bg-indigo-500/20 dark:border-indigo-500/45 dark:text-indigo-200' },
  { key: 'expectedPath', label: 'مسیر پیش‌بینی', activeCls: 'bg-cyan-50 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-500/45 dark:text-cyan-200' },
  { key: 'patternGuides', label: 'خطوط الگو', activeCls: 'bg-violet-50 border-violet-300 text-violet-800 dark:bg-violet-500/15 dark:border-violet-500/45 dark:text-violet-200' }
];

export const ScenarioQuickToolsBar: React.FC<ScenarioQuickToolsBarProps> = ({
  scenario,
  overlayFlags = DEFAULT_SCENARIO_OVERLAY_FLAGS,
  onToggleScenarioOverlay,
  onResetScenarioOverlays,
  confirmationScore,
  confirmationStatus,
  onOpenConfirmationReport,
  reportButtonTestId,
  przRangeText,
  tmvRangeText,
  className = ''
}) => {
  const [layersOpen, setLayersOpen] = useState(false);

  const activeLayerCount = Object.values(overlayFlags).filter(Boolean).length;
  const shortScenarioName = scenario.name.split('(')[0].trim();

  const scoreToneCls =
    confirmationStatus === 'CONFIRMED'
      ? 'text-emerald-700 dark:text-emerald-300'
      : confirmationStatus === 'CONDITIONAL'
      ? 'text-amber-700 dark:text-amber-300'
      : confirmationStatus === 'UNCONFIRMED'
      ? 'text-rose-700 dark:text-rose-300'
      : 'text-cyan-700 dark:text-cyan-300';

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Single Compact Action Strip */}
      <div className="flex items-center justify-between gap-1.5">
        {onToggleScenarioOverlay ? (
          <button
            type="button"
            onClick={() => setLayersOpen(prev => !prev)}
            title={`نمایش یا تنظیم لایه‌های تحلیلی اختصاصی «${shortScenarioName}»`}
            className={`min-h-[36px] sm:min-h-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold transition-colors min-w-0 ${
              layersOpen || activeLayerCount > 0
                ? 'bg-cyan-50 dark:bg-slate-900 border-cyan-400 dark:border-cyan-500/40 text-slate-900 dark:text-slate-100'
                : 'bg-slate-50 dark:bg-slate-950/80 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: scenario.color }}
            />
            <Layers className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">لایه‌های «{shortScenarioName}»</span>
            {activeLayerCount > 0 && (
              <span className="font-mono tabular-nums text-[10px] text-cyan-700 dark:text-cyan-300 shrink-0">
                ({activeLayerCount})
              </span>
            )}
            <ChevronDown
              className={`w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                layersOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        ) : (
          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400 min-w-0 truncate">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: scenario.color }}
            />
            <span className="truncate">{shortScenarioName}</span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {activeLayerCount > 0 && onResetScenarioOverlays && !layersOpen && (
            <button
              type="button"
              onClick={() => onResetScenarioOverlays(scenario.id)}
              title="خاموش کردن لایه‌های فعال این سناریو"
              className="min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-1 rounded-lg bg-rose-50 dark:bg-slate-950 border border-rose-200 dark:border-slate-800 hover:border-rose-400 dark:hover:border-rose-500/40 text-[10px] text-rose-700 dark:text-rose-300 whitespace-nowrap transition-colors"
            >
              خاموش
            </button>
          )}

          <button
            type="button"
            data-testid={reportButtonTestId}
            onClick={() => onOpenConfirmationReport(scenario.id)}
            title={`مشاهده گزارش جامع تأییدیه «${shortScenarioName}»`}
            className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-600/15 dark:hover:bg-indigo-600/30 border border-indigo-300 dark:border-indigo-500/40 text-indigo-900 dark:text-indigo-100 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
          >
            <ClipboardCheck className="w-3 h-3 text-indigo-600 dark:text-cyan-400 shrink-0" />
            <span>گزارش تأییدیه</span>
            {typeof confirmationScore === 'number' && (
              <span className={`font-mono tabular-nums text-[10px] font-bold ${scoreToneCls}`}>
                {confirmationScore}٪
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Layer Controls Drawer (Hidden by default to preserve sidebar scroll space) */}
      {layersOpen && onToggleScenarioOverlay && (
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/95 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="truncate">لایه‌های «{shortScenarioName}» (پیش‌فرض خاموش)</span>
            {activeLayerCount > 0 && onResetScenarioOverlays && (
              <button
                type="button"
                onClick={() => onResetScenarioOverlays(scenario.id)}
                className="text-rose-600 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200 font-semibold whitespace-nowrap shrink-0"
              >
                خاموش همه
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1">
            {LAYER_ITEMS.map(item => {
              const isOn = Boolean(overlayFlags[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onToggleScenarioOverlay(item.key, scenario.id)}
                  className={`min-h-[36px] sm:min-h-0 flex items-center justify-center px-1.5 py-1 rounded-md border text-[10px] font-semibold whitespace-nowrap transition-colors ${
                    isOn
                      ? item.activeCls
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {(przRangeText || tmvRangeText) && (
            <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {przRangeText && <span className="truncate text-amber-700 dark:text-amber-300/90">PRZ: {przRangeText}</span>}
              {tmvRangeText && <span className="truncate text-sky-700 dark:text-sky-300/90">TMV: {tmvRangeText}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
