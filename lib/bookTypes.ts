export const BOOK_GENRES = [
  '소설',
  '시/에세이',
  '만화',
  '인문',
  '정치/사회',
  '경제/경영',
  '자기계발',
  'IT',
  '자연과학',
  '기술/공학',
  '예술',
  '언어/외국어',
  '종교',
  '요리',
  '건강',
  '가정/육아',
  '취미/스포츠',
  '아동/청소년',
  '역사/문화',
  '여행',
  '기타',
] as const;

export const BOOK_STATUSES = [
  'NOT_YET',
  'READING',
  'CLEAR',
  'SKIP',
  'DROP',
] as const;

export const BOOK_FORMATS = [
  '종이책',
  '전자책',
  '오디오북',
  '웹툰·웹소설',
  'REPACK',
  '기타',
] as const;

export const BOOK_ACQUISITION_SOURCES = [
  '구매',
  '도서관',
  '구독',
  '대여',
  '선물',
  '기타',
] as const;

export type BookGenre = (typeof BOOK_GENRES)[number];
export type BookStatus = (typeof BOOK_STATUSES)[number];
export type BookFormat = (typeof BOOK_FORMATS)[number];
export type BookAcquisitionSource = (typeof BOOK_ACQUISITION_SOURCES)[number];

/** v_active_books 뷰 행 타입 */
export type BookItem = {
  id: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  translator: string | null;
  publisher: string | null;
  isbn: string | null;
  genre: BookGenre;
  kdc_code: string | null;
  published_date: string | null;
  is_series: boolean;
  total_volumes: number;
  current_volume: number;
  series_progress_pct: number | null;
  is_series_completed: boolean | null;
  total_pages: number | null;
  status: BookStatus;
  started_date: string | null;
  finished_date: string | null;
  reading_days: number | null;
  read_count: number;
  rating: number | null;
  is_favorite: boolean;
  comment: string | null;
  highlights: string[];
  is_owned: boolean;
  format: BookFormat;
  acquisition_source: BookAcquisitionSource | null;
  cover_url: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};

/** 상태 코드 -> 한글 라벨 & 책 목차 톤 뱃지 스타일 */
export const BOOK_STATUS_META: Record<
  BookStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  NOT_YET: {
    label: '읽기 전',
    badgeClass: 'bg-stone-100 text-stone-600 border-stone-300',
    dotClass: 'bg-stone-400',
  },
  READING: {
    label: '읽는 중',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-600',
  },
  CLEAR: {
    label: '완독',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-600',
  },
  SKIP: {
    label: '스킵',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400',
  },
  DROP: {
    label: '중단',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

/** Supabase Storage 표지 폴백 URL: meka-fururu/books/{id}.jpg */
export function getBookCoverStorageUrl(bookId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  return `${baseUrl}/storage/v1/object/public/meka-fururu/books/${bookId}.jpg`;
}

/** Supabase Storage 독서 요약 URL: meka-fururu/books/summary/{id}.{ext} */
export function getBookSummaryStorageUrl(
  bookId: string,
  ext: 'md' | 'txt' | 'pdf' = 'md'
): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  return `${baseUrl}/storage/v1/object/public/meka-fururu/books/summary/${bookId}.${ext}`;
}

/** ISO TIMESTAMPTZ -> KST 문자열 (YYYY-MM-DD HH:mm) */
export function formatKstDateTime(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

/** 안전한 Soft Delete 타임스탬프 (deleted_at >= created_at 보장) */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

/** 뷰/테이블 응답 안전 정규화 */
export function normalizeBookRow(raw: Record<string, unknown>): BookItem {
  const isSeries = Boolean(raw.is_series);
  const totalVol = Math.max(1, Number(raw.total_volumes) || 1);
  const curVol = Math.max(0, Number(raw.current_volume) || 0);

  return {
    ...(raw as unknown as BookItem),
    authors: Array.isArray(raw.authors) ? (raw.authors as string[]) : [],
    highlights: Array.isArray(raw.highlights)
      ? (raw.highlights as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    is_series: isSeries,
    total_volumes: totalVol,
    current_volume: curVol,
    series_progress_pct:
      raw.series_progress_pct !== null && raw.series_progress_pct !== undefined
        ? Number(raw.series_progress_pct)
        : isSeries
        ? Math.round((curVol / totalVol) * 1000) / 10
        : null,
    is_series_completed:
      raw.is_series_completed === null || raw.is_series_completed === undefined
        ? null
        : Boolean(raw.is_series_completed),
    total_pages:
      raw.total_pages !== null && raw.total_pages !== undefined
        ? Number(raw.total_pages)
        : null,
    reading_days:
      raw.reading_days !== null && raw.reading_days !== undefined
        ? Number(raw.reading_days)
        : null,
    read_count: Math.max(0, Number(raw.read_count) || 0),
    rating:
      raw.rating !== null && raw.rating !== undefined
        ? Number(raw.rating)
        : null,
    is_favorite: Boolean(raw.is_favorite),
    is_owned: Boolean(raw.is_owned),
  };
}