/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditWorkspaceContext: App-wide host & synchronization bridge for the draggable,
 * 4-way dockable, resizable, fullscreen, and minimizable Evaluation & Audit Studio.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Candle, PatternFamily, WaveRole, WaveScenario, WaveVertex } from '../types/elliott';
import { RulesEngine, ValidationSummary } from '../engine/rulesEngine';
import { getPatternLabelShort } from '../engine/patternDrawingTools';
import {
  AuditWindowPrefs,
  AuditWorkspaceWindow,
  loadAuditWindowPrefs
} from './AuditWorkspaceWindow';
import { AuditWorkspaceTab, PatternValidator } from './PatternValidator';

export interface AuditLiveBinding {
  bindingKey: string;
  scenario: WaveScenario;
  candles: Candle[];
  parentRole: WaveRole;
  parentWaveLabel: string;
  onApplyPattern?: (pattern: PatternFamily) => void;
  onApplyVertices?: (vertices: WaveVertex[]) => void;
  onValidationComplete?: (summary: ValidationSummary) => void;
  onHighlightLeg?: (legIndex: number | null) => void;
  onUnlock?: () => void;
}

interface AuditWorkspaceContextValue {
  isOpen: boolean;
  prefs: AuditWindowPrefs;
  setPrefs: React.Dispatch<React.SetStateAction<AuditWindowPrefs>>;
  requestedTab: AuditWorkspaceTab | null;
  requestedTabNonce: number;
  openAudit: (tab?: AuditWorkspaceTab) => void;
  closeAudit: () => void;
  toggleAudit: () => void;
  setLiveBinding: (binding: AuditLiveBinding) => void;
  liveBinding: AuditLiveBinding | null;
}

const AuditWorkspaceContext = createContext<AuditWorkspaceContextValue | null>(null);

function computeCandlesSignature(candles: Candle[]): string {
  const len = candles.length;
  if (len === 0) return '0';
  const first = candles[0];
  const last = candles[len - 1];
  return `${len}:${first.timestamp}:${last.timestamp}:${last.close}`;
}

export const AuditWorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [prefs, setPrefs] = useState<AuditWindowPrefs>(() => loadAuditWindowPrefs());
  const [requestedTab, setRequestedTab] = useState<AuditWorkspaceTab | null>(null);
  const [requestedTabNonce, setRequestedTabNonce] = useState(0);
  const [liveBinding, setLiveBindingState] = useState<AuditLiveBinding | null>(null);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const liveBindingRef = useRef(liveBinding);
  liveBindingRef.current = liveBinding;

  // Escape closes app-wide audit window if open (unless fullscreen, which AuditWorkspaceWindow steps down first)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && prefsRef.current.mode !== 'FULLSCREEN') {
        const target = ev.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        setIsOpen(false);
        liveBindingRef.current?.onHighlightLeg?.(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const setLiveBinding = useCallback((binding: AuditLiveBinding) => {
    const nextCandleSig = computeCandlesSignature(binding.candles);
    setLiveBindingState(prev => {
      if (
        prev &&
        prev.bindingKey === binding.bindingKey &&
        prev.parentRole === binding.parentRole &&
        prev.parentWaveLabel === binding.parentWaveLabel &&
        prev.scenario === binding.scenario &&
        computeCandlesSignature(prev.candles) === nextCandleSig
      ) {
        return prev;
      }
      return binding;
    });
  }, []);

  const openAudit = useCallback((tab?: AuditWorkspaceTab) => {
    if (tab) {
      setRequestedTab(tab);
      setRequestedTabNonce(n => n + 1);
    }
    setIsOpen(true);
    setPrefs(prev => (prev.mode === 'MINIMIZED' ? { ...prev, mode: prev.lastNonMinMode } : prev));
  }, []);

  const closeAudit = useCallback(() => {
    setIsOpen(false);
    liveBindingRef.current?.onHighlightLeg?.(null);
  }, []);

  const toggleAudit = useCallback(() => {
    setIsOpen(prevOpen => {
      if (!prevOpen) {
        setPrefs(prev =>
          prev.mode === 'MINIMIZED' ? { ...prev, mode: prev.lastNonMinMode } : prev
        );
        return true;
      }
      if (prefsRef.current.mode === 'MINIMIZED') {
        setPrefs(prev => ({ ...prev, mode: prev.lastNonMinMode }));
        return true;
      }
      liveBindingRef.current?.onHighlightLeg?.(null);
      return false;
    });
  }, []);

  const value = useMemo<AuditWorkspaceContextValue>(
    () => ({
      isOpen,
      prefs,
      setPrefs,
      requestedTab,
      requestedTabNonce,
      openAudit,
      closeAudit,
      toggleAudit,
      setLiveBinding,
      liveBinding
    }),
    [
      isOpen,
      prefs,
      requestedTab,
      requestedTabNonce,
      openAudit,
      closeAudit,
      toggleAudit,
      setLiveBinding,
      liveBinding
    ]
  );

  return (
    <AuditWorkspaceContext.Provider value={value}>
      {children}
    </AuditWorkspaceContext.Provider>
  );
};

export function useOptionalAuditWorkspace(): AuditWorkspaceContextValue | null {
  return useContext(AuditWorkspaceContext);
}

