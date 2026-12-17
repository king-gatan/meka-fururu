'use client';

import { useState, useEffect } from 'react';
import { Gaegu } from 'next/font/google';
import {
  X,
  Play,
  Star,
  Pencil,
  Clock,
  ImageOff,
  History,
} from 'lucide-react';
import {
  type RecipeItem,
  getRecipeImageUrl,
  formatServings,
  formatCookTime,
  formatDurationMinutes,
  formatIngredientQuantity,
} from '@/lib/recipeTypes';

const recipeHandwriting = Gaegu({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
});

type Props = {
  recipe: RecipeItem;
  imageVersion?: number;
  disableEscape?: boolean;
  onClose: () => void;
  onEdit: (recipe: RecipeItem) => void;
  onToggleFavorite: (recipe: RecipeItem) => void;
  onViewHistory: (recipe: RecipeItem) => void;
};

export default function RecipeDetailModal({
  recipe,
  imageVersion,
  disableEscape = false,
  onClose,
  onEdit,
  onToggleFavorite,
  onViewHistory,
}: Props) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [recipe.id, imageVersion]);

  useEffect(() => {
    if (disableEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [disableEscape, onClose]);

  const imgSrc = getRecipeImageUrl(recipe.id, imageVersion);
  const sortedSteps = [...recipe.steps].sort(
    (a, b) => (a.step || 0) - (b.step || 0)
  );

  // 노트 테이블 느낌을 위해 최소 10줄 유지
  const emptyRowCount = Math.max(0, 10 - recipe.ingredients.length);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <style>{`
        .recipe-grid-paper {
          background-color: #fcfbf7;
          background-image:
            linear-gradient(to right, rgba(160, 152, 136, 0.13) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(160, 152, 136, 0.13) 1px, transparent 1px);
          background-size: 22px 22px;
        }
        .memo-highlight {
          background: linear-gradient(180deg, transparent 48%, rgba(244, 180, 186, 0.55) 48%, rgba(244, 180, 186, 0.55) 92%, transparent 92%);
        }
      `}</style>

      <div
        onClick={(e) => e.stopPropagation()}
        className="recipe-grid-paper relative w-full max-w-[1040px] max-h-[92vh] rounded-2xl shadow-2xl border border-[#ded8cc] flex flex-col overflow-hidden"
      >
        {/* 상단 컨트롤 바 */}
        <div className="px-5 py-3 bg-[#f4f0e6]/90 border-b border-[#e4ddd0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 text-xs font-extrabold rounded-full bg-[#1b4d5c] text-white">
              {recipe.genre}
            </span>
            {recipe.dish_type && (
              <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-white border border-slate-300 text-slate-700">
                {recipe.dish_type}
              </span>
            )}
            {recipe.tags.map((tag) => (
              <span
                key={tag}
                className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100/80 text-amber-900"
              >
                #{tag}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(recipe)}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                recipe.is_favorite
                  ? 'bg-amber-50 border-amber-300 text-amber-500'
                  : 'bg-white border-slate-200 text-slate-400 hover:text-amber-500'
              }`}
              title={recipe.is_favorite ? '즐겨찾기 해제' : '즐겨찾기 추가'}
            >
              <Star
                className={`w-4 h-4 ${recipe.is_favorite ? 'fill-amber-400' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => onViewHistory(recipe)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-extrabold rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#1b4d5c]" /> 요리 이력
            </button>

            <button
              type="button"
              onClick={() => onEdit(recipe)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-extrabold rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#1b4d5c]" /> 편집
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/80 hover:bg-slate-200 text-slate-600 cursor-pointer ml-1"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 노트 본문 2단 레이아웃 */}
        <div className="overflow-y-auto p-5 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* 좌측 컬럼 (메타 정보 + Rating/Difficulty + 재료 테이블 + Memo) */}
            <div className="lg:col-span-6 space-y-5">
              {/* Name / Time / Servings */}
              <div className="space-y-2.5">
                <div className="flex items-baseline gap-3 border-b border-slate-300/80 pb-1">
                  <span className="w-20 text-xs font-bold text-slate-500 shrink-0">
                    Name :
                  </span>
                  <h2
                    className={`${recipeHandwriting.className} text-2xl sm:text-[28px] font-bold text-slate-900 leading-tight`}
                  >
                    {recipe.name}
                  </h2>
                </div>

                <div className="flex items-baseline gap-3 border-b border-slate-300/80 pb-1">
                  <span className="w-20 text-xs font-bold text-slate-500 shrink-0">
                    Time :
                  </span>
                  <span
                    className={`${recipeHandwriting.className} text-xl text-slate-800`}
                  >
                    {formatCookTime(recipe.cook_time_min)}
                  </span>
                </div>

                <div className="flex items-baseline gap-3 border-b border-slate-300/80 pb-1">
                  <span className="w-20 text-xs font-bold text-slate-500 shrink-0">
                    Servings :
                  </span>
                  <span
                    className={`${recipeHandwriting.className} text-xl text-slate-800`}
                  >
                    {formatServings(recipe.servings)}
                  </span>
                </div>
              </div>

              {/* Rating & Difficulty 5칸 게이지 */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="text-center text-xs font-bold text-slate-500 mb-1.5">
                    Rating {recipe.rating ? `(${recipe.rating}/5)` : '(미평가)'}
                  </div>
                  <div className="grid grid-cols-5 border border-slate-400/80 rounded-sm overflow-hidden bg-white/80 h-7">
                    {[1, 2, 3, 4, 5].map((lv) => {
                      const filled =
                        recipe.rating !== null && lv <= recipe.rating;
                      return (
                        <div
                          key={lv}
                          className={`border-r last:border-r-0 border-slate-300 transition-colors ${
                            filled ? 'bg-[#dde48e]' : 'bg-transparent'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-center text-xs font-bold text-slate-500 mb-1.5">
                    Difficulty{' '}
                    {recipe.difficulty ? `(${recipe.difficulty}/5)` : '(미정)'}
                  </div>
                  <div className="grid grid-cols-5 border border-slate-400/80 rounded-sm overflow-hidden bg-white/80 h-7">
                    {[1, 2, 3, 4, 5].map((lv) => {
                      const filled =
                        recipe.difficulty !== null && lv <= recipe.difficulty;
                      return (
                        <div
                          key={lv}
                          className={`border-r last:border-r-0 border-slate-300 transition-colors ${
                            filled ? 'bg-[#f4bc8c]' : 'bg-transparent'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Ingredients / Quantity 노트 테이블 */}
              <div className="bg-white/65 border border-slate-300/90 rounded-sm overflow-hidden">
                <div className="grid grid-cols-[1fr_115px] border-b border-slate-300 bg-[#f6f3eb]/90 text-xs font-bold text-slate-500 text-center py-1.5">
                  <div className="border-r border-slate-300">Ingredients</div>
                  <div>Quantity</div>
                </div>

                <div className="divide-y divide-slate-200/90">
                  {recipe.ingredients.map((ing, idx) => (
                    <div
                      key={`${ing.name}-${idx}`}
                      className="grid grid-cols-[1fr_115px] items-center min-h-[34px]"
                    >
                      <div
                        className={`${recipeHandwriting.className} px-3 py-1 border-r border-slate-200/90 text-[19px] leading-snug text-slate-900 flex flex-wrap items-center gap-1.5`}
                      >
                        {ing.group && (
                          <span className="font-sans text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {ing.group}
                          </span>
                        )}
                        <span>{ing.name}</span>
                        {ing.note && (
                          <span className="text-[16px] text-slate-500">
                            ({ing.note})
                          </span>
                        )}
                        {ing.optional && (
                          <span className="font-sans text-[10px] font-bold text-amber-700 bg-amber-50 px-1 rounded">
                            선택
                          </span>
                        )}
                      </div>
                      <div
                        className={`${recipeHandwriting.className} px-2 py-1 text-center text-[19px] leading-snug text-slate-800`}
                      >
                        {formatIngredientQuantity(ing)}
                      </div>
                    </div>
                  ))}

                  {/* 빈 노트 줄 채우기 */}
                  {Array.from({ length: emptyRowCount }).map((_, idx) => (
                    <div
                      key={`empty-${idx}`}
                      className="grid grid-cols-[1fr_115px] h-[30px]"
                    >
                      <div className="border-r border-slate-200/90" />
                      <div />
                    </div>
                  ))}
                </div>
              </div>

              {/* Memo & 레시피 총평 */}
              <div className="pt-1 space-y-2">
                <div className="text-xs font-bold text-slate-500 border-b border-slate-300 pb-1">
                  Memo
                </div>

                {recipe.comment && (
                  <p
                    className={`${recipeHandwriting.className} text-[19px] leading-relaxed text-slate-800`}
                  >
                    <span className="font-sans text-[10px] font-extrabold text-[#1b4d5c] bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded mr-2 align-middle">
                      총평
                    </span>
                    {recipe.comment}
                  </p>
                )}

                {recipe.memos.length > 0 ? (
                  <ul className="space-y-1.5">
                    {recipe.memos.map((m, idx) => (
                      <li
                        key={idx}
                        className={`${recipeHandwriting.className} text-[19px] leading-relaxed text-slate-900 border-b border-slate-200/80 pb-1`}
                      >
                        <span className="memo-highlight px-1">{m}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  !recipe.comment && (
                    <p className="text-xs italic text-slate-400 py-2">
                      등록된 메모가 없습니다.
                    </p>
                  )
                )}
              </div>
            </div>

            {/* 우측 컬럼 (음식 사진 + 조리 순서 박스 + 레시피 영상 보기 버튼) */}
            <div className="lg:col-span-6 flex flex-col gap-5">
              {/* Supabase Storage 사진 (meka-fururu/recipe/{id}.jpg) */}
              <div className="w-full aspect-[4/3] rounded-xl overflow-hidden border border-slate-300/80 bg-[#f0ece3] shadow-sm flex items-center justify-center">
                {!imgError ? (
                  <img
                    src={imgSrc}
                    alt={recipe.name}
                    onError={() => setImgError(true)}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
                    <ImageOff className="w-9 h-9 opacity-50" />
                    <span className="text-xs font-bold">
                      등록된 요리 사진이 없습니다
                    </span>
                    <span className="text-[11px] font-mono opacity-75">
                      meka-fururu/recipe/{recipe.id}.jpg
                    </span>
                  </div>
                )}
              </div>

              {/* 조리 순서 테두리 카드 */}
              <div className="bg-white/85 border-[1.5px] border-slate-700/80 rounded-lg p-4 sm:p-5 min-h-[250px] shadow-xs">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">
                  Steps
                </div>

                {sortedSteps.length === 0 ? (
                  <p className="text-xs italic text-slate-400 py-8 text-center">
                    등록된 조리 순서가 없습니다.
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {sortedSteps.map((s, idx) => (
                      <li
                        key={`${s.step}-${idx}`}
                        className={`${recipeHandwriting.className} text-[20px] leading-[1.4] text-slate-900 flex items-start gap-2`}
                      >
                        <span className="font-bold text-[#1b4d5c] shrink-0">
                          {s.step || idx + 1}.
                        </span>
                        <div className="flex-1 break-words">
                          <span>{s.instruction}</span>
                          {s.timer_min && (
                            <span className="font-sans inline-flex items-center gap-0.5 ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-extrabold align-middle">
                              <Clock className="w-3 h-3" />{' '}
                              {formatDurationMinutes(s.timer_min)}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* 하단 레시피 영상 보기 버튼 */}
              <div className="flex items-center justify-end pt-1">
                {recipe.source_url ? (
                  <a
                    href={recipe.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white text-sm font-extrabold shadow-sm transition-colors"
                  >
                    <span>레시피 영상 보기</span>
                    <span className="w-6 h-6 rounded-md bg-white/15 flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-white" />
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-200 text-slate-400 text-xs font-extrabold cursor-not-allowed"
                  >
                    <span>등록된 레시피 URL 없음</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}