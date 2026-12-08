/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * PatternValidator: Intuitive 4-Stage Elliott Wave Pattern Auditor & Corrective Action Studio.
 * Preserves 100% of strict checks, 15-pattern comparison matrix, Step-0 & absolute bottom audit,
 * specialized pattern inspectors (Motive/Diagonal/Zigzag/Flat/Triangle/Complex), Session 19 wave traits,
 * and simulated before/after fix application with clean single-elevation UI.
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
  ArrowLeft,
  ArrowRight,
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
  SlidersHorizontal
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
}

type Step1SubView = 'RULES' | 'ALL_PATTERNS' | 'SPECIALIZED' | 'TRAITS';

const STEP_LABELS = [
  { step: 1 as const, title: 'اسکن و تایم‌لاین', hint: 'وضعیت قوانین' },
  { step: 2 as const, title: 'خطا و راهنمای دستی', hint: 'ریشه‌یابی دقیق' },
  { step: 3 as const, title: 'اصلاح هوشمند', hint: 'خودکار / دستی' },
  { step: 4 as const, title: 'تایید نهایی', hint: 'اعمال روی چارت' }
];

const CATEGORY_LABELS_FA: Record<StrictCheckItem['category'], string> = {
  STRUCTURE: 'ساختار',
  CARDINAL: 'قانون اصلی',
  FRACTAL: 'فراکتال',
  FIBONACCI: 'فیبوناچی'
};

