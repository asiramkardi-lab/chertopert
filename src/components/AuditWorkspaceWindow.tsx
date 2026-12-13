/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AuditWorkspaceWindow: App-Wide & Panel-Level Draggable, Resizable, 4-Way Dockable
 * (LEFT | RIGHT | TOP | BOTTOM), Fullscreen, and Minimizable Evaluation & Audit Studio Shell.
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  PanelTop,
  PanelBottom,
  Move,
  Minus,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  X,
  ArrowUpRight,
  Lock,
  Unlock
} from 'lucide-react';

export type AuditWindowMode =
  | 'FLOAT'
  | 'DOCK_LEFT'
  | 'DOCK_RIGHT'
  | 'DOCK_TOP'
  | 'DOCK_BOTTOM'
  | 'FULLSCREEN'
  | 'MINIMIZED';

export interface AuditWindowPrefs {
  mode: AuditWindowMode;
  lastNonMinMode: Exclude<AuditWindowMode, 'MINIMIZED' | 'FULLSCREEN'>;
  floatX: number;
  floatY: number;
  floatWidth: number;
  floatHeight: number;
  dockWidth: number;
  dockVerticalHeight: number;
}

const DEFAULT_STORAGE_KEY = 'fei_app_audit_window_prefs_v2';

const DEFAULT_PREFS: AuditWindowPrefs = {
  mode: 'FLOAT',
  lastNonMinMode: 'FLOAT',
  floatX: 32,
  floatY: 64,
  floatWidth: 500,
  floatHeight: 560,
  dockWidth: 430,
  dockVerticalHeight: 290
};

