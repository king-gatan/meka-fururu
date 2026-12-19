'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Pencil,
  Star,
  Heart,
  HardDrive,
  RotateCw,
  Clock,
  Calendar,
  Clapperboard,
  Film,
  Tv,
  Quote,
  Tag,
  ExternalLink,
  Loader2,
  Globe,
  Users,
  Building2,
} from 'lucide-react';
import {
  type MovieItem,
  MOVIE_STATUS_META,
  AGE_RATING_META,
  formatRuntimeMinutes,
  formatKstDateTime,
} from '@/lib/movieTypes';
import { FilmSprocketStrip } from '@/components/movies/CinemaIcons';

type Props = {
  movie: MovieItem;
  isBusyAction: boolean;
  onClose: () => void;
  onEdit: (movie: MovieItem) => void;
  onToggleFavorite: (movie: MovieItem) => void;
  onIncrementWatchCount: (movie: MovieItem) => void;
};

export default function MovieDetailModal({
  movie,
  isBusyAction,
  onClose,
  onEdit,
  onToggleFavorite,
  onIncrementWatchCount,
}: Props) {
  const [posterError, setPosterError] = useState(false);

  useEffect(() => {
    setPosterError(false);
  }, [movie.id, movie.poster_url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusMeta = MOVIE_STATUS_META[movie.status];
  const ageMeta = movie.age_rating ? AGE_RATING_META[movie.age_rating] : null;
  const runtimeLabel =
    movie.runtime_display || formatRuntimeMinutes(movie.runtime_min);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#161311] text-[#f4ede2] w-full max-w-[960px] max-h-[92vh] rounded-2xl shadow-[0_28px_70px_rgba(0,0,0,0.8)] border border-amber-500/35 flex flex-col overflow-hidden"
      >
        {/* 상단 35mm 필름 퍼포레이션 바 */}
        <FilmSprocketStrip />

        {/* 헤더 바 */}
        <div className="px-5 sm:px-6 py-4 bg-[#1d1916] border-b border-amber-500/20 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>

              {ageMeta && (
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black border ${ageMeta.badgeClass}`}
                  title={movie.age_rating || ''}
                >
                  {movie.age_rating}
                </span>
              )}

              {movie.is_owned && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-amber-300 text-[10px] font-black">
                  <HardDrive className="w-3 h-3" /> 소장 (REPACK)
                </span>
              )}

              {movie.series_name?.trim() && (
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-amber-200/90 text-[10px] font-bold">
                  시리즈: {movie.series_name}
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-[#fff7e8] leading-snug break-words">
              {movie.title}
            </h2>

            {movie.original_title?.trim() && (
              <p className="text-xs sm:text-sm font-medium text-amber-100/55 italic break-words">
                {movie.original_title}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isBusyAction}
              onClick={() => onIncrementWatchCount(movie)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black cursor-pointer disabled:opacity-50 transition-colors"
              title="관람 횟수 +1 (N회차 기록)"
            >
              {isBusyAction ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCw className="w-3.5 h-3.5" />
              )}
              +1회차
            </button>

            <button
              type="button"
              disabled={isBusyAction}
              onClick={() => onToggleFavorite(movie)}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                movie.is_favorite
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-400'
                  : 'bg-white/5 border-white/15 text-zinc-400 hover:text-rose-400'
              }`}
              title={movie.is_favorite ? '인생 영화 해제' : '인생 영화 등록'}
            >
              <Heart
                className={`w-4 h-4 ${movie.is_favorite ? 'fill-current' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => onEdit(movie)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-extrabold text-[#fff7e8] cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 2단 시네마 상영 정보 */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-7 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* 좌측: 포스터 프레임 + 평점/관람 요약 */}
            <div className="md:col-span-4 space-y-3.5">
              <div className="aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#0e0c0a] border-2 border-amber-500/30 shadow-xl flex items-center justify-center relative">
                {movie.poster_url && !posterError ? (
                  <img
                    src={movie.poster_url}
                    alt={movie.title}
                    onError={() => setPosterError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-amber-200/30 gap-2 p-6 text-center">
                    <Film className="w-12 h-12" />
                    <span className="text-xs font-bold">포스터 없음</span>
                  </div>
                )}
              </div>

              {/* 평점 & 관람 횟수 스탬프 카드 */}
              <div className="bg-[#1e1a16] border border-amber-500/20 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-100/60">
                    개인 평점
                  </span>
                  {movie.rating ? (
                    <div className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${
                            n <= movie.rating!
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-zinc-700'
                          }`}
                        />
                      ))}
                      <span className="font-mono text-xs font-black text-amber-300 ml-1">
                        {movie.rating}.0
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-500">미평가</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-center">
                  <div className="bg-black/30 rounded-lg py-2 px-1">
                    <div className="text-[10px] text-amber-100/50 font-bold">
                      관람 횟수
                    </div>
                    <div className="font-mono text-sm font-black text-amber-300 mt-0.5">
                      {movie.watch_count}회차
                    </div>
                  </div>
                  <div className="bg-black/30 rounded-lg py-2 px-1">
                    <div className="text-[10px] text-amber-100/50 font-bold">
                      관람 경로
                    </div>
                    <div className="text-xs font-extrabold text-[#fff7e8] mt-1 truncate px-1">
                      {movie.viewing_channel || '-'}
                    </div>
                  </div>
                </div>

                {movie.tmdb_id && (
                  <a
                    href={`https://www.themoviedb.org/movie/${movie.tmdb_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono font-bold text-amber-200/80 hover:text-amber-300 transition-colors"
                  >
                    TMDB #{movie.tmdb_id} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* 우측: 작품 정보 · 크레딧 · 감상평 · 명대사 */}
            <div className="md:col-span-8 space-y-5">
              {/* 장르 & 상영 핵심 메타 */}
              <div className="bg-[#1e1a16] border border-amber-500/20 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {movie.genres.map((g) => (
                    <span
                      key={g}
                      className="px-2.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs font-extrabold"
                    >
                      {g}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10 text-xs">
                  <div>
                    <div className="text-[10px] font-bold text-amber-100/50 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> 개봉일
                    </div>
                    <div className="font-mono font-bold text-[#fff7e8] mt-0.5">
                      {movie.release_date || '-'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold text-amber-100/50 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> 상영 시간
                    </div>
                    <div className="font-bold text-[#fff7e8] mt-0.5">
                      {runtimeLabel}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold text-amber-100/50 flex items-center gap-1">
                      <Tv className="w-3 h-3" /> 본 날짜
                    </div>
                    <div className="font-mono font-bold text-amber-300 mt-0.5">
                      {movie.watched_date || '미기억 · 미관람'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold text-amber-100/50 flex items-center gap-1">
                      <Globe className="w-3 h-3" /> 제작 국가
                    </div>
                    <div className="font-bold text-[#fff7e8] mt-0.5 truncate">
                      {movie.countries.length > 0
                        ? movie.countries.join(', ')
                        : '-'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 크레딧 정보 (감독 · 출연진 · 제작/수입/배급사) */}
              <div className="bg-[#1e1a16] border border-amber-500/20 rounded-xl divide-y divide-white/5 text-xs">
                <CreditRow
                  icon={<Clapperboard className="w-3.5 h-3.5 text-amber-400" />}
                  label="감독"
                  value={
                    movie.directors.length > 0
                      ? movie.directors.join(', ')
                      : '-'
                  }
                />
                <CreditRow
                  icon={<Users className="w-3.5 h-3.5 text-amber-400" />}
                  label="출연진"
                  value={
                    movie.cast_members.length > 0
                      ? movie.cast_members.join(', ')
                      : '-'
                  }
                />
                <CreditRow
                  icon={<Building2 className="w-3.5 h-3.5 text-amber-400" />}
                  label="제작사"
                  value={
                    movie.production_companies.length > 0
                      ? movie.production_companies.join(', ')
                      : '-'
                  }
                />
                {(movie.importer || movie.distributor) && (
                  <CreditRow
                    icon={<Film className="w-3.5 h-3.5 text-amber-400" />}
                    label="수입 · 배급"
                    value={[
                      movie.importer ? `수입: ${movie.importer}` : '',
                      movie.distributor ? `배급: ${movie.distributor}` : '',
                    ]
                      .filter(Boolean)
                      .join('  /  ')}
                  />
                )}
              </div>

              {/* 개인 코멘트 · 감상평 */}
              <div className="bg-[#1e1a16] border border-amber-500/25 rounded-xl p-4 space-y-2">
                <div className="text-xs font-black text-amber-300 tracking-wide">
                  감상평 · 코멘트
                </div>
                {movie.comment?.trim() ? (
                  <p className="text-sm text-[#f4ede2] leading-relaxed whitespace-pre-wrap break-words">
                    {movie.comment}
                  </p>
                ) : (
                  <p className="text-xs italic text-zinc-500">
                    작성된 감상평이 없습니다.
                  </p>
                )}
              </div>

              {/* 명대사 · 기억에 남는 장면 (자막 스타일) */}
              {movie.quotes.length > 0 && (
                <div className="bg-[#110f0d] border border-amber-500/30 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <Quote className="w-3.5 h-3.5" />
                    <span>기억에 남는 명대사 · 장면</span>
                  </div>
                  <div className="space-y-2">
                    {movie.quotes.map((q, idx) => (
                      <blockquote
                        key={idx}
                        className="border-l-2 border-amber-400 pl-3 py-0.5 text-sm text-amber-100/95 italic leading-relaxed break-words"
                      >
                        “{q}”
                      </blockquote>
                    ))}
                  </div>
                </div>
              )}

              {/* 태그 & 타임스탬프 */}
              <div className="space-y-2.5 pt-1">
                {movie.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-amber-400/70" />
                    {movie.tags.map((t) => (
                      <span
                        key={t}
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-amber-100/80"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 flex flex-wrap justify-between text-[10px] font-mono text-zinc-500">
                  <span>CREATED: {formatKstDateTime(movie.created_at)}</span>
                  <span>UPDATED: {formatKstDateTime(movie.updated_at)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 하단 35mm 필름 퍼포레이션 바 */}
        <FilmSprocketStrip />
      </div>
    </div>
  );
}

function CreditRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="grid grid-cols-[100px_1fr] gap-2 px-4 py-2.5 items-start">
      <span className="inline-flex items-center gap-1.5 font-bold text-amber-100/60">
        {icon}
        {label}
      </span>
      <span className="text-[#fff7e8] font-medium break-words leading-relaxed">
        {value}
      </span>
    </div>
  );
}