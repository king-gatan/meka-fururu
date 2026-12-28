'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Dumbbell,
  BarChart3,
  Search,
  Pencil,
  Loader2,
  AlertCircle,
  MapPin,
  Calendar,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import ExerciseDetailModal from '@/components/workout/ExerciseDetailModal';
import ExerciseManagerModal from '@/components/workout/ExerciseManagerModal';
import WorkoutFormModal from '@/components/workout/WorkoutFormModal';
import WorkoutStatsModal from '@/components/workout/WorkoutStatsModal';
import {
  type ExerciseItem,
  type WorkoutLogDetailRow,
  type BodyPartMajor,
  BODY_PART_MAJORS,
  BODY_PART_BADGE_CLASS,
  CONDITION_META,
  formatConditionText,
  formatCleanNumber,
  formatPrimaryMetric,
  getKoreanWeekday,
  normalizeExerciseRow,
  normalizeWorkoutDetailRow,
} from '@/lib/workoutTypes';

type WorkoutDateGroup = {
  date: string;
  weekday: string;
  logs: WorkoutLogDetailRow[];
  bodyParts: BodyPartMajor[];
  locations: string[];
  conditions: number[];
  totalSets: number;
  totalDistanceKm: number;
};

function buildChipTooltip(row: WorkoutLogDetailRow): string {
  const parts: string[] = [];
  if (row.set_details.length > 0) {
    const setsText = row.set_details
      .map((s) => {
        const prefix = s.is_warmup ? 'W ' : '';
        const w =
          s.weight_kg !== undefined
            ? `${formatCleanNumber(s.weight_kg)}kg`
            : '';
        const sep =
          s.weight_kg !== undefined && s.reps !== undefined ? '×' : '';
        const r = s.reps !== undefined ? `${s.reps}회` : '';
        const d = s.duration_sec !== undefined ? `${s.duration_sec}초` : '';
        return `${prefix}${w}${sep}${r}${d}`;
      })
      .join(', ');
    parts.push(`세트: ${setsText}`);
  }
  if (row.log_memo?.trim()) {
    parts.push(`메모: ${row.log_memo.trim()}`);
  }
  parts.push('클릭하여 종목 상세·PR 보기');
  return parts.join('\n');
}

