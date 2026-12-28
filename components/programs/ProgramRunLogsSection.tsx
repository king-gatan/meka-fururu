'use client';

import { useState, useMemo } from 'react';
import {
  Plus,
  Activity,
  Pencil,
  Trash2,
  Save,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type CrtTheme,
  type ProgramSummaryItem,
  type ProgramCodeItem,
  type ProgramRunLogItem,
  type RunStatus,
  type TriggerSource,
  CRT_THEME_STYLES,
  RUN_STATUSES,
  RUN_STATUS_BADGE,
  TRIGGER_SOURCES,
  sanitizeFourDigitDateTime,
  isValidFourDigitDateTime,
  formatKstDateTime,
  toDateTimeLocalValue,
  formatDurationSec,
  makeSafeDeletedAt,
} from '@/lib/programTypes';

type Props = {
  crtTheme: CrtTheme;
  program: ProgramSummaryItem;
  codes: ProgramCodeItem[];
  runLogs: ProgramRunLogItem[];
  onChanged: (msg: string) => void;
};

export default function ProgramRunLogsSection({
  crtTheme,
  program,
  codes,
  runLogs,
  onChanged,
}: Props) {
  const t = CRT_THEME_STYLES[crtTheme];
  const [formOpen, setFormOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<ProgramRunLogItem | null>(null);

  const versionSuggestions = useMemo(
    () => Array.from(new Set(codes.map((c) => c.version).filter(Boolean))),
    [codes]
  );

  const stats = useMemo(() => {
    const total = runLogs.length;
    const ok = runLogs.filter((l) => l.run_status === '성공').length;
    const rate = total > 0 ? Math.round((ok / total) * 100) : 0;
    return { total, ok, rate };
  }, [runLogs]);

  return (
    <div className="space-y-3 font-mono">
      {/* 상단 실행 요약 + 추가 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`flex flex-wrap items-center gap-3 text-xs ${t.textDim}`}>
          <span>
            RUNS: <strong className={t.textBright}>{stats.total}</strong>
          </span>
          <span>
            SUCCESS_RATE:{' '}
            <strong className={t.textBright}>
              {stats.total > 0 ? `${stats.rate}% (${stats.ok}/${stats.total})` : '-'}
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingLog(null);
            setFormOpen(true);
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} cursor-pointer`}
        >
          <Plus className="w-3.5 h-3.5" /> LOG RUN
        </button>
      </div>

      {runLogs.length === 0 ? (
        <div
          className={`${t.inputBg} border border-dashed ${t.border} rounded-xl py-16 text-center space-y-3`}
        >
          <Activity className={`w-8 h-8 mx-auto ${t.textDim} opacity-60`} />
          <p className={`text-xs font-bold ${t.textDim}`}>
            아직 기록된 실행 이력이 없습니다.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingLog(null);
              setFormOpen(true);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border ${t.borderStrong} ${t.textBright} hover:bg-white/5 text-xs font-bold cursor-pointer`}
          >
            <Plus className="w-3.5 h-3.5" /> 첫 실행 결과 기록하기
          </button>
        </div>
      ) : (
        <div className={`${t.inputBg} border ${t.border} rounded-xl overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[680px]">
              <thead>
                <tr className={`${t.panelAltBg} border-b ${t.border} ${t.textDim}`}>
                  <th className="py-2.5 px-3 text-left font-bold w-40">
                    STARTED_AT
                  </th>
                  <th className="py-2.5 px-2.5 text-center font-bold w-24">
                    STATUS
                  </th>
                  <th className="py-2.5 px-2.5 text-center font-bold w-20">
                    TRIGGER
                  </th>
                  <th className="py-2.5 px-2.5 text-center font-bold w-20">
                    VER
                  </th>
                  <th className="py-2.5 px-2.5 text-right font-bold w-20">
                    DUR
                  </th>
                  <th className="py-2.5 px-2.5 text-right font-bold w-20">
                    ITEMS
                  </th>
                  <th className="py-2.5 px-3 text-left font-bold">SUMMARY</th>
                  <th className="py-2.5 px-2 text-center font-bold w-12">
                    EDIT
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {runLogs.map((log) => (
                  <tr key={log.id} className={t.rowHover}>
                    <td className={`py-2.5 px-3 whitespace-nowrap ${t.text}`}>
                      {formatKstDateTime(log.started_at, true)}
                    </td>
                    <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${
                          RUN_STATUS_BADGE[log.run_status]
                        }`}
                      >
                        {log.run_status}
                      </span>
                    </td>
                    <td className={`py-2.5 px-2.5 text-center ${t.textDim}`}>
                      {log.trigger_source}
                    </td>
                    <td className={`py-2.5 px-2.5 text-center ${t.textBright}`}>
                      {log.code_version || '-'}
                    </td>
                    <td className={`py-2.5 px-2.5 text-right ${t.text}`}>
                      {formatDurationSec(log.duration_sec)}
                    </td>
                    <td className={`py-2.5 px-2.5 text-right ${t.text}`}>
                      {log.processed_count !== null
                        ? log.processed_count.toLocaleString('ko-KR')
                        : '-'}
                    </td>
                    <td className={`py-2.5 px-3 ${t.textBright} break-words`}>
                      {log.summary?.trim() || (
                        <span className="opacity-35">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLog(log);
                          setFormOpen(true);
                        }}
                        className={`p-1 rounded border ${t.border} hover:bg-white/10 ${t.text} cursor-pointer`}
                        title="실행 로그 편집"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 실행 로그 추가 / 편집 모달 */}
      {formOpen && (
        <RunLogFormModal
          crtTheme={crtTheme}
          programId={program.id}
          versionSuggestions={versionSuggestions}
          initialLog={editingLog}
          onClose={() => {
            setFormOpen(false);
            setEditingLog(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingLog(null);
            onChanged(msg);
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 실행 로그 UPSERT / 삭제 모달
 * ========================================================= */
function RunLogFormModal({
  crtTheme,
  programId,
  versionSuggestions,
  initialLog,
  onClose,
  onSaved,
}: {
  crtTheme: CrtTheme;
  programId: string;
  versionSuggestions: string[];
  initialLog: ProgramRunLogItem | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const t = CRT_THEME_STYLES[crtTheme];
  const isEdit = Boolean(initialLog);

  const [runStatus, setRunStatus] = useState<RunStatus>(
    initialLog?.run_status || '성공'
  );
  const [triggerSource, setTriggerSource] = useState<TriggerSource>(
    initialLog?.trigger_source || '수동'
  );
  const [codeVersion, setCodeVersion] = useState(
    initialLog?.code_version || versionSuggestions[0] || ''
  );
  const [startedAtLocal, setStartedAtLocal] = useState(() =>
    initialLog
      ? toDateTimeLocalValue(initialLog.started_at)
      : toDateTimeLocalValue(new Date().toISOString())
  );
  const [finishedAtLocal, setFinishedAtLocal] = useState(() =>
    initialLog?.finished_at ? toDateTimeLocalValue(initialLog.finished_at) : ''
  );
  const [durationSec, setDurationSec] = useState(
    initialLog?.duration_sec !== null && initialLog?.duration_sec !== undefined
      ? String(initialLog.duration_sec)
      : ''
  );
  const [processedCount, setProcessedCount] = useState(
    initialLog?.processed_count !== null &&
      initialLog?.processed_count !== undefined
      ? String(initialLog.processed_count)
      : ''
  );
  const [summary, setSummary] = useState(initialLog?.summary || '');

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidFourDigitDateTime(startedAtLocal)) {
      return setErrorMsg(
        '실행 시작 시각을 올바른 4자리 연도(YYYY-MM-DD HH:mm)로 입력하세요.'
      );
    }
    if (finishedAtLocal && !isValidFourDigitDateTime(finishedAtLocal)) {
      return setErrorMsg(
        '실행 종료 시각을 올바른 4자리 연도(YYYY-MM-DD HH:mm)로 입력하세요.'
      );
    }

    const startIso = new Date(startedAtLocal).toISOString();
    const finishIso = finishedAtLocal
      ? new Date(finishedAtLocal).toISOString()
      : null;

    if (finishIso && new Date(finishIso) < new Date(startIso)) {
      return setErrorMsg('종료 시각은 시작 시각보다 빠를 수 없습니다.');
    }

    const parsedDur =
      durationSec.trim() !== '' ? Number(durationSec) : null;
    if (parsedDur !== null && (Number.isNaN(parsedDur) || parsedDur < 0)) {
      return setErrorMsg('소요 시간(초)은 0 이상의 숫자로 입력하세요.');
    }

    const parsedCount =
      processedCount.trim() !== '' ? parseInt(processedCount, 10) : null;
    if (parsedCount !== null && (Number.isNaN(parsedCount) || parsedCount < 0)) {
      return setErrorMsg('처리 건수는 0 이상의 정수로 입력하세요.');
    }

    const payload = {
      program_id: programId,
      code_version: codeVersion.trim() || null,
      run_status: runStatus,
      trigger_source: triggerSource,
      started_at: startIso,
      finished_at: finishIso,
      duration_sec: parsedDur,
      processed_count: parsedCount,
      summary: summary.trim() || null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('program_run_logs')
          .update(payload)
          .eq('id', initialLog!.id)
      : await supabase.from('program_run_logs').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`실행 로그 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit ? '[OK] 실행 로그가 수정되었습니다.' : '[OK] 새 실행 로그가 기록되었습니다.'
    );
  };

  const handleDelete = async () => {
    if (!initialLog) return;
    if (!window.confirm('이 실행 로그를 삭제할까요?')) return;

    setIsDeleting(true);
    const { error } = await supabase
      .from('program_run_logs')
      .update({ deleted_at: makeSafeDeletedAt(initialLog.created_at) })
      .eq('id', initialLog.id);
    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onSaved('[DEL] 실행 로그가 삭제되었습니다.');
  };

  const validStartMin = isValidFourDigitDateTime(startedAtLocal)
    ? startedAtLocal
    : '1900-01-01T00:00';

  const inputCls = `w-full ${t.inputBg} border ${t.border} ${t.focusBorder} rounded-lg px-3 py-2 text-xs font-mono ${t.textBright} outline-none`;
  const labelCls = `block text-[11px] font-mono font-bold ${t.textDim} mb-1`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${t.panelBg} border-2 ${t.borderStrong} rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden font-mono`}
      >
        <div
          className={`${t.panelAltBg} border-b ${t.border} px-5 py-3.5 flex items-center justify-between shrink-0`}
        >
          <h3 className={`text-sm font-black ${t.textBright}`}>
            {isEdit ? '$ edit --run-log' : '$ log --new-execution'}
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

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className={labelCls}>RUN_STATUS *</label>
              <select
                value={runStatus}
                onChange={(e) => setRunStatus(e.target.value as RunStatus)}
                className={inputCls}
              >
                {RUN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>TRIGGER *</label>
              <select
                value={triggerSource}
                onChange={(e) =>
                  setTriggerSource(e.target.value as TriggerSource)
                }
                className={inputCls}
              >
                {TRIGGER_SOURCES.map((tr) => (
                  <option key={tr} value={tr}>
                    {tr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>CODE_VERSION</label>
              <input
                type="text"
                list="program-code-version-list"
                value={codeVersion}
                onChange={(e) => setCodeVersion(e.target.value)}
                placeholder="v1.0.0"
                className={inputCls}
              />
              <datalist id="program-code-version-list">
                {versionSuggestions.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>STARTED_AT *</label>
              <input
                type="datetime-local"
                min="1900-01-01T00:00"
                max="9999-12-31T23:59"
                value={startedAtLocal}
                onChange={(e) =>
                  setStartedAtLocal(sanitizeFourDigitDateTime(e.target.value))
                }
                required
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>FINISHED_AT (선택)</label>
              <input
                type="datetime-local"
                min={validStartMin}
                max="9999-12-31T23:59"
                value={finishedAtLocal}
                onChange={(e) =>
                  setFinishedAtLocal(sanitizeFourDigitDateTime(e.target.value))
                }
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>DURATION_SEC (비우면 자동계산)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={durationSec}
                onChange={(e) => setDurationSec(e.target.value)}
                placeholder="예: 12.5"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>PROCESSED_COUNT (처리 건수)</label>
              <input
                type="number"
                min="0"
                value={processedCount}
                onChange={(e) => setProcessedCount(e.target.value)}
                placeholder="예: 142"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>SUMMARY / ERROR_OUTPUT</label>
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="실행 결과 요약 또는 핵심 에러 메시지"
              className={`${inputCls} leading-relaxed`}
            />
          </div>

          <div className={`flex items-center justify-between pt-3 border-t ${t.border}`}>
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 rounded-lg cursor-pointer disabled:opacity-50"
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
                className={`inline-flex items-center gap-1 px-4 py-1.5 text-xs font-black ${t.accentBg} ${t.accentHoverBg} ${t.accentText} rounded-lg cursor-pointer disabled:opacity-50`}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                SAVE LOG
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}