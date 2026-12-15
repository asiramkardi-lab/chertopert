# کاتالوگ کامل ۶۶ کامپوننت رابط کاربری و میانبرهای صفحه‌کلید (Subsystem 07)

این سند نقشه کامل تمام **۶۶ کامپوننت موجود در `src/components/`** (دسته‌بندی‌شده بر اساس زیرسیستم) و جدول جامع میانبرهای صفحه‌کلید و تعاملات سراسری است.

---

## ۱. کاتالوگ کامل ۶۶ کامپوننت (`src/components/`)

### گروه الف — پوسته، تم، انتخابگر نماد و ابزارهای سراسری (۶ کامپوننت)
1. `AppThemeContext.tsx` — مدیریت تم تاریک و روشن سراسری (`fei_app_color_mode_v1`)
2. `MarketSymbolSelector.tsx` — انتخابگر یکتای سراسری نماد در هدر (۴ هاب، جستجوی فارسی، علاقه‌مندی‌ها، Bottom Sheet موبایل)
3. `ProCommandPalette.tsx` — پالت فرمان سریع (`Ctrl/Cmd+K`) برای جستجوی نماد، سوییچ میز کار و اجرای دستورات
4. `ScenarioExportImportModal.tsx` — مرکز Export/Import سناریوها با رندر تصاویر 16:9، بسته ZIP/JSON، گالری و Lightbox (`Alt+E`)
5. `PositionSizeModal.tsx` — ماشین‌حساب حرفه‌ای حجم پوزیشن و مدیریت ریسک بر اساس نقطه ورود و قیمت ابطال
6. `CollapsibleSection.tsx` — کامپوننت پایه آکاردئون/بخش جمع‌شونده استاندارد برای نظم بصری پنل‌ها

### گروه ب — میز کار ویزارد ۳ مرحله‌ای (۵ کامپوننت)
7. `WizardWorkspace.tsx` — کانتینر ۳ گام خطی ویزارد به همراه دکمه Popover همگام‌سازی هوش مصنوعی در هدر
8. `WizardStep1Timeframes.tsx` — گام ۱: بررسی کفایت تایم‌فریم‌ها و انتخاب کف ماکرو مبنا
9. `WizardStep2Scenarios.tsx` — گام ۲: کشف، فیلتر و انتخاب سناریوهای ماکرو
10. `WizardStep3DrillDown.tsx` — گام ۳: ساخت درخت فراکتال و دریل‌داون به ریزامواج
11. `TfBoundaryReport.tsx` — نمایشگر جدولی کیفیت ۶ تایم‌فریم و محدودیت‌های اختصاصی بازار

### گروه ج — استودیوی نمودار و ابزارهای رسم (۱۱ کامپوننت)
12. `ChartStudio.tsx` — هسته نمودار تعاملی SVG با ۴ حالت تعاملی، آهنربا، آستانه `4px`، انیمیشن Glow و دریل‌داون
13. `ChartToolbarControls.tsx` — نوار ابزار بالای نمودار (تایم‌فریم، سبک چارت، مقیاس، اندیکاتورها، آهنربا، حالت رسم)
14. `ChartDrawingDock.tsx` — نوار عمودی ۱۵ ابزار رسم پایه (خط روند، کانال، فیبوناچی، چنگال، پوزیشن، اندازه‌گیری و...)
15. `ChartThemeManagerPopover.tsx` — پاپ‌اوور تنظیم ۵ تم آماده و شخصی‌سازی رنگ کندل، امواج و لایه‌ها
16. `TradingViewLightweightCanvas.tsx` — لایه بوم شتاب‌دار `lightweight-charts` برای کندل‌ها و سری‌های قیمتی
17. `TradingViewAdvancedWidget.tsx` — ویجت رسمی TradingView برای مشاهده زنده نمادهای پشتیبانی‌شده
18. `TradingViewPatternFlyout.tsx` — منوی شناور انتخاب ۱۱ ابزار الگویی هارمونیک و الیوتی
19. `TradingViewPatternSvgLayer.tsx` — لایه رسم SVG الگوهای هارمونیک/الیوتی همراه با برچسب زنده نسبت‌های فیبوناچی
20. `CustomScenarioDrawHud.tsx` — نوار راهنمای شناور (HUD) هنگام رسم دستی سناریو از صفر (`DRAW_SCRATCH`)
21. `RuleViolationToast.tsx` — اعلان غیرمزاحم نقض قانون کاردینال هنگام ویرایش دستی راس با گزینه Undo
22. `DockableWorkspacePanel.tsx` — پنل داک‌شونده پایین استودیو با ۶ چیدمان آماده و تغییر ارتفاع

