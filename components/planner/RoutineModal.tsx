'use client';

import { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  AlertCircle,
  Repeat,
  Power,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type PlannerRoutine,
  type RoutineCycleType,
  WEEKDAY_LABELS,
  doesRoutineMatchDate,
} from '@/lib/plannerTypes';

type Props = {
  routines: PlannerRoutine[];
  todayStr: string;
  onClose: () => void;
  onChanged: () => void;
};

const CYCLE_OPTIONS: Array<{ value: RoutineCycleType; label: string }> = [
  { value: 'DAILY', label: '매일' },
  { value: 'WEEKLY', label: '특정 요일' },
  { value: 'INTERVAL', label: 'N일 주기' },
  { value: 'MONTHLY', label: '매월 특정일' },
];

function describeCycle(r: PlannerRoutine): string {
  if (r.cycle_type === 'DAILY') return '매일 반복';
  if (r.cycle_type === 'WEEKLY') {
    const names = (r.days_of_week || [])
      .slice()
      .sort((a, b) => a - b)
      .map((iso) => WEEKDAY_LABELS.find((w) => w.iso === iso)?.label || iso)
      .join('·');
    return `매주 ${names}`;
  }
  if (r.cycle_type === 'INTERVAL') return `${r.interval_days}일마다 (${r.start_date} 기준)`;
  return `매월 ${r.day_of_month}일`;
}

