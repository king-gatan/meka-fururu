export const PROJECT_TYPES = [
  '개발',
  '데이터·AI',
  '자동화',
  '콘텐츠',
  '학습',
  '기타',
] as const;

export const PROJECT_STATUSES = [
  '미시작',
  '진행중',
  '완료',
  '유지보수',
  '보류',
  '폐기',
] as const;

export const KANBAN_STATUSES = [
  'TO_DO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'DONE',
] as const;

export const TASK_TYPES = [
  '기획·설계',
  '기능',
  '버그',
  '리팩토링',
  '유지보수',
  '문서',
  '기타',
] as const;

export const TASK_PRIORITIES = ['낮음', '보통', '높음', '긴급'] as const;

export const TS_SEVERITIES = ['낮음', '보통', '높음', '치명적'] as const;

export const TS_STATUSES = [
  '미해결',
  '해결중',
  '해결완료',
  '우회적용',
] as const;

export const PROJECT_LOG_TYPES = [
  '회고',
  '유지보수',
  '릴리즈',
  '의사결정',
  '마일스톤',
  '기타',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type KanbanStatus = (typeof KANBAN_STATUSES)[number];
export type TaskType = (typeof TASK_TYPES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type TsSeverity = (typeof TS_SEVERITIES)[number];
export type TsStatus = (typeof TS_STATUSES)[number];
export type ProjectLogType = (typeof PROJECT_LOG_TYPES)[number];

export type ProjectItem = {
  id: string;
  name: string;
  summary: string | null;
  project_type: ProjectType;
  status: ProjectStatus;
  start_date: string | null;
  target_end_date: string | null;
  end_date: string | null;
  progress_pct: number;
  overview: string | null;
  goals: string | null;
  expected_effects: string | null;
  retrospective: string | null;
  maintenance_guide: string | null;
  tech_stack: string[];
  links: Record<string, string>;
  is_pinned: boolean;
  tags: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ProjectTaskItem = {
  id: string;
  project_id: string;
  planner_id: string | null;
  title: string;
  description: string | null;
  board_status: KanbanStatus;
  task_type: TaskType;
  priority: TaskPriority;
  sort_order: number;
  due_date: string | null;
  started_at: string | null;
  completed_at: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

/** 칸반 태스크 ↔ 플래너 연동용 경량 타입 */
export type PlannerLinkOption = {
  id: string;
  content: string | null;
  plan_scope: 'DAY' | 'WEEK' | 'MONTH';
  plan_date: string;
  is_completed: boolean;
  tags: string[];
};

export type ProjectTroubleshootingItem = {
  id: string;
  project_id: string;
  task_id: string | null;
  occurred_date: string;
  title: string;
  severity: TsSeverity;
  status: TsStatus;
  symptom: string;
  root_cause: string | null;
  solution: string | null;
  prevention: string | null;
  reference_urls: string[];
  tags: string[];
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ProjectLogItem = {
  id: string;
  project_id: string;
  log_date: string;
  log_type: ProjectLogType;
  version: string | null;
  title: string;
  content: string;
  tags: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

/** 트러블슈팅 심각도별 행(row) 폰트 색상 */
export const TS_SEVERITY_ROW_COLOR: Record<TsSeverity, string> = {
  낮음: 'text-slate-400',
  보통: 'text-slate-800',
  높음: 'text-orange-600',
  치명적: 'text-rose-600',
};

export const TS_SEVERITY_BADGE_CLASS: Record<TsSeverity, string> = {
  낮음: 'bg-slate-100 text-slate-500 border-slate-200',
  보통: 'bg-slate-100 text-slate-700 border-slate-300',
  높음: 'bg-orange-50 text-orange-700 border-orange-200',
  치명적: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const TS_STATUS_BADGE_CLASS: Record<TsStatus, string> = {
  미해결: 'bg-rose-50 text-rose-700 border-rose-200',
  해결중: 'bg-amber-50 text-amber-800 border-amber-200',
  해결완료: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  우회적용: 'bg-sky-50 text-sky-700 border-sky-200',
};

export const PROJECT_STATUS_BADGE_CLASS: Record<ProjectStatus, string> = {
  미시작: 'bg-slate-100 text-slate-600',
  진행중: 'bg-sky-100 text-sky-800',
  완료: 'bg-emerald-100 text-emerald-800',
  유지보수: 'bg-indigo-100 text-indigo-800',
  보류: 'bg-amber-100 text-amber-800',
  폐기: 'bg-rose-100 text-rose-700',
};

export const PROJECT_LOG_TYPE_BADGE: Record<ProjectLogType, string> = {
  회고: 'bg-violet-50 text-violet-700 border-violet-200',
  유지보수: 'bg-sky-50 text-sky-700 border-sky-200',
  릴리즈: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  의사결정: 'bg-amber-50 text-amber-800 border-amber-200',
  마일스톤: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  기타: 'bg-slate-100 text-slate-600 border-slate-200',
};

/** 칸반 컬럼별 포스트잇 색상 */
export const KANBAN_STICKY_STYLES: Record<
  KanbanStatus,
  { bg: string; border: string; fold: string; label: string }
> = {
  TO_DO: {
    bg: '#fff566',
    border: '#2c3e50',
    fold: '#e5d83b',
    label: 'TO_DO',
  },
  IN_PROGRESS: {
    bg: '#fcd5be',
    border: '#2c3e50',
    fold: '#e6b496',
    label: 'IN_PROGRESS',
  },
  IN_REVIEW: {
    bg: '#c7f2cc',
    border: '#2c3e50',
    fold: '#9fd9a6',
    label: 'IN_REVIEW',
  },
  DONE: {
    bg: '#a8e3ff',
    border: '#2c3e50',
    fold: '#7ac7ec',
    label: 'DONE',
  },
};

/** 4자리 연도 입력 보정 (붙여넣기 등으로 연도가 5자리 이상 늘어나는 것 방지) */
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

/** 플래너 연동 항목 표시 라벨 */
export function formatPlannerOptionLabel(p: PlannerLinkOption): string {
  const scopeLabel =
    p.plan_scope === 'DAY'
      ? `일간 ${p.plan_date}`
      : p.plan_scope === 'WEEK'
      ? `주간 ${p.plan_date}~`
      : `월간 ${p.plan_date.slice(0, 7)}`;
  const title = p.content?.trim() || '(제목 없음)';
  const doneSuffix = p.is_completed ? ' [완료]' : '';
  return `[${scopeLabel}] ${title}${doneSuffix}`;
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

export function normalizeProjectRow(raw: Record<string, unknown>): ProjectItem {
  const rawLinks =
    raw.links && typeof raw.links === 'object' && !Array.isArray(raw.links)
      ? (raw.links as Record<string, unknown>)
      : {};
  const links: Record<string, string> = {};
  Object.entries(rawLinks).forEach(([k, v]) => {
    if (typeof v === 'string' && v.trim()) links[k] = v.trim();
  });

  return {
    ...(raw as unknown as ProjectItem),
    progress_pct: Number(raw.progress_pct) || 0,
    is_pinned: Boolean(raw.is_pinned),
    tech_stack: Array.isArray(raw.tech_stack) ? (raw.tech_stack as string[]) : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    links,
  };
}

export function normalizeTaskRow(raw: Record<string, unknown>): ProjectTaskItem {
  return {
    ...(raw as unknown as ProjectTaskItem),
    planner_id:
      typeof raw.planner_id === 'string' && raw.planner_id.trim()
        ? raw.planner_id
        : null,
    sort_order: Number(raw.sort_order) || 0,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}

export function normalizePlannerLinkRow(
  raw: Record<string, unknown>
): PlannerLinkOption {
  return {
    id: String(raw.id),
    content: typeof raw.content === 'string' ? raw.content : null,
    plan_scope: (raw.plan_scope as 'DAY' | 'WEEK' | 'MONTH') || 'DAY',
    plan_date: String(raw.plan_date || ''),
    is_completed: Boolean(raw.is_completed),
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}

export function normalizeTroubleshootingRow(
  raw: Record<string, unknown>
): ProjectTroubleshootingItem {
  return {
    ...(raw as unknown as ProjectTroubleshootingItem),
    reference_urls: Array.isArray(raw.reference_urls)
      ? (raw.reference_urls as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}

export function normalizeProjectLogRow(
  raw: Record<string, unknown>
): ProjectLogItem {
  return {
    ...(raw as unknown as ProjectLogItem),
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}