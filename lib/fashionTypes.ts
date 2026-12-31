export const FASHION_STATUSES = [
  '보유중',
  '처분고려',
  '구입예정',
  '관심',
  '처분',
] as const;

export const FASHION_CATEGORIES = [
  '아우터',
  '상의',
  '하의',
  '셋업',
  '운동복',
  '신발',
  '모자',
  '가방',
  '시계',
  '안경/선글라스',
  '액세서리',
  '양말',
  '속옷',
  '잠옷',
  '기타',
] as const;

export const FASHION_SEASONS = ['봄', '여름', '가을', '겨울'] as const;

export const QUICK_FITS = [
  '슬림',
  '레귤러',
  '세미오버',
  '오버핏',
  '와이드',
  '테이퍼드',
] as const;

export const QUICK_COLORS = [
  '블랙',
  '화이트',
  '그레이',
  '차콜',
  '네이비',
  '베이지',
  '크림',
  '브라운',
  '카키',
  '블루',
  '버건디',
] as const;

export const QUICK_MATERIALS = [
  '면',
  '울',
  '캐시미어',
  '나일론',
  '폴리에스터',
  '데님',
  '린넨',
  '가죽',
  '스웨이드',
  '고어텍스',
] as const;

export const QUICK_FASHION_TAGS = [
  '출근룩',
  '데일리',
  '데이트',
  '하객룩',
  '운동',
  '여행',
  '기본템',
  '포인트',
] as const;

export type FashionStatus = (typeof FASHION_STATUSES)[number];
export type FashionCategory = (typeof FASHION_CATEGORIES)[number];
export type FashionSeason = (typeof FASHION_SEASONS)[number];

/** 통합 패션 아이템 타입 (v_wardrobe_items / v_fashion_wishlist / fashion_items 공용) */
export type FashionItem = {
  id: string;
  status: FashionStatus;
  category: FashionCategory;
  sub_category: string | null;
  seasons: FashionSeason[];
  name: string;
  brand: string | null;
  colors: string[];
  size_label: string | null;
  fit: string | null;
  measurements: Record<string, unknown>;
  materials: string[];
  price_krw: number | null;
  purchase_date: string | null;
  purchase_place: string | null;
  product_url: string | null;
  disposed_date: string | null;
  priority: number | null;
  rating: number | null;
  is_favorite: boolean;
  memo: string | null;
  image_urls: string[];
  tags: string[];
  vector_sync_status?: 'PENDING' | 'SYNCED' | 'FAILED' | 'SKIP';
  created_at: string;
  updated_at: string;
};

/** v_fashion_category_summary 뷰 행 타입 */
export type FashionCategorySummary = {
  category: FashionCategory;
  owned_count: number;
  owned_total_krw: number;
  consider_disposal_count: number;
  consider_disposal_total_krw: number;
  planned_count: number;
  planned_budget_krw: number;
  interested_count: number;
  interested_total_krw: number;
  disposed_count: number;
};

export const STATUS_META: Record<
  FashionStatus,
  { badgeClass: string; accentBorder: string }
> = {
  보유중: {
    badgeClass: 'bg-[#e8f2ec] text-[#1f4d3a] border-[#bad6c5]',
    accentBorder: 'border-l-[#234737]',
  },
  처분고려: {
    badgeClass: 'bg-[#fbf1df] text-[#8a5a14] border-[#e6cb99]',
    accentBorder: 'border-l-[#b08d57]',
  },
  구입예정: {
    badgeClass: 'bg-[#f8e7e9] text-[#7c232d] border-[#e4b6bc]',
    accentBorder: 'border-l-[#7c2d36]',
  },
  관심: {
    badgeClass: 'bg-[#e8edf5] text-[#243957] border-[#c1cde0]',
    accentBorder: 'border-l-[#2e496e]',
  },
  처분: {
    badgeClass: 'bg-stone-200 text-stone-600 border-stone-300',
    accentBorder: 'border-l-stone-400',
  },
};

export const SEASON_META: Record<FashionSeason, string> = {
  봄: 'bg-[#eef6ea] text-[#356330] border-[#c8dfbf]',
  여름: 'bg-[#e8f4fa] text-[#1d5e82] border-[#bdd9ea]',
  가을: 'bg-[#faefe3] text-[#8a4c1d] border-[#e6c8a8]',
  겨울: 'bg-[#eceef6] text-[#2f3d66] border-[#c8cfe3]',
};

/** 색상명 -> 작은 스와치 점 색상 */
export const COLOR_SWATCH_MAP: Record<string, string> = {
  블랙: '#18181b',
  검정: '#18181b',
  화이트: '#ffffff',
  흰색: '#ffffff',
  아이보리: '#f5f0e1',
  크림: '#f4ebd9',
  베이지: '#d6c2a1',
  그레이: '#8c9099',
  회색: '#8c9099',
  차콜: '#3f424a',
  네이비: '#1d2d4a',
  남색: '#1d2d4a',
  블루: '#2f65a7',
  소라: '#8ab4d8',
  브라운: '#6b4428',
  갈색: '#6b4428',
  카키: '#5a6342',
  올리브: '#5b6637',
  그린: '#245940',
  버건디: '#6d1f2b',
  와인: '#6d1f2b',
  레드: '#b83232',
  핑크: '#d98ca3',
  옐로우: '#d9a528',
  퍼플: '#5e447a',
};

