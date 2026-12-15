/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Global Market-First Symbol Selector (App-Wide Bar + Mobile-First Bottom Sheet / Desktop Command Explorer)
 * Supports seamless switching across Iranian Stock Exchange (TSE), Forex, Crypto, and Commodities/Global Indices
 * with persisted Watchlist Favorites, Cross-Market Recents, Live Price Context, and Instant Search.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Gem,
  Landmark,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  X
} from 'lucide-react';
import { MarketAssetConfig, SUPPORTED_ASSETS } from '../data/sampleMarketData';
import { normalizeForexOrGlobalQuery } from '../engine/marketAggregation';
import { registerCustomMarketAsset, searchRemoteMarketAssets } from '../data/marketDataService';

export type MarketHubKey = 'TSE_IRAN' | 'FOREX' | 'CRYPTO' | 'COMMODITY';
type ModalTabKey = MarketHubKey | 'FAVORITES';

export interface CuratedCatalogEntry extends MarketAssetConfig {
  groupTitleFa: string;
  subtitleFa: string;
  isQuickPin?: boolean;
}

const DEFAULT_TIMEFRAMES = ['1M', '1W', '1D', '4H', '1H', '15M'];
const FAVORITES_STORAGE_KEY = 'fei_favorite_assets_v1';
const RECENTS_STORAGE_KEY = 'fei_recent_assets_v1';
const LAST_BY_HUB_STORAGE_KEY = 'fei_last_asset_by_hub_v1';

const DEFAULT_FAVORITE_IDS = ['BTCUSDT', 'EURUSD', 'XAUUSD', 'TSE_TEDPIX', 'TSE_SHAPNA'];

