/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Unified single-elevation Scenario Command Toolbar & Smart Invalid-Scenario Triage Drawer.
 * Follows disciplined dark-mode trading UI patterns (zero pill clutter, tabular numerals, crisp hierarchy).
 */

import React from 'react';
import { PatternFamily, ScenarioCategory } from '../types/elliott';
import { PATTERN_LABELS_FA } from '../engine/rulesEngine';
import {
  SmartInvalidAuditReport,
  getCategoryFilterLabelFa
} from '../engine/scenarioBatchUtils';
import {
  CheckCircle2,
  Pin,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X
} from 'lucide-react';

interface ScenarioToolbarAndTriageProps {
  testIdPrefix: 'studio' | 'wizard2';
  filteredCount: number;
  totalCount: number;
  activeScenarioId?: string;
  categoryFilter: 'ALL' | ScenarioCategory;
  onChangeCategoryFilter: (cat: 'ALL' | ScenarioCategory) => void;
  categoryCounts: Record<'ALL' | ScenarioCategory, number>;
  onlyPinnedFilter: boolean;
  onToggleOnlyPinned?: () => void;
  pinnedCount: number;
  onlyValidFilter: boolean;
  onToggleOnlyValid: () => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  auditReport: SmartInvalidAuditReport;
  showSmartTriage: boolean;
  onToggleSmartTriage: () => void;
  triageScope: 'ALL' | ScenarioCategory;
  onChangeTriageScope: (scope: 'ALL' | ScenarioCategory) => void;
  onSelectScenario: (id: string) => void;
  onApplySuggestedPattern?: (pattern: PatternFamily, targetScenarioId: string) => void;
  onDeleteSingleScenario?: (id: string) => void;
  onBatchValidateCategory: () => void;
  onBatchRegenerateCategory?: () => void;
  confirmBatchDelete: boolean;
  onToggleConfirmBatchDelete: () => void;
  onConfirmBatchDelete: () => void;
  onCancelBatchDelete: () => void;
  onDeleteInvalidInScope: (scope: 'ALL' | ScenarioCategory, ids: string[]) => void;
  onRegenerateInvalidInScope?: (scope: 'ALL' | ScenarioCategory, ids: string[]) => void;
  batchFeedback: string | null;
  onDismissFeedback: () => void;
}

const CATEGORY_ORDER: ReadonlyArray<'ALL' | ScenarioCategory> = [
  'ALL',
  'MOTIVE',
  'CORRECTIVE',
  'SEQUENTIAL'
];

