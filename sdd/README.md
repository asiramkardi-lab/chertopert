# مستندات جامع مهندسی و طراحی — روش Spec-Driven Development (SDD)

**نام اپلیکیشن:** Fractal Elliott Intelligence (FEI)  
**نسخه مبنا (Phase 1 Baseline):** `v1.0.0` (اتمام کامل فاز ۱ — هسته موج‌شماری الیوت، استودیوی نمودار، ویزارد، ممیزی مستقل، هوش مصنوعی و آرشیو تصویری)  
**پشته فناوری:** React 19 + TypeScript 5.8 + Vite 6 + Tailwind CSS v4 + Express 4 + Vitest 4 + MCP 2025-03-26  

---

## ۱. هدف و فلسفه پوشه `/sdd`

این پوشه **منبع واحد حقیقت (Single Source of Truth)** برای تمامی مشخصات کارکردی، قوانین ریاضی، معماری فنی، مدل‌های داده، قراردادهای API/MCP، جزئیات رابط کاربری و استانداردهای تست در پروژه **Fractal Elliott Intelligence** است.  
تمامی فایل‌ها بر پایه روش‌شناسی **Spec-Driven Development (SDD)** نگاشته شده‌اند تا:
1. هر مهندس یا ایجنت هوش مصنوعی بتواند بدون ابهام، رفتار دقیق هر ماژول، آستانه عددی، قانون الیوتی و تعامل UI را مطالعه و بازتولید کند.
2. پیش از شروع هر قابلیت جدید در فاز ۲ و نسخه‌های بعدی، ابتدا سند مشخصات (`spec.md` و فایل تخصصی مرتبط)، مدل داده (`data-model.md`) و فهرست کارها (`tasks.md`) به‌روزرسانی شده و سپس پیاده‌سازی انجام شود.
3. از انحراف معماری، تکرار منطق، نقض قوانین کاردینال الیوت یا افت کیفیت UI/UX جلوگیری شود.

---

## ۲. آمار کلی کدبیس در نسخه `v1.0.0`

| لایه / زیرسیستم | مسیر اصلی | تعداد فایل | توضیح خلاصه |
| :--- | :--- | :---: | :--- |
| موتورهای محاسباتی و قوانین | `src/engine/` | **۲۷** | پیوت، قوانین الیوت، ۱۵ الگو، تلورانس ۰.۱٪، فیبوناچی/PRZ/TMV، فراکتال، ابزار رسم، رندر Snapshot و آرشیو ZIP/JSON |
| کامپوننت‌های رابط کاربری | `src/components/` | **۶۶** | ۵ میز کار، نمودار تعاملی، پنل‌های ممیزی و الگو، ویزارد ۳ مرحله‌ای، هوش مصنوعی، مدال‌های Export/Import و Command Palette |
| سرویس‌های سمت سرور | `src/server/` + `server.ts` | **۶** | پراکسی زنده بازار (Binance/Yahoo/TSETMC)، پیش‌بینی مولتی‌تایم‌فریم، گراف ایجنت چت، کلاینت‌های Gemini و OpenAI-Compatible |
| زیرساخت MCP و OpenAPI | `src/mcp/` + `mcp-server.ts` | **۵+** | **۷۲ ابزار** (۷ دامنه)، **۱۸ منبع** (`fei://...`)، **۱۸ مهارت**، خروجی OpenAPI 3.1 و Swagger UI |
| سرویس داده و کاتالوگ دانش | `src/data/` | **۳** | سرویس کش داده بازار، مولد فراکتالی پیوسته (Fallback) و کاتالوگ قوانین جلسات ۱ تا ۱۹ |
| قراردادهای تایپ TypeScript | `src/types/` | **۲** | `elliott.ts` (۱۱۹۵ خط) و `aiForecast.ts` (۳۰۳ خط) |
| مجموعه تست‌های خودکار | `tests/` | **۳۸** | تست واحد موتورها، قوانین جلسات ۱ تا ۱۹، API بازار، MCP کامل، آرشیو تصویری و تست Smoke کامپوننت‌ها |

---

## ۳. نقشه فایل‌های مستندات SDD

### الف) اسناد هسته (Core SDD Documents)

| فایل | نقش در SDD | محتوای کلیدی |
| :--- | :--- | :--- |
| [`constitution.md`](./constitution.md) | قانون اساسی و خطوط قرمز | ۲۸ اصل غیرقابل نقض (`INV-01..INV-28`) شامل قوانین ریاضی الیوت، تلورانس ۰.۱٪، حاکمیت State، امنیت، دو-تمه، تایپوگرافی و ضدالگوها |
| [`spec.md`](./spec.md) | مشخصات کارکردی و رفتاری | ۲۴ نیازمندی کارکردی (`FR-01..FR-24`)، ۱۲ نیازمندی غیرکارکردی (`NFR-01..NFR-12`)، جریان‌های کاربری ۵ میز کار و ۳۰ معیار پذیرش (`AC-01..AC-30`) |
| [`plan.md`](./plan.md) | معماری فنی و طراحی سیستم | دیاگرام کلان فول‌استک، نقشه کامل پوشه‌ها، توپولوژی State در `App.tsx`، مدیریت کش و هیدراتاسیون، استراتژی خطا و الگوی توسعه فاز ۲ |
| [`data-model.md`](./data-model.md) | فرهنگ کامل مدل داده | تمام Interfaceها و Enumهای `elliott.ts`، `aiForecast.ts`، اسکیمای `FeiScenarioArchiveV2` و رجیستری کامل ۱۰ کلید `localStorage` |
| [`tasks.md`](./tasks.md) | دفترچه کارها و نقشه فاز ۲ | فهرست کامل تسک‌های تکمیل‌شده فاز ۱ (`v1.0.0`) با ارجاع به کد و تست + قالب استاندارد تعریف کارهای فاز ۲ |

