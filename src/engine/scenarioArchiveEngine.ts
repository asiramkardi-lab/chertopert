/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Scenario Export & Import Archive Engine
 * Supports:
 *   - Complete ZIP Bundles (manifest.json + high-res PNG chart snapshots + standalone HTML report)
 *   - Portable JSON Bundles (V2 with optional embedded Base64 images, plus full V1 legacy compatibility)
 *   - Standalone User Chart Image Attachments (PNG/JPG/WebP)
 *   - Safe ID deduplication & structural normalization on import
 */

import JSZip from 'jszip';
import {
  Candle,
  ScenarioChartOverlayFlags,
  WaveScenario
} from '../types/elliott';
import {
  StudioDrillEntryDraft,
  WizardAssetDraftPayload
} from './draftStorage';
import { MarketAssetConfig } from '../data/sampleMarketData';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  SCENARIO_COLORS,
  isExcludedFlat,
  isInvalidTriangle
} from './rulesEngine';
import {
  SnapshotTheme,
  renderScenarioChartSnapshot
} from './scenarioSnapshotRenderer';

export interface ScenarioImageAsset {
  id: string;
  scenarioId: string;
  scenarioName: string;
  timeframe: string;
  kind: 'AUTO_CHART' | 'USER_ATTACHMENT';
  filename: string;
  mimeType: string;
  width?: number;
  height?: number;
  dataUrl: string;
  createdAt: string;
}

export interface FeiScenarioArchiveV2 {
  format: 'FEI_ELLIOTT_ARCHIVE';
  version: 2;
  appVersion: string;
  exportedAt: string;
  theme: SnapshotTheme;
  asset: {
    id: string;
    symbol: string;
    name: string;
    marketType: MarketAssetConfig['marketType'];
    timeframes: string[];
    maxAllowedDegree: number;
    descriptionFa?: string;
  };
  timeframe: string;
  notes?: string;
  studio: {
    scenarios: WaveScenario[];
    activeScenarioId: string;
    drillStack?: StudioDrillEntryDraft[];
    subScenariosByKey?: Record<string, WaveScenario[]>;
    activeSubIdByKey?: Record<string, string>;
    overlayFlagsByScenarioId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
  };
  wizard?: WizardAssetDraftPayload | null;
  images: ScenarioImageAsset[];
  meta: {
    totalScenarios: number;
    approvedCount: number;
    totalSubScenarios: number;
    totalImages: number;
    includesWizard: boolean;
  };
}

export interface BuildArchiveParams {
  asset: MarketAssetConfig;
  timeframe: string;
  theme: SnapshotTheme;
  scenarios: WaveScenario[];
  selectedScenarioIds: string[];
  activeScenarioId: string;
  candles: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  subScenariosByKey?: Record<string, WaveScenario[]>;
  activeSubIdByKey?: Record<string, string>;
  drillStack?: StudioDrillEntryDraft[];
  overlayFlagsByScenarioId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
  wizardDraft?: WizardAssetDraftPayload | null;
  includeSubScenarios?: boolean;
  includeWizard?: boolean;
  includeOverlayFlags?: boolean;
  includeAutoChartImages?: boolean;
  customImages?: ScenarioImageAsset[];
  preRenderedSnapshotsByScenarioId?: Record<string, ScenarioImageAsset>;
  notes?: string;
}

export interface ParsedImportArchive {
  sourceKind: 'ZIP' | 'JSON_V2' | 'JSON_V1_LEGACY' | 'RAW_SCENARIOS' | 'IMAGE_ONLY';
  sourceFilename: string;
  exportedAt?: string;
  notes?: string;
  asset?: FeiScenarioArchiveV2['asset'];
  timeframe?: string;
  scenarios: WaveScenario[];
  activeScenarioId?: string;
  subScenariosByKey: Record<string, WaveScenario[]>;
  activeSubIdByKey: Record<string, string>;
  drillStack: StudioDrillEntryDraft[];
  overlayFlagsByScenarioId: Record<string, Partial<ScenarioChartOverlayFlags>>;
  wizardDraft?: WizardAssetDraftPayload | null;
  images: ScenarioImageAsset[];
  warnings: string[];
}

