'use client';

import { useState } from 'react';
import { X, Save, Trash2, Loader2, AlertCircle, Layers, Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type MandalartMain,
  PASTEL_COLOR_PRESETS,
} from '@/lib/mandalartTypes';

type Props = {
  boardId: string;
  slotNo: number;
  initialMain: MandalartMain | null;
  subCount: number;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function MainFormModal({
  boardId,
  slotNo,
  initialMain,
  subCount,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialMain);

  const [title, setTitle] = useState(initialMain?.title || '');
  const [color, setColor] = useState(initialMain?.color || '');
  const [memo, setMemo] = useState(initialMain?.memo || '');
  const [reviewComment, setReviewComment] = useState(
    initialMain?.review_comment || ''
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('메인 항목명을 입력하세요.');

    const payload = {
      board_id: boardId,
      slot_no: slotNo,
      title: trimmedTitle,
      color: color || null,
      memo: memo.trim() || null,
      review_comment: reviewComment.trim() || null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('mandalart_mains')
          .update(payload)
          .eq('id', initialMain!.id)
      : await supabase.from('mandalart_mains').insert(payload);
    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('같은 만다라트에 이미 동일한 이름의 메인 항목이 존재합니다.');
      } else {
        setErrorMsg(`메인 항목 저장 실패: ${error.message}`);
      }
      return;
    }

    onSaved(
      isEdit
        ? `메인 항목 #${slotNo}이(가) 수정되었습니다.`
        : `메인 항목 #${slotNo}이(가) 등록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialMain) return;
    const warnMsg =
      subCount > 0
        ? `"${initialMain.title}" 메인 항목을 삭제할까요?\n연결된 세부 항목 ${subCount}건도 함께 삭제(Soft Delete)됩니다.`
        : `"${initialMain.title}" 메인 항목을 삭제할까요?`;

    if (!window.confirm(warnMsg)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(initialMain.created_at).getTime() + 1000)
    ).toISOString();

    // 하위 활성 세부 항목도 함께 Soft Delete
    if (subCount > 0) {
      const { error: subErr } = await supabase
        .from('mandalart_subs')
        .update({ deleted_at: safeNowIso })
        .eq('main_id', initialMain.id)
        .is('deleted_at', null);

      if (subErr) {
        setIsDeleting(false);
        setErrorMsg(`하위 세부 항목 삭제 실패: ${subErr.message}`);
        return;
      }
    }

    const { error } = await supabase
      .from('mandalart_mains')
      .update({ deleted_at: safeNowIso })
      .eq('id', initialMain.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`메인 항목 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`메인 항목 #${slotNo}이(가) 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-200" />
            <h2 className="text-base font-extrabold">
              메인 항목 #{slotNo} {isEdit ? '편집' : '입력'}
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

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              메인 항목명 (title) *
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 취미, 건강, 개발 역량"
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold focus:border-[#1b4d5c] outline-none"
            />
          </div>

          {/* 1~8번 블록 파스텔 색상 선택기 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-2">
              #{slotNo} 블록 파스텔 색상 (color)
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {PASTEL_COLOR_PRESETS.map((preset) => {
                const isSelected =
                  (color || '').toLowerCase() === preset.value.toLowerCase();
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setColor(preset.value)}
                    className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-slate-800 bg-slate-50 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full border border-black/15 flex items-center justify-center"
                      style={{ backgroundColor: preset.mainBg }}
                    >
                      {isSelected && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: preset.ring }}
                          strokeWidth={3}
                        />
                      )}
                    </span>
                    <span className="text-[10px] font-bold text-slate-600 truncate">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              방향성 메모 (memo)
            </label>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="이 메인 항목에서 중점적으로 챙기고 싶은 방향성"
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              회고 코멘트 (review_comment)
            </label>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="진행 후 느낀 점이나 연말 회고"
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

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
                저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}