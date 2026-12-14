/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TradingView Pattern & Elliott Live SVG Layer
 * Renders placed TradingView harmonic/classic patterns (XABCD, Cypher, Head & Shoulders,
 * ABCD, Triangle, Three Drives) and Elliott Wave drawings with shaded polygons,
 * Fibonacci ratio badges, draggable control vertices, and 60fps rubber-band cursor preview
 * during both Pattern Drawing and Custom Scenario Draw-from-Scratch.
 */

import React from 'react';
import { Candle, WaveVertex } from '../types/elliott';
import { ChartDrawing, DrawingPoint, DrawingToolKind, PriceScaleMode, formatScalePrice } from '../engine/chartToolsEngine';
import {
  computeActiveLegCursorFeedback,
  computePatternRatioAnnotations,
  getPatternToolMeta,
  isPatternDrawingTool
} from '../engine/patternDrawingTools';

interface TradingViewPatternSvgLayerProps {
  drawings: ChartDrawing[];
  selectedDrawingId: string | null;
  drawingTool: DrawingToolKind;
  pendingDrawPoints: DrawingPoint[];
  drawColor: string;
  lockDrawings: boolean;
  mousePos: { x: number; y: number } | null;
  isScenarioScratchOrAdd: boolean;
  scenarioVertices: WaveVertex[];
  nextScenarioLabel: string;
  scenarioColor: string;
  snapToCandleExtreme: boolean;
  candles: Candle[];
  width: number;
  height: number;
  padding: { top: number; right: number; bottom: number; left: number };
  bottomReserved: number;
  scaleMode: PriceScaleMode;
  percentBaseline: number;
  isCompactChart: boolean;
  getX: (candleIndex: number) => number;
  getY: (price: number) => number;
  getIndexAndPriceFromCoords: (
    mouseX: number,
    mouseY: number,
    forceLowSnap?: boolean
  ) => { candleIndex: number; price: number; rawPrice: number; timestamp: number };
  onSelectDrawing: (id: string | null) => void;
  onStartDragDrawingPoint: (drawingId: string, pointIndex: number, e: React.MouseEvent | React.TouchEvent) => void;
}