export type ImportApplyMode = 'MERGE' | 'REPLACE';

function slugifySegment(value: string, fallback = 'scenario'): string {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^\w\u0600-\u06FF-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function getFileExtensionForMime(mimeType: string): string {
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('svg')) return 'svg';
  return 'png';
}

function dataUrlToBase64Payload(dataUrl: string): { base64: string; isBase64: boolean } {
  const marker = ';base64,';
  const idx = dataUrl.indexOf(marker);
  if (idx >= 0) {
    return { base64: dataUrl.slice(idx + marker.length), isBase64: true };
  }
  const commaIdx = dataUrl.indexOf(',');
  const raw = commaIdx >= 0 ? decodeURIComponent(dataUrl.slice(commaIdx + 1)) : dataUrl;
  return { base64: raw, isBase64: false };
}

export function isScenarioApproved(sc: WaveScenario, candles: Candle[]): boolean {
  if (sc.isDiscarded) return false;
  if (isExcludedFlat(sc, candles)) return false;
  if (isInvalidTriangle(sc, candles)) return false;
  return (sc.validityScore ?? 0) >= 60;
}

export function buildArchiveFilenameBase(symbol: string, timeframe: string): string {
  const safeSymbol = slugifySegment(symbol, 'asset');
  const safeTf = slugifySegment(timeframe, '1D');
  const stamp = new Date().toISOString().slice(0, 10);
  return `FEI-${safeSymbol}-${safeTf}-${stamp}`;
}

