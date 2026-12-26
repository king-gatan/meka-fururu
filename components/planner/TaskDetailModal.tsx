'use client';

import { useState } from 'react';
import { X, Trash2, Loader2, AlertCircle, Save, Link2, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type PlannerItem,
  type PlanScope,
  type PriorityType,
  PRIORITY_ORDER,
  PRIORITY_META,
  anchorDateForScope,
  formatPeriodDisplay,
} from '@/lib/plannerTypes';

type Props = {
  item: PlannerItem;
  parentCandidates: PlannerItem[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function TaskDetailModal({
  item,
  parentCandidates,
  onClose,
  onSaved,
}: Props) {
  const [content, setContent] = useState(item.content || '');
  const [memo, setMemo] = useState(item.memo || '');
  const [planScope, setPlanScope] = useState<PlanScope>(item.plan_scope);
  const [planDate, setPlanDate] = useState(item.plan_date);
  const [planTime, setPlanTime] = useState(item.plan_time ? item.plan_time.slice(0, 5) : '');
  const [priorityType, setPriorityType] = useState<PriorityType | ''>(item.priority_type || '');
  const [priorityRank, setPriorityRank] = useState(String(item.priority_rank || 1));
  const [isCompleted, setIsCompleted] = useState(item.is_completed);
  const [tagsText, setTagsText] = useState((item.tags || []).join(', '));
  const [parentId, setParentId] = useState(item.parent_id || '');

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isRankDisabled = !priorityType || priorityType === 'ROUTINE';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!planDate) return setErrorMsg('날짜를 선택하세요.');

    const anchoredDate = anchorDateForScope(planDate, planScope);
    const parsedRank = isRankDisabled
      ? 1
      : Math.max(1, parseInt(priorityRank, 10) || 1);
    const tags = tagsText
      .split(',')
      .map((t) => t.trim().replace(/^#+/, ''))
      .filter(Boolean);

    const completedAt = isCompleted
      ? item.completed_at || new Date().toISOString()
      : null;

    const payload = {
      content: content.trim(),
      memo: memo.trim() || null,
      plan_scope: planScope,
      plan_date: anchoredDate,
      plan_time: planScope === 'DAY' && planTime ? `${planTime}:00` : null,
      priority_type: priorityType || null,
      priority_rank: parsedRank,
      is_completed: isCompleted,
      completed_at: completedAt,
      tags,
      parent_id: parentId || null,
    };

    setIsSaving(true);
    const { error } = await supabase
      .from('planner')
      .update(payload)
      .eq('id', item.id);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`저장 실패: ${error.message}`);
      return;
    }

    onSaved('일정 상세 정보가 수정되었습니다.');
  };

  const handleSoftDelete = async () => {
    if (!window.confirm(`"${item.content || '(빈 일정)'}" 항목을 삭제할까요?`)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(item.created_at).getTime() + 1000)
    ).toISOString();

    const { error } = await supabase
      .from('planner')
      .update({ deleted_at: safeNowIso })
      .eq('id', item.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onSaved('일정이 삭제되었습니다.');
  };

  // 현재 항목 자신은 상위 계획 후보에서 제외
  const selectableParents = parentCandidates.filter((p) => p.id !== item.id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-base font-extrabold">일정 상세 편집</h2>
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

          {/* 핵심 내용 + 완료 체크 */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-extrabold text-slate-600">일정 내용 (content)</label>
              <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  onChange={(e) => setIsCompleted(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                완료 처리
              </label>
            </div>
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="일정 제목을 입력하세요"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold focus:border-[#1b4d5c] outline-none"
            />
          </div>

          {/* 범위 / 날짜 / 시각 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                일정 범위 (scope)
              </label>
              <select
                value={planScope}
                onChange={(e) => setPlanScope(e.target.value as PlanScope)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold bg-white"
              >
                <option value="DAY">일간 (DAY)</option>
                <option value="WEEK">주간 (WEEK)</option>
                <option value="MONTH">월간 (MONTH)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                기준 날짜 (plan_date)
              </label>
              <input
                type="date"
                min="1900-01-01" 
                max="9999-12-31"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                시간 (DAY 전용)
              </label>
              <input
                type="time"
                value={planScope === 'DAY' ? planTime : ''}
                disabled={planScope !== 'DAY'}
                onChange={(e) => setPlanTime(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
          </div>

          {/* 우선순위 타입 + 세부 순번 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-extrabold text-slate-600">
                  우선순위 타입 (priority_type)
                </label>
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400"
                  title="추후 학습 기반 AI 우선순위 추천 API와 연결될 영역입니다"
                >
                  <Sparkles className="w-3 h-3" /> AI 자동 추천 (준비중)
                </span>
              </div>
              <select
                value={priorityType}
                onChange={(e) => setPriorityType(e.target.value as PriorityType | '')}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold bg-white"
              >
                <option value="">미지정 (없음)</option>
                {PRIORITY_ORDER.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt} — {PRIORITY_META[pt].desc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                세부 순번 (rank)
              </label>
              <input
                type="number"
                min={1}
                disabled={isRankDisabled}
                value={isRankDisabled ? '' : priorityRank}
                placeholder={priorityType === 'ROUTINE' ? '루틴 미사용' : '-'}
                onChange={(e) => setPriorityRank(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-extrabold text-center disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
          </div>

          {/* 상위 월간/주간 계획 연결 (parent_id) */}
          <div>
            <label className="flex items-center gap-1 text-xs font-extrabold text-slate-600 mb-1">
              <Link2 className="w-3.5 h-3.5" /> 상위 계획 연결 (parent_id, 선택)
            </label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white"
            >
              <option value="">연결 안 함</option>
              {selectableParents.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.plan_scope} · {formatPeriodDisplay(p.plan_date, p.plan_scope)}]{' '}
                  {p.content || '(제목 없음)'}
                </option>
              ))}
            </select>
          </div>

          {/* 태그 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              태그 (tags, 쉼표 구분)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="예: 개발, 보드게임, 집안일"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
          </div>

          {/* 세부 메모 / 링크 / 회고 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              세부 메모 · 링크 · 회고 (memo)
            </label>
            <textarea
              rows={4}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="상세 내용, 참고 URL, 완료 후 회고 등을 자유롭게 기록하세요."
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          {/* 하단 삭제 및 저장 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleSoftDelete}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              일정 삭제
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
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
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