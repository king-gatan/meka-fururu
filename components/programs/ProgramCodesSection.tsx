'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';
import {
  FileCode2,
  Folder,
  FolderOpen,
  FolderInput,
  FileUp,
  ChevronRight,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Plus,
  GitBranch,
  Copy,
  Check,
  Download,
  Pencil,
  Trash2,
  Save,
  X,
  Loader2,
  AlertCircle,
  Hash,
  Search,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type CrtTheme,
  type ProgramSummaryItem,
  type ProgramCodeItem,
  type CodeLanguage,
  CRT_THEME_STYLES,
  CODE_LANGUAGES,
  normalizeCodeFilePath,
  splitCodeFilePath,
  joinCodeFilePath,
  detectLanguageFromFileName,
  mapToHljsLanguage,
  suggestUniqueNextVersion,
  formatKstDateTime,
  makeSafeDeletedAt,
} from '@/lib/programTypes';

type Props = {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  codes: ProgramCodeItem[];
  onChanged: (msg: string) => void;
};

type FileGroup = {
  filePath: string; // 정규화된 상대 경로 (예: core/main_window.py)
  dirPath: string; // 예: core
  baseName: string; // 예: main_window.py
  latest: ProgramCodeItem;
  versions: ProgramCodeItem[];
};

type TreeFolderNode = {
  name: string;
  fullPath: string;
  folders: TreeFolderNode[];
  files: FileGroup[];
  fileCount: number;
};

type CodeModalMode =
  | { kind: 'new_file'; initialDirPath?: string }
  | { kind: 'new_version'; baseCode: ProgramCodeItem }
  | { kind: 'edit'; targetCode: ProgramCodeItem };

/** 로컬 폴더 임포트 시 자동 제외할 디렉터리 및 바이너리 확장자 */
const IGNORED_DIR_NAMES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  '__pycache__',
  '.venv',
  'venv',
  'env',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'out',
  '.cache',
  '.idea',
  '.vscode',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  'coverage',
  'target',
  'bin',
  'obj',
]);

const IGNORED_FILE_NAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'poetry.lock',
]);

const IGNORED_BINARY_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.bmp',
  '.ico',
  '.psd',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.pyc',
  '.pyo',
  '.pyd',
  '.class',
  '.jar',
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.7z',
  '.rar',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.mp3',
  '.wav',
  '.flac',
  '.ogg',
  '.mp4',
  '.mov',
  '.avi',
  '.webm',
  '.mkv',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.eot',
  '.db',
  '.sqlite',
  '.sqlite3',
  '.pkl',
  '.pickle',
  '.pt',
  '.pth',
  '.onnx',
  '.safetensors',
  '.bin',
]);

const MAX_IMPORT_FILE_BYTES = 512 * 1024; // 512KB

/** 상대 경로 목록을 재귀 디렉터리 트리 구조로 변환 */
function buildExplorerTree(groups: FileGroup[]): {
  rootFolders: TreeFolderNode[];
  rootFiles: FileGroup[];
  allDirPaths: string[];
} {
  type MutableNode = {
    name: string;
    fullPath: string;
    folderMap: Map<string, MutableNode>;
    files: FileGroup[];
  };

  const root: MutableNode = {
    name: '',
    fullPath: '',
    folderMap: new Map(),
    files: [],
  };
  const dirPathSet = new Set<string>();

  for (const group of groups) {
    const segments = group.dirPath ? group.dirPath.split('/') : [];
    let current = root;
    let accPath = '';

    for (const seg of segments) {
      accPath = accPath ? `${accPath}/${seg}` : seg;
      dirPathSet.add(accPath);
      let next = current.folderMap.get(seg);
      if (!next) {
        next = {
          name: seg,
          fullPath: accPath,
          folderMap: new Map(),
          files: [],
        };
        current.folderMap.set(seg, next);
      }
      current = next;
    }

    current.files.push(group);
  }

  const sortFiles = (arr: FileGroup[]) =>
    [...arr].sort((a, b) => {
      if (a.latest.is_entry_file !== b.latest.is_entry_file) {
        return a.latest.is_entry_file ? -1 : 1;
      }
      return a.baseName.localeCompare(b.baseName);
    });

  const finalize = (node: MutableNode): TreeFolderNode => {
    const folders = Array.from(node.folderMap.values())
      .map(finalize)
      .sort((a, b) => a.name.localeCompare(b.name));
    const files = sortFiles(node.files);
    const fileCount =
      files.length + folders.reduce((sum, f) => sum + f.fileCount, 0);

    return {
      name: node.name,
      fullPath: node.fullPath,
      folders,
      files,
      fileCount,
    };
  };

  const finalizedRoot = finalize(root);
  return {
    rootFolders: finalizedRoot.folders,
    rootFiles: finalizedRoot.files,
    allDirPaths: Array.from(dirPathSet).sort((a, b) => a.localeCompare(b)),
  };
}

