'use client';

import { useState } from 'react';
import { X, Save, Trash2, Loader2, AlertCircle, Target } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { type MandalartBoard } from '@/lib/mandalartTypes';

type Props = {
  initialBoard: MandalartBoard | null;
  defaultYear: number;
  onClose: () => void;
  onSaved: (boardId: string, message: string) => void;
  onDeleted: (boardId: string, message: string) => void;
};

export default function BoardFormModal({
  initialBoard,
  defaultYear,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const isEdit = Boolean(initialBoard);

  const [targetYear, setTargetYear] = useState(
    String(initialBoard?.target_year || defaultYear)
  );
  const [theme, setTheme] = useState(initialBoard?.theme || '');
  const [coreGoal, setCoreGoal] = useState(initialBoard?.core_goal || '');
  const [description, setDescription] = useState(initialBoard?.description || '');
  const [reviewComment, setReviewComment] = useState(
    initialBoard?.review_comment || ''
  );
  const [isArchived, setIsArchived] = useState(initialBoard?.is_archived ?? false);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const yearNum = parseInt(targetYear, 10);
    if (Number.isNaN(yearNum) || yearNum < 2000 || yearNum > 2100) {
      return setErrorMsg('대상 연도는 2000 ~ 2100 사이의 숫자를 입력하세요.');
    }

    const trimmedGoal = coreGoal.trim();
    if (!trimmedGoal) {
      return setErrorMsg('정중앙 핵심 목표(core_goal)를 입력하세요.');
    }

    const payload = {
      target_year: yearNum,
      theme: theme.trim() || null,
      core_goal: trimmedGoal,
      description: description.trim() || null,
      review_comment: reviewComment.trim() || null,
      is_archived: isArchived,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('mandalart_boards')
          .update(payload)
          .eq('id', initialBoard!.id)
          .select('id')
          .single()
      : await supabase
          .from('mandalart_boards')
          .insert(payload)
          .select('id')
          .single();
    setIsSaving(false);

    if (error || !data) {
      if (error?.code === '23505') {
        setErrorMsg(`${yearNum}년에 이미 동일한 핵심 목표의 만다라트가 존재합니다.`);
      } else {
        setErrorMsg(`저장 실패: ${error?.message || '알 수 없는 오류'}`);
      }
      return;
    }

    onSaved(
      data.id as string,
      isEdit ? '만다라트 보드 정보가 수정되었습니다.' : '새 만다라트가 생성되었습니다.'
    );
  };

  const handleSoftDelete = async () => {
    if (!initialBoard) return;
    if (
      !window.confirm(
        `"${initialBoard.target_year} - ${initialBoard.core_goal}" 만다라트를 삭제할까요?\n(하위 메인·세부 항목도 화면에서 함께 숨겨집니다.)`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(initialBoard.created_at).getTime() + 1000)
    ).toISOString();

    const { error } = await supabase
      .from('mandalart_boards')
      .update({ deleted_at: safeNowIso })
      .eq('id', initialBoard.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`보드 삭제 실패: ${error.message}`);
      return;
    }

    onDeleted(initialBoard.id, '만다라트 보드가 삭제되었습니다.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-amber-300" />
            <h2 className="text-base font-extrabold">
              {isEdit ? '만다라트 보드 편집' : '새 만다라트 생성'}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                대상 연도 *
              </label>
              <input
                type="number"
                min={2000}
                max={2100}
                value={targetYear}
                onChange={(e) => setTargetYear(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-extrabold text-center"
              />
            </div>

            <div className="col-span-8">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                주제 구분 (theme, 비우면 연도만 표시)
              </label>
              <input
                type="text"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="예: 생활, 커리어, 자기계발"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              정중앙 핵심 목표 (core_goal) *
            </label>
            <input
              type="text"
              value={coreGoal}
              onChange={(e) => setCoreGoal(e.target.value)}
              placeholder="예: 건강한 루틴과 성장하는 2027년"
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold focus:border-[#1b4d5c] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              테마 · 다짐 설명 (description)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="올해 만다라트를 세우는 배경이나 다짐을 적어보세요."
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              연말 전체 회고 (review_comment)
            </label>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="한 해를 돌아보며 남기는 전체 회고 코멘트"
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          {isEdit && (
            <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isArchived}
                onChange={(e) => setIsArchived(e.target.checked)}
                className="w-4 h-4 accent-[#1b4d5c]"
              />
              이 만다라트 보드 마감 처리 (is_archived)
            </label>
          )}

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
                {isEdit ? '수정 저장' : '보드 생성'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}