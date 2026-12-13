'use client';

import { useEffect } from 'react';
import {
  X,
  Pencil,
  Lightbulb,
  CheckCircle2,
  FileText,
  Tag,
  Flame,
  Calendar,
  Plus,
} from 'lucide-react';
import { LadybugIcon, LadybugSpots } from '@/components/bugs/LadybugIcon';
import {
  type LifeBugItem,
  BUG_STATUS_BADGE_CLASS,
  CONTROLLABILITY_BADGE_CLASS,
  formatKstDateTime,
} from '@/lib/bugTypes';

type Props = {
  bug: LifeBugItem;
  isIncrementing: boolean;
  onClose: () => void;
  onEdit: (bug: LifeBugItem) => void;
  onIncrementOccurrence: (bug: LifeBugItem) => void;
};

export default function BugDetailModal({
  bug,
  isIncrementing,
  onClose,
  onEdit,
  onIncrementOccurrence,
}: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fffdfb] w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl border-2 border-[#1f2328] flex flex-col overflow-hidden"
      >
        {/* 무당벌레 헤더 */}
        <div className="bg-[#b91c1c] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0 border-b-2 border-[#1f2328]">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              {bug.category && (
                <span className="px-2 py-0.5 rounded-full bg-[#1f2328] text-white text-[11px] font-extrabold">
                  {bug.category}
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                  BUG_STATUS_BADGE_CLASS[bug.status]
                }`}
              >
                {bug.status}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                  CONTROLLABILITY_BADGE_CLASS[bug.controllability]
                }`}
              >
                {bug.controllability}
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black leading-snug flex items-center gap-2">
              <LadybugIcon className="w-6 h-6 shrink-0 drop-shadow-xs" />
              <span className="break-words">{bug.title}</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isIncrementing}
              onClick={() => onIncrementOccurrence(bug)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1f2328] hover:bg-black text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              title="동일 불편 재발 +1 (최근 재발일 오늘로 자동 갱신)"
            >
              <Plus className="w-3.5 h-3.5" /> 재발 +1
            </button>
            <button
              type="button"
              onClick={() => onEdit(bug)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* 핵심 지표 요약 바 */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-white border border-stone-200 rounded-xl p-3 text-center flex flex-col items-center justify-center">
              <div className="text-[10px] font-extrabold text-stone-400 mb-1">
                불편 강도
              </div>
              <LadybugSpots level={bug.annoyance_level} showLabel />
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-3 text-center flex flex-col items-center justify-center">
              <div className="text-[10px] font-extrabold text-stone-400">
                누적 재발 횟수
              </div>
              <div className="text-xl font-black text-[#b91c1c] mt-0.5">
                {bug.occurrence_count}회
              </div>
              <div className="text-[10px] font-mono text-stone-400">
                최근 {bug.last_occurred_date}
              </div>
            </div>

            <div className="bg-red-50/60 border border-red-200/80 rounded-xl p-3 text-center flex flex-col items-center justify-center">
              <div className="flex items-center gap-1 text-[10px] font-extrabold text-red-700">
                <Flame className="w-3 h-3" /> 임팩트 점수
              </div>
              <div className="text-xl font-black text-[#1f2328] mt-0.5">
                {bug.impact_score !== null ? `${bug.impact_score}점` : '-'}
              </div>
              <div className="text-[10px] font-semibold text-stone-500">
                강도 × 횟수
              </div>
            </div>
          </div>

          {/* 날짜 타임라인 */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-stone-600 bg-stone-50 border border-stone-200 rounded-xl px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#b91c1c]" />
              최초 등록일: <span className="font-mono text-stone-900">{bug.logged_date}</span>
            </span>
            <span>
              최근 재발일: <span className="font-mono text-stone-900">{bug.last_occurred_date}</span>
            </span>
            {bug.resolved_at && (
              <span className="text-emerald-700">
                종결 시각: <span className="font-mono">{formatKstDateTime(bug.resolved_at)}</span>
              </span>
            )}
          </div>

          {/* 당시 상황 · 감정 · 맥락 상세 */}
          <div className="bg-white border border-stone-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-600 mb-1.5">
              <FileText className="w-3.5 h-3.5 text-[#b91c1c]" />
              당시 상황 · 감정 · 맥락 (detail)
            </div>
            {bug.detail?.trim() ? (
              <p className="text-sm text-stone-800 whitespace-pre-wrap leading-relaxed break-words">
                {bug.detail}
              </p>
            ) : (
              <p className="text-xs italic text-stone-400">
                기록된 상세 맥락이 없습니다.
              </p>
            )}
          </div>

          {/* 떠오른 해결 방법 · 개선 아이디어 */}
          <div className="bg-amber-50/70 border border-amber-200/90 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 mb-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
              해결 방법 · 개선 아이디어 (solution_idea)
            </div>
            {bug.solution_idea?.trim() ? (
              <p className="text-sm text-stone-800 whitespace-pre-wrap leading-relaxed break-words">
                {bug.solution_idea}
              </p>
            ) : (
              <p className="text-xs italic text-amber-700/60">
                아직 작성된 해결 아이디어가 없습니다. (모든 불만을 억지로 해결할 필요는 없습니다.)
              </p>
            )}
          </div>

          {/* 실제 해결 결과 또는 수용·패스 사유 */}
          <div className="bg-emerald-50/55 border border-emerald-200/80 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 mb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              해결 결과 · 수용/패스 사유 (resolution_note)
            </div>
            {bug.resolution_note?.trim() ? (
              <p className="text-sm text-stone-800 whitespace-pre-wrap leading-relaxed break-words">
                {bug.resolution_note}
              </p>
            ) : (
              <p className="text-xs italic text-stone-400">
                기록된 종결/수용 메모가 없습니다.
              </p>
            )}
          </div>

          {/* 태그 */}
          {bug.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-stone-500 mr-1">
                <Tag className="w-3 h-3" /> 태그:
              </span>
              {bug.tags.map((t) => (
                <span
                  key={t}
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-stone-200 flex flex-wrap justify-between text-[11px] font-mono text-stone-400">
            <span>생성: {formatKstDateTime(bug.created_at)}</span>
            <span>수정: {formatKstDateTime(bug.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}