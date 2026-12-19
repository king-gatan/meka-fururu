'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Search,
  LayoutGrid,
  List,
  Star,
  Heart,
  HardDrive,
  Film,
  FileEdit,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  VintageProjectorIcon,
  FilmSprocketStrip,
} from '@/components/movies/CinemaIcons';
import MovieDetailModal from '@/components/movies/MovieDetailModal';
import MovieFormModal from '@/components/movies/MovieFormModal';
import {
  type MovieItem,
  type MovieGenre,
  type MovieStatus,
  type MovieViewingChannel,
  MOVIE_GENRES,
  MOVIE_STATUSES,
  MOVIE_STATUS_META,
  MOVIE_VIEWING_CHANNELS,
  AGE_RATING_META,
  formatRuntimeMinutes,
  normalizeMovieRow,
} from '@/lib/movieTypes';

type ViewMode = 'grid' | 'list';
type SortMode = 'watched' | 'release' | 'rating' | 'title' | 'watch_count';

export default function MoviesPage() {
  const [todayStr, setTodayStr] = useState('');
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 뷰 전환 & 필터 · 정렬 · 검색
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [statusFilter, setStatusFilter] = useState<MovieStatus | 'ALL'>('ALL');
  const [genreFilter, setGenreFilter] = useState<MovieGenre | 'ALL'>('ALL');
  const [channelFilter, setChannelFilter] = useState<
    MovieViewingChannel | 'ALL'
  >('ALL');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('watched');
  const [searchInput, setSearchInput] = useState('');

  // 단건 빠른 업데이트 상태
  const [busyMovieId, setBusyMovieId] = useState<string | null>(null);

  // 모달 상태
  const [detailMovieId, setDetailMovieId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingMovie, setEditingMovie] = useState<MovieItem | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchMovies = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('v_active_movies')
      .select('*')
      .order('watched_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(`영화 목록 불러오기 실패: ${error.message}`);
    } else {
      setMovies(
        (data || []).map((row) =>
          normalizeMovieRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  // 인생 영화(즐겨찾기) 토글
  const handleToggleFavorite = async (movie: MovieItem) => {
    if (busyMovieId) return;
    setBusyMovieId(movie.id);
    setErrorMsg('');

    const nextFav = !movie.is_favorite;
    const { error } = await supabase
      .from('movies')
      .update({ is_favorite: nextFav })
      .eq('id', movie.id);

    setBusyMovieId(null);

    if (error) {
      setErrorMsg(`인생 영화 변경 실패: ${error.message}`);
      return;
    }

    setMovies((prev) =>
      prev.map((m) => (m.id === movie.id ? { ...m, is_favorite: nextFav } : m))
    );
    setToastMsg(
      nextFav
        ? `"${movie.title}"을(를) 인생 영화로 등록했습니다.`
        : `"${movie.title}" 인생 영화 표시를 해제했습니다.`
    );
  };

  // 원클릭 +1회차 관람 횟수 증가
  const handleIncrementWatchCount = async (movie: MovieItem) => {
    if (busyMovieId) return;
    setBusyMovieId(movie.id);
    setErrorMsg('');

    const nextCount = movie.watch_count + 1;
    const updatePayload: {
      watch_count: number;
      status?: MovieStatus;
    } = {
      watch_count: nextCount,
    };
    if (movie.status === 'NOT_YET') {
      updatePayload.status = 'SEEN';
    }

    const { error } = await supabase
      .from('movies')
      .update(updatePayload)
      .eq('id', movie.id);

    setBusyMovieId(null);

    if (error) {
      setErrorMsg(`관람 횟수 갱신 실패: ${error.message}`);
      return;
    }

    setToastMsg(`"${movie.title}" 관람 기록 +1 (${nextCount}회차)`);
    fetchMovies();
  };

  // 상단 요약 통계
  const summaryStats = useMemo(() => {
    let seenCount = 0;
    let notYetCount = 0;
    let favoriteCount = 0;
    let ownedCount = 0;
    let totalWatchedMin = 0;

    movies.forEach((m) => {
      if (m.status === 'SEEN') {
        seenCount += 1;
        if (m.runtime_min && m.runtime_min > 0) {
          totalWatchedMin += m.runtime_min * Math.max(1, m.watch_count);
        }
      } else if (m.status === 'NOT_YET') {
        notYetCount += 1;
      }
      if (m.is_favorite) favoriteCount += 1;
      if (m.is_owned) ownedCount += 1;
    });

    return {
      seenCount,
      notYetCount,
      favoriteCount,
      ownedCount,
      totalWatchedHours: Math.round(totalWatchedMin / 60),
    };
  }, [movies]);

  // 필터링 & 정렬
  const filteredMovies = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const matched = movies.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (genreFilter !== 'ALL' && !m.genres.includes(genreFilter)) {
        return false;
      }
      if (channelFilter !== 'ALL' && m.viewing_channel !== channelFilter) {
        return false;
      }
      if (favoriteOnly && !m.is_favorite) return false;
      if (ownedOnly && !m.is_owned) return false;
      if (!q) return true;

      const pool = [
        m.title,
        m.original_title || '',
        m.series_name || '',
        m.importer || '',
        m.distributor || '',
        m.comment || '',
        ...m.genres,
        ...m.countries,
        ...m.directors,
        ...m.cast_members,
        ...m.production_companies,
        ...m.quotes,
        ...m.tags,
      ];
      return pool.some((txt) => txt.toLowerCase().includes(q));
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'release') {
        const ra = a.release_date || '0000-00-00';
        const rb = b.release_date || '0000-00-00';
        if (rb !== ra) return rb.localeCompare(ra);
      } else if (sortMode === 'rating') {
        const ra = a.rating ?? -1;
        const rb = b.rating ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (sortMode === 'title') {
        return a.title.localeCompare(b.title, 'ko-KR');
      } else if (sortMode === 'watch_count') {
        if (b.watch_count !== a.watch_count) {
          return b.watch_count - a.watch_count;
        }
      }

      const wa = a.watched_date || '0000-00-00';
      const wb = b.watched_date || '0000-00-00';
      if (wb !== wa) return wb.localeCompare(wa);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [
    movies,
    statusFilter,
    genreFilter,
    channelFilter,
    favoriteOnly,
    ownedOnly,
    sortMode,
    searchInput,
  ]);

  const activeDetailMovie = useMemo(
    () => movies.find((m) => m.id === detailMovieId) || null,
    [movies, detailMovieId]
  );

  const isDetailBusy = activeDetailMovie
    ? busyMovieId === activeDetailMovie.id
    : false;

  const hasActiveFilter =
    statusFilter !== 'ALL' ||
    genreFilter !== 'ALL' ||
    channelFilter !== 'ALL' ||
    favoriteOnly ||
    ownedOnly ||
    searchInput.trim() !== '';

  const resetFilters = () => {
    setStatusFilter('ALL');
    setGenreFilter('ALL');
    setChannelFilter('ALL');
    setFavoriteOnly(false);
    setOwnedOnly(false);
    setSearchInput('');
  };

  const handleCloseDetail = () => {
    setDetailMovieId(null);
  };

  const handleEditFromDetail = (target: MovieItem) => {
    setDetailMovieId(null);
    setEditingMovie(target);
    setFormOpen(true);
  };

  const handleCloseForm = () => {
    setFormOpen(false);
    setEditingMovie(null);
  };

  const handleSavedForm = (savedId: string | null, msg: string) => {
    setFormOpen(false);
    setEditingMovie(null);
    setToastMsg(msg);
    if (!savedId) setDetailMovieId(null);
    fetchMovies();
  };

  return (
    <main
      className="min-h-screen bg-[#100e0c] text-[#f4ede2] px-3 sm:px-7 py-6 relative overflow-x-hidden"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 70% 34% at 50% 0%, rgba(245, 180, 70, 0.14) 0%, rgba(16, 14, 12, 0) 75%)',
      }}
    >
      <div className="max-w-[1280px] mx-auto space-y-5">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-100/70 hover:text-amber-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center gap-2">
            {/* 포스터 그리드 / 리스트 뷰 전환 */}
            <div className="inline-flex rounded-xl border border-amber-500/30 bg-[#1a1613] p-0.5 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-amber-100/70 hover:text-amber-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> 포스터
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-amber-100/70 hover:text-amber-200'
                }`}
              >
                <List className="w-3.5 h-3.5" /> 리스트
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingMovie(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 shadow-[0_0_20px_rgba(251,191,36,0.25)] cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 영화 추가
            </button>
          </div>
        </div>

        {/* 35mm 필름 시네마 외곽 프레임 */}
        <div className="rounded-2xl bg-[#161310] border border-amber-500/30 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden">
          <FilmSprocketStrip />

          <div className="p-5 sm:p-7 space-y-6">
            {/* 영사기 표제부 + 상영 통계 5종 */}
            <header className="pb-5 border-b border-amber-500/20 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="p-2 rounded-2xl bg-[#211c17] border border-amber-500/30 shadow-inner">
                  <VintageProjectorIcon className="w-12 h-12" />
                </div>
                <div>
                  <div className="font-mono text-[10px] tracking-[0.28em] uppercase font-bold text-amber-400/80">
                    35MM FILM ARCHIVE · PRIVATE CINEMA
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-[#fff7e8] tracking-tight mt-0.5">
                    영화관
                  </h1>
                </div>
              </div>

              {/* 통계 카드 (클릭 시 빠른 필터) */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-2 rounded-xl bg-[#1e1a16] border border-white/10 hover:border-amber-400/50 text-left cursor-pointer transition-colors"
                >
                  <div className="text-[10px] font-bold text-zinc-400">
                    전체 영화
                  </div>
                  <div className="font-mono text-base font-black text-[#fff7e8]">
                    {movies.length}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter((prev) =>
                      prev === 'SEEN' ? 'ALL' : 'SEEN'
                    );
                  }}
                  className={`px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                    statusFilter === 'SEEN'
                      ? 'bg-emerald-950/80 border-emerald-400/60'
                      : 'bg-[#1e1a16] border-white/10 hover:border-emerald-400/50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-emerald-300">
                    관람완료
                  </div>
                  <div className="font-mono text-base font-black text-emerald-200">
                    {summaryStats.seenCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter((prev) =>
                      prev === 'NOT_YET' ? 'ALL' : 'NOT_YET'
                    );
                  }}
                  className={`px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                    statusFilter === 'NOT_YET'
                      ? 'bg-amber-950/80 border-amber-400/60'
                      : 'bg-[#1e1a16] border-white/10 hover:border-amber-400/50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-amber-300">
                    관람예정
                  </div>
                  <div className="font-mono text-base font-black text-amber-200">
                    {summaryStats.notYetCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFavoriteOnly((prev) => !prev)}
                  className={`px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                    favoriteOnly
                      ? 'bg-rose-950/80 border-rose-400/60'
                      : 'bg-[#1e1a16] border-white/10 hover:border-rose-400/50'
                  }`}
                >
                  <div className="text-[10px] font-bold text-rose-300">
                    인생 영화
                  </div>
                  <div className="font-mono text-base font-black text-rose-200">
                    {summaryStats.favoriteCount}
                  </div>
                </button>

                <div className="col-span-2 sm:col-span-1 px-3 py-2 rounded-xl bg-[#1e1a16] border border-white/10 text-left">
                  <div className="text-[10px] font-bold text-amber-300/80">
                    소장 / 누적관람
                  </div>
                  <div className="font-mono text-sm font-black text-[#fff7e8] mt-0.5">
                    {summaryStats.ownedCount}편
                    <span className="text-[11px] font-bold text-zinc-400 ml-1">
                      · {summaryStats.totalWatchedHours}h
                    </span>
                  </div>
                </div>
              </div>
            </header>

            {/* 필터 & 검색 컨트롤 바 */}
            <div className="space-y-3">
              {/* 관람 상태(한글) + 인생작/소장 칩 */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ALL')}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                      statusFilter === 'ALL'
                        ? 'bg-amber-400 text-zinc-950 border-amber-300'
                        : 'bg-[#1f1b17] text-zinc-300 border-white/10 hover:border-amber-400/40'
                    }`}
                  >
                    전체 상태
                  </button>

                  {MOVIE_STATUSES.map((st) => {
                    const meta = MOVIE_STATUS_META[st];
                    const active = statusFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                          active
                            ? `${meta.badgeClass} ring-1 ring-amber-300`
                            : 'bg-[#1f1b17] text-zinc-300 border-white/10 hover:border-amber-400/40'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setOwnedOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                      ownedOnly
                        ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                        : 'bg-[#1f1b17] text-zinc-400 border-white/10 hover:text-amber-200'
                    }`}
                  >
                    <HardDrive className="w-3 h-3" /> 소장만
                  </button>

                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-xs font-bold text-amber-300/80 hover:text-amber-200 underline cursor-pointer ml-1"
                    >
                      초기화
                    </button>
                  )}
                </div>

                {/* 장르 · 관람경로 · 정렬 · 통합 검색 */}
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  <select
                    value={genreFilter}
                    onChange={(e) =>
                      setGenreFilter(e.target.value as MovieGenre | 'ALL')
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#110f0d] border border-amber-500/25 text-xs font-bold text-[#fff7e8] cursor-pointer"
                  >
                    <option value="ALL">장르: 전체</option>
                    {MOVIE_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>

                  <select
                    value={channelFilter}
                    onChange={(e) =>
                      setChannelFilter(
                        e.target.value as MovieViewingChannel | 'ALL'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#110f0d] border border-amber-500/25 text-xs font-bold text-[#fff7e8] cursor-pointer"
                  >
                    <option value="ALL">경로: 전체</option>
                    {MOVIE_VIEWING_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#110f0d] border border-amber-500/25 text-xs font-bold text-[#fff7e8] cursor-pointer"
                  >
                    <option value="watched">최근 관람순</option>
                    <option value="release">최신 개봉순</option>
                    <option value="rating">평점 높은순</option>
                    <option value="watch_count">관람 횟수순</option>
                    <option value="title">제목 가나다순</option>
                  </select>

                  <div className="relative flex-1 sm:flex-none sm:w-60">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="제목, 원제, 감독, 배우, 시리즈, 태그..."
                      className="w-full bg-[#110f0d] border border-amber-500/25 focus:border-amber-400 rounded-lg pl-8 pr-7 py-1.5 text-xs font-semibold text-[#fff7e8] outline-none placeholder:text-zinc-500"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 에러 / 토스트 배너 */}
            {errorMsg && (
              <div className="flex items-center gap-2 bg-rose-950/90 border border-rose-500/50 text-rose-200 text-xs font-bold px-4 py-2.5 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {toastMsg && !errorMsg && (
              <div className="flex items-center justify-between bg-[#251f18] border border-amber-400/50 text-amber-200 text-xs font-bold px-4 py-2.5 rounded-xl">
                <span>{toastMsg}</span>
                <button
                  type="button"
                  onClick={() => setToastMsg('')}
                  className="cursor-pointer text-amber-400 hover:text-white ml-3 shrink-0"
                >
                  닫기
                </button>
              </div>
            )}

            {/* 본문 목록 (로딩 / 빈 상태 / 포스터 그리드 / 테이블 리스트) */}
            {isLoading ? (
              <div className="py-24 flex items-center justify-center gap-2 text-sm font-bold text-amber-300">
                <Loader2 className="w-5 h-5 animate-spin" /> 필름 릴을 불러오는 중...
              </div>
            ) : filteredMovies.length === 0 ? (
              <div className="py-24 text-center space-y-3 bg-[#110f0d] rounded-2xl border border-dashed border-amber-500/25">
                <Film className="w-10 h-10 text-amber-400/40 mx-auto" />
                <p className="text-sm font-bold text-zinc-400">
                  {movies.length === 0
                    ? '아직 등록된 영화가 없습니다. 우측 상단 [영화 추가] 버튼으로 첫 작품을 기록해 보세요.'
                    : '현재 조건과 일치하는 영화가 없습니다.'}
                </p>
              </div>
            ) : viewMode === 'grid' ? (
              /* ================= VIEW 1: 포스터 그리드 ================= */
              <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredMovies.map((movie) => (
                  <MoviePosterCard
                    key={movie.id}
                    movie={movie}
                    onOpen={() => setDetailMovieId(movie.id)}
                    onEdit={() => {
                      setEditingMovie(movie);
                      setFormOpen(true);
                    }}
                    onToggleFavorite={() => handleToggleFavorite(movie)}
                  />
                ))}
              </section>
            ) : (
              /* ================= VIEW 2: 리스트 테이블 ================= */
              <section className="bg-[#12100e] rounded-xl border border-amber-500/20 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse min-w-[880px] text-xs">
                    <thead>
                      <tr className="bg-[#1f1a15] border-b border-amber-500/30 text-amber-200 tracking-wider">
                        <th className="py-3 px-3 w-12 text-center font-black">
                          ♥
                        </th>
                        <th className="py-3 px-3 text-left font-black">
                          작품 · 장르 · 감독
                        </th>
                        <th className="py-3 px-3 w-24 text-center font-black">
                          개봉 · 시간
                        </th>
                        <th className="py-3 px-3 w-24 text-center font-black">
                          상태
                        </th>
                        <th className="py-3 px-3 w-32 text-center font-black">
                          관람일 · 경로
                        </th>
                        <th className="py-3 px-3 w-20 text-center font-black">
                          평점
                        </th>
                        <th className="py-3 px-3 w-16 text-center font-black">
                          소장
                        </th>
                        <th className="py-3 px-2.5 w-14 text-center font-black">
                          편집
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-white/5">
                      {filteredMovies.map((movie) => {
                        const statusMeta = MOVIE_STATUS_META[movie.status];
                        const runtimeStr =
                          movie.runtime_display ||
                          formatRuntimeMinutes(movie.runtime_min);

                        return (
                          <tr
                            key={movie.id}
                            onClick={() => setDetailMovieId(movie.id)}
                            className="cursor-pointer hover:bg-amber-500/10 transition-colors"
                          >
                            {/* 인생 영화 토글 */}
                            <td
                              className="py-3 px-3 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(movie)}
                                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                                title={
                                  movie.is_favorite
                                    ? '인생 영화 해제'
                                    : '인생 영화 등록'
                                }
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    movie.is_favorite
                                      ? 'text-rose-400 fill-rose-400'
                                      : 'text-zinc-600 hover:text-rose-400'
                                  }`}
                                />
                              </button>
                            </td>

                            {/* 포스터 썸네일 + 타이틀 + 감독 + 장르 */}
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-3">
                                <ListPosterThumb
                                  url={movie.poster_url}
                                  title={movie.title}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-sm font-black text-[#fff7e8] truncate">
                                      {movie.title}
                                    </span>
                                    {movie.original_title?.trim() && (
                                      <span className="text-[11px] text-zinc-500 truncate max-w-[200px]">
                                        ({movie.original_title})
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-1 flex flex-wrap items-center gap-1">
                                    {movie.genres.slice(0, 3).map((g) => (
                                      <span
                                        key={g}
                                        className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 text-[10px] font-bold"
                                      >
                                        {g}
                                      </span>
                                    ))}
                                    {movie.directors.length > 0 && (
                                      <span className="text-[11px] text-zinc-400 ml-1 truncate">
                                        감독: {movie.directors.join(', ')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* 개봉연도 · 상영시간 */}
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <div className="font-mono font-bold text-[#fff7e8]">
                                {movie.release_year || '-'}
                              </div>
                              <div className="text-[10px] text-zinc-400 mt-0.5">
                                {runtimeStr}
                              </div>
                            </td>

                            {/* 관람 상태 (한글) */}
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                                />
                                {statusMeta.label}
                              </span>
                            </td>

                            {/* 본 날짜 · 회차 · 경로 */}
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <div className="font-mono font-bold text-amber-200/90">
                                {movie.watched_date || '-'}
                              </div>
                              <div className="text-[10px] text-zinc-400 mt-0.5">
                                {movie.watch_count > 0
                                  ? `${movie.watch_count}회`
                                  : ''}
                                {movie.watch_count > 0 && movie.viewing_channel
                                  ? ' · '
                                  : ''}
                                {movie.viewing_channel || ''}
                              </div>
                            </td>

                            {/* 평점 */}
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              {movie.rating ? (
                                <span className="inline-flex items-center gap-0.5 font-mono font-black text-amber-300">
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                  {movie.rating}.0
                                </span>
                              ) : (
                                <span className="text-zinc-600">-</span>
                              )}
                            </td>

                            {/* 소장 */}
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              {movie.is_owned ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[10px] font-black">
                                  소장
                                </span>
                              ) : (
                                <span className="text-zinc-700">-</span>
                              )}
                            </td>

                            {/* 편집 */}
                            <td
                              className="py-3 px-2.5 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMovie(movie);
                                  setFormOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-amber-400 hover:text-zinc-950 border border-white/10 text-zinc-300 transition-colors cursor-pointer"
                                title="영화 정보 편집"
                                aria-label={`${movie.title} 편집`}
                              >
                                <FileEdit className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 하단 필름 푸터 */}
            <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] font-mono text-zinc-500">
              <span>
                REEL SHOWING {filteredMovies.length} / {movies.length} FILMS
              </span>
              <span>
                Tip: 포스터나 행을 클릭하면 상세 상영표와 명대사·재관람 기록을 확인할 수 있습니다.
              </span>
            </footer>
          </div>

          <FilmSprocketStrip />
        </div>
      </div>

      {/* 1. 영화 상세 상영표 모달 */}
      {activeDetailMovie && (
        <MovieDetailModal
          movie={activeDetailMovie}
          isBusyAction={isDetailBusy}
          onClose={handleCloseDetail}
          onEdit={handleEditFromDetail}
          onToggleFavorite={handleToggleFavorite}
          onIncrementWatchCount={handleIncrementWatchCount}
        />
      )}

      {/* 2. 영화 등록 / 편집 / 삭제 모달 */}
      {formOpen && (
        <MovieFormModal
          initialMovie={editingMovie}
          todayStr={todayStr}
          onClose={handleCloseForm}
          onSaved={handleSavedForm}
        />
      )}
    </main>
  );
}

/* =========================================================
 * 포스터 카드 컴포넌트 (필름 프레임 스타일)
 * ========================================================= */
function MoviePosterCard({
  movie,
  onOpen,
  onEdit,
  onToggleFavorite,
}: {
  movie: MovieItem;
  onOpen: () => void;
  onEdit: () => void;
  onToggleFavorite: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [movie.poster_url]);

  const statusMeta = MOVIE_STATUS_META[movie.status];
  const ageMeta = movie.age_rating ? AGE_RATING_META[movie.age_rating] : null;
  const runtimeStr =
    movie.runtime_display || formatRuntimeMinutes(movie.runtime_min);

  return (
    <article
      onClick={onOpen}
      className="group bg-[#1c1814] border border-amber-500/20 hover:border-amber-400/70 rounded-xl overflow-hidden shadow-lg hover:shadow-[0_12px_30px_rgba(245,180,70,0.16)] transition-all cursor-pointer flex flex-col"
    >
      {/* 2:3 포스터 영역 */}
      <div className="relative aspect-[2/3] w-full bg-[#0d0b09] overflow-hidden">
        {movie.poster_url && !imgErr ? (
          <img
            src={movie.poster_url}
            alt={movie.title}
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#1f1a15] to-[#0f0d0b]">
            <Film className="w-10 h-10 text-amber-500/30 mb-2" />
            <span className="text-xs font-black text-amber-100/75 line-clamp-3">
              {movie.title}
            </span>
          </div>
        )}

        {/* 상단 그라데이션 & 상태/등급 뱃지 */}
        <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-1 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-black border backdrop-blur-[2px] ${statusMeta.badgeClass}`}
          >
            {statusMeta.label}
          </span>

          <div className="flex items-center gap-1">
            {ageMeta && (
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${ageMeta.badgeClass}`}
              >
                {ageMeta.shortLabel}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite();
              }}
              className="p-1 rounded-md bg-black/55 hover:bg-black/80 cursor-pointer"
              title={movie.is_favorite ? '인생 영화 해제' : '인생 영화 등록'}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  movie.is_favorite
                    ? 'text-rose-400 fill-rose-400'
                    : 'text-white/70 hover:text-rose-300'
                }`}
              />
            </button>
          </div>
        </div>

        {/* 하단 그라데이션 & 평점 · 소장 · 빠른 편집 */}
        <div className="absolute inset-x-0 bottom-0 p-2 flex items-end justify-between gap-1 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
          <div className="flex items-center gap-1">
            {movie.rating && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/70 border border-amber-400/40 font-mono text-[11px] font-black text-amber-300">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {movie.rating}
              </span>
            )}
            {movie.is_owned && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400/90 text-zinc-950 text-[9px] font-black">
                소장
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md bg-black/70 hover:bg-amber-400 text-white hover:text-zinc-950 transition-all cursor-pointer"
            title="편집"
            aria-label={`${movie.title} 편집`}
          >
            <FileEdit className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 카드 하단 텍스트 메타 */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
        <div>
          <h3 className="text-sm font-black text-[#fff7e8] group-hover:text-amber-300 line-clamp-1 transition-colors">
            {movie.title}
          </h3>
          <div className="mt-0.5 text-[11px] font-mono text-zinc-400 flex items-center justify-between gap-1">
            <span>
              {movie.release_year || '-'}
              {movie.runtime_min ? ` · ${runtimeStr}` : ''}
            </span>
            {movie.watch_count > 1 && (
              <span className="text-amber-300/90 font-bold">
                {movie.watch_count}회차
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-white/5">
          {movie.genres.slice(0, 2).map((g) => (
            <span
              key={g}
              className="px-1.5 py-0.5 rounded bg-white/5 text-amber-100/75 text-[10px] font-bold"
            >
              {g}
            </span>
          ))}
          {movie.genres.length > 2 && (
            <span className="text-[10px] text-zinc-500 font-bold">
              +{movie.genres.length - 2}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/* =========================================================
 * 리스트 뷰용 소형 포스터 썸네일
 * ========================================================= */
function ListPosterThumb({
  url,
  title,
}: {
  url: string | null;
  title: string;
}) {
  const [err, setErr] = useState(false);

  useEffect(() => {
    setErr(false);
  }, [url]);

  return (
    <div className="w-9 h-[52px] rounded overflow-hidden bg-[#0e0c0a] border border-amber-500/25 shrink-0 flex items-center justify-center">
      {url && !err ? (
        <img
          src={url}
          alt={title}
          onError={() => setErr(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Film className="w-4 h-4 text-zinc-600" />
      )}
    </div>
  );
}