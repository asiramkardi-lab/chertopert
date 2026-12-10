/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * CollapsibleSection: Single-elevation collapsible section for sidebar organization
 * with minimal header height, unboxed metadata, and zero visual clutter.
 */

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  meta?: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggleOpen?: (nextOpen: boolean) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  testId?: string;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  meta,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onToggleOpen,
  headerAction,
  children,
  className = '',
  bodyClassName = 'p-3 border-t border-slate-800/80 space-y-2.5',
  testId
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onToggleOpen?.(next);
  };

  return (
    <section
      data-testid={testId}
      className={`rounded-xl bg-white dark:bg-[#0a1222] border border-slate-200 dark:border-slate-800/90 overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-[#0d1629]/85">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex items-center gap-2 min-w-0 flex-1 text-right hover:text-slate-950 dark:hover:text-white transition-colors"
        >
          {icon && <span className="shrink-0 text-cyan-600 dark:text-cyan-400">{icon}</span>}
          <span className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate">{title}</span>
          {meta && (
            <>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600 text-[10px] shrink-0">·</span>
              <span className="text-[10.5px] text-slate-600 dark:text-slate-400 font-mono tabular-nums truncate">{meta}</span>
            </>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mr-auto transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {headerAction && (
          <div className="shrink-0 flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
            {headerAction}
          </div>
        )}
      </div>

      {isOpen && <div className={`border-t border-slate-200 dark:border-slate-800/80 ${bodyClassName.replace('border-t border-slate-800/80', '').trim()}`}>{children}</div>}
    </section>
  );
};
