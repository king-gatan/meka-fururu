'use client';

import { useState, useMemo } from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import {
  type WeightTrendRow,
  formatSignedKg,
  getLocalDateString,
} from '@/lib/healthTypes';

type RangeKey = '30' | '90' | '180' | 'ALL';

type Props = {
  trendRows: WeightTrendRow[]; // 최신순(DESC) 입력
};

const SVG_W = 760;
const SVG_H = 250;
const PAD = { top: 20, right: 24, bottom: 32, left: 48 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

export default function WeightTrendChart({ trendRows }: Props) {
  const [range, setRange] = useState<RangeKey>('90');
  const [showMa7, setShowMa7] = useState(true);
  const [showMa30, setShowMa30] = useState(true);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  // 오래된 날짜 -> 최신 날짜 오름차순으로 정렬 + 기간 필터링
  const points = useMemo(() => {
    const asc = [...trendRows].sort((a, b) =>
      a.measured_date.localeCompare(b.measured_date)
    );
    if (range === 'ALL' || asc.length === 0) return asc;

    const cutoff = getLocalDateString(-Number(range));
    const filtered = asc.filter((r) => r.measured_date >= cutoff);
    return filtered.length > 0 ? filtered : asc.slice(-15);
  }, [trendRows, range]);

  const chartStats = useMemo(() => {
    if (points.length === 0) return null;

    const values: number[] = [];
    for (const p of points) {
      values.push(p.avg_weight_kg);
      if (showMa7 && p.ma_7d_kg !== null) values.push(p.ma_7d_kg);
      if (showMa30 && p.ma_30d_kg !== null) values.push(p.ma_30d_kg);
    }

    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = Math.max(rawMax - rawMin, 1.0);
    const yMin = Math.floor((rawMin - span * 0.15) * 10) / 10;
    const yMax = Math.ceil((rawMax + span * 0.15) * 10) / 10;
    const ySpan = Math.max(yMax - yMin, 0.5);

    const getX = (idx: number) =>
      points.length === 1
        ? PAD.left + PLOT_W / 2
        : PAD.left + (idx / (points.length - 1)) * PLOT_W;

    const getY = (val: number) =>
      PAD.top + PLOT_H - ((val - yMin) / ySpan) * PLOT_H;

    const weightCoords = points.map((p, idx) => ({
      x: getX(idx),
      y: getY(p.avg_weight_kg),
      row: p,
    }));

    const buildPath = (
      extractor: (p: WeightTrendRow) => number | null
    ): string => {
      const segs: string[] = [];
      let started = false;
      points.forEach((p, idx) => {
        const v = extractor(p);
        if (v === null) {
          started = false;
          return;
        }
        const x = getX(idx).toFixed(1);
        const y = getY(v).toFixed(1);
        segs.push(`${started ? 'L' : 'M'} ${x} ${y}`);
        started = true;
      });
      return segs.join(' ');
    };

    const weightPath = buildPath((p) => p.avg_weight_kg);
    const areaPath =
      weightCoords.length > 1
        ? `${weightPath} L ${weightCoords[weightCoords.length - 1].x.toFixed(
            1
          )} ${(PAD.top + PLOT_H).toFixed(1)} L ${weightCoords[0].x.toFixed(
            1
          )} ${(PAD.top + PLOT_H).toFixed(1)} Z`
        : '';

    const ma7Path = showMa7 ? buildPath((p) => p.ma_7d_kg) : '';
    const ma30Path = showMa30 ? buildPath((p) => p.ma_30d_kg) : '';

    // Y축 눈금 4개
    const yTicks = Array.from({ length: 4 }, (_, i) => {
      const val = yMin + (ySpan * i) / 3;
      return { val, y: getY(val) };
    });

    // X축 라벨 최대 5개
    const xLabelIdxs = new Set<number>([0, points.length - 1]);
    if (points.length >= 5) {
      xLabelIdxs.add(Math.floor((points.length - 1) * 0.25));
      xLabelIdxs.add(Math.floor((points.length - 1) * 0.5));
      xLabelIdxs.add(Math.floor((points.length - 1) * 0.75));
    } else if (points.length === 3 || points.length === 4) {
      xLabelIdxs.add(Math.floor((points.length - 1) * 0.5));
    }

    const first = points[0];
    const last = points[points.length - 1];
    const periodDelta = Number(
      (last.avg_weight_kg - first.avg_weight_kg).toFixed(2)
    );

    return {
      weightCoords,
      weightPath,
      areaPath,
      ma7Path,
      ma30Path,
      yTicks,
      xLabelIdxs: Array.from(xLabelIdxs).sort((a, b) => a - b),
      minWeight: Math.min(...points.map((p) => p.avg_weight_kg)),
      maxWeight: Math.max(...points.map((p) => p.avg_weight_kg)),
      periodDelta,
    };
  }, [points, showMa7, showMa30]);

  const focusedPoint =
    chartStats && points.length > 0
      ? points[
          activeIdx !== null && activeIdx < points.length
            ? activeIdx
            : points.length - 1
        ]
      : null;

  return (
    <div className="bg-white rounded-2xl border border-[#d6e4e1] p-4 sm:p-5 space-y-4">
      {/* 상단 컨트롤 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-900">
            체중 추세 그래프
          </h3>
          {chartStats && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-500 mt-0.5">
              <span>
                기간 최저{' '}
                <strong className="font-mono text-teal-700">
                  {chartStats.minWeight.toFixed(2)}kg
                </strong>
              </span>
              <span>
                최고{' '}
                <strong className="font-mono text-slate-800">
                  {chartStats.maxWeight.toFixed(2)}kg
                </strong>
              </span>
              <span className="inline-flex items-center gap-0.5">
                기간 변화{' '}
                <strong
                  className={`font-mono inline-flex items-center gap-0.5 ${
                    chartStats.periodDelta < 0
                      ? 'text-teal-700'
                      : chartStats.periodDelta > 0
                      ? 'text-rose-600'
                      : 'text-slate-600'
                  }`}
                >
                  {chartStats.periodDelta < 0 ? (
                    <TrendingDown className="w-3 h-3" />
                  ) : chartStats.periodDelta > 0 ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                  {formatSignedKg(chartStats.periodDelta)}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 이동평균선 토글 */}
          <button
            type="button"
            onClick={() => setShowMa7((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
              showMa7
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-slate-50 text-slate-400 border-slate-200'
            }`}
          >
            7일 평균
          </button>
          <button
            type="button"
            onClick={() => setShowMa30((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
              showMa30
                ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                : 'bg-slate-50 text-slate-400 border-slate-200'
            }`}
          >
            30일 평균
          </button>

          {/* 기간 선택 */}
          <div className="inline-flex rounded-xl border border-[#d6e4e1] bg-[#f4f8f7] p-0.5 text-[11px] font-extrabold">
            {(
              [
                ['30', '30일'],
                ['90', '90일'],
                ['180', '180일'],
                ['ALL', '전체'],
              ] as Array<[RangeKey, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setRange(k);
                  setActiveIdx(null);
                }}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  range === k
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 본문 차트 */}
      {!chartStats ? (
        <div className="py-14 text-center text-xs font-bold text-slate-400 bg-[#f8fbfa] rounded-xl border border-dashed border-[#d6e4e1]">
          체중 기록을 1건 이상 등록하면 일별 추세와 7일·30일 이동평균선이 표시됩니다.
        </div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="w-full min-w-[540px] h-auto select-none"
              onMouseLeave={() => setActiveIdx(null)}
            >
              <defs>
                <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" stopOpacity="0.20" />
                  <stop offset="100%" stopColor="#0d9488" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Y축 수평 가이드라인 + 라벨 */}
              {chartStats.yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={PAD.left}
                    y1={t.y}
                    x2={SVG_W - PAD.right}
                    y2={t.y}
                    stroke="#e2ecea"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={PAD.left - 8}
                    y={t.y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                    fontFamily="monospace"
                  >
                    {t.val.toFixed(1)}
                  </text>
                </g>
              ))}

              {/* 영역 채우기 */}
              {chartStats.areaPath && (
                <path d={chartStats.areaPath} fill="url(#weightAreaGrad)" />
              )}

              {/* 30일 이동평균 (점선 인디고) */}
              {chartStats.ma30Path && (
                <path
                  d={chartStats.ma30Path}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
              )}

              {/* 7일 이동평균 (앰버) */}
              {chartStats.ma7Path && (
                <path
                  d={chartStats.ma7Path}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2"
                />
              )}

              {/* 일일 평균 체중선 (틸) */}
              {chartStats.weightPath && (
                <path
                  d={chartStats.weightPath}
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {/* 데이터 포인트 & 히트 영역 */}
              {chartStats.weightCoords.map((pt, idx) => {
                const isActive =
                  activeIdx === idx ||
                  (activeIdx === null && idx === points.length - 1);
                return (
                  <g
                    key={pt.row.measured_date}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                  >
                    {isActive && (
                      <line
                        x1={pt.x}
                        y1={PAD.top}
                        x2={pt.x}
                        y2={PAD.top + PLOT_H}
                        stroke="#0f766e"
                        strokeOpacity="0.25"
                        strokeDasharray="2 2"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 5.5 : points.length > 45 ? 2.5 : 3.5}
                      fill={isActive ? '#0f766e' : '#ffffff'}
                      stroke="#0f766e"
                      strokeWidth="2"
                    />
                    {/* 클릭/호버 편의용 투명 히트존 */}
                    <circle cx={pt.x} cy={pt.y} r={12} fill="transparent" />
                  </g>
                );
              })}

              {/* X축 날짜 라벨 */}
              {chartStats.xLabelIdxs.map((idx) => {
                const pt = chartStats.weightCoords[idx];
                if (!pt) return null;
                return (
                  <text
                    key={idx}
                    x={pt.x}
                    y={SVG_H - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                    fontFamily="monospace"
                  >
                    {pt.row.measured_date.slice(5)}
                  </text>
                );
              })}
            </svg>
          </div>

          {/* 선택/호버 지점 상세 인스펙터 바 */}
          {focusedPoint && (
            <div className="rounded-xl bg-[#f4f9f8] border border-[#d6e4e1] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono font-black text-slate-800">
                  {focusedPoint.measured_date}
                </span>
                <span className="font-mono font-black text-teal-800">
                  체중 {focusedPoint.avg_weight_kg.toFixed(2)}kg
                </span>
                {focusedPoint.diff_from_prev_kg !== null && (
                  <span
                    className={`font-mono font-bold ${
                      focusedPoint.diff_from_prev_kg < 0
                        ? 'text-teal-700'
                        : focusedPoint.diff_from_prev_kg > 0
                        ? 'text-rose-600'
                        : 'text-slate-500'
                    }`}
                  >
                    (직전 대비 {formatSignedKg(focusedPoint.diff_from_prev_kg)})
                  </span>
                )}
                {focusedPoint.morning_weight_kg !== null && (
                  <span className="text-slate-600 font-semibold">
                    기상직후{' '}
                    <strong className="font-mono">
                      {focusedPoint.morning_weight_kg.toFixed(2)}kg
                    </strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] font-bold">
                {focusedPoint.ma_7d_kg !== null && (
                  <span className="text-amber-700">
                    7일 평균 {focusedPoint.ma_7d_kg.toFixed(2)}kg
                  </span>
                )}
                {focusedPoint.ma_30d_kg !== null && (
                  <span className="text-indigo-700">
                    30일 평균 {focusedPoint.ma_30d_kg.toFixed(2)}kg
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}