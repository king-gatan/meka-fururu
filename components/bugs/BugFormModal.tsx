'use client';

import { useState } from 'react';
import { X, Save, Trash2, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { LadybugIcon } from '@/components/bugs/LadybugIcon';
import {
  type LifeBugItem,
  type BugControllability,
  type BugStatus,
  BUG_CONTROLLABILITIES,
  BUG_STATUSES,
  CLOSED_BUG_STATUSES,
  ANNOYANCE_LABELS,
  CONTROLLABILITY_BADGE_CLASS,
  BUG_STATUS_BADGE_CLASS,
  makeSafeDeletedAt,
} from '@/lib/bugTypes';

type Props = {
  initialBug: LifeBugItem | null;
  todayStr: string;
  categorySuggestions: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function BugFormModal({
  initialBug,
  todayStr,
  categorySuggestions,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialBug);

  const [loggedDate, setLoggedDate] = useState(
    initialBug?.logged_date || todayStr
  );
  const [lastOccurredDate, setLastOccurredDate] = useState(
    initialBug?.last_occurred_date || todayStr
  );
  const [category, setCategory] = useState(initialBug?.category || '');
  const [title, setTitle] = useState(initialBug?.title || '');
  const [detail, setDetail] = useState(initialBug?.detail || '');
  const [annoyanceLevel, setAnnoyanceLevel] = useState<number | null>(
    initialBug?.annoyance_level ?? null
  );
  const [occurrenceCount, setOccurrenceCount] = useState<string>(
    String(initialBug?.occurrence_count ?? 1)
  );
  const [controllability, setControllability] = useState<BugControllability>(
    initialBug?.controllability || '미분류'
  );
  const [status, setStatus] = useState<BugStatus>(
    initialBug?.status || '미해결'
  );
  const [solutionIdea, setSolutionIdea] = useState(
    initialBug?.solution_idea || ''
  );
  const [resolutionNote, setResolutionNote] = useState(
    initialBug?.resolution_note || ''
  );
  const [tagsText, setTagsText] = useState((initialBug?.tags || []).join(', '));

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLoggedDateChange = (nextDate: string) => {
    setLoggedDate(nextDate);
    if (!isEdit || !lastOccurredDate || lastOccurredDate < nextDate) {
      setLastOccurredDate(nextDate);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('불편·불만 1줄 요약(제목)을 입력하세요.');
    if (!loggedDate) return setErrorMsg('최초 등록일을 선택하세요.');

    const effectiveLastDate = lastOccurredDate || loggedDate;
    if (effectiveLastDate < loggedDate) {
      return setErrorMsg('최근 재발일은 최초 등록일보다 빠를 수 없습니다.');
    }

    const parsedCount = parseInt(occurrenceCount, 10);
    if (Number.isNaN(parsedCount) || parsedCount < 1) {
      return setErrorMsg('재발 횟수는 1 이상의 정수로 입력하세요.');
    }

    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const isClosed = CLOSED_BUG_STATUSES.includes(status);

    const payload = {
      logged_date: loggedDate,
      last_occurred_date: effectiveLastDate,
      category: category.trim() || null,
      tags: cleanTags,
      title: trimmedTitle,
      detail: detail.trim() || null,
      annoyance_level: annoyanceLevel,
      occurrence_count: parsedCount,
      controllability,
      solution_idea: solutionIdea.trim() || null,
      status,
      resolution_note: resolutionNote.trim() || null,
      resolved_at: isClosed
        ? initialBug?.resolved_at || new Date().toISOString()
        : null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('life_bugs')
          .update(payload)
          .eq('id', initialBug!.id)
      : await supabase.from('life_bugs').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`버그 기록 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit ? '버그 기록이 수정되었습니다.' : '새 버그가 리스트에 등록되었습니다.'
    );
  };

  const handleDelete = async () => {
    if (!initialBug) return;
    if (!window.confirm(`"${initialBug.title}" 버그 기록을 삭제할까요?`)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('life_bugs')
      .update({ deleted_at: makeSafeDeletedAt(initialBug.created_at) })
      .eq('id', initialBug.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialBug.title}" 버그 기록이 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fffdfb] rounded-2xl shadow-2xl border-2 border-[#1f2328] w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 모달 헤더 */}
        <div className="bg-[#b91c1c] text-white px-5 py-4 flex items-center justify-between shrink-0 border-b-2 border-[#1f2328]">
          <div className="flex items-center gap-2">
            <LadybugIcon className="w-6 h-6" />
            <h2 className="text-base sm:text-lg font-extrabold">
              {isEdit ? '일상 버그 편집' : '새 일상 버그 기록'}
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
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 제목 (필수) */}
          <div>
            <label className="block text-xs font-extrabold text-stone-700 mb-1">
              불편 · 불만 1줄 요약 (title) *
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 욕실 배수구 머리카락 청소가 매번 너무 번거로움"
              required
              className="w-full border border-stone-300 bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-stone-900 focus:border-[#b91c1c] outline-none"
            />
          </div>

          {/* 날짜 · 카테고리 · 재발 횟수 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-stone-600 mb-1">
                최초 등록일 *
              </label>
              <input
                type="date"
                value={loggedDate}
                min="1900-01-01"
                max="9999-12-31"
                onChange={(e) => handleLoggedDateChange(e.target.value)}
                required
                className="w-full border border-stone-300 bg-white rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-stone-600 mb-1">
                최근 재발일
              </label>
              <input
                type="date"
                value={lastOccurredDate}
                min={loggedDate || undefined}
                max="9999-12-31"
                onChange={(e) => setLastOccurredDate(e.target.value)}
                className="w-full border border-stone-300 bg-white rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-stone-600 mb-1">
                분류 (자유 입력 · 자동완성)
              </label>
              <input
                type="text"
                list="life-bug-category-suggestions"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="예: 집, 직장, 소비, 인간관계"
                className="w-full border border-stone-300 bg-white rounded-xl px-3 py-2 text-xs font-bold focus:border-[#b91c1c] outline-none"
              />
              <datalist id="life-bug-category-suggestions">
                {categorySuggestions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-extrabold text-stone-600 mb-1">
                재발 횟수
              </label>
              <input
                type="number"
                min={1}
                value={occurrenceCount}
                onChange={(e) => setOccurrenceCount(e.target.value)}
                className="w-full border border-stone-300 bg-white rounded-xl px-2.5 py-2 text-xs font-black text-center"
              />
            </div>
          </div>

          {/* 불편 강도 (무당벌레 점 1~5, 선택) */}
          <div className="bg-red-50/50 border border-red-200/70 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-stone-700">
                불편 · 스트레스 강도 (선택, 다시 클릭하면 해제)
              </label>
              <span className="text-[11px] font-extrabold text-[#b91c1c]">
                {annoyanceLevel
                  ? `${annoyanceLevel}점 · ${ANNOYANCE_LABELS[annoyanceLevel]}`
                  : '미지정'}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((lv) => {
                const selected = annoyanceLevel === lv;
                return (
                  <button
                    key={lv}
                    type="button"
                    onClick={() =>
                      setAnnoyanceLevel((prev) => (prev === lv ? null : lv))
                    }
                    className={`py-2 px-1 rounded-xl border text-xs font-extrabold transition-all cursor-pointer flex flex-col items-center gap-1 ${
                      selected
                        ? 'bg-[#b91c1c] text-white border-[#1f2328] shadow-xs'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-red-300'
                    }`}
                  >
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: lv }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-1.5 h-1.5 rounded-full ${
                            selected ? 'bg-white' : 'bg-[#1f2328]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] leading-none">
                      {ANNOYANCE_LABELS[lv]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 통제 가능성 & 처리 상태 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-stone-600 mb-1.5">
                통제 가능성 (controllability)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {BUG_CONTROLLABILITIES.map((ctrl) => (
                  <button
                    key={ctrl}
                    type="button"
                    onClick={() => setControllability(ctrl)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                      controllability === ctrl
                        ? `${CONTROLLABILITY_BADGE_CLASS[ctrl]} ring-1 ring-[#1f2328] border-[#1f2328]`
                        : 'bg-white border-stone-200 text-stone-500 hover:bg-stone-50'
                    }`}
                  >
                    {ctrl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-stone-600 mb-1.5">
                처리 상태 (status)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BUG_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                      status === st
                        ? `${BUG_STATUS_BADGE_CLASS[st]} ring-1 ring-[#1f2328] border-[#1f2328]`
                        : 'bg-white border-stone-200 text-stone-500 hover:bg-stone-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 상세 맥락 */}
          <div>
            <label className="block text-xs font-extrabold text-stone-600 mb-1">
              당시 상황 · 감정 · 맥락 상세 (detail, 선택)
            </label>
            <textarea
              rows={3}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="언제, 어떤 상황에서, 왜 기분이 나빴거나 불편했는지 자유롭게 적어두세요."
              className="w-full border border-stone-300 bg-white rounded-xl p-3 text-xs leading-relaxed focus:border-[#b91c1c] outline-none resize-y"
            />
          </div>

          {/* 해결 아이디어 & 종결 사유 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-stone-600 mb-1">
                떠오른 해결 방법 · 개선안 (solution_idea)
              </label>
              <textarea
                rows={3}
                value={solutionIdea}
                onChange={(e) => setSolutionIdea(e.target.value)}
                placeholder="해결하고 싶을 때 떠오른 아이디어나 도구·루틴"
                className="w-full border border-stone-300 bg-white rounded-xl p-3 text-xs leading-relaxed focus:border-[#b91c1c] outline-none resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-stone-600 mb-1">
                해결 결과 또는 수용·패스 사유 (resolution_note)
              </label>
              <textarea
                rows={3}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="실제로 해결한 결과, 또는 신경 끄기로 결정한 사유"
                className="w-full border border-stone-300 bg-white rounded-xl p-3 text-xs leading-relaxed focus:border-[#b91c1c] outline-none resize-y"
              />
            </div>
          </div>

          {/* 태그 */}
          <div>
            <label className="block text-xs font-extrabold text-stone-600 mb-1">
              태그 (tags, 쉼표 구분)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="예: 욕실, 소음, 출근길"
              className="w-full border border-stone-300 bg-white rounded-xl px-3 py-2 text-xs"
            />
          </div>

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-stone-200">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-red-700 bg-red-50 hover:bg-red-100 rounded-xl cursor-pointer disabled:opacity-50"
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
                className="px-4 py-2 text-xs font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded-xl border border-[#1f2328] cursor-pointer disabled:opacity-50 shadow-xs"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '버그 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}