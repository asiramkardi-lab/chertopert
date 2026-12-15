# مشخصات بک‌اند Express، پروتکل MCP (۷۲ ابزار) و مجموعه تست‌ها (Subsystem 06)

این سند مرجع کامل تمام **۲۴ روت سرور Express**، کاتالوگ کامل **۷۲ ابزار MCP**، **۱۸ منبع MCP**، **۱۸ مهارت/پرامپت MCP**، تنظیمات اتصال کلاینت‌ها، مستندات OpenAPI/Swagger و فهرست کامل **۳۸ فایل تست خودکار** است.

---

## ۱. مرجع کامل ۲۴ روت سرور Express (`server.ts` روی پورت `3000`)

| # | متد و مسیر | دسته | شرح وظیفه |
| :-: | :--- | :--- | :--- |
| ۱ | `GET /api/health` | سلامت | وضعیت سرور، نسخه و زمان پاسخ |
| ۲ | `GET /api/market/candles` | بازار | دریافت کندل‌های یک نماد و تایم‌فریم (`assetId`, `tf`, `limit`) |
| ۳ | `GET /api/market/multi-tf` | بازار | دریافت هم‌زمان کندل‌های تمام تایم‌فریم‌های مجاز نماد |
| ۴ | `GET /api/market/search` | بازار | جستجوی زنده چندبازاری در Binance، Yahoo Finance و TSETMC |
| ۵ | `GET /api/ai/capabilities` | هوش مصنوعی | اعلام وضعیت کلید سرور Gemini، مدل‌های مجاز و پشتیبانی OpenAI-Compatible |
| ۶ | `POST /api/ai/openai/models` | هوش مصنوعی | دریافت لیست مدل‌های Endpoint انتخاب‌شده OpenAI-Compatible |
| ۷ | `POST /api/ai/openai/test` | هوش مصنوعی | تست اتصال زنده و سنجش تاخیر پروفایل OpenAI-Compatible |
| ۸ | `POST /api/ai/gemini/test` | هوش مصنوعی | تست اتصال زنده مدل Gemini (با کلید سرور یا کلید اختیاری کاربر) |
| ۹ | `POST /api/ai/forecast` | هوش مصنوعی | اجرای موتور پیش‌بینی اجماع ۶ تایم‌فریمی و سیگنال ۷ حالته |
| ۱۰ | `POST /api/ai/chat` | هوش مصنوعی | اجرای گراف ۵ گره‌ای ReAct/LangGraph با ابزارهای MCP و فرمان‌های ویزارد |
| ۱۱ | `POST /mcp` | MCP HTTP | ارسال پیام JSON-RPC در پروتکل MCP 2025-03-26 Streamable HTTP |
| ۱۲ | `GET /mcp` | MCP HTTP | بازکردن کانال SSE برای دریافت اعلان‌های Streamable HTTP |
| ۱۳ | `DELETE /mcp` | MCP HTTP | بستن سشن فعال MCP Streamable HTTP |
| ۱۴ | `GET /api/mcp/manifest` | MCP REST | دریافت مانیفست کامل ۷۲ ابزار، ۱۸ منبع و ۱۸ مهارت با اسکیمای JSON |
| ۱۵ | `POST /api/mcp/execute` | MCP REST | اجرای هر ابزار MCP با ارسال `{ toolName, arguments }` |
| ۱۶ | `POST /api/mcp/tools/:toolName` | MCP REST | اجرای مستقیم یک ابزار مشخص MCP از طریق پارامتر مسیر |
| ۱۷ | `GET /api/mcp/resources` | MCP REST | دریافت فهرست تمام ۱۸ منبع و URI Templateهای MCP |
| ۱۸ | `POST /api/mcp/resources/read` | MCP REST | خواندن محتوای یک URI منبع (`{ uri: "fei://..." }`) |
| ۱۹ | `GET /api/mcp/prompts` | MCP REST | دریافت فهرست تمام ۱۸ مهارت/پرامپت تخصصی MCP |
| ۲۰ | `POST /api/mcp/prompts/:promptName` | MCP REST | رندر کردن متن کامل یک مهارت/پرامپت با آرگومان‌های ورودی |
| ۲۱ | `GET /api/openapi.json` | مستندات | خروجی زنده و خودکار مشخصات OpenAPI 3.1.0 از کل API و ابزارهای MCP |
| ۲۲ | `GET /api/swagger` | مستندات | رابط تعاملی Swagger UI برای تست مستقیم روت‌ها |
| ۲۳ | `GET /api/docs` | مستندات | نام مستعار Swagger UI |
| ۲۴ | `GET *` | SPA Fallback | سرو کردن `index.html` در حالت پروداکشن برای مسیرهای کلاینت |

---

## ۲. مشخصات سرور MCP (`src/mcp/catalog.ts` و `mcp-server.ts`)

