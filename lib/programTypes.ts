export const PROGRAM_TYPES = [
  '자동화·봇',
  '크롤러·스크래퍼',
  '파일·데이터처리',
  'CLI유틸리티',
  '웹·API서버',
  '데이터분석·AI',
  'DB·SQL스크립트',
  '스니펫·템플릿',
  '기타',
] as const;

export const PROGRAM_STATUSES = [
  '개발예정',
  '개발중',
  '운영중',
  '일시중지',
  '보관',
  '폐기',
] as const;

export const PROGRAM_LANGUAGES = [
  'Python',
  'JavaScript',
  'TypeScript',
  'SQL',
  'C',
  'C++',
  'Java',
  'Shell/Bash',
  'PowerShell',
  'HTML/CSS',
  '기타',
] as const;

export const CODE_LANGUAGES = [
  'Python',
  'JavaScript',
  'TypeScript',
  'SQL',
  'C',
  'C++',
  'Java',
  'Shell/Bash',
  'PowerShell',
  'HTML/CSS',
  'JSON/YAML',
  '기타',
] as const;

export const EXECUTION_TYPES = [
  '수동실행',
  '스케줄러',
  '상시데몬',
  '웹·API',
  '이벤트·웹훅',
  '라이브러리·모듈',
] as const;

export const RUN_STATUSES = ['성공', '부분성공', '실패', '중단'] as const;

export const TRIGGER_SOURCES = ['수동', '스케줄러', '웹훅', '기타'] as const;

export type ProgramType = (typeof PROGRAM_TYPES)[number];
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];
export type ProgramLanguage = (typeof PROGRAM_LANGUAGES)[number];
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];
export type ExecutionType = (typeof EXECUTION_TYPES)[number];
export type RunStatus = (typeof RUN_STATUSES)[number];
export type TriggerSource = (typeof TRIGGER_SOURCES)[number];
export type CrtTheme = 'green' | 'amber';

export type ProjectOption = {
  id: string;
  name: string;
  status: string;
};

/** v_program_summary + programs(description, usage_guide) 통합 타입 */
export type ProgramSummaryItem = {
  id: string;
  project_id: string | null;
  linked_project_name: string | null;
  name: string;
  summary: string | null;
  program_type: ProgramType;
  status: ProgramStatus;
  primary_language: ProgramLanguage;
  tech_stack: string[];
  execution_type: ExecutionType;
  schedule_expr: string | null;
  host_environment: string | null;
  runtime_env: string | null;
  local_path: string | null;
  entry_point: string | null;
  repo_url: string | null;
  env_var_keys: string[];
  description: string | null;
  usage_guide: string | null;
  is_favorite: boolean;
  latest_file_count: number;
  total_line_count: number;
  total_run_count: number;
  success_run_count: number;
  last_run_at: string | null;
  last_run_status: RunStatus | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};

export type ProgramCodeItem = {
  id: string;
  program_id: string;
  file_name: string; // 상대 경로 포함 (예: core/main_window.py)
  language: CodeLanguage;
  version: string;
  is_entry_file: boolean;
  is_latest: boolean;
  source_code: string;
  code_hash: string;
  line_count: number;
  changelog: string | null;
  created_at: string;
  updated_at: string;
};

export type ProgramRunLogItem = {
  id: string;
  program_id: string;
  code_version: string | null;
  run_status: RunStatus;
  trigger_source: TriggerSource;
  started_at: string;
  finished_at: string | null;
  duration_sec: number | null;
  processed_count: number | null;
  summary: string | null;
  created_at: string;
  updated_at: string;
};

