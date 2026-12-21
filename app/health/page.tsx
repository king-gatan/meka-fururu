'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Search,
  HeartPulse,
  Scale,
  Activity,
  CalendarRange,
  Stethoscope,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Pencil,
  BarChart3,
  Zap,
  X,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import WeightTrendChart from '@/components/health/WeightTrendChart';
import BodyMetricFormModal from '@/components/health/BodyMetricFormModal';
import SymptomFormModal from '@/components/health/SymptomFormModal';
import SymptomDetailModal from '@/components/health/SymptomDetailModal';
import {
  type BodyMetricItem,
  type WeightTrendRow,
  type SymptomLogItem,
  type SymptomSuggestion,
  type SymptomMonthlyRow,
  type HealthDailyRow,
  type BodyPart,
  type SymptomStatus,
  type MeasureType,
  BODY_PARTS,
  SYMPTOM_STATUSES,
  MEASURE_TYPES,
  SYMPTOM_STATUS_META,
  MEASURE_TYPE_BADGE,
  SEVERITY_META,
  getLocalDateString,
  formatKoreanDate,
  formatTimeShort,
  formatDurationMin,
  formatSignedKg,
  normalizeBodyMetricRow,
  normalizeWeightTrendRow,
  normalizeSymptomRow,
  normalizeHealthDailyRow,
} from '@/lib/healthTypes';

type ActiveTab = 'symptoms' | 'body' | 'daily';