export default function ProgramCodesSection({
  crtTheme,
  program,
  codes,
  onChanged,
}: Props) {
  const t = CRT_THEME_STYLES[crtTheme];

  // 정규화된 상대 경로별 그룹핑 (내부는 최신 버전 우선)
  const fileGroups = useMemo<FileGroup[]>(() => {
    const map = new Map<string, ProgramCodeItem[]>();
    codes.forEach((c) => {
      const key = normalizeCodeFilePath(c.file_name);
      if (!key) return;
      const list = map.get(key) || [];
      list.push(c);
      map.set(key, list);
    });

    return Array.from(map.entries())
      .map(([filePath, versions]) => {
        const sorted = [...versions].sort((a, b) => {
          if (a.is_latest !== b.is_latest) return a.is_latest ? -1 : 1;
          return b.created_at.localeCompare(a.created_at);
        });
        const { dirPath, baseName } = splitCodeFilePath(filePath);
        return {
          filePath,
          dirPath,
          baseName,
          latest: sorted[0],
          versions: sorted,
        };
      })
      .sort((a, b) => {
        if (a.latest.is_entry_file !== b.latest.is_entry_file) {
          return a.latest.is_entry_file ? -1 : 1;
        }
        return a.filePath.localeCompare(b.filePath);
      });
  }, [codes]);

  const [treeSearch, setTreeSearch] = useState('');
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(
    () => new Set()
  );

  // 트리 검색 적용
  const visibleGroups = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    if (!q) return fileGroups;
    return fileGroups.filter((g) => g.filePath.toLowerCase().includes(q));
  }, [fileGroups, treeSearch]);

  const { rootFolders, rootFiles, allDirPaths } = useMemo(
    () => buildExplorerTree(visibleGroups),
    [visibleGroups]
  );

  // 기존 전체 디렉터리 목록 (자동완성용)
  const existingDirSuggestions = useMemo(() => {
    const { allDirPaths: allDirs } = buildExplorerTree(fileGroups);
    return allDirs;
  }, [fileGroups]);

  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(
    () => fileGroups[0]?.filePath || null
  );
  const [selectedCodeId, setSelectedCodeId] = useState<string | null>(
    () => fileGroups[0]?.latest.id || null
  );
  const [copied, setCopied] = useState(false);
  const [modalMode, setModalMode] = useState<CodeModalMode | null>(null);
  const [folderImportOpen, setFolderImportOpen] = useState(false);

  // 목록이 갱신되었을 때 유효한 파일·버전 자동 유지
  useEffect(() => {
    if (fileGroups.length === 0) {
      setSelectedFilePath(null);
      setSelectedCodeId(null);
      return;
    }

    const foundGroup =
      fileGroups.find((g) => g.filePath === selectedFilePath) || fileGroups[0];
    if (foundGroup.filePath !== selectedFilePath) {
      setSelectedFilePath(foundGroup.filePath);
    }

    const foundCode =
      foundGroup.versions.find((v) => v.id === selectedCodeId) ||
      foundGroup.latest;
    if (foundCode.id !== selectedCodeId) {
      setSelectedCodeId(foundCode.id);
    }
  }, [fileGroups, selectedFilePath, selectedCodeId]);

  const activeGroup = useMemo(
    () => fileGroups.find((g) => g.filePath === selectedFilePath) || null,
    [fileGroups, selectedFilePath]
  );

  const activeCode = useMemo(
    () =>
      activeGroup?.versions.find((v) => v.id === selectedCodeId) ||
      activeGroup?.latest ||
      null,
    [activeGroup, selectedCodeId]
  );

  // highlight.js 구문 강조 HTML 계산
  const highlightedHtml = useMemo(() => {
    if (!activeCode) return '';
    const src = activeCode.source_code;
    const mappedLang = mapToHljsLanguage(activeCode.language, src);

    try {
      if (mappedLang && hljs.getLanguage(mappedLang)) {
        return hljs.highlight(src, {
          language: mappedLang,
          ignoreIllegals: true,
        }).value;
      }
      return hljs.highlightAuto(src).value;
    } catch {
      return src
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
  }, [activeCode]);

  const lineNumbers = useMemo(() => {
    if (!activeCode) return [];
    const count = activeCode.source_code.split('\n').length;
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [activeCode]);

  const toggleFolder = (dirPath: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const collapseAllFolders = () => {
    setCollapsedDirs(new Set(allDirPaths));
  };

  const expandAllFolders = () => {
    setCollapsedDirs(new Set());
  };

  const handleCopyCode = async () => {
    if (!activeCode) return;
    try {
      await navigator.clipboard.writeText(activeCode.source_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 권한 거부 시 무시
    }
  };

  const handleDownloadCode = () => {
    if (!activeCode) return;
    const { baseName } = splitCodeFilePath(activeCode.file_name);
    const blob = new Blob([activeCode.source_code], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = baseName || activeCode.file_name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // 재귀 트리 파일 행 렌더링
  const renderFileRow = (group: FileGroup, depth: number) => {
    const isSelected = group.filePath === selectedFilePath;
    return (
      <button
        key={group.filePath}
        type="button"
        onClick={() => {
          setSelectedFilePath(group.filePath);
          setSelectedCodeId(group.latest.id);
        }}
        style={{ paddingLeft: `${10 + depth * 14}px` }}
        className={`w-full text-left pr-2.5 py-1.5 transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
          isSelected
            ? `${t.panelAltBg} border-l-2 ${t.borderStrong}`
            : 'hover:bg-white/5'
        }`}
        title={group.filePath}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <FileCode2
            className={`w-3.5 h-3.5 shrink-0 ${
              isSelected ? t.textBright : t.textDim
            }`}
          />
          <span
            className={`text-xs font-bold truncate ${
              isSelected ? t.textBright : t.text
            }`}
          >
            {group.baseName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {group.latest.is_entry_file && (
            <span
              className={`text-[9px] font-black px-1 py-0.2 rounded border ${t.chipBg}`}
            >
              ENTRY
            </span>
          )}
          <span className={`text-[10px] ${t.textDim}`}>
            {group.latest.version}
          </span>
        </div>
      </button>
    );
  };

  // 재귀 트리 폴더 렌더링
  const renderFolderNode = (folder: TreeFolderNode, depth: number) => {
    const isCollapsed = !treeSearch.trim() && collapsedDirs.has(folder.fullPath);

    return (
      <div key={folder.fullPath}>
        <div
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className="group pr-2 py-1.5 flex items-center justify-between gap-1 hover:bg-white/5 transition-colors"
        >
          <button
            type="button"
            onClick={() => toggleFolder(folder.fullPath)}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${t.textDim}`} />
            ) : (
              <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${t.textDim}`} />
            )}
            {isCollapsed ? (
              <Folder className={`w-3.5 h-3.5 shrink-0 ${t.textBright}`} />
            ) : (
              <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${t.textBright}`} />
            )}
            <span className={`text-xs font-black truncate ${t.textBright}`}>
              {folder.name}/
            </span>
            <span className={`text-[10px] ${t.textDim} shrink-0`}>
              ({folder.fileCount})
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setModalMode({
                kind: 'new_file',
                initialDirPath: folder.fullPath,
              });
            }}
            className={`opacity-65 sm:opacity-0 group-hover:opacity-100 p-0.5 rounded border ${t.border} hover:bg-white/10 ${t.textBright} transition-opacity cursor-pointer shrink-0`}
            title={`${folder.fullPath}/ 아래에 새 파일 추가`}
            aria-label={`${folder.fullPath} 아래에 새 파일 추가`}
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {!isCollapsed && (
          <div>
            {folder.folders.map((sub) => renderFolderNode(sub, depth + 1))}
            {folder.files.map((fg) => renderFileRow(fg, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const activePathParts = activeCode
    ? splitCodeFilePath(activeCode.file_name)
    : null;

  return (
    <div className="space-y-3 font-mono">
      {/* 상단 액션 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`text-xs ${t.textDim}`}>
          DIRS:{' '}
          <strong className={t.textBright}>
            {existingDirSuggestions.length}
          </strong>{' '}
          | FILES: <strong className={t.textBright}>{fileGroups.length}</strong>{' '}
          | SNAPSHOTS: <strong className={t.textBright}>{codes.length}</strong>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFolderImportOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${t.borderStrong} ${t.textBright} hover:bg-white/10 text-xs font-bold cursor-pointer`}
            title="로컬 폴더를 선택해 디렉터리 구조 그대로 일괄 임포트"
          >
            <FolderInput className="w-3.5 h-3.5" /> IMPORT FOLDER
          </button>

          <button
            type="button"
            onClick={() => setModalMode({ kind: 'new_file' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} cursor-pointer`}
          >
            <Plus className="w-3.5 h-3.5" /> NEW FILE
          </button>
        </div>
      </div>

      {fileGroups.length === 0 ? (
        <div
          className={`${t.inputBg} border border-dashed ${t.border} rounded-xl py-16 text-center space-y-3`}
        >
          <FileCode2 className={`w-8 h-8 mx-auto ${t.textDim} opacity-60`} />
          <p className={`text-xs font-bold ${t.textDim}`}>
            등록된 소스 코드 파일이 없습니다.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setFolderImportOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border ${t.borderStrong} ${t.textBright} hover:bg-white/5 text-xs font-bold cursor-pointer`}
            >
              <FolderInput className="w-3.5 h-3.5" /> 로컬 폴더 일괄 임포트
            </button>
            <button
              type="button"
              onClick={() => setModalMode({ kind: 'new_file' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg ${t.accentBg} ${t.accentHoverBg} ${t.accentText} text-xs font-black cursor-pointer`}
            >
              <Plus className="w-3.5 h-3.5" /> 첫 소스 파일 등록하기
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* 좌측: 계층형 디렉터리 파일 탐색기 */}
          <aside
            className={`lg:col-span-4 xl:col-span-3 ${t.inputBg} border ${t.border} rounded-xl overflow-hidden flex flex-col`}
          >
            <div
              className={`${t.panelAltBg} border-b ${t.border} px-3 py-2 flex items-center justify-between gap-2`}
            >
              <span className={`text-[11px] font-black ${t.textBright}`}>
                EXPLORER ./
              </span>
              {allDirPaths.length > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={expandAllFolders}
                    className={`p-1 rounded hover:bg-white/10 ${t.textDim} hover:opacity-100 cursor-pointer`}
                    title="모든 폴더 펼치기"
                  >
                    <ChevronsUpDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={collapseAllFolders}
                    className={`p-1 rounded hover:bg-white/10 ${t.textDim} hover:opacity-100 cursor-pointer`}
                    title="모든 폴더 접기"
                  >
                    <ChevronsDownUp className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* 트리 파일 빠른 필터 */}
            {fileGroups.length >= 5 && (
              <div className={`px-2.5 py-2 border-b ${t.border} bg-black/25`}>
                <div className="relative">
                  <Search
                    className={`w-3 h-3 ${t.textDim} absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none`}
                  />
                  <input
                    type="text"
                    value={treeSearch}
                    onChange={(e) => setTreeSearch(e.target.value)}
                    placeholder="파일 경로 필터..."
                    className={`w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded pl-7 pr-6 py-1 text-[11px] ${t.textBright} outline-none placeholder:opacity-40`}
                  />
                  {treeSearch && (
                    <button
                      type="button"
                      onClick={() => setTreeSearch('')}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.textDim} hover:opacity-100 cursor-pointer`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="py-1.5 max-h-[480px] overflow-y-auto">
              {visibleGroups.length === 0 ? (
                <div className={`py-8 text-center text-[11px] ${t.textDim}`}>
                  일치하는 파일이 없습니다.
                </div>
              ) : (
                <>
                  {rootFolders.map((folder) => renderFolderNode(folder, 0))}
                  {rootFiles.map((fg) => renderFileRow(fg, 0))}
                </>
              )}
            </div>
          </aside>

          {/* 우측: 코드 뷰어 */}
          {activeGroup && activeCode && activePathParts && (
            <div
              className={`lg:col-span-8 xl:col-span-9 ${t.inputBg} border ${t.border} rounded-xl overflow-hidden flex flex-col`}
            >
              {/* 코드 파일 헤더 바 (경로 브레드크럼 포함) */}
              <div
                className={`${t.panelAltBg} border-b ${t.border} px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-black truncate flex items-center gap-1">
                    {activePathParts.dirPath && (
                      <span className={`${t.textDim} font-bold`}>
                        {activePathParts.dirPath
                          .split('/')
                          .join(' / ')}{' '}
                        /
                      </span>
                    )}
                    <span className={t.textBright}>
                      {activePathParts.baseName}
                    </span>
                  </span>

                  {/* 버전 전환 드롭다운 */}
                  <select
                    value={activeCode.id}
                    onChange={(e) => setSelectedCodeId(e.target.value)}
                    className={`${t.inputBg} border ${t.border} rounded px-2 py-0.5 text-[11px] font-bold ${t.textBright} cursor-pointer`}
                    title="버전 스냅샷 전환"
                  >
                    {activeGroup.versions.map((ver) => (
                      <option key={ver.id} value={ver.id}>
                        {ver.version}
                        {ver.is_latest ? ' [LATEST]' : ''}
                      </option>
                    ))}
                  </select>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${t.chipBg}`}
                  >
                    {activeCode.language}
                  </span>
                  <span className={`text-[10px] ${t.textDim}`}>
                    {activeCode.line_count} lines
                  </span>
                </div>

                {/* 액션 버튼들 */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setModalMode({
                        kind: 'new_version',
                        baseCode: activeCode,
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${t.border} hover:bg-white/10 text-[11px] font-bold ${t.textBright} cursor-pointer`}
                    title="현재 파일의 새 버전 스냅샷 생성"
                  >
                    <GitBranch className="w-3 h-3" /> +VER
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setModalMode({ kind: 'edit', targetCode: activeCode })
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${t.border} hover:bg-white/10 text-[11px] font-bold ${t.text} cursor-pointer`}
                    title="현재 버전 편집 · 경로 이동 · 삭제"
                  >
                    <Pencil className="w-3 h-3" /> EDIT
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${t.border} hover:bg-white/10 text-[11px] font-bold ${t.textBright} cursor-pointer`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3" /> COPIED
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> COPY
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadCode}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${t.border} hover:bg-white/10 text-[11px] font-bold ${t.text} cursor-pointer`}
                    title="소스 파일 다운로드"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* 메타 / 체인지로그 바 */}
              <div
                className={`px-3.5 py-2 border-b ${t.border} bg-black/30 flex flex-wrap items-center justify-between gap-2 text-[10px] ${t.textDim}`}
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Hash className="w-3 h-3" /> MD5:{' '}
                    <span className={t.text}>
                      {activeCode.code_hash.slice(0, 12)}
                    </span>
                  </span>
                  <span>UPDATED: {formatKstDateTime(activeCode.updated_at)}</span>
                </div>
                {activeCode.changelog?.trim() && (
                  <span className={`font-semibold ${t.textBright}`}>
                    NOTE: {activeCode.changelog}
                  </span>
                )}
              </div>

              {/* highlight.js 구문 강조 코드 본문 (좌측 줄 번호 + 우측 코드) */}
              <div className="overflow-auto max-h-[460px] bg-[#0b0e14]">
                <div className="flex min-w-full w-max py-3">
                  {/* 줄 번호 컬럼 */}
                  <div
                    aria-hidden="true"
                    className="select-none text-right pr-3 pl-3 mr-3 border-r border-white/10 text-[12px] leading-6 text-slate-500 font-mono shrink-0"
                  >
                    {lineNumbers.map((num) => (
                      <div key={num}>{num}</div>
                    ))}
                  </div>

                  {/* 구문 강조 코드 블록 */}
                  <pre className="m-0 pr-5 text-[12px] leading-6 font-mono text-slate-100 whitespace-pre">
                    <code
                      className="hljs !bg-transparent !p-0"
                      dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                    />
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 1. 소스 코드 단건 등록 / 새 버전 / 편집 모달 */}
      {modalMode && (
        <CodeFormModal
          crtTheme={crtTheme}
          program={program}
          mode={modalMode}
          allCodes={codes}
          existingDirSuggestions={existingDirSuggestions}
          onClose={() => setModalMode(null)}
          onSaved={(savedId, savedFilePath, msg) => {
            setModalMode(null);
            if (savedFilePath) setSelectedFilePath(savedFilePath);
            if (savedId) setSelectedCodeId(savedId);
            onChanged(msg);
          }}
        />
      )}

      {/* 2. 로컬 폴더 일괄 임포트 모달 */}
      {folderImportOpen && (
        <FolderImportModal
          crtTheme={crtTheme}
          program={program}
          fileGroups={fileGroups}
          existingDirSuggestions={existingDirSuggestions}
          onClose={() => setFolderImportOpen(false)}
          onImported={(firstPath, msg) => {
            setFolderImportOpen(false);
            if (firstPath) setSelectedFilePath(firstPath);
            onChanged(msg);
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 소스 코드 UPSERT / 새 버전 / 경로 일괄 이동 / 삭제 모달
 * ========================================================= */
function CodeFormModal({
  crtTheme,
  program,
  mode,
  allCodes,
  existingDirSuggestions,
  onClose,
  onSaved,
}: {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  mode: CodeModalMode;
  allCodes: ProgramCodeItem[];
  existingDirSuggestions: string[];
  onClose: () => void;
  onSaved: (
    savedId: string | null,
    filePath: string | null,
    msg: string
  ) => void;
}) {
  const t = CRT_THEME_STYLES[crtTheme];
  const isEdit = mode.kind === 'edit';
  const isNewVer = mode.kind === 'new_version';
  const localFileInputRef = useRef<HTMLInputElement>(null);

  const initialParts = useMemo(() => {
    if (mode.kind === 'edit') return splitCodeFilePath(mode.targetCode.file_name);
    if (mode.kind === 'new_version') {
      return splitCodeFilePath(mode.baseCode.file_name);
    }
    return {
      dirPath: normalizeCodeFilePath(mode.initialDirPath || ''),
      baseName: '',
    };
  }, [mode]);

  const [dirPath, setDirPath] = useState(initialParts.dirPath);
  const [fileName, setFileName] = useState(initialParts.baseName);
  const [language, setLanguage] = useState<CodeLanguage>(() => {
    if (mode.kind === 'edit') return mode.targetCode.language;
    if (mode.kind === 'new_version') return mode.baseCode.language;
    return (CODE_LANGUAGES.includes(program.primary_language as CodeLanguage)
      ? program.primary_language
      : 'Python') as CodeLanguage;
  });
  const [version, setVersion] = useState(() => {
    if (mode.kind === 'edit') return mode.targetCode.version;
    if (mode.kind === 'new_version') {
      const basePath = normalizeCodeFilePath(mode.baseCode.file_name);
      const usedVersions = allCodes
        .filter((c) => normalizeCodeFilePath(c.file_name) === basePath)
        .map((c) => c.version);
      return suggestUniqueNextVersion(mode.baseCode.version, usedVersions);
    }
    return 'v1.0.0';
  });
  const [isEntryFile, setIsEntryFile] = useState(() => {
    if (mode.kind === 'edit') return mode.targetCode.is_entry_file;
    if (mode.kind === 'new_version') return mode.baseCode.is_entry_file;
    return allCodes.length === 0;
  });
  const [isLatest, setIsLatest] = useState(() =>
    mode.kind === 'edit' ? mode.targetCode.is_latest : true
  );
  const [sourceCode, setSourceCode] = useState(() => {
    if (mode.kind === 'edit') return mode.targetCode.source_code;
    if (mode.kind === 'new_version') return mode.baseCode.source_code;
    return '';
  });
  const [changelog, setChangelog] = useState(() =>
    mode.kind === 'edit' ? mode.targetCode.changelog || '' : ''
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const combinedPath = useMemo(
    () => joinCodeFilePath(dirPath, fileName),
    [dirPath, fileName]
  );

  const editSiblingVersions = useMemo(() => {
    if (mode.kind !== 'edit') return [];
    const oldPath = normalizeCodeFilePath(mode.targetCode.file_name);
    return allCodes.filter(
      (c) =>
        c.id !== mode.targetCode.id &&
        normalizeCodeFilePath(c.file_name) === oldPath
    );
  }, [mode, allCodes]);

  const isPathChangedInEdit =
    mode.kind === 'edit' &&
    combinedPath !== '' &&
    combinedPath !== normalizeCodeFilePath(mode.targetCode.file_name);

  // 단건 로컬 파일 불러오기
  const handleLoadLocalFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setErrorMsg('512KB 이하의 텍스트 소스 파일만 불러올 수 있습니다.');
      return;
    }

    try {
      const text = await file.text();
      if (text.includes('\u0000')) {
        setErrorMsg('바이너리 파일은 소스 코드로 불러올 수 없습니다.');
        return;
      }

      if (!isNewVer) {
        setFileName(file.name);
      }
      const detectedLang = detectLanguageFromFileName(file.name, language);
      setLanguage(detectedLang);
      setSourceCode(text);
    } catch {
      setErrorMsg('로컬 파일을 읽는 중 오류가 발생했습니다.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const finalPath = joinCodeFilePath(dirPath, fileName);
    const trimmedVer = version.trim();
    if (!finalPath) {
      return setErrorMsg('파일명을 입력하세요. (예: main_window.py)');
    }
    if (!trimmedVer) return setErrorMsg('버전을 입력하세요. (예: v1.0.0)');
    if (!sourceCode.trim()) return setErrorMsg('소스 코드 본문을 입력하세요.');

    // 편집 시 경로가 변경되면 같은 파일의 이전 버전 스냅샷들과 새 경로의 기존 버전 충돌 여부 사전 검증
    if (mode.kind === 'edit' && isPathChangedInEdit) {
      const movingIdSet = new Set([
        mode.targetCode.id,
        ...editSiblingVersions.map((s) => s.id),
      ]);
      const existingAtDestination = new Set(
        allCodes
          .filter(
            (c) =>
              !movingIdSet.has(c.id) &&
              normalizeCodeFilePath(c.file_name) === finalPath
          )
          .map((c) => c.version.trim())
      );

      const movingVersions = [
        trimmedVer,
        ...editSiblingVersions.map((s) => s.version.trim()),
      ];
      const conflictVer = movingVersions.find((v) =>
        existingAtDestination.has(v)
      );
      if (conflictVer) {
        return setErrorMsg(
          `이동할 경로("${finalPath}")에 이미 "${conflictVer}" 버전이 존재합니다.`
        );
      }
    }

    const payload = {
      program_id: program.id,
      file_name: finalPath,
      language,
      version: trimmedVer,
      is_entry_file: isEntryFile,
      is_latest: isLatest,
      source_code: sourceCode,
      code_hash: 'pending', // BEFORE INSERT/UPDATE 트리거가 MD5로 자동 덮어씀
      changelog: changelog.trim() || null,
    };

    setIsSaving(true);

    if (mode.kind === 'edit') {
      const { data, error } = await supabase
        .from('program_codes')
        .update(payload)
        .eq('id', mode.targetCode.id)
        .select('id')
        .single();

      if (error || !data) {
        setIsSaving(false);
        if (error?.code === '23505') {
          setErrorMsg(
            `이미 "${finalPath}"의 "${trimmedVer}" 버전이 존재합니다. 다른 버전명을 입력하세요.`
          );
        } else {
          setErrorMsg(`코드 저장 실패: ${error?.message || '알 수 없는 오류'}`);
        }
        return;
      }

      // 경로가 바뀌었다면 같은 파일의 나머지 버전 스냅샷들도 함께 새 경로로 이동
      if (isPathChangedInEdit && editSiblingVersions.length > 0) {
        const siblingIds = editSiblingVersions.map((s) => s.id);
        const { error: moveErr } = await supabase
          .from('program_codes')
          .update({ file_name: finalPath })
          .in('id', siblingIds);

        if (moveErr) {
          setIsSaving(false);
          setErrorMsg(
            `현재 버전은 저장되었으나 이전 버전 경로 이동 실패: ${moveErr.message}`
          );
          return;
        }
      }

      setIsSaving(false);
      onSaved(
        data.id as string,
        finalPath,
        isPathChangedInEdit && editSiblingVersions.length > 0
          ? `[OK] ${finalPath} (${trimmedVer}) 수정 및 이전 버전 ${editSiblingVersions.length}건 경로 이동 완료`
          : `[OK] ${finalPath} (${trimmedVer}) 수정 완료`
      );
      return;
    }

    const { data, error } = await supabase
      .from('program_codes')
      .insert(payload)
      .select('id')
      .single();
    setIsSaving(false);

    if (error || !data) {
      if (error?.code === '23505') {
        setErrorMsg(
          `이미 "${finalPath}"의 "${trimmedVer}" 버전이 존재합니다. 다른 버전명을 입력하세요.`
        );
      } else {
        setErrorMsg(`코드 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      }
      return;
    }

    onSaved(
      data.id as string,
      finalPath,
      `[OK] ${finalPath} (${trimmedVer}) 스냅샷 저장 완료`
    );
  };

  const handleDelete = async () => {
    if (mode.kind !== 'edit') return;
    const target = mode.targetCode;
    const normalizedPath = normalizeCodeFilePath(target.file_name);
    if (
      !window.confirm(
        `"${normalizedPath} (${target.version})" 스냅샷을 삭제할까요?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('program_codes')
      .update({
        deleted_at: makeSafeDeletedAt(target.created_at),
        is_latest: false,
      })
      .eq('id', target.id);

    if (error) {
      setIsDeleting(false);
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    // 삭제한 버전이 최신(is_latest)이었다면 같은 파일의 직전 최신 버전을 자동 승격
    if (target.is_latest) {
      const remaining = allCodes
        .filter(
          (c) =>
            c.id !== target.id &&
            normalizeCodeFilePath(c.file_name) === normalizedPath
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      if (remaining[0]) {
        await supabase
          .from('program_codes')
          .update({ is_latest: true })
          .eq('id', remaining[0].id);
      }
    }

    setIsDeleting(false);
    onSaved(
      null,
      normalizedPath,
      `[DEL] ${normalizedPath} (${target.version}) 삭제 완료`
    );
  };

  const inputCls = `w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded-lg px-3 py-2 text-xs font-mono ${t.textBright} outline-none`;
  const labelCls = `block text-[11px] font-mono font-bold ${t.textDim} mb-1`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${t.panelBg} border-2 ${t.borderStrong} rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden font-mono`}
      >
        <div
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-3.5 flex items-center justify-between gap-2 shrink-0`}
        >
          <h3 className={`text-sm font-black ${t.textBright} truncate`}>
            {isEdit
              ? `$ vim ${normalizeCodeFilePath(mode.targetCode.file_name)} (${mode.targetCode.version})`
              : isNewVer
              ? `$ git tag --new-version ${normalizeCodeFilePath(mode.baseCode.file_name)}`
              : '$ touch --new-source-file'}
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={localFileInputRef}
              type="file"
              onChange={handleLoadLocalFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => localFileInputRef.current?.click()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border ${t.borderStrong} ${t.textBright} hover:bg-white/10 text-[11px] font-bold cursor-pointer`}
              title="로컬 소스 파일을 선택해 파일명·언어·본문을 자동으로 채웁니다"
            >
              <FileUp className="w-3.5 h-3.5" /> 로컬 파일 불러오기
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`p-1 rounded hover:bg-white/10 ${t.text} cursor-pointer`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-3.5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-950/90 border border-rose-500/60 text-rose-300 text-xs font-bold p-3 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 디렉터리 + 파일명 + 언어 + 버전 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className={labelCls}>DIRECTORY (선택 · 비우면 루트)</label>
              <input
                type="text"
                list="program-code-dir-suggestions"
                value={dirPath}
                readOnly={isNewVer}
                onChange={(e) => setDirPath(e.target.value)}
                placeholder="예: core 또는 ui/dialogs"
                className={`${inputCls} ${isNewVer ? 'opacity-70' : ''}`}
              />
              <datalist id="program-code-dir-suggestions">
                {existingDirSuggestions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-4">
              <label className={labelCls}>FILE_NAME *</label>
              <input
                type="text"
                value={fileName}
                readOnly={isNewVer}
                onChange={(e) => {
                  const val = e.target.value;
                  setFileName(val);
                  if (!isEdit && !isNewVer) {
                    const detected = detectLanguageFromFileName(val, language);
                    if (detected !== '기타') setLanguage(detected);
                  }
                }}
                placeholder="예: main_window.py, config.py"
                required
                className={`${inputCls} ${isNewVer ? 'opacity-70' : ''}`}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>LANGUAGE *</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as CodeLanguage)}
                className={inputCls}
              >
                {CODE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>VERSION *</label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="v1.0.0"
                required
                className={inputCls}
              />
            </div>
          </div>

          {/* 저장 경로 미리보기 + 이전 버전 동시 이동 안내 */}
          {combinedPath && (
            <div
              className={`px-3 py-1.5 rounded-lg bg-black/30 border ${t.border} flex flex-wrap items-center justify-between gap-2 text-[11px]`}
            >
              <span>
                <span className={`${t.textDim} mr-1.5`}>SAVE_PATH:</span>
                <strong className={t.textBright}>./{combinedPath}</strong>
              </span>
              {isPathChangedInEdit && editSiblingVersions.length > 0 && (
                <span className="text-amber-300 font-bold">
                  ※ 이전 버전 스냅샷 {editSiblingVersions.length}건도 새 경로로 함께 이동됩니다.
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-5 text-xs">
            <label
              className={`inline-flex items-center gap-2 cursor-pointer ${t.text}`}
            >
              <input
                type="checkbox"
                checked={isEntryFile}
                onChange={(e) => setIsEntryFile(e.target.checked)}
                className="accent-emerald-500"
              />
              메인 실행 파일 (is_entry_file)
            </label>

            <label
              className={`inline-flex items-center gap-2 cursor-pointer ${t.text}`}
            >
              <input
                type="checkbox"
                checked={isLatest}
                onChange={(e) => setIsLatest(e.target.checked)}
                className="accent-emerald-500"
              />
              최신 버전으로 지정 (is_latest, 기존 최신은 자동 해제)
            </label>
          </div>

          <div>
            <label className={labelCls}>CHANGELOG (버전별 수정 메모)</label>
            <input
              type="text"
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
              placeholder="예: 바이트 청크 해시 적용으로 대용량 메모리 사용량 개선"
              className={inputCls}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className={`text-[11px] font-bold ${t.textDim}`}>
                SOURCE_CODE *
              </label>
              <span className={`text-[10px] ${t.textDim}`}>
                {sourceCode ? sourceCode.split('\n').length : 0} lines
              </span>
            </div>
            <textarea
              rows={13}
              spellCheck={false}
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder="# 소스 코드를 붙여넣거나 상단 [로컬 파일 불러오기]를 이용하세요..."
              required
              className="w-full bg-[#0b0e14] border border-white/15 focus:border-emerald-400 rounded-lg p-3 text-xs font-mono text-slate-100 leading-6 outline-none resize-y"
            />
          </div>

          <div
            className={`flex items-center justify-between pt-3 border-t ${t.border}`}
          >
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  DELETE
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-3.5 py-1.5 text-xs font-bold border ${t.border} ${t.textDim} hover:bg-white/5 rounded-lg cursor-pointer`}
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} rounded-lg cursor-pointer disabled:opacity-50`}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                SAVE SNAPSHOT
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* =========================================================
 * 로컬 폴더 일괄 임포트 모달 (디렉터리 구조 유지)
 * ========================================================= */
type RawScannedFile = {
  rawRelativePath: string;
  content: string;
  lineCount: number;
};

type ImportCandidate = {
  id: string;
  finalPath: string;
  language: CodeLanguage;
  sourceCode: string;
  lineCount: number;
  status: 'new' | 'update' | 'unchanged';
  targetVersion: string;
  preserveEntryFlag: boolean;
  selected: boolean;
};

function shouldSkipRelativePath(relPath: string): boolean {
  const normalized = normalizeCodeFilePath(relPath);
  if (!normalized) return true;
  const segments = normalized.split('/');
  const fileNameLower = segments[segments.length - 1].toLowerCase();

  if (IGNORED_FILE_NAMES.has(fileNameLower)) return true;

  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIR_NAMES.has(segments[i].toLowerCase())) {
      return true;
    }
  }

  const dotIdx = fileNameLower.lastIndexOf('.');
  if (dotIdx >= 0) {
    const ext = fileNameLower.slice(dotIdx);
    if (IGNORED_BINARY_EXTS.has(ext)) return true;
  }

  return false;
}

function FolderImportModal({
  crtTheme,
  program,
  fileGroups,
  existingDirSuggestions,
  onClose,
  onImported,
}: {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  fileGroups: FileGroup[];
  existingDirSuggestions: string[];
  onClose: () => void;
  onImported: (firstPath: string | null, msg: string) => void;
}) {
  const t = CRT_THEME_STYLES[crtTheme];
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [stripRootFolder, setStripRootFolder] = useState(true);
  const [targetPrefixDir, setTargetPrefixDir] = useState('');
  const [initialVersion, setInitialVersion] = useState('v1.0.0');
  const [batchChangelog, setBatchChangelog] = useState('로컬 폴더 일괄 임포트');

  const [rawFiles, setRawFiles] = useState<RawScannedFile[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // React/TS 호환을 위해 DOM 속성으로 webkitdirectory 직접 설정
  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  const existingGroupMap = useMemo(
    () => new Map(fileGroups.map((g) => [g.filePath, g])),
    [fileGroups]
  );

  // 스캔된 원본 파일 + 옵션(루트 제거, 대상 폴더, 초기 버전) 기준으로 임포트 후보 실시간 계산
  const candidates = useMemo<ImportCandidate[]>(() => {
    const fallbackLang = (
      CODE_LANGUAGES.includes(program.primary_language as CodeLanguage)
        ? program.primary_language
        : '기타'
    ) as CodeLanguage;

    const firstSegments = new Set(
      rawFiles
        .map((rf) => rf.rawRelativePath.split('/')[0])
        .filter(Boolean)
    );
    const hasSingleCommonRoot =
      rawFiles.length > 0 &&
      firstSegments.size === 1 &&
      rawFiles.every((rf) => rf.rawRelativePath.includes('/'));

    const cleanInitVer = initialVersion.trim() || 'v1.0.0';

    return rawFiles
      .map((rf) => {
        let rel = rf.rawRelativePath;
        if (stripRootFolder && hasSingleCommonRoot) {
          rel = rel.slice(rel.indexOf('/') + 1);
        }
        const finalPath = joinCodeFilePath(targetPrefixDir, rel);
        if (!finalPath) return null;

        const existing = existingGroupMap.get(finalPath);
        let status: ImportCandidate['status'] = 'new';
        let targetVersion = cleanInitVer;
        let preserveEntryFlag = false;

        if (existing) {
          preserveEntryFlag = existing.latest.is_entry_file;
          if (existing.latest.source_code === rf.content) {
            status = 'unchanged';
            targetVersion = existing.latest.version;
          } else {
            status = 'update';
            targetVersion = suggestUniqueNextVersion(
              existing.latest.version,
              existing.versions.map((v) => v.version)
            );
          }
        }

        const defaultChecked = status !== 'unchanged';
        const selected =
          selectedMap[rf.rawRelativePath] !== undefined
            ? selectedMap[rf.rawRelativePath]
            : defaultChecked;

        return {
          id: rf.rawRelativePath,
          finalPath,
          language: detectLanguageFromFileName(finalPath, fallbackLang),
          sourceCode: rf.content,
          lineCount: rf.lineCount,
          status,
          targetVersion,
          preserveEntryFlag,
          selected,
        };
      })
      .filter((c): c is ImportCandidate => c !== null)
      .sort((a, b) => a.finalPath.localeCompare(b.finalPath));
  }, [
    rawFiles,
    stripRootFolder,
    targetPrefixDir,
    initialVersion,
    existingGroupMap,
    selectedMap,
    program.primary_language,
  ]);

  const handleFolderSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setIsScanning(true);
    setErrorMsg('');
    setSelectedMap({});

    const scanned: RawScannedFile[] = [];
    let skipped = 0;

    for (const file of fileList) {
      const rel = normalizeCodeFilePath(
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          file.name
      );

      if (shouldSkipRelativePath(rel) || file.size > MAX_IMPORT_FILE_BYTES) {
        skipped += 1;
        continue;
      }

      try {
        const text = await file.text();
        if (!text.trim() || text.includes('\u0000')) {
          skipped += 1;
          continue;
        }
        scanned.push({
          rawRelativePath: rel,
          content: text,
          lineCount: text.split('\n').length,
        });
      } catch {
        skipped += 1;
      }
    }

    setRawFiles(scanned);
    setSkippedCount(skipped);
    setIsScanning(false);

    if (scanned.length === 0) {
      setErrorMsg(
        '임포트 가능한 텍스트 소스 파일을 찾지 못했습니다. (바이너리·빈 파일·제외 폴더 제외)'
      );
    }
  };

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => c.selected),
    [candidates]
  );

  const toggleAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    candidates.forEach((c) => {
      next[c.id] = checked && c.status !== 'unchanged';
    });
    setSelectedMap(next);
  };

  const handleImportSubmit = async () => {
    if (selectedCandidates.length === 0) {
      setErrorMsg('임포트할 파일을 1개 이상 선택하세요.');
      return;
    }

    setIsImporting(true);
    setErrorMsg('');

    const rowsToInsert = selectedCandidates.map((c) => ({
      program_id: program.id,
      file_name: c.finalPath,
      language: c.language,
      version: c.targetVersion,
      is_entry_file: c.preserveEntryFlag,
      is_latest: true,
      source_code: c.sourceCode,
      code_hash: 'pending',
      changelog: batchChangelog.trim() || null,
    }));

    // 20건씩 청크 단위 일괄 등록
    const CHUNK_SIZE = 20;
    for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
      const chunk = rowsToInsert.slice(i, i + CHUNK_SIZE);
      const { error } = await supabase.from('program_codes').insert(chunk);
      if (error) {
        setIsImporting(false);
        setErrorMsg(`일괄 임포트 실패: ${error.message}`);
        return;
      }
    }

    setIsImporting(false);
    const newCount = selectedCandidates.filter((c) => c.status === 'new').length;
    const updCount = selectedCandidates.filter(
      (c) => c.status === 'update'
    ).length;

    onImported(
      selectedCandidates[0]?.finalPath || null,
      `[OK] 폴더 임포트 완료 (신규 ${newCount}건, 새 버전 ${updCount}건)`
    );
  };

  const inputCls = `w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded-lg px-3 py-1.5 text-xs font-mono ${t.textBright} outline-none`;
  const labelCls = `block text-[11px] font-mono font-bold ${t.textDim} mb-1`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${t.panelBg} border-2 ${t.borderStrong} rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden font-mono`}
      >
        <div
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-3.5 flex items-center justify-between shrink-0`}
        >
          <div className="flex items-center gap-2">
            <FolderInput className={`w-4 h-4 ${t.textBright}`} />
            <h3 className={`text-sm font-black ${t.textBright}`}>
              $ import --folder ./ (디렉터리 구조 일괄 등록)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded hover:bg-white/10 ${t.text} cursor-pointer`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-950/90 border border-rose-500/60 text-rose-300 text-xs font-bold p-3 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 폴더 선택 영역 */}
          <div
            className={`${t.inputBg} border border-dashed ${t.borderStrong} rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
          >
            <div className="space-y-1">
              <div className={`text-xs font-bold ${t.textBright}`}>
                로컬 프로젝트 폴더를 선택하면 하위 디렉터리 구조 그대로 스캔합니다.
              </div>
              <div className={`text-[11px] ${t.textDim}`}>
                자동 제외: .git, node_modules, __pycache__, .venv, dist, build, 바이너리·512KB 초과 파일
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
              disabled={isScanning || isImporting}
              onClick={() => folderInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} cursor-pointer shrink-0 disabled:opacity-50`}
            >
              {isScanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderInput className="w-3.5 h-3.5" />
              )}
              폴더 선택
            </button>
          </div>

          {/* 임포트 옵션 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className={labelCls}>대상 상위 폴더 (선택)</label>
              <input
                type="text"
                list="folder-import-dir-suggestions"
                value={targetPrefixDir}
                onChange={(e) => setTargetPrefixDir(e.target.value)}
                placeholder="비우면 루트(./)에 배치"
                className={inputCls}
              />
              <datalist id="folder-import-dir-suggestions">
                {existingDirSuggestions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-3">
              <label className={labelCls}>신규 파일 버전</label>
              <input
                type="text"
                value={initialVersion}
                onChange={(e) => setInitialVersion(e.target.value)}
                placeholder="v1.0.0"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-5">
              <label className={labelCls}>일괄 CHANGELOG</label>
              <input
                type="text"
                value={batchChangelog}
                onChange={(e) => setBatchChangelog(e.target.value)}
                placeholder="예: 초기 소스 일괄 등록"
                className={inputCls}
              />
            </div>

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
                선택한 최상위 폴더명 제외 (예: my_app/core/config.py → core/config.py)
              </label>
            </div>
          </div>

          {/* 스캔 결과 목록 */}
          {candidates.length > 0 && (
            <div className={`${t.inputBg} border ${t.border} rounded-xl overflow-hidden`}>
              <div
                className={`${t.panelAltBg} border-b ${t.border} px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]`}
              >
                <span className={t.textBright}>
                  스캔 {candidates.length}건 (선택{' '}
                  <strong>{selectedCandidates.length}건</strong>
                  {skippedCount > 0 ? ` · 자동 제외 ${skippedCount}건` : ''})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAll(true)}
                    className={`${t.textBright} hover:underline cursor-pointer`}
                  >
                    변경분 전체선택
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

              <div className="max-h-[280px] overflow-y-auto divide-y divide-white/5">
                {candidates.map((item) => (
                  <label
                    key={item.id}
                    className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer ${t.rowHover} ${
                      item.status === 'unchanged' ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        disabled={item.status === 'unchanged'}
                        checked={item.selected}
                        onChange={(e) =>
                          setSelectedMap((prev) => ({
                            ...prev,
                            [item.id]: e.target.checked,
                          }))
                        }
                        className="accent-emerald-500 shrink-0"
                      />
                      <span className={`truncate font-bold ${t.textBright}`}>
                        {item.finalPath}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[10px]">
                      <span className={t.textDim}>{item.language}</span>
                      <span className={t.textDim}>{item.lineCount}L</span>
                      {item.status === 'new' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 font-bold">
                          NEW · {item.targetVersion}
                        </span>
                      )}
                      {item.status === 'update' && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-950/90 border border-sky-500/60 text-sky-300 font-bold">
                          UPDATE → {item.targetVersion}
                        </span>
                      )}
                      {item.status === 'unchanged' && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-400 font-bold">
                          SAME (스킵)
                        </span>
                      )}
                    </div>
                  </label>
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
              onClick={onClose}
              className={`px-3.5 py-1.5 text-xs font-bold border ${t.border} ${t.textDim} hover:bg-white/5 rounded-lg cursor-pointer`}
            >
              CANCEL
            </button>
            <button
              type="button"
              disabled={isImporting || selectedCandidates.length === 0}
              onClick={handleImportSubmit}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} rounded-lg cursor-pointer disabled:opacity-40`}
            >
              {isImporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              IMPORT SELECTED ({selectedCandidates.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}