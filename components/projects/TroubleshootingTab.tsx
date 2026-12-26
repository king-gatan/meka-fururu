'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  FileEdit,
  Loader2,
  AlertCircle,
  X,
  Save,
  Trash2,
  Bug,
  ExternalLink,
  Tag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ProjectItem,
  type ProjectTaskItem,
  type ProjectTroubleshootingItem,
  type TsSeverity,
  type TsStatus,
  TS_SEVERITIES,
  TS_STATUSES,
  TS_SEVERITY_ROW_COLOR,
  TS_SEVERITY_BADGE_CLASS,
  TS_STATUS_BADGE_CLASS,
  sanitizeFourDigitDate,
  isValidFourDigitDate,
  formatKstDateTime,
  makeSafeDeletedAt,
  normalizeTroubleshootingRow,
  normalizeTaskRow,
} from '@/lib/projectTypes';

type Props = {
  projects: ProjectItem[];
  selectedProjectId: string | null;
  todayStr: string;
  onSelectProject: (id: string) => void;
  onToast: (msg: string) => void;
};

export default function TroubleshootingTab({
  projects,
  selectedProjectId,
  todayStr,
  onSelectProject,
  onToast,
}: Props) {
  const [logs, setLogs] = useState<ProjectTroubleshootingItem[]>([]);
  const [projectTasks, setProjectTasks] = useState<ProjectTaskItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [detailItem, setDetailItem] =
    useState<ProjectTroubleshootingItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] =
    useState<ProjectTroubleshootingItem | null>(null);

  const fetchData = useCallback(async () => {
    if (!selectedProjectId) {
      setLogs([]);
      setProjectTasks([]);
      return;
    }

    setIsLoading(true);
    setErrorMsg('');

    const [logsRes, tasksRes] = await Promise.all([
      supabase
        .from('project_troubleshooting_logs')
        .select('*')
        .eq('project_id', selectedProjectId)
        .is('deleted_at', null)
        .order('occurred_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('project_tasks')
        .select('*')
        .eq('project_id', selectedProjectId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
    ]);

    if (logsRes.error) {
      setErrorMsg(`트러블슈팅 로그 조회 실패: ${logsRes.error.message}`);
    } else {
      setLogs(
        (logsRes.data || []).map((row) =>
          normalizeTroubleshootingRow(row as Record<string, unknown>)
        )
      );
    }

    if (!tasksRes.error) {
      setProjectTasks(
        (tasksRes.data || []).map((row) =>
          normalizeTaskRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, [selectedProjectId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const taskTitleMap = useMemo(
    () => new Map(projectTasks.map((t) => [t.id, t.title])),
    [projectTasks]
  );

  return (
    <div className="space-y-4">
      {/* 프로젝트 선택 드롭다운 & [내용 추가] */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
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

          {/* 심각도 색상 범례 */}
          <div className="flex items-center gap-2 text-[11px] font-extrabold bg-white border border-slate-200 rounded-xl px-3 py-1.5">
            <span className="text-slate-400">심각도:</span>
            <span className="text-slate-400">낮음</span>
            <span className="text-slate-800">보통</span>
            <span className="text-orange-600">높음</span>
            <span className="text-rose-600">치명적</span>
          </div>
        </div>

        <button
          type="button"
          disabled={!selectedProjectId}
          onClick={() => {
            setEditingItem(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-40 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" /> 내용 추가
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 트러블슈팅 테이블 */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[780px] text-sm">
            <thead>
              <tr className="bg-[#1b4d5c] text-white text-xs tracking-wider">
                <th className="py-3.5 px-4 font-extrabold w-32 text-center">
                  문제 발생일
                </th>
                <th className="py-3.5 px-4 font-extrabold w-64 text-left">
                  제목
                </th>
                <th className="py-3.5 px-4 font-extrabold text-left">
                  에러 로그
                </th>
                <th className="py-3.5 px-4 font-extrabold w-28 text-center">
                  상태
                </th>
                <th className="py-3.5 px-3 font-extrabold w-14 text-center">
                  편집
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {!selectedProjectId ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-16 text-center text-sm font-bold text-slate-400"
                  >
                    먼저 프로젝트 목록 탭에서 프로젝트를 등록해 주세요.
                  </td>
                </tr>
              ) : isLoading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-16 text-center text-sm font-bold text-[#1b4d5c]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-5 h-5 animate-spin" /> 트러블슈팅 로그를 불러오는 중...
                    </span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-16 text-center text-sm font-bold text-slate-400"
                  >
                    등록된 트러블슈팅 로그가 없습니다.
                  </td>
                </tr>
              ) : (
                logs.map((item, idx) => {
                  const rowColor = TS_SEVERITY_ROW_COLOR[item.severity];
                  return (
                    <tr
                      key={item.id}
                      className={`${rowColor} transition-colors ${
                        idx % 2 === 1 ? 'bg-[#f8f9fa]' : 'bg-white'
                      } hover:bg-[#eef5f7]`}
                    >
                      <td className="py-3.5 px-4 text-center font-mono text-xs font-bold whitespace-nowrap">
                        {item.occurred_date}
                      </td>

                      {/* 제목 더블 클릭 -> 상세 모달 */}
                      <td
                        onDoubleClick={() => setDetailItem(item)}
                        className="py-3.5 px-4 font-extrabold cursor-pointer select-none hover:underline"
                        title="더블 클릭하여 트러블슈팅 상세 보기"
                      >
                        {item.title}
                      </td>

                      {/* 에러 로그 (symptom) */}
                      <td className="py-3.5 px-4 text-xs font-mono">
                        <p className="line-clamp-2 whitespace-pre-wrap break-words">
                          {item.symptom}
                        </p>
                      </td>

                      {/* 상태 */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                            TS_STATUS_BADGE_CLASS[item.status]
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>

                      {/* 행 끝 편집 버튼 */}
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(item);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1b4d5c] hover:bg-[#1b4d5c] hover:text-white text-slate-500 transition-colors cursor-pointer"
                          title="트러블슈팅 편집"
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

      <p className="text-[11px] font-semibold text-slate-400 text-right">
        Tip: 심각도는 행의 글자 색으로 구분되며, 제목을 더블 클릭하면 원인·해결·재발 방지 상세 모달이 열립니다.
      </p>

      {/* 상세 보기 모달 (읽기 전용) */}
      {detailItem && (
        <TroubleshootingDetailModal
          item={detailItem}
          linkedTaskTitle={
            detailItem.task_id ? taskTitleMap.get(detailItem.task_id) || null : null
          }
          onClose={() => setDetailItem(null)}
        />
      )}

      {/* UPSERT / 삭제 모달 */}
      {formOpen && selectedProjectId && (
        <TroubleshootingFormModal
          projectId={selectedProjectId}
          tasks={projectTasks}
          todayStr={todayStr}
          initialItem={editingItem}
          onClose={() => {
            setFormOpen(false);
            setEditingItem(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingItem(null);
            onToast(msg);
            fetchData();
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 트러블슈팅 상세 모달 (읽기 전용)
 * ========================================================= */
function TroubleshootingDetailModal({
  item,
  linkedTaskTitle,
  onClose,
}: {
  item: ProjectTroubleshootingItem;
  linkedTaskTitle: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="font-mono text-[11px] bg-white/15 px-2 py-0.5 rounded font-bold">
                {item.occurred_date}
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded font-extrabold border ${
                  TS_SEVERITY_BADGE_CLASS[item.severity]
                }`}
              >
                심각도: {item.severity}
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded font-extrabold border ${
                  TS_STATUS_BADGE_CLASS[item.status]
                }`}
              >
                {item.status}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black truncate flex items-center gap-2">
              <Bug className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{item.title}</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 bg-[#fafbfc]">
          {linkedTaskTitle && (
            <div className="text-xs font-bold text-[#1b4d5c] bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2">
              연결된 칸반 태스크: {linkedTaskTitle}
            </div>
          )}

          <div className="bg-slate-900 text-slate-100 rounded-xl p-4">
            <div className="text-[11px] font-extrabold text-rose-300 mb-1.5">
              현상 및 에러 로그 (symptom)
            </div>
            <pre className="text-xs font-mono whitespace-pre-wrap break-words leading-relaxed">
              {item.symptom}
            </pre>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-extrabold text-slate-600 mb-1">
              원인 분석 (root_cause)
            </div>
            <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
              {item.root_cause?.trim() || '기록된 원인 분석이 없습니다.'}
            </p>
          </div>

          <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4">
            <div className="text-xs font-extrabold text-emerald-800 mb-1">
              해결 방법 및 적용 내용 (solution)
            </div>
            <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
              {item.solution?.trim() || '기록된 해결 내용이 없습니다.'}
            </p>
          </div>

          <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4">
            <div className="text-xs font-extrabold text-amber-900 mb-1">
              재발 방지 대책 · 배운 점 (prevention)
            </div>
            <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
              {item.prevention?.trim() || '기록된 내용이 없습니다.'}
            </p>
          </div>

          {item.reference_urls.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <div className="text-xs font-extrabold text-slate-600">참고 링크</div>
              {item.reference_urls.map((u, i) => (
                <a
                  key={i}
                  href={u}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-mono text-[#1b4d5c] hover:underline break-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>{u}</span>
                </a>
              ))}
            </div>
          )}

          {item.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              {item.tags.map((t) => (
                <span
                  key={t}
                  className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/75 text-slate-700"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex flex-wrap justify-between text-[11px] font-mono text-slate-400">
            <span>해결 시각: {formatKstDateTime(item.resolved_at)}</span>
            <span>수정: {formatKstDateTime(item.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
 * 트러블슈팅 UPSERT / 삭제 모달
 * ========================================================= */
function TroubleshootingFormModal({
  projectId,
  tasks,
  todayStr,
  initialItem,
  onClose,
  onSaved,
}: {
  projectId: string;
  tasks: ProjectTaskItem[];
  todayStr: string;
  initialItem: ProjectTroubleshootingItem | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(initialItem);

  const [occurredDate, setOccurredDate] = useState(
    initialItem?.occurred_date || todayStr
  );
  const [title, setTitle] = useState(initialItem?.title || '');
  const [severity, setSeverity] = useState<TsSeverity>(
    initialItem?.severity || '보통'
  );
  const [status, setStatus] = useState<TsStatus>(
    initialItem?.status || '해결중'
  );
  const [taskId, setTaskId] = useState(initialItem?.task_id || '');
  const [symptom, setSymptom] = useState(initialItem?.symptom || '');
  const [rootCause, setRootCause] = useState(initialItem?.root_cause || '');
  const [solution, setSolution] = useState(initialItem?.solution || '');
  const [prevention, setPrevention] = useState(initialItem?.prevention || '');
  const [refUrlsText, setRefUrlsText] = useState(
    (initialItem?.reference_urls || []).join('\n')
  );
  const [tagsText, setTagsText] = useState(
    (initialItem?.tags || []).join(', ')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const finalDate = occurredDate || todayStr;
    if (!isValidFourDigitDate(finalDate)) {
      return setErrorMsg('문제 발생일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (!title.trim()) return setErrorMsg('이슈 제목을 입력하세요.');
    if (!symptom.trim()) return setErrorMsg('현상 및 에러 로그를 입력하세요.');

    const referenceUrls = refUrlsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const tags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const isResolved = status === '해결완료' || status === '우회적용';

    const payload = {
      project_id: projectId,
      task_id: taskId || null,
      occurred_date: finalDate,
      title: title.trim(),
      severity,
      status,
      symptom: symptom.trim(),
      root_cause: rootCause.trim() || null,
      solution: solution.trim() || null,
      prevention: prevention.trim() || null,
      reference_urls: referenceUrls,
      tags,
      resolved_at: isResolved
        ? initialItem?.resolved_at || new Date().toISOString()
        : null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('project_troubleshooting_logs')
          .update(payload)
          .eq('id', initialItem!.id)
      : await supabase.from('project_troubleshooting_logs').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`트러블슈팅 로그 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit
        ? '트러블슈팅 로그가 수정되었습니다.'
        : '새 트러블슈팅 로그가 등록되었습니다.'
    );
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    if (!window.confirm(`"${initialItem.title}" 트러블슈팅 로그를 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    const { error } = await supabase
      .from('project_troubleshooting_logs')
      .update({ deleted_at: makeSafeDeletedAt(initialItem.created_at) })
      .eq('id', initialItem.id);
    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onSaved('트러블슈팅 로그가 삭제되었습니다.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-rose-300" />
            <h3 className="text-base font-extrabold">
              {isEdit ? '트러블슈팅 로그 편집' : '새 트러블슈팅 로그 추가'}
            </h3>
          </div>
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

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                문제 발생일 *
              </label>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={occurredDate}
                onChange={(e) =>
                  setOccurredDate(sanitizeFourDigitDate(e.target.value))
                }
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                심각도 *
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as TsSeverity)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {TS_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                해결 상태 *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TsStatus)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {TS_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-7">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                이슈 한 줄 요약 (title) *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: Next.js 빌드 시 미사용 백업 파일 TS 에러"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                관련 칸반 태스크 (선택)
              </label>
              <select
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-semibold bg-white"
              >
                <option value="">연결 안 함</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.board_status}] {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              현상 및 에러 로그 (symptom) *
            </label>
            <textarea
              rows={3}
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              placeholder="에러 메시지, 스택 트레이스 또는 발생 현상"
              required
              className="w-full border border-slate-300 rounded-xl p-3 text-xs font-mono leading-relaxed focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              원인 분석 (root_cause)
            </label>
            <textarea
              rows={2}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              해결 방법 및 적용 내용 (solution)
            </label>
            <textarea
              rows={2}
              value={solution}
              onChange={(e) => setSolution(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              재발 방지 대책 · 배운 점 (prevention)
            </label>
            <textarea
              rows={2}
              value={prevention}
              onChange={(e) => setPrevention(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                참고 링크 (줄바꿈 구분)
              </label>
              <textarea
                rows={2}
                value={refUrlsText}
                onChange={(e) => setRefUrlsText(e.target.value)}
                placeholder="https://..."
                className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                태그 (쉼표 구분)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="예: TypeScript, Vercel, RLS"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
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
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '로그 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}