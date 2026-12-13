'use client';

import { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  BookOpen,
  Star,
  Bookmark,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type BookItem,
  type BookGenre,
  type BookStatus,
  type BookFormat,
  type BookAcquisitionSource,
  BOOK_GENRES,
  BOOK_STATUSES,
  BOOK_STATUS_META,
  BOOK_FORMATS,
  BOOK_ACQUISITION_SOURCES,
  makeSafeDeletedAt,
} from '@/lib/bookTypes';

type Props = {
  initialBook: BookItem | null;
  todayStr: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function BookFormModal({
  initialBook,
  todayStr,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialBook);

  // 기본 핵심 항목
  const [title, setTitle] = useState(initialBook?.title || '');
  const [authorsText, setAuthorsText] = useState(
    (initialBook?.authors || []).join(', ')
  );
  const [genre, setGenre] = useState<BookGenre>(initialBook?.genre || '소설');
  const [status, setStatus] = useState<BookStatus>(
    initialBook?.status || 'NOT_YET'
  );
  const [startedDate, setStartedDate] = useState(
    initialBook?.started_date || ''
  );
  const [finishedDate, setFinishedDate] = useState(
    initialBook?.finished_date || ''
  );
  const [rating, setRating] = useState<number | null>(
    initialBook?.rating ?? null
  );
  const [isFavorite, setIsFavorite] = useState(
    initialBook?.is_favorite ?? false
  );
  const [comment, setComment] = useState(initialBook?.comment || '');

  // 접었다 펼치는 상세 서지·시리즈·소장·발췌 항목
  const [subtitle, setSubtitle] = useState(initialBook?.subtitle || '');
  const [translator, setTranslator] = useState(initialBook?.translator || '');
  const [publisher, setPublisher] = useState(initialBook?.publisher || '');
  const [publishedDate, setPublishedDate] = useState(
    initialBook?.published_date || ''
  );
  const [isbn, setIsbn] = useState(initialBook?.isbn || '');
  const [kdcCode, setKdcCode] = useState(initialBook?.kdc_code || '');
  const [totalPages, setTotalPages] = useState(
    initialBook?.total_pages ? String(initialBook.total_pages) : ''
  );
  const [readCount, setReadCount] = useState(
    String(initialBook?.read_count ?? 0)
  );

  // 시리즈 정보
  const [isSeries, setIsSeries] = useState(initialBook?.is_series ?? false);
  const [totalVolumes, setTotalVolumes] = useState(
    String(initialBook?.total_volumes ?? 1)
  );
  const [currentVolume, setCurrentVolume] = useState(
    String(initialBook?.current_volume ?? 0)
  );
  const [isSeriesCompleted, setIsSeriesCompleted] = useState<boolean>(
    initialBook?.is_series_completed ?? false
  );

  // 소장 · 포맷 · 표지 · 발췌 · 태그
  const [isOwned, setIsOwned] = useState(initialBook?.is_owned ?? false);
  const [format, setFormat] = useState<BookFormat>(
    initialBook?.format || '종이책'
  );
  const [acquisitionSource, setAcquisitionSource] = useState<
    BookAcquisitionSource | ''
  >(initialBook?.acquisition_source || '');
  const [coverUrl, setCoverUrl] = useState(initialBook?.cover_url || '');
  const [highlights, setHighlights] = useState<string[]>(() =>
    initialBook && initialBook.highlights.length > 0
      ? [...initialBook.highlights]
      : []
  );
  const [tagsText, setTagsText] = useState(
    (initialBook?.tags || []).join(', ')
  );

  // 편집 시 상세 항목에 기존 데이터가 있으면 자동으로 펼침
  const [showDetails, setShowDetails] = useState<boolean>(() => {
    if (!initialBook) return false;
    return Boolean(
      initialBook.subtitle ||
        initialBook.translator ||
        initialBook.publisher ||
        initialBook.published_date ||
        initialBook.isbn ||
        initialBook.kdc_code ||
        initialBook.is_series ||
        initialBook.total_pages ||
        initialBook.read_count > 1 ||
        initialBook.is_owned ||
        initialBook.format !== '종이책' ||
        initialBook.acquisition_source ||
        initialBook.cover_url ||
        initialBook.highlights.length > 0 ||
        initialBook.tags.length > 0
    );
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleStatusChange = (nextStatus: BookStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'READING' && !startedDate && todayStr) {
      setStartedDate(todayStr);
    }
    if (nextStatus === 'CLEAR') {
      if (!finishedDate && todayStr) setFinishedDate(todayStr);
      if (parseInt(readCount || '0', 10) === 0) setReadCount('1');
    }
  };

  const handleToggleSeries = (checked: boolean) => {
    setIsSeries(checked);
    if (!checked) {
      setTotalVolumes('1');
      setCurrentVolume('0');
    } else if (parseInt(totalVolumes || '1', 10) < 2) {
      setTotalVolumes('2');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('책 타이틀을 입력하세요.');

    const cleanAuthors = Array.from(
      new Set(
        authorsText
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
      )
    );
    if (cleanAuthors.length === 0) {
      return setErrorMsg('저자를 1명 이상 입력하세요. (공동저자는 쉼표로 구분)');
    }

    if (startedDate && finishedDate && finishedDate < startedDate) {
      return setErrorMsg('다 읽은 날은 읽기 시작한 날보다 빠를 수 없습니다.');
    }

    const trimmedKdc = kdcCode.trim();
    if (trimmedKdc && !/^[0-9]{3}(\.[0-9]+)?$/.test(trimmedKdc)) {
      return setErrorMsg('KDC 분류번호는 3자리 숫자 형식이어야 합니다. (예: 005.133)');
    }

    const trimmedCoverUrl = coverUrl.trim();
    if (trimmedCoverUrl && !/^https?:\/\//i.test(trimmedCoverUrl)) {
      return setErrorMsg('표지 URL은 http:// 또는 https://로 시작해야 합니다.');
    }

    const parsedPages =
      totalPages.trim() !== '' ? parseInt(totalPages, 10) : null;
    if (parsedPages !== null && (Number.isNaN(parsedPages) || parsedPages <= 0)) {
      return setErrorMsg('총 페이지 수는 1 이상의 정수로 입력하세요.');
    }

    const parsedReadCount = Math.max(0, parseInt(readCount || '0', 10) || 0);

    // 시리즈 규칙 정합성 검증 (chk_books_series_rule & chk_books_volume_range)
    let finalTotalVol = 1;
    let finalCurrentVol = 0;
    let finalSeriesCompleted: boolean | null = null;

    if (isSeries) {
      finalTotalVol = parseInt(totalVolumes, 10);
      finalCurrentVol = parseInt(currentVolume || '0', 10);
      if (Number.isNaN(finalTotalVol) || finalTotalVol < 1) {
        return setErrorMsg('전체 권수는 1 이상의 정수로 입력하세요.');
      }
      if (
        Number.isNaN(finalCurrentVol) ||
        finalCurrentVol < 0 ||
        finalCurrentVol > finalTotalVol
      ) {
        return setErrorMsg(
          `현재 읽은 권수는 0 ~ ${finalTotalVol} 사이로 입력하세요.`
        );
      }
      finalSeriesCompleted = isSeriesCompleted;
    }

    const cleanHighlights = highlights.map((h) => h.trim()).filter(Boolean);
    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      title: trimmedTitle,
      subtitle: subtitle.trim() || null,
      authors: cleanAuthors,
      translator: translator.trim() || null,
      publisher: publisher.trim() || null,
      isbn: isbn.trim() || null,
      genre,
      kdc_code: trimmedKdc || null,
      published_date: publishedDate || null,
      is_series: isSeries,
      total_volumes: finalTotalVol,
      current_volume: finalCurrentVol,
      is_series_completed: finalSeriesCompleted,
      total_pages: parsedPages,
      status,
      started_date: startedDate || null,
      finished_date: finishedDate || null,
      read_count: parsedReadCount,
      rating,
      is_favorite: isFavorite,
      comment: comment.trim() || null,
      highlights: cleanHighlights,
      is_owned: isOwned,
      format,
      acquisition_source: acquisitionSource || null,
      cover_url: trimmedCoverUrl || null,
      tags: cleanTags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase.from('books').update(payload).eq('id', initialBook!.id)
      : await supabase.from('books').insert(payload);
    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('이미 동일한 ISBN으로 등록된 도서가 존재합니다.');
      } else {
        setErrorMsg(`도서 저장 실패: ${error.message}`);
      }
      return;
    }

    onSaved(
      isEdit ? `"${trimmedTitle}" 도서 기록이 수정되었습니다.` : `"${trimmedTitle}" 도서가 등록되었습니다.`
    );
  };

  const handleDelete = async () => {
    if (!initialBook) return;
    if (!window.confirm(`"${initialBook.title}" 도서 기록을 삭제할까요?`)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('books')
      .update({ deleted_at: makeSafeDeletedAt(initialBook.created_at) })
      .eq('id', initialBook.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`독서 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialBook.title}" 독서 기록이 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1a1510]/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fcf9f2] rounded-2xl shadow-2xl border border-[#cfc2ab] w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#2c241d] text-[#f8f3ea] px-5 py-4 flex items-center justify-between shrink-0 border-b-2 border-[#8c5a3c]">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#d9a773]" />
            <h2 className="text-base sm:text-lg font-extrabold">
              {isEdit ? '독서 기록 편집' : '새 독서 기록 추가'}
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

          {/* 기본 핵심 입력 항목 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1">
                타이틀 (시리즈는 시리즈명) *
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 데이터 중심 애플리케이션 설계"
                required
                className="w-full border border-[#d6c9b4] bg-white rounded-xl px-3 py-2 text-sm font-bold text-[#241d17] focus:border-[#8c5a3c] outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1">
                장르 *
              </label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value as BookGenre)}
                className="w-full border border-[#d6c9b4] bg-white rounded-xl px-2.5 py-2 text-xs font-bold text-[#241d17]"
              >
                {BOOK_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1">
                저자 (공동저자는 쉼표 구분) *
              </label>
              <input
                type="text"
                value={authorsText}
                onChange={(e) => setAuthorsText(e.target.value)}
                placeholder="예: 마틴 클레프만"
                required
                className="w-full border border-[#d6c9b4] bg-white rounded-xl px-3 py-2 text-sm font-bold text-[#241d17] focus:border-[#8c5a3c] outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1">
                읽기 시작한 날
              </label>
              <input
                type="date"
                value={startedDate}
                onChange={(e) => setStartedDate(e.target.value)}
                className="w-full border border-[#d6c9b4] bg-white rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1">
                다 읽은 날
              </label>
              <input
                type="date"
                value={finishedDate}
                min={startedDate || undefined}
                onChange={(e) => setFinishedDate(e.target.value)}
                className="w-full border border-[#d6c9b4] bg-white rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            {/* 상태 선택 (한글 라벨) */}
            <div className="sm:col-span-12">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1.5">
                독서 상태 *
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {BOOK_STATUSES.map((st) => {
                  const meta = BOOK_STATUS_META[st];
                  const selected = status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(st)}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                        selected
                          ? `${meta.badgeClass} ring-1 ring-[#2c241d] border-[#2c241d]`
                          : 'bg-white border-[#dfd4c1] text-[#7c6a57] hover:bg-[#f5eee2]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 평점 (1~5점) + 인생책 즐겨찾기 */}
            <div className="sm:col-span-7 bg-white border border-[#e3d9c8] rounded-xl p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#5c4b3b]">
                평점 (다시 클릭해 해제)
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating((prev) => (prev === n ? null : n))}
                    className="p-1 cursor-pointer hover:scale-110 transition-transform"
                    title={`${n}점`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        rating !== null && n <= rating
                          ? 'text-amber-500 fill-amber-400'
                          : 'text-stone-300'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-1 text-xs font-mono font-bold text-[#6e5c4a] w-8 text-right">
                  {rating ? `${rating}/5` : '-'}
                </span>
              </div>
            </div>

            <div className="sm:col-span-5 flex items-stretch">
              <button
                type="button"
                onClick={() => setIsFavorite((prev) => !prev)}
                className={`w-full rounded-xl border px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isFavorite
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'bg-white border-[#e3d9c8] text-[#7c6a57] hover:bg-[#f5eee2]'
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${
                    isFavorite ? 'text-amber-600 fill-amber-500' : ''
                  }`}
                />
                {isFavorite ? '인생책 즐겨찾기 등록됨' : '인생책 즐겨찾기'}
              </button>
            </div>

            {/* 감상평 · 총평 */}
            <div className="sm:col-span-12">
              <label className="block text-xs font-extrabold text-[#5c4b3b] mb-1">
                감상평 · 총평 (comment, 상세 모달에 전체 표시)
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="책을 읽고 느낀 점이나 핵심 인상을 자유롭게 남겨보세요."
                className="w-full border border-[#d6c9b4] bg-white rounded-xl p-3 text-xs leading-relaxed focus:border-[#8c5a3c] outline-none resize-y"
              />
            </div>
          </div>

          {/* + 상세 서지 정보 펼치기 / 접기 */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-[#8c5a3c]/50 bg-[#f5eee2] hover:bg-[#ede3d2] text-[#5c3d28] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {showDetails ? (
                <>
                  <Minus className="w-4 h-4" /> 상세 서지 · 시리즈 · 발췌 정보 접기
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> 상세 서지 · 시리즈 · 발췌 · 소장 정보 펼치기
                </>
              )}
            </button>
          </div>

          {showDetails && (
            <div className="bg-[#f6f0e5] border border-[#dfd2bc] rounded-xl p-4 space-y-4">
              {/* 부가 서지 정보 */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    부제 (subtitle)
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="예: 신뢰할 수 있고 확장 가능하며 유지보수하기 쉬운 시스템"
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    역자 (translator)
                  </label>
                  <input
                    type="text"
                    value={translator}
                    onChange={(e) => setTranslator(e.target.value)}
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    출판사 (publisher)
                  </label>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    출간일
                  </label>
                  <input
                    type="date"
                    value={publishedDate}
                    onChange={(e) => setPublishedDate(e.target.value)}
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    ISBN (하이픈 자동 제거)
                  </label>
                  <input
                    type="text"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    placeholder="9791158390983"
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    KDC 분류
                  </label>
                  <input
                    type="text"
                    value={kdcCode}
                    onChange={(e) => setKdcCode(e.target.value)}
                    placeholder="005.133"
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    총 페이지
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={totalPages}
                    onChange={(e) => setTotalPages(e.target.value)}
                    placeholder="600"
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs text-center"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    완독 회독 수
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={readCount}
                    onChange={(e) => setReadCount(e.target.value)}
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs text-center font-bold"
                  />
                </div>
              </div>

              {/* 시리즈 설정 */}
              <div className="bg-white/80 border border-[#e3d9c8] rounded-xl p-3 space-y-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#3c2d20] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSeries}
                    onChange={(e) => handleToggleSeries(e.target.checked)}
                    className="w-4 h-4 accent-[#8c5a3c]"
                  />
                  시리즈 도서 (전집 · 만화 · 다권 구성)
                </label>

                {isSeries && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-[#6e5c4a] mb-1">
                        전체 권수 *
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={totalVolumes}
                        onChange={(e) => setTotalVolumes(e.target.value)}
                        className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-center"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#6e5c4a] mb-1">
                        현재 읽은 권수
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={parseInt(totalVolumes || '1', 10) || 1}
                        value={currentVolume}
                        onChange={(e) => setCurrentVolume(e.target.value)}
                        className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-center"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#6e5c4a] mb-1">
                        완결 여부
                      </label>
                      <select
                        value={isSeriesCompleted ? 'true' : 'false'}
                        onChange={(e) =>
                          setIsSeriesCompleted(e.target.value === 'true')
                        }
                        className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                      >
                        <option value="false">연재 중</option>
                        <option value="true">완결</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* 소장 · 포맷 · 표지 URL */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3 flex items-end">
                  <label className="w-full flex items-center justify-center gap-2 bg-white border border-[#d6c9b4] rounded-lg px-3 py-1.5 text-xs font-extrabold text-[#3c2d20] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isOwned}
                      onChange={(e) => setIsOwned(e.target.checked)}
                      className="w-4 h-4 accent-[#8c5a3c]"
                    />
                    소장 중
                  </label>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    도서 포맷 *
                  </label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as BookFormat)}
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  >
                    {BOOK_FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    입수 · 열람 경로
                  </label>
                  <select
                    value={acquisitionSource}
                    onChange={(e) =>
                      setAcquisitionSource(
                        e.target.value as BookAcquisitionSource | ''
                      )
                    }
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  >
                    <option value="">선택 안 함</option>
                    {BOOK_ACQUISITION_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-12">
                  <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                    외부 표지 이미지 URL (비워두면 Storage books/{'{id}'}.jpg 자동 사용)
                  </label>
                  <input
                    type="url"
                    value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full border border-[#d6c9b4] bg-white rounded-lg px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              {/* 기억하고 싶은 문장 · 발췌 (highlights TEXT[]) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-[#5c4b3b]">
                    기억하고 싶은 문장 · 발췌 (highlights)
                  </label>
                  <button
                    type="button"
                    onClick={() => setHighlights((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8c5a3c]/15 hover:bg-[#8c5a3c]/25 text-[#5c3d28] text-[11px] font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 문장 추가
                  </button>
                </div>

                {highlights.length === 0 ? (
                  <p className="text-[11px] italic text-[#8a7967]">
                    인상 깊었던 구절을 남기려면 [+ 문장 추가]를 누르세요.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {highlights.map((val, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <textarea
                          rows={2}
                          value={val}
                          onChange={(e) =>
                            setHighlights((prev) =>
                              prev.map((h, i) => (i === idx ? e.target.value : h))
                            )
                          }
                          placeholder={`발췌 문장 #${idx + 1}`}
                          className="flex-1 border border-[#d6c9b4] bg-white rounded-lg px-2.5 py-1.5 text-xs leading-relaxed"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setHighlights((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer"
                          title="문장 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 태그 */}
              <div>
                <label className="block text-[11px] font-extrabold text-[#5c4b3b] mb-1">
                  태그 (tags, 쉼표 구분)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="예: DB, 추천도서, 고전"
                  className="w-full border border-[#d6c9b4] bg-white rounded-lg px-3 py-1.5 text-xs"
                />
              </div>

              {/* 편집 시 Storage 업로드 경로 안내 */}
              {initialBook && (
                <div className="text-[11px] font-mono text-[#6e5c4a] bg-white/80 border border-[#dfd2bc] rounded-lg px-3 py-2 space-y-0.5">
                  <div>
                    표지 폴백: <strong>meka-fururu/books/{initialBook.id}.jpg</strong>
                  </div>
                  <div>
                    독서 요약:{' '}
                    <strong>meka-fururu/books/summary/{initialBook.id}.md</strong> (.txt / .pdf 지원)
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-[#e5dccb]">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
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
                className="px-4 py-2 text-xs font-bold text-[#6e5c4a] bg-[#eee6d8] hover:bg-[#e3d8c6] rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#2c241d] hover:bg-[#42362b] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '도서 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}