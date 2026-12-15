# فرهنگ کامل مدل داده و کلیدهای ذخیره‌سازی (Data Model & Storage Registry)

این سند منبع دقیق تمامی ساختارهای داده TypeScript در فایل‌های `src/types/elliott.ts`، `src/types/aiForecast.ts`، `src/engine/scenarioArchiveEngine.ts` و تمام کلیدهای پایداری `localStorage` است.

---

## ۱. موجودیت‌های پایه بازار و کندل (`src/types/elliott.ts`)

### `TimeframeKey` و `MarketType`
```ts
export type TimeframeKey = '1M' | '1W' | '1D' | '4H' | '1H' | '15M';
export type MarketType = 'CRYPTO' | 'FOREX' | 'COMMODITY' | 'TSE_IRAN';
```

### `Candle`
| فیلد | نوع | توضیح |
| :--- | :--- | :--- |
| `index` | `number` | اندیس ۰-مبنا در آرایه کندل‌های تایم‌فریم |
| `timestamp` | `number` | برچسب زمانی یونیکس بر حسب میلی‌ثانیه |
| `label` | `string` | برچسب نمایشی تاریخ/زمان (مثلاً `2025-04-12`) |
| `open`, `high`, `low`, `close` | `number` | قیمت‌های OHLC تعدیل‌شده |
| `volume` | `number` | حجم معاملات کندل |

### `MarketAsset`
```ts
export interface MarketAsset {
  id: string;                 // مثال: 'BTCUSDT', 'TSE_SHAPNA'
  name: string;               // نام فارسی/انگلیسی کامل
  symbol: string;             // نماد نمایشی
  marketType: MarketType;
  maxAllowedDegree: number;   // 4 برای TSE_IRAN، 6 برای کریپتو/فارکس
  descriptionFa: string;
  isCustom?: boolean;
}
```

### `PivotPoint`
```ts
export interface PivotPoint {
  candleIndex: number;
  timestamp: number;
  price: number;
  type: 'HIGH' | 'LOW';
  prominence: number;         // میزان برجستگی نسبت به ATR
  atrAtPivot: number;
  isMajorBottomCandidate?: boolean;
}
```

---

## ۲. موجودیت‌های موج‌شماری، قوانین و ۱۵ خانواده الگو

### `PatternFamily` (تمام ۱۵ الگوی پشتیبانی‌شده)
```ts
export type PatternFamily =
  | 'IDEAL_CYCLE'             // ایمپالس استاندارد ۱-۲-۳-۴-۵
  | 'TERMINAL'                // ترمینال پیشرو (هم‌پوشانی مجاز ۴ با ۱)
  | 'ANTI_TERMINAL'           // آنتی‌ترمینال
  | 'LEADING_DIAGONAL'        // دیاگونال پیشرو (موج ۱ یا A)
  | 'ENDING_DIAGONAL'         // دیاگونال پایانی (موج ۵ یا C)
  | 'ANTI_LEADING_DIAGONAL'   // آنتی‌دیاگونال پیشرو
  | 'ANTI_ENDING_DIAGONAL'    // آنتی‌دیاگونال پایانی
  | 'ANTI_CYCLE'              // الگوی ۲ لگی ۳-۵ (چندموجی بازگشتی)
  | 'ZIGZAG'                  // زیگزاگ (5-3-5 / 3-3-3 / 3-5-5)
  | 'FLAT_NORMAL'             // فلت معمولی
  | 'FLAT_STRONG_B'           // فلت با B قوی (Expanded/Running)
  | 'FLAT_DOUBLE_FAILURE'     // فلت با شکست دوگانه
  | 'TRIANGLE_CONVERGING'     // مثلث همگرا (Contracting)
  | 'TRIANGLE_DIVERGING'      // مثلث واگرا (Expanding)
  | 'COMPLEX_COMBINATION';    // ترکیبی دوتایی (W-X-Y) و سه‌تایی (W-X-Y-XX-Z)
```

