'use client';

import { useEffect } from 'react';
import { X, Target, Layers, CheckCircle2, Archive, Calendar } from 'lucide-react';
import {
  type MandalartBoard,
  type MandalartMain,
  type MandalartSub,
  STATUS_BADGE_CLASS,
  formatBoardTitle,
  formatSubDateRange,
  formatKstStamp,
  calcMainProgress,
  resolveBlockColors,
} from '@/lib/mandalartTypes';

export type DetailTarget =
  | {
      kind: 'board';
      board: MandalartBoard;
      overallAvgPct: number;
      filledSubCount: number;
      completedSubCount: number;
    }
  | {
      kind: 'main';
      main: MandalartMain;
      subs: MandalartSub[];
    }
  | {
      kind: 'sub';
      main: MandalartMain;
      sub: MandalartSub;
    };

type Props = {
  target: DetailTarget;
  onClose: () => void;
};

export default function MandalartDetailModal({ target, onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
      >
        {/* 1) 핵심 목표(Board) 상세 */}
        {target.kind === 'board' && (
          <>
            <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Target className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-extrabold text-white/80">
                  핵심 목표 · {formatBoardTitle(target.board)}
                </span>
                {target.board.is_archived && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                    <Archive className="w-3 h-3" /> 마감됨
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="text-[11px] font-extrabold text-slate-400 mb-1">
                  중앙 핵심 목표 (core_goal)
                </div>
                <h3 className="text-lg font-black text-slate-900">
                  {target.board.core_goal}
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                <div>
                  <div className="text-[10px] font-bold text-slate-400">전체 평균</div>
                  <div className="text-sm font-black text-[#1b4d5c]">
                    {target.overallAvgPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400">작성 항목</div>
                  <div className="text-sm font-black text-slate-800">
                    {target.filledSubCount} / 64
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400">완료 항목</div>
                  <div className="text-sm font-black text-emerald-700">
                    {target.completedSubCount}건
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                  테마 · 다짐 설명
                </div>
                <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
                  {target.board.description?.trim() || '등록된 설명이 없습니다.'}
                </p>
              </div>

              <div>
                <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                  연말 전체 회고
                </div>
                <p className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
                  {target.board.review_comment?.trim() || '등록된 회고가 없습니다.'}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-between text-[10px] font-mono text-slate-400">
                <span>생성: {formatKstStamp(target.board.created_at)}</span>
                <span>수정: {formatKstStamp(target.board.updated_at)}</span>
              </div>
            </div>
          </>
        )}

        {/* 2) 메인 항목(Main) 상세 */}
        {target.kind === 'main' && (() => {
          const stats = calcMainProgress(target.subs);
          const colors = resolveBlockColors(target.main.color);
          return (
            <>
              <div
                className="px-5 py-4 flex items-center justify-between gap-2 border-b border-slate-200"
                style={{ backgroundColor: colors.mainBg }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="w-4 h-4 text-slate-700 shrink-0" />
                  <span className="text-xs font-extrabold text-slate-700">
                    메인 항목 #{target.main.slot_no}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-lg hover:bg-black/10 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <div className="text-[11px] font-extrabold text-slate-400 mb-1">
                    메인 항목명
                  </div>
                  <h3 className="text-lg font-black text-slate-900">
                    {target.main.title}
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">평균 달성률</div>
                    <div className="text-sm font-black text-[#1b4d5c]">
                      {stats.avgFilledPct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">8칸 전체 기준</div>
                    <div className="text-sm font-black text-slate-700">
                      {stats.fullGridPct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400">완료 / 작성</div>
                    <div className="text-sm font-black text-emerald-700">
                      {stats.completedCount} / {stats.filledCount}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                    방향성 메모 (memo)
                  </div>
                  <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
                    {target.main.memo?.trim() || '등록된 메모가 없습니다.'}
                  </p>
                </div>

                <div>
                  <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                    회고 코멘트 (review_comment)
                  </div>
                  <p className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
                    {target.main.review_comment?.trim() || '등록된 회고가 없습니다.'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex justify-between text-[10px] font-mono text-slate-400">
                  <span>생성: {formatKstStamp(target.main.created_at)}</span>
                  <span>수정: {formatKstStamp(target.main.updated_at)}</span>
                </div>
              </div>
            </>
          );
        })()}

        {/* 3) 세부 실행 항목(Sub) 상세 */}
        {target.kind === 'sub' && (() => {
          const dateRangeText = formatSubDateRange(
            target.sub.start_date,
            target.sub.end_date
          );
          return (
            <>
              <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="text-xs font-extrabold text-white/85 truncate">
                    {target.main.title} · 세부 #{target.sub.slot_no}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base sm:text-lg font-black text-slate-900">
                    {target.sub.title}
                  </h3>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                      STATUS_BADGE_CLASS[target.sub.status]
                    }`}
                  >
                    {target.sub.status}
                  </span>
                </div>

                {/* 달성률 바 & 기간 */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span className="text-slate-500">달성률</span>
                      <span className="text-[#1b4d5c]">{target.sub.progress_pct}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          target.sub.status === '완료'
                            ? 'bg-emerald-500'
                            : target.sub.status === '중지'
                            ? 'bg-rose-400'
                            : 'bg-[#1b4d5c]'
                        }`}
                        style={{ width: `${target.sub.progress_pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-[#1b4d5c] shrink-0" />
                      <span>기간:</span>
                      <span
                        className={
                          dateRangeText
                            ? 'font-mono text-slate-800'
                            : 'text-slate-400'
                        }
                      >
                        {dateRangeText || '미설정'}
                      </span>
                    </div>

                    {target.sub.completed_at && (
                      <div className="text-[10px] font-mono text-emerald-700">
                        완료 일시: {formatKstStamp(target.sub.completed_at)}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                    구체적 실행 기준 · 방법 (action_memo)
                  </div>
                  <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
                    {target.sub.action_memo?.trim() || '등록된 실행 메모가 없습니다.'}
                  </p>
                </div>

                <div>
                  <div className="text-[11px] font-extrabold text-slate-500 mb-1">
                    진행 경과 · 회고 (review_comment)
                  </div>
                  <p className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
                    {target.sub.review_comment?.trim() || '등록된 회고가 없습니다.'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex justify-between text-[10px] font-mono text-slate-400">
                  <span>생성: {formatKstStamp(target.sub.created_at)}</span>
                  <span>수정: {formatKstStamp(target.sub.updated_at)}</span>
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
}