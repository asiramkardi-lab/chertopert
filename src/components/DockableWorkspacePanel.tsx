/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * DockableWorkspacePanel: Professional resizable, 4-direction dockable
 * (LEFT | RIGHT | TOP | BOTTOM), collapsible, and fullscreen side workspace container
 * for both Studio and Wizard modes.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelTop,
  RotateCcw
} from 'lucide-react';

export type DockPosition = 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM';

export interface DockablePanelConfig {
  dockPosition: DockPosition;
  horizontalPx: number;
  verticalPx: number;
  isFullscreen: boolean;
  isCollapsed: boolean;
}

export interface CollapsedRailItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

const DEFAULT_HORIZONTAL_PX = 420;
const DEFAULT_VERTICAL_PX = 310;

export function getFlexDirectionForDock(dock: DockPosition): string {
  // Inside an RTL flex container where Chart <section> is child #1 and Panel is child #2:
  // - LEFT: md:flex-row places child #2 (Panel) on the LEFT, child #1 (Chart) on the RIGHT.
  // - RIGHT: md:flex-row-reverse places child #2 (Panel) on the RIGHT, child #1 (Chart) on the LEFT.
  // - BOTTOM: md:flex-col places child #2 (Panel) on the BOTTOM.
  // - TOP: md:flex-col-reverse places child #2 (Panel) on the TOP.
  switch (dock) {
    case 'RIGHT':
      return 'md:flex-row-reverse';
    case 'BOTTOM':
      return 'md:flex-col';
    case 'TOP':
      return 'md:flex-col-reverse';
    case 'LEFT':
    default:
      return 'md:flex-row';
  }
}

function clampHorizontalSize(px: number): number {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const maxW = Math.max(360, Math.round(vw * 0.78));
  return Math.max(290, Math.min(maxW, Math.round(px)));
}

function clampVerticalSize(px: number): number {
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const maxH = Math.max(260, Math.round(vh * 0.72));
  return Math.max(190, Math.min(maxH, Math.round(px)));
}

export function useDockablePanelState(
  storageKey: string,
  defaultDock: DockPosition = 'LEFT'
) {
  const [config, setConfig] = useState<DockablePanelConfig>(() => {
    const fallback: DockablePanelConfig = {
      dockPosition: defaultDock,
      horizontalPx: DEFAULT_HORIZONTAL_PX,
      verticalPx: DEFAULT_VERTICAL_PX,
      isFullscreen: false,
      isCollapsed: false
    };
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<DockablePanelConfig>;
      const validDock: DockPosition =
        parsed.dockPosition === 'LEFT' ||
        parsed.dockPosition === 'RIGHT' ||
        parsed.dockPosition === 'TOP' ||
        parsed.dockPosition === 'BOTTOM'
          ? parsed.dockPosition
          : defaultDock;
      return {
        dockPosition: validDock,
        horizontalPx:
          typeof parsed.horizontalPx === 'number' && Number.isFinite(parsed.horizontalPx)
            ? clampHorizontalSize(parsed.horizontalPx)
            : DEFAULT_HORIZONTAL_PX,
        verticalPx:
          typeof parsed.verticalPx === 'number' && Number.isFinite(parsed.verticalPx)
            ? clampVerticalSize(parsed.verticalPx)
            : DEFAULT_VERTICAL_PX,
        isFullscreen: false,
        isCollapsed: Boolean(parsed.isCollapsed)
      };
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const persist = {
        dockPosition: config.dockPosition,
        horizontalPx: config.horizontalPx,
        verticalPx: config.verticalPx,
        isCollapsed: config.isCollapsed
      };
      window.localStorage.setItem(storageKey, JSON.stringify(persist));
    } catch {
      // Ignore quota / privacy mode failures
    }
  }, [storageKey, config.dockPosition, config.horizontalPx, config.verticalPx, config.isCollapsed]);

  const setDockPosition = useCallback((dockPosition: DockPosition) => {
    setConfig(prev => ({ ...prev, dockPosition, isCollapsed: false }));
  }, []);

  const setSizePx = useCallback((nextPx: number) => {
    setConfig(prev =>
      prev.dockPosition === 'LEFT' || prev.dockPosition === 'RIGHT'
        ? { ...prev, horizontalPx: clampHorizontalSize(nextPx) }
        : { ...prev, verticalPx: clampVerticalSize(nextPx) }
    );
  }, []);

  const resetSize = useCallback(() => {
    setConfig(prev =>
      prev.dockPosition === 'LEFT' || prev.dockPosition === 'RIGHT'
        ? { ...prev, horizontalPx: DEFAULT_HORIZONTAL_PX }
        : { ...prev, verticalPx: DEFAULT_VERTICAL_PX }
    );
  }, []);

  const toggleFullscreen = useCallback(() => {
    setConfig(prev => ({
      ...prev,
      isFullscreen: !prev.isFullscreen,
      isCollapsed: false
    }));
  }, []);

  const setIsCollapsed = useCallback((updater: boolean | ((prev: boolean) => boolean)) => {
    setConfig(prev => ({
      ...prev,
      isCollapsed: typeof updater === 'function' ? updater(prev.isCollapsed) : updater,
      isFullscreen: false
    }));
  }, []);

  const currentSizePx =
    config.dockPosition === 'LEFT' || config.dockPosition === 'RIGHT'
      ? config.horizontalPx
      : config.verticalPx;

  return {
    ...config,
    currentSizePx,
    setDockPosition,
    setSizePx,
    resetSize,
    toggleFullscreen,
    setIsCollapsed
  };
}

