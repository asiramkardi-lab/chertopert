/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Market-First Symbol Selector (Context Bar + Command Explorer Modal)
 * Organizes assets cleanly by market (Iranian Stock Market TSE vs Forex vs Crypto & Commodities)
 * with instant local filtering, live backend search, keyboard navigation, and RTL-safe ticker formatting.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  RefreshCw,
  Search,
  X
} from 'lucide-react';
import { MarketAssetConfig, SUPPORTED_ASSETS } from '../data/sampleMarketData';
import { normalizeForexOrGlobalQuery } from '../engine/marketAggregation';
import { registerCustomMarketAsset, searchRemoteMarketAssets } from '../data/marketDataService';

export type MarketHubKey = 'TSE_IRAN' | 'FOREX' | 'CRYPTO_COMMODITY';

export interface CuratedCatalogEntry extends MarketAssetConfig {
  groupTitleFa: string;
  subtitleFa: string;
  isQuickPin?: boolean;
}

const DEFAULT_TIMEFRAMES = ['1M', '1W', '1D', '4H', '1H', '15M'];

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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — جفت‌ارز مرجع EUR/USD',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — GBP/USD',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — USD/JPY',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — USD/CHF',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — AUD/USD',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — USD/CAD',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — NZD/USD',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — EUR/GBP',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — EUR/JPY',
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
    descriptionFa: 'بازار فارکس (Yahoo Finance · yf) — GBP/JPY',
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
    descriptionFa: 'شاخص دلار آمریکا — Yahoo Finance (yf)',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'جفت‌ارزهای فرعی و شاخص دلار',
    subtitleFa: 'شاخص مرجع قدرت دلار',
    isQuickPin: true
  },

  // ── 3. Crypto & Commodities ──
  {
    id: 'BTCUSDT',
    name: 'بیت‌کوین / تتر',
    symbol: 'BTC/USDT',
    marketType: 'CRYPTO',
    maxAllowedDegree: 8,
    descriptionFa: 'بیت‌کوین — نقدشوندگی بالا، تاریخچه عمیق از ماهانه تا ۱۵ دقیقه',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'رمزارزها و فلزات گران‌بها',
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
    groupTitleFa: 'رمزارزها و فلزات گران‌بها',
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
    groupTitleFa: 'رمزارزها و فلزات گران‌بها',
    subtitleFa: 'بایننس اسپات · شبانه‌روزی'
  },
  {
    id: 'XAUUSD',
    name: 'انس جهانی طلا (COMEX)',
    symbol: 'XAU/USD',
    marketType: 'COMMODITY',
    maxAllowedDegree: 6,
    descriptionFa: 'انس جهانی طلا — ساختار منظم از ماهانه تا یک‌ساعته',
    timeframes: DEFAULT_TIMEFRAMES,
    groupTitleFa: 'رمزارزها و فلزات گران‌بها',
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
    groupTitleFa: 'رمزارزها و فلزات گران‌بها',
    subtitleFa: 'کامودیتی · Yahoo Finance'
  }
];

export function getMarketHubForType(marketType: MarketAssetConfig['marketType']): MarketHubKey {
  if (marketType === 'TSE_IRAN') return 'TSE_IRAN';
  if (marketType === 'FOREX') return 'FOREX';
  return 'CRYPTO_COMMODITY';
}

export function isLtrTickerSymbol(asset: Pick<MarketAssetConfig, 'marketType' | 'symbol'>): boolean {
  return asset.marketType !== 'TSE_IRAN';
}

