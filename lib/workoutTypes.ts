export const EXERCISE_TYPES = [
  '웨이트',
  '유산소',
  '스트레칭·코어',
  '스포츠',
  '레포츠',
  '기타',
] as const;

export const BODY_PART_MAJORS = [
  '등',
  '가슴',
  '어깨',
  '하체',
  '팔',
  '코어',
  '전신',
  '심폐',
  '기타',
] as const;

export const EXERCISE_EQUIPMENTS = [
  '맨몸',
  '덤벨',
  '바벨',
  '케이블',
  '머신',
  '스미스머신',
  '케틀벨',
  '밴드',
  '유산소기구',
  '스포츠용품',
  '기타',
] as const;

export const TRACKING_TYPES = [
  '중량·횟수',
  '맨몸·횟수',
  '세트·시간',
  '시간',
  '거리·시간',
] as const;

export const LOCATION_TYPES = [
  '헬스장',
  '집',
  '체육센터',
  '야외',
  '수영장',
  '기타',
] as const;

export type ExerciseType = (typeof EXERCISE_TYPES)[number];
export type BodyPartMajor = (typeof BODY_PART_MAJORS)[number];
export type ExerciseEquipment = (typeof EXERCISE_EQUIPMENTS)[number];
export type TrackingType = (typeof TRACKING_TYPES)[number];
export type LocationType = (typeof LOCATION_TYPES)[number];