export default function RoutineModal({
  routines,
  todayStr,
  onClose,
  onChanged,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [cycleType, setCycleType] = useState<RoutineCycleType>('DAILY');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 3, 5]);
  const [intervalDays, setIntervalDays] = useState('2');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [planTime, setPlanTime] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [memo, setMemo] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [busyRoutineId, setBusyRoutineId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setContent('');
    setCycleType('DAILY');
    setDaysOfWeek([1, 3, 5]);
    setIntervalDays('2');
    setDayOfMonth('1');
    setPlanTime('');
    setStartDate(todayStr);
    setEndDate('');
    setTagsText('');
    setMemo('');
    setErrorMsg('');
  };

  const startEdit = (r: PlannerRoutine) => {
    setEditingId(r.id);
    setContent(r.content);
    setCycleType(r.cycle_type);
    setDaysOfWeek(r.days_of_week || [1, 3, 5]);
    setIntervalDays(String(r.interval_days || 2));
    setDayOfMonth(String(r.day_of_month || 1));
    setPlanTime(r.plan_time ? r.plan_time.slice(0, 5) : '');
    setStartDate(r.start_date);
    setEndDate(r.end_date || '');
    setTagsText((r.tags || []).join(', '));
    setMemo(r.memo || '');
    setErrorMsg('');
  };

  const toggleDay = (iso: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort((a, b) => a - b)
    );
  };

  /**
   * 루틴 삭제/일시정지 시 미리 생성된 오늘·미래 플래너 일정을 Soft Delete
   * - delete: 오늘 미완료 + 내일 이후(plan_date > todayStr) 전부 제거 (과거·오늘 완료 유지)
   * - pause: 오늘 및 내일 이후의 미완료 일정 제거 (과거·완료 유지)
   */
  const softDeleteRoutineInstances = async (
    routineId: string,
    mode: 'delete' | 'pause'
  ): Promise<string | null> => {
    if (!todayStr) return null;

    const { data: rows, error: fetchErr } = await supabase
      .from('planner')
      .select('id, plan_date, is_completed, created_at')
      .eq('routine_id', routineId)
      .is('deleted_at', null)
      .gte('plan_date', todayStr);

    if (fetchErr) return fetchErr.message;

    const targetRows = (rows || []).filter((row) => {
      const planDate = row.plan_date as string;
      const isCompleted = Boolean(row.is_completed);
      if (mode === 'delete') {
        return planDate > todayStr || (planDate === todayStr && !isCompleted);
      }
      return !isCompleted;
    });

    if (targetRows.length === 0) return null;

    // deleted_at >= created_at 제약 안전 보장
    const maxCreatedMs = targetRows.reduce((max, row) => {
      const ms = new Date(row.created_at as string).getTime();
      return Number.isNaN(ms) ? max : Math.max(max, ms);
    }, 0);

    const safeDeletedAt = new Date(
      Math.max(Date.now(), maxCreatedMs + 1000)
    ).toISOString();

    const targetIds = targetRows.map((row) => row.id as string);
    const { error: updateErr } = await supabase
      .from('planner')
      .update({ deleted_at: safeDeletedAt })
      .in('id', targetIds);

    return updateErr ? updateErr.message : null;
  };

  /** 일시정지 해제 시 Soft Delete되었던 오늘·미래 미완료 일정 복원 */
  const restoreRoutineFutureInstances = async (
    r: PlannerRoutine
  ): Promise<string | null> => {
    if (!todayStr) return null;

    const { data: rows, error: fetchErr } = await supabase
      .from('planner')
      .select('id, plan_date')
      .eq('routine_id', r.id)
      .not('deleted_at', 'is', null)
      .eq('is_completed', false)
      .gte('plan_date', todayStr);

    if (fetchErr) return fetchErr.message;

    const reactivated: PlannerRoutine = { ...r, is_active: true };
    const idsToRestore = (rows || [])
      .filter((row) => doesRoutineMatchDate(reactivated, row.plan_date as string))
      .map((row) => row.id as string);

    if (idsToRestore.length === 0) return null;

    const { error: restoreErr } = await supabase
      .from('planner')
      .update({ deleted_at: null })
      .in('id', idsToRestore);

    return restoreErr ? restoreErr.message : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!content.trim()) return setErrorMsg('루틴 내용을 입력하세요.');
    if (!startDate) return setErrorMsg('시작일을 선택하세요.');
    if (endDate && endDate < startDate) {
      return setErrorMsg('종료일은 시작일 이후여야 합니다.');
    }

    if (cycleType === 'WEEKLY' && daysOfWeek.length === 0) {
      return setErrorMsg('반복할 요일을 1개 이상 선택하세요.');
    }

    const parsedInterval = parseInt(intervalDays, 10);
    if (cycleType === 'INTERVAL' && (Number.isNaN(parsedInterval) || parsedInterval < 1)) {
      return setErrorMsg('주기는 1일 이상의 숫자를 입력하세요.');
    }

    const parsedDom = parseInt(dayOfMonth, 10);
    if (cycleType === 'MONTHLY' && (Number.isNaN(parsedDom) || parsedDom < 1 || parsedDom > 31)) {
      return setErrorMsg('매월 반복일은 1~31 사이여야 합니다.');
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      content: content.trim(),
      memo: memo.trim() || null,
      plan_time: planTime ? `${planTime}:00` : null,
      priority_rank: 1,
      tags,
      cycle_type: cycleType,
      days_of_week: cycleType === 'WEEKLY' ? daysOfWeek : null,
      interval_days: cycleType === 'INTERVAL' ? parsedInterval : null,
      day_of_month: cycleType === 'MONTHLY' ? parsedDom : null,
      start_date: startDate,
      end_date: endDate || null,
    };

    setIsSaving(true);
    const { error } = editingId
      ? await supabase.from('planner_routines').update(payload).eq('id', editingId)
      : await supabase.from('planner_routines').insert({ ...payload, is_active: true });
    setIsSaving(false);

    if (error) {
      setErrorMsg(`루틴 저장 실패: ${error.message}`);
      return;
    }

    resetForm();
    onChanged();
  };

  const handleToggleActive = async (r: PlannerRoutine) => {
    if (busyRoutineId) return;
    setBusyRoutineId(r.id);
    setErrorMsg('');

    const nextActive = !r.is_active;

    if (!nextActive) {
      // 일시정지: 미리 생성된 오늘·미래 미완료 일정 먼저 Soft Delete
      const cleanupErr = await softDeleteRoutineInstances(r.id, 'pause');
      if (cleanupErr) {
        setBusyRoutineId(null);
        setErrorMsg(`미래 루틴 정리 실패: ${cleanupErr}`);
        return;
      }
    }

    const { error } = await supabase
      .from('planner_routines')
      .update({ is_active: nextActive })
      .eq('id', r.id);

    if (error) {
      setBusyRoutineId(null);
      setErrorMsg(`상태 변경 실패: ${error.message}`);
      return;
    }

    if (nextActive) {
      // 다시 활성화: 일시정지 때 숨겨진 오늘·미래 미완료 일정 복원
      const restoreErr = await restoreRoutineFutureInstances(r);
      if (restoreErr) {
        setBusyRoutineId(null);
        setErrorMsg(`루틴 복원 실패: ${restoreErr}`);
        return;
      }
    }

    setBusyRoutineId(null);
    onChanged();
  };

  const handleDeleteRoutine = async (r: PlannerRoutine) => {
    if (busyRoutineId) return;
    if (
      !window.confirm(
        `"${r.content}" 루틴 규칙을 삭제할까요?\n(과거 기록과 오늘 완료된 기록은 유지되며, 오늘 미완료 항목과 내일 이후 미리 생성된 일정은 함께 제거됩니다.)`
      )
    ) {
      return;
    }

    setBusyRoutineId(r.id);
    setErrorMsg('');

    // 1) FK ON DELETE SET NULL 이전에 오늘 미완료 + 내일 이후 일정 Soft Delete
    const cleanupErr = await softDeleteRoutineInstances(r.id, 'delete');
    if (cleanupErr) {
      setBusyRoutineId(null);
      setErrorMsg(`미래 루틴 일정 정리 실패: ${cleanupErr}`);
      return;
    }

    // 2) 루틴 규칙 삭제
    const { error } = await supabase.from('planner_routines').delete().eq('id', r.id);
    setBusyRoutineId(null);

    if (error) {
      setErrorMsg(`루틴 삭제 실패: ${error.message}`);
      return;
    }
    if (editingId === r.id) resetForm();
    onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Repeat className="w-5 h-5 text-sky-300" />
            <h2 className="text-lg font-extrabold">루틴(ROUTINE) 자동 등록 관리</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 루틴 입력/수정 폼 */}
          <form
            onSubmit={handleSubmit}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-[#1b4d5c]">
                {editingId ? '루틴 규칙 수정' : '새 루틴 추가'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  새 루틴 작성으로 전환
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-9">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  루틴 내용 *
                </label>
                <input
                  type="text"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="예: 영양제 복용, 가계부 정리, 헬스장 등 운동"
                  required
                  className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-sm font-semibold focus:border-[#1b4d5c] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  시각 (선택 · 정렬 기준)
                </label>
                <input
                  type="time"
                  value={planTime}
                  onChange={(e) => setPlanTime(e.target.value)}
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-semibold"
                />
              </div>
            </div>

            {/* 반복 주기 선택 */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                반복 주기 *
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {CYCLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCycleType(opt.value)}
                    className={`py-2 text-xs font-extrabold rounded-lg border cursor-pointer transition-colors ${
                      cycleType === opt.value
                        ? 'bg-[#1b4d5c] text-white border-[#1b4d5c]'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 주기별 세부 설정 */}
            {cycleType === 'WEEKLY' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  반복 요일 선택
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_LABELS.map((w) => {
                    const active = daysOfWeek.includes(w.iso);
                    return (
                      <button
                        key={w.iso}
                        type="button"
                        onClick={() => toggleDay(w.iso)}
                        className={`w-9 h-9 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-600 text-white border-sky-700'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {cycleType === 'INTERVAL' && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  className="w-24 border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-sm font-bold text-center"
                />
                <span className="text-xs font-bold text-slate-600">
                  일마다 반복 (아래 시작일 기준 계산)
                </span>
              </div>
            )}

            {cycleType === 'MONTHLY' && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">매월</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  className="w-20 border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-sm font-bold text-center"
                />
                <span className="text-xs font-bold text-slate-600">
                  일 (말일이 짧은 달은 해당 월 말일에 자동 적용)
                </span>
              </div>
            )}

            {/* 시작/종료일 + 태그/메모 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  시작일 *
                </label>
                <input
                  type="date"
                  value={startDate}
                  min="1900-01-01"
                  max="9999-12-31"
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  종료일 (비우면 무기한)
                </label>
                <input
                  type="date"
                  value={endDate}
                  min="1900-01-01"
                  max="9999-12-31"
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  태그 (쉼표 구분)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="예: 건강, 습관"
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  기본 메모
                </label>
                <input
                  type="text"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="추가 설명"
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {editingId ? '루틴 수정 저장' : '루틴 등록'}
              </button>
            </div>
          </form>

          {/* 등록된 루틴 목록 */}
          <div>
            <h3 className="text-xs font-black text-slate-700 mb-2">
              등록된 루틴 목록 ({routines.length}건)
            </h3>

            {routines.length === 0 ? (
              <div className="text-center py-8 text-xs font-bold text-slate-400 border border-dashed border-slate-200 rounded-xl">
                등록된 루틴이 없습니다. 위에서 새 루틴을 등록하면 일간 플래너에 자동으로 표시됩니다.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {routines.map((r) => {
                  const isBusy = busyRoutineId === r.id;
                  return (
                    <div
                      key={r.id}
                      className={`px-4 py-3 flex items-center justify-between gap-3 ${
                        r.is_active ? 'bg-white' : 'bg-slate-50 opacity-65'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-extrabold rounded bg-[#d6ecfa] text-[#14537a]">
                            ROUTINE
                          </span>
                          <span className="font-bold text-sm text-slate-800 truncate">
                            {r.content}
                          </span>
                          {r.plan_time && (
                            <span className="text-[11px] font-mono font-bold text-slate-400">
                              {r.plan_time.slice(0, 5)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 font-semibold flex flex-wrap items-center gap-2">
                          <span>{describeCycle(r)}</span>
                          <span>·</span>
                          <span>
                            {r.start_date} ~ {r.end_date || '무기한'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleActive(r)}
                          className={`p-1.5 rounded-lg border cursor-pointer transition-colors disabled:opacity-40 ${
                            r.is_active
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-slate-100 border-slate-200 text-slate-400 hover:text-slate-700'
                          }`}
                          title={
                            r.is_active
                              ? '루틴 일시정지 (오늘·미래 미완료 일정 함께 정리)'
                              : '루틴 다시 활성화'
                          }
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Power className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEdit(r)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer disabled:opacity-40"
                          title="루틴 수정"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteRoutine(r)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer disabled:opacity-40"
                          title="루틴 삭제 (오늘 미완료 + 미래 일정 함께 정리)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}