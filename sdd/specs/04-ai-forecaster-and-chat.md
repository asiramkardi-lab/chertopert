# مشخصات پیش‌بینی هوشمند مولتی‌تایم‌فریم و چت ایجنتیک (Subsystem 04)

این سند معماری کامل میز کار هوش مصنوعی (`AiForecasterAndChatWorkspace.tsx`)، موتور پیش‌بینی مولتی‌تایم‌فریم، گراف ۵ گره‌ای چت ایجنتیک با ابزارهای MCP، پروتکل همگام‌سازی ویزارد و مدیریت چندارائه‌دهنده‌ای مدل‌های زبانی را مستند می‌کند.

---

## ۱. اصل منبع واحد نماد در تب هوش مصنوعی

مطابق اصل **`INV-07`**، تب هوش مصنوعی هیچ سلکتور نماد جداگانه‌ای ندارد. نماد فعال همیشه مستقیماً از `activeAsset` در هدر سراسری (`MarketSymbolSelector`) دریافت می‌شود و هرگونه تغییر نماد در هدر، پیش‌بینی مولتی‌تایم‌فریم و زمینه چت را هم‌زمان هماهنگ می‌کند.

---

## ۲. موتور پیش‌بینی مولتی‌تایم‌فریم (`src/server/multiTfForecastEngine.ts`)

روت مرتبط: **`POST /api/ai/forecast`**

### فرآیند محاسبه اجماع (Consensus Pipeline)
1. دریافت کندل‌های تمام تایم‌فریم‌های مجاز نماد فعال (با رعایت محدودیت `TSE_IRAN` و `COMMODITY`).
2. اجرای خودکار آشکارساز پیوت، موتور قوانین الیوت (`RulesEngine`)، پروجکشن فیبوناچی/PRZ/TMV و شاخص قدرت روند روی هر تایم‌فریم به شکل جداگانه.
3. تولید سطر تحلیلی `TimeframeForecastRowDto` برای هر تایم‌فریم شامل:
   - الگوی برتر (`topPattern`)، جهت (`BULLISH`/`BEARISH`)، فاز فعلی موج (مثلاً «میانه موج ۳ صعودی» یا «انتهای موج C اصلاحی»)
   - امتیازهای سه‌گانه (`validityScore`, `idealnessScore`, `confidenceScore`)
   - سطوح کلیدی `entryZone`، `invalidationPrice` و `targets`
4. ترکیب وزن‌دار تایم‌فریم‌های بالاتر و پایین‌تر برای تولید `MultiTimeframeConsensusDto`:
   - **سیگنال معاملاتی ۷ حالته (`TradeActionSignal`):**
     - `STRONG_BUY` | `BUY` | `LEAN_BUY` | `NEUTRAL` | `LEAN_SELL` | `SELL` | `STRONG_SELL`
   - **درصد هم‌راستایی تایم‌فریم‌ها (`alignmentScore`: `0..100`)**
   - **برنامه معاملاتی تجمیعی:** محدوده ورود پیشنهادی، حد ضرر ابطال، اهداف قیمتی ۱ و ۲ و نسبت ریسک به ریوارد (R/R).

---

## ۳. گراف ۵ گره‌ای چت ایجنتیک (`src/server/elliottAgentGraph.ts`)

روت مرتبط: **`POST /api/ai/chat`**

چت‌بات هوش مصنوعی به صورت یک **ایجنت تحلیلی ساختاریافته (ReAct / LangGraph-style)** با ۵ گره مشخص اجرا می‌شود:

```text
User Message + Active Asset Context + Active Scenarios
        │
        ▼
[1. router_node]         ← تشخیص قصد کاربر (تحلیل ماکرو، ممیزی قانون، پیش‌بینی، کنترل ویزارد، پرسش مفهومی)
        │
        ▼
[2. skill_loader_node]   ← بارگذاری خودکار مهارت مرتبط از ۱۸ مهارت MCP (`fei://skills/{skillId}`)
        │
        ▼
[3. react_reason_node] ◄──┐ استدلال مرحله‌ای LLM (Gemini یا OpenAI-Compatible) و تصمیم برای فراخوانی ابزار
        │                 │
        ▼                 │ (حلقه تکرار تا جمع‌آوری شواهد کافی)
[4. mcp_tool_node] ───────┘ اجرای زنده ابزار از کاتالوگ ۷۲ ابزار MCP روی داده‌های واقعی نماد فعال
        │
        ▼
