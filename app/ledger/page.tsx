'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Loader2,
  AlertCircle,
  Filter,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import TransactionModal from '@/components/ledger/TransactionModal';
import LedgerStats from '@/components/ledger/LedgerStats';
import {
  type LedgerAccount,
  type LedgerCategory,
  type LedgerTransaction,
  TX_TYPE_META,
  formatCategoryPath,
  getMonthDateRange,
  getYearDateRange,
} from '@/lib/ledgerTypes';

type ActiveTab = 'ledger' | 'monthly' | 'yearly';
type TxFilter = 'ALL' | 'EXPENSE' | 'INCOME';

export default function LedgerPage() {
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [todayStr, setTodayStr] = useState<string>('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('ledger');
  const [txFilter, setTxFilter] = useState<TxFilter>('ALL');
  const [selectedParentId, setSelectedParentId] = useState<string>('ALL');
  const [selectedSubId, setSelectedSubId] = useState<string>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');

  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [categories, setCategories] = useState<LedgerCategory[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [prevTransactions, setPrevTransactions] = useState<LedgerTransaction[]>([]);

  const [isMetaLoading, setIsMetaLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 입력 / 편집 모달 상태
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTargetTx, setModalTargetTx] = useState<LedgerTransaction | null>(null);

  // 클라이언트 마운트 시점에만 현재 연·월·오늘 날짜 계산
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    setYear(y);
    setMonth(m);
    setTodayStr(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }, []);

  const accountMap = useMemo(() => {
    const m = new Map<string, LedgerAccount>();
    accounts.forEach((a) => m.set(a.id, a));
    return m;
  }, [accounts]);

  const categoryMap = useMemo(() => {
    const m = new Map<string, LedgerCategory>();
    categories.forEach((c) => m.set(c.id, c));
    return m;
  }, [categories]);

  // 1. 마스터 데이터 로드 (ledger_accounts, ledger_categories)
  useEffect(() => {
    const fetchMasters = async () => {
      setIsMetaLoading(true);
      const [accRes, catRes] = await Promise.all([
        supabase
          .from('ledger_accounts')
          .select(
            'id, name, account_group, account_type, institution, currency, is_active, sort_order'
          )
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('ledger_categories')
          .select('id, parent_id, tx_type, name, category_nature, sort_order, is_active')
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
      ]);

      if (accRes.error) setErrorMsg(`계좌 조회 실패: ${accRes.error.message}`);
      if (catRes.error) setErrorMsg(`카테고리 조회 실패: ${catRes.error.message}`);

      setAccounts((accRes.data || []) as LedgerAccount[]);
      setCategories((catRes.data || []) as LedgerCategory[]);
      setIsMetaLoading(false);
    };
    fetchMasters();
  }, []);

  // 2. 선택 기간 + 비교 기간(전월 또는 전년) 트랜잭션 조회
  const fetchTransactions = useCallback(async () => {
    if (year === null || month === null) return;

    setIsDataLoading(true);
    setErrorMsg('');

    const curRange =
      activeTab === 'yearly' ? getYearDateRange(year) : getMonthDateRange(year, month);

    let prevRange: { start: string; end: string };
    if (activeTab === 'yearly') {
      prevRange = getYearDateRange(year - 1);
    } else {
      const prevYear = month === 1 ? year - 1 : year;
      const prevMonth = month === 1 ? 12 : month - 1;
      prevRange = getMonthDateRange(prevYear, prevMonth);
    }

    const selectCols =
      'id, tx_date, settled_date, tx_type, amount, currency, original_amount, exchange_rate, account_id, to_account_id, category_id, merchant, title, installment_months, installment_seq, parent_tx_id, group_id, is_tax_deductible, tags, source_table, source_id, extra_meta, memo';

    const requests = [
      supabase
        .from('ledger_transactions')
        .select(selectCols)
        .gte('tx_date', curRange.start)
        .lte('tx_date', curRange.end)
        .order('tx_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ];

    if (activeTab !== 'ledger') {
      requests.push(
        supabase
          .from('ledger_transactions')
          .select(selectCols)
          .gte('tx_date', prevRange.start)
          .lte('tx_date', prevRange.end)
      );
    }

    const [curRes, prevRes] = await Promise.all(requests);

    if (curRes.error) {
      setErrorMsg(`거래 내역 조회 실패: ${curRes.error.message}`);
    } else {
      setTransactions(
        ((curRes.data || []) as LedgerTransaction[]).map((row) => ({
          ...row,
          amount: Number(row.amount) || 0,
        }))
      );
    }

    if (prevRes) {
      if (prevRes.error) {
        setErrorMsg(`비교 기간 조회 실패: ${prevRes.error.message}`);
      } else {
        setPrevTransactions(
          ((prevRes.data || []) as LedgerTransaction[]).map((row) => ({
            ...row,
            amount: Number(row.amount) || 0,
          }))
        );
      }
    }

    setIsDataLoading(false);
  }, [activeTab, year, month]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // 이전/다음 기간 이동
  const handleMovePeriod = (delta: -1 | 1) => {
    if (year === null || month === null) return;
    if (activeTab === 'yearly') {
      setYear((y) => (y ?? 0) + delta);
    } else {
      let nextMonth = month + delta;
      let nextYear = year;
      if (nextMonth < 1) {
        nextMonth = 12;
        nextYear -= 1;
      } else if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      setYear(nextYear);
      setMonth(nextMonth);
    }
  };

  // 거래 유형 필터 변경 시 호환되지 않는 카테고리 선택 자동 해제
  const handleTxFilterChange = (nextFilter: TxFilter) => {
    setTxFilter(nextFilter);
    if (selectedParentId !== 'ALL' && nextFilter !== 'ALL') {
      const parentCat = categoryMap.get(selectedParentId);
      if (parentCat && parentCat.tx_type !== nextFilter) {
        setSelectedParentId('ALL');
        setSelectedSubId('ALL');
      }
    }
  };

  const handleParentCategoryChange = (nextParentId: string) => {
    setSelectedParentId(nextParentId);
    setSelectedSubId('ALL');
  };

  const handleResetFilters = () => {
    setSelectedParentId('ALL');
    setSelectedSubId('ALL');
    setSearchInput('');
  };

  // 1차 필터: 거래 유형(전체 / 지출만 / 수입만)
  const typeFilteredTransactions = useMemo(() => {
    if (txFilter === 'EXPENSE') {
      return transactions.filter((t) => t.tx_type === 'EXPENSE');
    }
    if (txFilter === 'INCOME') {
      return transactions.filter((t) => t.tx_type === 'INCOME');
    }
    return transactions;
  }, [transactions, txFilter]);

  // 현재 기간 + 거래 유형 기준 카테고리별 건수 집계 (드롭다운 표기용)
  const categoryCounts = useMemo(() => {
    const parentCount = new Map<string, number>();
    const subCount = new Map<string, number>();
    const usedIds = new Set<string>();

    for (const tx of typeFilteredTransactions) {
      if (!tx.category_id) continue;
      usedIds.add(tx.category_id);
      const cat = categoryMap.get(tx.category_id);
      if (!cat) continue;

      if (cat.parent_id) {
        usedIds.add(cat.parent_id);
        parentCount.set(cat.parent_id, (parentCount.get(cat.parent_id) || 0) + 1);
        subCount.set(cat.id, (subCount.get(cat.id) || 0) + 1);
      } else {
        parentCount.set(cat.id, (parentCount.get(cat.id) || 0) + 1);
      }
    }

    return { parentCount, subCount, usedIds };
  }, [typeFilteredTransactions, categoryMap]);

  // 대분류 목록 (지출 / 수입 분리)
  const { expenseParents, incomeParents } = useMemo(() => {
    const roots = categories.filter(
      (c) =>
        !c.parent_id &&
        (c.is_active || categoryCounts.usedIds.has(c.id) || c.id === selectedParentId)
    );
    return {
      expenseParents: roots.filter((c) => c.tx_type === 'EXPENSE'),
      incomeParents: roots.filter((c) => c.tx_type === 'INCOME'),
    };
  }, [categories, categoryCounts.usedIds, selectedParentId]);

  // 선택된 대분류에 속한 소분류 목록
  const subCategories = useMemo(() => {
    if (selectedParentId === 'ALL') return [];
    return categories.filter(
      (c) =>
        c.parent_id === selectedParentId &&
        (c.is_active || categoryCounts.usedIds.has(c.id) || c.id === selectedSubId)
    );
  }, [categories, selectedParentId, selectedSubId, categoryCounts.usedIds]);

  const trimmedQuery = searchInput.trim();

  // 2차 + 3차 필터: 대분류/소분류 + 거래처/내용/태그/메모 검색 적용
  const filteredTransactions = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    const isTagOnlyQuery = q.startsWith('#') && q.length > 1;
    const tagKeyword = isTagOnlyQuery ? q.slice(1) : q;

    return typeFilteredTransactions.filter((tx) => {
      // 카테고리 필터
      if (selectedParentId !== 'ALL') {
        if (!tx.category_id) return false;
        if (selectedSubId !== 'ALL') {
          if (tx.category_id !== selectedSubId) return false;
        } else if (tx.category_id !== selectedParentId) {
          const cat = categoryMap.get(tx.category_id);
          if (cat?.parent_id !== selectedParentId) return false;
        }
      }

      // 텍스트 검색 필터 (거래처 / 내용 / 태그 / 메모)
      if (q) {
        const tags = Array.isArray(tx.tags) ? tx.tags : [];
        if (isTagOnlyQuery) {
          return tags.some((tag) => tag.toLowerCase().includes(tagKeyword));
        }

        const inMerchant = (tx.merchant || '').toLowerCase().includes(q);
        const inTitle = (tx.title || '').toLowerCase().includes(q);
        const inMemo = (tx.memo || '').toLowerCase().includes(q);
        const inTags = tags.some((tag) => tag.toLowerCase().includes(q));
        return inMerchant || inTitle || inMemo || inTags;
      }

      return true;
    });
  }, [
    typeFilteredTransactions,
    selectedParentId,
    selectedSubId,
    trimmedQuery,
    categoryMap,
  ]);

  // 가계부 탭 상단 미니 요약 (해당 월 전체 기준 수입 / 순지출 / 수지)
  const monthQuickSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let refund = 0;
    transactions.forEach((t) => {
      if (t.tx_type === 'INCOME') income += t.amount;
      else if (t.tx_type === 'EXPENSE') expense += t.amount;
      else if (t.tx_type === 'REFUND') refund += t.amount;
    });
    const netExpense = expense - refund;
    return { income, netExpense, balance: income - netExpense };
  }, [transactions]);

  const hasSubFilter = selectedParentId !== 'ALL' || trimmedQuery !== '';

  // 카테고리 또는 검색 필터 적용 시 조회 결과 합계 (이체 제외)
  const filteredSummaryTotal = useMemo(() => {
    if (!hasSubFilter) return null;
    let total = 0;
    filteredTransactions.forEach((t) => {
      if (t.tx_type === 'EXPENSE') total -= t.amount;
      else if (t.tx_type === 'INCOME' || t.tx_type === 'REFUND') total += t.amount;
      else if (t.tx_type === 'ADJUSTMENT') total += t.amount;
    });
    return total;
  }, [filteredTransactions, hasSubFilter]);

  const activeCategoryLabel = useMemo(() => {
    if (selectedParentId === 'ALL') return '';
    const parentName = categoryMap.get(selectedParentId)?.name || '';
    if (selectedSubId === 'ALL') return parentName;
    const subName = categoryMap.get(selectedSubId)?.name || '';
    return subName ? `${parentName} > ${subName}` : parentName;
  }, [selectedParentId, selectedSubId, categoryMap]);

  const activeFilterSummaryLabel = useMemo(() => {
    const parts: string[] = [];
    if (activeCategoryLabel) parts.push(activeCategoryLabel);
    if (trimmedQuery) parts.push(`"${trimmedQuery}"`);
    return parts.join(' · ');
  }, [activeCategoryLabel, trimmedQuery]);

  const periodLabel =
    year === null || month === null
      ? '로딩 중...'
      : activeTab === 'yearly'
      ? `${year}년`
      : `${year}년 ${month}월`;

  const prevPeriodLabel =
    year === null || month === null
      ? ''
      : activeTab === 'yearly'
      ? `${year - 1}년`
      : month === 1
      ? `${year - 1}년 12월`
      : `${year}년 ${month - 1}월`;

  const defaultModalDate = useMemo(() => {
    if (year === null || month === null) return todayStr;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    if (todayStr.startsWith(prefix)) {
      return todayStr;
    }
    return `${prefix}-01`;
  }, [todayStr, year, month]);

  const isLedgerTab = activeTab === 'ledger';
  const isPeriodReady = year !== null && month !== null;
  const isAnyFiltered = txFilter !== 'ALL' || hasSubFilter;

  const formatOptionLabel = (name: string, count: number) =>
    count > 0 ? `${name} (${count})` : name;

  return (
    <main className="min-h-screen bg-[#f7f5f0] px-4 sm:px-8 py-7">
      <div className="max-w-[1380px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-7">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>
          <div className="flex items-center justify-center gap-2.5">
            <MechaOwlIcon className="w-8 h-8" />
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              가계부
            </h1>
          </div>
          <div className="justify-self-end" />
        </header>

        {/* 컨트롤 바: [입력 + 전체/지출/수입 필터] --- [< 2026년 12월 >] --- [가계부/월간 통계/연간 통계] */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          {/* 좌측: 입력 버튼 + 전체/지출/수입 단일 선택 필터 */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!isLedgerTab || !isPeriodReady}
              onClick={() => {
                setModalTargetTx(null);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 입력
            </button>

            <div
              role="radiogroup"
              aria-label="거래 유형 필터"
              className={`inline-flex rounded-xl bg-[#eae5dc] p-1 border border-[#dcd5c9] transition-opacity ${
                !isLedgerTab || !isPeriodReady ? 'opacity-35 pointer-events-none' : ''
              }`}
            >
              {(
                [
                  { key: 'ALL', label: '전체', activeClass: 'bg-white text-[#1b4d5c] shadow-sm' },
                  { key: 'EXPENSE', label: '지출만', activeClass: 'bg-white text-rose-600 shadow-sm' },
                  { key: 'INCOME', label: '수입만', activeClass: 'bg-white text-emerald-700 shadow-sm' },
                ] as const
              ).map((opt) => {
                const isSelected = txFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={!isLedgerTab || !isPeriodReady}
                    onClick={() => handleTxFilterChange(opt.key)}
                    className={`px-3.5 py-1.5 text-xs sm:text-sm font-extrabold rounded-lg transition-all cursor-pointer ${
                      isSelected ? opt.activeClass : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 중앙: 기간 이동 화살표 */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!isPeriodReady}
              onClick={() => handleMovePeriod(-1)}
              className="w-9 h-9 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-35 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              aria-label="이전 기간"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="min-w-[130px] text-center text-xl font-black text-slate-900">
              {periodLabel}
            </span>
            <button
              type="button"
              disabled={!isPeriodReady}
              onClick={() => handleMovePeriod(1)}
              className="w-9 h-9 rounded-xl bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-35 text-white flex items-center justify-center shadow-sm cursor-pointer transition-colors"
              aria-label="다음 기간"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* 우측: 3개 뷰 탭 */}
          <div className="inline-flex rounded-xl bg-[#eae5dc] p-1 border border-[#dcd5c9]">
            {(
              [
                { key: 'ledger', label: '가계부' },
                { key: 'monthly', label: '월간 통계' },
                { key: 'yearly', label: '연간 통계' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-1.5 text-sm font-extrabold rounded-lg transition-all cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-white text-[#1b4d5c] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 에러 / 토스트 메시지 */}
        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2.5 rounded-xl">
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

        {/* 메인 콘텐츠 패널 */}
        <section className="relative">
          {(isMetaLoading || isDataLoading || !isPeriodReady) && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold text-[#1b4d5c]">
              <Loader2 className="w-5 h-5 animate-spin" /> 데이터를 불러오는 중...
            </div>
          )}

          {activeTab === 'ledger' ? (
            <div className="bg-white rounded-2xl border border-[#e3ddd2] shadow-sm overflow-hidden">
              {/* 카테고리 2단 필터 + 텍스트 검색 + 빠른 합계 바 */}
              <div className="bg-[#faf8f4] border-b border-[#e8e2d7] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                {/* 좌측: 대분류 -> 소분류 드롭다운 + 거래처/내용/태그 검색창 */}
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-500">
                    <Filter className="w-3.5 h-3.5 text-[#1b4d5c]" />
                    카테고리
                  </span>

                  {/* 1단: 대분류 드롭다운 */}
                  <select
                    aria-label="대분류 카테고리 필터"
                    value={selectedParentId}
                    onChange={(e) => handleParentCategoryChange(e.target.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold bg-white outline-none transition-colors cursor-pointer ${
                      selectedParentId !== 'ALL'
                        ? 'border-[#1b4d5c] text-[#1b4d5c] ring-1 ring-[#1b4d5c]/20'
                        : 'border-slate-300 text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <option value="ALL">대분류 전체</option>

                    {txFilter === 'ALL' ? (
                      <>
                        {expenseParents.length > 0 && (
                          <optgroup label="지출 대분류">
                            {expenseParents.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {formatOptionLabel(
                                  cat.name,
                                  categoryCounts.parentCount.get(cat.id) || 0
                                )}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {incomeParents.length > 0 && (
                          <optgroup label="수입 대분류">
                            {incomeParents.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {formatOptionLabel(
                                  cat.name,
                                  categoryCounts.parentCount.get(cat.id) || 0
                                )}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    ) : txFilter === 'EXPENSE' ? (
                      expenseParents.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {formatOptionLabel(
                            cat.name,
                            categoryCounts.parentCount.get(cat.id) || 0
                          )}
                        </option>
                      ))
                    ) : (
                      incomeParents.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {formatOptionLabel(
                            cat.name,
                            categoryCounts.parentCount.get(cat.id) || 0
                          )}
                        </option>
                      ))
                    )}
                  </select>

                  {/* 2단: 소분류 드롭다운 (대분류 선택 & 하위 소분류 존재 시 표시) */}
                  {selectedParentId !== 'ALL' && subCategories.length > 0 && (
                    <>
                      <span className="text-xs font-bold text-slate-400">&gt;</span>
                      <select
                        aria-label="소분류 카테고리 필터"
                        value={selectedSubId}
                        onChange={(e) => setSelectedSubId(e.target.value)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold bg-white outline-none transition-colors cursor-pointer ${
                          selectedSubId !== 'ALL'
                            ? 'border-[#1b4d5c] text-[#1b4d5c] ring-1 ring-[#1b4d5c]/20'
                            : 'border-slate-300 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <option value="ALL">
                          소분류 전체 ({categoryCounts.parentCount.get(selectedParentId) || 0})
                        </option>
                        {subCategories.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {formatOptionLabel(
                              sub.name,
                              categoryCounts.subCount.get(sub.id) || 0
                            )}
                          </option>
                        ))}
                      </select>
                    </>
                  )}

                  {/* 거래처 / 내용 / 태그 / 메모 검색창 */}
                  <div className="relative w-full sm:w-60">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="거래처, 내용, 태그, 메모 검색"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setSearchInput('');
                      }}
                      placeholder="거래처·내용·#태그·메모 검색"
                      className={`w-full rounded-lg border pl-8 pr-7 py-1.5 text-xs font-semibold bg-white outline-none transition-colors placeholder:text-slate-400 ${
                        trimmedQuery
                          ? 'border-[#1b4d5c] text-slate-900 ring-1 ring-[#1b4d5c]/20'
                          : 'border-slate-300 text-slate-800 focus:border-[#1b4d5c]'
                      }`}
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="검색어 지우기"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* 필터·검색 초기화 버튼 */}
                  {hasSubFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" /> 초기화
                    </button>
                  )}
                </div>

                {/* 우측: 건수 & 합계 요약 */}
                <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                  <span className="text-slate-500">
                    {isAnyFiltered
                      ? `조회 ${filteredTransactions.length}건 / 전체 ${transactions.length}건`
                      : `총 ${transactions.length}건`}
                  </span>

                  {filteredSummaryTotal !== null ? (
                    <span
                      className={`px-2.5 py-1 rounded-lg border font-extrabold ${
                        filteredSummaryTotal > 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : filteredSummaryTotal < 0
                          ? 'bg-rose-50 border-rose-200 text-rose-600'
                          : 'bg-slate-100 border-slate-200 text-slate-600'
                      }`}
                    >
                      {activeFilterSummaryLabel} 합계{' '}
                      {filteredSummaryTotal > 0 ? '+' : ''}
                      {filteredSummaryTotal.toLocaleString()}원
                    </span>
                  ) : (
                    <>
                      <span className="text-emerald-700">
                        수입 +{monthQuickSummary.income.toLocaleString()}원
                      </span>
                      <span className="text-rose-600">
                        순지출 -{monthQuickSummary.netExpense.toLocaleString()}원
                      </span>
                      <span className="text-[#1b4d5c] font-extrabold">
                        수지 {monthQuickSummary.balance >= 0 ? '+' : ''}
                        {monthQuickSummary.balance.toLocaleString()}원
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* 가계부 원장 테이블 */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[960px] text-sm">
                  <thead>
                    <tr className="bg-[#1b4d5c] text-white text-left text-xs uppercase tracking-wider">
                      <th className="px-4 py-3.5 font-extrabold w-32">거래일</th>
                      <th className="px-3 py-3.5 font-extrabold w-24 text-center">타입</th>
                      <th className="px-4 py-3.5 font-extrabold w-36 text-right">금액</th>
                      <th className="px-4 py-3.5 font-extrabold w-48">카테고리</th>
                      <th className="px-4 py-3.5 font-extrabold w-40">거래처</th>
                      <th className="px-4 py-3.5 font-extrabold">내용</th>
                      <th className="px-4 py-3.5 font-extrabold w-52">메모</th>
                      <th className="px-3 py-3.5 font-extrabold w-16 text-center">편집</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-16 text-center text-slate-400 font-bold"
                        >
                          {transactions.length === 0 ? (
                            `${periodLabel}에 등록된 거래 내역이 없습니다. 좌측 상단 [입력] 버튼으로 추가해 보세요.`
                          ) : (
                            <div className="flex flex-col items-center gap-2.5">
                              <span>
                                {periodLabel}에 선택한 조건
                                {activeFilterSummaryLabel
                                  ? `(${activeFilterSummaryLabel})`
                                  : ''}
                                에 해당하는 거래 내역이 없습니다.
                              </span>
                              {hasSubFilter && (
                                <button
                                  type="button"
                                  onClick={handleResetFilters}
                                  className="px-3 py-1.5 rounded-lg text-xs font-extrabold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                >
                                  카테고리 · 검색 초기화
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map((tx) => {
                        const typeMeta = TX_TYPE_META[tx.tx_type];

                        const transferLabel =
                          tx.tx_type === 'TRANSFER'
                            ? `${accountMap.get(tx.account_id)?.name || '출금'} → ${
                                tx.to_account_id
                                  ? accountMap.get(tx.to_account_id)?.name || '입금'
                                  : ''
                              }`
                            : null;

                        return (
                          <tr
                            key={tx.id}
                            className="hover:bg-[#faf8f4] transition-colors"
                          >
                            {/* 1. 거래일 */}
                            <td className="px-4 py-3 font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                              {tx.tx_date}
                            </td>

                            {/* 2. 타입 */}
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 text-[11px] font-extrabold rounded-full border ${typeMeta.badgeClass}`}
                              >
                                {typeMeta.label}
                              </span>
                            </td>

                            {/* 3. 금액 */}
                            <td
                              className={`px-4 py-3 text-right font-extrabold whitespace-nowrap ${
                                tx.tx_type === 'INCOME' || tx.tx_type === 'REFUND'
                                  ? 'text-emerald-700'
                                  : tx.tx_type === 'EXPENSE'
                                  ? 'text-rose-600'
                                  : 'text-slate-700'
                              }`}
                            >
                              {tx.tx_type === 'EXPENSE'
                                ? '-'
                                : tx.tx_type === 'INCOME'
                                ? '+'
                                : ''}
                              {tx.amount.toLocaleString()}원
                            </td>

                            {/* 4. 카테고리 (이체 시 출금→입금 계좌 표시) */}
                            <td className="px-4 py-3 text-xs font-bold text-slate-700">
                              {transferLabel ? (
                                <span className="text-indigo-600 font-bold">
                                  {transferLabel}
                                </span>
                              ) : (
                                formatCategoryPath(tx.category_id, categoryMap)
                              )}
                            </td>

                            {/* 5. 거래처 */}
                            <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                              {tx.merchant || <span className="text-slate-300">-</span>}
                            </td>

                            {/* 6. 내용 */}
                            <td className="px-4 py-3 font-bold text-slate-900">
                              <div>
                                <span>{tx.title}</span>
                                {tx.tags && tx.tags.length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {tx.tags.map((tag) => (
                                      <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setSearchInput(`#${tag}`)}
                                        className="text-[10px] font-bold bg-slate-100 hover:bg-[#1b4d5c] hover:text-white text-slate-500 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
                                        title={`#${tag} 태그로 필터링`}
                                      >
                                        #{tag}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* 7. 메모 */}
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {tx.memo || <span className="text-slate-300">-</span>}
                            </td>

                            {/* 8. 행별 편집 버튼 */}
                            <td className="px-3 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setModalTargetTx(tx);
                                  setModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#1b4d5c] hover:text-white text-slate-600 transition-colors cursor-pointer"
                                title="거래 편집 / 삭제"
                                aria-label="거래 편집"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <LedgerStats
              mode={activeTab}
              periodLabel={periodLabel}
              prevPeriodLabel={prevPeriodLabel}
              currentTxs={transactions}
              prevTxs={prevTransactions}
              categories={categories}
            />
          )}
        </section>
      </div>

      {/* 거래 입력 / 편집 / 삭제 팝업 모달 */}
      {modalOpen && (
        <TransactionModal
          accounts={accounts}
          categories={categories}
          defaultDate={defaultModalDate}
          initialTx={modalTargetTx}
          onClose={() => {
            setModalOpen(false);
            setModalTargetTx(null);
          }}
          onSaved={() => {
            const wasEdit = Boolean(modalTargetTx);
            setModalOpen(false);
            setModalTargetTx(null);
            setToastMsg(
              wasEdit ? '거래 정보가 수정되었습니다.' : '새 거래가 등록되었습니다.'
            );
            fetchTransactions();
          }}
          onDeleted={() => {
            const deletedTitle = modalTargetTx?.title || '선택한';
            setModalOpen(false);
            setModalTargetTx(null);
            setToastMsg(`"${deletedTitle}" 거래가 삭제되었습니다.`);
            fetchTransactions();
          }}
        />
      )}
    </main>
  );
}