export default function HealthPage() {
  const [todayStr, setTodayStr] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('symptoms');

  // DB 데이터 상태
  const [symptoms, setSymptoms] = useState<SymptomLogItem[]>([]);
  const [symptomSuggestions, setSymptomSuggestions] = useState<
    SymptomSuggestion[]
  >([]);
  const [monthlyPatterns, setMonthlyPatterns] = useState<SymptomMonthlyRow[]>(
    []
  );
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetricItem[]>([]);
  const [weightTrend, setWeightTrend] = useState<WeightTrendRow[]>([]);
  const [dailyTracking, setDailyTracking] = useState<HealthDailyRow[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 증상 탭 필터
  const [symptomStatusFilter, setSymptomStatusFilter] = useState<
    SymptomStatus | 'ALL'
  >('ALL');
  const [bodyPartFilter, setBodyPartFilter] = useState<BodyPart | 'ALL'>('ALL');
  const [symptomSearch, setSymptomSearch] = useState('');

  // 체중 탭 필터
  const [measureTypeFilter, setMeasureTypeFilter] = useState<
    MeasureType | 'ALL'
  >('ALL');
  const [onlyInbodyRows, setOnlyInbodyRows] = useState(false);

  // 통합 관찰 탭 필터
  const [dailyOnlyWithSymptoms, setDailyOnlyWithSymptoms] = useState(false);

  // 모달 상태
  const [detailSymptomId, setDetailSymptomId] = useState<string | null>(null);
  const [symptomFormOpen, setSymptomFormOpen] = useState(false);
  const [editingSymptom, setEditingSymptom] = useState<SymptomLogItem | null>(
    null
  );
  const [symptomDefaultDate, setSymptomDefaultDate] = useState('');

  const [bodyFormOpen, setBodyFormOpen] = useState(false);
  const [editingMetric, setEditingMetric] = useState<BodyMetricItem | null>(
    null
  );
  const [bodyDefaultDate, setBodyDefaultDate] = useState('');

  useEffect(() => {
    setTodayStr(getLocalDateString(0));
  }, []);

  const fetchAllHealthData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [
      symRes,
      sugRes,
      monthRes,
      bodyRes,
      trendRes,
      dailyRes,
    ] = await Promise.all([
      supabase.from('v_active_symptom_logs').select('*').range(0, 2999),
      supabase.from('v_symptom_name_suggestions').select('*').limit(60),
      supabase.from('v_symptom_frequency_monthly').select('*').limit(60),
      supabase
        .from('body_metrics')
        .select('*')
        .is('deleted_at', null)
        .order('measured_date', { ascending: false })
        .order('measured_time', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .range(0, 2999),
      supabase.from('v_weight_trend').select('*').range(0, 999),
      supabase.from('v_health_tracking_daily').select('*').range(0, 999),
    ]);

    const errors: string[] = [];
    if (symRes.error) errors.push(`증상 목록: ${symRes.error.message}`);
    if (bodyRes.error) errors.push(`체중 목록: ${bodyRes.error.message}`);

    if (errors.length > 0) {
      setErrorMsg(errors.join(' / '));
    }

    if (!symRes.error && symRes.data) {
      setSymptoms(
        symRes.data.map((r) =>
          normalizeSymptomRow(r as Record<string, unknown>)
        )
      );
    }
    if (!sugRes.error && sugRes.data) {
      setSymptomSuggestions(sugRes.data as SymptomSuggestion[]);
    }
    if (!monthRes.error && monthRes.data) {
      setMonthlyPatterns(monthRes.data as SymptomMonthlyRow[]);
    }
    if (!bodyRes.error && bodyRes.data) {
      setBodyMetrics(
        bodyRes.data.map((r) =>
          normalizeBodyMetricRow(r as Record<string, unknown>)
        )
      );
    }
    if (!trendRes.error && trendRes.data) {
      setWeightTrend(
        trendRes.data.map((r) =>
          normalizeWeightTrendRow(r as Record<string, unknown>)
        )
      );
    }
    if (!dailyRes.error && dailyRes.data) {
      setDailyTracking(
        dailyRes.data.map((r) =>
          normalizeHealthDailyRow(r as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAllHealthData();
  }, [fetchAllHealthData]);

  // 진행 중 / 호전 증상
  const ongoingSymptoms = useMemo(
    () => symptoms.filter((s) => s.status !== '종료'),
    [symptoms]
  );

  // 최근 체중 · 최근 인바디 요약
  const latestTrend = weightTrend.length > 0 ? weightTrend[0] : null;
  const latestInbody = useMemo(
    () =>
      bodyMetrics.find(
        (m) =>
          m.skeletal_muscle_kg !== null ||
          m.body_fat_pct !== null ||
          m.inbody_score !== null
      ) || null,
    [bodyMetrics]
  );

  // 빠른 상태 변경 (상단 배너 / 상세 모달 공용)
  const handleQuickSymptomStatus = async (
    item: SymptomLogItem,
    nextStatus: SymptomStatus,
    endToday = false
  ) => {
    const today = todayStr || getLocalDateString(0);
    const nextEndDate = endToday
      ? today >= item.symptom_date
        ? today
        : item.symptom_date
      : item.ended_date;

    const { error } = await supabase
      .from('symptom_logs')
      .update({
        status: nextStatus,
        ended_date: nextEndDate,
      })
      .eq('id', item.id);

    if (error) {
      setErrorMsg(`상태 업데이트 실패: ${error.message}`);
      return;
    }

    setToastMsg(`"${item.symptom_name}" 상태가 [${nextStatus}]로 반영되었습니다.`);
    await fetchAllHealthData();
  };

  // 증상 탭 필터링 + 날짜별 그룹화
  const filteredSymptoms = useMemo(() => {
    const q = symptomSearch.trim().toLowerCase();
    return symptoms.filter((s) => {
      if (symptomStatusFilter !== 'ALL' && s.status !== symptomStatusFilter) {
        return false;
      }
      if (bodyPartFilter !== 'ALL' && s.body_part !== bodyPartFilter) {
        return false;
      }
      if (!q) return true;
      const pool = [
        s.symptom_date,
        s.body_part,
        s.symptom_name,
        s.status,
        s.description || '',
        s.action_taken || '',
        s.linked_hospital_name || '',
        s.linked_diagnosis || '',
        ...s.triggers,
        ...s.tags,
      ];
      return pool.some((t) => t.toLowerCase().includes(q));
    });
  }, [symptoms, symptomStatusFilter, bodyPartFilter, symptomSearch]);

  const groupedSymptoms = useMemo(() => {
    const map = new Map<string, SymptomLogItem[]>();
    for (const s of filteredSymptoms) {
      if (!map.has(s.symptom_date)) map.set(s.symptom_date, []);
      map.get(s.symptom_date)!.push(s);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredSymptoms]);

  // 체중 탭 필터링
  const filteredMetrics = useMemo(() => {
    return bodyMetrics.filter((m) => {
      if (measureTypeFilter !== 'ALL' && m.measure_type !== measureTypeFilter) {
        return false;
      }
      if (
        onlyInbodyRows &&
        m.skeletal_muscle_kg === null &&
        m.body_fat_kg === null &&
        m.body_fat_pct === null &&
        m.inbody_score === null
      ) {
        return false;
      }
      return true;
    });
  }, [bodyMetrics, measureTypeFilter, onlyInbodyRows]);

  // 통합 관찰 탭 필터링
  const filteredDaily = useMemo(() => {
    if (!dailyOnlyWithSymptoms) return dailyTracking;
    return dailyTracking.filter((d) => d.symptom_count > 0);
  }, [dailyTracking, dailyOnlyWithSymptoms]);

  // 월별 반복 패턴 (최근 3개월 그룹화)
  const monthlyGrouped = useMemo(() => {
    const map = new Map<string, SymptomMonthlyRow[]>();
    for (const row of monthlyPatterns) {
      const ym = String(row.month_start).slice(0, 7);
      if (!map.has(ym)) map.set(ym, []);
      map.get(ym)!.push(row);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 3);
  }, [monthlyPatterns]);

  const activeDetailSymptom = useMemo(
    () => symptoms.find((s) => s.id === detailSymptomId) || null,
    [symptoms, detailSymptomId]
  );

  const openNewSymptom = (dateOverride?: string) => {
    setEditingSymptom(null);
    setSymptomDefaultDate(dateOverride || todayStr || getLocalDateString(0));
    setSymptomFormOpen(true);
  };

  const openNewBodyMetric = (dateOverride?: string) => {
    setEditingMetric(null);
    setBodyDefaultDate(dateOverride || todayStr || getLocalDateString(0));
    setBodyFormOpen(true);
  };

  return (
    <main
      className="min-h-screen bg-[#eef4f2] text-slate-800 px-3 sm:px-7 py-6"
      style={{
        backgroundImage:
          'radial-gradient(rgba(15, 118, 110, 0.08) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <div className="max-w-[1220px] mx-auto space-y-5">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-900/75 hover:text-teal-950 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
            </Link>
            <span className="text-slate-300">|</span>
            <Link
              href="/medical-records"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-sky-700 hover:text-sky-900 bg-white/80 px-2.5 py-1 rounded-full border border-sky-200 transition-colors"
            >
              <Stethoscope className="w-3.5 h-3.5" /> 병원 의료 기록
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openNewSymptom()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-2xl bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 증상 기록
            </button>
            <button
              type="button"
              onClick={() => openNewBodyMetric()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-2xl bg-teal-700 hover:bg-teal-800 text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 체중 기록
            </button>
          </div>
        </div>

        {/* 메인 컨테이너 */}
        <div className="rounded-3xl bg-[#f9fcfb] border-2 border-[#d3e3df] shadow-[0_14px_40px_rgba(15,82,76,0.08)] overflow-hidden">
          {/* 상단 표제부 + 핵심 KPI 요약 4칸 */}
          <header className="px-5 sm:px-7 py-6 bg-gradient-to-r from-[#eaf5f2] via-[#f4faf8] to-[#fdf4f5] border-b border-[#d6e4e1] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-sm shrink-0">
                  <HeartPulse className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-mono text-[10px] tracking-[0.22em] uppercase font-bold text-teal-800/75">
                    DAILY SYMPTOMS · BODY METRICS
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-0.5">
                    증상 · 체중 기록
                  </h1>
                </div>
              </div>

              {/* 탭 스위처 */}
              <div className="inline-flex rounded-2xl border border-[#cde0db] bg-white p-1 text-xs font-extrabold shadow-2xs self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('symptoms')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                    activeTab === 'symptoms'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" /> 증상 기록
                  {ongoingSymptoms.length > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                        activeTab === 'symptoms'
                          ? 'bg-white/25 text-white'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {ongoingSymptoms.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('body')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                    activeTab === 'body'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" /> 체중 · 인바디
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('daily')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer transition-colors ${
                    activeTab === 'daily'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5" /> 통합 관찰
                </button>
              </div>
            </div>

            {/* 상단 4 KPI 요약 카드 */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('symptoms');
                  setSymptomStatusFilter(
                    ongoingSymptoms.length > 0 ? '진행중' : 'ALL'
                  );
                }}
                className="px-4 py-3 rounded-2xl bg-white/95 border border-[#d9e7e4] hover:border-rose-300 text-left cursor-pointer transition-colors"
              >
                <div className="text-[11px] font-bold text-rose-700">
                  관찰 중 증상
                </div>
                <div className="font-mono text-xl font-black text-slate-900 mt-1">
                  {ongoingSymptoms.length}
                  <span className="text-xs font-bold text-slate-400 ml-1">
                    건 / 전체 {symptoms.length}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('body')}
                className="px-4 py-3 rounded-2xl bg-white/95 border border-[#d9e7e4] hover:border-teal-400 text-left cursor-pointer transition-colors"
              >
                <div className="text-[11px] font-bold text-teal-800">
                  최근 체중
                </div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="font-mono text-xl font-black text-slate-900">
                    {latestTrend
                      ? `${latestTrend.avg_weight_kg.toFixed(2)}kg`
                      : '-'}
                  </span>
                  {latestTrend?.diff_from_prev_kg !== null &&
                    latestTrend?.diff_from_prev_kg !== undefined && (
                      <span
                        className={`text-[11px] font-mono font-extrabold ${
                          latestTrend.diff_from_prev_kg < 0
                            ? 'text-teal-700'
                            : latestTrend.diff_from_prev_kg > 0
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatSignedKg(latestTrend.diff_from_prev_kg)}
                      </span>
                    )}
                </div>
                {latestTrend && (
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {latestTrend.measured_date} 기준
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('body')}
                className="px-4 py-3 rounded-2xl bg-white/95 border border-[#d9e7e4] hover:border-indigo-300 text-left cursor-pointer transition-colors"
              >
                <div className="text-[11px] font-bold text-indigo-700">
                  7일 / 30일 이동평균
                </div>
                <div className="font-mono text-base sm:text-lg font-black text-slate-900 mt-1">
                  {latestTrend?.ma_7d_kg !== null &&
                  latestTrend?.ma_7d_kg !== undefined
                    ? `${latestTrend.ma_7d_kg.toFixed(1)}`
                    : '-'}
                  <span className="text-slate-300 mx-1">/</span>
                  {latestTrend?.ma_30d_kg !== null &&
                  latestTrend?.ma_30d_kg !== undefined
                    ? `${latestTrend.ma_30d_kg.toFixed(1)}kg`
                    : '-'}
                </div>
                {latestTrend?.diff_from_ma_30d_kg !== null &&
                  latestTrend?.diff_from_ma_30d_kg !== undefined && (
                    <div className="text-[10px] font-mono font-bold text-slate-500 mt-0.5">
                      30일선 대비 {formatSignedKg(latestTrend.diff_from_ma_30d_kg)}
                    </div>
                  )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('body');
                  setOnlyInbodyRows(true);
                }}
                className="px-4 py-3 rounded-2xl bg-white/95 border border-[#d9e7e4] hover:border-teal-400 text-left cursor-pointer transition-colors"
              >
                <div className="text-[11px] font-bold text-slate-600">
                  최근 인바디 요약
                </div>
                {latestInbody ? (
                  <>
                    <div className="font-mono text-sm font-black text-slate-900 mt-1.5 truncate">
                      {latestInbody.skeletal_muscle_kg !== null
                        ? `근 ${latestInbody.skeletal_muscle_kg}kg`
                        : ''}
                      {latestInbody.skeletal_muscle_kg !== null &&
                      latestInbody.body_fat_pct !== null
                        ? ' · '
                        : ''}
                      {latestInbody.body_fat_pct !== null
                        ? `지 ${latestInbody.body_fat_pct}%`
                        : ''}
                      {latestInbody.inbody_score !== null
                        ? ` (${latestInbody.inbody_score}점)`
                        : ''}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      {latestInbody.measured_date}
                    </div>
                  </>
                ) : (
                  <div className="text-xs font-bold text-slate-400 mt-1.5">
                    인바디 기록 없음
                  </div>
                )}
              </button>
            </div>
          </header>

          <div className="p-5 sm:p-7 space-y-5">
            {/* 에러 / 토스트 배너 */}
            {errorMsg && (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-2xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {toastMsg && !errorMsg && (
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold px-4 py-2.5 rounded-2xl">
                <span>{toastMsg}</span>
                <button
                  type="button"
                  onClick={() => setToastMsg('')}
                  className="underline cursor-pointer ml-3 shrink-0"
                >
                  닫기
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="py-24 flex items-center justify-center gap-2 text-sm font-bold text-teal-800">
                <Loader2 className="w-5 h-5 animate-spin" /> 건강 기록을 불러오는
                중...
              </div>
            ) : activeTab === 'symptoms' ? (
              /* =========================================================
               * TAB 1: 일상 증상 기록 & 월별 반복 패턴
               * ========================================================= */
              <div className="space-y-5">
                {/* 현재 진행 중 / 호전 증상 빠른 경과 배너 */}
                {ongoingSymptoms.length > 0 && (
                  <section className="rounded-2xl bg-rose-50/75 border border-rose-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs sm:text-sm font-black text-rose-900 flex items-center gap-1.5">
                        <Activity className="w-4 h-4 text-rose-600" /> 현재 관찰
                        중인 증상 ({ongoingSymptoms.length}건)
                      </h2>
                      <span className="text-[11px] font-bold text-rose-700/80">
                        클릭해 상세 확인 또는 바로 종료 처리
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {ongoingSymptoms.map((s) => (
                        <div
                          key={s.id}
                          onClick={() => setDetailSymptomId(s.id)}
                          className="bg-white rounded-xl border border-rose-200 px-3.5 py-2.5 flex items-center justify-between gap-2 hover:border-rose-400 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${
                                  SYMPTOM_STATUS_META[s.status].badgeClass
                                }`}
                              >
                                {s.status}
                              </span>
                              <span className="text-[11px] font-bold text-teal-800">
                                {s.body_part}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {s.symptom_date}
                              </span>
                            </div>
                            <div className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                              {s.symptom_name}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickSymptomStatus(s, '종료', true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> 오늘 종료
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* 필터 & 검색 바 */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSymptomStatusFilter('ALL')}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer ${
                        symptomStatusFilter === 'ALL'
                          ? 'bg-slate-800 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-[#d6e4e1]'
                      }`}
                    >
                      전체 ({symptoms.length})
                    </button>
                    {SYMPTOM_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSymptomStatusFilter(st)}
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer ${
                          symptomStatusFilter === st
                            ? SYMPTOM_STATUS_META[st].badgeClass
                            : 'bg-white text-slate-600 border-[#d6e4e1]'
                        }`}
                      >
                        {st} ({symptoms.filter((s) => s.status === st).length})
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <select
                      value={bodyPartFilter}
                      onChange={(e) =>
                        setBodyPartFilter(e.target.value as BodyPart | 'ALL')
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#cdded9] text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="ALL">부위: 전체</option>
                      {BODY_PARTS.map((bp) => (
                        <option key={bp} value={bp}>
                          {bp}
                        </option>
                      ))}
                    </select>

                    <div className="relative flex-1 sm:flex-none sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={symptomSearch}
                        onChange={(e) => setSymptomSearch(e.target.value)}
                        placeholder="증상명, 유발요인, 메모, 태그, 병원 검색..."
                        className="w-full bg-white border border-[#cdded9] focus:border-teal-700 rounded-xl pl-8 pr-7 py-1.5 text-xs font-semibold text-slate-800 outline-none"
                      />
                      {symptomSearch && (
                        <button
                          type="button"
                          onClick={() => setSymptomSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 본문: 좌측 타임라인 + 우측 월별 패턴 요약 */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* 좌측: 날짜별 증상 타임라인 */}
                  <div className="lg:col-span-8 space-y-5">
                    {groupedSymptoms.length === 0 ? (
                      <div className="py-20 text-center bg-white rounded-2xl border border-dashed border-[#cdded9] space-y-2">
                        <HeartPulse className="w-9 h-9 text-teal-200 mx-auto" />
                        <p className="text-sm font-bold text-slate-400">
                          {symptoms.length === 0
                            ? '아직 기록된 증상이 없습니다. 우측 상단 [증상 기록] 버튼으로 남겨보세요.'
                            : '조건에 일치하는 증상 기록이 없습니다.'}
                        </p>
                      </div>
                    ) : (
                      groupedSymptoms.map(([dateKey, items]) => (
                        <section key={dateKey} className="space-y-2.5">
                          <div className="flex items-center justify-between pb-1.5 border-b border-[#d9e7e4]">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-black text-slate-800">
                                {formatKoreanDate(dateKey)}
                              </h3>
                              {dateKey === todayStr && (
                                <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black">
                                  TODAY
                                </span>
                              )}
                              <span className="text-xs font-mono font-bold text-slate-400">
                                {items.length}건
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => openNewSymptom(dateKey)}
                              className="text-[11px] font-extrabold text-rose-600 hover:underline cursor-pointer"
                            >
                              + 이 날 추가
                            </button>
                          </div>

                          <div className="space-y-2.5">
                            {items.map((item) => {
                              const stMeta = SYMPTOM_STATUS_META[item.status];
                              const sevMeta = item.severity
                                ? SEVERITY_META[item.severity]
                                : null;

                              return (
                                <article
                                  key={item.id}
                                  onClick={() => setDetailSymptomId(item.id)}
                                  className="group bg-white rounded-2xl border border-[#d9e7e4] hover:border-teal-500 hover:shadow-sm transition-all p-4 space-y-2.5 cursor-pointer"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-1 min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border ${stMeta.badgeClass}`}
                                        >
                                          {item.status}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-lg bg-[#edf6f4] text-teal-900 text-[11px] font-extrabold">
                                          {item.body_part}
                                        </span>
                                        {sevMeta && (
                                          <span
                                            className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border ${sevMeta.badgeClass}`}
                                          >
                                            강도 {item.severity} ({sevMeta.label})
                                          </span>
                                        )}
                                        {item.symptom_time && (
                                          <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-slate-400">
                                            <Clock className="w-3 h-3" />
                                            {formatTimeShort(item.symptom_time)}
                                          </span>
                                        )}
                                        {item.duration_min && (
                                          <span className="text-[11px] font-bold text-slate-400">
                                            · 약{' '}
                                            {formatDurationMin(
                                              item.duration_min
                                            )}
                                          </span>
                                        )}
                                      </div>

                                      <h4 className="text-base font-black text-slate-900 break-keep">
                                        {item.symptom_name}
                                      </h4>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingSymptom(item);
                                        setSymptomDefaultDate(item.symptom_date);
                                        setSymptomFormOpen(true);
                                      }}
                                      className="opacity-70 sm:opacity-0 group-hover:opacity-100 p-1.5 rounded-lg bg-slate-100 hover:bg-teal-700 text-slate-600 hover:text-white transition-all cursor-pointer shrink-0"
                                      title="편집"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  {item.description?.trim() && (
                                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                      {item.description}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {item.triggers.map((tr) => (
                                      <span
                                        key={tr}
                                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 font-bold"
                                      >
                                        <Zap className="w-2.5 h-2.5" /> {tr}
                                      </span>
                                    ))}
                                    {item.linked_hospital_name && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 font-bold">
                                        <Stethoscope className="w-3 h-3" />
                                        {item.linked_hospital_name}
                                        {item.linked_diagnosis
                                          ? ` (${item.linked_diagnosis})`
                                          : ''}
                                      </span>
                                    )}
                                    {item.tags.map((t) => (
                                      <span
                                        key={t}
                                        className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold"
                                      >
                                        #{t}
                                      </span>
                                    ))}
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </section>
                      ))
                    )}
                  </div>

                  {/* 우측: 월별 반복 증상 패턴 (v_symptom_frequency_monthly) */}
                  <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#d9e7e4] p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#e5efed]">
                      <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                        <BarChart3 className="w-4 h-4 text-teal-700" /> 월별 반복
                        증상 패턴
                      </h3>
                      <span className="text-[10px] font-bold text-slate-400">
                        최근 3개월
                      </span>
                    </div>

                    {monthlyGrouped.length === 0 ? (
                      <p className="py-8 text-center text-xs font-bold text-slate-400">
                        집계된 월별 패턴이 아직 없습니다.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {monthlyGrouped.map(([ym, rows]) => (
                          <div key={ym} className="space-y-2">
                            <div className="font-mono text-xs font-black text-teal-800">
                              {ym}
                            </div>
                            <div className="space-y-1.5">
                              {rows.slice(0, 6).map((r) => (
                                <button
                                  key={`${ym}-${r.body_part}-${r.symptom_name}`}
                                  type="button"
                                  onClick={() => {
                                    setBodyPartFilter(r.body_part);
                                    setSymptomSearch(r.symptom_name);
                                  }}
                                  className="w-full text-left px-3 py-2 rounded-xl bg-[#f6faf9] hover:bg-[#eaf4f2] border border-[#dfece9] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-slate-800 truncate">
                                      {r.symptom_name}
                                    </div>
                                    <div className="text-[10px] font-bold text-slate-400">
                                      {r.body_part}
                                      {r.avg_severity !== null
                                        ? ` · 평균 강도 ${r.avg_severity}`
                                        : ''}
                                    </div>
                                  </div>
                                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#cfe0dc] font-mono text-xs font-black text-teal-800 shrink-0">
                                    {r.occurrence_count}회
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </aside>
                </div>
              </div>
            ) : activeTab === 'body' ? (
              /* =========================================================
               * TAB 2: 체중 · 인바디 추세 그래프 및 계측 이력
               * ========================================================= */
              <div className="space-y-5">
                {/* 체중 추세 차트 */}
                <WeightTrendChart trendRows={weightTrend} />

                {/* 필터 바 */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMeasureTypeFilter('ALL')}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer ${
                        measureTypeFilter === 'ALL'
                          ? 'bg-teal-700 text-white border-teal-800'
                          : 'bg-white text-slate-600 border-[#d6e4e1]'
                      }`}
                    >
                      전체 ({bodyMetrics.length})
                    </button>
                    {MEASURE_TYPES.map((mt) => (
                      <button
                        key={mt}
                        type="button"
                        onClick={() => setMeasureTypeFilter(mt)}
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer ${
                          measureTypeFilter === mt
                            ? MEASURE_TYPE_BADGE[mt]
                            : 'bg-white text-slate-600 border-[#d6e4e1]'
                        }`}
                      >
                        {mt} (
                        {
                          bodyMetrics.filter((m) => m.measure_type === mt)
                            .length
                        }
                        )
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-800 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#d6e4e1]">
                    <input
                      type="checkbox"
                      checked={onlyInbodyRows}
                      onChange={(e) => setOnlyInbodyRows(e.target.checked)}
                      className="w-3.5 h-3.5 accent-indigo-600"
                    />
                    체성분(인바디) 수치 포함 행만 보기
                  </label>
                </div>

                {/* 계측 이력 테이블 */}
                <section className="bg-white rounded-2xl border border-[#d6e4e1] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse min-w-[780px] text-xs">
                      <thead>
                        <tr className="bg-[#edf5f3] border-b border-[#d4e3e0] text-teal-950">
                          <th className="py-3 px-3.5 text-left font-black">
                            측정일시
                          </th>
                          <th className="py-3 px-3 text-left font-black">
                            수단 · 조건
                          </th>
                          <th className="py-3 px-3 text-right font-black">
                            체중 (kg)
                          </th>
                          <th className="py-3 px-3 text-right font-black">
                            골격근량
                          </th>
                          <th className="py-3 px-3 text-right font-black">
                            체지방량
                          </th>
                          <th className="py-3 px-3 text-right font-black">
                            체지방률
                          </th>
                          <th className="py-3 px-3 text-center font-black">
                            점수
                          </th>
                          <th className="py-3 px-3 text-left font-black">
                            메모
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#e8f1ef]">
                        {filteredMetrics.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-16 text-center text-sm font-bold text-slate-400"
                            >
                              기록된 체중 · 인바디 데이터가 없습니다.
                            </td>
                          </tr>
                        ) : (
                          filteredMetrics.map((m) => (
                            <tr
                              key={m.id}
                              onClick={() => {
                                setEditingMetric(m);
                                setBodyDefaultDate(m.measured_date);
                                setBodyFormOpen(true);
                              }}
                              className="hover:bg-[#f2f9f7] cursor-pointer transition-colors"
                              title="클릭하여 편집 또는 삭제"
                            >
                              <td className="py-3 px-3.5 font-mono whitespace-nowrap">
                                <span className="font-extrabold text-slate-800">
                                  {m.measured_date}
                                </span>
                                {m.measured_time && (
                                  <span className="text-slate-400 ml-1.5">
                                    {formatTimeShort(m.measured_time)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${
                                    MEASURE_TYPE_BADGE[m.measure_type]
                                  }`}
                                >
                                  {m.measure_type}
                                </span>
                                {m.measure_condition && (
                                  <span className="ml-1.5 text-[11px] font-bold text-slate-500">
                                    {m.measure_condition}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-black text-sm text-teal-900">
                                {m.weight_kg !== null
                                  ? m.weight_kg.toFixed(2)
                                  : '-'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                                {m.skeletal_muscle_kg !== null
                                  ? `${m.skeletal_muscle_kg.toFixed(2)}kg`
                                  : '-'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-700">
                                {m.body_fat_kg !== null
                                  ? `${m.body_fat_kg.toFixed(2)}kg`
                                  : '-'}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-indigo-700">
                                {m.body_fat_pct !== null
                                  ? `${m.body_fat_pct.toFixed(1)}%`
                                  : '-'}
                              </td>
                              <td className="py-3 px-3 text-center font-mono font-extrabold text-slate-700">
                                {m.inbody_score !== null ? m.inbody_score : '-'}
                              </td>
                              <td className="py-3 px-3 text-slate-600 max-w-[260px] truncate">
                                {m.memo || (
                                  <span className="text-slate-300">-</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : (
              /* =========================================================
               * TAB 3: 날짜별 통합 관찰 (v_health_tracking_daily)
               * ========================================================= */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-500">
                    체중 변화(30일 이동평균 대비 편차)와 그날 발생한 증상을 같은 날짜 행에서 비교 관찰합니다.
                  </p>
                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-rose-700 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-[#d6e4e1]">
                    <input
                      type="checkbox"
                      checked={dailyOnlyWithSymptoms}
                      onChange={(e) =>
                        setDailyOnlyWithSymptoms(e.target.checked)
                      }
                      className="w-3.5 h-3.5 accent-rose-600"
                    />
                    증상 발생일만 보기
                  </label>
                </div>

                <section className="bg-white rounded-2xl border border-[#d6e4e1] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse min-w-[820px] text-xs">
                      <thead>
                        <tr className="bg-[#edf5f3] border-b border-[#d4e3e0] text-teal-950">
                          <th className="py-3 px-3.5 text-left font-black w-32">
                            날짜
                          </th>
                          <th className="py-3 px-3 text-right font-black w-28">
                            일평균 체중
                          </th>
                          <th className="py-3 px-3 text-right font-black w-24">
                            기상직후
                          </th>
                          <th className="py-3 px-3 text-right font-black w-28">
                            7일 / 30일선
                          </th>
                          <th className="py-3 px-3 text-right font-black w-24">
                            30일선 대비
                          </th>
                          <th className="py-3 px-3 text-center font-black w-20">
                            증상 수
                          </th>
                          <th className="py-3 px-3 text-left font-black">
                            발생 증상 요약
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#e8f1ef]">
                        {filteredDaily.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="py-16 text-center text-sm font-bold text-slate-400"
                            >
                              통합 관찰할 기록이 없습니다.
                            </td>
                          </tr>
                        ) : (
                          filteredDaily.map((d) => {
                            const maxSevMeta = d.max_severity
                              ? SEVERITY_META[d.max_severity]
                              : null;
                            return (
                              <tr
                                key={d.record_date}
                                className="hover:bg-[#f4faf8] align-top"
                              >
                                <td className="py-3 px-3.5 font-mono font-extrabold text-slate-800 whitespace-nowrap">
                                  {d.record_date}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-black text-teal-900">
                                  {d.avg_weight_kg !== null
                                    ? `${d.avg_weight_kg.toFixed(2)}kg`
                                    : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono text-slate-600">
                                  {d.morning_weight_kg !== null
                                    ? `${d.morning_weight_kg.toFixed(2)}`
                                    : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono text-[11px] text-slate-500">
                                  {d.ma_7d_kg !== null
                                    ? d.ma_7d_kg.toFixed(1)
                                    : '-'}
                                  {' / '}
                                  {d.ma_30d_kg !== null
                                    ? d.ma_30d_kg.toFixed(1)
                                    : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-bold">
                                  {d.diff_from_ma_30d_kg !== null ? (
                                    <span
                                      className={`inline-flex items-center gap-0.5 ${
                                        d.diff_from_ma_30d_kg < 0
                                          ? 'text-teal-700'
                                          : d.diff_from_ma_30d_kg > 0
                                          ? 'text-rose-600'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {d.diff_from_ma_30d_kg < 0 && (
                                        <TrendingDown className="w-3 h-3" />
                                      )}
                                      {d.diff_from_ma_30d_kg > 0 && (
                                        <TrendingUp className="w-3 h-3" />
                                      )}
                                      {formatSignedKg(d.diff_from_ma_30d_kg)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">-</span>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-center">
                                  {d.symptom_count > 0 ? (
                                    <span
                                      className={`px-2 py-0.5 rounded-full font-mono font-extrabold border ${
                                        maxSevMeta
                                          ? maxSevMeta.badgeClass
                                          : 'bg-rose-50 text-rose-700 border-rose-200'
                                      }`}
                                    >
                                      {d.symptom_count}건
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">-</span>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-slate-700 leading-relaxed">
                                  {d.symptom_summary || (
                                    <span className="text-slate-300">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 1. 증상 상세 보기 모달 */}
      {activeDetailSymptom && (
        <SymptomDetailModal
          symptom={activeDetailSymptom}
          onClose={() => setDetailSymptomId(null)}
          onEdit={(item) => {
            setDetailSymptomId(null);
            setEditingSymptom(item);
            setSymptomDefaultDate(item.symptom_date);
            setSymptomFormOpen(true);
          }}
          onQuickStatusUpdate={handleQuickSymptomStatus}
        />
      )}

      {/* 2. 증상 등록 / 편집 / 삭제 모달 */}
      {symptomFormOpen && (
        <SymptomFormModal
          initialSymptom={editingSymptom}
          defaultDate={symptomDefaultDate}
          suggestions={symptomSuggestions}
          onClose={() => {
            setSymptomFormOpen(false);
            setEditingSymptom(null);
          }}
          onSaved={(msg) => {
            setSymptomFormOpen(false);
            setEditingSymptom(null);
            setToastMsg(msg);
            fetchAllHealthData();
          }}
        />
      )}

      {/* 3. 체중 / 인바디 등록 / 편집 / 삭제 모달 */}
      {bodyFormOpen && (
        <BodyMetricFormModal
          initialMetric={editingMetric}
          defaultDate={bodyDefaultDate}
          latestWeightKg={latestTrend?.avg_weight_kg ?? null}
          onClose={() => {
            setBodyFormOpen(false);
            setEditingMetric(null);
          }}
          onSaved={(msg) => {
            setBodyFormOpen(false);
            setEditingMetric(null);
            setToastMsg(msg);
            fetchAllHealthData();
          }}
        />
      )}
    </main>
  );
}