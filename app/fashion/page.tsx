'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Search,
  Scissors,
  Ruler,
  Shirt,
  Bookmark,
  Archive,
  Coins,
  Heart,
  Star,
  LayoutGrid,
  Table2,
  Pencil,
  ExternalLink,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import FashionDetailModal from '@/components/fashion/FashionDetailModal';
import FashionFormModal from '@/components/fashion/FashionFormModal';
import {
  type FashionItem,
  type FashionCategorySummary,
  type FashionCategory,
  type FashionSeason,
  type FashionStatus,
  FASHION_CATEGORIES,
  FASHION_SEASONS,
  STATUS_META,
  SEASON_META,
  COLOR_SWATCH_MAP,
  formatKrw,
  getLocalDateString,
  summarizeMeasurements,
  normalizeFashionRow,
} from '@/lib/fashionTypes';

type ActiveTab = 'wardrobe' | 'wishlist' | 'disposed' | 'summary';
type DisplayMode = 'cards' | 'ledger';

export default function FashionPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('wardrobe');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('cards');

  // 뷰·테이블 데이터
  const [wardrobeItems, setWardrobeItems] = useState<FashionItem[]>([]);
  const [wishlistItems, setWishlistItems] = useState<FashionItem[]>([]);
  const [disposedItems, setDisposedItems] = useState<FashionItem[]>([]);
  const [summaryRows, setSummaryRows] = useState<FashionCategorySummary[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 & 검색
  const [categoryFilter, setCategoryFilter] = useState<FashionCategory | 'ALL'>(
    'ALL'
  );
  const [seasonFilter, setSeasonFilter] = useState<FashionSeason | 'ALL'>(
    'ALL'
  );
  const [wardrobeSubStatus, setWardrobeSubStatus] = useState<
    'ALL' | '보유중' | '처분고려'
  >('ALL');
  const [wishlistSubStatus, setWishlistSubStatus] = useState<
    'ALL' | '구입예정' | '관심'
  >('ALL');
  const [onlyFavorite, setOnlyFavorite] = useState(false);
  const [searchInput, setSearchInput] = useState('');

  // 모달 상태
  const [detailItem, setDetailItem] = useState<FashionItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FashionItem | null>(null);
  const [defaultFormStatus, setDefaultFormStatus] =
    useState<FashionStatus>('보유중');

  const fetchAllFashionData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [wardrobeRes, wishlistRes, disposedRes, summaryRes] =
      await Promise.all([
        supabase.from('v_wardrobe_items').select('*').range(0, 2999),
        supabase.from('v_fashion_wishlist').select('*').range(0, 2999),
        supabase
          .from('fashion_items')
          .select('*')
          .is('deleted_at', null)
          .eq('status', '처분')
          .order('disposed_date', { ascending: false, nullsFirst: false })
          .order('updated_at', { ascending: false })
          .range(0, 1999),
        supabase.from('v_fashion_category_summary').select('*'),
      ]);

    const errors: string[] = [];
    if (wardrobeRes.error) errors.push(`옷장 조회: ${wardrobeRes.error.message}`);
    if (wishlistRes.error) errors.push(`위시 조회: ${wishlistRes.error.message}`);
    if (disposedRes.error) errors.push(`처분 조회: ${disposedRes.error.message}`);
    if (errors.length > 0) setErrorMsg(errors.join(' / '));

    if (!wardrobeRes.error && wardrobeRes.data) {
      setWardrobeItems(
        wardrobeRes.data.map((r) =>
          normalizeFashionRow(r as Record<string, unknown>)
        )
      );
    }
    if (!wishlistRes.error && wishlistRes.data) {
      setWishlistItems(
        wishlistRes.data.map((r) =>
          normalizeFashionRow(r as Record<string, unknown>)
        )
      );
    }
    if (!disposedRes.error && disposedRes.data) {
      setDisposedItems(
        disposedRes.data.map((r) =>
          normalizeFashionRow(r as Record<string, unknown>)
        )
      );
    }
    if (!summaryRes.error && summaryRes.data) {
      setSummaryRows(
        summaryRes.data.map((r: any) => ({
          category: r.category as FashionCategory,
          owned_count: Number(r.owned_count) || 0,
          owned_total_krw: Number(r.owned_total_krw) || 0,
          consider_disposal_count: Number(r.consider_disposal_count) || 0,
          consider_disposal_total_krw:
            Number(r.consider_disposal_total_krw) || 0,
          planned_count: Number(r.planned_count) || 0,
          planned_budget_krw: Number(r.planned_budget_krw) || 0,
          interested_count: Number(r.interested_count) || 0,
          interested_total_krw: Number(r.interested_total_krw) || 0,
          disposed_count: Number(r.disposed_count) || 0,
        }))
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAllFashionData();
  }, [fetchAllFashionData]);

  // 상단 종합 집계 (v_fashion_category_summary 기준)
  const totals = useMemo(() => {
    return summaryRows.reduce(
      (acc, r) => ({
        ownedCount: acc.ownedCount + r.owned_count,
        ownedKrw: acc.ownedKrw + r.owned_total_krw,
        considerCount: acc.considerCount + r.consider_disposal_count,
        considerKrw: acc.considerKrw + r.consider_disposal_total_krw,
        plannedCount: acc.plannedCount + r.planned_count,
        plannedBudget: acc.plannedBudget + r.planned_budget_krw,
        interestedCount: acc.interestedCount + r.interested_count,
        interestedKrw: acc.interestedKrw + r.interested_total_krw,
        disposedCount: acc.disposedCount + r.disposed_count,
      }),
      {
        ownedCount: 0,
        ownedKrw: 0,
        considerCount: 0,
        considerKrw: 0,
        plannedCount: 0,
        plannedBudget: 0,
        interestedCount: 0,
        interestedKrw: 0,
        disposedCount: 0,
      }
    );
  }, [summaryRows]);

  // 현재 탭의 원본 목록
  const currentTabSource = useMemo(() => {
    if (activeTab === 'wardrobe') return wardrobeItems;
    if (activeTab === 'wishlist') return wishlistItems;
    if (activeTab === 'disposed') return disposedItems;
    return [];
  }, [activeTab, wardrobeItems, wishlistItems, disposedItems]);

  // 필터링된 목록
  const filteredItems = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return currentTabSource.filter((item) => {
      if (activeTab === 'wardrobe' && wardrobeSubStatus !== 'ALL') {
        if (item.status !== wardrobeSubStatus) return false;
      }
      if (activeTab === 'wishlist' && wishlistSubStatus !== 'ALL') {
        if (item.status !== wishlistSubStatus) return false;
      }
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (seasonFilter !== 'ALL' && !item.seasons.includes(seasonFilter)) {
        return false;
      }
      if (onlyFavorite && !item.is_favorite) {
        return false;
      }
      if (!q) return true;

      const pool = [
        item.name,
        item.brand || '',
        item.category,
        item.sub_category || '',
        item.size_label || '',
        item.fit || '',
        item.purchase_place || '',
        item.memo || '',
        ...item.colors,
        ...item.materials,
        ...item.tags,
      ];
      return pool.some((t) => t.toLowerCase().includes(q));
    });
  }, [
    currentTabSource,
    activeTab,
    wardrobeSubStatus,
    wishlistSubStatus,
    categoryFilter,
    seasonFilter,
    onlyFavorite,
    searchInput,
  ]);

  // 상세 / 편집 시 원본 테이블에서 전체 컬럼 조회 (뷰 미포함 컬럼 누락 방지)
  const fetchFullItem = async (id: string): Promise<FashionItem | null> => {
    const { data, error } = await supabase
      .from('fashion_items')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !data) return null;
    return normalizeFashionRow(data as Record<string, unknown>);
  };

  const openDetailModal = async (item: FashionItem) => {
    setDetailItem(item);
    const full = await fetchFullItem(item.id);
    if (full) setDetailItem(full);
  };

  const openCreateModal = (presetStatus?: FashionStatus) => {
    setEditingItem(null);
    setDefaultFormStatus(
      presetStatus || (activeTab === 'wishlist' ? '구입예정' : '보유중')
    );
    setFormOpen(true);
  };

  const openEditModal = async (item: FashionItem) => {
    setDetailItem(null);
    const full = await fetchFullItem(item.id);
    setEditingItem(full || item);
    setDefaultFormStatus((full || item).status);
    setFormOpen(true);
  };

  const handleToggleFavorite = async (item: FashionItem) => {
    const nextVal = !item.is_favorite;
    const { error } = await supabase
      .from('fashion_items')
      .update({ is_favorite: nextVal })
      .eq('id', item.id);

    if (error) {
      setErrorMsg(`즐겨찾기 변경 실패: ${error.message}`);
      return;
    }

    if (detailItem?.id === item.id) {
      setDetailItem({ ...detailItem, is_favorite: nextVal });
    }
    await fetchAllFashionData();
  };

  const handleQuickStatusChange = async (
    item: FashionItem,
    nextStatus: FashionStatus
  ) => {
    const today = getLocalDateString(0);
    const updatePayload: Record<string, unknown> = { status: nextStatus };

    // 위시 -> 보유중(구매 완료) 시 구매일이 비어 있으면 오늘 날짜 자동 입력
    if (
      (item.status === '관심' || item.status === '구입예정') &&
      nextStatus === '보유중' &&
      !item.purchase_date
    ) {
      updatePayload.purchase_date = today;
    }

    // 처분 전환 시 처분일이 비어 있으면 오늘(또는 구매일 이상) 자동 입력
    if (nextStatus === '처분' && !item.disposed_date) {
      updatePayload.disposed_date =
        item.purchase_date && today < item.purchase_date
          ? item.purchase_date
          : today;
    }

    // 처분 -> 보유중 복원 시 처분일 해제
    if (item.status === '처분' && nextStatus === '보유중') {
      updatePayload.disposed_date = null;
    }

    const { error } = await supabase
      .from('fashion_items')
      .update(updatePayload)
      .eq('id', item.id);

    if (error) {
      setErrorMsg(`상태 변경 실패: ${error.message}`);
      return;
    }

    setToastMsg(`"${item.name}" 상태가 [${nextStatus}](으)로 변경되었습니다.`);
    const refreshed = await fetchFullItem(item.id);
    setDetailItem(refreshed);
    await fetchAllFashionData();
  };

  const hasActiveFilter =
    categoryFilter !== 'ALL' ||
    seasonFilter !== 'ALL' ||
    wardrobeSubStatus !== 'ALL' ||
    wishlistSubStatus !== 'ALL' ||
    onlyFavorite ||
    searchInput.trim() !== '';

  const resetFilters = () => {
    setCategoryFilter('ALL');
    setSeasonFilter('ALL');
    setWardrobeSubStatus('ALL');
    setWishlistSubStatus('ALL');
    setOnlyFavorite(false);
    setSearchInput('');
  };

  return (
    <main
      className="min-h-screen bg-[#121926] text-[#1c2330] px-3 sm:px-7 py-6"
      style={{
        backgroundImage:
          'repeating-linear-gradient(90deg, rgba(201, 168, 106, 0.055) 0px, rgba(201, 168, 106, 0.055) 1px, transparent 1px, transparent 28px)',
      }}
    >
      <div className="max-w-[1260px] mx-auto space-y-5">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#d9c39b] hover:text-[#f7ead0] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateModal('구입예정')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-lg bg-[#7c2d36] hover:bg-[#64222a] text-[#fbecee] border border-[#a84a55] cursor-pointer transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5" /> 위시 추가
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('보유중')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-lg bg-[#b08d57] hover:bg-[#9c7b48] text-[#121926] shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 아이템 등록
            </button>
          </div>
        </div>

        {/* 테일러 장부 메인 컨테이너 */}
        <div className="rounded-2xl bg-[#f8f4ec] border-2 border-[#b08d57]/75 shadow-[0_20px_50px_rgba(0,0,0,0.45)] overflow-hidden">
          {/* 양복점 간판 헤더 (Savile Row Atelier Banner) */}
          <header className="px-5 sm:px-8 py-6 bg-[#162030] text-[#f6efe2] border-b-2 border-[#b08d57] space-y-5 relative">
            {/* 상단 미세 스티치 장식선 */}
            <div className="absolute inset-x-4 top-2 border-t border-dashed border-[#b08d57]/35 pointer-events-none" />

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-4">
                <div className="w-13 h-13 rounded-xl bg-[#1f2c42] border-2 border-[#b08d57] text-[#dfb97a] flex items-center justify-center shadow-inner shrink-0">
                  <Scissors className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-mono text-[10px] tracking-[0.28em] uppercase text-[#c9a86a] font-bold">
                    BESPOKE WARDROBE · TAILOR&apos;S LEDGER
                  </div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-wide text-[#fbf6ec] mt-0.5">
                    테일러 옷장
                  </h1>
                </div>
              </div>

              {/* 4개 섹션 탭 */}
              <div className="inline-flex flex-wrap rounded-xl border border-[#b08d57]/45 bg-[#0f1622] p-1 text-xs font-extrabold self-start lg:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('wardrobe')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cursor-pointer transition-colors ${
                    activeTab === 'wardrobe'
                      ? 'bg-[#b08d57] text-[#121926]'
                      : 'text-[#d9cbb4] hover:text-white'
                  }`}
                >
                  <Shirt className="w-3.5 h-3.5" /> 옷장 ({wardrobeItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('wishlist')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cursor-pointer transition-colors ${
                    activeTab === 'wishlist'
                      ? 'bg-[#7c2d36] text-white'
                      : 'text-[#d9cbb4] hover:text-white'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" /> 위시 (
                  {wishlistItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('disposed')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cursor-pointer transition-colors ${
                    activeTab === 'disposed'
                      ? 'bg-stone-500 text-white'
                      : 'text-[#d9cbb4] hover:text-white'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" /> 처분 (
                  {disposedItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('summary')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cursor-pointer transition-colors ${
                    activeTab === 'summary'
                      ? 'bg-[#234737] text-white'
                      : 'text-[#d9cbb4] hover:text-white'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" /> 카테고리 장부
                </button>
              </div>
            </div>

            {/* 상단 4 KPI 요약 (보유 자산 / 처분고려 / 구입예정 예산 / 관심) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('wardrobe');
                  setWardrobeSubStatus('보유중');
                }}
                className="px-4 py-3 rounded-xl bg-[#1e2a3e] hover:bg-[#25344c] border border-[#b08d57]/35 text-left cursor-pointer transition-colors"
              >
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#8fd1b0]">
                  보유 중 옷장
                </div>
                <div className="font-mono text-lg font-black text-[#fbf6ec] mt-1">
                  {totals.ownedCount}벌
                </div>
                <div className="font-mono text-[11px] text-[#c9b796] mt-0.5">
                  {formatKrw(totals.ownedKrw)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('wardrobe');
                  setWardrobeSubStatus('처분고려');
                }}
                className="px-4 py-3 rounded-xl bg-[#1e2a3e] hover:bg-[#25344c] border border-[#b08d57]/35 text-left cursor-pointer transition-colors"
              >
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#e6c382]">
                  처분 고려
                </div>
                <div className="font-mono text-lg font-black text-[#fbf6ec] mt-1">
                  {totals.considerCount}벌
                </div>
                <div className="font-mono text-[11px] text-[#c9b796] mt-0.5">
                  {formatKrw(totals.considerKrw)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('wishlist');
                  setWishlistSubStatus('구입예정');
                }}
                className="px-4 py-3 rounded-xl bg-[#1e2a3e] hover:bg-[#25344c] border border-[#b08d57]/35 text-left cursor-pointer transition-colors"
              >
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#f0a5ad]">
                  구입 예정 예산
                </div>
                <div className="font-mono text-lg font-black text-[#fbf6ec] mt-1">
                  {totals.plannedCount}건
                </div>
                <div className="font-mono text-[11px] text-[#f0c7cc] mt-0.5">
                  {formatKrw(totals.plannedBudget)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('wishlist');
                  setWishlistSubStatus('관심');
                }}
                className="px-4 py-3 rounded-xl bg-[#1e2a3e] hover:bg-[#25344c] border border-[#b08d57]/35 text-left cursor-pointer transition-colors"
              >
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#a9c3e8]">
                  관심 아이템
                </div>
                <div className="font-mono text-lg font-black text-[#fbf6ec] mt-1">
                  {totals.interestedCount}건
                </div>
                <div className="font-mono text-[11px] text-[#c9b796] mt-0.5">
                  {formatKrw(totals.interestedKrw)}
                </div>
              </button>
            </div>
          </header>

          {/* 본문 영역 */}
          <div className="p-5 sm:p-7 space-y-5">
            {/* 에러 / 알림 배너 */}
            {errorMsg && (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold px-4 py-2.5 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {toastMsg && !errorMsg && (
              <div className="flex items-center justify-between bg-[#e8f2ec] border border-[#b5d4c1] text-[#1f4d3a] text-xs font-bold px-4 py-2.5 rounded-xl">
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

            {/* 필터 바 (요약 탭 제외) */}
            {activeTab !== 'summary' && (
              <div className="bg-white rounded-xl border border-[#dfd2bc] p-4 space-y-3">
                {/* 1줄: 서브 상태 + 계절 + 즐겨찾기 + 검색 + 보기 전환 */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeTab === 'wardrobe' && (
                      <>
                        {(['ALL', '보유중', '처분고려'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setWardrobeSubStatus(st)}
                            className={`px-3 py-1 rounded-md text-xs font-extrabold border cursor-pointer ${
                              wardrobeSubStatus === st
                                ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                                : 'bg-[#faf6ef] text-stone-600 border-[#dfd2bc]'
                            }`}
                          >
                            {st === 'ALL' ? '옷장 전체' : st}
                          </button>
                        ))}
                      </>
                    )}

                    {activeTab === 'wishlist' && (
                      <>
                        {(['ALL', '구입예정', '관심'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setWishlistSubStatus(st)}
                            className={`px-3 py-1 rounded-md text-xs font-extrabold border cursor-pointer ${
                              wishlistSubStatus === st
                                ? 'bg-[#7c2d36] text-white border-[#7c2d36]'
                                : 'bg-[#faf6ef] text-stone-600 border-[#dfd2bc]'
                            }`}
                          >
                            {st === 'ALL' ? '위시 전체' : st}
                          </button>
                        ))}
                      </>
                    )}

                    {/* 계절 필터 */}
                    <select
                      value={seasonFilter}
                      onChange={(e) =>
                        setSeasonFilter(e.target.value as FashionSeason | 'ALL')
                      }
                      className="px-2.5 py-1 rounded-md bg-[#faf6ef] border border-[#d6c5ab] text-xs font-bold text-stone-700 cursor-pointer"
                    >
                      <option value="ALL">계절: 전체</option>
                      {FASHION_SEASONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    {/* 최애템 토글 */}
                    <button
                      type="button"
                      onClick={() => setOnlyFavorite((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-extrabold border cursor-pointer ${
                        onlyFavorite
                          ? 'bg-[#7c2d36] text-white border-[#7c2d36]'
                          : 'bg-[#faf6ef] text-stone-600 border-[#dfd2bc]'
                      }`}
                    >
                      <Heart
                        className={`w-3 h-3 ${onlyFavorite ? 'fill-current' : ''}`}
                      />
                      최애만
                    </button>
                  </div>

                  {/* 우측 검색 + 카드/장부표 전환 */}
                  <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <div className="relative flex-1 sm:flex-none sm:w-64">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="아이템명, 브랜드, 색상, 소재, 태그..."
                        className="w-full bg-[#faf6ef] border border-[#d6c5ab] focus:bg-white focus:border-[#162030] rounded-lg pl-8 pr-7 py-1.5 text-xs font-semibold text-stone-800 outline-none"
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

                    <div className="inline-flex rounded-lg border border-[#d6c5ab] bg-[#faf6ef] p-0.5">
                      <button
                        type="button"
                        onClick={() => setDisplayMode('cards')}
                        className={`p-1.5 rounded-md cursor-pointer ${
                          displayMode === 'cards'
                            ? 'bg-[#162030] text-[#f3dfb6]'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                        title="카드 보기"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisplayMode('ledger')}
                        className={`p-1.5 rounded-md cursor-pointer ${
                          displayMode === 'ledger'
                            ? 'bg-[#162030] text-[#f3dfb6]'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                        title="실측 장부표 보기"
                      >
                        <Table2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs font-bold text-[#8c6432] hover:underline cursor-pointer"
                      >
                        초기화
                      </button>
                    )}
                  </div>
                </div>

                {/* 2줄: 카테고리 15종 가로 칩 */}
                <div className="flex flex-wrap gap-1 pt-2 border-t border-dashed border-[#e6dac6]">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('ALL')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold border cursor-pointer ${
                      categoryFilter === 'ALL'
                        ? 'bg-[#b08d57] text-[#121926] border-[#967542]'
                        : 'bg-[#faf6ef] text-stone-600 border-[#e2d6c3] hover:border-[#b08d57]'
                    }`}
                  >
                    전체 카테고리 ({currentTabSource.length})
                  </button>
                  {FASHION_CATEGORIES.map((cat) => {
                    const cnt = currentTabSource.filter(
                      (i) => i.category === cat
                    ).length;
                    if (cnt === 0 && categoryFilter !== cat) return null;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                          categoryFilter === cat
                            ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                            : 'bg-white text-stone-600 border-[#e2d6c3] hover:border-[#162030]'
                        }`}
                      >
                        {cat}{' '}
                        <span className="font-mono opacity-75">{cnt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 콘텐츠 본문 */}
            {isLoading ? (
              <div className="py-24 flex items-center justify-center gap-2 text-sm font-bold text-[#5c4627]">
                <Loader2 className="w-5 h-5 animate-spin" /> 테일러 장부를
                불러오는 중...
              </div>
            ) : activeTab === 'summary' ? (
              /* ================= TAB 4: 카테고리 · 예산 장부 ================= */
              <section className="bg-white rounded-xl border border-[#d6c5ab] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#f3ece0] border-b border-dashed border-[#cbb592] flex items-center justify-between">
                  <h2 className="font-serif text-base font-bold text-[#162030]">
                    카테고리별 보유 자산 · 위시 예산 장부
                  </h2>
                  <span className="text-[11px] font-bold text-[#7d684c]">
                    카테고리 행을 클릭하면 해당 옷장으로 이동합니다
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse min-w-[820px] text-xs">
                    <thead>
                      <tr className="bg-[#faf6ef] border-b border-[#dfd2bc] text-[#5c4627]">
                        <th className="py-3 px-4 text-left font-black">
                          카테고리
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          보유중
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          보유 금액
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          처분고려
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          구입예정
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          구입예정 예산
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          관심
                        </th>
                        <th className="py-3 px-3 text-right font-black">
                          처분
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#efe7d8]">
                      {summaryRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-16 text-center text-sm font-bold text-stone-400"
                          >
                            집계할 패션 아이템이 아직 없습니다.
                          </td>
                        </tr>
                      ) : (
                        summaryRows.map((row) => (
                          <tr
                            key={row.category}
                            onClick={() => {
                              setCategoryFilter(row.category);
                              setActiveTab(
                                row.owned_count + row.consider_disposal_count >
                                  0
                                  ? 'wardrobe'
                                  : 'wishlist'
                              );
                            }}
                            className="hover:bg-[#faf5eb] cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-extrabold text-[#162030]">
                              {row.category}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-extrabold text-[#1f4d3a]">
                              {row.owned_count}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-stone-800">
                              {formatKrw(row.owned_total_krw)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#8a5a14]">
                              {row.consider_disposal_count > 0
                                ? `${row.consider_disposal_count} (${formatKrw(
                                    row.consider_disposal_total_krw
                                  )})`
                                : '-'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-extrabold text-[#7c2d36]">
                              {row.planned_count}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-[#7c2d36]">
                              {row.planned_budget_krw > 0
                                ? formatKrw(row.planned_budget_krw)
                                : '-'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[#243957]">
                              {row.interested_count}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-stone-400">
                              {row.disposed_count}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>

                    {summaryRows.length > 0 && (
                      <tfoot>
                        <tr className="bg-[#162030] text-[#f6efe2] font-mono font-black">
                          <td className="py-3 px-4 font-sans">총 합계</td>
                          <td className="py-3 px-3 text-right text-[#8fd1b0]">
                            {totals.ownedCount}
                          </td>
                          <td className="py-3 px-3 text-right">
                            {formatKrw(totals.ownedKrw)}
                          </td>
                          <td className="py-3 px-3 text-right text-[#e6c382]">
                            {totals.considerCount}
                          </td>
                          <td className="py-3 px-3 text-right text-[#f0a5ad]">
                            {totals.plannedCount}
                          </td>
                          <td className="py-3 px-3 text-right text-[#f0c7cc]">
                            {formatKrw(totals.plannedBudget)}
                          </td>
                          <td className="py-3 px-3 text-right text-[#a9c3e8]">
                            {totals.interestedCount}
                          </td>
                          <td className="py-3 px-3 text-right text-stone-400">
                            {totals.disposedCount}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </section>
            ) : filteredItems.length === 0 ? (
              <div className="py-24 text-center space-y-3 bg-white rounded-xl border border-dashed border-[#cdb896]">
                <Scissors className="w-10 h-10 text-[#cbb592] mx-auto" />
                <p className="text-sm font-bold text-stone-400">
                  {currentTabSource.length === 0
                    ? '등록된 아이템이 없습니다. 우측 상단 버튼으로 첫 아이템을 장부에 남겨보세요.'
                    : '현재 필터 조건에 해당하는 아이템이 없습니다.'}
                </p>
              </div>
            ) : displayMode === 'cards' ? (
              /* ================= 카드 갤러리 뷰 ================= */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredItems.map((item) => {
                  const stMeta = STATUS_META[item.status];
                  const isWish =
                    item.status === '관심' || item.status === '구입예정';
                  const measureLine = summarizeMeasurements(
                    item.measurements,
                    3
                  );

                  return (
                    <article
                      key={item.id}
                      onClick={() => openDetailModal(item)}
                      className={`group bg-white rounded-xl border border-[#dfd2bc] border-l-4 ${stMeta.accentBorder} hover:border-[#b08d57] hover:shadow-md transition-all p-4 flex flex-col justify-between gap-3 cursor-pointer`}
                    >
                      <div className="space-y-2.5">
                        {/* 상단 상태 · 카테고리 · 즐겨찾기/편집 */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-extrabold border ${stMeta.badgeClass}`}
                            >
                              {item.status}
                            </span>
                            <span className="text-[11px] font-bold text-[#6e5635]">
                              {item.category}
                              {item.sub_category
                                ? ` · ${item.sub_category}`
                                : ''}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleFavorite(item);
                              }}
                              className={`p-1 rounded cursor-pointer transition-colors ${
                                item.is_favorite
                                  ? 'text-[#7c2d36]'
                                  : 'text-stone-300 hover:text-[#7c2d36]'
                              }`}
                              title="즐겨찾기 토글"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  item.is_favorite ? 'fill-current' : ''
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(item);
                              }}
                              className="opacity-70 sm:opacity-0 group-hover:opacity-100 p-1 rounded bg-[#f4ede0] hover:bg-[#162030] text-[#5c4627] hover:text-[#f3dfb6] transition-all cursor-pointer"
                              title="편집"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* 썸네일 + 브랜드 · 이름 · 사이즈 */}
                        <div className="flex items-start gap-3">
                          {item.image_urls.length > 0 && (
                            <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#dfd2bc] bg-[#f4eee3] shrink-0">
                              <img
                                src={item.image_urls[0]}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            {item.brand && (
                              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#8f6c38] truncate">
                                {item.brand}
                              </div>
                            )}
                            <h3 className="font-serif text-base font-bold text-[#162030] leading-snug break-keep group-hover:text-[#7c2d36] transition-colors">
                              {item.name}
                            </h3>

                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
                              {item.size_label && (
                                <span className="px-1.5 py-0.5 rounded bg-[#162030] text-[#f3dfb6] font-mono font-bold">
                                  {item.size_label}
                                </span>
                              )}
                              {item.fit && (
                                <span className="px-1.5 py-0.5 rounded bg-[#f3ece0] text-[#5c4627] font-bold">
                                  {item.fit}
                                </span>
                              )}
                              {item.seasons.map((s) => (
                                <span
                                  key={s}
                                  className={`px-1.5 py-0.5 rounded-sm text-[10px] font-bold border ${SEASON_META[s]}`}
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* 색상 스와치 */}
                        {item.colors.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.colors.map((c) => {
                              const hex = COLOR_SWATCH_MAP[c];
                              return (
                                <span
                                  key={c}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#faf6ef] border border-[#e3d7c3] text-[10px] font-bold text-stone-700"
                                >
                                  {hex && (
                                    <span
                                      className="w-2 h-2 rounded-full border border-stone-400/70"
                                      style={{ backgroundColor: hex }}
                                    />
                                  )}
                                  {c}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        {/* 실측 요약 1줄 */}
                        {measureLine && (
                          <div className="px-2.5 py-1.5 rounded-lg bg-[#faf6ef] border border-dashed border-[#d8c6a8] text-[11px] font-mono text-[#5c4627] flex items-center gap-1.5 truncate">
                            <Ruler className="w-3 h-3 text-[#9a7641] shrink-0" />
                            <span className="truncate">{measureLine}</span>
                          </div>
                        )}
                      </div>

                      {/* 하단 가격 · 우선순위/평점 · 링크 */}
                      <div className="pt-2.5 border-t border-dashed border-[#e6dac6] flex items-center justify-between gap-2 text-xs">
                        <div className="font-mono font-black text-[#162030]">
                          {formatKrw(item.price_krw)}
                          {item.purchase_place && (
                            <span className="font-sans font-semibold text-[11px] text-stone-400 ml-1.5">
                              · {item.purchase_place}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.product_url && (
                            <a
                              href={item.product_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-stone-400 hover:text-[#162030]"
                              title="상품 링크 열기"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {isWish && item.priority !== null && (
                            <span className="px-2 py-0.5 rounded bg-[#f8e7e9] text-[#7c2d36] font-mono text-[11px] font-black">
                              P{item.priority}
                            </span>
                          )}
                          {!isWish && item.rating !== null && (
                            <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-black text-[#9e793e]">
                              <Star className="w-3.5 h-3.5 fill-[#b08d57] text-[#b08d57]" />
                              {item.rating}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* ================= 실측 장부 테이블 뷰 ================= */
              <section className="bg-white rounded-xl border border-[#d6c5ab] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse min-w-[960px] text-xs">
                    <thead>
                      <tr className="bg-[#f3ece0] border-b border-[#d6c5ab] text-[#5c4627]">
                        <th className="py-3 px-3 text-left font-black">상태</th>
                        <th className="py-3 px-3 text-left font-black">분류</th>
                        <th className="py-3 px-3 text-left font-black">
                          브랜드 · 아이템명
                        </th>
                        <th className="py-3 px-3 text-center font-black">
                          사이즈 · 핏
                        </th>
                        <th className="py-3 px-3 text-left font-black">
                          실측 (cm)
                        </th>
                        <th className="py-3 px-3 text-left font-black">계절</th>
                        <th className="py-3 px-3 text-right font-black">가격</th>
                        <th className="py-3 px-3 text-center font-black">
                          {activeTab === 'wishlist' ? '우선순위' : '만족도'}
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#efe7d8]">
                      {filteredItems.map((item) => {
                        const stMeta = STATUS_META[item.status];
                        return (
                          <tr
                            key={item.id}
                            onClick={() => openDetailModal(item)}
                            className="hover:bg-[#faf5eb] cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-sm text-[10px] font-extrabold border ${stMeta.badgeClass}`}
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-stone-600 font-bold">
                              {item.category}
                              {item.sub_category ? `/${item.sub_category}` : ''}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                {item.is_favorite && (
                                  <Heart className="w-3 h-3 text-[#7c2d36] fill-current shrink-0" />
                                )}
                                {item.brand && (
                                  <span className="text-[11px] font-extrabold text-[#8f6c38]">
                                    [{item.brand}]
                                  </span>
                                )}
                                <span className="font-bold text-[#162030]">
                                  {item.name}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap font-mono">
                              <span className="font-black text-[#162030]">
                                {item.size_label || '-'}
                              </span>
                              {item.fit && (
                                <span className="text-stone-400 font-sans ml-1">
                                  ({item.fit})
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[#5c4627] max-w-[260px] truncate">
                              {summarizeMeasurements(item.measurements, 5) || (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {item.seasons.join('·') || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#162030] whitespace-nowrap">
                              {formatKrw(item.price_krw)}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-black">
                              {activeTab === 'wishlist'
                                ? item.priority
                                  ? `P${item.priority}`
                                  : '-'
                                : item.rating
                                ? `★${item.rating}`
                                : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* 1. 의복 사양서 상세 모달 */}
      {detailItem && (
        <FashionDetailModal
          item={detailItem}
          onClose={() => setDetailItem(null)}
          onEdit={openEditModal}
          onToggleFavorite={handleToggleFavorite}
          onQuickStatusChange={handleQuickStatusChange}
        />
      )}

      {/* 2. 아이템 등록 / 편집 / 삭제 모달 */}
      {formOpen && (
        <FashionFormModal
          initialItem={editingItem}
          defaultStatus={defaultFormStatus}
          onClose={() => {
            setFormOpen(false);
            setEditingItem(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingItem(null);
            setToastMsg(msg);
            fetchAllFashionData();
          }}
        />
      )}
    </main>
  );
}