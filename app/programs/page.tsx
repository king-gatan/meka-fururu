'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Terminal,
  Plus,
  Search,
  Star,
  Pencil,
  Loader2,
  AlertCircle,
  Monitor,
  FolderKanban,
  FolderInput,
  List,
  Layers,
  ChevronDown,
  ChevronRight,
  FileCode2,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import ProgramFormModal from '@/components/programs/ProgramFormModal';
import ProgramFolderImportModal from '@/components/programs/ProgramFolderImportModal';
import ProgramDetailModal, {
  type ProgramDetailTab,
} from '@/components/programs/ProgramDetailModal';
import {
  type CrtTheme,
  type ProjectOption,
  type ProgramSummaryItem,
  type ProgramType,
  type ProgramStatus,
  type ProgramLanguage,
  CRT_THEME_STYLES,
  PROGRAM_TYPES,
  PROGRAM_STATUSES,
  PROGRAM_LANGUAGES,
  PROGRAM_STATUS_BADGE,
  RUN_STATUS_BADGE,
  formatKstDateTime,
  normalizeProgramSummaryRow,
} from '@/lib/programTypes';

const CRT_STORAGE_KEY = 'meka_programs_crt_theme';

type ProgramViewMode = 'list' | 'project';

type ProjectProgramGroup = {
  key: string;
  projectId: string | null;
  projectName: string;
  projectStatus: string | null;
  programs: ProgramSummaryItem[];
  totalFiles: number;
  totalLines: number;
};

