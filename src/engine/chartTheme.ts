/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ChartStudio Graphical Theme Management System
 * Allows independent color and opacity customization for:
 * 1. Price Action (Candles, Wicks, Background, Grid)
 * 2. Elliott Waves (Motive, Corrective, X-Waves, Vertex Badges)
 * 3. Analytical Layers (PRZ, TMV, Fibonacci, Targets/Invalidation, Expected Path, Pattern Guides)
 */

export type ChartThemePresetId =
  | 'minimal-dark'
  | 'wave-focus'
  | 'trading-classic'
  | 'soft-ice'
  | 'daylight-clean'
  | 'custom';

export interface ChartPriceActionTheme {
  backgroundColor: string;
  gridColor: string;
  gridOpacity: number;
  bullCandleColor: string;
  bearCandleColor: string;
  wickMode: 'MATCH_CANDLE' | 'NEUTRAL';
  neutralWickColor: string;
  lineColor: string;
  candleOpacity: number;
}

export interface ChartElliottWavesTheme {
  colorMode: 'SCENARIO' | 'CUSTOM';
  motiveColor: string;
  correctiveColor: string;
  xWaveColor: string;
  vertexBgColor: string;
  vertexTextColor: string;
  strokeWidthOffset: number;
}

export interface ChartAnalyticalLayersTheme {
  przColor: string;
  tmvColor: string;
  fibColor: string;
  targetColor: string;
  invalidationColor: string;
  expectedPathBullColor: string;
  expectedPathBearColor: string;
  patternGuideColor: string;
  layerOpacity: number;
}

export interface ChartStudioTheme {
  presetId: ChartThemePresetId;
  priceAction: ChartPriceActionTheme;
  elliottWaves: ChartElliottWavesTheme;
  analyticalLayers: ChartAnalyticalLayersTheme;
}

export interface ChartThemePresetMeta {
  id: Exclude<ChartThemePresetId, 'custom'>;
  nameFa: string;
  descriptionFa: string;
  theme: ChartStudioTheme;
}

export const CHART_THEME_STORAGE_KEY = 'fei_chart_studio_theme_v1';