export async function buildScenarioArchive(
  params: BuildArchiveParams
): Promise<FeiScenarioArchiveV2> {
  const selectedSet = new Set(params.selectedScenarioIds);
  const selectedScenarios = params.scenarios.filter(s => selectedSet.has(s.id));
  const exportList = selectedScenarios.length > 0 ? selectedScenarios : params.scenarios.slice(0, 1);
  const exportedAt = new Date().toISOString();

  // Filter sub-scenarios belonging to selected root scenarios if enabled
  const filteredSubMap: Record<string, WaveScenario[]> = {};
  const filteredActiveSubMap: Record<string, string> = {};
  let totalSubScenarios = 0;

  if (params.includeSubScenarios !== false && params.subScenariosByKey) {
    const selectedIds = new Set(exportList.map(s => s.id));
    for (const [key, list] of Object.entries(params.subScenariosByKey)) {
      if (!Array.isArray(list) || list.length === 0) continue;
      const belongsToSelected = Array.from(selectedIds).some(
        id => key.includes(id) || list.some(sub => sub.parentNodeId?.includes(id))
      );
      if (belongsToSelected || exportList.length === params.scenarios.length) {
        filteredSubMap[key] = list;
        totalSubScenarios += list.length;
        if (params.activeSubIdByKey?.[key]) {
          filteredActiveSubMap[key] = params.activeSubIdByKey[key];
        }
      }
    }
  }

  // Generate or reuse high-res chart snapshots for each selected scenario
  const images: ScenarioImageAsset[] = [];
  if (params.includeAutoChartImages !== false) {
    for (let i = 0; i < exportList.length; i += 1) {
      const sc = exportList[i];
      const cached = params.preRenderedSnapshotsByScenarioId?.[sc.id];
      if (cached && cached.dataUrl) {
        images.push({
          ...cached,
          filename: `images/${String(i + 1).padStart(2, '0')}-${slugifySegment(sc.name, sc.id)}.${getFileExtensionForMime(cached.mimeType)}`
        });
        continue;
      }

      const tfCandles = params.candlesByTf?.[sc.timeframe] || params.candles;
      const rendered = await renderScenarioChartSnapshot({
        scenario: sc,
        candles: tfCandles,
        symbol: params.asset.symbol,
        assetName: params.asset.name,
        timeframe: sc.timeframe || params.timeframe,
        theme: params.theme
      });

      const ext = getFileExtensionForMime(rendered.mimeType);
      images.push({
        id: `snap_${sc.id}_${i + 1}`,
        scenarioId: sc.id,
        scenarioName: sc.name,
        timeframe: sc.timeframe || params.timeframe,
        kind: 'AUTO_CHART',
        filename: `images/${String(i + 1).padStart(2, '0')}-${slugifySegment(sc.name, sc.id)}.${ext}`,
        mimeType: rendered.mimeType,
        width: rendered.width,
        height: rendered.height,
        dataUrl: rendered.dataUrl,
        createdAt: exportedAt
      });
    }
  }

  // Append any user-attached custom chart images
  if (params.customImages && params.customImages.length > 0) {
    params.customImages.forEach((img, idx) => {
      const ext = getFileExtensionForMime(img.mimeType);
      images.push({
        ...img,
        filename: img.filename.startsWith('images/')
          ? img.filename
          : `images/custom-${String(idx + 1).padStart(2, '0')}-${slugifySegment(img.scenarioName, 'chart')}.${ext}`
      });
    });
  }

  const approvedCount = exportList.filter(sc => isScenarioApproved(sc, params.candles)).length;
  const activeId = exportList.some(s => s.id === params.activeScenarioId)
    ? params.activeScenarioId
    : exportList[0]?.id || '';

  return {
    format: 'FEI_ELLIOTT_ARCHIVE',
    version: 2,
    appVersion: '1.0.0',
    exportedAt,
    theme: params.theme,
    asset: {
      id: params.asset.id,
      symbol: params.asset.symbol,
      name: params.asset.name,
      marketType: params.asset.marketType,
      timeframes: params.asset.timeframes,
      maxAllowedDegree: params.asset.maxAllowedDegree,
      descriptionFa: params.asset.descriptionFa
    },
    timeframe: params.timeframe,
    notes: params.notes?.trim() || undefined,
    studio: {
      scenarios: exportList,
      activeScenarioId: activeId,
      drillStack: params.includeSubScenarios !== false ? params.drillStack || [] : [],
      subScenariosByKey: filteredSubMap,
      activeSubIdByKey: filteredActiveSubMap,
      overlayFlagsByScenarioId:
        params.includeOverlayFlags !== false ? params.overlayFlagsByScenarioId || {} : {}
    },
    wizard: params.includeWizard ? params.wizardDraft || null : null,
    images,
    meta: {
      totalScenarios: exportList.length,
      approvedCount,
      totalSubScenarios,
      totalImages: images.length,
      includesWizard: Boolean(params.includeWizard && params.wizardDraft)
    }
  };
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStandaloneHtmlReport(
  archive: FeiScenarioArchiveV2,
  options?: { useRelativeImagePaths?: boolean }
): string {
  const isDark = archive.theme === 'dark';
  const cardsHtml = archive.studio.scenarios
    .map((sc, idx) => {
      const scImages = archive.images.filter(img => img.scenarioId === sc.id);
      const primaryImg = scImages[0];
      const imgSrc = primaryImg
        ? options?.useRelativeImagePaths
          ? primaryImg.filename
          : primaryImg.dataUrl
        : '';
      const patternFa = PATTERN_LABELS_FA[sc.patternType] || sc.patternType;
      const dirFa = sc.direction === 'BULLISH' ? 'صعودی' : 'نزولی';
      const vertexRows = (sc.vertices || [])
        .map(
          v =>
            `<tr><td>${escapeHtml(v.label)}</td><td class="mono">${Number(v.price).toLocaleString('en-US', { maximumFractionDigits: 4 })}</td><td class="mono">${v.candleIndex}</td></tr>`
        )
        .join('');

      return `<article class="card">
        <div class="card-head">
          <div>
            <h2><span class="swatch" style="background:${escapeHtml(sc.color)}"></span>${idx + 1}. ${escapeHtml(sc.name)}</h2>
            <p class="meta">${escapeHtml(patternFa)} · ${escapeHtml(dirFa)} · تایم‌فریم ${escapeHtml(sc.timeframe)} · اعتبار ${Math.round(sc.validityScore)}%</p>
          </div>
          <div class="inv">حد ابطال: <span class="mono">${Number.isFinite(sc.invalidationPrice) ? sc.invalidationPrice.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—'}</span></div>
        </div>
        ${imgSrc ? `<img class="snap" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(sc.name)}" />` : ''}
        ${
          vertexRows
            ? `<table><thead><tr><th>موج</th><th>قیمت</th><th>اندیس کندل</th></tr></thead><tbody>${vertexRows}</tbody></table>`
            : ''
        }
        ${sc.notes ? `<p class="note">${escapeHtml(sc.notes)}</p>` : ''}
      </article>`;
    })
    .join('\n');

  const extraAttachments = archive.images.filter(img => img.kind === 'USER_ATTACHMENT');
  const attachmentsHtml =
    extraAttachments.length > 0
      ? `<section class="section"><h2>تصاویر پیوست‌شده توسط تحلیلگر</h2><div class="attach-grid">${extraAttachments
          .map(img => {
            const src = options?.useRelativeImagePaths ? img.filename : img.dataUrl;
            return `<figure class="attach-card"><img src="${escapeHtml(src)}" alt="${escapeHtml(img.scenarioName)}" /><figcaption>${escapeHtml(img.scenarioName)}</figcaption></figure>`;
          })
          .join('')}</div></section>`
      : '';

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>گزارش تحلیل الیوت — ${escapeHtml(archive.asset.symbol)} (${escapeHtml(archive.timeframe)})</title>
<style>
  :root {
    --bg: ${isDark ? '#070b14' : '#f8fafc'};
    --card: ${isDark ? '#0d1526' : '#ffffff'};
    --border: ${isDark ? '#1e293b' : '#e2e8f0'};
    --text: ${isDark ? '#f8fafc' : '#0f172a'};
    --muted: ${isDark ? '#94a3b8' : '#64748b'};
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: var(--bg); color: var(--text); font-family: Vazirmatn, Tahoma, system-ui, sans-serif; line-height: 1.7; }
  .wrap { max-width: 1120px; margin: 0 auto; }
  header { padding-bottom: 18px; margin-bottom: 24px; border-bottom: 1px solid var(--border); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: baseline; }
  h1 { margin: 0; font-size: 22px; }
  .meta { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
  .mono { font-family: "JetBrains Mono", ui-monospace, monospace; direction: ltr; display: inline-block; }
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px; margin-bottom: 20px; }
  .card-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; }
  .card h2 { margin: 0; font-size: 16px; display: flex; align-items: center; gap: 8px; }
  .swatch { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .inv { font-size: 13px; color: #f43f5e; font-weight: 700; }
  .snap { width: 100%; border-radius: 10px; border: 1px solid var(--border); display: block; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 7px 10px; border-bottom: 1px solid var(--border); text-align: right; }
  th { color: var(--muted); font-weight: 600; }
  .note { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid var(--border); font-size: 13px; color: var(--muted); }
  .attach-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }
  .attach-card { margin: 0; background: var(--card); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
  .attach-card img { width: 100%; display: block; }
  .attach-card figcaption { padding: 8px 12px; font-size: 12px; color: var(--muted); }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>گزارش سناریوهای الیوت — ${escapeHtml(archive.asset.symbol)} (${escapeHtml(archive.asset.name)})</h1>
      <p class="meta">تایم‌فریم ${escapeHtml(archive.timeframe)} · ${archive.meta.totalScenarios} سناریو · ${archive.meta.totalImages} تصویر · تاریخ: ${escapeHtml(new Date(archive.exportedAt).toLocaleString('fa-IR'))}</p>
    </div>
    ${archive.notes ? `<p class="meta">یادداشت: ${escapeHtml(archive.notes)}</p>` : ''}
  </header>
  ${cardsHtml}
  ${attachmentsHtml}
</div>
</body>
</html>`;
}

/**
 * Exports a complete ZIP package containing:
 *  - manifest.json (structured archive without duplicate base64 bloat, referencing images/*)
 *  - images/*.png (individual high-res chart snapshots + user attachments)
 *  - report.html (standalone offline RTL report linking to images/*)
 */
export async function exportArchiveAsZip(
  archive: FeiScenarioArchiveV2
): Promise<{ blob: Blob; filename: string }> {
  const zip = new JSZip();

  // Save each image cleanly inside /images/
  for (const img of archive.images) {
    const { base64, isBase64 } = dataUrlToBase64Payload(img.dataUrl);
    if (isBase64) {
      zip.file(img.filename, base64, { base64: true });
    } else {
      zip.file(img.filename, base64);
    }
  }

  // Keep manifest.json lean by replacing embedded dataUrl with relative filename reference
  const manifestPayload = {
    ...archive,
    images: archive.images.map(img => ({
      ...img,
      dataUrl: '' // Stored in zip at img.filename
    }))
  };

  zip.file('manifest.json', JSON.stringify(manifestPayload, null, 2));
  zip.file('report.html', buildStandaloneHtmlReport(archive, { useRelativeImagePaths: true }));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  const filename = `${buildArchiveFilenameBase(archive.asset.symbol, archive.timeframe)}.zip`;
  return { blob, filename };
}

/**
 * Exports either a portable JSON file with embedded images (.fei.json)
 * or a lightweight data-only JSON (.json).
 */
export function exportArchiveAsJson(
  archive: FeiScenarioArchiveV2,
  options?: { includeImagesInJson?: boolean }
): { json: string; blob: Blob; filename: string } {
  const includeImgs = options?.includeImagesInJson !== false;
  const payload: FeiScenarioArchiveV2 = includeImgs
    ? archive
    : {
        ...archive,
        images: [],
        meta: { ...archive.meta, totalImages: 0 }
      };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const ext = includeImgs ? 'fei.json' : 'json';
  const filename = `${buildArchiveFilenameBase(archive.asset.symbol, archive.timeframe)}.${ext}`;
  return { json, blob, filename };
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

function isValidWaveScenarioLike(item: unknown): item is WaveScenario {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Partial<WaveScenario>;
  return (
    typeof obj.name === 'string' &&
    typeof obj.patternType === 'string' &&
    Array.isArray(obj.vertices)
  );
}

function sanitizeScenarioForImport(
  raw: WaveScenario,
  index: number,
  fallbackTf: string
): WaveScenario {
  const vertices = Array.isArray(raw.vertices)
    ? raw.vertices
        .filter(v => v && typeof v.price === 'number' && Number.isFinite(v.price))
        .map((v, vi) => ({
          label: typeof v.label === 'string' && v.label.trim() ? v.label : String(vi),
          price: v.price,
          timestamp: typeof v.timestamp === 'number' ? v.timestamp : 0,
          candleIndex: typeof v.candleIndex === 'number' ? v.candleIndex : vi,
          isConfirmed: v.isConfirmed !== false
        }))
    : [];

  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : `imp_sc_${Date.now()}_${index}`,
    name: raw.name.trim() || `سناریوی واردشده ${index + 1}`,
    color: raw.color || SCENARIO_COLORS[index % SCENARIO_COLORS.length],
    isPrimary: Boolean(raw.isPrimary),
    isLocked: Boolean(raw.isLocked),
    isSelectedForTree: raw.isSelectedForTree !== false,
    direction: raw.direction === 'BEARISH' ? 'BEARISH' : 'BULLISH',
    degree: raw.degree || 'PRIMARY',
    vertices,
    currentWave: raw.currentWave || 'موج واردشده',
    completionPercentage:
      typeof raw.completionPercentage === 'number' ? raw.completionPercentage : 80,
    validityScore: typeof raw.validityScore === 'number' ? raw.validityScore : 75,
    idealnessScore: typeof raw.idealnessScore === 'number' ? raw.idealnessScore : 70,
    confidenceScore: typeof raw.confidenceScore === 'number' ? raw.confidenceScore : 75,
    invalidationPrice:
      typeof raw.invalidationPrice === 'number' ? raw.invalidationPrice : vertices[0]?.price ?? 0,
    targets: Array.isArray(raw.targets) ? raw.targets : [],
    rulesResults: Array.isArray(raw.rulesResults) ? raw.rulesResults : [],
    source: raw.source || 'USER_EDITED',
    timeframe: raw.timeframe || fallbackTf
  };
}

export function parseImportedJsonText(
  text: string,
  sourceFilename = 'imported.json',
  fallbackTf = '1D'
): ParsedImportArchive {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const warnings: string[] = [];

  // Format A: FEI Archive V2
  if (parsed && parsed.format === 'FEI_ELLIOTT_ARCHIVE' && parsed.studio) {
    const v2 = parsed as unknown as FeiScenarioArchiveV2;
    const rawScenarios = Array.isArray(v2.studio?.scenarios) ? v2.studio.scenarios : [];
    const scenarios = rawScenarios
      .filter(isValidWaveScenarioLike)
      .map((s, i) => sanitizeScenarioForImport(s, i, v2.timeframe || fallbackTf));

    if (scenarios.length === 0) {
      throw new Error('هیچ سناریوی معتبری در فایل آرشیو یافت نشد.');
    }

    const images = Array.isArray(v2.images)
      ? v2.images.filter(img => img && typeof img.dataUrl === 'string' && img.dataUrl.length > 0)
      : [];

    return {
      sourceKind: 'JSON_V2',
      sourceFilename,
      exportedAt: v2.exportedAt,
      notes: v2.notes,
      asset: v2.asset,
      timeframe: v2.timeframe || scenarios[0]?.timeframe || fallbackTf,
      scenarios,
      activeScenarioId: v2.studio.activeScenarioId || scenarios[0]?.id,
      subScenariosByKey: v2.studio.subScenariosByKey || {},
      activeSubIdByKey: v2.studio.activeSubIdByKey || {},
      drillStack: Array.isArray(v2.studio.drillStack) ? v2.studio.drillStack : [],
      overlayFlagsByScenarioId: v2.studio.overlayFlagsByScenarioId || {},
      wizardDraft: v2.wizard || null,
      images,
      warnings
    };
  }

  // Format B: Legacy V1 ApprovedScenarioExportBundle from RulesEngine.exportApprovedScenariosToJson
  if (parsed && Array.isArray(parsed.scenarios)) {
    const tf = typeof parsed.timeframe === 'string' ? parsed.timeframe : fallbackTf;
    const scenarios = (parsed.scenarios as unknown[])
      .filter(isValidWaveScenarioLike)
      .map((s, i) => sanitizeScenarioForImport(s, i, tf));

    if (scenarios.length === 0) {
      throw new Error('فایل JSON انتخاب‌شده فاقد سناریوی معتبر است.');
    }

    warnings.push('این فایل با فرمت نسخه قدیمی JSON ذخیره شده و فاقد تصویر ضمیمه است؛ تصاویر پس از ورود به‌طور خودکار رندر می‌شوند.');

    return {
      sourceKind: 'JSON_V1_LEGACY',
      sourceFilename,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      timeframe: tf,
      scenarios,
      activeScenarioId: scenarios[0]?.id,
      subScenariosByKey: {},
      activeSubIdByKey: {},
      drillStack: [],
      overlayFlagsByScenarioId: {},
      wizardDraft: null,
      images: [],
      warnings
    };
  }

  // Format C: Raw Array of WaveScenario
  if (Array.isArray(parsed)) {
    const scenarios = parsed
      .filter(isValidWaveScenarioLike)
      .map((s, i) => sanitizeScenarioForImport(s, i, fallbackTf));
    if (scenarios.length === 0) {
      throw new Error('آرایه واردشده هیچ سناریوی معتبر الیوت ندارد.');
    }
    return {
      sourceKind: 'RAW_SCENARIOS',
      sourceFilename,
      timeframe: scenarios[0]?.timeframe || fallbackTf,
      scenarios,
      activeScenarioId: scenarios[0]?.id,
      subScenariosByKey: {},
      activeSubIdByKey: {},
      drillStack: [],
      overlayFlagsByScenarioId: {},
      wizardDraft: null,
      images: [],
      warnings
    };
  }

  throw new Error('ساختار فایل ورودی پشتیبانی نمی‌شود. فایل‌های .zip یا .json خروجی FEI را انتخاب کنید.');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن فایل تصویری ناموفق بود.'));
    reader.readAsDataURL(file);
  });
}

