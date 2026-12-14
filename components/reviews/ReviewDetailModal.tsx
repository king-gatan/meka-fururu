'use client';

import { useState, useEffect } from 'react';
import { Gowun_Dodum } from 'next/font/google';
import {
  X,
  Pencil,
  Star,
  AlertTriangle,
  Eye,
  ThumbsUp,
  ThumbsDown,
  ListOrdered,
  Images,
  Link2,
  Tag,
  ExternalLink,
  NotebookPen,
} from 'lucide-react';
import {
  type ReviewItem,
  REVIEW_STATUS_META,
  formatKstDateTime,
} from '@/lib/reviewTypes';

const reviewReadingFont = Gowun_Dodum({
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
});

type Props = {
  review: ReviewItem;
  onClose: () => void;
  onEdit: (review: ReviewItem) => void;
};

export default function ReviewDetailModal({ review, onClose, onEdit }: Props) {
  const [spoilerRevealed, setSpoilerRevealed] = useState(!review.has_spoiler);

  useEffect(() => {
    setSpoilerRevealed(!review.has_spoiler);
  }, [review.id, review.has_spoiler]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusMeta = REVIEW_STATUS_META[review.status];

  const scrollToSection = (idx: number) => {
    const el = document.getElementById(`review-section-${idx}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fdfcf7] w-full max-w-[920px] max-h-[92vh] rounded-2xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden"
      >
        {/* 노트 상단 헤더 */}
        <div className="bg-[#1e3a5f] text-white px-5 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0 border-b-[3px] border-rose-300">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-extrabold text-sky-100">
                {review.category_name}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
              >
                {review.status}
              </span>
              <span className="font-mono text-xs font-bold text-sky-100/90">
                {review.written_date}
              </span>
              {review.has_spoiler && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                  <AlertTriangle className="w-3 h-3" /> 스포일러 포함
                </span>
              )}
            </div>

            <h2
              className={`${reviewReadingFont.className} text-xl sm:text-2xl font-bold leading-snug tracking-[-0.01em] break-words flex items-center gap-2`}
            >
              <NotebookPen className="w-5 h-5 text-amber-300 shrink-0" />
              <span>{review.title}</span>
            </h2>

            {review.subject_name?.trim() && (
              <p
                className={`${reviewReadingFont.className} text-sm text-sky-200 mt-0.5`}
              >
                리뷰 대상: {review.subject_name}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(review)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer transition-colors"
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

        {/* 유선지 공책 본문 영역 */}
        <div
          className="overflow-y-auto flex-1 relative"
          style={{
            backgroundColor: '#fdfcf7',
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(148, 179, 214, 0.28) 31px, rgba(148, 179, 214, 0.28) 32px)',
            backgroundAttachment: 'local',
          }}
        >
          {/* 좌측 공책 빨간 여백선 */}
          <div className="sm:border-l-2 sm:border-rose-300/80 sm:ml-10 px-5 sm:px-8 py-6 space-y-6">
            {/* 평점 · 한줄평 · 분량 요약 박스 */}
            <div className="bg-white/90 border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-500">
                    종합 평점
                  </span>
                  {review.rating ? (
                    <div className="inline-flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${
                            n <= review.rating!
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                      <span className="font-mono text-sm font-black text-[#1e3a5f] ml-1">
                        {review.rating}.0 / 5
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-slate-400">
                      미평가
                    </span>
                  )}
                </div>

                <div className="font-mono text-[11px] font-bold text-slate-400">
                  섹션 {review.section_count}개 · 본문{' '}
                  {review.body_char_count.toLocaleString('ko-KR')}자
                </div>
              </div>

              {review.summary?.trim() && (
                <div
                  className={`${reviewReadingFont.className} bg-amber-50/90 border-l-4 border-amber-400 px-3.5 py-2.5 rounded-r-lg text-[15px] sm:text-base text-slate-800 leading-relaxed whitespace-pre-wrap`}
                >
                  “{review.summary}”
                </div>
              )}
            </div>

            {/* 스포일러 가림막 */}
            {!spoilerRevealed ? (
              <div className="bg-white/95 border-2 border-dashed border-rose-300 rounded-2xl p-8 text-center space-y-3 shadow-xs">
                <AlertTriangle className="w-9 h-9 text-rose-500 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base font-black text-slate-900">
                    스포일러가 포함된 리뷰입니다
                  </h3>
                  <p className="text-xs text-slate-500">
                    장단점과 상세 본문 내용을 확인하려면 아래 버튼을 눌러 펼쳐보세요.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSpoilerRevealed(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#152b47] text-white text-xs font-extrabold cursor-pointer"
                >
                  <Eye className="w-4 h-4" /> 스포일러 내용 보기
                </button>
              </div>
            ) : (
              <>
                {/* 목차 (TOC) 네비게이션 */}
                {review.sections.length > 0 && (
                  <div className="bg-[#f4f7fb]/95 border border-sky-200/80 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[#1e3a5f]">
                      <ListOrdered className="w-4 h-4 text-sky-600" />
                      <span>목차 (클릭하여 이동)</span>
                    </div>
                    <ol className="flex flex-wrap gap-2">
                      {review.sections.map((sec, idx) => (
                        <li key={idx}>
                          <button
                            type="button"
                            onClick={() => scrollToSection(idx)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 border border-slate-200 text-xs text-slate-700 hover:text-[#1e3a5f] cursor-pointer transition-colors"
                          >
                            <span className="font-mono text-[11px] font-black text-sky-600">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={`${reviewReadingFont.className} text-[13px]`}
                            >
                              {sec.heading || `섹션 ${idx + 1}`}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* 핵심 장점 / 핵심 단점 */}
                {(review.pros.length > 0 || review.cons.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="bg-emerald-50/85 border border-emerald-200 rounded-xl p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-emerald-800">
                        <ThumbsUp className="w-3.5 h-3.5" /> 핵심 장점 (Pros)
                      </div>
                      {review.pros.length > 0 ? (
                        <ul
                          className={`${reviewReadingFont.className} space-y-1.5 text-[14px] sm:text-[15px] text-slate-800 leading-relaxed`}
                        >
                          {review.pros.map((p, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="font-sans text-emerald-600 font-black">
                                +
                              </span>
                              <span className="break-words">{p}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs italic text-slate-400">없음</p>
                      )}
                    </div>

                    <div className="bg-rose-50/85 border border-rose-200 rounded-xl p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-rose-800">
                        <ThumbsDown className="w-3.5 h-3.5" /> 핵심 단점 (Cons)
                      </div>
                      {review.cons.length > 0 ? (
                        <ul
                          className={`${reviewReadingFont.className} space-y-1.5 text-[14px] sm:text-[15px] text-slate-800 leading-relaxed`}
                        >
                          {review.cons.map((c, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="font-sans text-rose-600 font-black">
                                -
                              </span>
                              <span className="break-words">{c}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs italic text-slate-400">없음</p>
                      )}
                    </div>
                  </div>
                )}

                {/* 본문 섹션 리스트 */}
                <div className="space-y-6">
                  {review.sections.length === 0 ? (
                    <div className="bg-white/80 border border-dashed border-slate-300 rounded-xl py-10 text-center text-xs font-bold text-slate-400">
                      아직 작성된 본문 섹션이 없습니다.
                    </div>
                  ) : (
                    review.sections.map((sec, idx) => (
                      <article
                        key={idx}
                        id={`review-section-${idx}`}
                        className="scroll-mt-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b-2 border-[#1e3a5f]/25">
                          <h3
                            className={`${reviewReadingFont.className} text-lg sm:text-[20px] font-bold text-[#1e3a5f] flex items-center gap-2`}
                          >
                            <span className="font-mono px-2 py-0.5 rounded bg-amber-200/80 text-[#1e3a5f] text-xs font-black">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>{sec.heading || `섹션 ${idx + 1}`}</span>
                          </h3>

                          {sec.rating !== null &&
                            sec.rating !== undefined &&
                            sec.rating > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-700">
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                {sec.rating} / 5
                              </span>
                            )}
                        </div>

                        <div
                          className={`${reviewReadingFont.className} text-[15px] sm:text-[16px] text-slate-800 whitespace-pre-wrap leading-[2rem] tracking-[-0.01em] break-words px-1`}
                        >
                          {sec.body?.trim() ? (
                            sec.body
                          ) : (
                            <span className="font-sans text-xs italic text-slate-400">
                              (내용 미작성)
                            </span>
                          )}
                        </div>

                        {sec.images && sec.images.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                            {sec.images.map((imgUrl, imgIdx) => (
                              <a
                                key={imgIdx}
                                href={imgUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block bg-white border border-slate-200 rounded-xl p-2 hover:border-[#1e3a5f] transition-colors shadow-2xs"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`${sec.heading} 이미지 ${imgIdx + 1}`}
                                  className="w-full max-h-[260px] object-contain rounded"
                                />
                              </a>
                            ))}
                          </div>
                        )}
                      </article>
                    ))
                  )}
                </div>

                {/* 하단 첨부 이미지 갤러리 (image_urls) */}
                {review.image_urls.length > 0 && (
                  <div className="bg-white/90 border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[#1e3a5f]">
                      <Images className="w-4 h-4 text-sky-600" />
                      <span>첨부 이미지 갤러리 ({review.image_urls.length})</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {review.image_urls.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block bg-slate-50 border border-slate-200 rounded-xl p-2 hover:border-[#1e3a5f] transition-colors"
                        >
                          <img
                            src={url}
                            alt={`첨부 이미지 ${idx + 1}`}
                            className="w-full h-44 object-contain rounded"
                          />
                          <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-400 group-hover:text-[#1e3a5f]">
                            <span className="truncate">{url}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 ml-1" />
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* 원본 레코드 연결 · 태그 · 타임스탬프 */}
            <div className="bg-white/90 border border-slate-200 rounded-xl p-4 space-y-2.5">
              {review.source_table && review.source_id && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-extrabold text-slate-500">
                    <Link2 className="w-3.5 h-3.5 text-[#1e3a5f]" /> 원본 레코드:
                  </span>
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#1e3a5f]">
                    {review.source_table} / {review.source_id}
                  </span>
                </div>
              )}

              {review.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-500 mr-1">
                    <Tag className="w-3 h-3" /> 태그:
                  </span>
                  {review.tags.map((t) => (
                    <span
                      key={t}
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex flex-wrap justify-between text-[11px] font-mono text-slate-400">
                <span>RECORDED: {formatKstDateTime(review.created_at)}</span>
                <span>UPDATED: {formatKstDateTime(review.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}