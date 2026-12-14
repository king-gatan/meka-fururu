export const REVIEW_STATUSES = ['작성예정', '작성중', '작성완료'] as const;

export const SOURCE_TABLE_SUGGESTIONS = [
  'books',
  'trips',
  'projects',
  'recipe',
  'boardgames',
  'medical_records',
  'workout_sessions',
  'life_bugs',
] as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export type ReviewCategoryItem = {
  id: string;
  name: string;
  default_toc: string[];
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ReviewSection = {
  heading: string;
  body: string;
  rating?: number | null;
  images?: string[];
};

/** v_active_reviews 뷰 행 타입 */
export type ReviewItem = {
  id: string;
  category_id: string;
  category_name: string;
  title: string;
  subject_name: string | null;
  written_date: string; // YYYY-MM-DD
  status: ReviewStatus;
  rating: number | null;
  summary: string | null;
  pros: string[];
  cons: string[];
  toc: string[];
  sections: ReviewSection[];
  section_count: number;
  body_char_count: number;
  image_urls: string[];
  has_spoiler: boolean;
  tags: string[];
  source_table: string | null;
  source_id: string | null;
  created_at: string;
  updated_at: string;
};

/** 형광펜 감성 상태 뱃지 스타일 */
export const REVIEW_STATUS_META: Record<
  ReviewStatus,
  { badgeClass: string; dotClass: string }
> = {
  작성예정: {
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400',
  },
  작성중: {
    badgeClass: 'bg-amber-100/90 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-500',
  },
  작성완료: {
    badgeClass: 'bg-emerald-100/85 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-600',
  },
};

export const SOURCE_TABLE_REGEX = /^[a-z][a-z0-9_]*$/;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export function normalizeReviewCategoryRow(
  raw: Record<string, unknown>
): ReviewCategoryItem {
  return {
    ...(raw as unknown as ReviewCategoryItem),
    default_toc: Array.isArray(raw.default_toc)
      ? (raw.default_toc as string[])
      : [],
    sort_order: Number(raw.sort_order) || 0,
    is_active: raw.is_active !== false,
  };
}

export function normalizeReviewRow(raw: Record<string, unknown>): ReviewItem {
  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sections: ReviewSection[] = rawSections
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object' && !Array.isArray(item))
    )
    .map((sec) => ({
      heading: typeof sec.heading === 'string' ? sec.heading : '',
      body: typeof sec.body === 'string' ? sec.body : '',
      rating:
        sec.rating !== null && sec.rating !== undefined && sec.rating !== ''
          ? Number(sec.rating)
          : null,
      images: Array.isArray(sec.images)
        ? (sec.images as unknown[]).filter(
            (u): u is string => typeof u === 'string' && u.trim() !== ''
          )
        : [],
    }));

  return {
    ...(raw as unknown as ReviewItem),
    rating:
      raw.rating !== null && raw.rating !== undefined
        ? Number(raw.rating)
        : null,
    pros: Array.isArray(raw.pros) ? (raw.pros as string[]) : [],
    cons: Array.isArray(raw.cons) ? (raw.cons as string[]) : [],
    toc: Array.isArray(raw.toc) ? (raw.toc as string[]) : [],
    sections,
    section_count: Number(raw.section_count) || sections.length,
    body_char_count: Number(raw.body_char_count) || 0,
    image_urls: Array.isArray(raw.image_urls)
      ? (raw.image_urls as string[])
      : [],
    has_spoiler: Boolean(raw.has_spoiler),
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}