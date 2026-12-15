# طرح معماری فنی و ساختار سیستم (Technical Architecture & Plan)

این سند ساختار فنی کامل اپلیکیشن **Fractal Elliott Intelligence (`v1.0.0`)** را از لایه UI تا سرور، پراکسی بازار، موتورهای ریاضی و سرور MCP تشریح می‌کند.

---

## ۱. دیاگرام معماری کلان (High-Level Architecture)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        Browser Client (React 19 + Vite 6)                  │
│  ┌──────────────────────┐  ┌────────────────────────────────────────────┐  │
│  │ Global Header (3-Zone)│  │           5 Synchronized Workspaces        │  │
│  │ • MarketSymbolSelector│  │  1. WIZARD (3-Step + AI Sync Popover)     │  │
│  │ • 5-Tab Switcher      │  │  2. STUDIO (ChartStudio + 4-Stage Sidebar │  │
│  │ • Export/Import Alt+E │  │     + 6-Preset Dockable Panel)            │  │
│  │ • CommandPalette ⌘K   │  │  3. AUDIT  (Independent Audit Window)     │  │
│  │ • Theme / Compact     │  │  4. AI     (Multi-TF Forecast + Chat)     │  │
│  └──────────┬───────────┘  │  5. MCP    (72-Tool Explorer & Swagger)    │  │
│             └──────────────┴─────────────────────┬──────────────────────┘  │
│                                                  │                         │
│  ┌───────────────────────────────────────────────▼──────────────────────┐  │
│  │  Pure Shared Domain Engines (`src/engine/` — 27 Modules)             │  │
│  │  pivotDetector • rulesEngine • patternEngines • waveToleranceLayer   │  │
│  │  fractalEngine • fractalSyncEngine • fractalTreeBuilder • topDown    │  │
│  │  targetProjectionEngine • extensionEngine • confluenceZonesEngine    │  │
│  │  chartToolsEngine • patternDrawingTools • scenarioSnapshotRenderer   │  │
│  │  scenarioArchiveEngine • smartRuleAlertEngine • invalidationAlert    │  │
│  └──────────────────────────┬───────────────────────┬───────────────────┘  │
│                             │                       │                      │
│  ┌──────────────────────────▼─────────┐   ┌─────────▼───────────────────┐  │
│  │ Client Persistence (`localStorage`)│   │ Market Data Service +       │  │
│  │ 10 versioned keys + Eviction Cache │   │ Fractal Continuous Fallback │  │
│  └────────────────────────────────────┘   └─────────┬───────────────────┘  │
└─────────────────────────────────────────────────────┼──────────────────────┘
                                                      │ HTTP / JSON / SSE
┌─────────────────────────────────────────────────────▼──────────────────────┐
│                  Express 4 Full-Stack Server (`server.ts`:3000)            │
│  ┌─────────────────────┐  ┌─────────────────────────┐  ┌────────────────┐  │
│  │ Market Proxy        │  │ AI Services             │  │ MCP Server     │  │
│  │ `/api/market/*`     │  │ `/api/ai/forecast`      │  │ `/mcp` (HTTP)  │  │
│  │ • Binance Vision    │  │ `/api/ai/chat` (5-Node  │  │ `/api/mcp/*`   │  │
│  │ • Yahoo Finance v8  │  │   ReAct/LangGraph)      │  │ `/api/openapi` │  │
│  │ • TSETMC + Adjust   │  │ • Gemini SDK (@google)  │  │ `/api/docs`    │  │
│  │ • 600-entry LRU TTL │  │ • OpenAI-Compatible     │  │ (72 Tools)     │  │
│  └─────────────────────┘  └─────────────────────────┘  └────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
                                       │
                  (Parallel CLI Transport: `mcp-server.ts` via Stdio)
