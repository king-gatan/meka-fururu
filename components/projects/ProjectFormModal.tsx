'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Plus,
  Pin,
  FolderKanban,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ProjectItem,
  type ProjectType,
  type ProjectStatus,
  PROJECT_TYPES,
  PROJECT_STATUSES,
  sanitizeFourDigitDate,
  isValidFourDigitDate,
  makeSafeDeletedAt,
} from '@/lib/projectTypes';

type Props = {
  initialProject: ProjectItem | null;
  todayStr: string;
  onClose: () => void;
  onSaved: (projectId: string, message: string) => void;
  onDeleted: (projectId: string, message: string) => void;
};

type LinkRow = { key: string; url: string };

export default function ProjectFormModal({
  initialProject,
  todayStr,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const isEdit = Boolean(initialProject);

  const [name, setName] = useState(initialProject?.name || '');
  const [summary, setSummary] = useState(initialProject?.summary || '');
  const [projectType, setProjectType] = useState<ProjectType>(
    initialProject?.project_type || '개발'
  );
  const [status, setStatus] = useState<ProjectStatus>(
    initialProject?.status || '미시작'
  );
  const [progressPct, setProgressPct] = useState<number>(
    initialProject?.progress_pct ?? 0
  );
  const [startDate, setStartDate] = useState(initialProject?.start_date || '');
  const [targetEndDate, setTargetEndDate] = useState(
    initialProject?.target_end_date || ''
  );
  const [endDate, setEndDate] = useState(initialProject?.end_date || '');
  const [isPinned, setIsPinned] = useState(initialProject?.is_pinned ?? false);

  const [overview, setOverview] = useState(initialProject?.overview || '');
  const [goals, setGoals] = useState(initialProject?.goals || '');
  const [expectedEffects, setExpectedEffects] = useState(
    initialProject?.expected_effects || ''
  );
  const [retrospective, setRetrospective] = useState(
    initialProject?.retrospective || ''
  );
  const [maintenanceGuide, setMaintenanceGuide] = useState(
    initialProject?.maintenance_guide || ''
  );

  const [techStackText, setTechStackText] = useState(
    (initialProject?.tech_stack || []).join(', ')
  );
  const [tagsText, setTagsText] = useState(
    (initialProject?.tags || []).join(', ')
  );

  const [linkRows, setLinkRows] = useState<LinkRow[]>(() => {
    const entries = Object.entries(initialProject?.links || {});
    if (entries.length > 0) {
      return entries.map(([key, url]) => ({ key, url }));
    }
    return [
      { key: 'github', url: '' },
      { key: 'deploy', url: '' },
    ];
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleStatusChange = (nextStatus: ProjectStatus) => {
    setStatus(nextStatus);
    if (nextStatus === '미시작') {
      setProgressPct(0);
    } else if (nextStatus === '완료') {
      setProgressPct(100);
      if (!endDate && todayStr) setEndDate(todayStr);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) return setErrorMsg('프로젝트 이름을 입력하세요.');

    if (startDate && !isValidFourDigitDate(startDate)) {
      return setErrorMsg('시작일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (targetEndDate && !isValidFourDigitDate(targetEndDate)) {
      return setErrorMsg('목표 종료일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (endDate && !isValidFourDigitDate(endDate)) {
      return setErrorMsg('실제 종료일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (startDate && targetEndDate && targetEndDate < startDate) {
      return setErrorMsg('목표 종료일은 시작일보다 빠를 수 없습니다.');
    }
    if (startDate && endDate && endDate < startDate) {
      return setErrorMsg('실제 종료일은 시작일보다 빠를 수 없습니다.');
    }

    const techStack = Array.from(
      new Set(
        techStackText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );
    const tags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const linksObj: Record<string, string> = {};
    linkRows.forEach((row) => {
      const k = row.key.trim();
      const u = row.url.trim();
      if (k && u) linksObj[k] = u;
    });

    const finalProgress =
      status === '미시작'
        ? 0
        : status === '완료'
        ? 100
        : Math.max(0, Math.min(100, Math.round(progressPct)));

    const payload = {
      name: trimmedName,
      summary: summary.trim() || null,
      project_type: projectType,
      status,
      start_date: startDate || null,
      target_end_date: targetEndDate || null,
      end_date: endDate || null,
      progress_pct: finalProgress,
      overview: overview.trim() || null,
      goals: goals.trim() || null,
      expected_effects: expectedEffects.trim() || null,
      retrospective: retrospective.trim() || null,
      maintenance_guide: maintenanceGuide.trim() || null,
      tech_stack: techStack,
      links: linksObj,
      is_pinned: isPinned,
      tags,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('projects')
          .update(payload)
          .eq('id', initialProject!.id)
          .select('id')
          .single()
      : await supabase.from('projects').insert(payload).select('id').single();
    setIsSaving(false);

    if (error || !data) {
      if (error?.code === '23505') {
        setErrorMsg('이미 동일한 이름의 프로젝트가 존재합니다.');
      } else {
        setErrorMsg(`프로젝트 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      }
      return;
    }

    onSaved(
      data.id as string,
      isEdit ? '프로젝트가 수정되었습니다.' : '새 프로젝트가 등록되었습니다.'
    );
  };

  const handleSoftDelete = async () => {
    if (!initialProject) return;
    if (
      !window.confirm(
        `"${initialProject.name}" 프로젝트를 삭제할까요?\n(연결된 칸반·로그도 목록에서 숨겨집니다.)`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('projects')
      .update({ deleted_at: makeSafeDeletedAt(initialProject.created_at) })
      .eq('id', initialProject.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`프로젝트 삭제 실패: ${error.message}`);
      return;
    }

    onDeleted(initialProject.id, `"${initialProject.name}" 프로젝트가 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-cyan-200" />
            <h2 className="text-base sm:text-lg font-extrabold">
              {isEdit ? '프로젝트 편집' : '새 프로젝트 추가'}
            </h2>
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

          {/* 기본 정보 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                프로젝트명 *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: MEKA-FURURU"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                분류 *
              </label>
              <select
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectType)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                진행 현황 *
              </label>
              <select
                value={status}
                onChange={(e) =>
                  handleStatusChange(e.target.value as ProjectStatus)
                }
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-9">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                1줄 요약 (summary)
              </label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="예: AI 개인 비서 시스템"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-3 flex items-end">
              <button
                type="button"
                onClick={() => setIsPinned((prev) => !prev)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                  isPinned
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-slate-300 text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400' : ''}`} />
                상단 고정
              </button>
            </div>
          </div>

          {/* 기간 & 수동 진행률 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                시작일 (start_date)
              </label>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={startDate}
                onChange={(e) => setStartDate(sanitizeFourDigitDate(e.target.value))}
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                목표 종료일 (target_end_date)
              </label>
              <input
                type="date"
                min={startDate || '1900-01-01'}
                max="9999-12-31"
                value={targetEndDate}
                onChange={(e) =>
                  setTargetEndDate(sanitizeFourDigitDate(e.target.value))
                }
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                실제 종료일 (end_date)
              </label>
              <input
                type="date"
                min={startDate || '1900-01-01'}
                max="9999-12-31"
                value={endDate}
                onChange={(e) => setEndDate(sanitizeFourDigitDate(e.target.value))}
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-12 space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-slate-600">
                  수동 진행률 (progress_pct)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={status === '미시작' || status === '완료'}
                    value={progressPct}
                    onChange={(e) =>
                      setProgressPct(
                        Math.max(0, Math.min(100, parseInt(e.target.value || '0', 10)))
                      )
                    }
                    className="w-16 border border-slate-300 bg-white rounded-lg px-2 py-1 text-xs font-black text-center disabled:bg-slate-100"
                  />
                  <span className="text-xs font-extrabold text-slate-600">%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={status === '미시작' || status === '완료'}
                value={progressPct}
                onChange={(e) => setProgressPct(parseInt(e.target.value, 10))}
                className="w-full accent-[#1b4d5c] cursor-pointer disabled:opacity-40"
              />
            </div>
          </div>

          {/* 상세 텍스트 필드 */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                개요 (overview)
              </label>
              <textarea
                rows={2}
                value={overview}
                onChange={(e) => setOverview(e.target.value)}
                placeholder="프로젝트 목적 및 시작 배경"
                className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#1b4d5c]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  프로젝트 목표 (goals)
                </label>
                <textarea
                  rows={2}
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#1b4d5c]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  기대 효과 (expected_effects)
                </label>
                <textarea
                  rows={2}
                  value={expectedEffects}
                  onChange={(e) => setExpectedEffects(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#1b4d5c]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  최종 회고 요약 (retrospective)
                </label>
                <textarea
                  rows={2}
                  value={retrospective}
                  onChange={(e) => setRetrospective(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#1b4d5c]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  운영 · 유지보수 가이드 (maintenance_guide)
                </label>
                <textarea
                  rows={2}
                  value={maintenanceGuide}
                  onChange={(e) => setMaintenanceGuide(e.target.value)}
                  placeholder="배포·점검 절차, 환경 메모"
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#1b4d5c]"
                />
              </div>
            </div>
          </div>

          {/* 기술 스택 & 태그 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                기술 스택 (쉼표 구분)
              </label>
              <input
                type="text"
                value={techStackText}
                onChange={(e) => setTechStackText(e.target.value)}
                placeholder="예: Next.js, TypeScript, Supabase, PostgreSQL"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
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
                placeholder="예: 개인비서, 웹앱, RAG"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* 관련 링크 (JSONB) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-600">
                관련 링크 (links)
              </label>
              <button
                type="button"
                onClick={() =>
                  setLinkRows((prev) => [...prev, { key: '', url: '' }])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] text-[11px] font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 링크 추가
              </button>
            </div>

            <div className="space-y-1.5">
              {linkRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(e) =>
                      setLinkRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, key: e.target.value } : r
                        )
                      )
                    }
                    placeholder="이름 (github, deploy)"
                    className="col-span-3 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  />
                  <input
                    type="url"
                    value={row.url}
                    onChange={(e) =>
                      setLinkRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, url: e.target.value } : r
                        )
                      )
                    }
                    placeholder="https://..."
                    className="col-span-8 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLinkRows((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 flex justify-center p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleSoftDelete}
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
                {isEdit ? '수정 저장' : '프로젝트 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}