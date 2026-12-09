'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  Star,
  FileEdit,
  History,
  UtensilsCrossed,
  Loader2,
  AlertCircle,
  MessageSquare,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import RecipeDetailModal from '@/components/recipes/RecipeDetailModal';
import RecipeFormModal from '@/components/recipes/RecipeFormModal';
import CookingHistoryListModal from '@/components/recipes/CookingHistoryListModal';
import CookingHistoryFormModal from '@/components/recipes/CookingHistoryFormModal';
import {
  type RecipeItem,
  type CookingHistoryItem,
  type RecipeGenre,
  RECIPE_GENRES,
  normalizeRecipeRow,
} from '@/lib/recipeTypes';

type RatingTooltip = {
  id: string;
  name: string;
  comment: string | null;
  top: number;
  left: number;
};

export default function RecipesPage() {
  const [todayStr, setTodayStr] = useState('');
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 통합 검색 / 즐겨찾기 / 장르 필터
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [genreFilter, setGenreFilter] = useState<RecipeGenre | 'ALL'>('ALL');

  // 삭제 모드 (활성화 시 각 행 옆에 휴지통 아이콘 표시)
  const [isDeleteMode, setIsDeleteMode] = useState(false);

  // 모달 상태
  const [detailRecipeId, setDetailRecipeId] = useState<string | null>(null);
  const [recipeFormOpen, setRecipeFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<RecipeItem | null>(null);

  const [historyListOpen, setHistoryListOpen] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [historyFormOpen, setHistoryFormOpen] = useState(false);
  const [editingHistory, setEditingHistory] = useState<CookingHistoryItem | null>(null);
  const [historyDefaultRecipeId, setHistoryDefaultRecipeId] = useState('');

  // 사진 업로드 직후 캐시 갱신용 버전 맵
  const [imageVersionMap, setImageVersionMap] = useState<Record<string, number>>({});

  // 평가 숫자 클릭 툴팁
  const [ratingTooltip, setRatingTooltip] = useState<RatingTooltip | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  // 툴팁 외부 클릭 / ESC 닫기
  useEffect(() => {
    if (!ratingTooltip) return;
    const onDown = (e: MouseEvent) => {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target as Node)) {
        setRatingTooltip(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRatingTooltip(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ratingTooltip]);

  // 레시피 목록 조회
  const fetchRecipes = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('recipe')
      .select('*')
      .is('deleted_at', null)
      .order('is_favorite', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) {
      setErrorMsg(`레시피 불러오기 실패: ${error.message}`);
    } else {
      setRecipes(
        (data || []).map((row) => normalizeRecipeRow(row as Record<string, unknown>))
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchRecipes();
  }, [fetchRecipes]);

  // 즐겨찾기 토글
  const handleToggleFavorite = async (recipe: RecipeItem) => {
    const nextVal = !recipe.is_favorite;
    setRecipes((prev) =>
      prev.map((r) => (r.id === recipe.id ? { ...r, is_favorite: nextVal } : r))
    );

    const { error } = await supabase
      .from('recipe')
      .update({ is_favorite: nextVal })
      .eq('id', recipe.id);

    if (error) {
      setErrorMsg(`즐겨찾기 변경 실패: ${error.message}`);
      fetchRecipes();
    }
  };

  // 레시피 삭제 (휴지통 클릭 -> 확인 팝업 -> Soft Delete)
  const handleDeleteRecipe = async (recipe: RecipeItem) => {
    if (!window.confirm(`"${recipe.name}" 레시피를 정말 삭제할까요?`)) return;

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(recipe.created_at).getTime() + 1000)
    ).toISOString();

    const { error } = await supabase
      .from('recipe')
      .update({ deleted_at: safeNowIso })
      .eq('id', recipe.id);

    if (error) {
      setErrorMsg(`레시피 삭제 실패: ${error.message}`);
      return;
    }

    setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    if (detailRecipeId === recipe.id) setDetailRecipeId(null);
    setToastMsg(`"${recipe.name}" 레시피가 삭제되었습니다.`);
  };

  // 평가 숫자 클릭 시 코멘트 툴팁 열기
  const handleRatingClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    recipe: RecipeItem
  ) => {
    if (ratingTooltip?.id === recipe.id) {
      setRatingTooltip(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popW = 250;
    let left = rect.right - popW;
    if (left < 12) left = 12;
    let top = rect.bottom + 6;
    if (top + 120 > window.innerHeight - 12) {
      top = Math.max(12, rect.top - 104);
    }

    setRatingTooltip({
      id: recipe.id,
      name: recipe.name,
      comment: recipe.comment,
      top,
      left,
    });
  };

  // 통합 검색 (이름 + 재료명 + 태그 + 장르 + 타입) + 즐겨찾기/장르 필터
  const filteredRecipes = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (onlyFavorites && !r.is_favorite) return false;
      if (genreFilter !== 'ALL' && r.genre !== genreFilter) return false;
      if (!q) return true;

      const inName = r.name.toLowerCase().includes(q);
      const inGenre = r.genre.toLowerCase().includes(q);
      const inType = (r.dish_type || '').toLowerCase().includes(q);
      const inIngredients = r.ingredient_names.some((ing) =>
        ing.toLowerCase().includes(q)
      );
      const inTags = r.tags.some((t) => t.toLowerCase().includes(q));
      return inName || inGenre || inType || inIngredients || inTags;
    });
  }, [recipes, appliedQuery, onlyFavorites, genreFilter]);

  const activeDetailRecipe = useMemo(
    () => recipes.find((r) => r.id === detailRecipeId) || null,
    [recipes, detailRecipeId]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(searchInput);
  };

  return (
    <main className="min-h-screen bg-[#f6f5f0] px-4 sm:px-8 py-7">
      <div className="max-w-[1160px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center justify-center gap-2.5">
            <MechaOwlIcon className="w-8 h-8" />
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              레시피
            </h1>
          </div>

          <div className="justify-self-end text-xs font-extrabold text-slate-500">
            총 {filteredRecipes.length}건
            {filteredRecipes.length !== recipes.length && ` / 전체 ${recipes.length}건`}
          </div>
        </header>

        {/* 상단 컨트롤 영역: 좌측 통합 검색·필터 / 우측 2줄 액션 버튼 */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 mb-4">
          {/* 좌측: 통합 검색바 + 즐겨찾기/장르 필터 */}
          <div className="flex flex-col gap-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  onlyFavorites
                    ? 'bg-amber-100 border-amber-400 text-amber-900 shadow-xs'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    onlyFavorites ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                  }`}
                />
                즐겨찾기만 보기
              </button>

              <select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value as RecipeGenre | 'ALL')}
                className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white border border-slate-300 text-slate-700 cursor-pointer"
              >
                <option value="ALL">전체 장르</option>
                {RECIPE_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              {(appliedQuery || onlyFavorites || genreFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setAppliedQuery('');
                    setOnlyFavorites(false);
                    setGenreFilter('ALL');
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 underline cursor-pointer ml-1"
                >
                  필터 초기화
                </button>
              )}
            </div>

            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setAppliedQuery(e.target.value);
                  }}
                  placeholder="레시피명, 재료명(양파), 태그, 장르 통합 검색..."
                  className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-8 py-2 text-sm font-semibold text-slate-800 focus:border-[#1b4d5c] outline-none"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setAppliedQuery('');
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors shrink-0"
              >
                검색
              </button>
            </form>
          </div>

          {/* 우측: 2단 액션 버튼 (요리 이력 추가 / 요리 이력 / 레시피 추가 / 레시피 삭제) */}
          <div className="flex flex-col gap-2 shrink-0">
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                disabled={recipes.length === 0}
                onClick={() => {
                  setEditingHistory(null);
                  setHistoryDefaultRecipeId('');
                  setHistoryFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-40 cursor-pointer transition-colors"
              >
                <UtensilsCrossed className="w-4 h-4" /> 요리 이력 추가
              </button>

              <button
                type="button"
                onClick={() => setHistoryListOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
              >
                <History className="w-4 h-4" /> 요리 이력
              </button>
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteMode(false);
                  setEditingRecipe(null);
                  setRecipeFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" /> 레시피 추가
              </button>

              <button
                type="button"
                disabled={recipes.length === 0}
                onClick={() => setIsDeleteMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-xl shadow-sm disabled:opacity-40 cursor-pointer transition-colors ${
                  isDeleteMode
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300'
                    : 'bg-[#1b4d5c] hover:bg-[#133844] text-white'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                {isDeleteMode ? '삭제 모드 종료' : '레시피 삭제'}
              </button>
            </div>
          </div>
        </div>

        {/* 안내 / 에러 / 토스트 배너 */}
        {isDeleteMode && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-extrabold flex items-center justify-between">
            <span>
              삭제 모드: 각 행 우측의 휴지통 아이콘을 클릭하면 확인 후 레시피가 제거됩니다.
            </span>
            <button
              type="button"
              onClick={() => setIsDeleteMode(false)}
              className="underline cursor-pointer"
            >
              종료
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2 rounded-xl">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              닫기
            </button>
          </div>
        )}

        {/* 레시피 리스트 테이블 */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[680px] text-sm">
              <thead>
                <tr className="bg-[#1b4d5c] text-white text-xs tracking-wider">
                  <th className="py-3.5 px-3 font-extrabold w-12 text-center">★</th>
                  <th className="py-3.5 px-4 font-extrabold w-28 text-center">장르</th>
                  <th className="py-3.5 px-4 font-extrabold w-28 text-center">타입</th>
                  <th className="py-3.5 px-5 font-extrabold text-left">이름</th>
                  <th className="py-3.5 px-4 font-extrabold w-28 text-center">평가</th>
                  {isDeleteMode && (
                    <th className="py-3.5 px-3 font-extrabold w-16 text-center">삭제</th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={isDeleteMode ? 6 : 5}
                      className="py-16 text-center text-sm font-bold text-[#1b4d5c]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" /> 레시피를 불러오는 중...
                      </span>
                    </td>
                  </tr>
                ) : filteredRecipes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isDeleteMode ? 6 : 5}
                      className="py-16 text-center text-sm font-bold text-slate-400"
                    >
                      {recipes.length === 0
                        ? '등록된 레시피가 없습니다. [레시피 추가] 버튼으로 첫 레시피를 만들어 보세요.'
                        : '검색 조건에 일치하는 레시피가 없습니다.'}
                    </td>
                  </tr>
                ) : (
                  filteredRecipes.map((recipe, idx) => {
                    const hasComment = Boolean(recipe.comment?.trim());
                    return (
                      <tr
                        key={recipe.id}
                        className={`transition-colors ${
                          idx % 2 === 1 ? 'bg-[#f8f9fa]' : 'bg-white'
                        } hover:bg-[#eef5f7]`}
                      >
                        {/* 즐겨찾기 별 토글 */}
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(recipe)}
                            className="p-1 rounded-md hover:bg-amber-50 cursor-pointer"
                            title={recipe.is_favorite ? '즐겨찾기 해제' : '즐겨찾기 등록'}
                          >
                            <Star
                              className={`w-4 h-4 transition-colors ${
                                recipe.is_favorite
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-slate-300 hover:text-amber-400'
                              }`}
                            />
                          </button>
                        </td>

                        {/* 장르 */}
                        <td className="py-3 px-4 text-center font-bold text-slate-700 whitespace-nowrap">
                          {recipe.genre}
                        </td>

                        {/* 타입 */}
                        <td className="py-3 px-4 text-center font-semibold text-slate-600 whitespace-nowrap">
                          {recipe.dish_type || <span className="text-slate-300">-</span>}
                        </td>

                        {/* 이름 (클릭 시 넓은 모달 상세 팝업) + 우측 끝 편집 버튼 */}
                        <td className="py-3 px-5">
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => setDetailRecipeId(recipe.id)}
                              className="text-left group/name cursor-pointer min-w-0 flex-1"
                            >
                              <div className="font-extrabold text-slate-900 group-hover/name:text-[#1b4d5c] group-hover/name:underline truncate">
                                {recipe.name}
                              </div>
                              {recipe.tags.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {recipe.tags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="text-[10px] font-bold bg-slate-200/75 text-slate-600 px-1.5 py-0.5 rounded"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingRecipe(recipe);
                                setRecipeFormOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1b4d5c] hover:bg-[#1b4d5c] hover:text-white text-slate-500 shadow-2xs transition-colors cursor-pointer shrink-0"
                              title="레시피 편집"
                              aria-label={`${recipe.name} 편집`}
                            >
                              <FileEdit className="w-4 h-4" />
                            </button>
                          </div>
                        </td>

                        {/* 평가 숫자 (클릭 시 툴팁으로 코멘트 출력) */}
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={(e) => handleRatingClick(e, recipe)}
                            className={`inline-flex items-center justify-center gap-1 min-w-[46px] px-2.5 py-1 rounded-lg text-sm font-black border transition-colors cursor-pointer ${
                              hasComment
                                ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                            title="클릭하여 레시피 코멘트 보기"
                          >
                            <span>{recipe.rating ?? '-'}</span>
                            {hasComment && (
                              <MessageSquare className="w-3 h-3 text-amber-600" />
                            )}
                          </button>
                        </td>

                        {/* 삭제 모드 시 휴지통 아이콘 */}
                        {isDeleteMode && (
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteRecipe(recipe)}
                              className="p-2 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white transition-colors cursor-pointer"
                              title="레시피 삭제"
                              aria-label={`${recipe.name} 삭제`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
          Tip: 레시피 이름을 클릭하면 손글씨 노트 상세 팝업이 열리고, 평가 숫자를 클릭하면 레시피 총평 툴팁이 표시됩니다.
        </p>
      </div>

      {/* 메인 평가 숫자 클릭 코멘트 툴팁 */}
      {ratingTooltip && (
        <div
          ref={tooltipRef}
          style={{ top: ratingTooltip.top, left: ratingTooltip.left }}
          className="fixed z-50 w-[250px] bg-slate-900 text-white rounded-xl shadow-2xl p-3 text-xs leading-relaxed"
        >
          <div className="flex items-center justify-between mb-1 text-[10px] font-extrabold text-amber-300">
            <span className="truncate pr-2">{ratingTooltip.name} 코멘트</span>
            <button
              type="button"
              onClick={() => setRatingTooltip(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <p className="whitespace-pre-wrap break-words">
            {ratingTooltip.comment?.trim() || '등록된 레시피 총평이 없습니다.'}
          </p>
        </div>
      )}

      {/* 1. 레시피 상세 넓은 모달 팝업 */}
      {activeDetailRecipe && (
        <RecipeDetailModal
          recipe={activeDetailRecipe}
          imageVersion={imageVersionMap[activeDetailRecipe.id]}
          onClose={() => setDetailRecipeId(null)}
          onEdit={(target) => {
            setDetailRecipeId(null);
            setEditingRecipe(target);
            setRecipeFormOpen(true);
          }}
          onToggleFavorite={handleToggleFavorite}
          onAddHistory={(target) => {
            setEditingHistory(null);
            setHistoryDefaultRecipeId(target.id);
            setHistoryFormOpen(true);
          }}
        />
      )}

      {/* 2. 레시피 추가 / 편집 모달 */}
      {recipeFormOpen && (
        <RecipeFormModal
          initialRecipe={editingRecipe}
          onClose={() => {
            setRecipeFormOpen(false);
            setEditingRecipe(null);
          }}
          onSaved={(saved, msg, imageUpdated) => {
            setRecipeFormOpen(false);
            setEditingRecipe(null);
            setToastMsg(msg);
            if (imageUpdated) {
              setImageVersionMap((prev) => ({
                ...prev,
                [saved.id]: Date.now(),
              }));
            }
            fetchRecipes();
          }}
        />
      )}

      {/* 3. 요리 이력 목록 팝업 */}
      {historyListOpen && (
        <CookingHistoryListModal
          recipes={recipes}
          refreshKey={historyRefreshKey}
          onClose={() => setHistoryListOpen(false)}
          onAddNew={() => {
            setEditingHistory(null);
            setHistoryDefaultRecipeId('');
            setHistoryFormOpen(true);
          }}
          onEditHistory={(history) => {
            setEditingHistory(history);
            setHistoryFormOpen(true);
          }}
          onOpenRecipeDetail={(recipeId) => {
            setHistoryListOpen(false);
            setDetailRecipeId(recipeId);
          }}
        />
      )}

      {/* 4. 요리 이력 추가 / 수정 팝업 */}
      {historyFormOpen && (
        <CookingHistoryFormModal
          recipes={recipes}
          todayStr={todayStr}
          initialHistory={editingHistory}
          defaultRecipeId={historyDefaultRecipeId}
          onClose={() => {
            setHistoryFormOpen(false);
            setEditingHistory(null);
          }}
          onSaved={(msg) => {
            setHistoryFormOpen(false);
            setEditingHistory(null);
            setToastMsg(msg);
            setHistoryRefreshKey((k) => k + 1);
          }}
        />
      )}
    </main>
  );
}