/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditWorkspaceContext: App-wide host & synchronization bridge for the draggable,
 * 4-way dockable, resizable, fullscreen, and minimizable Evaluation & Audit Studio.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Candle, MarketType, PatternFamily, WaveRole, WaveScenario, WaveVertex } from '../types/elliott';
import { RulesEngine, ValidationSummary } from '../engine/rulesEngine';
import { getPatternLabelShort } from '../engine/patternDrawingTools';
import {
  AuditWindowPrefs,
  AuditWorkspaceWindow,
  loadAuditWindowPrefs
} from './AuditWorkspaceWindow';
import { AuditWorkspaceTab, PatternValidator } from './PatternValidator';
import { AuditBranchDescriptor, RealtimeScenarioAuditDeck } from './RealtimeScenarioAuditDeck';
import { TopDownPipelineAudit } from './TopDownPipelineAudit';
import { SmartRuleAlertWidget } from './SmartRuleAlertWidget';
import { WaveConfirmationReportModal } from './WaveConfirmationReportModal';
import { Activity, GitCommitHorizontal, ShieldCheck } from 'lucide-react';

export type AuditWindowSection = 'VALIDATOR' | 'SCENARIO_DECK' | 'PIPELINE';

export interface AuditLiveBinding {
  bindingKey: string;
  scenario: WaveScenario;
  scenarios?: WaveScenario[];
  candles: Candle[];
  candlesByTf?: Record<string, Candle[]>;
  marketType?: MarketType;
  timeframe?: string;
  treeBranches?: AuditBranchDescriptor[];
  parentRole: WaveRole;
  parentWaveLabel: string;
  onSelectScenario?: (scenarioId: string) => void;
  onApplyPattern?: (pattern: PatternFamily, targetScenarioId?: string) => void;
  onApplyVertices?: (vertices: WaveVertex[], targetScenarioId?: string) => void;
  onValidationComplete?: (summary: ValidationSummary, targetScenarioId?: string) => void;
  onHighlightLeg?: (legIndex: number | null) => void;
  onPromoteDegree?: () => void;
  onSelectTimeframe?: (tf: string) => void;
  onUnlock?: () => void;
}

