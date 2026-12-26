'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Loader2,
  AlertCircle,
  X,
  Save,
  Trash2,
  Link2,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ProjectItem,
  type ProjectTaskItem,
  type PlannerLinkOption,
  type KanbanStatus,
  type TaskType,
  type TaskPriority,
  KANBAN_STATUSES,
  KANBAN_STICKY_STYLES,
  TASK_TYPES,
  TASK_PRIORITIES,
  sanitizeFourDigitDate,
  isValidFourDigitDate,
  formatPlannerOptionLabel,
  formatKstDateTime,
  makeSafeDeletedAt,
  normalizeTaskRow,
  normalizePlannerLinkRow,
} from '@/lib/projectTypes';

type Props = {
  projects: ProjectItem[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  onToast: (msg: string) => void;
};

type DropIndicator = {
  status: KanbanStatus;
  index: number;
};

const PLANNER_LINK_SELECT =
  'id, content, plan_scope, plan_date, is_completed, tags';

/** 연동된 플래너 항목의 완료 상태를 양방향 동기화 */
async function syncLinkedPlannerCompletion(
  plannerId: string,
  nextCompleted: boolean
): Promise<string | null> {
  const { error } = await supabase
    .from('planner')
    .update({
      is_completed: nextCompleted,
      completed_at: nextCompleted ? new Date().toISOString() : null,
    })
    .eq('id', plannerId)
    .is('deleted_at', null);

  return error ? error.message : null;
}

export default function KanbanBoardTab({
  projects,
  selectedProjectId,
  onSelectProject,
  onToast,
}: Props) {
  const [tasks, setTasks] = useState<ProjectTaskItem[]>([]);
  const [plannerItems, setPlannerItems] = useState<PlannerLinkOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 드래그 앤 드롭 상태
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);

  // 더블 클릭 UPSERT 모달 상태
  const [editingTask, setEditingTask] = useState<ProjectTaskItem | null>(null);

  const selectedProjectName = useMemo(
    () => projects.find((p) => p.id === selectedProjectId)?.name || '',
    [projects, selectedProjectId]
  );

  const plannerMap = useMemo(
    () => new Map(plannerItems.map((p) => [p.id, p])),
    [plannerItems]
  );

  const fetchTasks = useCallback(async () => {
    if (!selectedProjectId) {
      setTasks([]);
      setPlannerItems([]);
      return;
    }

    setIsLoading(true);
    setErrorMsg('');

    const [tasksRes, openPlannersRes] = await Promise.all([
      supabase
        .from('project_tasks')
        .select('*')
        .eq('project_id', selectedProjectId)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('planner')
        .select(PLANNER_LINK_SELECT)
        .is('deleted_at', null)
        .eq('is_completed', false)
        .order('plan_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(300),
    ]);

    if (tasksRes.error) {
      setErrorMsg(`칸반 태스크 불러오기 실패: ${tasksRes.error.message}`);
      setIsLoading(false);
      return;
    }

    const loadedTasks = (tasksRes.data || []).map((row) =>
      normalizeTaskRow(row as Record<string, unknown>)
    );
    setTasks(loadedTasks);

    const openPlanners = !openPlannersRes.error
      ? (openPlannersRes.data || []).map((row) =>
          normalizePlannerLinkRow(row as Record<string, unknown>)
        )
      : [];

    // 이미 연동된 플래너 중 완료되었거나 미완료 목록에 없는 항목도 함께 조회
    const openIdSet = new Set(openPlanners.map((p) => p.id));
    const missingLinkedIds = Array.from(
      new Set(
        loadedTasks
          .map((t) => t.planner_id)
          .filter((id): id is string => Boolean(id && !openIdSet.has(id)))
      )
    );

    let extraLinkedPlanners: PlannerLinkOption[] = [];
    if (missingLinkedIds.length > 0) {
      const { data: extraData } = await supabase
        .from('planner')
        .select(PLANNER_LINK_SELECT)
        .in('id', missingLinkedIds)
        .is('deleted_at', null);

      if (extraData) {
        extraLinkedPlanners = extraData.map((row) =>
          normalizePlannerLinkRow(row as Record<string, unknown>)
        );
      }
    }

    setPlannerItems([...openPlanners, ...extraLinkedPlanners]);
    setIsLoading(false);
  }, [selectedProjectId]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<KanbanStatus, ProjectTaskItem[]> = {
      TO_DO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      DONE: [],
    };
    tasks.forEach((t) => {
      grouped[t.board_status]?.push(t);
    });
    KANBAN_STATUSES.forEach((st) => {
      grouped[st].sort(
        (a, b) =>
          a.sort_order - b.sort_order ||
          a.created_at.localeCompare(b.created_at)
      );
    });
    return grouped;
  }, [tasks]);

  // [내용 추가] 클릭 시 TO_DO 컬럼에 빈 포스트잇 즉시 추가
  const handleQuickAddTodo = async () => {
    if (!selectedProjectId || isCreating) return;
    setIsCreating(true);
    setErrorMsg('');

    const currentTodo = tasksByStatus.TO_DO;
    const nextOrder =
      currentTodo.length > 0
        ? Math.max(...currentTodo.map((t) => t.sort_order)) + 1
        : 0;

    const { data, error } = await supabase
      .from('project_tasks')
      .insert({
        project_id: selectedProjectId,
        title: '새 작업',
        description: null,
        board_status: 'TO_DO',
        sort_order: nextOrder,
      })
      .select('*')
      .single();

    setIsCreating(false);

    if (error || !data) {
      setErrorMsg(`포스트잇 추가 실패: ${error?.message || '알 수 없는 오류'}`);
      return;
    }

    const created = normalizeTaskRow(data as Record<string, unknown>);
    setTasks((prev) => [...prev, created]);
    onToast('TO_DO 컬럼에 새 포스트잇이 추가되었습니다. 더블 클릭해 내용을 입력하세요.');
  };

  // 드래그 종료 시 다른 컬럼 이동 및 같은 컬럼 내 순서(sort_order) 영구 반영 + 플래너 양방향 완료 동기화
  const handleDropAt = async (targetStatus: KanbanStatus, targetIndex: number) => {
    const movingId = draggedTaskId;
    setDraggedTaskId(null);
    setDropIndicator(null);

    if (!movingId) return;
    const movingTask = tasks.find((t) => t.id === movingId);
    if (!movingTask) return;

    const sourceStatus = movingTask.board_status;
    const sourceList = [...tasksByStatus[sourceStatus]];
    const sourceIdx = sourceList.findIndex((t) => t.id === movingId);
    if (sourceIdx < 0) return;

    // 같은 컬럼 내 제자리 드롭이면 무시
    if (
      sourceStatus === targetStatus &&
      (targetIndex === sourceIdx || targetIndex === sourceIdx + 1)
    ) {
      return;
    }

    const updatedCols: Record<KanbanStatus, ProjectTaskItem[]> = {
      TO_DO: [...tasksByStatus.TO_DO],
      IN_PROGRESS: [...tasksByStatus.IN_PROGRESS],
      IN_REVIEW: [...tasksByStatus.IN_REVIEW],
      DONE: [...tasksByStatus.DONE],
    };

    const [removed] = updatedCols[sourceStatus].splice(sourceIdx, 1);
    const adjustedIndex =
      sourceStatus === targetStatus && sourceIdx < targetIndex
        ? targetIndex - 1
        : targetIndex;

    const nowIso = new Date().toISOString();
    const movedCopy: ProjectTaskItem = {
      ...removed,
      board_status: targetStatus,
      completed_at:
        targetStatus === 'DONE'
          ? removed.completed_at || nowIso
          : null,
      started_at:
        targetStatus !== 'TO_DO'
          ? removed.started_at || nowIso
          : removed.started_at,
    };

    updatedCols[targetStatus].splice(adjustedIndex, 0, movedCopy);

    // 영향받은 컬럼의 sort_order 순차 재계산
    const affectedStatuses = Array.from(new Set([sourceStatus, targetStatus]));
    const dbUpdates: Array<{
      id: string;
      board_status: KanbanStatus;
      sort_order: number;
    }> = [];

    affectedStatuses.forEach((st) => {
      updatedCols[st] = updatedCols[st].map((item, idx) => {
        if (item.sort_order !== idx || item.id === movingId) {
          dbUpdates.push({
            id: item.id,
            board_status: st,
            sort_order: idx,
          });
        }
        return { ...item, board_status: st, sort_order: idx };
      });
    });

    // 낙관적 UI 반영
    const nextAll: ProjectTaskItem[] = [
      ...updatedCols.TO_DO,
      ...updatedCols.IN_PROGRESS,
      ...updatedCols.IN_REVIEW,
      ...updatedCols.DONE,
    ];
    setTasks(nextAll);

    // DB 영구 저장
    const results = await Promise.all(
      dbUpdates.map((u) =>
        supabase
          .from('project_tasks')
          .update({ board_status: u.board_status, sort_order: u.sort_order })
          .eq('id', u.id)
          .select('*')
          .single()
      )
    );

    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setErrorMsg(`순서/상태 저장 실패: ${failed.error.message}`);
      fetchTasks();
      return;
    }

    // 트리거가 계산한 정확한 started_at / completed_at 동기화
    const syncedMap = new Map<string, ProjectTaskItem>();
    results.forEach((r) => {
      if (r.data) {
        const norm = normalizeTaskRow(r.data as Record<string, unknown>);
        syncedMap.set(norm.id, norm);
      }
    });

    if (syncedMap.size > 0) {
      setTasks((prev) => prev.map((t) => syncedMap.get(t.id) || t));
    }

    // 연동된 플래너 항목 양방향 완료/미완료 동기화
    if (movingTask.planner_id) {
      const movedToDone = sourceStatus !== 'DONE' && targetStatus === 'DONE';
      const reopenedFromDone =
        sourceStatus === 'DONE' && targetStatus !== 'DONE';

      if (movedToDone || reopenedFromDone) {
        const nextCompleted = movedToDone;
        const syncErr = await syncLinkedPlannerCompletion(
          movingTask.planner_id,
          nextCompleted
        );

        if (syncErr) {
          setErrorMsg(`연동된 플래너 상태 동기화 실패: ${syncErr}`);
        } else {
          setPlannerItems((prev) =>
            prev.map((p) =>
              p.id === movingTask.planner_id
                ? { ...p, is_completed: nextCompleted }
                : p
            )
          );
          onToast(
            nextCompleted
              ? `"${movingTask.title}" 완료 처리와 함께 연동된 플래너 일정도 완료 체크되었습니다.`
              : `"${movingTask.title}" 재오픈과 함께 연동된 플래너 일정도 미완료로 되돌렸습니다.`
          );
        }
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* 프로젝트 선택 드롭다운 & [내용 추가] */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={selectedProjectId || ''}
            onChange={(e) => onSelectProject(e.target.value)}
            disabled={projects.length === 0}
            className="min-w-[210px] px-4 py-2 rounded-xl bg-slate-200/85 border border-slate-300 text-sm font-black text-slate-900 cursor-pointer focus:border-[#1b4d5c] outline-none"
          >
            {projects.length === 0 ? (
              <option value="">등록된 프로젝트 없음</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          disabled={!selectedProjectId || isCreating}
          onClick={handleQuickAddTodo}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-40 cursor-pointer transition-colors"
        >
          {isCreating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Plus className="w-4 h-4" />
          )}
          내용 추가
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 4컬럼 칸반 보드 */}
      {!selectedProjectId ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-20 text-center text-sm font-bold text-slate-400">
          먼저 프로젝트 목록 탭에서 프로젝트를 등록해 주세요.
        </div>
      ) : (
        <div className="relative bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {isLoading && (
            <div className="absolute inset-0 z-20 bg-white/75 flex items-center justify-center gap-2 text-sm font-extrabold text-[#1b4d5c]">
              <Loader2 className="w-5 h-5 animate-spin" /> 칸반 보드를 불러오는 중...
            </div>
          )}

          <div className="overflow-x-auto">
            <div className="min-w-[900px] grid grid-cols-4 divide-x divide-slate-200">
              {KANBAN_STATUSES.map((status) => {
                const style = KANBAN_STICKY_STYLES[status];
                const colTasks = tasksByStatus[status];
                const isColumnEndTarget =
                  dropIndicator?.status === status &&
                  dropIndicator.index === colTasks.length;

                return (
                  <div
                    key={status}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (e.target === e.currentTarget) {
                        setDropIndicator({ status, index: colTasks.length });
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const idx =
                        dropIndicator && dropIndicator.status === status
                          ? dropIndicator.index
                          : colTasks.length;
                      handleDropAt(status, idx);
                    }}
                    className="flex flex-col min-h-[540px] bg-[#fafbfc]"
                  >
                    {/* 컬럼 헤더 */}
                    <div className="bg-[#1b4d5c] text-white py-3 px-3 text-center font-black text-xs sm:text-sm tracking-wide flex items-center justify-center gap-1.5">
                      <span>{style.label}</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[11px] font-extrabold">
                        {colTasks.length}
                      </span>
                    </div>

                    {/* 포스트잇 리스트 */}
                    <div
                      className="flex-1 p-3 space-y-3"
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (e.target === e.currentTarget) {
                          setDropIndicator({ status, index: colTasks.length });
                        }
                      }}
                    >
                      {colTasks.map((task, idx) => {
                        const isDragging = draggedTaskId === task.id;
                        const showTopLine =
                          dropIndicator?.status === status &&
                          dropIndicator.index === idx;
                        const showBottomLine =
                          dropIndicator?.status === status &&
                          dropIndicator.index === idx + 1 &&
                          idx === colTasks.length - 1;
                        const linkedPlanner = task.planner_id
                          ? plannerMap.get(task.planner_id) || null
                          : null;

                        return (
                          <div key={task.id} className="relative">
                            {showTopLine && (
                              <div className="h-1 rounded-full bg-[#1b4d5c] mb-2" />
                            )}

                            <div
                              draggable
                              onDragStart={(e) => {
                                setDraggedTaskId(task.id);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', task.id);
                              }}
                              onDragEnd={() => {
                                setDraggedTaskId(null);
                                setDropIndicator(null);
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                const isTopHalf =
                                  e.clientY < rect.top + rect.height / 2;
                                setDropIndicator({
                                  status,
                                  index: isTopHalf ? idx : idx + 1,
                                });
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                const isTopHalf =
                                  e.clientY < rect.top + rect.height / 2;
                                handleDropAt(status, isTopHalf ? idx : idx + 1);
                              }}
                              onDoubleClick={() => setEditingTask(task)}
                              style={{
                                backgroundColor: style.bg,
                                borderColor: style.border,
                              }}
                              className={`relative border-[1.5px] p-3.5 pb-5 shadow-sm cursor-grab active:cursor-grabbing select-none transition-all text-center ${
                                isDragging
                                  ? 'opacity-40 scale-[0.98]'
                                  : 'hover:shadow-md hover:-translate-y-0.5'
                              }`}
                              title="드래그해 순서·상태를 변경하거나 더블 클릭해 편집하세요"
                            >
                              {/* 제목 */}
                              <div className="text-sm font-black text-slate-900 break-words leading-snug">
                                {task.title}
                              </div>

                              {/* 상세 내용 */}
                              {task.description?.trim() && (
                                <p className="mt-2 text-xs font-medium text-slate-700 whitespace-pre-wrap break-words line-clamp-4 leading-relaxed">
                                  {task.description}
                                </p>
                              )}

                              {/* 플래너 연동 배지 */}
                              {linkedPlanner && (
                                <div className="mt-2 flex justify-center">
                                  <span
                                    className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full bg-white/75 border border-black/15 text-[10px] font-extrabold text-[#1b4d5c]"
                                    title={`플래너 연동: ${formatPlannerOptionLabel(linkedPlanner)}`}
                                  >
                                    {linkedPlanner.is_completed ? (
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                    ) : (
                                      <Link2 className="w-3 h-3 shrink-0" />
                                    )}
                                    <span className="truncate">
                                      플래너 {linkedPlanner.plan_date.slice(5)}
                                      {linkedPlanner.content?.trim()
                                        ? ` · ${linkedPlanner.content.trim()}`
                                        : ''}
                                    </span>
                                  </span>
                                </div>
                              )}

                              {/* 마감 기한 (DONE은 완료 시간 출력) */}
                              <div className="mt-2.5 pt-2 border-t border-black/10 text-[11px] font-mono font-bold text-slate-700">
                                {status === 'DONE'
                                  ? task.completed_at
                                    ? `완료: ${formatKstDateTime(task.completed_at)}`
                                    : '완료 시각 없음'
                                  : task.due_date
                                  ? `마감: ${task.due_date}`
                                  : '마감일 미정'}
                              </div>

                              {/* 포스트잇 우측 하단 접힌 모서리 */}
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute bottom-0 right-0 w-4 h-4"
                                style={{
                                  background: `linear-gradient(135deg, ${style.fold} 48%, #fafbfc 52%)`,
                                  borderTop: `1px solid ${style.border}`,
                                  borderLeft: `1px solid ${style.border}`,
                                }}
                              />
                            </div>

                            {showBottomLine && (
                              <div className="h-1 rounded-full bg-[#1b4d5c] mt-2" />
                            )}
                          </div>
                        );
                      })}

                      {colTasks.length === 0 && (
                        <div
                          className={`h-28 rounded-xl border-2 border-dashed flex items-center justify-center text-xs font-bold transition-colors ${
                            isColumnEndTarget
                              ? 'border-[#1b4d5c] bg-[#eef5f7] text-[#1b4d5c]'
                              : 'border-slate-200 text-slate-300'
                          }`}
                        >
                          여기로 포스트잇 드래그
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] font-semibold text-slate-400 text-right">
        Tip: 포스트잇을 더블 클릭해 플래너 일정을 연동하면 DONE 이동 시 플래너도 자동 완료(재오픈 시 미완료) 처리됩니다.
      </p>

      {/* 포스트잇 더블 클릭 UPSERT 모달 */}
      {editingTask && (
        <TaskFormModal
          task={editingTask}
          projectName={selectedProjectName}
          plannerItems={plannerItems}
          onClose={() => setEditingTask(null)}
          onSaved={(msg) => {
            setEditingTask(null);
            onToast(msg);
            fetchTasks();
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 칸반 포스트잇 UPSERT / 삭제 모달
 * ========================================================= */
function TaskFormModal({
  task,
  projectName,
  plannerItems,
  onClose,
  onSaved,
}: {
  task: ProjectTaskItem;
  projectName: string;
  plannerItems: PlannerLinkOption[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [boardStatus, setBoardStatus] = useState<KanbanStatus>(
    task.board_status
  );
  const [taskType, setTaskType] = useState<TaskType>(task.task_type);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState(task.due_date || '');
  const [plannerId, setPlannerId] = useState(task.planner_id || '');
  const [showAllPlanners, setShowAllPlanners] = useState(false);
  const [tagsText, setTagsText] = useState(task.tags.join(', '));

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // #프로젝트 또는 현재 프로젝트명 태그가 붙은 미완료 플래너 vs 전체 미완료 플래너
  const { taggedOptions, allOpenOptions } = useMemo(() => {
    const normalizedProj = projectName.trim().toLowerCase();
    const isProjectTagged = (p: PlannerLinkOption) =>
      p.tags.some((t) => {
        const clean = t.trim().replace(/^#+/, '').toLowerCase();
        return (
          clean === '프로젝트' ||
          (normalizedProj !== '' && clean === normalizedProj)
        );
      });

    const openList = plannerItems.filter((p) => !p.is_completed);
    const taggedList = openList.filter(isProjectTagged);

    return {
      taggedOptions: taggedList,
      allOpenOptions: openList,
    };
  }, [plannerItems, projectName]);

  const selectablePlanners = useMemo(() => {
    const base = showAllPlanners ? allOpenOptions : taggedOptions;
    if (plannerId && !base.some((p) => p.id === plannerId)) {
      const currentLinked = plannerItems.find((p) => p.id === plannerId);
      if (currentLinked) return [currentLinked, ...base];
    }
    return base;
  }, [showAllPlanners, allOpenOptions, taggedOptions, plannerId, plannerItems]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('태스크 제목을 입력하세요.');

    if (dueDate && !isValidFourDigitDate(dueDate)) {
      return setErrorMsg('마감 기한을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }

    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const nextPlannerId = plannerId || null;

    setIsSaving(true);
    const { error } = await supabase
      .from('project_tasks')
      .update({
        title: trimmedTitle,
        description: description.trim() || null,
        board_status: boardStatus,
        task_type: taskType,
        priority,
        due_date: dueDate || null,
        planner_id: nextPlannerId,
        tags: cleanTags,
      })
      .eq('id', task.id);

    if (error) {
      setIsSaving(false);
      setErrorMsg(`태스크 저장 실패: ${error.message}`);
      return;
    }

    // 연동된 플래너 항목 양방향 완료/미완료 동기화
    let syncNote = '';
    if (nextPlannerId) {
      const becameDone =
        boardStatus === 'DONE' &&
        (task.board_status !== 'DONE' || nextPlannerId !== task.planner_id);
      const reopenedFromDone =
        task.board_status === 'DONE' && boardStatus !== 'DONE';

      if (becameDone || reopenedFromDone) {
        const nextCompleted = becameDone;
        const syncErr = await syncLinkedPlannerCompletion(
          nextPlannerId,
          nextCompleted
        );
        if (syncErr) {
          setIsSaving(false);
          setErrorMsg(`태스크는 저장되었으나 플래너 동기화 실패: ${syncErr}`);
          return;
        }
        syncNote = nextCompleted
          ? ' (연동된 플래너 일정 완료 처리)'
          : ' (연동된 플래너 일정 미완료로 복구)';
      }
    }

    setIsSaving(false);
    onSaved(`"${trimmedTitle}" 태스크가 저장되었습니다.${syncNote}`);
  };

  const handleDelete = async () => {
    if (!window.confirm(`"${task.title}" 포스트잇을 삭제할까요?`)) return;

    setIsDeleting(true);
    const { error } = await supabase
      .from('project_tasks')
      .update({ deleted_at: makeSafeDeletedAt(task.created_at) })
      .eq('id', task.id);
    setIsDeleting(false);

    if (error) {
      setErrorMsg(`태스크 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${task.title}" 포스트잇이 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <h3 className="text-base font-extrabold">칸반 태스크 편집</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              제목 (title) *
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              상세 내용 · 체크리스트 (description)
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="세부 작업 내용을 입력하세요."
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                컬럼 상태
              </label>
              <select
                value={boardStatus}
                onChange={(e) => setBoardStatus(e.target.value as KanbanStatus)}
                className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
              >
                {KANBAN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                작업 유형
              </label>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
              >
                {TASK_TYPES.map((tt) => (
                  <option key={tt} value={tt}>
                    {tt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                우선순위
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold bg-white"
              >
                {TASK_PRIORITIES.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                마감 기한
              </label>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={dueDate}
                onChange={(e) =>
                  setDueDate(sanitizeFourDigitDate(e.target.value))
                }
                className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold"
              />
            </div>
          </div>

          {/* 플래너 일정 연동 */}
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1b4d5c]">
                <Link2 className="w-3.5 h-3.5" /> 플래너 일정 연동 (선택)
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllPlanners}
                  onChange={(e) => setShowAllPlanners(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1b4d5c]"
                />
                전체 미완료 보기 ({allOpenOptions.length})
              </label>
            </div>

            <select
              value={plannerId}
              onChange={(e) => setPlannerId(e.target.value)}
              className="w-full border border-sky-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white outline-none focus:border-[#1b4d5c]"
            >
              <option value="">연동 안 함</option>
              {selectablePlanners.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatPlannerOptionLabel(p)}
                </option>
              ))}
            </select>

            <p className="text-[11px] text-slate-500 leading-snug">
              {showAllPlanners
                ? '미완료된 전체 플래너 일정을 표시 중입니다.'
                : `#프로젝트${projectName ? ` / #${projectName}` : ''} 태그가 붙은 미완료 일정 ${taggedOptions.length}건을 표시 중입니다.`}
              {' '}DONE 이동 시 플래너가 완료 처리되며, 되돌리면 미완료로 복구됩니다.
            </p>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              태그 (쉼표 구분)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="예: UI, API, 긴급"
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
          </div>

          {task.completed_at && (
            <div className="text-[11px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
              완료 시각: {formatKstDateTime(task.completed_at)}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              삭제
            </button>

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
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}