### `WaveVertex`
| فیلد | نوع | توضیح |
| :--- | :--- | :--- |
| `id` | `string` | شناسه یکتای راس |
| `label` | `string` | برچسب موج (`0`, `1..5`, `A..E`, `W, X, Y, XX, Z`) |
| `candleIndex` | `number` | اندیس کندل منطبق |
| `timestamp` | `number` | زمان دقیق راس |
| `price` | `number` | قیمت راس (در حالت آهنربا برابر High یا Low کندل) |
| `role` | `'START' \| 'IMPULSE_END' \| 'CORRECTION_END' \| 'X_WAVE_END'` | نقش ساختاری راس |
| `isManual` | `boolean?` | آیا کاربر این راس را دستی جابه‌جا یا ایجاد کرده است |

### `RuleAuditResult`
```ts
export interface RuleAuditResult {
  ruleId: string;                     // مثال: 'CARDINAL_W2_ORIGIN', 'CARDINAL_W3_SHORTEST'
  sessionRef: string;                 // ارجاع به جلسه آموزشی (مثلاً 'Session 4', 'Session 12')
  severity: 'HARD' | 'SOFT' | 'INFO';
  passed: boolean;
  score: number;                      // 0..100
  titleFa: string;
  explanationFa: string;
  measuredValue?: string;
  expectedRange?: string;
  toleranceApplied?: boolean;         // آیا تلورانس 0.1% باعث عبور شده است؟
}
```

### `WaveScenario` (موجودیت محوری سیستم)
| فیلد | نوع | توضیح |
| :--- | :--- | :--- |
| `id` | `string` | شناسه یکتا (در هر تایم‌فریم منحصر‌به‌فرد) |
| `titleFa` | `string` | عنوان خوانای فارسی سناریو |
| `timeframe` | `TimeframeKey` | تایم‌فریم سناریو |
| `degree` | `number` | درجه فراکتالی (۱ بالاترین درجه) |
| `pattern` | `PatternFamily` | خانواده الگوی الیوتی |
| `direction` | `'BULLISH' \| 'BEARISH'` | جهت کلی ساختار |
| `vertices` | `WaveVertex[]` | آرایه مرتب رئوس از مبدا تا انتها |
| `color` | `string` | رنگ اختصاصی نمایش روی نمودار (Hex) |
| `isValid` | `boolean` | نتیجه نهایی عبور از تمام Hard Ruleها |
| `validityScore` | `number` | امتیاز اعتبار سخت (`25` یا `75..100`) |
| `idealnessScore` | `number` | امتیاز ایده‌آل بودن نسبت‌ها (`15` یا `0..100`) |
| `confidenceScore` | `number` | `round(validity * 0.6 + idealness * 0.4)` |
| `isPrimary` | `boolean` | آیا سناریوی اول (مرجع) است |
| `isVisible` | `boolean` | نمایش یا مخفی‌سازی روی نمودار |
| `isManualCustom` | `boolean?` | آیا توسط کاربر از صفر رسم یا وارد شده است |
| `invalidationPrice` | `number` | قیمت قطعی ابطال سناریو |
| `ruleAudits` | `RuleAuditResult[]` | فهرست کامل نتایج ممیزی تمام قوانین |
| `subwaveStructure` | `string?` | ساختار زیرموج‌ها (مثلاً `5-3-5-3-5` یا `5-3-5`) |
| `patternDiagnostics` | `object?` | جزئیات تخصصی الگو (Flat/Triangle/Complex/Extension/Entry) |
| `notesFa` | `string?` | یادداشت تحلیلی |

---

## ۳. مدل‌های فراکتال، پروجکشن و دریل‌داون