[5. synthesizer_node]    ← تدوین پاسخ نهایی فارسی ساختاریافته + استخراج فرمان‌های اختیاری ویزارد
```

### تله‌متری اجرایی مدل Langfuse (`LangfuseSpanDto`)
در هر پاسخ `AiChatApiResponse`، آرایه کامل `spans: LangfuseSpanDto[]` و `toolCalls: AgentToolCallDto[]` برگردانده می‌شود تا کاربر بتواند به صورت شفاف ببیند ایجنت کدام مهارت را بارگذاری کرده، کدام ابزارهای MCP را با چه ورودی اجرا نموده و هر گره چند میلی‌ثانیه زمان برده است.

---

## ۴. پروتکل همگام‌سازی خودکار AI با ویزارد (`src/engine/aiWizardSyncEngine.ts`)

چت ایجنتیک می‌تواند علاوه بر پاسخ متنی، یک یا چند رویداد `AiWizardSyncEvent` صادر کند که در ویزارد (و در Popover هدر ویزارد) ثبت و اجرا می‌شوند:

| فرمان (`AiWizardCommandType`) | عملکرد دقیق روی میز کار ویزارد / استودیو |
| :--- | :--- |
| `FULL_AUTOPILOT` | اجرای کامل و پشت‌سرهم گام‌های ۱ تا ۳ ویزارد از انتخاب تایم‌فریم و کف تا تولید سناریو و ساخت درخت فراکتال |
| `SET_TIMEFRAMES` | فعال/غیرفعال‌سازی یا تنظیم تایم‌فریم‌های منتخب تحلیل |
| `SET_BOTTOM` | تنظیم کف ماکرو مبنا روی پیوت یا کندل مشخص‌شده |
| `GENERATE_MACRO` | اجرای مجدد موتور کشف سناریوهای ماکرو روی تایم‌فریم بالا |
| `PRUNE_INVALID` | حذف گروهی سناریوهای نامعتبر (`isValid === false`) |
| `DRILL_SUBWAVES` | اجرای دریل‌داون و ساخت ریزامواج روی لگ مشخص‌شده |
| `SELECT_SCENARIO` | فعال‌سازی یک سناریوی خاص به عنوان سناریوی اصلی روی نمودار |
| `JUMP_STEP` | انتقال مستقیم ویزارد به گام `1`، `2` یا `3` |

---

## ۵. مدیریت ارائه‌دهندگان هوش مصنوعی (`AiProviderSettingsModal.tsx` و `aiProviderSettingsStorage.ts`)

تنظیمات در کلید `fei_ai_provider_settings_v1` ذخیره شده و از طریق `GET /api/ai/capabilities` قابلیت‌های سرور استعلام می‌شود.

### الف) ارائه‌دهنده پیش‌فرض: Google Gemini (`src/server/geminiClient.ts`)
- استفاده از SDK رسمی `@google/genai`.
- **مدل پیش‌فرض:** `gemini-4-hydrogen` (قابل انتخاب از فهرست مدل‌های مجاز در مدال تنظیمات).
- **سطح تفکر (`geminiThinkingLevel`):** `LOW` | `MEDIUM` (پیش‌فرض) | `HIGH`.
- **مدیریت کلید API:** در حالت پیش‌فرض از `GEMINI_API_KEY` سمت سرور استفاده می‌شود؛ کاربر در صورت تمایل می‌تواند کلید اختصاصی خود را وارد کرده و با دکمه **تست اتصال زنده (`POST /api/ai/gemini/test`)** سلامت آن را بررسی کند.

### ب) ارائه‌دهنده جایگزین: OpenAI-Compatible (`src/server/openaiCompatibleClient.ts`)
کاربر می‌تواند تعداد نامحدودی پروفایل (`OpenAiCompatibleProfile`) بسازد، نام‌گذاری کند و بین آن‌ها سوییچ کند. **۶ Preset آماده** در `OPENAI_PROVIDER_PRESETS` تعبیه شده است:

| Preset ID | نام ارائه‌دهنده | آدرس پایه (`baseUrl`) | مدل پیشنهادی | نیاز به API Key |
| :--- | :--- | :--- | :--- | :---: |
| `openai` | OpenAI | `https://api.openai.com/v1` | `gpt-4o` | بله |
| `openrouter` | OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` | بله |
| `deepseek` | DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | بله |
| `groq` | Groq Cloud | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` | بله |
| `avalai` | AvalAI | `https://api.avalai.ir/v1` | `gpt-4o-mini` | بله |
| `ollama` | Ollama (محلی) | `http://localhost:11434/v1` | `qwen2.5:14b` | خیر |

- **واکشی خودکار مدل‌ها (`POST /api/ai/openai/models`):** دریافت لیست مدل‌های در دسترس از Endpoint `/models` ارائه‌دهنده انتخاب‌شده.
- **پروب تست زنده (`POST /api/ai/openai/test`):** ارسال درخواست آزمایشی کوتاه و نمایش تاخیر (Latency) و تایید سلامت مدل.