export function getMarketHubMeta(hub: MarketHubKey): {
  labelFa: string;
  shortFa: string;
  sourceFa: string;
  rulesHintFa: string;
  searchPlaceholderFa: string;
} {
  if (hub === 'TSE_IRAN') {
    return {
      labelFa: 'بورس ایران',
      shortFa: 'بورس تهران (TSETMC)',
      sourceFa: 'TSETMC · تعدیل‌شده',
      rulesHintFa: 'تایم‌فریم‌های معتبر: ماهانه تا ۴ ساعته · سقف ۴ درجه موج‌شماری · تعدیل خودکار افزایش سرمایه و سود',
      searchPlaceholderFa: 'جستجو در بورس ایران: شپنا، فملی، خودرو، شاخص کل یا کد نماد...'
    };
  }
  if (hub === 'FOREX') {
    return {
      labelFa: 'فارکس',
      shortFa: 'فارکس (Yahoo Finance · yf)',
      sourceFa: 'Yahoo Finance · yf',
      rulesHintFa: 'تایم‌فریم‌های معتبر: ماهانه تا ۱۵ دقیقه · دقت استاندارد پیپ · امکان تایپ مستقیم جفت‌ارز مثل AUD/CAD',
      searchPlaceholderFa: 'جستجو یا تایپ جفت‌ارز: EURUSD، GBP/USD، USDJPY، CADJPY...'
    };
  }
  return {
    labelFa: 'کریپتو و طلا',
    shortFa: 'رمزارزها و کامودیتی',
    sourceFa: 'Binance · Yahoo Finance',
    rulesHintFa: 'تایم‌فریم‌های معتبر: ماهانه تا ۱۵ دقیقه (طلا از ۱ ساعته) · تاریخچه عمیق برای شمارش چنددرجه‌ای',
    searchPlaceholderFa: 'جستجوی رمزارز، طلا یا سهام جهانی: BTC، ETH، XAU/USD، AAPL...'
  };
}

// Register all curated assets immediately so synchronous lookup & live fetch always resolve them cleanly
for (const entry of CURATED_MARKET_CATALOG) {
  if (!SUPPORTED_ASSETS.some(a => a.id === entry.id)) {
    registerCustomMarketAsset(entry);
  }
}

interface MarketSymbolSelectorProps {
  currentAsset: MarketAssetConfig;
  allAssets: MarketAssetConfig[];
  customAssets: MarketAssetConfig[];
  isMarketLoading: boolean;
  liveSourceLabel: string | null;
  onSelectAsset: (asset: MarketAssetConfig) => void;
  onRefreshMarketData: () => void;
  rightSlot?: React.ReactNode;
}

const HUB_ORDER: MarketHubKey[] = ['TSE_IRAN', 'FOREX', 'CRYPTO_COMMODITY'];

