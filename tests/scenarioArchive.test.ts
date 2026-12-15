import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SUPPORTED_ASSETS, generateAllTimeframesForAsset } from '../src/data/sampleMarketData';
import { RulesEngine } from '../src/engine/rulesEngine';
import {
  buildScenarioArchive,
  exportArchiveAsJson,
  exportArchiveAsZip,
  parseImportedFile,
  parseImportedJsonText,
  prepareImportedScenariosForWorkspace
} from '../src/engine/scenarioArchiveEngine';
import { ScenarioExportImportModal } from '../src/components/ScenarioExportImportModal';

describe('Scenario Archive Export/Import Engine & Modal', () => {
  const asset = SUPPORTED_ASSETS[0];
  const multiTf = generateAllTimeframesForAsset(asset.id, asset.timeframes);
  const candles = multiTf['1D'] || [];
  const scenarios = RulesEngine.generateCandidateScenarios(candles, '1D', 'PRIMARY').slice(0, 2);

  it('builds a V2 archive with chart images and round-trips through ZIP cleanly', async () => {
    const archive = await buildScenarioArchive({
      asset,
      timeframe: '1D',
      theme: 'dark',
      scenarios,
      selectedScenarioIds: scenarios.map(s => s.id),
      activeScenarioId: scenarios[0].id,
      candles,
      candlesByTf: multiTf,
      notes: 'تست آرشیو کامل با تصاویر'
    });

    expect(archive.format).toBe('FEI_ELLIOTT_ARCHIVE');
    expect(archive.version).toBe(2);
    expect(archive.studio.scenarios.length).toBe(scenarios.length);
    expect(archive.images.length).toBe(scenarios.length);
    expect(archive.images[0].dataUrl.startsWith('data:image/')).toBe(true);

    const { blob, filename } = await exportArchiveAsZip(archive);
    expect(filename.endsWith('.zip')).toBe(true);
    expect(blob.size).toBeGreaterThan(200);

    const zipFile = new File([blob], filename, { type: 'application/zip' });
    const parsed = await parseImportedFile(zipFile, '1D');

    expect(parsed.sourceKind).toBe('ZIP');
    expect(parsed.scenarios.length).toBe(scenarios.length);
    expect(parsed.images.length).toBe(scenarios.length);
    expect(parsed.notes).toBe('تست آرشیو کامل با تصاویر');
    expect(parsed.asset?.symbol).toBe(asset.symbol);
  });

  it('supports V2 JSON export/import and legacy V1 ApprovedScenarioExportBundle import', async () => {
    const archive = await buildScenarioArchive({
      asset,
      timeframe: '1D',
      theme: 'light',
      scenarios,
      selectedScenarioIds: [scenarios[0].id],
      activeScenarioId: scenarios[0].id,
      candles
    });

    const { json, filename } = exportArchiveAsJson(archive, { includeImagesInJson: true });
    expect(filename.endsWith('.fei.json')).toBe(true);

    const parsedV2 = parseImportedJsonText(json, filename, '1D');
    expect(parsedV2.sourceKind).toBe('JSON_V2');
    expect(parsedV2.scenarios.length).toBe(1);
    expect(parsedV2.images.length).toBe(1);

    // Legacy V1 export compatibility
    const legacy = RulesEngine.exportApprovedScenariosToJson(scenarios, {
      candles,
      timeframe: '1D'
    });
    const parsedLegacy = parseImportedJsonText(legacy.json, 'legacy.json', '1D');
    expect(parsedLegacy.sourceKind).toBe('JSON_V1_LEGACY');
    expect(parsedLegacy.scenarios.length).toBeGreaterThan(0);
  });

  it('deduplicates scenario IDs safely in MERGE mode and remaps linked images', async () => {
    const archive = await buildScenarioArchive({
      asset,
      timeframe: '1D',
      theme: 'dark',
      scenarios,
      selectedScenarioIds: scenarios.map(s => s.id),
      activeScenarioId: scenarios[0].id,
      candles
    });

    const prepared = prepareImportedScenariosForWorkspace({
      importedScenarios: archive.studio.scenarios,
      existingScenarios: scenarios,
      mode: 'MERGE',
      candles,
      images: archive.images
    });

    expect(prepared.nextScenarios.length).toBe(scenarios.length * 2);
    const uniqueIds = new Set(prepared.nextScenarios.map(s => s.id));
    expect(uniqueIds.size).toBe(prepared.nextScenarios.length);
    expect(prepared.remappedImages.length).toBe(archive.images.length);
    expect(prepared.remappedImages[0].scenarioId).not.toBe(scenarios[0].id);
  });

  it('renders ScenarioExportImportModal cleanly in SSR', () => {
    const html = renderToStaticMarkup(
      React.createElement(ScenarioExportImportModal, {
        isOpen: true,
        initialTab: 'EXPORT',
        onClose: () => {},
        currentAsset: asset,
        activeTimeframe: '1D',
        defaultTheme: 'dark',
        scenarios,
        activeScenarioId: scenarios[0].id,
        candles,
        attachedImages: [],
        onAddAttachedImages: () => {},
        onRemoveAttachedImage: () => {},
        onApplyImport: () => {}
      })
    );

    expect(html).toContain('خروجی و ورودی سناریوها و تصاویر چارت');
    expect(html).toContain('دانلود بسته کامل ZIP');
  });
});
