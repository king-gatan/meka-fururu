export const MASTERY_STATUSES = [
  '학습예정',
  '학습중',
  '복습필요',
  '이해완료',
  '정리완료',
] as const;

export const STUDY_SOURCE_TYPES = [
  'AI',
  '책',
  '강의',
  '공식문서',
  '논문',
  '아티클·블로그',
  '직접실습',
  '기타',
] as const;

export const STUDY_SOURCE_TABLE_SUGGESTIONS = [
  'books',
  'projects',
  'programs',
  'reviews',
  'trips',
  'life_bugs',
] as const;

export type MasteryStatus = (typeof MASTERY_STATUSES)[number];
export type StudySourceType = (typeof STUDY_SOURCE_TYPES)[number];

/** v_active_study_notes 뷰 행 타입 */
export type StudyNoteItem = {
  id: string;
  parent_note_id: string | null;
  parent_title: string | null;
  study_date: string; // YYYY-MM-DD
  study_type: string;
  title: string;
  summary: string | null;
  content: string;
  key_takeaways: string[];
  mastery_status: MasteryStatus;
  understanding_level: number | null; // 1 ~ 5
  review_count: number;
  last_reviewed_at: string | null;
  next_review_date: string | null;
  is_review_due: boolean;
  source_type: StudySourceType | null;
  source_title: string | null;
  reference_urls: string[];
  attachments: string[];
  source_table: string | null;
  source_id: string | null;
  is_pinned: boolean;
  tags: string[];
  created_at: string;
  updated_at: string;
};

/** v_study_type_suggestions 뷰 행 타입 */
export type StudyTypeSuggestion = {
  study_type: string;
  usage_count: number;
  last_used_date: string;
};

/** 3색 볼펜(검정·파랑·빨강) 톤 학습 상태 뱃지 */
export const MASTERY_STATUS_META: Record<
  MasteryStatus,
  { badgeClass: string; dotClass: string }
> = {
  학습예정: {
    badgeClass: 'bg-neutral-100 text-neutral-600 border-neutral-300',
    dotClass: 'bg-neutral-400',
  },
  학습중: {
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-600',
  },
  복습필요: {
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600',
  },
  이해완료: {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  정리완료: {
    badgeClass: 'bg-neutral-900 text-white border-neutral-900',
    dotClass: 'bg-neutral-200',
  },
};

export const UNDERSTANDING_LABELS: Record<number, string> = {
  1: '개념 입문',
  2: '흐름 파악',
  3: '기본 이해',
  4: '응용 가능',
  5: '완전 체화',
};

export const SOURCE_TABLE_REGEX = /^[a-z][a-z0-9_]*(?![\s\S])/;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![\s\S])/i;

const IMAGE_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.bmp',
  '.avif',
];

/** 첨부 URL이 이미지 파일인지 판별 */
export function isImageAttachmentUrl(url: string): boolean {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return IMAGE_EXTENSIONS.some((ext) => clean.endsWith(ext));
}

/** YYYY-MM-DD 기준 N일 뒤 날짜 계산 (간격 복습 버튼용) */
export function addDaysToYmd(baseYmd: string, days: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days, 12, 0, 0);
  const ny = String(dt.getFullYear());
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return [ny, nm, nd].join('-');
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

export function normalizeStudyNoteRow(
  raw: Record<string, unknown>
): StudyNoteItem {
  return {
    ...(raw as unknown as StudyNoteItem),
    key_takeaways: Array.isArray(raw.key_takeaways)
      ? (raw.key_takeaways as string[])
      : [],
    understanding_level:
      raw.understanding_level !== null && raw.understanding_level !== undefined
        ? Number(raw.understanding_level)
        : null,
    review_count: Math.max(0, Number(raw.review_count) || 0),
    is_review_due: Boolean(raw.is_review_due),
    reference_urls: Array.isArray(raw.reference_urls)
      ? (raw.reference_urls as string[])
      : [],
    attachments: Array.isArray(raw.attachments)
      ? (raw.attachments as string[])
      : [],
    is_pinned: Boolean(raw.is_pinned),
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}

export function normalizeStudyTypeSuggestionRow(
  raw: Record<string, unknown>
): StudyTypeSuggestion {
  return {
    study_type: String(raw.study_type || ''),
    usage_count: Number(raw.usage_count) || 0,
    last_used_date: String(raw.last_used_date || ''),
  };
}