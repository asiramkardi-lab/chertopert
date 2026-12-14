/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Structured Bahari Elliott Wave & Spec-Kit Knowledge Catalog (C01..C31, P01..P23, N1..N12, Sessions 2..19).
 * Safe for both browser UI and Node.js MCP Server Resources.
 */

export interface ConceptCatalogEntry {
  id: string;
  source: 'DOC' | 'PRD' | 'ADD' | 'DOC+PRD' | 'DOC+ADD' | 'PRD+USER';
  titleFa: string;
  summaryFa: string;
}

export interface DisambiguationEntry {
  id: string;
  titleFa: string;
  decisionFa: string;
}

export interface SessionDocEntry {
  sessionId: string;
  branchId: string;
  titleFa: string;
  keyTopicsFa: string[];
  engineFunctions: string[];
  summaryMarkdown: string;
}

export const CONCEPT_CATALOG_C: ConceptCatalogEntry[] = [
  { id: 'C01', source: 'DOC', titleFa: 'قضیه فرکتال', summaryFa: 'نظم در بی‌نظمی؛ خودمتشابهی ساختارها در تمام درجات؛ سیکل ۵-۳ در درون خود سیکل ۵-۳ دارد.' },
  { id: 'C02', source: 'DOC', titleFa: 'درجه موج و لیبل ۴ درجه', summaryFa: 'D1=Super Cycle (V), D2=Cycle (W), D3=Primary (بولد), D4=Intermediate (ساده). سقف ۴ درجه در بورس ایران و ارتقاء خودکار درجه.' },
  { id: 'C03', source: 'DOC', titleFa: 'موج اصلی در برابر اصلاحی', summaryFa: 'اصلی هم‌جهت با روند درجه بالاتر (۱،۳،۵،A،C)؛ اصلاحی خلاف روند (۲،۴،B).' },
  { id: 'C04', source: 'DOC', titleFa: 'ساختار درونی ۵/۳ و فرض ساختار', summaryFa: 'اصلی→۵، اصلاحی→۳؛ موج شتابدار بدون ساختار تفکیک‌پذیر در جایگاه اصلی فرض ۵ و در اصلاحی فرض ۳ دارد.' },
  { id: 'C05', source: 'DOC', titleFa: 'موج شتابدار در برابر فرکتالی', summaryFa: 'شتابدار با شیب تند و حجم بالا بدون استراحت؛ فرکتالی دارای استراحت‌های پی‌درپی قابل شمارش در تایم پایین‌تر.' },
  { id: 'C06', source: 'DOC', titleFa: 'سیکل ایده‌آل ۸ موجی', summaryFa: '۵ موج ایمپالس (۱-۲-۳-۴-۵) + ۳ موج اصلاحی (A-B-C)؛ موج ۲ معمولاً زیگزاگ، موج ۴ معمولاً فلت/مثلث.' },
  { id: 'C07', source: 'DOC', titleFa: 'سه قانون بنیادین R1, R2, R3', summaryFa: 'R1: موج ۲<۱۰۰٪ ۱؛ R2: موج ۳ کوتاه‌ترین نیست؛ R3: عدم تداخل موج ۴ با محدوده ۱ در سیکل ایده‌آل.' },
  { id: 'C08', source: 'DOC', titleFa: 'ویژگی‌های ایده‌آل (غیرقانونی)', summaryFa: 'موج ۳ بلندترین و پرشتاب‌ترین؛ موج ۴ پیچیده‌تر از ۲؛ پوشش ۱۰۰٪ امواج اصلاحی.' },
  { id: 'C09', source: 'DOC', titleFa: 'شرایط مرزی فیبوناچی', summaryFa: 'اصلاح موج ۲ <۲۳.۶٪ (کشیدگی ۱)؛ موج ۴ >۵۰٪ (اصلاح پیچیده)؛ موج ۵ <۳ (ترمینال/کوتاه‌شدگی).' },
  { id: 'C10', source: 'DOC+ADD', titleFa: 'کشیدگی و تست‌های T-4.31 / T-4.32', summaryFa: 'رفع نقض قانون ۳ با انتخاب موج ۳ ممتد (L3 >= 1.618 * max(L1,L5)) و کنترل شرط T-4.32.' },
  { id: 'C11', source: 'DOC', titleFa: 'حداقل ۳ کندل و استثنای شدو', summaryFa: 'هر موج حداقل ۳ کندل هم‌جهت دارد مگر در فشار روند شدید (صف خرید/فروش) با تایید شدو و ATR.' },
  { id: 'C12', source: 'DOC+ADD', titleFa: 'حرکت‌شناسی امواج', summaryFa: 'تشخیص یک حرکت واحد بر اساس جهت غالب، دامنه نسبت به ATR، ساختار و زمان معقول.' },
  { id: 'C13', source: 'DOC', titleFa: 'هم‌خوانی درجات', summaryFa: 'امواج هم‌درجه اندازه و زمان متناسب دارند؛ اختلاف شدید (>۶.۵x) مشکوک به عدم تطابق درجه است.' },
  { id: 'C14', source: 'DOC', titleFa: 'کف مطلق در برابر کف معتبر', summaryFa: 'کف مطلق پایین‌ترین نقطه تاریخچه؛ کف معتبر پس از یک سیکل کامل که توسط موج ۲ بعدی نشکند.' },
  { id: 'C15', source: 'DOC', titleFa: 'شمارش از بالا به پایین', summaryFa: 'ماهانه/هفتگی (کف مطلق) → روزانه (سیکل معتبر) → ۴ ساعته/۱ ساعته (ریزموج‌ها).' },
  { id: 'C16', source: 'DOC', titleFa: 'تشخیص ساختار در تایم پایین‌تر', summaryFa: 'موج شتابدار تایم بالا ممکن است در تایم پایین‌تر ساختار ۵تایی فرکتالی نشان دهد.' },
  { id: 'C17', source: 'DOC+ADD', titleFa: 'قانون آخرین موج روند', summaryFa: 'آخرین موج هر روند (۵ یا C) اصلاح هم‌درجه ندارد؛ ۵→A و C→1.' },
  { id: 'C18', source: 'DOC', titleFa: 'جدول الگوهای جایگزین در رفع نقض', summaryFa: 'نقض R3+کوتاه‌شدگی۵→ترمینال، کشیدگی۵→آنتی‌تی، ۳-۳-۳-۳-۳→قطر، نقض R1+۳-۵→آنتی‌سیکل، B>100%→فلت نامنظم.' },
  { id: 'C19', source: 'DOC', titleFa: 'ترمینال و آنتی‌ترمینال', summaryFa: 'ترمینال با ضعف موج ۳ و کوتاه‌شدگی موج ۵؛ آنتی‌ترمینال با موج ۵ کشیده و نیاز به CB-Wave.' },
  { id: 'C20', source: 'DOC', titleFa: 'الگوهای قطر و آنتی‌قطر', summaryFa: 'ساختار ۳-۳-۳-۳-۳ با هم‌پوشانی موج ۴ و ۱؛ آنتی‌قطر با تقویت تدریجی قدرت امواج ۱<۳<۵.' },
  { id: 'C21', source: 'DOC', titleFa: 'آنتی‌سیکل', summaryFa: 'ساختار ۳-۵ (برعکس ۵-۳)؛ فاز دوم پنج‌موجی باید ۱۰۰٪ آخرین موج فاز اول سه‌موجی را پوشش دهد.' },
  { id: 'C22', source: 'DOC', titleFa: 'زیگزاگ و انواع آن', summaryFa: 'ایده‌آل (۵-۳-۵)، سیمپل (۳-۳-۳)، آنتی‌ای (۳-۵-۵)؛ الزام پوشش ۱۰۰٪ موج B توسط موج C.' },
  { id: 'C23', source: 'DOC', titleFa: 'فلت و ۸ زیرگونه آن', summaryFa: 'ساختار ۳-۳-۵ با شرط B > ۶۱.۸٪ A؛ متعارف، ناقص B/C/دوگانه، نامنظم/ناقص/کشیده و جاری منسوخ.' },
  { id: 'C24', source: 'DOC', titleFa: 'مثلث و انواع آن', summaryFa: 'ساختار ۳-۳-۳-۳-۳ (A-B-C-D-E) فقط در جایگاه‌های اصلاحی (۲، ۴، B)؛ همگرا، واگرا، صعودی، نزولی، محدود/نامحدود.' },
  { id: 'C25', source: 'DOC', titleFa: 'رفع ابهام ساختارهای ۳موجی', summaryFa: 'ساختار ۳موجی همیشه زیگزاگ نیست و بسته به B/A و ریزموج C می‌تواند فلت، مثلث یا آنتی‌سیکل باشد.' },
  { id: 'C26', source: 'DOC', titleFa: 'الگوهای ترکیبی و موج رابط X', summaryFa: 'ترکیب ۲ یا ۳ الگوی اصلاحی با X (حداقل ۳ کندل)؛ فقط زمانی مجاز است که الگوی ساده‌ای صدق نکند.' },
  { id: 'C27', source: 'DOC', titleFa: 'اصلاح شمارش پس از نقض', summaryFa: 'پاک‌کردن و بازشماری امواج آسیب‌دیده بدون دستکاری درجات بالاتر (Relabeling).' },
  { id: 'C28', source: 'DOC+PRD', titleFa: 'سطوح فیبوناچی و تلاقی (Confluence)', summaryFa: 'همگرایی اهداف قیمتی چند موج به صورت ناحیه قیمتی (PRZ / TMV Confluence) نه نقطه تکی.' },
  { id: 'C29', source: 'DOC', titleFa: 'فازهای بازار', summaryFa: 'فازهای تجمیع، مشارکت و توزیع به عنوان لایه مکمل مومنتومی/حجمی بدون تغییر قوانین ساختاری.' },
  { id: 'C30', source: 'DOC', titleFa: 'ترتیب اولویت بررسی', summaryFa: 'ایده‌آل ← غیرایده‌آل پیشرو ← اصلاحی ساده ← ترکیبی؛ نگهداری هم‌زمان سناریوهای معتبر موازی.' },
  { id: 'C31', source: 'DOC+PRD', titleFa: 'وضعیت موج و اصل عدم Repainting', summaryFa: 'تفکیک دقیق Developing از Confirmed و حذف Look-ahead bias در پایش زنده و بک‌تست.' }
];