- **نام سرور:** `fractal-elliott-intelligence`
- **نسخه پروتکل:** `2.0.0` (استاندارد `Model Context Protocol 2025-03-26`)
- **حالت‌های انتقال (Transports):**
  1. **Streamable HTTP:** آدرس `http://localhost:3000/mcp`
  2. **Stdio CLI:** دستور `npx tsx mcp-server.ts` (آماده اتصال به Claude Desktop، Cursor و Windsurf از طریق خروجی آماده `buildMcpClientConfigs`)

---

## ۳. کاتالوگ کامل ۷۲ ابزار MCP (در ۷ دامنه تخصصی)

### دامنه ۱ — داده‌های بازار (`MARKET_DATA` — ۷ ابزار)
1. `market_list_presets`
2. `market_search_assets`
3. `market_get_candles`
4. `market_get_multi_tf`
5. `market_generate_fractal_candles`
6. `market_normalize_symbol`
7. `market_aggregate_and_adjust`

### دامنه ۲ — اندیکاتورها، پیوت‌ها و اعتبارسنجی داده (`INDICATORS_PIVOTS` — ۱۲ ابزار)
8. `data_validate_ohlcv_preflight`
9. `pivot_calculate_atr_and_swings`
10. `pivot_find_lows_and_bottom`
11. `indicator_compute_suite`
12. `trend_classify_regime_and_strength`
13. `chart_scale_and_tv_mapping`
14. `chart_compute_sma_ema`
15. `chart_compute_bollinger_bands`
16. `chart_compute_rsi`
17. `chart_compute_macd`
18. `chart_compute_vwap`
19. `chart_convert_heikin_ashi`

### دامنه ۳ — قوانین کاردینال، تلورانس ۰.۱٪ و ممیزی (`RULES_TOLERANCE` — ۱۹ ابزار)
20. `tolerance_evaluate_cardinal_rules`
21. `tolerance_guard_vertex_edit`
22. `rules_validate_structure`
23. `rules_evaluate_all_patterns`
24. `rules_generate_candidates_and_fixes`
25. `rules_audit_smart_alerts`
26. `rules_validate_specialized_filters`
27. `rules_batch_audit_and_export`
28. `tolerance_check_wave2_retracement`
29. `tolerance_check_wave3_not_shortest`
30. `tolerance_check_wave4_overlap`
31. `tolerance_check_zigzag_wave_b`
32. `tolerance_check_flat_wave_b`
33. `tolerance_guard_manual_vertex_edit`
34. `scenario_audit_batch_invalidity`
35. `audit_snapshot_build`
36. `audit_snapshots_compare`
37. `invalidation_alert_evaluate`
38. `audit_smart_autofix_plan`
*(به همراه ابزار تکمیلی `rules_inspect_wave3_shortest` در رجیستری بازرسی دقیق موج ۳)*

### دامنه ۴ — موتورهای ۱۵ خانواده الگو (`PATTERN_ENGINES` — ۱۴ ابزار)
39. `pattern_diagonal_analyze`
40. `pattern_zigzag_analyze`
41. `pattern_entry_strategy_analyze`
42. `pattern_flat_analyze`
43. `pattern_triangle_analyze`
44. `pattern_complex_analyze`
45. `pattern_extension_tmv_analyze`
46. `pattern_characteristics_analyze`
47. `triangle_market_indecision_eval`
48. `triangle_largest_wave_classify`
49. `triangle_trendline_credibility`
50. `triangle_wave5_ending_eval`
51. `complex_credibility_eval`
52. `complex_market_end_restriction`

### دامنه ۵ — پروجکشن، فیبوناچی، PRZ و هندسه (`PROJECTIONS_GEOMETRY` — ۵ ابزار)
53. `projection_project_scenario`
54. `projection_fibonacci_tools_and_time`
55. `projection_confluence_zones`
56. `projection_angle_penetration`
57. `extension_tmv_quick_calculator`

### دامنه ۶ — فراکتال، درخت، رسم و تم (`FRACTAL_WORKSPACE` — ۸ ابزار)
58. `fractal_evaluate_boundaries_and_degrees`
59. `fractal_refine_and_check_consistency`
60. `fractal_sync_hierarchy`
61. `fractal_build_complete_tree`
62. `drawing_pattern_tools_and_ratios`
63. `workspace_theme_and_draft_utils`
64. `drawing_compute_ratio_annotations`
65. `drawing_adapt_pattern_transition`

### دامنه ۷ — جریان‌های کار سرتاسری (`E2E_WORKFLOWS` — ۷ ابزار)
66. `e2e_run_top_down_pipeline`
67. `e2e_wizard_step1_setup`
68. `e2e_wizard_step2_macro_discovery`
69. `e2e_wizard_step3_fractal_tree`
70. `e2e_analyze_asset_from_scratch`
71. `e2e_evaluate_and_repair_changes`
72. `e2e_full_trade_setup_brief`

---

## ۴. کاتالوگ کامل ۱۸ منبع MCP (`fei://...` Resources)