interface AuditWorkspaceContextValue {
  isOpen: boolean;
  isClosing: boolean;
  prefs: AuditWindowPrefs;
  setPrefs: React.Dispatch<React.SetStateAction<AuditWindowPrefs>>;
  requestedTab: AuditWorkspaceTab | null;
  requestedTabNonce: number;
  openAudit: (tab?: AuditWorkspaceTab) => void;
  closeAudit: () => void;
  toggleAudit: () => void;
  setLiveBinding: (binding: AuditLiveBinding) => void;
  clearLiveBindingByPrefix: (prefix: string) => void;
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

export const AuditWorkspaceProvider: React.FC<{
  children: React.ReactNode;
  initialIsOpen?: boolean;
  initialLiveBinding?: AuditLiveBinding | null;
}> = ({ children, initialIsOpen = false, initialLiveBinding = null }) => {
  const [isOpen, setIsOpen] = useState(initialIsOpen);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const [prefs, setPrefs] = useState<AuditWindowPrefs>(() => loadAuditWindowPrefs());
  const [requestedTab, setRequestedTab] = useState<AuditWorkspaceTab | null>(null);
  const [requestedTabNonce, setRequestedTabNonce] = useState(0);
  const [liveBinding, setLiveBindingState] = useState<AuditLiveBinding | null>(initialLiveBinding);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const liveBindingRef = useRef(liveBinding);
  liveBindingRef.current = liveBinding;

  const triggerSmoothClose = useCallback(() => {
    liveBindingRef.current?.onHighlightLeg?.(null);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setIsClosing(false);
      setIsOpen(false);
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsClosing(false);
      setIsOpen(false);
    }, 240);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Escape closes app-wide audit window if open (unless fullscreen, which AuditWorkspaceWindow steps down first)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && prefsRef.current.mode !== 'FULLSCREEN') {
        const target = ev.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        triggerSmoothClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, triggerSmoothClose]);

  const setLiveBinding = useCallback((binding: AuditLiveBinding) => {
    const nextCandleSig = computeCandlesSignature(binding.candles);
    setLiveBindingState(prev => {
      if (
        prev &&
        prev.bindingKey === binding.bindingKey &&
        prev.parentRole === binding.parentRole &&
        prev.parentWaveLabel === binding.parentWaveLabel &&
        prev.scenario === binding.scenario &&
        prev.scenarios === binding.scenarios &&
        prev.treeBranches === binding.treeBranches &&
        prev.timeframe === binding.timeframe &&
        prev.marketType === binding.marketType &&
        computeCandlesSignature(prev.candles) === nextCandleSig
      ) {
        return prev;
      }
      return binding;
    });
  }, []);

  const clearLiveBindingByPrefix = useCallback((prefix: string) => {
    setLiveBindingState(prev => {
      if (prev && prev.bindingKey.startsWith(prefix)) {
        return null;
      }
      return prev;
    });
  }, []);

  const openAudit = useCallback((tab?: AuditWorkspaceTab) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsClosing(false);
    if (tab) {
      setRequestedTab(tab);
      setRequestedTabNonce(n => n + 1);
    }
    setIsOpen(true);
    setPrefs(prev => (prev.mode === 'MINIMIZED' ? { ...prev, mode: prev.lastNonMinMode } : prev));
  }, []);

  const closeAudit = useCallback(() => {
    triggerSmoothClose();
  }, [triggerSmoothClose]);

  const toggleAudit = useCallback(() => {
    if (!isOpen || isClosing) {
      openAudit();
      return;
    }
    if (prefsRef.current.mode === 'MINIMIZED') {
      setPrefs(prev => ({ ...prev, mode: prev.lastNonMinMode }));
      return;
    }
    triggerSmoothClose();
  }, [isOpen, isClosing, openAudit, triggerSmoothClose]);

  const value = useMemo<AuditWorkspaceContextValue>(
    () => ({
      isOpen,
      isClosing,
      prefs,
      setPrefs,
      requestedTab,
      requestedTabNonce,
      openAudit,
      closeAudit,
      toggleAudit,
      setLiveBinding,
      clearLiveBindingByPrefix,
      liveBinding
    }),
    [
      isOpen,
      isClosing,
      prefs,
      requestedTab,
      requestedTabNonce,
      openAudit,
      closeAudit,
      toggleAudit,
      setLiveBinding,
      clearLiveBindingByPrefix,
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
    onSelectScenario?: AuditLiveBinding['onSelectScenario'];
    onApplyPattern?: AuditLiveBinding['onApplyPattern'];
    onApplyVertices?: AuditLiveBinding['onApplyVertices'];
    onValidationComplete?: AuditLiveBinding['onValidationComplete'];
    onHighlightLeg?: AuditLiveBinding['onHighlightLeg'];
    onPromoteDegree?: AuditLiveBinding['onPromoteDegree'];
    onSelectTimeframe?: AuditLiveBinding['onSelectTimeframe'];
    onUnlock?: AuditLiveBinding['onUnlock'];
  }>({});
  const latestBindingRef = useRef(binding);
  latestBindingRef.current = binding;

  if (binding) {
    callbacksRef.current = {
      onSelectScenario: binding.onSelectScenario,
      onApplyPattern: binding.onApplyPattern,
      onApplyVertices: binding.onApplyVertices,
      onValidationComplete: binding.onValidationComplete,
      onHighlightLeg: binding.onHighlightLeg,
      onPromoteDegree: binding.onPromoteDegree,
      onSelectTimeframe: binding.onSelectTimeframe,
      onUnlock: binding.onUnlock
    };
  }

  const candlesSig = binding ? computeCandlesSignature(binding.candles) : '';

  useEffect(() => {
    const curr = latestBindingRef.current;
    if (!ctx) return;
    if (!enabled || !curr) {
      return;
    }
    ctx.setLiveBinding({
      bindingKey: curr.bindingKey,
      scenario: curr.scenario,
      scenarios: curr.scenarios,
      candles: curr.candles,
      candlesByTf: curr.candlesByTf,
      marketType: curr.marketType,
      timeframe: curr.timeframe,
      treeBranches: curr.treeBranches,
      parentRole: curr.parentRole,
      parentWaveLabel: curr.parentWaveLabel,
      onSelectScenario: id => callbacksRef.current.onSelectScenario?.(id),
      onApplyPattern: (p, targetId) => callbacksRef.current.onApplyPattern?.(p, targetId),
      onApplyVertices: (v, targetId) => callbacksRef.current.onApplyVertices?.(v, targetId),
      onValidationComplete: (s, targetId) => callbacksRef.current.onValidationComplete?.(s, targetId),
      onHighlightLeg: idx => callbacksRef.current.onHighlightLeg?.(idx),
      onPromoteDegree: () => callbacksRef.current.onPromoteDegree?.(),
      onSelectTimeframe: tf => callbacksRef.current.onSelectTimeframe?.(tf),
      onUnlock: () => callbacksRef.current.onUnlock?.()
    });
    // Only re-sync when structural data actually changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ctx?.setLiveBinding,
    enabled,
    binding?.bindingKey,
    binding?.scenario,
    binding?.scenarios,
    binding?.treeBranches,
    binding?.timeframe,
    binding?.marketType,
    candlesSig,
    binding?.parentRole,
    binding?.parentWaveLabel
  ]);
}

