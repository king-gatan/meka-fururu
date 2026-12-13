'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Search,
  FileEdit,
  Loader2,
  AlertCircle,
  Flame,
  ArrowUpDown,
  Lightbulb,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { LadybugIcon, LadybugSpots } from '@/components/bugs/LadybugIcon';
import BugDetailModal from '@/components/bugs/BugDetailModal';
import BugFormModal from '@/components/bugs/BugFormModal';
import {
  type LifeBugItem,
  type BugControllability,
  BUG_CONTROLLABILITIES,
  DEFAULT_CATEGORY_SUGGESTIONS,
  BUG_STATUS_BADGE_CLASS,
  CONTROLLABILITY_BADGE_CLASS,
  normalizeLifeBugRow,
} from '@/lib/bugTypes';

type StatusTab = 'open' | 'closed' | 'all';
type SortMode = 'recent' | 'impact';

export default function BugsPage() {
  const [todayStr, setTodayStr] = useState('');
  const [bugs, setBugs] = useState<LifeBugItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 필터 & 정렬 & 검색
  const [statusTab, setStatusTab] = useState<StatusTab>('open');
  const [ctrlFilter, setCtrlFilter] = useState<BugControllability | 'ALL'>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [searchInput, setSearchInput] = useState('');

  // 원클릭 +1 로딩 상태
  const [incrementingId, setIncrementingId] = useState<string | null>(null);

  // 모달 상태
  const [detailBugId, setDetailBugId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBug, setEditingBug] = useState<LifeBugItem | null>(null);

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchBugs = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('v_active_life_bugs')
      .select('*')
      .order('last_occurred_date', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) {
      setErrorMsg(`버그 리스트 불러오기 실패: ${error.message}`);
    } else {
      setBugs(
        (data || []).map((row) =>
          normalizeLifeBugRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchBugs();
  }, [fetchBugs]);

  // 원클릭 +1 재발 처리 (트리거가 last_occurred_date를 오늘 KST로 자동 갱신)
  const handleIncrementOccurrence = async (bug: LifeBugItem) => {
    if (incrementingId) return;
    setIncrementingId(bug.id);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('life_bugs')
      .update({ occurrence_count: bug.occurrence_count + 1 })
      .eq('id', bug.id)
      .select('*')
      .single();

    setIncrementingId(null);

    if (error || !data) {
      setErrorMsg(`재발 횟수 증가 실패: ${error?.message || '알 수 없는 오류'}`);
      return;
    }

    const updated = normalizeLifeBugRow(data as Record<string, unknown>);
    setBugs((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setToastMsg(
      `"${updated.title}" 재발 +1 (누적 ${updated.occurrence_count}회 · 최근 재발일 ${updated.last_occurred_date})`
    );
  };

  // 상단 요약 지표 계산
  const summaryStats = useMemo(() => {
    let openCount = 0;
    let controllableOpenCount = 0;
    let closedCount = 0;
    let totalOccurrences = 0;

    bugs.forEach((b) => {
      totalOccurrences += b.occurrence_count;
      if (b.is_open) {
        openCount += 1;
        if (b.controllability === '통제가능' || b.controllability === '부분가능') {
          controllableOpenCount += 1;
        }
      } else {
        closedCount += 1;
      }
    });

    return { openCount, controllableOpenCount, closedCount, totalOccurrences };
  }, [bugs]);

  // 기존 사용 카테고리 + 기본 추천 카테고리 통합 (datalist용)
  const categorySuggestions = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORY_SUGGESTIONS);
    bugs.forEach((b) => {
      if (b.category?.trim()) set.add(b.category.trim());
    });
    return Array.from(set);
  }, [bugs]);

  // 필터링 & 정렬
  const filteredBugs = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    const matched = bugs.filter((b) => {
      if (statusTab === 'open' && !b.is_open) return false;
      if (statusTab === 'closed' && b.is_open) return false;
      if (ctrlFilter !== 'ALL' && b.controllability !== ctrlFilter) return false;
      if (!q) return true;

      const pool = [
        b.title,
        b.detail || '',
        b.category || '',
        b.solution_idea || '',
        b.resolution_note || '',
        b.status,
        b.controllability,
        ...b.tags,
      ];
      return pool.some((text) => text.toLowerCase().includes(q));
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'impact') {
        const scoreA = a.impact_score ?? -1;
        const scoreB = b.impact_score ?? -1;
        if (scoreB !== scoreA) return scoreB - scoreA;
        if (b.occurrence_count !== a.occurrence_count) {
          return b.occurrence_count - a.occurrence_count;
        }
      }
      if (b.last_occurred_date !== a.last_occurred_date) {
        return b.last_occurred_date.localeCompare(a.last_occurred_date);
      }
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [bugs, statusTab, ctrlFilter, sortMode, searchInput]);

  const activeDetailBug = useMemo(
    () => bugs.find((b) => b.id === detailBugId) || null,
    [bugs, detailBugId]
  );

  return (
    <main
      className="min-h-screen px-4 sm:px-8 py-7"
      style={{
        backgroundColor: '#fcf7f4',
        backgroundImage:
          'radial-gradient(rgba(185, 28, 28, 0.065) 1.3px, transparent 1.3px)',
        backgroundSize: '22px 22px',
      }}
    >
      <div className="max-w-[1220px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-stone-600 hover:text-[#1f2328] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center justify-center gap-2.5">
            <LadybugIcon className="w-9 h-9" />
            <h1 className="text-2xl md:text-3xl font-black text-[#1f2328] tracking-tight">
              버그 리스트
            </h1>
          </div>

          <div className="justify-self-end text-xs font-extrabold text-stone-500">
            표시 {filteredBugs.length}건 / 전체 {bugs.length}건
          </div>
        </header>

        {/* 무당벌레 요약 카드 3종 */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          <button
            type="button"
            onClick={() => {
              setStatusTab('open');
              setCtrlFilter('ALL');
            }}
            className="text-left bg-white/95 rounded-2xl border-2 border-[#1f2328]/15 hover:border-[#b91c1c] p-4 shadow-2xs transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <div className="text-xs font-extrabold text-stone-500">
                진행중 (미해결 · 해결중)
              </div>
              <div className="text-2xl font-black text-[#b91c1c] mt-0.5">
                {summaryStats.openCount}건
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center">
              <LadybugIcon className="w-6 h-6" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusTab('open');
              setCtrlFilter('통제가능');
            }}
            className="text-left bg-white/95 rounded-2xl border-2 border-[#1f2328]/15 hover:border-emerald-600 p-4 shadow-2xs transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <div className="text-xs font-extrabold text-stone-500">
                개선 가능 이슈 (통제·부분가능)
              </div>
              <div className="text-2xl font-black text-emerald-700 mt-0.5">
                {summaryStats.controllableOpenCount}건
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Lightbulb className="w-5 h-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusTab('closed');
              setCtrlFilter('ALL');
            }}
            className="text-left bg-white/95 rounded-2xl border-2 border-[#1f2328]/15 hover:border-stone-500 p-4 shadow-2xs transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <div className="text-xs font-extrabold text-stone-500">
                종결 (해결 · 수용패스 · 자연해소)
              </div>
              <div className="text-2xl font-black text-[#1f2328] mt-0.5">
                {summaryStats.closedCount}건
                <span className="text-xs font-bold text-stone-400 ml-2">
                  누적 재발 {summaryStats.totalOccurrences}회
                </span>
              </div>
            </div>
            <span className="w-10 h-10 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700">
              <Flame className="w-5 h-5 text-[#b91c1c]" />
            </span>
          </button>
        </section>

        {/* 상단 컨트롤 바: 상태 탭 / 통제가능성 필터 / 정렬 / 검색 / [버그 기록] */}
        <div className="bg-white/95 rounded-2xl border border-stone-200 shadow-2xs p-3.5 mb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* 상태 탭 */}
            <div className="inline-flex rounded-xl border border-[#1f2328] bg-white overflow-hidden">
              {(
                [
                  { key: 'open', label: `진행중 (${summaryStats.openCount})` },
                  { key: 'closed', label: `종결 (${summaryStats.closedCount})` },
                  { key: 'all', label: `전체 (${bugs.length})` },
                ] as const
              ).map((t, idx) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusTab(t.key)}
                  className={`px-3.5 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                    idx > 0 ? 'border-l border-[#1f2328]' : ''
                  } ${
                    statusTab === t.key
                      ? 'bg-[#b91c1c] text-white'
                      : 'text-stone-700 hover:bg-red-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* 우측: 정렬 전환 + [버그 기록] 버튼 */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-stone-300 bg-stone-50 overflow-hidden text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setSortMode('recent')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 cursor-pointer transition-colors ${
                    sortMode === 'recent'
                      ? 'bg-[#1f2328] text-white'
                      : 'text-stone-600 hover:bg-stone-200/70'
                  }`}
                >
                  <ArrowUpDown className="w-3.5 h-3.5" /> 최근 재발순
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode('impact')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 border-l border-stone-300 cursor-pointer transition-colors ${
                    sortMode === 'impact'
                      ? 'bg-[#1f2328] text-white'
                      : 'text-stone-600 hover:bg-stone-200/70'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-red-400" /> 임팩트순
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingBug(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white border border-[#1f2328] shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" /> 버그 기록
              </button>
            </div>
          </div>

          {/* 2줄: 통제 가능성 필터 + 통합 검색창 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-stone-100">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-stone-400 mr-1">
                통제 가능성:
              </span>
              <button
                type="button"
                onClick={() => setCtrlFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                  ctrlFilter === 'ALL'
                    ? 'bg-[#1f2328] text-white border-[#1f2328]'
                    : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                전체
              </button>
              {BUG_CONTROLLABILITIES.map((ctrl) => (
                <button
                  key={ctrl}
                  type="button"
                  onClick={() => setCtrlFilter(ctrl)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                    ctrlFilter === ctrl
                      ? `${CONTROLLABILITY_BADGE_CLASS[ctrl]} ring-1 ring-[#1f2328] border-[#1f2328]`
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {ctrl}
                </button>
              ))}
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="제목, 맥락, 카테고리, 태그, 해결안 검색..."
                className="w-full bg-stone-50 focus:bg-white border border-stone-300 rounded-xl pl-8 pr-7 py-1.5 text-xs font-semibold text-stone-800 focus:border-[#b91c1c] outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 에러 / 토스트 배너 */}
        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-[#1f2328] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer text-red-300 hover:text-white ml-3 shrink-0"
            >
              닫기
            </button>
          </div>
        )}

        {/* 버그 리스트 테이블 */}
        <section className="bg-white rounded-2xl border-2 border-[#1f2328] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[880px] text-sm">
              <thead>
                <tr className="bg-[#b91c1c] text-white text-xs tracking-wider border-b-2 border-[#1f2328]">
                  <th className="py-3.5 px-4 font-extrabold w-32 text-center">
                    최근 재발일
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-28 text-center">
                    분류
                  </th>
                  <th className="py-3.5 px-4 font-extrabold text-left">
                    불편 내용
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-32 text-center">
                    불편 강도
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-32 text-center">
                    재발 횟수
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-28 text-center">
                    통제 가능성
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-28 text-center">
                    상태
                  </th>
                  <th className="py-3.5 px-3 font-extrabold w-14 text-center">
                    편집
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-16 text-center text-sm font-bold text-[#b91c1c]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" /> 일상 버그를 불러오는 중...
                      </span>
                    </td>
                  </tr>
                ) : filteredBugs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-16 text-center text-sm font-bold text-stone-400"
                    >
                      {bugs.length === 0
                        ? '아직 기록된 일상 버그가 없습니다. 우측 상단 [버그 기록] 버튼으로 첫 불편을 남겨보세요.'
                        : '현재 필터 조건에 일치하는 버그가 없습니다.'}
                    </td>
                  </tr>
                ) : (
                  filteredBugs.map((bug, idx) => {
                    const isIncrementing = incrementingId === bug.id;
                    return (
                      <tr
                        key={bug.id}
                        onClick={() => setDetailBugId(bug.id)}
                        className={`cursor-pointer transition-colors ${
                          idx % 2 === 1 ? 'bg-[#fdfaf8]' : 'bg-white'
                        } hover:bg-red-50/60`}
                      >
                        {/* 최근 재발일 */}
                        <td className="py-3.5 px-4 text-center font-mono text-xs font-bold text-stone-700 whitespace-nowrap">
                          <div>{bug.last_occurred_date}</div>
                          {bug.logged_date !== bug.last_occurred_date && (
                            <div className="text-[10px] text-stone-400 font-normal">
                              최초 {bug.logged_date}
                            </div>
                          )}
                        </td>

                        {/* 분류 (카테고리) */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {bug.category ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-xs font-extrabold text-stone-700">
                              {bug.category}
                            </span>
                          ) : (
                            <span className="text-stone-300">-</span>
                          )}
                        </td>

                        {/* 불편 내용 (제목 + 태그 + 해결안 유무 힌트) */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-extrabold break-words ${
                                bug.is_open
                                  ? 'text-[#1f2328]'
                                  : 'text-stone-400 line-through'
                              }`}
                            >
                              {bug.title}
                            </span>
                            {bug.solution_idea?.trim() && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-extrabold shrink-0"
                                title="해결 아이디어 기록됨"
                              >
                                <Lightbulb className="w-2.5 h-2.5" /> 해결책 있음
                              </span>
                            )}
                          </div>

                          {(bug.tags.length > 0 ||
                            (sortMode === 'impact' && bug.impact_score !== null)) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {sortMode === 'impact' && bug.impact_score !== null && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded bg-red-100 text-red-800">
                                  <Flame className="w-2.5 h-2.5" /> 임팩트{' '}
                                  {bug.impact_score}
                                </span>
                              )}
                              {bug.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] font-bold bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* 불편 강도 (무당벌레 등딱지 점 1~5개) */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <LadybugSpots level={bug.annoyance_level} />
                        </td>

                        {/* 재발 횟수 + 원클릭 +1 버튼 */}
                        <td
                          className="py-3.5 px-3 text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono text-xs font-black text-stone-800 min-w-[28px]">
                              {bug.occurrence_count}회
                            </span>
                            <button
                              type="button"
                              disabled={isIncrementing}
                              onClick={() => handleIncrementOccurrence(bug)}
                              className="inline-flex items-center justify-center px-2 py-1 rounded-lg bg-[#1f2328] hover:bg-[#b91c1c] text-white text-[11px] font-black transition-colors cursor-pointer disabled:opacity-40"
                              title="동일 불편 재발 +1 (최근 재발일이 오늘로 자동 갱신됩니다)"
                            >
                              {isIncrementing ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                '+1'
                              )}
                            </button>
                          </div>
                        </td>

                        {/* 통제 가능성 */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                              CONTROLLABILITY_BADGE_CLASS[bug.controllability]
                            }`}
                          >
                            {bug.controllability}
                          </span>
                        </td>

                        {/* 상태 */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                              BUG_STATUS_BADGE_CLASS[bug.status]
                            }`}
                          >
                            {bug.status}
                          </span>
                        </td>

                        {/* 행 끝 편집 버튼 */}
                        <td
                          className="py-3.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBug(bug);
                              setFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white border border-stone-200 hover:border-[#1f2328] hover:bg-[#b91c1c] hover:text-white text-stone-500 transition-colors cursor-pointer"
                            title="버그 기록 편집"
                            aria-label={`${bug.title} 편집`}
                          >
                            <FileEdit className="w-4 h-4" />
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

        <p className="mt-3 text-[11px] font-semibold text-stone-400 text-right">
          Tip: 각 행을 클릭하면 상세 맥락·해결 아이디어 모달이 열리고, [+1] 버튼으로 재발 횟수와 최근 재발일을 즉시 갱신할 수 있습니다.
        </p>
      </div>

      {/* 1. 상세 보기 모달 */}
      {activeDetailBug && (
        <BugDetailModal
          bug={activeDetailBug}
          isIncrementing={incrementingId === activeDetailBug.id}
          onClose={() => setDetailBugId(null)}
          onEdit={(target) => {
            setDetailBugId(null);
            setEditingBug(target);
            setFormOpen(true);
          }}
          onIncrementOccurrence={handleIncrementOccurrence}
        />
      )}

      {/* 2. 버그 추가 / 편집 / 삭제 모달 */}
      {formOpen && (
        <BugFormModal
          initialBug={editingBug}
          todayStr={todayStr}
          categorySuggestions={categorySuggestions}
          onClose={() => {
            setFormOpen(false);
            setEditingBug(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingBug(null);
            setToastMsg(msg);
            fetchBugs();
          }}
        />
      )}
    </main>
  );
}