export const PRODUCT_SPECS_P: ConceptCatalogEntry[] = [
  { id: 'P01', source: 'PRD', titleFa: 'Copilot هیبریدی', summaryFa: 'تحلیل + پیشنهاد هوشمند + کنترل کامل کاربر روی شمارش.' },
  { id: 'P02', source: 'PRD', titleFa: 'مدیریت سناریوها', summaryFa: 'انشعاب موازی (Branching)، مقایسه و قفل‌گذاری سناریو.' },
  { id: 'P03', source: 'PRD', titleFa: 'عملیات ویرایش موج', summaryFa: 'جابه‌جایی رئوس (Drag & Drop)، تغییر لیبل، تقسیم و ادغام با ممیزی آنی.' },
  { id: 'P04', source: 'PRD', titleFa: 'تغییر نوع الگو (Pattern Morphing)', summaryFa: 'تغییر بین الگوها (مثلاً ایده‌آل→ترمینال) همراه بازاعتبارسنجی فوری.' },
  { id: 'P05', source: 'PRD', titleFa: 'ترسیم موج‌شماری از صفر', summaryFa: 'شروع ترسیم نقطه‌به‌نقطه روی چارت با ابزارهای الگوهای الیات.' },
  { id: 'P06', source: 'PRD', titleFa: 'فضای کاری مستقل تایم‌فریم', summaryFa: 'حفظ حالت هر تایم‌فریم همراه پیش‌نویس و تنظیمات نمایشی.' },
  { id: 'P07', source: 'PRD', titleFa: 'هماهنگی فرکتالی بالا-پایین و هشدار تعارض', summaryFa: 'همگام‌سازی خودکار دوطرفه والد-فرزند و تشخیص ناهماهنگی نقش/تایم‌فریم.' },
  { id: 'P08', source: 'PRD', titleFa: 'تشخیص حدود تایم‌فریم معتبر', summaryFa: 'تشخیص خودکار Lowest Valid TF و Highest Valid TF بر اساس نوع بازار.' },
  { id: 'P09', source: 'PRD', titleFa: 'درخت فرکتالی تعاملی', summaryFa: 'نمایش و کاوش درخت کامل زیرموج‌ها تا عمیق‌ترین تایم‌فریم مجاز.' },
  { id: 'P10', source: 'PRD', titleFa: 'موتور تارگت‌گذاری، ابطال و تلاقی', summaryFa: 'محاسبه TMV، PRZ، سطوح ابطال و نواحی تلاقی چندموجی.' },
  { id: 'P11', source: 'PRD', titleFa: 'سه‌گانه امتیازدهی مستقل', summaryFa: 'امتیازهای مستقل Validity، Idealness و Confidence کالیبره‌شده.' },
  { id: 'P12', source: 'PRD+USER', titleFa: 'حالت بازبینی و ارزیابی تغییرات', summaryFa: 'ممیزی تغییرات کاربر و ارائه پیشنهادهای اصلاح ساختاریافته.' },
  { id: 'P13', source: 'PRD', titleFa: 'نسخه‌بندی و بازپخش تاریخی', summaryFa: 'ذخیره پیش‌نویس، بازگشت تغییرات و بررسی تاریخی.' },
  { id: 'P14', source: 'PRD', titleFa: 'پایش زنده و هشدارهای هوشمند', summaryFa: 'تولید هشدارهای نقض قانون، شکست سقف/کف و کشیدگی.' },
  { id: 'P15', source: 'PRD', titleFa: 'پیوت‌های تطبیقی با آستانه ATR', summaryFa: 'تشخیص پیوت مقاوم به نویز متناسب با تایم‌فریم و نوسان ATR.' },
  { id: 'P16', source: 'PRD', titleFa: 'کیفیت داده و پیش‌پردازش OHLCV', summaryFa: 'پالایش داده، تشخیص گپ، کندل‌های دوجی، تعدیل تقسیم سود بورس و تجمیع.' },
  { id: 'P17', source: 'PRD', titleFa: 'توضیح‌پذیری کامل تصمیمات', summaryFa: 'شرح شفاف دلایل قبولی و رد هر قانون به زبان فارسی.' },
  { id: 'P18', source: 'PRD', titleFa: 'بک‌تست تاریخی بدون Look-ahead', summaryFa: 'ارزیابی تاریخی با جداسازی دقیق داده‌های آتی.' },
  { id: 'P19', source: 'PRD', titleFa: 'ترجیحات کاربر مستقل از قوانین', summaryFa: 'پیکربندی نمایشی و چارت مستقل از سخت‌گیری موتور قوانین.' },
  { id: 'P20', source: 'PRD', titleFa: 'یکپارچگی با TradingView و Canvas تعاملی', summaryFa: 'ابزارهای ترسیم، مقیاس لگاریتمی/درصدی/معمولی، Heikin-Ashi و اندیکاتورها.' },
  { id: 'P21', source: 'PRD', titleFa: 'گزارش‌گیری تحلیلی جامع', summaryFa: 'تولید گزارش تایید ساختاریافته و خروجی JSON.' },
  { id: 'P22', source: 'PRD', titleFa: 'الزامات قطعی بودن، سرعت و امنیت', summaryFa: 'خروجی قطعی و تکرارپذیر، محدودیت ورودی ایمن و عدم افشای اسرار.' },
  { id: 'P23', source: 'ADD', titleFa: 'جداسازی LLM از موتور ریاضی', summaryFa: 'تولید روایت تحلیلی و پیشنهاد عمل صرفاً بر پایه خروجی قطعی موتور قوانین (و اکنون از طریق MCP استاندارد).' }
];

