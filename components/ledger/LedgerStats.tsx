'use client';

import { useState, useMemo } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import {
  type LedgerCategory,
  type LedgerTransaction,
  formatCategoryPath,
} from '@/lib/ledgerTypes';

type Props = {
  mode: 'monthly' | 'yearly';
  periodLabel: string;
  prevPeriodLabel: string;
  currentTxs: LedgerTransaction[];
  prevTxs: LedgerTransaction[];
  categories: LedgerCategory[];
};

const PIE_COLORS = [
  '#1b4d5c',
  '#e07a5f',
  '#2a9d8f',
  '#e9c46a',
  '#6366f1',
  '#ec4899',
  '#0ea5e9',
  '#84cc16',
  '#f97316',
  '#8b5cf6',
  '#14b8a6',
  '#64748b',
];

type SummaryMetrics = {
  income: number;
  grossExpense: number;
  refund: number;
  netExpense: number;
  netBalance: number;
  expenseByCategory: Map<string, number>;
  incomeByCategory: Map<string, number>;
};

function computeSummary(txs: LedgerTransaction[]): SummaryMetrics {
  let income = 0;
  let grossExpense = 0;
  let refund = 0;
  const expenseByCategory = new Map<string, number>();
  const incomeByCategory = new Map<string, number>();

  for (const tx of txs) {
    const amt = Number(tx.amount) || 0;
    const catKey = tx.category_id || '__UNASSIGNED__';

    if (tx.tx_type === 'INCOME') {
      income += amt;
      incomeByCategory.set(catKey, (incomeByCategory.get(catKey) || 0) + amt);
    } else if (tx.tx_type === 'EXPENSE') {
      grossExpense += amt;
      expenseByCategory.set(catKey, (expenseByCategory.get(catKey) || 0) + amt);
    } else if (tx.tx_type === 'REFUND') {
      refund += amt;
      if (tx.category_id) {
        expenseByCategory.set(catKey, (expenseByCategory.get(catKey) || 0) - amt);
      }
    }
  }

  const netExpense = grossExpense - refund;
  return {
    income,
    grossExpense,
    refund,
    netExpense,
    netBalance: income - netExpense,
    expenseByCategory,
    incomeByCategory,
  };
}