### `FractalNode`
```ts
export interface FractalNode {
  id: string;
  label: string;              // مثال: "موج 3 (1D)"
  timeframe: TimeframeKey;
  degree: number;
  scenarioId: string;
  legIndex?: number;          // اندیس لگ درون سناریوی والد
  startTimestamp: number;
  endTimestamp: number;
  startPrice: number;
  endPrice: number;
  expectedStructure: 'MOTIVE_5' | 'CORRECTIVE_3' | 'TRIANGLE_5' | 'COMPLEX';
  consistencyStatus: 'CONSISTENT' | 'WARNING' | 'CONFLICT' | 'UNANALYZED';
  children: FractalNode[];
}
```

### `DrillDownContext` و `TreeHoverHighlight`
```ts
export interface DrillDownContext {
  parentTf: TimeframeKey;
  childTf: TimeframeKey;
  parentScenarioId: string;
  legLabel: string;
  startTimestamp: number;
  endTimestamp: number;
  startPrice: number;
  endPrice: number;
}

export interface TreeHoverHighlight {
  scenarioId: string;
  legIndex?: number;
  vertexId?: string;
  timeframe: TimeframeKey;
}
```

### `ScenarioProjectionReport`
شامل خروجی موتورهای `targetProjectionEngine.ts`، `extensionEngine.ts`، `confluenceZonesEngine.ts` و `anglePenetrationEngine.ts`:
- `targets: PriceTargetLevel[]` (نسبت‌های ۰.۶۱۸، ۱.۰، ۱.۲۷۲، ۱.۶۱۸، ۲.۶۱۸ با برچسب و اولویت)
- `przZones: PrzZone[]` (محدوده‌های همگرایی قیمت با امتیاز تراکم)
- `tmvLevels: { tmvPrime?: number; tmvShort?: number; tmvIdeal?: number; tmvAlternate?: number }`
- `timeTargets: FibTimeTarget[]` (تارگت‌های زمانی فیبوناچی بر اساس تعداد کندل)
- `expectedPath: ExpectedPathPoint[]` (مسیر احتمالی آینده موج بعدی)
- `anglePenetration`: زاویه کانال و احتمال شکست خط روند `0-2` یا `2-4`.

---

## ۴. مدل‌های هوش مصنوعی و همگام‌سازی (`src/types/aiForecast.ts`)

### `TradeActionSignal`
```ts
export type TradeActionSignal =
  | 'STRONG_BUY' | 'BUY' | 'LEAN_BUY'
  | 'NEUTRAL'
  | 'LEAN_SELL' | 'SELL' | 'STRONG_SELL';
```

### `AiProviderSettingsState` و `OpenAiCompatibleProfile`
```ts
export interface OpenAiCompatibleProfile {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  presetId?: string;
}

export interface AiProviderSettingsState {
  activeProvider: 'GEMINI' | 'OPENAI_COMPATIBLE';
  geminiModel: string;                                // پیش‌فرض: 'gemini-4-hydrogen'
  geminiThinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  geminiApiKey: string;                               // اختیاری؛ در صورت خالی بودن از کلید سرور استفاده می‌شود
  activeOpenAiProfileId: string | null;
  openAiProfiles: OpenAiCompatibleProfile[];
}
```

### `AiWizardCommandType` و `AiWizardSyncEvent`
۸ فرمان رسمی قابل صدور از چت ایجنتیک به ویزارد:
- `'FULL_AUTOPILOT'` | `'SET_TIMEFRAMES'` | `'SET_BOTTOM'` | `'GENERATE_MACRO'` | `'PRUNE_INVALID'` | `'DRILL_SUBWAVES'` | `'SELECT_SCENARIO'` | `'JUMP_STEP'`

### `AgentGraphNodeIdDto` و `LangfuseSpanDto`
- گره‌های گراف: `'router_node' | 'skill_loader_node' | 'react_reason_node' | 'mcp_tool_node' | 'synthesizer_node'`
- هر Span دارای `id`, `node`, `titleFa`, `startedAt`, `durationMs`, `status`, `summary` است و در خروجی `AiChatApiResponse` به UI ارسال می‌شود.

