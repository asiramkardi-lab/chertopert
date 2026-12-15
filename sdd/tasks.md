# دفترچه کارهای پیاده‌سازی و نقشه فازها (SDD Tasks Ledger)

این سند وضعیت کامل کارهای انجام‌شده در **فاز ۱ (`v1.0.0` — تکمیل کامل هسته موج‌شماری الیوت)** را با ارجاع مستقیم به کد و تست مستند می‌کند و قالب استاندارد تعریف کارهای **فاز ۲** را ارائه می‌دهد.

---

## بخش ۱ — فاز ۱ تکمیل‌شده (`v1.0.0` Baseline)

### اپیک ۱: هسته ریاضی، قوانین الیوت و ۱۵ خانواده الگو
- [x] **T1.1** پیاده‌سازی آشکارساز پیوت مبتنی بر ATR و کشف کف‌های ماکرو (`src/engine/pivotDetector.ts`)
- [x] **T1.2** پیاده‌سازی لایه تلورانس عددی `0.1%` و محافظت ویرایش دستی راس (`src/engine/waveToleranceLayer.ts`, `tests/cardinalRules.test.ts`)
- [x] **T1.3** پیاده‌سازی موتور قوانین کاردینال، امتیازدهی سه‌گانه غیرقابل جبران و کاندیداسازی (`src/engine/rulesEngine.ts`, `tests/rulesEngine.test.ts`, `tests/bahariWave3Audit.test.ts`)
- [x] **T1.4** پیاده‌سازی تمام ۱۵ خانواده الگو و قواعد تخصصی جلسات ۱ تا ۱۹: دیـاگونال‌ها، ترمینال، آنتی‌سایکل، استراتژی ورود (جلسه ۱۱)، فلت ۸ زیرگونه (جلسات ۱۲–۱۳)، مثلث (جلسات ۱۴–۱۵)، ترکیبی WXY/WXYXZ (جلسات ۱۶–۱۷)، اکستنشن/TMV و شکست موج ۵ (جلسه ۱۸)، و ویژگی‌های موج‌ها (جلسه ۱۹) (`src/engine/patternEngines.ts`, `src/engine/extensionEngine.ts`, `tests/session9AndSync.test.ts` تا `tests/session19Characteristics.test.ts`)
- [x] **T1.5** پیاده‌سازی موتورهای پروجکشن فیبوناچی، زمان، PRZ، زاویه/نفوذ، مسیر مورد انتظار و شاخص قدرت روند (`targetProjectionEngine.ts`, `confluenceZonesEngine.ts`, `anglePenetrationEngine.ts`, `bahariExpectedPathEngine.ts`, `trendStrengthIndicator.ts`)
- [x] **T1.6** پیاده‌سازی موتورهای فراکتال، ارزیابی مرزی تایم‌فریم، همگام‌سازی دوطرفه، درخت کامل و خط لوله ۱۲ مرحله‌ای (`fractalEngine.ts`, `fractalSyncEngine.ts`, `fractalTreeBuilder.ts`, `topDownPipeline.ts`, `tests/topDownPipeline.test.ts`)

### اپیک ۲: داده‌های زنده بازار و انتخابگر سراسری نماد
- [x] **T2.1** پیاده‌سازی پراکسی Allowlisted بازار برای Binance، Yahoo Finance و TSETMC همراه با کش LRU و تعدیل سود/افزایش سرمایه (`src/server/marketProxy.ts`, `src/engine/marketAggregation.ts`, `tests/marketDataApis.test.ts`)
- [x] **T2.2** پیاده‌سازی مولد فراکتالی پیوسته به عنوان Fallback آفلاین (`src/data/sampleMarketData.ts`, `src/data/marketDataService.ts`, `tests/marketDataAndChartAccuracy.test.ts`)
- [x] **T2.3** طراحی و یکپارچه‌سازی انتخابگر سراسری نماد `MarketSymbolSelector` (حذف سلکتور تکراری در تب هوش مصنوعی، پشتیبانی ۴ هاب بازار، جستجوی فارسی، علاقه‌مندی‌ها و Bottom Sheet موبایل)

