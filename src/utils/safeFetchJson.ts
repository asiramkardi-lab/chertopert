/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Safe JSON response parser for browser fetch calls.
 * Prevents raw `Unexpected token '<', "<html>..." is not valid JSON` crashes when a proxy,
 * gateway (502/504), or upstream endpoint returns an HTML error page instead of JSON.
 */

export async function parseJsonResponseSafely<T>(
  res: Response,
  contextLabelFa = 'سرور'
): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`پاسخ خالی از ${contextLabelFa} دریافت شد (کد ${res.status}). لطفاً دوباره تلاش کنید.`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const looksLikeHtml =
      trimmed.startsWith('<') ||
      /^<!doctype/i.test(trimmed) ||
      /<html[\s>]/i.test(trimmed.slice(0, 200));

    if (looksLikeHtml) {
      if (res.status === 504 || /504|gateway\s*timeout/i.test(trimmed.slice(0, 400))) {
        throw new Error(
          `زمان پاسخ‌دهی ${contextLabelFa} به پایان رسید (504 Gateway Timeout). لطفاً دوباره تلاش کنید یا مدل سریع‌تری انتخاب کنید.`
        );
      }
      if (res.status === 502 || res.status === 503 || /502|503|bad\s*gateway|service\s*unavailable/i.test(trimmed.slice(0, 400))) {
        throw new Error(
          `ارتباط با ${contextLabelFa} موقتاً قطع شد (کد ${res.status || 502}). چند ثانیه صبر کنید و دوباره امتحان کنید.`
        );
      }
      if (res.status === 404) {
        throw new Error(
          `مسیر درخواستی در ${contextLabelFa} یافت نشد (404). لطفاً صفحه را رفرش کنید یا آدرس پروایدر را بررسی نمایید.`
        );
      }
      throw new Error(
        `${contextLabelFa} به‌جای داده JSON یک صفحه HTML برگرداند (کد ${res.status}). ممکن است سرور در حال راه‌اندازی مجدد باشد یا آدرس Base URL پروایدر ناقص باشد (مثلاً فاقد /v1).`
      );
    }

    throw new Error(
      `پاسخ دریافتی از ${contextLabelFa} فرمت معتبر JSON ندارد (کد ${res.status}).`
    );
  }
}
