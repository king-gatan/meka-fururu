'use client';

import { Fragment, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileText,
  GripVertical,
  Plus,
  Repeat,
  ArrowRightCircle,
  History,
  Clock,
  StickyNote,
  Loader2,
  AlertCircle,
  Calendar as CalendarIcon,
  Eye,
  EyeOff,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import MiniCalendar from '@/components/planner/MiniCalendar';
import RoutineModal from '@/components/planner/RoutineModal';
import TaskDetailModal from '@/components/planner/TaskDetailModal';
import {
  type PlannerItem,
  type PlannerRoutine,
  type PlanScope,
  type PriorityType,
  PRIORITY_ORDER,
  PRIORITY_META,
  formatYmd,
  addDaysYmd,
  anchorDateForScope,
  formatPeriodDisplay,
  formatWeekRangeHint,
  getKoreanWeekday,
  doesRoutineMatchDate,
  formatPriorityLabel,
  sortPlannerItems,
} from '@/lib/plannerTypes';

type FloatingPopover =
  | { kind: 'headerCalendar'; top: number; left: number }
  | { kind: 'moveCalendar'; item: PlannerItem; top: number; left: number }
  | { kind: 'priorityPicker'; item: PlannerItem; top: number; left: number };

const PLANNER_SELECT =
  'id, parent_id, routine_id, content, memo, plan_scope, plan_date, plan_time, priority_type, priority_rank, is_completed, completed_at, tags, created_at, updated_at, deleted_at';

/** 월 이동 시 기존 일(day)을 최대한 유지 (말일 초과 시 해당 월 말일로 보정) */
function addMonthsPreserveDay(ymd: string, months: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const targetFirst = new Date(y, m - 1 + months, 1);
  const ty = targetFirst.getFullYear();
  const tm = targetFirst.getMonth() + 1;
  const lastDay = new Date(ty, tm, 0).getDate();
  return formatYmd(ty, tm, Math.min(d, lastDay));
}

export default function PlannerPage() {
  const [todayStr, setTodayStr] = useState<string>('');
  const [scope, setScope] = useState<PlanScope>('DAY');
  /** 사용자가 선택한 원본 기준 날짜 (탭 전환 시 변형되지 않음) */
  const [selectedDate, setSelectedDate] = useState<string>('');

  /** 현재 scope에 맞춰 DB 조회/저장에 사용하는 보정 날짜 (DAY: 해당일, WEEK: 월요일, MONTH: 1일) */
  const anchorDate = useMemo(
    () => (selectedDate ? anchorDateForScope(selectedDate, scope) : ''),
    [selectedDate, scope]
  );

  const [items, setItems] = useState<PlannerItem[]>([]);
  const [routines, setRoutines] = useState<PlannerRoutine[]>([]);
  const [parentCandidates, setParentCandidates] = useState<PlannerItem[]>([]);
  const [overdueCount, setOverdueCount] = useState<number>(0);

  // 과거 날짜에서 미완료 루틴 숨기기 토글
  const [hideIncompleteRoutines, setHideIncompleteRoutines] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isWorking, setIsWorking] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  // 인라인 content 편집 상태
  const [editingContentId, setEditingContentId] = useState<string | null>(null);
  const [contentDraft, setContentDraft] = useState<string>('');

  // 모달 및 플로팅 팝오버(달력 / 우선순위 선택기)
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<PlannerItem | null>(null);
  const [popover, setPopover] = useState<FloatingPopover | null>(null);

  // 드래그 앤 드롭 상태
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetId: string;
    position: 'before' | 'after';
  } | null>(null);

  const popoverRef = useRef<HTMLDivElement>(null);

  // 1. 클라이언트 마운트 시점에만 오늘 날짜 초기화 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const today = formatYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
    setTodayStr(today);
    setSelectedDate(today);
  }, []);

  // 바깥 영역 클릭 / ESC 시 팝오버 닫기
  useEffect(() => {
    if (!popover) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [popover]);

  // 2. 루틴 마스터 & 상위 계획 후보 & 과거 밀린 미완료 일정 개수 조회
  const fetchAuxiliary = useCallback(async (currentToday: string) => {
    if (!currentToday) return;

    const [routineRes, parentRes, overdueRes] = await Promise.all([
      supabase
        .from('planner_routines')
        .select('*')
        .order('is_active', { ascending: false })
        .order('plan_time', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true }),
      supabase
        .from('planner')
        .select(PLANNER_SELECT)
        .is('deleted_at', null)
        .in('plan_scope', ['MONTH', 'WEEK'])
        .order('plan_date', { ascending: false })
        .limit(40),
      supabase
        .from('planner')
        .select('id', { count: 'exact', head: true })
        .is('deleted_at', null)
        .eq('plan_scope', 'DAY')
        .eq('is_completed', false)
        .lt('plan_date', currentToday)
        .or('priority_type.is.null,priority_type.neq.ROUTINE'),
    ]);

    if (!routineRes.error && routineRes.data) {
      setRoutines(routineRes.data as PlannerRoutine[]);
    }
    if (!parentRes.error && parentRes.data) {
      setParentCandidates(parentRes.data as PlannerItem[]);
    }
    if (!overdueRes.error && typeof overdueRes.count === 'number') {
      setOverdueCount(overdueRes.count);
    }
  }, []);

  // 3. 현재 기간의 일정 조회 (+ DAY 탭이면 해당 날짜 루틴 자동 생성)
  const fetchSchedule = useCallback(
    async (
      targetScope: PlanScope,
      targetAnchoredDate: string,
      routineList?: PlannerRoutine[]
    ) => {
      if (!targetAnchoredDate) return;

      setIsLoading(true);
      setErrorMsg('');

      // DAY 탭일 때 해당 날짜에 매칭되는 활성 루틴을 자동 생성(중복·삭제 이력 존중)
      if (targetScope === 'DAY') {
        let activeRoutines = routineList;
        if (!activeRoutines) {
          const { data } = await supabase
            .from('planner_routines')
            .select('*')
            .eq('is_active', true);
          activeRoutines = (data || []) as PlannerRoutine[];
        }

        const matched = activeRoutines.filter((r) =>
          doesRoutineMatchDate(r, targetAnchoredDate)
        );

        if (matched.length > 0) {
          const { data: existingRows } = await supabase
            .from('planner')
            .select('routine_id')
            .eq('plan_date', targetAnchoredDate)
            .not('routine_id', 'is', null);

          const existingRoutineIds = new Set(
            (existingRows || []).map((row) => row.routine_id as string)
          );

          const toInsert = matched
            .filter((r) => !existingRoutineIds.has(r.id))
            .map((r) => ({
              routine_id: r.id,
              content: r.content,
              memo: r.memo,
              plan_scope: 'DAY' as const,
              plan_date: targetAnchoredDate,
              plan_time: r.plan_time,
              priority_type: 'ROUTINE' as const,
              priority_rank: 1,
              is_completed: false,
              tags: r.tags || [],
            }));

          if (toInsert.length > 0) {
            await supabase
              .from('planner')
              .upsert(toInsert, {
                onConflict: 'routine_id,plan_date',
                ignoreDuplicates: true,
              });
          }
        }
      }

      const { data, error } = await supabase
        .from('planner')
        .select(PLANNER_SELECT)
        .is('deleted_at', null)
        .eq('plan_scope', targetScope)
        .eq('plan_date', targetAnchoredDate);

      if (error) {
        setErrorMsg(`일정 조회 실패: ${error.message}`);
      } else {
        const loaded = ((data || []) as PlannerItem[]).map((row) => ({
          ...row,
          tags: Array.isArray(row.tags) ? row.tags : [],
        }));
        setItems(sortPlannerItems(loaded));
      }

      setIsLoading(false);
    },
    []
  );

  // 초기 및 기간/탭 변경 시 로드
  useEffect(() => {
    if (!todayStr || !anchorDate) return;
    fetchAuxiliary(todayStr);
    fetchSchedule(scope, anchorDate);
  }, [todayStr, scope, anchorDate, fetchAuxiliary, fetchSchedule]);

  // 탭 전환 (selectedDate를 건드리지 않으므로 탭 왕복 시 날짜 밀림 없음)
  const handleScopeChange = (nextScope: PlanScope) => {
    setPopover(null);
    setEditingContentId(null);
    setScope(nextScope);
  };

  // 이전/다음 기간 이동
  const handleMovePeriod = (delta: -1 | 1) => {
    if (!selectedDate) return;
    setPopover(null);
    setEditingContentId(null);
    if (scope === 'DAY') {
      setSelectedDate(addDaysYmd(selectedDate, delta));
    } else if (scope === 'WEEK') {
      setSelectedDate(addDaysYmd(selectedDate, delta * 7));
    } else {
      setSelectedDate(addMonthsPreserveDay(selectedDate, delta));
    }
  };

  // 팝오버 위치 계산 (화면 우측/하단 잘림 방지)
  const calcPopoverPos = (
    el: HTMLElement,
    popWidth: number,
    popHeight: number,
    alignRight = false
  ) => {
    const rect = el.getBoundingClientRect();
    let left = alignRight ? rect.right - popWidth : rect.left;
    if (left + popWidth > window.innerWidth - 12) {
      left = window.innerWidth - popWidth - 12;
    }
    if (left < 12) left = 12;

    let top = rect.bottom + 8;
    if (top + popHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popHeight - 8);
    }
    return { top, left };
  };

  // 4. [+ 새 일정] 클릭 즉시 DB INSERT (priority_type = NULL, content = '')
  const handleAddEmptyTask = async () => {
    if (!anchorDate || isWorking) return;
    setIsWorking(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('planner')
      .insert({
        content: '',
        plan_scope: scope,
        plan_date: anchorDate,
        priority_type: null,
        priority_rank: 1,
        is_completed: false,
        tags: [],
      })
      .select(PLANNER_SELECT)
      .single();

    setIsWorking(false);

    if (error) {
      setErrorMsg(`새 일정 추가 실패: ${error.message}`);
      return;
    }

    const created: PlannerItem = {
      ...(data as PlannerItem),
      tags: Array.isArray(data.tags) ? data.tags : [],
    };
    setItems((prev) => sortPlannerItems([...prev, created]));
    setEditingContentId(created.id);
    setContentDraft('');
  };

  // 5. 완료 체크 토글 (취소선 연출 + DB 반영)
  const handleToggleComplete = async (item: PlannerItem) => {
    const nextVal = !item.is_completed;
    const completedAt = nextVal ? new Date().toISOString() : null;

    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id
          ? { ...row, is_completed: nextVal, completed_at: completedAt }
          : row
      )
    );

    const { error } = await supabase
      .from('planner')
      .update({ is_completed: nextVal, completed_at: completedAt })
      .eq('id', item.id);

    if (error) {
      setErrorMsg(`완료 상태 저장 실패: ${error.message}`);
      fetchSchedule(scope, anchorDate);
    } else if (todayStr && item.plan_date < todayStr && item.plan_scope === 'DAY') {
      fetchAuxiliary(todayStr);
    }
  };

  // 6. 인라인 content 저장
  const commitContentEdit = async (item: PlannerItem) => {
    setEditingContentId(null);
    const trimmed = contentDraft.trim();
    if (trimmed === (item.content || '')) return;

    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, content: trimmed } : row))
    );

    const { error } = await supabase
      .from('planner')
      .update({ content: trimmed })
      .eq('id', item.id);

    if (error) {
      setErrorMsg(`내용 저장 실패: ${error.message}`);
      fetchSchedule(scope, anchorDate);
    }
  };

  // 7. 우선순위 빠른 선택 (ROUTINE은 순번 미사용, 일반 타입은 마지막 순번 + 1 자동 배정)
  const handleQuickPriorityChange = async (
    item: PlannerItem,
    nextType: PriorityType
  ) => {
    setPopover(null);
    if (item.priority_type === nextType) return;

    const oldType = item.priority_type;

    let nextRank = 1;
    if (nextType !== 'ROUTINE') {
      const targetSiblings = items.filter(
        (x) => x.id !== item.id && x.priority_type === nextType
      );
      nextRank =
        targetSiblings.reduce((max, x) => Math.max(max, x.priority_rank), 0) + 1;
    }

    const updates: Array<{
      id: string;
      priority_type: PriorityType | null;
      priority_rank: number;
    }> = [{ id: item.id, priority_type: nextType, priority_rank: nextRank }];

    if (oldType !== null && oldType !== 'ROUTINE') {
      const remainingOld = items
        .filter((x) => x.id !== item.id && x.priority_type === oldType)
        .sort((a, b) => a.priority_rank - b.priority_rank);
      remainingOld.forEach((row, idx) => {
        const expected = idx + 1;
        if (row.priority_rank !== expected) {
          updates.push({ id: row.id, priority_type: oldType, priority_rank: expected });
        }
      });
    }

    const updateMap = new Map(updates.map((u) => [u.id, u]));
    setItems((prev) =>
      sortPlannerItems(
        prev.map((row) => {
          const u = updateMap.get(row.id);
          return u
            ? { ...row, priority_type: u.priority_type, priority_rank: u.priority_rank }
            : row;
        })
      )
    );

    const results = await Promise.all(
      updates.map((u) =>
        supabase
          .from('planner')
          .update({ priority_type: u.priority_type, priority_rank: u.priority_rank })
          .eq('id', u.id)
      )
    );

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setErrorMsg(`우선순위 변경 실패: ${failed.error.message}`);
      fetchSchedule(scope, anchorDate);
    }
  };

  // 드래그 결과 사전 계산 (미리보기 배지와 실제 드롭 결과를 100% 일치시킴)
  const computeReorderedItems = useCallback(
    (sourceId: string, targetId: string, position: 'before' | 'after') => {
      if (!sourceId || sourceId === targetId) return null;

      const sourceItem = items.find((i) => i.id === sourceId);
      const targetItem = items.find((i) => i.id === targetId);
      if (!sourceItem || !targetItem) return null;

      const newType = targetItem.priority_type;

      const withoutSource = items.filter((i) => i.id !== sourceId);
      const targetIdx = withoutSource.findIndex((i) => i.id === targetId);
      if (targetIdx === -1) return null;

      const insertIdx = position === 'before' ? targetIdx : targetIdx + 1;
      const movedItem: PlannerItem = { ...sourceItem, priority_type: newType };
      const reordered = [
        ...withoutSource.slice(0, insertIdx),
        movedItem,
        ...withoutSource.slice(insertIdx),
      ];

      const counters = new Map<string, number>();
      const normalized = reordered.map((row) => {
        if (row.priority_type === null || row.priority_type === 'ROUTINE') {
          return { ...row, priority_rank: 1 };
        }
        const nextRank = (counters.get(row.priority_type) || 0) + 1;
        counters.set(row.priority_type, nextRank);
        return { ...row, priority_rank: nextRank };
      });

      const finalSorted = sortPlannerItems(normalized);
      const movedAfter = finalSorted.find((x) => x.id === sourceId);

      return {
        finalSorted,
        newType,
        newRank: movedAfter?.priority_rank ?? 1,
      };
    },
    [items]
  );

  // 현재 드래그 위치의 실시간 미리보기 결과
  const dragPreview = useMemo(() => {
    if (!draggedId || !dropIndicator) return null;
    return computeReorderedItems(
      draggedId,
      dropIndicator.targetId,
      dropIndicator.position
    );
  }, [draggedId, dropIndicator, computeReorderedItems]);

  // 8. 드래그 앤 드롭: 타 우선순위 구간으로 이동 시 priority_type 자동 변경 + 순번 1씩 재정렬
  const handleDropOnRow = async (
    targetId: string,
    position: 'before' | 'after'
  ) => {
    const sourceId = draggedId;
    setDraggedId(null);
    setDropIndicator(null);

    if (!sourceId || sourceId === targetId) return;

    const result = computeReorderedItems(sourceId, targetId, position);
    if (!result) return;

    const { finalSorted, newType, newRank } = result;
    const originalMap = new Map(items.map((i) => [i.id, i]));
    const changedRows = finalSorted.filter((row) => {
      const orig = originalMap.get(row.id);
      return (
        orig &&
        (orig.priority_type !== row.priority_type ||
          orig.priority_rank !== row.priority_rank)
      );
    });

    setItems(finalSorted);

    if (changedRows.length === 0) return;

    const results = await Promise.all(
      changedRows.map((row) =>
        supabase
          .from('planner')
          .update({
            priority_type: row.priority_type,
            priority_rank: row.priority_rank,
          })
          .eq('id', row.id)
      )
    );

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setErrorMsg(`순서 저장 실패: ${failed.error.message}`);
      fetchSchedule(scope, anchorDate);
    } else {
      const label = formatPriorityLabel(newType, newRank);
      setToastMsg(`우선순위가 ${label}(으)로 재배치되었습니다.`);
    }
  };

  // 공통 헬퍼: 이동 대상 날짜의 priority_type별 최대 rank를 조회해 순번을 자동 재부여하며 이동
  const moveItemsWithAutoRank = useCallback(
    async (
      targets: PlannerItem[],
      targetScope: PlanScope,
      targetDate: string
    ): Promise<{ error: { code?: string; message: string } | null }> => {
      if (targets.length === 0) return { error: null };

      // 1) 이동 대상 날짜에 이미 존재하는 활성 일정의 priority_type, priority_rank 조회
      const { data: existingRows, error: fetchErr } = await supabase
        .from('planner')
        .select('id, priority_type, priority_rank')
        .is('deleted_at', null)
        .eq('plan_scope', targetScope)
        .eq('plan_date', targetDate);

      if (fetchErr) {
        return { error: fetchErr };
      }

      const movingIds = new Set(targets.map((t) => t.id));
      const maxRankByType = new Map<PriorityType, number>();

      (existingRows || []).forEach((row) => {
        if (movingIds.has(row.id as string)) return;
        const pType = row.priority_type as PriorityType | null;
        if (!pType || pType === 'ROUTINE') return;
        const rank = Number(row.priority_rank) || 0;
        const prevMax = maxRankByType.get(pType) ?? 0;
        if (rank > prevMax) {
          maxRankByType.set(pType, rank);
        }
      });

      // 2) 이월 대상들의 기존 우선순위 순서(타입 -> rank -> 생성순)를 유지하며 다음 순번 부여
      const orderedTargets = sortPlannerItems(targets);
      const plannedUpdates = orderedTargets.map((item) => {
        if (!item.priority_type || item.priority_type === 'ROUTINE') {
          return { id: item.id, priority_rank: 1 };
        }
        const nextRank = (maxRankByType.get(item.priority_type) ?? 0) + 1;
        maxRankByType.set(item.priority_type, nextRank);
        return { id: item.id, priority_rank: nextRank };
      });

      // 3) 각 일정에 새 plan_date와 재계산된 priority_rank 반영
      const results = await Promise.all(
        plannedUpdates.map((u) =>
          supabase
            .from('planner')
            .update({ plan_date: targetDate, priority_rank: u.priority_rank })
            .eq('id', u.id)
        )
      );

      const failed = results.find((r) => r.error);
      if (failed?.error) {
        return { error: failed.error };
      }

      return { error: null };
    },
    []
  );

  // 9. 행 우측 화살표 -> 선택한 날짜로 일정 이동 (priority_type 유지 + RANK 자동 재부여)
  const handleMoveTaskDate = async (item: PlannerItem, pickedYmd: string) => {
    setPopover(null);
    const anchoredTarget = anchorDateForScope(pickedYmd, item.plan_scope);

    if (anchoredTarget === item.plan_date) return;

    const { error } = await moveItemsWithAutoRank(
      [item],
      item.plan_scope,
      anchoredTarget
    );

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('이동할 날짜에 이미 동일한 루틴 일정이 존재합니다.');
      } else {
        setErrorMsg(`날짜 이동 실패: ${error.message}`);
      }
      return;
    }

    setItems((prev) => prev.filter((row) => row.id !== item.id));
    setToastMsg(
      `"${item.content || '(빈 일정)'}" 일정을 ${formatPeriodDisplay(
        anchoredTarget,
        item.plan_scope
      )}(으)로 이동했습니다.`
    );
    if (todayStr) fetchAuxiliary(todayStr);
  };

  // 10. 현재 DAY의 미완료 일정 -> 다음 날로 이월 (ROUTINE 제외 + RANK 자동 재부여)
  const handleRolloverToNextDay = async () => {
    if (scope !== 'DAY' || !anchorDate || isWorking) return;

    const targets = items.filter(
      (i) => !i.is_completed && i.priority_type !== 'ROUTINE'
    );
    if (targets.length === 0) {
      setToastMsg('다음 날로 이월할 미완료 일정(루틴 제외)이 없습니다.');
      return;
    }

    const nextDay = addDaysYmd(anchorDate, 1);
    const confirmed = window.confirm(
      `${formatPeriodDisplay(anchorDate, 'DAY')}의 미완료 일정 ${targets.length}건(루틴 제외)을 다음 날(${formatPeriodDisplay(
        nextDay,
        'DAY'
      )})로 이월할까요?`
    );
    if (!confirmed) return;

    setIsWorking(true);
    setErrorMsg('');

    const { error } = await moveItemsWithAutoRank(targets, 'DAY', nextDay);
    setIsWorking(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('다음 날에 이미 동일한 루틴 일정이 존재해 이월할 수 없습니다.');
      } else {
        setErrorMsg(`이월 실패: ${error.message}`);
      }
      return;
    }

    const movedIdSet = new Set(targets.map((t) => t.id));
    setItems((prev) => prev.filter((row) => !movedIdSet.has(row.id)));
    setToastMsg(
      `${targets.length}건의 미완료 일정을 ${formatPeriodDisplay(nextDay, 'DAY')}로 이월했습니다.`
    );
    if (todayStr) fetchAuxiliary(todayStr);
  };

  // 11. 과거 밀린 미완료 일정 전체 -> 오늘로 한 번에 끌어오기 (ROUTINE 제외 + RANK 자동 재부여)
  const handlePullOverdueToToday = async () => {
    if (!todayStr || isWorking) return;
    if (overdueCount === 0) {
      setToastMsg('과거에 밀린 미완료 일정이 없습니다.');
      return;
    }

    const confirmed = window.confirm(
      `오늘(${formatPeriodDisplay(todayStr, 'DAY')}) 이전의 밀린 미완료 일정 ${overdueCount}건(루틴 제외)을 오늘로 모두 끌어올까요?`
    );
    if (!confirmed) return;

    setIsWorking(true);
    setErrorMsg('');

    const { data: overdueRows, error: fetchErr } = await supabase
      .from('planner')
      .select(PLANNER_SELECT)
      .is('deleted_at', null)
      .eq('plan_scope', 'DAY')
      .eq('is_completed', false)
      .lt('plan_date', todayStr)
      .or('priority_type.is.null,priority_type.neq.ROUTINE');

    if (fetchErr) {
      setIsWorking(false);
      setErrorMsg(`밀린 일정 조회 실패: ${fetchErr.message}`);
      return;
    }

    const targets = ((overdueRows || []) as PlannerItem[]).map((row) => ({
      ...row,
      tags: Array.isArray(row.tags) ? row.tags : [],
    }));

    if (targets.length === 0) {
      setIsWorking(false);
      setOverdueCount(0);
      setToastMsg('과거에 밀린 미완료 일정이 없습니다.');
      return;
    }

    const { error } = await moveItemsWithAutoRank(targets, 'DAY', todayStr);
    setIsWorking(false);

    if (error) {
      setErrorMsg(`밀린 일정 끌어오기 실패: ${error.message}`);
      return;
    }

    setOverdueCount(0);
    setToastMsg(
      `과거 밀린 일정 ${targets.length}건을 오늘(${formatPeriodDisplay(todayStr, 'DAY')})로 가져왔습니다.`
    );

    if (scope === 'DAY' && selectedDate === todayStr) {
      fetchSchedule('DAY', todayStr);
    } else {
      setScope('DAY');
      setSelectedDate(todayStr);
    }
  };

  const isPastDay = Boolean(
    scope === 'DAY' && todayStr && anchorDate && anchorDate < todayStr
  );

  const pastIncompleteRoutineCount = useMemo(
    () =>
      isPastDay
        ? items.filter((i) => i.priority_type === 'ROUTINE' && !i.is_completed).length
        : 0,
    [isPastDay, items]
  );

  const visibleItems = useMemo(() => {
    if (!isPastDay || !hideIncompleteRoutines) return items;
    return items.filter(
      (i) => !(i.priority_type === 'ROUTINE' && !i.is_completed)
    );
  }, [items, isPastDay, hideIncompleteRoutines]);

  const completedCount = useMemo(
    () => visibleItems.filter((i) => i.is_completed).length,
    [visibleItems]
  );

  const rolloverEligibleCount = useMemo(
    () => items.filter((i) => !i.is_completed && i.priority_type !== 'ROUTINE').length,
    [items]
  );

  const isReady = Boolean(todayStr && anchorDate);

  return (
    <main className="min-h-screen bg-[#f6f6f4] px-4 sm:px-8 py-7">
      <div className="max-w-[1160px] mx-auto">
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
              플래너
            </h1>
          </div>

          <div className="justify-self-end flex items-center gap-2 text-xs font-extrabold text-slate-600">
            <span className="bg-white border border-slate-200 px-2.5 py-1 rounded-lg shadow-xs">
              총 {visibleItems.length}건
              {visibleItems.length > 0 && (
                <span className="text-emerald-600 ml-1.5">
                  (완료 {completedCount})
                </span>
              )}
            </span>
          </div>
        </header>

        {/* 상단 컨트롤 바: 3열 그리드(1fr / auto / 1fr)로 중앙 날짜 UI를 정중앙에 고정 */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-3 mb-4">
          {/* 좌측: 루틴 등록 + DAY 이월 버튼 */}
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
            <button
              type="button"
              disabled={!isReady}
              onClick={() => setRoutineModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Repeat className="w-4 h-4" /> 루틴 등록
            </button>

            {scope === 'DAY' && (
              <>
                <button
                  type="button"
                  disabled={!isReady || isWorking || rolloverEligibleCount === 0}
                  onClick={handleRolloverToNextDay}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 disabled:opacity-40 cursor-pointer transition-colors"
                  title="현재 날짜의 미완료 일정(루틴 제외)을 다음 날로 이동"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5 text-[#1b4d5c]" />
                  다음 날 이월
                  {rolloverEligibleCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-[10px]">
                      {rolloverEligibleCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!isReady || isWorking || overdueCount === 0}
                  onClick={handlePullOverdueToToday}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-xl border transition-colors disabled:opacity-40 cursor-pointer ${
                    overdueCount > 0
                      ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-slate-500 border-slate-200'
                  }`}
                  title="오늘 이전의 미완료 일정(루틴 제외)을 오늘로 한 번에 가져오기"
                >
                  <History className="w-3.5 h-3.5 text-amber-600" />
                  밀린 일정 가져오기
                  {overdueCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px]">
                      {overdueCount}
                    </span>
                  )}
                </button>
              </>
            )}
          </div>

          {/* 정중앙: 기간 이동 화살표 + 클릭 가능한 날짜 박스 */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={!isReady}
              onClick={() => handleMovePeriod(-1)}
              className="w-9 h-9 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-40 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              aria-label="이전 기간"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              disabled={!isReady}
              onClick={(e) => {
                const pos = calcPopoverPos(e.currentTarget, 268, 330);
                setPopover((prev) =>
                  prev?.kind === 'headerCalendar'
                    ? null
                    : { kind: 'headerCalendar', ...pos }
                );
              }}
              className="min-w-[175px] px-4 py-2 rounded-xl bg-[#e68452] hover:bg-[#d87543] text-white font-black text-base sm:text-lg shadow-sm flex flex-col items-center justify-center leading-tight cursor-pointer transition-colors"
              title="클릭하여 달력에서 날짜 선택"
            >
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="w-4 h-4 opacity-85" />
                {isReady ? formatPeriodDisplay(anchorDate, scope) : '로딩 중...'}
                {isReady && scope === 'DAY' && (
                  <span className="text-xs font-bold opacity-90">
                    ({getKoreanWeekday(anchorDate)})
                  </span>
                )}
              </span>
              {isReady && scope === 'WEEK' && (
                <span className="text-[10px] font-bold opacity-90 mt-0.5">
                  {formatWeekRangeHint(anchorDate)}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={!isReady}
              onClick={() => handleMovePeriod(1)}
              className="w-9 h-9 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-40 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              aria-label="다음 기간"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* 우측: 일간 / 주간 / 월간 탭 */}
          <div className="flex items-center justify-center lg:justify-end">
            <div className="inline-flex rounded-xl bg-[#1b4d5c] p-1 shadow-sm">
              {(
                [
                  { key: 'DAY', label: '일간' },
                  { key: 'WEEK', label: '주간' },
                  { key: 'MONTH', label: '월간' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleScopeChange(tab.key)}
                  className={`px-3.5 py-1.5 text-xs sm:text-sm font-extrabold rounded-lg transition-all cursor-pointer ${
                    scope === tab.key
                      ? 'bg-white text-[#1b4d5c] shadow-sm'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 에러 / 상태 메시지 */}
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

        {/* 노션 스타일 플래너 리스트 보드 */}
        <section className="relative bg-white rounded-2xl border border-slate-200 shadow-sm">
          {(isLoading || !isReady) && (
            <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] z-20 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold text-[#1b4d5c]">
              <Loader2 className="w-5 h-5 animate-spin" /> 일정을 불러오는 중...
            </div>
          )}

          {/* 과거 날짜 전용 바: 미완료 루틴 숨기기 토글 */}
          {isPastDay && (
            <div className="px-4 py-2 bg-sky-50/70 border-b border-slate-200 rounded-t-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-600">
                과거 기록 보기
                {pastIncompleteRoutineCount > 0 && (
                  <span className="ml-1.5 text-slate-400 font-semibold">
                    (미완료 루틴 {pastIncompleteRoutineCount}건)
                  </span>
                )}
              </span>

              <button
                type="button"
                onClick={() => setHideIncompleteRoutines((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-extrabold transition-colors cursor-pointer ${
                  hideIncompleteRoutines
                    ? 'bg-[#1b4d5c] text-white border-[#1b4d5c]'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {hideIncompleteRoutines ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> 미완료 루틴 숨김 중
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" /> 미완료 루틴 숨기기
                  </>
                )}
              </button>
            </div>
          )}

          {/* 리스트 헤더 */}
          <div
            className={`grid grid-cols-[56px_1fr_132px_44px] sm:grid-cols-[64px_1fr_150px_48px] items-center px-3 sm:px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider ${
              isPastDay ? '' : 'rounded-t-2xl'
            }`}
          >
            <div className="text-center">완료</div>
            <div>일정 (클릭하여 편집 · 드래그하여 우선순위 조정)</div>
            <div className="text-center">우선순위</div>
            <div className="text-center">이동</div>
          </div>

          {/* 일정 행 목록 */}
          <div className="min-h-[280px]">
            {visibleItems.length === 0 && !isLoading ? (
              <div className="py-16 text-center text-sm font-bold text-slate-400 space-y-2">
                {items.length > 0 && isPastDay && hideIncompleteRoutines ? (
                  <>
                    <p>
                      완료된 일정이 없으며, 미완료 루틴 {pastIncompleteRoutineCount}건이 숨겨져 있습니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => setHideIncompleteRoutines(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer"
                    >
                      미완료 루틴 다시 보기
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      {isReady && formatPeriodDisplay(anchorDate, scope)}에 등록된 일정이 없습니다.
                    </div>
                    <div className="text-xs font-medium">
                      아래 <strong>+ 새 일정</strong>을 눌러 바로 추가해 보세요.
                    </div>
                  </>
                )}
              </div>
            ) : (
              visibleItems.map((item, idx) => {
                const prevItem = idx > 0 ? visibleItems[idx - 1] : null;
                const isGroupBoundary =
                  prevItem !== null && prevItem.priority_type !== item.priority_type;

                const isEditing = editingContentId === item.id;
                const isDragging = draggedId === item.id;
                const dropPos =
                  dropIndicator?.targetId === item.id ? dropIndicator.position : null;
                const pMeta = item.priority_type
                  ? PRIORITY_META[item.priority_type]
                  : null;
                const priorityLabel = formatPriorityLabel(
                  item.priority_type,
                  item.priority_rank
                );
                const isPastIncompleteRoutine =
                  isPastDay &&
                  item.priority_type === 'ROUTINE' &&
                  !item.is_completed;

                return (
                  <Fragment key={item.id}>
                    {/* 우선순위 타입 경계 구분선 */}
                    {isGroupBoundary && (
                      <div
                        aria-hidden="true"
                        className="h-1.5 bg-slate-100/85 border-y border-slate-200/75"
                      />
                    )}

                    <div
                      draggable={!isEditing}
                      onDragStart={(e) => {
                        if (isEditing) {
                          e.preventDefault();
                          return;
                        }
                        setDraggedId(item.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', item.id);
                      }}
                      onDragOver={(e) => {
                        if (!draggedId || draggedId === item.id) return;
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos =
                          e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        setDropIndicator((prev) =>
                          prev?.targetId === item.id && prev.position === pos
                            ? prev
                            : { targetId: item.id, position: pos }
                        );
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDropIndicator((prev) =>
                            prev?.targetId === item.id ? null : prev
                          );
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos =
                          e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        handleDropOnRow(item.id, pos);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDropIndicator(null);
                      }}
                      className={`group relative grid grid-cols-[56px_1fr_132px_44px] sm:grid-cols-[64px_1fr_150px_48px] items-center px-3 sm:px-4 py-2.5 transition-all ${
                        idx > 0 && !isGroupBoundary ? 'border-t border-slate-100' : ''
                      } ${
                        isDragging
                          ? 'opacity-40 bg-slate-100'
                          : isPastIncompleteRoutine
                          ? 'opacity-60 hover:opacity-100 hover:bg-slate-50/90'
                          : 'hover:bg-slate-50/90'
                      }`}
                    >
                      {/* 드래그 드롭 위치 가이드 라인 + 이동 결과 실시간 미리보기 배지 */}
                      {dropPos && dragPreview && (
                        <div
                          className={`pointer-events-none absolute left-3 right-3 z-20 flex items-center ${
                            dropPos === 'before'
                              ? 'top-0 -translate-y-1/2'
                              : 'bottom-0 translate-y-1/2'
                          }`}
                        >
                          <div
                            className={`flex-1 h-[3px] rounded-full ${
                              dragPreview.newType
                                ? PRIORITY_META[dragPreview.newType].dotColor
                                : 'bg-slate-400'
                            }`}
                          />
                          <span
                            className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-black border shadow-sm whitespace-nowrap ${
                              dragPreview.newType
                                ? PRIORITY_META[dragPreview.newType].pillClass
                                : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            → {formatPriorityLabel(dragPreview.newType, dragPreview.newRank)}
                          </span>
                        </div>
                      )}

                      {/* 1열: 드래그 핸들 + 노션 스타일 완료 토글 알약 */}
                      <div className="flex items-center justify-center gap-1">
                        <span
                          className="text-slate-300 group-hover:text-slate-500 cursor-grab active:cursor-grabbing"
                          title="드래그하여 우선순위 이동"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>

                        <button
                          type="button"
                          onClick={() => handleToggleComplete(item)}
                          className={`w-7 h-5 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                            item.is_completed
                              ? 'bg-emerald-100 border-emerald-300'
                              : 'bg-slate-100 border-slate-200 hover:border-slate-300'
                          }`}
                          title={item.is_completed ? '완료 취소' : '완료 표시'}
                          aria-label="완료 토글"
                        >
                          <span
                            className={`w-2 h-2 rounded-full transition-colors ${
                              item.is_completed ? 'bg-emerald-600' : 'bg-slate-400'
                            }`}
                          />
                        </button>
                      </div>

                      {/* 2열: 문서 아이콘(상세 모달) + 내용 인라인 편집 + 부가 뱃지 */}
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPopover(null);
                            setDetailTarget(item);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-[#1b4d5c] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                          title="상세 메모·시간·태그·삭제 열기"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={contentDraft}
                              onChange={(e) => setContentDraft(e.target.value)}
                              onBlur={() => commitContentEdit(item)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                  e.preventDefault();
                                  commitContentEdit(item);
                                }
                                if (e.key === 'Escape') {
                                  setEditingContentId(null);
                                }
                              }}
                              placeholder="일정 내용을 입력하고 Enter..."
                              className="w-full bg-white border border-[#1b4d5c] rounded-lg px-2.5 py-1 text-sm font-bold text-slate-900 outline-none"
                            />
                          ) : (
                            <div
                              onClick={() => {
                                setEditingContentId(item.id);
                                setContentDraft(item.content || '');
                              }}
                              className="cursor-text min-h-[24px] flex flex-wrap items-center gap-x-2 gap-y-0.5"
                            >
                              <span
                                className={`text-sm font-bold break-words ${
                                  item.is_completed
                                    ? 'line-through text-slate-400'
                                    : item.content?.trim()
                                    ? 'text-slate-800'
                                    : 'text-slate-300 italic font-medium'
                                }`}
                              >
                                {item.content?.trim() || '일정 내용을 입력하세요...'}
                              </span>

                              {/* 시각 / 메모 / 루틴 / 태그 미니 표시 */}
                              {item.plan_time && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-bold text-pink-700 bg-pink-50 px-1.5 py-0.5 rounded">
                                  <Clock className="w-3 h-3" />
                                  {item.plan_time.slice(0, 5)}
                                </span>
                              )}
                              {item.routine_id && (
                                <span
                                  className="inline-flex items-center text-sky-600"
                                  title="자동 등록된 루틴"
                                >
                                  <Repeat className="w-3 h-3" />
                                </span>
                              )}
                              {item.memo && (
                                <span
                                  className="inline-flex items-center text-slate-400"
                                  title={item.memo}
                                >
                                  <StickyNote className="w-3 h-3" />
                                </span>
                              )}
                              {item.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 3열: 우선순위 배지 (클릭하여 빠른 변경) */}
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            const pos = calcPopoverPos(e.currentTarget, 220, 280, true);
                            setPopover((prev) =>
                              prev?.kind === 'priorityPicker' && prev.item.id === item.id
                                ? null
                                : { kind: 'priorityPicker', item, ...pos }
                            );
                          }}
                          className={`min-w-[92px] px-2.5 py-1 rounded-md text-xs font-extrabold tracking-wide border transition-transform hover:scale-105 cursor-pointer ${
                            pMeta
                              ? pMeta.pillClass
                              : 'bg-slate-50 text-slate-400 border-dashed border-slate-300 hover:border-slate-400'
                          }`}
                          title="클릭하여 우선순위 변경"
                        >
                          {priorityLabel}
                        </button>
                      </div>

                      {/* 4열: 날짜 이동 화살표 버튼 */}
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            const pos = calcPopoverPos(e.currentTarget, 268, 340, true);
                            setPopover((prev) =>
                              prev?.kind === 'moveCalendar' && prev.item.id === item.id
                                ? null
                                : { kind: 'moveCalendar', item, ...pos }
                            );
                          }}
                          className="w-8 h-8 rounded-lg bg-[#1b4d5c] hover:bg-[#133844] text-white flex items-center justify-center shadow-xs cursor-pointer transition-colors"
                          title="다른 날짜로 일정 이동"
                          aria-label="날짜 이동"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </Fragment>
                );
              })
            )}
          </div>

          {/* 최하단: + 새 일정 버튼 */}
          <button
            type="button"
            disabled={!isReady || isWorking}
            onClick={handleAddEmptyTask}
            className="w-full px-4 py-3 border-t border-slate-200 rounded-b-2xl flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-[#1b4d5c] hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 새 일정
          </button>
        </section>

        {/* 하단 조작 힌트 */}
        <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
          Tip: 행을 드래그하면 이동될 우선순위 배지가 미리 표시되며, 놓는 즉시 타입과 순번이 자동 재배치됩니다.
        </p>
      </div>

      {/* 플로팅 팝오버 (상단 달력 / 행 날짜 이동 달력 / 우선순위 선택기) */}
      {popover && (
        <div
          ref={popoverRef}
          className="fixed z-50"
          style={{ top: popover.top, left: popover.left }}
        >
          {popover.kind === 'headerCalendar' && (
            <MiniCalendar
              selectedDate={selectedDate}
              todayStr={todayStr}
              title={
                scope === 'DAY'
                  ? '이동할 날짜 선택'
                  : scope === 'WEEK'
                  ? '선택한 날짜가 속한 주로 이동'
                  : '선택한 날짜가 속한 월로 이동'
              }
              onSelect={(ymd) => {
                setSelectedDate(ymd);
                setPopover(null);
              }}
            />
          )}

          {popover.kind === 'moveCalendar' && (
            <MiniCalendar
              selectedDate={popover.item.plan_date}
              todayStr={todayStr}
              title={`"${(popover.item.content || '빈 일정').slice(0, 14)}" 이동할 날짜`}
              onSelect={(ymd) => handleMoveTaskDate(popover.item, ymd)}
            />
          )}

          {popover.kind === 'priorityPicker' && (
            <div className="w-[220px] bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-extrabold text-slate-400 uppercase">
                우선순위 타입 선택
              </div>
              {PRIORITY_ORDER.map((pt) => {
                const meta = PRIORITY_META[pt];
                const isSelected = popover.item.priority_type === pt;
                return (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => handleQuickPriorityChange(popover.item, pt)}
                    className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-slate-100 ring-1 ring-slate-300' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-extrabold border ${meta.pillClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 truncate ml-2">
                      {meta.desc.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 루틴 관리 모달 */}
      {routineModalOpen && (
        <RoutineModal
          routines={routines}
          todayStr={todayStr}
          onClose={() => setRoutineModalOpen(false)}
          onChanged={async () => {
            await fetchAuxiliary(todayStr);
            await fetchSchedule(scope, anchorDate);
          }}
        />
      )}

      {/* 일정 상세 편집 모달 */}
      {detailTarget && (
        <TaskDetailModal
          item={detailTarget}
          parentCandidates={parentCandidates}
          onClose={() => setDetailTarget(null)}
          onSaved={(msg) => {
            setDetailTarget(null);
            setToastMsg(msg);
            fetchSchedule(scope, anchorDate);
            if (todayStr) fetchAuxiliary(todayStr);
          }}
        />
      )}
    </main>
  );
}