### اپیک ۳: بازطراحی کامل UI/UX، ۵ میز کار و تایپوگرافی یکپارچه
- [x] **T3.1** بازطراحی هدر سراسری به ۳ ناحیه تمیز بدون تکرار و حذف نوار اضافه زیر هدر + افزودن حالت فشرده (`Compact`) و نوار موبایل Thumb-Zone (`src/App.tsx`)
- [x] **T3.2** بازطراحی کامل ویزارد ۳ مرحله‌ای و انتقال پنل همگام‌سازی AI به Popover جمع‌شونده در هدر ویزارد (`WizardWorkspace.tsx`, `WizardStep1..3`)
- [x] **T3.3** بازطراحی کامل سایدبار استودیو به گردش کار خطی ۴ مرحله‌ای بدون درهم‌آمیختگی با ممیزی (`SleekSidebar.tsx`) و داک ۶ چیدمانه پایین (`DockableWorkspacePanel.tsx`)
- [x] **T3.4** پیاده‌سازی `ChartStudio` با ۴ حالت تعاملی، آهنربای کندلی، آستانه `4px`، انیمیشن Glow/Trace، ۱۱ ابزار الگویی، ۱۵ ابزار رسم، ۶ اندیکاتور، ۳ مقیاس و ۵ تم نموداری (`ChartStudio.tsx`, `chartToolsEngine.ts`, `patternDrawingTools.ts`, `chartTheme.ts`)
- [x] **T3.5** پیاده‌سازی پنجره ممیزی مستقل با تاریخچه اسنپ‌شات، مقایسه تفاضلی، نمودار پایداری، اصلاح خودکار هوشمند و خروجی چاپی (`AuditWorkspaceWindow.tsx`, `auditReportHistory.ts`, `smartRuleAlertEngine.ts`, `tests/auditHistoryAndCompare.test.ts`)
- [x] **T3.6** یکپارچه‌سازی کامل فونت‌ها در سراسر اپلیکیشن (`Vazirmatn` برای فارسی بدون `tracking-tight` + `JetBrains Mono` با `tabular-nums` برای اعداد/کدها) در CSS، DOM، SVG و Canvas (`index.html`, `src/index.css`, کامپوننت‌های چارت و ویجت‌ها)
- [x] **T3.7** رفع کامل خطاهای کلید تکراری React (`Duplicate Key`) در لیست‌های سناریو و کلون/ادغام

### اپیک ۴: هوش مصنوعی، چت ایجنتیک و پروتکل MCP
- [x] **T4.1** پیاده‌سازی موتور پیش‌بینی مولتی‌تایم‌فریم و سیگنال ۷ حالته (`src/server/multiTfForecastEngine.ts`, `tests/aiForecasterAndAgent.test.ts`)
- [x] **T4.2** پیاده‌سازی گراف ۵ گره‌ای چت ایجنتیک با Spanهای Langfuse و ۸ دستور همگام‌سازی ویزارد (`src/server/elliottAgentGraph.ts`, `src/engine/aiWizardSyncEngine.ts`)
- [x] **T4.3** پیاده‌سازی تنظیمات چندارائه‌دهنده‌ای AI (Gemini با Thinking Level + ۶ Preset و پروفایل‌های OpenAI-Compatible) (`AiProviderSettingsModal.tsx`, `geminiClient.ts`, `openaiCompatibleClient.ts`)
- [x] **T4.4** پیاده‌سازی کامل سرور MCP (۷۲ ابزار، ۱۸ منبع، ۱۸ مهارت) روی Streamable HTTP و Stdio به همراه تولید خودکار OpenAPI 3.1 و Swagger UI (`src/mcp/*`, `mcp-server.ts`, `tests/mcpFullCoverage.test.ts`)

### اپیک ۵: مرکز خروجی و ورودی سناریوها با تصاویر 16:9 و مستندات SDD
- [x] **T5.1** پیاده‌سازی موتور رندر تصویر نمودار سناریو با وضوح `1440×810` و تم تاریک/روشن (`src/engine/scenarioSnapshotRenderer.ts`)
- [x] **T5.2** پیاده‌سازی موتور بسته‌بندی آرشیو V2 در قالب ZIP (همراه با `report.html` و پوشه `images/`) و JSON، و ایمپورت ۵ قالبه با Merge امن (`src/engine/scenarioArchiveEngine.ts`, `tests/scenarioArchive.test.ts`)
- [x] **T5.3** طراحی و پیاده‌سازی مدال حرفه‌ای `ScenarioExportImportModal` با گالری زنده، Lightbox، پیوست تصویر سفارشی و میانبر `Alt+E`
- [x] **T5.4** ثبت نسخه مبنا `1.0.0` در `package.json` و تدوین مستندات جامع و ریزبینانه SDD در پوشه `/sdd/`

---

## بخش ۲ — قالب استاندارد تعریف کارهای فاز ۲ (Phase 2 Backlog Template)

هنگام ورود به فاز ۲ (مثلاً تحلیل کلاسیک/هارمونیک پیشرفته، مدیریت پرتفوی/ژورنال معاملاتی، بک‌تست، همگام‌سازی ابری یا هر ماژول جدید)، هر تسک با ساختار زیر اضافه می‌شود:

```markdown
### [P2-XX] عنوان کار
- **پیش‌نیاز سند:** ارجاع به `FR-*` در `spec.md` و بخش مرتبط در `specs/`
- **لایه موتور (`src/engine/`):** نام فایل و توابع خالص جدید
- **لایه UI (`src/components/`):** کامپوننت‌ها و جایگاه آن‌ها در ۵ میز کار (بدون تکرار کنترل‌ها)
- **لایه سرور / MCP:** روت Express یا ابزار MCP جدید (در صورت نیاز)
- **تست پذیرش (`tests/`):** سناریوهای تست Vitest متناظر با `AC-*`
- **وضعیت:** `[ ] Pending` | `[/] In Progress` | `[x] Done`
```
