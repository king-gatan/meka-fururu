'use client';

import { useState, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Minus,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Eye,
  Pencil,
  Pin,
  Bold,
  Underline,
  Highlighter,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { BallpointPenIcon } from '@/components/study/BallpointPenIcon';
import StudyMarkdownView from '@/components/study/StudyMarkdownView';
import {
  type StudyNoteItem,
  type StudyTypeSuggestion,
  type MasteryStatus,
  type StudySourceType,
  MASTERY_STATUSES,
  MASTERY_STATUS_META,
  STUDY_SOURCE_TYPES,
  STUDY_SOURCE_TABLE_SUGGESTIONS,
  UNDERSTANDING_LABELS,
  SOURCE_TABLE_REGEX,
  UUID_REGEX,
  addDaysToYmd,
  makeSafeDeletedAt,
} from '@/lib/studyTypes';

type Props = {
  initialNote: StudyNoteItem | null;
  allNotes: StudyNoteItem[];
  typeSuggestions: StudyTypeSuggestion[];
  todayStr: string;
  fontClassName: string;
  onClose: () => void;
  onSaved: (savedId: string | null, message: string) => void;
};

export default function StudyFormModal({
  initialNote,
  allNotes,
  typeSuggestions,
  todayStr,
  fontClassName,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialNote);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);

  // 핵심 항목
  const [title, setTitle] = useState(initialNote?.title || '');
  const [studyType, setStudyType] = useState(initialNote?.study_type || '');
  const [studyDate, setStudyDate] = useState(
    initialNote?.study_date || todayStr
  );
  const [masteryStatus, setMasteryStatus] = useState<MasteryStatus>(
    initialNote?.mastery_status || '학습중'
  );
  const [understandingLevel, setUnderstandingLevel] = useState<number | null>(
    initialNote?.understanding_level ?? null
  );
  const [isPinned, setIsPinned] = useState(initialNote?.is_pinned ?? false);
  const [summary, setSummary] = useState(initialNote?.summary || '');
  const [content, setContent] = useState(initialNote?.content || '');
  const [previewMode, setPreviewMode] = useState(false);

  // 핵심 요점
  const [keyTakeaways, setKeyTakeaways] = useState<string[]>(() =>
    initialNote && initialNote.key_takeaways.length > 0
      ? [...initialNote.key_takeaways]
      : []
  );

  // 부가 항목 (상위 노트 · 복습 일정 · 출처 · 첨부 · 원본 연결 · 태그)
  const [parentNoteId, setParentNoteId] = useState(
    initialNote?.parent_note_id || ''
  );
  const [reviewCount, setReviewCount] = useState(
    String(initialNote?.review_count ?? 0)
  );
  const [nextReviewDate, setNextReviewDate] = useState(
    initialNote?.next_review_date || ''
  );
  const [sourceType, setSourceType] = useState<StudySourceType | ''>(
    initialNote?.source_type || ''
  );
  const [sourceTitle, setSourceTitle] = useState(
    initialNote?.source_title || ''
  );
  const [referenceUrlsText, setReferenceUrlsText] = useState(
    (initialNote?.reference_urls || []).join('\n')
  );
  const [attachmentsText, setAttachmentsText] = useState(
    (initialNote?.attachments || []).join('\n')
  );
  const [sourceTable, setSourceTable] = useState(
    initialNote?.source_table || ''
  );
  const [sourceId, setSourceId] = useState(initialNote?.source_id || '');
  const [tagsText, setTagsText] = useState(
    (initialNote?.tags || []).join(', ')
  );

  const [showExtra, setShowExtra] = useState<boolean>(() =>
    Boolean(
      initialNote &&
        (initialNote.parent_note_id ||
          initialNote.next_review_date ||
          initialNote.review_count > 0 ||
          initialNote.source_type ||
          initialNote.source_title ||
          initialNote.reference_urls.length > 0 ||
          initialNote.attachments.length > 0 ||
          initialNote.source_table ||
          initialNote.tags.length > 0)
    )
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 자기 자신을 제외한 상위 노트 후보
  const parentCandidates = useMemo(
    () => allNotes.filter((n) => n.id !== initialNote?.id),
    [allNotes, initialNote?.id]
  );

  // 드래그한 텍스트에 인라인 서식 적용/해제 (**, __, **__/__**, ==)
  const applyInlineFormat = (
    openMarker: string,
    closeMarker: string,
    placeholderText: string
  ) => {
    const el = contentTextareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end);
    const oLen = openMarker.length;
    const cLen = closeMarker.length;

    let nextValue = '';
    let nextSelStart = start;
    let nextSelEnd = end;

    if (selected) {
      // 선택 영역 자체가 기호로 감싸져 있는 경우 -> 해제
      if (
        selected.length > oLen + cLen &&
        selected.startsWith(openMarker) &&
        selected.endsWith(closeMarker)
      ) {
        const unwrapped = selected.slice(oLen, selected.length - cLen);
        nextValue = content.slice(0, start) + unwrapped + content.slice(end);
        nextSelStart = start;
        nextSelEnd = start + unwrapped.length;
      } else if (
        // 선택 영역 바로 앞뒤가 동일 기호로 감싸져 있는 경우 -> 해제
        start >= oLen &&
        content.slice(start - oLen, start) === openMarker &&
        content.slice(end, end + cLen) === closeMarker
      ) {
        nextValue =
          content.slice(0, start - oLen) +
          selected +
          content.slice(end + cLen);
        nextSelStart = start - oLen;
        nextSelEnd = end - oLen;
      } else {
        nextValue =
          content.slice(0, start) +
          openMarker +
          selected +
          closeMarker +
          content.slice(end);
        nextSelStart = start + oLen;
        nextSelEnd = end + oLen;
      }
    } else {
      nextValue =
        content.slice(0, start) +
        openMarker +
        placeholderText +
        closeMarker +
        content.slice(end);
      nextSelStart = start + oLen;
      nextSelEnd = start + oLen + placeholderText.length;
    }

    setContent(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
    });
  };

  // 에디터 단축키 (Ctrl+B: 굵게, Ctrl+U: 밑줄, Ctrl+Shift+U: 굵게+밑줄, Ctrl+Shift+H: 형광펜)
  const handleContentKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();

    if (key === 'b' && !e.shiftKey) {
      e.preventDefault();
      applyInlineFormat('**', '**', '굵게');
    } else if (key === 'u' && e.shiftKey) {
      e.preventDefault();
      applyInlineFormat('**__', '__**', '굵게+밑줄');
    } else if (key === 'u') {
      e.preventDefault();
      applyInlineFormat('__', '__', '밑줄');
    } else if (key === 'h' && e.shiftKey) {
      e.preventDefault();
      applyInlineFormat('==', '==', '형광펜');
    }
  };

  const handleSetReviewOffset = (days: number) => {
    const base = todayStr || studyDate;
    if (!base) return;
    const target = addDaysToYmd(base, days);
    // next_review_date >= study_date 제약 보장
    setNextReviewDate(studyDate && target < studyDate ? studyDate : target);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    const trimmedType = studyType.trim();
    if (!trimmedTitle) return setErrorMsg('노트 타이틀을 입력하세요.');
    if (!trimmedType) return setErrorMsg('학습 타입(과목·분야)을 입력하세요.');
    if (!studyDate) return setErrorMsg('학습일을 선택하세요.');
    if (!content.trim()) return setErrorMsg('학습 본문을 작성하세요.');

    if (nextReviewDate && nextReviewDate < studyDate) {
      return setErrorMsg('다음 복습 예정일은 학습일보다 빠를 수 없습니다.');
    }

    const parsedReviewCount = parseInt(reviewCount || '0', 10);
    if (Number.isNaN(parsedReviewCount) || parsedReviewCount < 0) {
      return setErrorMsg('복습 횟수는 0 이상의 정수로 입력하세요.');
    }

    const trimmedSourceTable = sourceTable.trim();
    const trimmedSourceId = sourceId.trim();
    if (
      (trimmedSourceTable && !trimmedSourceId) ||
      (!trimmedSourceTable && trimmedSourceId)
    ) {
      return setErrorMsg(
        '원본 연결은 테이블명(source_table)과 UUID(source_id)를 둘 다 입력하거나 둘 다 비워야 합니다.'
      );
    }
    if (trimmedSourceTable && !SOURCE_TABLE_REGEX.test(trimmedSourceTable)) {
      return setErrorMsg(
        '원본 테이블명은 영문 소문자·숫자·밑줄(_) 형식이어야 합니다. (예: books, programs)'
      );
    }
    if (trimmedSourceId && !UUID_REGEX.test(trimmedSourceId)) {
      return setErrorMsg('원본 레코드 ID는 올바른 UUID 형식이어야 합니다.');
    }

    const cleanTakeaways = keyTakeaways.map((k) => k.trim()).filter(Boolean);
    const cleanRefUrls = referenceUrlsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    const cleanAttachments = attachmentsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      parent_note_id: parentNoteId || null,
      study_date: studyDate,
      study_type: trimmedType,
      title: trimmedTitle,
      summary: summary.trim() || null,
      content: content.trimEnd(),
      key_takeaways: cleanTakeaways,
      mastery_status: masteryStatus,
      understanding_level: understandingLevel,
      review_count: parsedReviewCount,
      next_review_date: nextReviewDate || null,
      source_type: sourceType || null,
      source_title: sourceTitle.trim() || null,
      reference_urls: cleanRefUrls,
      attachments: cleanAttachments,
      source_table: trimmedSourceTable || null,
      source_id: trimmedSourceId || null,
      is_pinned: isPinned,
      tags: cleanTags,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('study_notes')
          .update(payload)
          .eq('id', initialNote!.id)
          .select('id')
          .single()
      : await supabase
          .from('study_notes')
          .insert(payload)
          .select('id')
          .single();
    setIsSaving(false);

    if (error || !data) {
      setErrorMsg(`노트 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      return;
    }

    onSaved(
      data.id as string,
      isEdit
        ? `"${trimmedTitle}" 노트가 수정되었습니다.`
        : `"${trimmedTitle}" 노트가 기록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialNote) return;
    if (!window.confirm(`"${initialNote.title}" 스터디 노트를 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('study_notes')
      .update({ deleted_at: makeSafeDeletedAt(initialNote.created_at) })
      .eq('id', initialNote.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`노트 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(null, `"${initialNote.title}" 노트가 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fafaf7] rounded-2xl shadow-2xl border-2 border-[#1c1e21] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 상단 헤더 */}
        <div className="bg-white border-b-2 border-[#1c1e21] px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <BallpointPenIcon className="w-6 h-6" />
            <h2 className="text-base sm:text-lg font-black text-[#1c1e21]">
              {isEdit ? '스터디 노트 편집' : '새 스터디 노트 작성'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-[#b91c1c] text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. 기본 메타 정보 */}
          <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-neutral-600 mb-1">
                  타이틀 (title) *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: PostgreSQL B-Tree 인덱스 동작 원리"
                  required
                  className="w-full border border-neutral-300 rounded-xl px-3 py-2 text-sm font-bold text-[#1c1e21] focus:border-[#1d4ed8] outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-extrabold text-neutral-600 mb-1">
                  학습 타입 (자유 입력 · 자동완성) *
                </label>
                <input
                  type="text"
                  list="study-type-suggestions-list"
                  value={studyType}
                  onChange={(e) => setStudyType(e.target.value)}
                  placeholder="예: 데이터베이스, 수학"
                  required
                  className="w-full border border-neutral-300 rounded-xl px-3 py-2 text-xs font-bold text-[#1d4ed8] focus:border-[#1d4ed8] outline-none"
                />
                <datalist id="study-type-suggestions-list">
                  {typeSuggestions.map((s) => (
                    <option key={s.study_type} value={s.study_type} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-extrabold text-neutral-600 mb-1">
                  학습일 (study_date) *
                </label>
                <input
                  type="date"
                  value={studyDate}
                  min="1900-01-01"
                  max="9999-12-31"
                  onChange={(e) => setStudyDate(e.target.value)}
                  required
                  className="w-full border border-neutral-300 rounded-xl px-2.5 py-2 text-xs font-mono font-bold"
                />
              </div>

              {/* 학습 상태 */}
              <div className="sm:col-span-12">
                <label className="block text-xs font-extrabold text-neutral-600 mb-1.5">
                  학습 · 복습 상태 *
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {MASTERY_STATUSES.map((st) => {
                    const meta = MASTERY_STATUS_META[st];
                    const selected = masteryStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setMasteryStatus(st)}
                        className={`py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                          selected
                            ? `${meta.badgeClass} ring-1 ring-[#1c1e21] border-[#1c1e21]`
                            : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 이해도 자가 평가 + 핵심 노트 고정 */}
              <div className="sm:col-span-8 bg-neutral-50 border border-neutral-200 rounded-xl p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-extrabold text-neutral-600">
                    이해도 평가 (선택, 다시 클릭해 해제)
                  </span>
                  <span className="font-bold text-[#1d4ed8]">
                    {understandingLevel
                      ? `${understandingLevel}/5 · ${UNDERSTANDING_LABELS[understandingLevel]}`
                      : '미평가'}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((lv) => {
                    const selected = understandingLevel === lv;
                    return (
                      <button
                        key={lv}
                        type="button"
                        onClick={() =>
                          setUnderstandingLevel((prev) =>
                            prev === lv ? null : lv
                          )
                        }
                        className={`py-1.5 rounded-lg border text-[10px] font-extrabold cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                            : 'bg-white border-neutral-200 text-neutral-600 hover:border-blue-300'
                        }`}
                      >
                        {UNDERSTANDING_LABELS[lv]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-4 flex items-stretch">
                <button
                  type="button"
                  onClick={() => setIsPinned((prev) => !prev)}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    isPinned
                      ? 'bg-red-50 border-red-300 text-[#dc2626]'
                      : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                  }`}
                >
                  <Pin
                    className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`}
                  />
                  {isPinned ? '핵심 치트시트 고정됨' : '상단 고정 (Pin)'}
                </button>
              </div>

              {/* 1~3줄 요약 */}
              <div className="sm:col-span-12">
                <label className="block text-xs font-extrabold text-neutral-600 mb-1">
                  핵심 요약 (summary, 목록 미리보기용)
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="이 노트의 핵심 내용을 1~2문장으로 요약해 보세요."
                  className="w-full border border-neutral-300 rounded-xl px-3 py-2 text-xs font-semibold focus:border-[#1d4ed8] outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. 학습 본문 (Markdown + 4종 서식 툴바 + 코드블록, 쓰기/미리보기 전환) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-[#1c1e21]">
                학습 본문 (**굵게** · __밑줄__ · **__굵게+밑줄__** · ==형광펜== · ```코드블록) *
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {!previewMode && (
                  <div className="inline-flex items-center rounded-lg border border-neutral-300 bg-white overflow-hidden text-[11px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => applyInlineFormat('**', '**', '굵게')}
                      className="inline-flex items-center px-2 py-1 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                      title="굵게 (**텍스트** · Ctrl+B)"
                    >
                      <Bold className="w-3.5 h-3.5"/>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyInlineFormat('__', '__', '밑줄')}
                      className="inline-flex items-center px-2 py-1 border-l border-neutral-200 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                      title="밑줄 (__텍스트__ · Ctrl+U)"
                    >
                      <Underline className="w-3.5 h-3.5"/>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyInlineFormat('**__', '__**', '굵게+밑줄')
                      }
                      className="inline-flex items-center px-2 py-1 border-l border-neutral-200 text-neutral-800 hover:bg-neutral-100 cursor-pointer font-black underline decoration-2 underline-offset-2 leading-none"
                      title="굵게+밑줄 (**__텍스트__** · Ctrl+Shift+U)"
                    >
                      BU
                    </button>
                    <button
                      type="button"
                      onClick={() => applyInlineFormat('==', '==', '형광펜')}
                      className="inline-flex items-center px-2 py-1 border-l border-neutral-200 text-amber-800 bg-yellow-50 hover:bg-yellow-100 cursor-pointer"
                      title="형광펜 (==텍스트== · Ctrl+Shift+H)"
                    >
                      <Highlighter className="w-3.5 h-3.5"/>
                    </button>
                  </div>
                )}

                <div className="inline-flex rounded-lg border border-neutral-300 bg-white overflow-hidden text-[11px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(false)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 cursor-pointer ${
                      !previewMode
                        ? 'bg-[#1c1e21] text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <Pencil className="w-3 h-3"/> 쓰기
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 border-l border-neutral-300 cursor-pointer ${
                      previewMode
                        ? 'bg-[#1c1e21] text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <Eye className="w-3 h-3"/> 미리보기
                  </button>
                </div>
              </div>
            </div>

            {!previewMode ? (
              <textarea
                ref={contentTextareaRef}
                rows={12}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={handleContentKeyDown}
                placeholder={
                  '## 핵심 개념\n- **굵게**, __밑줄__, **__굵게+밑줄__**, ==형광펜==으로 강조할 수 있습니다.\n\n```sql\nCREATE INDEX idx_example ON table_name (col);\n```'
                }
                required
                className={`${fontClassName} w-full border border-neutral-300 bg-white rounded-xl p-4 text-sm leading-relaxed text-[#1c1e21] focus:border-[#1d4ed8] outline-none resize-y`}
              />
            ) : (
              <div className="min-h-[260px] max-h-[420px] overflow-y-auto border border-neutral-300 bg-white rounded-xl p-5">
                {content.trim() ? (
                  <StudyMarkdownView
                    content={content}
                    fontClassName={fontClassName}
                  />
                ) : (
                  <p className="text-xs italic text-neutral-400 py-10 text-center">
                    미리볼 학습 본문이 없습니다.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 3. 핵심 요점 (key_takeaways) */}
          <div className="bg-white border border-red-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-[#b91c1c] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#dc2626]" />
                핵심 개념 · 공식 · 암기 요점 (key_takeaways)
              </label>
              <button
                type="button"
                onClick={() => setKeyTakeaways((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-[#b91c1c] text-[11px] font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 요점 추가
              </button>
            </div>

            {keyTakeaways.length === 0 ? (
              <p className="text-[11px] italic text-neutral-400">
                시험·복습 시 한눈에 다시 볼 핵심 문장이나 공식을 추가해 두세요.
              </p>
            ) : (
              <div className="space-y-1.5">
                {keyTakeaways.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-[#dc2626] w-5 text-center">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) =>
                        setKeyTakeaways((prev) =>
                          prev.map((k, i) => (i === idx ? e.target.value : k))
                        )
                      }
                      placeholder="예: B-Tree 복합 인덱스는 선두 컬럼 조건이 필수"
                      className="flex-1 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#dc2626]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setKeyTakeaways((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="p-1 text-neutral-400 hover:text-[#dc2626] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. 접이식 부가 정보: 복습 일정 · 상위 노트 · 출처 · 첨부 · 원본 연결 · 태그 */}
          <div>
            <button
              type="button"
              onClick={() => setShowExtra((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-neutral-400 bg-white hover:bg-neutral-50 text-[#1c1e21] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {showExtra ? (
                <>
                  <Minus className="w-4 h-4" /> 복습 일정 · 상위 노트 · 출처 · 첨부 · 태그 접기
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> 복습 일정 · 상위 노트 · 출처 · 첨부 · 원본 연결 · 태그 펼치기
                </>
              )}
            </button>
          </div>

          {showExtra && (
            <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-4">
              {/* 복습 일정 & 상위 노트 */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    상위 개념 · 시리즈 노트 (parent_note_id)
                  </label>
                  <select
                    value={parentNoteId}
                    onChange={(e) => setParentNoteId(e.target.value)}
                    className="w-full border border-neutral-300 bg-white rounded-lg px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="">-- 상위 노트 없음 --</option>
                    {parentCandidates.map((n) => (
                      <option key={n.id} value={n.id}>
                        [{n.study_type}] {n.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    복습 횟수
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={reviewCount}
                    onChange={(e) => setReviewCount(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-center"
                  />
                </div>

                <div className="sm:col-span-5">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-extrabold text-neutral-600">
                      다음 복습 예정일
                    </label>
                    <div className="flex items-center gap-1">
                      {[
                        { d: 1, lbl: '+1일' },
                        { d: 3, lbl: '+3일' },
                        { d: 7, lbl: '+7일' },
                        { d: 30, lbl: '+30일' },
                      ].map((btn) => (
                        <button
                          key={btn.d}
                          type="button"
                          onClick={() => handleSetReviewOffset(btn.d)}
                          className="px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-[#1d4ed8] text-[10px] font-extrabold cursor-pointer"
                        >
                          {btn.lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="date"
                    value={nextReviewDate}
                    min={studyDate || undefined}
                    max="9999-12-31"
                    onChange={(e) => setNextReviewDate(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* 학습 출처 */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    출처 유형 (source_type)
                  </label>
                  <select
                    value={sourceType}
                    onChange={(e) =>
                      setSourceType(e.target.value as StudySourceType | '')
                    }
                    className="w-full border border-neutral-300 bg-white rounded-lg px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="">선택 안 함</option>
                    {STUDY_SOURCE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-8">
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    출처명 (source_title)
                  </label>
                  <input
                    type="text"
                    value={sourceTitle}
                    onChange={(e) => setSourceTitle(e.target.value)}
                    placeholder="예: 데이터 중심 애플리케이션 설계 3장, PostgreSQL 16 공식 문서"
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* 참고 링크 & 첨부 URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    참고 문서 · 강의 링크 (줄바꿈 구분)
                  </label>
                  <textarea
                    rows={3}
                    value={referenceUrlsText}
                    onChange={(e) => setReferenceUrlsText(e.target.value)}
                    placeholder="[https://www.postgresql.org/docs/](https://www.postgresql.org/docs/)..."
                    className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs font-mono leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    첨부 다이어그램 · 이미지 · PDF URL (줄바꿈 구분)
                  </label>
                  <textarea
                    rows={3}
                    value={attachmentsText}
                    onChange={(e) => setAttachmentsText(e.target.value)}
                    placeholder="https://.../diagram.png"
                    className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs font-mono leading-relaxed"
                  />
                </div>
              </div>

              {/* 원본 도메인 테이블 연결 (직접 입력) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    원본 테이블명 (source_table, 선택)
                  </label>
                  <input
                    type="text"
                    list="study-source-tables"
                    value={sourceTable}
                    onChange={(e) => setSourceTable(e.target.value)}
                    placeholder="예: books, projects, programs"
                    className="w-full border border-neutral-300 rounded-lg px-2.5 py-2 text-xs font-mono"
                  />
                  <datalist id="study-source-tables">
                    {STUDY_SOURCE_TABLE_SUGGESTIONS.map((tb) => (
                      <option key={tb} value={tb} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-7">
                  <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                    원본 레코드 UUID (source_id, 직접 입력)
                  </label>
                  <input
                    type="text"
                    value={sourceId}
                    onChange={(e) => setSourceId(e.target.value)}
                    placeholder="예: 550e8400-e29b-41d4-a716-446655440000"
                    className="w-full border border-neutral-300 rounded-lg px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              {/* 태그 */}
              <div>
                <label className="block text-[11px] font-extrabold text-neutral-600 mb-1">
                  세부 태그 (tags, 쉼표 구분)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="예: PostgreSQL, B-Tree, 인덱스"
                  className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-neutral-200">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-[#dc2626] bg-red-50 hover:bg-red-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  노트 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1c1e21] hover:bg-[#1d4ed8] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm transition-colors"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '노트 저장'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}