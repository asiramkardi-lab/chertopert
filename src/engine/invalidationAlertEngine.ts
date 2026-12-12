/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Audio & visual alert engine for Elliott Wave Invalidation Price levels.
 * Persists user-configured alerts in localStorage and synthesizes chimes via Web Audio API.
 */

import { PatternFamily, WaveDirection } from '../types/elliott';

export const INVALIDATION_ALERTS_STORAGE_KEY = 'fei_invalidation_alerts_v1';

export type AlertTriggerMode = 'BREAK' | 'APPROACH_1PCT' | 'APPROACH_2PCT';
export type AlertEvalStatus = 'SAFE' | 'APPROACHING' | 'BREACHED';

export interface InvalidationAlertConfig {
  id: string;
  scenarioId: string;
  scenarioName: string;
  patternType: PatternFamily;
  direction: WaveDirection;
  invalidationPrice: number;
  enabled: boolean;
  soundEnabled: boolean;
  visualEnabled: boolean;
  triggerMode: AlertTriggerMode;
  triggeredStatus?: 'APPROACHING' | 'BREACHED' | null;
  triggeredAtIso?: string | null;
  lastCheckedPrice?: number | null;
}

export interface AlertEvaluationResult {
  status: AlertEvalStatus;
  distancePct: number; // positive when safe, 0 or negative when breached
  messageFa: string;
}

function getSafeStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadInvalidationAlerts(storage?: Storage): InvalidationAlertConfig[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(INVALIDATION_ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is InvalidationAlertConfig =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.scenarioId === 'string' &&
        typeof item.invalidationPrice === 'number' &&
        Number.isFinite(item.invalidationPrice)
    );
  } catch {
    return [];
  }
}

export function saveInvalidationAlerts(
  alerts: InvalidationAlertConfig[],
  storage?: Storage
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(INVALIDATION_ALERTS_STORAGE_KEY, JSON.stringify(alerts));
  } catch {
    // ignore quota errors
  }
}

export function upsertInvalidationAlert(
  alert: InvalidationAlertConfig,
  storage?: Storage
): InvalidationAlertConfig[] {
  const current = loadInvalidationAlerts(storage);
  const idx = current.findIndex(item => item.scenarioId === alert.scenarioId || item.id === alert.id);
  const next =
    idx === -1
      ? [alert, ...current]
      : current.map((item, i) => (i === idx ? { ...item, ...alert } : item));
  saveInvalidationAlerts(next, storage);
  return next;
}

export function removeInvalidationAlert(
  alertId: string,
  storage?: Storage
): InvalidationAlertConfig[] {
  const next = loadInvalidationAlerts(storage).filter(item => item.id !== alertId);
  saveInvalidationAlerts(next, storage);
  return next;
}

export function evaluateInvalidationAlert(
  alert: Pick<InvalidationAlertConfig, 'direction' | 'invalidationPrice' | 'triggerMode' | 'scenarioName'>,
  currentPrice: number
): AlertEvaluationResult {
  if (!Number.isFinite(currentPrice) || !Number.isFinite(alert.invalidationPrice) || alert.invalidationPrice <= 0) {
    return {
      status: 'SAFE',
      distancePct: 0,
      messageFa: 'سطح قیمتی نامعتبر یا داده در دسترس نیست.'
    };
  }

  const isBull = alert.direction === 'BULLISH';
  const rawDiff = isBull
    ? currentPrice - alert.invalidationPrice
    : alert.invalidationPrice - currentPrice;
  const distancePct = Math.round((rawDiff / alert.invalidationPrice) * 10000) / 100;

  if (rawDiff <= 0) {
    return {
      status: 'BREACHED',
      distancePct,
      messageFa: `سطح ابطال سناریوی «${alert.scenarioName}» در قیمت ${alert.invalidationPrice.toLocaleString()} شکسته شد (قیمت فعلی: ${currentPrice.toLocaleString()}).`
    };
  }

  const approachThreshold =
    alert.triggerMode === 'APPROACH_2PCT'
      ? 2
      : alert.triggerMode === 'APPROACH_1PCT'
      ? 1
      : 0;

  if (approachThreshold > 0 && distancePct <= approachThreshold) {
    return {
      status: 'APPROACHING',
      distancePct,
      messageFa: `قیمت (${currentPrice.toLocaleString()}) به فاصله ${distancePct}٪ سطح ابطال سناریوی «${alert.scenarioName}» (${alert.invalidationPrice.toLocaleString()}) رسیده است.`
    };
  }

  return {
    status: 'SAFE',
    distancePct,
    messageFa: `فاصله امن ${distancePct}٪ تا سطح ابطال (${alert.invalidationPrice.toLocaleString()}).`
  };
}

/**
 * Plays a crisp, non-intrusive Web Audio chime for visual/audio invalidation alerts.
 * Gracefully no-ops in SSR or when autoplay policies restrict AudioContext.
 */
export function playInvalidationAlertSound(kind: 'APPROACH' | 'BREACH'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'BREACH' ? [523.25, 392.0, 329.63] : [659.25, 587.33];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'BREACH' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(kind === 'BREACH' ? 0.14 : 0.08, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.14);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore audio context failures safely
  }
}
