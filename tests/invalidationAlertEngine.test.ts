/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Automated tests for invalidation price alert evaluation, localStorage persistence, and panel rendering.
 */

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  InvalidationAlertConfig,
  evaluateInvalidationAlert,
  loadInvalidationAlerts,
  removeInvalidationAlert,
  upsertInvalidationAlert
} from '../src/engine/invalidationAlertEngine';
import { InvalidationAlertPanel } from '../src/components/InvalidationAlertPanel';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    }
  };
}

describe('Invalidation Price Alert Engine', () => {
  it('evaluates BULLISH safe, approaching, and breached levels accurately', () => {
    const alert = {
      direction: 'BULLISH' as const,
      invalidationPrice: 100,
      triggerMode: 'APPROACH_2PCT' as const,
      scenarioName: 'سیکل صعودی'
    };

    expect(evaluateInvalidationAlert(alert, 110).status).toBe('SAFE');
    expect(evaluateInvalidationAlert(alert, 101.5).status).toBe('APPROACHING');
    expect(evaluateInvalidationAlert(alert, 100).status).toBe('BREACHED');
    expect(evaluateInvalidationAlert(alert, 95).status).toBe('BREACHED');
  });

  it('evaluates BEARISH safe, approaching, and breached levels accurately', () => {
    const alert = {
      direction: 'BEARISH' as const,
      invalidationPrice: 200,
      triggerMode: 'APPROACH_1PCT' as const,
      scenarioName: 'سیکل نزولی'
    };

    expect(evaluateInvalidationAlert(alert, 180).status).toBe('SAFE');
    expect(evaluateInvalidationAlert(alert, 198.5).status).toBe('APPROACHING');
    expect(evaluateInvalidationAlert(alert, 200).status).toBe('BREACHED');
    expect(evaluateInvalidationAlert(alert, 205).status).toBe('BREACHED');
  });

  it('respects BREAK-only mode without firing approaching alerts', () => {
    const alert = {
      direction: 'BULLISH' as const,
      invalidationPrice: 100,
      triggerMode: 'BREAK' as const,
      scenarioName: 'شکست مستقیم'
    };

    expect(evaluateInvalidationAlert(alert, 100.5).status).toBe('SAFE');
    expect(evaluateInvalidationAlert(alert, 99.9).status).toBe('BREACHED');
  });

  it('persists, updates, and removes alert configs in storage cleanly', () => {
    const storage = createMemoryStorage();
    const cfg: InvalidationAlertConfig = {
      id: 'alert-sc1',
      scenarioId: 'sc1',
      scenarioName: 'سناریوی اصلی',
      patternType: 'IDEAL_CYCLE',
      direction: 'BULLISH',
      invalidationPrice: 60000,
      enabled: true,
      soundEnabled: true,
      visualEnabled: true,
      triggerMode: 'APPROACH_1PCT'
    };

    upsertInvalidationAlert(cfg, storage);
    expect(loadInvalidationAlerts(storage)).toHaveLength(1);

    // Update existing scenario alert price
    upsertInvalidationAlert({ ...cfg, invalidationPrice: 61500 }, storage);
    const updated = loadInvalidationAlerts(storage);
    expect(updated).toHaveLength(1);
    expect(updated[0].invalidationPrice).toBe(61500);

    removeInvalidationAlert(cfg.id, storage);
    expect(loadInvalidationAlerts(storage)).toHaveLength(0);
  });

  it('renders InvalidationAlertPanel cleanly in SSR', () => {
    const html = renderToStaticMarkup(
      React.createElement(InvalidationAlertPanel, {
        activeScenarioId: 'sc1',
        activeScenarioName: 'سناریوی اصلی',
        activePatternType: 'IDEAL_CYCLE',
        activeDirection: 'BULLISH',
        activeInvalidationPrice: 62000,
        currentPrice: 64500,
        alerts: [
          {
            id: 'alert-sc1',
            scenarioId: 'sc1',
            scenarioName: 'سناریوی اصلی',
            patternType: 'IDEAL_CYCLE',
            direction: 'BULLISH',
            invalidationPrice: 62000,
            enabled: true,
            soundEnabled: true,
            visualEnabled: true,
            triggerMode: 'APPROACH_1PCT'
          }
        ],
        onUpsertAlert: () => {},
        onRemoveAlert: () => {},
        onResetAlertTrigger: () => {}
      })
    );

    expect(html).toContain('invalidation-alert-panel');
    expect(html).toContain('هشدار سطح ابطال موج‌شماری');
    expect(html).toContain('تست صدا');
  });
});