### گروه د — سایدبار ۴ مرحله‌ای و مدیریت سناریوها (۹ کامپوننت)
23. `SleekSidebar.tsx` — سایدبار تحلیلی بازطراحی‌شده با گردش کار خطی ۴ مرحله‌ای
24. `ScenarioManager.tsx` — مدیریت کامل لیست سناریوها، وضعیت نمایش، کلون و مقایسه
25. `ScenarioDashboardPanel.tsx` — نمای داشبوردی خلاصه سناریوی فعال و شاخص‌های کلیدی
26. `ScenarioQuickToolsBar.tsx` — نوار ابزار سریع عملیات پرتکرار روی سناریوی فعال
27. `ScenarioToolbarAndTriage.tsx` — فیلتر، مرتب‌سازی و حذف دسته‌ای سناریوهای نامعتبر
28. `ScenarioVertexListEditor.tsx` — جدول ویرایش دقیق عددی رئوس (قیمت، اندیس کندل، تاریخ، نقش و حذف/افزودن راس)
29. `AnalysisConfidenceWidget.tsx` — نمایشگر بصری امتیازدهی سه‌گانه غیرقابل جبران (`Validity / Idealness / Confidence`)
30. `WaveConfirmationReportModal.tsx` — مدال گزارش تاییدیه موج و چک‌لیست شرایط شکست/تکمیل
31. `InlineConfirmationReportPanel.tsx` — نسخه درون‌خطی گزارش تاییدیه موج برای مشاهده سریع

### گروه ه — درخت فراکتال، پروجکشن، PRZ و الگوهای تخصصی جلسات ۱ تا ۱۹ (۱۵ کامپوننت)
32. `FractalTree.tsx` — نمایشگر ساختار سلسله‌مراتبی درخت فراکتال
33. `InteractiveElliottTree.tsx` — درخت فراکتال تعاملی پیشرفته با هاور هماهنگ با نمودار و دریل‌داون یک‌کلیکی
34. `TargetProjectionPanel.tsx` — پنل تارگت‌های قیمتی، تارگت‌های زمانی فیبوناچی و نسبت‌های اکستنشن
35. `ConfluenceZonesWidget.tsx` — نمایشگر نواحی همگرایی قیمتی (PRZ) با امتیاز تراکم
36. `AnglePenetrationWidget.tsx` — تحلیل زاویه حرکت موج و اعتبار نفوذ به خطوط روند `0-2` و `2-4`
37. `EntryStrategyPanel.tsx` — پنل استراتژی ورود جلسه ۱۱ (مناطق طلایی `61.8%/78.6%`، تفکیک W2/A، ورود ۱ یا ۲ پله‌ای)
38. `FlatPatternPanel.tsx` — بازرس تخصصی ۸ زیرگونه فلت و بازگشایی گره (جلسات ۱۲–۱۳)
39. `FlatSidebarVisualizer.tsx` — نمایشگر مینیاتوری شماتیک زیرگونه فلت در سایدبار
40. `TrianglePatternInspector.tsx` — بازرس تخصصی مثلث همگرا/واگرا، بزرگ‌ترین موج و مثلث پایانی موج ۵ (جلسات ۱۴–۱۵)
41. `ComplexPatternInspector.tsx` — بازرس تخصصی الگوهای ترکیبی `W-X-Y` و `W-X-Y-XX-Z` و ۹ ترکیب مجاز (جلسات ۱۶–۱۷)
42. `BahariSession1819Panel.tsx` — پنل اکستنشن، سطوح چهارگانه TMV، شکست موج ۵ و ویژگی‌های رفتاری امواج (جلسات ۱۸–۱۹)
43. `AllPatternsEvaluationMatrix.tsx` — ماتریس مقایسه هم‌زمان کل ۱۵ خانواده الگو روی داده‌های فعلی
44. `UnifiedPatternDetectionSummary.tsx` — خلاصه یکپارچه تشخیص الگوهای هم‌سو و رقیب
45. `PatternPriorityIndicator.tsx` — نشانگر رتبه اولویت ساختاری (`1..7`) الگوها
46. `PatternValidator.tsx` — کارت اعتبارسنجی سریع الگوی انتخاب‌شده

