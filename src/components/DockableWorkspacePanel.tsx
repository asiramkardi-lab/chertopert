/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * DockableWorkspacePanel: Professional resizable, 4-direction dockable
 * (LEFT | RIGHT | TOP | BOTTOM), preset-snappable, multi-theme
 * (Glassmorphism | Dark Obsidian | Midnight Blue), collapsible,
 * and fullscreen side workspace container for both Studio and Wizard modes.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Columns2,
  Droplets,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelTop,
  RotateCcw,
  Rows2
} from 'lucide-react';

export type DockPosition = 'LEFT' | 'RIGHT' | 'TOP' | 'BOTTOM';

export type DockPanelTheme = 'GLASSMORPHISM' | 'DARK_OBSIDIAN' | 'MIDNIGHT_BLUE';

export type DockLayoutPresetId =
  | 'SPLIT_HORIZONTAL'
  | 'DOCK_TOP'
  | 'MAXIMIZED'
  | 'DOCK_LEFT'
  | 'DOCK_RIGHT'
  | 'SPLIT_50';

export interface DockablePanelConfig {
  dockPosition: DockPosition;
  horizontalPx: number;
  verticalPx: number;
  panelTheme: DockPanelTheme;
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
const DEFAULT_PANEL_THEME: DockPanelTheme = 'MIDNIGHT_BLUE';

interface DockThemeVisualSpec {
  id: DockPanelTheme;
  labelFa: string;
  labelEn: string;
  swatchClass: string;
  shellClass: string;
  headerClass: string;
  collapsedRailClass: string;
  fullscreenBackdropClass: string;
  controlSurfaceClass: string;
  resizerIdleClass: string;
  activeAccentClass: string;
}

export const DOCK_PANEL_THEMES: Record<DockPanelTheme, DockThemeVisualSpec> = {
  GLASSMORPHISM: {
    id: 'GLASSMORPHISM',
    labelFa: 'شیشه‌ای',
    labelEn: 'Glassmorphism',
    swatchClass: 'bg-gradient-to-br from-cyan-300/75 via-sky-500/45 to-slate-900/80 border-cyan-200/70',
    shellClass:
      'bg-white/80 dark:bg-slate-900/55 backdrop-blur-xl border border-cyan-500/30 dark:border-cyan-300/25 shadow-[0_16px_40px_rgba(15,23,42,0.10)] dark:shadow-[0_20px_50px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(255,255,255,0.12)]',
    headerClass: 'bg-slate-100/85 dark:bg-slate-950/50 backdrop-blur-md border-b border-slate-200/90 dark:border-white/10',
    collapsedRailClass:
      'bg-white/85 dark:bg-slate-900/60 backdrop-blur-xl border border-cyan-500/30 dark:border-cyan-300/25 shadow-[0_16px_40px_rgba(15,23,42,0.10)] dark:shadow-[0_20px_50px_rgba(2,6,23,0.72)]',
    fullscreenBackdropClass: 'bg-slate-200/80 dark:bg-slate-950/70 backdrop-blur-md',
    controlSurfaceClass: 'bg-slate-200/75 hover:bg-slate-300/80 dark:bg-white/5 dark:hover:bg-white/10 border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-100',
    resizerIdleClass: 'bg-cyan-500/55 dark:bg-cyan-400/45 group-hover:bg-cyan-500 dark:group-hover:bg-cyan-300',
    activeAccentClass: 'bg-cyan-600 dark:bg-cyan-500/85 border-cyan-500 dark:border-cyan-300/70 text-white dark:text-slate-950'
  },
  DARK_OBSIDIAN: {
    id: 'DARK_OBSIDIAN',
    labelFa: 'ابسیدین',
    labelEn: 'Dark Obsidian',
    swatchClass: 'bg-gradient-to-br from-zinc-600 via-zinc-900 to-black border-zinc-400/70',
    shellClass:
      'bg-zinc-50 dark:bg-[#050507] border border-zinc-300 dark:border-zinc-800/95 shadow-[0_16px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.94)]',
    headerClass: 'bg-zinc-100 dark:bg-[#09090d] border-b border-zinc-200 dark:border-zinc-800/90',
    collapsedRailClass: 'bg-zinc-50 dark:bg-[#060609] border border-zinc-300 dark:border-zinc-800/95 shadow-[0_16px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_22px_54px_rgba(0,0,0,0.94)]',
    fullscreenBackdropClass: 'bg-zinc-200/92 dark:bg-[#030304]/96 backdrop-blur-sm',
    controlSurfaceClass: 'bg-zinc-200/80 hover:bg-zinc-300/85 dark:bg-zinc-900 dark:hover:bg-zinc-800 border-zinc-300 dark:border-zinc-700/85 text-zinc-800 dark:text-zinc-200',
    resizerIdleClass: 'bg-zinc-400 dark:bg-zinc-700/90 group-hover:bg-amber-500 dark:group-hover:bg-amber-400/90',
    activeAccentClass: 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-200 text-white dark:text-zinc-950'
  },
  MIDNIGHT_BLUE: {
    id: 'MIDNIGHT_BLUE',
    labelFa: 'آبی نیمه‌شب',
    labelEn: 'Midnight Blue',
    swatchClass: 'bg-gradient-to-br from-indigo-400 via-blue-800 to-[#070d20] border-indigo-300/70',
    shellClass:
      'bg-white dark:bg-[#0b1326] border border-slate-200 dark:border-indigo-900/70 shadow-[0_16px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_20px_48px_rgba(4,10,28,0.88)]',
    headerClass: 'bg-slate-100/90 dark:bg-[#080e1f] border-b border-slate-200 dark:border-indigo-950/95',
    collapsedRailClass: 'bg-white dark:bg-[#0b1326] border border-slate-200 dark:border-indigo-900/70 shadow-[0_16px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_20px_48px_rgba(4,10,28,0.88)]',
    fullscreenBackdropClass: 'bg-slate-200/92 dark:bg-[#050a18]/95 backdrop-blur-sm',
    controlSurfaceClass: 'bg-white hover:bg-slate-100 dark:bg-[#0e1832] dark:hover:bg-[#152246] border-slate-300 dark:border-indigo-900/75 text-slate-700 dark:text-slate-200',
    resizerIdleClass: 'bg-indigo-300 dark:bg-indigo-700/80 group-hover:bg-cyan-500 dark:group-hover:bg-cyan-400',
    activeAccentClass: 'bg-indigo-600 border-indigo-500 dark:border-indigo-400/70 text-white'
  }
};

export const DOCK_LAYOUT_PRESETS: ReadonlyArray<{
  id: DockLayoutPresetId;
  labelFa: string;
  labelEn: string;
  descriptionFa: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'SPLIT_HORIZONTAL',
    labelFa: 'تقسیم افقی',
    labelEn: 'Split Horizontal',
    descriptionFa: 'چارت در بالا و پنل با ارتفاع ۴۸٪ در پایین',
    icon: Rows2
  },
  {
    id: 'DOCK_TOP',
    labelFa: 'داک بالا',
    labelEn: 'Dock Top',
    descriptionFa: 'چسباندن پنل در نوار بالای چارت',
    icon: PanelTop
  },
  {
    id: 'MAXIMIZED',
    labelFa: 'تمام‌صفحه',
    labelEn: 'Maximized',
    descriptionFa: 'گسترش کامل پنل روی کل صفحه',
    icon: Maximize2
  },
  {
    id: 'DOCK_LEFT',
    labelFa: 'داک چپ',
    labelEn: 'Dock Left',
    descriptionFa: 'چیدمان استاندارد ستون چپ (۴۲۰px)',
    icon: PanelLeft
  },
  {
    id: 'DOCK_RIGHT',
    labelFa: 'داک راست',
    labelEn: 'Dock Right',
    descriptionFa: 'چیدمان ستون سمت راست (۴۲۰px)',
    icon: PanelRight
  },
  {
    id: 'SPLIT_50',
    labelFa: 'تقسیم ۵۰/۵۰',
    labelEn: '50/50 Split',
    descriptionFa: 'تقسیم مساوی صفحه بین چارت و پنل',
    icon: Columns2
  }
];

