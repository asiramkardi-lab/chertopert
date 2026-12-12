/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ChartStudio Graphical Theme Manager Popover
 * Provides independent color & opacity controls for Price Action, Elliott Waves,
 * and Analytical Layers so users can reduce visual clutter at will.
 */

import React, { useState } from 'react';
import {
  CHART_THEME_PRESETS,
  ChartStudioTheme,
  ChartThemePresetId,
  getPresetTheme,
  resetChartTheme
} from '../engine/chartTheme';
import { Palette, RotateCcw, X } from 'lucide-react';

type ThemeSectionTab = 'PRICE_ACTION' | 'ELLIOTT_WAVES' | 'ANALYTICAL_LAYERS';

interface ChartThemeManagerPopoverProps {
  theme: ChartStudioTheme;
  onChangeTheme: (next: ChartStudioTheme) => void;
  onClose: () => void;
}

interface ColorControlRowProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

const ColorControlRow: React.FC<ColorControlRowProps> = ({ label, value, onChange }) => (
  <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer">
    <span className="text-[11px] text-slate-800 dark:text-slate-200 truncate">{label}</span>
    <span className="flex items-center gap-1.5 shrink-0">
      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase tabular-nums">{value}</span>
      <input
        type="color"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-6 h-5 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer p-0"
      />
    </span>
  </label>
);