export function loadAuditWindowPrefs(storageKey = DEFAULT_STORAGE_KEY): AuditWindowPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AuditWindowPrefs>;
    const validModes: AuditWindowMode[] = [
      'FLOAT',
      'DOCK_LEFT',
      'DOCK_RIGHT',
      'DOCK_TOP',
      'DOCK_BOTTOM',
      'FULLSCREEN',
      'MINIMIZED'
    ];
    const mode = parsed.mode && validModes.includes(parsed.mode) ? parsed.mode : DEFAULT_PREFS.mode;
    const lastNonMinMode =
      parsed.lastNonMinMode &&
      ['FLOAT', 'DOCK_LEFT', 'DOCK_RIGHT', 'DOCK_TOP', 'DOCK_BOTTOM'].includes(parsed.lastNonMinMode)
        ? parsed.lastNonMinMode
        : DEFAULT_PREFS.lastNonMinMode;

    return {
      mode,
      lastNonMinMode,
      floatX:
        typeof parsed.floatX === 'number' && Number.isFinite(parsed.floatX)
          ? parsed.floatX
          : DEFAULT_PREFS.floatX,
      floatY:
        typeof parsed.floatY === 'number' && Number.isFinite(parsed.floatY)
          ? parsed.floatY
          : DEFAULT_PREFS.floatY,
      floatWidth:
        typeof parsed.floatWidth === 'number' && Number.isFinite(parsed.floatWidth)
          ? Math.max(340, Math.min(1100, parsed.floatWidth))
          : DEFAULT_PREFS.floatWidth,
      floatHeight:
        typeof parsed.floatHeight === 'number' && Number.isFinite(parsed.floatHeight)
          ? Math.max(300, Math.min(920, parsed.floatHeight))
          : DEFAULT_PREFS.floatHeight,
      dockWidth:
        typeof parsed.dockWidth === 'number' && Number.isFinite(parsed.dockWidth)
          ? Math.max(300, Math.min(760, parsed.dockWidth))
          : DEFAULT_PREFS.dockWidth,
      dockVerticalHeight:
        typeof parsed.dockVerticalHeight === 'number' && Number.isFinite(parsed.dockVerticalHeight)
          ? Math.max(190, Math.min(580, parsed.dockVerticalHeight))
          : DEFAULT_PREFS.dockVerticalHeight
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveAuditWindowPrefs(
  prefs: AuditWindowPrefs,
  storageKey = DEFAULT_STORAGE_KEY
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

interface AuditWorkspaceWindowProps {
  prefs: AuditWindowPrefs;
  onChangePrefs: React.Dispatch<React.SetStateAction<AuditWindowPrefs>>;
  scope?: 'APP' | 'PANEL';
  isClosing?: boolean;
  storageKey?: string;
  boundsRef?: React.RefObject<HTMLDivElement | null>;
  scenarioName: string;
  scenarioColor: string;
  patternLabel: string;
  validityScore: number;
  hardFailsCount: number;
  warningsCount: number;
  isLocked?: boolean;
  onToggleLock?: () => void;
  onRevalidate?: () => void;
  onClose: () => void;
  children: (ctx: { isWideLayout: boolean; windowMode: AuditWindowMode }) => React.ReactNode;
}

export const AuditWorkspaceWindow: React.FC<AuditWorkspaceWindowProps> = ({
  prefs,
  onChangePrefs,
  scope = 'APP',
  isClosing = false,
  storageKey = DEFAULT_STORAGE_KEY,
  boundsRef,
  scenarioName,
  scenarioColor,
  patternLabel,
  validityScore,
  hardFailsCount,
  warningsCount,
  isLocked = false,
  onToggleLock,
  onRevalidate,
  onClose,
  children
}) => {
  const windowRef = useRef<HTMLDivElement | null>(null);
  const chipRef = useRef<HTMLDivElement | null>(null);
  const prevRectRef = useRef<DOMRect | null>(null);
  const prevModeRef = useRef<AuditWindowMode>(prefs.mode);
  const activeAnimRef = useRef<Animation | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800
  }));
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isMorphing, setIsMorphing] = useState(false);

  const isMobileViewport = viewportSize.width < 640;
  const isAppScope = scope === 'APP';

  useEffect(() => {
    const onResize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      setViewportSize(prev =>
        prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Keyboard Escape exits Fullscreen back to previous mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && prefs.mode === 'FULLSCREEN') {
        e.stopPropagation();
        const activeEl = windowRef.current;
        if (activeEl && typeof activeEl.getBoundingClientRect === 'function') {
          prevRectRef.current = activeEl.getBoundingClientRect();
        }
        onChangePrefs(prev => ({ ...prev, mode: prev.lastNonMinMode }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prefs.mode, onChangePrefs]);

  // Dispatch window resize whenever dock sizing/mode changes so underlying charts re-measure cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    const settleTimer = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 390);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
    };
  }, [prefs.mode, prefs.dockWidth, prefs.dockVerticalHeight]);

  // Capture live bounding rect before mode change and smoothly FLIP-morph into the next state
  const captureCurrentRect = useCallback(() => {
    const activeEl = prefs.mode === 'MINIMIZED' ? chipRef.current : windowRef.current;
    if (activeEl && typeof activeEl.getBoundingClientRect === 'function') {
      prevRectRef.current = activeEl.getBoundingClientRect();
    } else {
      prevRectRef.current = null;
    }
  }, [prefs.mode]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const prevMode = prevModeRef.current;
    const nextMode = prefs.mode;
    prevModeRef.current = nextMode;

    if (prevMode === nextMode) return;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const targetEl = nextMode === 'MINIMIZED' ? chipRef.current : windowRef.current;
    const prevRect = prevRectRef.current;
    prevRectRef.current = null;

    if (prefersReduced || !targetEl || !prevRect || typeof targetEl.animate !== 'function') {
      return;
    }

    const nextRect = targetEl.getBoundingClientRect();
    if (nextRect.width < 1 || nextRect.height < 1 || prevRect.width < 1 || prevRect.height < 1) {
      return;
    }

    const dx = prevRect.left - nextRect.left;
    const dy = prevRect.top - nextRect.top;
    const sx = prevRect.width / nextRect.width;
    const sy = prevRect.height / nextRect.height;

    if (
      Math.abs(dx) < 1 &&
      Math.abs(dy) < 1 &&
      Math.abs(sx - 1) < 0.01 &&
      Math.abs(sy - 1) < 0.01
    ) {
      return;
    }

    activeAnimRef.current?.cancel();
    setIsMorphing(true);

    const prevOrigin = targetEl.style.transformOrigin;
    const prevWillChange = targetEl.style.willChange;
    targetEl.style.transformOrigin = 'top left';
    targetEl.style.willChange = 'transform, opacity';

    const anim = targetEl.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
          opacity: prevMode === 'MINIMIZED' || nextMode === 'MINIMIZED' ? 0.85 : 0.94
        },
        {
          transform: 'translate3d(0, 0, 0) scale(1, 1)',
          opacity: 1
        }
      ],
      {
        duration: 360,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'none'
      }
    );

    activeAnimRef.current = anim;
    const cleanup = () => {
      if (activeAnimRef.current === anim) {
        activeAnimRef.current = null;
      }
      targetEl.style.transformOrigin = prevOrigin;
      targetEl.style.willChange = prevWillChange;
      setIsMorphing(false);
    };
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
  }, [prefs.mode]);

  useEffect(() => {
    return () => {
      activeAnimRef.current?.cancel();
    };
  }, []);

  const setWindowMode = useCallback(
    (nextMode: AuditWindowMode) => {
      captureCurrentRect();
      onChangePrefs(prev => {
        if (prev.mode === nextMode) return prev;
        const nextLast =
          nextMode !== 'MINIMIZED' && nextMode !== 'FULLSCREEN'
            ? nextMode
            : prev.lastNonMinMode;
        const nextPrefs: AuditWindowPrefs = {
          ...prev,
          mode: nextMode,
          lastNonMinMode: nextLast
        };
        saveAuditWindowPrefs(nextPrefs, storageKey);
        return nextPrefs;
      });
    },
    [captureCurrentRect, onChangePrefs, storageKey]
  );

  useEffect(() => {
    if (!isDragging && !isResizing) {
      saveAuditWindowPrefs(prefs, storageKey);
    }
  }, [prefs, isDragging, isResizing, storageKey]);

  const getBounds = useCallback(() => {
    if (!isAppScope) {
      const rect = boundsRef?.current?.getBoundingClientRect();
      if (rect && rect.width > 200 && rect.height > 200) {
        return { width: rect.width, height: rect.height };
      }
    }
    return viewportSize;
  }, [isAppScope, boundsRef, viewportSize]);

  // Pointer-based floating drag across entire viewport (or bounds container)
  const handleDragPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isMobileViewport) return;
      const target = e.target as HTMLElement;
      if (target.closest('button')) return;
      if (prefs.mode !== 'FLOAT') return;

      e.preventDefault();
      e.stopPropagation();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startX = prefs.floatX;
      const startY = prefs.floatY;
      const bounds = getBounds();
      setIsDragging(true);

      const prevCursor = document.body.style.cursor;
      const prevSelect = document.body.style.userSelect;
      document.body.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';

      const handleMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        const maxW = Math.max(8, bounds.width - Math.min(prefs.floatWidth, bounds.width - 16) - 8);
        const maxH = Math.max(8, bounds.height - 80);
        const clampedX = Math.max(8, Math.min(maxW, startX + dx));
        const clampedY = Math.max(8, Math.min(maxH, startY + dy));
        onChangePrefs(prev => ({
          ...prev,
          floatX: Math.round(clampedX),
          floatY: Math.round(clampedY)
        }));
      };

      const handleUp = () => {
        setIsDragging(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevSelect;
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [isMobileViewport, prefs.mode, prefs.floatX, prefs.floatY, prefs.floatWidth, getBounds, onChangePrefs]
  );

  // Pointer-based resize for FLOAT and all 4 DOCK edges
  const handleResizePointerDown = useCallback(
    (edge: 'FLOAT_CORNER' | 'DOCK_SIDE' | 'DOCK_VERTICAL') =>
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (isMobileViewport) return;
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const origW = prefs.mode === 'FLOAT' ? prefs.floatWidth : prefs.dockWidth;
        const origH = prefs.mode === 'FLOAT' ? prefs.floatHeight : prefs.dockVerticalHeight;
        const origFloatX = prefs.floatX;
        const bounds = getBounds();
        setIsResizing(true);

        const prevCursor = document.body.style.cursor;
        const prevSelect = document.body.style.userSelect;
        document.body.style.cursor =
          edge === 'FLOAT_CORNER'
            ? 'nesw-resize'
            : edge === 'DOCK_SIDE'
            ? 'col-resize'
            : 'row-resize';
        document.body.style.userSelect = 'none';

        const handleMove = (ev: PointerEvent) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;

          if (edge === 'FLOAT_CORNER') {
            const nextW = Math.max(350, Math.min(bounds.width - 24, origW - dx));
            const widthDelta = nextW - origW;
            const nextX = Math.max(8, origFloatX - widthDelta);
            const nextH = Math.max(300, Math.min(bounds.height - prefs.floatY - 8, origH + dy));
            onChangePrefs(prev => ({
              ...prev,
              floatX: Math.round(nextX),
              floatWidth: Math.round(nextW),
              floatHeight: Math.round(nextH)
            }));
          } else if (edge === 'DOCK_SIDE') {
            const maxDockW = Math.max(320, Math.min(760, Math.round(bounds.width * 0.58)));
            const delta = prefs.mode === 'DOCK_RIGHT' ? -dx : dx;
            const nextW = Math.max(300, Math.min(maxDockW, origW + delta));
            onChangePrefs(prev => ({
              ...prev,
              dockWidth: Math.round(nextW)
            }));
          } else if (edge === 'DOCK_VERTICAL') {
            const maxH = Math.max(210, Math.min(580, Math.round(bounds.height * 0.62)));
            const delta = prefs.mode === 'DOCK_BOTTOM' ? -dy : dy;
            const nextH = Math.max(190, Math.min(maxH, origH + delta));
            onChangePrefs(prev => ({
              ...prev,
              dockVerticalHeight: Math.round(nextH)
            }));
          }
        };

        const handleUp = () => {
          setIsResizing(false);
          document.body.style.cursor = prevCursor;
          document.body.style.userSelect = prevSelect;
          window.removeEventListener('pointermove', handleMove);
          window.removeEventListener('pointerup', handleUp);
          window.removeEventListener('pointercancel', handleUp);
          window.dispatchEvent(new Event('resize'));
        };

        window.addEventListener('pointermove', handleMove);
        window.addEventListener('pointerup', handleUp);
        window.addEventListener('pointercancel', handleUp);
      },
    [
      isMobileViewport,
      prefs.mode,
      prefs.floatWidth,
      prefs.dockWidth,
      prefs.floatHeight,
      prefs.dockVerticalHeight,
      prefs.floatX,
      prefs.floatY,
      getBounds,
      onChangePrefs
    ]
  );

  // MINIMIZED compact floating dock chip across the entire app
  if (prefs.mode === 'MINIMIZED') {
    const isHealthy = hardFailsCount === 0 && warningsCount === 0;
    return (
      <div
        ref={chipRef}
        data-testid="audit-window-minimized"
        data-window-scope={scope}
        onClick={e => e.stopPropagation()}
        className={`${
          isAppScope
            ? 'fixed bottom-16 md:bottom-3.5 left-3.5 z-[950]'
            : 'absolute bottom-3 left-3 z-30'
        } max-w-[calc(100%-1.75rem)] flex items-center gap-2.5 px-3 py-2 rounded-xl fei-audit-glass border border-cyan-400/55 dark:border-cyan-500/35 ${
          isClosing ? 'fei-audit-chip-exit' : 'fei-audit-chip-enter'
        } transition-shadow duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-cyan-500/15`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {hardFailsCount > 0 ? (
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : warningsCount > 0 ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: scenarioColor }}
          />
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate max-w-[140px] sm:max-w-[220px]">
            {scenarioName}
          </span>
          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
          <span
            className={`font-mono tabular-nums text-[11px] font-bold ${
              hardFailsCount > 0
                ? 'text-rose-700 dark:text-rose-300'
                : warningsCount > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {validityScore}٪
          </span>
          <span className="hidden sm:inline text-[10.5px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
            {isHealthy
              ? 'معتبر'
              : `${hardFailsCount > 0 ? `${hardFailsCount} خطا` : ''}${
                  hardFailsCount > 0 && warningsCount > 0 ? ' · ' : ''
                }${warningsCount > 0 ? `${warningsCount} هشدار` : ''}`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWindowMode(prefs.lastNonMinMode)}
            className="min-h-[28px] px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>باز کردن</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن ممیزی"
            className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const bounds = getBounds();
  const safeFloatW = Math.min(prefs.floatWidth, Math.max(320, bounds.width - 16));
  const safeFloatH = Math.min(prefs.floatHeight, Math.max(280, bounds.height - 16));
  const safeFloatX = Math.max(8, Math.min(Math.max(8, bounds.width - safeFloatW - 8), prefs.floatX));
  const safeFloatY = Math.max(8, Math.min(Math.max(8, bounds.height - safeFloatH - 8), prefs.floatY));

  const effectiveMode: AuditWindowMode = isMobileViewport
    ? prefs.mode === 'FULLSCREEN'
      ? 'FULLSCREEN'
      : 'FLOAT'
    : prefs.mode;

  const isWideLayout =
    effectiveMode === 'FULLSCREEN' ||
    effectiveMode === 'DOCK_BOTTOM' ||
    effectiveMode === 'DOCK_TOP' ||
    (effectiveMode === 'FLOAT' && safeFloatW >= 620) ||
    ((effectiveMode === 'DOCK_LEFT' || effectiveMode === 'DOCK_RIGHT') && prefs.dockWidth >= 540);

  const smoothTransitionClass =
    isDragging || isResizing || isMorphing
      ? 'transition-none'
      : 'transition-[width,height,box-shadow,border-color,background-color,transform,filter,backdrop-filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]';

  let wrapperClassName = '';
  let wrapperStyle: React.CSSProperties | undefined;

  if (effectiveMode === 'FULLSCREEN') {
    wrapperClassName =
      `fixed inset-1.5 sm:inset-3 z-[960] flex flex-col rounded-2xl overflow-hidden fei-audit-glass-fullscreen border border-cyan-400/60 dark:border-cyan-400/45 ${
        isClosing ? 'fei-audit-exit-fullscreen' : isMorphing ? 'fei-audit-mode-settle' : 'fei-audit-enter-fullscreen'
      } ${smoothTransitionClass}`;
  } else if (isMobileViewport) {
    wrapperClassName =
      `fixed inset-x-0 bottom-0 top-12 z-[955] flex flex-col rounded-t-2xl overflow-hidden fei-audit-glass-float border-t border-slate-200/80 dark:border-slate-700/80 ${
        isClosing ? 'fei-audit-exit-bottom' : 'fei-sheet-up'
      } pb-safe`;
  } else if (effectiveMode === 'FLOAT') {
    wrapperClassName = `${
      isAppScope ? 'fixed z-[950]' : 'absolute z-30'
    } flex flex-col rounded-2xl overflow-hidden fei-audit-glass-float border ${
      isClosing ? 'fei-audit-exit-float' : isMorphing ? 'fei-audit-mode-settle' : 'fei-audit-enter-float'
    } ${smoothTransitionClass} ${
      isDragging || isResizing ? 'border-cyan-500 dark:border-cyan-400/80 select-none shadow-[0_32px_92px_rgba(8,145,178,0.28)]' : 'border-slate-300/85 dark:border-cyan-400/25'
    }`;
    wrapperStyle = {
      left: `${safeFloatX}px`,
      top: `${safeFloatY}px`,
      width: `${safeFloatW}px`,
      height: `${safeFloatH}px`
    };
  } else if (effectiveMode === 'DOCK_RIGHT') {
    wrapperClassName =
      `relative shrink-0 h-full flex flex-col fei-audit-glass-docked border-l border-slate-200/85 dark:border-slate-700/75 z-20 overflow-hidden ${
        isClosing ? 'fei-audit-exit-right' : isMorphing ? 'fei-audit-mode-settle' : 'fei-audit-enter-right'
      } ${smoothTransitionClass}`;
    wrapperStyle = {
      width: `${Math.min(prefs.dockWidth, Math.round(bounds.width * 0.58))}px`
    };
  } else if (effectiveMode === 'DOCK_LEFT') {
    wrapperClassName =
      `relative shrink-0 h-full flex flex-col fei-audit-glass-docked border-r border-slate-200/85 dark:border-slate-700/75 z-20 overflow-hidden ${
        isClosing ? 'fei-audit-exit-left' : isMorphing ? 'fei-audit-mode-settle' : 'fei-audit-enter-left'
      } ${smoothTransitionClass}`;
    wrapperStyle = {
      width: `${Math.min(prefs.dockWidth, Math.round(bounds.width * 0.58))}px`
    };
  } else if (effectiveMode === 'DOCK_BOTTOM') {
    wrapperClassName =
      `relative shrink-0 w-full flex flex-col fei-audit-glass-docked border-t border-slate-200/85 dark:border-slate-700/75 z-20 overflow-hidden ${
        isClosing ? 'fei-audit-exit-bottom' : isMorphing ? 'fei-audit-mode-settle' : 'fei-audit-enter-bottom'
      } ${smoothTransitionClass}`;
    wrapperStyle = {
      height: `${Math.min(prefs.dockVerticalHeight, Math.round(bounds.height * 0.62))}px`
    };
  } else if (effectiveMode === 'DOCK_TOP') {
    wrapperClassName =
      `relative shrink-0 w-full flex flex-col fei-audit-glass-docked border-b border-slate-200/85 dark:border-slate-700/75 z-20 overflow-hidden ${
        isClosing ? 'fei-audit-exit-top' : isMorphing ? 'fei-audit-mode-settle' : 'fei-audit-enter-top'
      } ${smoothTransitionClass}`;
    wrapperStyle = {
      height: `${Math.min(prefs.dockVerticalHeight, Math.round(bounds.height * 0.62))}px`
    };
  }

  return (
    <>
      {effectiveMode === 'FULLSCREEN' && (
        <div
          aria-hidden="true"
          onClick={() => setWindowMode(prefs.lastNonMinMode)}
          className={`fixed inset-0 z-[959] bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-md transition-opacity duration-300 ${
            isClosing ? 'fei-audit-backdrop-out pointer-events-none' : 'fei-audit-backdrop-in'
          }`}
        />
      )}

      <div
        key={`${scope}-${effectiveMode}`}
        ref={windowRef}
        data-testid="audit-workspace-window"
        data-window-mode={effectiveMode}
        data-window-scope={scope}
        onClick={e => e.stopPropagation()}
        style={wrapperStyle}
        className={wrapperClassName}
      >
        {/* Side Dock Splitter Handles */}
        {!isMobileViewport && (effectiveMode === 'DOCK_RIGHT' || effectiveMode === 'DOCK_LEFT') && (
          <div
            role="separator"
            aria-orientation="vertical"
            title="تغییر عرض پنجره ممیزی"
            onPointerDown={handleResizePointerDown('DOCK_SIDE')}
            className={`absolute top-0 bottom-0 w-2 z-30 cursor-ew-resize touch-none group flex items-center justify-center ${
              effectiveMode === 'DOCK_RIGHT' ? 'left-0' : 'right-0'
            }`}
          >
            <div className="w-0.5 h-12 rounded-full bg-slate-300 dark:bg-slate-700/70 group-hover:bg-cyan-500 dark:group-hover:bg-cyan-400 transition-colors" />
          </div>
        )}

        {/* Bottom Dock Splitter Handle */}
        {!isMobileViewport && effectiveMode === 'DOCK_BOTTOM' && (
          <div
            role="separator"
            aria-orientation="horizontal"
            title="تغییر ارتفاع پنجره ممیزی"
            onPointerDown={handleResizePointerDown('DOCK_VERTICAL')}
            className="h-2 w-full cursor-ns-resize touch-none bg-slate-100 hover:bg-slate-200 dark:bg-[#060a14] dark:hover:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-center shrink-0 transition-colors"
          >
            <div className="w-12 h-0.5 rounded-full bg-slate-400 dark:bg-slate-600" />
          </div>
        )}

        {/* Mobile Pull Handle */}
        {isMobileViewport && effectiveMode !== 'FULLSCREEN' && (
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2 shrink-0" />
        )}

        {/* Unified Window Titlebar (Draggable anywhere in viewport when FLOAT, double-click toggles fullscreen) */}
        <div
          onPointerDown={handleDragPointerDown}
          onDoubleClick={() => {
            if (!isMobileViewport) {
              setWindowMode(effectiveMode === 'FULLSCREEN' ? prefs.lastNonMinMode : 'FULLSCREEN');
            }
          }}
          className={`px-3 py-2 bg-slate-50/75 dark:bg-[#060b16]/75 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/85 flex items-center justify-between gap-2 shrink-0 touch-none ${
            effectiveMode === 'FLOAT' && !isMobileViewport
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : ''
          }`}
        >
          {/* Identity & Live Health Telemetry */}
          <div className="flex items-center gap-2 min-w-0">
            {effectiveMode === 'FLOAT' && !isMobileViewport && (
              <Move className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400/80 shrink-0" aria-hidden="true" />
            )}
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: scenarioColor }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-black text-cyan-700 dark:text-cyan-300 shrink-0">
                  ممیزی
                </span>
                <span className="text-slate-400 dark:text-slate-600 shrink-0" aria-hidden="true">·</span>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {scenarioName}
                </span>
                <span
                  className={`font-mono tabular-nums text-[10.5px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                    hardFailsCount > 0
                      ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : warningsCount > 0
                      ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {validityScore}٪
                </span>
              </div>
              <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate flex items-center gap-1.5">
                <span className="truncate">{patternLabel}</span>
                <span className="text-slate-400 dark:text-slate-700" aria-hidden="true">·</span>
                <span
                  className={
                    hardFailsCount > 0
                      ? 'text-rose-700 dark:text-rose-300 font-semibold'
                      : warningsCount > 0
                      ? 'text-amber-700 dark:text-amber-300 font-semibold'
                      : 'text-emerald-700 dark:text-emerald-300 font-semibold'
                  }
                >
                  {hardFailsCount > 0
                    ? `${hardFailsCount} خطا`
                    : warningsCount > 0
                    ? `${warningsCount} هشدار`
                    : 'سالم و تاییدشده'}
                </span>
              </div>
            </div>
          </div>

          {/* Window Dock / Float / Fullscreen / Minimize / Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {onToggleLock && (
              <button
                type="button"
                onClick={onToggleLock}
                title={isLocked ? 'باز کردن قفل برای اعمال اصلاحات' : 'قفل کردن سناریو'}
                className={`min-h-[28px] px-1.5 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                  isLocked
                    ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-400 dark:border-amber-500/45 text-amber-800 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-500/25'
                    : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-800 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span className="hidden md:inline">{isLocked ? 'باز کردن قفل' : 'قفل'}</span>
              </button>
            )}

            {onRevalidate && (
              <button
                type="button"
                onClick={onRevalidate}
                title="بررسی و امتیازدهی مجدد"
                className="min-h-[28px] min-w-[28px] px-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-700 hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-300 inline-flex items-center justify-center gap-1 text-[10px] font-semibold transition-colors"
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span className="hidden xl:inline">اسکن</span>
              </button>
            )}

            {/* Desktop 4-Way Dock & Float Switcher */}
            {!isMobileViewport && (
              <div
                className="flex items-center bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg p-0.5"
                role="group"
                aria-label="حالت نمایش پنجره ممیزی"
              >
                <button
                  type="button"
                  data-testid="audit-mode-dock-right"
                  onClick={() => setWindowMode('DOCK_RIGHT')}
                  title="داک در سمت راست کل برنامه"
                  className={`p-1 rounded-md transition-colors ${
                    effectiveMode === 'DOCK_RIGHT'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <PanelRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="audit-mode-dock-top"
                  onClick={() => setWindowMode('DOCK_TOP')}
                  title="داک در بالای کل برنامه"
                  className={`p-1 rounded-md transition-colors ${
                    effectiveMode === 'DOCK_TOP'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <PanelTop className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="audit-mode-dock-bottom"
                  onClick={() => setWindowMode('DOCK_BOTTOM')}
                  title="داک در پایین کل برنامه"
                  className={`p-1 rounded-md transition-colors ${
                    effectiveMode === 'DOCK_BOTTOM'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <PanelBottom className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="audit-mode-dock-left"
                  onClick={() => setWindowMode('DOCK_LEFT')}
                  title="داک در سمت چپ کل برنامه"
                  className={`p-1 rounded-md transition-colors ${
                    effectiveMode === 'DOCK_LEFT'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="audit-mode-float"
                  onClick={() => setWindowMode('FLOAT')}
                  title="پنجره شناور آزاد (قابل جابه‌جایی در کل صفحه و تغییر اندازه)"
                  className={`p-1 rounded-md transition-colors ${
                    effectiveMode === 'FLOAT'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="audit-mode-fullscreen"
              onClick={() =>
                setWindowMode(effectiveMode === 'FULLSCREEN' ? prefs.lastNonMinMode : 'FULLSCREEN')
              }
              title={effectiveMode === 'FULLSCREEN' ? 'خروج از تمام‌صفحه' : 'نمای تمام‌صفحه ممیزی'}
              className={`min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg border transition-colors ${
                effectiveMode === 'FULLSCREEN'
                  ? 'bg-cyan-600 border-cyan-500 text-white'
                  : 'bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-800 text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {effectiveMode === 'FULLSCREEN' ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            {!isMobileViewport && (
              <button
                type="button"
                data-testid="audit-mode-minimize"
                onClick={() => setWindowMode('MINIMIZED')}
                title="جمع‌کردن موقت پنجره به نوار کوچک"
                className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              data-testid="audit-window-close"
              onClick={onClose}
              title="بستن پنجره ارزیابی و ممیزی (Esc)"
              aria-label="بستن پنجره ارزیابی"
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg bg-white hover:bg-rose-50 dark:bg-slate-900 dark:hover:bg-rose-950/60 border border-slate-300 dark:border-slate-800 hover:border-rose-400 dark:hover:border-rose-500/40 text-slate-600 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-200 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Window Content Body */}
        <div
          key={`body-${effectiveMode}`}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain fei-audit-content-settle"
        >
          {children({ isWideLayout, windowMode: effectiveMode })}
        </div>

        {/* Top Dock Splitter Handle */}
        {!isMobileViewport && effectiveMode === 'DOCK_TOP' && (
          <div
            role="separator"
            aria-orientation="horizontal"
            title="تغییر ارتفاع پنجره ممیزی"
            onPointerDown={handleResizePointerDown('DOCK_VERTICAL')}
            className="h-2 w-full cursor-ns-resize touch-none bg-slate-100 hover:bg-slate-200 dark:bg-[#060a14] dark:hover:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-center shrink-0 transition-colors"
          >
            <div className="w-12 h-0.5 rounded-full bg-slate-400 dark:bg-slate-600" />
          </div>
        )}

        {/* Bottom-Left Corner Resize Handle in FLOAT mode */}
        {effectiveMode === 'FLOAT' && !isMobileViewport && (
          <div
            onPointerDown={handleResizePointerDown('FLOAT_CORNER')}
            title="کشیدن برای تغییر ابعاد پنجره"
            className="absolute bottom-0 left-0 w-4 h-4 cursor-nesw-resize touch-none z-30 flex items-end justify-start p-0.5 text-slate-400 hover:text-cyan-600 dark:text-slate-500 dark:hover:text-cyan-400 transition-colors"
          >
            <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" aria-hidden="true">
              <path d="M2 10 L10 2 M6 10 L10 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        )}
      </div>
    </>
  );
};