function renderDiffBadge(current: number, prev: number, invertColor = false) {
  const diff = current - prev;
  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-400">
        <Minus className="w-3.5 h-3.5" /> 변동 없음
      </span>
    );
  }
  const pct = prev !== 0 ? ((diff / Math.abs(prev)) * 100).toFixed(1) : null;
  const isUp = diff > 0;

  // 지출은 감소가 긍정(초록), 증가가 경고(빨강)
  const colorClass = invertColor
    ? isUp
      ? 'text-rose-600'
      : 'text-emerald-600'
    : isUp
    ? 'text-emerald-600'
    : 'text-rose-600';

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-extrabold ${colorClass}`}>
      {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
      {isUp ? '+' : ''}
      {diff.toLocaleString()}원
      {pct !== null && ` (${isUp ? '+' : ''}${pct}%)`}
    </span>
  );
}

export default function LedgerStats({
  mode,
  periodLabel,
  prevPeriodLabel,
  currentTxs,
  prevTxs,
  categories,
}: Props) {
  const [chartType, setChartType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');

  const categoryMap = useMemo(() => {
    const m = new Map<string, LedgerCategory>();
    categories.forEach((c) => m.set(c.id, c));
    return m;
  }, [categories]);

  const current = useMemo(() => computeSummary(currentTxs), [currentTxs]);
  const prev = useMemo(() => computeSummary(prevTxs), [prevTxs]);

  const chartData = useMemo(() => {
    const sourceMap =
      chartType === 'EXPENSE' ? current.expenseByCategory : current.incomeByCategory;
    const prevSourceMap =
      chartType === 'EXPENSE' ? prev.expenseByCategory : prev.incomeByCategory;

    const entries = Array.from(sourceMap.entries())
      .filter(([, value]) => value > 0)
      .map(([catId, value]) => {
        const cat = catId === '__UNASSIGNED__' ? null : categoryMap.get(catId);
        const shortName = cat ? cat.name : '미분류';
        const fullPath =
          catId === '__UNASSIGNED__'
            ? '미분류'
            : formatCategoryPath(catId, categoryMap);
        const prevValue = Math.max(0, prevSourceMap.get(catId) || 0);
        return {
          id: catId,
          name: shortName,
          fullPath,
          value,
          prevValue,
        };
      })
      .sort((a, b) => b.value - a.value);

    const total = entries.reduce((sum, item) => sum + item.value, 0);
    return entries.map((item, idx) => ({
      ...item,
      percent: total > 0 ? (item.value / total) * 100 : 0,
      color: PIE_COLORS[idx % PIE_COLORS.length],
    }));
  }, [chartType, current, prev, categoryMap]);

  const chartTotal = chartData.reduce((sum, d) => sum + d.value, 0);
  const compareLabel = mode === 'monthly' ? '전월 대비' : '전년 대비';

  return (
    <div className="space-y-6">
      {/* 1. 수입 / 순지출 / 순수지 요약 카드 + 전월/전년 대비 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 총 수입 */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-extrabold text-slate-500">총 수입 (INCOME)</span>
            <span className="text-[11px] font-bold text-slate-400">{periodLabel}</span>
          </div>
          <div className="text-2xl font-black text-emerald-700 mb-2">
            +{current.income.toLocaleString()}원
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              {compareLabel} ({prevPeriodLabel}: {prev.income.toLocaleString()}원)
            </span>
            {renderDiffBadge(current.income, prev.income, false)}
          </div>
        </div>

        {/* 총 순지출 */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-extrabold text-slate-500">순지출 (EXPENSE - REFUND)</span>
            {current.refund > 0 && (
              <span className="text-[11px] font-bold text-amber-600">
                환불 -{current.refund.toLocaleString()}원 반영
              </span>
            )}
          </div>
          <div className="text-2xl font-black text-rose-600 mb-2">
            -{current.netExpense.toLocaleString()}원
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              {compareLabel} ({prevPeriodLabel}: {prev.netExpense.toLocaleString()}원)
            </span>
            {renderDiffBadge(current.netExpense, prev.netExpense, true)}
          </div>
        </div>

        {/* 순수지 */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-extrabold text-slate-500">순수지 (수입 - 순지출)</span>
            <span className="text-[11px] font-bold text-slate-400">이체 제외</span>
          </div>
          <div
            className={`text-2xl font-black mb-2 ${
              current.netBalance >= 0 ? 'text-[#1b4d5c]' : 'text-rose-700'
            }`}
          >
            {current.netBalance >= 0 ? '+' : ''}
            {current.netBalance.toLocaleString()}원
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              {compareLabel} ({prevPeriodLabel}: {prev.netBalance.toLocaleString()}원)
            </span>
            {renderDiffBadge(current.netBalance, prev.netBalance, false)}
          </div>
        </div>
      </div>

      {/* 2. 카테고리별(소분류) 파이 차트 & 상세 비율 표 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              카테고리별(소분류) {chartType === 'EXPENSE' ? '지출' : '수입'} 비중
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {periodLabel} 합계: <strong className="text-slate-800">{chartTotal.toLocaleString()}원</strong>
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setChartType('EXPENSE')}
              className={`px-3.5 py-1.5 text-xs font-extrabold rounded-lg transition-all cursor-pointer ${
                chartType === 'EXPENSE'
                  ? 'bg-white text-rose-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              지출 분석
            </button>
            <button
              type="button"
              onClick={() => setChartType('INCOME')}
              className={`px-3.5 py-1.5 text-xs font-extrabold rounded-lg transition-all cursor-pointer ${
                chartType === 'INCOME'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              수입 분석
            </button>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="py-16 text-center text-sm font-bold text-slate-400">
            {periodLabel}에 집계할 {chartType === 'EXPENSE' ? '지출' : '수입'} 내역이 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* 파이 차트 */}
            <div className="lg:col-span-5 h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={112}
                    paddingAngle={2}
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} stroke="#fff" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown, _name: unknown, item: { payload?: { percent?: number; fullPath?: string } }) => {
                      const num = Number(value) || 0;
                      const pct = item?.payload?.percent ?? 0;
                      return [`${num.toLocaleString()}원 (${pct.toFixed(1)}%)`, item?.payload?.fullPath || ''];
                    }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* 카테고리별 비율·총합·전기간 대비 테이블 */}
            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-bold">카테고리</th>
                    <th className="py-2.5 text-right font-bold">비중</th>
                    <th className="py-2.5 text-right font-bold">총합</th>
                    <th className="py-2.5 text-right font-bold">{compareLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chartData.map((item) => {
                    const diff = item.value - item.prevValue;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-bold text-slate-800">{item.fullPath}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-[#1b4d5c] whitespace-nowrap">
                          {item.percent.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-slate-900 whitespace-nowrap">
                          {item.value.toLocaleString()}원
                        </td>
                        <td className="py-2.5 pl-2 text-right text-xs font-bold whitespace-nowrap">
                          {diff === 0 ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            <span
                              className={
                                chartType === 'EXPENSE'
                                  ? diff > 0
                                    ? 'text-rose-600'
                                    : 'text-emerald-600'
                                  : diff > 0
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                              }
                            >
                              {diff > 0 ? '+' : ''}
                              {diff.toLocaleString()}원
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}