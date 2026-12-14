'use client';

import { useState, useMemo } from 'react';
import {
  X,
  Plus,
  Minus,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Star,
  ArrowUp,
  ArrowDown,
  NotebookPen,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ReviewCategoryItem,
  type ReviewItem,
  type ReviewStatus,
  type ReviewSection,
  REVIEW_STATUSES,
  REVIEW_STATUS_META,
  SOURCE_TABLE_SUGGESTIONS,
  SOURCE_TABLE_REGEX,
  UUID_REGEX,
  makeSafeDeletedAt,
} from '@/lib/reviewTypes';

type Props = {
  categories: ReviewCategoryItem[];
  initialReview: ReviewItem | null;
  todayStr: string;
  onClose: () => void;
  onSaved: (reviewId: string | null, message: string) => void;
  onOpenCategoryManager: () => void;
};

type SectionDraft = {
  key: string;
  heading: string;
  body: string;
  rating: number | null;
  imagesText: string;
};

function makeSectionDraft(heading = ''): SectionDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    heading,
    body: '',
    rating: null,
    imagesText: '',
  };
}

export default function ReviewFormModal({
  categories,
  initialReview,
  todayStr,
  onClose,
  onSaved,
  onOpenCategoryManager,
}: Props) {
  const isEdit = Boolean(initialReview);

  const selectableCategories = useMemo(() => {
    if (isEdit) return categories;
    const active = categories.filter((c) => c.is_active);
    return active.length > 0 ? active : categories;
  }, [categories, isEdit]);

  const initialCat = useMemo(() => {
    if (initialReview) {
      return categories.find((c) => c.id === initialReview.category_id) || null;
    }
    return selectableCategories[0] || null;
  }, [categories, initialReview, selectableCategories]);

  const [categoryId, setCategoryId] = useState(initialCat?.id || '');
  const [title, setTitle] = useState(initialReview?.title || '');
  const [subjectName, setSubjectName] = useState(
    initialReview?.subject_name || ''
  );
  const [writtenDate, setWrittenDate] = useState(
    initialReview?.written_date || todayStr
  );
  const [status, setStatus] = useState<ReviewStatus>(
    initialReview?.status || '작성중'
  );
  const [rating, setRating] = useState<number | null>(
    initialReview?.rating ?? null
  );
  const [hasSpoiler, setHasSpoiler] = useState(
    initialReview?.has_spoiler ?? false
  );
  const [summary, setSummary] = useState(initialReview?.summary || '');
  const [prosText, setProsText] = useState(
    (initialReview?.pros || []).join('\n')
  );
  const [consText, setConsText] = useState(
    (initialReview?.cons || []).join('\n')
  );

  // 본문 섹션 드래프트 (신규 작성 시 첫 분류의 default_toc 자동 세팅)
  const [sections, setSections] = useState<SectionDraft[]>(() => {
    if (initialReview && initialReview.sections.length > 0) {
      return initialReview.sections.map((s, idx) => ({
        key: `init-${idx}-${s.heading}`,
        heading: s.heading || '',
        body: s.body || '',
        rating: s.rating ?? null,
        imagesText: (s.images || []).join('\n'),
      }));
    }
    if (!initialReview && initialCat && initialCat.default_toc.length > 0) {
      return initialCat.default_toc.map((h) => makeSectionDraft(h));
    }
    return [makeSectionDraft('')];
  });

  // 부가 정보 (이미지 갤러리 URL, 원본 테이블 연결, 태그)
  const [imageUrlsText, setImageUrlsText] = useState(
    (initialReview?.image_urls || []).join('\n')
  );
  const [sourceTable, setSourceTable] = useState(
    initialReview?.source_table || ''
  );
  const [sourceId, setSourceId] = useState(initialReview?.source_id || '');
  const [tagsText, setTagsText] = useState(
    (initialReview?.tags || []).join(', ')
  );

  const [showMetaSection, setShowMetaSection] = useState<boolean>(() =>
    Boolean(
      initialReview &&
        (initialReview.image_urls.length > 0 ||
          initialReview.source_table ||
          initialReview.source_id ||
          initialReview.tags.length > 0)
    )
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.id === categoryId) || null,
    [categories, categoryId]
  );

  // 분류 변경 시 (신규 작성 중이며 아직 본문을 쓰지 않았을 때) 기본 목차 자동 적용
  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
    if (isEdit) return;
    const nextCat = categories.find((c) => c.id === nextCatId);
    const hasAnyBody = sections.some((s) => s.body.trim() !== '');
    if (!hasAnyBody && nextCat && nextCat.default_toc.length > 0) {
      setSections(nextCat.default_toc.map((h) => makeSectionDraft(h)));
    }
  };

  // 수동으로 현재 분류의 기본 목차 템플릿 적용
  const handleApplyDefaultToc = () => {
    if (!selectedCategoryObj || selectedCategoryObj.default_toc.length === 0) {
      return;
    }
    const existingHeadings = new Set(
      sections.map((s) => s.heading.trim()).filter(Boolean)
    );
    const toAppend = selectedCategoryObj.default_toc
      .filter((h) => !existingHeadings.has(h.trim()))
      .map((h) => makeSectionDraft(h));

    if (toAppend.length === 0) return;

    setSections((prev) => {
      const cleaned = prev.filter(
        (s) => s.heading.trim() !== '' || s.body.trim() !== ''
      );
      return [...cleaned, ...toAppend];
    });
  };

  const updateSection = (
    idx: number,
    patch: Partial<Omit<SectionDraft, 'key'>>
  ) => {
    setSections((prev) =>
      prev.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec))
    );
  };

  const moveSection = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= sections.length) return;
    setSections((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const totalCharCount = useMemo(
    () => sections.reduce((sum, s) => sum + s.body.length, 0),
    [sections]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!categoryId) return setErrorMsg('리뷰 분류를 선택하세요.');
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('리뷰 글 제목을 입력하세요.');
    if (!writtenDate) return setErrorMsg('작성일을 선택하세요.');

    // source_table & source_id 쌍·형식 검증
    const trimmedSourceTable = sourceTable.trim();
    const trimmedSourceId = sourceId.trim();
    if (
      (trimmedSourceTable && !trimmedSourceId) ||
      (!trimmedSourceTable && trimmedSourceId)
    ) {
      return setErrorMsg(
        '원본 연결은 테이블명(source_table)과 레코드 UUID(source_id)를 둘 다 입력하거나 둘 다 비워야 합니다.'
      );
    }
    if (trimmedSourceTable && !SOURCE_TABLE_REGEX.test(trimmedSourceTable)) {
      return setErrorMsg(
        '원본 테이블명은 영문 소문자로 시작하는 소문자·숫자·밑줄(_) 형식이어야 합니다. (예: books, trips)'
      );
    }
    if (trimmedSourceId && !UUID_REGEX.test(trimmedSourceId)) {
      return setErrorMsg('원본 레코드 ID는 올바른 UUID 형식이어야 합니다.');
    }

    const cleanPros = prosText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const cleanCons = consText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const cleanImageUrls = imageUrlsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const cleanSections: ReviewSection[] = sections
      .map((s) => {
        const imgs = s.imagesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        return {
          heading: s.heading.trim(),
          body: s.body.trimEnd(),
          ...(s.rating !== null ? { rating: s.rating } : {}),
          ...(imgs.length > 0 ? { images: imgs } : {}),
        };
      })
      .filter(
        (s) =>
          s.heading !== '' ||
          s.body.trim() !== '' ||
          (s.images && s.images.length > 0)
      );

    const payload = {
      category_id: categoryId,
      title: trimmedTitle,
      subject_name: subjectName.trim() || null,
      written_date: writtenDate,
      status,
      rating,
      summary: summary.trim() || null,
      pros: cleanPros,
      cons: cleanCons,
      sections: cleanSections,
      image_urls: cleanImageUrls,
      has_spoiler: hasSpoiler,
      tags: cleanTags,
      source_table: trimmedSourceTable || null,
      source_id: trimmedSourceId || null,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('reviews')
          .update(payload)
          .eq('id', initialReview!.id)
          .select('id')
          .single()
      : await supabase.from('reviews').insert(payload).select('id').single();
    setIsSaving(false);

    if (error || !data) {
      setErrorMsg(`리뷰 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      return;
    }

    onSaved(
      data.id as string,
      isEdit ? `"${trimmedTitle}" 리뷰가 수정되었습니다.` : `"${trimmedTitle}" 리뷰가 등록되었습니다.`
    );
  };

  const handleDelete = async () => {
    if (!initialReview) return;
    if (!window.confirm(`"${initialReview.title}" 리뷰를 삭제할까요?`)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('reviews')
      .update({ deleted_at: makeSafeDeletedAt(initialReview.created_at) })
      .eq('id', initialReview.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`리뷰 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(null, `"${initialReview.title}" 리뷰가 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fdfcf7] rounded-2xl shadow-2xl border border-slate-300 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#1e3a5f] text-white px-5 py-4 flex items-center justify-between shrink-0 border-b-2 border-rose-300">
          <div className="flex items-center gap-2">
            <NotebookPen className="w-5 h-5 text-amber-300" />
            <h2 className="text-base sm:text-lg font-black">
              {isEdit ? '리뷰 글 편집' : '새 리뷰 글 작성'}
            </h2>
            <span className="font-mono text-[11px] bg-white/15 px-2 py-0.5 rounded text-sky-100">
              본문 {totalCharCount.toLocaleString('ko-KR')}자
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {selectableCategories.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-extrabold text-slate-700">
              먼저 리뷰 분류를 1개 이상 등록해 주세요.
            </p>
            <p className="text-xs text-slate-500">
              [분류 관리]에서 보드게임, 독서, 게임 등 원하는 분류와 기본 목차 템플릿을 만들 수 있습니다.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCategoryManager();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1e3a5f] text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> 분류 관리 열기
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
            {errorMsg && (
              <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1. 기본 메타 정보 */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    분류 (category) *
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    required
                    className="w-full border border-slate-300 bg-white rounded-xl px-2.5 py-2 text-xs font-bold"
                  >
                    {selectableCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    작성일 (written_date) *
                  </label>
                  <input
                    type="date"
                    value={writtenDate}
                    onChange={(e) => setWrittenDate(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    작성 상태 *
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {REVIEW_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`py-2 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-all ${
                          status === st
                            ? `${REVIEW_STATUS_META[st].badgeClass} ring-1 ring-[#1e3a5f] border-[#1e3a5f]`
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-8">
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    리뷰 글 제목 (title) *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="예: [보드게임 리뷰] 옵세션(Obsession) — 빅토리아 시대 귀족 가문 경영기"
                    required
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1e3a5f] outline-none"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    리뷰 대상명 (subject_name)
                  </label>
                  <input
                    type="text"
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    placeholder="예: 옵세션, 오사카 여행"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:border-[#1e3a5f] outline-none"
                  />
                </div>

                {/* 평점 + 스포일러 */}
                <div className="sm:col-span-7 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-600">
                    종합 평점 (선택)
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setRating((prev) => (prev === n ? null : n))
                        }
                        className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            rating !== null && n <= rating
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="font-mono text-xs font-bold text-slate-500 w-7 text-right">
                      {rating ? `${rating}/5` : '-'}
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-5 flex items-stretch">
                  <button
                    type="button"
                    onClick={() => setHasSpoiler((prev) => !prev)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      hasSpoiler
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {hasSpoiler ? '스포일러 포함 글 (가림막 적용)' : '스포일러 없음'}
                  </button>
                </div>

                {/* 한줄평 */}
                <div className="sm:col-span-12">
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    한줄평 · 요약 (summary)
                  </label>
                  <input
                    type="text"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="리뷰의 핵심 결론을 1~2문장으로 요약해 보세요."
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:border-[#1e3a5f] outline-none"
                  />
                </div>

                {/* 장단점 */}
                <div className="sm:col-span-6">
                  <label className="block text-xs font-extrabold text-emerald-700 mb-1">
                    핵심 장점 (줄바꿈으로 항목 구분)
                  </label>
                  <textarea
                    rows={3}
                    value={prosText}
                    onChange={(e) => setProsText(e.target.value)}
                    placeholder={'테마와 시스템의 높은 몰입감\n리플레이성이 뛰어남'}
                    className="w-full border border-emerald-200 bg-emerald-50/30 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-extrabold text-rose-700 mb-1">
                    핵심 단점 (줄바꿈으로 항목 구분)
                  </label>
                  <textarea
                    rows={3}
                    value={consText}
                    onChange={(e) => setConsText(e.target.value)}
                    placeholder={'초반 세팅과 규칙 설명이 다소 김\n영문 텍스트 의존도 있음'}
                    className="w-full border border-rose-200 bg-rose-50/30 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* 2. 목차 & 본문 섹션 에디터 (sections JSONB) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-[#1e3a5f]">
                    목차 · 본문 섹션 ({sections.length}개)
                  </h3>
                  <p className="text-[11px] text-slate-400 font-semibold">
                    각 섹션의 목차 제목은 저장 시 DB 트리거로 toc 컬럼에 자동 동기화됩니다.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {selectedCategoryObj &&
                    selectedCategoryObj.default_toc.length > 0 && (
                      <button
                        type="button"
                        onClick={handleApplyDefaultToc}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-extrabold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> 기본 목차 채우기
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() =>
                      setSections((prev) => [...prev, makeSectionDraft('')])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#152b47] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 섹션 추가
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {sections.map((sec, idx) => (
                  <div
                    key={sec.key}
                    className="bg-white border border-slate-300 rounded-xl p-4 space-y-2.5 shadow-2xs"
                  >
                    {/* 섹션 헤더: 순서 + 목차명 + 부분 평점 + 이동/삭제 */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-[#1e3a5f] font-mono text-xs font-black shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      <input
                        type="text"
                        value={sec.heading}
                        onChange={(e) =>
                          updateSection(idx, { heading: e.target.value })
                        }
                        placeholder="목차 소제목 (예: 플레이 감상, 전투 시스템)"
                        className="flex-1 min-w-[180px] border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-extrabold text-slate-900 focus:border-[#1e3a5f] outline-none"
                      />

                      {/* 섹션별 부분 평점 (선택) */}
                      <select
                        value={sec.rating ?? ''}
                        onChange={(e) =>
                          updateSection(idx, {
                            rating:
                              e.target.value === ''
                                ? null
                                : Number(e.target.value),
                          })
                        }
                        className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold bg-slate-50"
                        title="섹션 부분 평점 (선택)"
                      >
                        <option value="">부분 평점 없음</option>
                        <option value="5">★ 5점</option>
                        <option value="4">★ 4점</option>
                        <option value="3">★ 3점</option>
                        <option value="2">★ 2점</option>
                        <option value="1">★ 1점</option>
                      </select>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                          title="위로 이동"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                          title="아래로 이동"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) =>
                              prev.length > 1
                                ? prev.filter((_, i) => i !== idx)
                                : [makeSectionDraft('')]
                            )
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="섹션 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 섹션 본문 */}
                    <textarea
                      rows={4}
                      value={sec.body}
                      onChange={(e) =>
                        updateSection(idx, { body: e.target.value })
                      }
                      placeholder="이 목차에 해당하는 상세 리뷰 내용을 작성하세요."
                      className="w-full border border-slate-200 bg-[#fdfcf7] rounded-lg p-3 text-xs sm:text-sm leading-relaxed focus:border-[#1e3a5f] outline-none resize-y"
                    />

                    {/* 섹션 내 이미지 URL (줄바꿈 구분) */}
                    <div>
                      <input
                        type="text"
                        value={sec.imagesText.replace(/\n/g, ' ')}
                        onChange={(e) =>
                          updateSection(idx, {
                            imagesText: e.target.value
                              .split(/\s+/)
                              .join('\n'),
                          })
                        }
                        placeholder="섹션 본문 하단 이미지 URL (선택, 여러 장은 공백으로 구분)"
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-600 focus:border-[#1e3a5f] outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. 접었다 펼치는 부가 정보 (갤러리 이미지 URL · 원본 레코드 연결 · 태그) */}
            <div>
              <button
                type="button"
                onClick={() => setShowMetaSection((prev) => !prev)}
                className="w-full py-2.5 px-4 rounded-xl border border-dashed border-[#1e3a5f]/40 bg-sky-50/70 hover:bg-sky-100/70 text-[#1e3a5f] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {showMetaSection ? (
                  <>
                    <Minus className="w-4 h-4" /> 이미지 갤러리 · 원본 레코드 연결 · 태그 접기
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> 이미지 갤러리 URL · 원본 레코드 연결(source) · 태그 펼치기
                  </>
                )}
              </button>
            </div>

            {showMetaSection && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    갤러리 이미지 URL 목록 (image_urls, 줄바꿈으로 여러 장 입력)
                  </label>
                  <textarea
                    rows={3}
                    value={imageUrlsText}
                    onChange={(e) => setImageUrlsText(e.target.value)}
                    placeholder={
                      'https://.../storage/v1/object/public/meka-fururu/reviews/photo1.jpg\nhttps://.../photo2.jpg'
                    }
                    className="w-full border border-slate-300 bg-white rounded-lg p-2.5 text-xs font-mono leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-extrabold text-slate-600 mb-1">
                      원본 테이블명 (source_table, 선택)
                    </label>
                    <input
                      type="text"
                      list="review-source-tables"
                      value={sourceTable}
                      onChange={(e) => setSourceTable(e.target.value)}
                      placeholder="예: books, trips, boardgames"
                      className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-mono"
                    />
                    <datalist id="review-source-tables">
                      {SOURCE_TABLE_SUGGESTIONS.map((tb) => (
                        <option key={tb} value={tb} />
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-7">
                    <label className="block text-xs font-extrabold text-slate-600 mb-1">
                      원본 레코드 UUID (source_id, 직접 입력)
                    </label>
                    <input
                      type="text"
                      value={sourceId}
                      onChange={(e) => setSourceId(e.target.value)}
                      placeholder="예: 550e8400-e29b-41d4-a716-446655440000"
                      className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-600 mb-1">
                    태그 (tags, 쉼표 구분)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="예: RPG, 내돈내산, 재방문의사"
                    className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            {/* 하단 버튼 */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <div>
                {isEdit && (
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    리뷰 삭제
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
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1e3a5f] hover:bg-[#152b47] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {isEdit ? '리뷰 수정 저장' : '리뷰 저장'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}