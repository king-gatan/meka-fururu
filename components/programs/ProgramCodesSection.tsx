'use client';

import { useState, useEffect, useMemo } from 'react';
import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';
import {
  FileCode2,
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
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type CrtTheme,
  type ProgramSummaryItem,
  type ProgramCodeItem,
  type CodeLanguage,
  CRT_THEME_STYLES,
  CODE_LANGUAGES,
  mapToHljsLanguage,
  suggestNextVersion,
  formatKstDateTime,
  makeSafeDeletedAt,
} from '@/lib/programTypes';

type Props = {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  codes: ProgramCodeItem[];
  onChanged: (msg: string) => void;
};

type CodeModalMode =
  | { kind: 'new_file' }
  | { kind: 'new_version'; baseCode: ProgramCodeItem }
  | { kind: 'edit'; targetCode: ProgramCodeItem };

export default function ProgramCodesSection({
  crtTheme,
  program,
  codes,
  onChanged,
}: Props) {
  const t = CRT_THEME_STYLES[crtTheme];

  // file_name별 그룹핑 (is_entry_file 우선 -> 이름순, 내부는 최신 버전 우선)
  const fileGroups = useMemo(() => {
    const map = new Map<string, ProgramCodeItem[]>();
    codes.forEach((c) => {
      const key = c.file_name.trim();
      const list = map.get(key) || [];
      list.push(c);
      map.set(key, list);
    });

    return Array.from(map.entries())
      .map(([fileName, versions]) => {
        const sorted = [...versions].sort((a, b) => {
          if (a.is_latest !== b.is_latest) return a.is_latest ? -1 : 1;
          return b.created_at.localeCompare(a.created_at);
        });
        return {
          fileName,
          latest: sorted[0],
          versions: sorted,
        };
      })
      .sort((a, b) => {
        if (a.latest.is_entry_file !== b.latest.is_entry_file) {
          return a.latest.is_entry_file ? -1 : 1;
        }
        return a.fileName.localeCompare(b.fileName);
      });
  }, [codes]);

  const [selectedFileName, setSelectedFileName] = useState<string | null>(
    () => fileGroups[0]?.fileName || null
  );
  const [selectedCodeId, setSelectedCodeId] = useState<string | null>(
    () => fileGroups[0]?.latest.id || null
  );
  const [copied, setCopied] = useState(false);
  const [modalMode, setModalMode] = useState<CodeModalMode | null>(null);

  // 목록이 갱신되었을 때 유효한 파일·버전 자동 유지
  useEffect(() => {
    if (fileGroups.length === 0) {
      setSelectedFileName(null);
      setSelectedCodeId(null);
      return;
    }

    const foundGroup =
      fileGroups.find((g) => g.fileName === selectedFileName) || fileGroups[0];
    if (foundGroup.fileName !== selectedFileName) {
      setSelectedFileName(foundGroup.fileName);
    }

    const foundCode =
      foundGroup.versions.find((v) => v.id === selectedCodeId) ||
      foundGroup.latest;
    if (foundCode.id !== selectedCodeId) {
      setSelectedCodeId(foundCode.id);
    }
  }, [fileGroups, selectedFileName, selectedCodeId]);

  const activeGroup = useMemo(
    () => fileGroups.find((g) => g.fileName === selectedFileName) || null,
    [fileGroups, selectedFileName]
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
    const blob = new Blob([activeCode.source_code], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeCode.file_name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 font-mono">
      {/* 상단 액션 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`text-xs ${t.textDim}`}>
          FILES: <strong className={t.textBright}>{fileGroups.length}</strong> |
          SNAPSHOTS: <strong className={t.textBright}>{codes.length}</strong>
        </div>

        <button
          type="button"
          onClick={() => setModalMode({ kind: 'new_file' })}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} cursor-pointer`}
        >
          <Plus className="w-3.5 h-3.5" /> NEW FILE
        </button>
      </div>

      {fileGroups.length === 0 ? (
        <div
          className={`${t.inputBg} border border-dashed ${t.border} rounded-xl py-16 text-center space-y-3`}
        >
          <FileCode2 className={`w-8 h-8 mx-auto ${t.textDim} opacity-60`} />
          <p className={`text-xs font-bold ${t.textDim}`}>
            등록된 소스 코드 파일이 없습니다.
          </p>
          <button
            type="button"
            onClick={() => setModalMode({ kind: 'new_file' })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border ${t.borderStrong} ${t.textBright} hover:bg-white/5 text-xs font-bold cursor-pointer`}
          >
            <Plus className="w-3.5 h-3.5" /> 첫 소스 파일 등록하기
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* 좌측: 파일 탐색기 트리 */}
          <aside
            className={`lg:col-span-3 ${t.inputBg} border ${t.border} rounded-xl overflow-hidden`}
          >
            <div
              className={`${t.panelAltBg} border-b ${t.border} px-3 py-2 text-[11px] font-black ${t.textBright}`}
            >
              EXPLORER ./
            </div>
            <div className="divide-y divide-white/5 max-h-[480px] overflow-y-auto">
              {fileGroups.map((group) => {
                const isSelected = group.fileName === selectedFileName;
                return (
                  <button
                    key={group.fileName}
                    type="button"
                    onClick={() => {
                      setSelectedFileName(group.fileName);
                      setSelectedCodeId(group.latest.id);
                    }}
                    className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? `${t.panelAltBg} border-l-2 ${t.borderStrong}`
                        : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-xs font-bold truncate ${
                          isSelected ? t.textBright : t.text
                        }`}
                      >
                        {group.fileName}
                      </span>
                      {group.latest.is_entry_file && (
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded border shrink-0 ${t.chipBg}`}
                        >
                          ENTRY
                        </span>
                      )}
                    </div>
                    <div
                      className={`mt-1 flex items-center justify-between text-[10px] ${t.textDim}`}
                    >
                      <span>
                        {group.latest.version} ({group.versions.length}v)
                      </span>
                      <span>{group.latest.line_count}L</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* 우측: 코드 뷰어 */}
          {activeGroup && activeCode && (
            <div
              className={`lg:col-span-9 ${t.inputBg} border ${t.border} rounded-xl overflow-hidden flex flex-col`}
            >
              {/* 코드 파일 헤더 바 */}
              <div
                className={`${t.panelAltBg} border-b ${t.border} px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`text-xs sm:text-sm font-black ${t.textBright}`}>
                    {activeCode.file_name}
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
                    title="현재 버전 편집/삭제"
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
                    <span className={t.text}>{activeCode.code_hash.slice(0, 12)}</span>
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

      {/* 소스 코드 등록 / 새 버전 / 편집 모달 */}
      {modalMode && (
        <CodeFormModal
          crtTheme={crtTheme}
          program={program}
          mode={modalMode}
          allCodes={codes}
          onClose={() => setModalMode(null)}
          onSaved={(savedId, savedFileName, msg) => {
            setModalMode(null);
            if (savedFileName) setSelectedFileName(savedFileName);
            if (savedId) setSelectedCodeId(savedId);
            onChanged(msg);
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 소스 코드 UPSERT / 새 버전 / 삭제 모달
 * ========================================================= */
function CodeFormModal({
  crtTheme,
  program,
  mode,
  allCodes,
  onClose,
  onSaved,
}: {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  mode: CodeModalMode;
  allCodes: ProgramCodeItem[];
  onClose: () => void;
  onSaved: (savedId: string | null, fileName: string | null, msg: string) => void;
}) {
  const t = CRT_THEME_STYLES[crtTheme];
  const isEdit = mode.kind === 'edit';
  const isNewVer = mode.kind === 'new_version';

  const [fileName, setFileName] = useState(() => {
    if (mode.kind === 'edit') return mode.targetCode.file_name;
    if (mode.kind === 'new_version') return mode.baseCode.file_name;
    return '';
  });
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
      return suggestNextVersion(mode.baseCode.version);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedFile = fileName.trim();
    const trimmedVer = version.trim();
    if (!trimmedFile) return setErrorMsg('파일명을 입력하세요. (예: main.py)');
    if (!trimmedVer) return setErrorMsg('버전을 입력하세요. (예: v1.0.0)');
    if (!sourceCode.trim()) return setErrorMsg('소스 코드 본문을 입력하세요.');

    const payload = {
      program_id: program.id,
      file_name: trimmedFile,
      language,
      version: trimmedVer,
      is_entry_file: isEntryFile,
      is_latest: isLatest,
      source_code: sourceCode,
      code_hash: 'pending', // BEFORE INSERT/UPDATE 트리거가 MD5로 자동 덮어씀
      changelog: changelog.trim() || null,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('program_codes')
          .update(payload)
          .eq('id', mode.targetCode.id)
          .select('id')
          .single()
      : await supabase
          .from('program_codes')
          .insert(payload)
          .select('id')
          .single();
    setIsSaving(false);

    if (error || !data) {
      if (error?.code === '23505') {
        setErrorMsg(
          `이미 "${trimmedFile}"의 "${trimmedVer}" 버전이 존재합니다. 다른 버전명을 입력하세요.`
        );
      } else {
        setErrorMsg(`코드 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      }
      return;
    }

    onSaved(
      data.id as string,
      trimmedFile,
      isEdit
        ? `[OK] ${trimmedFile} (${trimmedVer}) 수정 완료`
        : `[OK] ${trimmedFile} (${trimmedVer}) 스냅샷 저장 완료`
    );
  };

  const handleDelete = async () => {
    if (mode.kind !== 'edit') return;
    const target = mode.targetCode;
    if (
      !window.confirm(
        `"${target.file_name} (${target.version})" 스냅샷을 삭제할까요?`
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
            c.file_name.trim() === target.file_name.trim()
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
      target.file_name,
      `[DEL] ${target.file_name} (${target.version}) 삭제 완료`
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
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-3.5 flex items-center justify-between shrink-0`}
        >
          <h3 className={`text-sm font-black ${t.textBright}`}>
            {isEdit
              ? `$ vim ${mode.targetCode.file_name} (${mode.targetCode.version})`
              : isNewVer
              ? `$ git tag --new-version ${mode.baseCode.file_name}`
              : '$ touch --new-source-file'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded hover:bg-white/10 ${t.text} cursor-pointer`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-3.5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-950/90 border border-rose-500/60 text-rose-300 text-xs font-bold p-3 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className={labelCls}>FILE_NAME *</label>
              <input
                type="text"
                value={fileName}
                readOnly={isNewVer}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="예: main.py, dedup.py, query.sql"
                required
                className={`${inputCls} ${isNewVer ? 'opacity-70' : ''}`}
              />
            </div>

            <div className="sm:col-span-4">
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

            <div className="sm:col-span-3">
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

          <div className="flex flex-wrap items-center gap-5 text-xs">
            <label className={`inline-flex items-center gap-2 cursor-pointer ${t.text}`}>
              <input
                type="checkbox"
                checked={isEntryFile}
                onChange={(e) => setIsEntryFile(e.target.checked)}
                className="accent-emerald-500"
              />
              메인 실행 파일 (is_entry_file)
            </label>

            <label className={`inline-flex items-center gap-2 cursor-pointer ${t.text}`}>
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
              rows={14}
              spellCheck={false}
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder="# 소스 코드를 붙여넣으세요..."
              required
              className="w-full bg-[#0b0e14] border border-white/15 focus:border-emerald-400 rounded-lg p-3 text-xs font-mono text-slate-100 leading-6 outline-none resize-y"
            />
          </div>

          <div className={`flex items-center justify-between pt-3 border-t ${t.border}`}>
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