---

## ۵. اسکیمای آرشیو تصویری نسخه ۲ (`src/engine/scenarioArchiveEngine.ts`)

```ts
export interface ScenarioSnapshotArtifact {
  id: string;
  scenarioId?: string;
  titleFa: string;
  filename: string;                // مثال: "01_btc_1d_impulse.png"
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml';
  width: number;                   // استاندارد: 1440
  height: number;                  // استاندارد: 810
  theme: 'dark' | 'light';
  createdAt: string;               // ISO-8601
  source: 'AUTO_CHART_SNAPSHOT' | 'USER_ATTACHMENT';
  dataUrl?: string;                // در خروجی JSON یا حافظه UI
  zipPath?: string;                // در خروجی ZIP: "images/<filename>"
}

export interface FeiScenarioArchiveV2 {
  schema: 'fei-scenario-archive-v2';
  appVersion: string;              // "1.0.0"
  exportedAt: string;              // ISO-8601
  asset: {
    id: string;
    symbol: string;
    name: string;
    marketType: MarketType;
  };
  timeframe: TimeframeKey;
  includeSettings: boolean;
  scenarios: WaveScenario[];
  activeScenarioId?: string | null;
  overlayFlags?: Record<string, ScenarioOverlayFlags>;
  snapshots: ScenarioSnapshotArtifact[];
  notesFa?: string;
}
```

---

## ۶. رجیستری کامل کلیدهای `localStorage`

تمام کلیدهای پایداری کلاینت باید منحصراً در این جدول ثبت باشند:

| کلید `localStorage` | ماژول مسئول | محتوا | سیاست ظرفیت / نسخه |
| :--- | :--- | :--- | :--- |
| `fei_studio_autosave_draft_v1` | `src/engine/draftStorage.ts` | پیش‌نویس خودکار سناریوها، رئوس و وضعیت تایم‌فریم به تفکیک نماد | Eviction هوشمند هنگام `QuotaExceededError` |
| `fei_scenario_overlay_flags_v1` | `src/App.tsx` | پرچم نمایش لایه‌های کمکی به ازای هر `scenarioId` | JSON Object سبک |
| `fei_custom_market_assets_v1` | `src/App.tsx` / `MarketSymbolSelector` | نمادهای اضافه‌شده و علاقه‌مندی‌های کاربر | آرایه `MarketAsset[]` |
| `fei_header_nav_compact_v1` | `src/App.tsx` | وضعیت حالت فشرده یا کامل هدر سراسری | `'1'` / `'0'` |
| `fei_app_color_mode_v1` | `src/components/AppThemeContext.tsx` | تم سراسری اپلیکیشن | `'dark'` / `'light'` |
| `fei_chart_studio_theme_v1` | `src/engine/chartTheme.ts` | تنظیمات کامل تم گرافیکی نمودار (۵ Preset یا Custom) | `ChartStudioTheme` JSON |
| `fei_audit_report_history_v1` | `src/engine/auditReportHistory.ts` | تاریخچه اسنپ‌شات‌های ممیزی برای مقایسه تفاضلی | سقف تاریخچه با حذف قدیمی‌ترین‌ها |
| `fei_invalidation_alerts_v1` | `src/engine/invalidationAlertEngine.ts` | تنظیمات هشدار نزدیکی/عبور از قیمت ابطال | آرایه `InvalidationAlertConfig[]` |
| `fei-studio-dock-v1` | `src/components/DockableWorkspacePanel.tsx` | وضعیت باز/بسته بودن، ارتفاع و Preset فعال پنل داک پایین | JSON Object |
| `fei_ai_provider_settings_v1` | `src/utils/aiProviderSettingsStorage.ts` | ارائه‌دهنده فعال (Gemini/OpenAI)، مدل، Thinking Level، کلید کاربر و پروفایل‌ها | `AiProviderSettingsState` JSON |
