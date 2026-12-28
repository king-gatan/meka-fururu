'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  Save,
  Copy,
  Loader2,
  AlertCircle,
  Dumbbell,
  Info,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ExerciseItem,
  type LocationType,
  type WorkoutSessionItem,
  type WorkoutLogItem,
  type WorkoutSetDetail,
  LOCATION_TYPES,
  CONDITION_META,
  sanitizeFourDigitDate,
  isValidFourDigitDate,
  formatCleanNumber,
  makeSafeDeletedAt,
} from '@/lib/workoutTypes';

type Props = {
  exercises: ExerciseItem[];
  todayStr: string;
  editLogId: string | null; // null이면 추가 모드, 값이 있으면 해당 log_id 편집 모드
  onClose: () => void;
  onSaved: (message: string) => void;
  onOpenExerciseManager: () => void;
};

type SetRowDraft = {
  weight_kg: string;
  reps: string;
  duration_sec: string;
  rest_sec: string;
  is_warmup: boolean;
};

type LogEntryDraft = {
  key: string;
  exercise_id: string;
  set_count: string;
  duration_per_set_min: string;
  total_duration_min: string;
  distance_km: string;
  sets: SetRowDraft[];
  rpe: string;
  memo: string;
};

function createEmptySetRow(): SetRowDraft {
  return {
    weight_kg: '',
    reps: '',
    duration_sec: '',
    rest_sec: '',
    is_warmup: false,
  };
}

function createEmptyEntry(defaultExerciseId: string): LogEntryDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    exercise_id: defaultExerciseId,
    set_count: '',
    duration_per_set_min: '',
    total_duration_min: '',
    distance_km: '',
    sets: [createEmptySetRow()],
    rpe: '',
    memo: '',
  };
}

