export const BUG_CONTROLLABILITIES = [
  '미분류',
  '통제가능',
  '부분가능',
  '통제불가',
] as const;

export const BUG_STATUSES = [
  '미해결',
  '해결중',
  '해결완료',
  '수용·패스',
  '자연해소',
] as const;

export const OPEN_BUG_STATUSES: ReadonlyArray<BugStatus> = [
  '미해결',
  '해결중',
];

export const CLOSED_BUG_STATUSES: ReadonlyArray<BugStatus> = [
  '해결완료',
  '수용·패스',
  '자연해소',
];

export const DEFAULT_CATEGORY_SUGGESTIONS = [
  '집',
  '직장',
  '소비',
  '인간관계',
  '건강',
  '이동·교통',
  '디지털',
  '습관',
  '기타',
] as const;

export type BugControllability = (typeof BUG_CONTROLLABILITIES)[number];
export type BugStatus = (typeof BUG_STATUSES)[number];

export type LifeBugItem = {
  id: string;
  logged_date: string; // YYYY-MM-DD
  last_occurred_date: string; // YYYY-MM-DD
  category: string | null;
  tags: string[];
  title: string;
  detail: string | null;
  annoyance_level: number | null; // 1 ~ 5
  occurrence_count: number; // >= 1
  impact_score: number | null; // annoyance_level * occurrence_count
  controllability: BugControllability;
  solution_idea: string | null;
  status: BugStatus;
  is_open: boolean;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

export const ANNOYANCE_LABELS: Record<number, string> = {
  1: '소소함',
  2: '살짝 거슬림',
  3: '보통 불편',
  4: '꽤 스트레스',
  5: '매우 거슬림',
};

export const CONTROLLABILITY_BADGE_CLASS: Record<BugControllability, string> = {
  미분류: 'bg-stone-100 text-stone-600 border-stone-200',
  통제가능: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  부분가능: 'bg-amber-50 text-amber-800 border-amber-200',
  통제불가: 'bg-zinc-200/80 text-zinc-700 border-zinc-300',
};

export const BUG_STATUS_BADGE_CLASS: Record<BugStatus, string> = {
  미해결: 'bg-red-50 text-red-700 border-red-200',
  해결중: 'bg-orange-50 text-orange-800 border-orange-200',
  해결완료: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  '수용·패스': 'bg-stone-100 text-stone-600 border-stone-300',
  자연해소: 'bg-sky-50 text-sky-700 border-sky-200',
};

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
export function normalizeLifeBugRow(raw: Record<string, unknown>): LifeBugItem {
  const annoyance =
    raw.annoyance_level !== null && raw.annoyance_level !== undefined
      ? Number(raw.annoyance_level)
      : null;
  const occurrence = Number(raw.occurrence_count) || 1;
  const status = (raw.status as BugStatus) || '미해결';
  const impactScore =
    raw.impact_score !== null && raw.impact_score !== undefined
      ? Number(raw.impact_score)
      : annoyance !== null
      ? annoyance * occurrence
      : null;

  return {
    ...(raw as unknown as LifeBugItem),
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category : null,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    annoyance_level: annoyance,
    occurrence_count: occurrence,
    impact_score: impactScore,
    status,
    is_open:
      typeof raw.is_open === 'boolean'
        ? raw.is_open
        : OPEN_BUG_STATUSES.includes(status),
  };
}