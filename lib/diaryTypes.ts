export const DIARY_WEATHERS = [
  '맑음',
  '구름많음',
  '흐림',
  '비',
  '눈',
  '소나기',
  '태풍·강풍',
  '미세먼지',
  '기타',
] as const;

export const EMOTION_PRESETS = [
  '평온',
  '뿌듯함',
  '기쁨',
  '감사',
  '설렘',
  '집중',
  '무덤덤',
  '피곤함',
  '아쉬움',
  '불안',
  '답답함',
  '짜증',
  '우울',
] as const;

export type DiaryWeather = (typeof DIARY_WEATHERS)[number];

/** v_active_diaries 뷰 행 타입 */
export type DiaryItem = {
  id: string;
  diary_date: string; // YYYY-MM-DD
  diary_year: number;
  diary_month: number;
  day_of_week: string; // '월' ~ '일'
  content_preview: string;
  content: string;
  mood_score: number | null; // 1 ~ 5
  emotions: string[];
  weather: DiaryWeather | null;
  highlights: string[];
  tomorrow_note: string | null;
  image_urls: string[];
  tags: string[];
  exclude_from_rag: boolean;
  char_count: number;
  created_at: string;
  updated_at: string;
};

/** v_diary_monthly_stats 뷰 행 타입 */
export type DiaryMonthlyStat = {
  year_month: string; // YYYY-MM
  entry_count: number;
  avg_mood_score: number | null;
  total_char_count: number;
  avg_char_count: number;
};

/** 기분 점수(1~5) 메타데이터: 달력 색상 점 · 뱃지 · 라벨 */
export const MOOD_META: Record<
  number,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
    ringClass: string;
  }
> = {
  1: {
    label: '많이 힘듦',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    ringClass: 'ring-rose-300',
  },
  2: {
    label: '조금 가라앉음',
    dotClass: 'bg-orange-400',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    ringClass: 'ring-orange-300',
  },
  3: {
    label: '보통 · 무난',
    dotClass: 'bg-amber-400',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    ringClass: 'ring-amber-300',
  },
  4: {
    label: '기분 좋음',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    ringClass: 'ring-emerald-300',
  },
  5: {
    label: '아주 좋음',
    dotClass: 'bg-teal-600',
    badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
    ringClass: 'ring-teal-300',
  },
};

export const WEATHER_ICON_TEXT: Record<DiaryWeather, string> = {
  맑음: '☀️',
  구름많음: '⛅',
  흐림: '☁️',
  비: '🌧️',
  눈: '❄️',
  소나기: '🌦️',
  '태풍·강풍': '💨',
  미세먼지: '🌫️',
  기타: '🌤️',
};

/** YYYY-MM-DD -> 한글 날짜 표기 (예: 2026년 12월 16일 수요일) */
export function formatKoreanFullDate(ymd: string): {
  year: number;
  month: number;
  day: number;
  weekday: string;
  fullText: string;
} {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const weekday = weekdays[dt.getDay()] || '';
  return {
    year: y,
    month: m,
    day: d,
    weekday,
    fullText: `${y}년 ${m}월 ${d}일 ${weekday}요일`,
  };
}

/** 일요일 시작(일~토) 월간 달력 셀 배열 생성 */
export type CalendarCell = {
  ymd: string;
  dayNum: number;
  inCurrentMonth: boolean;
  dayOfWeekIdx: number; // 0=일, 1=월 .. 5=금, 6=토
};

export function buildSundayCalendarGrid(
  year: number,
  month: number // 1 ~ 12
): CalendarCell[] {
  const firstDay = new Date(year, month - 1, 1, 12, 0, 0);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startOffset = firstDay.getDay(); // 0=일 .. 6=토

  const cells: CalendarCell[] = [];
  const totalSlots = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalSlots; i++) {
    const cur = new Date(year, month - 1, 1 - startOffset + i, 12, 0, 0);
    const cy = cur.getFullYear();
    const cm = String(cur.getMonth() + 1).padStart(2, '0');
    const cd = String(cur.getDate()).padStart(2, '0');
    cells.push({
      ymd: `${cy}-${cm}-${cd}`,
      dayNum: cur.getDate(),
      inCurrentMonth: cur.getFullYear() === year && cur.getMonth() === month - 1,
      dayOfWeekIdx: i % 7,
    });
  }

  return cells;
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

export function normalizeDiaryRow(raw: Record<string, unknown>): DiaryItem {
  return {
    ...(raw as unknown as DiaryItem),
    diary_year:
      Number(raw.diary_year) ||
      Number(String(raw.diary_date || '').slice(0, 4)) ||
      2026,
    diary_month:
      Number(raw.diary_month) ||
      Number(String(raw.diary_date || '').slice(5, 7)) ||
      1,
    mood_score:
      raw.mood_score !== null && raw.mood_score !== undefined
        ? Number(raw.mood_score)
        : null,
    emotions: Array.isArray(raw.emotions) ? (raw.emotions as string[]) : [],
    highlights: Array.isArray(raw.highlights)
      ? (raw.highlights as string[])
      : [],
    image_urls: Array.isArray(raw.image_urls)
      ? (raw.image_urls as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    exclude_from_rag: raw.exclude_from_rag !== false,
    char_count: Number(raw.char_count) || 0,
  };
}

export function normalizeMonthlyStatRow(
  raw: Record<string, unknown>
): DiaryMonthlyStat {
  return {
    year_month: String(raw.year_month || ''),
    entry_count: Number(raw.entry_count) || 0,
    avg_mood_score:
      raw.avg_mood_score !== null && raw.avg_mood_score !== undefined
        ? Number(raw.avg_mood_score)
        : null,
    total_char_count: Number(raw.total_char_count) || 0,
    avg_char_count: Number(raw.avg_char_count) || 0,
  };
}