/**
 * Registers the active workspace's live scenario/candles/callbacks with the App-Wide Audit Studio.
 * Uses a ref for callback properties and structural candle signatures so transient references never cause update loops.
 */
export function useRegisterAppAuditBinding(
  enabled: boolean,
  binding: AuditLiveBinding | null
): void {
  const ctx = useOptionalAuditWorkspace();
  const callbacksRef = useRef<{
    onApplyPattern?: AuditLiveBinding['onApplyPattern'];
    onApplyVertices?: AuditLiveBinding['onApplyVertices'];
    onValidationComplete?: AuditLiveBinding['onValidationComplete'];
    onHighlightLeg?: AuditLiveBinding['onHighlightLeg'];
    onUnlock?: AuditLiveBinding['onUnlock'];
  }>({});
  const latestBindingRef = useRef(binding);
  latestBindingRef.current = binding;

  if (binding) {
    callbacksRef.current = {
      onApplyPattern: binding.onApplyPattern,
      onApplyVertices: binding.onApplyVertices,
      onValidationComplete: binding.onValidationComplete,
      onHighlightLeg: binding.onHighlightLeg,
      onUnlock: binding.onUnlock
    };
  }

  const candlesSig = binding ? computeCandlesSignature(binding.candles) : '';

  useEffect(() => {
    const curr = latestBindingRef.current;
    if (!ctx || !enabled || !curr) return;
    ctx.setLiveBinding({
      bindingKey: curr.bindingKey,
      scenario: curr.scenario,
      candles: curr.candles,
      parentRole: curr.parentRole,
      parentWaveLabel: curr.parentWaveLabel,
      onApplyPattern: p => callbacksRef.current.onApplyPattern?.(p),
      onApplyVertices: v => callbacksRef.current.onApplyVertices?.(v),
      onValidationComplete: s => callbacksRef.current.onValidationComplete?.(s),
      onHighlightLeg: idx => callbacksRef.current.onHighlightLeg?.(idx),
      onUnlock: () => callbacksRef.current.onUnlock?.()
    });
    // Only re-sync when structural data actually changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ctx?.setLiveBinding,
    enabled,
    binding?.bindingKey,
    binding?.scenario,
    candlesSig,
    binding?.parentRole,
    binding?.parentWaveLabel
  ]);
}

export const AppAuditWorkspaceHost: React.FC = () => {
  const ctx = useOptionalAuditWorkspace();
  const live = ctx?.liveBinding || null;

  const liveSummary = useMemo(() => {
    if (!live) return null;
    return RulesEngine.validateStructure(
      live.scenario.patternType,
      live.scenario.vertices,
      live.scenario.direction,
      live.parentRole,
      live.parentWaveLabel,
      live.candles
    );
  }, [live]);

  if (!ctx || !ctx.isOpen || !live || !liveSummary) return null;

  const hardFailsCount = liveSummary.rules.filter(r => r.type === 'HARD' && !r.passed).length;
  const warningsCount = liveSummary.rules.filter(r => r.type !== 'HARD' && !r.passed).length;

  const dockOrderClass =
    ctx.prefs.mode === 'DOCK_RIGHT' || ctx.prefs.mode === 'DOCK_TOP'
      ? 'order-1 shrink-0 flex min-h-0'
      : ctx.prefs.mode === 'DOCK_LEFT' || ctx.prefs.mode === 'DOCK_BOTTOM'
      ? 'order-3 shrink-0 flex min-h-0'
      : 'contents';

  return (
    <div className={dockOrderClass} data-testid="app-wide-audit-host">
      <AuditWorkspaceWindow
        scope="APP"
        prefs={ctx.prefs}
        onChangePrefs={ctx.setPrefs}
        scenarioName={live.scenario.name}
        scenarioColor={live.scenario.color}
        patternLabel={getPatternLabelShort(live.scenario.patternType)}
        validityScore={liveSummary.validityScore}
        hardFailsCount={hardFailsCount}
        warningsCount={warningsCount}
        isLocked={live.scenario.isLocked}
        onToggleLock={live.onUnlock}
        onRevalidate={() => {
          const fresh = RulesEngine.validateStructure(
            live.scenario.patternType,
            live.scenario.vertices,
            live.scenario.direction,
            live.parentRole,
            live.parentWaveLabel,
            live.candles
          );
          live.onValidationComplete?.(fresh);
        }}
        onClose={ctx.closeAudit}
      >
        {({ isWideLayout }) => (
          <PatternValidator
            key={`${live.bindingKey}-${ctx.requestedTabNonce}`}
            scenario={live.scenario}
            candles={live.candles}
            parentRole={live.parentRole}
            parentWaveLabel={live.parentWaveLabel}
            onApplyPattern={live.onApplyPattern}
            onApplyVertices={live.onApplyVertices}
            onValidationComplete={live.onValidationComplete}
            onHighlightLeg={live.onHighlightLeg}
            onUnlock={live.onUnlock}
            onClose={ctx.closeAudit}
            variant="panel"
            embedded
            isWideLayout={isWideLayout}
            initialTab={ctx.requestedTab || 'ACTION_CENTER'}
          />
        )}
      </AuditWorkspaceWindow>
    </div>
  );
};