export const ChartThemeManagerPopover: React.FC<ChartThemeManagerPopoverProps> = ({
  theme,
  onChangeTheme,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<ThemeSectionTab>('PRICE_ACTION');

  const updatePriceAction = (patch: Partial<ChartStudioTheme['priceAction']>) => {
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      priceAction: { ...theme.priceAction, ...patch }
    });
  };

  const updateElliottWaves = (patch: Partial<ChartStudioTheme['elliottWaves']>) => {
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      elliottWaves: { ...theme.elliottWaves, ...patch }
    });
  };

  const updateAnalyticalLayers = (patch: Partial<ChartStudioTheme['analyticalLayers']>) => {
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      analyticalLayers: { ...theme.analyticalLayers, ...patch }
    });
  };

  const handleSelectPreset = (id: Exclude<ChartThemePresetId, 'custom'>) => {
    onChangeTheme(getPresetTheme(id));
  };

  const handleResetDefault = () => {
    onChangeTheme(resetChartTheme());
  };

  return (
    <>
      <div
        onClick={onClose}
        className="sm:hidden fixed inset-0 z-[55] bg-slate-900/45 dark:bg-slate-950/65 backdrop-blur-sm fei-audit-backdrop-in"
      />
      <div
        data-testid="chart-theme-manager-popover"
        onClick={e => e.stopPropagation()}
        className="fixed inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl pb-safe fei-sheet-up z-[60] sm:pb-0 sm:inset-x-auto sm:bottom-auto sm:absolute sm:left-0 sm:top-full sm:mt-1.5 sm:w-[340px] sm:max-w-[calc(100vw-1rem)] sm:max-h-[min(460px,68vh)] sm:rounded-xl sm:z-50 sm:fei-menu-drawer-enter flex flex-col fei-menu-glass border border-slate-200/80 dark:border-slate-700/80 overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 shrink-0" />
        {/* Header */}
        <div className="px-3 py-2.5 sm:py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
            <Palette className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span>مدیریت تم گرافیکی چارت</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleResetDefault}
              title="بازگشت به تم پیش‌فرض"
              className="min-h-[34px] sm:min-h-0 flex items-center gap-1 px-2 sm:px-1.5 py-1 sm:py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-[10.5px] sm:text-[10px] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>پیش‌فرض</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors"
              title="بستن"
            >
              <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        </div>

      {/* Presets Strip */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800/80 space-y-1.5 shrink-0">
        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">پریست‌های آماده کاهش شلوغی بصری</span>
        <div className="grid grid-cols-2 gap-1.5">
          {CHART_THEME_PRESETS.map(preset => {
            const isSelected = theme.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`theme-preset-${preset.id}`}
                onClick={() => handleSelectPreset(preset.id)}
                title={preset.descriptionFa}
                className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border text-[10.5px] transition-colors text-right ${
                  isSelected
                    ? 'bg-cyan-50 dark:bg-cyan-500/15 border-cyan-500/60 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200 font-semibold'
                    : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="truncate">{preset.nameFa}</span>
                <span className="flex items-center gap-0.5 shrink-0">
                  <span
                    className="w-2 h-2 rounded-sm border border-slate-300 dark:border-slate-700"
                    style={{ backgroundColor: preset.theme.priceAction.bullCandleColor }}
                  />
                  <span
                    className="w-2 h-2 rounded-sm border border-slate-300 dark:border-slate-700"
                    style={{ backgroundColor: preset.theme.elliottWaves.motiveColor }}
                  />
                  <span
                    className="w-2 h-2 rounded-sm border border-slate-300 dark:border-slate-700"
                    style={{ backgroundColor: preset.theme.analyticalLayers.przColor }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Segmented Section Tabs */}
      <div className="px-3 pt-2 shrink-0">
        <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 text-[10.5px]">
          <button
            type="button"
            data-testid="theme-tab-price-action"
            onClick={() => setActiveTab('PRICE_ACTION')}
            className={`py-1 px-1.5 rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'PRICE_ACTION'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            پرایس‌اکشن
          </button>
          <button
            type="button"
            data-testid="theme-tab-elliott-waves"
            onClick={() => setActiveTab('ELLIOTT_WAVES')}
            className={`py-1 px-1.5 rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'ELLIOTT_WAVES'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            امواج الیوت
          </button>
          <button
            type="button"
            data-testid="theme-tab-analytical-layers"
            onClick={() => setActiveTab('ANALYTICAL_LAYERS')}
            className={`py-1 px-1.5 rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'ANALYTICAL_LAYERS'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            لایه‌های تحلیلی
          </button>
        </div>
      </div>

      {/* Section Controls */}
      <div className="p-3 overflow-y-auto space-y-2 text-[11px]">
        {activeTab === 'PRICE_ACTION' && (
          <div className="space-y-1.5">
            <ColorControlRow
              label="پس‌زمینه چارت"
              value={theme.priceAction.backgroundColor}
              onChange={v => updatePriceAction({ backgroundColor: v })}
            />
            <ColorControlRow
              label="کندل صعودی"
              value={theme.priceAction.bullCandleColor}
              onChange={v => updatePriceAction({ bullCandleColor: v })}
            />
            <ColorControlRow
              label="کندل نزولی"
              value={theme.priceAction.bearCandleColor}
              onChange={v => updatePriceAction({ bearCandleColor: v })}
            />
            <ColorControlRow
              label="رنگ خطی / مساحتی"
              value={theme.priceAction.lineColor}
              onChange={v => updatePriceAction({ lineColor: v })}
            />
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-800 dark:text-slate-200">رنگ شدوها (Wicks)</span>
                <div className="flex items-center bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-md p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => updatePriceAction({ wickMode: 'MATCH_CANDLE' })}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      theme.priceAction.wickMode === 'MATCH_CANDLE'
                        ? 'bg-cyan-600 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    هم‌رنگ کندل
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePriceAction({ wickMode: 'NEUTRAL' })}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      theme.priceAction.wickMode === 'NEUTRAL'
                        ? 'bg-cyan-600 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    خنثی
                  </button>
                </div>
              </div>
              {theme.priceAction.wickMode === 'NEUTRAL' && (
                <ColorControlRow
                  label="رنگ شدو خنثی"
                  value={theme.priceAction.neutralWickColor}
                  onChange={v => updatePriceAction({ neutralWickColor: v })}
                />
              )}
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-slate-700 dark:text-slate-300">شفافیت کندل‌ها (کم‌نویز کردن قیمت)</span>
                <span className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                  {Math.round(theme.priceAction.candleOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                step={5}
                value={Math.round(theme.priceAction.candleOpacity * 100)}
                onChange={e => updatePriceAction({ candleOpacity: Number(e.target.value) / 100 })}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-slate-700 dark:text-slate-300">وضوح خطوط شبکه (Grid)</span>
                <span className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                  {Math.round(theme.priceAction.gridOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={4}
                value={Math.round(theme.priceAction.gridOpacity * 100)}
                onChange={e => updatePriceAction({ gridOpacity: Number(e.target.value) / 100 })}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>
            <ColorControlRow
              label="رنگ خطوط شبکه"
              value={theme.priceAction.gridColor}
              onChange={v => updatePriceAction({ gridColor: v })}
            />
          </div>
        )}

        {activeTab === 'ELLIOTT_WAVES' && (
          <div className="space-y-1.5">
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-800 dark:text-slate-200">منبع رنگ امواج اصلی</span>
              <div className="flex items-center bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-md p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => updateElliottWaves({ colorMode: 'SCENARIO' })}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    theme.elliottWaves.colorMode === 'SCENARIO'
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  رنگ سناریو
                </button>
                <button
                  type="button"
                  onClick={() => updateElliottWaves({ colorMode: 'CUSTOM' })}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    theme.elliottWaves.colorMode === 'CUSTOM'
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  رنگ یکدست تم
                </button>
              </div>
            </div>
            {theme.elliottWaves.colorMode === 'CUSTOM' && (
              <ColorControlRow
                label="امواج انگیزشی / اصلی"
                value={theme.elliottWaves.motiveColor}
                onChange={v => updateElliottWaves({ motiveColor: v })}
              />
            )}
            <ColorControlRow
              label="گام‌های اصلاحی (توالی موجی)"
              value={theme.elliottWaves.correctiveColor}
              onChange={v => updateElliottWaves({ correctiveColor: v })}
            />
            <ColorControlRow
              label="موج رابط (X-Wave)"
              value={theme.elliottWaves.xWaveColor}
              onChange={v => updateElliottWaves({ xWaveColor: v })}
            />
            <ColorControlRow
              label="پس‌زمینه برچسب رئوس"
              value={theme.elliottWaves.vertexBgColor}
              onChange={v => updateElliottWaves({ vertexBgColor: v })}
            />
            <ColorControlRow
              label="متن برچسب رئوس"
              value={theme.elliottWaves.vertexTextColor}
              onChange={v => updateElliottWaves({ vertexTextColor: v })}
            />
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-slate-700 dark:text-slate-300">ضخامت خطوط موج</span>
                <span className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                  {theme.elliottWaves.strokeWidthOffset >= 0 ? `+${theme.elliottWaves.strokeWidthOffset}` : theme.elliottWaves.strokeWidthOffset}
                </span>
              </div>
              <input
                type="range"
                min={-0.5}
                max={1.5}
                step={0.25}
                value={theme.elliottWaves.strokeWidthOffset}
                onChange={e => updateElliottWaves({ strokeWidthOffset: Number(e.target.value) })}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>
          </div>
        )}

        {activeTab === 'ANALYTICAL_LAYERS' && (
          <div className="space-y-1.5">
            <ColorControlRow
              label="ناحیه بازگشتی (PRZ)"
              value={theme.analyticalLayers.przColor}
              onChange={v => updateAnalyticalLayers({ przColor: v })}
            />
            <ColorControlRow
              label="محدوده هدف (TMV)"
              value={theme.analyticalLayers.tmvColor}
              onChange={v => updateAnalyticalLayers({ tmvColor: v })}
            />
            <ColorControlRow
              label="لایه‌های فیبوناچی"
              value={theme.analyticalLayers.fibColor}
              onChange={v => updateAnalyticalLayers({ fibColor: v })}
            />
            <ColorControlRow
              label="خطوط اهداف (Targets)"
              value={theme.analyticalLayers.targetColor}
              onChange={v => updateAnalyticalLayers({ targetColor: v })}
            />
            <ColorControlRow
              label="سطح ابطال (Invalidation)"
              value={theme.analyticalLayers.invalidationColor}
              onChange={v => updateAnalyticalLayers({ invalidationColor: v })}
            />
            <ColorControlRow
              label="خطوط راهنمای الگو"
              value={theme.analyticalLayers.patternGuideColor}
              onChange={v => updateAnalyticalLayers({ patternGuideColor: v })}
            />
            <ColorControlRow
              label="مسیر پیش‌بینی صعودی"
              value={theme.analyticalLayers.expectedPathBullColor}
              onChange={v => updateAnalyticalLayers({ expectedPathBullColor: v })}
            />
            <ColorControlRow
              label="مسیر پیش‌بینی نزولی"
              value={theme.analyticalLayers.expectedPathBearColor}
              onChange={v => updateAnalyticalLayers({ expectedPathBearColor: v })}
            />
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-slate-700 dark:text-slate-300">شفافیت کل لایه‌های تحلیلی</span>
                <span className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                  {Math.round(theme.analyticalLayers.layerOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={35}
                max={100}
                step={5}
                value={Math.round(theme.analyticalLayers.layerOpacity * 100)}
                onChange={e => updateAnalyticalLayers({ layerOpacity: Number(e.target.value) / 100 })}
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  );
};
