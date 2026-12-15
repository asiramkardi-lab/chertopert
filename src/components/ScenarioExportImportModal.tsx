/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Scenario Export & Import Center Modal
 * Unified UI/UX for exporting & importing Elliott Wave scenarios, fractal sub-waves,
 * wizard drafts, overlay settings, and high-resolution 16:9 chart images (.zip / .fei.json / .html / .png).
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Candle,
  ScenarioChartOverlayFlags,
  WaveScenario
} from '../types/elliott';
import { MarketAssetConfig } from '../data/sampleMarketData';
import {
  StudioDrillEntryDraft,
  WizardAssetDraftPayload
} from '../engine/draftStorage';
import { PATTERN_LABELS_FA } from '../engine/rulesEngine';
import {
  SnapshotTheme,
  renderScenarioChartSnapshot
} from '../engine/scenarioSnapshotRenderer';
import {
  ImportApplyMode,
  ParsedImportArchive,
  ScenarioImageAsset,
  buildArchiveFilenameBase,
  buildScenarioArchive,
  buildStandaloneHtmlReport,
  exportArchiveAsJson,
  exportArchiveAsZip,
  isScenarioApproved,
  parseImportedFile,
  parseImportedJsonText,
  triggerBrowserDownload,
  triggerDataUrlDownload
} from '../engine/scenarioArchiveEngine';
import {
  Archive,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FileJson,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  Moon,
  Sun,
  Trash2,
  Upload,
  X,
  AlertTriangle
} from 'lucide-react';

export interface ImportedWorkspaceApplyPayload {
  parsed: ParsedImportArchive;
  selectedScenarioIds: string[];
  mode: ImportApplyMode;
  switchToImportedAssetTf: boolean;
  restoreWizard: boolean;
  selectedImages: ScenarioImageAsset[];
}

export interface ScenarioExportImportModalProps {
  isOpen: boolean;
  initialTab?: 'EXPORT' | 'IMPORT';
  onClose: () => void;
  currentAsset: MarketAssetConfig;
  activeTimeframe: string;
  defaultTheme: SnapshotTheme;
  scenarios: WaveScenario[];
  activeScenarioId: string;
  candles: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  subScenariosByKey?: Record<string, WaveScenario[]>;
  activeSubIdByKey?: Record<string, string>;
  drillStack?: StudioDrillEntryDraft[];
  overlayFlagsByScenarioId?: Record<string, Partial<ScenarioChartOverlayFlags>>;
  wizardDraft?: WizardAssetDraftPayload | null;
  attachedImages: ScenarioImageAsset[];
  onAddAttachedImages: (images: ScenarioImageAsset[]) => void;
  onRemoveAttachedImage: (imageId: string) => void;
  onApplyImport: (payload: ImportedWorkspaceApplyPayload) => void;
}

function formatBytesFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const ScenarioExportImportModal: React.FC<ScenarioExportImportModalProps> = ({
  isOpen,
  initialTab = 'EXPORT',
  onClose,
  currentAsset,
  activeTimeframe,
  defaultTheme,
  scenarios,
  activeScenarioId,
  candles,
  candlesByTf,
  subScenariosByKey = {},
  activeSubIdByKey = {},
  drillStack = [],
  overlayFlagsByScenarioId = {},
  wizardDraft = null,
  attachedImages,
  onAddAttachedImages,
  onRemoveAttachedImage,
  onApplyImport
}) => {
  const [activeTab, setActiveTab] = useState<'EXPORT' | 'IMPORT'>(initialTab);
  const [snapshotTheme, setSnapshotTheme] = useState<SnapshotTheme>(defaultTheme);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [includeSubScenarios, setIncludeSubScenarios] = useState(true);
  const [includeWizard, setIncludeWizard] = useState(true);
  const [includeOverlayFlags, setIncludeOverlayFlags] = useState(true);
  const [includeAutoImages, setIncludeAutoImages] = useState(true);
  const [embedImagesInJson, setEmbedImagesInJson] = useState(true);
  const [notes, setNotes] = useState('');

  // Live rendered 16:9 PNG previews per scenario ID
  const [snapshotsById, setSnapshotsById] = useState<Record<string, ScenarioImageAsset>>({});
  const [isRenderingSnapshots, setIsRenderingSnapshots] = useState(false);

  // Action feedback states
  const [isExporting, setIsExporting] = useState<null | 'ZIP' | 'JSON' | 'HTML'>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Lightbox image preview
  const [lightboxImage, setLightboxImage] = useState<ScenarioImageAsset | null>(null);

  // Import states
  const [isDragOver, setIsDragOver] = useState(false);
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [parsedImport, setParsedImport] = useState<ParsedImportArchive | null>(null);
  const [importSelectedIds, setImportSelectedIds] = useState<string[]>([]);
  const [importMode, setImportMode] = useState<ImportApplyMode>('MERGE');
  const [switchToImportedAssetTf, setSwitchToImportedAssetTf] = useState(true);
  const [restoreWizard, setRestoreWizard] = useState(true);
  const [showPasteJson, setShowPasteJson] = useState(false);
  const [pastedJsonText, setPastedJsonText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachImageInputRef = useRef<HTMLInputElement | null>(null);

  // Sync defaults whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setSnapshotTheme(defaultTheme);
    setSelectedIds(scenarios.map(s => s.id));
    setToastMessage(null);
    setImportError(null);
  }, [isOpen, initialTab, defaultTheme, scenarios]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, lightboxImage, onClose]);

  const approvedScenarioIds = useMemo(
    () => scenarios.filter(sc => isScenarioApproved(sc, candles)).map(sc => sc.id),
    [scenarios, candles]
  );

  const totalSubScenarioCount = useMemo(
    () =>
      Object.values(subScenariosByKey).reduce(
        (acc, list) => acc + (Array.isArray(list) ? list.length : 0),
        0
      ),
    [subScenariosByKey]
  );

  const selectedScenarios = useMemo(() => {
    const set = new Set(selectedIds);
    return scenarios.filter(s => set.has(s.id));
  }, [scenarios, selectedIds]);

  // Auto-render crisp 16:9 chart snapshots for visible scenarios when Export tab is active
  useEffect(() => {
    if (!isOpen || activeTab !== 'EXPORT' || !includeAutoImages) return;
    let cancelled = false;

    const renderAll = async () => {
      setIsRenderingSnapshots(true);
      const nextMap: Record<string, ScenarioImageAsset> = {};
      const nowIso = new Date().toISOString();

      for (let i = 0; i < scenarios.length; i += 1) {
        if (cancelled) return;
        const sc = scenarios[i];
        const tfCandles = candlesByTf?.[sc.timeframe] || candles;
        const rendered = await renderScenarioChartSnapshot({
          scenario: sc,
          candles: tfCandles,
          symbol: currentAsset.symbol,
          assetName: currentAsset.name,
          timeframe: sc.timeframe || activeTimeframe,
          theme: snapshotTheme,
          width: 1440,
          height: 810
        });
        if (cancelled) return;
        const ext = rendered.mimeType === 'image/png' ? 'png' : 'svg';
        nextMap[sc.id] = {
          id: `snap_${sc.id}_${snapshotTheme}`,
          scenarioId: sc.id,
          scenarioName: sc.name,
          timeframe: sc.timeframe || activeTimeframe,
          kind: 'AUTO_CHART',
          filename: `${buildArchiveFilenameBase(currentAsset.symbol, sc.timeframe || activeTimeframe)}-${i + 1}.${ext}`,
          mimeType: rendered.mimeType,
          width: rendered.width,
          height: rendered.height,
          dataUrl: rendered.dataUrl,
          createdAt: nowIso
        };
      }

      if (!cancelled) {
        setSnapshotsById(nextMap);
        setIsRenderingSnapshots(false);
      }
    };

    void renderAll();
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeTab,
    includeAutoImages,
    scenarios,
    candles,
    candlesByTf,
    currentAsset.symbol,
    currentAsset.name,
    activeTimeframe,
    snapshotTheme
  ]);

  const toggleScenarioSelection = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleAttachCustomImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const activeSc = scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
    const added: ScenarioImageAsset[] = [];

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|svg)$/i.test(file.name)) {
        continue;
      }
      try {
        const parsed = await parseImportedFile(file, activeTimeframe, {
          id: activeSc?.id || 'unassigned',
          name: activeSc?.name || file.name
        });
        added.push(...parsed.images);
      } catch {
        // Ignore individual invalid image files
      }
    }

    if (added.length > 0) {
      onAddAttachedImages(added);
      setToastMessage({
        kind: 'success',
        text: `${added.length} تصویر پیوست به بسته خروجی اضافه شد.`
      });
    }
  };

  const buildCurrentArchive = useCallback(async () => {
    return buildScenarioArchive({
      asset: currentAsset,
      timeframe: activeTimeframe,
      theme: snapshotTheme,
      scenarios,
      selectedScenarioIds: selectedIds,
      activeScenarioId,
      candles,
      candlesByTf,
      subScenariosByKey,
      activeSubIdByKey,
      drillStack,
      overlayFlagsByScenarioId,
      wizardDraft,
      includeSubScenarios,
      includeWizard,
      includeOverlayFlags,
      includeAutoChartImages: includeAutoImages,
      customImages: attachedImages,
      preRenderedSnapshotsByScenarioId: snapshotsById,
      notes
    });
  }, [
    currentAsset,
    activeTimeframe,
    snapshotTheme,
    scenarios,
    selectedIds,
    activeScenarioId,
    candles,
    candlesByTf,
    subScenariosByKey,
    activeSubIdByKey,
    drillStack,
    overlayFlagsByScenarioId,
    wizardDraft,
    includeSubScenarios,
    includeWizard,
    includeOverlayFlags,
    includeAutoImages,
    attachedImages,
    snapshotsById,
    notes
  ]);

  const handleExportZip = async () => {
    if (selectedIds.length === 0) return;
    setIsExporting('ZIP');
    setToastMessage(null);
    try {
      const archive = await buildCurrentArchive();
      const { blob, filename } = await exportArchiveAsZip(archive);
      triggerBrowserDownload(blob, filename);
      setToastMessage({
        kind: 'success',
        text: `بسته ZIP شامل ${archive.meta.totalScenarios} سناریو و ${archive.meta.totalImages} تصویر دانلود شد (${formatBytesFa(blob.size)}).`
      });
    } catch (err) {
      setToastMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'خطا در ساخت بسته ZIP.'
      });
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportJson = async () => {
    if (selectedIds.length === 0) return;
    setIsExporting('JSON');
    setToastMessage(null);
    try {
      const archive = await buildCurrentArchive();
      const { blob, filename } = exportArchiveAsJson(archive, {
        includeImagesInJson: embedImagesInJson
      });
      triggerBrowserDownload(blob, filename);
      setToastMessage({
        kind: 'success',
        text: `فایل ${filename} با موفقیت ذخیره شد (${formatBytesFa(blob.size)}).`
      });
    } catch (err) {
      setToastMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'خطا در تولید فایل JSON.'
      });
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportHtml = async () => {
    if (selectedIds.length === 0) return;
    setIsExporting('HTML');
    setToastMessage(null);
    try {
      const archive = await buildCurrentArchive();
      const html = buildStandaloneHtmlReport(archive, { useRelativeImagePaths: false });
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const filename = `${buildArchiveFilenameBase(currentAsset.symbol, activeTimeframe)}-report.html`;
      triggerBrowserDownload(blob, filename);
      setToastMessage({
        kind: 'success',
        text: `گزارش مصور HTML شامل ${archive.meta.totalImages} تصویر ذخیره شد.`
      });
    } catch (err) {
      setToastMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'خطا در ساخت گزارش HTML.'
      });
    } finally {
      setIsExporting(null);
    }
  };

  const handleCopyJson = async () => {
    if (selectedIds.length === 0) return;
    try {
      const archive = await buildCurrentArchive();
      const { json } = exportArchiveAsJson(archive, { includeImagesInJson: false });
      await navigator.clipboard?.writeText(json);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
      setToastMessage({ kind: 'success', text: 'ساختار JSON سناریوها در کلیپ‌بورد کپی شد.' });
    } catch {
      setToastMessage({ kind: 'error', text: 'کپی در کلیپ‌بورد در دسترس نیست.' });
    }
  };

  const processIncomingFile = async (file: File) => {
    setIsParsingImport(true);
    setImportError(null);
    try {
      const activeSc = scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
      const parsed = await parseImportedFile(file, activeTimeframe, {
        id: activeSc?.id || 'unassigned',
        name: activeSc?.name || currentAsset.symbol
      });
      setParsedImport(parsed);
      setImportSelectedIds(parsed.scenarios.map(s => s.id));
      setSwitchToImportedAssetTf(
        Boolean(
          parsed.asset &&
            (parsed.asset.id !== currentAsset.id || parsed.timeframe !== activeTimeframe)
        )
      );
      setRestoreWizard(Boolean(parsed.wizardDraft));
    } catch (err) {
      setParsedImport(null);
      setImportError(
        err instanceof Error ? err.message : 'فایل انتخاب‌شده قابل خواندن نیست.'
      );
    } finally {
      setIsParsingImport(false);
    }
  };

  const handleParsePastedJson = () => {
    if (!pastedJsonText.trim()) return;
    setImportError(null);
    try {
      const parsed = parseImportedJsonText(pastedJsonText, 'pasted-scenarios.json', activeTimeframe);
      setParsedImport(parsed);
      setImportSelectedIds(parsed.scenarios.map(s => s.id));
      setShowPasteJson(false);
      setPastedJsonText('');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'متن JSON معتبر نیست.'
      );
    }
  };

  const handleConfirmImport = () => {
    if (!parsedImport) return;
    if (parsedImport.sourceKind === 'IMAGE_ONLY') {
      if (parsedImport.images.length > 0) {
        onAddAttachedImages(parsedImport.images);
        setToastMessage({
          kind: 'success',
          text: `${parsedImport.images.length} تصویر با موفقیت به گالری سناریوها اضافه شد.`
        });
        setParsedImport(null);
        setActiveTab('EXPORT');
      }
      return;
    }

    if (importSelectedIds.length === 0) {
      setImportError('حداقل یک سناریو را برای ورود انتخاب کنید.');
      return;
    }

    const selectedSet = new Set(importSelectedIds);
    const matchingImages = parsedImport.images.filter(
      img => img.kind === 'USER_ATTACHMENT' || selectedSet.has(img.scenarioId)
    );

    onApplyImport({
      parsed: parsedImport,
      selectedScenarioIds: importSelectedIds,
      mode: importMode,
      switchToImportedAssetTf,
      restoreWizard: Boolean(parsedImport.wizardDraft && restoreWizard),
      selectedImages: matchingImages
    });
    setParsedImport(null);
    onClose();
  };

  if (!isOpen) return null;

  const selectedSnapshotImages: ScenarioImageAsset[] = includeAutoImages
    ? selectedScenarios
        .map(sc => snapshotsById[sc.id])
        .filter((img): img is ScenarioImageAsset => Boolean(img))
    : [];

  const allPreviewImages = [...selectedSnapshotImages, ...attachedImages];

  return (
    <div
      data-testid="scenario-export-import-modal"
      role="dialog"
      aria-modal="true"
      aria-label="مرکز خروجی و ورودی سناریوها و تصاویر"
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        className="w-full h-[94dvh] sm:h-auto sm:max-h-[88dvh] sm:max-w-5xl bg-white dark:bg-[#0b1220] border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              خروجی و ورودی سناریوها و تصاویر چارت
            </h2>
            <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
              <span>{currentAsset.symbol}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums" dir="ltr">{activeTimeframe}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="tabular-nums">{scenarios.length} سناریو</span>
              {totalSubScenarioCount > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="tabular-nums">{totalSubScenarioCount} زیرموج فرکتال</span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Clean Segmented Mode Switch */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                data-testid="archive-tab-export"
                onClick={() => setActiveTab('EXPORT')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === 'EXPORT'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>خروجی گرفتن</span>
              </button>
              <button
                type="button"
                data-testid="archive-tab-import"
                onClick={() => setActiveTab('IMPORT')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === 'IMPORT'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>ورودی و بازیابی</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن پنجره"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Toast Banner */}
        {toastMessage && (
          <div
            role="status"
            className={`px-4 sm:px-6 py-2.5 border-b text-xs font-medium flex items-center justify-between gap-2 shrink-0 ${
              toastMessage.kind === 'success'
                ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toastMessage.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              <span className="truncate">{toastMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              aria-label="بستن پیام"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════════
            EXPORT TAB
           ═════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'EXPORT' && (
          <>
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200 dark:divide-slate-800 min-h-0">
              {/* Right Pane (RTL Start): Scenario Selection & Package Contents */}
              <div className="lg:col-span-5 p-4 sm:p-5 space-y-5 overflow-y-auto">
                {/* Scenario Selection Header */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      انتخاب سناریوها ({selectedIds.length} از {scenarios.length})
                    </h3>
                    <div className="flex items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSelectedIds(scenarios.map(s => s.id))}
                        className="px-2 py-1 rounded-md text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/40 font-medium transition-colors"
                      >
                        همه
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIds(
                            approvedScenarioIds.length > 0 ? approvedScenarioIds : scenarios.map(s => s.id)
                          )
                        }
                        className="px-2 py-1 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-300 dark:hover:bg-emerald-950/40 font-medium transition-colors"
                      >
                        تاییدشده‌ها ({approvedScenarioIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds(activeScenarioId ? [activeScenarioId] : [])}
                        className="px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 font-medium transition-colors"
                      >
                        فعال
                      </button>
                    </div>
                  </div>

                  {/* Clean Scenario Checklist */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 max-h-60 overflow-y-auto">
                    {scenarios.map(sc => {
                      const checked = selectedIds.includes(sc.id);
                      const patternFa = PATTERN_LABELS_FA[sc.patternType] || sc.patternType;
                      const approved = isScenarioApproved(sc, candles);
                      return (
                        <label
                          key={sc.id}
                          className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                            checked
                              ? 'bg-indigo-50/45 dark:bg-indigo-950/20'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleScenarioSelection(sc.id)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: sc.color || '#38bdf8' }}
                              />
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {sc.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span>{patternFa}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">اعتبار {Math.round(sc.validityScore)}%</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{sc.vertices.length} نقطه</span>
                              {!approved && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-600 dark:text-amber-400">نیازمند بررسی</span>
                                </>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Package Contents Checkboxes */}
                <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    محتویات بسته خروجی
                  </h3>
                  <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeAutoImages}
                          onChange={e => setIncludeAutoImages(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>تصاویر باکیفیت چارت هر سناریو (PNG 16:9)</span>
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {includeAutoImages ? selectedIds.length : 0} تصویر
                      </span>
                    </label>

                    <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeSubScenarios}
                          onChange={e => setIncludeSubScenarios(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>درخت فرکتال و زیرموج‌های شمارش‌شده</span>
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {totalSubScenarioCount} زیرموج
                      </span>
                    </label>

                    <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeOverlayFlags}
                          onChange={e => setIncludeOverlayFlags(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>تنظیمات لایه‌های چارت (PRZ، TMV، فیبو، مسیر پیش‌بینی)</span>
                      </span>
                    </label>

                    {wizardDraft && (
                      <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={includeWizard}
                            onChange={e => setIncludeWizard(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>پیشرفت و سناریوهای ویزارد گام‌به‌گام</span>
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          گام {wizardDraft.step}
                        </span>
                      </label>
                    )}

                    <label className="flex items-center justify-between gap-2 cursor-pointer py-1">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={embedImagesInJson}
                          onChange={e => setEmbedImagesInJson(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>جاسازی تصاویر در خروجی تک‌فایلی JSON</span>
                      </span>
                    </label>
                  </div>
                </div>

                {/* Optional Notes */}
                <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                  <label
                    htmlFor="archive-notes-input"
                    className="block text-xs font-bold text-slate-900 dark:text-white"
                  >
                    یادداشت تحلیلگر (اختیاری)
                  </label>
                  <textarea
                    id="archive-notes-input"
                    rows={2}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="مثلاً: پایان موج‌شماری کلان تایم‌فریم روزانه، آماده برای بررسی زیرموج ۴..."
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  />
                </div>
              </div>

              {/* Left Pane (RTL End): Live Visual Chart Snapshot Gallery */}
              <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col gap-3.5 bg-slate-50/50 dark:bg-[#080d18] overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      پیش‌نمایش تصاویر خروجی ({allPreviewImages.length})
                    </h3>
                    {isRenderingSnapshots && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>در حال رندر چارت‌ها...</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Chart Image Theme Toggle */}
                    <div className="flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSnapshotTheme('dark')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors ${
                          snapshotTheme === 'dark'
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Moon className="w-3 h-3" />
                        <span>تیره</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSnapshotTheme('light')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors ${
                          snapshotTheme === 'light'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Sun className="w-3 h-3" />
                        <span>روشن</span>
                      </button>
                    </div>

                    {/* Attach Custom Chart Screenshot */}
                    <input
                      ref={attachImageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      multiple
                      className="hidden"
                      onChange={e => {
                        void handleAttachCustomImages(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => attachImageInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>افزودن تصویر پیوست</span>
                    </button>
                  </div>
                </div>

                {/* Gallery Grid */}
                {allPreviewImages.length === 0 ? (
                  <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center p-6 text-center gap-2">
                    <FileImage className="w-8 h-8 text-slate-400 dark:text-slate-600" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      تصویری برای خروجی انتخاب نشده است
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
                      حداقل یک سناریو انتخاب کنید یا گزینه «تصاویر باکیفیت چارت» را فعال نمایید تا پیش‌نمایش هر سناریو تولید شود.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {allPreviewImages.map(img => (
                      <div
                        key={img.id}
                        className="group rounded-xl overflow-hidden bg-white dark:bg-[#0d1526] border border-slate-200 dark:border-slate-800 flex flex-col"
                      >
                        <div className="relative aspect-video bg-slate-950 overflow-hidden">
                          <img
                            src={img.dataUrl}
                            alt={img.scenarioName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                          <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-end gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => setLightboxImage(img)}
                              title="بزرگ‌نمایی تصویر"
                              className="p-1.5 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-white transition-colors"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerDataUrlDownload(img.dataUrl, img.filename.split('/').pop() || 'chart.png')}
                              title="دانلود این تصویر (PNG)"
                              className="p-1.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            {img.kind === 'USER_ATTACHMENT' && (
                              <button
                                type="button"
                                onClick={() => onRemoveAttachedImage(img.id)}
                                title="حذف تصویر پیوست"
                                className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate">
                              {img.scenarioName}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              <span>{img.kind === 'AUTO_CHART' ? 'چارت خودکار' : 'تصویر پیوست'}</span>
                              <span className="mx-1" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums" dir="ltr">
                                {img.timeframe}
                              </span>
                              {img.width && img.height && (
                                <>
                                  <span className="mx-1" aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums" dir="ltr">
                                    {img.width}×{img.height}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Export Footer Bar */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1220] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  data-testid="archive-export-json-btn"
                  disabled={selectedIds.length === 0 || isExporting !== null}
                  onClick={() => void handleExportJson()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-45 whitespace-nowrap transition-colors"
                >
                  {isExporting === 'JSON' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileJson className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  )}
                  <span>{embedImagesInJson ? 'فایل JSON + تصاویر' : 'فایل JSON سبک'}</span>
                </button>

                <button
                  type="button"
                  data-testid="archive-export-html-btn"
                  disabled={selectedIds.length === 0 || isExporting !== null}
                  onClick={() => void handleExportHtml()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-45 whitespace-nowrap transition-colors"
                >
                  {isExporting === 'HTML' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>گزارش مصور HTML</span>
                </button>

                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={() => void handleCopyJson()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 text-xs font-semibold disabled:opacity-45 whitespace-nowrap transition-colors"
                >
                  {copiedJson ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedJson ? 'کپی شد' : 'کپی JSON'}</span>
                </button>
              </div>

              {/* Dominant Primary CTA */}
              <button
                type="button"
                data-testid="archive-export-zip-btn"
                disabled={selectedIds.length === 0 || isExporting !== null}
                onClick={() => void handleExportZip()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold disabled:opacity-45 whitespace-nowrap transition-colors shadow-xs"
              >
                {isExporting === 'ZIP' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Archive className="w-4 h-4 shrink-0" />
                )}
                <span>دانلود بسته کامل ZIP (سناریوها + تصاویر)</span>
              </button>
            </div>
          </>
        )}

        {/* ═════════════════════════════════════════════════════════════════════
            IMPORT TAB
           ═════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'IMPORT' && (
          <>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 min-h-0">
              {/* Universal Drag & Drop Zone */}
              <div
                data-testid="archive-import-dropzone"
                onDragOver={e => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void processIncomingFile(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-colors ${
                  isDragOver
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500/70 bg-slate-50/70 dark:bg-slate-900/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,.json,.fei.json,image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) void processIncomingFile(file);
                    e.target.value = '';
                  }}
                />
                <div className="mx-auto w-11 h-11 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  {isParsingImport ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                </div>
                <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                  فایل خروجی را اینجا بکشید و رها کنید یا برای انتخاب کلیک کنید
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  پشتیبانی کامل از بسته‌های <span className="font-mono" dir="ltr">.zip</span>، فایل‌های <span className="font-mono" dir="ltr">.fei.json</span> / <span className="font-mono" dir="ltr">.json</span> (نسخه جدید و قدیم) و تصاویر چارت (<span className="font-mono" dir="ltr">PNG, JPG, WebP</span>)
                </p>
                <div className="mt-4 flex items-center justify-center gap-3">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    انتخاب فایل از سیستم
                  </span>
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      setShowPasteJson(prev => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>جای‌گذاری مستقیم متن JSON</span>
                  </button>
                </div>
              </div>

              {/* Optional Paste JSON Box */}
              {showPasteJson && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5 text-indigo-500" />
                      جای‌گذاری JSON سناریوها
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPasteJson(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      بستن
                    </button>
                  </div>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={pastedJsonText}
                    onChange={e => setPastedJsonText(e.target.value)}
                    placeholder='{"format":"FEI_ELLIOTT_ARCHIVE", ...}'
                    className="w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!pastedJsonText.trim()}
                      onClick={handleParsePastedJson}
                      className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-45 transition-colors"
                    >
                      بررسی و پیش‌نمایش
                    </button>
                  </div>
                </div>
              )}

              {/* Import Error */}
              {importError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Parsed Archive Preview & Selective Restore Controls */}
              {parsedImport && (
                <div
                  data-testid="archive-import-preview"
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1526] divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden"
                >
                  {/* Archive Summary Header */}
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          فایل آماده بازیابی: {parsedImport.sourceFilename}
                        </span>
                      </div>
                      <div className="text-[11.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                        {parsedImport.asset && (
                          <>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {parsedImport.asset.symbol} ({parsedImport.asset.name})
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        {parsedImport.timeframe && (
                          <>
                            <span className="font-mono tabular-nums" dir="ltr">
                              {parsedImport.timeframe}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="tabular-nums">{parsedImport.scenarios.length} سناریو</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{parsedImport.images.length} تصویر</span>
                        {parsedImport.exportedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{new Date(parsedImport.exportedAt).toLocaleDateString('fa-IR')}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setParsedImport(null)}
                      className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                    >
                      انتخاب فایل دیگر
                    </button>
                  </div>

                  {/* Warnings or Analyst Notes */}
                  {(parsedImport.notes || parsedImport.warnings.length > 0) && (
                    <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-900/40 space-y-1.5 text-xs">
                      {parsedImport.notes && (
                        <p className="text-slate-700 dark:text-slate-300">
                          <span className="font-bold">یادداشت فایل:</span> {parsedImport.notes}
                        </p>
                      )}
                      {parsedImport.warnings.map((w, i) => (
                        <p key={i} className="text-amber-700 dark:text-amber-300">
                          {w}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Import Mode & Scenarios Checklist */}
                  {parsedImport.scenarios.length > 0 && (
                    <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-6 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                            سناریوهای موجود در فایل ({importSelectedIds.length} از {parsedImport.scenarios.length})
                          </h4>
                          <button
                            type="button"
                            onClick={() =>
                              setImportSelectedIds(
                                importSelectedIds.length === parsedImport.scenarios.length
                                  ? []
                                  : parsedImport.scenarios.map(s => s.id)
                              )
                            }
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {importSelectedIds.length === parsedImport.scenarios.length
                              ? 'لغو انتخاب همه'
                              : 'انتخاب همه'}
                          </button>
                        </div>

                        <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 max-h-52 overflow-y-auto">
                          {parsedImport.scenarios.map(sc => {
                            const checked = importSelectedIds.includes(sc.id);
                            const patternFa = PATTERN_LABELS_FA[sc.patternType] || sc.patternType;
                            return (
                              <label
                                key={sc.id}
                                className="flex items-start gap-2.5 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setImportSelectedIds(prev =>
                                      prev.includes(sc.id)
                                        ? prev.filter(x => x !== sc.id)
                                        : [...prev, sc.id]
                                    )
                                  }
                                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: sc.color || '#38bdf8' }}
                                    />
                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {sc.name}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    <span>{patternFa}</span>
                                    <span className="mx-1" aria-hidden="true">·</span>
                                    <span className="tabular-nums">اعتبار {Math.round(sc.validityScore)}%</span>
                                    <span className="mx-1" aria-hidden="true">·</span>
                                    <span className="tabular-nums">{sc.vertices.length} نقطه</span>
                                  </div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="lg:col-span-6 space-y-3.5">
                        <div className="space-y-2">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                            نحوه اعمال در میزکار
                          </h4>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setImportMode('MERGE')}
                              className={`p-3 rounded-xl border text-right transition-colors ${
                                importMode === 'MERGE'
                                  ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/35 text-slate-900 dark:text-white'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                              }`}
                            >
                              <div className="text-xs font-bold">ادغام هوشمند (Merge)</div>
                              <p className="mt-0.5 text-[11px] opacity-80">
                                حفظ سناریوهای فعلی و افزودن موارد جدید بدون تداخل
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setImportMode('REPLACE')}
                              className={`p-3 rounded-xl border text-right transition-colors ${
                                importMode === 'REPLACE'
                                  ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/35 text-slate-900 dark:text-white'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                              }`}
                            >
                              <div className="text-xs font-bold">جایگزینی کامل (Replace)</div>
                              <p className="mt-0.5 text-[11px] opacity-80">
                                بازگردانی دقیق وضعیت ذخیره‌شده فایل در میزکار
                              </p>
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                          {parsedImport.asset &&
                            (parsedImport.asset.id !== currentAsset.id ||
                              parsedImport.timeframe !== activeTimeframe) && (
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={switchToImportedAssetTf}
                                  onChange={e => setSwitchToImportedAssetTf(e.target.checked)}
                                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span>
                                  انتقال خودکار به نماد{' '}
                                  <strong className="font-mono" dir="ltr">
                                    {parsedImport.asset.symbol}
                                  </strong>{' '}
                                  ({parsedImport.timeframe})
                                </span>
                              </label>
                            )}

                          {parsedImport.wizardDraft && (
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={restoreWizard}
                                onChange={e => setRestoreWizard(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span>
                                بازیابی وضعیت ویزارد گام‌به‌گام (گام {parsedImport.wizardDraft.step})
                              </span>
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Imported Images Visual Gallery */}
                  {parsedImport.images.length > 0 && (
                    <div className="p-4 space-y-2.5 bg-slate-50/50 dark:bg-[#080d18]">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-500" />
                        تصاویر همراه فایل ({parsedImport.images.length})
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {parsedImport.images.map(img => (
                          <div
                            key={img.id}
                            className="group rounded-xl overflow-hidden bg-white dark:bg-[#0d1526] border border-slate-200 dark:border-slate-800"
                          >
                            <div className="relative aspect-video bg-slate-950 overflow-hidden">
                              <img
                                src={img.dataUrl}
                                alt={img.scenarioName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setLightboxImage(img)}
                                  title="بزرگ‌نمایی"
                                  className="p-1.5 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-white"
                                >
                                  <Maximize2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerDataUrlDownload(
                                      img.dataUrl,
                                      img.filename.split('/').pop() || 'imported-chart.png'
                                    )
                                  }
                                  title="ذخیره تصویر"
                                  className="p-1.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {img.scenarioName}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Import Footer Bar */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1220] flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {parsedImport
                  ? parsedImport.sourceKind === 'IMAGE_ONLY'
                    ? `${parsedImport.images.length} تصویر آماده افزودن به گالری`
                    : `${importSelectedIds.length} سناریو و ${parsedImport.images.length} تصویر آماده اعمال`
                  : 'یک فایل ZIP، JSON یا تصویر انتخاب کنید'}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  data-testid="archive-import-confirm-btn"
                  disabled={
                    !parsedImport ||
                    (parsedImport.sourceKind !== 'IMAGE_ONLY' && importSelectedIds.length === 0)
                  }
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold disabled:opacity-45 whitespace-nowrap transition-colors shadow-xs"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>
                    {parsedImport?.sourceKind === 'IMAGE_ONLY'
                      ? 'افزودن تصویر به گالری'
                      : 'اعمال و بازیابی سناریوها'}
                  </span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Crisp Fullscreen Image Lightbox */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="پیش‌نمایش تمام‌صفحه تصویر چارت"
          className="fixed inset-0 z-[95] bg-slate-950/90 backdrop-blur-sm flex flex-col p-4 sm:p-6"
          onClick={e => {
            if (e.target === e.currentTarget) setLightboxImage(null);
          }}
        >
          <div className="flex items-center justify-between gap-3 pb-3 text-white">
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{lightboxImage.scenarioName}</div>
              <div className="text-xs text-slate-300 font-mono" dir="ltr">
                {lightboxImage.filename}
                {lightboxImage.width && lightboxImage.height
                  ? ` · ${lightboxImage.width}×${lightboxImage.height}`
                  : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  triggerDataUrlDownload(
                    lightboxImage.dataUrl,
                    lightboxImage.filename.split('/').pop() || 'elliott-chart.png'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود PNG</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="بستن بزرگ‌نمایی"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <img
              src={lightboxImage.dataUrl}
              alt={lightboxImage.scenarioName}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full object-contain rounded-xl border border-white/15 shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