### ب) مشخصات عمیق زیرسیستم‌ها (`specs/`)

| فایل | زیرسیستم | سرفصل‌های عمیق |
| :--- | :--- | :--- |
| [`specs/01-elliott-rules-and-engines.md`](./specs/01-elliott-rules-and-engines.md) | موتورهای الیوت و ریاضیات | تشریح هر ۲۷ موتور، قوانین ۱ تا ۳، تلورانس ۰.۱٪، جزئیات ۱۵ خانواده الگو و جلسات ۱ تا ۱۹، امتیازدهی سه‌گانه، PRZ/TMV، همگام‌سازی فراکتالی، خط لوله ۱۲ مرحله‌ای |
| [`specs/02-market-data-and-symbols.md`](./specs/02-market-data-and-symbols.md) | داده بازار و نمادها | پراکسی زنده Binance/Yahoo/TSETMC، تعدیل سود بورس، محدودیت تایم‌فریم و ۴ درجه TSE، مولد فراکتالی پیوسته و انتخابگر سراسری `MarketSymbolSelector` |
| [`specs/03-ui-ux-and-workspaces.md`](./specs/03-ui-ux-and-workspaces.md) | رابط کاربری و ۵ میز کار | هدر ۳ ناحیه‌ای و Compact، ویزارد ۳ مرحله‌ای، سایدبار ۴ مرحله‌ای، پنل داک ۶ چیدمانه، استودیوی نمودار (`ChartStudio`، ابزارها، اندیکاتورها، تم‌ها، آهنربا، Glow)، ممیزی مستقل و تایپوگرافی |
| [`specs/04-ai-forecaster-and-chat.md`](./specs/04-ai-forecaster-and-chat.md) | هوش مصنوعی و ایجنت چت | موتور پیش‌بینی مولتی‌تایم‌فریم و ۷ سیگنال معاملاتی، گراف ۵ گره‌ای ReAct/LangGraph، تله‌متری Langfuse، پروتکل ۸ فرمان ویزارد و تنظیمات Gemini/OpenAI-Compatible |
| [`specs/05-export-import-and-snapshots.md`](./specs/05-export-import-and-snapshots.md) | خروجی/ورودی و رندر تصاویر | رندرر Canvas 2D با ابعاد `1440×810` و SVG Fallback، ساختار بسته ZIP و JSON نسخه ۲، تبدیل نسخه‌های قدیمی و Merge هوشمند، UX مدال Export/Import و Lightbox |
| [`specs/06-backend-mcp-and-testing.md`](./specs/06-backend-mcp-and-testing.md) | بک‌اند، MCP و تست‌ها | مرجع هر ۲۴ روت Express، لیست کامل ۷۲ ابزار MCP، ۱۸ منبع، ۱۸ مهارت، اتصال Streamable HTTP/Stdio، OpenAPI/Swagger و فهرست ۳۸ مجموعه تست |
| [`specs/07-components-and-shortcuts-catalog.md`](./specs/07-components-and-shortcuts-catalog.md) | کاتالوگ ۶۶ کامپوننت و میانبرها | فهرست کامل تمام ۶۶ فایل `src/components/` با وظیفه و تعاملات + جدول کامل میانبرهای صفحه‌کلید و رویدادهای سراسری |
| [`specs/08-devops-docker-and-cicd.md`](./specs/08-devops-docker-and-cicd.md) | Docker، Compose و CI/CD | معماری ۶ مرحله‌ای `Dockerfile`، سرویس‌های امن `docker-compose.yml`، خط لوله GitHub Actions، اسکن Trivy/Hadolint و Dependabot |

---

## ۴. راهنمای سریع مطالعه بر اساس نقش

- **اگر معمار یا مهندس جدید هستید:** `constitution.md` → `plan.md` → `data-model.md` → `specs/01` تا `specs/07`.
- **اگر قصد افزودن الگوی جدید الیوتی یا تغییر قوانین را دارید:** `constitution.md` (`INV-01..INV-09`) → `specs/01-elliott-rules-and-engines.md` → `data-model.md`.
- **اگر قصد طراحی یا تغییر UI/UX را دارید:** `constitution.md` (`INV-19..INV-28`) → `specs/03-ui-ux-and-workspaces.md` → `specs/07-components-and-shortcuts-catalog.md`.
- **اگر قصد اتصال کلاینت MCP یا ساخت ایجنت بیرونی دارید:** `specs/06-backend-mcp-and-testing.md` → `specs/04-ai-forecaster-and-chat.md`.

---

## ۵. دستورات کلیدی توسعه، بررسی و انتشار

```bash
# اجرای محیط توسعه فول‌استک (Express + Vite روی پورت 3000)
npm run dev

# بررسی تایپ‌های TypeScript (بدون تولید فایل)
npm run lint

# ساخت نسخه پروداکشن کلاینت (Vite Build)
npm run build

# اجرای نسخه پروداکشن سرور
npm run start

# اجرای کامل ۳۸ مجموعه تست خودکار (Vitest)
npx vitest run

# اجرای مستقل سرور MCP روی حالت Stdio (برای Claude Desktop / Cursor)
npx tsx mcp-server.ts
```