/** CRT GREEN / AMBER 컬러 토큰 (Tailwind JIT 안전 정적 클래스) */
export const CRT_THEME_STYLES: Record<
  CrtTheme,
  {
    label: string;
    screenBg: string;
    panelBg: string;
    panelAltBg: string;
    border: string;
    borderStrong: string;
    text: string;
    textBright: string;
    textDim: string;
    accentBg: string;
    accentHoverBg: string;
    accentText: string;
    chipBg: string;
    rowHover: string;
    inputBg: string;
    focusBorder: string;
    ledColor: string;
    glowColor: string;
    scanlineColor: string;
  }
> = {
  green: {
    label: 'P31 GREEN',
    screenBg: 'bg-[#07110b]',
    panelBg: 'bg-[#0b1911]',
    panelAltBg: 'bg-[#0e2116]',
    border: 'border-emerald-500/30',
    borderStrong: 'border-emerald-400/70',
    text: 'text-emerald-300',
    textBright: 'text-emerald-200',
    textDim: 'text-emerald-500/75',
    accentBg: 'bg-emerald-500',
    accentHoverBg: 'hover:bg-emerald-400',
    accentText: 'text-[#051109]',
    chipBg: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    rowHover: 'hover:bg-emerald-500/10',
    inputBg: 'bg-[#050d08]',
    focusBorder: 'focus:border-emerald-400',
    ledColor: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
    glowColor: '0 0 10px rgba(52, 211, 153, 0.45)',
    scanlineColor: 'rgba(16, 185, 129, 0.055)',
  },
  amber: {
    label: 'P3 AMBER',
    screenBg: 'bg-[#120d06]',
    panelBg: 'bg-[#1a1309]',
    panelAltBg: 'bg-[#23190c]',
    border: 'border-amber-500/30',
    borderStrong: 'border-amber-400/70',
    text: 'text-amber-300',
    textBright: 'text-amber-200',
    textDim: 'text-amber-500/75',
    accentBg: 'bg-amber-400',
    accentHoverBg: 'hover:bg-amber-300',
    accentText: 'text-[#140d04]',
    chipBg: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    rowHover: 'hover:bg-amber-500/10',
    inputBg: 'bg-[#0c0904]',
    focusBorder: 'focus:border-amber-400',
    ledColor: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
    glowColor: '0 0 10px rgba(251, 191, 36, 0.45)',
    scanlineColor: 'rgba(245, 158, 11, 0.055)',
  },
};

export const PROGRAM_STATUS_BADGE: Record<ProgramStatus, string> = {
  개발예정: 'bg-slate-800/80 text-slate-300 border-slate-600/60',
  개발중: 'bg-sky-950/90 text-sky-300 border-sky-500/50',
  운영중: 'bg-emerald-950/90 text-emerald-300 border-emerald-500/60',
  일시중지: 'bg-amber-950/90 text-amber-300 border-amber-500/50',
  보관: 'bg-indigo-950/90 text-indigo-300 border-indigo-500/50',
  폐기: 'bg-rose-950/90 text-rose-300 border-rose-500/50',
};

export const RUN_STATUS_BADGE: Record<RunStatus, string> = {
  성공: 'bg-emerald-950/90 text-emerald-300 border-emerald-500/60',
  부분성공: 'bg-amber-950/90 text-amber-300 border-amber-500/60',
  실패: 'bg-rose-950/90 text-rose-300 border-rose-500/60',
  중단: 'bg-slate-800/90 text-slate-300 border-slate-500/60',
};

/** 상대 경로 정규화 (\ -> /, 앞뒤 슬래시·중복 슬래시·./ 제거) */
export function normalizeCodeFilePath(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg !== '' && seg !== '.')
    .join('/');
}

/** 상대 경로를 디렉터리와 파일명으로 분리 (예: 'core/config.py' -> { dirPath: 'core', baseName: 'config.py' }) */
export function splitCodeFilePath(rawPath: string): {
  dirPath: string;
  baseName: string;
} {
  const normalized = normalizeCodeFilePath(rawPath);
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) {
    return { dirPath: '', baseName: normalized };
  }
  return {
    dirPath: normalized.slice(0, lastSlash),
    baseName: normalized.slice(lastSlash + 1),
  };
}