function useIsDesktopMd(): boolean {
  const [isMd, setIsMd] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsMd(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return isMd;
}

interface DockableWorkspacePanelProps {
  dockPosition: DockPosition;
  onChangeDockPosition: (dock: DockPosition) => void;
  sizePx: number;
  onChangeSizePx: (nextPx: number) => void;
  onResetSize: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  collapsedRailItems?: CollapsedRailItem[];
  title: string;
  mobileHidden?: boolean;
  testIdPrefix?: string;
  children: React.ReactNode;
}

export const DockableWorkspacePanel: React.FC<DockableWorkspacePanelProps> = ({
  dockPosition,
  onChangeDockPosition,
  sizePx,
  onChangeSizePx,
  onResetSize,
  isFullscreen,
  onToggleFullscreen,
  isCollapsed,
  onToggleCollapse,
  collapsedRailItems = [],
  title,
  mobileHidden = false,
  testIdPrefix = 'dock-panel',
  children
}) => {
  const isDesktopMd = useIsDesktopMd();
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    startSize: number;
    dock: DockPosition;
  } | null>(null);

  const isHorizontalDock = dockPosition === 'LEFT' || dockPosition === 'RIGHT';

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Yield to higher modals (e.g. spatial graph or confirmation report modal)
        if (document.querySelector('[role="dialog"]')) return;
        onToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, onToggleFullscreen]);

  useEffect(() => {
    if (!isDragging) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = isHorizontalDock ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';

    const handleMove = (clientX: number, clientY: number) => {
      const st = dragStateRef.current;
      if (!st) return;
      const dx = clientX - st.startX;
      const dy = clientY - st.startY;
      let nextSize = st.startSize;
      if (st.dock === 'LEFT') {
        nextSize = st.startSize + dx;
      } else if (st.dock === 'RIGHT') {
        nextSize = st.startSize - dx;
      } else if (st.dock === 'BOTTOM') {
        nextSize = st.startSize - dy;
      } else if (st.dock === 'TOP') {
        nextSize = st.startSize + dy;
      }
      onChangeSizePx(nextSize);
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onPointerMove = (e: PointerEvent) => handleMove(e.clientX, e.clientY);
    const stopDrag = () => {
      dragStateRef.current = null;
      setIsDragging(false);
      window.dispatchEvent(new Event('resize'));
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, [isDragging, isHorizontalDock, onChangeSizePx]);

  const startResizeDrag = (clientX: number, clientY: number) => {
    dragStateRef.current = {
      startX: clientX,
      startY: clientY,
      startSize: sizePx,
      dock: dockPosition
    };
    setIsDragging(true);
  };

  if (isCollapsed && isDesktopMd && !isFullscreen) {
    return (
      <aside
        data-testid={`${testIdPrefix}-collapsed`}
        className={`hidden md:flex shrink-0 bg-[#0b1120] border border-slate-800/90 rounded-2xl shadow-2xl ${
          isHorizontalDock
            ? 'w-12 h-full flex-col items-center py-2.5 gap-2'
            : 'w-full h-11 flex-row items-center px-3 gap-2 overflow-x-auto scrollbar-none'
        }`}
      >
        <button
          type="button"
          data-testid="expand-sidebar-btn"
          onClick={onToggleCollapse}
          title="باز کردن پنل"
          className="p-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/45 text-cyan-300 transition-colors shrink-0"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>

        <div className={isHorizontalDock ? 'w-6 h-px bg-slate-800' : 'h-5 w-px bg-slate-800 shrink-0'} />

        {collapsedRailItems.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={`rail-${item.id}`}
              type="button"
              disabled={item.disabled}
              onClick={item.onClick}
              title={item.label}
              className={`p-2 rounded-xl border transition-colors shrink-0 disabled:opacity-35 ${
                item.isActive
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleFullscreen}
          title="باز کردن پنل در حالت تمام‌صفحه"
          className={`p-2 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-cyan-300 transition-colors shrink-0 ${
            isHorizontalDock ? 'mt-auto' : 'mr-auto'
          }`}
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  const desktopDimensionStyle: React.CSSProperties | undefined =
    isFullscreen || !isDesktopMd
      ? undefined
      : isHorizontalDock
      ? { width: `${sizePx}px` }
      : { height: `${sizePx}px` };

  // Splitter position sits along the edge shared with the chart
  const splitterSideCls =
    dockPosition === 'LEFT'
      ? 'right-0 top-0 bottom-0 w-2.5 translate-x-1/2 cursor-col-resize flex-col'
      : dockPosition === 'RIGHT'
      ? 'left-0 top-0 bottom-0 w-2.5 -translate-x-1/2 cursor-col-resize flex-col'
      : dockPosition === 'BOTTOM'
      ? 'top-0 left-0 right-0 h-2.5 -translate-y-1/2 cursor-row-resize flex-row'
      : 'bottom-0 left-0 right-0 h-2.5 translate-y-1/2 cursor-row-resize flex-row';

  const dockOptions: ReadonlyArray<{
    id: DockPosition;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'RIGHT', label: 'چسبیده به راست', icon: PanelRight },
    { id: 'LEFT', label: 'چسبیده به چپ', icon: PanelLeft },
    { id: 'TOP', label: 'چسبیده به بالا', icon: PanelTop },
    { id: 'BOTTOM', label: 'چسبیده به پایین', icon: PanelBottom }
  ];

  return (
    <div
      data-testid={`${testIdPrefix}-container`}
      style={desktopDimensionStyle}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[940] bg-[#070b14]/95 backdrop-blur-sm p-2 sm:p-4 flex flex-col'
          : `relative min-h-0 flex-col shrink-0 ${
              isDesktopMd
                ? isHorizontalDock
                  ? 'flex h-full'
                  : 'flex w-full'
                : mobileHidden
                ? 'hidden md:flex w-full'
                : 'flex w-full flex-1'
            }`
      }
    >
      {/* Interactive Drag-Resize Handle on Chart-Facing Edge (Desktop/Tablet Non-Fullscreen) */}
      {!isFullscreen && isDesktopMd && (
        <div
          role="separator"
          aria-orientation={isHorizontalDock ? 'vertical' : 'horizontal'}
          aria-label="تغییر اندازه پنل"
          data-testid={`${testIdPrefix}-resizer`}
          title="برای تغییر اندازه بکشید · دوبار کلیک: بازگشت به اندازه پیش‌فرض"
          onPointerDown={e => {
            e.preventDefault();
            e.stopPropagation();
            startResizeDrag(e.clientX, e.clientY);
          }}
          onMouseDown={e => {
            e.preventDefault();
            e.stopPropagation();
            startResizeDrag(e.clientX, e.clientY);
          }}
          onDoubleClick={onResetSize}
          className={`group hidden md:flex items-center justify-center absolute z-30 select-none touch-none ${splitterSideCls}`}
        >
          <div
            className={`rounded-full transition-colors ${
              isHorizontalDock ? 'w-1 h-14' : 'h-1 w-14'
            } ${
              isDragging
                ? 'bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.85)]'
                : 'bg-slate-700/80 group-hover:bg-cyan-400/90'
            }`}
          />
        </div>
      )}

      {/* Main Docked / Fullscreen Shell */}
      <div className="flex-1 min-h-0 flex flex-col bg-[#0b1120] border border-slate-800/90 rounded-2xl overflow-hidden shadow-2xl">
        {/* Compact Workspace Layout Chrome: Dock Position + Resize Reset + Fullscreen + Collapse */}
        <div className="px-2.5 py-1.5 bg-[#080d1a] border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-bold text-slate-200 truncate">{title}</span>
            {!isFullscreen && isDesktopMd && (
              <button
                type="button"
                onClick={onResetSize}
                title="بازگردانی اندازه پیش‌فرض پنل"
                className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-[9.5px] font-mono tabular-nums text-slate-400 hover:text-cyan-300 transition-colors"
              >
                <span>{sizePx}px</span>
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* 4-Direction Dock Position Switcher (Desktop/Tablet) */}
            {!isFullscreen && (
              <div
                className="hidden md:flex items-center gap-0.5 bg-slate-950 border border-slate-800 rounded-lg p-0.5"
                role="group"
                aria-label="جایگاه قرارگیری پنل"
              >
                {dockOptions.map(opt => {
                  const Icon = opt.icon;
                  const active = dockPosition === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`${testIdPrefix}-dock-${opt.id.toLowerCase()}`}
                      onClick={() => onChangeDockPosition(opt.id)}
                      title={opt.label}
                      className={`p-1 rounded transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              data-testid={`${testIdPrefix}-fullscreen-btn`}
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'خروج از تمام‌صفحه (Esc)' : 'نمایش تمام‌صفحه پنل'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                isFullscreen
                  ? 'bg-rose-600/20 hover:bg-rose-600/35 border-rose-500/45 text-rose-200'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-200 hover:text-cyan-300'
              }`}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>خروج</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">تمام‌صفحه</span>
                </>
              )}
            </button>

            {!isFullscreen && (
              <button
                type="button"
                data-testid="collapse-sidebar-btn"
                onClick={onToggleCollapse}
                title="جمع کردن پنل برای تمرکز بیشتر روی چارت"
                className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10.5px] text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <PanelLeftClose className="w-3.5 h-3.5 text-cyan-400" />
              </button>
            )}
          </div>
        </div>

        {/* Panel Body */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      </div>
    </div>
  );
};