export const TradingViewPatternSvgLayer: React.FC<TradingViewPatternSvgLayerProps> = ({
  drawings,
  selectedDrawingId,
  drawingTool,
  pendingDrawPoints,
  drawColor,
  lockDrawings,
  mousePos,
  isScenarioScratchOrAdd,
  scenarioVertices,
  nextScenarioLabel,
  scenarioColor,
  snapToCandleExtreme,
  candles,
  width,
  height,
  padding,
  bottomReserved,
  scaleMode,
  percentBaseline,
  isCompactChart,
  getX,
  getY,
  getIndexAndPriceFromCoords,
  onSelectDrawing,
  onStartDragDrawingPoint
}) => {
  const renderSinglePatternGeometry = (
    id: string,
    kind: DrawingToolKind,
    points: DrawingPoint[],
    color: string,
    isPreview: boolean,
    isSelected: boolean
  ) => {
    const meta = getPatternToolMeta(kind);
    if (!meta || points.length === 0) return null;

    const coords = points.map((pt, idx) => ({
      x: getX(pt.candleIndex),
      y: getY(pt.price),
      pt,
      label: meta.displayLabels ? meta.displayLabels[idx] : meta.pointLabels[idx] || `${idx}`
    }));

    const ratioAnnotations = computePatternRatioAnnotations(points, meta.id);
    const polyPts = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

    return (
      <g
        key={id}
        style={{ pointerEvents: isPreview ? 'none' : 'auto' }}
        onClick={e => {
          if (isPreview) return;
          e.stopPropagation();
          onSelectDrawing(isSelected ? null : id);
        }}
        className={!isPreview ? 'cursor-pointer' : undefined}
      >
        {/* Pattern-Specific Shaded Polygons & Reference Guides */}
        {(meta.id === 'XABCD' || meta.id === 'CYPHER') && coords.length >= 3 && (
          <>
            <polygon
              points={`${coords[0].x},${coords[0].y} ${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y}`}
              fill={color}
              fillOpacity={isPreview ? 0.14 : 0.17}
            />
            {coords.length >= 5 && (
              <polygon
                points={`${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y} ${coords[4].x},${coords[4].y}`}
                fill={color}
                fillOpacity={isPreview ? 0.14 : 0.17}
              />
            )}
          </>
        )}

        {meta.id === 'ABCD' && coords.length >= 3 && (
          <>
            <polygon
              points={`${coords[0].x},${coords[0].y} ${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y}`}
              fill={color}
              fillOpacity={0.11}
            />
            {coords.length >= 4 && (
              <polygon
                points={`${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y}`}
                fill={color}
                fillOpacity={0.11}
              />
            )}
          </>
        )}

        {meta.id === 'TRIANGLE_PATTERN' && coords.length >= 3 && (
          <polygon
            points={
              coords.length >= 4
                ? `${coords[0].x},${coords[0].y} ${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y} ${coords[1].x},${coords[1].y}`
                : polyPts
            }
            fill={color}
            fillOpacity={0.15}
            stroke={color}
            strokeOpacity={0.55}
            strokeWidth="1.2"
          />
        )}

        {meta.id === 'THREE_DRIVES' && coords.length >= 3 && (
          <>
            <polygon
              points={`${coords[0].x},${coords[0].y} ${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y}`}
              fill={color}
              fillOpacity={0.1}
            />
            {coords.length >= 5 && (
              <polygon
                points={`${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y} ${coords[4].x},${coords[4].y}`}
                fill={color}
                fillOpacity={0.1}
              />
            )}
          </>
        )}

        {meta.id === 'HEAD_AND_SHOULDERS' && (
          <>
            {/* Left Shoulder, Head, Right Shoulder shaded lobes */}
            {coords.length >= 3 && (
              <polygon
                points={`${coords[0].x},${coords[0].y} ${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y}`}
                fill={color}
                fillOpacity={0.16}
              />
            )}
            {coords.length >= 5 && (
              <polygon
                points={`${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y} ${coords[4].x},${coords[4].y}`}
                fill={color}
                fillOpacity={0.22}
              />
            )}
            {coords.length >= 7 && (
              <polygon
                points={`${coords[4].x},${coords[4].y} ${coords[5].x},${coords[5].y} ${coords[6].x},${coords[6].y}`}
                fill={color}
                fillOpacity={0.16}
              />
            )}
            {/* Extended Neckline through NL1 (idx 2) and NL2 (idx 4) */}
            {coords.length >= 5 && (() => {
              const nl1 = coords[2];
              const nl2 = coords[4];
              const dx = nl2.x - nl1.x;
              const slope = Math.abs(dx) > 1 ? (nl2.y - nl1.y) / dx : 0;
              const startX = coords[0].x - 16;
              const endX = (coords[coords.length - 1]?.x ?? nl2.x) + 42;
              const sy = nl1.y + slope * (startX - nl1.x);
              const ey = nl1.y + slope * (endX - nl1.x);
              return (
                <g pointerEvents="none">
                  <line
                    x1={startX}
                    y1={sy}
                    x2={endX}
                    y2={ey}
                    stroke={color}
                    strokeWidth="1.6"
                    strokeDasharray="5 3"
                    opacity="0.9"
                  />
                  {/* Measured Head-to-Neckline Breakout Target */}
                  {coords.length >= 6 && (() => {
                    const head = coords[3];
                    const nlAtHeadY = nl1.y + slope * (head.x - nl1.x);
                    const headHeightY = nlAtHeadY - head.y;
                    const brkPt = coords[coords.length - 1];
                    const targetY = brkPt.y + headHeightY;
                    return (
                      <g opacity="0.8">
                        <line
                          x1={head.x}
                          y1={head.y}
                          x2={head.x}
                          y2={nlAtHeadY}
                          stroke={color}
                          strokeWidth="1"
                          strokeDasharray="2 2"
                        />
                        <line
                          x1={brkPt.x}
                          y1={brkPt.y}
                          x2={brkPt.x}
                          y2={targetY}
                          stroke="#fbbf24"
                          strokeWidth="1.3"
                          strokeDasharray="3 3"
                        />
                        <circle cx={brkPt.x} cy={targetY} r="3" fill="#fbbf24" />
                      </g>
                    );
                  })()}
                </g>
              );
            })()}
          </>
        )}

        {meta.id === 'ELLIOTT_TRIANGLE' && coords.length >= 5 && (() => {
          const cA = coords[1];
          const cB = coords[2];
          const cC = coords[3];
          const cD = coords[4];
          const endX = coords[5]?.x ?? Math.max(cC.x, cD.x) + 24;
          const acSlope = Math.abs(cC.x - cA.x) > 1 ? (cC.y - cA.y) / (cC.x - cA.x) : 0;
          const bdSlope = Math.abs(cD.x - cB.x) > 1 ? (cD.y - cB.y) / (cD.x - cB.x) : 0;
          return (
            <g pointerEvents="none">
              <line
                x1={cA.x}
                y1={cA.y}
                x2={endX}
                y2={cA.y + acSlope * (endX - cA.x)}
                stroke={color}
                strokeWidth="1.2"
                strokeDasharray="4 3"
                opacity="0.72"
              />
              <line
                x1={cB.x}
                y1={cB.y}
                x2={endX}
                y2={cB.y + bdSlope * (endX - cB.x)}
                stroke={color}
                strokeWidth="1.2"
                strokeDasharray="4 3"
                opacity="0.72"
              />
            </g>
          );
        })()}

        {/* Main Polyline Stroke + Invisible Wide Hit Target */}
        {coords.length >= 2 && (
          <>
            {!isPreview && (
              <polyline
                points={polyPts}
                fill="none"
                stroke="transparent"
                strokeWidth="14"
              />
            )}
            {isSelected && (
              <polyline
                points={polyPts}
                fill="none"
                stroke={color}
                strokeWidth="6"
                strokeOpacity="0.24"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            <polyline
              points={polyPts}
              fill="none"
              stroke={color}
              strokeWidth={meta.group === 'ELLIOTT' ? '2.4' : '1.9'}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isPreview ? '5 3' : undefined}
            />
          </>
        )}

        {/* Dashed Diagonal Fibonacci Ratio Lines & Floating Badges */}
        {ratioAnnotations.map(ann => {
          const pFrom = coords[ann.fromIndex];
          const pTo = coords[ann.toIndex];
          if (!pFrom || !pTo) return null;
          const mx = (pFrom.x + pTo.x) / 2;
          const my = (pFrom.y + pTo.y) / 2;
          const badgeW = Math.max(36, ann.ratioText.length * 6.2 + 12);
          return (
            <g key={ann.id} pointerEvents="none">
              {ann.kind !== 'ELLIOTT' && (
                <line
                  x1={pFrom.x}
                  y1={pFrom.y}
                  x2={pTo.x}
                  y2={pTo.y}
                  stroke={color}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.65"
                />
              )}
              <rect
                x={mx - badgeW / 2}
                y={my - 8}
                width={badgeW}
                height="15"
                rx="4"
                fill="#070d1b"
                fillOpacity="0.92"
                stroke={color}
                strokeOpacity="0.75"
                strokeWidth="0.9"
              />
              <text
                x={mx}
                y={my + 2.5}
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, Vazirmatn, monospace"
              >
                {ann.ratioText}
              </text>
            </g>
          );
        })}

        {/* Control Points & Label Badges */}
        {coords.map((c, idx) => {
          const isPointInPlot =
            c.x >= padding.left - 14 &&
            c.x <= width - padding.right + 14 &&
            c.y >= padding.top - 14 &&
            c.y <= height - bottomReserved + 14;
          const showBadge = Boolean(c.label) && isPointInPlot;
          const isTop =
            idx > 0 && idx < coords.length - 1
              ? c.y <= coords[idx - 1].y && c.y <= coords[idx + 1].y
              : idx > 0
              ? c.y < coords[idx - 1].y
              : coords[1]
              ? c.y < coords[1].y
              : true;
          const badgeOffsetY = isTop ? -17 : 18;
          const clampedBadgeY = Math.max(padding.top + 11, Math.min(height - bottomReserved - 11, c.y + badgeOffsetY));
          const badgeW = Math.max(20, c.label.length * 7 + 10);

          return (
            <g
              key={`${id}-pt-${idx}`}
              style={{ pointerEvents: !isPreview && !lockDrawings ? 'auto' : 'none' }}
              className={!isPreview && !lockDrawings ? 'cursor-grab active:cursor-grabbing' : undefined}
              onMouseDown={e => {
                if (isPreview || lockDrawings) return;
                e.preventDefault();
                e.stopPropagation();
                onStartDragDrawingPoint(id, idx, e);
              }}
              onTouchStart={e => {
                if (isPreview || lockDrawings) return;
                e.stopPropagation();
                onStartDragDrawingPoint(id, idx, e);
              }}
            >
              {isPointInPlot && (
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 5.2 : 4}
                  fill={isSelected ? '#ffffff' : '#080d1a'}
                  stroke={color}
                  strokeWidth={isSelected ? '2.2' : '1.7'}
                />
              )}
              {showBadge && (
                <g transform={`translate(${c.x}, ${clampedBadgeY})`} pointerEvents="none">
                  <rect
                    x={-badgeW / 2}
                    y="-8.5"
                    width={badgeW}
                    height="17"
                    rx="4"
                    fill={isSelected ? color : '#070c18'}
                    stroke={color}
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill={isSelected ? '#020617' : '#f8fafc'}
                    fontSize={isCompactChart ? '8.5' : '9.5'}
                    fontWeight="800"
                    fontFamily="JetBrains Mono, Vazirmatn, monospace"
                  >
                    {c.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  // Cursor Snap & Rubber-Band Preview (Active in DRAW_SCRATCH / ADD_VERTEX OR Pattern Tool)
  const isPatternToolActive = isPatternDrawingTool(drawingTool);
  const showCursorGhost =
    Boolean(mousePos) &&
    candles.length > 0 &&
    mousePos!.x >= padding.left &&
    mousePos!.x <= width - padding.right &&
    mousePos!.y >= padding.top &&
    mousePos!.y <= height - bottomReserved &&
    (isPatternToolActive || isScenarioScratchOrAdd);

  const cursorPreview = (() => {
    if (!showCursorGhost || !mousePos) return null;
    const hit = getIndexAndPriceFromCoords(mousePos.x, mousePos.y, false);
    const snapPrice = snapToCandleExtreme ? hit.price : hit.rawPrice;
    const cursorPt: DrawingPoint = {
      candleIndex: hit.candleIndex,
      price: snapPrice,
      timestamp: hit.timestamp
    };
    const cx = getX(cursorPt.candleIndex);
    const cy = getY(cursorPt.price);

    if (isPatternToolActive) {
      const meta = getPatternToolMeta(drawingTool)!;
      const previewPts = [...pendingDrawPoints, cursorPt].slice(0, meta.pointCount);
      const nextIdx = Math.min(meta.pointCount - 1, pendingDrawPoints.length);
      const nextLbl = meta.displayLabels ? meta.displayLabels[nextIdx] : meta.pointLabels[nextIdx];
      const legFeedback = computeActiveLegCursorFeedback(pendingDrawPoints, cursorPt);

      return {
        mode: 'PATTERN' as const,
        color: meta.defaultColor,
        previewPts,
        cx,
        cy,
        nextLbl: nextLbl || `${nextIdx + 1}`,
        snapPrice,
        legFeedback,
        patternMeta: meta
      };
    }

    const basePts: DrawingPoint[] = scenarioVertices.map(v => ({
      candleIndex: v.candleIndex,
      price: v.price,
      timestamp: v.timestamp
    }));
    const legFeedback = computeActiveLegCursorFeedback(basePts, cursorPt);
    const lastPt = basePts[basePts.length - 1] || null;
    return {
      mode: 'SCENARIO' as const,
      color: scenarioColor,
      previewPts: lastPt ? [lastPt, cursorPt] : [cursorPt],
      cx,
      cy,
      nextLbl: nextScenarioLabel,
      snapPrice,
      legFeedback,
      patternMeta: null
    };
  })();

  return (
    <g clipPath="url(#chartPlotClip)">
      {/* Completed Pattern & Elliott Drawings */}
      {drawings.map(d => {
        if (d.visible === false || !isPatternDrawingTool(d.kind)) return null;
        return renderSinglePatternGeometry(
          d.id,
          d.kind,
          d.points,
          d.color,
          false,
          selectedDrawingId === d.id
        );
      })}

      {/* Live Multi-Point Pattern Tool Preview (Following Cursor) */}
      {cursorPreview && cursorPreview.mode === 'PATTERN' && cursorPreview.patternMeta && (
        <g pointerEvents="none">
          {renderSinglePatternGeometry(
            'live-pattern-preview',
            cursorPreview.patternMeta.id,
            cursorPreview.previewPts,
            cursorPreview.color,
            true,
            false
          )}
        </g>
      )}

      {/* Live Scenario Scratch/Add Rubber-Band Preview */}
      {cursorPreview && cursorPreview.mode === 'SCENARIO' && cursorPreview.previewPts.length === 2 && (
        <g pointerEvents="none">
          <line
            x1={getX(cursorPreview.previewPts[0].candleIndex)}
            y1={getY(cursorPreview.previewPts[0].price)}
            x2={cursorPreview.cx}
            y2={cursorPreview.cy}
            stroke={cursorPreview.color}
            strokeWidth="2.2"
            strokeDasharray="6 4"
            opacity="0.9"
          />
        </g>
      )}

      {/* Magnet Snap Reticle + Next Ghost Label + Active Leg Fibonacci Readout */}
      {cursorPreview && (
        <g pointerEvents="none">
          <circle
            cx={cursorPreview.cx}
            cy={cursorPreview.cy}
            r="9"
            fill={cursorPreview.color}
            fillOpacity="0.18"
            stroke={cursorPreview.color}
            strokeWidth="1.2"
          />
          <circle
            cx={cursorPreview.cx}
            cy={cursorPreview.cy}
            r="3.5"
            fill="#ffffff"
            stroke={cursorPreview.color}
            strokeWidth="1.5"
          />

          {/* Ghost Next Vertex Label Badge */}
          {(() => {
            const labelStr = cursorPreview.nextLbl || '•';
            const gw = Math.max(24, labelStr.length * 7.5 + 12);
            const gx = Math.max(padding.left + gw / 2 + 4, Math.min(width - padding.right - gw / 2 - 4, cursorPreview.cx));
            const gy = cursorPreview.cy - 20 >= padding.top + 12 ? cursorPreview.cy - 20 : cursorPreview.cy + 20;
            return (
              <g transform={`translate(${gx}, ${gy})`}>
                <rect
                  x={-gw / 2}
                  y="-9"
                  width={gw}
                  height="18"
                  rx="4"
                  fill={cursorPreview.color}
                  fillOpacity="0.95"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fill="#020617"
                  fontSize="9.5"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, Vazirmatn, monospace"
                >
                  {labelStr}
                </text>
              </g>
            );
          })()}

          {/* Live Leg Fib Ratio + %Δ + Bars Pill along active segment */}
          {cursorPreview.previewPts.length >= 2 && (() => {
            const prevPt = cursorPreview.previewPts[cursorPreview.previewPts.length - 2];
            const px = getX(prevPt.candleIndex);
            const py = getY(prevPt.price);
            const mx = (px + cursorPreview.cx) / 2;
            const my = (py + cursorPreview.cy) / 2;
            const fb = cursorPreview.legFeedback;
            const textParts = [
              fb.fibVsPrevStr ? `Fib ${fb.fibVsPrevStr}` : null,
              fb.pctChangeStr,
              `${fb.barsDelta}b`
            ]
              .filter(Boolean)
              .join(' · ');
            const bw = Math.max(92, textParts.length * 5.8 + 16);
            const bx = Math.max(padding.left + bw / 2 + 4, Math.min(width - padding.right - bw / 2 - 4, mx));
            const by = Math.max(padding.top + 12, Math.min(height - bottomReserved - 12, my));
            return (
              <g transform={`translate(${bx}, ${by})`}>
                <rect
                  x={-bw / 2}
                  y="-9.5"
                  width={bw}
                  height="19"
                  rx="4"
                  fill="#020617"
                  fillOpacity="0.94"
                  stroke={cursorPreview.color}
                  strokeWidth="0.9"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="8.8"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, Vazirmatn, monospace"
                >
                  {textParts}
                </text>
              </g>
            );
          })()}
        </g>
      )}
    </g>
  );
};
