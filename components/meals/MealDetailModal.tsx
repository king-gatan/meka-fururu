'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Pencil,
  CopyPlus,
  Star,
  Clock,
  Calendar,
  Store,
  ChefHat,
  Tag,
  StickyNote,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  type MealItem,
  MEAL_TYPE_META,
  SOURCE_TYPE_META,
  formatKoreanDate,
  formatTimeShort,
  formatKstDateTime,
} from '@/lib/mealTypes';

type Props = {
  meal: MealItem;
  onClose: () => void;
  onEdit: (meal: MealItem) => void;
  onDuplicateToday: (meal: MealItem) => void;
};

export default function MealDetailModal({
  meal,
  onClose,
  onEdit,
  onDuplicateToday,
}: Props) {
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  useEffect(() => {
    setActiveImgIdx(0);
  }, [meal.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mealMeta = MEAL_TYPE_META[meal.meal_type];
  const sourceBadge = SOURCE_TYPE_META[meal.source_type];
  const hasImages = meal.image_urls.length > 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fdfaf5] text-stone-800 w-full max-w-2xl max-h-[92vh] rounded-3xl shadow-2xl border-2 border-[#e4d8c7] flex flex-col overflow-hidden"
      >
        {/* 헤더 */}
        <div className="px-5 sm:px-6 py-4 bg-[#f5ede0] border-b border-[#e4d8c7] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${mealMeta.badgeClass}`}
              >
                {meal.meal_type}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${sourceBadge}`}
              >
                {meal.source_type}
              </span>
              {meal.rating !== null && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-extrabold">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {meal.rating}.0
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm font-extrabold text-stone-800">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-4 h-4 text-[#8c6239]" />
                {formatKoreanDate(meal.meal_date)}
              </span>
              {meal.meal_time && (
                <span className="inline-flex items-center gap-1 font-mono text-stone-600 text-xs">
                  <Clock className="w-3.5 h-3.5 text-[#8c6239]" />
                  {formatTimeShort(meal.meal_time)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onDuplicateToday(meal)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
              title="이 메뉴 구성을 복사해 오늘 날짜로 새로 기록"
            >
              <CopyPlus className="w-3.5 h-3.5" /> 다시 기록
            </button>
            <button
              type="button"
              onClick={() => onEdit(meal)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#7b5230] hover:bg-[#5e3d22] text-white text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-stone-200/70 text-stone-500 hover:text-stone-800 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5">
          {/* 식단 사진 갤러리 */}
          {hasImages && (
            <div className="space-y-2">
              <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-stone-200 border border-[#e4d8c7]">
                <img
                  src={meal.image_urls[activeImgIdx] || meal.image_urls[0]}
                  alt={`${meal.meal_date} ${meal.meal_type} 사진`}
                  className="w-full h-full object-cover"
                />
                {meal.image_urls.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIdx(
                          (prev) =>
                            (prev - 1 + meal.image_urls.length) %
                            meal.image_urls.length
                        )
                      }
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 hover:bg-black/75 text-white cursor-pointer"
                      aria-label="이전 사진"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIdx(
                          (prev) => (prev + 1) % meal.image_urls.length
                        )
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 hover:bg-black/75 text-white cursor-pointer"
                      aria-label="다음 사진"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded-full bg-black/60 text-white font-mono text-[11px] font-bold">
                      {activeImgIdx + 1} / {meal.image_urls.length}
                    </span>
                  </>
                )}
              </div>

              {meal.image_urls.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {meal.image_urls.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActiveImgIdx(idx)}
                      className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                        idx === activeImgIdx
                          ? 'border-[#7b5230]'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`썸네일 ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 먹은 메뉴 구성 */}
          <div className="bg-white rounded-2xl border border-[#e7dccb] p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-[#7b5230]">
              먹은 메뉴 ({meal.menu_items.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {meal.menu_items.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="px-3 py-1.5 rounded-xl bg-[#f7f1e6] border border-[#e3d5be] text-sm font-extrabold text-stone-800"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* 연동된 식당 / 레시피 */}
          {(meal.restaurant_name || meal.recipe_name) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {meal.restaurant_name && (
                <div className="bg-[#fdf4ee] border border-[#efd3bf] rounded-2xl p-3.5 flex items-center gap-2.5">
                  <Store className="w-5 h-5 text-[#b5552c] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#a35938]">
                      연동된 식당
                    </div>
                    <div className="text-sm font-extrabold text-stone-900 truncate">
                      {meal.restaurant_name}
                    </div>
                  </div>
                </div>
              )}
              {meal.recipe_name && (
                <div className="bg-[#eef6eb] border border-[#cde0c6] rounded-2xl p-3.5 flex items-center gap-2.5">
                  <ChefHat className="w-5 h-5 text-[#3e6b35] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#4a7541]">
                      연동된 레시피
                    </div>
                    <div className="text-sm font-extrabold text-stone-900 truncate">
                      {meal.recipe_name}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 메모 */}
          {meal.memo?.trim() && (
            <div className="bg-white rounded-2xl border border-[#e7dccb] p-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7b5230]">
                <StickyNote className="w-3.5 h-3.5" /> 메모
              </div>
              <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap break-words">
                {meal.memo}
              </p>
            </div>
          )}

          {/* 태그 */}
          {meal.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-stone-400" />
              {meal.tags.map((t) => (
                <span
                  key={t}
                  className="px-2.5 py-0.5 rounded-full bg-[#f1e9dc] text-stone-700 text-xs font-bold"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          {/* 타임스탬프 */}
          <div className="pt-2 border-t border-[#ebe1d1] flex flex-wrap justify-between text-[11px] font-mono text-stone-400">
            <span>CREATED: {formatKstDateTime(meal.created_at)}</span>
            <span>UPDATED: {formatKstDateTime(meal.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}