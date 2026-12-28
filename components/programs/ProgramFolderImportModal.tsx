'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  FolderInput,
  Save,
  Loader2,
  AlertCircle,
  FileCode2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type CrtTheme,
  type ProjectOption,
  type ProgramType,
  type ProgramStatus,
  type ProgramLanguage,
  type CodeLanguage,
  type RawScannedFile,
  CRT_THEME_STYLES,
  PROGRAM_TYPES,
  PROGRAM_STATUSES,
  PROGRAM_LANGUAGES,
  CODE_LANGUAGES,
  normalizeCodeFilePath,
  isBoilerplateConfigFile,
  detectLanguageFromFileName,
  detectPrimaryLanguageFromFiles,
  guessEntryFileId,
  scanFolderFileList,
} from '@/lib/programTypes';

type Props = {
  crtTheme: CrtTheme;
  projects: ProjectOption[];
  defaultProjectId?: string;
  onClose: () => void;
  onCreated: (programId: string, message: string) => void;
};

type NewImportCandidate = {
  id: string;
  finalPath: string;
  language: CodeLanguage;
  sourceCode: string;
  lineCount: number;
  isConfig: boolean;
  selected: boolean;
  isEntry: boolean;
};

export default function ProgramFolderImportModal({
  crtTheme,
  projects,
  defaultProjectId = '',
  onClose,
  onCreated,
}: Props) {
  const t = CRT_THEME_STYLES[crtTheme];
  const folderInputRef = useRef<HTMLInputElement>(null);

  // 프로그램 핵심 메타데이터
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [programType, setProgramType] = useState<ProgramType>('자동화·봇');
  const [primaryLanguage, setPrimaryLanguage] =
    useState<ProgramLanguage>('Python');
  const [status, setStatus] = useState<ProgramStatus>('운영중');
  const [summary, setSummary] = useState('');

  // 임포트 옵션
  const [stripRootFolder, setStripRootFolder] = useState(true);
  const [initialVersion, setInitialVersion] = useState('v1.0.0');
  const [batchChangelog, setBatchChangelog] = useState(
    '초기 소스 폴더 일괄 임포트'
  );

  // 스캔 상태
  const [rawFiles, setRawFiles] = useState<RawScannedFile[]>([]);
  const [detectedRootName, setDetectedRootName] = useState('');
  const [skippedCount, setSkippedCount] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [entryRawId, setEntryRawId] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, isSaving]);

  const handleFolderSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setIsScanning(true);
    setErrorMsg('');
    setSelectedMap({});

    const { scanned, skippedCount: skipped, rootFolderName } =
      await scanFolderFileList(fileList);

    setRawFiles(scanned);
    setSkippedCount(skipped);
    setDetectedRootName(rootFolderName);
    setIsScanning(false);

    if (scanned.length === 0) {
      setEntryRawId(null);
      setErrorMsg(
        '임포트 가능한 텍스트 소스 파일을 찾지 못했습니다. (바이너리·임시·빈 파일·제외 폴더 제외)'
      );
      return;
    }

    // 최상위 폴더명으로 프로그램명 자동 제안
    if (rootFolderName) {
      setName((prev) =>
        !prev.trim() || prev === detectedRootName ? rootFolderName : prev
      );
    }

    // 주 언어 및 진입 파일 자동 추론
    const inferredLang = detectPrimaryLanguageFromFiles(
      scanned.map((s) => s.rawRelativePath)
    );
    setPrimaryLanguage(inferredLang);
    setEntryRawId(guessEntryFileId(scanned));
  };

  const candidates = useMemo<NewImportCandidate[]>(() => {
    const fallbackLang = (
      CODE_LANGUAGES.includes(primaryLanguage as CodeLanguage)
        ? primaryLanguage
        : '기타'
    ) as CodeLanguage;

    const hasSingleCommonRoot = Boolean(detectedRootName);

    return rawFiles
      .map((rf) => {
        let rel = rf.rawRelativePath;
        if (stripRootFolder && hasSingleCommonRoot) {
          rel = rel.slice(rel.indexOf('/') + 1);
        }
        const finalPath = normalizeCodeFilePath(rel);
        if (!finalPath) return null;

        const isConfig = isBoilerplateConfigFile(finalPath);
        const selected =
          selectedMap[rf.rawRelativePath] !== undefined
            ? selectedMap[rf.rawRelativePath]
            : !isConfig;

        return {
          id: rf.rawRelativePath,
          finalPath,
          language: detectLanguageFromFileName(finalPath, fallbackLang),
          sourceCode: rf.content,
          lineCount: rf.lineCount,
          isConfig,
          selected,
          isEntry: entryRawId === rf.rawRelativePath,
        };
      })
      .filter((c): c is NewImportCandidate => c !== null)
      .sort((a, b) => a.finalPath.localeCompare(b.finalPath));
  }, [
    rawFiles,
    detectedRootName,
    stripRootFolder,
    selectedMap,
    entryRawId,
    primaryLanguage,
  ]);

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => c.selected),
    [candidates]
  );

  const boilerplateCount = useMemo(
    () => candidates.filter((c) => c.isConfig).length,
    [candidates]
  );

  const selectedTotalLines = useMemo(
    () => selectedCandidates.reduce((sum, c) => sum + c.lineCount, 0),
    [selectedCandidates]
  );

  const selectCoreOnly = () => {
    const next: Record<string, boolean> = {};
    candidates.forEach((c) => {
      next[c.id] = !c.isConfig;
    });
    setSelectedMap(next);
  };

  const toggleAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    candidates.forEach((c) => {
      next[c.id] = checked;
    });
    setSelectedMap(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    const trimmedVer = initialVersion.trim() || 'v1.0.0';

    if (rawFiles.length === 0) {
      return setErrorMsg('먼저 로컬 프로젝트 폴더를 선택하세요.');
    }
    if (!trimmedName) {
      return setErrorMsg('프로그램 이름(PROGRAM_NAME)을 입력하세요.');
    }
    if (selectedCandidates.length === 0) {
      return setErrorMsg('임포트할 소스 파일을 1개 이상 선택하세요.');
    }

    setIsSaving(true);

    // 1) 신규 programs 레코드 생성
    const { data: createdProg, error: progErr } = await supabase
      .from('programs')
      .insert({
        project_id: projectId || null,
        name: trimmedName,
        summary: summary.trim() || null,
        program_type: programType,
        status,
        primary_language: primaryLanguage,
        tech_stack: [],
        execution_type: '수동실행',
        schedule_expr: null,
        host_environment: null,
        runtime_env: null,
        local_path: null,
        entry_point: null,
        repo_url: null,
        env_var_keys: [],
        description: null,
        usage_guide: null,
        is_favorite: false,
        tags: [],
      })
      .select('id')
      .single();

    if (progErr || !createdProg) {
      setIsSaving(false);
      if (progErr?.code === '23505') {
        setErrorMsg(
          `이미 "${trimmedName}" 프로그램이 존재합니다. 다른 이름을 입력하거나 기존 프로그램 내부의 [SYNC FOLDER]를 이용하세요.`
        );
      } else {
        setErrorMsg(
          `프로그램 생성 실패: ${progErr?.message || '알 수 없는 오류'}`
        );
      }
      return;
    }

    const newProgramId = createdProg.id as string;

    // 2) 선택된 소스 파일들을 디렉터리 구조 그대로 청크 단위 일괄 등록
    const rowsToInsert = selectedCandidates.map((c) => ({
      program_id: newProgramId,
      file_name: c.finalPath,
      language: c.language,
      version: trimmedVer,
      is_entry_file: c.isEntry,
      is_latest: true,
      source_code: c.sourceCode,
      code_hash: 'pending', // BEFORE INSERT 트리거가 MD5 자동 계산
      changelog: batchChangelog.trim() || null,
    }));

    const CHUNK_SIZE = 20;
    for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
      const chunk = rowsToInsert.slice(i, i + CHUNK_SIZE);
      const { error: codeErr } = await supabase
        .from('program_codes')
        .insert(chunk);

      if (codeErr) {
        setIsSaving(false);
        setErrorMsg(
          `프로그램은 생성되었으나 소스 코드 등록 중 오류가 발생했습니다: ${codeErr.message}`
        );
        return;
      }
    }

    setIsSaving(false);
    onCreated(
      newProgramId,
      `[OK] "${trimmedName}" 생성 및 소스 ${selectedCandidates.length}건 (${selectedTotalLines.toLocaleString('ko-KR')}L) 임포트 완료`
    );
  };

  const inputCls = `w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded-lg px-3 py-2 text-xs font-mono ${t.textBright} outline-none placeholder:opacity-35`;
  const labelCls = `block text-[11px] font-mono font-bold ${t.textDim} mb-1`;

  return (
    <div
      onClick={() => {
        if (!isSaving) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${t.panelBg} border-2 ${t.borderStrong} rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden font-mono`}
      >
        {/* 헤더 */}
        <div
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-3.5 flex items-center justify-between shrink-0`}
        >
          <div className="flex items-center gap-2">
            <FolderInput className={`w-4 h-4 ${t.textBright}`} />
            <h2 className={`text-sm sm:text-base font-black ${t.textBright}`}>
              $ init --import-folder ./ (새 프로그램 원스톱 등록)
            </h2>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className={`p-1 rounded hover:bg-white/10 ${t.text} cursor-pointer disabled:opacity-40`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-950/90 border border-rose-500/60 text-rose-300 text-xs font-bold p-3 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. 로컬 폴더 선택 영역 */}
          <div
            className={`${t.inputBg} border border-dashed ${t.borderStrong} rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
          >
            <div className="space-y-1">
              <div className={`text-xs font-bold ${t.textBright}`}>
                {detectedRootName ? (
                  <>
                    선택된 폴더:{' '}
                    <span className="underline">{detectedRootName}/</span> (
                    {rawFiles.length}개 소스 스캔됨)
                  </>
                ) : (
                  '로컬 프로젝트 폴더를 선택하면 프로그램 정보와 디렉터리 구조를 자동 스캔합니다.'
                )}
              </div>
              <div className={`text-[11px] ${t.textDim}`}>
                자동 제외: .git, node_modules, __pycache__, .venv, .env*, .bak, next-env.d.ts, 바이너리 · 보일러플레이트 설정(CONFIG)은 기본 해제
              </div>
            </div>

            <input
              ref={folderInputRef}
              type="file"
              multiple
              onChange={handleFolderSelected}
              className="hidden"
            />
            <button
              type="button"
              disabled={isScanning || isSaving}
              onClick={() => folderInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} cursor-pointer shrink-0 disabled:opacity-50`}
            >
              {isScanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderInput className="w-3.5 h-3.5" />
              )}
              {rawFiles.length > 0 ? '다른 폴더 선택' : '폴더 선택'}
            </button>
          </div>

          {/* 2. 핵심 프로그램 메타데이터 */}
          <div
            className={`${t.panelAltBg} border ${t.border} rounded-lg p-3.5 space-y-3`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-black ${t.textBright}`}>
                [PROGRAM_METADATA]
              </span>
              <span className={`text-[10px] ${t.textDim}`}>
                세부 실행 환경·가이드는 등록 후 EDIT에서 추가할 수 있습니다.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <label className={labelCls}>PROGRAM_NAME *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="폴더 선택 시 폴더명이 자동 입력됩니다"
                  required
                  className={`${inputCls} text-sm font-bold`}
                />
              </div>

              <div className="sm:col-span-5">
                <label className={labelCls}>LINKED_PROJECT (선택)</label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">-- 연결 안 함 --</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.status}] {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className={labelCls}>PROGRAM_TYPE *</label>
                <select
                  value={programType}
                  onChange={(e) =>
                    setProgramType(e.target.value as ProgramType)
                  }
                  className={inputCls}
                >
                  {PROGRAM_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className={labelCls}>PRIMARY_LANGUAGE *</label>
                <select
                  value={primaryLanguage}
                  onChange={(e) =>
                    setPrimaryLanguage(e.target.value as ProgramLanguage)
                  }
                  className={inputCls}
                >
                  {PROGRAM_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className={labelCls}>STATUS *</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProgramStatus)}
                  className={inputCls}
                >
                  {PROGRAM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-12">
                <label className={labelCls}>SUMMARY (1줄 요약, 선택)</label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="예: PyQt 기반 가사 싱크 노래방 데스크톱 플레이어"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 3. 임포트 옵션 & 스캔된 파일 목록 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className={labelCls}>INITIAL_VERSION</label>
              <input
                type="text"
                value={initialVersion}
                onChange={(e) => setInitialVersion(e.target.value)}
                placeholder="v1.0.0"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-9">
              <label className={labelCls}>INITIAL_CHANGELOG</label>
              <input
                type="text"
                value={batchChangelog}
                onChange={(e) => setBatchChangelog(e.target.value)}
                placeholder="초기 소스 폴더 일괄 임포트"
                className={inputCls}
              />
            </div>

            {detectedRootName && (
              <div className="sm:col-span-12">
                <label
                  className={`inline-flex items-center gap-2 text-xs cursor-pointer ${t.text}`}
                >
                  <input
                    type="checkbox"
                    checked={stripRootFolder}
                    onChange={(e) => setStripRootFolder(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  최상위 폴더명({detectedRootName}/) 제외하고 내부 구조만 저장 (예: core/main_window.py)
                </label>
              </div>
            )}
          </div>

          {candidates.length > 0 && (
            <div
              className={`${t.inputBg} border ${t.border} rounded-xl overflow-hidden`}
            >
              <div
                className={`${t.panelAltBg} border-b ${t.border} px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]`}
              >
                <span className={t.textBright}>
                  스캔 {candidates.length}건 · 선택{' '}
                  <strong>
                    {selectedCandidates.length}건 (
                    {selectedTotalLines.toLocaleString('ko-KR')}L)
                  </strong>
                  {boilerplateCount > 0 ? ` · CONFIG ${boilerplateCount}건` : ''}
                  {skippedCount > 0 ? ` · 자동 제외 ${skippedCount}건` : ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectCoreOnly}
                    className={`${t.textBright} hover:underline cursor-pointer`}
                  >
                    핵심만 선택
                  </button>
                  <span className={t.textDim}>|</span>
                  <button
                    type="button"
                    onClick={() => toggleAll(true)}
                    className={`${t.textDim} hover:underline cursor-pointer`}
                  >
                    전체선택
                  </button>
                  <span className={t.textDim}>|</span>
                  <button
                    type="button"
                    onClick={() => toggleAll(false)}
                    className={`${t.textDim} hover:underline cursor-pointer`}
                  >
                    전체해제
                  </button>
                </div>
              </div>

              <div className="max-h-[260px] overflow-y-auto divide-y divide-white/5">
                {candidates.map((item) => (
                  <div
                    key={item.id}
                    className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${t.rowHover} ${
                      !item.selected && item.isConfig ? 'opacity-60' : ''
                    }`}
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={(e) =>
                          setSelectedMap((prev) => ({
                            ...prev,
                            [item.id]: e.target.checked,
                          }))
                        }
                        className="accent-emerald-500 shrink-0"
                      />
                      <FileCode2
                        className={`w-3.5 h-3.5 shrink-0 ${t.textDim}`}
                      />
                      <span className={`truncate font-bold ${t.textBright}`}>
                        {item.finalPath}
                      </span>
                    </label>

                    <div className="flex items-center gap-2 shrink-0 text-[10px]">
                      {item.isConfig && (
                        <span
                          className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-600/70 text-slate-300 font-bold"
                          title="보일러플레이트 설정 파일 (기본 체크 해제)"
                        >
                          CONFIG
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setEntryRawId((prev) =>
                            prev === item.id ? null : item.id
                          )
                        }
                        className={`px-1.5 py-0.5 rounded border font-black cursor-pointer transition-colors ${
                          item.isEntry
                            ? `${t.accentBg} ${t.accentText} border-transparent`
                            : `border-white/15 ${t.textDim} opacity-45 hover:opacity-100`
                        }`}
                        title="클릭하여 메인 실행 파일(ENTRY) 지정/해제"
                      >
                        ENTRY
                      </button>
                      <span className={t.textDim}>{item.language}</span>
                      <span className={t.textDim}>{item.lineCount}L</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 하단 버튼 */}
          <div
            className={`flex items-center justify-end gap-2 pt-3 border-t ${t.border}`}
          >
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className={`px-4 py-2 text-xs font-bold border ${t.border} ${t.textDim} hover:bg-white/5 rounded-lg cursor-pointer disabled:opacity-40`}
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={isSaving || selectedCandidates.length === 0}
              className={`inline-flex items-center gap-1.5 px-5 py-2 text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} rounded-lg cursor-pointer disabled:opacity-40`}
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              CREATE & IMPORT ({selectedCandidates.length})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}