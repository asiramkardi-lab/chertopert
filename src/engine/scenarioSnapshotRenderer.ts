/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * High-Resolution Elliott Wave Scenario Chart Snapshot Renderer
 * Renders crisp 16:9 PNG chart images for any WaveScenario (active, background,
 * sub-wave, or wizard macro) directly on HTML5 Canvas 2D with an SVG fallback
 * for non-DOM environments.
 */

import { Candle, WaveScenario } from '../types/elliott';
import { PATTERN_LABELS_FA } from './rulesEngine';

export type SnapshotTheme = 'dark' | 'light';

export interface ScenarioSnapshotInput {
  scenario: WaveScenario;
  candles: Candle[];
  symbol: string;
  assetName?: string;
  timeframe: string;
  theme?: SnapshotTheme;
  width?: number;
  height?: number;
  includeTargets?: boolean;
  includeInvalidation?: boolean;
}

export interface RenderedScenarioSnapshot {
  dataUrl: string;
  mimeType: 'image/png' | 'image/svg+xml';
  width: number;
  height: number;
  byteSize: number;
}

function formatAxisPrice(price: number): string {
  if (!Number.isFinite(price)) return '—';
  const abs = Math.abs(price);
  if (abs >= 10000) return Math.round(price).toLocaleString('en-US');
  if (abs >= 100) return price.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (abs >= 1) return price.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return price.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

function formatShortDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  try {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  } catch {
    return '';
  }
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const payload = dataUrl.slice(commaIdx + 1);
  if (dataUrl.includes(';base64,')) {
    return Math.floor((payload.length * 3) / 4);
  }
  return payload.length;
}

