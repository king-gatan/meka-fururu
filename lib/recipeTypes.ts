export const RECIPE_GENRES = [
  '한식',
  '중식',
  '일식',
  '양식',
  '아시안',
  '퓨전',
  '분식',
  '디저트',
  '음료',
  '칵테일',
  '기타',
] as const;

export const RECIPE_DISH_TYPES = [
  '고기',
  '해산물',
  '국물',
  '밥',
  '면',
  '빵',
  '반찬',
  '샐러드',
  '간식',
  '소스',
  '기타',
] as const;

export type RecipeGenre = (typeof RECIPE_GENRES)[number];
export type RecipeDishType = (typeof RECIPE_DISH_TYPES)[number];

export type RecipeIngredient = {
  name: string;
  amount?: string;
  unit?: string;
  group?: string;
  note?: string;
  optional?: boolean;
};

export type RecipeStep = {
  step: number;
  instruction: string;
  timer_min?: number | null;
};

export type RecipeItem = {
  id: string;
  name: string;
  genre: RecipeGenre;
  dish_type: RecipeDishType | null;
  cook_time_min: number | null;
  servings: number;
  difficulty: number | null;
  rating: number | null;
  comment: string | null;
  ingredients: RecipeIngredient[];
  ingredient_names: string[];
  steps: RecipeStep[];
  memos: string[];
  tags: string[];
  source_url: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type CookingHistoryItem = {
  id: string;
  recipe_id: string;
  cooked_date: string; // YYYY-MM-DD
  rating: number | null;
  comment: string | null;
  modifications: string | null;
  actual_servings: number | null;
  actual_cook_time_min: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  recipe?: {
    id: string;
    name: string;
    genre: RecipeGenre;
  } | null;
};

/** Supabase Storage (meka-fururu/recipe/{id}.jpg) 공개 URL 생성 */
export function getRecipeImageUrl(
  recipeId: string,
  cacheVersion?: number
): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const url = `${baseUrl}/storage/v1/object/public/meka-fururu/recipe/${recipeId}.jpg`;
  return cacheVersion ? `${url}?v=${cacheVersion}` : url;
}

/** 인원수 표시 (1.0 -> 1인분, 1.5 -> 1.5인분) */
export function formatServings(servings: number): string {
  const n = Number(servings);
  if (Number.isNaN(n)) return '1인분';
  return `${Number.isInteger(n) ? n : n.toFixed(1)}인분`;
}

/** 분(min) 단위 시간을 60분 이상일 때 '시간 + 분'으로 변환 (예: 360 -> '6시간', 90 -> '1시간 30분') */
export function formatDurationMinutes(minutes: number): string {
  const total = Math.round(Number(minutes));
  if (Number.isNaN(total) || total <= 0) return '0분';
  if (total < 60) return `${total}분`;

  const hours = Math.floor(total / 60);
  const remMins = total % 60;
  return remMins === 0 ? `${hours}시간` : `${hours}시간 ${remMins}분`;
}

/** 레시피 상세용 조리 시간 문자열 (예: '약 6시간', '약 1시간 30분', '시간 미정') */
export function formatCookTime(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return '시간 미정';
  const n = Number(minutes);
  if (Number.isNaN(n) || n <= 0) return '시간 미정';
  return `약 ${formatDurationMinutes(n)}`;
}

/** 재료 분량 문자열 결합 */
export function formatIngredientQuantity(ing: RecipeIngredient): string {
  const amount = (ing.amount ?? '').toString().trim();
  const unit = (ing.unit ?? '').toString().trim();
  if (!amount && !unit) return '-';
  return `${amount}${unit}`;
}

/** 안전한 Soft Delete 타임스탬프 (deleted_at >= created_at 보장) */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

/** DB JSONB 배열 안전 정규화 */
export function normalizeRecipeRow(raw: Record<string, unknown>): RecipeItem {
  return {
    ...(raw as unknown as RecipeItem),
    servings: Number(raw.servings) || 1,
    cook_time_min:
      raw.cook_time_min !== null && raw.cook_time_min !== undefined
        ? Number(raw.cook_time_min)
        : null,
    difficulty:
      raw.difficulty !== null && raw.difficulty !== undefined
        ? Number(raw.difficulty)
        : null,
    rating:
      raw.rating !== null && raw.rating !== undefined
        ? Number(raw.rating)
        : null,
    ingredients: Array.isArray(raw.ingredients)
      ? (raw.ingredients as RecipeIngredient[])
      : [],
    ingredient_names: Array.isArray(raw.ingredient_names)
      ? (raw.ingredient_names as string[])
      : [],
    steps: Array.isArray(raw.steps) ? (raw.steps as RecipeStep[]) : [],
    memos: Array.isArray(raw.memos) ? (raw.memos as string[]) : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    is_favorite: Boolean(raw.is_favorite),
  };
}