/** 카테고리별 추천 실측 키 프리셋 */
export const MEASUREMENT_PRESETS: Partial<Record<FashionCategory, string[]>> = {
  아우터: ['총장', '어깨너비', '가슴단면', '소매길이'],
  상의: ['총장', '어깨너비', '가슴단면', '소매길이'],
  운동복: ['총장', '어깨너비', '가슴단면', '허리단면'],
  잠옷: ['총장', '가슴단면', '허리단면'],
  하의: ['총장', '허리단면', '허벅지단면', '밑위', '밑단단면'],
  신발: ['발길이(mm)', '발볼', '굽높이'],
  가방: ['가로', '세로', '폭', '스트랩길이'],
  모자: ['머리둘레', '깊이', '챙길이'],
  시계: ['케이스지름(mm)', '러그투러그(mm)', '두께(mm)'],
  '안경/선글라스': ['렌즈가로(mm)', '브릿지(mm)', '다리길이(mm)'],
};

export const SETUP_MEASUREMENT_TEMPLATE = {
  상의: { 총장: 74, 어깨너비: 46, 가슴단면: 54, 소매길이: 62 },
  하의: { 총장: 103, 허리단면: 41, 허벅지단면: 33, 밑위: 29, 밑단단면: 21 },
};

/** 착용 계절을 항상 봄 -> 여름 -> 가을 -> 겨울 순으로 중복 제거 및 정렬 */
export function sortSeasons(
  seasons: readonly string[] | null | undefined
): FashionSeason[] {
  if (!Array.isArray(seasons) || seasons.length === 0) return [];
  const set = new Set(seasons);
  return FASHION_SEASONS.filter((s) => set.has(s));
}

export function toNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

export function formatKrw(val: number | null | undefined): string {
  if (val === null || val === undefined) return '-';
  return `${Number(val).toLocaleString()}원`;
}

export function getLocalDateString(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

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

export function formatKstDateTime(iso: string | null | undefined): string {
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

/** deleted_at >= created_at 제약조건 보장 */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

/** measurements 객체에 중첩 객체(셋업 상/하의 등)가 포함되어 있는지 판별 */
export function hasNestedMeasurements(
  m: Record<string, unknown> | null | undefined
): boolean {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
  return Object.values(m).some((v) => v !== null && typeof v === 'object');
}

/** 카드/테이블 미리보기용 실측 1줄 요약 */
export function summarizeMeasurements(
  m: Record<string, unknown> | null | undefined,
  maxItems = 4
): string {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return '';
  const entries = Object.entries(m);
  if (entries.length === 0) return '';

  const parts: string[] = [];
  for (const [k, v] of entries) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      const sub = Object.entries(v as Record<string, unknown>)
        .slice(0, 2)
        .map(([sk, sv]) => `${sk} ${sv}`)
        .join('·');
      parts.push(`[${k}] ${sub}`);
    } else if (v !== null && v !== undefined && String(v).trim() !== '') {
      parts.push(`${k} ${v}`);
    }
    if (parts.length >= maxItems) break;
  }

  return parts.join(' / ');
}

export function normalizeFashionRow(
  raw: Record<string, unknown>
): FashionItem {
  const priceRaw =
    raw.price_krw !== undefined ? raw.price_krw : raw.estimated_price_krw;
  const rawMeasurements =
    raw.measurements &&
    typeof raw.measurements === 'object' &&
    !Array.isArray(raw.measurements)
      ? (raw.measurements as Record<string, unknown>)
      : {};

  return {
    id: String(raw.id),
    status: raw.status as FashionStatus,
    category: raw.category as FashionCategory,
    sub_category:
      typeof raw.sub_category === 'string' ? raw.sub_category : null,
    seasons: sortSeasons(
      Array.isArray(raw.seasons) ? (raw.seasons as string[]) : []
    ),
    name: String(raw.name || ''),
    brand: typeof raw.brand === 'string' ? raw.brand : null,
    colors: Array.isArray(raw.colors)
      ? (raw.colors as string[]).filter(Boolean)
      : [],
    size_label: typeof raw.size_label === 'string' ? raw.size_label : null,
    fit: typeof raw.fit === 'string' ? raw.fit : null,
    measurements: rawMeasurements,
    materials: Array.isArray(raw.materials)
      ? (raw.materials as string[]).filter(Boolean)
      : [],
    price_krw: toNum(priceRaw),
    purchase_date:
      typeof raw.purchase_date === 'string' ? raw.purchase_date : null,
    purchase_place:
      typeof raw.purchase_place === 'string' ? raw.purchase_place : null,
    product_url:
      typeof raw.product_url === 'string' ? raw.product_url : null,
    disposed_date:
      typeof raw.disposed_date === 'string' ? raw.disposed_date : null,
    priority: toNum(raw.priority),
    rating: toNum(raw.rating),
    is_favorite: Boolean(raw.is_favorite),
    memo: typeof raw.memo === 'string' ? raw.memo : null,
    image_urls: Array.isArray(raw.image_urls)
      ? (raw.image_urls as string[]).filter(Boolean)
      : [],
    tags: Array.isArray(raw.tags)
      ? (raw.tags as string[]).filter(Boolean)
      : [],
    vector_sync_status: raw.vector_sync_status as
      | FashionItem['vector_sync_status']
      | undefined,
    created_at: String(raw.created_at || ''),
    updated_at: String(raw.updated_at || ''),
  };
}