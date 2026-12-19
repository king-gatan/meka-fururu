'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Star,
  Heart,
  HardDrive,
  Clapperboard,
  Film,
  Plus,
  Minus,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type MovieItem,
  type MovieGenre,
  type MovieAgeRating,
  type MovieStatus,
  type MovieViewingChannel,
  MOVIE_GENRES,
  MOVIE_AGE_RATINGS,
  MOVIE_STATUSES,
  MOVIE_STATUS_META,
  MOVIE_VIEWING_CHANNELS,
  formatRuntimeMinutes,
  makeSafeDeletedAt,
} from '@/lib/movieTypes';

type Props = {
  initialMovie: MovieItem | null;
  todayStr: string;
  onClose: () => void;
  onSaved: (savedId: string | null, message: string) => void;
};

export default function MovieFormModal({
  initialMovie,
  todayStr,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialMovie);

  // 핵심 정보
  const [title, setTitle] = useState(initialMovie?.title || '');
  const [originalTitle, setOriginalTitle] = useState(
    initialMovie?.original_title || ''
  );
  const [seriesName, setSeriesName] = useState(
    initialMovie?.series_name || ''
  );
  const [selectedGenres, setSelectedGenres] = useState<MovieGenre[]>(
    initialMovie?.genres || []
  );
  const [status, setStatus] = useState<MovieStatus>(
    initialMovie?.status || 'SEEN'
  );
  const [watchedDate, setWatchedDate] = useState(
    initialMovie?.watched_date || ''
  );
  const [watchCount, setWatchCount] = useState(
    String(initialMovie?.watch_count ?? (initialMovie ? 0 : 1))
  );
  const [viewingChannel, setViewingChannel] = useState<
    MovieViewingChannel | ''
  >(initialMovie?.viewing_channel || '');
  const [rating, setRating] = useState<number | null>(
    initialMovie?.rating ?? null
  );
  const [isFavorite, setIsFavorite] = useState(
    initialMovie?.is_favorite ?? false
  );
  const [isOwned, setIsOwned] = useState(initialMovie?.is_owned ?? false);

  // 상영 및 포스터 정보
  const [releaseDate, setReleaseDate] = useState(
    initialMovie?.release_date || ''
  );
  const [runtimeMin, setRuntimeMin] = useState(
    initialMovie?.runtime_min ? String(initialMovie.runtime_min) : ''
  );
  const [ageRating, setAgeRating] = useState<MovieAgeRating | ''>(
    initialMovie?.age_rating || ''
  );
  const [posterUrl, setPosterUrl] = useState(initialMovie?.poster_url || '');
  const [posterPreviewErr, setPosterPreviewErr] = useState(false);

  // 감상평 · 명대사
  const [comment, setComment] = useState(initialMovie?.comment || '');
  const [quotesText, setQuotesText] = useState(
    (initialMovie?.quotes || []).join('\n')
  );

  // 제작진 · 배급 · 외부 연동 (접이식)
  const [directorsText, setDirectorsText] = useState(
    (initialMovie?.directors || []).join(', ')
  );
  const [castText, setCastText] = useState(
    (initialMovie?.cast_members || []).join(', ')
  );
  const [countriesText, setCountriesText] = useState(
    (initialMovie?.countries || []).join(', ')
  );
  const [productionText, setProductionText] = useState(
    (initialMovie?.production_companies || []).join(', ')
  );
  const [importer, setImporter] = useState(initialMovie?.importer || '');
  const [distributor, setDistributor] = useState(
    initialMovie?.distributor || ''
  );
  const [tmdbId, setTmdbId] = useState(
    initialMovie?.tmdb_id ? String(initialMovie.tmdb_id) : ''
  );
  const [tagsText, setTagsText] = useState(
    (initialMovie?.tags || []).join(', ')
  );

  const [showCredits, setShowCredits] = useState<boolean>(() =>
    Boolean(
      !initialMovie ||
        initialMovie.directors.length > 0 ||
        initialMovie.cast_members.length > 0 ||
        initialMovie.countries.length > 0 ||
        initialMovie.production_companies.length > 0 ||
        initialMovie.importer ||
        initialMovie.distributor ||
        initialMovie.tmdb_id ||
        initialMovie.tags.length > 0
    )
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setPosterPreviewErr(false);
  }, [posterUrl]);

  const toggleGenre = (g: MovieGenre) => {
    setSelectedGenres((prev) =>
      prev.includes(g) ? prev.filter((item) => item !== g) : [...prev, g]
    );
  };

  const handleStatusChange = (nextStatus: MovieStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'SEEN' && Number(watchCount || '0') === 0) {
      setWatchCount('1');
    } else if (nextStatus === 'NOT_YET' && !isEdit) {
      setWatchCount('0');
    }
  };

  const parseCommaList = (raw: string): string[] =>
    Array.from(
      new Set(
        raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('영화 타이틀을 입력하세요.');
    if (selectedGenres.length === 0) {
      return setErrorMsg('장르를 1개 이상 선택하세요.');
    }

    let parsedRuntime: number | null = null;
    if (runtimeMin.trim() !== '') {
      parsedRuntime = parseInt(runtimeMin, 10);
      if (Number.isNaN(parsedRuntime) || parsedRuntime <= 0) {
        return setErrorMsg('상영 시간은 1분 이상의 정수로 입력하세요.');
      }
    }

    const parsedWatchCount = parseInt(watchCount || '0', 10);
    if (Number.isNaN(parsedWatchCount) || parsedWatchCount < 0) {
      return setErrorMsg('관람 횟수는 0 이상의 정수로 입력하세요.');
    }

    let parsedTmdbId: number | null = null;
    if (tmdbId.trim() !== '') {
      parsedTmdbId = parseInt(tmdbId, 10);
      if (Number.isNaN(parsedTmdbId) || parsedTmdbId <= 0) {
        return setErrorMsg('TMDB ID는 양의 정수여야 합니다.');
      }
    }

    const trimmedPoster = posterUrl.trim();
    if (trimmedPoster && !/^https?:\/\//i.test(trimmedPoster)) {
      return setErrorMsg(
        '포스터 URL은 http:// 또는 https://로 시작해야 합니다.'
      );
    }

    const cleanQuotes = quotesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      title: trimmedTitle,
      original_title: originalTitle.trim() || null,
      series_name: seriesName.trim() || null,
      genres: selectedGenres,
      countries: parseCommaList(countriesText),
      directors: parseCommaList(directorsText),
      cast_members: parseCommaList(castText),
      production_companies: parseCommaList(productionText),
      importer: importer.trim() || null,
      distributor: distributor.trim() || null,
      release_date: releaseDate || null,
      runtime_min: parsedRuntime,
      age_rating: ageRating || null,
      status,
      watched_date: watchedDate || null,
      watch_count: parsedWatchCount,
      viewing_channel: viewingChannel || null,
      rating,
      is_favorite: isFavorite,
      comment: comment.trim() || null,
      quotes: cleanQuotes,
      is_owned: isOwned,
      tmdb_id: parsedTmdbId,
      poster_url: trimmedPoster || null,
      tags: cleanTags,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('movies')
          .update(payload)
          .eq('id', initialMovie!.id)
          .select('id')
          .single()
      : await supabase.from('movies').insert(payload).select('id').single();
    setIsSaving(false);

    if (error || !data) {
      if (error?.code === '23505') {
        setErrorMsg('이미 동일한 TMDB ID로 등록된 영화가 존재합니다.');
      } else {
        setErrorMsg(`영화 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      }
      return;
    }

    onSaved(
      data.id as string,
      isEdit
        ? `"${trimmedTitle}" 영화 정보가 수정되었습니다.`
        : `"${trimmedTitle}" 영화가 필름 아카이브에 등록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialMovie) return;
    if (!window.confirm(`"${initialMovie.title}" 영화를 정말 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('movies')
      .update({ deleted_at: makeSafeDeletedAt(initialMovie.created_at) })
      .eq('id', initialMovie.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`영화 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(null, `"${initialMovie.title}" 영화가 삭제되었습니다.`);
  };

  const parsedRuntimeNum = parseInt(runtimeMin, 10);
  const runtimePreview =
    !Number.isNaN(parsedRuntimeNum) && parsedRuntimeNum >= 60
      ? formatRuntimeMinutes(parsedRuntimeNum)
      : '';

  const inputCls =
    'w-full bg-[#110f0d] border border-amber-500/25 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-[#fff7e8] outline-none placeholder:text-zinc-500';
  const labelCls = 'block text-[11px] font-extrabold text-amber-200/75 mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#191613] text-[#f4ede2] rounded-2xl shadow-2xl border border-amber-500/35 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#221d18] border-b border-amber-500/25 px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Clapperboard className="w-5 h-5 text-amber-400" />
            <h2 className="text-base sm:text-lg font-black text-[#fff7e8]">
              {isEdit ? '영화 정보 편집' : '새 영화 기록 추가'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-950/90 border border-rose-500/50 text-rose-200 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. 타이틀 + 포스터 URL 미리보기 */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-[#201c17] border border-amber-500/20 rounded-xl p-4">
            <div className="md:col-span-9 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className={labelCls}>영화 타이틀 (국내 개봉명) *</label>
                  <input
                    type="text"
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="예: 인터스텔라"
                    required
                    className={`${inputCls} text-sm font-bold`}
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className={labelCls}>원제 (original_title)</label>
                  <input
                    type="text"
                    value={originalTitle}
                    onChange={(e) => setOriginalTitle(e.target.value)}
                    placeholder="예: Interstellar"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={labelCls}>시리즈 · 프랜차이즈명</label>
                  <input
                    type="text"
                    value={seriesName}
                    onChange={(e) => setSeriesName(e.target.value)}
                    placeholder="예: 미션 임파서블"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={labelCls}>개봉일 (release_date)</label>
                  <input
                    type="date"
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-extrabold text-amber-200/75">
                      상영 시간 (분)
                    </label>
                    {runtimePreview && (
                      <span className="text-[10px] font-bold text-amber-300">
                        → {runtimePreview}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={runtimeMin}
                    onChange={(e) => setRuntimeMin(e.target.value)}
                    placeholder="예: 169"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={labelCls}>관람 등급</label>
                  <select
                    value={ageRating}
                    onChange={(e) =>
                      setAgeRating(e.target.value as MovieAgeRating | '')
                    }
                    className={inputCls}
                  >
                    <option value="">선택 안 함</option>
                    {MOVIE_AGE_RATINGS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-8">
                  <label className={labelCls}>
                    포스터 이미지 URL (poster_url, http/https)
                  </label>
                  <input
                    type="url"
                    value={posterUrl}
                    onChange={(e) => setPosterUrl(e.target.value)}
                    placeholder="https://image.tmdb.org/t/p/w500/..."
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            </div>

            {/* 우측 포스터 미리보기 */}
            <div className="md:col-span-3 flex flex-col items-center justify-center">
              <div className="w-28 md:w-full max-w-[150px] aspect-[2/3] rounded-xl overflow-hidden bg-[#0e0c0a] border border-amber-500/30 flex items-center justify-center">
                {posterUrl.trim() && !posterPreviewErr ? (
                  <img
                    src={posterUrl.trim()}
                    alt="포스터 미리보기"
                    onError={() => setPosterPreviewErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-zinc-600 p-3 text-center">
                    <Film className="w-7 h-7" />
                    <span className="text-[10px] font-bold">포스터 미리보기</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 2. 다중 장르 선택 (필수 1개 이상) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-amber-200">
                장르 선택 (1개 이상 필수) *
              </label>
              <span className="text-[11px] font-mono text-amber-300/80">
                {selectedGenres.length}개 선택됨
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MOVIE_GENRES.map((g) => {
                const active = selectedGenres.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGenre(g)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-zinc-950 border-amber-300'
                        : 'bg-[#12100e] text-zinc-300 border-white/15 hover:border-amber-400/50'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 관람 상태 · 날짜 · 횟수 · 경로 · 평점 · 소장/인생영화 */}
          <div className="bg-[#201c17] border border-amber-500/20 rounded-xl p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* 관람 상태 (한글 매핑 버튼) */}
              <div className="sm:col-span-6">
                <label className={labelCls}>관람 상태 *</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {MOVIE_STATUSES.map((st) => {
                    const meta = MOVIE_STATUS_META[st];
                    const selected = status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(st)}
                        className={`py-2 rounded-lg text-xs font-extrabold border cursor-pointer transition-all ${
                          selected
                            ? `${meta.badgeClass} ring-1 ring-amber-300`
                            : 'bg-[#110f0d] border-white/10 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 본 날짜 */}
              <div className="sm:col-span-4">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-amber-200/75">
                    본 날짜 (선택)
                  </label>
                  {todayStr && (
                    <button
                      type="button"
                      onClick={() => setWatchedDate(todayStr)}
                      className="text-[10px] font-bold text-amber-400 hover:underline cursor-pointer"
                    >
                      오늘 날짜
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={watchedDate}
                  onChange={(e) => setWatchedDate(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>

              {/* 관람 횟수 */}
              <div className="sm:col-span-2">
                <label className={labelCls}>관람 횟수</label>
                <input
                  type="number"
                  min={0}
                  value={watchCount}
                  onChange={(e) => setWatchCount(e.target.value)}
                  className={`${inputCls} font-mono text-center`}
                />
              </div>

              {/* 관람 경로 */}
              <div className="sm:col-span-4">
                <label className={labelCls}>관람 경로</label>
                <select
                  value={viewingChannel}
                  onChange={(e) =>
                    setViewingChannel(
                      e.target.value as MovieViewingChannel | ''
                    )
                  }
                  className={inputCls}
                >
                  <option value="">선택 안 함</option>
                  {MOVIE_VIEWING_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>

              {/* 개인 평점 1~5 */}
              <div className="sm:col-span-4 bg-[#110f0d] border border-amber-500/20 rounded-xl px-3 py-2 flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-amber-200/75">
                  평점
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() =>
                        setRating((prev) => (prev === lv ? null : lv))
                      }
                      className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          rating !== null && lv <= rating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-zinc-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* 인생 영화 & 소장 여부 */}
              <div className="sm:col-span-2 flex items-stretch">
                <button
                  type="button"
                  onClick={() => setIsFavorite((prev) => !prev)}
                  className={`w-full rounded-xl border px-2 py-2 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    isFavorite
                      ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                      : 'bg-[#110f0d] border-white/15 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`}
                  />
                  인생작
                </button>
              </div>

              <div className="sm:col-span-2 flex items-stretch">
                <button
                  type="button"
                  onClick={() => setIsOwned((prev) => !prev)}
                  className={`w-full rounded-xl border px-2 py-2 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    isOwned
                      ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                      : 'bg-[#110f0d] border-white/15 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  소장
                </button>
              </div>
            </div>
          </div>

          {/* 4. 감상평 & 명대사 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>개인 코멘트 · 감상평 (comment)</label>
              <textarea
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="영화를 본 뒤 느낀 점이나 인상을 자유롭게 남겨보세요."
                className={`${inputCls} leading-relaxed resize-y`}
              />
            </div>

            <div>
              <label className={labelCls}>
                기억에 남는 명대사 · 장면 (줄바꿈으로 여러 줄 입력)
              </label>
              <textarea
                rows={4}
                value={quotesText}
                onChange={(e) => setQuotesText(e.target.value)}
                placeholder={
                  '우리는 답을 찾을 것이다. 늘 그랬듯이.\n도킹 씬 오르간 사운드 압도적'
                }
                className={`${inputCls} leading-relaxed resize-y`}
              />
            </div>
          </div>

          {/* 5. 제작진 · 배급 · TMDB ID · 태그 (접이식) */}
          <div>
            <button
              type="button"
              onClick={() => setShowCredits((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-amber-500/35 bg-amber-500/5 hover:bg-amber-500/10 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {showCredits ? (
                <>
                  <Minus className="w-4 h-4" /> 감독 · 출연진 · 제작/배급사 · TMDB · 태그 접기
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> 감독 · 출연진 · 제작/배급사 · TMDB · 태그 펼치기
                </>
              )}
            </button>
          </div>

          {showCredits && (
            <div className="bg-[#201c17] border border-amber-500/20 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className={labelCls}>감독 (쉼표 구분)</label>
                  <input
                    type="text"
                    value={directorsText}
                    onChange={(e) => setDirectorsText(e.target.value)}
                    placeholder="예: 크리스토퍼 놀란"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className={labelCls}>제작 국가 (쉼표 구분)</label>
                  <input
                    type="text"
                    value={countriesText}
                    onChange={(e) => setCountriesText(e.target.value)}
                    placeholder="예: 미국, 영국"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-12">
                  <label className={labelCls}>주요 출연진 (쉼표 구분)</label>
                  <input
                    type="text"
                    value={castText}
                    onChange={(e) => setCastText(e.target.value)}
                    placeholder="예: 매튜 맥커너히, 앤 해서웨이, 제시카 차스테인"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className={labelCls}>제작사 (쉼표 구분)</label>
                  <input
                    type="text"
                    value={productionText}
                    onChange={(e) => setProductionText(e.target.value)}
                    placeholder="예: 신카피, 파라마운트 픽처스"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className={labelCls}>수입사 (외화)</label>
                  <input
                    type="text"
                    value={importer}
                    onChange={(e) => setImporter(e.target.value)}
                    placeholder="예: 워너브러더스 코리아"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className={labelCls}>배급사</label>
                  <input
                    type="text"
                    value={distributor}
                    onChange={(e) => setDistributor(e.target.value)}
                    placeholder="예: CJ ENM"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={labelCls}>TMDB ID (선택, 중복 방지)</label>
                  <input
                    type="number"
                    min={1}
                    value={tmdbId}
                    onChange={(e) => setTmdbId(e.target.value)}
                    placeholder="예: 157336"
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className={labelCls}>태그 (쉼표 구분)</label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="예: IMAX, 반전, 재관람추천"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 하단 버튼 (좌측: 편집 시 영화 삭제 / 우측: 취소 · 저장) */}
          <div className="flex items-center justify-between pt-3 border-t border-white/10">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 rounded-xl cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  영화 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-zinc-300 bg-white/5 hover:bg-white/10 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-black text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl cursor-pointer disabled:opacity-50 shadow-sm transition-colors"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '영화 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}