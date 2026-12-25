export type PlanScope = 'DAY' | 'WEEK' | 'MONTH';

export type PriorityType =
  | 'NOW'
  | 'PLAN'
  | 'QUICK'
  | 'LATER'
  | 'ROUTINE'
  | 'PLAY'
  | 'EVENT';

export type RoutineCycleType = 'DAILY' | 'WEEKLY' | 'INTERVAL' | 'MONTHLY';

export type PlannerItem = {
  id: string;
  parent_id: string | null;
  routine_id: string | null;
  content: string | null;
  memo: string | null;
  plan_scope: PlanScope;
  plan_date: string; // YYYY-MM-DD
  plan_time: string | null; // HH:MM:SS or HH:MM
  priority_type: PriorityType | null;
  priority_rank: number;
  is_completed: boolean;
  completed_at: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type PlannerRoutine = {
  id: string;
  content: string;
  memo: string | null;
  plan_time: string | null;
  priority_rank: number;
  tags: string[];
  cycle_type: RoutineCycleType;
  days_of_week: number[] | null; // 1(월) ~ 7(일)
  interval_days: number | null;
  day_of_month: number | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export const PRIORITY_ORDER: PriorityType[] = [
  'NOW',
  'PLAN',
  'QUICK',
  'LATER',
  'ROUTINE',
  'PLAY',
  'EVENT',
];

export const PRIORITY_META: Record<
  PriorityType,
  {
    label: string;
    desc: string;
    pillClass: string;
    dotColor: string;
  }
> = {
  NOW: {
    label: 'NOW',
    desc: '지금 당장 처리할 최우선',
    pillClass: 'bg-[#f8d7d5] text-[#8f2424] border-[#ecc0bd]',
    dotColor: 'bg-rose-500',
  },
  PLAN: {
    label: 'PLAN',
    desc: '계획적으로 진행할 핵심 작업',
    pillClass: 'bg-[#fce4c4] text-[#8a4b08] border-[#f2d0a2]',
    dotColor: 'bg-amber-500',
  },
  QUICK: {
    label: 'QUICK',
    desc: '짧게 끝낼 수 있는 작업',
    pillClass: 'bg-[#d8edd9] text-[#235c2c] border-[#bddfc0]',
    dotColor: 'bg-emerald-500',
  },
  LATER: {
    label: 'LATER',
    desc: '여유 있을 때 처리할 보류 작업',
    pillClass: 'bg-[#e5e7eb] text-[#374151] border-[#d1d5db]',
    dotColor: 'bg-slate-500',
  },
  ROUTINE: {
    label: 'ROUTINE',
    desc: '반복 루틴 일정',
    pillClass: 'bg-[#d6ecfa] text-[#14537a] border-[#b7dcf4]',
    dotColor: 'bg-sky-500',
  },
  PLAY: {
    label: 'PLAY',
    desc: '취미·휴식·놀이 일정',
    pillClass: 'bg-[#e9ddfb] text-[#55268f] border-[#d7c3f6]',
    dotColor: 'bg-violet-500',
  },
  EVENT: {
    label: 'EVENT',
    desc: '약속·특정 시간 이벤트',
    pillClass: 'bg-[#fad8ea] text-[#8d1d56] border-[#f2bad7]',
    dotColor: 'bg-pink-500',
  },
};

export const WEEKDAY_LABELS: Array<{ iso: number; label: string }> = [
  { iso: 1, label: '월' },
  { iso: 2, label: '화' },
  { iso: 3, label: '수' },
  { iso: 4, label: '목' },
  { iso: 5, label: '금' },
  { iso: 6, label: '토' },
  { iso: 7, label: '일' },
];

export function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function getIsoWeekday(ymd: string): number {
  const { year, month, day } = parseYmd(ymd);
  const jsDay = new Date(year, month - 1, day).getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 7 : jsDay; // 1=Mon..7=Sun
}

export function addDaysYmd(ymd: string, days: number): string {
  const { year, month, day } = parseYmd(ymd);
  const d = new Date(year, month - 1, day + days);
  return formatYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function addMonthsYmd(ymd: string, months: number): string {
  const { year, month } = parseYmd(ymd);
  const d = new Date(year, month - 1 + months, 1);
  return formatYmd(d.getFullYear(), d.getMonth() + 1, 1);
}

export function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  const a = parseYmd(targetYmd);
  const b = parseYmd(baseYmd);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86_400_000);
}

/** 해당 날짜가 속한 주의 월요일(YYYY-MM-DD) 반환 */
export function getMondayYmd(ymd: string): string {
  const isoDay = getIsoWeekday(ymd);
  return addDaysYmd(ymd, -(isoDay - 1));
}

/** 해당 날짜가 속한 월의 1일(YYYY-MM-DD) 반환 */
export function getMonthFirstYmd(ymd: string): string {
  const { year, month } = parseYmd(ymd);
  return formatYmd(year, month, 1);
}

/** DB 제약조건(chk_planner_date_anchor)에 맞게 날짜 보정 */
export function anchorDateForScope(ymd: string, scope: PlanScope): string {
  if (scope === 'WEEK') return getMondayYmd(ymd);
  if (scope === 'MONTH') return getMonthFirstYmd(ymd);
  return ymd;
}

/** 상단 날짜 헤더 표시 텍스트 생성 (주간은 KS X ISO 8601 목요일 기준) */
export function formatPeriodDisplay(ymd: string, scope: PlanScope): string {
  const { year, month, day } = parseYmd(ymd);
  if (scope === 'DAY') {
    return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
  }
  if (scope === 'WEEK') {
    const monday = getMondayYmd(ymd);
    const thursday = addDaysYmd(monday, 3); // 해당 주의 목요일로 소속 월·주차 판정
    const tParts = parseYmd(thursday);
    const weekOfMonth = Math.ceil(tParts.day / 7);
    return `${tParts.year}-${tParts.month}월-${weekOfMonth}주`;
  }
  return `${year}-${month}월`;
}

/** 주간 범위 보조 표시 (예: 12/07 ~ 12/13) */
export function formatWeekRangeHint(mondayYmd: string): string {
  const sundayYmd = addDaysYmd(mondayYmd, 6);
  const s = parseYmd(mondayYmd);
  const e = parseYmd(sundayYmd);
  return `${s.month}/${String(s.day).padStart(2, '0')} ~ ${e.month}/${String(e.day).padStart(2, '0')}`;
}

/** 요일 한글 1글자 반환 */
export function getKoreanWeekday(ymd: string): string {
  const iso = getIsoWeekday(ymd);
  return WEEKDAY_LABELS.find((w) => w.iso === iso)?.label || '';
}

/** 특정 날짜가 루틴 반복 규칙에 해당하는지 판별 */
export function doesRoutineMatchDate(routine: PlannerRoutine, targetYmd: string): boolean {
  if (!routine.is_active) return false;
  if (targetYmd < routine.start_date) return false;
  if (routine.end_date && targetYmd > routine.end_date) return false;

  if (routine.cycle_type === 'DAILY') {
    return true;
  }

  if (routine.cycle_type === 'WEEKLY') {
    const iso = getIsoWeekday(targetYmd);
    return Array.isArray(routine.days_of_week) && routine.days_of_week.includes(iso);
  }

  if (routine.cycle_type === 'INTERVAL') {
    const interval = routine.interval_days || 1;
    const diff = diffDaysYmd(targetYmd, routine.start_date);
    return diff >= 0 && diff % interval === 0;
  }

  if (routine.cycle_type === 'MONTHLY') {
    const { year, month, day } = parseYmd(targetYmd);
    const lastDayOfMonth = new Date(year, month, 0).getDate();
    const targetDay = Math.min(routine.day_of_month || 1, lastDayOfMonth);
    return day === targetDay;
  }

  return false;
}

/** 우선순위 표시 라벨 생성 (ROUTINE은 순번 미표기) */
export function formatPriorityLabel(
  type: PriorityType | null,
  rank: number
): string {
  if (!type) return '미지정';
  if (type === 'ROUTINE') return 'ROUTINE';
  return `${type}${rank}`;
}

/** 우선순위 타입 순서 -> (루틴: 시각순->등록순 / 일반: 세부 순번->등록순) 정렬 */
export function getPriorityOrderIndex(type: PriorityType | null): number {
  if (!type) return 999;
  const idx = PRIORITY_ORDER.indexOf(type);
  return idx === -1 ? 999 : idx;
}

export function sortPlannerItems(items: PlannerItem[]): PlannerItem[] {
  return [...items].sort((a, b) => {
    const orderDiff =
      getPriorityOrderIndex(a.priority_type) - getPriorityOrderIndex(b.priority_type);
    if (orderDiff !== 0) return orderDiff;

    if (a.priority_type === 'ROUTINE' && b.priority_type === 'ROUTINE') {
      const timeA = a.plan_time || '99:99:99';
      const timeB = b.plan_time || '99:99:99';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return a.created_at.localeCompare(b.created_at);
    }

    if (a.priority_rank !== b.priority_rank) return a.priority_rank - b.priority_rank;
    return a.created_at.localeCompare(b.created_at);
  });
}

/**
 * [추후 확장용] 일정 내용 기반 AI 자동 우선순위 추천 훅 인터페이스
 * 향후 /api/planner/suggest-priority 연동 시 이 함수 내부만 연결하면 UI와 바로 연동됩니다.
 */
export type SuggestedPriority = {
  priority_type: PriorityType;
  priority_rank: number;
  reason?: string;
};