export default function WorkoutFormModal({
  exercises,
  todayStr,
  editLogId,
  onClose,
  onSaved,
  onOpenExerciseManager,
}: Props) {
  const isEdit = Boolean(editLogId);

  const activeExercises = useMemo(
    () => exercises.filter((e) => e.is_active),
    [exercises]
  );

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  // 세션 상태
  const [loadedSession, setLoadedSession] = useState<WorkoutSessionItem | null>(
    null
  );
  const [loadedLog, setLoadedLog] = useState<WorkoutLogItem | null>(null);

  const [workoutDate, setWorkoutDate] = useState(todayStr);
  const [locationType, setLocationType] = useState<LocationType>('헬스장');
  const [locationName, setLocationName] = useState('');
  const [sessionDurationMin, setSessionDurationMin] = useState('');
  const [conditionRating, setConditionRating] = useState<number | null>(3);
  const [sessionMemo, setSessionMemo] = useState('');
  const [sessionTagsText, setSessionTagsText] = useState('');

  // 추가 모드 시 같은 날짜+장소 기존 세션 탐지 안내
  const [matchedExistingSession, setMatchedExistingSession] =
    useState<WorkoutSessionItem | null>(null);

  // 종목별 로그 드래프트 (편집 모드에서는 1개, 추가 모드에서는 다중 가능)
  const [entries, setEntries] = useState<LogEntryDraft[]>(() => [
    createEmptyEntry(activeExercises[0]?.id || exercises[0]?.id || ''),
  ]);

  const [isLoadingEdit, setIsLoadingEdit] = useState(isEdit);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 편집 모드 초기 데이터 로드
  useEffect(() => {
    if (!editLogId) return;
    let cancelled = false;

    const loadEditTarget = async () => {
      setIsLoadingEdit(true);
      setErrorMsg('');

      const { data: logRow, error: logErr } = await supabase
        .from('workout_logs')
        .select('*')
        .eq('id', editLogId)
        .single();

      if (cancelled) return;
      if (logErr || !logRow) {
        setErrorMsg(`기록 불러오기 실패: ${logErr?.message || '데이터 없음'}`);
        setIsLoadingEdit(false);
        return;
      }

      const log = logRow as unknown as WorkoutLogItem;
      const { data: sessRow, error: sessErr } = await supabase
        .from('workout_sessions')
        .select('*')
        .eq('id', log.session_id)
        .single();

      if (cancelled) return;
      if (sessErr || !sessRow) {
        setErrorMsg(`세션 정보 불러오기 실패: ${sessErr?.message || '데이터 없음'}`);
        setIsLoadingEdit(false);
        return;
      }

      const sess = sessRow as unknown as WorkoutSessionItem;
      setLoadedLog(log);
      setLoadedSession(sess);

      setWorkoutDate(sess.workout_date);
      setLocationType(sess.location_type);
      setLocationName(sess.location_name || '');
      setSessionDurationMin(
        sess.total_duration_min ? String(sess.total_duration_min) : ''
      );
      setConditionRating(sess.condition_rating);
      setSessionMemo(sess.memo || '');
      setSessionTagsText((sess.tags || []).join(', '));

      const rawSets = Array.isArray(log.set_details) ? log.set_details : [];
      const draftSets: SetRowDraft[] =
        rawSets.length > 0
          ? rawSets.map((s) => ({
              weight_kg: s.weight_kg !== undefined ? String(s.weight_kg) : '',
              reps: s.reps !== undefined ? String(s.reps) : '',
              duration_sec:
                s.duration_sec !== undefined ? String(s.duration_sec) : '',
              rest_sec: s.rest_sec !== undefined ? String(s.rest_sec) : '',
              is_warmup: Boolean(s.is_warmup),
            }))
          : [createEmptySetRow()];

      setEntries([
        {
          key: log.id,
          exercise_id: log.exercise_id,
          set_count: log.set_count !== null ? String(log.set_count) : '',
          duration_per_set_min:
            log.duration_per_set_min !== null
              ? String(log.duration_per_set_min)
              : '',
          total_duration_min:
            log.total_duration_min !== null
              ? String(log.total_duration_min)
              : '',
          distance_km: log.distance_km !== null ? String(log.distance_km) : '',
          sets: draftSets,
          rpe: log.rpe !== null ? String(log.rpe) : '',
          memo: log.memo || '',
        },
      ]);

      setIsLoadingEdit(false);
    };

    loadEditTarget();
    return () => {
      cancelled = true;
    };
  }, [editLogId]);

  // 추가 모드: 선택한 날짜·장소에 이미 세션이 있으면 안내 표시 및 메타 자동 채우기
  useEffect(() => {
    if (isEdit || !isValidFourDigitDate(workoutDate)) return;
    let cancelled = false;

    const checkExistingSession = async () => {
      const { data } = await supabase
        .from('workout_sessions')
        .select('*')
        .eq('workout_date', workoutDate)
        .eq('location_type', locationType)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(1);

      if (cancelled) return;
      const found = (data?.[0] as unknown as WorkoutSessionItem) || null;
      setMatchedExistingSession(found);
      if (found) {
        setLocationName((prev) => prev || found.location_name || '');
        if (found.condition_rating) setConditionRating(found.condition_rating);
        if (found.total_duration_min) {
          setSessionDurationMin((prev) => prev || String(found.total_duration_min));
        }
      }
    };

    checkExistingSession();
    return () => {
      cancelled = true;
    };
  }, [isEdit, workoutDate, locationType]);

  const updateEntry = (
    idx: number,
    updater: (prev: LogEntryDraft) => LogEntryDraft
  ) => {
    setEntries((prev) => prev.map((e, i) => (i === idx ? updater(e) : e)));
  };

  const updateSetRow = (
    entryIdx: number,
    setIdx: number,
    field: keyof SetRowDraft,
    value: string | boolean
  ) => {
    updateEntry(entryIdx, (entry) => ({
      ...entry,
      sets: entry.sets.map((row, si) =>
        si === setIdx ? { ...row, [field]: value } : row
      ),
    }));
  };

  const addSetRow = (entryIdx: number, copyLast: boolean) => {
    updateEntry(entryIdx, (entry) => {
      const last = entry.sets[entry.sets.length - 1];
      const nextRow: SetRowDraft =
        copyLast && last
          ? { ...last, is_warmup: false }
          : createEmptySetRow();
      return { ...entry, sets: [...entry.sets, nextRow] };
    });
  };

  const removeSetRow = (entryIdx: number, setIdx: number) => {
    updateEntry(entryIdx, (entry) => ({
      ...entry,
      sets:
        entry.sets.length > 1
          ? entry.sets.filter((_, i) => i !== setIdx)
          : [createEmptySetRow()],
    }));
  };

  /** 단일 Entry를 DB workout_logs payload로 변환 및 검증 */
  const buildLogPayload = (
    entry: LogEntryDraft,
    entryNum: number
  ): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } => {
    const ex = exerciseMap.get(entry.exercise_id);
    if (!ex) {
      return { ok: false, error: `${entryNum}번째 운동 종목을 선택하세요.` };
    }

    const tracking = ex.tracking_type;
    let setDetails: WorkoutSetDetail[] = [];
    let setCount: number | null = null;
    let durationPerSetMin: number | null = null;
    let totalDurationMin: number | null = null;
    let distanceKm: number | null = null;

    if (tracking === '중량·횟수' || tracking === '맨몸·횟수') {
      const parsedSets: WorkoutSetDetail[] = [];
      entry.sets.forEach((row) => {
        const w = row.weight_kg.trim() !== '' ? Number(row.weight_kg) : undefined;
        const r = row.reps.trim() !== '' ? parseInt(row.reps, 10) : undefined;
        const rest =
          row.rest_sec.trim() !== '' ? parseInt(row.rest_sec, 10) : undefined;

        const hasValidW = w !== undefined && !Number.isNaN(w) && w >= 0;
        const hasValidR = r !== undefined && !Number.isNaN(r) && r >= 0;

        if (hasValidW || hasValidR) {
          parsedSets.push({
            set: parsedSets.length + 1,
            ...(hasValidW ? { weight_kg: w } : {}),
            ...(hasValidR ? { reps: r } : {}),
            ...(rest !== undefined && !Number.isNaN(rest) && rest >= 0
              ? { rest_sec: rest }
              : {}),
            ...(row.is_warmup ? { is_warmup: true } : {}),
          });
        }
      });

      if (parsedSets.length > 0) {
        setDetails = parsedSets;
        setCount = parsedSets.length;
      } else if (entry.set_count.trim() !== '') {
        const sc = parseInt(entry.set_count, 10);
        if (!Number.isNaN(sc) && sc > 0) setCount = sc;
      }

      if (setDetails.length === 0 && setCount === null) {
        return {
          ok: false,
          error: `[${ex.name}] 최소 1개 이상의 세트(중량/횟수)를 입력하세요.`,
        };
      }
    } else if (tracking === '세트·시간') {
      const sc = entry.set_count.trim() !== '' ? parseInt(entry.set_count, 10) : null;
      const dps =
        entry.duration_per_set_min.trim() !== ''
          ? Number(entry.duration_per_set_min)
          : null;
      const td =
        entry.total_duration_min.trim() !== ''
          ? Number(entry.total_duration_min)
          : null;

      if (sc !== null && !Number.isNaN(sc) && sc > 0) setCount = sc;
      if (dps !== null && !Number.isNaN(dps) && dps > 0) durationPerSetMin = dps;
      if (td !== null && !Number.isNaN(td) && td > 0) totalDurationMin = td;

      if (setCount === null && durationPerSetMin === null && totalDurationMin === null) {
        return {
          ok: false,
          error: `[${ex.name}] 세트 수 또는 운동 시간(분)을 입력하세요.`,
        };
      }
    } else if (tracking === '시간') {
      const td =
        entry.total_duration_min.trim() !== ''
          ? Number(entry.total_duration_min)
          : null;
      if (td === null || Number.isNaN(td) || td <= 0) {
        return {
          ok: false,
          error: `[${ex.name}] 총 운동 시간(분)을 0보다 크게 입력하세요.`,
        };
      }
      totalDurationMin = td;
    } else if (tracking === '거리·시간') {
      const dk =
        entry.distance_km.trim() !== '' ? Number(entry.distance_km) : null;
      const td =
        entry.total_duration_min.trim() !== ''
          ? Number(entry.total_duration_min)
          : null;

      if (dk !== null && !Number.isNaN(dk) && dk >= 0) distanceKm = dk;
      if (td !== null && !Number.isNaN(td) && td > 0) totalDurationMin = td;

      if (distanceKm === null && totalDurationMin === null) {
        return {
          ok: false,
          error: `[${ex.name}] 이동 거리(km) 또는 운동 시간(분)을 입력하세요.`,
        };
      }
    }

    const parsedRpe = entry.rpe.trim() !== '' ? parseInt(entry.rpe, 10) : null;
    if (
      parsedRpe !== null &&
      (Number.isNaN(parsedRpe) || parsedRpe < 1 || parsedRpe > 10)
    ) {
      return { ok: false, error: `[${ex.name}] RPE는 1~10 사이로 입력하세요.` };
    }

    return {
      ok: true,
      payload: {
        exercise_id: ex.id,
        set_count: setCount,
        duration_per_set_min: durationPerSetMin,
        total_duration_min: totalDurationMin,
        distance_km: distanceKm,
        set_details: setDetails,
        rpe: parsedRpe,
        memo: entry.memo.trim() || null,
      },
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidFourDigitDate(workoutDate)) {
      return setErrorMsg('운동 날짜를 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }

    const parsedSessionDur =
      sessionDurationMin.trim() !== ''
        ? parseInt(sessionDurationMin, 10)
        : null;
    if (
      parsedSessionDur !== null &&
      (Number.isNaN(parsedSessionDur) || parsedSessionDur <= 0)
    ) {
      return setErrorMsg('세션 총 소요 시간은 1분 이상의 정수로 입력하세요.');
    }

    // 모든 종목 엔트리 검증
    const builtLogs: Array<Record<string, unknown>> = [];
    for (let i = 0; i < entries.length; i++) {
      const res = buildLogPayload(entries[i], i + 1);
      if (!res.ok) return setErrorMsg(res.error);
      builtLogs.push(res.payload);
    }

    const cleanTags = Array.from(
      new Set(
        sessionTagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const sessionPayload = {
      workout_date: workoutDate,
      location_type: locationType,
      location_name: locationName.trim() || null,
      total_duration_min: parsedSessionDur,
      condition_rating: conditionRating,
      memo: sessionMemo.trim() || null,
      tags: cleanTags,
    };

    setIsSaving(true);

    try {
      if (isEdit && loadedSession && loadedLog) {
        // 1) 세션 업데이트
        const { error: sessErr } = await supabase
          .from('workout_sessions')
          .update(sessionPayload)
          .eq('id', loadedSession.id);

        if (sessErr) throw new Error(`세션 수정 실패: ${sessErr.message}`);

        // 2) 해당 로그 업데이트
        const { error: logErr } = await supabase
          .from('workout_logs')
          .update(builtLogs[0])
          .eq('id', loadedLog.id);

        if (logErr) throw new Error(`운동 기록 수정 실패: ${logErr.message}`);

        setIsSaving(false);
        onSaved('운동 기록이 수정되었습니다.');
        return;
      }

      // 추가 모드: 기존 세션 이어붙이기 또는 신규 세션 생성
      let targetSessionId = matchedExistingSession?.id || '';
      let nextSortOrder = 1;

      if (targetSessionId) {
        const { error: updErr } = await supabase
          .from('workout_sessions')
          .update({
            location_name:
              locationName.trim() || matchedExistingSession?.location_name || null,
            total_duration_min:
              parsedSessionDur ?? matchedExistingSession?.total_duration_min ?? null,
            condition_rating:
              conditionRating ?? matchedExistingSession?.condition_rating ?? null,
            memo: sessionMemo.trim() || matchedExistingSession?.memo || null,
            tags:
              cleanTags.length > 0
                ? cleanTags
                : matchedExistingSession?.tags || [],
          })
          .eq('id', targetSessionId);

        if (updErr) throw new Error(`기존 세션 갱신 실패: ${updErr.message}`);

        const { data: existingLogs } = await supabase
          .from('workout_logs')
          .select('sort_order')
          .eq('session_id', targetSessionId)
          .is('deleted_at', null);

        if (existingLogs && existingLogs.length > 0) {
          nextSortOrder =
            Math.max(...existingLogs.map((l) => Number(l.sort_order) || 0)) + 1;
        }
      } else {
        const { data: newSess, error: insSessErr } = await supabase
          .from('workout_sessions')
          .insert(sessionPayload)
          .select('id')
          .single();

        if (insSessErr || !newSess) {
          throw new Error(
            `운동 세션 생성 실패: ${insSessErr?.message || '알 수 없는 오류'}`
          );
        }
        targetSessionId = newSess.id as string;
      }

      const rowsToInsert = builtLogs.map((payload, idx) => ({
        ...payload,
        session_id: targetSessionId,
        sort_order: nextSortOrder + idx,
      }));

      const { error: insLogsErr } = await supabase
        .from('workout_logs')
        .insert(rowsToInsert);

      if (insLogsErr) throw new Error(`운동 기록 저장 실패: ${insLogsErr.message}`);

      setIsSaving(false);
      onSaved(
        rowsToInsert.length > 1
          ? `운동 기록 ${rowsToInsert.length}건이 등록되었습니다.`
          : '새 운동 기록이 등록되었습니다.'
      );
    } catch (err) {
      setIsSaving(false);
      setErrorMsg(err instanceof Error ? err.message : '알 수 없는 오류');
    }
  };

  // 편집 모드에서 해당 기록 Soft Delete (세션의 마지막 기록이면 세션도 정리)
  const handleDeleteLog = async () => {
    if (!loadedLog || !loadedSession) return;
    const exName = exerciseMap.get(loadedLog.exercise_id)?.name || '운동 기록';
    if (!window.confirm(`[${loadedSession.workout_date}] "${exName}" 기록을 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('workout_logs')
      .update({ deleted_at: makeSafeDeletedAt(loadedLog.created_at) })
      .eq('id', loadedLog.id);

    if (error) {
      setIsDeleting(false);
      setErrorMsg(`기록 삭제 실패: ${error.message}`);
      return;
    }

    // 해당 세션에 남은 활성 기록이 없으면 빈 세션도 Soft Delete
    const { count } = await supabase
      .from('workout_logs')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', loadedSession.id)
      .is('deleted_at', null);

    if (count === 0) {
      await supabase
        .from('workout_sessions')
        .update({ deleted_at: makeSafeDeletedAt(loadedSession.created_at) })
        .eq('id', loadedSession.id);
    }

    setIsDeleting(false);
    onSaved(`"${exName}" 기록이 삭제되었습니다.`);
  };

  const selectableExercises = isEdit
    ? exercises
    : activeExercises.length > 0
    ? activeExercises
    : exercises;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 모달 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-cyan-200" />
            <h2 className="text-base sm:text-lg font-extrabold">
              {isEdit ? '운동 기록 편집' : '운동 기록 추가'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoadingEdit ? (
          <div className="py-20 flex items-center justify-center gap-2 text-sm font-bold text-[#1b4d5c]">
            <Loader2 className="w-5 h-5 animate-spin" /> 운동 기록을 불러오는 중...
          </div>
        ) : selectableExercises.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-extrabold text-slate-700">
              먼저 등록된 운동 종목이 필요합니다.
            </p>
            <p className="text-xs text-slate-500">
              운동 종목 관리에서 랫 풀 다운, 사이드 레터럴 레이즈, 조깅 등 종목을 먼저 등록해 주세요.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenExerciseManager();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1b4d5c] text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> 운동 종목 관리 열기
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
            {errorMsg && (
              <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1. 운동 세션 공통 정보 */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-700">
                  운동 세션 정보 (날짜 · 장소 · 컨디션)
                </span>
                {!isEdit && matchedExistingSession && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1b4d5c] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full">
                    <Info className="w-3 h-3" /> 해당 날짜·장소의 기존 세션에 이어 기록됩니다
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    운동 날짜 *
                  </label>
                  <input
                    type="date"
                    min="1900-01-01"
                    max="9999-12-31"
                    value={workoutDate}
                    onChange={(e) =>
                      setWorkoutDate(sanitizeFourDigitDate(e.target.value))
                    }
                    required
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    운동 장소 *
                  </label>
                  <select
                    value={locationType}
                    onChange={(e) =>
                      setLocationType(e.target.value as LocationType)
                    }
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  >
                    {LOCATION_TYPES.map((lt) => (
                      <option key={lt} value={lt}>
                        {lt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    세부 장소명 (선택)
                  </label>
                  <input
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="예: OO헬스장, 개천길"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    총 시간(분)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={sessionDurationMin}
                    onChange={(e) => setSessionDurationMin(e.target.value)}
                    placeholder="60"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-center"
                  />
                </div>

                {/* 당일 컨디션 (1: 최악 ~ 5: 최상) */}
                <div className="sm:col-span-12">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    당일 컨디션 (1: 최악 ~ 5: 최상)
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((lv) => {
                      const meta = CONDITION_META[lv];
                      const selected = conditionRating === lv;
                      return (
                        <button
                          key={lv}
                          type="button"
                          onClick={() =>
                            setConditionRating((prev) => (prev === lv ? null : lv))
                          }
                          className={`py-1.5 rounded-lg text-xs font-extrabold border transition-all cursor-pointer ${
                            selected
                              ? `${meta.badgeClass} ring-1 ring-slate-700 border-slate-700`
                              : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          {meta.label}({lv})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-7">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    오늘 운동 총평 (세션 메모)
                  </label>
                  <input
                    type="text"
                    value={sessionMemo}
                    onChange={(e) => setSessionMemo(e.target.value)}
                    placeholder="예: 등 자극이 잘 들어왔음"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    세션 태그 (쉼표 구분)
                  </label>
                  <input
                    type="text"
                    value={sessionTagsText}
                    onChange={(e) => setSessionTagsText(e.target.value)}
                    placeholder="예: 등운동, 오운완"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* 2. 수행 종목별 기록 카드 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-700">
                  수행 종목 기록 ({entries.length}종목)
                </span>
                {!isEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      setEntries((prev) => [
                        ...prev,
                        createEmptyEntry(selectableExercises[0]?.id || ''),
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] text-xs font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 종목 추가
                  </button>
                )}
              </div>

              {entries.map((entry, entryIdx) => {
                const selectedEx = exerciseMap.get(entry.exercise_id) || null;
                const tracking = selectedEx?.tracking_type || '중량·횟수';

                // 실시간 중량·볼륨 미리보기
                let previewMaxW = 0;
                let previewVol = 0;
                let previewReps = 0;
                entry.sets.forEach((s) => {
                  const w = Number(s.weight_kg);
                  const r = parseInt(s.reps, 10);
                  if (!Number.isNaN(w) && w > previewMaxW) previewMaxW = w;
                  if (!Number.isNaN(r) && r > 0) previewReps += r;
                  if (!Number.isNaN(w) && !Number.isNaN(r) && w >= 0 && r > 0) {
                    previewVol += w * r;
                  }
                });

                return (
                  <div
                    key={entry.key}
                    className="border border-slate-300 rounded-xl p-4 bg-white space-y-3 shadow-2xs"
                  >
                    {/* 종목 선택 헤더 */}
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#1b4d5c] text-white text-xs font-black flex items-center justify-center shrink-0">
                        {entryIdx + 1}
                      </span>

                      <select
                        value={entry.exercise_id}
                        onChange={(e) =>
                          updateEntry(entryIdx, (prev) => ({
                            ...prev,
                            exercise_id: e.target.value,
                          }))
                        }
                        required
                        className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-extrabold bg-white focus:border-[#1b4d5c] outline-none"
                      >
                        {selectableExercises.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            [{ex.body_part_major}] {ex.name} ({ex.equipment} ·{' '}
                            {ex.tracking_type})
                          </option>
                        ))}
                      </select>

                      {!isEdit && entries.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEntries((prev) =>
                              prev.filter((_, i) => i !== entryIdx)
                            )
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="이 종목 입력 취소"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* 측정 방식별 동적 입력 영역 */}
                    {(tracking === '중량·횟수' || tracking === '맨몸·횟수') && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                          <span>
                            세트별 기록 ({entry.sets.length}세트
                            {previewMaxW > 0 && ` · 최고 ${formatCleanNumber(previewMaxW)}kg`}
                            {previewVol > 0 && ` · 볼륨 ${formatCleanNumber(previewVol)}kg`}
                            {previewReps > 0 && ` · 총 ${previewReps}회`})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => addSetRow(entryIdx, true)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold cursor-pointer"
                            >
                              <Copy className="w-3 h-3" /> 세트 복사
                            </button>
                            <button
                              type="button"
                              onClick={() => addSetRow(entryIdx, false)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] font-extrabold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> 세트 추가
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {entry.sets.map((sRow, sIdx) => (
                            <div
                              key={sIdx}
                              className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 p-1.5 rounded-lg border border-slate-200/80"
                            >
                              <span className="col-span-1 text-center text-xs font-black text-[#1b4d5c]">
                                {sIdx + 1}S
                              </span>

                              {tracking === '중량·횟수' ? (
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0"
                                  value={sRow.weight_kg}
                                  onChange={(e) =>
                                    updateSetRow(
                                      entryIdx,
                                      sIdx,
                                      'weight_kg',
                                      e.target.value
                                    )
                                  }
                                  placeholder="중량(kg)"
                                  className="col-span-3 border border-slate-300 bg-white rounded-md px-2 py-1 text-xs font-bold text-center"
                                />
                              ) : (
                                <div className="col-span-3 text-center text-[11px] font-bold text-slate-400">
                                  맨몸
                                </div>
                              )}

                              <input
                                type="number"
                                min="0"
                                value={sRow.reps}
                                onChange={(e) =>
                                  updateSetRow(entryIdx, sIdx, 'reps', e.target.value)
                                }
                                placeholder="횟수(회)"
                                className="col-span-3 border border-slate-300 bg-white rounded-md px-2 py-1 text-xs font-bold text-center"
                              />

                              <input
                                type="number"
                                min="0"
                                value={sRow.rest_sec}
                                onChange={(e) =>
                                  updateSetRow(
                                    entryIdx,
                                    sIdx,
                                    'rest_sec',
                                    e.target.value
                                  )
                                }
                                placeholder="휴식(초)"
                                className="col-span-2 border border-slate-300 bg-white rounded-md px-1.5 py-1 text-xs text-center"
                              />

                              <label className="col-span-2 flex items-center justify-center gap-1 text-[10px] font-bold text-slate-600 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={sRow.is_warmup}
                                  onChange={(e) =>
                                    updateSetRow(
                                      entryIdx,
                                      sIdx,
                                      'is_warmup',
                                      e.target.checked
                                    )
                                  }
                                  className="accent-amber-500"
                                />
                                웜업
                              </label>

                              <button
                                type="button"
                                onClick={() => removeSetRow(entryIdx, sIdx)}
                                className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="세트 삭제"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {tracking === '세트·시간' && (
                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                            세트 수
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={entry.set_count}
                            onChange={(e) =>
                              updateEntry(entryIdx, (prev) => ({
                                ...prev,
                                set_count: e.target.value,
                              }))
                            }
                            placeholder="예: 3"
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                            세트당 시간 (분)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={entry.duration_per_set_min}
                            onChange={(e) =>
                              updateEntry(entryIdx, (prev) => ({
                                ...prev,
                                duration_per_set_min: e.target.value,
                              }))
                            }
                            placeholder="예: 1.5"
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                            총 시간(분, 선택)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={entry.total_duration_min}
                            onChange={(e) =>
                              updateEntry(entryIdx, (prev) => ({
                                ...prev,
                                total_duration_min: e.target.value,
                              }))
                            }
                            placeholder="비우면 자동계산"
                            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {tracking === '시간' && (
                      <div className="max-w-xs">
                        <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                          총 운동 시간 (분) *
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={entry.total_duration_min}
                          onChange={(e) =>
                            updateEntry(entryIdx, (prev) => ({
                              ...prev,
                              total_duration_min: e.target.value,
                            }))
                          }
                          placeholder="예: 30"
                          className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold"
                        />
                      </div>
                    )}

                    {tracking === '거리·시간' && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                            이동 거리 (km)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={entry.distance_km}
                            onChange={(e) =>
                              updateEntry(entryIdx, (prev) => ({
                                ...prev,
                                distance_km: e.target.value,
                              }))
                            }
                            placeholder="예: 3.5"
                            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                            총 운동 시간 (분)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={entry.total_duration_min}
                            onChange={(e) =>
                              updateEntry(entryIdx, (prev) => ({
                                ...prev,
                                total_duration_min: e.target.value,
                              }))
                            }
                            placeholder="예: 25"
                            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold"
                          />
                        </div>
                      </div>
                    )}

                    {/* 종목별 RPE & 메모 */}
                    <div className="grid grid-cols-12 gap-2 pt-1 border-t border-slate-100">
                      <div className="col-span-3">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={entry.rpe}
                          onChange={(e) =>
                            updateEntry(entryIdx, (prev) => ({
                              ...prev,
                              rpe: e.target.value,
                            }))
                          }
                          placeholder="RPE (1~10)"
                          className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-center"
                        />
                      </div>
                      <div className="col-span-9">
                        <input
                          type="text"
                          value={entry.memo}
                          onChange={(e) =>
                            updateEntry(entryIdx, (prev) => ({
                              ...prev,
                              memo: e.target.value,
                            }))
                          }
                          placeholder="그립, 자극, 통증 등 종목별 메모 (선택)"
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 하단 버튼 */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div>
                {isEdit && (
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDeleteLog}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    기록 삭제
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {isEdit ? '수정 저장' : '운동 기록 저장'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}