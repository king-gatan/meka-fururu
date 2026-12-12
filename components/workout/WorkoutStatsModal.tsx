'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  X,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Flame,
  Trophy,
  Activity,
} from 'lucide-react';
import {
  type WorkoutLogDetailRow,
  type BodyPartMajor,
  BODY_PART_BADGE_CLASS,
  formatCleanNumber,
  getMondayWeekRange,
  parseYmdToDate,
  toYmd,
} from '@/lib/workoutTypes';

type Props = {
  allLogs: WorkoutLogDetailRow[];
  todayStr: string;
  onClose: () => void;
};

type StatTab = 'weekly' | 'monthly';
type ChartMetric = 'sets' | 'volume' | 'distance';

export default function WorkoutStatsModal({
  allLogs,
  todayStr,
  onClose,
}: Props) {
  const [tab, setTab] = useState<StatTab>('weekly');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('sets');

  // 주간·월간 공용 기준 날짜 (두 탭 간 항상 동기화)
  const [anchorYmd, setAnchorYmd] = useState<string>(todayStr || '2026-12-13');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 주간(월~일) / 월간 날짜 범위 및 일자 슬롯 생성
  const periodInfo = useMemo(() => {
    if (tab === 'weekly') {
      const range = getMondayWeekRange(anchorYmd);
      return {
        label: `${range.startYmd} (월) ~ ${range.endYmd} (일)`,
        startYmd: range.startYmd,
        endYmd: range.endYmd,
        slots: range.days.map((d, idx) => ({
          ymd: d.ymd,
          shortLabel: d.label,
          subLabel: `${d.dayNum}일`,
          dayIndex: idx, // 0=월 .. 5=토, 6=일
        })),
      };
    }

    const base = parseYmdToDate(anchorYmd);
    const year = base.getFullYear();
    const month = base.getMonth() + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const ymPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const slots = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(year, month - 1, d, 12, 0, 0).getDay();
      slots.push({
        ymd: `${ymPrefix}-${String(d).padStart(2, '0')}`,
        shortLabel: String(d),
        subLabel: '',
        dayIndex: (dow + 6) % 7, // 5=토, 6=일
      });
    }

    return {
      label: `${year}년 ${month}월`,
      startYmd: slots[0].ymd,
      endYmd: slots[slots.length - 1].ymd,
      slots,
    };
  }, [tab, anchorYmd]);

  const isCurrentPeriod =
    Boolean(todayStr) &&
    todayStr >= periodInfo.startYmd &&
    todayStr <= periodInfo.endYmd;

  const movePeriod = (delta: -1 | 1) => {
    const cur = parseYmdToDate(anchorYmd);
    if (tab === 'weekly') {
      cur.setDate(cur.getDate() + delta * 7);
      setAnchorYmd(toYmd(cur));
      return;
    }

    // 월 이동 시 말일 초과(예: 3/31 -> 2/28) 방지
    const curDay = cur.getDate();
    const targetMonthStart = new Date(
      cur.getFullYear(),
      cur.getMonth() + delta,
      1,
      12,
      0,
      0
    );
    const lastDayOfTargetMonth = new Date(
      targetMonthStart.getFullYear(),
      targetMonthStart.getMonth() + 1,
      0
    ).getDate();
    targetMonthStart.setDate(Math.min(curDay, lastDayOfTargetMonth));
    setAnchorYmd(toYmd(targetMonthStart));
  };

  // 해당 기간 로그 필터링
  const periodLogs = useMemo(
    () =>
      allLogs.filter(
        (l) =>
          l.workout_date >= periodInfo.startYmd &&
          l.workout_date <= periodInfo.endYmd
      ),
    [allLogs, periodInfo.startYmd, periodInfo.endYmd]
  );

  // 종합 KPI + 일자별 차트 + 부위별 분포 + 주요 종목 PR 집계
  const stats = useMemo(() => {
    const activeDates = new Set<string>();
    let totalSets = 0;
    let totalVolume = 0;
    let totalDistance = 0;
    let totalDuration = 0;

    const dailyMap = new Map<
      string,
      { sets: number; volume: number; distance: number; count: number }
    >();
    const partMap = new Map<
      BodyPartMajor,
      { count: number; sets: number; volume: number }
    >();
    const exercisePrMap = new Map<
      string,
      {
        name: string;
        part: BodyPartMajor;
        count: number;
        maxWeight: number;
        totalVolume: number;
        totalDistance: number;
      }
    >();

    periodLogs.forEach((l) => {
      activeDates.add(l.workout_date);
      const sets = l.set_count || 0;
      const vol = l.total_volume_kg || 0;
      const dist = l.distance_km || 0;
      const dur = l.total_duration_min || 0;

      totalSets += sets;
      totalVolume += vol;
      totalDistance += dist;
      totalDuration += dur;

      const dCur = dailyMap.get(l.workout_date) || {
        sets: 0,
        volume: 0,
        distance: 0,
        count: 0,
      };
      dCur.sets += sets;
      dCur.volume += vol;
      dCur.distance += dist;
      dCur.count += 1;
      dailyMap.set(l.workout_date, dCur);

      const pCur = partMap.get(l.body_part_major) || {
        count: 0,
        sets: 0,
        volume: 0,
      };
      pCur.count += 1;
      pCur.sets += sets;
      pCur.volume += vol;
      partMap.set(l.body_part_major, pCur);

      const eCur = exercisePrMap.get(l.exercise_id) || {
        name: l.exercise_name,
        part: l.body_part_major,
        count: 0,
        maxWeight: 0,
        totalVolume: 0,
        totalDistance: 0,
      };
      eCur.count += 1;
      if (l.max_weight_kg && l.max_weight_kg > eCur.maxWeight) {
        eCur.maxWeight = l.max_weight_kg;
      }
      eCur.totalVolume += vol;
      eCur.totalDistance += dist;
      exercisePrMap.set(l.exercise_id, eCur);
    });

    const chartBars = periodInfo.slots.map((slot) => {
      const data = dailyMap.get(slot.ymd);
      const value =
        chartMetric === 'sets'
          ? data?.sets || 0
          : chartMetric === 'volume'
          ? data?.volume || 0
          : data?.distance || 0;
      return {
        ...slot,
        value,
        logCount: data?.count || 0,
      };
    });

    const maxBarVal = Math.max(1, ...chartBars.map((b) => b.value));

    const partBreakdown = Array.from(partMap.entries())
      .map(([part, info]) => ({
        part,
        ...info,
        pct:
          periodLogs.length > 0
            ? Math.round((info.count / periodLogs.length) * 100)
            : 0,
      }))
      .sort((a, b) => b.count - a.count || b.sets - a.sets);

    const topExercises = Array.from(exercisePrMap.values())
      .sort((a, b) => b.count - a.count || b.totalVolume - a.totalVolume)
      .slice(0, 6);

    return {
      workoutDays: activeDates.size,
      totalLogs: periodLogs.length,
      totalSets,
      totalVolume,
      totalDistance,
      totalDuration,
      chartBars,
      maxBarVal,
      partBreakdown,
      topExercises,
    };
  }, [periodLogs, periodInfo.slots, chartMetric]);

  const metricUnit =
    chartMetric === 'sets' ? '세트' : chartMetric === 'volume' ? 'kg' : 'km';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-300" />
            <h2 className="text-base sm:text-lg font-extrabold">운동 기록 통계</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 탭 & 기간 이동 컨트롤 */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="inline-flex rounded-xl border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setTab('weekly')}
              className={`px-4 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                tab === 'weekly'
                  ? 'bg-[#1b4d5c] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              주간 통계
            </button>
            <button
              type="button"
              onClick={() => setTab('monthly')}
              className={`px-4 py-1.5 text-xs font-extrabold border-l border-slate-300 cursor-pointer transition-colors ${
                tab === 'monthly'
                  ? 'bg-[#1b4d5c] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              월간 통계
            </button>
          </div>

          <div className="flex items-center gap-2">
            {!isCurrentPeriod && todayStr && (
              <button
                type="button"
                onClick={() => setAnchorYmd(todayStr)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#1b4d5c] text-[11px] font-extrabold text-[#1b4d5c] cursor-pointer"
              >
                오늘
              </button>
            )}
            <button
              type="button"
              onClick={() => movePeriod(-1)}
              className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
              aria-label="이전 기간"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="min-w-[215px] text-center text-xs sm:text-sm font-black text-slate-900">
              {periodInfo.label}
            </span>
            <button
              type="button"
              onClick={() => movePeriod(1)}
              className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
              aria-label="다음 기간"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 통계 본문 */}
        <div className="overflow-y-auto p-5 space-y-5 bg-[#f9fafb]">
          {/* KPI 요약 카드 4개 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
                <Calendar className="w-3.5 h-3.5 text-[#1b4d5c]" /> 운동 일수
              </div>
              <div className="text-xl font-black text-slate-900 mt-1">
                {stats.workoutDays}일
              </div>
              <div className="text-[11px] font-semibold text-slate-400">
                총 {stats.totalLogs}건 수행
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
                <Activity className="w-3.5 h-3.5 text-indigo-600" /> 총 세트 수
              </div>
              <div className="text-xl font-black text-indigo-700 mt-1">
                {stats.totalSets.toLocaleString('ko-KR')}세트
              </div>
              <div className="text-[11px] font-semibold text-slate-400">
                종목 시간 합 {formatCleanNumber(stats.totalDuration)}분
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
                <Flame className="w-3.5 h-3.5 text-orange-500" /> 총 볼륨
              </div>
              <div className="text-xl font-black text-orange-600 mt-1">
                {formatCleanNumber(stats.totalVolume)}kg
              </div>
              <div className="text-[11px] font-semibold text-slate-400">
                중량 × 횟수 합계
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
                <Trophy className="w-3.5 h-3.5 text-emerald-600" /> 총 이동 거리
              </div>
              <div className="text-xl font-black text-emerald-700 mt-1">
                {formatCleanNumber(stats.totalDistance)}km
              </div>
              <div className="text-[11px] font-semibold text-slate-400">
                유산소 · 레포츠 합산
              </div>
            </div>
          </div>

          {/* 기간별 운동량 막대 차트 */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black text-slate-700">
                {tab === 'weekly' ? '요일별 운동량 (월~일)' : '일자별 운동량'} ({metricUnit})
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-[11px] font-extrabold">
                {(
                  [
                    { key: 'sets', label: '세트' },
                    { key: 'volume', label: '볼륨(kg)' },
                    { key: 'distance', label: '거리(km)' },
                  ] as const
                ).map((m, idx) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setChartMetric(m.key)}
                    className={`px-2.5 py-1 cursor-pointer ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      chartMetric === m.key
                        ? 'bg-[#1b4d5c] text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-44 flex items-end gap-1 sm:gap-2 pt-5 pb-1 px-1 border-b border-slate-200">
              {stats.chartBars.map((bar) => {
                const heightPct =
                  bar.value > 0
                    ? Math.max(8, Math.round((bar.value / stats.maxBarVal) * 100))
                    : 0;
                const isTodayBar = bar.ymd === todayStr;

                return (
                  <div
                    key={bar.ymd}
                    className="flex-1 h-full flex flex-col items-center justify-end group"
                    title={`${bar.ymd}: ${formatCleanNumber(bar.value)}${metricUnit} (${bar.logCount}건)`}
                  >
                    {tab === 'weekly' && bar.value > 0 && (
                      <span className="text-[10px] font-mono font-extrabold text-[#1b4d5c] mb-1">
                        {formatCleanNumber(bar.value)}
                      </span>
                    )}
                    <div className="w-full flex items-end justify-center flex-1">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[36px] rounded-t-md transition-all ${
                          bar.value > 0
                            ? isTodayBar
                              ? 'bg-amber-500'
                              : 'bg-[#1b4d5c] group-hover:bg-[#2a6f83]'
                            : 'bg-slate-100 h-[3px]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1 sm:gap-2 px-1">
              {stats.chartBars.map((bar) => {
                const isSaturday = bar.dayIndex === 5;
                const isSunday = bar.dayIndex === 6;
                const labelColor = isSunday
                  ? 'text-rose-500'
                  : isSaturday
                  ? 'text-blue-500'
                  : tab === 'weekly'
                  ? 'text-slate-700'
                  : 'text-slate-500';

                return (
                  <div
                    key={`lbl-${bar.ymd}`}
                    className="flex-1 text-center leading-tight"
                  >
                    <div
                      className={`font-bold ${
                        tab === 'weekly' ? 'text-xs' : 'text-[9px]'
                      } ${labelColor}`}
                    >
                      {bar.shortLabel}
                    </div>
                    {bar.subLabel && (
                      <div className="text-[10px] text-slate-400">
                        {bar.subLabel}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 하단 2단: 부위별 수행 비율 + 기간 내 주요 종목 PR */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 부위별 비율 */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-black text-slate-700">
                부위별 수행 비율 (대분류)
              </h3>
              {stats.partBreakdown.length === 0 ? (
                <p className="text-xs italic text-slate-400 py-6 text-center">
                  해당 기간에 운동 기록이 없습니다.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {stats.partBreakdown.map((item) => (
                    <div key={item.part} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-extrabold border ${
                            BODY_PART_BADGE_CLASS[item.part]
                          }`}
                        >
                          {item.part}
                        </span>
                        <span className="font-bold text-slate-700">
                          {item.count}회 · {item.sets}세트 ({item.pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1b4d5c] rounded-full"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 기간 내 주요 종목 PR */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-black text-slate-700">
                기간 내 주요 종목 요약 · PR
              </h3>
              {stats.topExercises.length === 0 ? (
                <p className="text-xs italic text-slate-400 py-6 text-center">
                  해당 기간에 운동 기록이 없습니다.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {stats.topExercises.map((ex) => (
                    <div
                      key={ex.name}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 truncate">
                          {ex.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-semibold">
                          {ex.part} · {ex.count}회 수행
                        </div>
                      </div>
                      <div className="text-right font-mono font-bold text-[#1b4d5c] shrink-0">
                        {ex.maxWeight > 0 && (
                          <div>최고 {formatCleanNumber(ex.maxWeight)}kg</div>
                        )}
                        {ex.totalDistance > 0 && (
                          <div>누적 {formatCleanNumber(ex.totalDistance)}km</div>
                        )}
                        {ex.totalVolume > 0 && (
                          <div className="text-[10px] text-slate-500">
                            볼륨 {formatCleanNumber(ex.totalVolume)}kg
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}