function guessMimeFromFilename(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

/**
 * Smart universal importer: accepts .zip bundles, .json/.fei.json files, and standalone images.
 */
export async function parseImportedFile(
  file: File,
  fallbackTf = '1D',
  activeScenarioContext?: { id: string; name: string }
): Promise<ParsedImportArchive> {
  const lowerName = file.name.toLowerCase();

  // Case 1: Standalone Image Attachment (.png/.jpg/.jpeg/.webp)
  if (
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|svg)$/i.test(lowerName)
  ) {
    const dataUrl = await readFileAsDataUrl(file);
    const mimeType = file.type || guessMimeFromFilename(file.name);
    return {
      sourceKind: 'IMAGE_ONLY',
      sourceFilename: file.name,
      timeframe: fallbackTf,
      scenarios: [],
      subScenariosByKey: {},
      activeSubIdByKey: {},
      drillStack: [],
      overlayFlagsByScenarioId: {},
      wizardDraft: null,
      images: [
        {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          scenarioId: activeScenarioContext?.id || 'unassigned',
          scenarioName: activeScenarioContext?.name || file.name.replace(/\.[^.]+$/, ''),
          timeframe: fallbackTf,
          kind: 'USER_ATTACHMENT',
          filename: file.name,
          mimeType,
          dataUrl,
          createdAt: new Date().toISOString()
        }
      ],
      warnings: []
    };
  }

  // Case 2: ZIP Archive (.zip)
  if (lowerName.endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed') {
    const zip = await JSZip.loadAsync(file);
    const manifestFile =
      zip.file('manifest.json') ||
      Object.values(zip.files).find(f => !f.dir && f.name.toLowerCase().endsWith('.json'));

    if (!manifestFile) {
      throw new Error('فایل manifest.json داخل بسته ZIP پیدا نشد.');
    }

    const manifestText = await manifestFile.async('string');
    const baseParsed = parseImportedJsonText(manifestText, file.name, fallbackTf);

    // Rehydrate images from ZIP entries
    const manifestObj = JSON.parse(manifestText) as Partial<FeiScenarioArchiveV2>;
    const declaredImages = Array.isArray(manifestObj.images) ? manifestObj.images : [];
    const hydratedImages: ScenarioImageAsset[] = [];
    const usedZipPaths = new Set<string>();

    for (const metaImg of declaredImages) {
      if (!metaImg?.filename) continue;
      const zipEntry = zip.file(metaImg.filename);
      if (!zipEntry) continue;
      usedZipPaths.add(metaImg.filename);
      const mime = metaImg.mimeType || guessMimeFromFilename(metaImg.filename);
      if (mime === 'image/svg+xml') {
        const svgText = await zipEntry.async('string');
        hydratedImages.push({
          ...metaImg,
          mimeType: mime,
          dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`
        });
      } else {
        const base64 = await zipEntry.async('base64');
        hydratedImages.push({
          ...metaImg,
          mimeType: mime,
          dataUrl: `data:${mime};base64,${base64}`
        });
      }
    }

    // Also pick up any extra image files placed inside images/ in the ZIP
    for (const entry of Object.values(zip.files)) {
      if (entry.dir || usedZipPaths.has(entry.name)) continue;
      if (!/\.(png|jpe?g|webp|svg)$/i.test(entry.name)) continue;
      const mime = guessMimeFromFilename(entry.name);
      const base64 = await entry.async('base64');
      hydratedImages.push({
        id: `zip_img_${hydratedImages.length + 1}`,
        scenarioId: baseParsed.scenarios[0]?.id || 'unassigned',
        scenarioName: entry.name.split('/').pop() || entry.name,
        timeframe: baseParsed.timeframe || fallbackTf,
        kind: 'USER_ATTACHMENT',
        filename: entry.name,
        mimeType: mime,
        dataUrl: `data:${mime};base64,${base64}`,
        createdAt: baseParsed.exportedAt || new Date().toISOString()
      });
    }

    return {
      ...baseParsed,
      sourceKind: 'ZIP',
      images: hydratedImages.length > 0 ? hydratedImages : baseParsed.images
    };
  }

  // Case 3: JSON / .fei.json
  const text = await file.text();
  return parseImportedJsonText(text, file.name, fallbackTf);
}

/**
 * Safely deduplicates scenario IDs & revalidates structures before applying to workspace,
 * preventing React duplicate key bugs during Merge imports.
 */
export function prepareImportedScenariosForWorkspace(params: {
  importedScenarios: WaveScenario[];
  existingScenarios: WaveScenario[];
  mode: ImportApplyMode;
  candles: Candle[];
  subScenariosByKey?: Record<string, WaveScenario[]>;
  overlayFlagsByScenarioId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
  images?: ScenarioImageAsset[];
}): {
  nextScenarios: WaveScenario[];
  nextActiveScenarioId: string;
  idMap: Record<string, string>;
  remappedSubScenarios: Record<string, WaveScenario[]>;
  remappedOverlayFlags: Record<string, Partial<ScenarioChartOverlayFlags>>;
  remappedImages: ScenarioImageAsset[];
} {
  const existingIds = new Set(
    params.mode === 'MERGE' ? params.existingScenarios.map(s => s.id) : []
  );
  const idMap: Record<string, string> = {};
  const stamp = Date.now();

  const preparedIncoming = params.importedScenarios.map((sc, idx) => {
    let nextId = sc.id;
    if (existingIds.has(nextId)) {
      nextId = `${sc.id}_imp_${stamp}_${idx}`;
    }
    existingIds.add(nextId);
    idMap[sc.id] = nextId;

    // Re-run validation against target candles if available
    const val =
      params.candles.length > 0 && sc.vertices.length >= 2
        ? RulesEngine.validateStructure(sc.patternType, sc.vertices, sc.direction, 'ROOT', '', params.candles)
        : null;

    return {
      ...sc,
      id: nextId,
      isPrimary: params.mode === 'REPLACE' ? sc.isPrimary : false,
      validityScore: val ? val.validityScore : sc.validityScore,
      idealnessScore: val ? val.idealnessScore : sc.idealnessScore,
      confidenceScore: val ? val.confidenceScore : sc.confidenceScore,
      invalidationPrice: val ? val.invalidationPrice : sc.invalidationPrice,
      targets: val && val.targets.length > 0 ? val.targets : sc.targets,
      rulesResults: val && val.rules.length > 0 ? val.rules : sc.rulesResults
    };
  });

  // Ensure at least one primary scenario exists
  const nextScenarios =
    params.mode === 'MERGE'
      ? [...params.existingScenarios, ...preparedIncoming]
      : preparedIncoming;

  if (nextScenarios.length > 0 && !nextScenarios.some(s => s.isPrimary)) {
    nextScenarios[0] = { ...nextScenarios[0], isPrimary: true };
  }

  // Remap sub-scenario keys when parent IDs changed
  const remappedSubScenarios: Record<string, WaveScenario[]> = {};
  if (params.subScenariosByKey) {
    for (const [key, list] of Object.entries(params.subScenariosByKey)) {
      let nextKey = key;
      for (const [oldId, newId] of Object.entries(idMap)) {
        if (oldId !== newId && nextKey.includes(oldId)) {
          nextKey = nextKey.split(oldId).join(newId);
        }
      }
      remappedSubScenarios[nextKey] = list.map((sub, si) => ({
        ...sub,
        id: existingIds.has(sub.id) ? `${sub.id}_imp_${stamp}_${si}` : sub.id
      }));
    }
  }

  // Remap overlay flags keys
  const remappedOverlayFlags: Record<string, Partial<ScenarioChartOverlayFlags>> = {};
  if (params.overlayFlagsByScenarioId) {
    for (const [key, flags] of Object.entries(params.overlayFlagsByScenarioId)) {
      let nextKey = key;
      for (const [oldId, newId] of Object.entries(idMap)) {
        if (oldId !== newId && nextKey.includes(oldId)) {
          nextKey = nextKey.split(oldId).join(newId);
        }
      }
      remappedOverlayFlags[nextKey] = flags;
    }
  }

  // Remap image references
  const remappedImages: ScenarioImageAsset[] = (params.images || []).map((img, i) => ({
    ...img,
    id: `${img.id}_imp_${stamp}_${i}`,
    scenarioId: idMap[img.scenarioId] || img.scenarioId
  }));

  const nextActiveScenarioId =
    preparedIncoming[0]?.id || nextScenarios[0]?.id || '';

  return {
    nextScenarios,
    nextActiveScenarioId,
    idMap,
    remappedSubScenarios,
    remappedOverlayFlags,
    remappedImages
  };
}
