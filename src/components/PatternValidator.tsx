/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * PatternValidator: Unified Action-First Elliott Wave Audit & Repair Studio.
 * Designed for scannability and clarity:
 * - Single verdict header with instant best-fix CTA
 * - 4-stage interactive pipeline strip strictly synced with rule filters
 * - Hover-to-highlight wave leg diagnostics + explicit manual repair hints
 * - Simulated before/after score preview diffs + 15-pattern comparison & specialized inspectors
 * - Full Light & Dark theme support
 */

import React, { useMemo, useState, useEffect } from 'react';
import { Candle, PatternFamily, WaveRole, WaveScenario, WaveVertex } from '../types/elliott';
import {
  PATTERN_LABELS_FA,
  RulesEngine,
  ValidationSummary
} from '../engine/rulesEngine';
import { adaptVerticesForPatternTransition, getPatternLabelShort } from '../engine/patternDrawingTools';
import { PatternEngines } from '../engine/patternEngines';
import { AllPatternsEvaluationMatrix } from './AllPatternsEvaluationMatrix';
import { UnifiedPatternDetectionSummary } from './UnifiedPatternDetectionSummary';
import { FlatPatternPanel } from './FlatPatternPanel';
import { TrianglePatternInspector } from './TrianglePatternInspector';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Wand2,
  RefreshCw,
  GitCompare,
  Layers,
  Lock,
  Sparkles,
  Check,
  X,
  Activity,
  Zap,
  Compass,
  Wrench,
  SlidersHorizontal,
  Eye,
  ArrowLeft,
  RotateCcw
} from 'lucide-react';

export interface StrictCheckItem {
  id: string;
  category: 'STRUCTURE' | 'CARDINAL' | 'FRACTAL' | 'FIBONACCI';
  severity: 'ERROR' | 'WARNING';
  titleFa: string;
  detailFa: string;
  conceptId?: string;
  passed: boolean;
  involvedLegIndex?: number;
}

export interface CorrectiveActionPlan {
  id: string;
  ruleId: string;
  kind: 'MORPH_PATTERN' | 'ADJUST_VERTICES';
  titleFa: string;
  descriptionFa: string;
  previewDiffFa: string;
  impactBadgeFa: string;
  targetPattern?: PatternFamily;
  updatedVertices?: WaveVertex[];
  projectedScore: number;
  projectedValid: boolean;
  resolvedErrorCount: number;
}

export type AuditWorkspaceTab = 'ACTION_CENTER' | 'RULES_AUDIT' | 'PATTERNS_AND_TRAITS';

interface PatternValidatorProps {
  scenario: WaveScenario;
  candles: Candle[];
  parentRole?: WaveRole;
  parentWaveLabel?: string;
  onApplyPattern?: (pattern: PatternFamily) => void;
  onApplyVertices?: (vertices: WaveVertex[]) => void;
  onValidationComplete?: (summary: ValidationSummary) => void;
  onHighlightLeg?: (legIndex: number | null) => void;
  onUnlock?: () => void;
  onClose?: () => void;
  variant?: 'panel' | 'overlay';
  embedded?: boolean;
  isWideLayout?: boolean;
  initialTab?: AuditWorkspaceTab;
}

type RuleStatusFilter = 'ALL' | 'FAILED' | 'WARNINGS' | 'PASSED';
type RuleCategoryFilter = 'ALL' | 'FIB_FRACTAL' | StrictCheckItem['category'];

const CATEGORY_LABELS_FA: Record<StrictCheckItem['category'], string> = {
  STRUCTURE: 'ساختار و ترتیب',
  CARDINAL: 'قانون اصلی الیوت',
  FRACTAL: 'فراکتال',
  FIBONACCI: 'نسبت فیبوناچی'
};

function getLegBadgeText(vertices: WaveVertex[], legIdx?: number): string | null {
  if (legIdx === undefined || legIdx < 0) return null;
  const fromV = vertices[legIdx];
  const toV = vertices[legIdx + 1];
  if (!fromV || !toV) return `گام #${legIdx + 1}`;
  return `موج ${fromV.label}→${toV.label}`;
}

function buildManualFixSuggestionFa(
  check: StrictCheckItem,
  scenario: WaveScenario,
  parentRole: WaveRole
): string {
  const v = scenario.vertices;
  const isBull = scenario.direction === 'BULLISH';

  switch (check.id) {
    case 'INPUT_DATA_HEALTH': {
      return 'در تایم‌فریم انتخاب‌شده تعداد کندل معتبر کافی نیست یا درصد دوجی‌ها بالاست؛ تایم‌فریم بالاتر را بررسی کنید یا داده بازار را بروزرسانی نمایید.';
    }
    case 'STRICT_CHRONOLOGY': {
      for (let i = 1; i < v.length; i++) {
        if (v[i].candleIndex <= v[i - 1].candleIndex) {
          return `در چارت یا ویرایشگر پیوت‌ها، نقطه ${v[i].label} را دست‌کم به کندل #${v[i - 1].candleIndex + 2} به سمت راست ببرید تا تداخل زمانی با ${v[i - 1].label} برطرف شود.`;
        }
      }
      return 'شماره کندل هر پیوت را اکیداً بزرگ‌تر از پیوت قبلی تنظیم کنید.';
    }
    case 'STRICT_ALTERNATION': {
      const legIdx = check.involvedLegIndex ?? 0;
      const fromV = v[legIdx];
      const toV = v[legIdx + 1];
      if (fromV && toV) {
        const expectUp = isBull ? (legIdx + 1) % 2 === 1 : (legIdx + 1) % 2 === 0;
        return `نقطه ${toV.label} را در چارت ${
          expectUp ? `بالاتر از ${fromV.price.toLocaleString()}` : `پایین‌تر از ${fromV.price.toLocaleString()}`
        } (${fromV.label}) قرار دهید تا تناوب سقف و کف برقرار شود.`;
      }
      return 'نقاط صعودی و نزولی پیوت‌ها را به‌صورت یک‌درمیان سقف/کف تنظیم کنید.';
    }
    case 'CARDINAL_RULE_1': {
      const anchor = v[0];
      const w2 = v[2];
      if (anchor && w2) {
        return `موج ${w2.label} از مبدأ ${anchor.label} (${anchor.price.toLocaleString()}) عبور کرده است. نقطه ${w2.label} را ${
          isBull ? `بالاتر از ${anchor.price.toLocaleString()}` : `پایین‌تر از ${anchor.price.toLocaleString()}`
        } ببرید (محدوده ایده‌آل ۳۸.۲٪ تا ۷۸.۶٪).`;
      }
      return 'انتهای موج ۲ را قبل از نقطه شروع موج ۱ قرار دهید تا بازگشت زیر ۱۰۰٪ شود.';
    }
    case 'CARDINAL_RULE_2': {
      if (v.length >= 6) {
        const l1 = Math.abs(v[1].price - v[0].price);
        const l5 = Math.abs(v[5].price - v[4].price);
        const minTarget = Math.max(l1, l5);
        return `طول موج ۳ (${Math.abs(v[3].price - v[2].price).toLocaleString()}) از امواج ۱ و ۵ کوتاه‌تر است. با کشیدن ${v[3].label} طول موج ۳ را دست‌کم به ${Math.round(minTarget * 1.05).toLocaleString()} برسانید یا الگو را بازبینی کنید.`;
      }
      return 'انتهای موج ۳ را گسترش دهید تا کوتاه‌ترین موج میان ۱، ۳ و ۵ نباشد.';
    }
    case 'CARDINAL_RULE_3': {
      const w1End = v[1];
      const w4End = v[4];
      if (w1End && w4End) {
        return `نقطه ${w4End.label} وارد محدوده ${w1End.label} (${w1End.price.toLocaleString()}) شده است. یا ${w4End.label} را ${
          isBull ? `بالاتر از ${w1End.price.toLocaleString()}` : `پایین‌تر از ${w1End.price.toLocaleString()}`
        } قرار دهید، یا الگو را به «قطری پیشتاز/پایانی» تبدیل کنید.`;
      }
      return 'انتهای موج ۴ را از قلمرو موج ۱ خارج کنید یا به الگوی قطری تغییر دهید.';
    }
    case 'FIB_WAVE_2': {
      if (v.length >= 3) {
        const w1Len = Math.abs(v[1].price - v[0].price);
        const ideal50 = isBull ? v[1].price - w1Len * 0.5 : v[1].price + w1Len * 0.5;
        const ideal618 = isBull ? v[1].price - w1Len * 0.618 : v[1].price + w1Len * 0.618;
        return `نقطه ${v[2].label} را نزدیک محدوده فیبوناچی ۵۰٪ (${Math.round(ideal50).toLocaleString()}) تا ۶۱.۸٪ (${Math.round(ideal618).toLocaleString()}) تنظیم کنید.`;
      }
      return 'نقطه انتهای موج ۲ را روی سطوح استاندارد فیبوناچی (۳۸.۲٪ تا ۷۸.۶٪) تنظیم کنید.';
    }
    case 'FIB_WAVE_3_EXT': {
      if (v.length >= 4) {
        const w1Len = Math.abs(v[1].price - v[0].price);
        const target161 = isBull ? v[2].price + w1Len * 1.618 : v[2].price - w1Len * 1.618;
        return `برای تناسب قوی‌تر موج ۳، نقطه ${v[3].label} را به محدوده ۱۶۱.۸٪ موج ۱ (حدود ${Math.round(target161).toLocaleString()}) نزدیک کنید.`;
      }
      return 'امتداد موج ۳ را به نسبت‌های کلیدی فیبوناچی (۱۰۰٪ تا ۱۶۱.۸٪ موج ۱) نزدیک کنید.';
    }
    case 'FIB_WAVE_4': {
      if (v.length >= 5) {
        const w3Len = Math.abs(v[3].price - v[2].price);
        const ideal382 = isBull ? v[3].price - w3Len * 0.382 : v[3].price + w3Len * 0.382;
        return `نقطه ${v[4].label} را نزدیک اصلاح ۳۸.۲٪ موج ۳ (حدود ${Math.round(ideal382).toLocaleString()}) قرار دهید تا تناسب موج ۴ حفظ شود.`;
      }
      return 'عمق اصلاح موج ۴ را در محدوده ۲۳.۶٪ تا ۵۰٪ موج ۳ تنظیم کنید.';
    }
    case 'ZIGZAG_B_RETRACE': {
      if (v.length >= 3) {
        const aLen = Math.abs(v[1].price - v[0].price);
        const max618 = isBull ? v[1].price + aLen * 0.618 : v[1].price - aLen * 0.618;
        return `در زیگزاگ، اصلاح B باید زیر ۶۱.۸٪ موج A بماند؛ نقطه ${v[2].label} را محدودتر از ${Math.round(max618).toLocaleString()} قرار دهید یا الگو را به فلت تغییر دهید.`;
      }
      return 'عمق موج B را به کمتر از ۶۱.۸٪ موج A محدود کنید یا ساختار را به فلت تغییر دهید.';
    }
    case 'FLAT_B_MIN':
    case 'FlatPatternValidator': {
      if (v.length >= 3) {
        const aLen = Math.abs(v[1].price - v[0].price);
        const min618 = isBull ? v[1].price + aLen * 0.618 : v[1].price - aLen * 0.618;
        return `در فلت ۳-۳-۵، موج B باید دست‌کم ۶۱.۸٪ موج A (حدود ${Math.round(min618).toLocaleString()}) را برگردد؛ نقطه ${v[2].label} را جابه‌جا کنید یا به زیگزاگ تغییر دهید.`;
      }
      return 'بازگشت موج B را بالای ۶۱.۸٪ موج A تنظیم کنید یا از الگوی زیگزاگ استفاده نمایید.';
    }
    case 'TrianglePatternValidator': {
      return parentRole === 'MOTIVE'
        ? 'مثلث در امواج پیشران ۱، ۳ یا ۵ مجاز نیست؛ سناریو را به موج ۴/B منتقل کنید یا نوع الگو را به قطری پایانی تغییر دهید.'
        : '۵ موج A-E مثلث را روی کندل‌های متوالی و با همگرایی یا واگرایی خطوط روند A-C و B-D تنظیم کنید.';
    }
    case 'STRICT_COMPLETENESS': {
      return 'در حالت «افزودن نقطه» نقاط باقی‌مانده الگو را روی کندل‌های جدید چارت ثبت کنید یا وضعیت سناریو را در حال توسعه نگه دارید.';
    }
    case 'MIN_3_CANDLES': {
      return 'فاصله کندلی پیوت‌های متوالی را روی چارت یا در پنل ویرایشگر به دست‌کم ۲ تا ۳ کندل افزایش دهید.';
    }
    default: {
      return 'با جابه‌جایی نقاط پیوت روی چارت یا تنظیم قیمت در تب نقاط، نسبت هندسی موج مربوطه را اصلاح کنید.';
    }
  }
}