export const CURATED_MARKET_CATALOG: CuratedCatalogEntry[] = [
  // ── 1. Iranian Stock Market (TSETMC) ──
  {
    id: 'TSE_TEDPIX',
    name: 'شاخص کل بورس تهران (TEDPIX)',
    symbol: 'شاخص کل',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'شاخص کل بورس اوراق بهادار تهران — TSETMC Index API',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص و نمادهای شاخص‌ساز',
    subtitleFa: 'شاخص کل بورس تهران · نمای روزانه تا ماهانه',
    isQuickPin: true
  },
  {
    id: 'TSE_SHAPNA',
    name: 'پالایش نفت اصفهان',
    symbol: 'شپنا',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران — پالایش نفت اصفهان (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص و نمادهای شاخص‌ساز',
    subtitleFa: 'فرآورده‌های نفتی · تعدیل‌شده',
    isQuickPin: true
  },
  {
    id: 'TSE_INS_35366681030756042',
    name: 'پالایش نفت بندرعباس',
    symbol: 'شبندر',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران (TSETMC) — پالایش نفت بندرعباس (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص و نمادهای شاخص‌ساز',
    subtitleFa: 'فرآورده‌های نفتی · تعدیل‌شده'
  },
  {
    id: 'TSE_FARS',
    name: 'صنایع پتروشیمی خلیج فارس',
    symbol: 'فارس',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران — صنایع پتروشیمی خلیج فارس (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص و نمادهای شاخص‌ساز',
    subtitleFa: 'هلدینگ پتروشیمی · تعدیل‌شده'
  },
  {
    id: 'TSE_INS_46348559193224090',
    name: 'فولاد مبارکه اصفهان',
    symbol: 'فولاد',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران (TSETMC) — فولاد مبارکه اصفهان (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات، خودرو و بانکی',
    subtitleFa: 'فلزات اساسی · تعدیل‌شده',
    isQuickPin: true
  },
  {
    id: 'TSE_INS_65883838195688438',
    name: 'ایران‌ خودرو',
    symbol: 'خودرو',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران (TSETMC) — ایران‌ خودرو (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات، خودرو و بانکی',
    subtitleFa: 'خودرو و ساخت قطعات · تعدیل‌شده',
    isQuickPin: true
  },
  {
    id: 'TSE_ZOB',
    name: 'ذوب‌آهن اصفهان',
    symbol: 'ذوب',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران — ذوب‌آهن اصفهان (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات، خودرو و بانکی',
    subtitleFa: 'فلزات اساسی · تعدیل‌شده'
  },
  {
    id: 'TSE_INS_2400322364771558',
    name: 'سرمایه‌گذاری تامین اجتماعی',
    symbol: 'شستا',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران (TSETMC) — سرمایه‌گذاری تامین اجتماعی (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات، خودرو و بانکی',
    subtitleFa: 'شرکت‌های چندرشته‌ای · تعدیل‌شده'
  },
  {
    id: 'TSE_INS_778253364357513',
    name: 'بانک ملت',
    symbol: 'وبملت',
    marketType: 'TSE_IRAN',
    maxAllowedDegree: 4,
    descriptionFa: 'بورس تهران (TSETMC) — بانک ملت (تعدیل‌شده)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات، خودرو و بانکی',
    subtitleFa: 'بانک‌ها و موسسات اعتباری · تعدیل‌شده'
  },

  // ── 2. Forex (Yahoo Finance `yf`) ──
  {
    id: 'EURUSD',
    name: 'یورو / دلار آمریکا',
    symbol: 'EUR/USD',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — جفت‌ارز مرجع EUR/USD',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۴ رقم اعشار',
    isQuickPin: true
  },
  {
    id: 'YAHOO_GBPUSD=X',
    name: 'پوند انگلیس / دلار آمریکا',
    symbol: 'GBP/USD',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — GBP/USD',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۴ رقم اعشار',
    isQuickPin: true
  },
  {
    id: 'YAHOO_USDJPY=X',
    name: 'دلار آمریکا / ین ژاپن',
    symbol: 'USD/JPY',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — USD/JPY',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۳ رقم اعشار',
    isQuickPin: true
  },
  {
    id: 'YAHOO_USDCHF=X',
    name: 'دلار آمریکا / فرانک سوئیس',
    symbol: 'USD/CHF',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — USD/CHF',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۴ رقم اعشار'
  },
  {
    id: 'YAHOO_AUDUSD=X',
    name: 'دلار استرالیا / دلار آمریکا',
    symbol: 'AUD/USD',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — AUD/USD',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۴ رقم اعشار'
  },
  {
    id: 'YAHOO_USDCAD=X',
    name: 'دلار آمریکا / دلار کانادا',
    symbol: 'USD/CAD',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — USD/CAD',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۴ رقم اعشار'
  },
  {
    id: 'YAHOO_NZDUSD=X',
    name: 'دلار نیوزیلند / دلار آمریکا',
    symbol: 'NZD/USD',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — NZD/USD',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای اصلی (Majors)',
    subtitleFa: 'جفت‌ارز اصلی · دقت ۴ رقم اعشار'
  },
  {
    id: 'YAHOO_EURGBP=X',
    name: 'یورو / پوند انگلیس',
    symbol: 'EUR/GBP',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — EUR/GBP',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای فرعی و شاخص دلار',
    subtitleFa: 'جفت‌ارز کراس · اروپا'
  },
  {
    id: 'YAHOO_EURJPY=X',
    name: 'یورو / ین ژاپن',
    symbol: 'EUR/JPY',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — EUR/JPY',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای فرعی و شاخص دلار',
    subtitleFa: 'جفت‌ارز کراس · دقت ۳ رقم اعشار'
  },
  {
    id: 'YAHOO_GBPJPY=X',
    name: 'پوند انگلیس / ین ژاپن',
    symbol: 'GBP/JPY',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'بازار فارکس (Yahoo Finance) — GBP/JPY',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای فرعی و شاخص دلار',
    subtitleFa: 'جفت‌ارز کراس · نوسان بالا'
  },
  {
    id: 'YAHOO_DX-Y.NYB',
    name: 'شاخص دلار آمریکا (DXY)',
    symbol: 'DXY',
    marketType: 'FOREX',
    maxAllowedDegree: 8,
    descriptionFa: 'شاخص دلار آمریکا — Yahoo Finance',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای فرعی و شاخص دلار',
    subtitleFa: 'شاخص مرجع قدرت دلار',
    isQuickPin: true
  },

  // ── 3. Crypto (Binance Spot) ──
  {
    id: 'BTCUSDT',
    name: 'بیت‌کوین / تتر',
    symbol: 'BTC/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بیت‌کوین — نقدشوندگی بالا، تاریخچه عمیق از ماهانه تا ۱۵ دقیقه',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'رمزارزهای مرجع',
    subtitleFa: 'بایننس اسپات · شبانه‌روزی',
    isQuickPin: true
  },
  {
    id: 'ETHUSDT',
    name: 'اتریوم / تتر',
    symbol: 'ETH/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — ETH/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'رمزارزهای مرجع',
    subtitleFa: 'بایننس اسپات · شبانه‌روزی',
    isQuickPin: true
  },
  {
    id: 'SOLUSDT',
    name: 'سولانا / تتر',
    symbol: 'SOL/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — SOL/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'رمزارزهای مرجع',
    subtitleFa: 'بایننس اسپات · شبانه‌روزی',
    isQuickPin: true
  },
  {
    id: 'BNBUSDT',
    name: 'بایننس کوین / تتر',
    symbol: 'BNB/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — BNB/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'رمزارزهای مرجع',
    subtitleFa: 'بایننس اسپات · شبانه‌روزی',
    isQuickPin: true
  },
  {
    id: 'XRPUSDT',
    name: 'ریپل / تتر',
    symbol: 'XRP/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — XRP/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'آلت‌کوین‌های پرمعامله',
    subtitleFa: 'بایننس اسپات · نقدشوندگی بالا'
  },
  {
    id: 'ADAUSDT',
    name: 'کاردانو / تتر',
    symbol: 'ADA/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — ADA/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'آلت‌کوین‌های پرمعامله',
    subtitleFa: 'بایننس اسپات · آلت‌کوین لایه ۱'
  },
  {
    id: 'DOGEUSDT',
    name: 'دوج‌کوین / تتر',
    symbol: 'DOGE/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — DOGE/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'آلت‌کوین‌های پرمعامله',
    subtitleFa: 'بایننس اسپات · نوسان بالا'
  },
  {
    id: 'AVAXUSDT',
    name: 'آوالانچ / تتر',
    symbol: 'AVAX/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — AVAX/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'آلت‌کوین‌های پرمعامله',
    subtitleFa: 'بایننس اسپات · آلت‌کوین لایه ۱'
  },
  {
    id: 'LINKUSDT',
    name: 'چین‌لینک / تتر',
    symbol: 'LINK/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — LINK/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'آلت‌کوین‌های پرمعامله',
    subtitleFa: 'بایننس اسپات · اوراکل'
  },
  {
    id: 'TONUSDT',
    name: 'تون‌کوین / تتر',
    symbol: 'TON/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بایننس اسپات — TON/USDT',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'آلت‌کوین‌های پرمعامله',
    subtitleFa: 'بایننس اسپات · اکوسیستم تلگرام'
  },

  // ── 4. Commodities, Metals & Global Indices ──
  {
    id: 'XAUUSD',
    name: 'انس جهانی طلا (COMEX)',
    symbol: 'XAU/USD',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'انس جهانی طلا — ساختار منظم از ماهانه تا یک‌ساعته',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات گران‌بها و انرژی',
    subtitleFa: 'کامودیتی · Yahoo Finance',
    isQuickPin: true
  },
  {
    id: 'YAHOO_SI=F',
    name: 'انس جهانی نقره (COMEX)',
    symbol: 'XAG/USD',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'انس جهانی نقره — Yahoo Finance (SI=F)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات گران‌بها و انرژی',
    subtitleFa: 'کامودیتی · Yahoo Finance',
    isQuickPin: true
  },
  {
    id: 'YAHOO_CL=F',
    name: 'نفت خام آمریکا (WTI)',
    symbol: 'WTI',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'نفت خام سبک WTI — Yahoo Finance (CL=F)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'فلزات گران‌بها و انرژی',
    subtitleFa: 'انرژی · معاملات آتی',
    isQuickPin: true
  },
  {
    id: 'YAHOO_^GSPC',
    name: 'شاخص S&P 500 آمریکا',
    symbol: 'SPX',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'شاخص ۵۰۰ شرکت برتر آمریکا — Yahoo Finance (^GSPC)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص‌ها و سهام جهانی',
    subtitleFa: 'شاخص بورس آمریکا',
    isQuickPin: true
  },
  {
    id: 'YAHOO_^IXIC',
    name: 'شاخص نزدک (NASDAQ)',
    symbol: 'IXIC',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'شاخص کامپوزیت نزدک — Yahoo Finance (^IXIC)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص‌ها و سهام جهانی',
    subtitleFa: 'شاخص فناوری آمریکا'
  },
  {
    id: 'YAHOO_AAPL',
    name: 'سهام اپل (Apple)',
    symbol: 'AAPL',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'بورس نزدک آمریکا — Apple Inc.',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص‌ها و سهام جهانی',
    subtitleFa: 'سهام جهانی · NASDAQ'
  },
  {
    id: 'YAHOO_NVDA',
    name: 'سهام انویدیا (NVIDIA)',
    symbol: 'NVDA',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'بورس نزدک آمریکا — NVIDIA Corp.',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'شاخص‌ها و سهام جهانی',
    subtitleFa: 'سهام جهانی · NASDAQ'
  }
];

export function getMarketHubForType(marketType: MarketAssetConfig['marketType']): MarketHubKey {
  if (marketType === 'TSE_IRAN') return 'TSE_IRAN';
  if (marketType === 'FOREX') return 'FOREX';
  if (marketType === 'CRYPTO') return 'CRYPTO';
  return 'COMMODITY';
}

export function isLtrTickerSymbol(asset: Pick<MarketAssetConfig, 'marketType' | 'symbol'>): boolean {
  return asset.marketType !== 'TSE_IRAN';
}

export function getMarketHubMeta(hub: MarketHubKey): {
  labelFa: string;
  compactFa: string;
  shortFa: string;
  sourceFa: string;
  rulesHintFa: string;
  searchPlaceholderFa: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  activeTabBg: string;
} {
  if (hub === 'TSE_IRAN') {
    return {
      labelFa: 'بورس ایران',
      compactFa: 'بورس',
      shortFa: 'بورس تهران (TSETMC)',
      sourceFa: 'TSETMC · تعدیل‌شده',
      rulesHintFa: 'تایم‌فریم‌های معتبر: ماهانه تا ۴ ساعته · سقف ۴ درجه موج‌شماری · تعدیل خودکار افزایش سرمایه و سود',
      searchPlaceholderFa: 'جستجو در بورس ایران: شپنا، فملی، خودرو، شاخص کل یا کد نماد...',
      accentText: 'text-emerald-700 dark:text-emerald-300',
      accentBg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
      accentBorder: 'border-emerald-500/35',
      activeTabBg: 'bg-emerald-600 text-white'
    };
  }
  if (hub === 'FOREX') {
    return {
      labelFa: 'فارکس',
      compactFa: 'فارکس',
      shortFa: 'فارکس (Yahoo Finance)',
      sourceFa: 'Yahoo Finance · FX',
      rulesHintFa: 'تایم‌فریم‌های معتبر: ماهانه تا ۱۵ دقیقه · دقت استاندارد پیپ · امکان تایپ مستقیم جفت‌ارز مثل AUD/CAD',
      searchPlaceholderFa: 'جستجو یا تایپ جفت‌ارز: EURUSD، GBP/USD، USDJPY، CADJPY...',
      accentText: 'text-sky-700 dark:text-sky-300',
      accentBg: 'bg-sky-500/10 dark:bg-sky-500/15',
      accentBorder: 'border-sky-500/35',
      activeTabBg: 'bg-sky-600 text-white'
    };
  }
  if (hub === 'CRYPTO') {
    return {
      labelFa: 'کریپتو',
      compactFa: 'کریپتو',
      shortFa: 'رمزارزها (Binance Spot)',
      sourceFa: 'Binance Spot · 24/7',
      rulesHintFa: 'تایم‌فریم‌های معتبر: ماهانه تا ۱۵ دقیقه · نقدشوندگی ۲۴ ساعته و تاریخچه عمیق چنددرجه‌ای',
      searchPlaceholderFa: 'جستجوی رمزارز: BTC، ETH، SOL، XRP، TON، LINK...',
      accentText: 'text-indigo-700 dark:text-indigo-300',
      accentBg: 'bg-indigo-500/10 dark:bg-indigo-500/15',
      accentBorder: 'border-indigo-500/35',
      activeTabBg: 'bg-indigo-600 text-white'
    };
  }
  return {
    labelFa: 'طلا و جهانی',
    compactFa: 'طلا/جهانی',
    shortFa: 'طلا، کامودیتی و شاخص‌ها',
    sourceFa: 'COMEX · Global Indices',
    rulesHintFa: 'انس طلا، نقره، نفت WTI و شاخص‌های جهانی (S&P 500، نزدک، سهام آمریکا) از ماهانه تا ۱ ساعته',
    searchPlaceholderFa: 'جستجوی طلا، نقره، نفت یا سهام جهانی: XAU/USD، SPX، AAPL، NVDA...',
    accentText: 'text-amber-700 dark:text-amber-300',
    accentBg: 'bg-amber-500/10 dark:bg-amber-500/15',
    accentBorder: 'border-amber-500/35',
    activeTabBg: 'bg-amber-600 text-white'
  };
}

export function MarketHubIcon({ hub, className = 'w-3.5 h-3.5' }: { hub: MarketHubKey; className?: string }) {
  switch (hub) {
    case 'TSE_IRAN':
      return <Landmark className={className} />;
    case 'FOREX':
      return <ArrowLeftRight className={className} />;
    case 'CRYPTO':
      return <Coins className={className} />;
    case 'COMMODITY':
      return <Gem className={className} />;
  }
}

function formatCompactPrice(price: number | null | undefined, marketType: MarketAssetConfig['marketType']): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) return '';
  if (marketType === 'TSE_IRAN') {
    return Math.round(price).toLocaleString('en-US');
  }
  const abs = Math.abs(price);
  if (abs >= 1000) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (abs >= 10) return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  if (abs >= 0.1) return price.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return price.toLocaleString('en-US', { minimumFractionDigits: 5, maximumFractionDigits: 6 });
}

function loadStringArrayFromStorage(key: string, fallback: string[]): string[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string' && v.length > 0);
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function loadLastByHub(): Record<MarketHubKey, string> {
  const defaults: Record<MarketHubKey, string> = {
    TSE_IRAN: 'TSE_SHAPNA',
    FOREX: 'EURUSD',
    CRYPTO: 'BTCUSDT',
    COMMODITY: 'XAUUSD'
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(LAST_BY_HUB_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<MarketHubKey, string>>;
    return {
      TSE_IRAN: parsed.TSE_IRAN || defaults.TSE_IRAN,
      FOREX: parsed.FOREX || defaults.FOREX,
      CRYPTO: parsed.CRYPTO || defaults.CRYPTO,
      COMMODITY: parsed.COMMODITY || defaults.COMMODITY
    };
  } catch {
    return defaults;
  }
}

// Register all curated assets immediately so synchronous lookup & live fetch always resolve them cleanly
for (const entry of CURATED_MARKET_CATALOG) {
  if (!SUPPORTED_ASSETS.some(a => a.id === entry.id)) {
    registerCustomMarketAsset(entry);
  }
}

export interface MarketSymbolSelectorProps {
  currentAsset: MarketAssetConfig;
  allAssets: MarketAssetConfig[];
  customAssets: MarketAssetConfig[];
  isMarketLoading: boolean;
  liveSourceLabel: string | null;
  latestPrice?: number | null;
  priceChangePct?: number | null;
  externalOpenNonce?: number;
  onSelectAsset: (asset: MarketAssetConfig) => void;
  onRefreshMarketData: () => void;
  rightSlot?: React.ReactNode;
}

const HUB_ORDER: MarketHubKey[] = ['TSE_IRAN', 'FOREX', 'CRYPTO', 'COMMODITY'];

export const MarketSymbolSelector: React.FC<MarketSymbolSelectorProps> = ({
  currentAsset,
  allAssets,
  customAssets,
  isMarketLoading,
  liveSourceLabel,
  latestPrice,
  priceChangePct,
  externalOpenNonce,
  onSelectAsset,
  onRefreshMarketData,
  rightSlot
}) => {
  const activeMarketHub = getMarketHubForType(currentAsset.marketType);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState<ModalTabKey>(activeMarketHub);
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<MarketAssetConfig[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [includeOtherMarkets, setIncludeOtherMarkets] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    loadStringArrayFromStorage(FAVORITES_STORAGE_KEY, DEFAULT_FAVORITE_IDS)
  );
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    loadStringArrayFromStorage(RECENTS_STORAGE_KEY, [currentAsset.id])
  );

  // Remember the user's most recently selected symbol per market hub
  const lastAssetByHubRef = useRef<Record<MarketHubKey, string>>(loadLastByHub());

  useEffect(() => {
    lastAssetByHubRef.current[activeMarketHub] = currentAsset.id;
    try {
      window.localStorage.setItem(LAST_BY_HUB_STORAGE_KEY, JSON.stringify(lastAssetByHubRef.current));
    } catch {
      // Ignore storage write errors
    }
    setRecentIds(prev => {
      const next = [currentAsset.id, ...prev.filter(id => id !== currentAsset.id)].slice(0, 8);
      try {
        window.localStorage.setItem(RECENTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, [activeMarketHub, currentAsset.id]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const lastExternalOpenNonceRef = useRef<number>(externalOpenNonce ?? 0);

  const openModalOnTab = useCallback((tab: ModalTabKey) => {
    setSelectedTab(tab);
    setSearchQuery('');
    setRemoteResults([]);
    setIncludeOtherMarkets(false);
    setHighlightedIndex(0);
    setModalOpen(true);
  }, []);

  // Support programmatic open from parent (Command Palette, AI Workspace, etc.)
  useEffect(() => {
    if (!externalOpenNonce || externalOpenNonce === lastExternalOpenNonceRef.current) return;
    lastExternalOpenNonceRef.current = externalOpenNonce;
    openModalOnTab(activeMarketHub);
  }, [externalOpenNonce, activeMarketHub, openModalOnTab]);

  // Global Alt+S shortcut (no conflict with Ctrl+K Command Palette) and Escape handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's' && !isEditable) {
        e.preventDefault();
        setModalOpen(prev => {
          const next = !prev;
          if (next) {
            setSelectedTab(getMarketHubForType(currentAsset.marketType));
            setSearchQuery('');
            setRemoteResults([]);
            setIncludeOtherMarkets(false);
            setHighlightedIndex(0);
          }
          return next;
        });
      } else if (e.key === 'Escape' && modalOpen) {
        e.preventDefault();
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, currentAsset.marketType]);

  // Focus search input automatically on tablet/desktop when opening (avoid jarring mobile keyboard popup)
  useEffect(() => {
    if (!modalOpen) return;
    if (typeof window !== 'undefined' && window.innerWidth < 640) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [modalOpen, selectedTab]);

  // Remote live search debounced while modal is open
  useEffect(() => {
    if (!modalOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setRemoteResults([]);
      setRemoteLoading(false);
      return;
    }
    let cancelled = false;
    setRemoteLoading(true);
    const timer = window.setTimeout(() => {
      void searchRemoteMarketAssets(trimmed)
        .then(res => {
          if (!cancelled) setRemoteResults(res);
        })
        .finally(() => {
          if (!cancelled) setRemoteLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [modalOpen, searchQuery]);

  // Toggle favorite star
  const toggleFavorite = useCallback((assetId: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setFavoriteIds(prev => {
      const exists = prev.includes(assetId);
      const next = exists ? prev.filter(id => id !== assetId) : [assetId, ...prev];
      try {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const assetByIdMap = useMemo(() => {
    const map = new Map<string, MarketAssetConfig>();
    for (const a of CURATED_MARKET_CATALOG) map.set(a.id, a);
    for (const a of allAssets) {
      if (!map.has(a.id)) map.set(a.id, a);
    }
    for (const a of customAssets) map.set(a.id, a);
    return map;
  }, [allAssets, customAssets]);

  const favoriteAssets = useMemo(
    () =>
      favoriteIds
        .map(id => assetByIdMap.get(id))
        .filter((a): a is MarketAssetConfig => Boolean(a)),
    [favoriteIds, assetByIdMap]
  );

  const recentAssets = useMemo(
    () =>
      recentIds
        .map(id => assetByIdMap.get(id))
        .filter((a): a is MarketAssetConfig => Boolean(a)),
    [recentIds, assetByIdMap]
  );

  // Quick bar pins for the currently active market only
  const quickPinsForActiveMarket = useMemo(() => {
    const pins = CURATED_MARKET_CATALOG.filter(
      item => getMarketHubForType(item.marketType) === activeMarketHub && item.isQuickPin
    );
    const hasCurrentInPins = pins.some(p => p.id === currentAsset.id);
    if (!hasCurrentInPins) {
      return [currentAsset, ...pins.slice(0, 3)];
    }
    return pins;
  }, [activeMarketHub, currentAsset]);

  // Switch market from the global bar cleanly (restores last used asset in that market)
  const handleSwitchMarketHub = (hub: MarketHubKey) => {
    if (hub === activeMarketHub) {
      openModalOnTab(hub);
      return;
    }
    const preferredId = lastAssetByHubRef.current[hub];
    const target =
      assetByIdMap.get(preferredId) ||
      CURATED_MARKET_CATALOG.find(a => getMarketHubForType(a.marketType) === hub);
    if (target) {
      registerCustomMarketAsset(target);
      onSelectAsset(target);
    }
  };

  const handleChooseFromModal = (asset: MarketAssetConfig) => {
    registerCustomMarketAsset(asset);
    lastAssetByHubRef.current[getMarketHubForType(asset.marketType)] = asset.id;
    onSelectAsset(asset);
    setModalOpen(false);
  };

  // Curated groups for selected modal hub (when search is empty)
  const groupedHubSections = useMemo(() => {
    if (selectedTab === 'FAVORITES') {
      return {
        recentForHub: [] as MarketAssetConfig[],
        groups: [['نمادهای نشان‌شده در همه بازارها', favoriteAssets]] as Array<[string, MarketAssetConfig[]]>
      };
    }

    const entries = CURATED_MARKET_CATALOG.filter(
      item => getMarketHubForType(item.marketType) === selectedTab
    );
    const recentForHub = customAssets.filter(
      c =>
        getMarketHubForType(c.marketType) === selectedTab &&
        !entries.some(e => e.id === c.id)
    );

    const groups = new Map<string, CuratedCatalogEntry[]>();
    for (const item of entries) {
      const existing = groups.get(item.groupTitleFa);
      if (existing) existing.push(item);
      else groups.set(item.groupTitleFa, [item]);
    }
    return {
      recentForHub,
      groups: Array.from(groups.entries()) as Array<[string, MarketAssetConfig[]]>
    };
  }, [selectedTab, customAssets, favoriteAssets]);

  // Combined search results (instant local + instant FX pair parser + remote API)
  const visibleSearchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return [];

    const searchAllMarkets = includeOtherMarkets || selectedTab === 'FAVORITES';
    const qLower = trimmed.toLowerCase();
    const map = new Map<string, MarketAssetConfig>();

    // 1. Instant direct Forex / Global parser
    if (selectedTab === 'FOREX' || selectedTab === 'COMMODITY' || searchAllMarkets) {
      const directFx = normalizeForexOrGlobalQuery(trimmed);
      if (
        directFx &&
        (searchAllMarkets || getMarketHubForType(directFx.marketType) === selectedTab)
      ) {
        const cfg: MarketAssetConfig = {
          id: directFx.assetId,
          name: directFx.name,
          symbol: directFx.pairSymbol,
          marketType: directFx.marketType,
          maxAllowedDegree: directFx.marketType === 'FOREX' ? 8 : 6,
          descriptionFa: directFx.descriptionFa,
          timeframes: DEFAULT_TIMEFRAMES
        };
        map.set(cfg.id, cfg);
      }
    }

    // 2. Local curated + custom assets matching query
    const pool: MarketAssetConfig[] = [...CURATED_MARKET_CATALOG, ...customAssets];
    for (const item of pool) {
      const itemHub = getMarketHubForType(item.marketType);
      if (!searchAllMarkets && itemHub !== selectedTab) continue;
      const hay = `${item.symbol} ${item.name} ${item.descriptionFa} ${item.id}`.toLowerCase();
      if (hay.includes(qLower)) {
        map.set(item.id, item);
      }
    }

    // 3. Remote live results from /api/market/search
    for (const item of remoteResults) {
      const itemHub = getMarketHubForType(item.marketType);
      if (!searchAllMarkets && itemHub !== selectedTab) continue;
      if (!map.has(item.id)) {
        map.set(item.id, item);
      }
    }

    return Array.from(map.values());
  }, [searchQuery, selectedTab, includeOtherMarkets, customAssets, remoteResults]);

  // Flat list of currently displayed modal options for keyboard navigation
  const flatSelectableItems = useMemo(() => {
    if (searchQuery.trim()) return visibleSearchResults;
    const list: MarketAssetConfig[] = [...groupedHubSections.recentForHub];
    for (const [, items] of groupedHubSections.groups) {
      list.push(...items);
    }
    return list;
  }, [searchQuery, visibleSearchResults, groupedHubSections]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery, selectedTab, includeOtherMarkets]);

  const handleModalInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatSelectableItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(i => (i + 1) % flatSelectableItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(i => (i - 1 + flatSelectableItems.length) % flatSelectableItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = flatSelectableItems[highlightedIndex];
      if (picked) handleChooseFromModal(picked);
    }
  };

  const activeHubMeta = getMarketHubMeta(activeMarketHub);
  const modalHubMeta = selectedTab === 'FAVORITES' ? null : getMarketHubMeta(selectedTab);
  const formattedPrice = formatCompactPrice(latestPrice, currentAsset.marketType);
  const hasChange = typeof priceChangePct === 'number' && Number.isFinite(priceChangePct);
  const isPositiveChange = hasChange && (priceChangePct as number) >= 0;

  return (
    <>
      {/* ═══════════════════════════════════════════════════════════════════════
          GLOBAL PERSISTENT MARKET & SYMBOL CONTEXT BAR (Active Across Entire App)
          Mobile-First: 1 sleek thumb-friendly row + quick market selector trigger
          Desktop: 4-Market segmented switcher + Live Ticker + Quick Pins + Right Slot
         ═══════════════════════════════════════════════════════════════════════ */}
      <div
        data-testid="global-market-symbol-bar"
        className="bg-white/95 dark:bg-[#090e1a]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800/85 px-2 sm:px-3.5 lg:px-4 py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 relative z-30 min-w-0 transition-colors duration-200"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          {/* 1. Desktop/Tablet 4-Market Segmented Switcher (1-tap jump between TSE, Forex, Crypto, Gold) */}
          <div
            role="group"
            aria-label="انتخاب سریع بازار معاملاتی"
            data-testid="global-market-hub-switcher"
            className="hidden md:flex items-center bg-slate-100/95 dark:bg-slate-950/90 border border-slate-200/90 dark:border-slate-800 rounded-xl p-0.5 shrink-0"
          >
            {HUB_ORDER.map(hub => {
              const meta = getMarketHubMeta(hub);
              const isActive = hub === activeMarketHub;
              return (
                <button
                  key={hub}
                  type="button"
                  data-testid={`market-hub-btn-${hub}`}
                  onClick={() => handleSwitchMarketHub(hub)}
                  title={`بازار ${meta.labelFa} — ${meta.sourceFa}`}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isActive
                      ? `${meta.activeTabBg} shadow-xs`
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/75 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <MarketHubIcon hub={hub} className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">{meta.labelFa}</span>
                  <span className="lg:hidden">{meta.compactFa}</span>
                </button>
              );
            })}
          </div>

          {/* 2. Primary Unified Symbol & Market Explorer Trigger (44px thumb target on mobile) */}
          <button
            type="button"
            data-testid="global-symbol-trigger"
            onClick={() => openModalOnTab(activeMarketHub)}
            aria-haspopup="dialog"
            aria-expanded={modalOpen}
            title="انتخاب یا جستجوی نماد در بورس ایران، فارکس، کریپتو و طلا (Alt+S)"
            className="group flex items-center justify-between sm:justify-start gap-2 min-h-[42px] md:min-h-[34px] px-2.5 sm:px-3 py-1 rounded-xl bg-slate-50 hover:bg-slate-100/95 dark:bg-[#0e1628] dark:hover:bg-[#141f38] border border-slate-200/95 dark:border-slate-700/90 hover:border-indigo-400/70 dark:hover:border-indigo-500/60 text-slate-900 dark:text-slate-100 transition-colors min-w-0 flex-1 sm:flex-initial max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-7 h-7 md:w-6 md:h-6 rounded-lg flex items-center justify-center shrink-0 ${activeHubMeta.accentBg} ${activeHubMeta.accentText}`}
              >
                <MarketHubIcon hub={activeMarketHub} className="w-3.5 h-3.5" />
              </span>

              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0 text-right">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    dir={isLtrTickerSymbol(currentAsset) ? 'ltr' : 'rtl'}
                    className="text-xs sm:text-[13px] font-extrabold text-slate-950 dark:text-white whitespace-nowrap tabular-nums truncate"
                  >
                    {currentAsset.symbol}
                  </span>
                  <span className={`md:hidden text-[10.5px] font-semibold whitespace-nowrap ${activeHubMeta.accentText}`}>
                    · {activeHubMeta.compactFa}
                  </span>
                </div>
                <span className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[140px] sm:max-w-[155px]">
                  {currentAsset.name}
                </span>
              </div>
            </div>

            {/* Live Price & Delta (tabular-nums) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {formattedPrice && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-1.5 items-end border-r border-slate-200/90 dark:border-slate-700/80 pr-2">
                  <span
                    dir="ltr"
                    className="font-mono text-[11.5px] sm:text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap"
                  >
                    {formattedPrice}
                  </span>
                  {hasChange && (
                    <span
                      dir="ltr"
                      className={`inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold tabular-nums whitespace-nowrap ${
                        isPositiveChange
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isPositiveChange ? (
                        <TrendingUp className="w-2.5 h-2.5 shrink-0" />
                      ) : (
                        <TrendingDown className="w-2.5 h-2.5 shrink-0" />
                      )}
                      {`${isPositiveChange ? '+' : ''}${(priceChangePct as number).toFixed(2)}%`}
                    </span>
                  )}
                </div>
              )}

              <kbd
                dir="ltr"
                className="hidden xl:inline-block text-[10px] font-mono text-slate-500 dark:text-slate-400 border border-slate-300/90 dark:border-slate-700 rounded px-1 py-0.25 whitespace-nowrap"
              >
                Alt+S
              </kbd>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors shrink-0" />
            </div>
          </button>

          {/* 3. Mobile 1-Tap Watchlist/Favorites Trigger (< md) */}
          <button
            type="button"
            onClick={() => openModalOnTab('FAVORITES')}
            aria-label="نمادهای نشان‌شده و تغییر سریع بازار"
            title="نمادهای نشان‌شده"
            className="md:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-800 text-amber-600 dark:text-amber-400 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Star className="w-4 h-4 fill-current" />
          </button>

          {/* 4. Active-Market Quick-Switch Strip (Desktop xl+) */}
          <div className="hidden 2xl:flex items-center bg-slate-100/90 dark:bg-slate-950/90 border border-slate-200/90 dark:border-slate-800/90 rounded-xl p-0.5 shrink-0">
            {quickPinsForActiveMarket.slice(0, 4).map(pin => {
              const selected = pin.id === currentAsset.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => {
                    registerCustomMarketAsset(pin);
                    onSelectAsset(pin);
                  }}
                  dir={isLtrTickerSymbol(pin) ? 'ltr' : 'rtl'}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    selected
                      ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {pin.symbol}
                </button>
              );
            })}
          </div>

          {/* 5. Quiet Unboxed Live Data Source Metadata (Desktop xl+) */}
          <div className="hidden xl:flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="truncate max-w-[180px]">
              {liveSourceLabel || activeHubMeta.sourceFa}
            </span>
          </div>

          {/* 6. Live Refresh Action */}
          <button
            type="button"
            onClick={onRefreshMarketData}
            disabled={isMarketLoading}
            aria-label="به‌روزرسانی داده‌های زنده نماد"
            title="به‌روزرسانی داده‌های زنده نماد"
            className="min-h-[42px] min-w-[42px] md:min-h-[34px] md:min-w-[34px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900/90 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-50 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isMarketLoading ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''}`} />
          </button>
        </div>

        {/* Optional Contextual Right Slot (e.g. Studio Timeframes) */}
        {rightSlot && (
          <div className="min-w-0 shrink overflow-x-auto scrollbar-none max-w-[44vw] sm:max-w-none">
            {rightSlot}
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          GLOBAL MARKET & SYMBOL EXPLORER
          Mobile (<640px): Native Slide-Up Bottom Sheet (rounded-t-3xl, 44px+ rows)
          Tablet/Desktop (sm+): Centered High-Density Pro Command Modal
         ═══════════════════════════════════════════════════════════════════════ */}
      {modalOpen && (
        <div
          data-testid="global-symbol-explorer-backdrop"
          className="fixed inset-0 z-[1050] bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-start justify-center p-0 sm:p-5 sm:pt-10"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="انتخاب سراسری بازار و نماد"
            data-testid="global-symbol-explorer-modal"
            onClick={e => e.stopPropagation()}
            className="fei-sheet-up w-full sm:max-w-3xl bg-white dark:bg-[#0b1120] border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[84dvh] pb-safe"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <span className="w-11 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
            </div>

            {/* Modal Header */}
            <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-slate-200/90 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white truncate">
                  انتخاب بازار و نماد معاملاتی
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  تغییر نماد به‌صورت سراسری روی ویزارد، پیش‌بین هوش مصنوعی و میزکار اعمال می‌شود
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="بستن پنجره انتخاب نماد"
                className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input + 4-Market + Favorites Tabs */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50/90 dark:bg-[#090e1a] border-b border-slate-200/90 dark:border-slate-800/80 space-y-3 shrink-0">
              {/* Instant Universal Search */}
              <div className="flex items-center gap-2.5 min-h-[46px] bg-white dark:bg-slate-950 border border-slate-300/90 dark:border-slate-700/90 focus-within:border-indigo-500 dark:focus-within:border-indigo-400 rounded-xl px-3.5 transition-colors">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-testid="global-symbol-search-input"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={handleModalInputKeyDown}
                  placeholder={
                    modalHubMeta
                      ? modalHubMeta.searchPlaceholderFa
                      : 'جستجوی سریع در همه بازارها: BTC، EURUSD، شپنا، فولاد، XAUUSD...'
                  }
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none py-2.5"
                />
                {remoteLoading && (
                  <RefreshCw className="w-4 h-4 text-indigo-600 dark:text-indigo-400 animate-spin shrink-0" />
                )}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="پاک کردن جستجو"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Market Selector Tabs (Scrollable 1-line on mobile, 5-column clean grid on sm+) */}
              <div
                role="tablist"
                aria-label="بازارهای پشتیبانی‌شده"
                className="flex sm:grid sm:grid-cols-5 gap-1.5 overflow-x-auto scrollbar-none pb-0.5 sm:pb-0"
              >
                {HUB_ORDER.map(hub => {
                  const meta = getMarketHubMeta(hub);
                  const isTabActive = selectedTab === hub;
                  const count = CURATED_MARKET_CATALOG.filter(
                    c => getMarketHubForType(c.marketType) === hub
                  ).length;
                  return (
                    <button
                      key={hub}
                      role="tab"
                      type="button"
                      data-testid={`explorer-tab-${hub}`}
                      aria-selected={isTabActive}
                      onClick={() => setSelectedTab(hub)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-right flex items-center sm:flex-col sm:items-start justify-center gap-2 sm:gap-0.5 whitespace-nowrap shrink-0 transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        isTabActive
                          ? `${meta.activeTabBg} border-transparent shadow-sm`
                          : 'bg-white dark:bg-slate-900/75 border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full gap-1.5">
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                          <MarketHubIcon hub={hub} className="w-3.5 h-3.5 shrink-0" />
                          <span>{meta.labelFa}</span>
                        </span>
                        <span
                          className={`font-mono text-[10px] tabular-nums ${
                            isTabActive ? 'text-white/85' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <span
                        className={`hidden sm:block text-[10px] truncate max-w-full ${
                          isTabActive ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {meta.sourceFa}
                      </span>
                    </button>
                  );
                })}

                {/* Watchlist / Favorites Tab */}
                <button
                  role="tab"
                  type="button"
                  data-testid="explorer-tab-FAVORITES"
                  aria-selected={selectedTab === 'FAVORITES'}
                  onClick={() => setSelectedTab('FAVORITES')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-right flex items-center sm:flex-col sm:items-start justify-center gap-2 sm:gap-0.5 whitespace-nowrap shrink-0 transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    selectedTab === 'FAVORITES'
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 border-transparent shadow-sm'
                      : 'bg-white dark:bg-slate-900/75 border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Star
                        className={`w-3.5 h-3.5 shrink-0 ${
                          selectedTab === 'FAVORITES' ? 'fill-current' : 'text-amber-500'
                        }`}
                      />
                      <span>نشان‌شده‌ها</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        selectedTab === 'FAVORITES'
                          ? 'opacity-80'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {favoriteAssets.length}
                    </span>
                  </div>
                  <span
                    className={`hidden sm:block text-[10px] truncate max-w-full ${
                      selectedTab === 'FAVORITES'
                        ? 'opacity-80'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    واچ‌لیست شخصی شما
                  </span>
                </button>
              </div>

              {/* Cross-Market Recent Quick-Jump Strip (1-tap jump between recently visited markets) */}
              {!searchQuery.trim() && recentAssets.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-0.5">
                  <span className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pl-1">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>اخیر:</span>
                  </span>
                  {recentAssets.slice(0, 6).map(item => {
                    const isCurrent = item.id === currentAsset.id;
                    const itemHub = getMarketHubForType(item.marketType);
                    const itemMeta = getMarketHubMeta(itemHub);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleChooseFromModal(item)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                          isCurrent
                            ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-400/70 dark:border-indigo-500/60 text-indigo-800 dark:text-indigo-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <MarketHubIcon hub={itemHub} className={`w-3 h-3 shrink-0 ${itemMeta.accentText}`} />
                        <span dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'} className="tabular-nums">
                          {item.symbol}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Contextual Rules Hint + Search All Markets Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="leading-relaxed">
                  {modalHubMeta
                    ? modalHubMeta.rulesHintFa
                    : 'نمادهای ستاره‌دار شما از بورس ایران، فارکس، کریپتو و طلا برای جابه‌جایی سریع'}
                </span>
                {searchQuery.trim() && selectedTab !== 'FAVORITES' && (
                  <button
                    type="button"
                    onClick={() => setIncludeOtherMarkets(v => !v)}
                    className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-semibold underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    {includeOtherMarkets ? `فقط ${modalHubMeta?.labelFa}` : 'جستجو در همه بازارها'}
                  </button>
                )}
              </div>
            </div>

            {/* Directory / Live Search Results Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
              {searchQuery.trim() ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pb-1.5 border-b border-slate-200/80 dark:border-slate-800/70">
                    <span>
                      {remoteLoading
                        ? `در حال جستجوی زنده...`
                        : `${visibleSearchResults.length} نماد یافت شد`}
                    </span>
                    <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
                      انتخاب با کلیک یا کلید Enter
                    </span>
                  </div>

                  {!remoteLoading && visibleSearchResults.length === 0 ? (
                    <div className="py-10 text-center space-y-2.5">
                      <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                        نمادی با عبارت «{searchQuery.trim()}» در{' '}
                        {modalHubMeta ? modalHubMeta.labelFa : 'نشان‌شده‌ها'} یافت نشد.
                      </p>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        {selectedTab === 'FOREX'
                          ? 'می‌توانید کد جفت‌ارز را به‌صورت ۶ حرفی مثل GBPUSD یا EUR/JPY وارد کنید.'
                          : selectedTab === 'TSE_IRAN'
                          ? 'نام شرکت یا نماد فارسی (مثل فملی، کگل، شستا) یا کد ۱۲/۱۷ رقمی TSETMC را وارد کنید.'
                          : 'نماد رمزارز (مثل AVAX، SUI) یا تیکر جهانی (مثل TSLA، GOLD) را امتحان کنید.'}
                      </p>
                      {!includeOtherMarkets && selectedTab !== 'FAVORITES' && (
                        <button
                          type="button"
                          onClick={() => setIncludeOtherMarkets(true)}
                          className="mt-2 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 border border-indigo-200 dark:border-indigo-500/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
                        >
                          جستجو در همه بازارها (بورس، فارکس، کریپتو و طلا)
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {visibleSearchResults.map((item, idx) => {
                        const isSelected = item.id === currentAsset.id;
                        const isFocused = idx === highlightedIndex;
                        const isFav = favoriteIds.includes(item.id);
                        const itemHub = getMarketHubForType(item.marketType);
                        const itemMeta = getMarketHubMeta(itemHub);
                        return (
                          <div
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleChooseFromModal(item)}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleChooseFromModal(item);
                              }
                            }}
                            className={`min-h-[60px] text-right px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              isSelected
                                ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500/70 text-slate-950 dark:text-white'
                                : isFocused
                                ? 'bg-slate-100 dark:bg-slate-800/85 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100'
                                : 'bg-slate-50/70 hover:bg-slate-100/90 dark:bg-slate-900/55 dark:hover:bg-slate-800/80 border-slate-200/90 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${itemMeta.accentBg} ${itemMeta.accentText}`}
                              >
                                <MarketHubIcon hub={itemHub} className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'}
                                    className="text-xs sm:text-[13px] font-bold text-slate-950 dark:text-white tabular-nums truncate"
                                  >
                                    {item.symbol}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                                  <span className={`text-[10.5px] font-medium truncate ${itemMeta.accentText}`}>
                                    {itemMeta.labelFa}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {item.name}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isSelected && (
                                <span className="flex items-center gap-1 text-[10.5px] text-indigo-700 dark:text-indigo-300 font-bold">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>فعال</span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={e => toggleFavorite(item.id, e)}
                                aria-label={isFav ? 'حذف از نشان‌شده‌ها' : 'افزودن به نشان‌شده‌ها'}
                                className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                                  isFav
                                    ? 'text-amber-500 hover:bg-amber-500/10'
                                    : 'text-slate-300 hover:text-amber-500 dark:text-slate-600 dark:hover:text-amber-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {groupedHubSections.recentForHub.length > 0 && (
                    <section className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400 pb-1 border-b border-slate-200/80 dark:border-slate-800/70">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>نمادهای جستجوشده اخیر در {modalHubMeta?.labelFa}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {groupedHubSections.recentForHub.map(item => {
                          const isSelected = item.id === currentAsset.id;
                          const isFav = favoriteIds.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => handleChooseFromModal(item)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleChooseFromModal(item);
                                }
                              }}
                              className={`min-h-[56px] text-right px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                isSelected
                                  ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500/70 text-slate-950 dark:text-white'
                                  : 'bg-slate-50/70 hover:bg-slate-100/90 dark:bg-slate-900/55 dark:hover:bg-slate-800/80 border-slate-200/90 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <div className="min-w-0">
                                <div
                                  dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'}
                                  className="text-xs font-bold text-slate-950 dark:text-white tabular-nums truncate"
                                >
                                  {item.symbol}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {item.name}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                                <button
                                  type="button"
                                  onClick={e => toggleFavorite(item.id, e)}
                                  aria-label={isFav ? 'حذف از نشان‌شده‌ها' : 'افزودن به نشان‌شده‌ها'}
                                  className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg transition-colors ${
                                    isFav
                                      ? 'text-amber-500 hover:bg-amber-500/10'
                                      : 'text-slate-300 hover:text-amber-500 dark:text-slate-600 dark:hover:text-amber-400'
                                  }`}
                                >
                                  <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {selectedTab === 'FAVORITES' && favoriteAssets.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <Star className="w-7 h-7 text-slate-300 dark:text-slate-700 mx-auto" />
                      <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                        هنوز نمادی را نشان‌دار نکرده‌اید
                      </p>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                        روی آیکون ستاره کنار هر نماد در بورس ایران، فارکس یا کریپتو بزنید تا در واچ‌لیست شخصی شما ذخیره شود.
                      </p>
                    </div>
                  ) : (
                    groupedHubSections.groups.map(([groupTitle, items]) => (
                      <section key={groupTitle} className="space-y-2">
                        <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-700 dark:text-slate-300 pb-1.5 border-b border-slate-200/80 dark:border-slate-800/70">
                          <span>{groupTitle}</span>
                          <span className="font-mono text-[10.5px] font-normal text-slate-400 dark:text-slate-500 tabular-nums">
                            {items.length} نماد
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {items.map(item => {
                            const isSelected = item.id === currentAsset.id;
                            const isFav = favoriteIds.includes(item.id);
                            const itemHub = getMarketHubForType(item.marketType);
                            const itemMeta = getMarketHubMeta(itemHub);
                            const subtitle = 'subtitleFa' in item ? (item as CuratedCatalogEntry).subtitleFa : item.descriptionFa;
                            return (
                              <div
                                key={item.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => handleChooseFromModal(item)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleChooseFromModal(item);
                                  }
                                }}
                                className={`min-h-[60px] text-right px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                  isSelected
                                    ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500/70 text-slate-950 dark:text-white'
                                    : 'bg-slate-50/70 hover:bg-slate-100/90 dark:bg-slate-900/55 dark:hover:bg-slate-800/80 border-slate-200/90 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {selectedTab === 'FAVORITES' && (
                                    <span
                                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${itemMeta.accentBg} ${itemMeta.accentText}`}
                                    >
                                      <MarketHubIcon hub={itemHub} className="w-4 h-4" />
                                    </span>
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'}
                                        className="text-xs sm:text-[13px] font-bold text-slate-950 dark:text-white tabular-nums shrink-0"
                                      >
                                        {item.symbol}
                                      </span>
                                      <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                        {item.name}
                                      </span>
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {selectedTab === 'FAVORITES'
                                        ? `${itemMeta.labelFa} · ${itemMeta.sourceFa}`
                                        : subtitle}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {isSelected && (
                                    <span className="flex items-center gap-1 text-[10.5px] text-indigo-700 dark:text-indigo-300 font-bold">
                                      <Check className="w-3.5 h-3.5" />
                                      <span className="hidden xs:inline">فعال</span>
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={e => toggleFavorite(item.id, e)}
                                    aria-label={isFav ? 'حذف از نشان‌شده‌ها' : 'افزودن به نشان‌شده‌ها'}
                                    className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                                      isFav
                                        ? 'text-amber-500 hover:bg-amber-500/10'
                                        : 'text-slate-300 hover:text-amber-500 dark:text-slate-600 dark:hover:text-amber-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
