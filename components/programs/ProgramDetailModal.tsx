'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  Pencil,
  Terminal,
  FileCode2,
  Activity,
  Info,
  Copy,
  Check,
  ExternalLink,
  FolderKanban,
  KeyRound,
  Tag,
  Loader2,
  Star,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import ProgramCodesSection from '@/components/programs/ProgramCodesSection';
import ProgramRunLogsSection from '@/components/programs/ProgramRunLogsSection';
import {
  type CrtTheme,
  type ProgramSummaryItem,
  type ProgramCodeItem,
  type ProgramRunLogItem,
  CRT_THEME_STYLES,
  PROGRAM_STATUS_BADGE,
  normalizeCodeFilePath,
  formatKstDateTime,
  normalizeProgramCodeRow,
  normalizeProgramRunLogRow,
} from '@/lib/programTypes';

export type ProgramDetailTab = 'info' | 'code' | 'logs';

type Props = {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  initialTab?: ProgramDetailTab;
  onClose: () => void;
  onEditProgram: (program: ProgramSummaryItem) => void;
  onToggleFavorite: (program: ProgramSummaryItem) => void;
  onProgramDataChanged: (msg: string) => void;
};

export default function ProgramDetailModal({
  crtTheme,
  program,
  initialTab = 'info',
  onClose,
  onEditProgram,
  onToggleFavorite,
  onProgramDataChanged,
}: Props) {
  const t = CRT_THEME_STYLES[crtTheme];
  const [activeTab, setActiveTab] = useState<ProgramDetailTab>(initialTab);
  const [codes, setCodes] = useState<ProgramCodeItem[]>([]);
  const [runLogs, setRunLogs] = useState<ProgramRunLogItem[]>([]);
  const [isLoadingSub, setIsLoadingSub] = useState(true);
  const [copiedField, setCopiedField] = useState<'path' | 'cmd' | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [program.id, initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fetchSubRecords = useCallback(async () => {
    setIsLoadingSub(true);

    const [codeRes, logRes] = await Promise.all([
      supabase
        .from('program_codes')
        .select('*')
        .eq('program_id', program.id)
        .is('deleted_at', null)
        .order('is_entry_file', { ascending: false })
        .order('file_name', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('program_run_logs')
        .select('*')
        .eq('program_id', program.id)
        .is('deleted_at', null)
        .order('started_at', { ascending: false }),
    ]);

    if (!codeRes.error) {
      setCodes(
        (codeRes.data || []).map((row) =>
          normalizeProgramCodeRow(row as Record<string, unknown>)
        )
      );
    }

    if (!logRes.error) {
      setRunLogs(
        (logRes.data || []).map((row) =>
          normalizeProgramRunLogRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoadingSub(false);
  }, [program.id]);

  useEffect(() => {
    fetchSubRecords();
  }, [fetchSubRecords]);

  const uniqueFileCount = useMemo(() => {
    if (isLoadingSub) return program.latest_file_count;
    return new Set(
      codes.map((c) => normalizeCodeFilePath(c.file_name)).filter(Boolean)
    ).size;
  }, [isLoadingSub, codes, program.latest_file_count]);

  const handleSubChanged = (msg: string) => {
    fetchSubRecords();
    onProgramDataChanged(msg);
  };

  const handleCopy = async (field: 'path' | 'cmd', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // 클립보드 미허용 시 무시
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${t.screenBg} border-2 ${t.borderStrong} rounded-xl shadow-2xl w-full max-w-[1120px] max-h-[92vh] flex flex-col overflow-hidden font-mono`}
      >
        {/* 터미널 창 상단 헤더 */}
        <div
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-4 shrink-0`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                    PROGRAM_STATUS_BADGE[program.status]
                  }`}
                >
                  {program.status}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${t.chipBg}`}
                >
                  {program.program_type}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${t.chipBg}`}
                >
                  {program.primary_language}
                </span>
                <span className={`text-[10px] font-bold ${t.textDim}`}>
                  [{program.execution_type}]
                </span>
                {program.linked_project_name && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-sky-950/90 border border-sky-500/50 text-sky-300">
                    <FolderKanban className="w-3 h-3" />
                    {program.linked_project_name}
                  </span>
                )}
              </div>

              <h2
                className={`text-lg sm:text-xl font-black ${t.textBright} flex items-center gap-2 truncate`}
                style={{ textShadow: t.glowColor }}
              >
                <Terminal className="w-5 h-5 shrink-0" />
                <span>~/programs/{program.name}</span>
              </h2>

              {program.summary?.trim() && (
                <p className={`mt-1 text-xs ${t.text} opacity-85`}>
                  # {program.summary}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(program)}
                className={`p-1.5 rounded-lg border ${t.border} hover:bg-white/10 ${t.textBright} cursor-pointer`}
                title={program.is_favorite ? '상단 고정 해제' : '핵심 프로그램 상단 고정'}
              >
                <Star
                  className={`w-4 h-4 ${program.is_favorite ? 'fill-current' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => onEditProgram(program)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border ${t.border} hover:bg-white/10 text-xs font-bold ${t.textBright} cursor-pointer`}
              >
                <Pencil className="w-3.5 h-3.5" /> EDIT
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`p-1.5 rounded-lg hover:bg-white/10 ${t.text} cursor-pointer`}
                aria-label="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 3탭 스위처 */}
          <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-white/15 bg-black/35 p-1 gap-1">
              {(
                [
                  { key: 'info', label: '01 INFO·환경', icon: Info, count: null },
                  {
                    key: 'code',
                    label: '02 SOURCE CODE',
                    icon: FileCode2,
                    count: uniqueFileCount,
                  },
                  {
                    key: 'logs',
                    label: '03 RUN LOGS',
                    icon: Activity,
                    count: runLogs.length,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? `${t.accentBg} ${t.accentText}`
                        : `${t.textDim} hover:bg-white/5`
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`px-1.5 rounded text-[10px] font-black ${
                          active ? 'bg-black/20' : 'bg-white/10'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {program.repo_url && (
              <a
                href={program.repo_url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border ${t.border} hover:bg-white/10 text-xs font-bold ${t.textBright}`}
              >
                GITHUB REPO <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto flex-1 p-5">
          {/* ===================================================
           * TAB 1: INFO · 실행 환경 · 가이드
           * =================================================== */}
          {activeTab === 'info' && (
            <div className="space-y-4">
              {/* CLI 커맨드 & 경로 복사 박스 */}
              {(program.entry_point || program.local_path) && (
                <div className={`${t.inputBg} border ${t.border} rounded-xl p-4 space-y-2.5`}>
                  {program.local_path && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 truncate">
                        <span className={`${t.textDim} mr-2`}>CD:</span>
                        <span className={t.textBright}>{program.local_path}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('path', program.local_path!)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${t.border} hover:bg-white/10 text-[10px] font-bold ${t.text} shrink-0 cursor-pointer`}
                      >
                        {copiedField === 'path' ? (
                          <>
                            <Check className="w-3 h-3" /> COPIED
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> COPY PATH
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {program.entry_point && (
                    <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-white/10">
                      <div className="min-w-0 truncate">
                        <span className={`${t.textDim} mr-2`}>$</span>
                        <span className={`font-bold ${t.textBright}`}>
                          {program.entry_point}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('cmd', program.entry_point!)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${t.border} hover:bg-white/10 text-[10px] font-bold ${t.textBright} shrink-0 cursor-pointer`}
                      >
                        {copiedField === 'cmd' ? (
                          <>
                            <Check className="w-3 h-3" /> COPIED
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> COPY CMD
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 실행 환경 메타 테이블 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={`${t.panelBg} border ${t.border} rounded-xl divide-y divide-white/5 text-xs`}>
                  <InfoRow
                    label="EXECUTION"
                    value={
                      program.schedule_expr
                        ? `${program.execution_type} (${program.schedule_expr})`
                        : program.execution_type
                    }
                    t={t}
                  />
                  <InfoRow
                    label="HOST_ENV"
                    value={program.host_environment || '-'}
                    t={t}
                  />
                  <InfoRow
                    label="RUNTIME"
                    value={program.runtime_env || '-'}
                    t={t}
                  />
                  <InfoRow
                    label="CODE_STAT"
                    value={`${uniqueFileCount} files / ${program.total_line_count.toLocaleString('ko-KR')} lines`}
                    t={t}
                  />
                </div>

                {/* 기술 스택 & 필수 .env 키 */}
                <div className={`${t.panelBg} border ${t.border} rounded-xl p-4 space-y-3`}>
                  <div>
                    <div className={`text-[11px] font-bold ${t.textDim} mb-1.5`}>
                      TECH_STACK
                    </div>
                    {program.tech_stack.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {program.tech_stack.map((tech) => (
                          <span
                            key={tech}
                            className={`px-2 py-0.5 rounded border text-[11px] font-bold ${t.chipBg}`}
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className={`text-xs opacity-40 ${t.text}`}>-</span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-white/10">
                    <div
                      className={`text-[11px] font-bold ${t.textDim} mb-1.5 flex items-center gap-1`}
                    >
                      <KeyRound className="w-3.5 h-3.5" /> REQUIRED .ENV KEYS
                    </div>
                    {program.env_var_keys.length > 0 ? (
                      <div className="space-y-1">
                        {program.env_var_keys.map((k) => (
                          <div
                            key={k}
                            className={`${t.inputBg} border ${t.border} rounded px-2.5 py-1 text-[11px] ${t.textBright}`}
                          >
                            {k}=<span className="opacity-45">********</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className={`text-xs opacity-40 ${t.text}`}>
                        필요한 환경변수 없음
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 동작 원리 & 사용 가이드 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={`${t.panelBg} border ${t.border} rounded-xl p-4 space-y-2`}>
                  <div className={`text-xs font-black ${t.textBright} pb-1.5 border-b border-white/10`}>
                    [DESCRIPTION] 동작 원리 · 설계 메모
                  </div>
                  <p className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${t.text}`}>
                    {program.description?.trim() || (
                      <span className="opacity-40">작성된 설명이 없습니다.</span>
                    )}
                  </p>
                </div>

                <div className={`${t.panelBg} border ${t.border} rounded-xl p-4 space-y-2`}>
                  <div className={`text-xs font-black ${t.textBright} pb-1.5 border-b border-white/10`}>
                    [USAGE_GUIDE] 실행 방법 · 옵션 · 주의사항
                  </div>
                  <p className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${t.text}`}>
                    {program.usage_guide?.trim() || (
                      <span className="opacity-40">작성된 사용 가이드가 없습니다.</span>
                    )}
                  </p>
                </div>
              </div>

              {/* 태그 & 타임스탬프 */}
              <div className="space-y-2 pt-1">
                {program.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className={`w-3.5 h-3.5 ${t.textDim}`} />
                    {program.tags.map((tag) => (
                      <span
                        key={tag}
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border ${t.border} ${t.text}`}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className={`pt-2 border-t border-white/10 flex flex-wrap justify-between text-[11px] ${t.textDim}`}>
                  <span>CREATED: {formatKstDateTime(program.created_at)}</span>
                  <span>UPDATED: {formatKstDateTime(program.updated_at)}</span>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
           * TAB 2: SOURCE CODE (디렉터리 트리 + highlight.js 뷰어)
           * =================================================== */}
          {activeTab === 'code' &&
            (isLoadingSub ? (
              <div className={`py-16 flex items-center justify-center gap-2 text-xs font-bold ${t.textBright}`}>
                <Loader2 className="w-4 h-4 animate-spin" /> LOADING SOURCE SNAPSHOTS...
              </div>
            ) : (
              <ProgramCodesSection
                crtTheme={crtTheme}
                program={program}
                codes={codes}
                onChanged={handleSubChanged}
              />
            ))}

          {/* ===================================================
           * TAB 3: RUN LOGS (실행 이력)
           * =================================================== */}
          {activeTab === 'logs' &&
            (isLoadingSub ? (
              <div className={`py-16 flex items-center justify-center gap-2 text-xs font-bold ${t.textBright}`}>
                <Loader2 className="w-4 h-4 animate-spin" /> LOADING EXECUTION LOGS...
              </div>
            ) : (
              <ProgramRunLogsSection
                crtTheme={crtTheme}
                program={program}
                codes={codes}
                runLogs={runLogs}
                onChanged={handleSubChanged}
              />
            ))}
        </div>
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  t,
}: {
  label: string;
  value: string;
  t: (typeof CRT_THEME_STYLES)[CrtTheme];
}) {
  return (
    <div className="grid grid-cols-[105px_1fr] px-3.5 py-2.5 gap-2">
      <span className={`font-bold ${t.textDim}`}>{label}</span>
      <span className={`${t.textBright} break-words`}>{value}</span>
    </div>
  );
}