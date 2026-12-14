export const TRIP_STATUSES = ['계획중', '진행중', '완료', '취소'] as const;

export const TRAVEL_GROUPS = [
  '혼자',
  '연인/배우자',
  '가족',
  '친구',
  '친척',
  '직장동료',
  '지인',
  '모임',
  '기타',
] as const;

export const SPOT_TYPES = [
  '장소',
  '식당',
  '카페',
  '숙소',
  '쇼핑',
  '기타',
] as const;

export const EXPENSE_CATEGORIES = [
  '항공·교통',
  '숙박',
  '식비',
  '관광·체험',
  '쇼핑',
  '보험·통신',
  '기타',
] as const;

export const PAYMENT_METHODS = [
  '카드',
  '현금',
  '트래블카드',
  '계좌이체',
  '기타',
] as const;

export const COMMON_CURRENCIES = [
  'KRW',
  'JPY',
  'USD',
  'EUR',
  'GBP',
  'TWD',
  'THB',
  'VND',
  'SGD',
  'AUD',
  'CNY',
] as const;

export const TRANSPORT_PRESETS = [
  '항공',
  'KTX',
  '시외버스',
  '자차',
  '렌터카',
  '대중교통',
  '택시',
  '선박',
  '도보',
] as const;

export type TripStatus = (typeof TRIP_STATUSES)[number];
export type TravelGroup = (typeof TRAVEL_GROUPS)[number];
export type SpotType = (typeof SPOT_TYPES)[number];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** v_trip_summary 뷰 행 타입 */
export type TripSummaryItem = {
  id: string;
  title: string;
  status: TripStatus;
  start_date: string;
  end_date: string;
  nights: number;
  days: number;
  countries: string[];
  regions: string[];
  headcount: number;
  travel_group: TravelGroup;
  companions: string[];
  purpose: string | null;
  transportation: string[];
  rating: number | null;
  place_count: number;
  dining_count: number;
  lodging_count: number;
  total_expense_krw: number;
  daily_avg_expense_krw: number;
  expense_count: number;
  comment: string | null;
  album_url: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};

export type TripSpotItem = {
  id: string;
  trip_id: string;
  spot_type: SpotType;
  visit_date: string;
  end_date: string | null;
  visit_order: number;
  name: string;
  region: string | null;
  rating: number | null;
  memo: string | null;
  map_url: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};

export type TripExpenseItem = {
  id: string;
  trip_id: string;
  spot_id: string | null;
  expense_date: string;
  category: ExpenseCategory;
  title: string;
  amount_krw: number;
  currency: string;
  original_amount: number | null;
  payment_method: PaymentMethod | null;
  memo: string | null;
  created_at: string;
  updated_at: string;
};

export const TRIP_STATUS_META: Record<
  TripStatus,
  { badgeClass: string; code: string }
> = {
  계획중: {
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    code: 'SCHEDULED',
  },
  진행중: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    code: 'IN FLIGHT',
  },
  완료: {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    code: 'LANDED',
  },
  취소: {
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    code: 'CANCELLED',
  },
};

export const SPOT_TYPE_BADGE: Record<SpotType, string> = {
  장소: 'bg-sky-50 text-sky-800 border-sky-200',
  식당: 'bg-orange-50 text-orange-800 border-orange-200',
  카페: 'bg-amber-50 text-amber-800 border-amber-200',
  숙소: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  쇼핑: 'bg-pink-50 text-pink-800 border-pink-200',
  기타: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const EXPENSE_CATEGORY_META: Record<
  ExpenseCategory,
  { badgeClass: string; barClass: string }
> = {
  '항공·교통': {
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    barClass: 'bg-sky-600',
  },
  숙박: {
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    barClass: 'bg-indigo-600',
  },
  식비: {
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    barClass: 'bg-orange-500',
  },
  '관광·체험': {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    barClass: 'bg-emerald-600',
  },
  쇼핑: {
    badgeClass: 'bg-pink-50 text-pink-800 border-pink-200',
    barClass: 'bg-pink-500',
  },
  '보험·통신': {
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    barClass: 'bg-cyan-600',
  },
  기타: {
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    barClass: 'bg-slate-500',
  },
};

/** Supabase Storage 대표 이미지 URL: meka-fururu/trips/{id}.jpg */
export function getTripCoverStorageUrl(tripId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  return `${baseUrl}/storage/v1/object/public/meka-fururu/trips/${tripId}.jpg`;
}

/** 박/일 표기 (예: 당일치기, 3박 4일) */
export function formatTripDuration(nights: number, days: number): string {
  if (nights <= 0) return '당일치기';
  return `${nights}박 ${days}일`;
}

/** 원화 포맷 */
export function formatKrw(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

/** 두 YYYY-MM-DD 간 일수 차이 (target - start + 1 = Day N) */
export function getTripDayNumber(startYmd: string, targetYmd: string): number {
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ty, tm, td] = targetYmd.split('-').map(Number);
  if (!sy || !ty) return 1;
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - startUtc) / 86_400_000) + 1;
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

export function normalizeTripSummaryRow(
  raw: Record<string, unknown>
): TripSummaryItem {
  return {
    ...(raw as unknown as TripSummaryItem),
    nights: Number(raw.nights) || 0,
    days: Math.max(1, Number(raw.days) || 1),
    headcount: Math.max(1, Number(raw.headcount) || 1),
    countries: Array.isArray(raw.countries) ? (raw.countries as string[]) : [],
    regions: Array.isArray(raw.regions) ? (raw.regions as string[]) : [],
    companions: Array.isArray(raw.companions) ? (raw.companions as string[]) : [],
    transportation: Array.isArray(raw.transportation)
      ? (raw.transportation as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    rating:
      raw.rating !== null && raw.rating !== undefined ? Number(raw.rating) : null,
    place_count: Number(raw.place_count) || 0,
    dining_count: Number(raw.dining_count) || 0,
    lodging_count: Number(raw.lodging_count) || 0,
    total_expense_krw: Number(raw.total_expense_krw) || 0,
    daily_avg_expense_krw: Number(raw.daily_avg_expense_krw) || 0,
    expense_count: Number(raw.expense_count) || 0,
  };
}

export function normalizeTripSpotRow(raw: Record<string, unknown>): TripSpotItem {
  return {
    ...(raw as unknown as TripSpotItem),
    visit_order: Math.max(1, Number(raw.visit_order) || 1),
    rating:
      raw.rating !== null && raw.rating !== undefined ? Number(raw.rating) : null,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}

export function normalizeTripExpenseRow(
  raw: Record<string, unknown>
): TripExpenseItem {
  return {
    ...(raw as unknown as TripExpenseItem),
    amount_krw: Number(raw.amount_krw) || 0,
    original_amount:
      raw.original_amount !== null && raw.original_amount !== undefined
        ? Number(raw.original_amount)
        : null,
  };
}