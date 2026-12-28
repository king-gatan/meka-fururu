'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Gaegu } from 'next/font/google';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Check,
  Loader2,
  AlertCircle,
  Archive,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import MandalartDetailModal, {
  type DetailTarget,
} from '@/components/mandalart/MandalartDetailModal';
import BoardFormModal from '@/components/mandalart/BoardFormModal';
import MainFormModal from '@/components/mandalart/MainFormModal';
import SubFormModal from '@/components/mandalart/SubFormModal';
import {
  type MandalartBoard,
  type MandalartMain,
  type MandalartSub,
  GRID_TO_SLOT,
  STATUS_BADGE_CLASS,
  formatBoardTitle,
  formatSubDateRange,
  formatSubDateRangeCompact,
  resolveBlockColors,
  calcMainProgress,
} from '@/lib/mandalartTypes';

const mandalartFont = Gaegu({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
});

type EditModalState =
  | { kind: 'board'; board: MandalartBoard | null }
  | { kind: 'main'; slotNo: number; main: MandalartMain | null }
  | { kind: 'sub'; main: MandalartMain; slotNo: number; sub: MandalartSub | null };

export default function MandalartPage() {
  const [defaultYear, setDefaultYear] = useState<number>(2027);
  const [boards, setBoards] = useState<MandalartBoard[]>([]);
  const [currentBoardId, setCurrentBoardId] = useState<string | null>(null);

  const [mains, setMains] = useState<MandalartMain[]>([]);
  const [subs, setSubs] = useState<MandalartSub[]>([]);

  const [isLoadingBoards, setIsLoadingBoards] = useState(true);
  const [isLoadingGrid, setIsLoadingGrid] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 모드 토글: 편집 모드 & 달성률 표시 체크박스
  const [isEditMode, setIsEditMode] = useState(false);
  const [showProgress, setShowProgress] = useState(false);

  // 조회 전용 상세 모달 / 편집 입력 모달
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [editModal, setEditModal] = useState<EditModalState | null>(null);

  // 클라이언트 마운트 시점에만 현재 연도 초기화 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    setDefaultYear(new Date().getFullYear());
  }, []);

  // 1. 전체 활성 만다라트 보드 목록 조회 (최신 연도 우선)
  const fetchBoards = useCallback(async (preferBoardId?: string | null) => {
    setIsLoadingBoards(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('mandalart_boards')
      .select('*')
      .is('deleted_at', null)
      .order('target_year', { ascending: false })
      .order('created_at', { ascending: true });

    if (error) {
      setErrorMsg(`만다라트 목록 불러오기 실패: ${error.message}`);
      setIsLoadingBoards(false);
      return;
    }

    const list = (data || []) as MandalartBoard[];
    setBoards(list);

    setCurrentBoardId((prev) => {
      if (preferBoardId && list.some((b) => b.id === preferBoardId)) {
        return preferBoardId;
      }
      if (prev && list.some((b) => b.id === prev)) {
        return prev;
      }
      return list[0]?.id ?? null;
    });

    setIsLoadingBoards(false);
  }, []);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards]);

  // 2. 현재 선택된 보드의 mains(최대 8) & subs(최대 64) 조회
  const fetchBoardCells = useCallback(async (boardId: string | null) => {
    if (!boardId) {
      setMains([]);
      setSubs([]);
      return;
    }

    setIsLoadingGrid(true);
    setErrorMsg('');

    const { data: mainRows, error: mainErr } = await supabase
      .from('mandalart_mains')
      .select('*')
      .eq('board_id', boardId)
      .is('deleted_at', null)
      .order('slot_no', { ascending: true });

    if (mainErr) {
      setErrorMsg(`메인 항목 불러오기 실패: ${mainErr.message}`);
      setIsLoadingGrid(false);
      return;
    }

    const loadedMains = (mainRows || []) as MandalartMain[];
    setMains(loadedMains);

    if (loadedMains.length === 0) {
      setSubs([]);
      setIsLoadingGrid(false);
      return;
    }

    const mainIds = loadedMains.map((m) => m.id);
    const { data: subRows, error: subErr } = await supabase
      .from('mandalart_subs')
      .select('*')
      .in('main_id', mainIds)
      .is('deleted_at', null)
      .order('slot_no', { ascending: true });

    if (subErr) {
      setErrorMsg(`세부 항목 불러오기 실패: ${subErr.message}`);
    } else {
      setSubs((subRows || []) as MandalartSub[]);
    }

    setIsLoadingGrid(false);
  }, []);

  useEffect(() => {
    fetchBoardCells(currentBoardId);
  }, [currentBoardId, fetchBoardCells]);

  // 현재 보드 및 화살표 이동 인덱스
  const currentBoardIndex = useMemo(
    () => boards.findIndex((b) => b.id === currentBoardId),
    [boards, currentBoardId]
  );

  const currentBoard =
    currentBoardIndex >= 0 ? boards[currentBoardIndex] : null;

  const handleMoveBoard = (delta: -1 | 1) => {
    if (boards.length <= 1 || currentBoardIndex < 0) return;
    const nextIdx = (currentBoardIndex + delta + boards.length) % boards.length;
    setCurrentBoardId(boards[nextIdx].id);
  };

  // 슬롯 빠른 조회용 맵
  const mainBySlot = useMemo(() => {
    const map = new Map<number, MandalartMain>();
    mains.forEach((m) => map.set(m.slot_no, m));
    return map;
  }, [mains]);

  const subsByMainId = useMemo(() => {
    const map = new Map<string, MandalartSub[]>();
    subs.forEach((s) => {
      const arr = map.get(s.main_id) || [];
      arr.push(s);
      map.set(s.main_id, arr);
    });
    return map;
  }, [subs]);

  const subByMainAndSlot = useMemo(() => {
    const map = new Map<string, MandalartSub>();
    subs.forEach((s) => map.set(`${s.main_id}:${s.slot_no}`, s));
    return map;
  }, [subs]);

  // 메인별 달성률 & 보드 전체 평균 달성률
  const mainStatsByMainId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calcMainProgress>>();
    mains.forEach((m) => {
      map.set(m.id, calcMainProgress(subsByMainId.get(m.id) || []));
    });
    return map;
  }, [mains, subsByMainId]);

  const boardOverallStats = useMemo(() => {
    const filledSubCount = subs.length;
    const completedSubCount = subs.filter((s) => s.status === '완료').length;
    const sum = subs.reduce((acc, s) => acc + (Number(s.progress_pct) || 0), 0);
    const overallAvgPct =
      filledSubCount > 0 ? Math.round((sum / filledSubCount) * 10) / 10 : 0;
    return { filledSubCount, completedSubCount, overallAvgPct };
  }, [subs]);

  // 더블 클릭 핸들러: 핵심 목표 (정중앙)
  const handleDoubleClickCore = () => {
    if (!currentBoard) return;
    if (isEditMode) {
      setEditModal({ kind: 'board', board: currentBoard });
    } else {
      setDetailTarget({
        kind: 'board',
        board: currentBoard,
        ...boardOverallStats,
      });
    }
  };

  // 더블 클릭 핸들러: 메인 항목 (중앙 3x3의 1~8 또는 외곽 3x3의 중앙)
  const handleDoubleClickMain = (slotNo: number) => {
    if (!currentBoard) return;
    const existing = mainBySlot.get(slotNo) || null;
    if (isEditMode) {
      setEditModal({ kind: 'main', slotNo, main: existing });
    } else if (existing) {
      setDetailTarget({
        kind: 'main',
        main: existing,
        subs: subsByMainId.get(existing.id) || [],
      });
    }
  };

  // 더블 클릭 핸들러: 세부 항목 (외곽 3x3의 주변 8칸)
  const handleDoubleClickSub = (mainSlotNo: number, subSlotNo: number) => {
    if (!currentBoard) return;
    const parentMain = mainBySlot.get(mainSlotNo);
    if (!parentMain) {
      if (isEditMode) {
        setToastMsg(
          `먼저 ${mainSlotNo}번 블록의 중앙(메인 항목)을 더블 클릭해 생성해 주세요.`
        );
      }
      return;
    }

    const existingSub =
      subByMainAndSlot.get(`${parentMain.id}:${subSlotNo}`) || null;

    if (isEditMode) {
      setEditModal({
        kind: 'sub',
        main: parentMain,
        slotNo: subSlotNo,
        sub: existingSub,
      });
    } else if (existingSub) {
      setDetailTarget({
        kind: 'sub',
        main: parentMain,
        sub: existingSub,
      });
    }
  };

  return (
    <main className="min-h-screen bg-[#f6f6f3] px-4 sm:px-6 py-7">
      <div className="max-w-[1260px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center justify-center gap-2.5">
            <MechaOwlIcon className="w-8 h-8" />
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              만다라트
            </h1>
          </div>

          <div className="justify-self-end text-xs font-extrabold text-slate-500">
            {boards.length > 0 && currentBoardIndex >= 0
              ? `보드 ${currentBoardIndex + 1} / ${boards.length}`
              : '등록된 보드 없음'}
          </div>
        </header>

        {/* 상단 컨트롤 바: 3열 그리드로 중앙 타이틀 정중앙 정렬 */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-3 mb-4">
          {/* 좌측: [생성] [편집(토글)] */}
          <div className="flex items-center justify-center lg:justify-start gap-2">
            <button
              type="button"
              onClick={() => setEditModal({ kind: 'board', board: null })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 생성
            </button>

            <button
              type="button"
              disabled={!currentBoard}
              onClick={() => setIsEditMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl shadow-sm disabled:opacity-40 cursor-pointer transition-all ${
                isEditMode
                  ? 'bg-amber-500 hover:bg-amber-600 text-white ring-2 ring-amber-300'
                  : 'bg-[#1b4d5c] hover:bg-[#133844] text-white'
              }`}
            >
              <Pencil className="w-4 h-4" />
              {isEditMode ? '편집 종료' : '편집'}
            </button>
          </div>

          {/* 정중앙: [<] [2027-생활] [>] */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={boards.length <= 1}
              onClick={() => handleMoveBoard(-1)}
              className="w-9 h-9 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-35 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              aria-label="이전 만다라트"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div
              className={`${mandalartFont.className} min-w-[180px] px-5 py-1.5 rounded-xl bg-slate-200/85 border border-slate-300 text-slate-900 font-bold text-2xl sm:text-3xl text-center flex items-center justify-center gap-1.5`}
            >
              {isLoadingBoards ? (
                <span className="font-sans text-sm font-bold text-slate-500">
                  불러오는 중...
                </span>
              ) : currentBoard ? (
                <>
                  <span>{formatBoardTitle(currentBoard)}</span>
                  {currentBoard.is_archived && (
                    <span
                      className="font-sans inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-700 text-white text-[10px] font-extrabold"
                      title="마감된 보드"
                    >
                      <Archive className="w-3 h-3" /> 마감
                    </span>
                  )}
                </>
              ) : (
                <span className="font-sans text-sm font-bold text-slate-400">
                  만다라트 없음
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={boards.length <= 1}
              onClick={() => handleMoveBoard(1)}
              className="w-9 h-9 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-35 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              aria-label="다음 만다라트"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* 우측: 달성률 표시 체크박스 */}
          <div className="flex items-center justify-center lg:justify-end">
            <button
              type="button"
              onClick={() => setShowProgress((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-[#1b4d5c] shadow-2xs cursor-pointer transition-colors"
            >
              <span
                className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${
                  showProgress
                    ? 'bg-[#1b4d5c] border-[#1b4d5c] text-white'
                    : 'bg-white border-slate-400 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={3} />
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-slate-700">
                달성률 표시
              </span>
            </button>
          </div>
        </div>

        {/* 편집 모드 / 에러 / 토스트 안내 배너 */}
        {isEditMode && currentBoard && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-extrabold flex flex-wrap items-center justify-between gap-2">
            <span>
              편집 모드: 각 셀을 <strong>더블 클릭</strong>해 입력·수정·색상 지정·삭제를 진행하세요. (정중앙 셀 더블 클릭 시 보드 수정·회고·마감·삭제)
            </span>
            <button
              type="button"
              onClick={() => setIsEditMode(false)}
              className="underline cursor-pointer shrink-0"
            >
              편집 종료
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2 rounded-xl">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              닫기
            </button>
          </div>
        )}

        {/* 9x9 만다라트 메인 보드 */}
        <section className="relative bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4">
          {(isLoadingBoards || isLoadingGrid) && (
            <div className="absolute inset-0 z-20 bg-white/75 backdrop-blur-[1px] rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold text-[#1b4d5c]">
              <Loader2 className="w-5 h-5 animate-spin" /> 만다라트를 불러오는 중...
            </div>
          )}

          {!isLoadingBoards && !currentBoard ? (
            <div className="py-24 text-center space-y-3">
              <p className="text-base font-extrabold text-slate-500">
                아직 생성된 만다라트가 없습니다.
              </p>
              <p className="text-xs text-slate-400">
                좌측 상단의 <strong>[생성]</strong> 버튼을 눌러 첫 만다라트를 만들어 보세요.
              </p>
              <button
                type="button"
                onClick={() => setEditModal({ kind: 'board', board: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" /> 첫 만다라트 생성하기
              </button>
            </div>
          ) : (
            currentBoard && (
              <div className="overflow-x-auto">
                {/* 3x3 블록 컨테이너 (각 블록 내부에 3x3 셀 = 총 9x9) */}
                <div
                  className={`${mandalartFont.className} min-w-[840px] grid grid-cols-3 border-2 border-slate-800 rounded-md overflow-hidden bg-slate-800 gap-[2px]`}
                >
                  {[0, 1, 2].map((blockRow) =>
                    [0, 1, 2].map((blockCol) => {
                      const isCenterBlock = blockRow === 1 && blockCol === 1;
                      const blockMainSlot = GRID_TO_SLOT[blockRow][blockCol]; // 1..8 or null(center)
                      const blockMain =
                        blockMainSlot !== null
                          ? mainBySlot.get(blockMainSlot) || null
                          : null;
                      const blockColors = resolveBlockColors(blockMain?.color);

                      return (
                        <div
                          key={`block-${blockRow}-${blockCol}`}
                          className="grid grid-cols-3 bg-slate-300 gap-[1px]"
                        >
                          {[0, 1, 2].map((cellRow) =>
                            [0, 1, 2].map((cellCol) => {
                              const innerSlot = GRID_TO_SLOT[cellRow][cellCol];

                              // =======================================
                              // A. 중앙 3x3 블록 (핵심 목표 + 메인 1~8)
                              // =======================================
                              if (isCenterBlock) {
                                // A-1) 정중앙 핵심 목표 셀 (core_goal)
                                if (innerSlot === null) {
                                  return (
                                    <div
                                      key="core-goal"
                                      onDoubleClick={handleDoubleClickCore}
                                      className={`min-h-[84px] p-2 flex flex-col items-center justify-center text-center select-none transition-all cursor-pointer bg-[#1b4d5c] text-white ${
                                        isEditMode
                                          ? 'hover:brightness-110 ring-inset hover:ring-2 hover:ring-amber-300'
                                          : 'hover:brightness-105'
                                      }`}
                                      title={
                                        isEditMode
                                          ? '더블 클릭하여 보드 수정·회고·마감·삭제'
                                          : '더블 클릭하여 핵심 목표 상세 보기'
                                      }
                                    >
                                      <span className="text-2xl sm:text-[26px] font-bold leading-tight break-keep">
                                        {currentBoard.core_goal}
                                      </span>
                                      {showProgress && (
                                        <span className="font-sans mt-1.5 px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-extrabold text-amber-200">
                                          전체 {boardOverallStats.overallAvgPct}%
                                        </span>
                                      )}
                                    </div>
                                  );
                                }

                                // A-2) 중앙 블록 주변 8칸 = 메인 항목 1~8 미러링
                                const slotMain = mainBySlot.get(innerSlot) || null;
                                const slotColors = resolveBlockColors(slotMain?.color);
                                const slotStats = slotMain
                                  ? mainStatsByMainId.get(slotMain.id)
                                  : null;

                                return (
                                  <div
                                    key={`center-main-${innerSlot}`}
                                    onDoubleClick={() => handleDoubleClickMain(innerSlot)}
                                    style={{
                                      backgroundColor: slotMain
                                        ? slotColors.mainBg
                                        : '#ffffff',
                                    }}
                                    className={`min-h-[84px] p-2 flex flex-col items-center justify-center text-center select-none transition-all ${
                                      isEditMode
                                        ? 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#1b4d5c]'
                                        : slotMain
                                        ? 'cursor-pointer hover:brightness-[0.97]'
                                        : 'cursor-default'
                                    }`}
                                    title={
                                      isEditMode
                                        ? `더블 클릭하여 메인 항목 #${innerSlot} 입력/수정`
                                        : slotMain
                                        ? '더블 클릭하여 상세 보기'
                                        : undefined
                                    }
                                  >
                                    {slotMain ? (
                                      <>
                                        <span className="text-xl sm:text-[22px] font-bold text-slate-900 leading-tight break-keep">
                                          {slotMain.title}
                                        </span>
                                        {showProgress && slotStats && (
                                          <span className="font-sans mt-1 px-1.5 py-0.5 rounded bg-white/75 text-[10px] font-extrabold text-[#1b4d5c]">
                                            평균 {slotStats.avgFilledPct}%
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      isEditMode && (
                                        <span className="font-sans text-[11px] font-bold text-slate-300">
                                          + 항목{innerSlot}
                                        </span>
                                      )
                                    )}
                                  </div>
                                );
                              }

                              // =======================================
                              // B. 외곽 8개 3x3 블록 (중앙=메인, 주변=세부 1~8)
                              // =======================================
                              const outerMainSlot = blockMainSlot!;

                              // B-1) 외곽 블록의 중앙 칸 = 해당 메인 항목
                              if (innerSlot === null) {
                                const stats = blockMain
                                  ? mainStatsByMainId.get(blockMain.id)
                                  : null;

                                return (
                                  <div
                                    key={`outer-main-${outerMainSlot}`}
                                    onDoubleClick={() =>
                                      handleDoubleClickMain(outerMainSlot)
                                    }
                                    style={{
                                      backgroundColor: blockMain
                                        ? blockColors.mainBg
                                        : '#f8fafc',
                                    }}
                                    className={`min-h-[84px] p-2 flex flex-col items-center justify-center text-center select-none transition-all ${
                                      isEditMode
                                        ? 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#1b4d5c]'
                                        : blockMain
                                        ? 'cursor-pointer hover:brightness-[0.97]'
                                        : 'cursor-default'
                                    }`}
                                    title={
                                      isEditMode
                                        ? `더블 클릭하여 메인 항목 #${outerMainSlot} 입력/수정`
                                        : blockMain
                                        ? '더블 클릭하여 상세 보기'
                                        : undefined
                                    }
                                  >
                                    {blockMain ? (
                                      <>
                                        <span className="text-base sm:text-[18px] font-bold text-slate-900 leading-tight break-keep">
                                          {blockMain.title}
                                        </span>
                                        {showProgress && stats && (
                                          <span className="font-sans mt-1 px-1.5 py-0.5 rounded bg-white/75 text-[10px] font-extrabold text-[#1b4d5c]">
                                            평균 {stats.avgFilledPct}%
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      isEditMode && (
                                        <span className="font-sans text-[11px] font-bold text-slate-300">
                                          + 메인{outerMainSlot}
                                        </span>
                                      )
                                    )}
                                  </div>
                                );
                              }

                              // B-2) 외곽 블록의 주변 8칸 = 세부 실행 항목 1~8
                              const subItem = blockMain
                                ? subByMainAndSlot.get(
                                    `${blockMain.id}:${innerSlot}`
                                  ) || null
                                : null;
                              const subDateRange = subItem
                                ? formatSubDateRange(
                                    subItem.start_date,
                                    subItem.end_date
                                  )
                                : null;
                              const subDateCompact = subItem
                                ? formatSubDateRangeCompact(
                                    subItem.start_date,
                                    subItem.end_date
                                  )
                                : null;

                              return (
                                <div
                                  key={`sub-${outerMainSlot}-${innerSlot}`}
                                  onDoubleClick={() =>
                                    handleDoubleClickSub(outerMainSlot, innerSlot)
                                  }
                                  style={{
                                    backgroundColor: blockMain
                                      ? blockColors.subBg
                                      : '#ffffff',
                                  }}
                                  className={`min-h-[84px] p-1.5 flex flex-col items-center justify-center text-center select-none transition-all ${
                                    isEditMode
                                      ? 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#1b4d5c]'
                                      : subItem
                                      ? 'cursor-pointer hover:brightness-[0.97]'
                                      : 'cursor-default'
                                  }`}
                                  title={
                                    isEditMode
                                      ? blockMain
                                        ? `더블 클릭하여 세부 항목 #${innerSlot} 입력/수정${
                                            subDateRange ? ` (${subDateRange})` : ''
                                          }`
                                        : '먼저 이 블록의 중앙 메인 항목을 생성하세요'
                                      : subItem
                                      ? `더블 클릭하여 세부 항목 상세 보기${
                                          subDateRange ? ` (${subDateRange})` : ''
                                        }`
                                      : undefined
                                  }
                                >
                                  {subItem ? (
                                    <>
                                      <span
                                        className={`text-[18px] sm:text-[20px] font-bold leading-snug break-keep ${
                                          subItem.status === '중지'
                                            ? 'line-through text-slate-400'
                                            : 'text-slate-800'
                                        }`}
                                      >
                                        {subItem.title}
                                      </span>
                                      {showProgress && (
                                        <>
                                          <span
                                            className={`font-sans mt-1 px-1.5 py-0.5 rounded text-xs font-extrabold whitespace-nowrap ${
                                              STATUS_BADGE_CLASS[subItem.status]
                                            }`}
                                          >
                                            {subItem.status} {subItem.progress_pct}%
                                          </span>
                                          {subDateCompact && (
                                            <span className="font-mono mt-0.5 text-[10px] font-bold text-slate-500 whitespace-nowrap">
                                              {subDateCompact}
                                            </span>
                                          )}
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    isEditMode &&
                                    blockMain && (
                                      <span className="font-sans text-[10px] font-semibold text-slate-300">
                                        +
                                      </span>
                                    )
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )
          )}
        </section>

        <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
          Tip: 기본 모드에서는 셀을 더블 클릭해 상세 정보를 확인하고, [편집] 모드를 켠 뒤 더블 클릭하면 입력·수정·색상 변경·삭제가 가능합니다.
        </p>
      </div>

      {/* 조회 전용 상세 모달 */}
      {detailTarget && (
        <MandalartDetailModal
          target={detailTarget}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {/* 보드 생성 / 수정 / 삭제 모달 */}
      {editModal?.kind === 'board' && (
        <BoardFormModal
          initialBoard={editModal.board}
          defaultYear={defaultYear}
          onClose={() => setEditModal(null)}
          onSaved={(savedId, msg) => {
            setEditModal(null);
            setToastMsg(msg);
            fetchBoards(savedId);
          }}
          onDeleted={(_deletedId, msg) => {
            setEditModal(null);
            setToastMsg(msg);
            fetchBoards(null);
          }}
        />
      )}

      {/* 메인 항목 입력 / 수정 / 블록 색상 / 삭제 모달 */}
      {editModal?.kind === 'main' && currentBoard && (
        <MainFormModal
          boardId={currentBoard.id}
          slotNo={editModal.slotNo}
          initialMain={editModal.main}
          subCount={
            editModal.main
              ? (subsByMainId.get(editModal.main.id) || []).length
              : 0
          }
          onClose={() => setEditModal(null)}
          onSaved={(msg) => {
            setEditModal(null);
            setToastMsg(msg);
            fetchBoardCells(currentBoard.id);
          }}
        />
      )}

      {/* 세부 항목 입력 / 수정 / 삭제 모달 */}
      {editModal?.kind === 'sub' && currentBoard && (
        <SubFormModal
          main={editModal.main}
          slotNo={editModal.slotNo}
          initialSub={editModal.sub}
          onClose={() => setEditModal(null)}
          onSaved={(msg) => {
            setEditModal(null);
            setToastMsg(msg);
            fetchBoardCells(currentBoard.id);
          }}
        />
      )}
    </main>
  );
}