function isValidPanelTheme(val: unknown): val is DockPanelTheme {
  return val === 'GLASSMORPHISM' || val === 'DARK_OBSIDIAN' || val === 'MIDNIGHT_BLUE';
}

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
      panelTheme: DEFAULT_PANEL_THEME,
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
        panelTheme: isValidPanelTheme(parsed.panelTheme)
          ? parsed.panelTheme
          : DEFAULT_PANEL_THEME,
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
        panelTheme: config.panelTheme,
        isCollapsed: config.isCollapsed
      };
      window.localStorage.setItem(storageKey, JSON.stringify(persist));
    } catch {
      // Ignore quota / privacy mode failures
    }
  }, [
    storageKey,
    config.dockPosition,
    config.horizontalPx,
    config.verticalPx,
    config.panelTheme,
    config.isCollapsed
  ]);

  const setDockPosition = useCallback((dockPosition: DockPosition) => {
    setConfig(prev => ({ ...prev, dockPosition, isCollapsed: false, isFullscreen: false }));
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

  const setPanelTheme = useCallback((panelTheme: DockPanelTheme) => {
    setConfig(prev => (prev.panelTheme === panelTheme ? prev : { ...prev, panelTheme }));
  }, []);

  const applyPresetLayout = useCallback((preset: DockLayoutPresetId) => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    setConfig(prev => {
      switch (preset) {
        case 'SPLIT_HORIZONTAL':
          return {
            ...prev,
            dockPosition: 'BOTTOM',
            verticalPx: clampVerticalSize(Math.round(vh * 0.46)),
            isFullscreen: false,
            isCollapsed: false
          };
        case 'DOCK_TOP':
          return {
            ...prev,
            dockPosition: 'TOP',
            verticalPx: DEFAULT_VERTICAL_PX,
            isFullscreen: false,
            isCollapsed: false
          };
        case 'MAXIMIZED':
          return {
            ...prev,
            isFullscreen: true,
            isCollapsed: false
          };
        case 'DOCK_RIGHT':
          return {
            ...prev,
            dockPosition: 'RIGHT',
            horizontalPx: DEFAULT_HORIZONTAL_PX,
            isFullscreen: false,
            isCollapsed: false
          };
        case 'SPLIT_50':
          return {
            ...prev,
            dockPosition: 'LEFT',
            horizontalPx: clampHorizontalSize(Math.round(vw * 0.48)),
            isFullscreen: false,
            isCollapsed: false
          };
        case 'DOCK_LEFT':
        default:
          return {
            ...prev,
            dockPosition: 'LEFT',
            horizontalPx: DEFAULT_HORIZONTAL_PX,
            isFullscreen: false,
            isCollapsed: false
          };
      }
    });
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    }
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
    setIsCollapsed,
    setPanelTheme,
    applyPresetLayout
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
  panelTheme?: DockPanelTheme;
  onChangePanelTheme?: (theme: DockPanelTheme) => void;
  onApplyPreset?: (preset: DockLayoutPresetId) => void;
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
  panelTheme: controlledTheme,
  onChangePanelTheme,
  onApplyPreset,
  collapsedRailItems = [],
  title,
  mobileHidden = false,
  testIdPrefix = 'dock-panel',
  children
}) => {
  const isDesktopMd = useIsDesktopMd();
  const [isDragging, setIsDragging] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);
  const [fallbackTheme, setFallbackTheme] = useState<DockPanelTheme>(() => {
    if (typeof window === 'undefined') return DEFAULT_PANEL_THEME;
    try {
      const saved = window.localStorage.getItem(`${testIdPrefix}-theme-v1`);
      return isValidPanelTheme(saved) ? saved : DEFAULT_PANEL_THEME;
    } catch {
      return DEFAULT_PANEL_THEME;
    }
  });

  const activeThemeId: DockPanelTheme = controlledTheme ?? fallbackTheme;
  const themeSpec = DOCK_PANEL_THEMES[activeThemeId] || DOCK_PANEL_THEMES.MIDNIGHT_BLUE;

  const handleSelectTheme = useCallback(
    (nextTheme: DockPanelTheme) => {
      if (onChangePanelTheme) {
        onChangePanelTheme(nextTheme);
      } else {
        setFallbackTheme(nextTheme);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(`${testIdPrefix}-theme-v1`, nextTheme);
          } catch {
            // ignore storage quota failures
          }
        }
      }
    },
    [onChangePanelTheme, testIdPrefix]
  );

  const handleSelectPreset = useCallback(
    (preset: DockLayoutPresetId) => {
      setPresetMenuOpen(false);
      if (onApplyPreset) {
        onApplyPreset(preset);
        return;
      }
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      switch (preset) {
        case 'SPLIT_HORIZONTAL':
          if (isFullscreen) onToggleFullscreen();
          onChangeDockPosition('BOTTOM');
          onChangeSizePx(clampVerticalSize(Math.round(vh * 0.46)));
          break;
        case 'DOCK_TOP':
          if (isFullscreen) onToggleFullscreen();
          onChangeDockPosition('TOP');
          onChangeSizePx(DEFAULT_VERTICAL_PX);
          break;
        case 'MAXIMIZED':
          if (!isFullscreen) onToggleFullscreen();
          break;
        case 'DOCK_RIGHT':
          if (isFullscreen) onToggleFullscreen();
          onChangeDockPosition('RIGHT');
          onChangeSizePx(DEFAULT_HORIZONTAL_PX);
          break;
        case 'SPLIT_50':
          if (isFullscreen) onToggleFullscreen();
          onChangeDockPosition('LEFT');
          onChangeSizePx(clampHorizontalSize(Math.round(vw * 0.48)));
          break;
        case 'DOCK_LEFT':
        default:
          if (isFullscreen) onToggleFullscreen();
          onChangeDockPosition('LEFT');
          onChangeSizePx(DEFAULT_HORIZONTAL_PX);
          break;
      }
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
      }
    },
    [onApplyPreset, isFullscreen, onToggleFullscreen, onChangeDockPosition, onChangeSizePx]
  );

  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    startSize: number;
    dock: DockPosition;
  } | null>(null);

  const isHorizontalDock = dockPosition === 'LEFT' || dockPosition === 'RIGHT';

  const activePresetId = useMemo<DockLayoutPresetId | null>(() => {
    if (isFullscreen) return 'MAXIMIZED';
    if (dockPosition === 'TOP') return 'DOCK_TOP';
    if (dockPosition === 'BOTTOM') return 'SPLIT_HORIZONTAL';
    if (dockPosition === 'RIGHT') return 'DOCK_RIGHT';
    if (dockPosition === 'LEFT') {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      return Math.abs(sizePx - Math.round(vw * 0.48)) < 36 ? 'SPLIT_50' : 'DOCK_LEFT';
    }
    return null;
  }, [isFullscreen, dockPosition, sizePx]);

  const activePresetMeta = useMemo(
    () => DOCK_LAYOUT_PRESETS.find(p => p.id === activePresetId) || DOCK_LAYOUT_PRESETS[3],
    [activePresetId]
  );

  // Close preset menu on outside click or Escape
  useEffect(() => {
    if (!presetMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) {
        setPresetMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPresetMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [presetMenuOpen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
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

  const themeOrder: DockPanelTheme[] = ['GLASSMORPHISM', 'DARK_OBSIDIAN', 'MIDNIGHT_BLUE'];
  const themeIcons: Record<DockPanelTheme, React.ComponentType<{ className?: string }>> = {
    GLASSMORPHISM: Droplets,
    DARK_OBSIDIAN: Moon,
    MIDNIGHT_BLUE: Palette
  };

  if (isCollapsed && isDesktopMd && !isFullscreen) {
    return (
      <aside
        data-testid={`${testIdPrefix}-collapsed`}
        data-panel-theme={activeThemeId}
        className={`hidden md:flex shrink-0 rounded-2xl transition-colors duration-200 ${themeSpec.collapsedRailClass} ${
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
          className="p-2 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 dark:bg-indigo-600/20 dark:hover:bg-indigo-600/35 border border-indigo-500/40 dark:border-indigo-500/45 text-indigo-700 dark:text-cyan-300 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>

        <div className={isHorizontalDock ? 'w-6 h-px bg-slate-200 dark:bg-slate-800/80' : 'h-5 w-px bg-slate-200 dark:bg-slate-800/80 shrink-0'} />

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
                  ? themeSpec.activeAccentClass
                  : themeSpec.controlSurfaceClass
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
          className={`p-2 rounded-xl border transition-colors shrink-0 ${themeSpec.controlSurfaceClass} ${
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
      data-panel-theme={activeThemeId}
      style={desktopDimensionStyle}
      className={
        isFullscreen
          ? `fixed inset-0 z-[940] p-2 sm:p-4 flex flex-col transition-colors duration-200 ${themeSpec.fullscreenBackdropClass}`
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
                : themeSpec.resizerIdleClass
            }`}
          />
        </div>
      )}

      {/* Main Docked / Fullscreen Shell */}
      <div
        className={`@container flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden transition-colors duration-200 ${themeSpec.shellClass}`}
      >
        {/* Workspace Layout Chrome: Title + Size + Theme Switcher + Preset Layout Selector + Dock/Fullscreen/Collapse */}
        <div
          data-testid={`${testIdPrefix}-header`}
          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0 transition-colors duration-200 ${themeSpec.headerClass}`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">{title}</span>
            {!isFullscreen && isDesktopMd && (
              <button
                type="button"
                onClick={onResetSize}
                title="بازگردانی اندازه پیش‌فرض پنل"
                className={`hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9.5px] font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${themeSpec.controlSurfaceClass}`}
              >
                <span>{sizePx}px</span>
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Visual Theme Switcher (Glassmorphism | Dark Obsidian | Midnight Blue) */}
            <div
              data-testid={`${testIdPrefix}-theme-switcher`}
              role="group"
              aria-label="تغییر تم ظاهری پنل"
              className="flex items-center gap-0.5 bg-slate-200/80 dark:bg-black/30 border border-slate-300/80 dark:border-white/10 rounded-lg p-0.5 shrink-0"
            >
              {themeOrder.map(tId => {
                const spec = DOCK_PANEL_THEMES[tId];
                const ThemeIcon = themeIcons[tId];
                const isActive = activeThemeId === tId;
                return (
                  <button
                    key={tId}
                    type="button"
                    data-testid={`${testIdPrefix}-theme-${tId.toLowerCase().replace(/_/g, '-')}`}
                    onClick={() => handleSelectTheme(tId)}
                    aria-pressed={isActive}
                    title={`تم ${spec.labelFa} (${spec.labelEn})`}
                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                      isActive
                        ? 'bg-white text-slate-900 border border-slate-300 shadow-sm dark:bg-white/15 dark:text-white dark:border-white/25'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2.5 h-2.5 rounded-sm border shrink-0 ${spec.swatchClass}`}
                    />
                    <ThemeIcon className="w-3 h-3 shrink-0 hidden @[640px]:inline-block" />
                    <span className="hidden @[720px]:inline">{spec.labelFa}</span>
                  </button>
                );
              })}
            </div>

            {/* Preset Layout Selector Dropdown */}
            <div ref={presetMenuRef} className="relative shrink-0">
              <button
                type="button"
                data-testid={`${testIdPrefix}-preset-selector`}
                aria-haspopup="menu"
                aria-expanded={presetMenuOpen}
                onClick={() => setPresetMenuOpen(v => !v)}
                title="انتخاب سریع چیدمان‌های آماده پنل"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 ${
                  presetMenuOpen ? themeSpec.activeAccentClass : themeSpec.controlSurfaceClass
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[76px] truncate">{activePresetMeta.labelFa}</span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
                    presetMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {presetMenuOpen && (
                <div
                  role="menu"
                  data-testid={`${testIdPrefix}-preset-menu`}
                  aria-label="چیدمان‌های آماده پنل"
                  className="absolute left-0 top-full mt-1.5 w-60 rounded-xl bg-white/98 dark:bg-[#091122]/98 backdrop-blur-xl border border-slate-200 dark:border-slate-700/90 shadow-2xl p-1.5 z-50 space-y-0.5"
                >
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/80 mb-1 flex items-center justify-between">
                    <span>چیدمان آماده پنل</span>
                    <span className="font-mono text-[9.5px] text-cyan-600 dark:text-cyan-400">
                      {DOCK_PANEL_THEMES[activeThemeId].labelEn}
                    </span>
                  </div>
                  {DOCK_LAYOUT_PRESETS.map(preset => {
                    const PresetIcon = preset.icon;
                    const isSelected = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        data-testid={`${testIdPrefix}-preset-${preset.id.toLowerCase().replace(/_/g, '-')}`}
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`w-full text-right px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-cyan-50 dark:bg-cyan-600/25 border border-cyan-500/45 text-cyan-950 dark:text-white'
                            : 'border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PresetIcon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isSelected ? 'text-cyan-600 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold truncate leading-tight">
                              {preset.labelFa}
                            </div>
                            <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                              {preset.labelEn}
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4-Direction Dock Position Switcher (Revealed automatically when panel width >= 540px) */}
            {!isFullscreen && (
              <div
                className="hidden @[540px]:flex items-center gap-0.5 bg-slate-200/80 dark:bg-black/30 border border-slate-300/80 dark:border-white/10 rounded-lg p-0.5"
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
                          ? themeSpec.activeAccentClass
                          : 'text-slate-500 hover:text-slate-900 hover:bg-white/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/10'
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
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                isFullscreen
                  ? 'bg-rose-500/15 hover:bg-rose-500/25 dark:bg-rose-600/25 dark:hover:bg-rose-600/40 border-rose-500/45 text-rose-700 dark:text-rose-100'
                  : themeSpec.controlSurfaceClass
              }`}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span className="hidden @[520px]:inline">خروج</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden @[600px]:inline">تمام‌صفحه</span>
                </>
              )}
            </button>

            {!isFullscreen && (
              <button
                type="button"
                data-testid="collapse-sidebar-btn"
                onClick={onToggleCollapse}
                title="جمع کردن پنل برای تمرکز بیشتر روی چارت"
                className={`hidden md:inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10.5px] transition-colors whitespace-nowrap ${themeSpec.controlSurfaceClass}`}
              >
                <PanelLeftClose className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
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
