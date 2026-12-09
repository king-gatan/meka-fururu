'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { type RecipeItem, type CookingHistoryItem } from '@/lib/recipeTypes';

type Props = {
  recipes: RecipeItem[];
  filterRecipe?: RecipeItem | null;
  refreshKey: number;
  disableEscape?: boolean;
  onClose: () => void;
  onClearFilter?: () => void;
  onAddNew: (recipeId?: string) => void;
  onEditHistory: (history: CookingHistoryItem) => void;
  onOpenRecipeDetail: (recipeId: string) => void;
};

type TooltipState = {
  id: string;
  comment: string | null;
  top: number;
  left: number;
};

export default function CookingHistoryListModal({
  recipes,
  filterRecipe = null,
  refreshKey,
  disableEscape = false,
  onClose,
  onClearFilter,
  onAddNew,
  onEditHistory,
  onOpenRecipeDetail,
}: Props) {
  const [histories, setHistories] = useState<CookingHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const tooltipRef = useRef<HTMLDivElement>(null);

  const recipeNameMap = useMemo(
    () => new Map(recipes.map((r) => [r.id, r])),
    [recipes]
  );

  const fetchHistories = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    let query = supabase
      .from('cooking_history')
      .select(
        'id, recipe_id, cooked_date, rating, comment, created_at, updated_at, deleted_at, recipe(id, name, genre)'
      )
      .is('deleted_at', null);

    if (filterRecipe) {
      query = query.eq('recipe_id', filterRecipe.id);
    }

    const { data, error } = await query
      .order('cooked_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(`요리 이력 조회 실패: ${error.message}`);
    } else {
      const normalized = (data || []).map((row) => {
        const rec = Array.isArray(row.recipe) ? row.recipe[0] : row.recipe;
        return {
          ...(row as unknown as CookingHistoryItem),
          recipe: rec || null,
        };
      });
      setHistories(normalized);
    }

    setIsLoading(false);
  }, [filterRecipe]);

  useEffect(() => {
    fetchHistories();
  }, [fetchHistories, refreshKey]);

  useEffect(() => {
    if (disableEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (tooltip) setTooltip(null);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [disableEscape, tooltip, onClose]);

  useEffect(() => {
    if (!tooltip) return;
    const onDown = (e: MouseEvent) => {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target as Node)) {
        setTooltip(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [tooltip]);

  const handleDelete = async (item: CookingHistoryItem) => {
    const recipeName =
      item.recipe?.name || recipeNameMap.get(item.recipe_id)?.name || '레시피';
    if (
      !window.confirm(
        `[${item.cooked_date}] "${recipeName}" 요리 이력을 삭제할까요?`
      )
    ) {
      return;
    }

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(item.created_at).getTime() + 1000)
    ).toISOString();

    const { error } = await supabase
      .from('cooking_history')
      .update({ deleted_at: safeNowIso })
      .eq('id', item.id);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    setTooltip(null);
    setHistories((prev) => prev.filter((h) => h.id !== item.id));
  };

  const openRatingTooltip = (
    e: React.MouseEvent<HTMLButtonElement>,
    item: CookingHistoryItem
  ) => {
    if (tooltip?.id === item.id) {
      setTooltip(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popW = 240;
    let left = rect.right - popW;
    if (left < 12) left = 12;
    let top = rect.bottom + 6;
    if (top + 110 > window.innerHeight - 12) {
      top = Math.max(12, rect.top - 96);
    }
    setTooltip({
      id: item.id,
      comment: item.comment,
      top,
      left,
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[55] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
      >
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold truncate">
              {filterRecipe ? `${filterRecipe.name} 요리 이력` : '전체 요리 이력'}
            </h2>
            <p className="text-[11px] text-white/75 font-semibold">
              총 {histories.length}건 · 평가 숫자를 클릭하면 코멘트가 표시됩니다.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {filterRecipe && onClearFilter && (
              <button
                type="button"
                onClick={() => {
                  setTooltip(null);
                  onClearFilter();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
              >
                전체 보기
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddNew(filterRecipe?.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 이력 추가
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 테이블 */}
        <div className="overflow-y-auto flex-1 p-4">
          {errorMsg && (
            <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isLoading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm font-bold text-[#1b4d5c]">
              <Loader2 className="w-5 h-5 animate-spin" /> 요리 이력을 불러오는 중...
            </div>
          ) : histories.length === 0 ? (
            <div className="py-16 text-center text-sm font-bold text-slate-400 space-y-2">
              <p>
                {filterRecipe
                  ? `"${filterRecipe.name}"의 요리 이력이 아직 없습니다.`
                  : '등록된 요리 이력이 없습니다.'}
              </p>
              <button
                type="button"
                onClick={() => onAddNew(filterRecipe?.id)}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 첫 요리 이력 기록하기
              </button>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-[#1b4d5c] text-white text-xs">
                    <th className="py-2.5 px-3 font-extrabold w-32 text-center">날짜</th>
                    <th className="py-2.5 px-3 font-extrabold text-left">레시피 이름</th>
                    <th className="py-2.5 px-3 font-extrabold w-24 text-center">평가</th>
                    <th className="py-2.5 px-3 font-extrabold w-24 text-center">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {histories.map((item) => {
                    const matched = recipeNameMap.get(item.recipe_id);
                    const displayName = item.recipe?.name || matched?.name || '(삭제된 레시피)';
                    const hasComment = Boolean(item.comment?.trim());

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 text-center font-mono text-xs font-bold text-slate-600 whitespace-nowrap">
                          {item.cooked_date}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-800">
                          {matched ? (
                            <button
                              type="button"
                              onClick={() => onOpenRecipeDetail(matched.id)}
                              className="hover:text-[#1b4d5c] hover:underline text-left cursor-pointer"
                            >
                              {displayName}
                            </button>
                          ) : (
                            <span className="text-slate-400">{displayName}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => openRatingTooltip(e, item)}
                            className={`inline-flex items-center justify-center gap-1 min-w-[44px] px-2.5 py-1 rounded-lg text-xs font-black border transition-colors cursor-pointer ${
                              hasComment
                                ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                            title="클릭하여 코멘트 보기"
                          >
                            <span>{item.rating ?? '-'}</span>
                            {hasComment && <MessageSquare className="w-3 h-3 text-amber-600" />}
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setTooltip(null);
                                onEditHistory(item);
                              }}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#1b4d5c] hover:text-white text-slate-600 cursor-pointer transition-colors"
                              title="요리 이력 수정"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 cursor-pointer transition-colors"
                              title="요리 이력 삭제"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 평가 숫자 클릭 시 출력되는 코멘트 툴팁 */}
      {tooltip && (
        <div
          ref={tooltipRef}
          onClick={(e) => e.stopPropagation()}
          style={{ top: tooltip.top, left: tooltip.left }}
          className="fixed z-[70] w-[240px] bg-slate-900 text-white rounded-xl shadow-2xl p-3 text-xs leading-relaxed"
        >
          <div className="flex items-center justify-between mb-1 text-[10px] font-extrabold text-amber-300">
            <span>조리 코멘트</span>
            <button
              type="button"
              onClick={() => setTooltip(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <p className="whitespace-pre-wrap break-words">
            {tooltip.comment?.trim() || '등록된 코멘트가 없습니다.'}
          </p>
        </div>
      )}
    </div>
  );
}