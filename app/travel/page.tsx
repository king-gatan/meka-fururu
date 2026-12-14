'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plane,
  PlaneTakeoff,
  Globe,
  Calendar,
  Wallet,
  Plus,
  Search,
  Star,
  FileEdit,
  Loader2,
  AlertCircle,
  MapPin,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import TripFormModal from '@/components/travel/TripFormModal';
import TripDetailModal from '@/components/travel/TripDetailModal';
import {
  type TripSummaryItem,
  type TripStatus,
  type TravelGroup,
  TRAVEL_GROUPS,
  TRIP_STATUS_META,
  formatTripDuration,
  formatKrw,
  normalizeTripSummaryRow,
} from '@/lib/travelTypes';

type StatusFilter = 'ALL' | TripStatus;
type ScopeFilter = 'ALL' | 'DOMESTIC' | 'OVERSEAS';
type SortMode = 'recent' | 'rating' | 'expense';

export default function TravelPage() {
  const [todayStr, setTodayStr] = useState('');
  const [trips, setTrips] = useState<TripSummaryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 · 정렬 · 검색
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL');
  const [groupFilter, setGroupFilter] = useState<TravelGroup | 'ALL'>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [searchInput, setSearchInput] = useState('');

  // 모달 상태
  const [detailTripId, setDetailTripId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<TripSummaryItem | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchTrips = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('v_trip_summary')
      .select('*')
      .order('start_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(`여행 기록 불러오기 실패: ${error.message}`);
    } else {
      setTrips(
        (data || []).map((row) =>
          normalizeTripSummaryRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchTrips();
  }, [fetchTrips]);

  // 상단 누적 비행 로그 요약 통계 (취소 여정은 일수/국가 집계에서 제외)
  const cumulativeStats = useMemo(() => {
    const activeTrips = trips.filter((t) => t.status !== '취소');
    const countrySet = new Set<string>();
    let totalDays = 0;
    let totalExpense = 0;

    activeTrips.forEach((t) => {
      totalDays += t.days;
      totalExpense += t.total_expense_krw;
      t.countries.forEach((c) => {
        if (c.trim()) countrySet.add(c.trim());
      });
    });

    return {
      totalTrips: activeTrips.length,
      countryCount: countrySet.size,
      totalDays,
      totalExpense,
    };
  }, [trips]);

  // 필터링 & 정렬
  const filteredTrips = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const matched = trips.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (groupFilter !== 'ALL' && t.travel_group !== groupFilter) return false;

      const isDomesticOnly =
        t.countries.length > 0 &&
        t.countries.every((c) => c === '국내' || c === '대한민국' || c === '한국');
      if (scopeFilter === 'DOMESTIC' && !isDomesticOnly) return false;
      if (scopeFilter === 'OVERSEAS' && isDomesticOnly) return false;

      if (!q) return true;
      const pool = [
        t.title,
        ...t.countries,
        ...t.regions,
        t.travel_group,
        ...t.companions,
        t.purpose || '',
        ...t.transportation,
        t.comment || '',
        ...t.tags,
      ];
      return pool.some((text) => text.toLowerCase().includes(q));
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'rating') {
        const ra = a.rating ?? -1;
        const rb = b.rating ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (sortMode === 'expense') {
        if (b.total_expense_krw !== a.total_expense_krw) {
          return b.total_expense_krw - a.total_expense_krw;
        }
      }
      if (b.start_date !== a.start_date) {
        return b.start_date.localeCompare(a.start_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [trips, statusFilter, scopeFilter, groupFilter, sortMode, searchInput]);

  const activeDetailTrip = useMemo(
    () => trips.find((t) => t.id === detailTripId) || null,
    [trips, detailTripId]
  );

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#eaf3fb] via-[#f4f8fc] to-[#f7f9fc] px-4 sm:px-8 py-7 text-slate-900">
      <div className="max-w-[1240px] mx-auto">
        {/* 상단 네비게이션 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-[#0f2942] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex flex-col items-center justify-center">
            <span className="font-mono text-[10px] tracking-[0.28em] font-black text-[#0284c7] uppercase">
              FLIGHT LOGBOOK
            </span>
            <div className="flex items-center gap-2">
              <Plane className="w-6 h-6 text-[#0f2942]" />
              <h1 className="text-2xl md:text-3xl font-black text-[#0f2942] tracking-tight">
                여행 기록
              </h1>
            </div>
          </div>

          <div className="justify-self-end">
            <button
              type="button"
              onClick={() => {
                setEditingTrip(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#0f2942] hover:bg-[#164e78] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 새 여정 등록
            </button>
          </div>
        </header>

        {/* 항공 대시보드 요약 카드 4종 */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <div className="bg-white/95 rounded-2xl border border-sky-200/80 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-extrabold text-slate-500">
                총 여행 횟수
              </div>
              <div className="text-2xl font-black text-[#0f2942] mt-0.5">
                {cumulativeStats.totalTrips}회
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0284c7] flex items-center justify-center">
              <PlaneTakeoff className="w-5 h-5" />
            </span>
          </div>

          <div className="bg-white/95 rounded-2xl border border-sky-200/80 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-extrabold text-slate-500">
                방문 국가 · 권역
              </div>
              <div className="text-2xl font-black text-[#0284c7] mt-0.5">
                {cumulativeStats.countryCount}곳
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0284c7] flex items-center justify-center">
              <Globe className="w-5 h-5" />
            </span>
          </div>

          <div className="bg-white/95 rounded-2xl border border-sky-200/80 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-extrabold text-slate-500">
                누적 여행 일수
              </div>
              <div className="text-2xl font-black text-indigo-700 mt-0.5">
                {cumulativeStats.totalDays}일
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </span>
          </div>

          <div className="bg-white/95 rounded-2xl border border-sky-200/80 p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-extrabold text-slate-500">
                누적 여행 경비
              </div>
              <div className="text-xl sm:text-2xl font-black text-emerald-700 mt-0.5">
                {formatKrw(cumulativeStats.totalExpense)}
              </div>
            </div>
            <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </span>
          </div>
        </section>

        {/* 상단 컨트롤 바: 상태 탭 · 국내/해외 · 그룹 · 정렬 · 검색 */}
        <div className="bg-white/95 rounded-2xl border border-slate-200 shadow-2xs p-3.5 mb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* 상태 필터 */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'ALL', label: `전체 (${trips.length})` },
                  { key: '완료', label: '완료' },
                  { key: '계획중', label: '계획중' },
                  { key: '진행중', label: '진행중' },
                  { key: '취소', label: '취소' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStatusFilter(item.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                    statusFilter === item.key
                      ? 'bg-[#0f2942] text-white border-[#0f2942]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* 국내 / 해외 스위치 */}
            <div className="inline-flex rounded-xl border border-slate-300 bg-slate-50 overflow-hidden text-xs font-extrabold">
              {(
                [
                  { key: 'ALL', label: '전체 권역' },
                  { key: 'DOMESTIC', label: '국내' },
                  { key: 'OVERSEAS', label: '해외' },
                ] as const
              ).map((sc, idx) => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => setScopeFilter(sc.key)}
                  className={`px-3 py-1.5 cursor-pointer transition-colors ${
                    idx > 0 ? 'border-l border-slate-300' : ''
                  } ${
                    scopeFilter === sc.key
                      ? 'bg-[#0284c7] text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={groupFilter}
                onChange={(e) =>
                  setGroupFilter(e.target.value as TravelGroup | 'ALL')
                }
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <option value="ALL">전체 동행 그룹</option>
                {TRAVEL_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <option value="recent">최근 출발순</option>
                <option value="rating">만족도 높은순</option>
                <option value="expense">총 경비 높은순</option>
              </select>
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="여행 제목, 국가, 지역, 동행자, 태그 검색..."
                className="w-full bg-slate-50 focus:bg-white border border-slate-300 rounded-xl pl-8 pr-7 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#0284c7] outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 에러 / 토스트 배너 */}
        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-[#0f2942] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer text-sky-300 hover:text-white ml-3 shrink-0"
            >
              닫기
            </button>
          </div>
        )}

        {/* 항공 운항 로그 테이블 */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[920px] text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#0f2942] to-[#164e78] text-white text-xs tracking-wider">
                  <th className="py-3.5 px-4 font-extrabold w-40 text-center">
                    출발 · 기간
                  </th>
                  <th className="py-3.5 px-4 font-extrabold text-left">
                    여정명 · 목적지
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-28 text-center">
                    동행
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-32 text-center">
                    방문 스팟
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-36 text-right">
                    총 경비
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-24 text-center">
                    상태
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-24 text-center">
                    만족도
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-14 text-center">
                    편집
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-16 text-center text-sm font-bold text-[#0284c7]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" /> 비행 로그를 불러오는 중...
                      </span>
                    </td>
                  </tr>
                ) : filteredTrips.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-16 text-center text-sm font-bold text-slate-400"
                    >
                      {trips.length === 0
                        ? '아직 기록된 여행이 없습니다. 우측 상단 [새 여정 등록] 버튼으로 첫 비행 로그를 남겨보세요.'
                        : '현재 조건과 일치하는 여행 기록이 없습니다.'}
                    </td>
                  </tr>
                ) : (
                  filteredTrips.map((trip, idx) => {
                    const statusMeta = TRIP_STATUS_META[trip.status];
                    const totalSpots =
                      trip.place_count + trip.dining_count + trip.lodging_count;

                    return (
                      <tr
                        key={trip.id}
                        onClick={() => setDetailTripId(trip.id)}
                        className={`cursor-pointer transition-colors ${
                          idx % 2 === 1 ? 'bg-[#f8fbfe]' : 'bg-white'
                        } hover:bg-sky-50/70`}
                      >
                        {/* 출발일 · 기간 */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="font-mono text-xs font-extrabold text-[#0f2942]">
                            {trip.start_date}
                          </div>
                          <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                            {formatTripDuration(trip.nights, trip.days)}
                          </div>
                        </td>

                        {/* 여정명 + 국가·지역 + 이동수단 */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-black text-slate-900 ${
                                trip.status === '취소'
                                  ? 'line-through text-slate-400'
                                  : ''
                              }`}
                            >
                              {trip.title}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[#0f2942] text-[11px] font-extrabold">
                              <MapPin className="w-3 h-3 text-[#0284c7]" />
                              {trip.countries.join(' · ')}
                              {trip.regions.length > 0 &&
                                ` (${trip.regions.join(', ')})`}
                            </span>

                            {trip.transportation.slice(0, 3).map((tr) => (
                              <span
                                key={tr}
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                              >
                                {tr}
                              </span>
                            ))}
                          </div>
                        </td>

                        {/* 동행 그룹 · 인원 */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <div className="text-xs font-extrabold text-slate-700">
                            {trip.travel_group}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-400">
                            {trip.headcount}명
                          </div>
                        </td>

                        {/* 스팟 집계 */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {totalSpots > 0 ? (
                            <div>
                              <div className="text-xs font-black text-[#0284c7]">
                                총 {totalSpots}곳
                              </div>
                              <div className="text-[10px] font-semibold text-slate-400">
                                장소 {trip.place_count} · 식 {trip.dining_count} · 숙{' '}
                                {trip.lodging_count}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-300">-</span>
                          )}
                        </td>

                        {/* 총 경비 & 일평균 */}
                        <td className="py-3.5 px-3 text-right font-mono whitespace-nowrap">
                          {trip.total_expense_krw > 0 ? (
                            <>
                              <div className="text-xs sm:text-sm font-black text-[#0f2942]">
                                {formatKrw(trip.total_expense_krw)}
                              </div>
                              <div className="text-[10px] font-bold text-slate-400">
                                일 {formatKrw(trip.daily_avg_expense_krw)}
                              </div>
                            </>
                          ) : (
                            <span className="text-xs text-slate-300">-</span>
                          )}
                        </td>

                        {/* 여정 상태 */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${statusMeta.badgeClass}`}
                          >
                            {trip.status}
                          </span>
                        </td>

                        {/* 만족도 */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {trip.rating ? (
                            <span className="inline-flex items-center gap-0.5 font-mono text-xs font-black text-amber-600">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              {trip.rating}.0
                            </span>
                          ) : (
                            <span className="text-xs text-slate-300">-</span>
                          )}
                        </td>

                        {/* 행 끝 편집 버튼 */}
                        <td
                          className="py-3.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTrip(trip);
                              setFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#0f2942] hover:bg-[#0f2942] hover:text-white text-slate-500 transition-colors cursor-pointer"
                            title="여정 편집"
                            aria-label={`${trip.title} 편집`}
                          >
                            <FileEdit className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
          Tip: 각 여정 행을 클릭하면 보딩패스 상세 모달이 열리며, 내부 탭에서 방문 스팟(일자별 타임라인)과 여행 지출을 바로 기록·집계할 수 있습니다.
        </p>
      </div>

      {/* 1. 보딩패스 3탭 상세 모달 (개요·회고 / 방문 스팟 / 여행 지출) */}
      {activeDetailTrip && (
        <TripDetailModal
          trip={activeDetailTrip}
          onClose={() => setDetailTripId(null)}
          onEditTrip={(target) => {
            setDetailTripId(null);
            setEditingTrip(target);
            setFormOpen(true);
          }}
          onTripDataChanged={(msg) => {
            setToastMsg(msg);
            fetchTrips();
          }}
        />
      )}

      {/* 2. 여행 여정 추가 / 편집 / 삭제 모달 */}
      {formOpen && (
        <TripFormModal
          initialTrip={editingTrip}
          todayStr={todayStr}
          onClose={() => {
            setFormOpen(false);
            setEditingTrip(null);
          }}
          onSaved={(savedId, msg) => {
            setFormOpen(false);
            setEditingTrip(null);
            setToastMsg(msg);
            fetchTrips();
            // 새로 만든 여행이면 바로 보딩패스 상세 모달을 열어 스팟/지출을 이어 입력 가능
            if (!editingTrip) {
              setDetailTripId(savedId);
            }
          }}
          onDeleted={(deletedId, msg) => {
            setFormOpen(false);
            setEditingTrip(null);
            if (detailTripId === deletedId) setDetailTripId(null);
            setToastMsg(msg);
            fetchTrips();
          }}
        />
      )}
    </main>
  );
}