/** 디렉터리 + 파일명 결합 후 정규화 */
export function joinCodeFilePath(dirPath: string, fileName: string): string {
  const cleanDir = normalizeCodeFilePath(dirPath);
  const cleanFile = normalizeCodeFilePath(fileName);
  if (!cleanFile) return '';
  return cleanDir ? `${cleanDir}/${cleanFile}` : cleanFile;
}

/** 파일 확장자 기반 코드 언어 자동 추론 */
export function detectLanguageFromFileName(
  fileName: string,
  fallback: CodeLanguage = '기타'
): CodeLanguage {
  const { baseName } = splitCodeFilePath(fileName);
  const lower = baseName.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';

  switch (ext) {
    case '.py':
    case '.pyw':
    case '.pyi':
      return 'Python';
    case '.js':
    case '.jsx':
    case '.mjs':
    case '.cjs':
      return 'JavaScript';
    case '.ts':
    case '.tsx':
    case '.mts':
    case '.cts':
      return 'TypeScript';
    case '.sql':
      return 'SQL';
    case '.c':
    case '.h':
      return 'C';
    case '.cpp':
    case '.cc':
    case '.cxx':
    case '.hpp':
    case '.hh':
      return 'C++';
    case '.java':
      return 'Java';
    case '.sh':
    case '.bash':
    case '.zsh':
      return 'Shell/Bash';
    case '.ps1':
    case '.psm1':
    case '.psd1':
      return 'PowerShell';
    case '.html':
    case '.htm':
    case '.css':
    case '.scss':
    case '.sass':
    case '.less':
    case '.xml':
    case '.svg':
      return 'HTML/CSS';
    case '.json':
    case '.jsonc':
    case '.yml':
    case '.yaml':
    case '.toml':
      return 'JSON/YAML';
    default:
      return fallback;
  }
}

/** DB 언어 라벨 -> highlight.js 언어 ID 매핑 */
export function mapToHljsLanguage(
  lang: CodeLanguage,
  sourceCode: string
): string | null {
  switch (lang) {
    case 'Python':
      return 'python';
    case 'JavaScript':
      return 'javascript';
    case 'TypeScript':
      return 'typescript';
    case 'SQL':
      return 'sql';
    case 'C':
      return 'c';
    case 'C++':
      return 'cpp';
    case 'Java':
      return 'java';
    case 'Shell/Bash':
      return 'bash';
    case 'PowerShell':
      return 'powershell';
    case 'HTML/CSS': {
      const trimmed = sourceCode.trim();
      if (trimmed.startsWith('<')) return 'xml';
      return 'css';
    }
    case 'JSON/YAML': {
      const trimmed = sourceCode.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
      return 'yaml';
    }
    default:
      return null;
  }
}

/** 버전 문자열 패치 자동 증가 제안 (예: v1.0.0 -> v1.0.1) */
export function suggestNextVersion(currentVersion: string): string {
  const match = currentVersion.trim().match(/^(.*?)(\d+)$/);
  if (!match) return `${currentVersion.trim()}-next`;
  const prefix = match[1];
  const nextNum = parseInt(match[2], 10) + 1;
  return `${prefix}${nextNum}`;
}

/** 기존 버전 목록과 중복되지 않는 다음 버전 계산 */
export function suggestUniqueNextVersion(
  baseVersion: string,
  existingVersions: string[]
): string {
  const used = new Set(existingVersions.map((v) => v.trim()));
  let candidate = suggestNextVersion(baseVersion);
  let guard = 0;
  while (used.has(candidate) && guard < 200) {
    candidate = suggestNextVersion(candidate);
    guard += 1;
  }
  return candidate;
}

