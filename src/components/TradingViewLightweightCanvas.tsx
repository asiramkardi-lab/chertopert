/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView Lightweight Charts v5.3.0 HTML5 Canvas Engine
 * Provides authentic TradingView Candlestick / Hollow / Heikin-Ashi / Bar / Line / Area / Baseline
 * rendering, multi-pane Volume / RSI / MACD / EMA / SMA / Bollinger / VWAP indicators,
 * native Log / Percent / Inverted price scaling, Magnet crosshair, PNG screenshot export,
 * and a pixel-accurate coordinate bridge for interactive Elliott Wave & PRZ/TMV overlays.
 */

import React, { useEffect, useLayoutEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
import {
  createChart,
  ColorType,
  CrosshairMode,
  PriceScaleMode as TvPriceScaleMode,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  BaselineSeries,
  HistogramSeries,
  IChartApi,
  ISeriesApi,
  SeriesType,
  UTCTimestamp,
  Logical,
  LineStyle
} from 'lightweight-charts';
import { Candle } from '../types/elliott';
import {
  ChartStyleType,
  PriceScaleMode,
  toHeikinAshi,
  computeEMA,
  computeSMA,
  computeBollingerBands,
  computeRSI,
  computeMACD,
  computeVWAP,
  getPriceFormatForCandles,
  roundByPrecision
} from '../engine/chartToolsEngine';
import { ChartStudioTheme, DEFAULT_CHART_THEME, hexToRgba, isLightHexColor } from '../engine/chartTheme';

export interface TradingViewCanvasBridge {
  isReady: () => boolean;
  isReadyForDataset: (datasetKey: string) => boolean;
  getX: (candleIndex: number) => number | null;
  getY: (price: number) => number | null;
  getIndexAndPrice: (x: number, y: number) => { candleIndex: number; price: number } | null;
  getPlotGeometry: () => {
    plotWidth: number;
    plotHeight: number;
    priceScaleWidth: number;
    paneCount: number;
  };
  fitContent: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  getVisibleLogicalRange: () => { from: number; to: number } | null;
  setVisibleLogicalRange: (from: number, to: number) => void;
  resetAutoScale: () => void;
  takeScreenshot: () => HTMLCanvasElement | null;
}

export interface TradingViewLightweightCanvasProps {
  candles: Candle[];
  timeframe: string;
  assetSymbol: string;
  chartStyle: ChartStyleType;
  scaleMode: PriceScaleMode;
  invertScale: boolean;
  magnetMode: boolean;
  autoScale: boolean;
  showVolume: boolean;
  showEMA20: boolean;
  showEMA50: boolean;
  showEMA200: boolean;
  showSMA20: boolean;
  showBB: boolean;
  showVWAP: boolean;
  showRSI: boolean;
  showMACD: boolean;
  lockNavigation?: boolean;
  theme?: ChartStudioTheme;
  onViewportChange: () => void;
  onCrosshairChange?: (info: { candleIndex: number | null; price: number | null; x: number | null; y: number | null }) => void;
  onEngineAvailabilityChange?: (available: boolean) => void;
}

function normalizeUniqueUtcTimestamps(candles: Candle[]): UTCTimestamp[] {
  const out: UTCTimestamp[] = [];
  let prev = 0;
  for (let i = 0; i < candles.length; i++) {
    const raw = candles[i].timestamp;
    let sec = Number.isFinite(raw) ? Math.floor(raw > 1e12 ? raw / 1000 : raw) : 1700000000 + i * 3600;
    if (sec <= prev) {
      sec = prev + 60;
    }
    prev = sec;
    out.push(sec as UTCTimestamp);
  }
  return out;
}

export const TradingViewLightweightCanvas = forwardRef<TradingViewCanvasBridge, TradingViewLightweightCanvasProps>(
  (props, ref) => {
    const {
      candles,
      timeframe,
      assetSymbol,
      chartStyle,
      scaleMode,
      invertScale,
      magnetMode,
      autoScale,
      showVolume,
      showEMA20,
      showEMA50,
      showEMA200,
      showSMA20,
      showBB,
      showVWAP,
      showRSI,
      showMACD,
      lockNavigation = false,
      theme = DEFAULT_CHART_THEME,
      onViewportChange,
      onCrosshairChange,
      onEngineAvailabilityChange
    } = props;
    const activeTheme = theme || DEFAULT_CHART_THEME;
    const containerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
    const indicatorSeriesRefs = useRef<ISeriesApi<SeriesType>[]>([]);
    const isReadyRef = useRef<boolean>(false);
    const candlesLenRef = useRef<number>(candles.length);
    const refLowPriceRef = useRef<number>(candles[0]?.low ?? 90);
    const refHighPriceRef = useRef<number>(candles[0]?.high ?? 110);
    const scaleModeRef = useRef<PriceScaleMode>(scaleMode);
    const lastViewportSigRef = useRef<string>('');
    const rafSyncRef = useRef<number>(0);
    const burstFramesLeftRef = useRef<number>(0);
    const settleTimerRef = useRef<number>(0);
    const prevDatasetKeyRef = useRef<string>('');
    const committedDatasetKeyRef = useRef<string>('');
    const settledDatasetKeyRef = useRef<string>('');
    const pricePrecisionRef = useRef<number>(2);
    const [chartInstanceSeq, setChartInstanceSeq] = useState<number>(0);

    scaleModeRef.current = scaleMode;

    const onViewportChangeRef = useRef(onViewportChange);
    onViewportChangeRef.current = onViewportChange;
    const onCrosshairChangeRef = useRef(onCrosshairChange);
    onCrosshairChangeRef.current = onCrosshairChange;
    const onAvailabilityRef = useRef(onEngineAvailabilityChange);
    onAvailabilityRef.current = onEngineAvailabilityChange;

    const hasSettledCoordinateProjection = (): boolean => {
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      if (!isReadyRef.current || !chart || !series) return false;
      const pane = chart.paneSize(0);
      if (!pane || pane.width <= 0 || pane.height <= 0) return false;
      const lr = chart.timeScale().getVisibleLogicalRange();
      if (!lr || !Number.isFinite(Number(lr.from)) || !Number.isFinite(Number(lr.to))) return false;
      const yLo = series.priceToCoordinate(refLowPriceRef.current);
      const yHi = series.priceToCoordinate(refHighPriceRef.current);
      if (yLo === null || yHi === null) return false;
      const nLo = Number(yLo);
      const nHi = Number(yHi);
      return Number.isFinite(nLo) && Number.isFinite(nHi) && Math.abs(nLo - nHi) > 0.5;
    };

    const computeViewportSignature = () => {
      const chart = chartRef.current;
      const series = mainSeriesRef.current;
      if (!chart || !series) return '';
      const lr = chart.timeScale().getVisibleLogicalRange();
      const pane = chart.paneSize(0);
      const rsw = chart.priceScale('right', 0).width();
      const yLow = series.priceToCoordinate(refLowPriceRef.current);
      const yHigh = series.priceToCoordinate(refHighPriceRef.current);
      const f = (n: number | null | undefined) =>
        n !== null && n !== undefined && Number.isFinite(n) ? (Math.round(n * 20) / 20).toFixed(2) : 'n';
      return `${settledDatasetKeyRef.current}|${f(lr?.from)}|${f(lr?.to)}|${Math.round(pane.width)}|${Math.round(pane.height)}|${Math.round(rsw)}|${f(yLow)}|${f(yHigh)}`;
    };

    const runSyncBurstFrame = () => {
      let justSettled = false;
      if (
        committedDatasetKeyRef.current &&
        settledDatasetKeyRef.current !== committedDatasetKeyRef.current &&
        hasSettledCoordinateProjection()
      ) {
        settledDatasetKeyRef.current = committedDatasetKeyRef.current;
        justSettled = true;
      }
      const sig = computeViewportSignature();
      if (justSettled || (sig && sig !== lastViewportSigRef.current)) {
        if (sig) lastViewportSigRef.current = sig;
        onViewportChangeRef.current();
        // Keep watching while inertial zoom or auto-price-scale is still settling
        burstFramesLeftRef.current = Math.max(burstFramesLeftRef.current, 10);
      }
      if (burstFramesLeftRef.current > 0) {
        burstFramesLeftRef.current -= 1;
        rafSyncRef.current = requestAnimationFrame(runSyncBurstFrame);
      } else {
        rafSyncRef.current = 0;
      }
    };

    const scheduleViewportSync = (immediate = false, settleFrames = 14) => {
      if (immediate) {
        const sig = computeViewportSignature();
        if (sig) lastViewportSigRef.current = sig;
        onViewportChangeRef.current();
      }
      burstFramesLeftRef.current = Math.max(burstFramesLeftRef.current, settleFrames);
      if (!rafSyncRef.current) {
        rafSyncRef.current = requestAnimationFrame(runSyncBurstFrame);
      }
    };

    const displayCandles = useMemo(
      () => (chartStyle === 'HEIKIN_ASHI' ? toHeikinAshi(candles) : candles),
      [candles, chartStyle]
    );
    const utcTimes = useMemo(() => normalizeUniqueUtcTimestamps(displayCandles), [displayCandles]);

    // Compute two distinct reference prices for the incoming dataset (applied atomically inside layout effect)
    const datasetBounds = useMemo(() => {
      if (displayCandles.length === 0) return { lo: 90, hi: 110 };
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < displayCandles.length; i++) {
        if (displayCandles[i].low < lo) lo = displayCandles[i].low;
        if (displayCandles[i].high > hi) hi = displayCandles[i].high;
      }
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        return {
          lo,
          hi: hi > lo ? hi : lo + Math.max(1e-4, Math.abs(lo) * 0.01)
        };
      }
      return { lo: 90, hi: 110 };
    }, [displayCandles]);

    // Mount TradingView Lightweight Charts instance once BEFORE series hydration layout effect runs
    useIsomorphicLayoutEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      // Guard for headless/JSDOM environments without HTMLCanvasElement 2D context
      try {
        const probe = document.createElement('canvas');
        if (!probe.getContext || !probe.getContext('2d')) {
          isReadyRef.current = false;
          onAvailabilityRef.current?.(false);
          return;
        }
      } catch {
        isReadyRef.current = false;
        onAvailabilityRef.current?.(false);
        return;
      }

      const initialW = el.clientWidth || 800;
      const initialH = el.clientHeight || 500;
      const isMobileInit = initialW < 480;
      const isTabletInit = initialW >= 480 && initialW < 880;
      let prevObservedWidth = initialW;
      let prevObservedHeight = initialH;

      let chart: IChartApi;
      const initIsLightBg = isLightHexColor(activeTheme.priceAction.backgroundColor);
      try {
        chart = createChart(el, {
          autoSize: true,
          layout: {
            background: { type: ColorType.Solid, color: activeTheme.priceAction.backgroundColor },
            textColor: initIsLightBg ? '#475569' : '#94a3b8',
            fontFamily: "'JetBrains Mono', 'Plus Jakarta Sans', 'Vazirmatn', sans-serif",
            fontSize: isMobileInit ? 10.5 : isTabletInit ? 11 : 11.5,
            panes: {
              separatorColor: initIsLightBg ? '#cbd5e1' : '#1e293b',
              separatorHoverColor: '#38bdf8',
              enableResize: true
            }
          },
          grid: {
            vertLines: {
              visible: activeTheme.priceAction.gridOpacity > 0.02,
              color: hexToRgba(activeTheme.priceAction.gridColor, activeTheme.priceAction.gridOpacity),
              style: LineStyle.Solid
            },
            horzLines: {
              visible: activeTheme.priceAction.gridOpacity > 0.02,
              color: hexToRgba(activeTheme.priceAction.gridColor, activeTheme.priceAction.gridOpacity),
              style: LineStyle.Solid
            }
          },
          crosshair: {
            mode: CrosshairMode.Magnet,
            vertLine: {
              color: initIsLightBg ? 'rgba(71, 85, 105, 0.35)' : 'rgba(148, 163, 184, 0.35)',
              width: 1,
              style: LineStyle.Solid,
              labelBackgroundColor: initIsLightBg ? '#0f172a' : '#1e293b'
            },
            horzLine: {
              color: initIsLightBg ? 'rgba(71, 85, 105, 0.35)' : 'rgba(148, 163, 184, 0.35)',
              width: 1,
              style: LineStyle.Solid,
              labelBackgroundColor: initIsLightBg ? '#0f172a' : '#1e293b'
            }
          },
          rightPriceScale: {
            borderColor: initIsLightBg ? '#cbd5e1' : '#1e293b',
            autoScale: true,
            minimumWidth: isMobileInit ? 46 : isTabletInit ? 52 : 58,
            scaleMargins: {
              top: 0.1,
              bottom: 0.14
            }
          },
          timeScale: {
            borderColor: initIsLightBg ? '#cbd5e1' : '#1e293b',
            rightOffset: isMobileInit ? 2 : isTabletInit ? 5 : 8,
            barSpacing: isMobileInit ? 6 : isTabletInit ? 8 : 9,
            minBarSpacing: 2,
            timeVisible: true,
            secondsVisible: false,
            fixLeftEdge: false,
            fixRightEdge: false
          },
          handleScroll: {
            mouseWheel: true,
            pressedMouseMove: true,
            horzTouchDrag: true,
            vertTouchDrag: true
          },
          handleScale: {
            axisPressedMouseMove: {
              time: true,
              price: true
            },
            axisDoubleClickReset: {
              time: true,
              price: true
            },
            mouseWheel: true,
            pinch: true
          }
        });
      } catch {
        isReadyRef.current = false;
        onAvailabilityRef.current?.(false);
        return;
      }

      chartRef.current = chart;
      isReadyRef.current = true;
      prevDatasetKeyRef.current = '';
      committedDatasetKeyRef.current = '';
      settledDatasetKeyRef.current = '';
      setChartInstanceSeq(s => s + 1);
      onAvailabilityRef.current?.(true);

      const handleLogicalRange = () => {
        // Immediate X sync + multi-frame RAF watch so auto-scaled Y coordinates & right price scale width settle in lockstep
        scheduleViewportSync(true, 16);
      };
      chart.timeScale().subscribeVisibleLogicalRangeChange(handleLogicalRange);

      const handleCrosshair = (param: {
        point?: { x: number; y: number };
        logical?: number;
      }) => {
        if (!param.point || !mainSeriesRef.current) {
          onCrosshairChangeRef.current?.({ candleIndex: null, price: null, x: null, y: null });
          return;
        }
        const idx =
          typeof param.logical === 'number' && Number.isFinite(param.logical)
            ? Math.max(0, Math.min(Math.max(0, candlesLenRef.current - 1), Math.round(param.logical)))
            : null;
        const p = mainSeriesRef.current.coordinateToPrice(param.point.y);
        onCrosshairChangeRef.current?.({
          candleIndex: idx,
          price: p !== null && Number.isFinite(p) ? Number(p) : null,
          x: param.point.x,
          y: param.point.y
        });
      };
      chart.subscribeCrosshairMove(handleCrosshair);

      const ro = new ResizeObserver(entries => {
        const w = Math.round(entries[0]?.contentRect?.width ?? el.clientWidth);
        const h = Math.round(entries[0]?.contentRect?.height ?? el.clientHeight);
        if (w > 0 && h > 0) {
          const isMobile = w < 480;
          const isTablet = w >= 480 && w < 880;
          const wasHidden = prevObservedWidth === 0 || prevObservedHeight === 0;
          const savedRange = !wasHidden ? chart.timeScale().getVisibleLogicalRange() : null;
          // Only update responsive typography & min price-scale width — NEVER overwrite user zoom (barSpacing)
          chart.applyOptions({
            layout: { fontSize: isMobile ? 10.5 : isTablet ? 11 : 11.5 },
            rightPriceScale: { minimumWidth: isMobile ? 46 : isTablet ? 52 : 58 }
          });
          if (wasHidden) {
            chart.timeScale().fitContent();
          } else if (savedRange) {
            chart.timeScale().setVisibleLogicalRange(savedRange);
          }
          prevObservedWidth = w;
          prevObservedHeight = h;
        } else {
          prevObservedWidth = 0;
          prevObservedHeight = 0;
        }
        scheduleViewportSync(false, 16);
      });
      ro.observe(el);

      // Watch right price-scale dragging, double-click auto-scale resets, wheel zoom, and touch pinch so SVG overlays stay sub-pixel locked
      let pointerDownActive = false;
      const onPointerDown = () => {
        pointerDownActive = true;
        scheduleViewportSync(false, 18);
      };
      const onPointerMove = () => {
        if (pointerDownActive) {
          scheduleViewportSync(false, 14);
        }
      };
      const onPointerUp = () => {
        pointerDownActive = false;
        scheduleViewportSync(false, 18);
      };
      const onWheelOrTouch = () => {
        scheduleViewportSync(false, 22);
      };
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', onPointerUp);
      el.addEventListener('pointercancel', onPointerUp);
      el.addEventListener('dblclick', onWheelOrTouch);
      el.addEventListener('wheel', onWheelOrTouch, { passive: true });
      el.addEventListener('touchmove', onWheelOrTouch, { passive: true });
      el.addEventListener('touchend', onWheelOrTouch, { passive: true });

      return () => {
        cancelAnimationFrame(rafSyncRef.current);
        rafSyncRef.current = 0;
        window.clearTimeout(settleTimerRef.current);
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointermove', onPointerMove);
        el.removeEventListener('pointerup', onPointerUp);
        el.removeEventListener('pointercancel', onPointerUp);
        el.removeEventListener('dblclick', onWheelOrTouch);
        el.removeEventListener('wheel', onWheelOrTouch);
        el.removeEventListener('touchmove', onWheelOrTouch);
        el.removeEventListener('touchend', onWheelOrTouch);
        ro.disconnect();
        chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleLogicalRange);
        chart.unsubscribeCrosshairMove(handleCrosshair);
        chart.remove();
        chartRef.current = null;
        mainSeriesRef.current = null;
        indicatorSeriesRefs.current = [];
        isReadyRef.current = false;
      };
    }, []);

    // Update interactive options (scaleMode, invertScale, magnetMode, timeframe axis, navigation lock)
    useEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;

      const tvScaleMode =
        scaleMode === 'LOG'
          ? TvPriceScaleMode.Logarithmic
          : scaleMode === 'PERCENT'
          ? TvPriceScaleMode.Percentage
          : TvPriceScaleMode.Normal;

      chart.applyOptions({
        crosshair: {
          mode: magnetMode ? CrosshairMode.Magnet : CrosshairMode.Normal
        },
        timeScale: {
          timeVisible: timeframe === '15M' || timeframe === '1H' || timeframe === '4H',
          secondsVisible: false
        },
        handleScroll: lockNavigation
          ? false
          : {
              mouseWheel: true,
              pressedMouseMove: true,
              horzTouchDrag: true,
              vertTouchDrag: true
            },
        handleScale: lockNavigation
          ? false
          : {
              axisPressedMouseMove: { time: true, price: true },
              axisDoubleClickReset: { time: true, price: true },
              mouseWheel: true,
              pinch: true
            }
      });

      chart.priceScale('right').applyOptions({
        mode: tvScaleMode,
        invertScale,
        autoScale
      });

      scheduleViewportSync();
    }, [chartInstanceSeq, scaleMode, invertScale, magnetMode, autoScale, timeframe, lockNavigation]);

    // Sync graphical layout & grid theme options live
    useEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;
      const isLightBg = isLightHexColor(activeTheme.priceAction.backgroundColor);
      const gridVisible = activeTheme.priceAction.gridOpacity > 0.02;
      const gridRgba = hexToRgba(activeTheme.priceAction.gridColor, activeTheme.priceAction.gridOpacity);
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: activeTheme.priceAction.backgroundColor },
          textColor: isLightBg ? '#475569' : '#94a3b8',
          panes: {
            separatorColor: isLightBg ? '#cbd5e1' : '#1e293b',
            separatorHoverColor: '#38bdf8',
            enableResize: true
          }
        },
        grid: {
          vertLines: { visible: gridVisible, color: gridRgba, style: LineStyle.Solid },
          horzLines: { visible: gridVisible, color: gridRgba, style: LineStyle.Solid }
        },
        crosshair: {
          vertLine: {
            color: isLightBg ? 'rgba(71, 85, 105, 0.35)' : 'rgba(148, 163, 184, 0.35)',
            labelBackgroundColor: isLightBg ? '#0f172a' : '#1e293b'
          },
          horzLine: {
            color: isLightBg ? 'rgba(71, 85, 105, 0.35)' : 'rgba(148, 163, 184, 0.35)',
            labelBackgroundColor: isLightBg ? '#0f172a' : '#1e293b'
          }
        },
        rightPriceScale: {
          borderColor: isLightBg ? '#cbd5e1' : '#1e293b'
        },
        timeScale: {
          borderColor: isLightBg ? '#cbd5e1' : '#1e293b'
        }
      });
    }, [
      chartInstanceSeq,
      activeTheme.priceAction.backgroundColor,
      activeTheme.priceAction.gridColor,
      activeTheme.priceAction.gridOpacity
    ]);

    // Sync main price series & all technical indicators + sub-panes BEFORE browser paint so sub-wave drill-down never flashes stale coordinates
    useIsomorphicLayoutEffect(() => {
      const chart = chartRef.current;
      if (!chart) return;

      const datasetKey = `${assetSymbol}::${timeframe}::${candles.length}::${candles[0]?.timestamp ?? 0}::${
        candles[candles.length - 1]?.timestamp ?? 0
      }`;
      const isDatasetChanged = prevDatasetKeyRef.current !== datasetKey;
      const savedRange = !isDatasetChanged ? chart.timeScale().getVisibleLogicalRange() : null;
      prevDatasetKeyRef.current = datasetKey;
      if (isDatasetChanged) {
        settledDatasetKeyRef.current = '';
        lastViewportSigRef.current = '';
      }

      // Clean old series safely
      if (mainSeriesRef.current) {
        try {
          chart.removeSeries(mainSeriesRef.current);
        } catch {
          // ignore
        }
        mainSeriesRef.current = null;
      }
      for (const s of indicatorSeriesRefs.current) {
        try {
          chart.removeSeries(s);
        } catch {
          // ignore
        }
      }
      indicatorSeriesRefs.current = [];

      candlesLenRef.current = candles.length;
      refLowPriceRef.current = datasetBounds.lo;
      refHighPriceRef.current = datasetBounds.hi;

      if (displayCandles.length === 0) {
        committedDatasetKeyRef.current = datasetKey;
        settledDatasetKeyRef.current = datasetKey;
        scheduleViewportSync(true, 6);
        return;
      }

      const dynFormat = getPriceFormatForCandles(displayCandles, assetSymbol);
      pricePrecisionRef.current = dynFormat.precision;
      const tvPriceFormat = {
        type: 'price' as const,
        precision: dynFormat.precision,
        minMove: dynFormat.minMove
      };

      const pa = activeTheme.priceAction;
      const bullRgba = hexToRgba(pa.bullCandleColor, pa.candleOpacity);
      const bearRgba = hexToRgba(pa.bearCandleColor, pa.candleOpacity);
      const wickUpRgba =
        pa.wickMode === 'NEUTRAL'
          ? hexToRgba(pa.neutralWickColor, pa.candleOpacity)
          : bullRgba;
      const wickDownRgba =
        pa.wickMode === 'NEUTRAL'
          ? hexToRgba(pa.neutralWickColor, pa.candleOpacity)
          : bearRgba;
      const lineRgba = hexToRgba(pa.lineColor, Math.min(1, pa.candleOpacity + 0.08));

      // 1. Main Price Series (Pane 0) — priceLineVisible: false eliminates the horizontal dashed price line
      let mainSeries: ISeriesApi<SeriesType>;
      if (chartStyle === 'BARS') {
        const s = chart.addSeries(
          BarSeries,
          {
            upColor: bullRgba,
            downColor: bearRgba,
            thinBars: false,
            priceLineVisible: false,
            priceFormat: tvPriceFormat
          },
          0
        );
        s.setData(
          displayCandles.map((c, idx) => ({
            time: utcTimes[idx],
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close
          }))
        );
        mainSeries = s as ISeriesApi<SeriesType>;
      } else if (chartStyle === 'LINE') {
        const s = chart.addSeries(
          LineSeries,
          {
            color: lineRgba,
            lineWidth: 2,
            priceLineVisible: false,
            crosshairMarkerVisible: true,
            crosshairMarkerRadius: 4,
            priceFormat: tvPriceFormat
          },
          0
        );
        s.setData(
          displayCandles.map((c, idx) => ({
            time: utcTimes[idx],
            value: c.close
          }))
        );
        mainSeries = s as ISeriesApi<SeriesType>;
      } else if (chartStyle === 'AREA') {
        const s = chart.addSeries(
          AreaSeries,
          {
            lineColor: lineRgba,
            topColor: hexToRgba(pa.lineColor, 0.32 * pa.candleOpacity),
            bottomColor: hexToRgba(pa.lineColor, 0.02 * pa.candleOpacity),
            lineWidth: 2,
            priceLineVisible: false,
            priceFormat: tvPriceFormat
          },
          0
        );
        s.setData(
          displayCandles.map((c, idx) => ({
            time: utcTimes[idx],
            value: c.close
          }))
        );
        mainSeries = s as ISeriesApi<SeriesType>;
      } else if (chartStyle === 'BASELINE') {
        const basePrice = displayCandles[0]?.close ?? 0;
        const s = chart.addSeries(
          BaselineSeries,
          {
            baseValue: { type: 'price', price: basePrice },
            topLineColor: bullRgba,
            topFillColor1: hexToRgba(pa.bullCandleColor, 0.28 * pa.candleOpacity),
            topFillColor2: hexToRgba(pa.bullCandleColor, 0.03 * pa.candleOpacity),
            bottomLineColor: bearRgba,
            bottomFillColor1: hexToRgba(pa.bearCandleColor, 0.03 * pa.candleOpacity),
            bottomFillColor2: hexToRgba(pa.bearCandleColor, 0.28 * pa.candleOpacity),
            lineWidth: 2,
            priceLineVisible: false,
            priceFormat: tvPriceFormat
          },
          0
        );
        s.setData(
          displayCandles.map((c, idx) => ({
            time: utcTimes[idx],
            value: c.close
          }))
        );
        mainSeries = s as ISeriesApi<SeriesType>;
      } else {
        const isHollow = chartStyle === 'HOLLOW';
        const s = chart.addSeries(
          CandlestickSeries,
          {
            upColor: isHollow ? 'transparent' : bullRgba,
            downColor: bearRgba,
            borderUpColor: bullRgba,
            borderDownColor: bearRgba,
            wickUpColor: wickUpRgba,
            wickDownColor: wickDownRgba,
            borderVisible: true,
            wickVisible: true,
            priceLineVisible: false,
            priceFormat: tvPriceFormat
          },
          0
        );
        s.setData(
          displayCandles.map((c, idx) => ({
            time: utcTimes[idx],
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close
          }))
        );
        mainSeries = s as ISeriesApi<SeriesType>;
      }

      mainSeriesRef.current = mainSeries;

      // 2. Volume Histogram Overlay (Pane 0 bottom band)
      if (showVolume) {
        const volSeries = chart.addSeries(
          HistogramSeries,
          {
            priceFormat: { type: 'volume' },
            priceScaleId: 'volume-overlay',
            lastValueVisible: false,
            priceLineVisible: false
          },
          0
        );
        chart.priceScale('volume-overlay', 0).applyOptions({
          scaleMargins: { top: 0.8, bottom: 0 }
        });
        volSeries.setData(
          displayCandles.map((c, idx) => ({
            time: utcTimes[idx],
            value: Math.max(0, c.volume || 0),
            color:
              c.close >= c.open
                ? hexToRgba(pa.bullCandleColor, 0.34 * pa.candleOpacity)
                : hexToRgba(pa.bearCandleColor, 0.34 * pa.candleOpacity)
          }))
        );
        indicatorSeriesRefs.current.push(volSeries as ISeriesApi<SeriesType>);
      }

      // 3. Overlay Technical Indicators (Pane 0)
      const addOverlayLine = (vals: Array<number | null>, color: string, title: string, lineWidth: 1 | 2 | 3 | 4 = 1, lineStyle = LineStyle.Solid) => {
        const pts = vals
          .map((v, idx) => (v !== null && Number.isFinite(v) ? { time: utcTimes[idx], value: v } : null))
          .filter((pt): pt is { time: UTCTimestamp; value: number } => pt !== null);
        if (pts.length < 2) return;
        const ls = chart.addSeries(
          LineSeries,
          {
            color,
            lineWidth,
            lineStyle,
            title,
            priceFormat: tvPriceFormat,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false
          },
          0
        );
        ls.setData(pts);
        indicatorSeriesRefs.current.push(ls as ISeriesApi<SeriesType>);
      };

      if (showEMA20) addOverlayLine(computeEMA(displayCandles, 20), '#fbbf24', 'EMA 20', 2);
      if (showEMA50) addOverlayLine(computeEMA(displayCandles, 50), '#38bdf8', 'EMA 50', 2);
      if (showEMA200) addOverlayLine(computeEMA(displayCandles, 200), '#f472b6', 'EMA 200', 2);
      if (showSMA20) addOverlayLine(computeSMA(displayCandles, 20), '#a3e635', 'SMA 20', 1);
      if (showVWAP) addOverlayLine(computeVWAP(candles), '#fb923c', 'VWAP', 2, LineStyle.Dashed);

      if (showBB) {
        const bb = computeBollingerBands(displayCandles, 20, 2);
        addOverlayLine(bb.map(b => b?.upper ?? null), '#818cf8', 'BB Upper', 1);
        addOverlayLine(bb.map(b => b?.mid ?? null), '#6366f1', 'BB Mid', 1, LineStyle.Dashed);
        addOverlayLine(bb.map(b => b?.lower ?? null), '#818cf8', 'BB Lower', 1);
      }

      // 4. RSI (14) Sub-Pane
      let nextPaneIdx = 1;
      if (showRSI) {
        const rsiPane = nextPaneIdx;
        nextPaneIdx += 1;
        const rsiVals = computeRSI(candles, 14);
        const rsiSeries = chart.addSeries(
          LineSeries,
          {
            color: '#a78bfa',
            lineWidth: 2,
            title: 'RSI (14)',
            priceLineVisible: false,
            lastValueVisible: true
          },
          rsiPane
        );
        const rsiPts = rsiVals
          .map((v, idx) => (v !== null && Number.isFinite(v) ? { time: utcTimes[idx], value: v } : null))
          .filter((pt): pt is { time: UTCTimestamp; value: number } => pt !== null);
        if (rsiPts.length > 0) {
          rsiSeries.setData(rsiPts);
        }
        rsiSeries.createPriceLine({
          price: 70,
          color: 'rgba(244, 63, 94, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '70'
        });
        rsiSeries.createPriceLine({
          price: 30,
          color: 'rgba(16, 185, 129, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '30'
        });
        indicatorSeriesRefs.current.push(rsiSeries as ISeriesApi<SeriesType>);
      }

      // 5. MACD (12, 26, 9) Sub-Pane
      if (showMACD) {
        const macdPane = nextPaneIdx;
        const macdVals = computeMACD(candles, 12, 26, 9);
        const histSeries = chart.addSeries(
          HistogramSeries,
          {
            title: 'MACD Hist',
            priceLineVisible: false,
            lastValueVisible: false
          },
          macdPane
        );
        const histPts = macdVals
          .map((m, idx) =>
            m && m.histogram !== null
              ? {
                  time: utcTimes[idx],
                  value: m.histogram,
                  color: m.histogram >= 0 ? 'rgba(16, 185, 129, 0.68)' : 'rgba(244, 63, 94, 0.68)'
                }
              : null
          )
          .filter((pt): pt is { time: UTCTimestamp; value: number; color: string } => pt !== null);
        if (histPts.length > 0) histSeries.setData(histPts);

        const macdLine = chart.addSeries(
          LineSeries,
          {
            color: '#38bdf8',
            lineWidth: 2,
            title: 'MACD',
            priceLineVisible: false,
            lastValueVisible: true
          },
          macdPane
        );
        const macdLinePts = macdVals
          .map((m, idx) => (m ? { time: utcTimes[idx], value: m.macd } : null))
          .filter((pt): pt is { time: UTCTimestamp; value: number } => pt !== null);
        if (macdLinePts.length > 0) macdLine.setData(macdLinePts);

        const sigLine = chart.addSeries(
          LineSeries,
          {
            color: '#f59e0b',
            lineWidth: 1,
            title: 'Signal',
            priceLineVisible: false,
            lastValueVisible: false
          },
          macdPane
        );
        const sigPts = macdVals
          .map((m, idx) => (m && m.signal !== null ? { time: utcTimes[idx], value: m.signal } : null))
          .filter((pt): pt is { time: UTCTimestamp; value: number } => pt !== null);
        if (sigPts.length > 0) sigLine.setData(sigPts);

        indicatorSeriesRefs.current.push(
          histSeries as ISeriesApi<SeriesType>,
          macdLine as ISeriesApi<SeriesType>,
          sigLine as ISeriesApi<SeriesType>
        );
      }

      // Calibrate pane heights proportionally
      const panes = chart.panes();
      if (panes.length === 2) {
        panes[0].setStretchFactor(0.76);
        panes[1].setStretchFactor(0.24);
      } else if (panes.length >= 3) {
        panes[0].setStretchFactor(0.62);
        panes[1].setStretchFactor(0.19);
        panes[2].setStretchFactor(0.19);
      }

      committedDatasetKeyRef.current = datasetKey;

      if (!isDatasetChanged && savedRange) {
        chart.timeScale().setVisibleLogicalRange(savedRange);
      } else {
        // Ensure auto-scale is active whenever switching into a new timeframe or sub-wave
        chart.priceScale('right').applyOptions({ autoScale: true });
        chart.timeScale().fitContent();
      }

      if (!isDatasetChanged && hasSettledCoordinateProjection()) {
        settledDatasetKeyRef.current = datasetKey;
        scheduleViewportSync(true, 18);
      } else {
        // On dataset/sub-wave switch, wait for Lightweight Charts' RAF canvas paint & auto-scale layout
        // so SVG never appears over stale parent candlesticks or pre-autoScale coordinates
        scheduleViewportSync(false, 24);
      }

      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        if (committedDatasetKeyRef.current === datasetKey && settledDatasetKeyRef.current !== datasetKey) {
          settledDatasetKeyRef.current = datasetKey;
          lastViewportSigRef.current = '';
        }
        scheduleViewportSync(true, 10);
      }, 90);
    }, [
      chartInstanceSeq,
      candles,
      displayCandles,
      datasetBounds,
      utcTimes,
      assetSymbol,
      timeframe,
      chartStyle,
      showVolume,
      showEMA20,
      showEMA50,
      showEMA200,
      showSMA20,
      showBB,
      showVWAP,
      showRSI,
      showMACD,
      activeTheme.priceAction.bullCandleColor,
      activeTheme.priceAction.bearCandleColor,
      activeTheme.priceAction.wickMode,
      activeTheme.priceAction.neutralWickColor,
      activeTheme.priceAction.lineColor,
      activeTheme.priceAction.candleOpacity
    ]);

    useImperativeHandle(
      ref,
      () => ({
        isReady: () => Boolean(isReadyRef.current && chartRef.current && mainSeriesRef.current),
        isReadyForDataset: (datasetKey: string) =>
          Boolean(
            isReadyRef.current &&
              chartRef.current &&
              mainSeriesRef.current &&
              settledDatasetKeyRef.current === datasetKey
          ),
        getX: (candleIndex: number) => {
          const chart = chartRef.current;
          if (!chart) return null;
          const coord = chart.timeScale().logicalToCoordinate(candleIndex as Logical);
          if (coord !== null && Number.isFinite(Number(coord))) {
            return Number(coord);
          }
          // Analytical fallback locked to Lightweight Charts' live zoomed visible logical range
          const lr = chart.timeScale().getVisibleLogicalRange();
          const paneW = chart.paneSize(0).width;
          if (lr && paneW > 0) {
            const span = Number(lr.to) - Number(lr.from);
            if (Number.isFinite(span) && span > 1e-6) {
              return ((candleIndex - Number(lr.from)) / span) * paneW;
            }
          }
          return null;
        },
        getY: (price: number) => {
          const series = mainSeriesRef.current;
          if (!series || !Number.isFinite(price)) return null;
          const coord = series.priceToCoordinate(price);
          if (coord !== null && Number.isFinite(Number(coord))) {
            return Number(coord);
          }
          // Analytical fallback locked to Lightweight Charts' live vertical scale (never drifts to unzoomed fallback)
          const pLo = refLowPriceRef.current;
          const pHi = refHighPriceRef.current;
          const yLo = series.priceToCoordinate(pLo);
          const yHi = series.priceToCoordinate(pHi);
          if (yLo !== null && yHi !== null && Number.isFinite(Number(yLo)) && Number.isFinite(Number(yHi))) {
            if (scaleModeRef.current === 'LOG' && pLo > 0 && pHi > pLo && price > 0) {
              const denom = Math.log(pHi) - Math.log(pLo);
              if (Math.abs(denom) > 1e-9) {
                const frac = (Math.log(price) - Math.log(pLo)) / denom;
                return Number(yLo) + frac * (Number(yHi) - Number(yLo));
              }
            } else {
              const denom = pHi - pLo;
              if (Math.abs(denom) > 1e-9) {
                const frac = (price - pLo) / denom;
                return Number(yLo) + frac * (Number(yHi) - Number(yLo));
              }
            }
          }
          return null;
        },
        getIndexAndPrice: (x: number, y: number) => {
          const chart = chartRef.current;
          const series = mainSeriesRef.current;
          if (!chart || !series) return null;
          const logical = chart.timeScale().coordinateToLogical(x);
          const price = series.coordinateToPrice(y);
          if (logical === null || price === null) return null;
          const maxIdx = Math.max(0, candlesLenRef.current - 1);
          return {
            candleIndex: Math.max(0, Math.min(maxIdx, Math.round(Number(logical)))),
            price: roundByPrecision(Number(price), pricePrecisionRef.current)
          };
        },
        getPlotGeometry: () => {
          const chart = chartRef.current;
          if (!chart) {
            return { plotWidth: 800, plotHeight: 460, priceScaleWidth: 68, paneCount: 1 };
          }
          const paneSize = chart.paneSize(0);
          const rightScaleWidth = chart.priceScale('right', 0).width();
          return {
            plotWidth: Math.max(100, Math.round(paneSize.width)),
            plotHeight: Math.max(100, Math.round(paneSize.height)),
            priceScaleWidth: Math.max(48, Math.round(rightScaleWidth)),
            paneCount: chart.panes().length
          };
        },
        fitContent: () => {
          const chart = chartRef.current;
          if (!chart) return;
          chart.priceScale('right').applyOptions({ autoScale: true });
          chart.timeScale().fitContent();
          scheduleViewportSync(true, 18);
        },
        zoomIn: () => {
          const chart = chartRef.current;
          if (!chart) return;
          const lr = chart.timeScale().getVisibleLogicalRange();
          if (!lr) return;
          const span = lr.to - lr.from;
          const center = (lr.from + lr.to) / 2;
          const nextSpan = Math.max(10, span * 0.78);
          chart.timeScale().setVisibleLogicalRange({
            from: center - nextSpan / 2,
            to: center + nextSpan / 2
          });
          scheduleViewportSync(true, 18);
        },
        zoomOut: () => {
          const chart = chartRef.current;
          if (!chart) return;
          const lr = chart.timeScale().getVisibleLogicalRange();
          if (!lr) return;
          const span = lr.to - lr.from;
          const center = (lr.from + lr.to) / 2;
          const maxSpan = Math.max(20, candlesLenRef.current + 12);
          const nextSpan = Math.min(maxSpan, span * 1.28);
          chart.timeScale().setVisibleLogicalRange({
            from: center - nextSpan / 2,
            to: center + nextSpan / 2
          });
          scheduleViewportSync(true, 18);
        },
        getVisibleLogicalRange: () => {
          const chart = chartRef.current;
          if (!chart) return null;
          const lr = chart.timeScale().getVisibleLogicalRange();
          return lr ? { from: Number(lr.from), to: Number(lr.to) } : null;
        },
        setVisibleLogicalRange: (from: number, to: number) => {
          const chart = chartRef.current;
          if (!chart || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) return;
          chart.priceScale('right').applyOptions({ autoScale: true });
          chart.timeScale().setVisibleLogicalRange({ from, to });
          scheduleViewportSync(true, 18);
        },
        resetAutoScale: () => {
          const chart = chartRef.current;
          if (!chart) return;
          chart.priceScale('right').applyOptions({ autoScale: true });
          scheduleViewportSync(true, 18);
        },
        takeScreenshot: () => {
          const chart = chartRef.current;
          if (!chart) return null;
          return chart.takeScreenshot(true, false);
        }
      }),
      []
    );

    return (
      <div
        ref={containerRef}
        data-testid="tradingview-lightweight-canvas"
        dir="ltr"
        className="w-full h-full relative"
      />
    );
  }
);

TradingViewLightweightCanvas.displayName = 'TradingViewLightweightCanvas';
