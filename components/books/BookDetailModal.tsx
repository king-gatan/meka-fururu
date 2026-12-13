'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Pencil,
  Bookmark,
  Star,
  FileText,
  Quote,
  BookOpen,
  Tag,
  Plus,
  Calendar,
  Layers,
  Loader2,
} from 'lucide-react';
import BookSummaryModal from '@/components/books/BookSummaryModal';
import {
  type BookItem,
  BOOK_STATUS_META,
  getBookCoverStorageUrl,
  formatKstDateTime,
} from '@/lib/bookTypes';

type Props = {
  book: BookItem;
  serifClassName: string;
  isBusyAction: boolean;
  onClose: () => void;
  onEdit: (book: BookItem) => void;
  onToggleFavorite: (book: BookItem) => void;
  onIncrementVolume: (book: BookItem) => void;
};

type CoverStage = 'cover_url' | 'storage' | 'fallback';

export default function BookDetailModal({
  book,
  serifClassName,
  isBusyAction,
  onClose,
  onEdit,
  onToggleFavorite,
  onIncrementVolume,
}: Props) {
  const [coverStage, setCoverStage] = useState<CoverStage>(() =>
    book.cover_url ? 'cover_url' : 'storage'
  );
  const [summaryOpen, setSummaryOpen] = useState(false);

  useEffect(() => {
    setCoverStage(book.cover_url ? 'cover_url' : 'storage');
  }, [book.id, book.cover_url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !summaryOpen) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, summaryOpen]);

  const statusMeta = BOOK_STATUS_META[book.status];
  const imgSrc =
    coverStage === 'cover_url'
      ? book.cover_url || ''
      : coverStage === 'storage'
      ? getBookCoverStorageUrl(book.id)
      : '';

  const handleImgError = () => {
    if (coverStage === 'cover_url') {
      setCoverStage('storage');
    } else {
      setCoverStage('fallback');
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[#1a1510]/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-[#fcf9f2] w-full max-w-[880px] max-h-[92vh] rounded-2xl shadow-2xl border border-[#cfc2ab] flex flex-col overflow-hidden"
        >
          {/* 상단 서지 헤더 */}
          <div className="bg-[#2c241d] text-[#f8f3ea] px-5 sm:px-6 py-4 flex items-start justify-between gap-3 shrink-0 border-b-2 border-[#8c5a3c]">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-bold text-[#e6d5c1]">
                  {book.genre}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                >
                  {statusMeta.label}
                </span>
                <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-semibold text-[#e6d5c1]">
                  {book.format}
                </span>
                {book.is_owned && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[11px] font-bold">
                    소장 중
                  </span>
                )}
              </div>

              <h2
                className={`${serifClassName} text-lg sm:text-xl font-bold leading-snug break-words`}
              >
                {book.title}
              </h2>
              {book.subtitle?.trim() && (
                <p
                  className={`${serifClassName} text-xs sm:text-sm text-[#d9c7b2] mt-0.5`}
                >
                  {book.subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isBusyAction}
                onClick={() => onToggleFavorite(book)}
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  book.is_favorite
                    ? 'bg-[#b45309] text-white'
                    : 'bg-white/10 hover:bg-white/20 text-[#e6d5c1]'
                }`}
                title={book.is_favorite ? '인생책 즐겨찾기 해제' : '인생책 즐겨찾기 등록'}
              >
                <Bookmark
                  className={`w-4 h-4 ${book.is_favorite ? 'fill-current' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={() => onEdit(book)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer"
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
          <div className="overflow-y-auto p-5 sm:p-7 space-y-6">
            {/* 상단 2단: 표지 이미지 + 서지/독서 정보 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* 좌측: 표지 + 독서 요약 보기 버튼 */}
              <div className="md:col-span-4 space-y-3">
                <div className="rounded-xl overflow-hidden border border-[#d6c9b4] bg-[#efe9dc] shadow-sm flex items-center justify-center min-h-[250px] p-2">
                  {coverStage !== 'fallback' && imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={book.title}
                      onError={handleImgError}
                      className="w-full h-auto max-h-[320px] object-contain rounded"
                    />
                  ) : (
                    /* 클래식 양장본 대체 표지 */
                    <div className="w-full aspect-[2/3] max-h-[300px] rounded-r-lg rounded-l-sm bg-gradient-to-br from-[#4a392c] to-[#2c221a] border-l-[8px] border-[#1f1712] p-5 flex flex-col justify-between text-[#f5ecde] shadow-inner">
                      <div className="text-[10px] font-mono tracking-widest uppercase text-[#cdb89e]">
                        {book.genre}
                      </div>
                      <div className="space-y-1.5 text-center my-auto">
                        <BookOpen className="w-6 h-6 mx-auto text-[#d4a373] opacity-80" />
                        <div
                          className={`${serifClassName} text-base font-bold leading-snug break-keep`}
                        >
                          {book.title}
                        </div>
                        <div className="text-xs text-[#d6c5b0]">
                          {book.authors.join(', ')}
                        </div>
                      </div>
                      <div className="text-[9px] font-mono text-center text-[#b7a38c] truncate">
                        books/{book.id.slice(0, 8)}...jpg
                      </div>
                    </div>
                  )}
                </div>

                {/* 독서 요약(Summary) 열기 버튼 */}
                <button
                  type="button"
                  onClick={() => setSummaryOpen(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#8c5a3c] hover:bg-[#73472d] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  독서 요약 보기 (Summary)
                </button>
              </div>

              {/* 우측: 서지 메타 정보 + 독서 기록 */}
              <div className="md:col-span-8 space-y-4">
                {/* 평점 · 회독 · 독서 기간 카드 */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-white border border-[#e3d9c8] rounded-xl p-3 text-center">
                    <div className="text-[10px] font-extrabold text-[#8a7967]">
                      평점
                    </div>
                    <div className="mt-1 flex items-center justify-center gap-0.5">
                      {book.rating ? (
                        <>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3.5 h-3.5 ${
                                n <= book.rating!
                                  ? 'text-amber-500 fill-amber-400'
                                  : 'text-stone-200'
                              }`}
                            />
                          ))}
                        </>
                      ) : (
                        <span className="text-xs font-bold text-stone-300">
                          미평가
                        </span>
                      )}
                    </div>
                    {book.rating && (
                      <div className="text-[11px] font-mono font-bold text-[#4a3b2e] mt-0.5">
                        {book.rating} / 5
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#e3d9c8] rounded-xl p-3 text-center">
                    <div className="text-[10px] font-extrabold text-[#8a7967]">
                      완독 횟수
                    </div>
                    <div className="text-lg font-black text-[#2c241d] mt-0.5">
                      {book.read_count}회독
                    </div>
                    <div className="text-[10px] font-semibold text-[#8a7967]">
                      {book.total_pages ? `${book.total_pages}쪽` : '쪽수 미기재'}
                    </div>
                  </div>

                  <div className="bg-white border border-[#e3d9c8] rounded-xl p-3 text-center">
                    <div className="text-[10px] font-extrabold text-[#8a7967]">
                      독서 소요일
                    </div>
                    <div className="text-lg font-black text-[#8c5a3c] mt-0.5">
                      {book.reading_days ? `${book.reading_days}일` : '-'}
                    </div>
                    <div className="text-[10px] font-mono text-[#8a7967]">
                      {book.finished_date || '완독 전'}
                    </div>
                  </div>
                </div>

                {/* 시리즈 진행률 카드 (시리즈 도서일 때만 표시) */}
                {book.is_series && (
                  <div className="bg-[#f5eee2] border border-[#dfd2bc] rounded-xl p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#3c2d20]">
                        <Layers className="w-4 h-4 text-[#8c5a3c]" />
                        <span>
                          시리즈 진행 ({book.current_volume} / {book.total_volumes}권 ·{' '}
                          {book.series_progress_pct ?? 0}%)
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-[#d6c7b0] text-[10px] text-[#6d5946]">
                          {book.is_series_completed ? '완결' : '연재 중'}
                        </span>
                      </div>

                      {book.current_volume < book.total_volumes && (
                        <button
                          type="button"
                          disabled={isBusyAction}
                          onClick={() => onIncrementVolume(book)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2c241d] hover:bg-[#8c5a3c] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {isBusyAction ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Plus className="w-3 h-3" />
                          )}
                          1권 읽음
                        </button>
                      )}
                    </div>

                    <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#dfd2bc]">
                      <div
                        className="h-full bg-[#8c5a3c] rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, book.series_progress_pct ?? 0)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* 서지 상세 표 */}
                <div className="bg-white border border-[#e3d9c8] rounded-xl divide-y divide-[#f0e8da] text-xs">
                  <MetaRow label="저자" value={book.authors.join(', ')} strong />
                  {book.translator && (
                    <MetaRow label="역자" value={book.translator} />
                  )}
                  <MetaRow
                    label="출판사 / 출간일"
                    value={
                      [book.publisher, book.published_date]
                        .filter(Boolean)
                        .join(' · ') || '미기재'
                    }
                  />
                  <MetaRow
                    label="독서 기간"
                    value={
                      book.started_date || book.finished_date
                        ? `${book.started_date || '미기재'} ~ ${
                            book.finished_date || '진행 중'
                          }`
                        : '미기재'
                    }
                    icon={<Calendar className="w-3.5 h-3.5 text-[#8c5a3c]" />}
                  />
                  {(book.isbn || book.kdc_code) && (
                    <MetaRow
                      label="ISBN / KDC"
                      value={[
                        book.isbn ? `ISBN ${book.isbn}` : null,
                        book.kdc_code ? `KDC ${book.kdc_code}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      mono
                    />
                  )}
                  <MetaRow
                    label="소장 / 입수 경로"
                    value={`${book.is_owned ? '소장' : '미소장'} (${book.format})${
                      book.acquisition_source ? ` · ${book.acquisition_source}` : ''
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* 감상평 · 총평 (리스트에서 제외한 전체 코멘트 영역) */}
            <div className="bg-white border border-[#e3d9c8] rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 pb-2 border-b border-dashed border-[#e3d9c8]">
                <span className="text-[10px] font-mono tracking-widest uppercase text-[#8c5a3c] font-bold">
                  REVIEW
                </span>
                <span
                  className={`${serifClassName} text-sm font-bold text-[#2c241d]`}
                >
                  감상평 · 총평
                </span>
              </div>
              {book.comment?.trim() ? (
                <p
                  className={`${serifClassName} text-sm sm:text-[15px] text-[#2e2720] whitespace-pre-wrap leading-[1.85] break-words`}
                >
                  {book.comment}
                </p>
              ) : (
                <p className="text-xs italic text-[#9c8c7a] py-2">
                  아직 작성된 감상평이 없습니다.
                </p>
              )}
            </div>

            {/* 기억하고 싶은 문장 · 발췌 (highlights) */}
            {book.highlights.length > 0 && (
              <div className="bg-[#f7f1e5] border border-[#e2d6c1] rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#5c432e]">
                  <Quote className="w-4 h-4 text-[#8c5a3c]" />
                  <span>기억하고 싶은 문장 ({book.highlights.length})</span>
                </div>
                <div className="space-y-2.5">
                  {book.highlights.map((quote, idx) => (
                    <blockquote
                      key={idx}
                      className={`${serifClassName} bg-white/85 border-l-[3px] border-[#8c5a3c] pl-4 pr-3 py-2.5 rounded-r-lg text-sm text-[#352b22] leading-relaxed whitespace-pre-wrap`}
                    >
                      “{quote}”
                    </blockquote>
                  ))}
                </div>
              </div>
            )}

            {/* 태그 & 타임스탬프 */}
            <div className="space-y-3">
              {book.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a7967] mr-1">
                    <Tag className="w-3 h-3" /> 태그:
                  </span>
                  {book.tags.map((t) => (
                    <span
                      key={t}
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#efe8da] border border-[#ddd1bc] text-[#574534]"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#e5dccb] flex flex-wrap justify-between text-[11px] font-mono text-[#9c8c7a]">
                <span>RECORDED: {formatKstDateTime(book.created_at)}</span>
                <span>UPDATED: {formatKstDateTime(book.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 독서 요약(Summary) 뷰어 모달 */}
      {summaryOpen && (
        <BookSummaryModal
          book={book}
          serifClassName={serifClassName}
          onClose={() => setSummaryOpen(false)}
        />
      )}
    </>
  );
}

function MetaRow({
  label,
  value,
  strong = false,
  mono = false,
  icon,
}: {
  label: string;
  value: string;
  strong?: boolean;
  mono?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[115px_1fr] items-center px-3.5 py-2.5 gap-2">
      <div className="font-bold text-[#7c6a57] flex items-center gap-1">
        {icon}
        <span>{label}</span>
      </div>
      <div
        className={`${strong ? 'font-extrabold text-[#211a14]' : 'font-semibold text-[#3c3228]'} ${
          mono ? 'font-mono text-[11px]' : ''
        } break-words`}
      >
        {value}
      </div>
    </div>
  );
}