export default function WorkoutPage() {
  const [todayStr, setTodayStr] = useState('');
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [logs, setLogs] = useState<WorkoutLogDetailRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 부위 필터 & 통합 검색
  const [partFilter, setPartFilter] = useState<BodyPartMajor | 'ALL'>('ALL');
  const [searchInput, setSearchInput] = useState('');

  // 모달 상태
  const [workoutFormOpen, setWorkoutFormOpen] = useState(false);
  const [formDefaultDate, setFormDefaultDate] = useState<string>('');
  const [editLogId, setEditLogId] = useState<string | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [detailExerciseId, setDetailExerciseId] = useState<string | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [exRes, logRes] = await Promise.all([
      supabase
        .from('exercises')
        .select('*')
        .is('deleted_at', null)
        .order('body_part_major', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('v_workout_log_details')
        .select('*')
        .order('workout_date', { ascending: false })
        .order('sort_order', { ascending: true }),
    ]);

    if (exRes.error) {
      setErrorMsg(`운동 종목 불러오기 실패: ${exRes.error.message}`);
    } else {
      setExercises(
        (exRes.data || []).map((row) =>
          normalizeExerciseRow(row as Record<string, unknown>)
        )
      );
    }

    if (logRes.error) {
      setErrorMsg(`운동 기록 불러오기 실패: ${logRes.error.message}`);
    } else {
      setLogs(
        (logRes.data || []).map((row) =>
          normalizeWorkoutDetailRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const filteredLogs = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return logs.filter((row) => {
      if (partFilter !== 'ALL' && row.body_part_major !== partFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.workout_date.includes(q) ||
        row.exercise_name.toLowerCase().includes(q) ||
        row.body_part_major.toLowerCase().includes(q) ||
        row.location_type.toLowerCase().includes(q) ||
        (row.location_name || '').toLowerCase().includes(q) ||
        (row.log_memo || '').toLowerCase().includes(q)
      );
    });
  }, [logs, partFilter, searchInput]);

  // 운동 일시(날짜) 1개당 모든 운동 종목을 하나의 그룹으로 묶기
  const groupedByDate = useMemo<WorkoutDateGroup[]>(() => {
    const map = new Map<string, WorkoutLogDetailRow[]>();

    for (const row of filteredLogs) {
      const list = map.get(row.workout_date) || [];
      list.push(row);
      map.set(row.workout_date, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, dayLogs]) => {
        const bodyPartSet = new Set<BodyPartMajor>();
        const locationSet = new Set<string>();
        const conditionSet = new Set<number>();
        let totalSets = 0;
        let totalDistanceKm = 0;

        dayLogs.forEach((row) => {
          bodyPartSet.add(row.body_part_major);
          const locLabel = row.location_name?.trim()
            ? `${row.location_type} · ${row.location_name.trim()}`
            : row.location_type;
          locationSet.add(locLabel);
          if (row.condition_rating) {
            conditionSet.add(row.condition_rating);
          }
          totalSets += row.set_count || 0;
          totalDistanceKm += row.distance_km || 0;
        });

        return {
          date,
          weekday: getKoreanWeekday(date),
          logs: dayLogs,
          bodyParts: Array.from(bodyPartSet),
          locations: Array.from(locationSet),
          conditions: Array.from(conditionSet),
          totalSets,
          totalDistanceKm,
        };
      });
  }, [filteredLogs]);

  const totalUniqueDates = useMemo(
    () => new Set(logs.map((l) => l.workout_date)).size,
    [logs]
  );

  const openAddModal = (dateOverride?: string) => {
    setEditLogId(null);
    setFormDefaultDate(dateOverride || todayStr);
    setWorkoutFormOpen(true);
  };

  const activeDetailExercise = detailExerciseId
    ? exerciseMap.get(detailExerciseId) || null
    : null;

  return (
    <main className="min-h-screen bg-[#f4f6f8] px-4 sm:px-8 py-7">
      <div className="max-w-[1220px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center justify-center gap-2.5">
            <MechaOwlIcon className="w-8 h-8" />
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              운동 기록
            </h1>
          </div>

          <div className="justify-self-end text-xs font-extrabold text-slate-500">
            {groupedByDate.length}일 · {filteredLogs.length}종목
            {filteredLogs.length !== logs.length &&
              ` / 전체 ${totalUniqueDates}일`}
          </div>
        </header>

        {/* 상단 컨트롤 바: 좌측 3개 핵심 버튼 / 우측 부위 필터 + 검색창 */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 운동 기록 추가
            </button>

            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Dumbbell className="w-4 h-4" /> 운동 종목 관리
            </button>

            <button
              type="button"
              onClick={() => setStatsOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
            >
              <BarChart3 className="w-4 h-4" /> 운동 기록 통계
            </button>
          </div>

          {/* 우측 보조 필터: 부위 드롭다운 + 검색창 */}
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <select
              value={partFilter}
              onChange={(e) =>
                setPartFilter(e.target.value as BodyPartMajor | 'ALL')
              }
              className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-slate-700 cursor-pointer"
            >
              <option value="ALL">전체 부위</option>
              {BODY_PART_MAJORS.map((part) => (
                <option key={part} value={part}>
                  {part}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:flex-none sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="날짜, 종목명, 장소, 메모 검색..."
                className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-7 py-2 text-xs font-semibold text-slate-800 focus:border-[#1b4d5c] outline-none"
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
          <div className="mb-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2 rounded-xl">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              닫기
            </button>
          </div>
        )}

        {/* 운동 일시별 컴팩트 카드 리스트 */}
        {isLoading ? (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm py-20 text-center text-sm font-bold text-[#1b4d5c]">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" /> 운동 기록을 불러오는 중...
            </span>
          </section>
        ) : groupedByDate.length === 0 ? (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm py-20 px-4 text-center text-sm font-bold text-slate-400">
            {logs.length === 0
              ? '등록된 운동 기록이 없습니다. [운동 종목 관리]에서 종목을 등록한 뒤 [운동 기록 추가]를 눌러보세요.'
              : '검색 조건에 일치하는 운동 기록이 없습니다.'}
          </section>
        ) : (
          <div className="space-y-3">
            {groupedByDate.map((group) => {
              const isToday = group.date === todayStr;

              return (
                <article
                  key={group.date}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
                >
                  {/* 일자 상단 바 */}
                  <div className="bg-[#eef4f6] border-b border-slate-200 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-sm sm:text-base font-black text-[#1b4d5c]">
                        <Calendar className="w-4 h-4 shrink-0" />
                        {group.date}
                        {group.weekday && (
                          <span className="font-sans text-xs font-extrabold text-slate-600">
                            ({group.weekday})
                          </span>
                        )}
                      </span>

                      {isToday && (
                        <span className="px-2 py-0.5 rounded-full bg-[#1b4d5c] text-white text-[10px] font-black">
                          TODAY
                        </span>
                      )}

                      {/* 당일 수행 부위(대분류) */}
                      <div className="flex flex-wrap items-center gap-1">
                        {group.bodyParts.map((part) => (
                          <span
                            key={part}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${BODY_PART_BADGE_CLASS[part]}`}
                          >
                            {part}
                          </span>
                        ))}
                      </div>

                      {/* 당일 운동 장소 */}
                      {group.locations.map((loc) => (
                        <span
                          key={loc}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700"
                        >
                          <MapPin className="w-3 h-3 text-[#1b4d5c]" />
                          {loc}
                        </span>
                      ))}

                      {/* 당일 컨디션 */}
                      {group.conditions.map((rating) => {
                        const condMeta = CONDITION_META[rating];
                        if (!condMeta) return null;
                        return (
                          <span
                            key={rating}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${condMeta.badgeClass}`}
                          >
                            컨디션 {formatConditionText(rating)}
                          </span>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-slate-600">
                        <span>{group.logs.length}종목</span>
                        {group.totalSets > 0 && (
                          <span className="text-[#1b4d5c]">
                            · {group.totalSets}세트
                          </span>
                        )}
                        {group.totalDistanceKm > 0 && (
                          <span className="text-emerald-700">
                            · {formatCleanNumber(group.totalDistanceKm)}km
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openAddModal(group.date)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-[#1b4d5c] hover:text-white border border-slate-300 hover:border-[#1b4d5c] text-[#1b4d5c] text-[11px] font-extrabold transition-colors cursor-pointer"
                        title={`${group.date}에 운동 종목 추가`}
                      >
                        <Plus className="w-3 h-3" /> 이 날 추가
                      </button>
                    </div>
                  </div>

                  {/* 본문: 부위 뱃지 + 운동 종목 (세트/거리) 1~2줄 컴팩트 칩 나열 */}
                  <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2">
                    {group.logs.map((row) => {
                      const metric = formatPrimaryMetric(row);

                      return (
                        <div
                          key={row.log_id}
                          className="group inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1.5 rounded-xl bg-[#f8fafb] hover:bg-[#eef5f7] border border-slate-200 hover:border-[#1b4d5c]/40 transition-colors"
                          title={buildChipTooltip(row)}
                        >
                          <button
                            type="button"
                            onClick={() => setDetailExerciseId(row.exercise_id)}
                            className="inline-flex items-center gap-1.5 text-left cursor-pointer"
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold border leading-none shrink-0 ${
                                BODY_PART_BADGE_CLASS[row.body_part_major]
                              }`}
                            >
                              {row.body_part_major}
                            </span>

                            <span className="inline-flex items-baseline gap-1">
                              <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 group-hover:text-[#1b4d5c] group-hover:underline">
                                {row.exercise_name}
                              </span>
                              {metric !== '-' && (
                                <span className="text-xs font-bold text-[#1b4d5c]">
                                  ({metric})
                                </span>
                              )}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditLogId(row.log_id);
                              setFormDefaultDate(row.workout_date);
                              setWorkoutFormOpen(true);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#1b4d5c] transition-colors cursor-pointer"
                            title={`${row.exercise_name} 기록 편집`}
                            aria-label={`${row.exercise_name} 기록 편집`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
          Tip: 종목을 클릭하면 종목 이미지·자세 팁·역대 PR 모달이 열리고, 각 종목 우측 연필 아이콘으로 해당 기록을 편집·삭제할 수 있습니다.
        </p>
      </div>

      {/* 1. 운동 기록 추가 / 편집 모달 */}
      {workoutFormOpen && (
        <WorkoutFormModal
          exercises={exercises}
          todayStr={todayStr}
          defaultDate={formDefaultDate || todayStr}
          editLogId={editLogId}
          onClose={() => {
            setWorkoutFormOpen(false);
            setEditLogId(null);
            setFormDefaultDate('');
          }}
          onSaved={(msg) => {
            setWorkoutFormOpen(false);
            setEditLogId(null);
            setFormDefaultDate('');
            setToastMsg(msg);
            fetchAll();
          }}
          onOpenExerciseManager={() => setManagerOpen(true)}
        />
      )}

      {/* 2. 운동 종목 관리 모달 */}
      {managerOpen && (
        <ExerciseManagerModal
          exercises={exercises}
          onClose={() => setManagerOpen(false)}
          onChanged={(msg) => {
            setToastMsg(msg);
            fetchAll();
          }}
        />
      )}

      {/* 3. 운동 기록 통계 모달 (주간 / 월간) */}
      {statsOpen && (
        <WorkoutStatsModal
          allLogs={logs}
          todayStr={todayStr}
          onClose={() => setStatsOpen(false)}
        />
      )}

      {/* 4. 운동 종목 상세 모달 (이미지 + PR + 최근 기록) */}
      {activeDetailExercise && (
        <ExerciseDetailModal
          exercise={activeDetailExercise}
          allLogs={logs}
          onClose={() => setDetailExerciseId(null)}
        />
      )}
    </main>
  );
}