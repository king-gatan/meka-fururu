'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  FileEdit,
  Loader2,
  AlertCircle,
  X,
  Save,
  Trash2,
  Wrench,
  Tag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ProjectItem,
  type ProjectLogItem,
  type ProjectLogType,
  PROJECT_LOG_TYPES,
  PROJECT_LOG_TYPE_BADGE,
  sanitizeFourDigitDate,
  isValidFourDigitDate,
  formatKstDateTime,
  makeSafeDeletedAt,
  normalizeProjectLogRow,
} from '@/lib/projectTypes';

type Props = {
  projects: ProjectItem[];
  selectedProjectId: string | null;
  todayStr: string;
  onSelectProject: (id: string) => void;
  onToast: (msg: string) => void;
};

export default function MaintenanceLogsTab({
  projects,
  selectedProjectId,
  todayStr,
  onSelectProject,
  onToast,
}: Props) {
  const [logs, setLogs] = useState<ProjectLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [detailItem, setDetailItem] = useState<ProjectLogItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProjectLogItem | null>(null);

  const fetchLogs = useCallback(async () => {
    if (!selectedProjectId) {
      setLogs([]);
      return;
    }

    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('project_logs')
      .select('*')
      .eq('project_id', selectedProjectId)
      .is('deleted_at', null)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(`유지보수 로그 조회 실패: ${error.message}`);
    } else {
      setLogs(
        (data || []).map((row) =>
          normalizeProjectLogRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, [selectedProjectId]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-4">
      {/* 프로젝트 선택 드롭다운 & [내용 추가] */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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

      {/* 유지보수 로그 테이블 */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[760px] text-sm">
            <thead>
              <tr className="bg-[#1b4d5c] text-white text-xs tracking-wider">
                <th className="py-3.5 px-4 font-extrabold w-32 text-center">
                  기록일
                </th>
                <th className="py-3.5 px-4 font-extrabold w-28 text-center">
                  유형
                </th>
                <th className="py-3.5 px-4 font-extrabold w-64 text-left">
                  제목
                </th>
                <th className="py-3.5 px-4 font-extrabold text-left">내용</th>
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
                      <Loader2 className="w-5 h-5 animate-spin" /> 로그를 불러오는 중...
                    </span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-16 text-center text-sm font-bold text-slate-400"
                  >
                    등록된 유지보수·회고 로그가 없습니다.
                  </td>
                </tr>
              ) : (
                logs.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      idx % 2 === 1 ? 'bg-[#f8f9fa]' : 'bg-white'
                    } hover:bg-[#eef5f7]`}
                  >
                    <td className="py-3.5 px-4 text-center font-mono text-xs font-bold text-slate-600 whitespace-nowrap">
                      {item.log_date}
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                          PROJECT_LOG_TYPE_BADGE[item.log_type]
                        }`}
                      >
                        {item.log_type}
                      </span>
                    </td>

                    {/* 제목 더블 클릭 -> 상세 모달 */}
                    <td
                      onDoubleClick={() => setDetailItem(item)}
                      className="py-3.5 px-4 font-extrabold text-slate-900 cursor-pointer select-none hover:text-[#1b4d5c] hover:underline"
                      title="더블 클릭하여 로그 상세 보기"
                    >
                      <div className="flex items-center gap-1.5">
                        {item.version && (
                          <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
                            {item.version}
                          </span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </div>
                    </td>

                    {/* 내용 미리보기 */}
                    <td className="py-3.5 px-4 text-xs sm:text-sm text-slate-700">
                      <p className="line-clamp-2 whitespace-pre-wrap break-words">
                        {item.content}
                      </p>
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
                        title="로그 편집"
                      >
                        <FileEdit className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[11px] font-semibold text-slate-400 text-right">
        Tip: 제목을 더블 클릭하면 버전·본문·태그 전체를 확인할 수 있습니다.
      </p>

      {/* 상세 보기 모달 (읽기 전용) */}
      {detailItem && (
        <ProjectLogDetailModal
          item={detailItem}
          onClose={() => setDetailItem(null)}
        />
      )}

      {/* UPSERT / 삭제 모달 */}
      {formOpen && selectedProjectId && (
        <ProjectLogFormModal
          projectId={selectedProjectId}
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
            fetchLogs();
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 유지보수·회고 로그 상세 모달 (읽기 전용)
 * ========================================================= */
function ProjectLogDetailModal({
  item,
  onClose,
}: {
  item: ProjectLogItem;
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
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
      >
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="font-mono text-[11px] bg-white/15 px-2 py-0.5 rounded font-bold">
                {item.log_date}
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded font-extrabold border ${
                  PROJECT_LOG_TYPE_BADGE[item.log_type]
                }`}
              >
                {item.log_type}
              </span>
              {item.version && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-400/25 text-amber-200 font-extrabold">
                  {item.version}
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-black truncate flex items-center gap-2">
              <Wrench className="w-4 h-4 text-cyan-200 shrink-0" />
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
          <div className="bg-white border border-slate-200 rounded-xl p-4 min-h-[140px]">
            <div className="text-xs font-extrabold text-slate-500 mb-2">
              내용 (content)
            </div>
            <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed break-words">
              {item.content}
            </p>
          </div>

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
            <span>생성: {formatKstDateTime(item.created_at)}</span>
            <span>수정: {formatKstDateTime(item.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
 * 유지보수·회고 로그 UPSERT / 삭제 모달
 * ========================================================= */
function ProjectLogFormModal({
  projectId,
  todayStr,
  initialItem,
  onClose,
  onSaved,
}: {
  projectId: string;
  todayStr: string;
  initialItem: ProjectLogItem | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(initialItem);

  const [logDate, setLogDate] = useState(initialItem?.log_date || todayStr);
  const [logType, setLogType] = useState<ProjectLogType>(
    initialItem?.log_type || '유지보수'
  );
  const [version, setVersion] = useState(initialItem?.version || '');
  const [title, setTitle] = useState(initialItem?.title || '');
  const [content, setContent] = useState(initialItem?.content || '');
  const [tagsText, setTagsText] = useState(
    (initialItem?.tags || []).join(', ')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const finalDate = logDate || todayStr;
    if (!isValidFourDigitDate(finalDate)) {
      return setErrorMsg('기록일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (!title.trim()) return setErrorMsg('제목을 입력하세요.');
    if (!content.trim()) return setErrorMsg('본문 내용을 입력하세요.');

    const tags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      project_id: projectId,
      log_date: finalDate,
      log_type: logType,
      version: version.trim() || null,
      title: title.trim(),
      content: content.trim(),
      tags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('project_logs')
          .update(payload)
          .eq('id', initialItem!.id)
      : await supabase.from('project_logs').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`로그 저장 실패: ${error.message}`);
      return;
    }

    onSaved(isEdit ? '로그가 수정되었습니다.' : '새 로그가 등록되었습니다.');
  };

  const handleDelete = async () => {
    if (!initialItem) return;
    if (!window.confirm(`"${initialItem.title}" 로그를 삭제할까요?`)) return;

    setIsDeleting(true);
    const { error } = await supabase
      .from('project_logs')
      .update({ deleted_at: makeSafeDeletedAt(initialItem.created_at) })
      .eq('id', initialItem.id);
    setIsDeleting(false);

    if (error) {
      setErrorMsg(`로그 삭제 실패: ${error.message}`);
      return;
    }

    onSaved('로그가 삭제되었습니다.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-cyan-200" />
            <h3 className="text-base font-extrabold">
              {isEdit ? '유지보수 · 회고 로그 편집' : '새 유지보수 · 회고 로그 추가'}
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
                기록일 *
              </label>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={logDate}
                onChange={(e) =>
                  setLogDate(sanitizeFourDigitDate(e.target.value))
                }
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                유형 *
              </label>
              <select
                value={logType}
                onChange={(e) => setLogType(e.target.value as ProjectLogType)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {PROJECT_LOG_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                버전 (선택)
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="예: v1.2.0"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              제목 (title) *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 프로젝트 관리 4개 탭 1차 배포"
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              내용 (content) *
            </label>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="KPT 회고, 패치 내역, 의사결정 배경, 점검 결과 등"
              required
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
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
              placeholder="예: 배포, KPT, 리팩토링"
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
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