/** 4자리 연도 입력 보정 (YYYY-MM-DD) */
export function sanitizeFourDigitDate(raw: string): string {
  if (!raw) return '';
  const parts = raw.split('-');
  if (parts[0] && parts[0].length > 4) {
    parts[0] = parts[0].slice(0, 4);
  }
  return parts.join('-');
}

/** 4자리 연도 입력 보정 (datetime-local: YYYY-MM-DDTHH:mm) */
export function sanitizeFourDigitDateTime(raw: string): string {
  if (!raw) return '';
  const [datePart, timePart] = raw.split('T');
  const cleanDate = sanitizeFourDigitDate(datePart || '');
  return timePart !== undefined ? `${cleanDate}T${timePart}` : cleanDate;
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

/** datetime-local 문자열의 4자리 연도 유효성 검증 */
export function isValidFourDigitDateTime(value: string): boolean {
  if (!value) return false;
  const datePart = value.split('T')[0] || '';
  if (!isValidFourDigitDate(datePart)) return false;
  return !Number.isNaN(new Date(value).getTime());
}

/** ISO TIMESTAMPTZ -> KST 문자열 (YYYY-MM-DD HH:mm:ss) */
export function formatKstDateTime(
  iso: string | null,
  withSeconds = false
): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  if (!withSeconds) return `${y}-${m}-${day} ${hh}:${mm}`;
  const ss = String(kst.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
}

/** ISO -> datetime-local input value (브라우저 로컬 KST 기준 YYYY-MM-DDTHH:mm) */
export function toDateTimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

/** 소요 시간(초) 포맷 */
export function formatDurationSec(sec: number | null): string {
  if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '-';
  const s = Number(sec);
  if (s < 60) return `${Number.isInteger(s) ? s : s.toFixed(1)}s`;
  const mins = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${mins}m ${rem}s`;
}

/** 안전한 Soft Delete 타임스탬프 (deleted_at >= created_at 보장) */
export function makeSafeDeletedAt(createdAt: string): string {
  return new Date(
    Math.max(Date.now(), new Date(createdAt).getTime() + 1000)
  ).toISOString();
}

export function normalizeProgramSummaryRow(
  raw: Record<string, unknown>,
  extraDocs?: { description: string | null; usage_guide: string | null }
): ProgramSummaryItem {
  return {
    ...(raw as unknown as ProgramSummaryItem),
    tech_stack: Array.isArray(raw.tech_stack) ? (raw.tech_stack as string[]) : [],
    env_var_keys: Array.isArray(raw.env_var_keys)
      ? (raw.env_var_keys as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    is_favorite: Boolean(raw.is_favorite),
    latest_file_count: Number(raw.latest_file_count) || 0,
    total_line_count: Number(raw.total_line_count) || 0,
    total_run_count: Number(raw.total_run_count) || 0,
    success_run_count: Number(raw.success_run_count) || 0,
    description:
      extraDocs !== undefined
        ? extraDocs.description
        : typeof raw.description === 'string'
        ? raw.description
        : null,
    usage_guide:
      extraDocs !== undefined
        ? extraDocs.usage_guide
        : typeof raw.usage_guide === 'string'
        ? raw.usage_guide
        : null,
  };
}

export function normalizeProgramCodeRow(
  raw: Record<string, unknown>
): ProgramCodeItem {
  return {
    ...(raw as unknown as ProgramCodeItem),
    is_entry_file: Boolean(raw.is_entry_file),
    is_latest: Boolean(raw.is_latest),
    line_count: Math.max(1, Number(raw.line_count) || 1),
  };
}

export function normalizeProgramRunLogRow(
  raw: Record<string, unknown>
): ProgramRunLogItem {
  return {
    ...(raw as unknown as ProgramRunLogItem),
    duration_sec:
      raw.duration_sec !== null && raw.duration_sec !== undefined
        ? Number(raw.duration_sec)
        : null,
    processed_count:
      raw.processed_count !== null && raw.processed_count !== undefined
        ? Number(raw.processed_count)
        : null,
  };
}