export const CHART_THEME_PRESETS: ChartThemePresetMeta[] = [
  {
    id: 'minimal-dark',
    nameFa: 'تیره مینیمال',
    descriptionFa: 'تعادل استاندارد کندل‌ها و امواج با کمترین شلوغی',
    theme: {
      presetId: 'minimal-dark',
      priceAction: {
        backgroundColor: '#080d1a',
        gridColor: '#1e293b',
        gridOpacity: 0.22,
        bullCandleColor: '#10b981',
        bearCandleColor: '#f43f5e',
        wickMode: 'MATCH_CANDLE',
        neutralWickColor: '#64748b',
        lineColor: '#22d3ee',
        candleOpacity: 0.9
      },
      elliottWaves: {
        colorMode: 'SCENARIO',
        motiveColor: '#38bdf8',
        correctiveColor: '#f59e0b',
        xWaveColor: '#c084fc',
        vertexBgColor: '#080e1c',
        vertexTextColor: '#ffffff',
        strokeWidthOffset: 0
      },
      analyticalLayers: {
        przColor: '#fbbf24',
        tmvColor: '#38bdf8',
        fibColor: '#10b981',
        targetColor: '#38bdf8',
        invalidationColor: '#f43f5e',
        expectedPathBullColor: '#22d3ee',
        expectedPathBearColor: '#f472b6',
        patternGuideColor: '#a78bfa',
        layerOpacity: 0.88
      }
    }
  },
  {
    id: 'wave-focus',
    nameFa: 'فوکوس موج (کم‌نویز)',
    descriptionFa: 'کندل‌های کم‌رنگ و پس‌زمینه عمیق برای وضوح حداکثری امواج',
    theme: {
      presetId: 'wave-focus',
      priceAction: {
        backgroundColor: '#060913',
        gridColor: '#1e293b',
        gridOpacity: 0.1,
        bullCandleColor: '#3b6e66',
        bearCandleColor: '#7a4552',
        wickMode: 'NEUTRAL',
        neutralWickColor: '#475569',
        lineColor: '#38bdf8',
        candleOpacity: 0.55
      },
      elliottWaves: {
        colorMode: 'CUSTOM',
        motiveColor: '#22d3ee',
        correctiveColor: '#fbbf24',
        xWaveColor: '#c084fc',
        vertexBgColor: '#050814',
        vertexTextColor: '#f8fafc',
        strokeWidthOffset: 0.6
      },
      analyticalLayers: {
        przColor: '#f59e0b',
        tmvColor: '#38bdf8',
        fibColor: '#34d399',
        targetColor: '#38bdf8',
        invalidationColor: '#fb7185',
        expectedPathBullColor: '#22d3ee',
        expectedPathBearColor: '#f472b6',
        patternGuideColor: '#c084fc',
        layerOpacity: 0.8
      }
    }
  },
  {
    id: 'trading-classic',
    nameFa: 'کلاسیک تریدینگ',
    descriptionFa: 'پالت استاندارد تریدینگ‌ویو با تفکیک واضح امواج انگیزشی و اصلاحی',
    theme: {
      presetId: 'trading-classic',
      priceAction: {
        backgroundColor: '#131722',
        gridColor: '#2a2e39',
        gridOpacity: 0.28,
        bullCandleColor: '#089981',
        bearCandleColor: '#f23645',
        wickMode: 'MATCH_CANDLE',
        neutralWickColor: '#787b86',
        lineColor: '#2962ff',
        candleOpacity: 0.95
      },
      elliottWaves: {
        colorMode: 'CUSTOM',
        motiveColor: '#2962ff',
        correctiveColor: '#ff9800',
        xWaveColor: '#ab47bc',
        vertexBgColor: '#131722',
        vertexTextColor: '#ffffff',
        strokeWidthOffset: 0.2
      },
      analyticalLayers: {
        przColor: '#ff9800',
        tmvColor: '#2962ff',
        fibColor: '#089981',
        targetColor: '#00bcd4',
        invalidationColor: '#f23645',
        expectedPathBullColor: '#00bcd4',
        expectedPathBearColor: '#ef5350',
        patternGuideColor: '#ab47bc',
        layerOpacity: 0.9
      }
    }
  },
  {
    id: 'soft-ice',
    nameFa: 'ملایم شبانه',
    descriptionFa: 'رنگ‌های ملایم و چشم‌نواز برای تحلیل طولانی‌مدت',
    theme: {
      presetId: 'soft-ice',
      priceAction: {
        backgroundColor: '#0b1220',
        gridColor: '#334155',
        gridOpacity: 0.16,
        bullCandleColor: '#2dd4bf',
        bearCandleColor: '#fb7185',
        wickMode: 'NEUTRAL',
        neutralWickColor: '#64748b',
        lineColor: '#60a5fa',
        candleOpacity: 0.78
      },
      elliottWaves: {
        colorMode: 'SCENARIO',
        motiveColor: '#60a5fa',
        correctiveColor: '#fbbf24',
        xWaveColor: '#a78bfa',
        vertexBgColor: '#0f172a',
        vertexTextColor: '#e2e8f0',
        strokeWidthOffset: 0
      },
      analyticalLayers: {
        przColor: '#fcd34d',
        tmvColor: '#7dd3fc',
        fibColor: '#5eead4',
        targetColor: '#60a5fa',
        invalidationColor: '#fda4af',
        expectedPathBullColor: '#7dd3fc',
        expectedPathBearColor: '#f9a8d4',
        patternGuideColor: '#c4b5fd',
        layerOpacity: 0.82
      }
    }
  },
  {
    id: 'daylight-clean',
    nameFa: 'روز روشن',
    descriptionFa: 'تم روشن حرفه‌ای با کنتراست بالا برای محیط‌های پرنور',
    theme: {
      presetId: 'daylight-clean',
      priceAction: {
        backgroundColor: '#ffffff',
        gridColor: '#cbd5e1',
        gridOpacity: 0.55,
        bullCandleColor: '#059669',
        bearCandleColor: '#e11d48',
        wickMode: 'MATCH_CANDLE',
        neutralWickColor: '#64748b',
        lineColor: '#0284c7',
        candleOpacity: 0.94
      },
      elliottWaves: {
        colorMode: 'CUSTOM',
        motiveColor: '#0284c7',
        correctiveColor: '#d97706',
        xWaveColor: '#7c3aed',
        vertexBgColor: '#ffffff',
        vertexTextColor: '#0f172a',
        strokeWidthOffset: 0.2
      },
      analyticalLayers: {
        przColor: '#d97706',
        tmvColor: '#0284c7',
        fibColor: '#059669',
        targetColor: '#0284c7',
        invalidationColor: '#e11d48',
        expectedPathBullColor: '#0284c7',
        expectedPathBearColor: '#db2777',
        patternGuideColor: '#7c3aed',
        layerOpacity: 0.88
      }
    }
  }
];

export const DEFAULT_CHART_THEME: ChartStudioTheme = cloneTheme(CHART_THEME_PRESETS[0].theme);

export function cloneTheme(theme: ChartStudioTheme): ChartStudioTheme {
  return {
    presetId: theme.presetId,
    priceAction: { ...theme.priceAction },
    elliottWaves: { ...theme.elliottWaves },
    analyticalLayers: { ...theme.analyticalLayers }
  };
}

export function getPresetTheme(presetId: Exclude<ChartThemePresetId, 'custom'>): ChartStudioTheme {
  const found = CHART_THEME_PRESETS.find(p => p.id === presetId) || CHART_THEME_PRESETS[0];
  return cloneTheme(found.theme);
}

