export const MANDALART_STATUSES = [
  '미시작',
  '진행중',
  '완료',
  '보류',
  '중지',
] as const;

export type MandalartStatus = (typeof MANDALART_STATUSES)[number];

export type MandalartBoard = {
  id: string;
  target_year: number;
  theme: string | null;
  core_goal: string;
  description: string | null;
  review_comment: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type MandalartMain = {
  id: string;
  board_id: string;
  slot_no: number; // 1 ~ 8
  title: string;
  color: string | null; // 파스텔 hex 코드
  memo: string | null;
  review_comment: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type MandalartSub = {
  id: string;
  main_id: string;
  slot_no: number; // 1 ~ 8
  title: string;
  start_date: string | null; // YYYY-MM-DD
  end_date: string | null; // YYYY-MM-DD
  action_memo: string | null;
  review_comment: string | null;
  status: MandalartStatus;
  progress_pct: number; // 0 ~ 100
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type PastelColorPreset = {
  label: string;
  value: string; // DB mandalart_mains.color 저장값 (''이면 기본 흰색)
  subBg: string; // 외곽 8칸(세부 셀) 배경
  mainBg: string; // 중앙 칸(메인 셀) 강조 배경
  ring: string; // 선택 링 색상
};

export const PASTEL_COLOR_PRESETS: PastelColorPreset[] = [
  {
    label: '기본(흰색)',
    value: '',
    subBg: '#ffffff',
    mainBg: '#f1f5f9',
    ring: '#64748b',
  },
  {
    label: '살구',
    value: '#fbe5d6',
    subBg: '#fdf0e7',
    mainBg: '#f6d2ba',
    ring: '#ea580c',
  },
  {
    label: '레몬',
    value: '#fef6cc',
    subBg: '#fefae0',
    mainBg: '#fae89b',
    ring: '#ca8a04',
  },
  {
    label: '연두',
    value: '#e3f4d7',
    subBg: '#eff9e7',
    mainBg: '#cbe7b8',
    ring: '#16a34a',
  },
  {
    label: '민트',
    value: '#d7f3ec',
    subBg: '#eaf9f5',
    mainBg: '#b6e6da',
    ring: '#0d9488',
  },
  {
    label: '하늘',
    value: '#d9ecfc',
    subBg: '#edf6fe',
    mainBg: '#b8dbf8',
    ring: '#0284c7',
  },
  {
    label: '라벤더',
    value: '#e8e1fc',
    subBg: '#f3effe',
    mainBg: '#d2c4f8',
    ring: '#7c3aed',
  },
  {
    label: '분홍',
    value: '#fce1ec',
    subBg: '#fef0f6',
    mainBg: '#f7bfd6',
    ring: '#db2777',
  },
  {
    label: '코랄',
    value: '#fde2e0',
    subBg: '#fef1f0',
    mainBg: '#f8c3bf',
    ring: '#e11d48',
  },
  {
    label: '베이지',
    value: '#f2ece1',
    subBg: '#f8f5ef',
    mainBg: '#e2d7c4',
    ring: '#78716c',
  },
  {
    label: '소라',
    value: '#e3ebf0',
    subBg: '#f0f5f8',
    mainBg: '#c8d8e2',
    ring: '#475569',
  },
];

export function resolveBlockColors(colorHex: string | null | undefined): {
  subBg: string;
  mainBg: string;
} {
  if (!colorHex) {
    return { subBg: '#ffffff', mainBg: '#f1f5f9' };
  }
  const preset = PASTEL_COLOR_PRESETS.find(
    (p) => p.value.toLowerCase() === colorHex.toLowerCase()
  );
  if (preset) {
    return { subBg: preset.subBg, mainBg: preset.mainBg };
  }
  return { subBg: colorHex, mainBg: colorHex };
}

export const STATUS_BADGE_CLASS: Record<MandalartStatus, string> = {
  미시작: 'bg-slate-200/80 text-slate-600',
  진행중: 'bg-sky-100 text-sky-800',
  완료: 'bg-emerald-100 text-emerald-800',
  보류: 'bg-amber-100 text-amber-800',
  중지: 'bg-rose-100 text-rose-700',
};

/** 3x3 내부 좌표 (row: 0..2, col: 0..2) -> 슬롯 번호 (1..8, 중앙은 null) */
export const GRID_TO_SLOT: Array<Array<number | null>> = [
  [1, 2, 3],
  [4, null, 5],
  [6, 7, 8],
];

/** 보드 상단 표시 제목: theme가 있으면 "2027-생활", 없으면 "2027" */
export function formatBoardTitle(board: MandalartBoard): string {
  const theme = board.theme?.trim();
  return theme ? `${board.target_year}-${theme}` : `${board.target_year}`;
}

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

/** 세부 항목 기간 전체 표기 (예: '2027-01-01 ~ 2027-06-30', '2027-01-01 ~ 미정') */
export function formatSubDateRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string | null {
  const s = startDate?.trim() || '';
  const e = endDate?.trim() || '';
  if (!s && !e) return null;
  if (s && e) return `${s} ~ ${e}`;
  if (s) return `${s} ~ 미정`;
  return `미정 ~ ${e}`;
}

function toShortYmd(ymd: string): string {
  const match = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return ymd;
  return `${match[1].slice(2)}.${match[2]}.${match[3]}`;
}

/** 9x9 그리드 셀용 축약 기간 표기 (예: '27.01.01~27.06.30', '27.01.01~', '~27.06.30') */
export function formatSubDateRangeCompact(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string | null {
  const s = startDate?.trim() || '';
  const e = endDate?.trim() || '';
  if (!s && !e) return null;
  if (s && e) return `${toShortYmd(s)}~${toShortYmd(e)}`;
  if (s) return `${toShortYmd(s)}~`;
  return `~${toShortYmd(e)}`;
}

/** ISO 시각 -> KST 포맷 (YYYY-MM-DD HH:mm) */
export function formatKstStamp(iso: string | null): string {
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

/** 메인 항목의 달성률 통계 계산 */
export function calcMainProgress(subs: MandalartSub[]): {
  filledCount: number;
  completedCount: number;
  avgFilledPct: number;
  fullGridPct: number;
} {
  const filledCount = subs.length;
  const completedCount = subs.filter((s) => s.status === '완료').length;
  const sum = subs.reduce((acc, s) => acc + (Number(s.progress_pct) || 0), 0);
  const avgFilledPct = filledCount > 0 ? Math.round((sum / filledCount) * 10) / 10 : 0;
  const fullGridPct = Math.round((sum / 8) * 10) / 10;
  return { filledCount, completedCount, avgFilledPct, fullGridPct };
}