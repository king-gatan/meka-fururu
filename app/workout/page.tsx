'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Dumbbell,
  BarChart3,
  Search,
  FileEdit,
  Loader2,
  AlertCircle,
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
  normalizeExerciseRow,
  normalizeWorkoutDetailRow,
} from '@/lib/workoutTypes';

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
        row.exercise_name.toLowerCase().includes(q) ||
        row.body_part_major.toLowerCase().includes(q) ||
        row.location_type.toLowerCase().includes(q) ||
        (row.location_name || '').toLowerCase().includes(q) ||
        (row.log_memo || '').toLowerCase().includes(q)
      );
    });
  }, [logs, partFilter, searchInput]);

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
            총 {filteredLogs.length}건
            {filteredLogs.length !== logs.length && ` / 전체 ${logs.length}건`}
          </div>
        </header>

        {/* 상단 컨트롤 바: 좌측 3개 핵심 버튼 / 우측 부위 필터 + 검색창 */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditLogId(null);
                setWorkoutFormOpen(true);
              }}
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
                placeholder="종목명, 장소, 메모 검색..."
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

        {/* 메인 운동 기록 테이블 */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[820px] text-sm">
              <thead>
                <tr className="bg-[#1b4d5c] text-white text-xs tracking-wider">
                  <th className="py-3.5 px-4 font-extrabold w-32 text-center">
                    운동 일시
                  </th>
                  <th className="py-3.5 px-4 font-extrabold text-center">
                    운동 종목
                  </th>
                  <th className="py-3.5 px-4 font-extrabold w-32 text-center">
                    운동 부위
                    <div className="text-[10px] font-semibold text-white/75">
                      (대분류)
                    </div>
                  </th>
                  <th className="py-3.5 px-4 font-extrabold w-32 text-center">
                    운동 장소
                  </th>
                  <th className="py-3.5 px-4 font-extrabold w-40 text-center">
                    세트 횟수
                    <div className="text-[10px] font-semibold text-white/75">
                      / 이동 거리
                    </div>
                  </th>
                  <th className="py-3.5 px-4 font-extrabold w-28 text-center">
                    최고 중량
                  </th>
                  <th className="py-3.5 px-4 font-extrabold w-28 text-center">
                    컨디션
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
                      className="py-16 text-center text-sm font-bold text-[#1b4d5c]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" /> 운동 기록을 불러오는 중...
                      </span>
                    </td>
                  </tr>
                ) : filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-16 text-center text-sm font-bold text-slate-400"
                    >
                      {logs.length === 0
                        ? '등록된 운동 기록이 없습니다. [운동 종목 관리]에서 종목을 등록한 뒤 [운동 기록 추가]를 눌러보세요.'
                        : '검색 조건에 일치하는 운동 기록이 없습니다.'}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((row, idx) => {
                    const condMeta = row.condition_rating
                      ? CONDITION_META[row.condition_rating]
                      : null;

                    return (
                      <tr
                        key={row.log_id}
                        className={`transition-colors ${
                          idx % 2 === 1 ? 'bg-[#f8f9fa]' : 'bg-white'
                        } hover:bg-[#eef5f7]`}
                      >
                        {/* 운동 일시 */}
                        <td className="py-3.5 px-4 text-center font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                          {row.workout_date}
                        </td>

                        {/* 운동 종목 (더블 클릭 -> 종목 상세 모달) */}
                        <td
                          onDoubleClick={() => setDetailExerciseId(row.exercise_id)}
                          className="py-3.5 px-4 text-center cursor-pointer select-none group"
                          title="더블 클릭하여 종목 상세·이미지·PR 보기"
                        >
                          <div className="font-black text-slate-900 group-hover:text-[#1b4d5c] group-hover:underline">
                            {row.exercise_name}
                          </div>
                          {row.log_memo?.trim() && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[220px] mx-auto mt-0.5">
                              {row.log_memo}
                            </div>
                          )}
                        </td>

                        {/* 운동 부위 (대분류) */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                              BODY_PART_BADGE_CLASS[row.body_part_major]
                            }`}
                          >
                            {row.body_part_major}
                          </span>
                        </td>

                        {/* 운동 장소 */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="font-bold text-slate-800 text-xs sm:text-sm">
                            {row.location_type}
                          </div>
                          {row.location_name?.trim() && (
                            <div className="text-[10px] font-semibold text-slate-400">
                              {row.location_name}
                            </div>
                          )}
                        </td>

                        {/* 세트 횟수 / 이동 거리 */}
                        <td className="py-3.5 px-4 text-center font-extrabold text-slate-800 whitespace-nowrap">
                          {formatPrimaryMetric(row)}
                        </td>

                        {/* 최고 중량 */}
                        <td className="py-3.5 px-4 text-center font-mono font-extrabold text-[#1b4d5c] whitespace-nowrap">
                          {row.max_weight_kg !== null && row.max_weight_kg > 0 ? (
                            `${formatCleanNumber(row.max_weight_kg)}kg`
                          ) : (
                            <span className="text-slate-300 font-sans">-</span>
                          )}
                        </td>

                        {/* 컨디션 (1: 최악 ~ 5: 최상) */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {condMeta ? (
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${condMeta.badgeClass}`}
                            >
                              {formatConditionText(row.condition_rating)}
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>

                        {/* 행 끝 편집 버튼 */}
                        <td className="py-3.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setEditLogId(row.log_id);
                              setWorkoutFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1b4d5c] hover:bg-[#1b4d5c] hover:text-white text-slate-500 transition-colors cursor-pointer"
                            title="운동 기록 편집"
                            aria-label={`${row.exercise_name} 기록 편집`}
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
          Tip: 운동 종목 이름을 더블 클릭하면 종목 이미지·자세 팁·역대 PR 모달이 열리고, 우측 편집 버튼으로 기록을 수정·삭제할 수 있습니다.
        </p>
      </div>

      {/* 1. 운동 기록 추가 / 편집 모달 */}
      {workoutFormOpen && (
        <WorkoutFormModal
          exercises={exercises}
          todayStr={todayStr}
          editLogId={editLogId}
          onClose={() => {
            setWorkoutFormOpen(false);
            setEditLogId(null);
          }}
          onSaved={(msg) => {
            setWorkoutFormOpen(false);
            setEditLogId(null);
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