export const DISAMBIGUATION_NOTES_N: DisambiguationEntry[] = [
  { id: 'N1', titleFa: 'زیگزاگ و پوشش ۱۰۰٪ موج B', decisionFa: 'شرط C >= 1.0*B الزامی است؛ اگر کمتر باشد الگو به عنوان فلت ناقص C دسته‌بندی می‌شود مگر allow_truncated_zigzag.' },
  { id: 'N2', titleFa: 'بازه اصلاح موج ۲', decisionFa: 'بازه ایده‌آل ۵۰٪ تا ۶۱.۸٪ امتیاز کامل و ۳۸.۲٪ تا ۷۸.۶٪ امتیاز جزئی می‌گیرد.' },
  { id: 'N3', titleFa: 'نام‌گذاری درجات', decisionFa: 'نگاشت پویا: درجه ۱ نماد V، درجه ۲ نماد W، درجه ۳ اعداد بولد، درجه ۴ اعداد ساده.' },
  { id: 'N4', titleFa: 'سقف درجات بورس ایران', decisionFa: 'سقف ۴ درجه؛ تایم‌های زیر ۴ ساعته (۱ ساعته/۱۵ دقیقه) در بورس ایران نامعتبر هستند.' },
  { id: 'N5', titleFa: 'تارگت TMV در کوتاه‌شدگی موج ۵', decisionFa: 'هدف قیمتی در ترمینال کوتاه‌تر از طول موج ۳ در نظر گرفته می‌شود.' },
  { id: 'N6', titleFa: 'تعریف کمی کشیدگی', decisionFa: 'طول موج بزرگ‌تر از ۱.۶۱۸ برابر بزرگ‌ترین موج اصلی دیگر = ممتد.' },
  { id: 'N7', titleFa: 'تلورانس فلت متعارف', decisionFa: 'نسبت C به B در بازه ۹۰٪ تا ۱۱۰٪ (یا آستانه‌های دقیق ۸۱٪ تا ۱۰۰٪ جلسه ۱۳) تلورانس دارد.' },
  { id: 'N8', titleFa: 'تفکیک ترمینال از قطر', decisionFa: 'ترمینال ساختار ۵-۳-۵-۳-۵ و قطر ساختار ۳-۳-۳-۳-۳ دارد.' },
  { id: 'N9', titleFa: 'شرط هم‌پوشانی در کشیدگی موج ۳', decisionFa: 'بررسی دقیق هندسی L4 > L3 - L2 به همراه تست‌های T-4.31 و T-4.32.' },
  { id: 'N10', titleFa: 'تفکیک سیکل ۵ موجی و ۸ موجی', decisionFa: 'ایمپالس ۵ موجی و اصلاح ۳ موجی در کنار هم سیکل ۸ موجی می‌سازند.' },
  { id: 'N11', titleFa: 'آنتی‌سیکل و پوشش ۱۰۰٪', decisionFa: 'فاز دوم پنج‌موجی باید سقف/کف آخرین موج فاز اول سه‌موجی را کامل رد کند.' },
  { id: 'N12', titleFa: 'تست‌های مرزی T-4.31 و T-4.32', decisionFa: 'رفع نقض قانون ۳ با ممتد کردن موج ۳ و اعتبار موج ۴ روی ۵۰٪ موج ۳ ممتد.' }
];

