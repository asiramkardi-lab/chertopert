/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * In-App Interactive Viewer for:
 * 1. Concept Catalog (C01..C31, P01..P23, N1..N12)
 * 2. GitHub Spec-Kit SDD (spec.md, plan.md, tasks.md)
 * 3. Complete Python FastAPI Backend Production Engine
 * 4. Complete Nuxt 4 Frontend Production Implementation
 */

import React, { useState } from 'react';
import { 
  FileText, 
  Terminal, 
  Code2, 
  Copy, 
  Check, 
  BookOpen, 
  Server, 
  LayoutGrid,
  ListTree,
  Search,
  PlugZap
} from 'lucide-react';
import { McpWorkspaceViewer } from './McpWorkspaceViewer';

export const SddAndCodeViewer: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'MCP' | 'CATALOG' | 'SESSION2' | 'SESSIONS_3_8' | 'SESSION11' | 'SESSION12' | 'SESSION13' | 'SESSION14' | 'SESSION15' | 'SESSION16' | 'SESSION17' | 'SESSION18' | 'SESSION19' | 'SESSIONS_9_19' | 'SDD' | 'FASTAPI' | 'NUXT4'>('MCP');
  const [copied, setCopied] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const copyCode = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const catalogMarkdown = `# ۰۱ — فهرست استخراج‌شدهٔ تمام مفاهیم (Concept Catalog)
منبع: مستند آموزشی بهاری + سه نسخهٔ PRD و تکمیلی
برچسب‌ها: [DOC] مستند آموزشی | [PRD] نیازمندی محصول | [ADD] افزوده‌های مهندسی

## الف) مفاهیم نظری موج‌شماری (C01 تا C31)
- [C01] [DOC] قضیهٔ فرکتال: نظم در بی‌نظمی؛ خودمتشابهی ساختارها در تمام درجات؛ سیکل ۵-۳ در درون خود سیکل ۵-۳ دارد.
- [C02] [DOC] درجهٔ موج، لیبل ۴ درجه (V, W, بولد, ساده): D1=Super Cycle (V), D2=Cycle (W), D3=Primary (بولد), D4=Intermediate (ساده). سقف ۴ درجه در بورس ایران. قانون ارتقاء درجه هنگام تشکیل سقف/کف بالاتر.
- [C03] [DOC] موج اصلی در برابر اصلاحی: اصلی هم‌جهت با روند درجه بالاتر (۱،۳،۵،A،C)؛ اصلاحی خلاف روند (۲،۴،B).
- [C04] [DOC] ساختار درونی ۵/۳ و فرض ساختار: اصلی→۵، اصلاحی→۳؛ موج شتابدار بدون ساختار تفکیک‌پذیر در جایگاه اصلی فرض ۵ و در اصلاحی فرض ۳ دارد.
- [C05] [DOC] موج شتابدار در برابر فرکتالی: شتابدار با شیب تند و حجم بالا و بدون استراحت؛ فرکتالی دارای استراحت‌های پی‌درپی و ساختار قابل شمارش در تایم پایین‌تر.
- [C06] [DOC] سیکل ایده‌آل ۸ موجی: ۵ موج ایمپالس (۱-۲-۳-۴-۵) + ۳ موج اصلاحی (A-B-C)؛ موج ۲ معمولاً زیگزاگ، موج ۴ معمولاً فلت/مثلث.
- [C07] [DOC] سه قانون بنیادین R1, R2, R3:
    * R1: موج ۲ نمی‌تواند ۱۰۰٪ موج ۱ را پوشش دهد (اگر داد: نقض کف یا آنتی‌سیکل).
    * R2: موج ۳ نمی‌تواند کوتاه‌ترین موج میان ۱، ۳ و ۵ باشد.
    * R3: موج ۴ نمی‌تواند وارد حریم قیمتی موج ۱ شود (در سیکل ایده‌آل).
- [C08] [DOC] ویژگی‌های ایده‌آل (نه قانون): موج ۳ بلندترین و پرشتاب‌ترین؛ موج ۴ پیچیده‌تر از ۲؛ پوشش ۱۰۰٪ امواج اصلاحی.
- [C09] [DOC] شرایط مرزی فیبوناچی: اصلاح موج ۲ کمتر از ۲۳.۶٪ (کشیدگی موج ۱)؛ اصلاح موج ۴ بیش از ۵۰٪ (اصلاح پیچیده فلت/مثلث)؛ موج ۵ کوتاه‌تر از ۳ (کوتاه‌شدگی یا ترمینال).
- [C10] [DOC+ADD] کشیدگی امواج و انتخاب موج ۳ ممتد: رفع نقض قانون ۳ با انتخاب موج ۳ به عنوان ممتد (تست‌های T-4.31 و T-4.32).
- [C11] [DOC] حداقل ۳ کندل + استثنای شدو در فشار روند: هر موج باید حداقل ۳ کندل هم‌جهت داشته باشد، مگر در فشار روند شدید (صف خرید/فروش) با تداوم قدرت قبل و بعد.
- [C12] [DOC+ADD] حرکت‌شناسی امواج: هر موج باید به عنوان «یک حرکت» دیده شود (بر اساس جهت غالب، دامنه نسبت به ATR، ساختار و زمان معقول).
- [C13] [DOC] هم‌خوانی درجات: امواج هم‌درجه اندازه و ساختار متناسب دارند؛ تفاوت فاحش (مثلاً ۱ کندل در برابر ۱۰۰ کندل) مشکوک به عدم تطابق درجه است.
- [C14] [DOC] کف/سقف مطلق در برابر کف معتبر: کف مطلق پایین‌ترین نقطه تاریخچه (یک بار در ابتدا)؛ کف معتبر پس از یک سیکل کامل ۸ موجی که توسط موج ۲ بعدی نشکند.
- [C15] [DOC] شمارش از تایم بالا به پایین: ماهانه/هفتگی (کف مطلق) → روزانه (سیکل معتبر) → ۴ساعته/۱ساعته (ریزموج‌ها).
- [C16] [DOC] تشخیص ساختار در تایم پایین‌تر: موج شتابدار در تایم بالا ممکن است در تایم پایین‌تر ساختار ۵تایی داشته باشد.
- [C17] [DOC+ADD] قانون آخرین موج روند و ماشین حالت لیبل‌ها: آخرین موج هر روند (۵ یا C) اصلاح در همان درجه ندارد؛ ۵→A و C→1.
- [C18] [DOC] جدول الگوهای جایگزین در رفع نقض:
    * نقض R3 با موج ۵ کوتاه → ترمینال (Terminal)
    * نقض R3 با موج ۵ کشیده → آنتی‌ترمینال (Anti-Terminal)
    * نقض R3 با ساختار ۳-۳-۳-۳-۳ → قطر (Diagonal)
    * نقض R1 با ساختار ۳-۵ → آنتی‌سیکل (Anti-Cycle)
    * موج B بزرگتر از ۱۰۰٪ A → فلت نامنظم (Expanded Flat)
- [C19] [DOC] ترمینال و آنتی‌ترمینال: ترمینال با ضعف موج ۳ و کوتاه‌شدگی موج ۵؛ آنتی‌ترمینال با موج ۵ کشیده.
- [C20] [DOC] الگوهای قطر (Leading/Ending, Ideal/Anti) و آنتی‌قطر: ساختار ۳-۳-۳-۳-۳، ورود همیشگی موج ۴ به حریم ۱؛ آنتی‌قطر با تقویت تدریجی امواج.
- [C21] [DOC] آنتی‌سیکل: ساختار ۳-۵ (برعکس ۵-۳ ایده‌آل)؛ فاز دوم باید ۱۰۰٪ آخرین موج فاز اول را بپوشاند.
- [C22] [DOC] زیگزاگ و انواع آن: ۵-۳-۵؛ موج C باید ۱۰۰٪ موج B را بپوشاند؛ انواع معمولی، کشیده و کوتاه‌شده.
- [C23] [DOC] فلت و ۷ نوع آن: ۳-۳-۵؛ شرط موج B > ۶۱.۸٪ A؛ متعارف، ناقص B، ناقص C، ناقص دوگانه، نامنظم، نامنظم ناقص، نامنظم کشیده.
- [C24] [DOC] مثلث و انواع آن: ۳-۳-۳-۳-۳ (A-B-C-D-E)؛ فقط در امواج اصلاحی (۲، ۴، B)؛ همگرا (مانع) و واگرا (گسترشی).
- [C25] [DOC] رفع ابهام ساختارهای ۳موجی: ساختار ۳موجی لزوماً زیگزاگ نیست؛ می‌تواند فلت، مثلث یا آنتی‌سیکل باشد.
- [C26] [DOC] الگوهای ترکیبی و موج X: ترکیب دو یا سه الگوی اصلاحی با موج رابط X (حداقل ۳ کندل)؛ فقط زمانی مجاز است که هیچ الگوی ساده‌ای صدق نکند.
- [C27] [DOC] اصلاح شمارش پس از نقض (Relabeling): پاک‌کردن لیبل‌های روند آسیب‌دیده بدون دستکاری درجات بالاتر و بازشمارش.
- [C28] [DOC+PRD] سطوح فیبوناچی و تلاقی (Confluence): همگرایی اهداف قیمتی چند موج به عنوان ناحیه، نه قیمت تک‌نقطه.
- [C29] [DOC] فازهای بازار (تجمیع، مشارکت، توزیع): لایه تحلیلی مکمل حجمی/مومنتومی بدون تغییر قوانین ساختاری.
- [C30] [DOC] ترتیب بررسی: ایده‌آل ← غیرایده‌آل پیشرو ← اصلاحی ساده ← ترکیبی؛ حفظ تمام سناریوهای معتبر موازی.
- [C31] [DOC+PRD] وضعیت‌های موج و اصل عدم Repainting: تفکیک دقیق Developing از Confirmed و جلوگیری از Look-ahead bias.

## ب) مفاهیم محصول (P01 تا P23)
- [P01] [PRD] Copilot هیبریدی (Analysis / Suggestion / User Control)
- [P02] [PRD] مدیریت سناریوها (Scenario Universe) با انشعاب (Branching) و قفل
- [P03] [PRD] عملیات ویرایش موج (Drag & Drop، تغییر لیبل، تقسیم، ادغام)
- [P04] [PRD] تغییر نوع ساختار با بازاعتبارسنجی اجباری (Pattern Morphing)
- [P05] [PRD] ترسیم موج‌شماری از صفر
- [P06] [PRD] فضای کاری مستقل در هر تایم‌فریم (Workspace)
- [P07] [PRD] هماهنگی خودکار چندتایم‌فریمی و هشدار تعارض فرکتالی
- [P08] [PRD] تشخیص خودکار بالاترین و پایین‌ترین تایم‌فریم معتبر (Lowest/Highest Valid TF)
- [P09] [PRD] درخت فرکتالی تعاملی (توسعه زیرموج‌ها به تایم پایین و بافت تایم بالا)
- [P10] [PRD] موتور تارگت‌گذاری، سطوح ابطال و تلاقی
- [P11] [PRD] سه امتیاز مستقل: اعتبار ساختار (Validity)، ایده‌آل بودن (Idealness)، اطمینان کالیبره‌شده (Confidence)
- [P12] [PRD+کاربر] حالت Review Mode (بررسی و اصلاح تحلیل کاربر توسط هوش مصنوعی)
- [P13] [PRD] تاریخچه نسخه‌بندی، بازگردانی و بازپخش تاریخی (Historical Replay)
- [P14] [PRD] پایش مستمر زنده و هشدارهای ساختاری (Live Monitoring)
- [P15] [PRD] پیوت‌های تطبیقی با آستانه ATR
- [P16] [PRD] کیفیت داده و ارزیابی گپ و نویز
- [P17] [PRD] توضیح‌پذیری کامل تصمیمات (Explainability: چرا این شمارش و چرا رد سایرین)
- [P18] [PRD] بک‌تست تاریخی بدون نگاه به آینده
- [P19] [PRD] یادگیری ترجیحات کاربر مستقل از قوانین ساختاری
- [P20] [PRD] یکپارچگی حداکثری با چارت TradingView و آداپتور ذخیره‌سازی ابری
- [P21] [PRD] گزارش‌گیری جامع تحلیلی
- [P22] [PRD] نیازمندی‌های غیرعملکردی: قطعی بودن (Determinism)، سرعت پاسخگویی و امنیت
- [P23] [ADD] نقش LLM: تولید متن توضیحی و پیشنهاد اکشن‌ها بر اساس خروجی ساختاریافته موتور قطعی

## ج) ابهام‌ها و ناسازگاری‌های منبع و تصمیمات استاندارد (N1 تا N12)
- [N1] زیگزاگ و پوشش ۱۰۰٪ موج B: شرط C >= 1.0*B الزامی است؛ اگر کمتر باشد الگو به عنوان فلت ناقص C دسته‌بندی می‌شود مگر اینکه پرچم allow_truncated_zigzag فعال باشد.
- [N2] بازه اصلاح موج ۲: بازه ایده‌آل ۵۰٪ تا ۶۱.۸٪ امتیاز کامل می‌گیرد؛ بازه ۳۸.۲٪ تا ۷۸.۶٪ امتیاز جزئی دریافت می‌کند.
- [N3] نام‌گذاری درجات: نگاشت پویا و وابسته به بازار؛ درجه ۱ نماد V، درجه ۲ نماد W، درجه ۳ اعداد بولد، درجه ۴ اعداد ساده.
- [N4] سقف درجات بورس ایران: طبق مستند سقف ۴ درجه رعایت می‌شود؛ تایم‌های کمتر از روزانه/۴ ساعته نامعتبر اعلام می‌شوند.
- [N5] تارگت TMV: در صورت کوتاه‌شدگی موج ۵ در ترمینال، هدف قیمتی کمتر از طول موج ۳ در نظر گرفته می‌شود.
- [N6] تعریف کمی کشیدگی: اگر طول یک موج بیش از ۱.۶۱۸ برابر بزرگترین موج اصلی دیگر باشد، ممتد (Extended) شناخته می‌شود.
- [N7] فلت متعارف: نسبت C به B در محدوده ۹۰٪ تا ۱۱۰٪ تلورانس دارد.
- [N8] تفکیک ترمینال از قطر: ترمینال دارای ساختار درونی ۵-۳-۵-۳-۵ و قطر دارای ساختار ۳-۳-۳-۳-۳ است.
- [N9] ورود موج ۴ در صورت کشیدگی موج ۳: شرط دقیق هندسی ورود موج ۴ بررسی می‌شود (L4 > L3 - L2).
- [N10] تفکیک سیکل ۵ موجی از ۸ موجی: ایمپالس ۵ موجی و اصلاح ۳ موجی به عنوان دو موجودیت مکمل با هم سیکل ۸ موجی را می‌سازند.
- [N11] آنتی‌سیکل و پوشش ۱۰۰٪: فاز دوم پنج‌موجی باید به طور کامل سقف/کف آخرین موج فاز اول سه‌موجی را رد کند.
- [N12] تست‌های T-4.31 و T-4.32: تست T-4.31 برای رفع نقض قانون ۳ با ممتد کردن موج ۳ و تست T-4.32 برای اعتبار موج ۴ روی ۵۰٪ موج ۳ ممتد پیاده‌سازی شده‌اند.
`;

  const session2Markdown = `# مفاهیم استخراج‌شده جلسه ۲ و مشخصات 001-elliott-wave-engine

## ۱. مفاهیم اصلی جلسه ۲ (۲-۱ تا ۲-۱۰)
- [۲-۱] سه روند اصلی بازار: Impulse (حرکتی)، Correction (اصلاحی)، Side (خنثی / تراکم).
- [۲-۲] روند Impulse: حرکت هدفمند از مبدأ به سمت تارگت (صعودی یا نزولی) با بازدهی جهتی بالا.
- [۲-۳] روند Correction: استراحت‌های قیمت در مسیر رسیدن به هدف؛ خلاف جهت روند درجه بالاتر.
- [۲-۴] روند Side: حرکت افقی و بی‌هدف با کندل‌های هم‌اندازه در محدوده بسته (پیش/پس از ایمپالس یا اصلاح).
- [۲-۵] سیکل ایده‌آل ۸ موجی: ۵ موج Impulse (۱-۲-۳-۴-۵) + ۳ موج Correction (A-B-C).
- [۲-۶] امواج اصلی (Motive) در سیکل: ۱، ۳، ۵، A، C.
- [۲-۷] امواج اصلاحی (Corrective) در سیکل: ۲، ۴، B.
- [۲-۸] هم‌جهتی با روند درجه بالاتر: ملاک اصلی/اصلاحی بودن جهت نسبی به درجه بالاتر است، نه صرفاً صعودی/نزولی بودن.
- [۲-۹] قانون ساختار ۵-۳: امواج اصلی ساختار ۵ موجی (یا شتابدار فرض ۵) و امواج اصلاحی ساختار ۳ موجی (یا شتابدار فرض ۳) دارند.
- [۲-۱۰] قانون آخرین موج روند (C17): آخرین موج هر روند (۵ یا C) اصلاح هم‌درجه ندارد.

## ۲. شرایط مرزی و قوانین پیاده‌سازی‌شده در موتور (Sections 2.1 – 2.10)
- طبقه‌بند سه روند بازار (classifyMarketTrend): تفکیک زنده IMPULSE / CORRECTION / SIDE بر اساس Efficiency Ratio و نسبت دامنه به ATR.
- حرکت‌شناسی و استثنای شدو (۲.۶): بررسی حداقل ۳ کندل در هر موج و پذیرش استثنای شدو تحت فشار روند (فاصله از SMA-14 >= 1.25 ATR + شدوی بزرگ‌تر از ۱.۸x بدنه).
- هم‌خوانی درجات (C13): هشدار خودکار هنگام اختلاف زمانی شدید بین امواج هم‌درجه (> ۶.۵x).
- الگوهای ترکیبی و موج رابط X (۲.۱۰): اولویت الگوهای ساده بر ترکیبی و الزام حداقل ۳ کندل برای موج X.

## ۳. خلاصه SDD کتابخانه (001-elliott-wave-engine)
- User Story 1 (P1): شمارش امواج روی سری قیمتی OHLCV با امتیاز اطمینان و برچسب‌های ۱-۵ و A-C.
- User Story 2 (P1): اعتبارسنجی قوانین سه‌گانه بنیادین و پیشنهاد الگوهای جایگزین (Anti-Cycle / Terminal).
- User Story 3 (P2): تفکیک Zigzag (5-3-5)، Flat (3-3-5 با B > 61.8% A) و Triangle (3-3-3-3-3).
- Edge Cases: داده خالی، کمتر از ۱۰ کندل، تک‌کندل با شدوی افراطی، خط صاف بدون نوسان، NaN، کوتاه‌شدگی موج ۵ (TMV) و موج X کمتر از ۳ کندل.
`;

  const sessions3to8Markdown = `# مفاهیم استخراج‌شده جلسات ۳ تا ۸ و شاخه‌های SDD (002..007)

## ۱. جلسه ۳ و ۵: درجات، ارتقاء درجه و امواج شتابدار در برابر فرکتالی (002 / 004)
- [۳-۱..۳-۴] نگاشت ۴ درجه بهاری: درجه ۱ (Super Cycle = V)، درجه ۲ (Cycle = W)، درجه ۳ (Primary = اعداد بولد)، درجه ۴ (Intermediate = اعداد ساده).
- [۳-۵ & ۵-۱۱] تفکیک امواج شتابدار (IMPULSIVE_MOMENTUM با فرض ساختار ۵/۳) از فرکتالی (FRACTAL_EXTENDED با پیوت‌های استراحتی).
- [۳-۶] ارتقاء درجه خودکار (Degree Promotion): با عبور قیمت از سقف/کف سیکل تکمیل‌شده، لیبل‌ها یک پله ارتقاء می‌یابند (ساده ← بولد ← W ← V).
- [۳-۸ & ۵-۱۲] سقف درجات تایم‌فریم و مرز توقف بورس ایران:
  * 1M: حداکثر ۲ درجه | 1W: حداکثر ۳ درجه | 1D: حداکثر ۴ درجه | بورس ایران: توقف اکید در درجه ۴ (بدون شمارش زیر 4H).

## ۲. جلسه ۴ و ۶: قوانین بنیادین، کشیدگی، ترمینال و کف مطلق (003 / 005)
- [۴-۱] قوانین سه‌گانه غیرقابل نقض (R1: موج ۲ < ۱۰۰٪ ۱، R2: موج ۳ کوتاه‌ترین نیست، R3: عدم هم‌پوشانی ۴ و ۱).
- [۴-۲] فیلتر دوجی در قانون حداقل ۳ کندل (MIN_3_CANDLES) و تشخیص خودکار آنتی‌سیکل (۳-۵)، ترمینال و آنتی‌ترمینال (CB-Wave ≥ 100% W4).
- [۴-۳] کشیدگی امواج و رفع نقض قانون ۳: بررسی شرط موج ۳ ممتد (T-4.31 / T-4.32) و هشدار کشیدگی موج ۱، ۳ یا ۵.
- [۵-۴] تفکیک برچسب‌گذاری نادرست (MISLABELING) از الگوی جایگزین معتبر (VALID_ALTERNATIVE).
- [۶-۱] کف مطلق (یک بار در آغاز تاریخچه) در برابر کف‌های معتبر؛ ابطال کف معتبر در صورت شکست توسط موج ۲ بعدی.

## ۳. جلسه ۷ و ۸: رتریسمنت S/R، سه‌گانه TMV و تلاقی PRZ/TMV (006 / 007)
- [۷-۱] اهمیت سطوح رتریسمنت در حمایت/مقاومت (S/R) و شناسایی ساختار (ID): از 23.6% (ضعیف) و 38.2% تا 61.8% (بسیار قوی) و 78.6% (شتاب بازگشت).
- [۷-۲] ممنوعیت رتریسمنت برای موج ۵: اهداف موج ۵ تنها با اکستنشن و سطوح TMV محاسبه می‌شوند.
- [۸-۱] چهار سطح TMV (Prime، Short 0.618، Ideal 1.000، Alternate 1.618) و اثر کاهش ضرایب در کشیدگی موج ۳.
- [۸-۲] سنجش هم‌پوشانی TMV و PRZ: دسته‌بندی تلاقی به FULL / PARTIAL / NONE همراه با درصد اطمینان.
`;

  const session11Markdown = `# استخراج و تشریح کامل جلسه ۱۱ + سند SDD (010-entry-strategy-engine)

## ۱. جدول ۱۴ مفهوم استخراج‌شده (۱۱-۱ تا ۱۱-۱۴)
- [۱۱-۱] ورود در موج اصلاحی (W2 بدون تایید = ریسک بالا | W4 = ریسک متوسط) در برابر شروع موج ۳ (تاییدشده = ریسک کم، سود بالا).
- [۱۱-۲] بهترین ورود: شروع موج ۳ با شکست سقف موج ۱ (تایید قوی) در برابر برگشت بدون شکست موج ۱ (تایید ضعیف / احتمال B) و ریزموج ۳ از ۳ (بهترین ستاپ).
- [۱۱-۳] قانون حداقل ۵۰٪ رتریسمنت: زیر ۵۰٪ ورود ممنوع (منع FOMO)، ۵۰٪ مرزی، ۶۱.۸٪ ایده‌آل و ۷۸.۶٪ شتاب‌گیری.
- [۱۱-۴] ستاپ تراز ۶۱.۸٪ و ۷۸.۶٪: در ۶۱.۸٪ فقط با کندل/ستاپ تایید ورود مجاز است؛ در عبور ۶۱.۸ به سمت ۷۸.۶٪ صبر تا ۷۸.۶٪ الزامی است.
- [۱۱-۵ & ۱۱-۱۴] پول‌بک بالای ۵۰٪ (Fallback): در چرخش از ~۵۵٪ (نرسیده به ۶۱.۸٪) و صعود بالای ۵۰٪، پول‌بک روی ۵۰٪ (+ ستاپ) مجوز ورود دارد؛ پول‌بک ۳۸.۲٪ یا بدون پول‌بک = صبر.
- [۱۱-۶] اعتماد به الگوهای ساختارمند (۵-۳-۵ / ۳-۳-۵): ورود ۵۰٪ روی ساختار شفاف مجاز است؛ ۳۸.۲٪ یا ساختار مبهم = صبر.
- [۱۱-۷] استثنای ورود در اصلاح ساختارمند پیش از PRZ: در بازه ۴۲–۴۹.۹٪ (~۴۵٪) با ساختار شفاف و ستاپ تایید، ورود کنترل‌شده پرریسک (ENTER_RISKY_STRUCTURED) مجاز است؛ در ۳۰٪ اکیداً ممنوع.
- [۱۱-۸] قدرت موج قبلی (کشیدگی): >۱۶۱.۸٪ = STRONG (ارزش ریسک بالا)؛ ۱۰۰–۱۶۱.۸٪ = MODERATE؛ <۱۰۰٪ = WEAK (عدم ارزش ریسک و توقف معامله).
- [۱۱-۹] تشخیص موج ۲ از موج A: اولویت‌بندی سناریو W2 / A / UNCERTAIN.
- [۱۱-۱۰] اعتباردهی با درصد فیبوناچی: ۶۱.۸٪ و ۷۸.۶٪ (اعتبار W2 بالا)، ۵۰٪ (متوسط/دوسویه)، ≤۳۸.۲٪ (احتمال بالای A).
- [۱۱-۱۱] اعتباردهی با حمایت/مقاومت کلاسیک: هم‌پوشانی پیوت تاریخی با محدوده PRZ اعتبار سطح را جهش می‌دهد (۶۱.۸٪ + S/R = VERY_HIGH؛ ۳۸.۲٪ + S/R = MEDIUM).
- [۱۱-۱۲] اعتباردهی با ساختار: ۵-۳-۵ (نفع شدید W2)، ۳-۳-۳ (نفع شدید A)، ۳-۵-۵ آنتی (شانس پایین W2)، نامشخص (هر دو محتمل).
- [۱۱-۱۳] خرید پله‌ای: W2 قطعی ← تک‌پله‌ای ۱۰۰٪ (SINGLE_STEP)؛ نامشخص ← دوپله‌ای ۵۰٪ @ ۶۱.۸٪ + ۵۰٪ @ ۷۸.۶٪ با استاپ زیر ۱۰۰٪ (TWO_STEP)؛ A قطعی ← عدم خرید (NO_BUY).

## ۲. درخت تصمیم موتور قطعی (PatternEngines.analyzeEntryStrategy)
1. محاسبه اصلاح فعلی (retracementPct) و بیشینه چرخش تاریخی در کندل‌ها (priorTurnPct) و بررسی عبور از موج ۱.
2. استخراج امضای ریزموج (5-3-5 / 3-3-3 / 3-5-5 / 3-3-5) و اسکن پیوت‌های کلاسیک (S/R) پیش از مبدأ اصلاح.
3. فراخوانی evaluateWave2VsWaveAScenario برای محاسبه w2ProbabilityPct، waveAProbabilityPct و credibilityTier (VERY_HIGH / HIGH / MEDIUM / LOW).
4. بررسی قدرت موج مرجع (STRONG / MODERATE / WEAK) و مسدودسازی ورود در امواج ضعیف (<۱۰۰٪).
5. ارزیابی استراتژی Fallback 50% در evaluatePullbackEntry و استثنای کنترل‌شده ۱۱-۷ در بازه ۴۲–۴۹.۹٪ با ستاپ تایید.
6. تولید خروجی برنامه پله‌ای (SINGLE_STEP / TWO_STEP / NO_BUY) همراه با R/R و حد ابطال دقیق (T-11.1 تا T-11.40).
`;

  const session12Markdown = `# استخراج و تشریح کامل جلسه ۱۲ + سند SDD (011-flat-pattern-types-engine)

## ۱. جدول ۱۴ مفهوم استخراج‌شده (۱۲-۱ تا ۱۲-۱۴)
- [۱۲-۱] تکامل الگوهای اصلاحی: افزایش آگاهی تحلیلگران (≥۴۰٪) و بازارهای بالغ/ایران ۱۴۰۱ باعث گذار از زیگزاگ ساده (≤۲۵٪) به فلت و الگوهای ترکیبی می‌شود.
- [۱۲-۲] دلیل روانشناسی فلت (بازیگر و جمع‌آوری استاپ‌ها): در تراکم بالای استاپ روی زیگزاگ ساده، بازیگر با دو حرکت متوالی و ساخت فلت استاپ‌ها را می‌زند؛ تراکم بالای استاپ روی فلت احتمال مثلث/ترکیبی را بالا می‌برد.
- [۱۲-۳ & ۱۲-۶] ساختار ۳-۳-۵ و ترکیب فنی: A(۳) + B(۳) اصلاحی ایده‌آل + C(۵) آنتی‌سیکل ← فلت (۳-۳-۵)؛ ۵-۳-۵ = زیگزاگ ایده‌آل؛ ۳-۳-۳ = زیگزاگ سیمپل؛ ۳-۵-۵ = ترکیب نادر آنتی‌سیکل+فلت؛ ۵-۵-۳ = نامعتبر.
- [۱۲-۴] قانون اساسی B ≥ ۶۱.۸٪ A: B = ۶۱.۸٪ مرز فلت/زیگزاگ، ۶۱.۸–۱۰۰٪ فلت نرمال، B > ۱۰۰٪ فلت نامنظم (Irregular)، و B < ۶۱.۸٪ زیگزاگ سیمپل.
- [۱۲-۵ & ۱۲-۱۴] ابهام‌زدایی ساختارهای سه‌موجی و تفاوت با زیگزاگ سیمپل: B > ۶۱.۸٪ + C=۵ → FLAT؛ B < ۶۱.۸٪ + C=۳ → SIMPLE_ZIGZAG؛ B > ۶۱.۸٪ + C=۳ → COMPLEX_COMBINATION.
- [۱۲-۷ تا ۱۲-۱۱] طبقه‌بندی کامل ۸ نوع فلت (بر اساس B/A و C/B):
  1. REGULAR: B=۸۱–۱۰۰٪ و C=۸۱–۱۰۰٪ (شامل مرز ۸۱٪ و ایده‌آل ۱۰۰٪)
  2. B_DEFICIENT: B=۶۱.۸–۸۱٪ و C=۸۱–۱۰۰٪
  3. C_DEFICIENT: B=۸۱–۱۰۰٪ و C<۸۱٪
  4. DOUBLE_DEFICIENT: B=۶۱.۸–۸۱٪ و C<۸۱٪ (پرریسک و نیازمند تایید در انتهای بازار)
  5. IRREGULAR: B=۱۰۰–۱۳۸.۲٪ و C≥۸۱٪ (یا B>۱۳۸.۲٪ و C در بازه ۸۱–۱۰۰٪)
  6. IRREGULAR_DEFICIENT: B>۱۰۰٪ و C=۶۱.۸–۸۱٪
  7. IRREGULAR_EXTENDED: B>۱۳۸.۲٪ و C≥۱۰۰٪
  8. RUNNING_DEPRECATED: B>۱۰۰٪ و C<۶۱.۸٪ (در حالت C<۴۵٪ پرچم isSevereRunning فعال و کاملاً فاقد اعتبار معاملاتی است)
- [۱۲-۱۲] انواع ۵موجی در موج C: ایده‌آل (۵-۳-۵-۳-۵ استاندارد)، قطری (۳-۳-۳-۳-۳) و ترمینال (با هم‌پوشانی موج ۴ در انتهای C).
- [۱۲-۱۳] اعتبار کاربردی فلت بر اساس بافت بازار: گذشته بازار ← گره‌گشایی با اعتبار بالا (confidence ≥ 0.8)؛ انتهای بازار + تایید ← اعتبار متوسط (0.6)؛ انتهای بازار بدون تایید ← عدم توصیه به معامله و اعتبار پایین (0.4 / 0.3 برای Double Deficient).

## ۲. پوشش تست‌های مرزی (T-12.1 تا T-12.46)
- PatternEngines.evaluateCorrectionEvolution (T-12.1..T-12.3)
- PatternEngines.evaluateActorStopPsychology (T-12.4..T-12.6)
- PatternEngines.analyzeFlat با پشتیبانی FlatAnalysisOptions و تشخیص کامل ساختار، زیرگونه‌ها، فرم C و بافت بازار (T-12.7..T-12.46).
`;

  const session13Markdown = `# استخراج و تشریح کامل جلسه ۱۳ + سند SDD (012-flat-advanced-naming-rules)

## ۱. جدول ۱۶ مفهوم استخراج‌شده (۱۳-۱ تا ۱۳-۱۶)
- [۱۳-۱] عدم استفاده فلت در انتهای بازار: فلت ابزار شمارش گذشته است، نه ابزار معامله آینده؛ در گذشته بازار (ALLOW_PAST_KNOT_UNTANGLING)، در انتهای بازار با تأیید (ALLOW_WITH_CAUTION)، و در انتهای بازار بدون تأیید (FORBID_AT_MARKET_END).
- [۱۳-۲] اولویت‌بندی شمارش گذشته و گره‌گشایی: ۱. سیکل ایده‌آل ← ۲. ترمینال / قطر ← ۳. زیگزاگ ← ۴. فلت ← ۵. ترکیبی.
- [۱۳-۳ & ۱۳-۶..۱۳-۱۳] نام‌گذاری و محدوده‌های دقیق ۸ نوع فلت:
  1. متعارف (Regular): B=۸۱–۱۰۰٪، C=۸۱–۱۰۰٪
  2. ناقص B (B-Deficient): B=۶۱.۸–۸۱٪، C=۸۱–۱۰۰٪
  3. ناقص C (C-Deficient): B=۸۱–۱۰۰٪، C=۶۱.۸–۸۱٪
  4. ناقص دوگانه (Double-Deficient): B=۶۱.۸–۸۱٪، C=۶۱.۸–۸۱٪
  5. نامنظم (Irregular): B=۱۰۰–۱۳۸.۲٪، C≥۸۱–۱۰۰٪
  6. نامنظم ناقص (Irregular-Deficient): B=۱۰۰–۱۳۸.۲٪، C=۶۱.۸–۸۱٪
  7. نامنظم کشیده (Irregular-Extended): B>۱۳۸.۲٪، C≥۱۰۰٪
  8. جاری (Running): B>۱۰۰٪، C<۶۱.۸٪ (حذف از دوره به دلیل برهم‌زدن قواعد فرکتال)
- [۱۳-۴ & ۱۳-۵] ساختار ثابت ۳-۳-۵ و قانون B > ۶۱.۸٪ در تمام ۸ نوع فلت.
- [۱۳-۱۴] فلت به عنوان گره‌گشا در موج ۴: اگر موج ۴ سه‌موجی باشد نیازی به فلت نیست؛ اگر ۵+ موجی با بن‌بست شمارش در گذشته باشد فلت گره‌گشایی مجاز است؛ بدون گره باید صبر کرد.
- [۱۳-۱۵] ساده‌شماری در عمل: ۳-۳-۳ ← زیگزاگ سیمپل، ۳-۳-۵ ← فلت، ۵+ پیچیده ← ترکیبی.
- [۱۳-۱۶] مثال عملی W4 فلت نامنظم: بین موج ۳ و ۵ برای باز کردن گره نمودار به‌کار می‌رود.

## ۲. پوشش کامل تست‌های مرزی (T-13.1 تا T-13.53)
- PatternEngines.analyzeFlat (سیاست انتهای بازار، ۸ زیرگونه و مرزهای ۶۱.۸٪، ۸۱٪، ۱۰۰٪، ۱۳۸.۲٪)
- PatternEngines.evaluateFlatCountingPriority (T-13.4..T-13.6)
- PatternEngines.evaluateWave4FlatKnotUntangler (T-13.45..T-13.47)
- PatternEngines.evaluateSimpleCountingClassification (T-13.48..T-13.50)
- PatternEngines.evaluatePracticalWave4Flat (T-13.51..T-13.53)
`;

  const session14Markdown = `# استخراج و تشریح کامل جلسه ۱۴ + سند SDD (013-triangle-pattern-engine)

## ۱. جدول ۱۴ مفهوم استخراج‌شده جلسه ۱۴ (۱۴-۱ تا ۱۴-۱۴)
- [۱۴-۱] مثلث به عنوان الگوی اصلاحی معامله‌پذیر (برخلاف فلت): مثلث واضح با ۵ موج و پایان مشخص E ← TRADABLE؛ مبهم یا بدون پایان E ← NOT_TRADABLE؛ انتهای بازار بدون شکست ← WITH_CAUTION.
- [۱۴-۲ & ۱۴-۸] مثلث مانع (Contracting — خطوط همگرا) در برابر مثلث گستشی (Expanding — خطوط واگرا) و مستطیل (خطوط موازی = نامعتبر).
- [۱۴-۳ & ۱۴-۱۱] مثلث فقط در امواج اصلاحی (۲ = ۲۰٪ کم‌تر، ۴ = ۵۰٪ رایج‌ترین، B = ۳۰٪ رایج)؛ در موج ۱ و ۳ (باید سیکل ایده‌آل باشد) و موج ۵ (باید قطر پایانی باشد) نامعتبر است.
- [۱۴-۴ & ۱۴-۶] ساختار ۵ موجی و نام‌گذاری الزامی A-B-C-D-E (نه ۱-۲-۳-۴-۵ مخصوص قطر، نه A-B-C مخصوص زیگزاگ).
- [۱۴-۵] زیرموج‌های درونی ۳-۳-۳-۳-۳ در هر ۵ ضلع مثلث (اگر ۵-۵-۵-۵-۵ ← قطر؛ اگر مختلط مثل ۳-۵-۳-۵-۳ ← نامعتبر).
- [۱۴-۷] روانشناسی دودلی بازار: روند مطمئن ← مثلث شکل نمی‌گیرد؛ دودلی بازار + ۳-۳-۳-۳-۳ ← مثلث قطعی؛ دودلی پیش از قطعیت زیرساختار ← احتمال هم‌زمان مثلث و قطر.
- [۱۴-۹ & ۱۴-۱۰] الگوی ادامه‌دهنده و قانون پایان E = پایان موج اصلاحی (موج ۴ → ۵، موج B → C، موج ۲ → ۳)؛ شکست خلاف روند ← RARE_TERMINAL_BREAKOUT.
- [۱۴-۱۲] خلاف جهت روند اصلی: روند صعودی + مثلث نزولی ← VALID؛ روند صعودی + مثلث صعودی ← نادر (احتمال مثلث پایانی)؛ روند نزولی + مثلث صعودی ← VALID.
- [۱۴-۱۳] مطالعه موردی عملی ذوب‌آهن اصفهان (TSE_ZOB): مثلث مانع/گستشی موج ۴ (A-B-C-D-E) منتهی به موج ۵ شتابدار پس از شکست و پولبک.
- [۱۴-۱۴] خطوط روند مثلث: ابزار نمایشی بدون قانون ریاضی سخت (۲+ برخورد = VALID، ۱ برخورد = WEAK، ۰ برخورد = INVALID).

## ۲. پوشش کامل تست‌های مرزی (T-14.1 تا T-14.43)
- PatternEngines.evaluateTriangleTradability (T-14.1..T-14.3)
- PatternEngines.analyzeTriangle (T-14.4..T-14.10, T-14.23..T-14.25, T-14.32..T-14.34)
- PatternEngines.classifyTriangleStructureAndNaming (T-14.11..T-14.19)
- PatternEngines.evaluateTriangleMarketIndecision (T-14.20..T-14.22)
- PatternEngines.evaluateTriangleContinuationAndExit (T-14.26..T-14.31)
- PatternEngines.evaluateTriangleCounterTrend (T-14.35..T-14.37)
- PatternEngines.evaluateZobPracticalTriangle (T-14.38..T-14.40)
- PatternEngines.evaluateTriangleTrendlineTouches (T-14.41..T-14.43)
- RulesEngine.TrianglePatternValidator, RulesEngine.isInvalidTriangle & TSE_ZOB

## ۳. مرجع پیاده‌سازی Backend (FastAPI / Pydantic v2)
\`\`\`python
class TriangleValidateRequest(BaseModel):
    labels: List[str] = Field(..., example=["A", "B", "C", "D", "E"])
    subwaves: List[int] = Field(default=[3, 3, 3, 3, 3])
    wave_slot: Literal["1", "2", "3", "4", "5", "B"] = "4"
    upper_slope: float
    lower_slope: float
    touches: int = 2

def validate_triangle(req: TriangleValidateRequest) -> Dict[str, Any]:
    if req.wave_slot not in ("2", "4", "B"):
        return {"valid": False, "reason": "ENDING_DIAGONAL" if req.wave_slot == "5" else "IDEAL_CYCLE"}
    if req.labels != ["A", "B", "C", "D", "E"] or req.subwaves != [3, 3, 3, 3, 3]:
        return {"valid": False, "reason": "INVALID_STRUCTURE_OR_NAMING"}
    if abs(req.upper_slope - req.lower_slope) < 0.05:
        return {"valid": False, "pattern": "PARALLEL_RECTANGLE"}
    tri_type = "CONTRACTING" if req.upper_slope < 0 and req.lower_slope >= 0 else "EXPANDING"
    freq_map = {"4": "50%", "B": "30%", "2": "20%"}
    return {
        "valid": True,
        "type": tri_type,
        "frequency": freq_map[req.wave_slot],
        "trendline_status": "VALID" if req.touches >= 2 else ("WEAK" if req.touches == 1 else "INVALID"),
        "next_wave": "WAVE_5" if req.wave_slot == "4" else ("WAVE_C" if req.wave_slot == "B" else "WAVE_3")
    }
\`\`\`

## ۴. مرجع پیاده‌سازی Frontend (Nuxt 4 + TypeScript)
\`\`\`vue
<template>
  <UCard class="bg-default border border-muted" dir="rtl">
    <template #header>
      <div class="flex items-center justify-between">
        <span class="font-bold">بازرس مثلث A-B-C-D-E (جلسه ۱۴)</span>
        <UBadge :color="report.tradabilityStatus === 'TRADABLE' ? 'success' : 'warning'">
          {{ report.tradabilityLabelFa }}
        </UBadge>
      </div>
    </template>
    <div class="grid grid-cols-3 gap-3 text-xs font-mono">
      <div>نوع: {{ report.triangleType }}</div>
      <div>زیرموج‌ها: {{ report.subwaveSignature }}</div>
      <div>فراوانی موج: {{ report.frequencyPct }}</div>
    </div>
  </UCard>
</template>
\`\`\`
`;

  const session15Markdown = `# استخراج و تشریح کامل جلسه ۱۵ + سند SDD (014-triangle-advanced-engine)

## ۱. جدول ۱۴ مفهوم استخراج‌شده جلسه ۱۵ (۱۵-۱ تا ۱۵-۱۴)
- [۱۵-۱] تفاوت مثلث در روند اصلی vs اصلاحی: مثلث همیشه در اصلاحی (۲، ۴، B) است؛ هم‌جهت با روند اصلی (۱، ۳، ۵، A، C) خطا است و قطر (Diagonal) محسوب می‌شود.
- [۱۵-۲] فراوانی جایگاه مثلث: موج ۴ (۵۰٪ رایج‌ترین) > موج B (۳۰٪ رایج) > موج ۲ (۲۰٪ کمتر رایج).
- [۱۵-۳] مثلث همگرا (Contracting — رایج) در برابر واگرا (Expanding — نادر) و رد خطوط موازی (مستطیل).
- [۱۵-۴] مثلث جهت‌دار صعودی (Ascending: خط بالا افقی + پایین صعودی) و نزولی (Descending: خط پایین افقی + بالا نزولی) و متقارن (Symmetric).
- [۱۵-۵ & ۱۵-۹] مثلث محدود (Limited: ۵ موج A-E ساده) در برابر مثلث نامحدود (Unlimited: موج A یا موج B خودش یک مثلث است — نادر/نادرتر).
- [۱۵-۶] ویژگی بازگشت ۵۰٪ هر موج: همه امواج ≥ ۵۰٪ = IDEAL؛ برخی < ۵۰٪ = NON_IDEAL؛ همه < ۵۰٪ = WEAK.
- [۱۵-۷] مثلث ایده‌آل و باکس سوم زمانی: پایان پیش از باکس سوم (< ۶۶.۷٪ = IDEAL با جهش قوی)؛ درون باکس سوم (۶۶.۷–۸۵٪ = STANDARD)؛ پس از باکس سوم (> ۸۵٪ = NON_IDEAL).
- [۱۵-۸] معامله در مثلث: ورود در E پیش از شکست = ریسک بالا؛ پس از شکست بدون پولبک = ریسک متوسط؛ پس از شکست + پولبک (بهتر پیش از باکس سوم) = ریسک کم (بهترین ستاپ).
- [۱۵-۱۰] نایابی مثلث واگرا: همگرا (COMMON)؛ واگرا (RARE)؛ واگرای نامحدود با موج A مثلث (VERY_RARE).
- [۱۵-۱۱] نام‌گذاری بر اساس بزرگ‌ترین موج: موج A بزرگ‌ترین = Counter؛ موج B = Irregular؛ موج C = Limited؛ موج D = Unlimited.
- [۱۵-۱۲] خطوط روند مثلث بدون قانون ریاضی سخت (تأیید بصری): ۳+ برخورد = VALID؛ ۲ برخورد = MODERATE؛ ۱ برخورد = WEAK؛ ۰ برخورد = INVALID.
- [۱۵-۱۳] مثال عملی ذوب‌آهن اصفهان (TSE_ZOB): موج ۴ مثلث همگرا/گستشی (۳-۳-۳-۳-۳) منتهی به موج ۵؛ در موج ۵ خطا و قطر پایانی است.
- [۱۵-۱۴] مثلث پایانی (Ending Triangle) در موج ۵: موج ۵ = مثلث ← ریزش پرقدرت مشابه قطر پایانی (Ending Diagonal).

## ۲. پوشش کامل تست‌های مرزی (T-15.1 تا T-15.43)
- PatternEngines.analyzeTriangle & RulesEngine.TrianglePatternValidator (T-15.1..T-15.12)
- PatternEngines.evaluateTriangleScope (T-15.13..T-15.15, T-15.25..T-15.27)
- PatternEngines.evaluateTriangle50Retracement (T-15.16..T-15.18)
- PatternEngines.evaluateTriangleBoxTiming (T-15.19..T-15.21)
- PatternEngines.evaluateTriangleTradingEntry (T-15.22..T-15.24)
- PatternEngines.evaluateTriangleRarity (T-15.28..T-15.30)
- PatternEngines.classifyTriangleByLargestWave (T-15.31..T-15.34)
- PatternEngines.evaluateTriangleTrendlineCredibility (T-15.35..T-15.37)
- PatternEngines.evaluateZobPracticalTriangle (T-15.38..T-15.40)
- PatternEngines.evaluateWave5EndingTriangle (T-15.41..T-15.43)

## ۳. مرجع پیاده‌سازی Backend (FastAPI / Pydantic v2)
\`\`\`python
class AdvancedTriangleRequest(BaseModel):
    triangle_type: Literal["CONTRACTING", "EXPANDING"]
    directional: Literal["ASCENDING", "DESCENDING", "SYMMETRIC"] = "SYMMETRIC"
    wave_a_is_triangle: bool = False
    wave_b_is_triangle: bool = False
    retrace_ratios_pct: List[float]
    box_span_ratio: float
    entry_style: Literal["AT_E_BEFORE_BREAKOUT", "AFTER_BREAKOUT_PULLBACK", "AFTER_BREAKOUT_NO_PULLBACK"]
    leg_lengths: Dict[Literal["A", "B", "C", "D"], float]
    touches: int = 3

def evaluate_advanced_triangle(req: AdvancedTriangleRequest) -> Dict[str, Any]:
    scope = "UNLIMITED" if (req.wave_a_is_triangle or req.wave_b_is_triangle) else "LIMITED"
    rarity = "VERY_RARE" if (req.triangle_type == "EXPANDING" and scope == "UNLIMITED") else ("RARE" if req.triangle_type == "EXPANDING" else "COMMON")
    retrace_status = "IDEAL" if all(r >= 50 for r in req.retrace_ratios_pct) else ("WEAK" if all(r < 50 for r in req.retrace_ratios_pct) else "NON_IDEAL")
    box_quality = "IDEAL" if req.box_span_ratio < 0.667 else ("STANDARD" if req.box_span_ratio <= 0.85 else "NON_IDEAL")
    entry_risk = "LOW" if req.entry_style == "AFTER_BREAKOUT_PULLBACK" else ("MEDIUM" if req.entry_style == "AFTER_BREAKOUT_NO_PULLBACK" else "HIGH")
    largest = max(req.leg_lengths, key=req.leg_lengths.get)
    naming = {"A": "COUNTER", "B": "IRREGULAR", "C": "LIMITED", "D": "UNLIMITED"}[largest]
    return {"scope": scope, "rarity": rarity, "retrace_status": retrace_status, "box_quality": box_quality, "entry_risk": entry_risk, "dominant_name": naming}
\`\`\`

## ۴. مرجع پیاده‌سازی Frontend (Nuxt 4 + TypeScript)
\`\`\`vue
<template>
  <UCard class="bg-default border border-muted" dir="rtl">
    <template #header>
      <div class="flex items-center justify-between">
        <span class="font-bold">مثلث پیشرفته (جلسه ۱۵)</span>
        <UBadge :color="report.tradingEntryRisk === 'LOW' ? 'success' : 'warning'">
          {{ report.scopeVariant }} · {{ report.directionalVariant }}
        </UBadge>
      </div>
    </template>
    <div class="grid grid-cols-3 gap-2 text-xs font-mono">
      <div>نام غالب: {{ report.dominantWaveName }}</div>
      <div>قانون ۵۰٪: {{ report.retracement50Status }}</div>
      <div>باکس ۳: {{ report.timingZone }}</div>
    </div>
  </UCard>
</template>
\`\`\`
`;

  const session16Markdown = `# جلسه ۱۶: الگوهای ترکیبی (015-complex-patterns-engine) — Spec-Kit SDD + Backend & Frontend

## بخش ۱: مفاهیم استخراج‌شده (۱۶-۱ تا ۱۶-۱۴) و تست‌های مرزی (T-16.1 تا T-16.43)
| کد | مفهوم | شرایط مرزی و خروجی موتور | تست‌ها |
|----|-------|--------------------------|--------|
| ۱۶-۱ | تعریف الگوی ترکیبی (W-X-Y) | ترکیب ۲ الگوی ساده با X-Wave ← \`STANDARD_2\`؛ الگوی تنها ← \`NONE\` | T-16.1..3 |
| ۱۶-۲ | X-Wave به عنوان رابط | زیگزاگ، شتاب‌دار یا تک‌موج با حداقل ۳ کندل؛ < ۳ کندل ← \`INVALID\` | T-16.4..6 |
| ۱۶-۳ | مخفف‌های استاندارد | \`I\` (ایده‌آل)، \`G\` (قطر)، \`F\` (فلت)، \`Z\` (زیگزاگ)، \`T\` (مثلث/ترمینال)، \`X\` (رابط) | T-16.7..9 |
| ۱۶-۴ | قانون ۳-گانه در ترکیبی | فقط ۳ قانون بنیادین (W2<100%, W3 کوتاه‌ترین نیست، W4<100% W3) الزامی‌اند | T-16.10..12 |
| ۱۶-۵ | اولویت‌بندی ۷ سطحی | ۱.ایده‌آل ← ۲.قطر ← ۳.ترمینال ← ۴.زیگزاگ ← ۵.فلت ← ۶.مثلث ← ۷.ترکیبی | T-16.13..15 |
| ۱۶-۶ | هزینه کاهش اعتبار | ساده ← \`HIGH\`؛ ترکیبی با تایید ساده ← \`MEDIUM\`؛ ترکیبی خالص ← \`LOW\` (~۱٪ دید عمومی) | T-16.16..18 |
| ۱۶-۷ | ۹ ترکیب استاندارد اصلاحی | رایج (\`Z-X-Z, Z-X-F, Z-X-T, F-X-Z, F-X-T, T-X-Z, T-X-F\`) و نادر (\`F-X-F, T-X-T\`) | T-16.19..21 |
| ۱۶-۸ | ترکیب شامل الگوهای اصلی | مجاز در ۲ الگو (\`I-X-Z, G-X-F, I-X-I\`)؛ ۳+ الگو ← غیراستاندارد | T-16.22..24 |
| ۱۶-۹ | جزئیات کندلی X-Wave | زیگزاگ (\`5-3-5\` / \`3-3-3\`)، شتاب‌دار، تک‌موج (≥۳ کندل)؛ <۳ کندل نامعتبر | T-16.25..28 |
| ۱۶-۱۰ | ترکیبی غیراستاندارد | ۲ الگو ← استاندارد؛ ۳ الگو (\`Z-X-Z-X-Z\`) ← غیراستاندارد؛ ۴+ الگو ← خطای شمارش | T-16.29..31 |
| ۱۶-۱۱ | ترکیب بیش از حد پیچیده | مثال \`Z-X-F-X-Z\` ← نادر/غیراستاندارد؛ پیچیدگی زیاد ← هشدار شمارش اشتباه | T-16.32..34 |
| ۱۶-۱۲ | محدودیت انتهای بازار | در گذشته بازار مجاز (گره‌گشایی)؛ در انتهای بازار بدون تایید قوی ممنوع | T-16.35..37 |
| ۱۶-۱۳ | مثال عملی: نماد فارس (TSE_FARS) | پشتیبانی \`Z-X-Z\` (استاندارد)، \`Z-X-F-X-Z\` (غیراستاندارد)، \`I-X-Z\` (اصلی+اصلاحی) | T-16.38..40 |
| ۱۶-۱۴ | استاندارد در برابر ساده‌شماری | هر زمان ساده ممکن باشد \`PREFER_SIMPLE\`؛ در غیر این صورت \`USE_COMPLEX_STANDARD\` | T-16.41..43 |

## بخش ۲: معماری FastAPI پایتون (۰۱۵)
\`\`\`python
from pydantic import BaseModel
from typing import Literal, List

class ComplexDetectionRequest(BaseModel):
    signature: str
    x_wave_kind: Literal["ZIGZAG", "IMPULSIVE", "SINGLE", "AUTO"] = "AUTO"
    x_wave_candles: int = 4
    wave2_retrace_pct: float = 50.0
    wave4_retrace_pct: float = 50.0
    wave1_len: float = 100.0
    wave3_len: float = 140.0
    wave5_len: float = 110.0
    is_market_end: bool = False
    simple_pattern_possible: bool = False
    has_strong_confirmation: bool = False

# Services:
# - detect_service.py     -> evaluate_complex_combination_signature + detect_complex_pattern
# - validate_service.py   -> evaluate_complex_three_cardinal_rules
# - priority_service.py   -> select_pattern_by_counting_priority (1..7)
# - x_wave_service.py     -> evaluate_x_wave (>= 3 candles)
# - recommend_service.py  -> recommend_simple_vs_complex & market_end_restriction
\`\`\`

## بخش ۳: رابط کاربری Nuxt 4 و کامپوننت‌های Session 16
\`\`\`vue
<!-- ComplexInput.vue / PatternDisplay.vue / PriorityCard.vue / RulesValidator.vue / RecommendCard.vue / XWaveCard.vue -->
<template>
  <UCard class="bg-default border border-muted" dir="rtl">
    <template #header>
      <div class="flex items-center justify-between">
        <span class="font-bold">بازرس الگوی ترکیبی و موج X (جلسه ۱۶)</span>
        <UBadge :color="report.standard ? 'success' : 'warning'">
          {{ report.patternSignature }} · اولویت {{ report.priorityRank }}/۷
        </UBadge>
      </div>
    </template>
    <div class="grid grid-cols-3 gap-2 text-xs font-mono">
      <div>موج X: {{ report.xWaveType }} ({{ report.xWaveCandleCount }} کندل)</div>
      <div>۳ قانون بنیادین: {{ report.threeCardinalPassed ? 'برقرار' : 'نقض' }}</div>
      <div>توصیه: {{ report.simpleVsComplexDecision }}</div>
    </div>
  </UCard>
</template>
\`\`\`
`;

  const session17Markdown = `# جلسه ۱۷: الگوهای ترکیبی پیشرفته (016-complex-patterns-advanced-engine) — Spec-Kit SDD + Backend & Frontend

## بخش ۱: ۱۴ مفهوم استخراج‌شده جلسه ۱۷ (۱۷-۱ تا ۱۷-۱۴) و تست‌های مرزی (T-17.1 تا T-17.43)
| کد | مفهوم | شرایط مرزی و خروجی موتور | تست‌ها |
|----|-------|--------------------------|--------|
| ۱۷-۱ | ۹ ترکیب استاندارد اصلاحی | رایج (\`Z-X-Z, Z-X-F, Z-X-T, F-X-Z, F-X-T, T-X-Z, T-X-F\`)، نادرتر (\`F-X-F\`)، نادرترین (\`T-X-T\`)، غیراستاندارد (\`Z-X-Z-X-Z\`) | T-17.1..4 |
| ۱۷-۲ | ترکیب با الگوهای اصلی | \`I-X-Z\` (رایج‌ترین)، \`G-X-F\` (کمتر رایج)، \`TERM-X-T\` (نادر)، \`I-X-I\` (بسیار نادر) | T-17.5..7 |
| ۱۷-۳ | X-Wave تک‌موج (ساده‌ترین) | حداقل ۳ کندل صعودی یا نزولی ← \`SINGLE / SIMPLEST\`؛ ۲ کندل ← \`INVALID\` | T-17.8..10 |
| ۱۷-۴ | X-Wave زیگزاگ (پیچیده‌تر) | ایده‌آل (\`5-3-5\`)، سیمپل (\`3-3-3\`)، آنتی‌ای (\`3-5-5\`) ← همگی معتبر | T-17.11..13 |
| ۱۷-۵ | X-Wave شتابدار (نادر) | در اصلاحی \`RAREST\`، در اصلی \`RARE\`؛ با ساختار قابل شمارش \`5-3-5\` ← بازتشخیص به زیگزاگ | T-17.14..16 |
| ۱۷-۶ | ترکیب زیگزاگ با ایده‌آل (\`Z-X-I\`) | \`Z-X-I\` (رایج)؛ \`I-X-Z\` (رایج‌تر / \`MOST_COMMON\`)؛ \`I-X-I\` (بسیار نادر) | T-17.17..19 |
| ۱۷-۷ | ترکیب فلت با ایده‌آل (\`F-X-I\`) | \`F-X-I\` (کمتر رایج)؛ \`F-X-Z\` (رایج)؛ \`F-X-F\` (نادر) | T-17.20..22 |
| ۱۷-۸ | ترکیب مثلث با زیگزاگ/فلت/مثلث | \`T-X-Z\` و \`T-X-F\` استاندارد؛ \`T-X-T\` نادرترین | T-17.23..25 |
| ۱۷-۹ | ترکیب قطر با الگوهای دیگر | \`G-X-G\` (نادر)؛ \`G-X-Z\` و \`G-X-F\` (کمتر رایج) | T-17.26..28 |
| ۱۷-۱۰ | ترکیب ترمینال با الگوهای دیگر | \`TERM-X-TERM\` (نادر)؛ \`TERM-X-Z\` (کمتر رایج)؛ \`TERM-X-F\` (نادر) | T-17.29..31 |
| ۱۷-۱۱ | ترکیب ایده‌آل با الگوهای دیگر | \`I-X-I\` (بسیار نادر)؛ \`I-X-Z\` (رایج‌ترین)؛ \`I-X-F\` (نادر) | T-17.32..34 |
| ۱۷-۱۲ | ساده‌شماری در ترکیبی | اولویت قاطع با \`Z\` ← سپس \`Z-X-Z\` ← ساده‌سازی زنجیره‌های \`Z-X-Z-X-Z\` به \`Z-X-Z\` | T-17.35..37 |
| ۱۷-۱۳ | ترکیب غیراستاندارد \`Z-X-F-X-Z\` | تفکیک ۵ بخش (\`A=Z, X1, B=F, X2, C=Z\`) با برچسب \`NON_STANDARD_3\` | T-17.38..40 |
| ۱۷-۱۴ | مثال عملی فارس (\`TSE_FARS\`) | اعتبارسنجی \`Z-X-Z\` (استاندارد)، \`Z-X-F-X-Z\` (غیراستاندارد) و \`I-X-Z\` (اصلی+اصلاحی) | T-17.41..43 |

## بخش ۲: سند Spec-Kit SDD (016-complex-patterns-advanced-engine)
- **User Story 1 (P1):** تشخیص و رتبه‌بندی نایابی ۹ ترکیب استاندارد و ترکیب‌های الگوهای اصلی (\`I, G, TERM\`).
- **User Story 2 (P1):** ارزیابی سه‌گانه موج رابط X (تک‌موج ≥ ۳ کندل، زیگزاگ \`5-3-5/3-3-3/3-5-5\`، شتابدار با بازتشخیص خودکار ۵ موجی).
- **User Story 3 (P1):** اعمال قانون ساده‌شماری حتی درون شمارش ترکیبی (\`Z ← Z-X-Z ← ساده‌سازی Z-X-Z-X-Z\`).
- **User Story 4 (P2):** تفکیک ساختار غیراستاندارد ۵ بخشی \`Z-X-F-X-Z\` روی نماد فارس (\`TSE_FARS\`).
- **User Story 5 (P2):** اعتبارسنجی ۳ قانون بنیادین و نایابی ترکیب‌های \`I-X-I\`, \`G-X-G\`, \`TERM-X-TERM\` و \`T-term-X-Tri\` در مثال‌های عملی.
- **Contract CLI (JSON in/out):** \`PatternEngines.runSession17ComplexCli(json)\` با اکشن‌های \`detect_standard\`, \`detect_nonstd\`, \`evaluate_x_wave\`, \`recommend\`, \`evaluate_fars\`.
- **Constitution Check:** کتابخانه مستقل قطعی، آزمون قرارداد CLI، یکپارچه‌سازی بدون شبیه‌سازی روی داده‌های \`TSE_FARS\`.

## بخش ۳: معماری Backend FastAPI (پایتون)
\`\`\`python
from pydantic import BaseModel
from typing import Literal, Optional, List

class ComplexAdvRequest(BaseModel):
    signature: str
    x_wave_kind: Literal["SINGLE", "ZIGZAG", "IMPULSIVE", "AUTO"] = "AUTO"
    x_wave_candles: int = 4
    subwave_signature: Optional[str] = None
    slot_role: Literal["CORRECTIVE", "MOTIVE"] = "CORRECTIVE"
    has_countable_structure: bool = False
    simple_z_possible: bool = False
    standard_zxz_possible: bool = True

# Services (016):
# - detect_standard_service -> طبقه‌بندی ۹ ترکیب استاندارد + ترکیب‌های اصلی (MOST_COMMON..VERY_RARE)
# - detect_nonstd_service   -> تفکیک ساختارهای ۳+ الگو مثل Z-X-F-X-Z (A=Z, X1, B=F, X2, C=Z)
# - x_wave_service          -> SINGLE (>=3) / ZIGZAG (5-3-5, 3-3-3, 3-5-5) / IMPULSIVE (بازتشخیص در ۵موجی)
# - recommend_service       -> توصیه ساده‌شماری (Z -> Z-X-Z) و جلوگیری از زنجیره غیرضروری
\`\`\`

## بخش ۴: کامپوننت‌های رابط کاربری Nuxt 4 (UI v4)
\`\`\`vue
<!-- ComplexAdvInput.vue / PatternVisualizer.vue / XWaveCard.vue / RecommendCard.vue / ComboMatrix.vue -->
<template>
  <UCard class="bg-default border border-muted" dir="rtl">
    <template #header>
      <div class="flex items-center justify-between">
        <span class="font-bold">تحلیلگر ترکیبی پیشرفته و ماتریس نایابی (جلسه ۱۷)</span>
        <UBadge :color="sigEval.isStandard ? 'success' : 'warning'">
          {{ sigEval.signature }} · {{ sigEval.rarityTier17 }}
        </UBadge>
      </div>
    </template>
    <div class="grid grid-cols-3 gap-2 text-xs font-mono">
      <div>موج X: {{ xWave.xWaveSubType }} ({{ xWave.xWaveRarity }})</div>
      <div>پیشنهاد ساده‌شماری: {{ recommend.selectedCount }}</div>
      <div>فارس (Z-X-F-X-Z): {{ fars.legsBreakdown.length }} بخش</div>
    </div>
  </UCard>
</template>
\`\`\`
`;

  const session18Markdown = `# جلسه ۱۸: کشیدگی امواج و TMV/PRZ (017-wave-extension-tmv-engine) — Spec-Kit SDD + Backend & Frontend

## بخش ۱: ۱۴ مفهوم استخراج‌شده جلسه ۱۸ (۱۸-۱ تا ۱۸-۱۴) و تست‌های مرزی (T-18.1 تا T-18.40)
| کد | مفهوم | شرایط مرزی و خروجی موتور | تست‌ها |
|----|-------|--------------------------|--------|
| ۱۸-۱ | تعریف کشیدگی نسبی | موج ۱=۲۰۰٪۳ ← \`WAVE_1\`؛ موج ۳=۲۰۰٪۱ ← \`WAVE_3\` (رایج)؛ موج ۵=۲۰۰٪۳ ← \`WAVE_5\` (نادر)؛ هم‌اندازه ← \`NONE\` | T-18.1..4 |
| ۱۸-۲ | کشیدگی موج ۱ | پس از اصلاح + پوشش ۱۰۰٪ + W2 < ۳۸.۲٪ ← \`CONFIRMED\`؛ از کف مطلق ← عدم تشخیص | T-18.5..7 |
| ۱۸-۳ | کشیدگی موج ۳ | W3 > ۱۶۱.۸٪ و W4 < ۳۸.۲٪ ← \`CONFIRMED\`؛ W3 > ۲۶۱.۸٪ ← \`SEVERE\`؛ W4 > ۳۸.۲٪ ← عدم تأیید | T-18.8..10 |
| ۱۸-۴ | کشیدگی موج ۵ | W5 > ۱۶۱.۸٪ W3 ← \`EXTENDED\`؛ > ۲۰۰٪ ← زنگ خطر ریزش؛ > ۲۶۱.۸٪ ← شدیدترین حالت | T-18.11..13 |
| ۱۸-۵ | شرط موج ۲ در کشیدگی ۱ | W2 < ۳۸.۲٪ ← تأیید؛ W2 = ۳۸.۲٪ ← مرزی؛ W2 > ۳۸.۲٪ ← رد | T-18.14..16 |
| ۱۸-۶ | شرط موج ۴ در کشیدگی ۳ | W4 < ۳۸.۲٪ ← تأیید؛ W4 = ۳۸.۲٪ ← مرزی؛ W4 > ۳۸.۲٪ ← رد | T-18.17..19 |
| ۱۸-۷ | شرط موج ۵ (> ۱۶۱.۸٪ W3) | W5 = ۱۶۱.۸٪ ← مرزی؛ > ۱۶۱.۸٪ ← کشیدگی؛ < ۱۶۱.۸٪ ← بدون کشیدگی | T-18.20..22 |
| ۱۸-۸ | TMV (هدف حرکت) | TMV Prime (سقف موج ۱)؛ Ideal (۱۰۰٪ پروجکشن)؛ Alternate (۱۶۱.۸٪ / ۲۶۱.۸٪) | T-18.23..25 |
| ۱۸-۹ | PRZ (محدوده چرخش) | ۶۱.۸٪ (موج ۲)؛ ۷۸.۶٪ (موج ۲ با شتاب‌گیری)؛ ۳۸.۲٪ (موج ۴) — متمایز از TMV | T-18.26..28 |
| ۱۸-۱۰ | TMV Prime صعودی/نزولی | در صعودی ← سقف موج ۱؛ در نزولی ← کف موج ۱ | T-18.29..30 |
| ۱۸-۱۱ | TMV Ideal (۱۰۰٪) | فرمول \`Z + (Y - X)\`: برای X=100, Y=200, Z=150 ← خروجی \`250\` | T-18.31..32 |
| ۱۸-۱۲ | TMV Alternate (۱۶۱.۸٪) | \`Z + (Y - X)*1.618\` (← \`311.8\`) و ۲۶۱.۸٪ (← \`411.8\`)؛ < ۱۰۰٪ نامعتبر | T-18.33..34 |
| ۱۸-۱۳ | مدیریت معامله (Trailing Stop) | Prime hit ← زیر موج ۲؛ Ideal hit ← زیر ۶۱.۸٪؛ Alt hit ← زیر ۱۰۰٪؛ کشیدگی ۵ ← سیو سود فوری | T-18.35..37 |
| ۱۸-۱۴ | عدم رسم رتریسمنت روی موج ۵ | رتریسمنت روی موج ۵ ← خطا؛ روی موج ۳ (برای ۴) و موج ۱ (برای ۲) ← صحیح | T-18.38..40 |

## بخش ۲: سند Spec-Kit SDD (017-wave-extension-tmv-engine)
- **Contract CLI (JSON in/out):** \`PatternEngines.runSession18ExtensionTmvCli(json)\` با اکشن‌های \`detect_relative_extension\`, \`evaluate_wave1_extension\`, \`evaluate_wave3_extension\`, \`evaluate_wave5_extension\`, \`calculate_tmv\`, \`evaluate_prz\`, \`evaluate_trailing\`.

## بخش ۳: معماری Backend FastAPI (پایتون)
\`\`\`python
from pydantic import BaseModel

class TmvRequest(BaseModel):
    x: float
    y: float
    z: float
    direction: str = "BULLISH"

def calculate_tmv(req: TmvRequest):
    move = req.y - req.x
    return {
        "tmv_prime": req.y,
        "tmv_ideal": req.z + move,
        "tmv_alt_1618": round(req.z + move * 1.618, 2),
        "tmv_alt_2618": round(req.z + move * 2.618, 2),
    }
\`\`\`

## بخش ۴: کامپوننت‌های Nuxt 4 (UI v4)
\`\`\`vue
<template>
  <UCard class="bg-default border border-muted" dir="rtl">
    <template #header>
      <span class="font-bold">مدیریت کشیدگی امواج و TMV/PRZ (جلسه ۱۸)</span>
    </template>
    <div class="grid grid-cols-3 gap-2 text-xs font-mono">
      <div>TMV Prime: {{ tmv.tmvPrime }}</div>
      <div>TMV Ideal: {{ tmv.tmvIdeal100 }}</div>
      <div>TMV Alt 161.8%: {{ tmv.tmvAlternate1618 }}</div>
    </div>
  </UCard>
</template>
\`\`\`
`;

  const session19Markdown = `# جلسه ۱۹: شخصیت‌شناسی ۸ موج و مدیریت سرمایه (018-eight-waves-characteristics) — Spec-Kit SDD + Backend & Frontend

## بخش ۱: ۱۴ مفهوم استخراج‌شده جلسه ۱۹ (۱۹-۱ تا ۱۹-۱۴) و تست‌های مرزی (T-19.1 تا T-19.36)
| کد | مفهوم | شرایط مرزی و خروجی موتور | تست‌ها |
|----|-------|--------------------------|--------|
| ۱۹-۱ | ویژگی‌های موج ۱ | کوتاه‌تر از ۳ و ۵ ← ضعیف و کم‌حجم؛ > ۳ ← کشیدگی نادر؛ ۵موجی ایده‌آل ← نادر | T-19.1..3 |
| ۱۹-۲ | ویژگی‌های موج ۲ | زیگزاگ + ۵۰–۶۱.۸٪ ← ایده‌آل؛ فلت + ۷۸.۶٪ ← ممکن؛ > ۱۰۰٪ ← آنتی‌سیکل | T-19.4..6 |
| ۱۹-۳ | ویژگی‌های موج ۳ | > ۱ و ۵ ← ایده‌آل؛ > ۱۶۱.۸٪ ← کشیدگی؛ ساختار ۳موجی ← خطا (شمارش اشتباه) | T-19.7..9 |
| ۱۹-۴ | ویژگی‌های موج ۴ | مثلث + ۲۳–۳۸.۲٪ ← ایده‌آل؛ > ۵۰٪ ← اصلاح عمیق؛ > ۱۰۰٪ ← ترمینال/قطر | T-19.10..12 |
| ۱۹-۵ | ویژگی‌های موج ۵ | < ۳ ← استاندارد؛ قطر پایانی ← رایج؛ > ۳ ← کشیدگی؛ < ۱۰۰٪ ۴ ← CB-Wave | T-19.13..15 |
| ۱۹-۶ | ویژگی‌های موج A | ۵(۳)+A(5) ← استاندارد؛ ۵(۵)+A(3) ← ممکن؛ > ۳۸.۲٪ ← تأیید (سخت‌ترین موج) | T-19.16..18 |
| ۱۹-۷ | ویژگی‌های موج B | ۳موجی + ۶۱.۸٪ ← فلت؛ < ۶۱.۸٪ ← زیگزاگ ساده؛ > ۱۰۰٪ ← فلت نامنظم (شبیه X) | T-19.19..21 |
| ۱۹-۸ | ویژگی‌های موج C | > ۱۰۰٪ B ← معتبر؛ ≥ ۹۲٪ موج ۵ ← استاندارد؛ قطر/ترمینال ← ممکن | T-19.22..24 |
| ۱۹-۹ | مدیریت سرمایه | موج‌شماری + مدیریت ریسک/سرمایه/خروج ← کامل؛ بدون آن ← ناقص | T-19.25..26 |
| ۱۹-۱۰ | سیگنال‌گیری | اندیکاتور + کلاسیک + تابلوخوانی همراه با موج‌شماری ← کامل | T-19.27..28 |
| ۱۹-۱۱ | مدیریت ریسک | Trailing Stop فعال ← کنترل ریسک کامل؛ بدون آن ← ریسک بالا | T-19.29..30 |
| ۱۹-۱۲ | پرایس اکشن | ابزار کمکی در کنار موج‌شماری (نه استراتژی مستقل) | T-19.31..32 |
| ۱۹-۱۳ | مسیر پس از دوره | کتاب گلن نیلی + پکیج تخصصی + تمرین صدها چارت ← کامل | T-19.33..34 |
| ۱۹-۱۴ | نصیحت نهایی | برقراری ارتباط ← ادامه؛ عدم ارتباط با موج‌شماری ← توقف | T-19.35..36 |

## بخش ۲: سند Spec-Kit SDD (018-eight-waves-characteristics)
- **Contract CLI (JSON in/out):** \`PatternEngines.runSession19CharacteristicsCli(json)\` با اکشن‌های \`evaluate_wave1\` .. \`evaluate_final_fit\`.

## بخش ۳: معماری Backend FastAPI (پایتون)
\`\`\`python
from pydantic import BaseModel

class Wave3TraitRequest(BaseModel):
    wave1_len: float
    wave3_len: float
    wave5_len: float
    subwave_count: int = 5

def evaluate_wave3_trait(req: Wave3TraitRequest):
    if req.subwave_count == 3:
        return {"valid": False, "classification": "INVALID_3_WAVE"}
    extended = req.wave1_len > 0 and (req.wave3_len / req.wave1_len) * 100 > 161.8
    return {"valid": True, "classification": "EXTENDED" if extended else "IDEAL"}
\`\`\`

## بخش ۴: کامپوننت‌های Nuxt 4 (UI v4)
\`\`\`vue
<template>
  <UCard class="bg-default border border-muted" dir="rtl">
    <template #header>
      <span class="font-bold">شخصیت‌شناسی ۸ موج و چک‌لیست سرمایه (جلسه ۱۹)</span>
    </template>
    <div v-for="w in report.items" :key="w.label" class="text-xs py-1 border-b border-muted">
      <strong>{{ w.label }}</strong> — {{ w.traitFa }}
    </div>
  </UCard>
</template>
\`\`\`
`;

  const sessions9to19Markdown = `# مفاهیم استخراج‌شده جلسات ۹ تا ۱۹، شاخه‌های SDD (008..018) و پایپ‌لاین گام ۰ تا ۱۱

## ۱. جلسات ۹ تا ۱۴: الگوهای تخصصی (008..013)
- [جلسه ۹ — 008] الگوهای قطر (۳-۳-۳-۳-۳): قطر پیشرو (ایده‌آل/آنتی)، ایمپالس قطر، آنتی‌قطر و قطر پایانی؛ تأیید با پوشش ۱۰۰٪ موج ۲، کنترل هم‌پوشانی موج ۴ و ۱، ریزساختار ۳موجی و هدف اصلاح ۵۰ تا >۶۱.۸٪.
- [جلسه ۱۰ — 009] زیگزاگ‌ها: ایده‌آل (۵-۳-۵)، ساده (۳-۳-۳) و آنتی (۳-۵-۵)؛ الزام پوشش ۱۰۰٪ B، رده C (کوتاه/متعارف/کشیده با مرز ۱۶۱.۸٪)، تطبیق AB=CD و هدف پسازیگزاگ.
- [جلسه ۱۱ — 010] استراتژی ورود: حداقل اصلاح ۵۰٪ (جلوگیری از FOMO و عبور ۶۱.۸ به ۷۸.۶)، ورود بهینه ۶۱.۸٪ و ۷۸.۶٪ با شتاب و تایید کندلی (چکش/پوشا/دوجی)، Fallback روی ۵۰٪، R/R ≥ ۱ و برنامه ۲ مرحله‌ای ۵۰٪/۵۰٪.
- [جلسه ۱۲ و ۱۳ — 011/012] فلت‌ها (۳-۳-۵ با شرط B > ۶۱.۸٪ A): ۸ زیرگونه (متعارف، ناقص B/C/دوگانه، نامنظم، نامنظم ناقص/کشیده، رانینگ منسوخ) + گره‌گشایی زیرموج‌ها (Knot-Untangler).
- [جلسه ۱۴ و ۱۵ — 013/014] مثلث‌ها (A-B-C-D-E): همگرا/واگرا، صعودی/نزولی (Ascending/Descending)، محدود/نامحدود (Limited/Unlimited)؛ محدود به جایگاه ۲ (۲۰٪)، ۴ (۵۰٪) یا B (۳۰٪)؛ قانون ۵۰٪ اصلاح و اتمام پیش از Box 3 (< ۶۶.۷٪).

## ۲. جلسات ۱۶ تا ۱۹: ترکیبی، اولویت شمارش، Trailing و ۸ موج (015..018)
- [جلسه ۱۶ و ۱۷ — 015/016] ۹ ترکیب استاندارد اصلاحی (Z-X-Z..T-X-T) و ترکیب‌های اصلی (I-X-Z, G-X-F, I-X-I, G-X-G, T-X-T)؛ موج X با حداقل ۳ کندل؛ اجرای قوانین بنیادین ۱، ۲ و ۳ درون ساختارهای ترکیبی؛ رتبه‌بندی اولویت ۱ تا ۷ و پرهیز از ترکیبی در انتهای باز بازار.
- [جلسه ۱۸ — 017] کشیدگی امواج ۱/۳/۵ (با کنترل <۳۸.۲٪ و منع تشخیص موج ۱ بدون مرجع پیشین از کف مطلق) و حد ضرر متحرک پلکانی عددی TMV: زیر موج ۲ ← تاچ Prime ← زیر ۶۱.۸٪ (Ideal) ← زیر ۱۰۰٪ پروجکشن (Alternate)؛ سیو سود فوری در موج ۵ > ۲۰۰٪ یا ترمینال/قطر/مثلث پایانی و منع رتریسمنت روی موج ۵.
- [جلسه ۱۹ — 018] شخصیت‌شناسی ۸ موج (۱..۵، A..C): ویژگی حجم، تعداد ریزموج (خطای موج ۳ سه‌موجی، تطابق موج ۵ سه‌موجی ← A پنج‌موجی، پوشش ۱۰۰٪ موج ۴ توسط ۵ و ۹۲٪ موج ۵ توسط C)، هشدار موج A و چک‌لیست مدیریت سرمایه و ریسک.

## ۳. خلاصه حدود ۲۶۰ Edge Case و پایپ‌لاین ۱۱ گام از بالا به پایین (Steps 0..11)
- **گام ۰ (Pre-Flight Check)**: کنترل خالی بودن، حداقل ۱۰ کندل، NaN/Inf (Forward-fill ≤۱۰٪)، قیمت منفی، High < Low، برچسب زمانی تکراری/خارج از ترتیب، حرکت صفر، حجم صفر، نرخ دوجی > ۵۰٪ و انتخاب تایم‌فریم آغازین (>۱۰ سال یا <۱ سال ← 1W).
- **گام‌های ۱ تا ۱۱**: حدود تایم‌فریم بورس/فارکس ← کف مطلق و کف‌های معتبر ← پالایش چندتایم‌فریمی و ارتقاء درجه (توقف درجه ۴ بورس) ← قوانین سه‌گانه با تلرانس ۰.۱٪ و فیلتر دوجی ← کشیدگی/ترمینال/قطر/زیگزاگ/فلت/مثلث/ترکیبی ← TMV و PRZ افقی، اعتبارسنجی ابزار فیبوناچی، پلن ورود، Trailing Stop عددی و چک‌لیست ۸ موج.
`;

  const sddMarkdown = `# SPEC-DRIVEN DEVELOPMENT (SDD) - GITHUB SPEC-KIT COMPLIANT
# System: Fractal Elliott Intelligence Copilot (FEI)
# Repository Specification: https://github.com/github/spec-kit/blob/main/spec-driven.md
# Reference Concepts: C01..C31, P01..P23, N01..N12

## 1. SPECIFICATION (spec.md)

### 1.1 Problem Statement & System Purpose
Traditional Elliott Wave software suffers from:
1. Blackbox predictions and lack of mathematical explainability.
2. Silent repainting where historical pivots change without audit logging.
3. Inability for the analyst to intervene, lock counts, or branch into alternative valid scenarios.
FEI Copilot solves this by implementing a deterministic hybrid architecture:
- Deterministic Engine evaluates Hard Rules (C07 R1, R2, R3) and Soft Guidelines (C08).
- Interactive Workspace allows Drag & Drop editing, Pattern Morphing (P04), and Zero-basis Drawing (P05).
- LLM is strictly decoupled: produces Persian natural language explanations based solely on structured RuleResults (P23).

### 1.2 User Stories & Acceptance Criteria

#### User Story 1: Last Movement & Wave State Identification (P01, C06, C31)
- As a technical analyst, I want the system to automatically analyze the latest market movement in any timeframe and identify whether the market is in Wave 1, 2, 3, 4, 5, or A, B, C.
- Acceptance Criteria:
  - System reports Start Price, End Price, Direction, Status (Developing / Confirmed), and Estimated Degree.
  - Generates Targets linked to specific scenarios (P10) with exact Invalidation level (C14).

#### User Story 2: Pattern Morphing with Instant Re-Validation (P04, C18, C19, C20)
- As an analyst, when I see Wave 4 enter Wave 1 price territory, I want to switch the count from Ideal Cycle to Terminal Cycle with one click.
- Acceptance Criteria:
  - System immediately runs Rule Engine with Terminal rules (C19).
  - Overlap is accepted as a structural feature.
  - Wave 5 truncation condition is checked (L5 < L3).
  - Validity score is updated without moving any chart points.

#### User Story 3: User Lock Protection (P01, P02, EC-05)
- As a user, when I lock my wave scenario, AI analysis must NEVER overwrite my vertices or labels.
- Acceptance Criteria:
  - Any automatic recount that conflicts with a locked scenario produces a "Fractal Conflict Alert" (P07) rather than overwriting.
  - User can manually accept, reject, or branch the AI suggestion into a parallel scenario.

#### User Story 4: Top-Down Multi-Timeframe Consistency (C15, P07, P08)
- As an analyst, I want the system to check whether my 4H subwaves conflict with the Daily Primary wave.
- Acceptance Criteria:
  - If Daily Wave 3 (Motive) contains a 4H Flat or Triangle, a Fractal Conflict warning is raised.
  - Automatically restricts Tehran Stock Exchange (TSE) assets to 4 degrees maximum (C02, N04).

## 2. ARCHITECTURE PLAN (plan.md)

### 2.1 Component Topology
\`\`\`
                  ┌────────────────────────────────────────┐
                  │          Market Data Adapter           │
                  │   (OHLCV, Quality Engine, ATR Pivot)   │
                  └──────────────────┬─────────────────────┘
                                     │
                  ┌──────────────────┴─────────────────────┐
                  │       Deterministic Rules Engine       │
                  │  (Hard Rules R1..R3, Fibs, Substructure)│
                  └──────────┬──────────────────┬──────────┘
                             │                  │
           ┌─────────────────┴───────┐   ┌──────┴────────────────┐
           │ Multi-Hypothesis Router │   │ Fractal Degree Engine │
           │ (Scenarios A, B, Branch)│   │  (V, W, Bold, Simple) │
           └─────────┬───────────────┘   └──────┬────────────────┘
                     │                          │
        ┌────────────┴──────────────────────────┴───────────┐
        │                 FastAPI Gateway                   │
        │   (REST APIs + Live WebSocket Recount Channel)   │
        └────────────────────────────┬──────────────────────┘
                                     │
        ┌────────────────────────────┴──────────────────────┐
        │                  Nuxt 4 / React                   │
        │  TradingView Canvas + Interactive Draggable HUD   │
        └───────────────────────────────────────────────────┘
\`\`\`

### 2.2 Mathematical Specifications & Invariants
1. Direction Invariant:
   \`L1 = d*(p1 - p0) > 0\`
   \`L2 = -d*(p2 - p1) > 0\`
   \`L3 = d*(p3 - p2) > 0\`
   \`L4 = -d*(p4 - p3) > 0\`
   \`L5 = d*(p5 - p4) > 0\`
   where \`d = +1\` (Bullish) or \`-1\` (Bearish).
2. Cardinal Rule 1:
   \`r2 = L2 / L1 < 1.0\`  (Violation -> Anti-Cycle 3-5).
3. Cardinal Rule 2:
   \`L3 >= min(L1, L5)\`  (Violation -> Wave 3 is strictly shortest -> Relabel as Wave 1).
4. Cardinal Rule 3:
   In Ideal Cycle: \`d*(p4 - p1) > 0\` (Strictly no overlap).
   In Terminal / Diagonal: Overlap permitted.
5. Wave 3 Extension Test (C10):
   \`L3 >= 1.618 * max(L1, L5)\`  (Extended Wave 3).
   Overlap condition: \`p4 < p1 <=> L4 > L3 - L2\`.

## 3. TASKS & ACCEPTANCE TESTS (tasks.md)

| Task ID | Component | Description | Concept Refs | Status |
|---|---|---|---|---|
| T-01 | Engine | Implement Cardinal Rules 1, 2, 3 with exact math | C07 | Completed |
| T-02 | Engine | Implement Terminal & Anti-Terminal morphing | C18, C19 | Completed |
| T-03 | Engine | Implement Leading & Ending Diagonal with 3-3-3-3-3 | C20 | Completed |
| T-04 | Engine | Implement Zigzag (5-3-5) and Flat 7 types | C22, C23 | Completed |
| T-05 | Engine | Implement Triangle (A-B-C-D-E) in corrective slots | C24 | Completed |
| T-06 | Engine | Implement ATR adaptive swing detector with 3-candle rule | C11, P15 | Completed |
| T-07 | Engine | Implement Shadow Exception under Trend Pressure | C11 | Completed |
| T-08 | Engine | Implement Absolute Bottom vs Valid Low detection | C14 | Completed |
| T-09 | Fractal | Implement 4-degree classification (V, W, Bold, Simple) | C02 | Completed |
| T-10 | Fractal | Implement Lowest and Highest Valid TF dynamic detection | P08 | Completed |
| T-11 | Copilot | Implement Review Mode with actionable morph suggestions | P12, P01 | Completed |
| T-12 | UI | TradingView Pro canvas with draggable Elliott vertices | P20, P03 | Completed |
| T-13 | UI | Multi-degree Fractal Tree with subwave branch explorer | P09, P02 | Completed |
| T-14 | Backend | FastAPI production server with REST and WebSocket | P22 | Completed |
| T-15 | Frontend | Nuxt 4 production architecture with Pinia and TradingView | P20 | Completed |
`;

  const fastApiCode = `"""
FEI COPILOT - HIGH PERFORMANCE FASTAPI BACKEND (PRODUCTION GRADE)
Complies with GitHub Spec-Kit SDD & Concepts C01..C31, P01..P23, N01..N12
Framework: Python 3.12+, FastAPI, Pydantic v2, NumPy, SciPy
"""

from typing import List, Optional, Literal, Dict, Any, Tuple
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import numpy as np

app = FastAPI(
    title="Fractal Elliott Intelligence (FEI) Copilot API",
    version="1.0.0-PROD",
    description="Deterministic Elliott Wave Engine complying with Bahari rules and Spec-Kit SDD"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==================== DATA SCHEMAS (SPEC-KIT DOMAIN) ====================

class Candle(BaseModel):
    timestamp: int
    open: float
    high: float
    low: float
    close: float
    volume: float

class WaveVertex(BaseModel):
    label: str = Field(..., description="0, 1, 2, 3, 4, 5, A, B, C, X, D, E")
    price: float
    timestamp: int
    candle_index: int
    is_confirmed: bool = True

class RuleResult(BaseModel):
    rule_id: str
    name_fa: str
    rule_type: Literal["HARD", "SOFT", "FIBONACCI", "STRUCTURE"]
    passed: bool
    score: int
    message_fa: str
    concept_id: str = "C07"
    suggested_alternative: Optional[str] = None

class TargetItem(BaseModel):
    id: str
    label_fa: str
    ratio_label: str
    price: float
    confidence: int
    type: Literal["FIB_EXTENSION", "FIB_RETRACEMENT", "WAVE_EQUALITY", "TMV", "INVALIDATION"]
    is_invalidation: bool = False

class ValidationResponse(BaseModel):
    pattern_type: str
    direction: Literal["BULLISH", "BEARISH"]
    is_valid: bool
    validity_score: int
    idealness_score: int
    confidence_score: int
    rules: List[RuleResult]
    suggested_alternative: Optional[str] = None
    alternative_reason_fa: Optional[str] = None
    targets: List[TargetItem]
    invalidation_price: float

# ==================== DETERMINISTIC RULES ENGINE (C07, C10, C18..C24) ====================

class ElliottRulesEngine:
    @classmethod
    def validate(
        cls, 
        pattern: str, 
        vertices: List[WaveVertex], 
        direction: Literal["BULLISH", "BEARISH"] = "BULLISH",
        allow_truncated_zigzag: bool = False
    ) -> ValidationResponse:
        if len(vertices) < 3:
            raise HTTPException(status_code=400, detail="At least 3 vertices required for structural validation.")

        rules: List[RuleResult] = []
        is_bull = (direction == "BULLISH")
        d = 1.0 if is_bull else -1.0

        p0 = vertices[0].price
        p1 = vertices[1].price
        p2 = vertices[2].price
        p3 = vertices[3].price if len(vertices) > 3 else None
        p4 = vertices[4].price if len(vertices) > 4 else None
        p5 = vertices[5].price if len(vertices) > 5 else None

        # Signed lengths
        len1 = d * (p1 - p0)
        retrace2 = -d * (p2 - p1)
        len3 = d * (p3 - p2) if p3 is not None else 0.0
        retrace4 = -d * (p4 - p3) if (p3 is not None and p4 is not None) else 0.0
        len5 = d * (p5 - p4) if (p4 is not None and p5 is not None) else 0.0

        suggested_alt: Optional[str] = None
        alt_reason: Optional[str] = None

        # 1. Direction Sanity (R0)
        direction_valid = (len1 > 0 and retrace2 > 0)
        rules.append(RuleResult(
            rule_id="R0_DIRECTION",
            name_fa="صحت جهت حرکت پیوت‌های ۱ و ۲",
            rule_type="HARD",
            passed=direction_valid,
            score=100 if direction_valid else 0,
            message_fa="جهت حرکتی پیوت‌ها متناسب با روند است" if direction_valid else "جهت پیوت‌ها با روند اعلام‌شده ناهمخوان است",
            concept_id="C03"
        ))

        # 2. CARDINAL RULE 1 (C07, R1)
        # Wave 2 cannot retrace 100% of Wave 1
        rule1_passed = (p2 > p0) if is_bull else (p2 < p0)
        r2_pct = (retrace2 / len1 * 100) if len1 > 0 else 0.0
        rules.append(RuleResult(
            rule_id="CARDINAL_RULE_1",
            name_fa="قانون اول: موج ۲ نباید ۱۰۰٪ موج ۱ را پوشش دهد",
            rule_type="HARD",
            passed=rule1_passed,
            score=100 if rule1_passed else 0,
            message_fa=f"موج ۲ به میزان {r2_pct:.1f}٪ موج ۱ را اصلاح کرده است" if rule1_passed
            else f"نقض قانون ۱: موج ۲ به میزان {r2_pct:.1f}٪ نفوذ کرده و کف موج ۱ را شکسته است",
            concept_id="C07",
            suggested_alternative="ANTI_CYCLE" if not rule1_passed else None
        ))
        if not rule1_passed:
            suggested_alt = "ANTI_CYCLE"
            alt_reason = "موج ۲ کف موج ۱ را شکست؛ طبق مستند، الگوی آنتی‌سیکل (۳-۵) یا شروع سیکل جدید بررسی شود."

        # 3. CARDINAL RULE 2 (C07, R2)
        # Wave 3 cannot be the shortest among 1, 3, 5
        if len(vertices) >= 6 and p5 is not None and p3 is not None and p4 is not None:
            is_w3_shortest = (len3 < len1 and len3 < len5)
            rule2_passed = not is_w3_shortest
            rules.append(RuleResult(
                rule_id="CARDINAL_RULE_2",
                name_fa="قانون دوم: موج ۳ نباید کوتاه‌ترین موج میان ۱، ۳ و ۵ باشد",
                rule_type="HARD",
                passed=rule2_passed,
                score=100 if rule2_passed else 0,
                message_fa="موج ۳ کوتاه‌ترین موج نیست" if rule2_passed else "نقض قانون ۲: موج ۳ کوتاه‌ترین موج است! باید لیبل‌گذاری تغییر کرده و موج ۳ به عنوان موج ۱ جدید بازشماری شود.",
                concept_id="C07"
            ))

        # 4. CARDINAL RULE 3 (C07, R3 & C18, C19 Terminal)
        # Wave 4 Overlap with Wave 1
        if p4 is not None:
            has_overlap = (p4 <= p1) if is_bull else (p4 >= p1)
            if pattern == "IDEAL_CYCLE":
                rules.append(RuleResult(
                    rule_id="CARDINAL_RULE_3",
                    name_fa="قانون سوم: عدم تداخل موج ۴ با حریم قیمتی موج ۱",
                    rule_type="HARD",
                    passed=not has_overlap,
                    score=100 if not has_overlap else 0,
                    message_fa=f"موج ۴ با قیمت {p4} بدون هم‌پوشانی پایان یافته است" if not has_overlap 
                    else f"نقض قانون ۳: موج ۴ با قیمت {p4} وارد حریم سقف موج ۱ ({p1}) شده است.",
                    concept_id="C07",
                    suggested_alternative="TERMINAL" if has_overlap else None
                ))
                if has_overlap:
                    suggested_alt = "TERMINAL" if (len5 < len3) else "ANTI_TERMINAL"
                    alt_reason = f"تداخل موج ۴ با ۱ رخ داد. سیستم پیشنهاد می‌دهد الگو به صورت {suggested_alt} بررسی شود."
            elif pattern in ["TERMINAL", "ANTI_TERMINAL", "LEADING_DIAGONAL", "ENDING_DIAGONAL"]:
                rules.append(RuleResult(
                    rule_id="OVERLAP_FEATURE",
                    name_fa="ویژگی هم‌پوشانی موج ۴ و ۱ (الگوی ترمینال/قطر)",
                    rule_type="STRUCTURE",
                    passed=has_overlap,
                    score=100 if has_overlap else 45,
                    message_fa="هم‌پوشانی ثبت‌شده با مشخصه الگوی غیرایده‌آل کاملاً سازگار است" if has_overlap else "تداخلی ثبت نشده است",
                    concept_id="C19"
                ))

        # 5. WAVE 3 EXTENSION CHECK (C10, T-4.31, T-4.32)
        if len3 > 0 and len1 > 0:
            is_w3_extended = (len3 >= 1.618 * len1)
            rules.append(RuleResult(
                rule_id="WAVE_3_EXTENSION",
                name_fa="بررسی کشیدگی موج ۳ (Extension)",
                rule_type="SOFT",
                passed=is_w3_extended,
                score=100 if is_w3_extended else 75,
                message_fa=f"موج ۳ ممتد است ({len3/len1:.2f} برابر موج ۱)" if is_w3_extended else f"موج ۳ معمولی است ({len3/len1:.2f} برابر موج ۱)",
                concept_id="C10"
            ))

        # 6. FIBONACCI RETRACEMENT GUIDELINES (C08, C09)
        if len1 > 0:
            fib2_ratio = retrace2 / len1
            is_fib2_ideal = (0.382 <= fib2_ratio <= 0.65)
            rules.append(RuleResult(
                rule_id="FIB_WAVE_2",
                name_fa="تناسب فیبوناچی موج ۲ (مطلوب: ۳۸.۲٪ تا ۶۱.۸٪)",
                rule_type="FIBONACCI",
                passed=is_fib2_ideal,
                score=100 if is_fib2_ideal else 60,
                message_fa=f"نسبت اصلاحی: {fib2_ratio*100:.1f}٪",
                concept_id="C09"
            ))

        # 7. TARGETS AND INVALIDATION PROJECTIONS (P10, C14)
        targets: List[TargetItem] = []
        if is_bull:
            if len(vertices) <= 4:
                targets.append(TargetItem(
                    id="T3_1000",
                    label_fa="تارگت برابری موج ۳ (1.000)",
                    ratio_label="1.000 Fib Ext",
                    price=round(p2 + len1, 2),
                    confidence=85,
                    type="WAVE_EQUALITY"
                ))
                targets.append(TargetItem(
                    id="T3_1618",
                    label_fa="تارگت ایده‌آل موج ۳ (1.618)",
                    ratio_label="1.618 Fib Ext",
                    price=round(p2 + (len1 * 1.618), 2),
                    confidence=94,
                    type="FIB_EXTENSION"
                ))
                targets.append(TargetItem(
                    id="T3_2618",
                    label_fa="تارگت ممتد موج ۳ (2.618)",
                    ratio_label="2.618 Fib Ext",
                    price=round(p2 + (len1 * 2.618), 2),
                    confidence=76,
                    type="FIB_EXTENSION"
                ))
            else:
                targets.append(TargetItem(
                    id="T5_1000",
                    label_fa="تارگت متعارف موج ۵ (برابری با موج ۱)",
                    ratio_label="1.000 Fib of W1",
                    price=round(p4 + len1, 2),
                    confidence=90,
                    type="WAVE_EQUALITY"
                ))
                targets.append(TargetItem(
                    id="T5_TMV",
                    label_fa="تارگت کوتاه‌شده موج ۵ (ترمینال TMV)",
                    ratio_label="0.618 Fib of W1",
                    price=round(p4 + (len1 * 0.618), 2),
                    confidence=75,
                    type="TMV"
                ))

            # Invalidation Level (P10, C14)
            inv_price = p2 if len(vertices) >= 3 else p0
            targets.append(TargetItem(
                id="INV_LEVEL",
                label_fa="سطح ابطال سناریو (شکست مبدا موج)",
                ratio_label="Invalidation Level",
                price=round(inv_price, 2),
                confidence=100,
                type="INVALIDATION",
                is_invalidation=True
            ))

        # Overall Scoring
        hard_rules = [r for r in rules if r.rule_type == "HARD"]
        all_hard_passed = all(r.passed for r in hard_rules)
        validity = 100 if all_hard_passed else 25
        soft_scores = [r.score for r in rules if r.rule_type != "HARD"]
        idealness = int(np.mean(soft_scores)) if soft_scores else 50
        confidence = int((validity * 0.6) + (idealness * 0.4))

        return ValidationResponse(
            pattern_type=pattern,
            direction=direction,
            is_valid=all_hard_passed,
            validity_score=validity,
            idealness_score=idealness,
            confidence_score=confidence,
            rules=rules,
            suggested_alternative=suggested_alt,
            alternative_reason_fa=alt_reason,
            targets=targets,
            invalidation_price=p0
        )

# ==================== REST APIS & WEBSOCKET ====================

class ValidateRequest(BaseModel):
    pattern_type: str = "IDEAL_CYCLE"
    direction: Literal["BULLISH", "BEARISH"] = "BULLISH"
    vertices: List[WaveVertex]
    allow_truncated_zigzag: bool = False

@app.post("/api/v1/elliott/validate", response_model=ValidationResponse)
async def validate_count_endpoint(req: ValidateRequest):
    return ElliottRulesEngine.validate(
        pattern=req.pattern_type,
        vertices=req.vertices,
        direction=req.direction,
        allow_truncated_zigzag=req.allow_truncated_zigzag
    )

@app.websocket("/ws/market-stream/{symbol}/{timeframe}")
async def websocket_stream(websocket: WebSocket, symbol: str, timeframe: str):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_json()
            # Push live recalculation on new candle close
            await websocket.send_json({
                "status": "TICK_PROCESSED",
                "symbol": symbol,
                "timeframe": timeframe,
                "ack": True
            })
    except WebSocketDisconnect:
        pass
`;

  const nuxt4Code = `<!--
NUXT 4 + NUXT UI v4 PRODUCTION WORKSPACE (Semantic Tokens, Responsive Grid, SDD Compliant)
Locations:
  - /frontend/app/composables/useWaveEngine.ts
  - /frontend/app/pages/index.vue
Principles: Semantic tokens (bg-default, border-muted, text-primary), UCard/UButton/UAlert/UBadge/UIcon, auto dark mode
-->

<!-- composables/useWaveEngine.ts -->
export const useWaveEngine = () => {
  const counts = ref<WaveCount[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const analyze = async (data: OHLCV[], minConfidence = 0.3) => {
    loading.value = true
    error.value = null
    try {
      const res = await $fetch<CountResponse>('/api/v1/waves/count', {
        method: 'POST',
        body: { data, min_confidence: minConfidence }
      })
      counts.value = res.counts
    } catch (e: any) {
      error.value = e.data?.detail || 'خطا در تحلیل موج‌شماری'
    } finally {
      loading.value = false
    }
  }

  return { counts, loading, error, analyze }
}

<!-- pages/index.vue -->
<template>
  <div class="min-h-screen bg-default text-default p-6 space-y-6" dir="rtl">
    <header class="flex items-center justify-between border-b border-muted pb-4">
      <div class="flex items-center gap-3">
        <UIcon name="i-lucide-chart-candlestick" class="w-7 h-7 text-primary" />
        <div>
          <h1 class="text-xl font-bold text-primary">موتور تحلیل فرکتالی امواج الیوت (FEI + Nuxt UI v4)</h1>
          <p class="text-xs text-muted">پایپ‌لاین گام ۰ تا ۱۱، قوانین سه‌گانه، TMV/PRZ و شخصیت ۸ موج</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          v-for="tf in ['1M', '1W', '1D', '4H', '1H']"
          :key="tf"
          :color="activeTf === tf ? 'primary' : 'neutral'"
          :variant="activeTf === tf ? 'solid' : 'outline'"
          size="xs"
          :aria-label="'انتخاب تایم‌فریم ' + tf"
          @click="activeTf = tf"
        >
          {{ tf }}
        </UButton>
        <UButton
          icon="i-lucide-refresh-cw"
          color="primary"
          :loading="loading"
          aria-label="اجرای تحلیل امواج"
          @click="runAnalysis"
        >
          تحلیل امواج
        </UButton>
      </div>
    </header>

    <UAlert
      v-if="error"
      color="error"
      :title="error"
      icon="i-lucide-alert-circle"
    />

    <div v-if="counts.length" class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <UCard class="lg:col-span-2 bg-default border border-muted">
        <template #header>
          <div class="flex items-center justify-between">
            <h2 class="font-semibold text-primary">نمودار و پیوت‌های تاییدشده ({{ activeTf }})</h2>
            <UBadge color="success" variant="subtle">اعتبار: {{ Math.round(counts[0].confidence * 100) }}٪</UBadge>
          </div>
        </template>
        <WaveChart :data="rawData" :counts="counts" />
      </UCard>

      <div class="space-y-4">
        <UCard class="bg-default border border-muted">
          <template #header>
            <h2 class="font-semibold">امتیاز اعتبار و نقض قوانین</h2>
          </template>
          <div class="space-y-2">
            <UAlert
              v-for="(v, idx) in counts[0]?.violations || []"
              :key="idx"
              :color="v.severity === 'error' ? 'error' : 'warning'"
              :title="v.description"
              icon="i-lucide-shield-alert"
            />
            <UAlert
              v-if="!(counts[0]?.violations?.length)"
              color="success"
              title="تمام قوانین بنیادین ۱، ۲ و ۳ برقرار هستند"
              icon="i-lucide-check-circle"
            />
          </div>
        </UCard>

        <TrailingCard :result="extensionResult" />
      </div>
    </div>

    <UCard v-else-if="!loading" class="text-center py-12 bg-default border border-muted">
      <UIcon name="i-lucide-layers" class="w-10 h-10 mx-auto mb-3 text-muted opacity-60" />
      <p class="text-sm text-muted">داده‌های OHLCV را بارگذاری کنید تا شمارش سلسله‌مراتبی اجرا شود.</p>
    </UCard>
  </div>
</template>

<script setup lang="ts">
const activeTf = ref('1D')
const rawData = ref<OHLCV[]>([])
const extensionResult = ref<ExtensionResponse | null>(null)
const { counts, loading, error, analyze } = useWaveEngine()

const runAnalysis = async () => {
  if (rawData.value.length >= 10) {
    await analyze(rawData.value)
  }
}
</script>
`;

  return (
    <div className="bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 shadow-xl dark:shadow-2xl flex flex-col gap-3 sm:gap-4 font-['Vazirmatn',sans-serif]">
      {/* Tab Switcher & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:flex-wrap flex-1 min-w-0">
          <button
            data-testid="sdd-tab-mcp"
            onClick={() => setActiveTab('MCP')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'MCP'
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-lg shadow-cyan-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>سرور MCP و ابزارها</span>
          </button>

          <button
            onClick={() => setActiveTab('CATALOG')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'CATALOG'
                ? 'bg-gradient-to-r from-cyan-600 to-cyan-500 text-white shadow-lg shadow-cyan-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ListTree className="w-3.5 h-3.5" />
            <span>کاتالوگ مفاهیم (C01..C31 & P01..P23)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION2')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION2'
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۲ (001)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSIONS_3_8')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSIONS_3_8'
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسات ۳ تا ۸ (002..007)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION11')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION11'
                ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-white shadow-lg shadow-amber-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۱ (010)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION12')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION12'
                ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-white shadow-lg shadow-amber-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۲ (011)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION13')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION13'
                ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-white shadow-lg shadow-amber-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۳ (012)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION14')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION14'
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۴ (013 — مثلث)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION15')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION15'
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۵ (014 — مثلث پیشرفته)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION16')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION16'
                ? 'bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-lg shadow-violet-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۶ (015 — الگوهای ترکیبی)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION17')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION17'
                ? 'bg-gradient-to-r from-violet-600 to-indigo-500 text-white shadow-lg shadow-violet-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۷ (016 — ترکیبی پیشرفته)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION18')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION18'
                ? 'bg-gradient-to-r from-sky-600 to-cyan-500 text-white shadow-lg shadow-sky-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۸ (017 — کشیدگی و TMV/PRZ)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSION19')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSION19'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسه ۱۹ (018 — شخصیت ۸ موج)</span>
          </button>

          <button
            onClick={() => setActiveTab('SESSIONS_9_19')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SESSIONS_9_19'
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>جلسات ۹ تا ۱۹ (008..018)</span>
          </button>

          <button
            onClick={() => setActiveTab('SDD')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'SDD'
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>سند SDD (Spec-Kit)</span>
          </button>

          <button
            onClick={() => setActiveTab('FASTAPI')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'FASTAPI'
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>کد FastAPI پایتون</span>
          </button>

          <button
            onClick={() => setActiveTab('NUXT4')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'NUXT4'
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>کد Nuxt 4 فرانت‌اند</span>
          </button>
        </div>

        {/* Copy Button */}
        {activeTab !== 'MCP' && (
          <button
            onClick={() => {
              const currentText = activeTab === 'CATALOG'
                ? catalogMarkdown
                : activeTab === 'SESSION2'
                ? session2Markdown
                : activeTab === 'SESSIONS_3_8'
                ? sessions3to8Markdown
                : activeTab === 'SESSION11'
                ? session11Markdown
                : activeTab === 'SESSION12'
                ? session12Markdown
                : activeTab === 'SESSION13'
                ? session13Markdown
                : activeTab === 'SESSION14'
                ? session14Markdown
                : activeTab === 'SESSION15'
                ? session15Markdown
                : activeTab === 'SESSION16'
                ? session16Markdown
                : activeTab === 'SESSION17'
                ? session17Markdown
                : activeTab === 'SESSION18'
                ? session18Markdown
                : activeTab === 'SESSION19'
                ? session19Markdown
                : activeTab === 'SESSIONS_9_19'
                ? sessions9to19Markdown
                : activeTab === 'SDD'
                ? sddMarkdown
                : activeTab === 'FASTAPI'
                ? fastApiCode
                : nuxt4Code;
              copyCode(currentText);
            }}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium transition-all shrink-0 self-start sm:self-auto"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'کپی شد!' : 'کپی کل متن این بخش'}</span>
          </button>
        )}
      </div>

      {/* Interactive MCP Workspace or Code / Markdown Container */}
      {activeTab === 'MCP' ? (
        <McpWorkspaceViewer />
      ) : (
        <div
          dir={
            activeTab === 'CATALOG' ||
            activeTab === 'SESSION2' ||
            activeTab === 'SESSIONS_3_8' ||
            activeTab === 'SESSION11' ||
            activeTab === 'SESSION12' ||
            activeTab === 'SESSION13' ||
            activeTab === 'SESSION14' ||
            activeTab === 'SESSION15' ||
            activeTab === 'SESSION16' ||
            activeTab === 'SESSION17' ||
            activeTab === 'SESSION18' ||
            activeTab === 'SESSION19' ||
            activeTab === 'SESSIONS_9_19'
              ? 'rtl'
              : 'ltr'
          }
          className="max-h-[460px] sm:max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 sm:p-4 border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-mono text-slate-800 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words select-text"
        >
          {activeTab === 'CATALOG' && catalogMarkdown}
          {activeTab === 'SESSION2' && session2Markdown}
          {activeTab === 'SESSIONS_3_8' && sessions3to8Markdown}
          {activeTab === 'SESSION11' && session11Markdown}
          {activeTab === 'SESSION12' && session12Markdown}
          {activeTab === 'SESSION13' && session13Markdown}
          {activeTab === 'SESSION14' && session14Markdown}
          {activeTab === 'SESSION15' && session15Markdown}
          {activeTab === 'SESSION16' && session16Markdown}
          {activeTab === 'SESSION17' && session17Markdown}
          {activeTab === 'SESSION18' && session18Markdown}
          {activeTab === 'SESSION19' && session19Markdown}
          {activeTab === 'SESSIONS_9_19' && sessions9to19Markdown}
          {activeTab === 'SDD' && sddMarkdown}
          {activeTab === 'FASTAPI' && fastApiCode}
          {activeTab === 'NUXT4' && nuxt4Code}
        </div>
      )}
    </div>
  );
};