export default function ProgramsPage() {
  const [crtTheme, setCrtTheme] = useState<CrtTheme>('green');
  const [viewMode, setViewMode] = useState<ProgramViewMode>('list');
  const [collapsedProjectKeys, setCollapsedProjectKeys] = useState<Set<string>>(
    () => new Set()
  );

  const [programs, setPrograms] = useState<ProgramSummaryItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 & 검색
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<ProgramType | 'ALL'>('ALL');
  const [langFilter, setLangFilter] = useState<ProgramLanguage | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ProgramStatus | 'ALL'>('ALL');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [searchInput, setSearchInput] = useState('');

  // 모달 상태
  const [detailProgramId, setDetailProgramId] = useState<string | null>(null);
  const [detailInitialTab, setDetailInitialTab] =
    useState<ProgramDetailTab>('info');
  const [formOpen, setFormOpen] = useState(false);
  const [folderImportOpen, setFolderImportOpen] = useState(false);
  const [editingProgram, setEditingProgram] =
    useState<ProgramSummaryItem | null>(null);

  const t = CRT_THEME_STYLES[crtTheme];

  // 저장된 CRT 테마 복원
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CRT_STORAGE_KEY);
      if (saved === 'green' || saved === 'amber') {
        setCrtTheme(saved);
      }
    } catch {
      // localStorage 미허용 시 무시
    }
  }, []);

  const handleSwitchCrt = (next: CrtTheme) => {
    setCrtTheme(next);
    try {
      window.localStorage.setItem(CRT_STORAGE_KEY, next);
    } catch {
      // 무시
    }
  };

  // v_program_summary + programs(description, usage_guide) + 활성 projects 동시 로드
  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [summaryRes, docsRes, projRes] = await Promise.all([
      supabase
        .from('v_program_summary')
        .select('*')
        .order('is_favorite', { ascending: false })
        .order('updated_at', { ascending: false }),
      supabase
        .from('programs')
        .select('id, description, usage_guide')
        .is('deleted_at', null),
      supabase
        .from('projects')
        .select('id, name, status')
        .is('deleted_at', null)
        .order('is_pinned', { ascending: false })
        .order('name', { ascending: true }),
    ]);

    if (summaryRes.error) {
      setErrorMsg(`프로그램 목록 조회 실패: ${summaryRes.error.message}`);
    } else {
      const docsMap = new Map<
        string,
        { description: string | null; usage_guide: string | null }
      >();
      if (!docsRes.error && docsRes.data) {
        docsRes.data.forEach((d) => {
          docsMap.set(d.id as string, {
            description: (d.description as string | null) ?? null,
            usage_guide: (d.usage_guide as string | null) ?? null,
          });
        });
      }

      setPrograms(
        (summaryRes.data || []).map((row) =>
          normalizeProgramSummaryRow(
            row as Record<string, unknown>,
            docsMap.get(row.id as string)
          )
        )
      );
    }

    if (!projRes.error && projRes.data) {
      setProjects(projRes.data as ProjectOption[]);
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // 원클릭 상단 고정 토글
  const handleToggleFavorite = async (program: ProgramSummaryItem) => {
    const nextFav = !program.is_favorite;
    const { error } = await supabase
      .from('programs')
      .update({ is_favorite: nextFav })
      .eq('id', program.id);

    if (error) {
      setErrorMsg(`고정 상태 변경 실패: ${error.message}`);
      return;
    }

    setPrograms((prev) =>
      prev.map((p) => (p.id === program.id ? { ...p, is_favorite: nextFav } : p))
    );
    setToastMsg(
      nextFav
        ? `[PIN] "${program.name}" 상단 고정 완료`
        : `[UNPIN] "${program.name}" 상단 고정 해제`
    );
  };

  const openProgramDetail = (
    programId: string,
    tab: ProgramDetailTab = 'info'
  ) => {
    setDetailInitialTab(tab);
    setDetailProgramId(programId);
  };

  // 상단 CLI 요약 지표
  const summaryStats = useMemo(() => {
    let activeCount = 0;
    let totalFiles = 0;
    let totalLines = 0;
    let totalRuns = 0;

    programs.forEach((p) => {
      if (p.status === '운영중' || p.status === '개발중') activeCount += 1;
      totalFiles += p.latest_file_count;
      totalLines += p.total_line_count;
      totalRuns += p.total_run_count;
    });

    return { activeCount, totalFiles, totalLines, totalRuns };
  }, [programs]);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  // 필터링
  const filteredPrograms = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return programs.filter((p) => {
      if (projectFilter === '__UNLINKED__') {
        if (p.project_id !== null) return false;
      } else if (projectFilter !== 'ALL' && p.project_id !== projectFilter) {
        return false;
      }
      if (typeFilter !== 'ALL' && p.program_type !== typeFilter) return false;
      if (langFilter !== 'ALL' && p.primary_language !== langFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (favoriteOnly && !p.is_favorite) return false;
      if (!q) return true;

      const pool = [
        p.name,
        p.summary || '',
        p.program_type,
        p.primary_language,
        p.execution_type,
        p.linked_project_name || '',
        p.host_environment || '',
        p.runtime_env || '',
        p.entry_point || '',
        p.description || '',
        ...p.tech_stack,
        ...p.tags,
      ];
      return pool.some((txt) => txt.toLowerCase().includes(q));
    });
  }, [
    programs,
    projectFilter,
    typeFilter,
    langFilter,
    statusFilter,
    favoriteOnly,
    searchInput,
  ]);

  // 프로젝트별 그룹핑 (BY PROJECT 뷰용)
  const groupedByProject = useMemo<ProjectProgramGroup[]>(() => {
    const map = new Map<string, ProgramSummaryItem[]>();

    filteredPrograms.forEach((prog) => {
      const key = prog.project_id || '__UNLINKED__';
      const list = map.get(key) || [];
      list.push(prog);
      map.set(key, list);
    });

    const projectOrderMap = new Map(projects.map((p, idx) => [p.id, idx]));

    return Array.from(map.entries())
      .map(([key, list]) => {
        const isUnlinked = key === '__UNLINKED__';
        const projMeta = isUnlinked ? null : projectMap.get(key) || null;
        const fallbackName = list[0]?.linked_project_name || '알 수 없는 프로젝트';
        const totalFiles = list.reduce((s, p) => s + p.latest_file_count, 0);
        const totalLines = list.reduce((s, p) => s + p.total_line_count, 0);

        return {
          key,
          projectId: isUnlinked ? null : key,
          projectName: isUnlinked
            ? 'STANDALONE // 미연결 단독 프로그램'
            : projMeta?.name || fallbackName,
          projectStatus: projMeta?.status || null,
          programs: list,
          totalFiles,
          totalLines,
        };
      })
      .sort((a, b) => {
        if (a.projectId === null && b.projectId !== null) return 1;
        if (a.projectId !== null && b.projectId === null) return -1;
        const oa =
          a.projectId !== null ? (projectOrderMap.get(a.projectId) ?? 9999) : 9999;
        const ob =
          b.projectId !== null ? (projectOrderMap.get(b.projectId) ?? 9999) : 9999;
        if (oa !== ob) return oa - ob;
        return a.projectName.localeCompare(b.projectName);
      });
  }, [filteredPrograms, projects, projectMap]);

  const toggleProjectGroup = (key: string) => {
    setCollapsedProjectKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const activeDetailProgram = useMemo(
    () => programs.find((p) => p.id === detailProgramId) || null,
    [programs, detailProgramId]
  );

  // 공용 프로그램 테이블 렌더러 (LIST 뷰 및 BY PROJECT 그룹 내부 겸용)
  const renderProgramRows = (
    rows: ProgramSummaryItem[],
    hideProjectBadge = false
  ) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse min-w-[940px] text-xs">
        <thead>
          <tr
            className={`${t.panelAltBg} border-b ${t.borderStrong} ${t.textBright} tracking-wider`}
          >
            <th className="py-3 px-2.5 w-10 text-center">PIN</th>
            <th className="py-3 px-3 text-left">PROGRAM / SUMMARY</th>
            <th className="py-3 px-2.5 w-36 text-center">TYPE / LANG</th>
            <th className="py-3 px-2.5 w-36 text-center">EXECUTION</th>
            <th className="py-3 px-2.5 w-28 text-center">CODE</th>
            <th className="py-3 px-2.5 w-36 text-center">LAST_RUN</th>
            <th className="py-3 px-2.5 w-24 text-center">STATUS</th>
            <th className="py-3 px-2.5 w-14 text-center">EDIT</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-white/5">
          {rows.map((prog) => (
            <tr
              key={prog.id}
              onClick={() => openProgramDetail(prog.id, 'info')}
              className={`cursor-pointer transition-colors ${t.rowHover}`}
            >
              {/* PIN */}
              <td
                className="py-3 px-2.5 text-center"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => handleToggleFavorite(prog)}
                  className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                    prog.is_favorite ? t.textBright : 'opacity-25'
                  }`}
                  title="상단 고정 토글"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      prog.is_favorite ? 'fill-current' : ''
                    }`}
                  />
                </button>
              </td>

              {/* PROGRAM / SUMMARY / TECH_STACK */}
              <td className="py-3 px-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-sm font-black ${
                      prog.status === '폐기' ? 'line-through opacity-50' : ''
                    } ${t.textBright}`}
                  >
                    {prog.name}
                  </span>
                  {!hideProjectBadge && prog.linked_project_name && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-500/40 text-sky-300 text-[10px] font-bold">
                      <FolderKanban className="w-2.5 h-2.5" />
                      {prog.linked_project_name}
                    </span>
                  )}
                </div>

                {prog.summary?.trim() && (
                  <p
                    className={`mt-0.5 text-[11px] ${t.text} opacity-80 line-clamp-1`}
                  >
                    {prog.summary}
                  </p>
                )}

                {(prog.tech_stack.length > 0 || prog.tags.length > 0) && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {prog.tech_stack.slice(0, 4).map((tech) => (
                      <span
                        key={tech}
                        className={`text-[10px] px-1.5 py-0.5 rounded border ${t.chipBg}`}
                      >
                        {tech}
                      </span>
                    ))}
                    {prog.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className={`text-[10px] px-1.5 py-0.5 rounded bg-white/5 ${t.textDim}`}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </td>

              {/* TYPE / LANG */}
              <td className="py-3 px-2.5 text-center whitespace-nowrap">
                <div className={`font-bold ${t.textBright}`}>
                  {prog.primary_language}
                </div>
                <div className={`text-[10px] ${t.textDim} mt-0.5`}>
                  {prog.program_type}
                </div>
              </td>

              {/* EXECUTION */}
              <td className="py-3 px-2.5 text-center whitespace-nowrap">
                <div className={`font-bold ${t.text}`}>{prog.execution_type}</div>
                {prog.schedule_expr && (
                  <div
                    className={`text-[10px] ${t.textDim} truncate max-w-[130px] mx-auto mt-0.5`}
                    title={prog.schedule_expr}
                  >
                    {prog.schedule_expr}
                  </div>
                )}
              </td>

              {/* CODE STATS (클릭 시 02 SOURCE CODE 탭으로 직행) */}
              <td
                className="py-3 px-2.5 text-center whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => openProgramDetail(prog.id, 'code')}
                  className={`inline-flex flex-col items-center px-2 py-1 rounded border border-transparent hover:${t.border} hover:bg-white/10 transition-colors cursor-pointer`}
                  title="클릭하여 소스 코드 탐색기 바로 열기"
                >
                  {prog.latest_file_count > 0 ? (
                    <>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${t.textBright}`}
                      >
                        <FileCode2 className="w-3 h-3" />
                        {prog.latest_file_count} files
                      </span>
                      <span className={`text-[10px] ${t.textDim}`}>
                        {prog.total_line_count.toLocaleString('ko-KR')}L
                      </span>
                    </>
                  ) : (
                    <span
                      className={`text-[10px] ${t.textDim} opacity-60 hover:opacity-100`}
                    >
                      + CODE
                    </span>
                  )}
                </button>
              </td>

              {/* LAST RUN */}
              <td className="py-3 px-2.5 text-center whitespace-nowrap">
                {prog.last_run_at && prog.last_run_status ? (
                  <div className="space-y-0.5">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                        RUN_STATUS_BADGE[prog.last_run_status]
                      }`}
                    >
                      {prog.last_run_status}
                    </span>
                    <div className={`text-[10px] ${t.textDim}`}>
                      {formatKstDateTime(prog.last_run_at)}
                    </div>
                  </div>
                ) : (
                  <span className="opacity-30">NO_RUNS</span>
                )}
              </td>

              {/* STATUS */}
              <td className="py-3 px-2.5 text-center whitespace-nowrap">
                <span
                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${
                    PROGRAM_STATUS_BADGE[prog.status]
                  }`}
                >
                  {prog.status}
                </span>
              </td>

              {/* EDIT */}
              <td
                className="py-3 px-2.5 text-center"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    setEditingProgram(prog);
                    setFormOpen(true);
                  }}
                  className={`p-1.5 rounded border ${t.border} hover:bg-white/10 ${t.text} cursor-pointer`}
                  title="메타데이터 편집"
                  aria-label={`${prog.name} 편집`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <main className="min-h-screen bg-[#15181c] px-3 sm:px-6 py-5 sm:py-7 font-mono">
      {/* CRT 모니터 외곽 베젤 */}
      <div className="max-w-[1320px] mx-auto rounded-2xl bg-[#1f2329] p-2.5 sm:p-4 border-2 border-[#343a44] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        {/* 상단 하드웨어 모니터 바: 허브 링크 + [CRT: GREEN / AMBER] 토글 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 px-1">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> MEKA-FURURU
            </Link>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <span className={`w-2 h-2 rounded-full ${t.ledColor}`} />
              CRT-TERM // {t.label}
            </span>
          </div>

          {/* [CRT: GREEN / AMBER] 전환 스위치 */}
          <div className="flex items-center gap-2">
            <Monitor className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-[11px] font-bold text-slate-400">CRT:</span>
            <div className="inline-flex rounded-lg border border-slate-600 bg-[#111418] p-0.5 text-[11px] font-black">
              <button
                type="button"
                onClick={() => handleSwitchCrt('green')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                  crtTheme === 'green'
                    ? 'bg-emerald-500 text-[#041208] shadow-[0_0_10px_rgba(16,185,129,0.5)]'
                    : 'text-emerald-500/70 hover:text-emerald-300'
                }`}
              >
                GREEN
              </button>
              <button
                type="button"
                onClick={() => handleSwitchCrt('amber')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                  crtTheme === 'amber'
                    ? 'bg-amber-400 text-[#140d04] shadow-[0_0_10px_rgba(251,191,36,0.5)]'
                    : 'text-amber-500/70 hover:text-amber-300'
                }`}
              >
                AMBER
              </button>
            </div>
          </div>
        </div>

        {/* CRT 스크린 내부 */}
        <div
          className={`relative ${t.screenBg} border-2 ${t.borderStrong} rounded-xl overflow-hidden shadow-[inset_0_0_50px_rgba(0,0,0,0.75)]`}
        >
          {/* 은은한 CRT 스캔라인 오버레이 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, ${t.scanlineColor} 2px, ${t.scanlineColor} 4px)`,
            }}
          />

          <div className="relative z-20 p-4 sm:p-6 space-y-5">
            {/* CLI 프롬프트 헤더 + 뷰 전환 + [IMPORT FOLDER] + [NEW PROGRAM] */}
            <header
              className={`flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b ${t.border}`}
            >
              <div>
                <div className={`text-[11px] font-bold ${t.textDim}`}>
                  root@meka-fururu:~/programs$ ls -la{' '}
                  {viewMode === 'project' ? '--group-by-project' : '--inventory'}
                </div>
                <div className="flex items-center gap-2.5 mt-1">
                  <Terminal className={`w-6 h-6 ${t.textBright}`} />
                  <h1
                    className={`text-2xl sm:text-3xl font-black tracking-tight ${t.textBright}`}
                    style={{ textShadow: t.glowColor }}
                  >
                    PROGRAM MANAGER
                  </h1>
                  <span
                    className={`inline-block w-2.5 h-6 ${t.accentBg} animate-pulse`}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* LIST / BY PROJECT 뷰 전환 */}
                <div
                  className={`inline-flex rounded-lg border ${t.border} ${t.inputBg} p-0.5 text-xs font-bold`}
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                      viewMode === 'list'
                        ? `${t.accentBg} ${t.accentText} font-black`
                        : `${t.textDim} hover:bg-white/5`
                    }`}
                  >
                    <List className="w-3.5 h-3.5" /> LIST
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('project')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                      viewMode === 'project'
                        ? `${t.accentBg} ${t.accentText} font-black`
                        : `${t.textDim} hover:bg-white/5`
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" /> BY PROJECT
                  </button>
                </div>

                {/* 원스톱 로컬 폴더 임포트 */}
                <button
                  type="button"
                  onClick={() => setFolderImportOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg border ${t.borderStrong} ${t.textBright} hover:bg-white/10 shadow-sm cursor-pointer transition-colors`}
                  title="로컬 프로젝트 폴더를 선택해 새 프로그램과 디렉터리 트리를 한 번에 등록"
                >
                  <FolderInput className="w-4 h-4" /> IMPORT FOLDER
                </button>

                {/* 수동 새 프로그램 등록 */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingProgram(null);
                    setFormOpen(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-lg ${t.accentBg} ${t.accentHoverBg} ${t.accentText} shadow-sm cursor-pointer transition-colors`}
                >
                  <Plus className="w-4 h-4" /> NEW PROGRAM
                </button>
              </div>
            </header>

            {/* CLI 요약 메트릭 4종 */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className={`${t.panelBg} border ${t.border} rounded-lg p-3`}>
                <div className={`text-[10px] font-bold ${t.textDim}`}>
                  [TOTAL_PROGRAMS]
                </div>
                <div className={`text-xl font-black mt-0.5 ${t.textBright}`}>
                  {programs.length}
                </div>
              </div>

              <div className={`${t.panelBg} border ${t.border} rounded-lg p-3`}>
                <div className={`text-[10px] font-bold ${t.textDim}`}>
                  [ACTIVE / DEV]
                </div>
                <div className={`text-xl font-black mt-0.5 ${t.textBright}`}>
                  {summaryStats.activeCount}
                </div>
              </div>

              <div className={`${t.panelBg} border ${t.border} rounded-lg p-3`}>
                <div className={`text-[10px] font-bold ${t.textDim}`}>
                  [CODEBASE_LOC]
                </div>
                <div className={`text-xl font-black mt-0.5 ${t.textBright}`}>
                  {summaryStats.totalLines.toLocaleString('ko-KR')}L
                  <span className={`text-xs font-bold ml-1.5 ${t.textDim}`}>
                    ({summaryStats.totalFiles} files)
                  </span>
                </div>
              </div>

              <div className={`${t.panelBg} border ${t.border} rounded-lg p-3`}>
                <div className={`text-[10px] font-bold ${t.textDim}`}>
                  [EXECUTION_LOGS]
                </div>
                <div className={`text-xl font-black mt-0.5 ${t.textBright}`}>
                  {summaryStats.totalRuns.toLocaleString('ko-KR')} runs
                </div>
              </div>
            </section>

            {/* CLI 필터 & 검색 명령줄 */}
            <div
              className={`${t.panelBg} border ${t.border} rounded-lg p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5`}
            >
              <div className="flex flex-wrap items-center gap-2">
                {/* PROJECT 필터 */}
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className={`${t.inputBg} border ${t.border} rounded-lg px-2.5 py-1.5 text-xs font-bold ${t.textBright} cursor-pointer max-w-[200px]`}
                >
                  <option value="ALL">PROJECT: ALL</option>
                  {projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      [{proj.status}] {proj.name}
                    </option>
                  ))}
                  <option value="__UNLINKED__">미연결 (단독 프로그램)</option>
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as ProgramType | 'ALL')
                  }
                  className={`${t.inputBg} border ${t.border} rounded-lg px-2.5 py-1.5 text-xs font-bold ${t.textBright} cursor-pointer`}
                >
                  <option value="ALL">TYPE: ALL</option>
                  {PROGRAM_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>

                <select
                  value={langFilter}
                  onChange={(e) =>
                    setLangFilter(e.target.value as ProgramLanguage | 'ALL')
                  }
                  className={`${t.inputBg} border ${t.border} rounded-lg px-2.5 py-1.5 text-xs font-bold ${t.textBright} cursor-pointer`}
                >
                  <option value="ALL">LANG: ALL</option>
                  {PROGRAM_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as ProgramStatus | 'ALL')
                  }
                  className={`${t.inputBg} border ${t.border} rounded-lg px-2.5 py-1.5 text-xs font-bold ${t.textBright} cursor-pointer`}
                >
                  <option value="ALL">STATUS: ALL</option>
                  {PROGRAM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setFavoriteOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                    favoriteOnly
                      ? `${t.accentBg} ${t.accentText} border-transparent`
                      : `${t.inputBg} ${t.border} ${t.textDim} hover:bg-white/5`
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${favoriteOnly ? 'fill-current' : ''}`}
                  />
                  PINNED
                </button>
              </div>

              <div className="relative flex-1 lg:max-w-xs">
                <Search
                  className={`w-3.5 h-3.5 ${t.textDim} absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`}
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="grep: 이름, 스택, 경로, 태그..."
                  className={`w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded-lg pl-8 pr-7 py-1.5 text-xs ${t.textBright} outline-none placeholder:opacity-40`}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 ${t.textDim} hover:opacity-100 cursor-pointer`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 에러 / 토스트 터미널 출력 */}
            {errorMsg && (
              <div className="flex items-center gap-2 bg-rose-950/90 border border-rose-500/60 text-rose-300 text-xs font-bold px-4 py-2.5 rounded-lg">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>[ERR] {errorMsg}</span>
              </div>
            )}

            {toastMsg && !errorMsg && (
              <div
                className={`flex items-center justify-between ${t.panelAltBg} border ${t.borderStrong} ${t.textBright} text-xs font-bold px-4 py-2 rounded-lg`}
              >
                <span>{toastMsg}</span>
                <button
                  type="button"
                  onClick={() => setToastMsg('')}
                  className="cursor-pointer opacity-60 hover:opacity-100 ml-3 shrink-0"
                >
                  [X]
                </button>
              </div>
            )}

            {/* 메인 콘텐츠: 로딩 / 빈 상태 / LIST 뷰 / BY PROJECT 뷰 */}
            {isLoading ? (
              <section
                className={`${t.panelBg} border ${t.border} rounded-xl py-16 text-center text-xs font-bold ${t.textBright}`}
              >
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> SCANNING PROGRAM
                  INVENTORY...
                </span>
              </section>
            ) : filteredPrograms.length === 0 ? (
              <section
                className={`${t.panelBg} border ${t.border} rounded-xl py-16 px-4 text-center space-y-3`}
              >
                <p className={`text-xs font-bold ${t.textDim}`}>
                  {programs.length === 0
                    ? '등록된 프로그램이 없습니다. 로컬 폴더를 통째로 올리거나 새 프로그램을 직접 등록해 보세요.'
                    : '현재 필터/검색 조건에 일치하는 프로그램이 없습니다.'}
                </p>
                {programs.length === 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFolderImportOpen(true)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border ${t.borderStrong} ${t.textBright} hover:bg-white/10 text-xs font-bold cursor-pointer`}
                    >
                      <FolderInput className="w-4 h-4" /> 로컬 폴더로 바로 등록
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProgram(null);
                        setFormOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg ${t.accentBg} ${t.accentHoverBg} ${t.accentText} text-xs font-black cursor-pointer`}
                    >
                      <Plus className="w-4 h-4" /> 수동으로 새 프로그램 등록
                    </button>
                  </div>
                )}
              </section>
            ) : viewMode === 'list' ? (
              <section
                className={`${t.panelBg} border ${t.border} rounded-xl overflow-hidden`}
              >
                {renderProgramRows(filteredPrograms, false)}
              </section>
            ) : (
              <div className="space-y-4">
                {groupedByProject.map((group) => {
                  const isCollapsed = collapsedProjectKeys.has(group.key);
                  return (
                    <section
                      key={group.key}
                      className={`${t.panelBg} border ${t.border} rounded-xl overflow-hidden`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleProjectGroup(group.key)}
                        className={`w-full ${t.panelAltBg} ${
                          isCollapsed ? '' : `border-b ${t.borderStrong}`
                        } px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer hover:brightness-110 transition-all`}
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {isCollapsed ? (
                            <ChevronRight
                              className={`w-4 h-4 shrink-0 ${t.textBright}`}
                            />
                          ) : (
                            <ChevronDown
                              className={`w-4 h-4 shrink-0 ${t.textBright}`}
                            />
                          )}
                          <FolderKanban
                            className={`w-4 h-4 shrink-0 ${
                              group.projectId ? 'text-sky-300' : t.textDim
                            }`}
                          />
                          <span
                            className={`text-sm font-black ${
                              group.projectId ? t.textBright : t.textDim
                            }`}
                          >
                            {group.projectName}
                          </span>
                          {group.projectStatus && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-950/90 border border-sky-500/50 text-sky-300">
                              {group.projectStatus}
                            </span>
                          )}
                        </div>

                        <div
                          className={`flex items-center gap-3 text-[11px] ${t.textDim}`}
                        >
                          <span>
                            PROGRAMS:{' '}
                            <strong className={t.textBright}>
                              {group.programs.length}
                            </strong>
                          </span>
                          <span>
                            CODE:{' '}
                            <strong className={t.textBright}>
                              {group.totalFiles} files /{' '}
                              {group.totalLines.toLocaleString('ko-KR')}L
                            </strong>
                          </span>
                        </div>
                      </button>

                      {!isCollapsed && renderProgramRows(group.programs, true)}
                    </section>
                  );
                })}
              </div>
            )}

            {/* 하단 터미널 상태 줄 */}
            <footer
              className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${t.textDim} pt-1`}
            >
              <span>
                DISPLAYING {filteredPrograms.length} / {programs.length} PROGRAMS
              </span>
              <span>
                TIP: 신규 프로젝트 폴더는 [IMPORT FOLDER]로 한 번에 올리고, 기존 프로그램 업데이트는 상세 창의 [SYNC FOLDER]를 이용하세요.
              </span>
            </footer>
          </div>
        </div>
      </div>

      {/* 1. 3탭 터미널 상세 모달 */}
      {activeDetailProgram && (
        <ProgramDetailModal
          crtTheme={crtTheme}
          program={activeDetailProgram}
          initialTab={detailInitialTab}
          onClose={() => setDetailProgramId(null)}
          onEditProgram={(target) => {
            setDetailProgramId(null);
            setEditingProgram(target);
            setFormOpen(true);
          }}
          onToggleFavorite={handleToggleFavorite}
          onProgramDataChanged={(msg) => {
            setToastMsg(msg);
            fetchAll();
          }}
        />
      )}

      {/* 2. 프로그램 수동 등록 / 편집 / 삭제 모달 */}
      {formOpen && (
        <ProgramFormModal
          crtTheme={crtTheme}
          projects={projects}
          initialProgram={editingProgram}
          onClose={() => {
            setFormOpen(false);
            setEditingProgram(null);
          }}
          onSaved={(savedId, msg) => {
            setFormOpen(false);
            setEditingProgram(null);
            setToastMsg(msg);
            fetchAll();
            if (!editingProgram) {
              openProgramDetail(savedId, 'info');
            }
          }}
          onDeleted={(deletedId, msg) => {
            setFormOpen(false);
            setEditingProgram(null);
            setToastMsg(msg);
            if (detailProgramId === deletedId) setDetailProgramId(null);
            fetchAll();
          }}
        />
      )}

      {/* 3. 로컬 폴더 원스톱 신규 프로그램 등록 모달 */}
      {folderImportOpen && (
        <ProgramFolderImportModal
          crtTheme={crtTheme}
          projects={projects}
          defaultProjectId={
            projectFilter !== 'ALL' && projectFilter !== '__UNLINKED__'
              ? projectFilter
              : ''
          }
          onClose={() => setFolderImportOpen(false)}
          onCreated={(savedId, msg) => {
            setFolderImportOpen(false);
            setToastMsg(msg);
            fetchAll();
            openProgramDetail(savedId, 'code');
          }}
        />
      )}
    </main>
  );
}