function resolveVertexIndex(
  vertex: WaveScenario['vertices'][number],
  candles: Candle[]
): number {
  if (candles.length === 0) return 0;
  if (
    typeof vertex.candleIndex === 'number' &&
    vertex.candleIndex >= 0 &&
    vertex.candleIndex < candles.length
  ) {
    return vertex.candleIndex;
  }
  if (typeof vertex.timestamp === 'number' && vertex.timestamp > 0) {
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < candles.length; i += 1) {
      const diff = Math.abs(candles[i].timestamp - vertex.timestamp);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
  return 0;
}

function computeVisibleWindow(
  candles: Candle[],
  scenario: WaveScenario
): { startIdx: number; endIdx: number } {
  const total = candles.length;
  if (total === 0) return { startIdx: 0, endIdx: 0 };

  const indices = (scenario.vertices || [])
    .map(v => resolveVertexIndex(v, candles))
    .filter(idx => Number.isFinite(idx));

  if (indices.length === 0) {
    const startIdx = Math.max(0, total - 120);
    return { startIdx, endIdx: total - 1 };
  }

  const minV = Math.min(...indices);
  const maxV = Math.max(...indices);
  const span = Math.max(24, maxV - minV);
  const leftPad = Math.max(8, Math.round(span * 0.14));
  const rightPad = Math.max(12, Math.round(span * 0.18));

  const startIdx = Math.max(0, minV - leftPad);
  const endIdx = Math.min(total - 1, maxV + rightPad);
  return { startIdx, endIdx: Math.max(startIdx, endIdx) };
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildFallbackSvgSnapshot(input: ScenarioSnapshotInput): RenderedScenarioSnapshot {
  const width = input.width ?? 1440;
  const height = input.height ?? 810;
  const isDark = (input.theme ?? 'dark') === 'dark';
  const bg = isDark ? '#070b14' : '#ffffff';
  const panelBg = isDark ? '#0d1526' : '#f8fafc';
  const border = isDark ? '#1e293b' : '#e2e8f0';
  const textMain = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
  const bullColor = isDark ? '#10b981' : '#059669';
  const bearColor = isDark ? '#f43f5e' : '#e11d48';
  const waveColor = input.scenario.color || '#38bdf8';

  const padTop = 76;
  const padBottom = 46;
  const padLeft = 28;
  const padRight = 96;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const candles = input.candles || [];
  const { startIdx, endIdx } = computeVisibleWindow(candles, input.scenario);
  const slice = candles.slice(startIdx, endIdx + 1);
  const vertices = (input.scenario.vertices || []).map(v => ({
    ...v,
    resolvedIdx: resolveVertexIndex(v, candles)
  }));

  let minP = Infinity;
  let maxP = -Infinity;
  slice.forEach(c => {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  });
  vertices.forEach(v => {
    if (v.price < minP) minP = v.price;
    if (v.price > maxP) maxP = v.price;
  });
  if (!Number.isFinite(minP) || !Number.isFinite(maxP) || minP === maxP) {
    minP = 0;
    maxP = 100;
  }
  const margin = (maxP - minP) * 0.1;
  minP -= margin;
  maxP += margin;

  const count = Math.max(1, slice.length);
  const xForGlobalIdx = (idx: number) =>
    padLeft + ((idx - startIdx + 0.5) / Math.max(1, count)) * plotW;
  const yForPrice = (p: number) => padTop + ((maxP - p) / (maxP - minP)) * plotH;

  const candleWidth = Math.max(2, Math.min(10, (plotW / count) * 0.62));
  const candlesSvg = slice
    .map((c, i) => {
      const x = xForGlobalIdx(startIdx + i);
      const isUp = c.close >= c.open;
      const color = isUp ? bullColor : bearColor;
      const yHigh = yForPrice(c.high);
      const yLow = yForPrice(c.low);
      const yOpen = yForPrice(c.open);
      const yClose = yForPrice(c.close);
      const bodyTop = Math.min(yOpen, yClose);
      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
      return `<line x1="${x.toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${color}" stroke-width="1.2" opacity="0.85"/><rect x="${(x - candleWidth / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${candleWidth.toFixed(1)}" height="${bodyH.toFixed(1)}" fill="${color}" rx="1"/>`;
    })
    .join('');

  const polyPoints = vertices
    .map(v => `${xForGlobalIdx(v.resolvedIdx).toFixed(1)},${yForPrice(v.price).toFixed(1)}`)
    .join(' ');

  const vertexSvg = vertices
    .map((v, i) => {
      const vx = xForGlobalIdx(v.resolvedIdx);
      const vy = yForPrice(v.price);
      const prev = vertices[i - 1];
      const next = vertices[i + 1];
      const isPeak =
        (prev ? v.price >= prev.price : true) && (next ? v.price >= next.price : true);
      const labelY = isPeak ? vy - 18 : vy + 22;
      return `<circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="5" fill="${waveColor}" stroke="${bg}" stroke-width="2"/><text x="${vx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" fill="${waveColor}" font-size="14" font-weight="700" font-family="Vazirmatn, sans-serif">${escapeXml(v.label)}</text>`;
    })
    .join('');

  const patternFa = PATTERN_LABELS_FA[input.scenario.patternType] || input.scenario.patternType;
  const dirFa = input.scenario.direction === 'BULLISH' ? 'صعودی' : 'نزولی';
  const titleLine = `${input.symbol} · ${input.timeframe} · ${input.scenario.name}`;
  const subLine = `${patternFa} · ${dirFa} · امتیاز اعتبار ${Math.round(input.scenario.validityScore)}%`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${bg}"/>
    <rect x="0" y="0" width="${width}" height="60" fill="${panelBg}"/>
    <line x1="0" y1="60" x2="${width}" y2="60" stroke="${border}" stroke-width="1"/>
    <text x="${width - 24}" y="27" text-anchor="end" fill="${textMain}" font-size="17" font-weight="700" font-family="Vazirmatn, sans-serif">${escapeXml(titleLine)}</text>
    <text x="${width - 24}" y="47" text-anchor="end" fill="${textMuted}" font-size="12" font-family="Vazirmatn, sans-serif">${escapeXml(subLine)}</text>
    <line x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke="${gridColor}"/>
    <line x1="${padLeft}" y1="${padTop + plotH / 2}" x2="${width - padRight}" y2="${padTop + plotH / 2}" stroke="${gridColor}"/>
    <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="${gridColor}"/>
    ${candlesSvg}
    ${polyPoints ? `<polyline points="${polyPoints}" fill="none" stroke="${waveColor}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${vertexSvg}
  </svg>`;

  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return {
    dataUrl: encoded,
    mimeType: 'image/svg+xml',
    width,
    height,
    byteSize: estimateDataUrlBytes(encoded)
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Renders a crisp high-resolution PNG snapshot for any Elliott Wave scenario.
 * Uses Canvas 2D in browsers and cleanly falls back to SVG in Node/SSR environments.
 */
export async function renderScenarioChartSnapshot(
  input: ScenarioSnapshotInput
): Promise<RenderedScenarioSnapshot> {
  if (typeof document === 'undefined') {
    return buildFallbackSvgSnapshot(input);
  }

  const width = input.width ?? 1440;
  const height = input.height ?? 810;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }

  if (!ctx) {
    return buildFallbackSvgSnapshot(input);
  }

  // Wait briefly for web fonts if supported (never block if unavailable)
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise(resolve => setTimeout(resolve, 180))
      ]);
    }
  } catch {
    // Ignore font readiness errors
  }

  const isDark = (input.theme ?? 'dark') === 'dark';
  const colors = {
    bg: isDark ? '#070b14' : '#ffffff',
    headerBg: isDark ? '#0b1222' : '#f8fafc',
    border: isDark ? '#1e293b' : '#e2e8f0',
    grid: isDark ? 'rgba(148, 163, 184, 0.11)' : 'rgba(15, 23, 42, 0.07)',
    textMain: isDark ? '#f8fafc' : '#0f172a',
    textSecondary: isDark ? '#94a3b8' : '#475569',
    textMuted: isDark ? '#64748b' : '#94a3b8',
    bull: isDark ? '#10b981' : '#059669',
    bear: isDark ? '#f43f5e' : '#e11d48',
    invalid: isDark ? '#fb7185' : '#e11d48',
    target: isDark ? '#22d3ee' : '#0284c7',
    badgeBg: isDark ? '#0f172a' : '#ffffff'
  };

  const waveColor = input.scenario.color || '#38bdf8';

  // 1. Background & Header Strip
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);

  const headerH = 68;
  ctx.fillStyle = colors.headerBg;
  ctx.fillRect(0, 0, width, headerH);

  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headerH + 0.5);
  ctx.lineTo(width, headerH + 0.5);
  ctx.stroke();

  const patternFa = PATTERN_LABELS_FA[input.scenario.patternType] || input.scenario.patternType;
  const dirFa = input.scenario.direction === 'BULLISH' ? 'صعودی' : 'نزولی';
  const score = Math.round(input.scenario.validityScore ?? 0);
  const dateStamp = new Date().toLocaleDateString('fa-IR');

  // Left side (Brand / Date)
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colors.textMuted;
  ctx.font = '600 13px "JetBrains Mono", "Vazirmatn", monospace';
  ctx.fillText(`FEI Studio · ${input.symbol} · ${input.timeframe}`, 24, 24);
  ctx.fillStyle = colors.textSecondary;
  ctx.font = '500 12px "Vazirmatn", sans-serif';
  ctx.fillText(`تاریخ خروجی: ${dateStamp}`, 24, 46);
  ctx.restore();

  // Right side (RTL Scenario Title & Metadata)
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  // Color bar marker next to scenario title
  ctx.fillStyle = waveColor;
  drawRoundedRect(ctx, width - 28, 16, 5, 36, 2.5);
  ctx.fill();

  ctx.fillStyle = colors.textMain;
  ctx.font = '700 18px "Vazirmatn", sans-serif';
  const titleText = `${input.scenario.name}${input.assetName ? ` — ${input.assetName}` : ''}`;
  ctx.fillText(titleText, width - 42, 24);

  ctx.fillStyle = colors.textSecondary;
  ctx.font = '500 13px "Vazirmatn", sans-serif';
  const metaLine = `${patternFa}  ·  جهت ${dirFa}  ·  اعتبار ${score}%  ·  ${input.scenario.currentWave || 'موج فعال'}`;
  ctx.fillText(metaLine, width - 42, 47);
  ctx.restore();

  // 2. Plot Area Setup
  const padTop = headerH + 26;
  const padBottom = 46;
  const padLeft = 24;
  const padRight = 104;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const candles = input.candles || [];
  const { startIdx, endIdx } = computeVisibleWindow(candles, input.scenario);
  const slice = candles.slice(startIdx, endIdx + 1);
  const vertices = (input.scenario.vertices || []).map(v => ({
    ...v,
    resolvedIdx: resolveVertexIndex(v, candles)
  }));

  let minP = Infinity;
  let maxP = -Infinity;
  for (const c of slice) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  }
  for (const v of vertices) {
    if (v.price < minP) minP = v.price;
    if (v.price > maxP) maxP = v.price;
  }

  const showInvalidation = input.includeInvalidation !== false;
  const showTargets = input.includeTargets !== false;

  const invPrice = input.scenario.invalidationPrice;
  if (showInvalidation && Number.isFinite(invPrice) && invPrice > 0) {
    const rawRange = Math.max(1e-9, maxP - minP);
    if (invPrice >= minP - rawRange * 0.35 && invPrice <= maxP + rawRange * 0.35) {
      minP = Math.min(minP, invPrice);
      maxP = Math.max(maxP, invPrice);
    }
  }

  const validTargets = showTargets
    ? (input.scenario.targets || [])
        .filter(t => !t.isInvalidation && Number.isFinite(t.price) && t.price > 0)
        .slice(0, 3)
    : [];

  if (validTargets.length > 0 && Number.isFinite(minP) && Number.isFinite(maxP)) {
    const rawRange = Math.max(1e-9, maxP - minP);
    for (const t of validTargets) {
      if (t.price >= minP - rawRange * 0.35 && t.price <= maxP + rawRange * 0.35) {
        minP = Math.min(minP, t.price);
        maxP = Math.max(maxP, t.price);
      }
    }
  }

  if (!Number.isFinite(minP) || !Number.isFinite(maxP) || minP === maxP) {
    minP = 0;
    maxP = 100;
  }

  const padRange = (maxP - minP) * 0.1;
  minP -= padRange;
  maxP += padRange;

  const count = Math.max(1, slice.length);
  const xForGlobalIdx = (idx: number) =>
    padLeft + ((idx - startIdx + 0.5) / count) * plotW;
  const yForPrice = (p: number) => padTop + ((maxP - p) / (maxP - minP)) * plotH;

  // 3. Subtle Grid & Price Axis
  const horizontalSteps = 6;
  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;
  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  ctx.fillStyle = colors.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= horizontalSteps; i += 1) {
    const ratio = i / horizontalSteps;
    const y = padTop + ratio * plotH;
    const priceVal = maxP - ratio * (maxP - minP);

    ctx.beginPath();
    ctx.moveTo(padLeft, Math.round(y) + 0.5);
    ctx.lineTo(padLeft + plotW, Math.round(y) + 0.5);
    ctx.stroke();

    ctx.fillText(formatAxisPrice(priceVal), padLeft + plotW + 10, y);
  }

  // Vertical Grid & Date Axis
  const verticalSteps = Math.min(6, Math.max(2, Math.floor(count / 15)));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= verticalSteps; i += 1) {
    const localIdx = Math.min(slice.length - 1, Math.round((i / verticalSteps) * (slice.length - 1)));
    const candle = slice[localIdx];
    if (!candle) continue;
    const x = xForGlobalIdx(startIdx + localIdx);

    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, padTop);
    ctx.lineTo(Math.round(x) + 0.5, padTop + plotH);
    ctx.stroke();

    const dateStr = formatShortDate(candle.timestamp);
    if (dateStr) {
      ctx.fillText(dateStr, x, padTop + plotH + 12);
    }
  }

  // Axis frame hairline
  ctx.strokeStyle = colors.border;
  ctx.beginPath();
  ctx.moveTo(padLeft + plotW + 0.5, padTop);
  ctx.lineTo(padLeft + plotW + 0.5, padTop + plotH);
  ctx.moveTo(padLeft, padTop + plotH + 0.5);
  ctx.lineTo(padLeft + plotW, padTop + plotH + 0.5);
  ctx.stroke();

  // 4. Candlesticks
  const stepPx = plotW / count;
  const bodyW = Math.max(2, Math.min(11, stepPx * 0.64));

  for (let i = 0; i < slice.length; i += 1) {
    const c = slice[i];
    const x = xForGlobalIdx(startIdx + i);
    const isBull = c.close >= c.open;
    const candleColor = isBull ? colors.bull : colors.bear;

    const yH = yForPrice(c.high);
    const yL = yForPrice(c.low);
    const yO = yForPrice(c.open);
    const yC = yForPrice(c.close);

    ctx.strokeStyle = candleColor;
    ctx.lineWidth = Math.max(1, Math.min(1.6, bodyW * 0.22));
    ctx.beginPath();
    ctx.moveTo(x, yH);
    ctx.lineTo(x, yL);
    ctx.stroke();

    const top = Math.min(yO, yC);
    const h = Math.max(1.5, Math.abs(yC - yO));
    ctx.fillStyle = candleColor;
    ctx.fillRect(x - bodyW / 2, top, bodyW, h);
  }

  // 5. Invalidation & Targets Levels
  if (showInvalidation && Number.isFinite(invPrice) && invPrice >= minP && invPrice <= maxP) {
    const yInv = yForPrice(invPrice);
    ctx.save();
    ctx.strokeStyle = colors.invalid;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(padLeft, yInv);
    ctx.lineTo(padLeft + plotW, yInv);
    ctx.stroke();
    ctx.setLineDash([]);

    // Right-axis price tag
    drawRoundedRect(ctx, padLeft + plotW + 4, yInv - 10, 92, 20, 4);
    ctx.fillStyle = colors.invalid;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatAxisPrice(invPrice), padLeft + plotW + 10, yInv);

    // Inline label
    ctx.direction = 'rtl';
    ctx.textAlign = 'left';
    ctx.fillStyle = colors.invalid;
    ctx.font = '600 11.5px "Vazirmatn", sans-serif';
    ctx.fillText('حد ابطال', padLeft + 8, yInv - 10);
    ctx.restore();
  }

  if (validTargets.length > 0) {
    for (const target of validTargets) {
      if (target.price < minP || target.price > maxP) continue;
      const yT = yForPrice(target.price);
      ctx.save();
      ctx.strokeStyle = colors.target;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, yT);
      ctx.lineTo(padLeft + plotW, yT);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      drawRoundedRect(ctx, padLeft + plotW + 4, yT - 9, 92, 18, 4);
      ctx.fillStyle = isDark ? '#0e7490' : '#0284c7';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatAxisPrice(target.price), padLeft + plotW + 10, yT);

      ctx.fillStyle = colors.target;
      ctx.font = '600 11px "JetBrains Mono", "Vazirmatn", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${target.label || target.ratioLabel}`,
        padLeft + plotW - 8,
        yT - 8
      );
      ctx.restore();
    }
  }

  // 6. Elliott Wave Polyline & Vertex Labels
  if (vertices.length > 0) {
    // Soft glow stroke
    ctx.save();
    ctx.strokeStyle = waveColor;
    ctx.globalAlpha = isDark ? 0.24 : 0.16;
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    vertices.forEach((v, idx) => {
      const vx = xForGlobalIdx(v.resolvedIdx);
      const vy = yForPrice(v.price);
      if (idx === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    });
    ctx.stroke();

    // Crisp primary wave line
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.beginPath();
    vertices.forEach((v, idx) => {
      const vx = xForGlobalIdx(v.resolvedIdx);
      const vy = yForPrice(v.price);
      if (idx === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    });
    ctx.stroke();
    ctx.restore();

    // Vertex nodes + non-overlapping labels
    vertices.forEach((v, idx) => {
      const vx = xForGlobalIdx(v.resolvedIdx);
      const vy = yForPrice(v.price);

      // Anchor circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(vx, vy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = waveColor;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = colors.bg;
      ctx.stroke();

      const prev = vertices[idx - 1];
      const next = vertices[idx + 1];
      const isPeak =
        (prev ? v.price >= prev.price : next ? v.price >= next.price : true) &&
        (next ? v.price >= next.price : true);

      const labelText = v.label || String(idx);
      ctx.font = '700 13px "JetBrains Mono", "Vazirmatn", sans-serif';
      const textW = Math.max(20, ctx.measureText(labelText).width + 12);
      const boxH = 22;
      const boxY = isPeak ? Math.max(padTop + 4, vy - 32) : Math.min(padTop + plotH - boxH - 4, vy + 12);
      const boxX = Math.max(padLeft + 4, Math.min(padLeft + plotW - textW - 4, vx - textW / 2));

      drawRoundedRect(ctx, boxX, boxY, textW, boxH, 6);
      ctx.fillStyle = colors.badgeBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = waveColor;
      ctx.stroke();

      ctx.fillStyle = waveColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, boxX + textW / 2, boxY + boxH / 2 + 0.5);
      ctx.restore();
    });
  }

  // 7. Export PNG DataURL
  try {
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl && dataUrl.startsWith('data:image/png')) {
      return {
        dataUrl,
        mimeType: 'image/png',
        width,
        height,
        byteSize: estimateDataUrlBytes(dataUrl)
      };
    }
  } catch {
    // Fallback below
  }

  return buildFallbackSvgSnapshot(input);
}