export const PatternValidator: React.FC<PatternValidatorProps> = ({
  scenario,
  candles,
  parentRole = 'ROOT',
  parentWaveLabel = '',
  onApplyPattern,
  onApplyVertices,
  onValidationComplete,
  onHighlightLeg,
  onUnlock,
  onClose,
  variant = 'panel',
  embedded = false,
  isWideLayout = false,
  initialTab = 'ACTION_CENTER'
}) => {
  const [activeTab, setActiveTab] = useState<AuditWorkspaceTab>(initialTab);
  const [previewActionId, setPreviewActionId] = useState<string | null>(null);
  const [auditTick, setAuditTick] = useState<number>(0);
  const [appliedFlash, setAppliedFlash] = useState<string | null>(null);
  const [ruleStatusFilter, setRuleStatusFilter] = useState<RuleStatusFilter>('ALL');
  const [ruleCategoryFilter, setRuleCategoryFilter] = useState<RuleCategoryFilter>('ALL');
  const [activeStageFocus, setActiveStageFocus] = useState<number | null>(null);

  const auditResult = useMemo(() => {
    void auditTick;
    const verts = scenario.vertices;
    const summary = RulesEngine.validateStructure(
      scenario.patternType,
      verts,
      scenario.direction,
      parentRole,
      parentWaveLabel,
      candles
    );

    const inputValidation = PatternEngines.validateInputData(candles, scenario.timeframe || '1D');
    const checks: StrictCheckItem[] = [];
    const extraFixCandidates: Omit<
      CorrectiveActionPlan,
      'projectedScore' | 'projectedValid' | 'resolvedErrorCount'
    >[] = [];

    // 0. Step-0 Input Data Health (Explicit check so stage count matches rules list 1:1)
    if (!inputValidation.valid) {
      checks.push({
        id: 'INPUT_DATA_HEALTH',
        category: 'STRUCTURE',
        severity: 'ERROR',
        titleFa: 'کیفیت و کفایت داده‌های کندلی ورودی (گام ۰)',
        detailFa: `تعداد کندل‌ها (${inputValidation.candleCount}) یا نسبت دوجی (${inputValidation.dojiPct}٪) خارج از حد استاندارد است.`,
        conceptId: 'C00',
        passed: false
      });
    }

    // 1. Strict Chronological Candle Ordering Check
    let chronoBrokenIdx = -1;
    for (let i = 1; i < verts.length; i++) {
      if (verts[i].candleIndex <= verts[i - 1].candleIndex) {
        chronoBrokenIdx = i - 1;
        break;
      }
    }
    const chronoPassed = verts.length < 2 || chronoBrokenIdx === -1;
    checks.push({
      id: 'STRICT_CHRONOLOGY',
      category: 'STRUCTURE',
      severity: 'ERROR',
      titleFa: 'ترتیب زمانی صعودی نقاط پیوت',
      detailFa: chronoPassed
        ? 'تمامی نقاط پیوت دارای شماره کندل اکیداً صعودی و بدون تداخل زمانی هستند.'
        : `نقطه ${verts[chronoBrokenIdx + 1]?.label} هم‌زمان یا قبل از ${verts[chronoBrokenIdx]?.label} قرار گرفته است.`,
      conceptId: 'C06',
      passed: chronoPassed,
      involvedLegIndex: chronoBrokenIdx >= 0 ? chronoBrokenIdx : undefined
    });

    if (!chronoPassed && candles.length > verts.length) {
      const sorted = [...verts].sort((a, b) => a.candleIndex - b.candleIndex);
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].candleIndex <= sorted[i - 1].candleIndex) {
          const nextIdx = Math.max(0, Math.min(candles.length - 1, sorted[i - 1].candleIndex + 3));
          const candleRef = candles[nextIdx];
          if (!candleRef) continue;
          const isBullLeg = scenario.direction === 'BULLISH' ? i % 2 === 1 : i % 2 === 0;
          sorted[i] = {
            ...sorted[i],
            candleIndex: nextIdx,
            price: isBullLeg ? candleRef.high : candleRef.low,
            timestamp: candleRef.timestamp
          };
        }
      }
      extraFixCandidates.push({
        id: 'fix_strict_chronology',
        ruleId: 'STRICT_CHRONOLOGY',
        kind: 'ADJUST_VERTICES',
        titleFa: 'مرتب‌سازی زمانی پیوت‌ها روی کندل‌های متوالی',
        descriptionFa:
          'نقاط پیوت را بر اساس ترتیب کندلی مرتب و نقاط هم‌پوشان زمانی را روی اکسترمم کندل بعدی تنظیم می‌کند.',
        previewDiffFa: `اصلاح ترتیب زمانی ${sorted.length} پیوت`,
        impactBadgeFa: 'رفع تداخل زمانی',
        updatedVertices: sorted
      });
    }

    // 2. Strict Zig-Zag Direction Alternation Check
    let altBrokenIdx = -1;
    const isBull = scenario.direction === 'BULLISH';
    for (let i = 1; i < verts.length; i++) {
      const expectUp = isBull ? i % 2 === 1 : i % 2 === 0;
      const actualDiff = verts[i].price - verts[i - 1].price;
      if ((expectUp && actualDiff <= 0) || (!expectUp && actualDiff >= 0)) {
        altBrokenIdx = i - 1;
        break;
      }
    }
    const altPassed = verts.length < 2 || altBrokenIdx === -1;
    checks.push({
      id: 'STRICT_ALTERNATION',
      category: 'STRUCTURE',
      severity: 'ERROR',
      titleFa: 'تناوب جهت حرکت موج‌ها (سقف و کف متناوب)',
      detailFa: altPassed
        ? 'جهت گام‌های صعودی و نزولی به‌درستی به‌صورت یک‌درمیان شکل گرفته‌اند.'
        : `گام ${verts[altBrokenIdx]?.label} ← ${verts[altBrokenIdx + 1]?.label} خلاف جهت مورد انتظار ساختار ${
            isBull ? 'صعودی' : 'نزولی'
          } حرکت کرده است.`,
      conceptId: 'C06',
      passed: altPassed,
      involvedLegIndex: altBrokenIdx >= 0 ? altBrokenIdx : undefined
    });

    if (!altPassed && altBrokenIdx >= 0 && candles.length > 0) {
      const brokenVertIdx = altBrokenIdx + 1;
      const prevV = verts[altBrokenIdx];
      const nextV = verts[brokenVertIdx + 1];
      const expectUp = isBull ? brokenVertIdx % 2 === 1 : brokenVertIdx % 2 === 0;
      const minC = Math.max(0, prevV.candleIndex + 1);
      const maxC = nextV ? Math.min(candles.length - 1, nextV.candleIndex - 1) : candles.length - 1;
      if (minC <= maxC && candles[minC]) {
        let bestIdx = minC;
        let bestP = expectUp ? candles[minC].high : candles[minC].low;
        for (let c = minC; c <= maxC; c++) {
          const curCandle = candles[c];
          if (!curCandle) continue;
          const candP = expectUp ? curCandle.high : curCandle.low;
          if ((expectUp && candP > bestP) || (!expectUp && candP < bestP)) {
            bestP = candP;
            bestIdx = c;
          }
        }
        if (((expectUp && bestP > prevV.price) || (!expectUp && bestP < prevV.price)) && candles[bestIdx]) {
          const repaired = verts.map((v, idx) =>
            idx === brokenVertIdx
              ? { ...v, candleIndex: bestIdx, price: bestP, timestamp: candles[bestIdx].timestamp }
              : v
          );
          extraFixCandidates.push({
            id: 'fix_strict_alternation',
            ruleId: 'STRICT_ALTERNATION',
            kind: 'ADJUST_VERTICES',
            titleFa: `اصلاح جهت پیوت ${verts[brokenVertIdx].label} به اکسترمم هم‌جهت`,
            descriptionFa: `نقطه ${verts[brokenVertIdx].label} را به کندل #${bestIdx + 1} (${bestP.toLocaleString()}) منتقل می‌کند تا تناوب سقف و کف برقرار شود.`,
            previewDiffFa: `نقطه ${verts[brokenVertIdx].label}: ${verts[brokenVertIdx].price.toLocaleString()} ← ${bestP.toLocaleString()}`,
            impactBadgeFa: 'اصلاح تناوب پیوت',
            updatedVertices: repaired
          });
        }
      }
    }

    // 3. Map RulesEngine rules into strict findings
    summary.rules.forEach(r => {
      const category: StrictCheckItem['category'] =
        r.ruleId === 'FRACTAL_CONSISTENCY'
          ? 'FRACTAL'
          : r.type === 'FIBONACCI'
          ? 'FIBONACCI'
          : r.type === 'HARD'
          ? 'CARDINAL'
          : 'STRUCTURE';

      const severity: StrictCheckItem['severity'] =
        r.type === 'HARD' ||
        r.ruleId === 'MIN_3_CANDLES' ||
        r.ruleId === 'TERMINAL_W5_TRUNCATION' ||
        r.ruleId === 'ANTI_TERMINAL_W5_EXT'
          ? 'ERROR'
          : 'WARNING';

      let involvedLeg: number | undefined;
      if (
        r.ruleId === 'CARDINAL_RULE_1' ||
        r.ruleId === 'FIB_WAVE_2' ||
        r.ruleId === 'ZIGZAG_B_RETRACE' ||
        r.ruleId === 'FLAT_B_MIN'
      ) {
        involvedLeg = 1;
      } else if (r.ruleId === 'CARDINAL_RULE_2' || r.ruleId === 'FIB_WAVE_3_EXT') {
        involvedLeg = 2;
      } else if (
        r.ruleId === 'CARDINAL_RULE_3' ||
        r.ruleId === 'FIB_WAVE_4' ||
        r.ruleId === 'OVERLAP_FEATURE'
      ) {
        involvedLeg = 3;
      } else if (r.ruleId === 'TERMINAL_W5_TRUNCATION' || r.ruleId === 'ANTI_TERMINAL_W5_EXT') {
        involvedLeg = 4;
      }

      checks.push({
        id: r.ruleId,
        category,
        severity,
        titleFa: r.nameFa,
        detailFa: r.messageFa,
        conceptId: r.conceptId,
        passed: r.passed,
        involvedLegIndex: !r.passed ? involvedLeg : undefined
      });
    });

    // 4. Strict Pattern Minimum Point Completeness Check
    const isThreeWave = [
      'ZIGZAG',
      'FLAT_REGULAR',
      'FLAT_EXPANDED',
      'FLAT_RUNNING',
      'COMPLEX_COMBINATION'
    ].includes(scenario.patternType);
    const minReq = isThreeWave ? 4 : 6;
    const completenessPassed = scenario.isPartial || verts.length >= minReq;
    checks.push({
      id: 'STRICT_COMPLETENESS',
      category: 'STRUCTURE',
      severity: 'WARNING',
      titleFa: `کامل بودن تعداد پیوت‌های الگوی ${PATTERN_LABELS_FA[scenario.patternType].split('(')[0].trim()}`,
      detailFa: completenessPassed
        ? `${verts.length} پیوت ثبت شده که با وضعیت ${scenario.isPartial ? 'در حال توسعه' : 'کامل'} سناریو هم‌خوان است.`
        : `برای الگوی کامل حداقل ${minReq} پیوت لازم است (اکنون ${verts.length} نقطه ثبت شده).`,
      conceptId: 'C08',
      passed: completenessPassed
    });

    const strictErrors = checks.filter(c => !c.passed && c.severity === 'ERROR');
    const strictWarnings = checks.filter(c => !c.passed && c.severity === 'WARNING');
    const totalChecks = checks.length;
    const passedChecks = checks.filter(c => c.passed).length;

    const allPatternEvaluations = RulesEngine.evaluateAllPatterns(
      verts,
      scenario.direction,
      parentRole,
      parentWaveLabel,
      candles,
      scenario.patternType
    );

    // 5. Gather & Simulate Projected Score for all Corrective Actions (filter out harmful regressions)
    const engineSuggestions = RulesEngine.generateFixSuggestions(
      scenario.patternType,
      verts,
      scenario.direction,
      candles,
      parentRole,
      parentWaveLabel
    );

    const beforeHardFails = summary.rules.filter(r => r.type === 'HARD' && !r.passed).length;
    const allRawFixes = [...extraFixCandidates, ...engineSuggestions];
    const seenIds = new Set<string>();
    const seenTargetPatterns = new Set<PatternFamily>();
    const correctiveActions: CorrectiveActionPlan[] = [];

    allRawFixes.forEach(fix => {
      if (seenIds.has(fix.id)) return;
      const hasPatternChange = Boolean(
        fix.targetPattern && fix.targetPattern !== scenario.patternType
      );
      const hasVertexChange = Boolean(fix.updatedVertices && fix.updatedVertices.length > 0);
      if (!hasPatternChange && !hasVertexChange) return;
      seenIds.add(fix.id);
      const nextPattern = fix.targetPattern || scenario.patternType;
      const nextVerts =
        fix.updatedVertices ||
        (nextPattern !== scenario.patternType
          ? adaptVerticesForPatternTransition(verts, scenario.patternType, nextPattern, parentRole)
          : verts);
      const sim = RulesEngine.validateStructure(
        nextPattern,
        nextVerts,
        scenario.direction,
        parentRole,
        parentWaveLabel,
        candles
      );
      const afterHardFails = sim.rules.filter(r => r.type === 'HARD' && !r.passed).length;
      const resolvedCount = Math.max(
        0,
        beforeHardFails - afterHardFails + (fix.ruleId.startsWith('STRICT_') ? 1 : 0)
      );
      const improvesOrMaintains =
        sim.validityScore >= summary.validityScore ||
        afterHardFails < beforeHardFails ||
        fix.ruleId.startsWith('STRICT_');
      if (!improvesOrMaintains) return;

      if (hasPatternChange && fix.targetPattern) {
        seenTargetPatterns.add(fix.targetPattern);
      }

      correctiveActions.push({
        ...fix,
        projectedScore: sim.validityScore,
        projectedValid: sim.isValid && afterHardFails === 0,
        resolvedErrorCount: resolvedCount
      });
    });

    // 5b. Synthesize actionable MORPH_PATTERN plans from top valid alternative patterns when they improve score or resolve hard errors
    const smartAltCandidates = allPatternEvaluations
      .filter(ev => {
        if (ev.isCurrent || ev.status === 'INVALID') return false;
        if (seenTargetPatterns.has(ev.patternType)) return false;
        const altHardFails = ev.hardTotalCount - ev.hardPassCount;
        return ev.validityScore > summary.validityScore || altHardFails < beforeHardFails;
      })
      .sort((a, b) => b.validityScore - a.validityScore)
      .slice(0, correctiveActions.length === 0 ? 3 : 2);

    smartAltCandidates.forEach(ev => {
      const altHardFails = ev.hardTotalCount - ev.hardPassCount;
      const resolvedCount = Math.max(0, beforeHardFails - altHardFails);
      const gain = ev.validityScore - summary.validityScore;
      seenTargetPatterns.add(ev.patternType);
      correctiveActions.push({
        id: `fix_alt_morph_${ev.patternType}`,
        ruleId: 'GENERAL',
        kind: 'MORPH_PATTERN',
        titleFa: `تبدیل به ${ev.shortLabelFa}`,
        descriptionFa:
          ev.primaryReasonFa ||
          'این الگوی جایگزین روی پیوت‌های فعلی تطبیق بالاتری دارد و بدون جابه‌جایی نقاط قابل اعمال است.',
        previewDiffFa: `الگو: ${PATTERN_LABELS_FA[scenario.patternType].split('(')[0].trim()} ← ${ev.shortLabelFa}`,
        impactBadgeFa: gain > 0 ? `+${gain}٪ امتیاز اعتبار` : 'رفع خطای سخت',
        targetPattern: ev.patternType,
        projectedScore: ev.validityScore,
        projectedValid: ev.status === 'VALID' && altHardFails === 0,
        resolvedErrorCount: resolvedCount
      });
    });

    correctiveActions.sort((a, b) => {
      if (a.projectedValid !== b.projectedValid) return a.projectedValid ? -1 : 1;
      if (b.resolvedErrorCount !== a.resolvedErrorCount) {
        return b.resolvedErrorCount - a.resolvedErrorCount;
      }
      return b.projectedScore - a.projectedScore;
    });

    const absoluteBottom = RulesEngine.evaluateAbsoluteBottomAndValidLows(
      candles,
      verts,
      scenario.direction
    );
    const waveCharacteristics = PatternEngines.analyzeWaveCharacteristics(scenario, candles);

    const pType = scenario.patternType;
    const isBullDir = scenario.direction === 'BULLISH';
    const len1 = verts.length >= 2 ? Math.abs(verts[1].price - verts[0].price) : 0;
    const len2 = verts.length >= 3 ? Math.abs(verts[2].price - verts[1].price) : 0;
    const len3 = verts.length >= 4 ? Math.abs(verts[3].price - verts[2].price) : 0;
    const len4 = verts.length >= 5 ? Math.abs(verts[4].price - verts[3].price) : 0;
    const len5 = verts.length >= 6 ? Math.abs(verts[5].price - verts[4].price) : 0;
    const hasOverlap41 =
      verts.length >= 5 &&
      (isBullDir ? verts[4].price <= verts[1].price : verts[4].price >= verts[1].price);

    const specializedReport =
      pType === 'IDEAL_CYCLE' ||
      pType === 'TERMINAL' ||
      pType === 'ANTI_TERMINAL' ||
      pType === 'ANTI_CYCLE'
        ? {
            kind: 'MOTIVE' as const,
            data: {
              patternLabelFa: PATTERN_LABELS_FA[pType],
              w2Pct: len1 > 0 ? Math.round((len2 / len1) * 1000) / 10 : 0,
              w4Pct: len3 > 0 ? Math.round((len4 / len3) * 1000) / 10 : 0,
              w5VsW3Fa:
                verts.length < 6
                  ? 'در انتظار موج ۵'
                  : len5 < len3
                  ? 'موج ۵ کوتاه‌تر از موج ۳ (رفتار ترمینال)'
                  : 'موج ۵ کشیده‌تر/بلندتر از موج ۳',
              overlapTextFa:
                verts.length < 5
                  ? 'در انتظار موج ۴'
                  : hasOverlap41
                  ? 'هم‌پوشانی موج ۴ با محدوده موج ۱ وجود دارد'
                  : 'موج ۴ وارد حریم موج ۱ نشده است (ایده‌آل)',
              confidence: summary.confidenceScore
            }
          }
        : pType === 'LEADING_DIAGONAL' ||
          pType === 'ANTI_LEADING_DIAGONAL' ||
          pType === 'ENDING_DIAGONAL' ||
          pType === 'ANTI_DIAGONAL'
        ? { kind: 'DIAGONAL' as const, data: PatternEngines.analyzeDiagonal(scenario, candles) }
        : pType === 'ZIGZAG'
        ? { kind: 'ZIGZAG' as const, data: PatternEngines.analyzeZigzag(scenario, candles) }
        : pType === 'FLAT_REGULAR' || pType === 'FLAT_EXPANDED' || pType === 'FLAT_RUNNING'
        ? { kind: 'FLAT' as const, data: PatternEngines.analyzeFlat(scenario, candles) }
        : pType === 'TRIANGLE_CONVERGING' || pType === 'TRIANGLE_EXPANDING'
        ? { kind: 'TRIANGLE' as const, data: PatternEngines.analyzeTriangle(scenario, candles) }
        : { kind: 'COMPLEX' as const, data: PatternEngines.analyzeComplexPattern(scenario, candles) };

    return {
      summary,
      checks,
      strictErrors,
      strictWarnings,
      totalChecks,
      passedChecks,
      correctiveActions,
      inputValidation,
      absoluteBottom,
      specializedReport,
      waveCharacteristics,
      allPatternEvaluations
    };
  }, [scenario, candles, parentRole, parentWaveLabel, auditTick]);

  useEffect(() => {
    setAppliedFlash(null);
    setPreviewActionId(null);
    setActiveStageFocus(null);
    onHighlightLeg?.(null);
  }, [scenario.id]);

  const hasIssues = auditResult.strictErrors.length > 0 || auditResult.strictWarnings.length > 0;
  const activeIssues = useMemo(
    () => [...auditResult.strictErrors, ...auditResult.strictWarnings],
    [auditResult.strictErrors, auditResult.strictWarnings]
  );

  const validPatternEvals = useMemo(
    () => auditResult.allPatternEvaluations.filter(e => e.status !== 'INVALID'),
    [auditResult.allPatternEvaluations]
  );

  const betterAlternativePatterns = useMemo(
    () =>
      auditResult.allPatternEvaluations
        .filter(e => !e.isCurrent && e.status !== 'INVALID')
        .sort((a, b) => b.validityScore - a.validityScore)
        .slice(0, 3),
    [auditResult.allPatternEvaluations]
  );

  // 4-Stage Pipeline Health Breakdown — 100% synchronized with Rules Audit filters
  const stageStats = useMemo(() => {
    const s1 = auditResult.checks.filter(c => c.category === 'STRUCTURE');
    const s2 = auditResult.checks.filter(c => c.category === 'CARDINAL');
    const s3 = auditResult.checks.filter(c => c.category === 'FRACTAL' || c.category === 'FIBONACCI');

    const summarize = (list: StrictCheckItem[]) => {
      const errs = list.filter(c => !c.passed && c.severity === 'ERROR').length;
      const warns = list.filter(c => !c.passed && c.severity === 'WARNING').length;
      return { total: list.length, errs, warns };
    };

    const st1 = summarize(s1);
    const st2 = summarize(s2);
    const st3 = summarize(s3);

    return [
      {
        stage: 1 as const,
        title: 'ساختار و ترتیب',
        badge: st1.errs > 0 ? `${st1.errs} خطا` : st1.warns > 0 ? `${st1.warns} هشدار` : 'سالم',
        state: st1.errs > 0 ? 'ERROR' : st1.warns > 0 ? 'WARN' : 'OK',
        onClick: () => {
          setActiveStageFocus(1);
          setRuleCategoryFilter('STRUCTURE');
          setRuleStatusFilter(st1.errs > 0 ? 'FAILED' : st1.warns > 0 ? 'WARNINGS' : 'ALL');
          setActiveTab('RULES_AUDIT');
        }
      },
      {
        stage: 2 as const,
        title: 'قوانین اصلی',
        badge: st2.errs > 0 ? `${st2.errs} خطا` : st2.warns > 0 ? `${st2.warns} هشدار` : 'تایید',
        state: st2.errs > 0 ? 'ERROR' : st2.warns > 0 ? 'WARN' : 'OK',
        onClick: () => {
          setActiveStageFocus(2);
          setRuleCategoryFilter('CARDINAL');
          setRuleStatusFilter(st2.errs > 0 ? 'FAILED' : st2.warns > 0 ? 'WARNINGS' : 'ALL');
          setActiveTab('RULES_AUDIT');
        }
      },
      {
        stage: 3 as const,
        title: 'فیبو و فراکتال',
        badge: st3.errs > 0 ? `${st3.errs} خطا` : st3.warns > 0 ? `${st3.warns} هشدار` : 'مناسب',
        state: st3.errs > 0 ? 'ERROR' : st3.warns > 0 ? 'WARN' : 'OK',
        onClick: () => {
          setActiveStageFocus(3);
          setRuleCategoryFilter('FIB_FRACTAL');
          setRuleStatusFilter(st3.errs > 0 ? 'FAILED' : st3.warns > 0 ? 'WARNINGS' : 'ALL');
          setActiveTab('RULES_AUDIT');
        }
      },
      {
        stage: 4 as const,
        title: 'تطبیق ۱۵ الگو',
        badge: `${validPatternEvals.length} الگو معتبر`,
        state: validPatternEvals.length > 0 ? 'OK' : 'WARN',
        onClick: () => {
          setActiveStageFocus(4);
          setActiveTab('PATTERNS_AND_TRAITS');
        }
      }
    ] as const;
  }, [auditResult.checks, validPatternEvals.length]);

  const filteredChecks = useMemo(() => {
    return auditResult.checks.filter(chk => {
      if (ruleCategoryFilter === 'FIB_FRACTAL') {
        if (chk.category !== 'FIBONACCI' && chk.category !== 'FRACTAL') return false;
      } else if (ruleCategoryFilter !== 'ALL' && chk.category !== ruleCategoryFilter) {
        return false;
      }
      if (ruleStatusFilter === 'FAILED' && (chk.passed || chk.severity !== 'ERROR')) return false;
      if (ruleStatusFilter === 'WARNINGS' && (chk.passed || chk.severity !== 'WARNING')) return false;
      if (ruleStatusFilter === 'PASSED' && !chk.passed) return false;
      return true;
    });
  }, [auditResult.checks, ruleCategoryFilter, ruleStatusFilter]);

  const handleRunStrictScan = () => {
    setAuditTick(t => t + 1);
    setAppliedFlash(null);
    onValidationComplete?.(auditResult.summary);
  };

  const handleApplyPatternChoice = (pattern: PatternFamily) => {
    if (scenario.isLocked || !onApplyPattern) return;
    const adaptedVerts = adaptVerticesForPatternTransition(
      scenario.vertices,
      scenario.patternType,
      pattern,
      parentRole
    );
    onApplyPattern(pattern);
    if (!onApplyPattern) {
      const updated = RulesEngine.validateStructure(
        pattern,
        adaptedVerts,
        scenario.direction,
        parentRole,
        parentWaveLabel,
        candles
      );
      onValidationComplete?.(updated);
    }
    onHighlightLeg?.(null);
    setAppliedFlash(`الگو به ${getPatternLabelShort(pattern)} تغییر یافت`);
    setAuditTick(t => t + 1);
  };

  const handleApplyAction = (action: CorrectiveActionPlan | null) => {
    if (!action || scenario.isLocked) return;
    const didUpdateVerts = Boolean(action.updatedVertices && onApplyVertices);
    const didChangePattern = Boolean(action.targetPattern && onApplyPattern);

    if (didUpdateVerts && action.updatedVertices && onApplyVertices) {
      onApplyVertices(action.updatedVertices);
    }
    if (didChangePattern && action.targetPattern && onApplyPattern) {
      onApplyPattern(action.targetPattern);
    }
    if (!didUpdateVerts && !didChangePattern && onValidationComplete) {
      const nextPattern = action.targetPattern || scenario.patternType;
      const nextVerts =
        action.updatedVertices ||
        (nextPattern !== scenario.patternType
          ? adaptVerticesForPatternTransition(scenario.vertices, scenario.patternType, nextPattern, parentRole)
          : scenario.vertices);
      const updatedSummary = RulesEngine.validateStructure(
        nextPattern,
        nextVerts,
        scenario.direction,
        parentRole,
        parentWaveLabel,
        candles
      );
      onValidationComplete(updatedSummary);
    }
    onHighlightLeg?.(null);
    setPreviewActionId(null);
    setAppliedFlash(action.titleFa);
    setAuditTick(t => t + 1);
  };

  const containerCls = embedded
    ? 'bg-transparent flex flex-col flex-1 min-h-0'
    : variant === 'overlay'
    ? 'bg-white/95 dark:bg-[#080f1e]/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86%]'
    : 'bg-white dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden flex flex-col';

  const topAutoFix = auditResult.correctiveActions[0] || null;
  const topFixGain = topAutoFix ? topAutoFix.projectedScore - auditResult.summary.validityScore : 0;

  return (
    <div className={containerCls} onMouseLeave={() => onHighlightLeg?.(null)}>
      {/* Standalone Header (hidden when embedded in Dock / Modal outer bar) */}
      {!embedded && (
        <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {auditResult.strictErrors.length > 0 ? (
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : auditResult.strictWarnings.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                مرکز ارزیابی و اصلاح الگو
              </h3>
              <div className="text-[10.5px] text-slate-600 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                <span className="truncate">{scenario.name}</span>
                <span className="text-slate-400 dark:text-slate-700" aria-hidden="true">·</span>
                <span className="text-slate-800 dark:text-slate-300 font-medium shrink-0">
                  {PATTERN_LABELS_FA[scenario.patternType].split('(')[0].trim()}
                </span>
                <span className="text-slate-400 dark:text-slate-700" aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums font-bold shrink-0 ${
                    auditResult.strictErrors.length > 0
                      ? 'text-rose-700 dark:text-rose-300'
                      : auditResult.strictWarnings.length > 0
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {auditResult.passedChecks}/{auditResult.totalChecks} تایید
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRunStrictScan}
              title="اجرای مجدد اسکن قوانین"
              className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-[10.5px] text-slate-700 dark:text-slate-200 font-semibold whitespace-nowrap transition-colors"
            >
              <RefreshCw className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>بازبینی</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="بستن ممیزی الگو"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center p-1 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Verdict Summary + Interactive 4-Stage Pipeline Strip + 3-Tab Switcher */}
      <div
        data-testid="audit-visual-timeline-stepper"
        className="px-3 py-2.5 bg-slate-50/80 dark:bg-[#070b15] border-b border-slate-200 dark:border-slate-800/85 space-y-2 shrink-0"
      >
        {/* Single Clear Verdict Row */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {auditResult.strictErrors.length > 0 ? (
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : auditResult.strictWarnings.length > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
              {auditResult.strictErrors.length > 0
                ? `${auditResult.strictErrors.length} خطای الزامی مانع تایید الگو است`
                : auditResult.strictWarnings.length > 0
                ? `ساختار معتبر · ${auditResult.strictWarnings.length} نکته هندسی برای بهبود`
                : 'ساختار کاملاً معتبر و هم‌تراز قوانین الیوت'}
            </span>
          </div>

          <span className="font-mono tabular-nums text-[10.5px] font-bold text-cyan-700 dark:text-cyan-300 shrink-0">
            {auditResult.passedChecks}/{auditResult.totalChecks} · {auditResult.summary.validityScore}٪
          </span>
        </div>

        {/* 4 Interactive Pipeline Stage Pills (Click filters & focuses exact rule category) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {stageStats.map(st => {
            const isErr = st.state === 'ERROR';
            const isWarn = st.state === 'WARN';
            const isSelectedStage = activeStageFocus === st.stage;
            return (
              <button
                key={st.stage}
                type="button"
                data-testid={`audit-step-node-${st.stage}`}
                onClick={st.onClick}
                className={`px-2 py-1.5 rounded-lg border text-right flex items-center justify-between gap-1.5 transition-all ${
                  isSelectedStage
                    ? 'ring-2 ring-cyan-500/70 dark:ring-cyan-400/70 border-cyan-500 dark:border-cyan-400 bg-cyan-50 dark:bg-cyan-950/35'
                    : isErr
                    ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/35 border-rose-300 dark:border-rose-500/40'
                    : isWarn
                    ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/15 dark:hover:bg-amber-950/30 border-amber-300 dark:border-amber-500/35'
                    : 'bg-white hover:bg-slate-100 dark:bg-slate-900/75 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {isErr ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  ) : isWarn ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  <span className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {st.stage}. {st.title}
                  </span>
                </div>
                <span
                  className={`font-mono tabular-nums text-[9.5px] font-bold shrink-0 ${
                    isErr
                      ? 'text-rose-700 dark:text-rose-300'
                      : isWarn
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {st.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Single-Level Workspace Navigation Tabs */}
        <div
          role="tablist"
          aria-label="بخش‌های ارزیابی و ممیزی"
          className="grid grid-cols-3 gap-1 bg-slate-200/70 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg p-0.5 text-[11px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ACTION_CENTER'}
            data-testid="audit-tab-action-center"
            onClick={() => {
              setActiveStageFocus(null);
              setActiveTab('ACTION_CENTER');
            }}
            className={`min-h-[30px] px-2 rounded-md font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
              activeTab === 'ACTION_CENTER'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5 shrink-0" />
            <span>رفع خطا</span>
            {activeIssues.length > 0 && (
              <span className="font-mono tabular-nums text-[10px] opacity-90">
                ({activeIssues.length})
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'RULES_AUDIT'}
            data-testid="audit-tab-rules-audit"
            onClick={() => setActiveTab('RULES_AUDIT')}
            className={`min-h-[30px] px-2 rounded-md font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
              activeTab === 'RULES_AUDIT'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>قوانین ({auditResult.totalChecks})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'PATTERNS_AND_TRAITS'}
            data-testid="audit-tab-patterns-traits"
            onClick={() => {
              setActiveStageFocus(4);
              setActiveTab('PATTERNS_AND_TRAITS');
            }}
            className={`min-h-[30px] px-2 rounded-md font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
              activeTab === 'PATTERNS_AND_TRAITS'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span>۱۵ الگو و بازرس</span>
          </button>
        </div>
      </div>

      {/* Main Scrollable Content Area */}
      <div className="p-3 overflow-y-auto space-y-3 flex-1 min-h-0">
        {/* Lock Guard Callout (Actionable 1-click unlock) */}
        {scenario.isLocked && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-100 text-[11px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0">
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">
                سناریو قفل است؛ برای اعمال اصلاحات خودکار یا تغییر الگو ابتدا قفل را باز کنید.
              </span>
            </span>
            {onUnlock && (
              <button
                type="button"
                onClick={onUnlock}
                className="min-h-[28px] px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10.5px] font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                باز کردن قفل
              </button>
            )}
          </div>
        )}

        {/* Applied Fix Confirmation Banner */}
        {appliedFlash && (
          <div className="sticky top-0 z-20 px-3 py-2 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/90 backdrop-blur-md border border-emerald-400/70 dark:border-emerald-500/55 shadow-md text-emerald-900 dark:text-emerald-100 text-[11px] flex items-center justify-between gap-2 fei-menu-drawer-enter">
            <span className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">انجام شد: «{appliedFlash}» — امتیاز جدید ثبت گردید.</span>
            </span>
            <button
              type="button"
              onClick={() => setAppliedFlash(null)}
              className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-white shrink-0"
              aria-label="بستن اعلان"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TAB 1: ACTION CENTER (Problem -> Direct Fix + Manual Chart Guide + Best-Fit Alternatives) */}
        {activeTab === 'ACTION_CENTER' && (
          <div className={`grid gap-3 ${isWideLayout ? 'grid-cols-1 lg:grid-cols-12 items-start' : 'grid-cols-1'}`}>
            {/* Primary Column: Active Issues with Inline Manual Hints & Auto-Fix */}
            <div className={`${isWideLayout ? 'lg:col-span-7' : ''} space-y-2.5`}>
              {/* Top Quick Summary & Primary CTA Card */}
              <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      <span>وضعیت فعلی سناریو</span>
                    </div>
                    <div className="text-[10.5px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5 font-mono tabular-nums flex-wrap">
                      <span>اعتبار: {auditResult.summary.validityScore}٪</span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span>اطمینان: {auditResult.summary.confidenceScore}٪</span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span>
                        {auditResult.strictErrors.length} خطا · {auditResult.strictWarnings.length} هشدار
                      </span>
                    </div>
                  </div>

                  {topAutoFix && (
                    <button
                      type="button"
                      disabled={scenario.isLocked}
                      onClick={() => handleApplyAction(topAutoFix)}
                      className="min-h-[32px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        اصلاح فوری ({topAutoFix.projectedScore}٪
                        {topFixGain > 0 ? ` +${topFixGain}` : ''})
                      </span>
                    </button>
                  )}
                </div>

                <div
                  className="h-1.5 rounded bg-slate-200 dark:bg-slate-900 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={auditResult.summary.validityScore}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full rounded transition-all duration-300 motion-reduce:transition-none ${
                      auditResult.strictErrors.length > 0
                        ? 'bg-rose-500'
                        : auditResult.strictWarnings.length > 0
                        ? 'bg-amber-400'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, auditResult.summary.validityScore))}%` }}
                  />
                </div>
              </div>

              {/* Non-Ideal Pattern Callout */}
              {auditResult.summary.nonIdealPatternFlag?.isNonIdeal && (
                <div
                  data-testid="non-ideal-pattern-spotlight"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100 text-[11px] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                      <span>{auditResult.summary.nonIdealPatternFlag.labelFa}</span>
                    </span>
                    <span className="font-mono text-[10px] text-amber-800 dark:text-slate-300">
                      {auditResult.summary.nonIdealPatternFlag.category}
                      {auditResult.summary.nonIdealPatternFlag.isDetected33333Diagonal
                        ? ' · 3-3-3-3-3'
                        : ''}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
                    {auditResult.summary.nonIdealPatternFlag.reasonFa}
                  </p>
                  {auditResult.summary.nonIdealPatternFlag.suggestedPattern &&
                    auditResult.summary.nonIdealPatternFlag.suggestedPattern !== scenario.patternType &&
                    onApplyPattern && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={scenario.isLocked}
                          onClick={() =>
                            handleApplyPatternChoice(
                              auditResult.summary.nonIdealPatternFlag!.suggestedPattern!
                            )
                          }
                          className="min-h-[28px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[10.5px] font-bold whitespace-nowrap transition-colors"
                        >
                          تبدیل به{' '}
                          {PATTERN_LABELS_FA[
                            auditResult.summary.nonIdealPatternFlag.suggestedPattern
                          ]
                            .split('(')[0]
                            .trim()}
                        </button>
                      </div>
                    )}
                </div>
              )}

              {/* Active Problem Cards (Errors first, then Warnings) */}
              {activeIssues.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-500/35 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>هیچ خطا یا هشدار فعالی یافت نشد</span>
                  </div>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    تمامی {auditResult.totalChecks} بررسی ساختار، قوانین کاردینال، فیبوناچی و کف مطلق با موفقیت تایید شدند. می‌توانید در تب «۱۵ الگو و بازرس» تحلیل تخصصی و مقایسه سایر الگوها را ببینید.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 px-0.5 gap-2">
                    <span>موارد نیازمند توجه (با اشاره روی کارت، موج روی چارت روشن می‌شود):</span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStageFocus(null);
                        setRuleCategoryFilter('ALL');
                        setRuleStatusFilter('ALL');
                        setActiveTab('RULES_AUDIT');
                      }}
                      className="text-cyan-700 hover:text-cyan-900 dark:text-cyan-300 dark:hover:text-cyan-200 font-semibold whitespace-nowrap shrink-0"
                    >
                      جدول کامل قوانین
                    </button>
                  </div>

                  {activeIssues.map((issue, idx) => {
                    const isErr = issue.severity === 'ERROR';
                    const legText = getLegBadgeText(scenario.vertices, issue.involvedLegIndex);
                    const matchedFix = auditResult.correctiveActions.find(
                      a => a.ruleId === issue.id
                    );
                    const manualHint = buildManualFixSuggestionFa(issue, scenario, parentRole);
                    const gain = matchedFix
                      ? matchedFix.projectedScore - auditResult.summary.validityScore
                      : 0;

                    return (
                      <div
                        key={`${issue.id}-${idx}`}
                        onMouseEnter={() => {
                          if (issue.involvedLegIndex !== undefined) {
                            onHighlightLeg?.(issue.involvedLegIndex);
                          }
                        }}
                        onMouseLeave={() => onHighlightLeg?.(null)}
                        className={`rounded-xl border p-3 space-y-2 transition-colors ${
                          isErr
                            ? 'bg-rose-50 hover:bg-rose-100/70 dark:bg-rose-950/15 dark:hover:bg-rose-950/25 border-rose-300 dark:border-rose-500/40'
                            : 'bg-amber-50 hover:bg-amber-100/70 dark:bg-amber-950/12 dark:hover:bg-amber-950/20 border-amber-300 dark:border-amber-500/35'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            {isErr ? (
                              <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 space-y-0.5">
                              <h4
                                className={`text-xs font-bold leading-snug ${
                                  isErr ? 'text-rose-900 dark:text-rose-200' : 'text-amber-900 dark:text-amber-200'
                                }`}
                              >
                                {issue.titleFa}
                              </h4>
                              <div className="text-[10px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={
                                    isErr
                                      ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                      : 'text-amber-700 dark:text-amber-300 font-semibold'
                                  }
                                >
                                  {isErr ? 'خطای الزامی' : 'هشدار هندسی'}
                                </span>
                                <span className="text-slate-400 dark:text-slate-700" aria-hidden="true">·</span>
                                <span>{CATEGORY_LABELS_FA[issue.category]}</span>
                                {legText && (
                                  <>
                                    <span className="text-slate-400 dark:text-slate-700" aria-hidden="true">·</span>
                                    <span className="font-mono text-cyan-700 dark:text-cyan-300 font-semibold">{legText}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {matchedFix && (
                            <button
                              type="button"
                              disabled={scenario.isLocked}
                              onClick={() => handleApplyAction(matchedFix)}
                              className="min-h-[28px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                            >
                              <Wand2 className="w-3 h-3 shrink-0" />
                              <span>
                                اصلاح ({matchedFix.projectedScore}٪
                                {gain > 0 ? ` +${gain}` : ''})
                              </span>
                            </button>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                          {issue.detailFa}
                        </p>

                        <div className="rounded-lg bg-white/85 dark:bg-[#070c18] border border-cyan-300/70 dark:border-cyan-500/25 px-2.5 py-2 flex items-start gap-2 text-[10.5px] text-slate-800 dark:text-cyan-100 leading-relaxed">
                          <Wrench className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-cyan-700 dark:text-cyan-300">راهنمای اصلاح دستی: </span>
                            <span>{manualHint}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Secondary Column: All Ranked Auto-Fixes & Best-Fit Pattern Alternatives */}
            <div className={`${isWideLayout ? 'lg:col-span-5' : ''} space-y-2.5`}>
              {/* Corrective Action Plans */}
              <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                    <span>پیشنهادهای اصلاح خودکار</span>
                  </span>
                  <span className="font-mono tabular-nums text-[10.5px] text-cyan-700 dark:text-cyan-300 font-semibold">
                    {auditResult.correctiveActions.length} راهکار
                  </span>
                </div>

                {auditResult.correctiveActions.length === 0 ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {hasIssues
                      ? 'برای این موارد راهکار خودکار یکپارچه وجود ندارد؛ مطابق راهنمای دستی بالای هر خطا، پیوت‌ها را روی چارت جابه‌جا کنید.'
                      : 'الگوی فعلی نیازی به اصلاح خودکار ندارد.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {auditResult.correctiveActions.map(action => {
                      const delta = action.projectedScore - auditResult.summary.validityScore;
                      const isPreviewOpen = previewActionId === action.id;
                      return (
                        <div
                          key={action.id}
                          className="rounded-xl bg-slate-50 dark:bg-[#070c18] border border-slate-200 dark:border-slate-800/90 p-2.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5">
                                {action.kind === 'MORPH_PATTERN' ? (
                                  <GitCompare className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                                ) : (
                                  <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                )}
                                <h5 className="text-[11.5px] font-bold text-slate-900 dark:text-white leading-snug">
                                  {action.titleFa}
                                </h5>
                              </div>
                              <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                {action.descriptionFa}
                              </p>
                            </div>

                            <div className="text-left font-mono tabular-nums shrink-0">
                              <div
                                className={`text-xs font-black ${
                                  action.projectedValid
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {action.projectedScore}٪
                              </div>
                              {delta > 0 && (
                                <div className="text-[9.5px] text-emerald-600 dark:text-emerald-300">+{delta}٪</div>
                              )}
                            </div>
                          </div>

                          {isPreviewOpen && (
                            <div className="rounded-lg bg-white dark:bg-slate-950 border border-indigo-300 dark:border-indigo-500/35 p-2 space-y-1.5 text-[10.5px]">
                              <div className="grid grid-cols-2 rounded-md bg-slate-50 dark:bg-[#090f1d] border border-slate-200 dark:border-slate-800 divide-x divide-x-reverse divide-slate-200 dark:divide-slate-800 text-center font-mono tabular-nums">
                                <div className="p-1.5">
                                  <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">امتیاز فعلی</div>
                                  <div className="font-bold text-rose-600 dark:text-rose-300">
                                    {auditResult.summary.validityScore}٪
                                  </div>
                                </div>
                                <div className="p-1.5">
                                  <div className="font-sans text-[9.5px] text-slate-500 dark:text-slate-400">پس از اصلاح</div>
                                  <div className="font-bold text-emerald-600 dark:text-emerald-400">
                                    {action.projectedScore}٪
                                  </div>
                                </div>
                              </div>
                              <div className="font-mono text-cyan-700 dark:text-cyan-300">{action.previewDiffFa}</div>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-slate-800/80 text-[10px]">
                            <span className="font-mono text-amber-700 dark:text-amber-300 truncate font-semibold">
                              {action.impactBadgeFa}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewActionId(prev => (prev === action.id ? null : action.id))
                                }
                                className="min-h-[26px] px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{isPreviewOpen ? 'بستن' : 'پیش‌نمایش'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={scenario.isLocked}
                                title={scenario.isLocked ? 'برای اعمال اصلاح، ابتدا قفل سناریو را باز کنید' : 'اعمال این راهکار اصلاحی'}
                                onClick={() => handleApplyAction(action)}
                                className="min-h-[26px] px-2.5 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                              >
                                <Check className="w-3 h-3" />
                                <span>اعمال</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Valid Alternative Pattern Candidates */}
              {betterAlternativePatterns.length > 0 && onApplyPattern && (
                <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-3 space-y-2 shadow-sm dark:shadow-none">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      <span>بهترین الگوهای جایگزین روی نقاط فعلی</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStageFocus(4);
                        setActiveTab('PATTERNS_AND_TRAITS');
                      }}
                      className="text-[10px] font-semibold text-cyan-700 hover:text-cyan-900 dark:text-cyan-300 dark:hover:text-cyan-200 whitespace-nowrap"
                    >
                      ماتریس ۱۵ الگو
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {betterAlternativePatterns.map(ev => (
                      <div
                        key={ev.patternType}
                        className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070c18] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                            {ev.shortLabelFa}
                          </div>
                          <div className="text-[10px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                            {ev.statusLabelFa} · اعتبار {ev.validityScore}٪
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={scenario.isLocked}
                          title={scenario.isLocked ? 'برای تبدیل الگو، ابتدا قفل سناریو را باز کنید' : `تبدیل الگوی فعلی به ${ev.shortLabelFa}`}
                          onClick={() => handleApplyPatternChoice(ev.patternType)}
                          className="min-h-[28px] px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>تبدیل</span>
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: COMPLETE RULES AUDIT & STEP-0 / BOTTOM HEALTH */}
        {activeTab === 'RULES_AUDIT' && (
          <div className="space-y-3">
            {/* Step-0 Pre-flight & Absolute Bottom Summary Grid */}
            <div className={`grid gap-2.5 ${isWideLayout ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-2.5 space-y-1 text-[10.5px] shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>گام ۰: بررسی داده ورودی چارت</span>
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      auditResult.inputValidation.valid
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {auditResult.inputValidation.valid ? 'داده سالم' : 'نقص داده'}
                  </span>
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  {auditResult.inputValidation.candleCount} کندل · دوجی {auditResult.inputValidation.dojiPct}٪ · شروع پیشنهادی:{' '}
                  <span className="text-cyan-700 dark:text-cyan-300 font-bold">
                    {auditResult.inputValidation.recommendedStartTf}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 p-2.5 space-y-1 text-[10.5px] shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>کف مطلق و کف‌های معتبر</span>
                  </span>
                  <span className="font-mono tabular-nums text-cyan-700 dark:text-cyan-300 font-bold">
                    {auditResult.absoluteBottom.absoluteBottomPrice.toLocaleString()}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {auditResult.absoluteBottom.reasonFa}
                </p>
              </div>
            </div>

            {/* Alerts from Engine (Extension / Mislabeling / Wave5 Terminal) */}
            {(auditResult.summary.detectedExtension ||
              (auditResult.summary.mislabelingStatus && auditResult.summary.mislabelingStatus !== 'CLEAN') ||
              auditResult.summary.wave5TerminalWarning) && (
              <div className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800/80 text-[10.5px]">
                {auditResult.summary.detectedExtension && (
                  <div className="p-2.5 flex items-center justify-between gap-2 text-indigo-800 dark:text-indigo-200">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                      <span>کشیدگی فعال: {auditResult.summary.detectedExtension}</span>
                    </span>
                    <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300">Extension</span>
                  </div>
                )}
                {auditResult.summary.mislabelingStatus &&
                  auditResult.summary.mislabelingStatus !== 'CLEAN' && (
                    <div className="p-2.5 space-y-0.5 text-amber-900 dark:text-amber-200">
                      <div className="font-bold">
                        {auditResult.summary.mislabelingStatus === 'MISLABELING'
                          ? 'هشدار برچسب‌گذاری نادرست'
                          : auditResult.summary.mislabelingStatus === 'VALID_ALTERNATIVE'
                          ? 'الگوی جایگزین معتبر شناسایی شد'
                          : 'ساختار نامعتبر'}
                      </div>
                      {auditResult.summary.mislabelingReasonFa && (
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          {auditResult.summary.mislabelingReasonFa}
                        </p>
                      )}
                    </div>
                  )}
                {auditResult.summary.wave5TerminalWarning && (
                  <div className="p-2.5 text-rose-800 dark:text-rose-200 flex items-center gap-2">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>
                      هشدار موج ۵ کشیده/ترمینال (CB-Wave ≥ 100٪ W4): ریسک چرخش ناگهانی بالا است.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Status & Category Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 rounded-xl p-2">
              <div className="flex items-center gap-1 flex-wrap text-[10.5px]">
                {([
                  ['ALL', `همه (${auditResult.checks.length})`],
                  ['FAILED', `خطاها (${auditResult.strictErrors.length})`],
                  ['WARNINGS', `هشدارها (${auditResult.strictWarnings.length})`],
                  ['PASSED', `تاییدشده (${auditResult.passedChecks})`]
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRuleStatusFilter(key)}
                    className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap transition-colors ${
                      ruleStatusFilter === key
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={ruleCategoryFilter}
                  onChange={e => {
                    setActiveStageFocus(null);
                    setRuleCategoryFilter(e.target.value as RuleCategoryFilter);
                  }}
                  aria-label="فیلتر دسته قوانین"
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1 text-[10.5px] text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500"
                >
                  <option value="ALL">همه دسته‌ها</option>
                  <option value="STRUCTURE">ساختار و ترتیب</option>
                  <option value="CARDINAL">قوانین کاردینال</option>
                  <option value="FIB_FRACTAL">فیبوناچی و فراکتال</option>
                  <option value="FRACTAL">فراکتال</option>
                  <option value="FIBONACCI">نسبت فیبوناچی</option>
                </select>

                {(ruleCategoryFilter !== 'ALL' || ruleStatusFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setRuleCategoryFilter('ALL');
                      setRuleStatusFilter('ALL');
                      setActiveStageFocus(null);
                    }}
                    title="نمایش همه قوانین"
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] text-slate-700 dark:text-slate-300 inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>همه</span>
                  </button>
                )}
              </div>
            </div>

            {/* Rules Timeline Table */}
            <div
              data-testid="audit-rules-timeline"
              className="rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden shadow-sm dark:shadow-none"
            >
              {filteredChecks.length === 0 ? (
                <div className="p-4 text-center space-y-2 text-xs text-slate-600 dark:text-slate-400">
                  <div>موردی با فیلتر انتخاب‌شده یافت نشد.</div>
                  <button
                    type="button"
                    onClick={() => {
                      setRuleCategoryFilter('ALL');
                      setRuleStatusFilter('ALL');
                      setActiveStageFocus(null);
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-semibold"
                  >
                    نمایش تمام بررسی‌ها
                  </button>
                </div>
              ) : (
                filteredChecks.map((chk, cIdx) => {
                  const matchedFix = !chk.passed
                    ? auditResult.correctiveActions.find(a => a.ruleId === chk.id)
                    : undefined;
                  const manualHint = !chk.passed
                    ? buildManualFixSuggestionFa(chk, scenario, parentRole)
                    : null;
                  const legText = getLegBadgeText(scenario.vertices, chk.involvedLegIndex);

                  return (
                    <div
                      key={`${chk.id}-${cIdx}`}
                      onMouseEnter={() => {
                        if (chk.involvedLegIndex !== undefined) {
                          onHighlightLeg?.(chk.involvedLegIndex);
                        }
                      }}
                      onMouseLeave={() => onHighlightLeg?.(null)}
                      className={`p-2.5 space-y-1.5 transition-colors ${
                        chk.passed
                          ? 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                          : chk.severity === 'ERROR'
                          ? 'bg-rose-50 hover:bg-rose-100/60 dark:bg-rose-950/15 dark:hover:bg-rose-950/25'
                          : 'bg-amber-50 hover:bg-amber-100/60 dark:bg-amber-950/12 dark:hover:bg-amber-950/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {chk.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : chk.severity === 'ERROR' ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          )}
                          <span
                            className={`text-[11px] font-bold truncate ${
                              chk.passed
                                ? 'text-slate-900 dark:text-slate-100'
                                : chk.severity === 'ERROR'
                                ? 'text-rose-900 dark:text-rose-200'
                                : 'text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {chk.titleFa}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono">
                          {legText && <span className="text-cyan-700 dark:text-cyan-300 font-semibold">{legText}</span>}
                          <span className="text-slate-500">{CATEGORY_LABELS_FA[chk.category]}</span>
                          <span
                            className={`font-bold ${
                              chk.passed
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : chk.severity === 'ERROR'
                                ? 'text-rose-700 dark:text-rose-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {chk.passed ? 'تایید' : chk.severity === 'ERROR' ? 'ناموفق' : 'هشدار'}
                          </span>
                        </div>
                      </div>

                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed pr-5">
                        {chk.detailFa}
                      </p>

                      {!chk.passed && manualHint && (
                        <div className="mr-5 rounded-lg bg-white dark:bg-[#070c18] border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
                          <div className="text-[10px] text-slate-700 dark:text-cyan-200 leading-relaxed flex items-start gap-1.5 flex-1 min-w-[180px]">
                            <Wrench className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                            <span>{manualHint}</span>
                          </div>
                          {matchedFix && (
                            <button
                              type="button"
                              disabled={scenario.isLocked}
                              onClick={() => handleApplyAction(matchedFix)}
                              className="min-h-[26px] px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <Wand2 className="w-3 h-3 shrink-0" />
                              <span>اعمال اصلاح ({matchedFix.projectedScore}٪)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: 15-PATTERN MATRIX, SPECIALIZED INSPECTOR & WAVE TRAITS */}
        {activeTab === 'PATTERNS_AND_TRAITS' && (
          <div className={`grid gap-3 ${isWideLayout ? 'grid-cols-1 lg:grid-cols-12 items-start' : 'grid-cols-1'}`}>
            {/* 15-Pattern Comparison Matrix & Unified Detection */}
            <div className={`${isWideLayout ? 'lg:col-span-7' : ''} space-y-2.5`}>
              {auditResult.summary.unifiedDetection && (
                <UnifiedPatternDetectionSummary
                  report={auditResult.summary.unifiedDetection}
                  isLocked={scenario.isLocked}
                  variant="compact"
                  onApplyPattern={onApplyPattern ? handleApplyPatternChoice : undefined}
                />
              )}

              <AllPatternsEvaluationMatrix
                evaluations={auditResult.allPatternEvaluations}
                currentPattern={scenario.patternType}
                isLocked={scenario.isLocked}
                onApplyPattern={onApplyPattern ? handleApplyPatternChoice : undefined}
                compact
              />
            </div>

            {/* Active Specialized Pattern Inspector & Session 19 Wave Traits */}
            <div className={`${isWideLayout ? 'lg:col-span-5' : ''} space-y-2.5 text-[10.5px]`}>
              {/* Active Pattern Specialized Engine Analysis */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 space-y-2 shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800/80 pb-2">
                  <span className="text-xs font-bold text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>بازرس تخصصی الگوی فعال</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 font-bold">
                    اطمینان{' '}
                    {auditResult.specializedReport.data.confidence <= 1
                      ? Math.round(auditResult.specializedReport.data.confidence * 100)
                      : Math.round(auditResult.specializedReport.data.confidence)}
                    ٪
                  </span>
                </div>

                {auditResult.specializedReport.kind === 'MOTIVE' && (
                  <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span>{auditResult.specializedReport.data.patternLabelFa}</span>
                      <span className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                        W2: {auditResult.specializedReport.data.w2Pct}٪ · W4:{' '}
                        {auditResult.specializedReport.data.w4Pct}٪
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {auditResult.specializedReport.data.overlapTextFa} ·{' '}
                      {auditResult.specializedReport.data.w5VsW3Fa}
                    </p>
                  </div>
                )}

                {auditResult.specializedReport.kind === 'DIAGONAL' && (
                  <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span>{auditResult.specializedReport.data.variantLabelFa}</span>
                      <span className="font-mono text-amber-700 dark:text-amber-300">
                        موج {auditResult.specializedReport.data.waveLocation}
                        {auditResult.specializedReport.data.isCommonLocation ? '' : ' (نادر)'} ·{' '}
                        {auditResult.specializedReport.data.wave2Covered100
                          ? 'پوشش ۱۰۰٪ موج ۲'
                          : 'عدم پوشش ۱۰۰٪ موج ۲'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {auditResult.specializedReport.data.correctionTargetRangeFa} ·{' '}
                      {auditResult.specializedReport.data.correctionDepthFa}
                    </p>
                    {auditResult.specializedReport.data.warnings.length > 0 && (
                      <p className="text-amber-700 dark:text-amber-300 leading-relaxed">
                        {auditResult.specializedReport.data.warnings[0]}
                      </p>
                    )}
                  </div>
                )}

                {auditResult.specializedReport.kind === 'ZIGZAG' && (
                  <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span>
                        {auditResult.specializedReport.data.subTypeLabelFa} (
                        {auditResult.specializedReport.data.structureLabel})
                      </span>
                      <span className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                        B/A: {auditResult.specializedReport.data.bOverARatioPct}٪ · C/A:{' '}
                        {auditResult.specializedReport.data.cOverARatioPct}٪
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {auditResult.specializedReport.data.waveCClassFa} · هدف پساالگویی (
                      {auditResult.specializedReport.data.postPatternBasisFa}):{' '}
                      {auditResult.specializedReport.data.postPatternTargetPrice.toLocaleString()}
                      {auditResult.specializedReport.data.isAbCd
                        ? ` · AB=CD (تلورانس ${auditResult.specializedReport.data.abCdTolerancePct}٪)`
                        : ''}
                    </p>
                    {auditResult.specializedReport.data.warnings.length > 0 && (
                      <p className="text-amber-700 dark:text-amber-300 leading-relaxed">
                        {auditResult.specializedReport.data.warnings[0]}
                      </p>
                    )}
                  </div>
                )}

                {auditResult.specializedReport.kind === 'FLAT' && (
                  <FlatPatternPanel scenario={scenario} candles={candles} />
                )}

                {auditResult.specializedReport.kind === 'TRIANGLE' && (
                  <TrianglePatternInspector
                    scenario={scenario}
                    candles={candles}
                    parentRole={parentRole}
                    parentWaveLabel={parentWaveLabel}
                    onApplyPattern={onApplyPattern ? handleApplyPatternChoice : undefined}
                    compact
                  />
                )}

                {auditResult.specializedReport.kind === 'COMPLEX' && (
                  <div className="space-y-1.5 text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span>{auditResult.specializedReport.data.priorityLabelFa}</span>
                      <span className="font-mono text-cyan-700 dark:text-cyan-300">
                        {auditResult.specializedReport.data.patternSignature} · X:{' '}
                        {auditResult.specializedReport.data.xWaveCandleCount} کندل
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {auditResult.specializedReport.data.recommendFa}
                    </p>
                  </div>
                )}
              </div>

              {/* Session 19 Wave Traits & Capital/Signal Checklist */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#0b1222] border border-slate-200 dark:border-slate-800 space-y-2 shadow-sm dark:shadow-none">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800/80 pb-1.5">
                  شخصیت امواج و مدیریت ریسک
                </div>

                {auditResult.waveCharacteristics.waveAIdentificationWarningFa && (
                  <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 leading-relaxed">
                    {auditResult.waveCharacteristics.waveAIdentificationWarningFa}
                  </div>
                )}

                <div className="rounded-lg bg-slate-50 dark:bg-[#070c18] border border-slate-200 dark:border-slate-800/80 divide-y divide-slate-200 dark:divide-slate-800/75">
                  {auditResult.waveCharacteristics.items.map((w, idx) => (
                    <div key={idx} className="p-2 flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span className="font-mono text-cyan-700 dark:text-cyan-300">{w.label}</span>
                          <span className="text-slate-500 dark:text-slate-400 text-[10px]">
                            ({w.estimatedSubwaves} ریزموج · {w.candleSpan} کندل)
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{w.traitFa}</p>
                      </div>
                      <span
                        className={`font-mono text-[9.5px] shrink-0 font-semibold ${
                          w.volumeProfile === 'HIGH'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : w.volumeProfile === 'LOW'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        حجم {w.volumeProfile === 'HIGH' ? 'بالا' : w.volumeProfile === 'LOW' ? 'کم' : 'متوسط'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070c18] border border-slate-200 dark:border-slate-800/80 space-y-1 text-slate-700 dark:text-slate-300">
                  {auditResult.waveCharacteristics.capitalManagementChecklistFa.map((line, i) => (
                    <div key={i} className={i === 0 ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'leading-relaxed'}>
                      {line}
                    </div>
                  ))}
                </div>

                {auditResult.waveCharacteristics.signalGenerationChecklistFa && (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070c18] border border-slate-200 dark:border-slate-800/80 space-y-1 text-slate-700 dark:text-slate-300">
                    {auditResult.waveCharacteristics.signalGenerationChecklistFa.map((line, i) => (
                      <div key={i} className={i === 0 ? 'font-bold text-cyan-700 dark:text-cyan-300' : 'leading-relaxed'}>
                        {line}
                      </div>
                    ))}
                  </div>
                )}

                {(auditResult.waveCharacteristics.riskManagementSummaryFa ||
                  auditResult.waveCharacteristics.priceActionRoleFa) && (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070c18] border border-slate-200 dark:border-slate-800/80 space-y-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                    {auditResult.waveCharacteristics.riskManagementSummaryFa && (
                      <div className="text-amber-800 dark:text-amber-200">
                        {auditResult.waveCharacteristics.riskManagementSummaryFa}
                      </div>
                    )}
                    {auditResult.waveCharacteristics.priceActionRoleFa && (
                      <div>{auditResult.waveCharacteristics.priceActionRoleFa}</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
