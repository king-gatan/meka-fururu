'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type MandalartMain,
  type MandalartSub,
  type MandalartStatus,
  MANDALART_STATUSES,
  STATUS_BADGE_CLASS,
  sanitizeFourDigitDate,
  isValidFourDigitDate,
} from '@/lib/mandalartTypes';

type Props = {
  main: MandalartMain;
  slotNo: number;
  initialSub: MandalartSub | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function SubFormModal({
  main,
  slotNo,
  initialSub,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialSub);

  const [title, setTitle] = useState(initialSub?.title || '');
  const [status, setStatus] = useState<MandalartStatus>(
    initialSub?.status || '진행중'
  );
  const [progressPct, setProgressPct] = useState<number>(
    initialSub?.progress_pct ?? 0
  );
  const [startDate, setStartDate] = useState(initialSub?.start_date || '');
  const [endDate, setEndDate] = useState(initialSub?.end_date || '');
  const [actionMemo, setActionMemo] = useState(initialSub?.action_memo || '');
  const [reviewComment, setReviewComment] = useState(
    initialSub?.review_comment || ''
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleStatusChange = (nextStatus: MandalartStatus) => {
    setStatus(nextStatus);
    if (nextStatus === '완료') {
      setProgressPct(100);
    } else if (nextStatus === '미시작') {
      setProgressPct(0);
    } else if (progressPct === 100) {
      setProgressPct(90);
    }
  };

  const handleProgressChange = (nextPct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextPct)));
    setProgressPct(clamped);
    if (clamped === 100) {
      setStatus('완료');
    } else if (status === '완료') {
      setStatus('진행중');
    } else if (clamped > 0 && status === '미시작') {
      setStatus('진행중');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('세부 항목명을 입력하세요.');

    if (startDate && !isValidFourDigitDate(startDate)) {
      return setErrorMsg('시작 일자를 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (endDate && !isValidFourDigitDate(endDate)) {
      return setErrorMsg('종료 일자를 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (startDate && endDate && endDate < startDate) {
      return setErrorMsg('종료 일자는 시작 일자보다 빠를 수 없습니다.');
    }

    const finalPct =
      status === '완료' ? 100 : status === '미시작' ? 0 : progressPct;

    const payload = {
      main_id: main.id,
      slot_no: slotNo,
      title: trimmedTitle,
      start_date: startDate || null,
      end_date: endDate || null,
      status,
      progress_pct: finalPct,
      completed_at:
        status === '완료'
          ? initialSub?.completed_at || new Date().toISOString()
          : null,
      action_memo: actionMemo.trim() || null,
      review_comment: reviewComment.trim() || null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('mandalart_subs')
          .update(payload)
          .eq('id', initialSub!.id)
      : await supabase.from('mandalart_subs').insert(payload);
    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('같은 메인 블록에 이미 동일한 이름의 세부 항목이 존재합니다.');
      } else {
        setErrorMsg(`세부 항목 저장 실패: ${error.message}`);
      }
      return;
    }

    onSaved(
      isEdit
        ? `"${trimmedTitle}" 세부 항목이 수정되었습니다.`
        : `"${trimmedTitle}" 세부 항목이 등록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialSub) return;
    if (!window.confirm(`"${initialSub.title}" 세부 항목을 삭제할까요?`)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(initialSub.created_at).getTime() + 1000)
    ).toISOString();

    const { error } = await supabase
      .from('mandalart_subs')
      .update({ deleted_at: safeNowIso })
      .eq('id', initialSub.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`세부 항목 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialSub.title}" 세부 항목이 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <h2 className="text-base font-extrabold truncate">
              [{main.title}] 세부 #{slotNo} {isEdit ? '편집' : '입력'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              세부 항목명 (title) *
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 보드게임, 요리, 주 3회 헬스장 가기"
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold focus:border-[#1b4d5c] outline-none"
            />
          </div>

          {/* 상태 선택 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
              진행 상태 (status)
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {MANDALART_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleStatusChange(st)}
                  className={`py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    status === st
                      ? `${STATUS_BADGE_CLASS[st]} border-slate-700 ring-1 ring-slate-700`
                      : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* 기간 (시작 일자 · 종료 일자, 선택 입력) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-600">
                  <Calendar className="w-3.5 h-3.5 text-[#1b4d5c]" />
                  시작 일자 (start_date)
                </label>
                {startDate && (
                  <button
                    type="button"
                    onClick={() => setStartDate('')}
                    className="text-[10px] font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    비우기
                  </button>
                )}
              </div>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={startDate}
                onChange={(e) =>
                  setStartDate(sanitizeFourDigitDate(e.target.value))
                }
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-600">
                  <Calendar className="w-3.5 h-3.5 text-[#1b4d5c]" />
                  종료 일자 (end_date)
                </label>
                {endDate && (
                  <button
                    type="button"
                    onClick={() => setEndDate('')}
                    className="text-[10px] font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    비우기
                  </button>
                )}
              </div>
              <input
                type="date"
                min={startDate || '1900-01-01'}
                max="9999-12-31"
                value={endDate}
                onChange={(e) =>
                  setEndDate(sanitizeFourDigitDate(e.target.value))
                }
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>
          </div>

          {/* 달성률 슬라이더 + 숫자 입력 */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-600">
                달성률 (progress_pct)
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={progressPct}
                  onChange={(e) =>
                    handleProgressChange(parseInt(e.target.value || '0', 10))
                  }
                  className="w-16 border border-slate-300 bg-white rounded-lg px-2 py-1 text-xs font-black text-center"
                />
                <span className="text-xs font-extrabold text-slate-600">%</span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={progressPct}
              onChange={(e) => handleProgressChange(parseInt(e.target.value, 10))}
              className="w-full accent-[#1b4d5c] cursor-pointer"
            />

            <div className="flex justify-between text-[10px] font-bold text-slate-400">
              <span>0% (미시작)</span>
              <span>50%</span>
              <span>100% (완료)</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              구체적 실행 기준 · 방법 (action_memo)
            </label>
            <textarea
              rows={2}
              value={actionMemo}
              onChange={(e) => setActionMemo(e.target.value)}
              placeholder="어떻게 실천할지 구체적인 기준이나 루틴을 적어보세요."
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              진행 경과 · 회고 (review_comment)
            </label>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="중간 점검이나 연말 회고 코멘트"
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}