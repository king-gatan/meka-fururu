export const MEASURE_TYPES = ['체중계', '인바디', '건강검진', '기타'] as const;

export const MEASURE_CONDITIONS = [
  '기상직후',
  '공복',
  '식후',
  '운동전',
  '운동후',
  '취침전',
  '기타',
] as const;

export const BODY_PARTS = [
  '머리·신경',
  '눈',
  '귀·코·목',
  '가슴·호흡기',
  '복부·소화기',
  '허리·등',
  '근골격·관절',
  '피부',
  '비뇨·생식기',
  '전신',
  '수면·컨디션',
  '기타',
] as const;

export const SYMPTOM_STATUSES = ['진행중', '호전', '종료'] as const;

export const QUICK_TRIGGERS = [
  '식후',
  '공복',
  '수면부족',
  '스트레스',
  '커피',
  '음주',
  '과식',
  '운동후',
  '장시간좌식',
  '환절기',
] as const;

export const QUICK_SYMPTOM_TAGS = [
  '식후불편',
  '컨디션저하',
  '감기증상',
  '근육통',
  '피로누적',
  '알레르기',
  '단발성',
] as const;

export type MeasureType = (typeof MEASURE_TYPES)[number];
export type MeasureCondition = (typeof MEASURE_CONDITIONS)[number];
export type BodyPart = (typeof BODY_PARTS)[number];
export type SymptomStatus = (typeof SYMPTOM_STATUSES)[number];

/** body_metrics 테이블 행 타입 */
export type BodyMetricItem = {
  id: string;
  measured_date: string;
  measured_time: string | null;
  measure_type: MeasureType;
  measure_condition: MeasureCondition | null;
  weight_kg: number | null;
  skeletal_muscle_kg: number | null;
  body_fat_kg: number | null;
  body_fat_pct: number | null;
  inbody_score: number | null;
  memo: string | null;
  vector_sync_status: 'PENDING' | 'SYNCED' | 'FAILED' | 'SKIP';
  created_at: string;
  updated_at: string;
};

/** v_weight_trend 뷰 행 타입 */
export type WeightTrendRow = {
  measured_date: string;
  avg_weight_kg: number;
  morning_weight_kg: number | null;
  fasted_weight_kg: number | null;
  measure_count: number;
  diff_from_prev_kg: number | null;
  ma_7d_kg: number | null;
  ma_30d_kg: number | null;
  diff_from_ma_30d_kg: number | null;
};

/** v_active_symptom_logs 뷰 행 타입 */
export type SymptomLogItem = {
  id: string;
  symptom_date: string;
  symptom_time: string | null;
  body_part: BodyPart;
  symptom_name: string;
  severity: number | null;
  status: SymptomStatus;
  ended_date: string | null;
  duration_days: number | null;
  duration_min: number | null;
  triggers: string[];
  description: string | null;
  action_taken: string | null;
  medical_record_id: string | null;
  linked_visit_date: string | null;
  linked_hospital_name: string | null;
  linked_diagnosis: string | null;
  image_urls: string[];
  tags: string[];
  vector_sync_status: 'PENDING' | 'SYNCED' | 'FAILED' | 'SKIP';
  created_at: string;
  updated_at: string;
};

/** v_symptom_name_suggestions 뷰 행 타입 */
export type SymptomSuggestion = {
  body_part: BodyPart;
  symptom_name: string;
  occurrence_count: number;
  avg_severity: number | null;
  last_occurred_date: string;
};

/** v_symptom_frequency_monthly 뷰 행 타입 */
export type SymptomMonthlyRow = {
  month_start: string;
  body_part: BodyPart;
  symptom_name: string;
  occurrence_count: number;
  avg_severity: number | null;
  max_severity: number | null;
  first_date_in_month: string;
  last_date_in_month: string;
};

/** v_health_tracking_daily 뷰 행 타입 */
export type HealthDailyRow = {
  record_date: string;
  avg_weight_kg: number | null;
  morning_weight_kg: number | null;
  fasted_weight_kg: number | null;
  ma_7d_kg: number | null;
  ma_30d_kg: number | null;
  diff_from_ma_30d_kg: number | null;
  symptom_count: number;
  max_severity: number | null;
  symptom_summary: string | null;
};

export const SYMPTOM_STATUS_META: Record<
  SymptomStatus,
  { badgeClass: string; dotClass: string }
> = {
  진행중: {
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    dotClass: 'bg-rose-500',
  },
  호전: {
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
  },
  종료: {
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-500',
  },
};

export const MEASURE_TYPE_BADGE: Record<MeasureType, string> = {
  체중계: 'bg-teal-50 text-teal-800 border-teal-200',
  인바디: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  건강검진: 'bg-sky-50 text-sky-800 border-sky-200',
  기타: 'bg-slate-100 text-slate-700 border-slate-300',
};