export type ExerciseItem = {
  id: string;
  name: string;
  exercise_type: ExerciseType;
  body_part_major: BodyPartMajor;
  body_part_minor: string[];
  equipment: ExerciseEquipment;
  tracking_type: TrackingType;
  memo: string | null;
  reference_url: string | null;
  tags: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type WorkoutSetDetail = {
  set: number;
  weight_kg?: number;
  reps?: number;
  duration_sec?: number;
  rest_sec?: number;
  is_warmup?: boolean;
};

export type WorkoutSessionItem = {
  id: string;
  workout_date: string; // YYYY-MM-DD
  started_at: string | null;
  ended_at: string | null;
  total_duration_min: number | null;
  location_type: LocationType;
  location_name: string | null;
  condition_rating: number | null; // 1~5
  memo: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type WorkoutLogItem = {
  id: string;
  session_id: string;
  exercise_id: string;
  sort_order: number;
  set_count: number | null;
  duration_per_set_min: number | null;
  total_duration_min: number | null;
  distance_km: number | null;
  set_details: WorkoutSetDetail[];
  total_reps: number | null;
  max_weight_kg: number | null;
  rpe: number | null;
  memo: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

/** v_workout_log_details 뷰 행 타입 */
export type WorkoutLogDetailRow = {
  session_id: string;
  workout_date: string;
  location_type: LocationType;
  location_name: string | null;
  condition_rating: number | null;
  log_id: string;
  sort_order: number;
  exercise_id: string;
  exercise_name: string;
  exercise_type: ExerciseType;
  body_part_major: BodyPartMajor;
  body_part_minor: string[];
  equipment: ExerciseEquipment;
  tracking_type: TrackingType;
  set_count: number | null;
  duration_per_set_min: number | null;
  total_duration_min: number | null;
  distance_km: number | null;
  set_details: WorkoutSetDetail[];
  total_reps: number | null;
  max_weight_kg: number | null;
  rpe: number | null;
  log_memo: string | null;
};

/** 컨디션 라벨 (1: 최악 ~ 5: 최상) */
export const CONDITION_META: Record<
  number,
  { label: string; badgeClass: string }
> = {
  1: { label: '최악', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  2: { label: '별로', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  3: { label: '보통', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  4: { label: '좋음', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  5: { label: '최상', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const BODY_PART_BADGE_CLASS: Record<BodyPartMajor, string> = {
  등: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  가슴: 'bg-rose-50 text-rose-700 border-rose-200',
  어깨: 'bg-amber-50 text-amber-800 border-amber-200',
  하체: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  팔: 'bg-violet-50 text-violet-700 border-violet-200',
  코어: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  전신: 'bg-teal-50 text-teal-800 border-teal-200',
  심폐: 'bg-sky-50 text-sky-700 border-sky-200',
  기타: 'bg-slate-100 text-slate-600 border-slate-200',
};

/** 4자리 연도 입력 보정 (YYYY-MM-DD) */
export function sanitizeFourDigitDate(raw: string): string {
  if (!raw) return '';
  const parts = raw.split('-');
  if (parts[0] && parts[0].length > 4) {
    parts[0] = parts[0].slice(0, 4);
  }
  return parts.join('-');
}

/** 4자리 연도(YYYY-MM-DD, 1900~9999) 유효성 검증 */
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

/** Supabase Storage (meka-fururu/exercise/{id}.jpg) 공개 URL 생성 */
export function getExerciseImageUrl(exerciseId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  return `${baseUrl}/storage/v1/object/public/meka-fururu/exercise/${exerciseId}.jpg`;
}

/** 컨디션 텍스트 포맷: 예) 보통(3), 좋음(4) */
export function formatConditionText(rating: number | null): string {
  if (!rating || !CONDITION_META[rating]) return '-';
  return `${CONDITION_META[rating].label}(${rating})`;
}

/** 소수점 불필요한 0 제거 포맷 */
export function formatCleanNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '-';
  const num = Number(val);
  return Number.isInteger(num)
    ? num.toLocaleString('ko-KR')
    : Number(num.toFixed(2)).toLocaleString('ko-KR');
}

/** 메인 테이블 '세트 횟수 / 이동 거리' 셀 요약 표시 */
export function formatPrimaryMetric(row: WorkoutLogDetailRow): string {
  if (row.distance_km !== null && row.distance_km > 0) {
    const dist = `${formatCleanNumber(row.distance_km)}km`;
    if (row.total_duration_min !== null && row.total_duration_min > 0) {
      return `${dist} · ${formatCleanNumber(row.total_duration_min)}분`;
    }
    return dist;
  }
  if (row.set_count !== null && row.set_count > 0) {
    if (row.total_duration_min !== null && row.total_duration_min > 0) {
      return `${row.set_count}세트 · ${formatCleanNumber(row.total_duration_min)}분`;
    }
    return `${row.set_count}세트`;
  }
  if (row.total_duration_min !== null && row.total_duration_min > 0) {
    return `${formatCleanNumber(row.total_duration_min)}분`;
  }
  return '-';
}

/** 안전한 Soft Delete 타임스탬프 (deleted_at >= created_at 보장) */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

/** YYYY-MM-DD 포맷 */
export function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD -> 로컬 Date (정오 기준 안전 생성) */
export function parseYmdToDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

/** YYYY-MM-DD -> 한글 요일 반환 (예: '월') */
export function getKoreanWeekday(ymd: string): string {
  const dt = parseYmdToDate(ymd);
  const labels = ['일', '월', '화', '수', '목', '금', '토'];
  return labels[dt.getDay()] || '';
}

/** 해당 날짜가 속한 주 (월요일 ~ 일요일) 시작일·종료일 계산 */
export function getMondayWeekRange(baseYmd: string): {
  startYmd: string;
  endYmd: string;
  days: Array<{ ymd: string; label: string; dayNum: number }>;
} {
  const base = parseYmdToDate(baseYmd);
  const dow = base.getDay(); // 0=일, 1=월, ..., 6=토
  const offsetFromMonday = (dow + 6) % 7; // 월=0, 화=1, ..., 토=5, 일=6
  const monday = new Date(base);
  monday.setDate(base.getDate() - offsetFromMonday);

  const labels = ['월', '화', '수', '목', '금', '토', '일'];
  const days = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    days.push({
      ymd: toYmd(cur),
      label: labels[i],
      dayNum: cur.getDate(),
    });
  }

  return {
    startYmd: days[0].ymd,
    endYmd: days[6].ymd,
    days,
  };
}

export function normalizeExerciseRow(raw: Record<string, unknown>): ExerciseItem {
  return {
    ...(raw as unknown as ExerciseItem),
    body_part_minor: Array.isArray(raw.body_part_minor)
      ? (raw.body_part_minor as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    is_active: raw.is_active !== false,
  };
}

export function normalizeWorkoutDetailRow(
  raw: Record<string, unknown>
): WorkoutLogDetailRow {
  return {
    ...(raw as unknown as WorkoutLogDetailRow),
    condition_rating:
      raw.condition_rating !== null && raw.condition_rating !== undefined
        ? Number(raw.condition_rating)
        : null,
    sort_order: Number(raw.sort_order) || 1,
    body_part_minor: Array.isArray(raw.body_part_minor)
      ? (raw.body_part_minor as string[])
      : [],
    set_count:
      raw.set_count !== null && raw.set_count !== undefined
        ? Number(raw.set_count)
        : null,
    duration_per_set_min:
      raw.duration_per_set_min !== null && raw.duration_per_set_min !== undefined
        ? Number(raw.duration_per_set_min)
        : null,
    total_duration_min:
      raw.total_duration_min !== null && raw.total_duration_min !== undefined
        ? Number(raw.total_duration_min)
        : null,
    distance_km:
      raw.distance_km !== null && raw.distance_km !== undefined
        ? Number(raw.distance_km)
        : null,
    set_details: Array.isArray(raw.set_details)
      ? (raw.set_details as WorkoutSetDetail[])
      : [],
    total_reps:
      raw.total_reps !== null && raw.total_reps !== undefined
        ? Number(raw.total_reps)
        : null,
    max_weight_kg:
      raw.max_weight_kg !== null && raw.max_weight_kg !== undefined
        ? Number(raw.max_weight_kg)
        : null,
    rpe:
      raw.rpe !== null && raw.rpe !== undefined ? Number(raw.rpe) : null,
  };
}