export const MarketSymbolSelector: React.FC<MarketSymbolSelectorProps> = ({
  currentAsset,
  allAssets,
  customAssets,
  isMarketLoading,
  liveSourceLabel,
  onSelectAsset,
  onRefreshMarketData,
  rightSlot
}) => {
  const activeMarketHub = getMarketHubForType(currentAsset.marketType);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedHub, setSelectedHub] = useState<MarketHubKey>(activeMarketHub);
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<MarketAssetConfig[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [includeOtherMarkets, setIncludeOtherMarkets] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  // Remember the user's most recently selected symbol per market hub
  const lastAssetByHubRef = useRef<Record<MarketHubKey, string>>({
    TSE_IRAN: 'TSE_SHAPNA',
    FOREX: 'EURUSD',
    CRYPTO_COMMODITY: 'BTCUSDT'
  });
  lastAssetByHubRef.current[activeMarketHub] = currentAsset.id;

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keep modal hub synced with active asset when opening
  const openModalOnHub = (hub: MarketHubKey) => {
    setSelectedHub(hub);
    setSearchQuery('');
    setRemoteResults([]);
    setIncludeOtherMarkets(false);
    setHighlightedIndex(0);
    setModalOpen(true);
  };

  // Global Cmd/Ctrl+K shortcut and Escape handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModalOpen(prev => {
          const next = !prev;
          if (next) {
            setSelectedHub(getMarketHubForType(currentAsset.marketType));
            setSearchQuery('');
            setRemoteResults([]);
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

  useEffect(() => {
    if (!modalOpen) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [modalOpen, selectedHub]);

  // Remote search debounced while modal is open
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
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [modalOpen, searchQuery]);

  // Quick bar pins for the currently active market only (never mixing TSE/Forex/Crypto together)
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

  // Switch market from the bar cleanly (restores last used asset in that market)
  const handleSwitchMarketHub = (hub: MarketHubKey) => {
    if (hub === activeMarketHub) {
      openModalOnHub(hub);
      return;
    }
    const preferredId = lastAssetByHubRef.current[hub];
    const target =
      allAssets.find(a => a.id === preferredId) ||
      CURATED_MARKET_CATALOG.find(a => a.id === preferredId) ||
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
    const entries = CURATED_MARKET_CATALOG.filter(
      item => getMarketHubForType(item.marketType) === selectedHub
    );
    const recentForHub = customAssets.filter(
      c =>
        getMarketHubForType(c.marketType) === selectedHub &&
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
      groups: Array.from(groups.entries())
    };
  }, [selectedHub, customAssets]);

  // Combined search results (instant local + instant FX pair parser + remote API)
  const visibleSearchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return [];

    const qLower = trimmed.toLowerCase();
    const map = new Map<string, MarketAssetConfig>();

    // 1. Instant direct Forex parser when on Forex tab (or cross-market)
    if (selectedHub === 'FOREX' || includeOtherMarkets) {
      const directFx = normalizeForexOrGlobalQuery(trimmed);
      if (directFx && (directFx.marketType === 'FOREX' || includeOtherMarkets)) {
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
      if (!includeOtherMarkets && itemHub !== selectedHub) continue;
      const hay = `${item.symbol} ${item.name} ${item.descriptionFa} ${item.id}`.toLowerCase();
      if (hay.includes(qLower)) {
        map.set(item.id, item);
      }
    }

    // 3. Remote live results from /api/market/search
    for (const item of remoteResults) {
      const itemHub = getMarketHubForType(item.marketType);
      if (!includeOtherMarkets && itemHub !== selectedHub) continue;
      if (!map.has(item.id)) {
        map.set(item.id, item);
      }
    }

    return Array.from(map.values());
  }, [searchQuery, selectedHub, includeOtherMarkets, customAssets, remoteResults]);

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
  }, [searchQuery, selectedHub, includeOtherMarkets]);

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

  const modalHubMeta = getMarketHubMeta(selectedHub);
  const activeHubMeta = getMarketHubMeta(activeMarketHub);

  return (
    <>
      {/* Workspace Context Bar: Ultra-compact single-row on mobile (<768px), rich segmented controls on md+ */}
      <div className="bg-white/95 dark:bg-[#090e1a] border-b border-slate-200 dark:border-slate-800/80 px-2 sm:px-4 py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 relative z-30 min-w-0 transition-colors duration-200">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          {/* 1. Desktop/Tablet Market Switcher (Hidden on tiny phones; accessible inside sheet trigger on <768px) */}
          <div
            role="group"
            aria-label="انتخاب بازار معاملاتی"
            className="hidden md:flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 shrink-0"
          >
            {HUB_ORDER.map(hub => {
              const meta = getMarketHubMeta(hub);
              const isActive = hub === activeMarketHub;
              return (
                <button
                  key={hub}
                  type="button"
                  onClick={() => handleSwitchMarketHub(hub)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {meta.labelFa}
                </button>
              );
            })}
          </div>

          {/* 2. Unified Market & Active Symbol Selector Trigger */}
          <button
            type="button"
            onClick={() => openModalOnHub(activeMarketHub)}
            aria-haspopup="dialog"
            aria-expanded={modalOpen}
            title="انتخاب یا جستجوی نماد بر اساس بازار (Ctrl+K)"
            className="flex items-center gap-1.5 sm:gap-2 min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl sm:rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0e1628] dark:hover:bg-[#131d35] border border-slate-300 dark:border-slate-700/90 hover:border-cyan-500/50 text-slate-900 dark:text-slate-100 transition-colors min-w-0 max-w-full shrink-0 sm:shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Search className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="md:hidden text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap shrink-0">
              {activeHubMeta.labelFa}
            </span>
            <span className="md:hidden text-slate-400 dark:text-slate-700 shrink-0">·</span>
            <span
              dir={isLtrTickerSymbol(currentAsset) ? 'ltr' : 'rtl'}
              className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums truncate max-w-[110px] sm:max-w-none"
            >
              {currentAsset.symbol}
            </span>
            <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              {currentAsset.name}
            </span>
            <span className="hidden lg:inline text-[10px] font-mono text-slate-500 border border-slate-300 dark:border-slate-800 rounded px-1 py-0.25 whitespace-nowrap">
              Ctrl+K
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          </button>

          {/* 3. Single-Market Quick Switch Strip (Desktop) */}
          <div className="hidden xl:flex items-center bg-slate-100 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800/90 rounded-lg p-0.5 shrink-0">
            {quickPinsForActiveMarket.map(pin => {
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
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    selected
                      ? 'bg-white text-cyan-700 shadow-sm dark:bg-slate-800 dark:text-cyan-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {pin.symbol}
                </button>
              );
            })}
          </div>

          {/* 4. Unboxed Live Data Source & Refresh */}
          <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
            <span className="truncate max-w-[230px]">
              {liveSourceLabel || activeHubMeta.sourceFa}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefreshMarketData}
            disabled={isMarketLoading}
            aria-label="به‌روزرسانی داده‌های واقعی کندل‌ها"
            title="به‌روزرسانی داده‌های واقعی کندل‌ها"
            className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-xl sm:rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 disabled:opacity-50 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isMarketLoading ? 'animate-spin text-cyan-600 dark:text-cyan-400' : ''}`} />
          </button>
        </div>

        {rightSlot && (
          <div className="min-w-0 shrink overflow-x-auto scrollbar-none max-w-[52vw] sm:max-w-none">
            {rightSlot}
          </div>
        )}
      </div>

      {/* Market-First Symbol Explorer Modal (Slide-up Bottom Sheet on Mobile, Centered Dialog on Tablet/Desktop) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-start justify-center p-0 sm:p-6 sm:pt-12"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="انتخاب بازار و نماد"
            onClick={e => e.stopPropagation()}
            className="fei-sheet-up w-full max-w-2xl bg-white dark:bg-[#0b1120] border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[85dvh] pb-safe"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
            </div>

            {/* Modal Header */}
            <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  انتخاب بازار و نماد تحلیلی
                </h2>
                <p className="text-[11px] sm:text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  بازار را انتخاب کنید و نماد را از فهرست یا جستجوی زنده برگزینید
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="بستن پنجره انتخاب نماد"
                className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 rounded-xl sm:rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Market Tabs + Live Search */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-[#090e1a] border-b border-slate-200 dark:border-slate-800/80 space-y-3">
              <div
                role="tablist"
                aria-label="بازارهای پشتیبانی‌شده"
                className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-1"
              >
                {HUB_ORDER.map(hub => {
                  const meta = getMarketHubMeta(hub);
                  const isTabActive = hub === selectedHub;
                  return (
                    <button
                      key={hub}
                      role="tab"
                      type="button"
                      aria-selected={isTabActive}
                      onClick={() => setSelectedHub(hub)}
                      className={`min-h-[42px] px-2.5 py-1.5 rounded-lg text-right transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        isTabActive
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-900/80'
                      }`}
                    >
                      <div className="text-xs font-bold whitespace-nowrap">{meta.labelFa}</div>
                      <div
                        className={`text-[10px] truncate ${
                          isTabActive ? 'text-indigo-100/90' : 'text-slate-500'
                        }`}
                      >
                        {meta.sourceFa}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 min-h-[44px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 focus-within:border-cyan-500/60 rounded-xl px-3">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={handleModalInputKeyDown}
                  placeholder={modalHubMeta.searchPlaceholderFa}
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none py-2"
                />
                {remoteLoading && (
                  <RefreshCw className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 animate-spin shrink-0" />
                )}
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="پاک کردن جستجو"
                    className="p-1 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>{modalHubMeta.rulesHintFa}</span>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setIncludeOtherMarkets(v => !v)}
                    className="text-cyan-700 hover:text-cyan-600 dark:text-cyan-300 dark:hover:text-cyan-200 underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    {includeOtherMarkets ? `فقط ${modalHubMeta.labelFa}` : 'جستجو در همه بازارها'}
                  </button>
                )}
              </div>
            </div>

            {/* Directory / Search Results Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
              {searchQuery.trim() ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-200 dark:border-slate-800/70">
                    <span>
                      {remoteLoading
                        ? `در حال جستجوی زنده در ${modalHubMeta.labelFa}...`
                        : `${visibleSearchResults.length} نماد یافت شد`}
                    </span>
                    <span className="text-slate-500">انتخاب با کلیک یا Enter</span>
                  </div>

                  {!remoteLoading && visibleSearchResults.length === 0 ? (
                    <div className="py-8 text-center space-y-2">
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        نمادی با عبارت «{searchQuery.trim()}» در {modalHubMeta.labelFa} یافت نشد.
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {selectedHub === 'FOREX'
                          ? 'می‌توانید کد جفت‌ارز را به‌صورت ۶ حرفی مثل GBPUSD یا EUR/JPY وارد کنید.'
                          : selectedHub === 'TSE_IRAN'
                          ? 'نام شرکت یا نماد فارسی (مثل فملی، کگل، شستا) یا کد ۱۲/۱۷ رقمی TSETMC را وارد کنید.'
                          : 'نماد رمزارز (مثل AVAX) یا تیکر جهانی را امتحان کنید.'}
                      </p>
                      {!includeOtherMarkets && (
                        <button
                          type="button"
                          onClick={() => setIncludeOtherMarkets(true)}
                          className="mt-2 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-cyan-700 dark:text-cyan-300 transition-colors"
                        >
                          جستجو در همه بازارها
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {visibleSearchResults.map((item, idx) => {
                        const isSelected = item.id === currentAsset.id;
                        const isFocused = idx === highlightedIndex;
                        const itemMeta = getMarketHubMeta(getMarketHubForType(item.marketType));
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleChooseFromModal(item)}
                            className={`min-h-[54px] text-right px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                              isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-400 dark:border-indigo-500/70 text-slate-950 dark:text-white'
                                : isFocused
                                ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100'
                                : 'bg-slate-50/80 hover:bg-slate-100 dark:bg-slate-900/55 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'}
                                  className="text-xs font-bold text-slate-900 dark:text-white tabular-nums truncate"
                                >
                                  {item.symbol}
                                </span>
                                <span className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                                  {itemMeta.labelFa}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {item.name}
                              </div>
                            </div>
                            {isSelected && (
                              <span className="flex items-center gap-1 text-[10.5px] text-cyan-700 dark:text-cyan-300 shrink-0 font-semibold">
                                <Check className="w-3.5 h-3.5" />
                                <span>فعال</span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {groupedHubSections.recentForHub.length > 0 && (
                    <section className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400 pb-1 border-b border-slate-200 dark:border-slate-800/70">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        <span>انتخاب‌های اخیر شما در {modalHubMeta.labelFa}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {groupedHubSections.recentForHub.map(item => {
                          const isSelected = item.id === currentAsset.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleChooseFromModal(item)}
                              className={`min-h-[52px] text-right px-3 py-2 rounded-xl border transition-colors flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                                isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-400 dark:border-indigo-500/70 text-slate-950 dark:text-white'
                                  : 'bg-slate-50/80 hover:bg-slate-100 dark:bg-slate-900/55 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <div className="min-w-0">
                                <div
                                  dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'}
                                  className="text-xs font-bold text-slate-900 dark:text-white tabular-nums truncate"
                                >
                                  {item.symbol}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {item.name}
                                </div>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {groupedHubSections.groups.map(([groupTitle, items]) => (
                    <section key={groupTitle} className="space-y-2">
                      <div className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 pb-1 border-b border-slate-200 dark:border-slate-800/70">
                        {groupTitle}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {items.map(item => {
                          const isSelected = item.id === currentAsset.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleChooseFromModal(item)}
                              className={`min-h-[56px] text-right px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                                isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-400 dark:border-indigo-500/70 text-slate-950 dark:text-white'
                                  : 'bg-slate-50/80 hover:bg-slate-100 dark:bg-slate-900/55 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    dir={isLtrTickerSymbol(item) ? 'ltr' : 'rtl'}
                                    className="text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                                  >
                                    {item.symbol}
                                  </span>
                                  <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                    {item.name}
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-slate-500 truncate mt-0.5">
                                  {item.subtitleFa}
                                </div>
                              </div>
                              {isSelected && (
                                <span className="flex items-center gap-1 text-[10.5px] text-cyan-700 dark:text-cyan-300 shrink-0 font-semibold">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>فعال</span>
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
