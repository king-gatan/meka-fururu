'use client';

import { useEffect } from 'react';
import {
  X,
  Pencil,
  Pin,
  RotateCw,
  Calendar,
  BookOpen,
  ExternalLink,
  Paperclip,
  Link2,
  Tag,
  CornerDownRight,
  ArrowUpRight,
  AlertCircle,
  Check,
  Loader2,
} from 'lucide-react';
import StudyMarkdownView from '@/components/study/StudyMarkdownView';
import { UnderstandingInkDots } from '@/components/study/BallpointPenIcon';
import {
  type StudyNoteItem,
  MASTERY_STATUS_META,
  isImageAttachmentUrl,
  formatKstDateTime,
} from '@/lib/studyTypes';

type Props = {
  note: StudyNoteItem;
  childNotes: StudyNoteItem[];
  fontClassName: string;
  isBusyAction: boolean;
  onClose: () => void;
  onEdit: (note: StudyNoteItem) => void;
  onTogglePin: (note: StudyNoteItem) => void;
  onIncrementReview: (note: StudyNoteItem) => void;
  onNavigateNote: (noteId: string) => void;
};

export default function StudyDetailModal({
  note,
  childNotes,
  fontClassName,
  isBusyAction,
  onClose,
  onEdit,
  onTogglePin,
  onIncrementReview,
  onNavigateNote,
}: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusMeta = MASTERY_STATUS_META[note.mastery_status];
  const imageAttachments = note.attachments.filter(isImageAttachmentUrl);
  const fileAttachments = note.attachments.filter(
    (u) => !isImageAttachmentUrl(u)
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fafaf7] w-full max-w-[940px] max-h-[92vh] rounded-2xl shadow-2xl border-2 border-[#1c1e21] flex flex-col overflow-hidden"
      >
        {/* 백지 노트 상단 헤더 (검정 잉크 라인 + 3색 포인트) */}
        <div className="bg-white px-5 sm:px-7 py-4 border-b-2 border-[#1c1e21] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1 space-y-1.5">
            {/* 상위 노트 브레드크럼 */}
            {note.parent_note_id && note.parent_title && (
              <button
                type="button"
                onClick={() => onNavigateNote(note.parent_note_id!)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1d4ed8] hover:underline cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                상위 노트: {note.parent_title}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1d4ed8] text-[11px] font-extrabold">
                {note.study_type}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {note.mastery_status}
              </span>
              <span className="font-mono text-xs font-bold text-neutral-500">
                {note.study_date}
              </span>
              {note.is_review_due && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-300 text-[#dc2626] text-[10px] font-black">
                  <AlertCircle className="w-3 h-3" /> 복습 기한 도래
                </span>
              )}
            </div>

            <h2
              className={`${fontClassName} text-xl sm:text-2xl font-bold text-[#111315] leading-snug break-words`}
            >
              {note.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isBusyAction}
              onClick={() => onIncrementReview(note)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
              title="복습 횟수 +1 (최근 복습 시각 자동 기록)"
            >
              {isBusyAction ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCw className="w-3.5 h-3.5" />
              )}
              복습 +1
            </button>

            <button
              type="button"
              disabled={isBusyAction}
              onClick={() => onTogglePin(note)}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                note.is_pinned
                  ? 'bg-red-50 border-red-300 text-[#dc2626]'
                  : 'bg-white border-neutral-300 text-neutral-500 hover:text-[#1c1e21]'
              }`}
              title={note.is_pinned ? '상단 고정 해제' : '핵심 노트 상단 고정'}
            >
              <Pin className={`w-4 h-4 ${note.is_pinned ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onEdit(note)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 text-xs font-extrabold text-[#1c1e21] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-600 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 무제 백지 공책 본문 */}
        <div className="overflow-y-auto flex-1 px-5 sm:px-9 py-6 space-y-6 bg-[#fcfcfa]">
          {/* 이해도 · 복습 추적 바 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white border border-neutral-200 rounded-xl p-3 flex flex-col items-center justify-center">
              <span className="text-[10px] font-extrabold text-neutral-400 mb-1">
                이해도 자가 평가
              </span>
              <UnderstandingInkDots level={note.understanding_level} showLabel />
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-3 text-center">
              <div className="text-[10px] font-extrabold text-neutral-400">
                누적 복습 횟수
              </div>
              <div className="font-mono text-lg font-black text-[#1d4ed8] mt-0.5">
                {note.review_count}회
              </div>
              <div className="text-[10px] font-mono text-neutral-400">
                최근: {formatKstDateTime(note.last_reviewed_at)}
              </div>
            </div>

            <div
              className={`border rounded-xl p-3 text-center ${
                note.is_review_due
                  ? 'bg-red-50/70 border-red-200'
                  : 'bg-white border-neutral-200'
              }`}
            >
              <div className="text-[10px] font-extrabold text-neutral-400 flex items-center justify-center gap-1">
                <Calendar className="w-3 h-3" /> 다음 복습 예정일
              </div>
              <div
                className={`font-mono text-sm font-black mt-1 ${
                  note.is_review_due ? 'text-[#dc2626]' : 'text-[#1c1e21]'
                }`}
              >
                {note.next_review_date || '미지정'}
              </div>
              {note.is_review_due && (
                <div className="text-[10px] font-bold text-[#dc2626] mt-0.5">
                  오늘 복습할 노트입니다
                </div>
              )}
            </div>
          </div>

          {/* 핵심 요약 (파란 볼펜 강조바) */}
          {note.summary?.trim() && (
            <div className="bg-blue-50/50 border-l-4 border-[#1d4ed8] rounded-r-xl px-4 py-3">
              <div className="text-[10px] font-mono font-extrabold tracking-widest uppercase text-[#1d4ed8] mb-1">
                SUMMARY
              </div>
              <p
                className={`${fontClassName} text-sm sm:text-[15px] text-[#1c1e21] leading-relaxed whitespace-pre-wrap break-words`}
              >
                {note.summary}
              </p>
            </div>
          )}

          {/* 빨간 볼펜 핵심 요점 (key_takeaways) */}
          {note.key_takeaways.length > 0 && (
            <div className="bg-white border border-red-200/90 rounded-xl p-4 sm:p-5 space-y-2.5 shadow-2xs">
              <div className="flex items-center gap-1.5 pb-1.5 border-b border-dashed border-red-200">
                <span className="w-2 h-2 rounded-full bg-[#dc2626]" />
                <span className="text-xs font-black text-[#b91c1c] tracking-wide">
                  핵심 요점 · 암기 체크 ({note.key_takeaways.length})
                </span>
              </div>
              <ul
                className={`${fontClassName} space-y-2 text-sm sm:text-[15px] text-[#1c1e21] leading-relaxed`}
              >
                {note.key_takeaways.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#dc2626] shrink-0 mt-1" />
                    <span className="break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 학습 본문 (무제 백지 + Markdown + highlight.js) */}
          <article className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-7 shadow-2xs">
            <StudyMarkdownView
              content={note.content}
              fontClassName={fontClassName}
            />
          </article>

          {/* 하위 연결 노트 목록 (childNotes) */}
          {childNotes.length > 0 && (
            <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#1c1e21]">
                <CornerDownRight className="w-4 h-4 text-[#1d4ed8]" />
                <span>연결된 하위 노트 ({childNotes.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {childNotes.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onNavigateNote(child.id)}
                    className="text-left p-2.5 rounded-lg border border-neutral-200 hover:border-[#1d4ed8] hover:bg-blue-50/40 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-extrabold text-[#1c1e21] truncate">
                      {child.title}
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono text-neutral-400">
                      {child.study_date} · {child.mastery_status}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 학습 출처 · 참고 링크 · 첨부 */}
          {(note.source_type ||
            note.source_title ||
            note.reference_urls.length > 0 ||
            note.attachments.length > 0) && (
            <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
              {(note.source_type || note.source_title) && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-extrabold text-neutral-500">
                    <BookOpen className="w-3.5 h-3.5 text-[#1d4ed8]" /> 학습 출처:
                  </span>
                  {note.source_type && (
                    <span className="px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200 font-bold text-neutral-700">
                      {note.source_type}
                    </span>
                  )}
                  {note.source_title && (
                    <span className="font-bold text-[#1c1e21]">
                      {note.source_title}
                    </span>
                  )}
                </div>
              )}

              {note.reference_urls.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-neutral-500">
                    참고 링크 ({note.reference_urls.length})
                  </div>
                  <div className="space-y-1">
                    {note.reference_urls.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs font-mono text-[#1d4ed8] hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{url}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {imageAttachments.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold text-neutral-500 flex items-center gap-1">
                    <Paperclip className="w-3.5 h-3.5" /> 첨부 이미지 · 다이어그램 (
                    {imageAttachments.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {imageAttachments.map((imgUrl, idx) => (
                      <a
                        key={idx}
                        href={imgUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block bg-neutral-50 border border-neutral-200 rounded-xl p-2 hover:border-[#1d4ed8] transition-colors"
                      >
                        <img
                          src={imgUrl}
                          alt={`첨부 다이어그램 ${idx + 1}`}
                          className="w-full max-h-[260px] object-contain rounded"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {fileAttachments.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-neutral-500 flex items-center gap-1">
                    <Paperclip className="w-3.5 h-3.5" /> 첨부 자료 (
                    {fileAttachments.length})
                  </div>
                  <div className="space-y-1">
                    {fileAttachments.map((fileUrl, idx) => (
                      <a
                        key={idx}
                        href={fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs font-mono text-neutral-700 hover:text-[#1d4ed8] hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{fileUrl}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 원본 레코드 연결 · 태그 · 작성/수정 시각 */}
          <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-2.5">
            {note.source_table && note.source_id && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-extrabold text-neutral-500">
                  <Link2 className="w-3.5 h-3.5 text-[#1d4ed8]" /> 원본 레코드:
                </span>
                <span className="font-mono font-bold px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#1e40af]">
                  {note.source_table} / {note.source_id}
                </span>
              </div>
            )}

            {note.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-neutral-400" />
                {note.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-700"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-neutral-100 flex flex-wrap justify-between text-[11px] font-mono text-neutral-400">
              <span>CREATED: {formatKstDateTime(note.created_at)}</span>
              <span>UPDATED: {formatKstDateTime(note.updated_at)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}