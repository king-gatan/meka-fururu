'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Gowun_Batang } from 'next/font/google';
import {
  ArrowLeft,
  BookMarked,
  Calendar as CalendarIcon,
  Search,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Sparkles,
  Compass,
  Tag,
  Images,
  ShieldOff,
  ShieldCheck,
  Loader2,
  AlertCircle,
  ExternalLink,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import DiaryMarkdownView from '@/components/diary/DiaryMarkdownView';
import DiaryFormModal from '@/components/diary/DiaryFormModal';
import {
  type DiaryItem,
  type DiaryMonthlyStat,
  type DiaryWeather,
  DIARY_WEATHERS,
  MOOD_META,
  WEATHER_ICON_TEXT,
  buildMondayCalendarGrid,
  formatKoreanFullDate,
  formatKstDateTime,
  normalizeDiaryRow,
  normalizeMonthlyStatRow,
} from '@/lib/diaryTypes';

const diaryFont = Gowun_Batang({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
});

type LeftMode = 'calendar' | 'archive';

export default function DiaryPage() {
  const [todayStr, setTodayStr] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(12);

  const [leftMode, setLeftMode] = useState<LeftMode>('calendar');
  const [diaries, setDiaries] = useState<DiaryItem[]>([]);
  const [monthlyStats, setMonthlyStats] = useState<DiaryMonthlyStat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 전체 검색/아카이브 필터
  const [searchInput, setSearchInput] = useState('');
  const [moodFilter, setMoodFilter] = useState<number | 'ALL'>('ALL');
  const [weatherFilter, setWeatherFilter] = useState<DiaryWeather | 'ALL'>('ALL');

  // 작성 / 편집 모달 상태
  const [formOpen, setFormOpen] = useState(false);
  const [editingDiary, setEditingDiary] = useState<DiaryItem | null>(null);
  const [formDefaultDate, setFormDefaultDate] = useState('');

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const ymd = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    setTodayStr(ymd);
    setSelectedDate((prev) => prev || ymd);
    setViewYear(y);
    setViewMonth(m);
  }, []);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const [diaryRes, statRes] = await Promise.all([
      supabase
        .from('v_active_diaries')
        .select('*')
        .order('diary_date', { ascending: false }),
      supabase
        .from('v_diary_monthly_stats')
        .select('*')
        .order('year_month', { ascending: false }),
    ]);

    if (diaryRes.error) {
      setErrorMsg(`일기 목록 불러오기 실패: ${diaryRes.error.message}`);
    } else {
      setDiaries(
        (diaryRes.data || []).map((row) =>
          normalizeDiaryRow(row as Record<string, unknown>)
        )
      );
    }

    if (!statRes.error && statRes.data) {
      setMonthlyStats(
        statRes.data.map((row) =>
          normalizeMonthlyStatRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // 날짜별 빠른 조회 맵
  const diaryByDate = useMemo(
    () => new Map(diaries.map((d) => [d.diary_date, d])),
    [diaries]
  );

  // 현재 선택된 날짜의 일기
  const activeDiary = useMemo(
    () => (selectedDate ? diaryByDate.get(selectedDate) || null : null),
    [diaryByDate, selectedDate]
  );

  // 이전 / 다음 작성된 일기 탐색 (diaries는 최신순 정렬)
  const { prevWrittenDiary, nextWrittenDiary } = useMemo(() => {
    if (!activeDiary) return { prevWrittenDiary: null, nextWrittenDiary: null };
    const idx = diaries.findIndex((d) => d.id === activeDiary.id);
    if (idx < 0) return { prevWrittenDiary: null, nextWrittenDiary: null };
    return {
      prevWrittenDiary: diaries[idx + 1] || null,
      nextWrittenDiary: diaries[idx - 1] || null,
    };
  }, [diaries, activeDiary]);

  // 달력 그리드 (월~일)
  const calendarCells = useMemo(
    () => buildMondayCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // 현재 보고 있는 달의 월별 통계 (v_diary_monthly_stats 조회)
  const currentYearMonth = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;
  const currentMonthStat = useMemo(
    () => monthlyStats.find((s) => s.year_month === currentYearMonth) || null,
    [monthlyStats, currentYearMonth]
  );

  const avgMoodMeta = useMemo(() => {
    if (!currentMonthStat?.avg_mood_score) return null;
    const rounded = Math.min(
      5,
      Math.max(1, Math.round(currentMonthStat.avg_mood_score))
    );
    return MOOD_META[rounded] || null;
  }, [currentMonthStat]);

  // 아카이브/검색 필터 결과
  const filteredArchive = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return diaries.filter((d) => {
      if (moodFilter !== 'ALL' && d.mood_score !== moodFilter) return false;
      if (weatherFilter !== 'ALL' && d.weather !== weatherFilter) return false;
      if (!q) return true;

      const pool = [
        d.diary_date,
        d.content,
        d.weather || '',
        d.tomorrow_note || '',
        ...d.emotions,
        ...d.highlights,
        ...d.tags,
      ];
      return pool.some((txt) => txt.toLowerCase().includes(q));
    });
  }, [diaries, searchInput, moodFilter, weatherFilter]);

  const moveMonth = (delta: -1 | 1) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  };

  const selectDateAndSyncMonth = (ymd: string) => {
    setSelectedDate(ymd);
    const [y, m] = ymd.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m);
    }
  };

  const openWriteForDate = (ymd: string) => {
    const existing = diaryByDate.get(ymd) || null;
    setEditingDiary(existing);
    setFormDefaultDate(ymd);
    setFormOpen(true);
  };

  const todayHasDiary = Boolean(todayStr && diaryByDate.has(todayStr));
  const selectedDateInfo = selectedDate
    ? formatKoreanFullDate(selectedDate)
    : null;

  return (
    <main className="min-h-screen bg-[#e7dfd3] px-3 sm:px-6 lg:px-10 py-6 text-[#2c241d]">
      <div className="max-w-[1260px] mx-auto">
        {/* 상단 네비게이션 */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#5e4c3c] hover:text-[#2b2017] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-block text-xs font-bold text-[#6e5c4a] mr-1">
              누적 일기 <strong className="font-mono text-[#2b2017]">{diaries.length}</strong>편
            </span>
            {todayStr && (
              <button
                type="button"
                onClick={() => openWriteForDate(todayStr)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#3b2c22] hover:bg-[#543f31] text-[#faf4ea] shadow-sm cursor-pointer transition-colors"
              >
                {todayHasDiary ? (
                  <>
                    <Pencil className="w-3.5 h-3.5" /> 오늘 일기 수정
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> 오늘 일기 쓰기
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* 에러 / 토스트 배너 */}
        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-[#3b2c22] text-[#faf4ea] text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer text-[#e4b88a] hover:text-white ml-3 shrink-0"
            >
              닫기
            </button>
          </div>
        )}

        {/* 양장 일기장 외곽 가죽 표지 프레임 */}
        <div className="relative rounded-[24px] bg-[#4a372a] p-2 sm:p-3.5 shadow-[0_22px_50px_-14px_rgba(38,26,16,0.45)] border-2 border-[#35261c]">
          {/* 우측 상단 붉은 가름끈(책갈피 리본) 장식 */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-0 right-12 w-5 h-11 bg-[#9f2b2b] shadow-md z-20 rounded-b-sm"
            style={{
              clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
            }}
          />

          {/* 일기장 펼침면 (좌측 5 : 우측 7) */}
          <div className="relative bg-[#fcf8f0] rounded-[16px] border border-[#d6c6ae] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[700px]">
            {/* 중앙 제본선 음영 (데스크톱) */}
            <div
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-y-0 left-[41.6666%] -translate-x-1/2 w-8 z-10"
              style={{
                background:
                  'linear-gradient(to right, rgba(74,55,42,0) 0%, rgba(74,55,42,0.11) 46%, rgba(53,38,28,0.22) 50%, rgba(74,55,42,0.09) 55%, rgba(74,55,42,0) 100%)',
              }}
            />

            {/* =====================================================
             * 좌측 페이지: 월간 달력(월~일) / 전체 검색 아카이브
             * ===================================================== */}
            <aside className="lg:col-span-5 bg-[#f8f3e8] border-b lg:border-b-0 lg:border-r border-[#dfd2bc] p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                {/* 일기장 표제 + 좌측 모드 전환 */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-double border-[#cbbba0]">
                  <div className="flex items-center gap-2">
                    <BookMarked className="w-5 h-5 text-[#8b5e3c]" />
                    <div>
                      <div className="font-mono text-[9px] tracking-[0.26em] text-[#9b7653] uppercase font-bold">
                        MY PERSONAL DIARY
                      </div>
                      <h1
                        className={`${diaryFont.className} text-xl font-bold text-[#2b2017]`}
                      >
                        나의 일기장
                      </h1>
                    </div>
                  </div>

                  <div className="inline-flex rounded-lg border border-[#d4c4ab] bg-white overflow-hidden text-[11px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => setLeftMode('calendar')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 cursor-pointer transition-colors ${
                        leftMode === 'calendar'
                          ? 'bg-[#3b2c22] text-[#faf4ea]'
                          : 'text-[#6e5c4a] hover:bg-[#f4ece0]'
                      }`}
                    >
                      <CalendarIcon className="w-3.5 h-3.5" /> 달력
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeftMode('archive')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 border-l border-[#d4c4ab] cursor-pointer transition-colors ${
                        leftMode === 'archive'
                          ? 'bg-[#3b2c22] text-[#faf4ea]'
                          : 'text-[#6e5c4a] hover:bg-[#f4ece0]'
                      }`}
                    >
                      <Search className="w-3.5 h-3.5" /> 검색
                    </button>
                  </div>
                </div>

                {/* -------- MODE 1: 월간 달력 (월~일) -------- */}
                {leftMode === 'calendar' ? (
                  <div className="space-y-4">
                    {/* 연/월 이동 헤더 */}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => moveMonth(-1)}
                        className="p-1.5 rounded-lg bg-white border border-[#d8cab3] hover:bg-[#efe6d6] text-[#4a3a2d] cursor-pointer"
                        aria-label="이전 달"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <div className="flex items-center gap-2">
                        <span
                          className={`${diaryFont.className} text-lg font-bold text-[#2b2017]`}
                        >
                          {viewYear}년 {viewMonth}월
                        </span>
                        {todayStr && (
                          <button
                            type="button"
                            onClick={() => selectDateAndSyncMonth(todayStr)}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#d8cab3] hover:border-[#8b5e3c] text-[10px] font-extrabold text-[#8b5e3c] cursor-pointer"
                          >
                            오늘
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => moveMonth(1)}
                        className="p-1.5 rounded-lg bg-white border border-[#d8cab3] hover:bg-[#efe6d6] text-[#4a3a2d] cursor-pointer"
                        aria-label="다음 달"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* 요일 헤더 (월~일) */}
                    <div className="grid grid-cols-7 text-center text-[11px] font-extrabold pb-1 border-b border-[#e3d7c3]">
                      {['월', '화', '수', '목', '금', '토', '일'].map(
                        (dayLbl, i) => (
                          <div
                            key={dayLbl}
                            className={
                              i === 6
                                ? 'text-rose-600'
                                : i === 5
                                ? 'text-sky-700'
                                : 'text-[#7c6a57]'
                            }
                          >
                            {dayLbl}
                          </div>
                        )
                      )}
                    </div>

                    {/* 날짜 셀 그리드 */}
                    <div className="grid grid-cols-7 gap-1">
                      {calendarCells.map((cell) => {
                        const entry = diaryByDate.get(cell.ymd);
                        const isSelected = cell.ymd === selectedDate;
                        const isToday = cell.ymd === todayStr;
                        const moodDot =
                          entry?.mood_score && MOOD_META[entry.mood_score]
                            ? MOOD_META[entry.mood_score].dotClass
                            : entry
                            ? 'bg-[#8b5e3c]'
                            : null;

                        const textColor = !cell.inCurrentMonth
                          ? 'text-[#c2b5a2]'
                          : cell.dayOfWeekIdx === 6
                          ? 'text-rose-600'
                          : cell.dayOfWeekIdx === 5
                          ? 'text-sky-700'
                          : 'text-[#2c241d]';

                        return (
                          <button
                            key={cell.ymd}
                            type="button"
                            onClick={() => selectDateAndSyncMonth(cell.ymd)}
                            className={`relative h-12 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer border ${
                              isSelected
                                ? 'bg-[#3b2c22] text-[#faf4ea] border-[#3b2c22] shadow-sm'
                                : entry
                                ? 'bg-white/95 border-[#dfd2bc] hover:border-[#8b5e3c]'
                                : 'bg-transparent border-transparent hover:bg-[#efe7d8]'
                            } ${
                              isToday && !isSelected
                                ? 'ring-2 ring-[#b57c4b] ring-offset-1 ring-offset-[#f8f3e8]'
                                : ''
                            }`}
                            title={
                              entry
                                ? `${cell.ymd} 일기 있음 (${entry.char_count}자)`
                                : `${cell.ymd}`
                            }
                          >
                            <span
                              className={`font-mono text-xs font-bold ${
                                isSelected ? 'text-[#faf4ea]' : textColor
                              }`}
                            >
                              {cell.dayNum}
                            </span>

                            {/* 일기 존재 + 기분 색상 점 */}
                            <span className="h-2 flex items-center justify-center">
                              {moodDot && (
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    isSelected ? 'bg-[#f4c993]' : moodDot
                                  }`}
                                />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 기분 색상 점 범례 (숫자 없이 라벨로 표시) */}
                    <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 pt-1 text-[10px] font-bold text-[#7c6a57]">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <span
                          key={score}
                          className="inline-flex items-center gap-1"
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${MOOD_META[score].dotClass}`}
                          />
                          {MOOD_META[score].label}
                        </span>
                      ))}
                    </div>

                    {/* 이번 달 일기 요약 카드 (v_diary_monthly_stats) */}
                    <div className="bg-white/85 border border-[#dfd2bc] rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-[#6e5c4a]">
                        <span>{viewYear}년 {viewMonth}월 기록 요약</span>
                        <span className="font-mono text-[#8b5e3c]">
                          {currentMonthStat?.entry_count || 0}일 작성
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-[#f8f3e8] rounded-lg py-2 px-1">
                          <div className="text-[10px] font-bold text-[#8a7765]">
                            이달의 기분
                          </div>
                          <div className="text-xs font-extrabold text-[#3b2c22] mt-1 flex items-center justify-center gap-1">
                            {avgMoodMeta ? (
                              <>
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${avgMoodMeta.dotClass}`}
                                />
                                <span className="truncate">
                                  {avgMoodMeta.label}
                                </span>
                              </>
                            ) : (
                              '-'
                            )}
                          </div>
                        </div>
                        <div className="bg-[#f8f3e8] rounded-lg py-2 px-1">
                          <div className="text-[10px] font-bold text-[#8a7765]">
                            월 총 글자
                          </div>
                          <div className="font-mono text-sm font-black text-[#3b2c22] mt-0.5">
                            {(
                              currentMonthStat?.total_char_count || 0
                            ).toLocaleString('ko-KR')}
                          </div>
                        </div>
                        <div className="bg-[#f8f3e8] rounded-lg py-2 px-1">
                          <div className="text-[10px] font-bold text-[#8a7765]">
                            편당 평균
                          </div>
                          <div className="font-mono text-sm font-black text-[#3b2c22] mt-0.5">
                            {(
                              currentMonthStat?.avg_char_count || 0
                            ).toLocaleString('ko-KR')}
                            자
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* -------- MODE 2: 전체 아카이브 & 검색 -------- */
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#9c8b78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="일기 본문, 감정, 좋았던 일, 태그 검색..."
                        className="w-full bg-white border border-[#d6c8b0] rounded-xl pl-8 pr-7 py-2 text-xs font-semibold text-[#2b2017] focus:border-[#8b5e3c] outline-none"
                      />
                      {searchInput && (
                        <button
                          type="button"
                          onClick={() => setSearchInput('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9c8b78] hover:text-[#2b2017] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={moodFilter === 'ALL' ? 'ALL' : String(moodFilter)}
                        onChange={(e) =>
                          setMoodFilter(
                            e.target.value === 'ALL'
                              ? 'ALL'
                              : Number(e.target.value)
                          )
                        }
                        className="bg-white border border-[#d6c8b0] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#4a3a2d] cursor-pointer"
                      >
                        <option value="ALL">기분: 전체</option>
                        {[5, 4, 3, 2, 1].map((s) => (
                          <option key={s} value={s}>
                            {MOOD_META[s].label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={weatherFilter}
                        onChange={(e) =>
                          setWeatherFilter(
                            e.target.value as DiaryWeather | 'ALL'
                          )
                        }
                        className="bg-white border border-[#d6c8b0] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#4a3a2d] cursor-pointer"
                      >
                        <option value="ALL">날씨: 전체</option>
                        {DIARY_WEATHERS.map((w) => (
                          <option key={w} value={w}>
                            {WEATHER_ICON_TEXT[w]} {w}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="text-[11px] font-bold text-[#8a7765]">
                      검색 결과 {filteredArchive.length}편
                    </div>

                    <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                      {filteredArchive.length === 0 ? (
                        <div className="py-14 text-center text-xs font-bold text-[#9c8b78]">
                          조건과 일치하는 일기가 없습니다.
                        </div>
                      ) : (
                        filteredArchive.map((item) => {
                          const isSelected = item.diary_date === selectedDate;
                          const moodMeta = item.mood_score
                            ? MOOD_META[item.mood_score]
                            : null;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                selectDateAndSyncMonth(item.diary_date)
                              }
                              className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-[#3b2c22] text-[#faf4ea] border-[#3b2c22]'
                                  : 'bg-white border-[#dfd2bc] hover:border-[#8b5e3c]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-mono font-extrabold">
                                  {item.diary_date} ({item.day_of_week})
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {item.weather && (
                                    <span className="text-[11px]">
                                      {WEATHER_ICON_TEXT[item.weather]}
                                    </span>
                                  )}
                                  {moodMeta && (
                                    <span
                                      className={`w-2 h-2 rounded-full ${moodMeta.dotClass}`}
                                      title={moodMeta.label}
                                    />
                                  )}
                                </div>
                              </div>
                              <p
                                className={`${diaryFont.className} mt-1.5 text-xs line-clamp-2 leading-relaxed ${
                                  isSelected
                                    ? 'text-[#ebe0d1]'
                                    : 'text-[#5c4c3d]'
                                }`}
                              >
                                {item.content_preview}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#e5d9c6] text-[10px] font-mono text-[#9c8b78] flex items-center justify-between">
                <span>WEEK: MON — SUN</span>
                <span>TOTAL {diaries.length} ENTRIES</span>
              </div>
            </aside>

            {/* =====================================================
             * 우측 페이지: 선택한 날짜의 일기 본문 (Gowun_Batang)
             * ===================================================== */}
            <section
              className="lg:col-span-7 p-6 sm:p-8 lg:pl-10 flex flex-col justify-between"
              style={{
                backgroundColor: '#fcf8f0',
                backgroundImage:
                  'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(168, 134, 96, 0.16) 31px, rgba(168, 134, 96, 0.16) 32px)',
              }}
            >
              {isLoading ? (
                <div className="flex-1 flex items-center justify-center gap-2 text-sm font-bold text-[#8b5e3c]">
                  <Loader2 className="w-5 h-5 animate-spin" /> 일기장을 펼치는 중...
                </div>
              ) : !selectedDateInfo ? (
                <div className="flex-1 flex items-center justify-center text-sm text-[#9c8b78]">
                  날짜를 선택해 주세요.
                </div>
              ) : (
                <>
                  <div className="space-y-6">
                    {/* 우측 일기 상단 날짜 · 날씨 · 기분 헤더 */}
                    <header className="pb-4 border-b-2 border-[#3b2c22]/20 flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="font-mono text-[11px] font-bold text-[#9b7653] tracking-widest">
                          {selectedDate}
                          {selectedDate === todayStr && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-[#8b5e3c] text-white text-[10px]">
                              TODAY
                            </span>
                          )}
                        </div>
                        <h2
                          className={`${diaryFont.className} text-2xl sm:text-[26px] font-bold text-[#241b13] leading-tight`}
                        >
                          {selectedDateInfo.fullText}
                        </h2>

                        {activeDiary && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {activeDiary.weather && (
                              <span className="px-2.5 py-0.5 rounded-full bg-white/90 border border-[#d8cab3] text-xs font-bold text-[#4a3a2d]">
                                {WEATHER_ICON_TEXT[activeDiary.weather]}{' '}
                                {activeDiary.weather}
                              </span>
                            )}
                            {activeDiary.mood_score &&
                              MOOD_META[activeDiary.mood_score] && (
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-extrabold ${
                                    MOOD_META[activeDiary.mood_score].badgeClass
                                  }`}
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      MOOD_META[activeDiary.mood_score].dotClass
                                    }`}
                                  />
                                  {MOOD_META[activeDiary.mood_score].label}
                                </span>
                              )}
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                activeDiary.exclude_from_rag
                                  ? 'bg-[#f1e9dc] border-[#d4c4ab] text-[#6e5c4a]'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              }`}
                              title="AI 챗봇(RAG) 임베딩 포함 여부"
                            >
                              {activeDiary.exclude_from_rag ? (
                                <>
                                  <ShieldOff className="w-3 h-3" /> RAG 제외
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-3 h-3" /> RAG 허용
                                </>
                              )}
                            </span>
                          </div>
                        )}
                      </div>

                      {activeDiary && (
                        <button
                          type="button"
                          onClick={() => openWriteForDate(activeDiary.diary_date)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 hover:bg-[#3b2c22] hover:text-white border border-[#d4c4ab] text-xs font-extrabold text-[#4a3a2d] transition-colors cursor-pointer shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" /> 편집
                        </button>
                      )}
                    </header>

                    {/* 일기가 있는 날 vs 빈 일기장 페이지 */}
                    {activeDiary ? (
                      <div className="space-y-6">
                        {/* 세부 감정 칩 */}
                        {activeDiary.emotions.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeDiary.emotions.map((emo) => (
                              <span
                                key={emo}
                                className={`${diaryFont.className} px-2.5 py-0.5 rounded-full bg-[#f2e8d9] border border-[#dccbb2] text-xs font-bold text-[#5e442f]`}
                              >
                                {emo}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* 일기 본문 (Markdown + Gowun_Batang) */}
                        <article className="min-h-[180px] py-1">
                          <DiaryMarkdownView
                            content={activeDiary.content}
                            fontClassName={diaryFont.className}
                          />
                        </article>

                        {/* 오늘 좋았던 일 · 기억할 순간 */}
                        {activeDiary.highlights.length > 0 && (
                          <div className="bg-amber-50/85 border border-amber-200/90 rounded-xl p-4 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                              <span>오늘의 반짝였던 순간</span>
                            </div>
                            <ul
                              className={`${diaryFont.className} space-y-1.5 text-sm text-[#3b2e22] leading-relaxed`}
                            >
                              {activeDiary.highlights.map((h, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="font-mono text-xs font-bold text-amber-700 mt-1">
                                    0{i + 1}
                                  </span>
                                  <span className="break-words">{h}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 내일을 위한 메모 · 다짐 */}
                        {activeDiary.tomorrow_note?.trim() && (
                          <div className="bg-white/85 border-l-4 border-[#8b5e3c] border-y border-r border-y-[#e2d5c0] border-r-[#e2d5c0] rounded-r-xl p-4 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#6e4a2e]">
                              <Compass className="w-3.5 h-3.5" />
                              <span>내일의 나에게</span>
                            </div>
                            <p
                              className={`${diaryFont.className} text-sm text-[#352a20] whitespace-pre-wrap leading-relaxed break-words`}
                            >
                              {activeDiary.tomorrow_note}
                            </p>
                          </div>
                        )}

                        {/* 첨부 사진 갤러리 (URL 기반 object-contain) */}
                        {activeDiary.image_urls.length > 0 && (
                          <div className="bg-white/85 border border-[#dfd2bc] rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#5c4836]">
                              <Images className="w-3.5 h-3.5 text-[#8b5e3c]" />
                              <span>오늘의 사진 ({activeDiary.image_urls.length})</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {activeDiary.image_urls.map((url, idx) => (
                                <a
                                  key={idx}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group block bg-[#f8f3e8] border border-[#e3d7c3] rounded-xl p-2 hover:border-[#8b5e3c] transition-colors"
                                >
                                  <img
                                    src={url}
                                    alt={`${activeDiary.diary_date} 사진 ${idx + 1}`}
                                    className="w-full max-h-[240px] object-contain rounded"
                                  />
                                  <div className="mt-1 flex items-center justify-end text-[10px] font-mono text-[#9c8b78] group-hover:text-[#5c4836]">
                                    원본 보기 <ExternalLink className="w-3 h-3 ml-1" />
                                  </div>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* 태그 */}
                        {activeDiary.tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Tag className="w-3.5 h-3.5 text-[#9c8b78]" />
                            {activeDiary.tags.map((tag) => (
                              <span
                                key={tag}
                                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/90 border border-[#dfd2bc] text-[#6a5746]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* 일기가 없는 날짜: 빈 일기장 페이지 */
                      <div className="py-20 text-center space-y-4">
                        <div className="w-14 h-14 rounded-full bg-[#f1e9dc] border border-[#dccbb2] text-[#8b5e3c] mx-auto flex items-center justify-center">
                          <BookMarked className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <p
                            className={`${diaryFont.className} text-lg font-bold text-[#4a3a2d]`}
                          >
                            아직 비어 있는 페이지입니다.
                          </p>
                          <p className="text-xs text-[#8a7765]">
                            {selectedDateInfo.fullText}의 기억과 감정을 남겨보세요.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openWriteForDate(selectedDate)}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3b2c22] hover:bg-[#543f31] text-[#faf4ea] text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer transition-colors"
                        >
                          <Plus className="w-4 h-4" /> {selectedDate} 일기 쓰기
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 우측 하단 책장 넘기기(이전/다음 일기) & 메타 푸터 */}
                  <footer className="mt-8 pt-3.5 border-t border-[#e3d7c3] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8a7765]">
                    <div className="flex items-center gap-1.5">
                      {prevWrittenDiary && (
                        <button
                          type="button"
                          onClick={() =>
                            selectDateAndSyncMonth(prevWrittenDiary.diary_date)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/85 border border-[#d8cab3] hover:border-[#8b5e3c] font-bold text-[#4a3a2d] cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          이전 일기 ({prevWrittenDiary.diary_date})
                        </button>
                      )}
                      {nextWrittenDiary && (
                        <button
                          type="button"
                          onClick={() =>
                            selectDateAndSyncMonth(nextWrittenDiary.diary_date)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/85 border border-[#d8cab3] hover:border-[#8b5e3c] font-bold text-[#4a3a2d] cursor-pointer"
                        >
                          다음 일기 ({nextWrittenDiary.diary_date})
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {activeDiary && (
                      <div className="font-mono text-[10px] text-[#9c8b78]">
                        {activeDiary.char_count.toLocaleString('ko-KR')}자 · 수정{' '}
                        {formatKstDateTime(activeDiary.updated_at)}
                      </div>
                    )}
                  </footer>
                </>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* 일기 작성 / 편집 / 삭제 모달 */}
      {formOpen && (
        <DiaryFormModal
          initialDiary={editingDiary}
          defaultDate={formDefaultDate || selectedDate || todayStr}
          fontClassName={diaryFont.className}
          onClose={() => {
            setFormOpen(false);
            setEditingDiary(null);
          }}
          onSaved={(savedDate, msg) => {
            setFormOpen(false);
            setEditingDiary(null);
            setToastMsg(msg);
            selectDateAndSyncMonth(savedDate);
            fetchAll();
          }}
          onDeleted={(_deletedDate, msg) => {
            setFormOpen(false);
            setEditingDiary(null);
            setToastMsg(msg);
            fetchAll();
          }}
        />
      )}
    </main>
  );
}