```

---

## ۲. ساختار کامل پوشه‌ها و فایل‌های پروژه

```text
/
├── index.html                        # فونت‌های Vazirmatn و JetBrains Mono، متا و dir="rtl"
├── metadata.json                     # نام و توضیحات اپلیکیشن و قابلیت‌های سرور
├── package.json                      # نسخه 1.0.0، اسکریپت‌ها و وابستگی‌ها (jszip, @google/genai, ...)
├── server.ts                         # نقطه ورود واحد Express + Vite middleware + ۲۴ روت REST/MCP
├── mcp-server.ts                     # سرور مستقل MCP روی Stdio برای کلاینت‌های دسکتاپ
├── vite.config.ts                    # تنظیمات Vite 6 و Tailwind CSS v4
├── vitest.config.ts                  # تنظیمات محیط تست jsdom / node
├── sdd/                              # مستندات جامع Spec-Driven Development (همین پوشه)
├── src/
│   ├── main.tsx                      # Mount ریشه React و AppThemeProvider
│   ├── index.css                     # `@import "tailwindcss"`, متغیرهای تم، انیمیشن‌های Glow/Trace و فونت‌ها
│   ├── App.tsx                       # ریشه State مدیریت ۵ میز کار، هدر ۳ ناحیه‌ای، میانبرها و مدال‌ها
│   ├── types/
│   │   ├── elliott.ts                # کل مدل داده الیوت، الگوها، پروجکشن‌ها، ممیزی و فراکتال (۱۱۹۵ خط)
│   │   └── aiForecast.ts             # مدل داده پیش‌بینی، ایجنت چت، تنظیمات ارائه‌دهنده و Sync ویزارد (۳۰۳ خط)
│   ├── data/
│   │   ├── marketDataService.ts      # لایه دریافت داده از پراکسی با کش کلاینت و Fallback خودکار
│   │   ├── sampleMarketData.ts       # مولد کندل‌های فراکتالی پیوسته چندمقیاسی و فهرست دارایی‌های پایه
│   │   └── bahariKnowledgeCatalog.ts # کاتالوگ ساختاریافته جلسات ۱ تا ۱۹ و قوانین کلیدی
│   ├── engine/                       # ۲۷ موتور محاسباتی خالص (تشریح کامل در specs/01 و specs/05)
│   ├── components/                   # ۶۶ کامپوننت UI ماژولار (کاتالوگ کامل در specs/07)
│   ├── server/
│   │   ├── marketProxy.ts            # پراکسی Allowlisted برای Binance / Yahoo / TSETMC + کش ۶۰۰ تایی
│   │   ├── multiTfForecastEngine.ts  # موتور پیش‌بینی و اجماع ۶ تایم‌فریمی سمت سرور
│   │   ├── elliottAgentGraph.ts      # گراف ۵ گره‌ای چت ایجنتیک با Spanهای Langfuse و فراخوانی MCP
│   │   ├── geminiClient.ts           # کلاینت رسمی @google/genai با پشتیبانی Thinking Level و کلید سفارشی
│   │   └── openaiCompatibleClient.ts # کلاینت استاندارد برای OpenAI/OpenRouter/DeepSeek/Groq/AvalAI/Ollama
│   ├── mcp/
│   │   ├── catalog.ts                # منبع واحد کاتالوگ ۷۲ ابزار، ۱۸ منبع و ۱۸ مهارت (۱۳۶۴ خط)
│   │   ├── schemas.ts                # اسکیمای Zod برای اعتبارسنجی ورودی ابزارهای MCP
│   │   ├── samplePayloads.ts         # نمونه‌ورودی‌های آماده برای آزمایش در Swagger و MCP Explorer
│   │   ├── openapi.ts                # تولیدکننده خودکار سند OpenAPI 3.1 از کاتالوگ
│   │   └── server/                   # پیاده‌سازی هندلرهای MCP برای Streamable HTTP و Stdio
│   └── utils/
│       └── aiProviderSettingsStorage.ts # ذخیره و Presetهای ۶ ارائه‌دهنده OpenAI-Compatible و Gemini
└── tests/                            # ۳۸ فایل تست Vitest (فهرست کامل در specs/06)
```

---

## ۳. توپولوژی مدیریت State در `App.tsx`

`App.tsx` به عنوان **ارکستراتور مرکزی State** عمل می‌کند تا هر ۵ میز کار همیشه با هم همگام بمانند:

### الف) Stateهای سراسری دارایی و داده
- `activeAsset: MarketAsset` و `customAssets: MarketAsset[]` (ذخیره در `fei_custom_market_assets_v1`).
- `candlesByTf: Record<TimeframeKey, Candle[]>` و `dataSourceStatus` (زنده / کش / شبیه‌ساز فراکتالی).
- `activeTf: TimeframeKey` (تایم‌فریم فعال در استودیو) و `tfBoundaries: TimeframeBoundaryReport[]`.

### ب) Stateهای سناریو، فراکتال و نمایش
- `scenariosByTf: Record<TimeframeKey, WaveScenario[]>` — نقشه تمام سناریوها به تفکیک تایم‌فریم.
- `activeScenarioIdByTf: Record<TimeframeKey, string | null>` — سناریوی منتخب در هر تایم‌فریم.
- `projectionsByScenarioId: Record<string, ScenarioProjectionReport>` — پروجکشن فیبوناچی، PRZ، TMV و زمان هر سناریو.
- `scenarioOverlayFlags: Record<string, ScenarioOverlayFlags>` — پرچم‌های نمایش لایه‌های کمکی (کانال، فیبوناچی، PRZ، مسیر مورد انتظار و...) ذخیره در `fei_scenario_overlay_flags_v1`.
- `fractalTree: FractalNode | null` و `drillDownStack: DrillDownContext[]` — مسیر فعلی دریل‌داون برای ناوبری Breadcrumb.
- `treeHoverHighlight: TreeHoverHighlight | null` — هماهنگی هاور بین درخت فراکتال، سایدبار و انیمیشن Glow نمودار.

### ج) Stateهای رابط کاربری و ابزارها
- `workspaceMode: 'WIZARD' | 'STUDIO' | 'AUDIT' | 'AI' | 'MCP'`.
- `isCompactHeader: boolean` (`fei_header_nav_compact_v1`).
- `isExportImportOpen: boolean` (میانبر `Alt+E`)، `isCommandPaletteOpen: boolean` (`Ctrl/Cmd+K`)، `isPositionSizeOpen: boolean`، `isWaveConfirmationOpen: boolean`.
- `aiSyncJournal: AiWizardSyncEvent[]` — تاریخچه فرمان‌های ارسال‌شده از ایجنت AI به ویزارد.
- `invalidationAlerts: InvalidationAlertConfig[]` (`fei_invalidation_alerts_v1`).

---

## ۴. چرخه حیات هیدراتاسیون، کش و ذخیره خودکار

1. **شروع برنامه (Bootstrap):**
   - `AppThemeProvider` تم ذخیره شده در `fei_app_color_mode_v1` را روی `document.documentElement` اعمال می‌کند.
   - `App.tsx` نمادهای سفارشی، تنظیمات هدر فشرده، پرچم‌های لایه، هشدارهای ابطال و آخرین پیش‌نویس (`fei_studio_autosave_draft_v1`) را می‌خواند.
2. **واکشی داده بازار (Fetch & Hydrate):**
   - درخواست `/api/market/multi-tf?assetId=...` به `marketProxy.ts` ارسال می‌شود.
   - سرور ابتدا کش LRU (حداکثر ۶۰۰ ورودی) را چک می‌کند؛ در صورت نبود، به منبع مجاز (Binance/Yahoo/TSETMC) وصل می‌شود و پس از Aggregation/Adjustment پاسخ می‌دهد.
   - در صورت خطای شبکه، `marketDataService.ts` به‌صورت شفاف `generateAllTimeframesForAsset` را از `sampleMarketData.ts` اجرا کرده و نشانگر منبع را اطلاع می‌دهد.
3. **محاسبه تحلیلی (Analyze):**
   - پس از ورود کندل‌ها، `FractalEngine.evaluateBoundaries`، `PivotDetector` و `RulesEngine` به‌صورت واکنشی (Memoized/Batched) سناریوها و پروجکشن‌ها را محاسبه می‌کنند.
4. **ذخیره خودکار (Autosave with Eviction):**
   - تغییرات سناریوها و ویرایش رئوس با Debounce توسط `draftStorage.ts` ذخیره می‌شوند. اگر فضای `localStorage` پر شود، قدیمی‌ترین پیش‌نویس‌های سایر نمادها به‌صورت خودکار پاکسازی (Evict) می‌شوند تا پیش‌نویس فعال هرگز از دست نرود.

---

## ۵. استراتژی مدیریت خطا و تاب‌آوری (Error Handling & Resilience)

| سناریوی خطا | رفتار سیستم |
| :--- | :--- |
| قطعی یا تایم‌اوت Binance / Yahoo / TSETMC | سوییچ خودکار روی میزبان پشتیبان در Allowlist، سپس Fallback به مولد فراکتالی پیوسته بدون کرش UI |
| پر شدن `localStorage` (`QuotaExceededError`) | اجرای الگوریتم Eviction در `draftStorage.ts` برای حذف کش‌های قدیمی‌تر و تکرار امن ذخیره |
| کلید API نامعتبر در چت AI یا مدل آفلاین | نمایش پیام خطای شفاف درون پنل چت همراه با دکمه باز کردن مستقیم `AiProviderSettingsModal` |
| ورود فایل خراب یا ساختار ناقص در Import | متوقف‌سازی ایمپورت، نمایش دلیل دقیق در بنر خطای مدال بدون تغییر دادن سناریوهای فعلی |
| عدم پشتیبانی Canvas (محیط‌های Headless/تست) | استفاده خودکار از مسیر Fallback رندر SVG در `scenarioSnapshotRenderer.ts` |
| ویرایش دستی راس با نقض قانون کاردینال | نمایش Toast هوشمند با جزئیات نقض، گزینه بازگشت سریع (Undo) و پیشنهاد اصلاح خودکار |

---

## ۶. الگوی توسعه قابلیت‌های جدید در فاز ۲ (Phase 2 Extension Protocol)

برای افزودن هر قابلیت جدید پس از `v1.0.0`:
1. ابتدا نیازمندی (`FR-*`) و معیار پذیرش (`AC-*`) را در `/sdd/spec.md` و مدل داده آن را در `/sdd/data-model.md` ثبت کنید.
2. منطق محاسباتی خالص را در `src/engine/` پیاده کرده و بلافاصله در `src/mcp/catalog.ts` و هندلرهای MCP نیز در دسترس قرار دهید تا UI و AI همگام بمانند.
3. کامپوننت‌های UI را با رعایت قوانین `Vazirmatn` + `JetBrains Mono` و Dual Theme در `src/components/` اضافه کنید.
4. تست Vitest متناظر را در `tests/` بنویسید و با `npm run build` + `npm run lint` + `npx vitest run` تایید بگیرید.