export const SEVERITY_META: Record<
  number,
  { label: string; badgeClass: string; barClass: string }
> = {
  1: {
    label: '경미',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-400',
  },
  2: {
    label: '약간 불편',
    badgeClass: 'bg-lime-50 text-lime-700 border-lime-200',
    barClass: 'bg-lime-500',
  },
  3: {
    label: '불편',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    barClass: 'bg-amber-500',
  },
  4: {
    label: '심함',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    barClass: 'bg-orange-500',
  },
  5: {
    label: '일상지장',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    barClass: 'bg-rose-600',
  },
};

export function toNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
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
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export function formatTimeShort(timeStr: string | null): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

/** 24시간제 시각 입력 중 포맷팅 (숫자+콜론만 허용, '2320' -> '23:20') */
export function format24HourTimeInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9:]/g, '');
  const colonIdx = cleaned.indexOf(':');

  if (colonIdx !== -1) {
    const hPart = cleaned.slice(0, colonIdx).replace(/:/g, '').slice(0, 2);
    const mPart = cleaned.slice(colonIdx + 1).replace(/:/g, '').slice(0, 2);
    return `${hPart}:${mPart}`;
  }

  const digits = cleaned.slice(0, 4);
  if (digits.length > 2) {
    return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  }
  return digits;
}

/** 24시간제 HH:MM 검증 및 정규화 (00:00 ~ 23:59, 예: '7:30' -> '07:30') */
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

export function formatKoreanDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const wd = ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()];
  return `${y}년 ${m}월 ${d}일 (${wd})`;
}

export function formatDurationMin(minutes: number | null): string {
  if (!minutes || minutes <= 0) return '';
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

export function formatSignedKg(val: number | null): string {
  if (val === null) return '-';
  const fixed = Number(val.toFixed(2));
  if (fixed > 0) return `+${fixed.toFixed(2)}kg`;
  if (fixed < 0) return `${fixed.toFixed(2)}kg`;
  return '0.00kg';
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

/** deleted_at >= created_at 제약조건 보장 */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

export function normalizeBodyMetricRow(
  raw: Record<string, unknown>
): BodyMetricItem {
  return {
    ...(raw as unknown as BodyMetricItem),
    weight_kg: toNum(raw.weight_kg),
    skeletal_muscle_kg: toNum(raw.skeletal_muscle_kg),
    body_fat_kg: toNum(raw.body_fat_kg),
    body_fat_pct: toNum(raw.body_fat_pct),
    inbody_score: toNum(raw.inbody_score),
  };
}

export function normalizeWeightTrendRow(
  raw: Record<string, unknown>
): WeightTrendRow {
  return {
    measured_date: String(raw.measured_date),
    avg_weight_kg: toNum(raw.avg_weight_kg) ?? 0,
    morning_weight_kg: toNum(raw.morning_weight_kg),
    fasted_weight_kg: toNum(raw.fasted_weight_kg),
    measure_count: Number(raw.measure_count) || 1,
    diff_from_prev_kg: toNum(raw.diff_from_prev_kg),
    ma_7d_kg: toNum(raw.ma_7d_kg),
    ma_30d_kg: toNum(raw.ma_30d_kg),
    diff_from_ma_30d_kg: toNum(raw.diff_from_ma_30d_kg),
  };
}

export function normalizeSymptomRow(
  raw: Record<string, unknown>
): SymptomLogItem {
  return {
    ...(raw as unknown as SymptomLogItem),
    severity: toNum(raw.severity),
    duration_days: toNum(raw.duration_days),
    duration_min: toNum(raw.duration_min),
    triggers: Array.isArray(raw.triggers)
      ? (raw.triggers as string[]).filter(Boolean)
      : [],
    image_urls: Array.isArray(raw.image_urls)
      ? (raw.image_urls as string[]).filter(Boolean)
      : [],
    tags: Array.isArray(raw.tags)
      ? (raw.tags as string[]).filter(Boolean)
      : [],
  };
}

export function normalizeHealthDailyRow(
  raw: Record<string, unknown>
): HealthDailyRow {
  return {
    record_date: String(raw.record_date),
    avg_weight_kg: toNum(raw.avg_weight_kg),
    morning_weight_kg: toNum(raw.morning_weight_kg),
    fasted_weight_kg: toNum(raw.fasted_weight_kg),
    ma_7d_kg: toNum(raw.ma_7d_kg),
    ma_30d_kg: toNum(raw.ma_30d_kg),
    diff_from_ma_30d_kg: toNum(raw.diff_from_ma_30d_kg),
    symptom_count: Number(raw.symptom_count) || 0,
    max_severity: toNum(raw.max_severity),
    symptom_summary:
      typeof raw.symptom_summary === 'string' ? raw.symptom_summary : null,
  };
}