function buildManualFixSuggestionFa(
  check: StrictCheckItem,
  scenario: WaveScenario,
  parentRole: WaveRole
): string {
  const v = scenario.vertices;
  const isBull = scenario.direction === 'BULLISH';

  switch (check.id) {
    case 'STRICT_CHRONOLOGY': {
      for (let i = 1; i < v.length; i++) {
        if (v[i].candleIndex <= v[i - 1].candleIndex) {
          return `در چارت یا اسلایدر پیوت‌ها، نقطه ${v[i].label} را حداقل به کندل #${v[i - 1].candleIndex + 2} به سمت راست منتقل کنید تا هم‌پوشانی زمانی با ${v[i - 1].label} برطرف شود.`;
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
        return `نقطه ${toV.label} را در چارت یا اسلایدر قیمت ${
          expectUp ? `بالاتر از ${fromV.price.toLocaleString()}` : `پایین‌تر از ${fromV.price.toLocaleString()}`
        } (${fromV.label}) قرار دهید تا تناوب سقف و کف اصلاح شود.`;
      }
      return 'نقاط صعودی و نزولی پیوت‌ها را به‌صورت یک‌درمیان سقف/کف تنظیم کنید.';
    }
    case 'CARDINAL_RULE_1': {
      const anchor = v[0];
      const w2 = v[2];
      if (anchor && w2) {
        return `موج ${w2.label} از مبدأ ${anchor.label} (${anchor.price.toLocaleString()}) عبور کرده است. با اسلایدر یا کشیدن روی چارت، قیمت ${w2.label} را ${
          isBull ? `بالاتر از ${anchor.price.toLocaleString()}` : `پایین‌تر از ${anchor.price.toLocaleString()}`
        } ببرید (اصلاح ایده‌آل ۳۸.۲٪ تا ۷۸.۶٪).`;
      }
      return 'انتهای موج ۲ را قبل از نقطه شروع موج ۱ قرار دهید تا بازگشت زیر ۱۰۰٪ شود.';
    }
    case 'CARDINAL_RULE_2': {
      if (v.length >= 6) {
        const l1 = Math.abs(v[1].price - v[0].price);
        const l5 = Math.abs(v[5].price - v[4].price);
        const minTarget = Math.max(l1, l5);
        return `طول موج ۳ (${Math.abs(v[3].price - v[2].price).toLocaleString()}) از موج ۱ و ۵ کوتاه‌تر شده است. با جابجایی ${v[3].label} طول موج ۳ را دست‌کم به ${Math.round(minTarget * 1.05).toLocaleString()} برسانید یا اگر موج ۵ بسیار کشیده است ساختار را به پایان‌دهنده بازبینی کنید.`;
      }
      return 'انتهای موج ۳ را گسترش دهید تا کوتاه‌ترین موج میان ۱، ۳ و ۵ نباشد.';
    }
    case 'CARDINAL_RULE_3': {
      const w1End = v[1];
      const w4End = v[4];
      if (w1End && w4End) {
        return `نقطه ${w4End.label} وارد محدوده ${w1End.label} (${w1End.price.toLocaleString()}) شده است. یا ${w4End.label} را ${
          isBull ? `بالاتر از ${w1End.price.toLocaleString()}` : `پایین‌تر از ${w1End.price.toLocaleString()}`
        } تنظیم کنید، یا در صورت قطری/ترمینال بودن ساختار، الگو را به «قطری پیشتاز/پایانی» یا «ترمینال» تغییر دهید.`;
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
        return `در زیگزاگ، اصلاح B باید زیر ۶۱.۸٪ موج A بماند؛ نقطه ${v[2].label} را روی اسلایدر محدودتر از ${Math.round(max618).toLocaleString()} بگذارید یا نوع الگو را به فلت تغییر دهید.`;
      }
      return 'عمق موج B را به کمتر از ۶۱.۸٪ موج A محدود کنید یا ساختار را به فلت تغییر دهید.';
    }
    case 'FLAT_B_MIN':
    case 'FlatPatternValidator': {
      if (v.length >= 3) {
        const aLen = Math.abs(v[1].price - v[0].price);
        const min618 = isBull ? v[1].price + aLen * 0.618 : v[1].price - aLen * 0.618;
        return `در فلت ۳-۳-۵، موج B باید دست‌کم ۶۱.۸٪ موج A (حدود ${Math.round(min618).toLocaleString()}) را برگردد؛ نقطه ${v[2].label} را جابجا کنید یا الگو را به زیگزاگ تغییر دهید.`;
      }
      return 'بازگشت موج B را بالای ۶۱.۸٪ موج A تنظیم کنید یا از الگوی زیگزاگ استفاده نمایید.';
    }
    case 'TrianglePatternValidator': {
      return parentRole === 'MOTIVE'
        ? 'مثلث در امواج پیشران ۱، ۳ یا ۵ مجاز نیست؛ سناریو را به موج ۴/B منتقل کنید یا نوع الگو را به قطری پایانی تغییر دهید.'
        : '۵ موج A-E مثلث را روی کندل‌های متوالی و با همگرایی یا واگرایی خطوط روند A-C و B-D تنظیم کنید.';
    }
    case 'STRICT_COMPLETENESS': {
      return 'در حالت «افزودن نقطه» نقاط باقی‌مانده الگو را روی کندل‌های جدید چارت ثبت کنید یا تیک وضعیت «در حال توسعه» را حفظ نمایید.';
    }
    case 'MIN_3_CANDLES': {
      return 'فاصله کندلی پیوت‌های متوالی را روی چارت یا با دکمه‌های +/- شماره کندل به دست‌کم ۲ تا ۳ کندل افزایش دهید.';
    }
    default: {
      return 'با استفاده از اسلایدر قیمت پیوت‌ها یا جابجایی مستقیم نقاط روی چارت، نسبت هندسی موج مربوطه را اصلاح کرده و «بررسی» را بزنید.';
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
  embedded = false
}) => {
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedActionId, setSelectedActionId] = useState<string>('');
  const [auditTick, setAuditTick] = useState<number>(0);
  const [appliedFlash, setAppliedFlash] = useState<string | null>(null);
  const [step1View, setStep1View] = useState<Step1SubView>('RULES');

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

    const checks: StrictCheckItem[] = [];
    const extraFixCandidates: Omit<
      CorrectiveActionPlan,
      'projectedScore' | 'projectedValid' | 'resolvedErrorCount'
    >[] = [];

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

    // 5. Gather & Simulate Projected Score for all Corrective Actions
    const engineSuggestions = RulesEngine.generateFixSuggestions(
      scenario.patternType,
      verts,
      scenario.direction,
      candles,
      parentRole,
      parentWaveLabel
    );

    const allRawFixes = [...extraFixCandidates, ...engineSuggestions];
    const seenIds = new Set<string>();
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
      const beforeHardFails = summary.rules.filter(r => r.type === 'HARD' && !r.passed).length;
      const afterHardFails = sim.rules.filter(r => r.type === 'HARD' && !r.passed).length;
      correctiveActions.push({
        ...fix,
        projectedScore: sim.validityScore,
        projectedValid: sim.isValid && afterHardFails === 0,
        resolvedErrorCount: Math.max(
          0,
          beforeHardFails - afterHardFails + (fix.ruleId.startsWith('STRICT_') ? 1 : 0)
        )
      });
    });

    correctiveActions.sort((a, b) => {
      if (a.projectedValid !== b.projectedValid) return a.projectedValid ? -1 : 1;
      return b.projectedScore - a.projectedScore;
    });

    const inputValidation = PatternEngines.validateInputData(candles, scenario.timeframe || '1D');
    const absoluteBottom = RulesEngine.evaluateAbsoluteBottomAndValidLows(
      candles,
      verts,
      scenario.direction
    );
    const waveCharacteristics = PatternEngines.analyzeWaveCharacteristics(scenario, candles);

    const allPatternEvaluations = RulesEngine.evaluateAllPatterns(
      verts,
      scenario.direction,
      parentRole,
      parentWaveLabel,
      candles,
      scenario.patternType
    );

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
    if (auditResult.correctiveActions.length > 0) {
      setSelectedActionId(prev =>
        auditResult.correctiveActions.some(a => a.id === prev)
          ? prev
          : auditResult.correctiveActions[0].id
      );
    } else {
      setSelectedActionId('');
    }
  }, [auditResult.correctiveActions, scenario.id]);

  useEffect(() => {
    setActiveStep(1);
    setAppliedFlash(null);
    onHighlightLeg?.(null);
  }, [scenario.id]);

  const hasIssues = auditResult.strictErrors.length > 0 || auditResult.strictWarnings.length > 0;
  const selectedAction =
    auditResult.correctiveActions.find(a => a.id === selectedActionId) ||
    auditResult.correctiveActions[0] ||
    null;
  const validPatternsCount = auditResult.allPatternEvaluations.filter(
    e => e.status !== 'INVALID'
  ).length;

  const handleRunStrictScan = () => {
    setAuditTick(t => t + 1);
    setAppliedFlash(null);
    onValidationComplete?.(auditResult.summary);
    if (auditResult.strictErrors.length > 0) {
      setActiveStep(2);
    }
  };

  const handleApplyPatternChoice = (pattern: PatternFamily) => {
    if (scenario.isLocked || !onApplyPattern) return;
    onApplyPattern(pattern);
    const adaptedVerts = adaptVerticesForPatternTransition(
      scenario.vertices,
      scenario.patternType,
      pattern,
      parentRole
    );
    const updated = RulesEngine.validateStructure(
      pattern,
      adaptedVerts,
      scenario.direction,
      parentRole,
      parentWaveLabel,
      candles
    );
    onValidationComplete?.(updated);
    onHighlightLeg?.(null);
    setAppliedFlash(getPatternLabelShort(pattern));
    setAuditTick(t => t + 1);
  };

  const handleApplyAction = (action: CorrectiveActionPlan | null) => {
    if (!action || scenario.isLocked) return;
    if (action.targetPattern && onApplyPattern) {
      onApplyPattern(action.targetPattern);
    }
    if (action.updatedVertices && onApplyVertices) {
      onApplyVertices(action.updatedVertices);
    }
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
    onValidationComplete?.(updatedSummary);
    onHighlightLeg?.(null);
    setAppliedFlash(action.titleFa);
    setAuditTick(t => t + 1);
    setActiveStep(1);
  };

  const handleApplySelectedAction = () => {
    handleApplyAction(selectedAction);
  };

  const containerCls = embedded
    ? 'bg-transparent flex flex-col flex-1 min-h-0'
    : variant === 'overlay'
    ? 'bg-[#080f1e]/95 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86%]'
    : 'bg-[#090f1d] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col';

  return (
    <div className={containerCls} onMouseLeave={() => onHighlightLeg?.(null)}>
      {/* Clean Single-Elevation Auditor Header (hidden when embedded in ChartStudio Audit Window) */}
      {!embedded && (
      <div className="px-3 py-2.5 bg-slate-950/90 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {auditResult.strictErrors.length > 0 ? (
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          ) : auditResult.strictWarnings.length > 0 ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-white truncate">
              ممیزی ۴ مرحله‌ای و اصلاح هوشمند الگو
            </h3>
            <div className="text-[10.5px] text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
              <span>{scenario.name}</span>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <span className="text-slate-300">
                {PATTERN_LABELS_FA[scenario.patternType].split('(')[0].trim()}
              </span>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  auditResult.strictErrors.length > 0
                    ? 'text-rose-300'
                    : auditResult.strictWarnings.length > 0
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {auditResult.passedChecks}/{auditResult.totalChecks} موفق
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRunStrictScan}
            title="اجرای مجدد اسکن قوانین"
            className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10.5px] text-slate-200 font-semibold transition-colors"
          >
            <RefreshCw className="w-3 h-3 text-cyan-400 shrink-0" />
            <span>بررسی</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="بستن ممیزی الگو"
              className="min-h-[30px] min-w-[30px] flex items-center justify-center p-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      )}

      {/* Visual Connected 4-Stage Interactive Audit Progress Stepper */}
      <div
        data-testid="audit-visual-timeline-stepper"
        className="px-3 py-2.5 bg-slate-950 border-b border-slate-800/80 space-y-2"
      >
        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
          <span className="font-semibold text-slate-300 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>پیشرفت ۴ مرحله‌ای ممیزی الیوت</span>
          </span>
          <span className="font-mono tabular-nums text-cyan-300 font-bold">
            {auditResult.passedChecks}/{auditResult.totalChecks} قانون موفق · اعتبار {auditResult.summary.validityScore}٪
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1 relative">
          {STEP_LABELS.map((item, idx) => {
            const isCurrent = activeStep === item.step;
            const stageFailed =
              (item.step === 1 && auditResult.strictErrors.length > 0) ||
              (item.step === 2 && auditResult.strictErrors.length > 0);
            const stageWarn =
              !stageFailed &&
              ((item.step === 1 && auditResult.strictWarnings.length > 0) ||
                (item.step === 2 && auditResult.strictWarnings.length > 0));
            const stageHealthy =
              (item.step === 1 && !stageFailed && !stageWarn) ||
              (item.step === 2 && !stageFailed && !stageWarn) ||
              (item.step === 3 && auditResult.correctiveActions.length === 0 && !hasIssues) ||
              (item.step === 4 && Boolean(appliedFlash || !hasIssues));

            const statusBadge =
              item.step === 1
                ? `${auditResult.summary.validityScore}٪`
                : item.step === 2
                ? auditResult.strictErrors.length > 0
                  ? `${auditResult.strictErrors.length} خطا`
                  : auditResult.strictWarnings.length > 0
                  ? `${auditResult.strictWarnings.length} هشدار`
                  : 'سالم'
                : item.step === 3
                ? `${auditResult.correctiveActions.length} راهکار`
                : appliedFlash
                ? 'اعمال شد'
                : 'آماده';

            const nodeColor = isCurrent
              ? 'bg-indigo-600 border-indigo-400 text-white'
              : stageFailed
              ? 'bg-rose-500/20 border-rose-500/70 text-rose-300'
              : stageWarn
              ? 'bg-amber-500/20 border-amber-500/70 text-amber-300'
              : stageHealthy || item.step < activeStep
              ? 'bg-emerald-500/20 border-emerald-500/70 text-emerald-300'
              : 'bg-slate-900 border-slate-700 text-slate-400';

            const connectorDone = item.step < activeStep || stageHealthy;

            return (
              <div key={item.step} className="relative flex flex-col items-center text-center min-w-0">
                {/* Horizontal Timeline Connector Track (between steps) */}
                {idx < STEP_LABELS.length - 1 && (
                  <div
                    aria-hidden="true"
                    className={`hidden sm:block absolute top-3.5 left-[-50%] w-full h-0.5 z-0 ${
                      connectorDone ? 'bg-emerald-500/50' : 'bg-slate-800'
                    }`}
                  />
                )}

                <button
                  type="button"
                  data-testid={`audit-step-node-${item.step}`}
                  onClick={() => setActiveStep(item.step)}
                  className={`relative z-10 w-full flex flex-col items-center gap-1 p-1 rounded-lg transition-colors ${
                    isCurrent ? 'bg-indigo-950/45 ring-1 ring-indigo-500/60' : 'hover:bg-slate-900/60'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-mono font-bold transition-colors ${nodeColor}`}
                  >
                    {stageFailed && !isCurrent ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : stageWarn && !isCurrent ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : stageHealthy && !isCurrent ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      item.step
                    )}
                  </span>

                  <span
                    className={`text-[10px] font-bold leading-tight truncate max-w-full ${
                      isCurrent ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    {item.title}
                  </span>

                  <span
                    className={`text-[9px] font-mono tabular-nums font-semibold ${
                      isCurrent
                        ? 'text-cyan-300'
                        : stageFailed
                        ? 'text-rose-300'
                        : stageWarn
                        ? 'text-amber-300'
                        : stageHealthy
                        ? 'text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {statusBadge}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div className="p-3 overflow-y-auto space-y-2.5">
        {scenario.isLocked && (
          <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/45 text-amber-100 text-[11px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0">
              <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">این سناریو قفل است و امکان اعمال اصلاح خودکار ندارد.</span>
            </span>
            {onUnlock && (
              <button
                type="button"
                onClick={onUnlock}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10.5px] font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                باز کردن قفل
              </button>
            )}
          </div>
        )}

        {appliedFlash && (
          <div className="p-2.5 rounded-xl bg-emerald-950/35 border border-emerald-500/45 text-emerald-200 text-[11px] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>اصلاح «{appliedFlash}» اعمال شد و سناریو مجدداً بررسی گردید.</span>
          </div>
        )}

        {/* STAGE 1: Structured Scan & Organized Sub-Inspectors */}
        {activeStep === 1 && (
          <div className="space-y-2.5">
            {/* Compact Verdict + Instant Fix Callout */}
            <div className="rounded-xl bg-slate-950/90 border border-slate-800/80 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="text-xs font-bold text-white truncate">
                    {auditResult.strictErrors.length > 0
                      ? `${auditResult.strictErrors.length} خطای سخت‌گیرانه شناسایی شد`
                      : auditResult.strictWarnings.length > 0
                      ? `معتبر (${auditResult.strictWarnings.length} هشدار هندسی/زمانی)`
                      : 'تمامی قوانین الیوتی با موفقیت تایید شدند'}
                  </span>
                </div>
                <span
                  className={`font-mono font-black text-base tabular-nums shrink-0 ${
                    auditResult.strictErrors.length > 0
                      ? 'text-rose-400'
                      : auditResult.strictWarnings.length > 0
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {auditResult.summary.validityScore}٪
                </span>
              </div>

              <div
                className="h-1.5 rounded bg-slate-900 overflow-hidden"
                role="progressbar"
                aria-valuenow={auditResult.summary.validityScore}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="نمره اعتبار سناریوی فعال"
              >
                <div
                  className={`h-full rounded transition-all duration-500 ease-out motion-reduce:transition-none ${
                    auditResult.strictErrors.length > 0
                      ? 'bg-rose-500'
                      : auditResult.strictWarnings.length > 0
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, auditResult.summary.validityScore))}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-400">
                <span>
                  قوانین موفق: {auditResult.passedChecks}/{auditResult.totalChecks}
                </span>
                <span>اطمینان: {auditResult.summary.confidenceScore}٪</span>
              </div>

              {hasIssues && auditResult.correctiveActions.length > 0 && (() => {
                const topAction = auditResult.correctiveActions[0];
                const gain = topAction.projectedScore - auditResult.summary.validityScore;
                return (
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[11px] font-bold text-emerald-200 flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">بهترین اصلاح: {topAction.titleFa}</span>
                      </div>
                      <div className="text-[10px] text-slate-300 font-mono tabular-nums">
                        اعتبار: {auditResult.summary.validityScore}٪ ← {topAction.projectedScore}٪{' '}
                        {gain > 0 ? `(+${gain}٪)` : ''} · {topAction.impactBadgeFa}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveStep(3)}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10.5px] font-semibold whitespace-nowrap transition-colors"
                      >
                        مقایسه ({auditResult.correctiveActions.length})
                      </button>
                      <button
                        type="button"
                        disabled={scenario.isLocked}
                        onClick={() => handleApplyAction(topAction)}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-[10.5px] font-bold whitespace-nowrap transition-colors"
                      >
                        اعمال سریع
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {auditResult.summary.nonIdealPatternFlag?.isNonIdeal && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] space-y-1.5 ${
                  auditResult.summary.nonIdealPatternFlag.category === 'ANTI_DIAGONAL'
                    ? 'bg-fuchsia-950/25 border-fuchsia-500/40 text-fuchsia-100'
                    : 'bg-amber-950/25 border-amber-500/40 text-amber-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{auditResult.summary.nonIdealPatternFlag.labelFa}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-300">
                    {auditResult.summary.nonIdealPatternFlag.category}
                    {auditResult.summary.nonIdealPatternFlag.isDetected33333Diagonal
                      ? ' · 3-3-3-3-3'
                      : ''}
                  </span>
                </div>
                <p className="text-[10.5px] opacity-90 leading-relaxed">
                  {auditResult.summary.nonIdealPatternFlag.reasonFa}
                </p>
                {auditResult.summary.nonIdealPatternFlag.suggestedPattern &&
                  auditResult.summary.nonIdealPatternFlag.suggestedPattern !==
                    scenario.patternType &&
                  onApplyPattern && (
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        disabled={scenario.isLocked}
                        onClick={() => {
                          const target =
                            auditResult.summary.nonIdealPatternFlag!.suggestedPattern!;
                          handleApplyPatternChoice(target);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[10.5px] font-bold transition-colors"
                      >
                        تغییر الگو به{' '}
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

            {/* Organized Sub-Inspector Tabs for Step 1 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800/80 text-[10.5px]">
              <button
                type="button"
                onClick={() => setStep1View('RULES')}
                className={`min-h-[30px] px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  step1View === 'RULES'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                قوانین و الگوها
              </button>
              <button
                type="button"
                onClick={() => setStep1View('ALL_PATTERNS')}
                className={`min-h-[30px] px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  step1View === 'ALL_PATTERNS'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                مقایسه ۱۵ الگو ({validPatternsCount})
              </button>
              <button
                type="button"
                onClick={() => setStep1View('SPECIALIZED')}
                className={`min-h-[30px] px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  step1View === 'SPECIALIZED'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                تخصصی و گام ۰
              </button>
              <button
                type="button"
                onClick={() => setStep1View('TRAITS')}
                className={`min-h-[30px] px-2 rounded-md font-semibold whitespace-nowrap transition-colors ${
                  step1View === 'TRAITS'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                شخصیت امواج
              </button>
            </div>

            {step1View === 'RULES' && (
              <div className="space-y-2.5">
                {/* Key Pattern Quick Compatibility Matrix */}
                <div className="rounded-xl bg-slate-950/90 border border-slate-800/80 overflow-hidden">
                  <div className="px-2.5 py-2 border-b border-slate-800/80 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">
                      تطبیق سریع الگوهای اصلی و قطری
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep1View('ALL_PATTERNS')}
                      className="text-[10.5px] font-semibold text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                    >
                      جدول کامل ۱۵ الگو
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-x-reverse divide-y divide-slate-800/70">
                    {auditResult.allPatternEvaluations
                      .filter(e =>
                        [
                          'IDEAL_CYCLE',
                          'TERMINAL',
                          'ANTI_TERMINAL',
                          'LEADING_DIAGONAL',
                          'ANTI_LEADING_DIAGONAL',
                          'ENDING_DIAGONAL',
                          'ANTI_DIAGONAL',
                          'ANTI_CYCLE'
                        ].includes(e.patternType)
                      )
                      .map(ev => (
                        <button
                          key={ev.patternType}
                          type="button"
                          disabled={scenario.isLocked || !onApplyPattern}
                          onClick={() => handleApplyPatternChoice(ev.patternType)}
                          className={`px-2 py-2 text-right transition-colors flex flex-col gap-0.5 ${
                            ev.isCurrent ? 'bg-indigo-950/45' : 'hover:bg-slate-900/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 w-full">
                            <span className="text-[10.5px] font-bold text-slate-100 truncate">
                              {ev.shortLabelFa}
                            </span>
                            <span
                              className={`font-mono tabular-nums text-[10px] font-bold shrink-0 ${
                                ev.status === 'VALID'
                                  ? 'text-emerald-400'
                                  : ev.status === 'WARNING'
                                  ? 'text-amber-300'
                                  : 'text-rose-400'
                              }`}
                            >
                              {ev.validityScore}٪
                            </span>
                          </div>
                          <span
                            className={`text-[9.5px] flex items-center gap-1 ${
                              ev.status === 'VALID'
                                ? 'text-emerald-300'
                                : ev.status === 'WARNING'
                                ? 'text-amber-300'
                                : 'text-rose-400'
                            }`}
                          >
                            {ev.status === 'VALID' ? (
                              <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                            ) : ev.status === 'WARNING' ? (
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            ) : (
                              <XCircle className="w-2.5 h-2.5 shrink-0" />
                            )}
                            <span className="truncate">
                              {ev.isCurrent ? 'فعال' : ev.statusLabelFa}
                            </span>
                          </span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Visual Interactive Vertical Rule-Status Timeline */}
                <div
                  data-testid="audit-rules-timeline"
                  className="rounded-xl bg-slate-950/90 border border-slate-800/80 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80 text-[10.5px]">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>تایم‌لاین وضعیت قوانین و راهنمای اصلاح</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {auditResult.passedChecks}/{auditResult.totalChecks} تایید
                    </span>
                  </div>

                  <div className="relative pr-4 space-y-2 before:content-[''] before:absolute before:top-2 before:bottom-2 before:right-[7px] before:w-px before:bg-slate-800">
                    {auditResult.checks.map((chk, cIdx) => {
                      const matchedFix = !chk.passed
                        ? auditResult.correctiveActions.find(a => a.ruleId === chk.id)
                        : undefined;
                      const manualFixHint = !chk.passed
                        ? buildManualFixSuggestionFa(chk, scenario, parentRole)
                        : null;

                      return (
                        <div
                          key={`${chk.id}-${cIdx}`}
                          onMouseEnter={() => {
                            if (chk.involvedLegIndex !== undefined) {
                              onHighlightLeg?.(chk.involvedLegIndex);
                            }
                          }}
                          onMouseLeave={() => onHighlightLeg?.(null)}
                          className={`relative rounded-lg border p-2 transition-colors ${
                            chk.passed
                              ? 'bg-[#090f1d] border-slate-800/75'
                              : chk.severity === 'ERROR'
                              ? 'bg-rose-950/20 border-rose-500/40'
                              : 'bg-amber-950/15 border-amber-500/35'
                          }`}
                        >
                          {/* Timeline Node Bullet */}
                          <span
                            aria-hidden="true"
                            className={`absolute -right-[16px] top-3 w-3 h-3 rounded-full border-2 flex items-center justify-center bg-slate-950 ${
                              chk.passed
                                ? 'border-emerald-400'
                                : chk.severity === 'ERROR'
                                ? 'border-rose-400'
                                : 'border-amber-400'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                chk.passed
                                  ? 'bg-emerald-400'
                                  : chk.severity === 'ERROR'
                                  ? 'bg-rose-400'
                                  : 'bg-amber-400'
                              }`}
                            />
                          </span>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {chk.passed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : chk.severity === 'ERROR' ? (
                                <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                              <span
                                className={`text-[11px] font-bold truncate ${
                                  chk.passed
                                    ? 'text-slate-200'
                                    : chk.severity === 'ERROR'
                                    ? 'text-rose-200'
                                    : 'text-amber-200'
                                }`}
                              >
                                {chk.titleFa}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 text-[9.5px] font-mono">
                              <span className="text-slate-500">{CATEGORY_LABELS_FA[chk.category]}</span>
                              <span
                                className={`font-bold ${
                                  chk.passed
                                    ? 'text-emerald-400'
                                    : chk.severity === 'ERROR'
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                                }`}
                              >
                                {chk.passed ? 'تایید' : chk.severity === 'ERROR' ? 'ناموفق' : 'هشدار'}
                              </span>
                            </div>
                          </div>

                          {!chk.passed && manualFixHint && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-800/75 space-y-1">
                              <div className="text-[10px] text-slate-300 leading-relaxed">
                                {chk.detailFa}
                              </div>
                              <div className="rounded-md bg-slate-950/90 border border-cyan-500/25 px-2 py-1.5 flex items-start gap-1.5 text-[10px] text-cyan-200 leading-relaxed">
                                <Wrench className="w-3 h-3 text-cyan-400 shrink-0 mt-0.5" />
                                <span>
                                  <strong className="text-white">اصلاح دستی: </strong>
                                  {manualFixHint}
                                </span>
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveStep(2)}
                                  className="text-[10px] font-semibold text-slate-300 hover:text-white"
                                >
                                  جزئیات کامل
                                </button>
                                {matchedFix && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedActionId(matchedFix.id);
                                      setActiveStep(3);
                                    }}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 hover:text-emerald-200"
                                  >
                                    <Wand2 className="w-3 h-3 shrink-0" />
                                    <span>اصلاح هوشمند ({matchedFix.projectedScore}٪)</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {step1View === 'ALL_PATTERNS' && (
              <div className="space-y-2.5">
                <AllPatternsEvaluationMatrix
                  evaluations={auditResult.allPatternEvaluations}
                  currentPattern={scenario.patternType}
                  isLocked={scenario.isLocked}
                  onApplyPattern={onApplyPattern ? handleApplyPatternChoice : undefined}
                  compact
                />
                {auditResult.summary.unifiedDetection && (
                  <UnifiedPatternDetectionSummary
                    report={auditResult.summary.unifiedDetection}
                    isLocked={scenario.isLocked}
                    variant="compact"
                    onApplyPattern={onApplyPattern ? handleApplyPatternChoice : undefined}
                  />
                )}
              </div>
            )}

            {step1View === 'SPECIALIZED' && (
              <div className="space-y-2.5 text-[10.5px]">
                {/* Step 0 Pre-flight + Absolute Bottom */}
                <div className="rounded-xl bg-slate-950/90 border border-slate-800/80 divide-y divide-slate-800/75">
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-200 font-semibold">
                      <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>
                        گام ۰: {auditResult.inputValidation.candleCount} کندل · دوجی{' '}
                        {auditResult.inputValidation.dojiPct}٪ · پیشنهاد{' '}
                        <span className="font-mono text-cyan-300">
                          {auditResult.inputValidation.recommendedStartTf}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold shrink-0 ${
                        auditResult.inputValidation.valid ? 'text-emerald-400' : 'text-rose-300'
                      }`}
                    >
                      {auditResult.inputValidation.valid ? 'داده سالم' : 'نقص داده'}
                    </span>
                  </div>

                  <div className="p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-200 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>کف مطلق و کف‌های معتبر</span>
                      </span>
                      <span className="font-mono tabular-nums text-cyan-300 font-bold">
                        {auditResult.absoluteBottom.absoluteBottomPrice.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      {auditResult.absoluteBottom.reasonFa}
                    </p>
                  </div>

                  {auditResult.summary.detectedExtension && (
                    <div className="p-2.5 flex items-center justify-between gap-2 text-indigo-200">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>کشیدگی فعال: {auditResult.summary.detectedExtension}</span>
                      </span>
                      <span className="font-mono text-[10px] text-amber-300">کشیده</span>
                    </div>
                  )}

                  {auditResult.summary.mislabelingStatus &&
                    auditResult.summary.mislabelingStatus !== 'CLEAN' && (
                      <div className="p-2.5 space-y-0.5 text-amber-200">
                        <div className="font-bold">
                          {auditResult.summary.mislabelingStatus === 'MISLABELING'
                            ? 'هشدار برچسب‌گذاری نادرست'
                            : auditResult.summary.mislabelingStatus === 'VALID_ALTERNATIVE'
                            ? 'الگوی جایگزین معتبر شناسایی شد'
                            : 'ساختار نامعتبر'}
                        </div>
                        {auditResult.summary.mislabelingReasonFa && (
                          <p className="text-[10px] text-slate-300 leading-relaxed">
                            {auditResult.summary.mislabelingReasonFa}
                          </p>
                        )}
                      </div>
                    )}

                  {auditResult.summary.wave5TerminalWarning && (
                    <div className="p-2.5 text-rose-200 flex items-center gap-2">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>
                        هشدار موج ۵ کشیده/ترمینال (CB-Wave ≥ 100٪ W4): ریسک چرخش ناگهانی بالا است.
                      </span>
                    </div>
                  )}
                </div>

                {/* Active Pattern Specialized Engine Analysis */}
                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
                    <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>تحلیل تخصصی الگوی فعال</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      اطمینان{' '}
                      {auditResult.specializedReport.data.confidence <= 1
                        ? Math.round(auditResult.specializedReport.data.confidence * 100)
                        : Math.round(auditResult.specializedReport.data.confidence)}
                      ٪
                    </span>
                  </div>

                  {auditResult.specializedReport.kind === 'MOTIVE' && (
                    <div className="space-y-1 text-slate-300">
                      <div className="flex items-center justify-between font-semibold text-white">
                        <span>{auditResult.specializedReport.data.patternLabelFa}</span>
                        <span className="font-mono text-cyan-300 tabular-nums">
                          W2: {auditResult.specializedReport.data.w2Pct}٪ · W4:{' '}
                          {auditResult.specializedReport.data.w4Pct}٪
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        {auditResult.specializedReport.data.overlapTextFa} ·{' '}
                        {auditResult.specializedReport.data.w5VsW3Fa}
                      </p>
                    </div>
                  )}

                  {auditResult.specializedReport.kind === 'DIAGONAL' && (
                    <div className="space-y-1 text-slate-300">
                      <div className="flex items-center justify-between font-semibold text-white">
                        <span>{auditResult.specializedReport.data.variantLabelFa}</span>
                        <span className="font-mono text-amber-300">
                          موج {auditResult.specializedReport.data.waveLocation}
                          {auditResult.specializedReport.data.isCommonLocation ? '' : ' (نادر)'} ·{' '}
                          {auditResult.specializedReport.data.wave2Covered100
                            ? 'پوشش ۱۰۰٪ موج ۲'
                            : 'عدم پوشش ۱۰۰٪ موج ۲'}
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        {auditResult.specializedReport.data.correctionTargetRangeFa} ·{' '}
                        {auditResult.specializedReport.data.correctionDepthFa}
                      </p>
                      {auditResult.specializedReport.data.warnings.length > 0 && (
                        <p className="text-[10.5px] text-amber-300 leading-relaxed">
                          {auditResult.specializedReport.data.warnings[0]}
                        </p>
                      )}
                    </div>
                  )}

                  {auditResult.specializedReport.kind === 'ZIGZAG' && (
                    <div className="space-y-1 text-slate-300">
                      <div className="flex items-center justify-between font-semibold text-white">
                        <span>
                          {auditResult.specializedReport.data.subTypeLabelFa} (
                          {auditResult.specializedReport.data.structureLabel})
                        </span>
                        <span className="font-mono text-cyan-300 tabular-nums">
                          B/A: {auditResult.specializedReport.data.bOverARatioPct}٪ · C/A:{' '}
                          {auditResult.specializedReport.data.cOverARatioPct}٪
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        {auditResult.specializedReport.data.waveCClassFa} · هدف پساالگویی (
                        {auditResult.specializedReport.data.postPatternBasisFa}):{' '}
                        {auditResult.specializedReport.data.postPatternTargetPrice.toLocaleString()}
                        {auditResult.specializedReport.data.isAbCd
                          ? ` · AB=CD (تلورانس ${auditResult.specializedReport.data.abCdTolerancePct}٪)`
                          : ''}
                      </p>
                      {auditResult.specializedReport.data.warnings.length > 0 && (
                        <p className="text-[10.5px] text-amber-300 leading-relaxed">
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
                    <div className="space-y-1 text-slate-300">
                      <div className="flex items-center justify-between font-semibold text-white">
                        <span>{auditResult.specializedReport.data.priorityLabelFa}</span>
                        <span className="font-mono text-cyan-300">
                          {auditResult.specializedReport.data.patternSignature} · X:{' '}
                          {auditResult.specializedReport.data.xWaveCandleCount} کندل
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        {auditResult.specializedReport.data.recommendFa}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {step1View === 'TRAITS' && (
              <div className="space-y-2 text-[10.5px]">
                {auditResult.waveCharacteristics.waveAIdentificationWarningFa && (
                  <div className="p-2 rounded-lg bg-amber-950/30 border border-amber-500/35 text-amber-200 leading-relaxed">
                    {auditResult.waveCharacteristics.waveAIdentificationWarningFa}
                  </div>
                )}

                <div className="rounded-xl bg-slate-950/90 border border-slate-800/80 divide-y divide-slate-800/75">
                  {auditResult.waveCharacteristics.items.map((w, idx) => (
                    <div key={idx} className="p-2 flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span className="font-mono text-cyan-300">{w.label}</span>
                          <span className="text-slate-400 text-[10px]">
                            ({w.estimatedSubwaves} ریزموج · {w.candleSpan} کندل)
                          </span>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{w.traitFa}</p>
                      </div>
                      <span
                        className={`font-mono text-[9.5px] shrink-0 font-semibold ${
                          w.volumeProfile === 'HIGH'
                            ? 'text-emerald-300'
                            : w.volumeProfile === 'LOW'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                        }`}
                      >
                        حجم {w.volumeProfile === 'HIGH' ? 'بالا' : w.volumeProfile === 'LOW' ? 'کم' : 'متوسط'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1 text-slate-300">
                  {auditResult.waveCharacteristics.capitalManagementChecklistFa.map((line, i) => (
                    <div key={i} className={i === 0 ? 'font-bold text-emerald-300' : 'leading-relaxed'}>
                      {line}
                    </div>
                  ))}
                </div>

                {auditResult.waveCharacteristics.signalGenerationChecklistFa && (
                  <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1 text-slate-300">
                    {auditResult.waveCharacteristics.signalGenerationChecklistFa.map((line, i) => (
                      <div key={i} className={i === 0 ? 'font-bold text-cyan-300' : 'leading-relaxed'}>
                        {line}
                      </div>
                    ))}
                  </div>
                )}

                {(auditResult.waveCharacteristics.riskManagementSummaryFa ||
                  auditResult.waveCharacteristics.priceActionRoleFa) && (
                  <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-1 text-slate-300 leading-relaxed">
                    {auditResult.waveCharacteristics.riskManagementSummaryFa && (
                      <div className="text-amber-200">
                        {auditResult.waveCharacteristics.riskManagementSummaryFa}
                      </div>
                    )}
                    {auditResult.waveCharacteristics.priceActionRoleFa && (
                      <div>{auditResult.waveCharacteristics.priceActionRoleFa}</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STAGE 2: Visual Failure Root-Cause Timeline & Explicit Manual Fixes */}
        {activeStep === 2 && (
          <div className="space-y-2.5">
            {auditResult.strictErrors.length === 0 && auditResult.strictWarnings.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/40 text-emerald-100 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  هیچ خطا یا هشداری یافت نشد؛ تمامی قوانین سخت‌گیرانه و هندسی تایید شده‌اند.
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>برای برجسته‌شدن یال مربوطه روی چارت، نشانگر را روی گام ببرید:</span>
                  <span className="font-mono tabular-nums text-rose-300 shrink-0">
                    {auditResult.strictErrors.length} خطا · {auditResult.strictWarnings.length} هشدار
                  </span>
                </div>

                <div className="relative pr-4 space-y-2 before:content-[''] before:absolute before:top-3 before:bottom-3 before:right-[7px] before:w-px before:bg-slate-800">
                  {[...auditResult.strictErrors, ...auditResult.strictWarnings].map((issue, idx) => {
                    const matchedFix =
                      auditResult.correctiveActions.find(a => a.ruleId === issue.id) ||
                      auditResult.correctiveActions[0];
                    const manualFixText = buildManualFixSuggestionFa(issue, scenario, parentRole);
                    return (
                      <div
                        key={`${issue.id}-${idx}`}
                        onMouseEnter={() => {
                          if (issue.involvedLegIndex !== undefined) {
                            onHighlightLeg?.(issue.involvedLegIndex);
                          }
                        }}
                        onMouseLeave={() => onHighlightLeg?.(null)}
                        className={`relative rounded-xl border p-2.5 space-y-2 transition-colors ${
                          issue.severity === 'ERROR'
                            ? 'bg-rose-950/20 border-rose-500/45'
                            : 'bg-amber-950/15 border-amber-500/35'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute -right-[16px] top-3.5 w-3 h-3 rounded-full border-2 bg-slate-950 ${
                            issue.severity === 'ERROR' ? 'border-rose-400' : 'border-amber-400'
                          }`}
                        />

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold min-w-0">
                            {issue.severity === 'ERROR' ? (
                              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                            )}
                            <span
                              className={
                                issue.severity === 'ERROR' ? 'text-rose-200' : 'text-amber-200'
                              }
                            >
                              {issue.titleFa}
                            </span>
                          </div>
                          <span
                            className={`font-mono text-[9.5px] font-bold shrink-0 ${
                              issue.severity === 'ERROR' ? 'text-rose-300' : 'text-amber-300'
                            }`}
                          >
                            {issue.severity === 'ERROR' ? 'خطای الزامی' : 'هشدار'}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {issue.detailFa}
                        </p>

                        <div className="rounded-lg bg-slate-950/90 border border-cyan-500/30 p-2 flex items-start gap-1.5 text-[10.5px] text-cyan-100 leading-relaxed">
                          <Wrench className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-cyan-300">راهکار اصلاح دستی: </span>
                            <span>{manualFixText}</span>
                          </div>
                        </div>

                        {matchedFix && (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedActionId(matchedFix.id);
                                setActiveStep(3);
                              }}
                              className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-300 hover:text-emerald-200 transition-colors"
                            >
                              <Wand2 className="w-3 h-3 shrink-0" />
                              <span>اصلاح خودکار در مرحله ۳ ({matchedFix.projectedScore}٪)</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* STAGE 3: Ranked Corrective Solutions */}
        {activeStep === 3 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-300 font-semibold">
                انتخاب راهکار اصلاحی (همراه با تخمین اعتبار جدید):
              </span>
              <span className="font-mono text-amber-300 tabular-nums">
                {auditResult.correctiveActions.length} راهکار
              </span>
            </div>

            {hasIssues && (
              <div className="rounded-xl bg-slate-950/90 border border-cyan-500/30 p-2.5 space-y-1.5">
                <div className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>چک‌لیست اصلاح دستی روی چارت یا اسلایدر قیمت</span>
                </div>
                <div className="space-y-1">
                  {[...auditResult.strictErrors, ...auditResult.strictWarnings]
                    .slice(0, 4)
                    .map((issue, mIdx) => (
                      <div
                        key={`man-${issue.id}-${mIdx}`}
                        className="text-[10.5px] text-slate-300 leading-relaxed flex items-start gap-1.5"
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                            issue.severity === 'ERROR' ? 'bg-rose-400' : 'bg-amber-400'
                          }`}
                        />
                        <span>
                          <strong className="text-white">{issue.titleFa}: </strong>
                          {buildManualFixSuggestionFa(issue, scenario, parentRole)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {auditResult.correctiveActions.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
                راهکار خودکار برای این خطا وجود ندارد؛ از چک‌لیست دستی بالا یا تب «ویرایش» برای جابجایی نقاط پیوت روی کندل‌های چارت استفاده کنید.
              </div>
            ) : (
              <div className="space-y-2">
                {auditResult.correctiveActions.map(action => {
                  const isChosen = selectedAction?.id === action.id;
                  const delta = action.projectedScore - auditResult.summary.validityScore;
                  return (
                    <div
                      key={action.id}
                      onClick={() => setSelectedActionId(action.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-colors space-y-2 ${
                        isChosen
                          ? 'bg-indigo-950/35 border-indigo-400/65'
                          : 'bg-slate-950/90 border-slate-800/85 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 mt-0.5 ${
                              isChosen
                                ? 'bg-indigo-500 border-indigo-400 text-white'
                                : 'border-slate-700 bg-slate-900'
                            }`}
                          >
                            {isChosen && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {action.kind === 'MORPH_PATTERN' ? (
                                <GitCompare className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                              ) : (
                                <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                              <h4 className="text-xs font-bold text-white">{action.titleFa}</h4>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {action.descriptionFa}
                            </p>
                          </div>
                        </div>

                        <div className="text-left font-mono tabular-nums shrink-0">
                          <span
                            className={`text-xs font-black ${
                              action.projectedValid ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {action.projectedScore}٪
                          </span>
                          {delta > 0 && (
                            <div className="text-[9.5px] text-emerald-300">+{delta}٪ بهبود</div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[10.5px] flex-wrap">
                        <span className="font-mono tabular-nums text-cyan-300">
                          {action.previewDiffFa}
                        </span>
                        <div className="flex items-center gap-2 mr-auto">
                          <span className="text-amber-300 font-semibold">
                            {action.impactBadgeFa}
                          </span>
                          <button
                            type="button"
                            disabled={scenario.isLocked}
                            onClick={e => {
                              e.stopPropagation();
                              setSelectedActionId(action.id);
                              handleApplyAction(action);
                            }}
                            className="min-h-[28px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10.5px] font-bold whitespace-nowrap transition-colors"
                          >
                            اعمال فوری
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* STAGE 4: Before/After Preview & Final Confirmation */}
        {activeStep === 4 && (
          <div className="space-y-2.5">
            {selectedAction ? (
              <div className="rounded-xl bg-slate-950/90 border border-indigo-500/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Wand2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>پیش‌نمایش نهایی اصلاح انتخابی</span>
                  </span>
                </div>

                {/* Before vs After Hairline Grid */}
                <div className="grid grid-cols-2 rounded-lg bg-[#090f1d] border border-slate-800 divide-x divide-x-reverse divide-slate-800 text-center font-mono tabular-nums">
                  <div className="p-2">
                    <div className="font-sans text-[10px] text-slate-400">وضعیت فعلی</div>
                    <div className="text-sm font-bold text-rose-300">
                      {auditResult.summary.validityScore}٪
                    </div>
                  </div>
                  <div className="p-2">
                    <div className="font-sans text-[10px] text-slate-400">پس از اصلاح</div>
                    <div className="text-sm font-bold text-emerald-400">
                      {selectedAction.projectedScore}٪
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#090f1d] border border-slate-800 space-y-1 text-[11px]">
                  <div className="font-bold text-cyan-300">{selectedAction.titleFa}</div>
                  <div className="text-slate-300">{selectedAction.descriptionFa}</div>
                  <div className="font-mono text-amber-300 pt-1">{selectedAction.previewDiffFa}</div>
                </div>

                <button
                  type="button"
                  disabled={scenario.isLocked}
                  onClick={handleApplySelectedAction}
                  className="w-full min-h-[38px] py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>اعمال اصلاح روی چارت و بررسی مجدد</span>
                </button>
              </div>
            ) : !hasIssues ? (
              <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/40 text-emerald-100 text-xs flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>این سناریو هم‌اکنون معتبر است و نیازی به تغییر اجباری ندارد.</span>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-xs text-slate-400">
                ابتدا در مرحله ۳ یک اقدام اصلاحی را انتخاب کنید.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stepper Footer Navigation */}
      <div className="px-3 py-2 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          disabled={activeStep === 1}
          onClick={() => setActiveStep(prev => Math.max(1, prev - 1) as 1 | 2 | 3 | 4)}
          className="min-h-[32px] flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-35 border border-slate-800 text-slate-300 text-[11px] font-semibold"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>مرحله قبل</span>
        </button>

        <span className="text-[10.5px] font-mono text-slate-500 tabular-nums">
          مرحله {activeStep} از ۴
        </span>

        {activeStep < 4 ? (
          <button
            type="button"
            onClick={() => setActiveStep(prev => Math.min(4, prev + 1) as 1 | 2 | 3 | 4)}
            className="min-h-[32px] flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold"
          >
            <span>
              {activeStep === 1
                ? 'بررسی خطاها'
                : activeStep === 2
                ? 'مشاهده راهکارها'
                : 'پیش‌نمایش و اعمال'}
            </span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!selectedAction || scenario.isLocked}
            onClick={handleApplySelectedAction}
            className="min-h-[32px] flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold"
          >
            <Check className="w-3.5 h-3.5" />
            <span>اعمال نهایی</span>
          </button>
        )}
      </div>
    </div>
  );
};