export const AppAuditWorkspaceHost: React.FC = () => {
  const ctx = useOptionalAuditWorkspace();
  const live = ctx?.liveBinding || null;
  const [windowSection, setWindowSection] = useState<AuditWindowSection>('VALIDATOR');
  const [reportScenarioId, setReportScenarioId] = useState<string | null>(null);

  // When a quick Audit CTA triggers (e.g. chart Evaluate Changes), switch back to primary Validator
  useEffect(() => {
    if (ctx?.requestedTabNonce) {
      setWindowSection('VALIDATOR');
    }
  }, [ctx?.requestedTabNonce]);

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

  const scenariosPool = useMemo(
    () => (live?.scenarios && live.scenarios.length > 0 ? live.scenarios : live ? [live.scenario] : []),
    [live]
  );

  const reportScenario = useMemo(() => {
    if (!reportScenarioId || !live) return null;
    if (reportScenarioId === live.scenario.id) return live.scenario;
    return (
      scenariosPool.find(s => s.id === reportScenarioId) ||
      live.treeBranches?.find(b => b.scenario.id === reportScenarioId)?.scenario ||
      live.scenario
    );
  }, [reportScenarioId, live, scenariosPool]);

  if (!ctx || !ctx.isOpen || !live || !liveSummary) return null;

  const hardFailsCount = liveSummary.rules.filter(r => r.type === 'HARD' && !r.passed).length;
  const warningsCount = liveSummary.rules.filter(r => r.type !== 'HARD' && !r.passed).length;
  const activeTimeframe = live.timeframe || live.scenario.timeframe || '1D';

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
        isClosing={ctx.isClosing}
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
          live.onValidationComplete?.(fresh, live.scenario.id);
        }}
        onClose={ctx.closeAudit}
      >
        {({ isWideLayout }) => (
          <div className="flex flex-col min-h-full">
            {/* Compact Audit Suite Switcher inside the Separate Box */}
            <div className="px-2.5 py-1.5 bg-slate-100/90 dark:bg-[#070c19] border-b border-slate-200 dark:border-slate-800/85 shrink-0">
              <div className="grid grid-cols-3 gap-1 bg-slate-200/70 dark:bg-slate-950 border border-slate-300/80 dark:border-slate-800 rounded-lg p-0.5 text-[10.5px]">
                <button
                  type="button"
                  data-testid="audit-window-section-validator"
                  onClick={() => setWindowSection('VALIDATOR')}
                  className={`py-1 px-1.5 rounded-md font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    windowSection === 'VALIDATOR'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>ممیزی ۴ مرحله‌ای</span>
                </button>
                <button
                  type="button"
                  data-testid="audit-window-section-deck"
                  onClick={() => setWindowSection('SCENARIO_DECK')}
                  className={`py-1 px-1.5 rounded-md font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    windowSection === 'SCENARIO_DECK'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Activity className="w-3 h-3 shrink-0" />
                  <span>پایش سناریوها ({scenariosPool.length})</span>
                </button>
                <button
                  type="button"
                  data-testid="audit-window-section-pipeline"
                  onClick={() => setWindowSection('PIPELINE')}
                  className={`py-1 px-1.5 rounded-md font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    windowSection === 'PIPELINE'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <GitCommitHorizontal className="w-3 h-3 shrink-0" />
                  <span>خط لوله ۱۱ گامه</span>
                </button>
              </div>
            </div>

            {windowSection === 'VALIDATOR' && (
              <PatternValidator
                key={`${live.bindingKey}-${ctx.requestedTabNonce}`}
                scenario={live.scenario}
                candles={live.candles}
                parentRole={live.parentRole}
                parentWaveLabel={live.parentWaveLabel}
                onApplyPattern={pattern => live.onApplyPattern?.(pattern, live.scenario.id)}
                onApplyVertices={verts => live.onApplyVertices?.(verts, live.scenario.id)}
                onValidationComplete={summary => live.onValidationComplete?.(summary, live.scenario.id)}
                onHighlightLeg={live.onHighlightLeg}
                onUnlock={live.onUnlock}
                onClose={ctx.closeAudit}
                variant="panel"
                embedded
                isWideLayout={isWideLayout}
                initialTab={ctx.requestedTab || 'ACTION_CENTER'}
              />
            )}

            {windowSection === 'SCENARIO_DECK' && (
              <div className="p-2.5 space-y-2.5">
                <RealtimeScenarioAuditDeck
                  scenarios={scenariosPool}
                  activeScenarioId={live.scenario.id}
                  candles={live.candles}
                  candlesByTf={live.candlesByTf}
                  treeBranches={live.treeBranches}
                  parentRole={live.parentRole}
                  parentWaveLabel={live.parentWaveLabel}
                  timeframe={activeTimeframe}
                  onSelectScenario={id => live.onSelectScenario?.(id)}
                  onApplyPattern={(pattern, targetId) =>
                    live.onApplyPattern?.(pattern, targetId || live.scenario.id)
                  }
                  onApplyVertices={(verts, targetId) =>
                    live.onApplyVertices?.(verts, targetId || live.scenario.id)
                  }
                  onOpenFullReport={id => setReportScenarioId(id)}
                  onHighlightLeg={live.onHighlightLeg}
                  onAutoValidatedScenario={(id, summary) =>
                    live.onValidationComplete?.(summary, id)
                  }
                />
                <SmartRuleAlertWidget
                  scenario={live.scenario}
                  candles={live.candles}
                  parentRole={live.parentRole}
                  parentWaveLabel={live.parentWaveLabel}
                  onApplyPattern={pattern => live.onApplyPattern?.(pattern, live.scenario.id)}
                />
              </div>
            )}

            {windowSection === 'PIPELINE' && (
              <div className="p-2.5 space-y-2.5">
                <TopDownPipelineAudit
                  candles={live.candles}
                  candlesByTf={live.candlesByTf}
                  scenario={live.scenario}
                  scenarios={scenariosPool}
                  marketType={live.marketType || 'CRYPTO'}
                  timeframe={activeTimeframe}
                  parentRole={live.parentRole}
                  parentWaveLabel={live.parentWaveLabel}
                  onPromoteDegree={live.onPromoteDegree}
                  onSelectTimeframe={live.onSelectTimeframe}
                />
              </div>
            )}
          </div>
        )}
      </AuditWorkspaceWindow>

      {reportScenario && (
        <WaveConfirmationReportModal
          key={reportScenario.id}
          isOpen={Boolean(reportScenarioId)}
          onClose={() => setReportScenarioId(null)}
          scenario={reportScenario}
          scenarios={scenariosPool}
          onSelectScenario={id => {
            setReportScenarioId(id);
            live.onSelectScenario?.(id);
          }}
          candles={live.candles}
          parentRole={live.parentRole}
          parentWaveLabel={live.parentWaveLabel}
          timeframe={reportScenario.timeframe || activeTimeframe}
          onApplyPattern={(pattern, targetId) =>
            live.onApplyPattern?.(pattern, targetId || reportScenario.id)
          }
        />
      )}
    </div>
  );
};