export function hexToRgba(hex: string, alpha = 1): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const raw = (hex || '').trim().replace('#', '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return `rgba(148, 163, 184, ${clamped})`;
}

export function isLightHexColor(hex: string): boolean {
  const raw = (hex || '').trim().replace('#', '');
  let r = 0;
  let g = 0;
  let b = 0;
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    r = parseInt(raw[0] + raw[0], 16);
    g = parseInt(raw[1] + raw[1], 16);
    b = parseInt(raw[2] + raw[2], 16);
  } else if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
  } else {
    return false;
  }
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function validHex(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) return trimmed;
  return fallback;
}

export function normalizeChartTheme(raw: unknown): ChartStudioTheme {
  const base = cloneTheme(DEFAULT_CHART_THEME);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<ChartStudioTheme>;
  const pa = (obj.priceAction || {}) as Partial<ChartPriceActionTheme>;
  const ew = (obj.elliottWaves || {}) as Partial<ChartElliottWavesTheme>;
  const al = (obj.analyticalLayers || {}) as Partial<ChartAnalyticalLayersTheme>;

  const presetId: ChartThemePresetId =
    obj.presetId === 'minimal-dark' ||
    obj.presetId === 'wave-focus' ||
    obj.presetId === 'trading-classic' ||
    obj.presetId === 'soft-ice' ||
    obj.presetId === 'daylight-clean' ||
    obj.presetId === 'custom'
      ? obj.presetId
      : 'minimal-dark';

  return {
    presetId,
    priceAction: {
      backgroundColor: validHex(pa.backgroundColor, base.priceAction.backgroundColor),
      gridColor: validHex(pa.gridColor, base.priceAction.gridColor),
      gridOpacity: clampNum(pa.gridOpacity, 0, 0.8, base.priceAction.gridOpacity),
      bullCandleColor: validHex(pa.bullCandleColor, base.priceAction.bullCandleColor),
      bearCandleColor: validHex(pa.bearCandleColor, base.priceAction.bearCandleColor),
      wickMode: pa.wickMode === 'NEUTRAL' ? 'NEUTRAL' : 'MATCH_CANDLE',
      neutralWickColor: validHex(pa.neutralWickColor, base.priceAction.neutralWickColor),
      lineColor: validHex(pa.lineColor, base.priceAction.lineColor),
      candleOpacity: clampNum(pa.candleOpacity, 0.25, 1, base.priceAction.candleOpacity)
    },
    elliottWaves: {
      colorMode: ew.colorMode === 'CUSTOM' ? 'CUSTOM' : 'SCENARIO',
      motiveColor: validHex(ew.motiveColor, base.elliottWaves.motiveColor),
      correctiveColor: validHex(ew.correctiveColor, base.elliottWaves.correctiveColor),
      xWaveColor: validHex(ew.xWaveColor, base.elliottWaves.xWaveColor),
      vertexBgColor: validHex(ew.vertexBgColor, base.elliottWaves.vertexBgColor),
      vertexTextColor: validHex(ew.vertexTextColor, base.elliottWaves.vertexTextColor),
      strokeWidthOffset: clampNum(ew.strokeWidthOffset, -0.5, 1.5, base.elliottWaves.strokeWidthOffset)
    },
    analyticalLayers: {
      przColor: validHex(al.przColor, base.analyticalLayers.przColor),
      tmvColor: validHex(al.tmvColor, base.analyticalLayers.tmvColor),
      fibColor: validHex(al.fibColor, base.analyticalLayers.fibColor),
      targetColor: validHex(al.targetColor, base.analyticalLayers.targetColor),
      invalidationColor: validHex(al.invalidationColor, base.analyticalLayers.invalidationColor),
      expectedPathBullColor: validHex(al.expectedPathBullColor, base.analyticalLayers.expectedPathBullColor),
      expectedPathBearColor: validHex(al.expectedPathBearColor, base.analyticalLayers.expectedPathBearColor),
      patternGuideColor: validHex(al.patternGuideColor, base.analyticalLayers.patternGuideColor),
      layerOpacity: clampNum(al.layerOpacity, 0.3, 1, base.analyticalLayers.layerOpacity)
    }
  };
}

export function loadChartTheme(): ChartStudioTheme {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneTheme(DEFAULT_CHART_THEME);
  }
  try {
    const raw = window.localStorage.getItem(CHART_THEME_STORAGE_KEY);
    if (!raw) return cloneTheme(DEFAULT_CHART_THEME);
    return normalizeChartTheme(JSON.parse(raw));
  } catch {
    return cloneTheme(DEFAULT_CHART_THEME);
  }
}

export function saveChartTheme(theme: ChartStudioTheme): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(CHART_THEME_STORAGE_KEY, JSON.stringify(normalizeChartTheme(theme)));
    return true;
  } catch {
    return false;
  }
}

export function resetChartTheme(): ChartStudioTheme {
  const def = cloneTheme(DEFAULT_CHART_THEME);
  saveChartTheme(def);
  return def;
}
