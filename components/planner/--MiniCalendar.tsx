'use client';

import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatYmd, parseYmd } from '@/lib/plannerTypes';

type Props = {
  selectedDate: string; // YYYY-MM-DD
  todayStr: string;
  onSelect: (ymd: string) => void;
  title?: string;
};

//const WEEK_HEADERS = ['월', '화', '수', '목', '금', '토', '일'];
const WEEK_HEADERS = ['일', '월', '화', '수', '목', '금', '토'];

export default function MiniCalendar({
  selectedDate,
  todayStr,
  onSelect,
  title,
}: Props) {
  const initial = useMemo(() => {
    const base = selectedDate || todayStr;
    if (!base) return { year: 2026, month: 12 };
    const p = parseYmd(base);
    return { year: p.year, month: p.month };
  }, [selectedDate, todayStr]);

  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);

  const cells = useMemo(() => {
    //const firstJsDay = new Date(viewYear, viewMonth - 1, 1).getDay(); // 0=Sun..6=Sat
    //const leadingBlanks = firstJsDay === 0 ? 6 : firstJsDay - 1; // 월요일 시작
    const leadingBlanks = new Date(viewYear, viewMonth - 1, 1).getDay(); // 0=일..6=토
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

    const list: Array<{ ymd: string; day: number } | null> = [];
    for (let i = 0; i < leadingBlanks; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ ymd: formatYmd(viewYear, viewMonth, d), day: d });
    }
    return list;
  }, [viewYear, viewMonth]);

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

  return (
    <div className="w-[268px] bg-white rounded-2xl shadow-2xl border border-slate-200 p-3.5 select-none">
      {title && (
        <div className="text-[11px] font-extrabold text-[#1b4d5c] mb-2 pb-1.5 border-b border-slate-100">
          {title}
        </div>
      )}

      {/* 연·월 이동 헤더 */}
      <div className="flex items-center justify-between mb-2.5">
        <button
          type="button"
          onClick={() => moveMonth(-1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          aria-label="이전 달"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-black text-slate-800">
          {viewYear}년 {viewMonth}월
        </span>
        <button
          type="button"
          onClick={() => moveMonth(1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          aria-label="다음 달"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 요일 헤더 (월~일) */}
      <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[11px] font-bold">
        {WEEK_HEADERS.map((w, idx) => (
          <div
            key={w}
            /*
            className={
              idx === 5
                ? 'text-blue-500'
                : idx === 6
                ? 'text-rose-500'
                : 'text-slate-400'
            }
            */
            className={
              idx === 0
                ? 'text-rose-500'
                : idx === 6
                ? 'text-blue-500'
                : 'text-slate-400'
            }           
          >
            {w}
          </div>
        ))}
      </div>

      {/* 날짜 그리드 */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {cells.map((cell, idx) => {
          if (!cell) return <div key={`blank-${idx}`} className="h-8" />;
          const isSelected = cell.ymd === selectedDate;
          const isToday = cell.ymd === todayStr;

          return (
            <button
              key={cell.ymd}
              type="button"
              onClick={() => onSelect(cell.ymd)}
              className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#1b4d5c] text-white shadow-sm'
                  : isToday
                  ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400 hover:bg-amber-200'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      {/* 오늘 빠른 선택 */}
      {todayStr && (
        <div className="mt-2.5 pt-2 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={() => onSelect(todayStr)}
            className="text-[11px] font-extrabold text-[#1b4d5c] hover:underline cursor-pointer"
          >
            오늘 ({todayStr})
          </button>
        </div>
      )}
    </div>
  );
}