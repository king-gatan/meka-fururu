'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Dumbbell,
  ExternalLink,
  ImageOff,
  Trophy,
  Tag,
  Activity,
} from 'lucide-react';
import {
  type ExerciseItem,
  type WorkoutLogDetailRow,
  BODY_PART_BADGE_CLASS,
  getExerciseImageUrl,
  formatCleanNumber,
  formatPrimaryMetric,
} from '@/lib/workoutTypes';

type Props = {
  exercise: ExerciseItem;
  allLogs: WorkoutLogDetailRow[];
  onClose: () => void;
};

export default function ExerciseDetailModal({
  exercise,
  allLogs,
  onClose,
}: Props) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [exercise.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const exerciseLogs = useMemo(
    () => allLogs.filter((l) => l.exercise_id === exercise.id),
    [allLogs, exercise.id]
  );

  const prStats = useMemo(() => {
    let maxWeight = 0;
    let maxVolume = 0;
    let maxDistance = 0;
    let totalSessions = exerciseLogs.length;

    exerciseLogs.forEach((l) => {
      if (l.max_weight_kg && l.max_weight_kg > maxWeight) {
        maxWeight = l.max_weight_kg;
      }
      if (l.total_volume_kg && l.total_volume_kg > maxVolume) {
        maxVolume = l.total_volume_kg;
      }
      if (l.distance_km && l.distance_km > maxDistance) {
        maxDistance = l.distance_km;
      }
    });

    return { maxWeight, maxVolume, maxDistance, totalSessions };
  }, [exerciseLogs]);

  const imgUrl = getExerciseImageUrl(exercise.id);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-extrabold">
                {exercise.exercise_type}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold border ${
                  BODY_PART_BADGE_CLASS[exercise.body_part_major]
                }`}
              >
                {exercise.body_part_major}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-bold">
                {exercise.equipment}
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 text-[11px] font-bold">
                측정: {exercise.tracking_type}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black truncate flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-cyan-200 shrink-0" />
              <span>{exercise.name}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5 bg-[#f9fafb]">
          {/* 상단 2단: 좌측 종목 이미지 / 우측 세부 부위·메모·참고 링크 */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center min-h-[210px]">
              {!imgError ? (
                <img
                  src={imgUrl}
                  alt={exercise.name}
                  onError={() => setImgError(true)}
                  className="w-full h-auto max-h-[280px] object-contain"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 gap-1.5 p-6 text-center">
                  <ImageOff className="w-8 h-8 opacity-50" />
                  <span className="text-xs font-bold">등록된 종목 이미지가 없습니다</span>
                  <span className="text-[10px] font-mono opacity-75 break-all">
                    meka-fururu/exercise/{exercise.id}.jpg
                  </span>
                </div>
              )}
            </div>

            <div className="md:col-span-7 space-y-3.5">
              {/* 세부 타겟 부위 */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-extrabold text-slate-500 mb-1.5">
                  세부 타겟 부위 (소분류)
                </div>
                {exercise.body_part_minor.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {exercise.body_part_minor.map((m) => (
                      <span
                        key={m}
                        className="px-2.5 py-0.5 rounded-lg bg-[#eef5f7] text-[#1b4d5c] text-xs font-extrabold"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs italic text-slate-400">미등록</span>
                )}
              </div>

              {/* 자세 팁 · 자극 포인트 메모 */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                  자세 팁 · 자극 포인트 · 주의사항
                </div>
                <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {exercise.memo?.trim() || (
                    <span className="text-xs italic text-slate-400">
                      등록된 메모가 없습니다.
                    </span>
                  )}
                </p>
              </div>

              {/* 태그 & 참고 영상 링크 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {exercise.tags.length > 0 && (
                    <>
                      <Tag className="w-3.5 h-3.5 text-slate-400" />
                      {exercise.tags.map((t) => (
                        <span
                          key={t}
                          className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700"
                        >
                          #{t}
                        </span>
                      ))}
                    </>
                  )}
                </div>

                {exercise.reference_url && (
                  <a
                    href={exercise.reference_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white text-xs font-extrabold shadow-xs transition-colors"
                  >
                    <span>참고 영상 보기</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* 역대 기록 PR 요약 카드 */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-3">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>종목 누적 · 최고 기록 (PR)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-slate-400">누적 수행</div>
                <div className="text-base font-black text-slate-900 mt-0.5">
                  {prStats.totalSessions}회
                </div>
              </div>
              <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-amber-700">최고 중량</div>
                <div className="text-base font-black text-amber-900 mt-0.5">
                  {prStats.maxWeight > 0 ? `${formatCleanNumber(prStats.maxWeight)}kg` : '-'}
                </div>
              </div>
              <div className="bg-sky-50/70 border border-sky-200/70 rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-sky-700">최대 1회 볼륨</div>
                <div className="text-base font-black text-sky-900 mt-0.5">
                  {prStats.maxVolume > 0 ? `${formatCleanNumber(prStats.maxVolume)}kg` : '-'}
                </div>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-emerald-700">최장 거리</div>
                <div className="text-base font-black text-emerald-900 mt-0.5">
                  {prStats.maxDistance > 0 ? `${formatCleanNumber(prStats.maxDistance)}km` : '-'}
                </div>
              </div>
            </div>
          </div>

          {/* 최근 수행 이력 */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-3">
              <Activity className="w-4 h-4 text-[#1b4d5c]" />
              <span>최근 수행 기록 (최대 10건)</span>
            </div>

            {exerciseLogs.length === 0 ? (
              <p className="text-xs italic text-slate-400 py-4 text-center">
                아직 이 종목의 수행 기록이 없습니다.
              </p>
            ) : (
              <div className="space-y-2">
                {exerciseLogs.slice(0, 10).map((log) => (
                  <div
                    key={log.log_id}
                    className="border border-slate-200/90 rounded-xl p-3 bg-slate-50/60 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-slate-800">
                          {log.workout_date}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-600">
                          {log.location_name || log.location_type}
                        </span>
                        {log.rpe && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                            RPE {log.rpe}
                          </span>
                        )}
                      </div>
                      <div className="font-extrabold text-[#1b4d5c]">
                        {formatPrimaryMetric(log)}
                        {log.max_weight_kg !== null && log.max_weight_kg > 0 && (
                          <span className="ml-2 text-slate-700">
                            · 최고 {formatCleanNumber(log.max_weight_kg)}kg
                          </span>
                        )}
                        {log.total_volume_kg !== null && log.total_volume_kg > 0 && (
                          <span className="ml-2 text-slate-500 font-bold">
                            (볼륨 {formatCleanNumber(log.total_volume_kg)}kg)
                          </span>
                        )}
                      </div>
                    </div>

                    {log.set_details.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {log.set_details.map((s, idx) => (
                          <span
                            key={idx}
                            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
                              s.is_warmup
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {s.is_warmup ? 'W' : `${s.set || idx + 1}S`}:{' '}
                            {s.weight_kg !== undefined ? `${s.weight_kg}kg` : ''}
                            {s.weight_kg !== undefined && s.reps !== undefined ? '×' : ''}
                            {s.reps !== undefined ? `${s.reps}회` : ''}
                            {s.duration_sec !== undefined ? `${s.duration_sec}초` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {log.log_memo?.trim() && (
                      <p className="text-xs text-slate-600 pt-0.5">{log.log_memo}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}