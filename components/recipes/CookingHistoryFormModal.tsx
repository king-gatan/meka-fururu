'use client';

import { useState } from 'react';
import { X, Save, Loader2, AlertCircle, UtensilsCrossed } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { type RecipeItem, type CookingHistoryItem } from '@/lib/recipeTypes';

type Props = {
  recipes: RecipeItem[];
  todayStr: string;
  initialHistory?: CookingHistoryItem | null;
  defaultRecipeId?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function CookingHistoryFormModal({
  recipes,
  todayStr,
  initialHistory = null,
  defaultRecipeId = '',
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialHistory);

  const [recipeId, setRecipeId] = useState(
    initialHistory?.recipe_id || defaultRecipeId || recipes[0]?.id || ''
  );
  const [cookedDate, setCookedDate] = useState(
    initialHistory?.cooked_date || todayStr
  );
  const [rating, setRating] = useState<number | null>(initialHistory?.rating ?? null);
  const [comment, setComment] = useState(initialHistory?.comment || '');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!recipeId) return setErrorMsg('요리한 레시피를 선택하세요.');
    if (!cookedDate) return setErrorMsg('조리 날짜를 선택하세요.');

    const payload = {
      recipe_id: recipeId,
      cooked_date: cookedDate,
      rating,
      comment: comment.trim() || null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('cooking_history')
          .update(payload)
          .eq('id', initialHistory!.id)
      : await supabase.from('cooking_history').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`요리 이력 저장 실패: ${error.message}`);
      return;
    }

    onSaved(isEdit ? '요리 이력이 수정되었습니다.' : '새 요리 이력이 등록되었습니다.');
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-amber-300" />
            <h2 className="text-base font-extrabold">
              {isEdit ? '요리 이력 수정' : '요리 이력 추가'}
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
              레시피 선택 *
            </label>
            <select
              value={recipeId}
              onChange={(e) => setRecipeId(e.target.value)}
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold bg-white focus:border-[#1b4d5c] outline-none"
            >
              <option value="" disabled>
                레시피를 선택하세요
              </option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.genre}] {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              조리 날짜 *
            </label>
            <input
              type="date"
              value={cookedDate}
              onChange={(e) => setCookedDate(e.target.value)}
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              이번 회차 평가 (1~5)
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setRating((prev) => (prev === lv ? null : lv))}
                  className={`py-2 rounded-xl text-sm font-black border cursor-pointer transition-colors ${
                    rating !== null && lv <= rating
                      ? 'bg-[#dde48e] border-[#b7bf59] text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              코멘트 (평가 숫자 클릭 시 툴팁으로 표시)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="이번에 만들어 먹은 맛·결과 메모를 남기세요."
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSaving || recipes.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {isEdit ? '수정 저장' : '이력 등록'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}