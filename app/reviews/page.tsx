'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  FolderCog,
  Search,
  Star,
  FileEdit,
  AlertTriangle,
  Loader2,
  AlertCircle,
  NotebookPen,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import ReviewCategoryModal from '@/components/reviews/ReviewCategoryModal';
import ReviewDetailModal from '@/components/reviews/ReviewDetailModal';
import ReviewFormModal from '@/components/reviews/ReviewFormModal';
import {
  type ReviewCategoryItem,
  type ReviewItem,
  type ReviewStatus,
  REVIEW_STATUSES,
  REVIEW_STATUS_META,
  normalizeReviewCategoryRow,
  normalizeReviewRow,
} from '@/lib/reviewTypes';

type StatusFilter = 'ALL' | ReviewStatus;
type SortMode = 'recent' | 'rating' | 'length';

export default function ReviewsPage() {
  const [todayStr, setTodayStr] = useState('');
  const [categories, setCategories] = useState<ReviewCategoryItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 · 정렬 · 검색
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [searchInput, setSearchInput] = useState('');

  // 모달 상태
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [detailReviewId, setDetailReviewId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingReview, setEditingReview] = useState<ReviewItem | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [catRes, revRes] = await Promise.all([
      supabase
        .from('review_categories')
        .select('*')
        .is('deleted_at', null)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('v_active_reviews')
        .select('*')
        .order('written_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    if (catRes.error) {
      setErrorMsg(`리뷰 분류 불러오기 실패: ${catRes.error.message}`);
    } else {
      setCategories(
        (catRes.data || []).map((row) =>
          normalizeReviewCategoryRow(row as Record<string, unknown>)
        )
      );
    }

    if (revRes.error) {
      setErrorMsg(`리뷰 목록 불러오기 실패: ${revRes.error.message}`);
    } else {
      setReviews(
        (revRes.data || []).map((row) =>
          normalizeReviewRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // 분류별 리뷰 개수 & 상단 노트 요약 집계
  const { reviewCountByCategory, summaryStats } = useMemo(() => {
    const countMap = new Map<string, number>();
    let doneCount = 0;
    let writingCount = 0;
    let plannedCount = 0;
    let totalChars = 0;

    reviews.forEach((r) => {
      countMap.set(r.category_id, (countMap.get(r.category_id) || 0) + 1);
      totalChars += r.body_char_count;
      if (r.status === '작성완료') doneCount += 1;
      else if (r.status === '작성중') writingCount += 1;
      else plannedCount += 1;
    });

    return {
      reviewCountByCategory: countMap,
      summaryStats: { doneCount, writingCount, plannedCount, totalChars },
    };
  }, [reviews]);

  // 필터링 & 정렬
  const filteredReviews = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const matched = reviews.filter((r) => {
      if (categoryFilter !== 'ALL' && r.category_id !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;

      const pool = [
        r.title,
        r.subject_name || '',
        r.category_name,
        r.summary || '',
        ...r.toc,
        ...r.tags,
        ...r.pros,
        ...r.cons,
      ];
      return pool.some((txt) => txt.toLowerCase().includes(q));
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'rating') {
        const ra = a.rating ?? -1;
        const rb = b.rating ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (sortMode === 'length') {
        if (b.body_char_count !== a.body_char_count) {
          return b.body_char_count - a.body_char_count;
        }
      }
      if (b.written_date !== a.written_date) {
        return b.written_date.localeCompare(a.written_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [reviews, categoryFilter, statusFilter, sortMode, searchInput]);

  const activeDetailReview = useMemo(
    () => reviews.find((r) => r.id === detailReviewId) || null,
    [reviews, detailReviewId]
  );

  return (
    <main className="min-h-screen bg-[#e8edf2] px-3 sm:px-8 py-7 text-slate-900">
      <div className="max-w-[1220px] mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-[#1e3a5f] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-white hover:bg-slate-50 text-[#1e3a5f] border border-slate-300 shadow-2xs cursor-pointer transition-colors"
            >
              <FolderCog className="w-4 h-4" /> 분류 관리
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingReview(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1e3a5f] hover:bg-[#152b47] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 리뷰 작성
            </button>
          </div>
        </div>

        {/* 유선지 공책 시트 본체 */}
        <div className="relative bg-[#fdfcf7] rounded-2xl border border-slate-300 shadow-[0_14px_34px_-14px_rgba(30,58,95,0.22)] overflow-hidden flex">
          {/* 좌측 공책 바인더 여백 + 타공 구멍 (데스크톱) */}
          <aside
            aria-hidden="true"
            className="hidden md:flex flex-col items-center justify-around py-14 w-12 shrink-0 bg-[#f6f4ec] border-r-2 border-rose-300/85"
          >
            {[0, 1, 2, 3, 4, 5].map((hole) => (
              <span
                key={hole}
                className="w-4 h-4 rounded-full bg-[#e8edf2] border border-slate-300 shadow-inner"
              />
            ))}
          </aside>

          {/* 공책 우측 본문 영역 (유선 줄무늬) */}
          <div
            className="flex-1 min-w-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0px, transparent 35px, rgba(148, 179, 214, 0.22) 35px, rgba(148, 179, 214, 0.22) 36px)',
            }}
          >
            {/* 공책 상단 표제부 */}
            <header className="px-5 sm:px-8 pt-7 pb-5 border-b-2 border-[#1e3a5f]/20 bg-[#fdfcf7]/90">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] tracking-[0.28em] uppercase font-bold text-rose-500">
                    LINED NOTEBOOK · REVIEW ARCHIVE
                  </div>
                  <div className="flex items-center gap-2.5 mt-1">
                    <NotebookPen className="w-7 h-7 text-[#1e3a5f]" />
                    <h1 className="text-2xl sm:text-3xl font-black text-[#1e3a5f] tracking-tight">
                      리뷰 노트
                    </h1>
                  </div>
                </div>

                {/* 노트 상단 요약 스탬프 */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-slate-600 bg-white/90 border border-slate-200 rounded-xl px-4 py-2">
                  <span>
                    전체{' '}
                    <strong className="font-mono text-[#1e3a5f]">
                      {reviews.length}
                    </strong>
                    편
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    완료{' '}
                    <strong className="font-mono text-emerald-700">
                      {summaryStats.doneCount}
                    </strong>
                  </span>
                  <span>
                    작성중{' '}
                    <strong className="font-mono text-amber-700">
                      {summaryStats.writingCount}
                    </strong>
                  </span>
                  <span>
                    예정{' '}
                    <strong className="font-mono text-slate-500">
                      {summaryStats.plannedCount}
                    </strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    누적{' '}
                    <strong className="font-mono text-[#1e3a5f]">
                      {summaryStats.totalChars.toLocaleString('ko-KR')}
                    </strong>
                    자
                  </span>
                </div>
              </div>

              {/* 분류 필터 칩 */}
              <div className="mt-5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('ALL')}
                  className={`px-3 py-1 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                    categoryFilter === 'ALL'
                      ? 'bg-[#1e3a5f] text-white border-[#1e3a5f]'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-sky-50'
                  }`}
                >
                  전체 분류 ({reviews.length})
                </button>
                {categories.map((cat) => {
                  const cnt = reviewCountByCategory.get(cat.id) || 0;
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-200/95 text-[#1e3a5f] border-[#1e3a5f]'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      {cat.name} ({cnt})
                    </button>
                  );
                })}
              </div>

              {/* 상태 필터 · 정렬 · 검색 */}
              <div className="mt-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      statusFilter === 'ALL'
                        ? 'bg-[#1e3a5f] text-white border-[#1e3a5f]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    전체 상태
                  </button>
                  {REVIEW_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                        statusFilter === st
                          ? `${REVIEW_STATUS_META[st].badgeClass} ring-1 ring-[#1e3a5f] border-[#1e3a5f]`
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <option value="recent">최신 작성순</option>
                    <option value="rating">평점 높은순</option>
                    <option value="length">글자 수 많은순</option>
                  </select>

                  <div className="relative flex-1 sm:flex-none sm:w-60">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="제목, 대상, 목차, 요약, 태그 검색..."
                      className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-7 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#1e3a5f] outline-none"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </header>

            {/* 에러 / 토스트 배너 */}
            {(errorMsg || toastMsg) && (
              <div className="px-5 sm:px-8 pt-4">
                {errorMsg && (
                  <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-xl">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {toastMsg && !errorMsg && (
                  <div className="flex items-center justify-between bg-[#1e3a5f] text-white text-xs font-bold px-4 py-2.5 rounded-xl">
                    <span>{toastMsg}</span>
                    <button
                      type="button"
                      onClick={() => setToastMsg('')}
                      className="cursor-pointer text-amber-300 hover:text-white ml-3 shrink-0"
                    >
                      닫기
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 리뷰 리스트 테이블 (유선지 위 깔끔한 아카이브 목록) */}
            <section className="px-4 sm:px-8 py-5">
              <div className="overflow-x-auto bg-white/80 backdrop-blur-[1px] rounded-xl border border-slate-200/90">
                <table className="w-full border-collapse min-w-[820px] text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#1e3a5f] bg-[#f4f7fb]/90 text-[#1e3a5f] text-xs tracking-wider">
                      <th className="py-3 px-3.5 font-black w-28 text-center">
                        작성일
                      </th>
                      <th className="py-3 px-3 font-black w-28 text-center">
                        분류
                      </th>
                      <th className="py-3 px-4 font-black text-left">
                        제목 · 리뷰 대상 · 목차
                      </th>
                      <th className="py-3 px-3 font-black w-24 text-center">
                        평점
                      </th>
                      <th className="py-3 px-3 font-black w-24 text-center">
                        상태
                      </th>
                      <th className="py-3 px-3 font-black w-24 text-center">
                        분량
                      </th>
                      <th className="py-3 px-3 font-black w-14 text-center">
                        편집
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-sky-100">
                    {isLoading ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-16 text-center text-sm font-bold text-[#1e3a5f]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Loader2 className="w-5 h-5 animate-spin" /> 리뷰 노트를 펼치는 중...
                          </span>
                        </td>
                      </tr>
                    ) : filteredReviews.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-16 text-center text-sm font-bold text-slate-400"
                        >
                          {categories.length === 0
                            ? '먼저 우측 상단 [분류 관리]에서 리뷰 분류를 추가한 뒤 글을 작성해 보세요.'
                            : reviews.length === 0
                            ? '아직 작성된 리뷰가 없습니다. [리뷰 작성] 버튼으로 첫 글을 남겨보세요.'
                            : '현재 조건과 일치하는 리뷰가 없습니다.'}
                        </td>
                      </tr>
                    ) : (
                      filteredReviews.map((review) => {
                        const statusMeta = REVIEW_STATUS_META[review.status];
                        return (
                          <tr
                            key={review.id}
                            onClick={() => setDetailReviewId(review.id)}
                            className="cursor-pointer hover:bg-amber-50/65 transition-colors align-top"
                          >
                            {/* 작성일 */}
                            <td className="py-3.5 px-3.5 text-center font-mono text-xs font-bold text-slate-600 whitespace-nowrap">
                              {review.written_date}
                            </td>

                            {/* 분류 */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span className="inline-block px-2.5 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[11px] font-extrabold text-[#1e3a5f]">
                                {review.category_name}
                              </span>
                            </td>

                            {/* 제목 · 대상 · 요약/목차 미리보기 */}
                            <td className="py-3.5 px-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-black text-slate-900 break-words">
                                  {review.title}
                                </span>
                                {review.subject_name?.trim() && (
                                  <span className="text-xs font-bold text-slate-400">
                                    · {review.subject_name}
                                  </span>
                                )}
                                {review.has_spoiler && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-black">
                                    <AlertTriangle className="w-2.5 h-2.5" /> 스포일러
                                  </span>
                                )}
                              </div>

                              {review.summary?.trim() && (
                                <p className="mt-1 text-xs text-slate-600 line-clamp-1">
                                  {review.summary}
                                </p>
                              )}

                              {(review.toc.length > 0 || review.tags.length > 0) && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                  {review.toc.slice(0, 4).map((heading, i) => (
                                    <span
                                      key={`${heading}-${i}`}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100/75 text-amber-950"
                                    >
                                      {i + 1}. {heading}
                                    </span>
                                  ))}
                                  {review.toc.length > 4 && (
                                    <span className="text-[10px] font-bold text-slate-400">
                                      +{review.toc.length - 4}
                                    </span>
                                  )}
                                  {review.tags.slice(0, 3).map((tag) => (
                                    <span
                                      key={tag}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            {/* 평점 */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              {review.rating ? (
                                <span className="inline-flex items-center gap-0.5 font-mono text-xs font-black text-amber-600">
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                  {review.rating}.0
                                </span>
                              ) : (
                                <span className="text-xs text-slate-300">-</span>
                              )}
                            </td>

                            {/* 상태 */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                                />
                                {review.status}
                              </span>
                            </td>

                            {/* 분량 (섹션 수 / 글자 수) */}
                            <td className="py-3.5 px-3 text-center font-mono text-[11px] font-bold text-slate-500 whitespace-nowrap">
                              <div>{review.section_count}섹션</div>
                              <div className="text-[10px] text-slate-400">
                                {review.body_char_count.toLocaleString('ko-KR')}자
                              </div>
                            </td>

                            {/* 행 끝 편집 버튼 */}
                            <td
                              className="py-3.5 px-3 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReview(review);
                                  setFormOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1e3a5f] hover:bg-[#1e3a5f] hover:text-white text-slate-500 transition-colors cursor-pointer"
                                title="리뷰 편집"
                                aria-label={`${review.title} 편집`}
                              >
                                <FileEdit className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
                Tip: 리뷰를 클릭하면 유선지 공책 상세 보기 창이 열리며, 목차를 클릭해 원하는 섹션으로 바로 이동할 수 있습니다.
              </p>
            </section>
          </div>
        </div>
      </div>

      {/* 1. 리뷰 분류 & 기본 목차 관리 모달 */}
      {categoryModalOpen && (
        <ReviewCategoryModal
          categories={categories}
          reviewCountByCategory={reviewCountByCategory}
          onClose={() => setCategoryModalOpen(false)}
          onChanged={(msg) => {
            setToastMsg(msg);
            fetchAll();
          }}
        />
      )}

      {/* 2. 유선지 공책 상세 보기 모달 */}
      {activeDetailReview && (
        <ReviewDetailModal
          review={activeDetailReview}
          onClose={() => setDetailReviewId(null)}
          onEdit={(target) => {
            setDetailReviewId(null);
            setEditingReview(target);
            setFormOpen(true);
          }}
        />
      )}

      {/* 3. 리뷰 작성 / 편집 / 삭제 에디터 모달 */}
      {formOpen && (
        <ReviewFormModal
          categories={categories}
          initialReview={editingReview}
          todayStr={todayStr}
          onClose={() => {
            setFormOpen(false);
            setEditingReview(null);
          }}
          onSaved={(_savedId, msg) => {
            setFormOpen(false);
            setEditingReview(null);
            setToastMsg(msg);
            fetchAll();
          }}
          onOpenCategoryManager={() => setCategoryModalOpen(true)}
        />
      )}
    </main>
  );
}