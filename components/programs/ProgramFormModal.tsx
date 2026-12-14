'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Terminal,
  Star,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type CrtTheme,
  type ProjectOption,
  type ProgramSummaryItem,
  type ProgramType,
  type ProgramStatus,
  type ProgramLanguage,
  type ExecutionType,
  CRT_THEME_STYLES,
  PROGRAM_TYPES,
  PROGRAM_STATUSES,
  PROGRAM_LANGUAGES,
  EXECUTION_TYPES,
  makeSafeDeletedAt,
} from '@/lib/programTypes';

type Props = {
  crtTheme: CrtTheme;
  projects: ProjectOption[];
  initialProgram: ProgramSummaryItem | null;
  onClose: () => void;
  onSaved: (programId: string, message: string) => void;
  onDeleted: (programId: string, message: string) => void;
};

export default function ProgramFormModal({
  crtTheme,
  projects,
  initialProgram,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const t = CRT_THEME_STYLES[crtTheme];
  const isEdit = Boolean(initialProgram);

  const [name, setName] = useState(initialProgram?.name || '');
  const [summary, setSummary] = useState(initialProgram?.summary || '');
  const [projectId, setProjectId] = useState(initialProgram?.project_id || '');
  const [programType, setProgramType] = useState<ProgramType>(
    initialProgram?.program_type || '자동화·봇'
  );
  const [status, setStatus] = useState<ProgramStatus>(
    initialProgram?.status || '운영중'
  );
  const [primaryLanguage, setPrimaryLanguage] = useState<ProgramLanguage>(
    initialProgram?.primary_language || 'Python'
  );
  const [techStackText, setTechStackText] = useState(
    (initialProgram?.tech_stack || []).join(', ')
  );

  const [executionType, setExecutionType] = useState<ExecutionType>(
    initialProgram?.execution_type || '수동실행'
  );
  const [scheduleExpr, setScheduleExpr] = useState(
    initialProgram?.schedule_expr || ''
  );
  const [hostEnvironment, setHostEnvironment] = useState(
    initialProgram?.host_environment || ''
  );
  const [runtimeEnv, setRuntimeEnv] = useState(
    initialProgram?.runtime_env || ''
  );
  const [localPath, setLocalPath] = useState(initialProgram?.local_path || '');
  const [entryPoint, setEntryPoint] = useState(
    initialProgram?.entry_point || ''
  );
  const [repoUrl, setRepoUrl] = useState(initialProgram?.repo_url || '');
  const [envVarKeysText, setEnvVarKeysText] = useState(
    (initialProgram?.env_var_keys || []).join(', ')
  );

  const [description, setDescription] = useState(
    initialProgram?.description || ''
  );
  const [usageGuide, setUsageGuide] = useState(
    initialProgram?.usage_guide || ''
  );
  const [isFavorite, setIsFavorite] = useState(
    initialProgram?.is_favorite ?? false
  );
  const [tagsText, setTagsText] = useState(
    (initialProgram?.tags || []).join(', ')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) return setErrorMsg('프로그램 이름을 입력하세요.');

    const trimmedRepo = repoUrl.trim();
    if (trimmedRepo && !/^https?:\/\//i.test(trimmedRepo)) {
      return setErrorMsg('GitHub 저장소 URL은 http:// 또는 https://로 시작해야 합니다.');
    }

    const techStack = Array.from(
      new Set(
        techStackText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const envVarKeys = Array.from(
      new Set(
        envVarKeysText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const tags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((s) => s.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      project_id: projectId || null,
      name: trimmedName,
      summary: summary.trim() || null,
      program_type: programType,
      status,
      primary_language: primaryLanguage,
      tech_stack: techStack,
      execution_type: executionType,
      schedule_expr: scheduleExpr.trim() || null,
      host_environment: hostEnvironment.trim() || null,
      runtime_env: runtimeEnv.trim() || null,
      local_path: localPath.trim() || null,
      entry_point: entryPoint.trim() || null,
      repo_url: trimmedRepo || null,
      env_var_keys: envVarKeys,
      description: description.trim() || null,
      usage_guide: usageGuide.trim() || null,
      is_favorite: isFavorite,
      tags,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('programs')
          .update(payload)
          .eq('id', initialProgram!.id)
          .select('id')
          .single()
      : await supabase.from('programs').insert(payload).select('id').single();
    setIsSaving(false);

    if (error || !data) {
      if (error?.code === '23505') {
        setErrorMsg('이미 동일한 이름의 활성 프로그램이 존재합니다.');
      } else {
        setErrorMsg(`저장 실패: ${error?.message || '알 수 없는 오류'}`);
      }
      return;
    }

    onSaved(
      data.id as string,
      isEdit
        ? `[OK] "${trimmedName}" 메타데이터가 갱신되었습니다.`
        : `[OK] "${trimmedName}" 프로그램이 등록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialProgram) return;
    if (
      !window.confirm(
        `"${initialProgram.name}" 프로그램을 삭제할까요?\n(소속 소스 코드 스냅샷과 실행 로그도 목록에서 숨겨집니다.)`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('programs')
      .update({ deleted_at: makeSafeDeletedAt(initialProgram.created_at) })
      .eq('id', initialProgram.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onDeleted(
      initialProgram.id,
      `[DEL] "${initialProgram.name}" 프로그램이 삭제되었습니다.`
    );
  };

  const inputCls = `w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded-lg px-3 py-2 text-xs font-mono ${t.textBright} outline-none placeholder:opacity-35`;
  const labelCls = `block text-[11px] font-mono font-bold ${t.textDim} mb-1`;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div
        className={`${t.panelBg} border-2 ${t.borderStrong} rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden font-mono`}
      >
        {/* 터미널 타이틀 바 */}
        <div
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-3.5 flex items-center justify-between shrink-0`}
        >
          <div className="flex items-center gap-2">
            <Terminal className={`w-4 h-4 ${t.textBright}`} />
            <h2 className={`text-sm sm:text-base font-black ${t.textBright}`}>
              {isEdit
                ? `$ edit --program "${initialProgram?.name}"`
                : '$ init --new-program'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded hover:bg-white/10 ${t.text} cursor-pointer`}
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

          {/* 1. 기본 식별 정보 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className={labelCls}>PROGRAM_NAME *</label>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: file-dedup-scanner, bgg-scraper"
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

            <div className="sm:col-span-9">
              <label className={labelCls}>SUMMARY (1줄 요약)</label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="예: 폴더 재귀 탐색 후 바이트 해시 기반 중복 파일 탐지 유틸"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-3 flex items-end">
              <button
                type="button"
                onClick={() => setIsFavorite((prev) => !prev)}
                className={`w-full py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  isFavorite
                    ? `${t.accentBg} ${t.accentText} border-transparent`
                    : `${t.inputBg} ${t.border} ${t.textDim} hover:opacity-100`
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                {isFavorite ? 'PINNED' : 'PIN 상단고정'}
              </button>
            </div>

            <div className="sm:col-span-4">
              <label className={labelCls}>PROGRAM_TYPE *</label>
              <select
                value={programType}
                onChange={(e) => setProgramType(e.target.value as ProgramType)}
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
          </div>

          {/* 2. 실행 환경 및 커맨드 */}
          <div className={`${t.panelAltBg} border ${t.border} rounded-lg p-3.5 space-y-3`}>
            <div className={`text-[11px] font-black ${t.textBright}`}>
              [EXECUTION_ENVIRONMENT]
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className={labelCls}>EXECUTION_TYPE *</label>
                <select
                  value={executionType}
                  onChange={(e) =>
                    setExecutionType(e.target.value as ExecutionType)
                  }
                  className={inputCls}
                >
                  {EXECUTION_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className={labelCls}>SCHEDULE / CRON</label>
                <input
                  type="text"
                  value={scheduleExpr}
                  onChange={(e) => setScheduleExpr(e.target.value)}
                  placeholder="예: 매일 08:30 / 0 */2 * * *"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-4">
                <label className={labelCls}>HOST_ENV</label>
                <input
                  type="text"
                  value={hostEnvironment}
                  onChange={(e) => setHostEnvironment(e.target.value)}
                  placeholder="예: Windows 로컬 PC, Docker"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>RUNTIME_ENV</label>
                <input
                  type="text"
                  value={runtimeEnv}
                  onChange={(e) => setRuntimeEnv(e.target.value)}
                  placeholder="예: Anaconda (ragenv) / Python 3.11"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>LOCAL_PATH</label>
                <input
                  type="text"
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                  placeholder="예: D:/projects/file_dedup"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>ENTRY_POINT (실행 커맨드)</label>
                <input
                  type="text"
                  value={entryPoint}
                  onChange={(e) => setEntryPoint(e.target.value)}
                  placeholder="예: python main.py --dry-run"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>REPO_URL (GitHub 등)</label>
                <input
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>TECH_STACK (쉼표 구분)</label>
                <input
                  type="text"
                  value={techStackText}
                  onChange={(e) => setTechStackText(e.target.value)}
                  placeholder="예: Selenium, pandas, tinytag"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>
                  ENV_VAR_KEYS (키 이름만, 비밀값 저장 금지)
                </label>
                <input
                  type="text"
                  value={envVarKeysText}
                  onChange={(e) => setEnvVarKeysText(e.target.value)}
                  placeholder="예: KAKAO_API_KEY, DB_URL"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 3. 상세 문서화 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>DESCRIPTION (동작 원리 · 설계 메모)</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="입력/출력 포맷, 동작 로직, 설계 배경"
                className={`${inputCls} leading-relaxed resize-y`}
              />
            </div>

            <div>
              <label className={labelCls}>USAGE_GUIDE (CLI 옵션 · 주의사항)</label>
              <textarea
                rows={4}
                value={usageGuide}
                onChange={(e) => setUsageGuide(e.target.value)}
                placeholder="실행 전 준비사항, 주요 인자 옵션, 트러블슈팅 팁"
                className={`${inputCls} leading-relaxed resize-y`}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>TAGS (쉼표 구분)</label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="예: 자동화, 파일정리, 배치"
              className={inputCls}
            />
          </div>

          {/* 하단 버튼 */}
          <div className={`flex items-center justify-between pt-3 border-t ${t.border}`}>
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  rm -rf (삭제)
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 text-xs font-bold border ${t.border} ${t.textDim} hover:bg-white/5 rounded-lg cursor-pointer`}
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className={`inline-flex items-center gap-1.5 px-5 py-2 text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} rounded-lg cursor-pointer disabled:opacity-50`}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? 'COMMIT UPDATE' : 'COMMIT CREATE'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}