### گروه و — پنجره ممیزی مستقل، قوانین و هشدارها (۱۲ کامپوننت)
47. `AuditWorkspaceContext.tsx` — کانتکست مستقل مدیریت وضعیت و اسنپ‌شات‌های ممیزی
48. `AuditWorkspaceWindow.tsx` — میز کار مستقل ممیزی جامع
49. `RealtimeScenarioAuditDeck.tsx` — عرشه ممیزی لحظه‌ای تمام سناریوها
50. `AuditStabilityPieCharts.tsx` — نمودارهای دایره‌ای توزیع اعتبار و پایداری سناریوها
51. `AuditHistoryComparePanel.tsx` — پنل ثبت تاریخچه و مقایسه تفاضلی دو اسنپ‌شات ممیزی
52. `AuditInteractiveGuidePanel.tsx` — راهنمای تعاملی چک‌لیست قوانین کاردینال و الگوها
53. `AuditPrintableReportModal.tsx` — خروجی چاپی و PDF گزارش ممیزی
54. `RulesEngineComplianceCard.tsx` — کارت خلاصه انطباق با قوانین سخت و نرم
55. `RuleDiagnosticsPanel.tsx` — جدول جزئیات تک‌تک `RuleAuditResult`ها با نمایش اعمال تلورانس `0.1%`
56. `ExplainabilityPanel.tsx` — توضیح شفاف استدلال ریاضی موتور برای پذیرش یا رد سناریو
57. `SmartRuleAlertWidget.tsx` — هشدارهای هوشمند نقض قانون به همراه طرح اصلاح خودکار با یک کلیک
58. `InvalidationAlertPanel.tsx` — مدیریت هشدارهای نزدیکی یا شکست سطح ابطال (`fei_invalidation_alerts_v1`)
59. `TopDownPipelineAudit.tsx` — نمایشگر مرحله‌به‌مرحله گزارش خط لوله ۱۲ مرحله‌ای بالا به پایین

### گروه ز — هوش مصنوعی و مرکز MCP/مستندات (۷ کامپوننت)
60. `AiForecasterAndChatWorkspace.tsx` — میز کار یکپارچه پیش‌بینی ۶ تایم‌فریمی + چت ایجنتیک گراف ۵ گره‌ای
61. `AiProviderSettingsModal.tsx` — مدال تنظیمات Gemini (مدل، Thinking Level، کلید) و پروفایل‌های OpenAI-Compatible
62. `McpWorkspaceViewer.tsx` — میز کار کاوشگر زنده ۷۲ ابزار، ۱۸ منبع و ۱۸ مهارت MCP + کپی تنظیمات کلاینت
63. `McpSwaggerExplorer.tsx` — کاوشگر تعاملی OpenAPI 3.1 و ارسال درخواست تست به روت‌های REST
64. `McpBatchValidatorPanel.tsx` — ابزار ممیزی و اعتبارسنجی دسته‌ای چندین سناریو از طریق MCP
65. `McpDocsReference.tsx` — مرجع خواندنی کاتالوگ ابزارها، منابع و مهارت‌های MCP
66. `SddAndCodeViewer.tsx` — نمایشگر داخلی مستندات مشخصات و ساختار پروژه

---

## ۲. جدول میانبرهای صفحه‌کلید و تعاملات سریع

| میانبر / تعامل | محدوده | عملکرد دقیق |
| :--- | :--- | :--- |
| `Ctrl + K` / `Cmd + K` | سراسری | باز/بسته کردن پالت فرمان سریع `ProCommandPalette` |
| `Alt + E` | سراسری | بازکردن فوری مرکز خروجی/ورودی سناریوها و تصاویر (`ScenarioExportImportModal`) |
| `Escape` | مدال‌ها / پاپ‌اوورها / ابزار رسم | بستن مدال یا Lightbox فعال، یا خروج از حالت رسم ابزار و بازگشت به `SELECT` |
| `Click < 4px` روی لگ در نمودار | `ChartStudio` | دریل‌داون تک‌کلیک به تایم‌فریم پایین‌تر برای همان لگ |
| `Drag > 4px` روی راس در نمودار | `ChartStudio` (`EDIT`) | جابه‌جایی راس با محور Y فریز‌شده، آهنربای کندل و بررسی زنده قوانین کاردینال |
| `Hover` روی سناریو یا گره درخت | سایدبار / درخت فراکتال | فعال‌سازی فیلتر `#elliott-wave-glow` و انیمیشن `.fei-wave-trace` روی نمودار |
| `Wheel / Pinch` روی نمودار | `ChartStudio` | بزرگ‌نمایی و کوچک‌نمایی روان محور زمان و جابه‌جایی پنجره دید |