export const SESSION_DOCS: SessionDocEntry[] = [
  {
    sessionId: '2',
    branchId: '001-elliott-wave-engine',
    titleFa: 'جلسه ۲: سه روند بازار، سیکل ۸ موجی و قوانین پایه',
    keyTopicsFa: ['Impulse / Correction / Side', 'ساختار ۵-۳', 'استثنای شدو تحت فشار روند', 'قانون آخرین موج روند C17'],
    engineFunctions: ['RulesEngine.classifyMarketTrend', 'PivotDetector.detectPivots', 'RulesEngine.validateStructure'],
    summaryMarkdown: 'تفکیک سه روند بازار با Efficiency Ratio و ATR، قانون حداقل ۳ کندل و استثنای شدو (فاصله ۱.۲۵ ATR + شدوی ۱.۸x بدنه)، هم‌خوانی درجات C13 و اولویت ساده‌شماری بر ترکیبی.'
  },
  {
    sessionId: '3-8',
    branchId: '002..007',
    titleFa: 'جلسات ۳ تا ۸: درجات، ارتقاء، قوانین سه‌گانه، کف مطلق و TMV/PRZ',
    keyTopicsFa: ['۴ درجه فرکتالی V/W/Bold/Simple', 'سقف ۴ درجه بورس ایران', 'قوانین R1..R3 و تلرانس ۰.۱٪', 'کف مطلق و معتبر', 'TMV Prime/Ideal/Alternate و تلاقی PRZ'],
    engineFunctions: ['FractalEngine.assignDegrees', 'FractalEngine.promoteScenarioDegrees', 'ExtensionEngine.calculateTMVTargets', 'TargetProjectionEngine.computeTmvTiersAndOverlap'],
    summaryMarkdown: 'مدل ۴ درجه (توقف درجه ۴ در بورس ایران)، ارتقاء خودکار درجه، تفکیک امواج شتابدار و فرکتالی، کشیدگی موج ۳ و ترمینال، ممنوعیت رتریسمنت روی موج ۵، و سنجش هم‌پوشانی FULL/PARTIAL/NONE بین TMV و PRZ.'
  },
  {
    sessionId: '9',
    branchId: '008-diagonal-patterns',
    titleFa: 'جلسه ۹: الگوهای قطر (Leading / Ending / Impulsive / Anti-Diagonal)',
    keyTopicsFa: ['ساختار الزامی ۳-۳-۳-۳-۳', 'پوشش ۱۰۰٪ موج ۲', 'هم‌پوشانی موج ۴ با ۱', 'ترتیب قدرت ۱>۳>۵ در برابر ۱<۳<۵ آنتی‌قطر', 'اصلاح پساقطر ۵۰ تا ۶۱.۸٪'],
    engineFunctions: ['identifyDiagonal', 'PatternEngines.analyzeDiagonal', 'PatternEngines.classifyDiagonalStructureSignature', 'PatternEngines.detectEarlyDiagonalFromWave1And2', 'PatternEngines.getDiagonalTradingSignal'],
    summaryMarkdown: 'تشخیص کامل انواع قطر، تفکیک از سیکل ایده‌آل و فلت، کنترل ورود موج ۴ به محدوده ۱ و تولید سیگنال پساالگویی.'
  },
  {
    sessionId: '10',
    branchId: '009-zigzag-patterns',
    titleFa: 'جلسه ۱۰: زیگزاگ‌ها (ایده‌آل ۵-۳-۵، سیمپل ۳-۳-۳، آنتی ۳-۵-۵)',
    keyTopicsFa: ['الزام پوشش ۱۰۰٪ موج B', 'رده‌بندی طول C (کوتاه/متعارف/کشیده)', 'الگوی AB=CD', 'اهداف ۳۸.۲٪ / ۶۱.۸٪ / ۲۳.۶٪ کل الگو یا ۶۱.۸–۸۱٪ موج C'],
    engineFunctions: ['identifyZigzag', 'calculateZigzagTargets', 'PatternEngines.analyzeZigzag', 'PatternEngines.evaluateZigzagAsABCD', 'PatternEngines.analyzeZigzagWorkflow'],
    summaryMarkdown: 'تشخیص سه گونه زیگزاگ، ارزیابی پوشش B، دسته‌بندی طول موج C و محاسبه تارگت‌های پساالگویی و تلاقی.'
  },
  {
    sessionId: '11',
    branchId: '010-entry-strategy-engine',
    titleFa: 'جلسه ۱۱: استراتژی ورود، تشخیص موج ۲ از A و خرید پله‌ای',
    keyTopicsFa: ['حداقل اصلاح ۵۰٪ و منع FOMO', 'ورود بهینه ۶۱.۸٪ و ۷۸.۶٪ با تایید کندلی', 'Fallback روی ۵۰٪', 'استثنای ۴۲–۴۹.۹٪ ساختارمند', 'قدرت موج قبلی (>۱۶۱.۸٪)', 'خرید تک‌پله‌ای vs دوپله‌ای'],
    engineFunctions: ['PatternEngines.analyzeEntryStrategy', 'PatternEngines.evaluateWave2VsWaveAScenario', 'PatternEngines.evaluatePullbackEntry'],
    summaryMarkdown: 'ارزیابی احتمال موج ۲ در برابر موج A بر مبنای نسبت فیبوناچی، S/R کلاسیک و امضای ساختاری، مسدودسازی ورود در موج ضعیف (<۱۰۰٪) و صدور برنامه پله‌ای با R/R.'
  },
  {
    sessionId: '12-13',
    branchId: '011/012-flat-patterns',
    titleFa: 'جلسات ۱۲ و ۱۳: فلت‌ها (۳-۳-۵)، ۸ زیرگونه و گره‌گشایی موج ۴',
    keyTopicsFa: ['شرط B >= 61.8% A', '۸ زیرگونه فلت (Regular تا Running منسوخ)', 'سیاست عدم معامله در انتهای بازار', 'گره‌گشایی موج ۴ گذشته (Knot-Untangler)'],
    engineFunctions: ['PatternEngines.analyzeFlat', 'PatternEngines.evaluateCorrectionEvolution', 'PatternEngines.evaluateActorStopPsychology', 'PatternEngines.evaluateFlatCountingPriority', 'PatternEngines.evaluateWave4FlatKnotUntangler', 'PatternEngines.evaluateSimpleCountingClassification', 'PatternEngines.evaluatePracticalWave4Flat'],
    summaryMarkdown: 'دسته‌بندی دقیق ۸ نوع فلت با مرزهای ۶۱.۸٪، ۸۱٪، ۱۰۰٪ و ۱۳۸.۲٪؛ کنترل Running Flat؛ گره‌گشایی گذشته بازار بدون ریسک انتهای باز.'
  },
  {
    sessionId: '14-15',
    branchId: '013/014-triangle-patterns',
    titleFa: 'جلسات ۱۴ و ۱۵: مثلث‌ها (A-B-C-D-E) استاندارد و پیشرفته',
    keyTopicsFa: ['فراوانی موج ۴ (۵۰٪)، B (۳۰٪)، ۲ (۲۰٪)', 'ساختار ۳-۳-۳-۳-۳ و A-B-C-D-E', 'همگرا/واگرا/صعودی/نزولی/متقارن', 'محدود vs نامحدود', 'قانون ۵۰٪ هر ضلع', 'تایمینگ باکس سوم (<۶۶.۷٪)', 'مثلث پایانی موج ۵'],
    engineFunctions: ['PatternEngines.analyzeTriangle', 'PatternEngines.evaluateTriangleTradability', 'PatternEngines.evaluateTriangleScope', 'PatternEngines.evaluateTriangle50Retracement', 'PatternEngines.evaluateTriangleBoxTiming', 'PatternEngines.evaluateTriangleTradingEntry', 'PatternEngines.classifyTriangleByLargestWave'],
    summaryMarkdown: 'اعتبارسنجی کامل جایگاه اصلاحی مثلث، رد مستطیل موازی، ارزیابی نایابی، خطوط روند، باکس سوم زمانی و الگوی شکست+پولبک.'
  },
  {
    sessionId: '16-17',
    branchId: '015/016-complex-patterns',
    titleFa: 'جلسات ۱۶ و ۱۷: الگوهای ترکیبی W-X-Y و ماتریس نایابی',
    keyTopicsFa: ['۹ ترکیب استاندارد اصلاحی و ترکیب‌های اصلی (I-X-Z, G-X-F, I-X-I)', 'موج رابط X (حداقل ۳ کندل)', 'اولویت‌بندی ۷ سطحی شمارش', 'تجزیه غیراستاندارد ۵ بخشی (Z-X-F-X-Z روی فارس)'],
    engineFunctions: ['PatternEngines.analyzeComplexPattern', 'PatternEngines.evaluateComplexCombinationSignature', 'PatternEngines.evaluateXWave', 'PatternEngines.selectPatternByCountingPriority', 'PatternEngines.evaluateFarsComplexCase', 'PatternEngines.runSession17ComplexCli'],
    summaryMarkdown: 'تشخیص ترکیب‌های استاندارد و نادر، اعتبارسنجی ۳ قانون بنیادین در ترکیبی، قانون ساده‌شماری Z←Z-X-Z و پرهیز در انتهای باز بازار.'
  },
  {
    sessionId: '18',
    branchId: '017-wave-extension-tmv-engine',
    titleFa: 'جلسه ۱۸: کشیدگی امواج ۱/۳/۵، پروجکشن TMV، PRZ و حد ضرر پلکانی',
    keyTopicsFa: ['شرط <۳۸.۲٪ برای کشیدگی موج ۱ و ۳', 'خطر موج ۵ > ۲۰۰٪', 'TMV Prime / Ideal (Z+Y-X) / Alt (1.618 / 2.618)', 'Trailing Stop پلکانی', 'ممنوعیت رتریسمنت روی موج ۵'],
    engineFunctions: ['ExtensionEngine.calculateTMVTargets', 'PatternEngines.analyzeExtensionAndTrailing', 'PatternEngines.evaluateTmvTrailingStopStep', 'PatternEngines.runSession18ExtensionTmvCli'],
    summaryMarkdown: 'اعتبارسنجی کشیدگی امواج و مدیریت معامله با جابه‌جایی پلکانی استاپ بر پایه تاچ TMV Prime، ۶۱.۸٪ و ۱۰۰٪ و جلوگیری از رتریسمنت اشتباه روی موج ۵.'
  },
  {
    sessionId: '19',
    branchId: '018-eight-waves-characteristics',
    titleFa: 'جلسه ۱۹: شخصیت‌شناسی ۸ موج و چک‌لیست مدیریت سرمایه و ریسک',
    keyTopicsFa: ['شخصیت امواج ۱..۵ و A..C', 'خطای موج ۳ سه‌موجی', 'تطابق ۵(۳)→A(5)', 'پوشش ۹۲٪ موج ۵ توسط C', 'چک‌لیست مدیریت سرمایه، ریسک، سیگنال و پرایس‌اکشن'],
    engineFunctions: ['PatternEngines.analyzeWaveCharacteristics', 'PatternEngines.evaluateCapitalManagementPostChart', 'PatternEngines.evaluateRiskManagementReadiness', 'PatternEngines.runSession19CharacteristicsCli'],
    summaryMarkdown: 'تحلیل رفتاری تک‌تک امواج ۸گانه و ارزیابی آمادگی عملیاتی سرمایه‌گذاری پس از تحلیل نمودار.'
  }
];
