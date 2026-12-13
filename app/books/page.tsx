'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Gowun_Batang } from 'next/font/google';
import {
  ArrowLeft,
  Plus,
  Search,
  Bookmark,
  Star,
  FileEdit,
  Loader2,
  AlertCircle,
  BookOpen,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import BookDetailModal from '@/components/books/BookDetailModal';
import BookFormModal from '@/components/books/BookFormModal';
import {
  type BookItem,
  type BookGenre,
  type BookStatus,
  BOOK_GENRES,
  BOOK_STATUS_META,
  normalizeBookRow,
} from '@/lib/bookTypes';

const bookSerif = Gowun_Batang({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
});

type StatusFilter = 'ALL' | BookStatus;
type SortMode = 'recent' | 'rating' | 'title';

export default function BooksPage() {
  const [todayStr, setTodayStr] = useState('');
  const [books, setBooks] = useState<BookItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 · 정렬 · 검색
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [genreFilter, setGenreFilter] = useState<BookGenre | 'ALL'>('ALL');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [searchInput, setSearchInput] = useState('');

  // 단건 빠른 업데이트 중 로딩 ID
  const [busyBookId, setBusyBookId] = useState<string | null>(null);

  // 모달 상태
  const [detailBookId, setDetailBookId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookItem | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchBooks = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('v_active_books')
      .select('*')
      .order('finished_date', { ascending: false, nullsFirst: false })
      .order('updated_at', { ascending: false });

    if (error) {
      setErrorMsg(`독서 목록 불러오기 실패: ${error.message}`);
    } else {
      setBooks(
        (data || []).map((row) =>
          normalizeBookRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchBooks();
  }, [fetchBooks]);

  // 원클릭 즐겨찾기(책갈피) 토글
  const handleToggleFavorite = async (book: BookItem) => {
    if (busyBookId) return;
    setBusyBookId(book.id);
    setErrorMsg('');

    const nextFav = !book.is_favorite;
    const { error } = await supabase
      .from('books')
      .update({ is_favorite: nextFav })
      .eq('id', book.id);

    setBusyBookId(null);

    if (error) {
      setErrorMsg(`즐겨찾기 변경 실패: ${error.message}`);
      return;
    }

    setBooks((prev) =>
      prev.map((b) => (b.id === book.id ? { ...b, is_favorite: nextFav } : b))
    );
    setToastMsg(
      nextFav
        ? `"${book.title}"에 인생책 책갈피를 꽂았습니다.`
        : `"${book.title}"의 책갈피를 해제했습니다.`
    );
  };

  // 시리즈 도서 상세 모달에서 원클릭 +1권 진행
  const handleIncrementVolume = async (book: BookItem) => {
    if (!book.is_series || book.current_volume >= book.total_volumes || busyBookId) {
      return;
    }

    setBusyBookId(book.id);
    setErrorMsg('');

    const nextVol = book.current_volume + 1;
    const reachedEnd = nextVol >= book.total_volumes;
    const nextStatus: BookStatus = reachedEnd
      ? 'CLEAR'
      : book.status === 'NOT_YET'
      ? 'READING'
      : book.status;

    const { error } = await supabase
      .from('books')
      .update({
        current_volume: nextVol,
        status: nextStatus,
        ...(reachedEnd && !book.finished_date && todayStr
          ? { finished_date: todayStr }
          : {}),
      })
      .eq('id', book.id);

    setBusyBookId(null);

    if (error) {
      setErrorMsg(`권수 업데이트 실패: ${error.message}`);
      return;
    }

    setToastMsg(`"${book.title}" 진행 권수가 ${nextVol}/${book.total_volumes}권으로 갱신되었습니다.`);
    fetchBooks();
  };

  // 요약 통계
  const summaryStats = useMemo(() => {
    let readingCount = 0;
    let clearCount = 0;
    let favoriteCount = 0;
    let ratedSum = 0;
    let ratedCount = 0;

    books.forEach((b) => {
      if (b.status === 'READING') readingCount += 1;
      if (b.status === 'CLEAR') clearCount += 1;
      if (b.is_favorite) favoriteCount += 1;
      if (b.rating !== null) {
        ratedSum += b.rating;
        ratedCount += 1;
      }
    });

    const avgRating =
      ratedCount > 0 ? (ratedSum / ratedCount).toFixed(1) : '-';

    return { readingCount, clearCount, favoriteCount, avgRating };
  }, [books]);

  // 필터링 & 정렬
  const filteredBooks = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const matched = books.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (genreFilter !== 'ALL' && b.genre !== genreFilter) return false;
      if (favoriteOnly && !b.is_favorite) return false;
      if (!q) return true;

      const pool = [
        b.title,
        b.subtitle || '',
        ...b.authors,
        b.translator || '',
        b.publisher || '',
        b.genre,
        b.comment || '',
        ...b.highlights,
        ...b.tags,
      ];
      return pool.some((t) => t.toLowerCase().includes(q));
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'rating') {
        const ra = a.rating ?? -1;
        const rb = b.rating ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (sortMode === 'title') {
        return a.title.localeCompare(b.title, 'ko');
      }

      // 기본: 최근 완독일 우선 -> 최근 수정순
      const fa = a.finished_date || '';
      const fb = b.finished_date || '';
      if (fb !== fa) return fb.localeCompare(fa);
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [books, statusFilter, genreFilter, favoriteOnly, sortMode, searchInput]);

  const activeDetailBook = useMemo(
    () => books.find((b) => b.id === detailBookId) || null,
    [books, detailBookId]
  );

  return (
    <main className="min-h-screen bg-[#f4efe6] px-4 sm:px-8 py-7 text-[#2c241d]">
      <div className="max-w-[1160px] mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex items-center justify-between mb-5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#6e5c4a] hover:text-[#2c241d] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditingBook(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#2c241d] hover:bg-[#47392d] text-[#f8f3ea] shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" /> 도서 기록 추가
          </button>
        </div>

        {/* 책 목차(Table of Contents) 스타일 종이 본체 */}
        <div className="bg-[#fdfbf6] rounded-2xl border border-[#d8ccb8] shadow-[0_14px_38px_-16px_rgba(44,36,29,0.22)] overflow-hidden">
          {/* 책 상단 표제부 (Contents Header) */}
          <header className="px-6 sm:px-10 pt-8 pb-6 border-b border-[#e5dac6] bg-gradient-to-b from-[#faf5eb] to-[#fdfbf6]">
            <div className="text-center space-y-1.5">
              <div className="text-[11px] font-mono tracking-[0.35em] uppercase text-[#8c5a3c] font-bold">
                TABLE OF CONTENTS · PERSONAL LIBRARY
              </div>
              <div className="flex items-center justify-center gap-2.5">
                <BookOpen className="w-6 h-6 text-[#8c5a3c]" />
                <h1
                  className={`${bookSerif.className} text-3xl sm:text-4xl font-bold text-[#231c16] tracking-wide`}
                >
                  독서 목차
                </h1>
              </div>
            </div>

            {/* 클래식 이중선 + 서재 요약 통계 */}
            <div className="mt-6 pt-3.5 pb-3 border-y-2 border-double border-[#cbbba2] flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs">
              <span className="text-[#6e5c4a]">
                전체 서재{' '}
                <strong className="font-mono text-sm text-[#231c16]">
                  {books.length}
                </strong>
                권
              </span>
              <span className="text-[#cbbba2]">|</span>
              <span className="text-[#6e5c4a]">
                읽는 중{' '}
                <strong className="font-mono text-sm text-amber-800">
                  {summaryStats.readingCount}
                </strong>
                권
              </span>
              <span className="text-[#cbbba2]">|</span>
              <span className="text-[#6e5c4a]">
                완독{' '}
                <strong className="font-mono text-sm text-emerald-800">
                  {summaryStats.clearCount}
                </strong>
                권
              </span>
              <span className="text-[#cbbba2]">|</span>
              <span className="text-[#6e5c4a]">
                책갈피{' '}
                <strong className="font-mono text-sm text-[#8c5a3c]">
                  {summaryStats.favoriteCount}
                </strong>
                권
              </span>
              <span className="text-[#cbbba2]">|</span>
              <span className="text-[#6e5c4a]">
                평균 평점{' '}
                <strong className="font-mono text-sm text-[#231c16]">
                  ★ {summaryStats.avgRating}
                </strong>
              </span>
            </div>

            {/* 필터 & 검색 컨트롤 바 */}
            <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* 상태 탭 (한글 라벨) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'ALL', label: '전체' },
                    { key: 'READING', label: '읽는 중' },
                    { key: 'CLEAR', label: '완독' },
                    { key: 'NOT_YET', label: '읽기 전' },
                    { key: 'SKIP', label: '스킵' },
                    { key: 'DROP', label: '중단' },
                  ] as const
                ).map((item) => {
                  const active = statusFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setStatusFilter(item.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2c241d] text-[#f8f3ea] border-[#2c241d]'
                          : 'bg-white text-[#6e5c4a] border-[#dcd0bc] hover:bg-[#f3ece0]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setFavoriteOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                    favoriteOnly
                      ? 'bg-amber-50 border-amber-500 text-amber-900'
                      : 'bg-white border-[#dcd0bc] text-[#6e5c4a] hover:bg-[#f3ece0]'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      favoriteOnly ? 'text-amber-600 fill-amber-500' : ''
                    }`}
                  />
                  인생책
                </button>
              </div>

              {/* 장르 · 정렬 · 검색 */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={genreFilter}
                  onChange={(e) =>
                    setGenreFilter(e.target.value as BookGenre | 'ALL')
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d6c9b4] text-xs font-bold text-[#4a3b2e] cursor-pointer"
                >
                  <option value="ALL">전체 장르</option>
                  {BOOK_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d6c9b4] text-xs font-bold text-[#4a3b2e] cursor-pointer"
                >
                  <option value="recent">최근 완독·수정순</option>
                  <option value="rating">평점 높은순</option>
                  <option value="title">타이틀 가나다순</option>
                </select>

                <div className="relative flex-1 sm:flex-none sm:w-52">
                  <Search className="w-3.5 h-3.5 text-[#9c8c7a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="타이틀, 저자, 태그 검색..."
                    className="w-full bg-white border border-[#d6c9b4] rounded-lg pl-8 pr-7 py-1.5 text-xs font-semibold text-[#2c241d] focus:border-[#8c5a3c] outline-none"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9c8c7a] hover:text-[#2c241d] cursor-pointer"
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
            <div className="px-6 sm:px-10 pt-4">
              {errorMsg && (
                <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-xl">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {toastMsg && !errorMsg && (
                <div className="flex items-center justify-between bg-[#2c241d] text-[#f8f3ea] text-xs font-bold px-4 py-2.5 rounded-xl">
                  <span>{toastMsg}</span>
                  <button
                    type="button"
                    onClick={() => setToastMsg('')}
                    className="cursor-pointer text-[#d9a773] hover:text-white ml-3 shrink-0"
                  >
                    닫기
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 책 목차(Table of Contents) 리스트 본문 */}
          <section className="px-4 sm:px-10 py-6">
            <div className="overflow-x-auto">
              <div className="min-w-[820px]">
                {/* 목차 컬럼 헤더 */}
                <div className="grid grid-cols-[44px_38px_minmax(220px,1.8fr)_minmax(110px,0.9fr)_94px_82px_102px_100px_42px] items-center gap-2 pb-2.5 border-b-2 border-[#2c241d] text-[11px] font-extrabold tracking-wider text-[#6e5c4a] uppercase">
                  <div className="text-center font-mono">No.</div>
                  <div className="text-center" title="인생책 즐겨찾기">
                    ★
                  </div>
                  <div className="pl-1">타이틀</div>
                  <div>저자</div>
                  <div className="text-center">장르</div>
                  <div className="text-center">상태</div>
                  <div className="text-center">다 읽은 날</div>
                  <div className="text-center">평점</div>
                  <div className="text-center">편집</div>
                </div>

                {/* 본문 행 */}
                {isLoading ? (
                  <div className="py-20 flex items-center justify-center gap-2 text-sm font-bold text-[#8c5a3c]">
                    <Loader2 className="w-5 h-5 animate-spin" /> 독서 목차를 펼치는 중...
                  </div>
                ) : filteredBooks.length === 0 ? (
                  <div className="py-20 text-center space-y-2">
                    <p
                      className={`${bookSerif.className} text-base font-bold text-[#7c6a57]`}
                    >
                      {books.length === 0
                        ? '아직 서재에 기록된 책이 없습니다.'
                        : '현재 조건에 해당하는 도서가 없습니다.'}
                    </p>
                    {books.length === 0 && (
                      <p className="text-xs text-[#9c8c7a]">
                        우측 상단 [도서 기록 추가] 버튼으로 첫 번째 책을 등록해 보세요.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-[#ece2d0]">
                    {filteredBooks.map((book, idx) => {
                      const statusMeta = BOOK_STATUS_META[book.status];
                      const chapterNo = String(idx + 1).padStart(2, '0');

                      return (
                        <div
                          key={book.id}
                          onClick={() => setDetailBookId(book.id)}
                          className="group grid grid-cols-[44px_38px_minmax(220px,1.8fr)_minmax(110px,0.9fr)_94px_82px_102px_100px_42px] items-center gap-2 py-3.5 px-0.5 hover:bg-[#f5eee2]/85 transition-colors cursor-pointer rounded-md"
                        >
                          {/* 목차 번호 */}
                          <div className="text-center font-mono text-xs font-bold text-[#9c8c7a] group-hover:text-[#8c5a3c]">
                            {chapterNo}
                          </div>

                          {/* 즐겨찾기 (책갈피 원클릭 토글) */}
                          <div
                            className="flex justify-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={busyBookId === book.id}
                              onClick={() => handleToggleFavorite(book)}
                              className="p-1 rounded-md hover:bg-[#eadfcd] transition-colors cursor-pointer disabled:opacity-40"
                              title={
                                book.is_favorite
                                  ? '즐겨찾기 해제'
                                  : '인생책 즐겨찾기 등록'
                              }
                            >
                              <Bookmark
                                className={`w-4 h-4 transition-colors ${
                                  book.is_favorite
                                    ? 'text-[#b45309] fill-[#d97706]'
                                    : 'text-[#cbbba2] hover:text-[#8c5a3c]'
                                }`}
                              />
                            </button>
                          </div>

                          {/* 타이틀 + 점선 리더(····) */}
                          <div className="flex items-baseline gap-2 min-w-0 pl-1">
                            <span
                              className={`${bookSerif.className} text-[15px] font-bold text-[#211a14] group-hover:text-[#8c5a3c] truncate`}
                              title={
                                book.subtitle
                                  ? `${book.title} — ${book.subtitle}`
                                  : book.title
                              }
                            >
                              {book.title}
                            </span>

                            {book.is_series && (
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#efe7d8] text-[#6d533c] shrink-0">
                                {book.current_volume}/{book.total_volumes}권
                              </span>
                            )}

                            {/* 책 목차 특유의 점선 리더 */}
                            <span
                              aria-hidden="true"
                              className="flex-1 border-b border-dotted border-[#cfc2ab] min-w-[16px] -translate-y-0.5"
                            />
                          </div>

                          {/* 저자 */}
                          <div
                            className="text-xs sm:text-[13px] font-semibold text-[#57483a] truncate"
                            title={book.authors.join(', ')}
                          >
                            {book.authors.join(', ')}
                          </div>

                          {/* 장르 */}
                          <div className="text-center">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-[#f2eadc] border border-[#e0d3be] text-[11px] font-bold text-[#5c4836] whitespace-nowrap">
                              {book.genre}
                            </span>
                          </div>

                          {/* 상태 (한글 라벨) */}
                          <div className="text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          </div>

                          {/* 다 읽은 날 */}
                          <div className="text-center font-mono text-xs font-bold text-[#5c4d3e] whitespace-nowrap">
                            {book.finished_date || (
                              <span className="text-[#cbbba2]">—</span>
                            )}
                          </div>

                          {/* 평점 */}
                          <div className="flex items-center justify-center gap-0.5">
                            {book.rating ? (
                              <>
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <Star
                                    key={n}
                                    className={`w-3.5 h-3.5 ${
                                      n <= book.rating!
                                        ? 'text-amber-500 fill-amber-400'
                                        : 'text-[#e3d9c8]'
                                    }`}
                                  />
                                ))}
                              </>
                            ) : (
                              <span className="text-xs text-[#cbbba2] font-mono">
                                —
                              </span>
                            )}
                          </div>

                          {/* 우측 편집 버튼 */}
                          <div
                            className="flex justify-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBook(book);
                                setFormOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-white border border-[#dcd0bc] hover:border-[#2c241d] hover:bg-[#2c241d] hover:text-white text-[#7c6a57] transition-colors cursor-pointer"
                              title="도서 기록 편집"
                              aria-label={`${book.title} 편집`}
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 책 하단 페이지 바닥글 (Colophon 스타일) */}
                <div className="mt-6 pt-3 border-t border-[#e5dac6] flex flex-wrap items-center justify-between text-[11px] text-[#9c8c7a]">
                  <span className="font-mono">
                    SHOWING {filteredBooks.length} OF {books.length} VOLUMES
                  </span>
                  <span>
                    Tip: 목차의 도서를 클릭하면 감상평·발췌 문장·독서 요약(Summary) 상세 창이 열립니다.
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* 1. 도서 상세 모달 (표지 + 감상평 + 발췌 + 독서 요약 보기 버튼) */}
      {activeDetailBook && (
        <BookDetailModal
          book={activeDetailBook}
          serifClassName={bookSerif.className}
          isBusyAction={busyBookId === activeDetailBook.id}
          onClose={() => setDetailBookId(null)}
          onEdit={(target) => {
            setDetailBookId(null);
            setEditingBook(target);
            setFormOpen(true);
          }}
          onToggleFavorite={handleToggleFavorite}
          onIncrementVolume={handleIncrementVolume}
        />
      )}

      {/* 2. 도서 추가 / 편집 / 삭제 모달 */}
      {formOpen && (
        <BookFormModal
          initialBook={editingBook}
          todayStr={todayStr}
          onClose={() => {
            setFormOpen(false);
            setEditingBook(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingBook(null);
            setToastMsg(msg);
            fetchBooks();
          }}
        />
      )}
    </main>
  );
}