export const ScenarioToolbarAndTriage: React.FC<ScenarioToolbarAndTriageProps> = ({
  testIdPrefix,
  filteredCount,
  totalCount,
  activeScenarioId,
  categoryFilter,
  onChangeCategoryFilter,
  categoryCounts,
  onlyPinnedFilter,
  onToggleOnlyPinned,
  pinnedCount,
  onlyValidFilter,
  onToggleOnlyValid,
  hasActiveFilters,
  onResetFilters,
  auditReport,
  showSmartTriage,
  onToggleSmartTriage,
  triageScope,
  onChangeTriageScope,
  onSelectScenario,
  onApplySuggestedPattern,
  onDeleteSingleScenario,
  onBatchValidateCategory,
  onBatchRegenerateCategory,
  confirmBatchDelete,
  onToggleConfirmBatchDelete,
  onConfirmBatchDelete,
  onCancelBatchDelete,
  onDeleteInvalidInScope,
  onRegenerateInvalidInScope,
  batchFeedback,
  onDismissFeedback
}) => {
  const activeCategoryLabel = getCategoryFilterLabelFa(categoryFilter);
  const triageScopeLabel = getCategoryFilterLabelFa(triageScope);

  const activeCategoryInvalidCount = auditReport.countsByCategory[categoryFilter].invalid;
  const targetedInvalidIds = auditReport.invalidIdsByCategory[triageScope];
  const targetedInvalidIdSet = new Set(targetedInvalidIds);
  const targetedInvalidItems = auditReport.invalidItems.filter(item =>
    targetedInvalidIdSet.has(item.scenario.id)
  );
  const targetedTotalCount = auditReport.countsByCategory[triageScope].total;

  return (
    <div className="space-y-2">
      {/* Unified Command Dock */}
      <div className="rounded-xl bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 p-2 space-y-2">
        {/* Tier 1: Category Segmented Rail */}
        <div
          role="tablist"
          aria-label="دسته‌بندی سناریوها"
          className="grid grid-cols-4 gap-1 bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-1 text-[11px]"
        >
          {CATEGORY_ORDER.map(catId => {
            const isSelected = categoryFilter === catId;
            const count = categoryCounts[catId];
            return (
              <button
                key={catId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`${testIdPrefix}-cat-${catId.toLowerCase()}`}
                onClick={() => onChangeCategoryFilter(catId)}
                className={`min-h-[30px] px-1.5 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900/70'
                }`}
              >
                <span className="truncate">{getCategoryFilterLabelFa(catId)}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    isSelected ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tier 2: View Filters Segmented Well + Smart Invalid Scan Trigger */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <div className="inline-flex items-center bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-0.5 gap-0.5 text-[11px]">
            {onToggleOnlyPinned && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-filter-pinned`}
                aria-pressed={onlyPinnedFilter}
                onClick={onToggleOnlyPinned}
                className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                  onlyPinnedFilter
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/18 dark:text-amber-200'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900/70'
                }`}
              >
                <Pin className={`w-3 h-3 shrink-0 ${onlyPinnedFilter ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}`} />
                <span>پین</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    onlyPinnedFilter ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {pinnedCount}
                </span>
              </button>
            )}

            {onToggleOnlyPinned && (
              <span className="w-px h-4 bg-slate-200 dark:bg-slate-800/90 shrink-0" aria-hidden="true" />
            )}

            <button
              type="button"
              data-testid={`${testIdPrefix}-filter-valid`}
              aria-pressed={onlyValidFilter}
              onClick={onToggleOnlyValid}
              className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                onlyValidFilter
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/18 dark:text-emerald-200'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900/70'
              }`}
            >
              <CheckCircle2
                className={`w-3 h-3 shrink-0 ${onlyValidFilter ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400'}`}
              />
              <span>فقط معتبرها</span>
            </button>

            {hasActiveFilters && (
              <>
                <span className="w-px h-4 bg-slate-200 dark:bg-slate-800/90 shrink-0" aria-hidden="true" />
                <button
                  type="button"
                  onClick={onResetFilters}
                  title="پاک‌کردن همه فیلترها"
                  className="min-h-[30px] inline-flex items-center gap-1 px-2 rounded-md text-[10.5px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100 dark:hover:bg-slate-900/70 whitespace-nowrap transition-colors"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>ریست</span>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid={`${testIdPrefix}-smart-invalid-btn`}
            aria-expanded={showSmartTriage}
            disabled={totalCount === 0}
            onClick={onToggleSmartTriage}
            title="تشخیص هوشمند سناریوهای نامعتبر با الگوریتم قوانین و حذف یا بازسازی بر اساس دسته"
            className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              showSmartTriage
                ? 'bg-amber-100 border-amber-400 text-amber-900 dark:bg-amber-500/20 dark:border-amber-400/55 dark:text-amber-100'
                : activeCategoryInvalidCount > 0
                ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/35 dark:hover:bg-rose-950/55 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/45 border-emerald-300 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {activeCategoryInvalidCount > 0 ? (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
            )}
            <span>پایش نامعتبرها</span>
            <span
              className={`font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-950/75 ${
                activeCategoryInvalidCount > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {activeCategoryInvalidCount > 0 ? `${activeCategoryInvalidCount} خطا` : 'سالم'}
            </span>
          </button>
        </div>

        {/* Tier 3: Category Command Strip (Equal-Width Cohesive Actions) */}
        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
          <button
            type="button"
            data-testid={`${testIdPrefix}-batch-validate-btn`}
            disabled={filteredCount === 0}
            onClick={onBatchValidateCategory}
            title={`بررسی قوانین تمام سناریوهای دسته «${activeCategoryLabel}»`}
            className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-slate-950/85 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 hover:border-emerald-400 dark:hover:border-emerald-500/40 text-slate-700 dark:text-slate-200 hover:text-emerald-800 dark:hover:text-emerald-200 font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>بررسی</span>
          </button>

          {onBatchRegenerateCategory ? (
            <button
              type="button"
              data-testid={`${testIdPrefix}-batch-regenerate-btn`}
              onClick={onBatchRegenerateCategory}
              title={`ایجاد مجدد سناریوهای دسته «${activeCategoryLabel}»`}
              className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-slate-950/85 hover:bg-cyan-50 dark:hover:bg-cyan-500/10 hover:border-cyan-400 dark:hover:border-cyan-500/40 text-slate-700 dark:text-slate-200 hover:text-cyan-800 dark:hover:text-cyan-200 font-semibold whitespace-nowrap transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>ایجاد مجدد</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            data-testid={`${testIdPrefix}-batch-delete-btn`}
            disabled={filteredCount === 0}
            onClick={onToggleConfirmBatchDelete}
            title={`حذف همه سناریوها در دسته «${activeCategoryLabel}» فقط`}
            className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2 rounded-lg border font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              confirmBatchDelete
                ? 'bg-rose-100 border-rose-400 text-rose-900 dark:bg-rose-600/20 dark:border-rose-500/60 dark:text-rose-100'
                : 'bg-white dark:bg-slate-950/85 border-slate-200 dark:border-slate-800/90 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-400 dark:hover:border-rose-500/45 text-slate-700 dark:text-slate-200 hover:text-rose-800 dark:hover:text-rose-200'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>حذف دسته</span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredCount}
            </span>
          </button>
        </div>
      </div>

      {/* Smart Invalid-Scenario Triage & Category Resolution Drawer */}
      {showSmartTriage && (
        <div
          data-testid={`${testIdPrefix}-smart-invalid-drawer`}
          className="rounded-xl bg-white dark:bg-[#0b1324] border border-amber-300 dark:border-amber-500/40 p-2.5 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Wand2 className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  مدیریت هوشمند سناریوهای نامعتبر
                </h4>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  شناسایی خودکار خطاهای الزامی، فلت رانینگ و مثلث‌های نامعتبر بر اساس دسته
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleSmartTriage}
              aria-label="بستن پنل پایش نامعتبرها"
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Per-Category Invalid Breakdown Switcher */}
          <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-1 text-[10.5px]">
            {CATEGORY_ORDER.map(scope => {
              const scopeCount = auditReport.countsByCategory[scope].invalid;
              const isSelected = triageScope === scope;
              return (
                <button
                  key={scope}
                  type="button"
                  data-testid={`${testIdPrefix}-triage-scope-${scope.toLowerCase()}`}
                  onClick={() => onChangeTriageScope(scope)}
                  className={`min-h-[28px] px-1 rounded-md inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-amber-100 text-amber-900 border border-amber-400 dark:bg-amber-500/20 dark:text-amber-100 dark:border-amber-500/40'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span className="truncate">{getCategoryFilterLabelFa(scope)}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      scopeCount > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {scopeCount}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Triage Items or Clean Status */}
          {targetedInvalidItems.length === 0 ? (
            <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/30 text-[11px] text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                در دسته «{triageScopeLabel}» هیچ سناریوی نامعتبری وجود ندارد (همه{' '}
                <span className="font-mono tabular-nums">{targetedTotalCount}</span> سناریو معتبرند).
              </span>
            </div>
          ) : (
            <>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                {targetedInvalidItems.map(item => {
                  const isFocused = item.scenario.id === activeScenarioId;
                  const altLabel = item.suggestedAlternative
                    ? PATTERN_LABELS_FA[item.suggestedAlternative]?.split('(')[0]?.trim() ||
                      item.suggestedAlternative
                    : null;
                  return (
                    <div
                      key={item.scenario.id}
                      className={`p-2 rounded-lg border transition-colors ${
                        isFocused
                          ? 'bg-amber-50/70 dark:bg-slate-900/95 border-amber-400 dark:border-amber-500/45'
                          : 'bg-slate-50 dark:bg-slate-950/85 border-slate-200 dark:border-slate-800/85 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectScenario(item.scenario.id)}
                          className="flex items-center gap-1.5 min-w-0 text-right flex-1 group"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: item.scenario.color }}
                          />
                          <span className="text-[11px] font-bold text-slate-900 dark:text-white truncate group-hover:text-cyan-700 dark:group-hover:text-cyan-200">
                            {item.scenario.name}
                          </span>
                          <span className="text-[9.5px] text-slate-500 dark:text-slate-400 shrink-0">
                            · {getCategoryFilterLabelFa(item.category)}
                          </span>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {item.suggestedAlternative && onApplySuggestedPattern && (
                            <button
                              type="button"
                              onClick={() =>
                                onApplySuggestedPattern(
                                  item.suggestedAlternative!,
                                  item.scenario.id
                                )
                              }
                              title={`تغییر الگو به ${altLabel}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-600/20 dark:hover:bg-emerald-600/35 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-[10px] font-semibold whitespace-nowrap transition-colors"
                            >
                              <Wand2 className="w-2.5 h-2.5 shrink-0" />
                              <span>اصلاح: {altLabel}</span>
                            </button>
                          )}
                          {onDeleteSingleScenario && (
                            <button
                              type="button"
                              onClick={() => onDeleteSingleScenario(item.scenario.id)}
                              aria-label={`حذف ${item.scenario.name}`}
                              title="حذف این سناریوی نامعتبر"
                              className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/40 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-1 text-[10.5px] text-rose-700 dark:text-rose-300/95 leading-snug">
                        {item.primaryReasonFa}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Scoped Resolution Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-200 dark:border-slate-800/80">
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-smart-delete-invalid-btn`}
                  onClick={() => onDeleteInvalidInScope(triageScope, targetedInvalidIds)}
                  className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-600/20 dark:hover:bg-rose-600/35 border border-rose-300 dark:border-rose-500/45 text-rose-800 dark:text-rose-100 text-[11px] font-bold whitespace-nowrap transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300 shrink-0" />
                  <span>
                    حذف نامعتبرهای «{triageScopeLabel}» ({targetedInvalidItems.length})
                  </span>
                </button>

                {onRegenerateInvalidInScope && (
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-smart-regenerate-invalid-btn`}
                    onClick={() => onRegenerateInvalidInScope(triageScope, targetedInvalidIds)}
                    className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      بازسازی هوشمند «{triageScopeLabel}» ({targetedInvalidItems.length})
                    </span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Scoped Delete Confirmation Bar */}
      {confirmBatchDelete && filteredCount > 0 && (
        <div
          data-testid={`${testIdPrefix}-batch-delete-confirm`}
          className="flex items-center justify-between gap-2 flex-wrap px-2.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-500/50 text-[11px]"
        >
          <span className="text-rose-800 dark:text-rose-200 font-semibold">
            حذف تمام <span className="font-mono tabular-nums">{filteredCount}</span> سناریوی دسته «
            {activeCategoryLabel}»؟
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid={`${testIdPrefix}-batch-delete-confirm-btn`}
              onClick={onConfirmBatchDelete}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold transition-colors"
            >
              حذف قطعی
            </button>
            <button
              type="button"
              onClick={onCancelBatchDelete}
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* Action Feedback Banner */}
      {batchFeedback && (
        <div
          data-testid={`${testIdPrefix}-batch-feedback`}
          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 text-[10.5px] text-slate-800 dark:text-slate-200"
        >
          <span>{batchFeedback}</span>
          <button
            type="button"
            onClick={onDismissFeedback}
            aria-label="بستن پیام"
            className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
