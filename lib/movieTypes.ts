export const MOVIE_GENRES = [
  '액션',
  '모험',
  '애니메이션',
  '코미디',
  '범죄',
  '다큐멘터리',
  '드라마',
  '가족',
  '판타지',
  '역사',
  '공포',
  '음악',
  '미스터리',
  '로맨스',
  'SF',
  '스릴러',
  '전쟁',
  '서부',
  '느와르',
  '스포츠',
  '기타',
] as const;

export const MOVIE_AGE_RATINGS = [
  '전체관람가',
  '12세이상관람가',
  '15세이상관람가',
  '청소년관람불가',
  '제한상영가',
  '미분류',
] as const;

export const MOVIE_STATUSES = ['SEEN', 'NOT_YET', 'SKIP', 'DROP'] as const;

export const MOVIE_VIEWING_CHANNELS = [
  '영화관',
  'OTT',
  'DVD/BLU-RAY',
  'TV·VOD',
  'REPACK',
  '기내·기타',
] as const;

export type MovieGenre = (typeof MOVIE_GENRES)[number];
export type MovieAgeRating = (typeof MOVIE_AGE_RATINGS)[number];
export type MovieStatus = (typeof MOVIE_STATUSES)[number];
export type MovieViewingChannel = (typeof MOVIE_VIEWING_CHANNELS)[number];

/** v_active_movies 뷰 행 타입 */
export type MovieItem = {
  id: string;
  title: string;
  original_title: string | null;
  series_name: string | null;
  genres: MovieGenre[];
  countries: string[];
  directors: string[];
  cast_members: string[];
  production_companies: string[];
  importer: string | null;
  distributor: string | null;
  release_date: string | null;
  release_year: number | null;
  runtime_min: number | null;
  runtime_display: string | null;
  age_rating: MovieAgeRating | null;
  status: MovieStatus;
  watched_date: string | null;
  watched_year: number | null;
  watch_count: number;
  viewing_channel: MovieViewingChannel | null;
  rating: number | null;
  is_favorite: boolean;
  comment: string | null;
  quotes: string[];
  is_owned: boolean;
  tmdb_id: number | null;
  poster_url: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};

/** 관람 상태 한글 매핑 및 뱃지 스타일 */
export const MOVIE_STATUS_META: Record<
  MovieStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  SEEN: {
    label: '관람완료',
    badgeClass: 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50',
    dotClass: 'bg-emerald-400',
  },
  NOT_YET: {
    label: '관람예정',
    badgeClass: 'bg-amber-950/90 text-amber-300 border-amber-500/50',
    dotClass: 'bg-amber-400',
  },
  SKIP: {
    label: '스킵',
    badgeClass: 'bg-zinc-800/90 text-zinc-300 border-zinc-600/60',
    dotClass: 'bg-zinc-400',
  },
  DROP: {
    label: '하차',
    badgeClass: 'bg-rose-950/90 text-rose-300 border-rose-500/50',
    dotClass: 'bg-rose-400',
  },
};

/** 관람 등급 색상 뱃지 */
export const AGE_RATING_META: Record<
  MovieAgeRating,
  { shortLabel: string; badgeClass: string }
> = {
  전체관람가: {
    shortLabel: 'ALL',
    badgeClass: 'bg-emerald-600 text-white border-emerald-500',
  },
  '12세이상관람가': {
    shortLabel: '12',
    badgeClass: 'bg-amber-500 text-zinc-950 border-amber-400',
  },
  '15세이상관람가': {
    shortLabel: '15',
    badgeClass: 'bg-orange-600 text-white border-orange-500',
  },
  청소년관람불가: {
    shortLabel: '19',
    badgeClass: 'bg-rose-700 text-white border-rose-600',
  },
  제한상영가: {
    shortLabel: '제한',
    badgeClass: 'bg-purple-800 text-white border-purple-700',
  },
  미분류: {
    shortLabel: '미분류',
    badgeClass: 'bg-zinc-700 text-zinc-200 border-zinc-600',
  },
};

/** 상영 시간(분) -> '시간 + 분' 표기 (예: 148 -> '2시간 28분', 120 -> '2시간') */
export function formatRuntimeMinutes(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return '-';
  const total = Math.round(Number(minutes));
  if (Number.isNaN(total) || total <= 0) return '-';
  if (total < 60) return String(total) + '분';
  const hours = Math.floor(total / 60);
  const rem = total % 60;
  return rem === 0
    ? String(hours) + '시간'
    : String(hours) + '시간 ' + String(rem) + '분';
}

/** ISO TIMESTAMPTZ -> KST 문자열 (YYYY-MM-DD HH:mm) */
export function formatKstDateTime(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const y = String(kst.getUTCFullYear());
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return [y, m, day].join('-') + ' ' + [hh, mm].join(':');
}

/** 안전한 Soft Delete 타임스탬프 (deleted_at >= created_at 보장) */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

export function normalizeMovieRow(raw: Record<string, unknown>): MovieItem {
  return {
    ...(raw as unknown as MovieItem),
    genres: Array.isArray(raw.genres) ? (raw.genres as MovieGenre[]) : [],
    countries: Array.isArray(raw.countries) ? (raw.countries as string[]) : [],
    directors: Array.isArray(raw.directors) ? (raw.directors as string[]) : [],
    cast_members: Array.isArray(raw.cast_members)
      ? (raw.cast_members as string[])
      : [],
    production_companies: Array.isArray(raw.production_companies)
      ? (raw.production_companies as string[])
      : [],
    release_year:
      raw.release_year !== null && raw.release_year !== undefined
        ? Number(raw.release_year)
        : null,
    runtime_min:
      raw.runtime_min !== null && raw.runtime_min !== undefined
        ? Number(raw.runtime_min)
        : null,
    watched_year:
      raw.watched_year !== null && raw.watched_year !== undefined
        ? Number(raw.watched_year)
        : null,
    watch_count: Math.max(0, Number(raw.watch_count) || 0),
    rating:
      raw.rating !== null && raw.rating !== undefined
        ? Number(raw.rating)
        : null,
    is_favorite: Boolean(raw.is_favorite),
    quotes: Array.isArray(raw.quotes) ? (raw.quotes as string[]) : [],
    is_owned: Boolean(raw.is_owned),
    tmdb_id:
      raw.tmdb_id !== null && raw.tmdb_id !== undefined
        ? Number(raw.tmdb_id)
        : null,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}