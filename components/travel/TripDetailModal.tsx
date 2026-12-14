'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Pencil,
  Plane,
  MapPin,
  Wallet,
  FileText,
  Star,
  ExternalLink,
  Users,
  Calendar,
  Tag,
  Loader2,
  ImageOff,
  Compass,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import TripSpotsSection from '@/components/travel/TripSpotsSection';
import TripExpensesSection from '@/components/travel/TripExpensesSection';
import {
  type TripSummaryItem,
  type TripSpotItem,
  type TripExpenseItem,
  TRIP_STATUS_META,
  getTripCoverStorageUrl,
  formatTripDuration,
  formatKrw,
  formatKstDateTime,
  normalizeTripSpotRow,
  normalizeTripExpenseRow,
} from '@/lib/travelTypes';

type Props = {
  trip: TripSummaryItem;
  onClose: () => void;
  onEditTrip: (trip: TripSummaryItem) => void;
  onTripDataChanged: (msg: string) => void;
};

type DetailTab = 'overview' | 'spots' | 'expenses';

export default function TripDetailModal({
  trip,
  onClose,
  onEditTrip,
  onTripDataChanged,
}: Props) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [spots, setSpots] = useState<TripSpotItem[]>([]);
  const [expenses, setExpenses] = useState<TripExpenseItem[]>([]);
  const [isLoadingSub, setIsLoadingSub] = useState(true);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [trip.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fetchSubRecords = useCallback(async () => {
    setIsLoadingSub(true);

    const [spotsRes, expRes] = await Promise.all([
      supabase
        .from('trip_spots')
        .select('*')
        .eq('trip_id', trip.id)
        .is('deleted_at', null)
        .order('visit_date', { ascending: true })
        .order('visit_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('trip_expenses')
        .select('*')
        .eq('trip_id', trip.id)
        .is('deleted_at', null)
        .order('expense_date', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    if (!spotsRes.error) {
      setSpots(
        (spotsRes.data || []).map((row) =>
          normalizeTripSpotRow(row as Record<string, unknown>)
        )
      );
    }

    if (!expRes.error) {
      setExpenses(
        (expRes.data || []).map((row) =>
          normalizeTripExpenseRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoadingSub(false);
  }, [trip.id]);

  useEffect(() => {
    fetchSubRecords();
  }, [fetchSubRecords]);

  const handleSubChanged = (msg: string) => {
    fetchSubRecords();
    onTripDataChanged(msg);
  };

  const statusMeta = TRIP_STATUS_META[trip.status];
  const coverUrl = getTripCoverStorageUrl(trip.id);
  const flightCode = `MF-${trip.id.slice(0, 4).toUpperCase()}`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#f7fafd] w-full max-w-[940px] max-h-[92vh] rounded-2xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden"
      >
        {/* 보딩패스 상단 헤더 */}
        <div className="bg-gradient-to-r from-[#0c233a] via-[#133b5c] to-[#1a5683] text-white px-5 sm:px-6 py-4 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="font-mono text-[10px] tracking-[0.22em] font-black px-2 py-0.5 rounded bg-white/15 text-sky-200">
                  BOARDING PASS · {flightCode}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                >
                  {trip.status} ({statusMeta.code})
                </span>
                <span className="font-mono text-xs font-bold text-sky-100">
                  {trip.start_date} ~ {trip.end_date} (
                  {formatTripDuration(trip.nights, trip.days)})
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-black truncate flex items-center gap-2">
                <Plane className="w-5 h-5 text-sky-300 shrink-0" />
                <span>{trip.title}</span>
              </h2>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sky-100/90 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-sky-300" />
                  {trip.countries.join(' · ')}
                  {trip.regions.length > 0 && ` (${trip.regions.join(', ')})`}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-sky-300" />
                  {trip.travel_group} · {trip.headcount}명
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onEditTrip(trip)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" /> 여정 편집
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 보딩패스 절취선 + 내부 3탭 스위처 */}
          <div className="mt-4 pt-3 border-t border-dashed border-white/25 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-black/25 p-1 gap-1">
              {(
                [
                  {
                    key: 'overview',
                    label: '개요 · 회고',
                    icon: FileText,
                    count: null,
                  },
                  {
                    key: 'spots',
                    label: '방문 스팟',
                    icon: MapPin,
                    count: spots.length,
                  },
                  {
                    key: 'expenses',
                    label: '여행 지출',
                    icon: Wallet,
                    count: expenses.length,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-[#0f2942] shadow-xs'
                        : 'text-sky-100 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                          active
                            ? 'bg-sky-100 text-[#0f2942]'
                            : 'bg-white/15 text-sky-100'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {trip.album_url && (
              <a
                href={trip.album_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/30 text-xs font-extrabold text-sky-100 transition-colors"
              >
                사진 앨범 열기 <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* 본문 영역 */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6">
          {/* ===================================================
           * TAB 1: 개요 · 회고
           * =================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* 상단 2단: Storage 대표 이미지 + 여정 핵심 정보 */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* 좌측: Supabase Storage 대표 이미지 (meka-fururu/trips/{id}.jpg) */}
                <div className="md:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center min-h-[220px]">
                  {!imgError ? (
                    <img
                      src={coverUrl}
                      alt={trip.title}
                      onError={() => setImgError(true)}
                      className="w-full h-auto max-h-[300px] object-contain"
                    />
                  ) : (
                    <div className="w-full p-6 text-center bg-gradient-to-br from-[#0f2942] to-[#1e5f8c] text-white flex flex-col items-center justify-center gap-2 min-h-[220px]">
                      <Plane className="w-9 h-9 text-sky-300 opacity-85" />
                      <div className="font-mono text-xs tracking-[0.2em] text-sky-200">
                        {trip.countries.join(' / ')}
                      </div>
                      <div className="text-sm font-black">{trip.title}</div>
                      <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono text-sky-200/80 bg-black/20 px-2 py-0.5 rounded">
                        <ImageOff className="w-3 h-3" />
                        meka-fururu/trips/{trip.id.slice(0, 8)}...jpg
                      </div>
                    </div>
                  )}
                </div>

                {/* 우측: 여정 스탯 + 상세 메타 */}
                <div className="md:col-span-7 space-y-3.5">
                  {/* 핵심 KPI 3종 */}
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold text-slate-400">
                        만족도
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-0.5">
                        {trip.rating ? (
                          [1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3.5 h-3.5 ${
                                n <= trip.rating!
                                  ? 'text-amber-500 fill-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))
                        ) : (
                          <span className="text-xs font-bold text-slate-300">
                            미평가
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold text-slate-400">
                        총 여행 경비
                      </div>
                      <div className="text-sm sm:text-base font-black text-[#0f2942] mt-0.5">
                        {formatKrw(trip.total_expense_krw)}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        일평균 {formatKrw(trip.daily_avg_expense_krw)}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold text-slate-400">
                        방문 스팟
                      </div>
                      <div className="text-sm sm:text-base font-black text-[#0284c7] mt-0.5">
                        {trip.place_count + trip.dining_count + trip.lodging_count}곳
                      </div>
                      <div className="text-[10px] font-bold text-slate-400">
                        장소 {trip.place_count} · 식도락 {trip.dining_count} · 숙소{' '}
                        {trip.lodging_count}
                      </div>
                    </div>
                  </div>

                  {/* 상세 여정 표 */}
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                    <div className="grid grid-cols-[100px_1fr] px-3.5 py-2.5">
                      <span className="font-extrabold text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#0284c7]" /> 기간
                      </span>
                      <span className="font-mono font-bold text-slate-800">
                        {trip.start_date} ~ {trip.end_date} (
                        {formatTripDuration(trip.nights, trip.days)})
                      </span>
                    </div>

                    <div className="grid grid-cols-[100px_1fr] px-3.5 py-2.5">
                      <span className="font-extrabold text-slate-500 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#0284c7]" /> 동행
                      </span>
                      <span className="font-bold text-slate-800">
                        {trip.travel_group} ({trip.headcount}명)
                        {trip.companions.length > 0 &&
                          ` — ${trip.companions.join(', ')}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-[100px_1fr] px-3.5 py-2.5">
                      <span className="font-extrabold text-slate-500 flex items-center gap-1">
                        <Compass className="w-3.5 h-3.5 text-[#0284c7]" /> 목적
                      </span>
                      <span className="font-semibold text-slate-800">
                        {trip.purpose || '미기재'}
                      </span>
                    </div>

                    <div className="grid grid-cols-[100px_1fr] px-3.5 py-2.5 items-center">
                      <span className="font-extrabold text-slate-500 flex items-center gap-1">
                        <Plane className="w-3.5 h-3.5 text-[#0284c7]" /> 이동수단
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {trip.transportation.length > 0 ? (
                          trip.transportation.map((tr) => (
                            <span
                              key={tr}
                              className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#0f2942] text-[11px] font-extrabold"
                            >
                              {tr}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400">미기재</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 여행 총평 · 회고 */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2">
                <div className="text-xs font-black text-[#0f2942] pb-2 border-b border-dashed border-slate-200">
                  여행 총평 · 회고 (FLIGHT REVIEW)
                </div>
                {trip.comment?.trim() ? (
                  <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed break-words">
                    {trip.comment}
                  </p>
                ) : (
                  <p className="text-xs italic text-slate-400 py-2">
                    아직 작성된 여행 총평이 없습니다.
                  </p>
                )}
              </div>

              {/* 태그 & 작성/수정 시각 */}
              <div className="space-y-3">
                {trip.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-500 mr-1">
                      <Tag className="w-3 h-3" /> 태그:
                    </span>
                    {trip.tags.map((t) => (
                      <span
                        key={t}
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[#0f2942]"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex flex-wrap justify-between text-[11px] font-mono text-slate-400">
                  <span>CREATED: {formatKstDateTime(trip.created_at)}</span>
                  <span>UPDATED: {formatKstDateTime(trip.updated_at)}</span>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
           * TAB 2: 방문 스팟 (일자별 타임라인 + CRUD)
           * =================================================== */}
          {activeTab === 'spots' &&
            (isLoadingSub ? (
              <div className="py-16 flex items-center justify-center gap-2 text-sm font-bold text-[#0284c7]">
                <Loader2 className="w-5 h-5 animate-spin" /> 방문 스팟을 불러오는 중...
              </div>
            ) : (
              <TripSpotsSection
                trip={trip}
                spots={spots}
                onChanged={handleSubChanged}
              />
            ))}

          {/* ===================================================
           * TAB 3: 여행 지출 (집계 + CRUD)
           * =================================================== */}
          {activeTab === 'expenses' &&
            (isLoadingSub ? (
              <div className="py-16 flex items-center justify-center gap-2 text-sm font-bold text-[#0284c7]">
                <Loader2 className="w-5 h-5 animate-spin" /> 지출 내역을 불러오는 중...
              </div>
            ) : (
              <TripExpensesSection
                trip={trip}
                spots={spots}
                expenses={expenses}
                onChanged={handleSubChanged}
              />
            ))}
        </div>
      </div>
    </div>
  );
}