'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Gowun_Dodum } from 'next/font/google';
import {
  ArrowLeft,
  Plus,
  Search,
  Pin,
  RotateCw,
  FileEdit,
  AlertCircle,
  Loader2,
  CornerDownRight,
  Paperclip,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  BallpointPenIcon,
  UnderstandingInkDots,
} from '@/components/study/BallpointPenIcon';
import StudyDetailModal from '@/components/study/StudyDetailModal';
import StudyFormModal from '@/components/study/StudyFormModal';
import {
  type StudyNoteItem,
  type StudyTypeSuggestion,
  type MasteryStatus,
  MASTERY_STATUSES,
  MASTERY_STATUS_META,
  normalizeStudyNoteRow,
  normalizeStudyTypeSuggestionRow,
} from '@/lib/studyTypes';

const studyFont = Gowun_Dodum({
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
});

type SortMode = 'recent' | 'review_due' | 'understanding' | 'reviews';

export default function StudyPage() {
  const [todayStr, setTodayStr] = useState('');
  const [notes, setNotes] = useState<StudyNoteItem[]>([]);
  const [typeSuggestions, setTypeSuggestions] = useState<StudyTypeSuggestion[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 · 정렬 · 검색
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<MasteryStatus | 'ALL'>('ALL');
  const [dueOnly, setDueOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [searchInput, setSearchInput] = useState('');

  // 단건 빠른 업데이트 로딩 ID
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);

  // 모달 상태
  const [detailNoteId, setDetailNoteId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<StudyNoteItem | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [notesRes, typesRes] = await Promise.all([
      supabase
        .from('v_active_study_notes')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('study_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('v_study_type_suggestions').select('*'),
    ]);

    if (notesRes.error) {
      setErrorMsg(`스터디 노트 불러오기 실패: ${notesRes.error.message}`);
    } else {
      setNotes(
        (notesRes.data || []).map((row) =>
          normalizeStudyNoteRow(row as Record<string, unknown>)
        )
      );
    }

    if (!typesRes.error && typesRes.data) {
      setTypeSuggestions(
        typesRes.data.map((row) =>
          normalizeStudyTypeSuggestionRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // 원클릭 핀 고정 토글
  const handleTogglePin = async (note: StudyNoteItem) => {
    if (busyNoteId) return;
    setBusyNoteId(note.id);
    setErrorMsg('');

    const nextPinned = !note.is_pinned;
    const { error } = await supabase
      .from('study_notes')
      .update({ is_pinned: nextPinned })
      .eq('id', note.id);

    setBusyNoteId(null);

    if (error) {
      setErrorMsg(`고정 상태 변경 실패: ${error.message}`);
      return;
    }

    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, is_pinned: nextPinned } : n))
    );
    setToastMsg(
      nextPinned
        ? `"${note.title}" 노트를 상단에 고정했습니다.`
        : `"${note.title}" 노트의 상단 고정을 해제했습니다.`
    );
  };

  // 원클릭 +1 복습 완료 (DB 트리거가 last_reviewed_at을 NOW()로 자동 갱신)
  const handleIncrementReview = async (note: StudyNoteItem) => {
    if (busyNoteId) return;
    setBusyNoteId(note.id);
    setErrorMsg('');

    const nextCount = note.review_count + 1;
    const { error } = await supabase
      .from('study_notes')
      .update({ review_count: nextCount })
      .eq('id', note.id);

    setBusyNoteId(null);

    if (error) {
      setErrorMsg(`복습 횟수 갱신 실패: ${error.message}`);
      return;
    }

    setToastMsg(`"${note.title}" 복습 완료 +1 (누적 ${nextCount}회)`);
    fetchAll();
  };

  // 상단 요약 통계
  const summaryStats = useMemo(() => {
    let dueCount = 0;
    let inProgressCount = 0;
    let completedCount = 0;
    let totalReviews = 0;

    notes.forEach((n) => {
      totalReviews += n.review_count;
      if (n.is_review_due) dueCount += 1;
      if (n.mastery_status === '학습중' || n.mastery_status === '복습필요') {
        inProgressCount += 1;
      }
      if (n.mastery_status === '이해완료' || n.mastery_status === '정리완료') {
        completedCount += 1;
      }
    });

    return { dueCount, inProgressCount, completedCount, totalReviews };
  }, [notes]);

  // 필터링 & 정렬
  const filteredNotes = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const matched = notes.filter((n) => {
      if (typeFilter !== 'ALL' && n.study_type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && n.mastery_status !== statusFilter) {
        return false;
      }
      if (dueOnly && !n.is_review_due) return false;
      if (pinnedOnly && !n.is_pinned) return false;
      if (!q) return true;

      const pool = [
        n.title,
        n.study_type,
        n.summary || '',
        n.content,
        n.parent_title || '',
        n.source_title || '',
        ...n.key_takeaways,
        ...n.tags,
      ];
      return pool.some((txt) => txt.toLowerCase().includes(q));
    });

    return [...matched].sort((a, b) => {
      // 고정 노트 우선
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;

      if (sortMode === 'review_due') {
        if (a.is_review_due !== b.is_review_due) {
          return a.is_review_due ? -1 : 1;
        }
        const da = a.next_review_date || '9999-12-31';
        const db = b.next_review_date || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
      } else if (sortMode === 'understanding') {
        const ua = a.understanding_level ?? -1;
        const ub = b.understanding_level ?? -1;
        if (ub !== ua) return ub - ua;
      } else if (sortMode === 'reviews') {
        if (b.review_count !== a.review_count) {
          return b.review_count - a.review_count;
        }
      }

      if (b.study_date !== a.study_date) {
        return b.study_date.localeCompare(a.study_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [notes, typeFilter, statusFilter, dueOnly, pinnedOnly, sortMode, searchInput]);

  const activeDetailNote = useMemo(
    () => notes.find((n) => n.id === detailNoteId) || null,
    [notes, detailNoteId]
  );

  const activeChildNotes = useMemo(
    () =>
      activeDetailNote
        ? notes.filter((n) => n.parent_note_id === activeDetailNote.id)
        : [],
    [notes, activeDetailNote]
  );

  const isDetailBusy = activeDetailNote
    ? busyNoteId === activeDetailNote.id
    : false;

  const handleCloseDetail = () => {
    setDetailNoteId(null);
  };

  const handleEditFromDetail = (target: StudyNoteItem) => {
    setDetailNoteId(null);
    setEditingNote(target);
    setFormOpen(true);
  };

  const handleNavigateNote = (targetId: string) => {
    setDetailNoteId(targetId);
  };

  const handleCloseForm = () => {
    setFormOpen(false);
    setEditingNote(null);
  };

  const handleSavedForm = (savedId: string | null, msg: string) => {
    setFormOpen(false);
    setEditingNote(null);
    setToastMsg(msg);
    if (!savedId) setDetailNoteId(null);
    fetchAll();
  };

  return (
    <main className="min-h-screen bg-[#e9e7e2] px-3 sm:px-8 py-7 text-[#1c1e21]">
      <div className="max-w-[1220px] mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-neutral-600 hover:text-[#1c1e21] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditingNote(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1c1e21] hover:bg-[#1d4ed8] text-white shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" /> 새 노트 작성
          </button>
        </div>

        {/* 무제 공책(Blank Notebook) 시트 본체: 좌측 크라프트 제본 테이프 + 순백 무지 페이지 */}
        <div className="bg-[#fcfcfa] rounded-2xl border border-neutral-300 shadow-[0_18px_40px_-16px_rgba(28,30,33,0.22)] overflow-hidden flex">
          {/* 좌측 무지 공책 크라프트 제본 척추 (데스크톱) */}
          <aside
            aria-hidden="true"
            className="hidden md:flex flex-col items-center justify-between py-10 w-10 shrink-0 bg-[#d8cbb8] border-r border-[#bfa98c] relative"
          >
            <div className="w-px h-full border-l border-dashed border-[#8a755b]/60 absolute right-2 inset-y-0" />
            <span className="font-mono text-[9px] font-bold tracking-[0.3em] text-[#6d5a43] [writing-mode:vertical-rl] rotate-180">
              BLANK STUDY NOTE
            </span>
            {/* 3색 볼펜 잉크 도트 장식 */}
            <div className="flex flex-col gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1c1e21]" />
              <span className="w-2 h-2 rounded-full bg-[#1d4ed8]" />
              <span className="w-2 h-2 rounded-full bg-[#dc2626]" />
            </div>
          </aside>

          {/* 무제 백지 공책 메인 영역 */}
          <div className="flex-1 min-w-0 p-5 sm:p-8 space-y-6">
            {/* 표제부 */}
            <header className="pb-5 border-b-2 border-[#1c1e21] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-mono tracking-[0.26em] uppercase font-bold text-neutral-500">
                  <span>BLANK NOTEBOOK</span>
                  <span className="text-[#1d4ed8]">•</span>
                  <span>3-COLOR PEN ARCHIVE</span>
                </div>
                <div className="flex items-center gap-2.5 mt-1">
                  <BallpointPenIcon className="w-9 h-9" />
                  <h1 className="text-2xl sm:text-3xl font-black text-[#111315] tracking-tight">
                    스터디 노트
                  </h1>
                </div>
              </div>

              {/* 3색 잉크 요약 스탯 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setDueOnly(false);
                    setPinnedOnly(false);
                  }}
                  className="px-3 py-2 rounded-xl bg-white border border-neutral-200 hover:border-[#1c1e21] text-left cursor-pointer transition-colors"
                >
                  <div className="text-[10px] font-bold text-neutral-400">
                    전체 노트
                  </div>
                  <div className="font-mono text-base font-black text-[#1c1e21]">
                    {notes.length}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDueOnly((prev) => !prev);
                    setStatusFilter('ALL');
                  }}
                  className={`px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                    dueOnly
                      ? 'bg-red-50 border-[#dc2626]'
                      : 'bg-white border-neutral-200 hover:border-[#dc2626]'
                  }`}
                >
                  <div className="text-[10px] font-bold text-[#dc2626]">
                    복습 기한 도래
                  </div>
                  <div className="font-mono text-base font-black text-[#dc2626]">
                    {summaryStats.dueCount}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('학습중');
                    setDueOnly(false);
                  }}
                  className="px-3 py-2 rounded-xl bg-white border border-neutral-200 hover:border-[#1d4ed8] text-left cursor-pointer transition-colors"
                >
                  <div className="text-[10px] font-bold text-[#1d4ed8]">
                    학습 · 복습중
                  </div>
                  <div className="font-mono text-base font-black text-[#1d4ed8]">
                    {summaryStats.inProgressCount}
                  </div>
                </button>

                <div className="px-3 py-2 rounded-xl bg-white border border-neutral-200 text-left">
                  <div className="text-[10px] font-bold text-neutral-400">
                    완료 / 누적복습
                  </div>
                  <div className="font-mono text-base font-black text-[#1c1e21]">
                    {summaryStats.completedCount}
                    <span className="text-[11px] font-bold text-neutral-400 ml-1">
                      / {summaryStats.totalReviews}회
                    </span>
                  </div>
                </div>
              </div>
            </header>

            {/* 필터 & 검색 컨트롤 */}
            <div className="space-y-3">
              {/* 자유 입력 study_type 추천 칩 (v_study_type_suggestions) */}
              {typeSuggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTypeFilter('ALL')}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                      typeFilter === 'ALL'
                        ? 'bg-[#1c1e21] text-white border-[#1c1e21]'
                        : 'bg-white text-neutral-600 border-neutral-300 hover:border-[#1c1e21]'
                    }`}
                  >
                    전체 분야 ({notes.length})
                  </button>
                  {typeSuggestions.map((s) => {
                    const active = typeFilter === s.study_type;
                    return (
                      <button
                        key={s.study_type}
                        type="button"
                        onClick={() => setTypeFilter(s.study_type)}
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                            : 'bg-white text-[#1d4ed8] border-blue-200 hover:bg-blue-50'
                        }`}
                      >
                        {s.study_type} ({s.usage_count})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 상태 탭 + 고정/복습도래 + 정렬 + 검색 */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      statusFilter === 'ALL'
                        ? 'bg-[#1c1e21] text-white border-[#1c1e21]'
                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                    }`}
                  >
                    전체 상태
                  </button>
                  {MASTERY_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                        statusFilter === st
                          ? `${MASTERY_STATUS_META[st].badgeClass} ring-1 ring-[#1c1e21] border-[#1c1e21]`
                          : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setPinnedOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                      pinnedOnly
                        ? 'bg-red-50 border-red-300 text-[#dc2626]'
                        : 'bg-white border-neutral-200 text-neutral-500 hover:bg-neutral-50'
                    }`}
                  >
                    <Pin className={`w-3 h-3 ${pinnedOnly ? 'fill-current' : ''}`} />
                    고정
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-neutral-300 text-xs font-bold text-neutral-700 cursor-pointer"
                  >
                    <option value="recent">최신 학습순</option>
                    <option value="review_due">복습 시급순</option>
                    <option value="understanding">이해도 높은순</option>
                    <option value="reviews">복습 많은순</option>
                  </select>

                  <div className="relative flex-1 sm:flex-none sm:w-60">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="제목, 본문, 핵심요점, 출처, 태그..."
                      className="w-full bg-white border border-neutral-300 rounded-lg pl-8 pr-7 py-1.5 text-xs font-semibold text-[#1c1e21] focus:border-[#1d4ed8] outline-none"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 에러 / 토스트 배너 */}
            {errorMsg && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-[#b91c1c] text-xs font-bold px-4 py-2.5 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {toastMsg && !errorMsg && (
              <div className="flex items-center justify-between bg-[#1c1e21] text-white text-xs font-bold px-4 py-2.5 rounded-xl">
                <span>{toastMsg}</span>
                <button
                  type="button"
                  onClick={() => setToastMsg('')}
                  className="cursor-pointer text-blue-300 hover:text-white ml-3 shrink-0"
                >
                  닫기
                </button>
              </div>
            )}

            {/* 백지 노트 인덱스 리스트 */}
            <section className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[860px] text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#1c1e21] bg-neutral-50 text-[#1c1e21] text-xs tracking-wider">
                      <th className="py-3 px-2.5 w-10 text-center font-black">
                        핀
                      </th>
                      <th className="py-3 px-3 w-28 text-center font-black">
                        학습일
                      </th>
                      <th className="py-3 px-3 w-28 text-center font-black">
                        분야
                      </th>
                      <th className="py-3 px-4 text-left font-black">
                        타이틀 · 요약
                      </th>
                      <th className="py-3 px-3 w-24 text-center font-black">
                        상태
                      </th>
                      <th className="py-3 px-3 w-24 text-center font-black">
                        이해도
                      </th>
                      <th className="py-3 px-3 w-32 text-center font-black">
                        복습
                      </th>
                      <th className="py-3 px-2.5 w-14 text-center font-black">
                        편집
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-neutral-100">
                    {isLoading ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-16 text-center text-sm font-bold text-[#1d4ed8]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Loader2 className="w-5 h-5 animate-spin" /> 스터디
                            노트를 불러오는 중...
                          </span>
                        </td>
                      </tr>
                    ) : filteredNotes.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-16 text-center text-sm font-bold text-neutral-400"
                        >
                          {notes.length === 0
                            ? '아직 작성된 공부 노트가 없습니다. 우측 상단 [새 노트 작성]으로 첫 지식을 정리해 보세요.'
                            : '현재 조건과 일치하는 스터디 노트가 없습니다.'}
                        </td>
                      </tr>
                    ) : (
                      filteredNotes.map((note) => {
                        const statusMeta = MASTERY_STATUS_META[note.mastery_status];
                        const isBusy = busyNoteId === note.id;

                        return (
                          <tr
                            key={note.id}
                            onClick={() => setDetailNoteId(note.id)}
                            className="cursor-pointer hover:bg-blue-50/35 transition-colors align-top"
                          >
                            {/* 상단 고정 핀 */}
                            <td
                              className="py-3.5 px-2.5 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTogglePin(note)}
                                className="p-1 rounded hover:bg-neutral-100 cursor-pointer disabled:opacity-40"
                                title={note.is_pinned ? '고정 해제' : '상단 고정'}
                              >
                                <Pin
                                  className={`w-3.5 h-3.5 ${
                                    note.is_pinned
                                      ? 'text-[#dc2626] fill-current'
                                      : 'text-neutral-300 hover:text-neutral-500'
                                  }`}
                                />
                              </button>
                            </td>

                            {/* 학습일 */}
                            <td className="py-3.5 px-3 text-center font-mono text-xs font-bold text-neutral-600 whitespace-nowrap">
                              <div>{note.study_date}</div>
                              {note.next_review_date && (
                                <div
                                  className={`text-[10px] mt-0.5 ${
                                    note.is_review_due
                                      ? 'text-[#dc2626] font-extrabold'
                                      : 'text-neutral-400 font-normal'
                                  }`}
                                >
                                  복습 {note.next_review_date}
                                </div>
                              )}
                            </td>

                            {/* 학습 분야 (study_type) */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-extrabold text-[#1d4ed8]">
                                {note.study_type}
                              </span>
                            </td>

                            {/* 타이틀 · 상위노트 · 요약 · 태그 */}
                            <td className="py-3.5 px-4">
                              {note.parent_title && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-bold text-neutral-400 mb-0.5">
                                  <CornerDownRight className="w-3 h-3 text-[#1d4ed8]" />
                                  <span>{note.parent_title}</span>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`${studyFont.className} text-[15px] font-bold text-[#111315] break-words`}
                                >
                                  {note.title}
                                </span>

                                {note.is_review_due && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-[#dc2626] text-[10px] font-black">
                                    복습 DUE
                                  </span>
                                )}

                                {note.attachments.length > 0 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-neutral-400"
                                    title={`첨부 ${note.attachments.length}개`}
                                  >
                                    <Paperclip className="w-3 h-3" />
                                    {note.attachments.length}
                                  </span>
                                )}
                              </div>

                              {note.summary?.trim() && (
                                <p className="mt-1 text-xs text-neutral-500 line-clamp-1">
                                  {note.summary}
                                </p>
                              )}

                              {(note.tags.length > 0 || note.source_title) && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                  {note.source_title && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                                      출처: {note.source_title}
                                    </span>
                                  )}
                                  {note.tags.slice(0, 4).map((tag) => (
                                    <span
                                      key={tag}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-500"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            {/* 학습 상태 */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                                />
                                {note.mastery_status}
                              </span>
                            </td>

                            {/* 이해도 잉크 점 */}
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <UnderstandingInkDots
                                level={note.understanding_level}
                              />
                            </td>

                            {/* 복습 횟수 + 원클릭 +1 버튼 */}
                            <td
                              className="py-3.5 px-3 text-center whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono text-xs font-black text-neutral-700 min-w-[26px]">
                                  {note.review_count}회
                                </span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleIncrementReview(note)}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-white hover:bg-[#1d4ed8] hover:text-white border border-neutral-300 hover:border-[#1d4ed8] text-[#1c1e21] text-[10px] font-black transition-colors cursor-pointer disabled:opacity-40"
                                  title="복습 완료 +1 (최근 복습 시각 자동 갱신)"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <>
                                      <RotateCw className="w-2.5 h-2.5" /> +1
                                    </>
                                  )}
                                </button>
                              </div>
                            </td>

                            {/* 편집 버튼 */}
                            <td
                              className="py-3.5 px-2.5 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNote(note);
                                  setFormOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-white border border-neutral-200 hover:border-[#1c1e21] hover:bg-[#1c1e21] hover:text-white text-neutral-500 transition-colors cursor-pointer"
                                title="스터디 노트 편집"
                                aria-label={`${note.title} 편집`}
                              >
                                <FileEdit className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 하단 노트 바닥글 */}
            <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
              <span className="font-mono">
                SHOWING {filteredNotes.length} / {notes.length} NOTES
              </span>
              <span>
                Tip: 본문에서 **굵게**, __밑줄__, **__굵게+밑줄__**, ==형광펜==을 지원하며, ```언어 코드블록은 자동 구문 강조됩니다.
              </span>
            </footer>
          </div>
        </div>
      </div>

      {/* 1. 무제 공책 상세 보기 모달 */}
      {activeDetailNote && (
        <StudyDetailModal
          note={activeDetailNote}
          childNotes={activeChildNotes}
          fontClassName={studyFont.className}
          isBusyAction={isDetailBusy}
          onClose={handleCloseDetail}
          onEdit={handleEditFromDetail}
          onTogglePin={handleTogglePin}
          onIncrementReview={handleIncrementReview}
          onNavigateNote={handleNavigateNote}
        />
      )}

      {/* 2. 스터디 노트 작성 / 편집 / 삭제 모달 */}
      {formOpen && (
        <StudyFormModal
          initialNote={editingNote}
          allNotes={notes}
          typeSuggestions={typeSuggestions}
          todayStr={todayStr}
          fontClassName={studyFont.className}
          onClose={handleCloseForm}
          onSaved={handleSavedForm}
        />
      )}
    </main>
  );
}