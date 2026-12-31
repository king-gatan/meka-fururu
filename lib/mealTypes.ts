export const MEAL_TYPES = [
  '아침',
  '아점',
  '점심',
  '점저',
  '저녁',
  '간식',
  '야식',
  '기타',
] as const;

export const MEAL_SOURCE_TYPES = [
  '집밥',
  '외식',
  '배달·포장',
  '편의점·완제품',
  '구내식당',
  '카페',
  '기타',
] as const;

export const QUICK_MEAL_TAGS = [
  '혼밥',
  '가족',
  '친구',
  '회식',
  '과식',
  '가볍게',
  '단백질',
  '야근',
] as const;

export type MealType = (typeof MEAL_TYPES)[number];
export type MealSourceType = (typeof MEAL_SOURCE_TYPES)[number];

/** v_active_meals 뷰 행 타입 */
export type MealItem = {
  id: string;
  meal_date: string;
  meal_time: string | null;
  meal_type: MealType;
  source_type: MealSourceType;
  menu_items: string[];
  menu_summary: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  recipe_id: string | null;
  recipe_name: string | null;
  rating: number | null;
  memo: string | null;
  image_urls: string[];
  tags: string[];
  vector_sync_status: 'PENDING' | 'SYNCED' | 'FAILED' | 'SKIP';
  created_at: string;
  updated_at: string;
};

/** v_daily_meals 뷰 행 타입 */
export type DailyMealRow = {
  meal_date: string;
  meal_count: number;
  breakfast: string | null;
  brunch: string | null;
  lunch: string | null;
  lunch_dinner: string | null;
  dinner: string | null;
  snack_etc: string | null;
};

/** v_meal_menu_suggestions 뷰 행 타입 */
export type MenuSuggestion = {
  menu_item: string;
  eat_count: number;
  last_eaten_date: string;
};

/** 끼니별 뱃지 스타일 및 논리 순서 */
export const MEAL_TYPE_META: Record<
  MealType,
  { order: number; badgeClass: string; dotClass: string }
> = {
  아침: {
    order: 1,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-400',
  },
  아점: {
    order: 2,
    badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-300',
    dotClass: 'bg-yellow-400',
  },
  점심: {
    order: 3,
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  점저: {
    order: 4,
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300',
    dotClass: 'bg-teal-500',
  },
  저녁: {
    order: 5,
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
    dotClass: 'bg-orange-500',
  },
  간식: {
    order: 6,
    badgeClass: 'bg-pink-100 text-pink-900 border-pink-300',
    dotClass: 'bg-pink-400',
  },
  야식: {
    order: 7,
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    dotClass: 'bg-indigo-500',
  },
  기타: {
    order: 8,
    badgeClass: 'bg-stone-200 text-stone-800 border-stone-300',
    dotClass: 'bg-stone-400',
  },
};

/** 식사 출처별 뱃지 스타일 */
export const SOURCE_TYPE_META: Record<MealSourceType, string> = {
  집밥: 'bg-[#eef5eb] text-[#3a6332] border-[#c8dec1]',
  외식: 'bg-[#fdf1eb] text-[#a34926] border-[#f0cdb9]',
  '배달·포장': 'bg-[#fef6e7] text-[#9b6114] border-[#f0d8a8]',
  '편의점·완제품': 'bg-sky-50 text-sky-800 border-sky-200',
  구내식당: 'bg-slate-100 text-slate-700 border-slate-300',
  카페: 'bg-[#f5eee8] text-[#6d452c] border-[#dfd0c2]',
  기타: 'bg-stone-100 text-stone-700 border-stone-300',
};

/** 지정 시각(HH:MM) 또는 현재 시각 기준 기본 끼니 추천 */
export function guessDefaultMealType(timeStr?: string | null): MealType {
  const normalized = timeStr ? normalize24HourTime(timeStr) : null;
  const h = normalized ? Number(normalized.slice(0, 2)) : new Date().getHours();
  if (h >= 5 && h < 10) return '아침';
  if (h >= 10 && h < 11) return '아점';
  if (h >= 11 && h < 15) return '점심';
  if (h >= 15 && h < 17) return '간식';
  if (h >= 17 && h < 21) return '저녁';
  return '야식';
}

/** 로컬(KST) 기준 YYYY-MM-DD 반환 (offsetDays: 0=오늘, -1=어제) */
export function getLocalDateString(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 로컬(KST) 기준 현재 24시간 HH:MM 반환 */
export function getLocalTimeString(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** HH:MM:SS -> HH:MM */
export function formatTimeShort(timeStr: string | null): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

/** 24시간제 HH:MM 검증 및 정규화 (00:00 ~ 23:59, 예: '9:30' -> '09:30') */
export function normalize24HourTime(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    Number.isNaN(hour) ||
    Number.isNaN(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** YYYY-MM-DD -> '2026년 12월 21일 (월)' */
export function formatKoreanDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()];
  return `${y}년 ${m}월 ${d}일 (${weekday})`;
}

/** 4자리 연도 날짜 형식 검증 */
export function isValidFourDigitDate(value: string): boolean {
  if (!value) return false;
  const parts = value.split('-');
  if (parts.length !== 3) return false;
  const [y, m, d] = parts;
  if (y.length !== 4 || m.length !== 2 || d.length !== 2) return false;
  const yearNum = Number(y);
  if (Number.isNaN(yearNum) || yearNum < 1900 || yearNum > 9999) return false;
  return !Number.isNaN(Date.parse(value));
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
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

/** 안전한 Soft Delete 타임스탬프 (deleted_at >= created_at 보장) */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

export function normalizeMealRow(raw: Record<string, unknown>): MealItem {
  const menuItems = Array.isArray(raw.menu_items)
    ? (raw.menu_items as string[]).filter(Boolean)
    : [];
  return {
    ...(raw as unknown as MealItem),
    menu_items: menuItems,
    menu_summary:
      typeof raw.menu_summary === 'string' && raw.menu_summary
        ? raw.menu_summary
        : menuItems.join(', '),
    rating:
      raw.rating !== null && raw.rating !== undefined
        ? Number(raw.rating)
        : null,
    image_urls: Array.isArray(raw.image_urls)
      ? (raw.image_urls as string[]).filter(Boolean)
      : [],
    tags: Array.isArray(raw.tags)
      ? (raw.tags as string[]).filter(Boolean)
      : [],
  };
}