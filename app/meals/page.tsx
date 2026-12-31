'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Search,
  Salad,
  BookOpen,
  CalendarDays,
  Table2,
  Star,
  Clock,
  Store,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Camera,
  FileEdit,
  Loader2,
  AlertCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MealDetailModal from '@/components/meals/MealDetailModal';
import MealFormModal, {
  type DuplicateSeed,
} from '@/components/meals/MealFormModal';
import {
  type MealItem,
  type MealType,
  type MealSourceType,
  type DailyMealRow,
  type MenuSuggestion,
  MEAL_TYPES,
  MEAL_SOURCE_TYPES,
  MEAL_TYPE_META,
  SOURCE_TYPE_META,
  getLocalDateString,
  formatKoreanDate,
  formatTimeShort,
  normalizeMealRow,
} from '@/lib/mealTypes';

type ViewMode = 'journal' | 'calendar' | 'table';

export default function MealsPage() {
  const [todayStr, setTodayStr] = useState('');
  const [meals, setMeals] = useState<MealItem[]>([]);
  const [dailyRows, setDailyRows] = useState<DailyMealRow[]>([]);
  const [suggestions, setSuggestions] = useState<MenuSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 뷰 전환 & 필터 & 검색
  const [viewMode, setViewMode] = useState<ViewMode>('journal');
  const [mealTypeFilter, setMealTypeFilter] = useState<MealType | 'ALL'>('ALL');
  const [sourceFilter, setSourceFilter] = useState<MealSourceType | 'ALL'>(
    'ALL'
  );
  const [searchInput, setSearchInput] = useState('');

  // 월간 캘린더 상태
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11); // 0-indexed
  const [selectedCalDate, setSelectedCalDate] = useState('');

  // 모달 상태
  const [detailMealId, setDetailMealId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealItem | null>(null);
  const [duplicateSeed, setDuplicateSeed] = useState<DuplicateSeed | null>(
    null
  );
  const [photoSeedFiles, setPhotoSeedFiles] = useState<File[]>([]);
  const [formDefaultDate, setFormDefaultDate] = useState('');

  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  // 클라이언트 마운트 시 KST 오늘 날짜/월 초기화
  useEffect(() => {
    const now = new Date();
    const today = getLocalDateString(0);
    setTodayStr(today);
    setSelectedCalDate(today);
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
  }, []);

  const fetchAllMealData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [activeRes, dailyRes, sugRes] = await Promise.all([
      supabase.from('v_active_meals').select('*').range(0, 4999),
      supabase.from('v_daily_meals').select('*').range(0, 999),
      supabase.from('v_meal_menu_suggestions').select('*').limit(50),
    ]);

    if (activeRes.error) {
      setErrorMsg(`식단 목록 불러오기 실패: ${activeRes.error.message}`);
    } else {
      setMeals(
        (activeRes.data || []).map((r) =>
          normalizeMealRow(r as Record<string, unknown>)
        )
      );
    }

    if (!dailyRes.error && dailyRes.data) {
      setDailyRows(dailyRes.data as DailyMealRow[]);
    }

    if (!sugRes.error && sugRes.data) {
      setSuggestions(
        (sugRes.data as Record<string, unknown>[]).map((s) => ({
          menu_item: String(s.menu_item || ''),
          eat_count: Number(s.eat_count) || 0,
          last_eaten_date: String(s.last_eaten_date || ''),
        }))
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAllMealData();
  }, [fetchAllMealData]);

  // 최소 2회 이상 먹은 자주 먹는 메뉴 목록
  const frequentSuggestions = useMemo(
    () => suggestions.filter((s) => s.eat_count >= 2),
    [suggestions]
  );

  // 필터링된 식단 목록
  const filteredMeals = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return meals.filter((m) => {
      if (mealTypeFilter !== 'ALL' && m.meal_type !== mealTypeFilter) {
        return false;
      }
      if (sourceFilter !== 'ALL' && m.source_type !== sourceFilter) {
        return false;
      }
      if (!q) return true;

      const pool = [
        m.meal_date,
        m.meal_type,
        m.source_type,
        m.menu_summary,
        m.restaurant_name || '',
        m.recipe_name || '',
        m.memo || '',
        ...m.menu_items,
        ...m.tags,
      ];
      return pool.some((txt) => txt.toLowerCase().includes(q));
    });
  }, [meals, mealTypeFilter, sourceFilter, searchInput]);

  // 일지 타임라인용: 날짜별 그룹핑 (최신 날짜순, 날짜 내부는 v_active_meals 논리 순서 유지)
  const groupedByDate = useMemo(() => {
    const map = new Map<string, MealItem[]>();
    for (const m of filteredMeals) {
      if (!map.has(m.meal_date)) map.set(m.meal_date, []);
      map.get(m.meal_date)!.push(m);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredMeals]);

  // 캘린더 조회용 날짜 -> 식단 맵 (전체 활성 식단 기준)
  const mealsByDateMap = useMemo(() => {
    const map: Record<string, MealItem[]> = {};
    for (const m of meals) {
      if (!map[m.meal_date]) map[m.meal_date] = [];
      map[m.meal_date].push(m);
    }
    return map;
  }, [meals]);

  // 하루 식단표 뷰 필터링
  const filteredDailyRows = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return dailyRows;
    return dailyRows.filter((r) =>
      [
        r.meal_date,
        r.breakfast || '',
        r.brunch || '',
        r.lunch || '',
        r.lunch_dinner || '',
        r.dinner || '',
        r.snack_etc || '',
      ].some((txt) => txt.toLowerCase().includes(q))
    );
  }, [dailyRows, searchInput]);

  // 상단 요약 통계 (이번 달 기준 + 전체)
  const stats = useMemo(() => {
    const currentYm = todayStr ? todayStr.slice(0, 7) : '';
    const monthMeals = currentYm
      ? meals.filter((m) => m.meal_date.startsWith(currentYm))
      : meals;

    const totalCount = meals.length;
    const monthCount = monthMeals.length;
    const homeCount = monthMeals.filter((m) => m.source_type === '집밥').length;
    const outCount = monthMeals.filter(
      (m) => m.source_type === '외식' || m.source_type === '배달·포장'
    ).length;
    const homeRate =
      monthCount > 0 ? Math.round((homeCount / monthCount) * 100) : 0;

    return {
      totalCount,
      monthCount,
      homeCount,
      outCount,
      homeRate,
      topMenus: frequentSuggestions.slice(0, 4),
    };
  }, [meals, frequentSuggestions, todayStr]);

  // 캘린더 날짜 배열 계산
  const calendarGrid = useMemo(() => {
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const blanks = Array.from({ length: firstDay }, (_, i) => i);
    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(
        2,
        '0'
      )}-${String(dayNum).padStart(2, '0')}`;
      return { dayNum, dateStr };
    });
    return { blanks, days };
  }, [calYear, calMonth]);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const openNewMealModal = (dateOverride?: string) => {
    setEditingMeal(null);
    setDuplicateSeed(null);
    setPhotoSeedFiles([]);
    setFormDefaultDate(dateOverride || todayStr || getLocalDateString(0));
    setFormOpen(true);
  };

  const handleQuickPhotoSelected = (files: File[]) => {
    if (files.length === 0) return;
    setEditingMeal(null);
    setDuplicateSeed(null);
    setPhotoSeedFiles(files);
    setFormDefaultDate(todayStr || getLocalDateString(0));
    setFormOpen(true);
  };

  const openEditMealModal = (target: MealItem) => {
    setDetailMealId(null);
    setDuplicateSeed(null);
    setPhotoSeedFiles([]);
    setEditingMeal(target);
    setFormDefaultDate(target.meal_date);
    setFormOpen(true);
  };

  const openDuplicateTodayModal = (source: MealItem) => {
    setDetailMealId(null);
    setEditingMeal(null);
    setPhotoSeedFiles([]);
    setDuplicateSeed({
      meal_type: source.meal_type,
      source_type: source.source_type,
      menu_items: [...source.menu_items],
      restaurant_id: source.restaurant_id,
      restaurant_name: source.restaurant_name,
      recipe_id: source.recipe_id,
      recipe_name: source.recipe_name,
      tags: [...source.tags],
    });
    setFormDefaultDate(todayStr || getLocalDateString(0));
    setFormOpen(true);
  };

  const activeDetailMeal = useMemo(
    () => meals.find((m) => m.id === detailMealId) || null,
    [meals, detailMealId]
  );

  const hasActiveFilter =
    mealTypeFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    searchInput.trim() !== '';

  const resetFilters = () => {
    setMealTypeFilter('ALL');
    setSourceFilter('ALL');
    setSearchInput('');
  };

  const selectedDayMeals = selectedCalDate
    ? mealsByDateMap[selectedCalDate] || []
    : [];

  return (
    <main
      className="min-h-screen bg-[#f5efe6] text-stone-800 px-3 sm:px-7 py-6"
      style={{
        backgroundImage:
          'radial-gradient(rgba(139, 98, 57, 0.08) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <div className="max-w-[1220px] mx-auto space-y-5">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#6e5238] hover:text-[#3d2b1c] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {/* 3종 뷰 전환 */}
            <div className="inline-flex rounded-2xl border border-[#dfd2be] bg-[#fcf8f1] p-1 text-xs font-extrabold shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode('journal')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl cursor-pointer transition-colors ${
                  viewMode === 'journal'
                    ? 'bg-[#7b5230] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> 식단 일지
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl cursor-pointer transition-colors ${
                  viewMode === 'calendar'
                    ? 'bg-[#7b5230] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" /> 월간 달력
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl cursor-pointer transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#7b5230] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" /> 하루 식단표
              </button>
            </div>

            {/* 원클릭 사진 AI 기록 */}
            <input
              ref={quickPhotoInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                e.target.value = '';
                handleQuickPhotoSelected(picked);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => quickPhotoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-2xl bg-[#fcf8f1] hover:bg-[#efe6d6] text-[#2f5828] border border-[#b6d2b0] shadow-xs cursor-pointer transition-colors"
              title="식탁 사진 1~6장을 선택해 AI로 메뉴와 식사 시각 자동 입력"
            >
              <Camera className="w-4 h-4 text-emerald-600" /> 사진으로 기록
            </button>

            <button
              type="button"
              onClick={() => openNewMealModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 식단 기록
            </button>
          </div>
        </div>

        {/* 메인 다이어리 컨테이너 */}
        <div className="rounded-3xl bg-[#fdfaf5] border-2 border-[#e4d6c2] shadow-[0_14px_40px_rgba(94,65,36,0.08)] overflow-hidden">
          {/* 상단 표제부 + 이번 달 요약 */}
          <header className="px-5 sm:px-7 py-6 bg-gradient-to-r from-[#f7efe2] via-[#fbf6ed] to-[#f3f8f0] border-b border-[#e6dac7] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-3.5">
              <div className="w-13 h-13 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Salad className="w-7 h-7" />
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.24em] uppercase font-bold text-[#8c6440]">
                  DAILY TABLE LOG · FOOD JOURNAL
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight mt-0.5">
                  오늘의 식탁
                </h1>
              </div>
            </div>

            {/* 요약 카드 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="px-3.5 py-2.5 rounded-2xl bg-white/90 border border-[#e6dac7]">
                <div className="text-[10px] font-bold text-stone-400">
                  이번 달 끼니
                </div>
                <div className="font-mono text-lg font-black text-stone-900 mt-0.5">
                  {stats.monthCount}
                  <span className="text-[11px] font-bold text-stone-400 ml-1">
                    / 총 {stats.totalCount}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setViewMode('journal');
                  setSourceFilter((prev) => (prev === '집밥' ? 'ALL' : '집밥'));
                }}
                className={`px-3.5 py-2.5 rounded-2xl border text-left cursor-pointer transition-colors ${
                  sourceFilter === '집밥'
                    ? 'bg-[#eef5eb] border-[#96be8b]'
                    : 'bg-white/90 border-[#e6dac7] hover:border-[#96be8b]'
                }`}
              >
                <div className="text-[10px] font-bold text-[#3f6b36]">
                  이달 집밥 비율
                </div>
                <div className="font-mono text-lg font-black text-[#34592c] mt-0.5">
                  {stats.homeRate}%
                  <span className="text-[11px] font-bold text-stone-400 ml-1">
                    ({stats.homeCount}끼)
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setViewMode('journal');
                  setSourceFilter((prev) => (prev === '외식' ? 'ALL' : '외식'));
                }}
                className={`px-3.5 py-2.5 rounded-2xl border text-left cursor-pointer transition-colors ${
                  sourceFilter === '외식'
                    ? 'bg-[#fdf1eb] border-[#e6ae8e]'
                    : 'bg-white/90 border-[#e6dac7] hover:border-[#e6ae8e]'
                }`}
              >
                <div className="text-[10px] font-bold text-[#a34926]">
                  이달 외식 · 배달
                </div>
                <div className="font-mono text-lg font-black text-[#8f3f20] mt-0.5">
                  {stats.outCount}끼
                </div>
              </button>

              <div className="px-3.5 py-2.5 rounded-2xl bg-white/90 border border-[#e6dac7]">
                <div className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> 최애 단골 메뉴
                </div>
                <div className="text-xs font-extrabold text-stone-800 mt-1 truncate">
                  {stats.topMenus.length > 0
                    ? `${stats.topMenus[0].menu_item} (${stats.topMenus[0].eat_count}회)`
                    : '-'}
                </div>
              </div>
            </div>
          </header>

          <div className="p-5 sm:p-7 space-y-5">
            {/* 검색 · 필터 바 (일지/식단표 모드에서 활성화) */}
            {viewMode !== 'calendar' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {/* 끼니 필터 칩 (일지 모드) */}
                  {viewMode === 'journal' ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMealTypeFilter('ALL')}
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                          mealTypeFilter === 'ALL'
                            ? 'bg-[#7b5230] text-white border-[#5e3d22]'
                            : 'bg-white text-stone-600 border-[#e2d5c1] hover:border-[#b99e7c]'
                        }`}
                      >
                        전체 끼니
                      </button>
                      {MEAL_TYPES.map((mt) => {
                        const active = mealTypeFilter === mt;
                        const meta = MEAL_TYPE_META[mt];
                        return (
                          <button
                            key={mt}
                            type="button"
                            onClick={() => setMealTypeFilter(mt)}
                            className={`px-2.5 py-1 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                              active
                                ? `${meta.badgeClass} ring-1 ring-[#7b5230]`
                                : 'bg-white text-stone-600 border-[#e2d5c1] hover:border-[#b99e7c]'
                            }`}
                          >
                            {mt}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-stone-500">
                      날짜별 아침 · 아점 · 점심 · 점저 · 저녁 · 간식/야식을 한눈에 확인합니다.
                    </div>
                  )}

                  {/* 출처 선택 + 검색창 */}
                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    {viewMode === 'journal' && (
                      <select
                        value={sourceFilter}
                        onChange={(e) =>
                          setSourceFilter(
                            e.target.value as MealSourceType | 'ALL'
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#dccdb8] text-xs font-bold text-stone-700 cursor-pointer"
                      >
                        <option value="ALL">출처: 전체</option>
                        {MEAL_SOURCE_TYPES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="relative flex-1 sm:flex-none sm:w-64">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="메뉴, 식당, 레시피, 태그, 메모 검색..."
                        className="w-full bg-white border border-[#dccdb8] focus:border-[#7b5230] rounded-xl pl-8 pr-7 py-1.5 text-xs font-semibold text-stone-800 outline-none placeholder:text-stone-400"
                      />
                      {searchInput && (
                        <button
                          type="button"
                          onClick={() => setSearchInput('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs font-bold text-[#8c5a2b] hover:underline cursor-pointer"
                      >
                        초기화
                      </button>
                    )}
                  </div>
                </div>

                {/* 자주 먹은 메뉴 빠른 검색 칩 (2회 이상 먹은 메뉴만 표시) */}
                {stats.topMenus.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-stone-400 mr-0.5">
                      자주 먹은 메뉴:
                    </span>
                    {stats.topMenus.map((sug) => (
                      <button
                        key={sug.menu_item}
                        type="button"
                        onClick={() => setSearchInput(sug.menu_item)}
                        className="px-2.5 py-0.5 rounded-full bg-[#f5ede0] hover:bg-[#eadcc7] text-[#6d4b2d] font-bold cursor-pointer transition-colors"
                      >
                        {sug.menu_item} ({sug.eat_count})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 에러 / 토스트 배너 */}
            {errorMsg && (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-2xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {toastMsg && !errorMsg && (
              <div className="flex items-center justify-between bg-[#eef6eb] border border-[#b9d7b0] text-[#2f5828] text-xs font-bold px-4 py-2.5 rounded-2xl">
                <span>{toastMsg}</span>
                <button
                  type="button"
                  onClick={() => setToastMsg('')}
                  className="underline cursor-pointer ml-3 shrink-0"
                >
                  닫기
                </button>
              </div>
            )}

            {/* 본문 콘텐츠 */}
            {isLoading ? (
              <div className="py-24 flex items-center justify-center gap-2 text-sm font-bold text-[#7b5230]">
                <Loader2 className="w-5 h-5 animate-spin" /> 식단 기록을 불러오는
                중...
              </div>
            ) : viewMode === 'journal' ? (
              /* ================= VIEW 1: 날짜별 식단 일지 ================= */
              groupedByDate.length === 0 ? (
                <div className="py-24 text-center space-y-3 bg-white rounded-2xl border border-dashed border-[#dccdb8]">
                  <Salad className="w-10 h-10 text-[#c9b497] mx-auto" />
                  <p className="text-sm font-bold text-stone-400">
                    {meals.length === 0
                      ? '아직 기록된 식단이 없습니다. 우측 상단 [사진으로 기록] 또는 [식단 기록] 버튼으로 첫 끼니를 남겨보세요.'
                      : '현재 검색 · 필터 조건에 해당하는 식단이 없습니다.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {groupedByDate.map(([dateKey, dayMeals]) => (
                    <section key={dateKey} className="space-y-3">
                      {/* 날짜 헤더 */}
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#e7dac7]">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm sm:text-base font-black text-stone-800">
                            {formatKoreanDate(dateKey)}
                          </h2>
                          {dateKey === todayStr && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              TODAY
                            </span>
                          )}
                          <span className="text-xs font-mono font-bold text-stone-400">
                            {dayMeals.length}끼
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openNewMealModal(dateKey)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f5ede0] hover:bg-[#e9dcc7] text-[#6d4b2d] text-[11px] font-extrabold cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" /> 이 날 추가
                        </button>
                      </div>

                      {/* 해당 날짜 끼니 카드 그리드 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {dayMeals.map((meal) => (
                          <MealCard
                            key={meal.id}
                            meal={meal}
                            onOpen={() => setDetailMealId(meal.id)}
                            onEdit={() => openEditMealModal(meal)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )
            ) : viewMode === 'calendar' ? (
              /* ================= VIEW 2: 월간 식단 달력 ================= */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* 좌측 달력 */}
                <section className="lg:col-span-8 bg-white rounded-2xl border border-[#e4d8c7] overflow-hidden shadow-2xs">
                  <div className="px-4 py-3.5 bg-[#7b5230] text-white flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <h2 className="text-base sm:text-lg font-black">
                      {calYear}년 {calMonth + 1}월
                    </h2>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 text-center py-2.5 bg-[#f7f1e6] border-b border-[#e4d8c7] text-xs font-extrabold">
                    <div className="text-rose-600">일</div>
                    <div className="text-stone-600">월</div>
                    <div className="text-stone-600">화</div>
                    <div className="text-stone-600">수</div>
                    <div className="text-stone-600">목</div>
                    <div className="text-stone-600">금</div>
                    <div className="text-sky-700">토</div>
                  </div>

                  <div className="grid grid-cols-7 gap-px bg-[#ebe1d1]">
                    {calendarGrid.blanks.map((b) => (
                      <div key={`b-${b}`} className="bg-[#fcfaf6] min-h-[88px]" />
                    ))}

                    {calendarGrid.days.map(({ dayNum, dateStr }) => {
                      const dayList = mealsByDateMap[dateStr] || [];
                      const isSelected = selectedCalDate === dateStr;
                      const isToday = todayStr === dateStr;

                      return (
                        <button
                          key={dateStr}
                          type="button"
                          onClick={() => setSelectedCalDate(dateStr)}
                          className={`min-h-[88px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#fef6e8] ring-2 ring-inset ring-[#7b5230]'
                              : 'bg-white hover:bg-[#faf5ec]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span
                              className={`text-xs font-extrabold px-1.5 py-0.5 rounded-full ${
                                isToday
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-stone-700'
                              }`}
                            >
                              {dayNum}
                            </span>
                            {dayList.length > 0 && (
                              <span className="text-[10px] font-mono font-bold text-[#8c6440]">
                                {dayList.length}끼
                              </span>
                            )}
                          </div>

                          <div className="space-y-0.5 mt-1 w-full">
                            {dayList.slice(0, 3).map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center gap-1 text-[10px] truncate text-stone-700"
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    MEAL_TYPE_META[m.meal_type].dotClass
                                  }`}
                                />
                                <span className="truncate font-semibold">
                                  {m.menu_items[0]}
                                </span>
                              </div>
                            ))}
                            {dayList.length > 3 && (
                              <div className="text-[9px] font-bold text-stone-400 pl-2.5">
                                +{dayList.length - 3}건 더보기
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 우측 선택 날짜 식단 상세 패널 */}
                <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#e4d8c7] p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ebe1d1]">
                    <div>
                      <div className="text-[11px] font-bold text-stone-400">
                        선택한 날짜 식단
                      </div>
                      <h3 className="text-sm sm:text-base font-black text-stone-900 mt-0.5">
                        {selectedCalDate
                          ? formatKoreanDate(selectedCalDate)
                          : '날짜를 선택하세요'}
                      </h3>
                    </div>
                    {selectedCalDate && (
                      <button
                        type="button"
                        onClick={() => openNewMealModal(selectedCalDate)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> 기록
                      </button>
                    )}
                  </div>

                  {selectedDayMeals.length === 0 ? (
                    <div className="py-14 text-center text-xs font-bold text-stone-400">
                      이 날짜에는 기록된 식단이 없습니다.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedDayMeals.map((meal) => (
                        <MealCard
                          key={meal.id}
                          meal={meal}
                          onOpen={() => setDetailMealId(meal.id)}
                          onEdit={() => openEditMealModal(meal)}
                        />
                      ))}
                    </div>
                  )}
                </aside>
              </div>
            ) : (
              /* ================= VIEW 3: 하루 식단표 (v_daily_meals) ================= */
              <section className="bg-white rounded-2xl border border-[#e4d8c7] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse min-w-[900px] text-xs">
                    <thead>
                      <tr className="bg-[#f5ede0] border-b border-[#e0d2bc] text-[#5e4125]">
                        <th className="py-3 px-3.5 w-36 text-left font-black">
                          날짜
                        </th>
                        <th className="py-3 px-3 w-14 text-center font-black">
                          끼니
                        </th>
                        <th className="py-3 px-3 text-left font-black">아침</th>
                        <th className="py-3 px-3 text-left font-black">아점</th>
                        <th className="py-3 px-3 text-left font-black">점심</th>
                        <th className="py-3 px-3 text-left font-black">점저</th>
                        <th className="py-3 px-3 text-left font-black">저녁</th>
                        <th className="py-3 px-3 text-left font-black">
                          간식 · 야식
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#efe6d8]">
                      {filteredDailyRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-16 text-center text-sm font-bold text-stone-400"
                          >
                            표시할 하루 식단표 데이터가 없습니다.
                          </td>
                        </tr>
                      ) : (
                        filteredDailyRows.map((row) => (
                          <tr
                            key={row.meal_date}
                            onClick={() => {
                              setSelectedCalDate(row.meal_date);
                              const [y, m] = row.meal_date
                                .split('-')
                                .map(Number);
                              if (!Number.isNaN(y) && !Number.isNaN(m)) {
                                setCalYear(y);
                                setCalMonth(m - 1);
                              }
                              setViewMode('calendar');
                            }}
                            className="hover:bg-[#faf5ec] cursor-pointer transition-colors align-top"
                            title="클릭하여 해당 날짜의 상세 식단 보기"
                          >
                            <td className="py-3 px-3.5 font-mono font-extrabold text-stone-800 whitespace-nowrap">
                              {row.meal_date}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="px-2 py-0.5 rounded-full bg-[#f5ede0] text-[#7b5230] font-mono font-extrabold">
                                {row.meal_count}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-stone-700 leading-relaxed">
                              {row.breakfast || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-stone-700 leading-relaxed">
                              {row.brunch || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-stone-800 font-medium leading-relaxed">
                              {row.lunch || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-stone-700 leading-relaxed">
                              {row.lunch_dinner || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-stone-800 font-medium leading-relaxed">
                              {row.dinner || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-stone-600 leading-relaxed">
                              {row.snack_etc || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* 1. 식단 상세 모달 */}
      {activeDetailMeal && (
        <MealDetailModal
          meal={activeDetailMeal}
          onClose={() => setDetailMealId(null)}
          onEdit={openEditMealModal}
          onDuplicateToday={openDuplicateTodayModal}
        />
      )}

      {/* 2. 식단 등록 / 편집 / 삭제 모달 */}
      {formOpen && (
        <MealFormModal
          initialMeal={editingMeal}
          duplicateSeed={duplicateSeed}
          initialPhotoFiles={photoSeedFiles}
          defaultDate={formDefaultDate}
          suggestions={suggestions}
          onClose={() => {
            setFormOpen(false);
            setEditingMeal(null);
            setDuplicateSeed(null);
            setPhotoSeedFiles([]);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingMeal(null);
            setDuplicateSeed(null);
            setPhotoSeedFiles([]);
            setToastMsg(msg);
            fetchAllMealData();
          }}
        />
      )}
    </main>
  );
}

/* =========================================================
 * 개별 식단 카드 컴포넌트
 * ========================================================= */
function MealCard({
  meal,
  onOpen,
  onEdit,
}: {
  meal: MealItem;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const mealMeta = MEAL_TYPE_META[meal.meal_type];
  const sourceBadge = SOURCE_TYPE_META[meal.source_type];

  return (
    <article
      onClick={onOpen}
      className="group bg-white rounded-2xl border border-[#e5d9c6] hover:border-[#b7946e] hover:shadow-md transition-all p-4 flex flex-col justify-between gap-3 cursor-pointer"
    >
      <div className="space-y-2.5">
        {/* 상단: 끼니 · 출처 · 시각 · 빠른 편집 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border ${mealMeta.badgeClass}`}
            >
              {meal.meal_type}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border ${sourceBadge}`}
            >
              {meal.source_type}
            </span>
            {meal.meal_time && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-stone-400">
                <Clock className="w-3 h-3" />
                {formatTimeShort(meal.meal_time)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="opacity-70 sm:opacity-0 group-hover:opacity-100 p-1.5 rounded-lg bg-[#f5ede0] hover:bg-[#7b5230] text-[#7b5230] hover:text-white transition-all cursor-pointer"
            title="식단 편집"
            aria-label="식단 편집"
          >
            <FileEdit className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 사진 썸네일(있을 경우) + 메뉴 칩 */}
        <div className="flex items-start gap-3">
          {meal.image_urls.length > 0 && (
            <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#e5d9c6] bg-stone-100 shrink-0 relative">
              <img
                src={meal.image_urls[0]}
                alt={meal.menu_summary}
                className="w-full h-full object-cover"
              />
              {meal.image_urls.length > 1 && (
                <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/65 text-white text-[9px] font-mono font-bold">
                  +{meal.image_urls.length - 1}
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 min-w-0 flex-1">
            {meal.menu_items.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="px-2.5 py-1 rounded-lg bg-[#f8f3ea] text-stone-800 text-xs font-extrabold break-words"
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* 연동된 식당 / 레시피 */}
        {(meal.restaurant_name || meal.recipe_name) && (
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            {meal.restaurant_name && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#fdf1eb] text-[#a34926]">
                <Store className="w-3 h-3" /> {meal.restaurant_name}
              </span>
            )}
            {meal.recipe_name && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#eef5eb] text-[#3a6332]">
                <ChefHat className="w-3 h-3" /> {meal.recipe_name}
              </span>
            )}
          </div>
        )}

        {/* 메모 요약 */}
        {meal.memo?.trim() && (
          <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed">
            {meal.memo}
          </p>
        )}
      </div>

      {/* 하단: 평점 · 태그 · 사진 수 */}
      {(meal.rating !== null || meal.tags.length > 0) && (
        <div className="pt-2 border-t border-[#f2eadc] flex items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap gap-1 min-w-0">
            {meal.tags.slice(0, 3).map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-500 font-bold"
              >
                #{t}
              </span>
            ))}
            {meal.tags.length > 3 && (
              <span className="text-stone-400 font-bold">
                +{meal.tags.length - 3}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {meal.image_urls.length > 0 && (
              <span className="inline-flex items-center gap-0.5 text-stone-400 font-mono">
                <ImageIcon className="w-3 h-3" /> {meal.image_urls.length}
              </span>
            )}
            {meal.rating !== null && (
              <span className="inline-flex items-center gap-0.5 font-mono font-black text-amber-600">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {meal.rating}
              </span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}