1. `fei://registry/manifest` — مانیفست کل سرور
2. `fei://docs/concepts` — مفاهیم بنیادین امواج الیوت و فراکتال
3. `fei://docs/product-specs` — مشخصات محصول و جریان‌های کار
4. `fei://docs/disambiguations` — رفع ابهام‌های پرتکرار در موج‌شماری
5. `fei://docs/sessions/{sessionId}` — محتوای ساختاریافته هر یک از جلسات ۱ تا ۱۹
6. `fei://catalog/assets` — فهرست نمادهای پیش‌فرض و قوانین بازارها
7. `fei://catalog/patterns` — فهرست ۱۵ خانواده الگو و زیرساختارها
8. `fei://catalog/timeframes` — قواعد تایم‌فریم‌ها و کفایت کندل
9. `fei://catalog/degrees` — درجات فراکتالی و محدودیت ۴ درجه TSE
10. `fei://catalog/fibonacci-tools` — نسبت‌های فیبوناچی قیمت و زمان
11. `fei://catalog/draw-templates` — قالب‌های ۱۱ ابزار الگویی و رسم از صفر
12. `fei://catalog/themes` — متادیتای ۵ تم آماده نمودار
13. `fei://skills/{skillId}` — دستورالعمل تخصصی هر یک از ۱۸ مهارت
14. `fei://rules/tolerance-layer` — مستند کامل لایه تلورانس `0.1%`
15. `fei://reference/extension-tmv` — فرمول‌های TMV و اکستنشن جلسه ۱۸
16. `fei://reference/drawing-tools` — راهنمای ابزارهای رسم نمودار
17. `fei://reference/angle-and-confluence` — مرجع PRZ و زاویه نفوذ
18. `fei://docs/audit-workspace-guide` — راهنمای کامل پنجره ممیزی مستقل

---

## ۵. کاتالوگ کامل ۱۸ مهارت / پرامپت MCP (`Prompts / Skills`)

1. `skill_full_top_down_analysis`
2. `skill_wizard_step1_boundaries`
3. `skill_wizard_step2_macro_scenarios`
4. `skill_wizard_step3_fractal_tree`
5. `skill_separate_audit_and_repair`
6. `skill_cardinal_rule_audit`
7. `skill_diagonal_pattern_expert`
8. `skill_corrective_patterns_master`
9. `skill_extension_and_failure5`
10. `skill_tmv_prz_trade_setup`
11. `skill_tse_iran_stock_specialist`
12. `skill_multi_tf_sync_architect`
13. `skill_tolerance_boundary_audit`
14. `skill_pattern_conversion_wizard`
15. `skill_tmv_extension_forecast`
16. `skill_batch_scenario_cleanup`
17. `skill_indicator_confluence_scan`
18. `skill_heikin_ashi_trend_filter`

---

## ۶. فهرست کامل ۳۸ فایل تست خودکار (`tests/`)

تمامی تست‌ها با دستور `npx vitest run` قابل اجرا هستند:

| دسته | فایل‌های تست (`tests/`) |
| :--- | :--- |
| **قوانین کاردینال و هسته الیوت (۶)** | `cardinalRules.test.ts`, `rulesEngine.test.ts`, `bahariWave3Audit.test.ts`, `bahariExpectedPath.test.ts`, `unifiedPatternDetection.test.ts`, `alternativeScenariosAndAlignment.test.ts` |
| **جلسات ۹ تا ۱۹ و الگوهای تخصصی (۱۰)** | `session9AndSync.test.ts`, `session11Entry.test.ts`, `session12Flat.test.ts`, `session13FlatAdvanced.test.ts`, `session14Triangle.test.ts`, `session15TriangleAdvanced.test.ts`, `session16Complex.test.ts`, `session17ComplexAdvanced.test.ts`, `session18ExtensionTmv.test.ts`, `session19Characteristics.test.ts` |
| **فراکتال، خط لوله و همگام‌سازی (۵)** | `topDownPipeline.test.ts`, `correctiveAndFractalTree.test.ts`, `fractalSyncAndBahariStrictRules.test.ts`, `fractalHighlightMatching.test.ts`, `lowTimeframeSubwaves.test.ts` |
| **داده بازار، ابزار چارت و ذخیره‌سازی (۶)** | `marketDataApis.test.ts`, `marketDataAndChartAccuracy.test.ts`, `tradingViewTools.test.ts`, `patternDrawingTools.test.ts`, `draftCacheEviction.test.ts`, `overlayPersistenceAndTheme.test.ts` |
| **ممیزی، هشدارها، آرشیو و عملیات گروهی (۵)** | `auditHistoryAndCompare.test.ts`, `invalidationAlertEngine.test.ts`, `scenarioBatchUtils.test.ts`, `scenarioArchive.test.ts`, `waveConfirmationAndSequentialScenarios.test.ts` |
| **هوش مصنوعی، MCP و OpenAPI (۵)** | `aiForecasterAndAgent.test.ts`, `mcpEndpointsAndAudit.test.ts`, `mcpFullCoverage.test.ts`, `mcpSamplePayloads.test.ts`, `mcpSwaggerAndComplexTriangle.test.ts` |
| **تست Smoke کامپوننت‌های React (۱)** | `components_smoke.test.tsx` |
