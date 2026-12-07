'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import TransactionModal from '@/components/ledger/TransactionModal';
import LedgerStats from '@/components/ledger/LedgerStats';
import {
  type LedgerAccount,
  type LedgerCategory,
  type LedgerTransaction,
  type TxType,
  TX_TYPE_META,
  formatCategoryPath,
  getMonthDateRange,
  getYearDateRange,
} from '@/lib/ledgerTypes';

type ActiveTab = 'ledger' | 'monthly' | 'yearly';
type ActionMode = 'view' | 'edit' | 'delete';
type EditableColumn =
  | 'tx_date'
  | 'tx_type'
  | 'amount'
  | 'category_id'
  | 'merchant'
  | 'title'
  | 'memo';

export default function LedgerPage() {
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [todayStr, setTodayStr] = useState<string>('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('ledger');
  const [actionMode, setActionMode] = useState<ActionMode>('view');

  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [categories, setCategories] = useState<LedgerCategory[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [prevTransactions, setPrevTransactions] = useState<LedgerTransaction[]>([]);

  const [isMetaLoading, setIsMetaLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 입력 / 상세 수정 모달 상태
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTargetTx, setModalTargetTx] = useState<LedgerTransaction | null>(null);

  // 인라인 셀 편집 상태
  const [editingCell, setEditingCell] = useState<{
    id: string;
    col: EditableColumn;
  } | null>(null);
  const [editDraft, setEditDraft] = useState('');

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

  // 탭 변경 시 편집/제거 모드 해제
  const handleTabChange = (nextTab: ActiveTab) => {
    setActiveTab(nextTab);
    setActionMode('view');
    setEditingCell(null);
  };

  // 이전/다음 기간 이동
  const handleMovePeriod = (delta: -1 | 1) => {
    if (year === null || month === null) return;
    setEditingCell(null);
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

  // 인라인 셀 편집 시작
  const startCellEdit = (tx: LedgerTransaction, col: EditableColumn) => {
    if (actionMode !== 'edit') return;

    // 이체 행의 카테고리는 수정 불가 (DB 제약조건: category_id IS NULL)
    if (col === 'category_id' && tx.tx_type === 'TRANSFER') {
      setToastMsg(
        '이체(TRANSFER) 거래는 카테고리를 지정할 수 없습니다. 상세 수정 버튼을 이용하세요.'
      );
      return;
    }

    setEditingCell({ id: tx.id, col });
    if (col === 'amount') setEditDraft(String(tx.amount));
    else if (col === 'category_id') setEditDraft(tx.category_id || '');
    else setEditDraft(String(tx[col] ?? ''));
  };

  // 인라인 셀 편집 저장
  const commitCellEdit = async (tx: LedgerTransaction, col: EditableColumn) => {
    setEditingCell(null);
    setErrorMsg('');

    let updatePayload: Record<string, unknown> = {};

    if (col === 'amount') {
      const parsed = parseInt(editDraft.replace(/,/g, ''), 10);
      if (Number.isNaN(parsed) || parsed === tx.amount) return;
      if (tx.tx_type !== 'ADJUSTMENT' && parsed <= 0) {
        setErrorMsg('금액은 0보다 큰 양수여야 합니다.');
        return;
      }
      if (tx.tx_type === 'ADJUSTMENT' && parsed === 0) {
        setErrorMsg('잔액보정 금액은 0이 될 수 없습니다.');
        return;
      }
      updatePayload = { amount: parsed };
    } else if (col === 'tx_type') {
      const nextType = editDraft as TxType;
      if (nextType === tx.tx_type) return;
      if (nextType === 'TRANSFER' || tx.tx_type === 'TRANSFER') {
        // 이체 전환은 to_account_id / category_id 동시 변경이 필요하므로 상세 모달로 안내
        setModalTargetTx({ ...tx, tx_type: nextType });
        setModalOpen(true);
        return;
      }
      if ((nextType === 'EXPENSE' || nextType === 'INCOME') && !tx.category_id) {
        setModalTargetTx({ ...tx, tx_type: nextType });
        setModalOpen(true);
        return;
      }
      updatePayload = { tx_type: nextType };
    } else if (col === 'category_id') {
      const nextCat = editDraft || null;
      if (nextCat === tx.category_id) return;
      if ((tx.tx_type === 'EXPENSE' || tx.tx_type === 'INCOME') && !nextCat) {
        setErrorMsg('지출/수입 거래의 카테고리는 비울 수 없습니다.');
        return;
      }
      updatePayload = { category_id: nextCat };
    } else if (col === 'title' || col === 'tx_date') {
      const trimmed = editDraft.trim();
      if (!trimmed || trimmed === tx[col]) return;
      updatePayload = { [col]: trimmed };
    } else {
      const trimmed = editDraft.trim() || null;
      if (trimmed === (tx[col] ?? null)) return;
      updatePayload = { [col]: trimmed };
    }

    const { error } = await supabase
      .from('ledger_transactions')
      .update(updatePayload)
      .eq('id', tx.id);

    if (error) {
      setErrorMsg(`수정 실패: ${error.message}`);
      return;
    }

    setTransactions((prev) =>
      prev.map((row) => (row.id === tx.id ? { ...row, ...updatePayload } : row))
    );
    setToastMsg('셀 수정이 반영되었습니다.');
  };

  // 행 삭제
  const handleDeleteRow = async (tx: LedgerTransaction) => {
    if (actionMode !== 'delete') return;
    const confirmed = window.confirm(
      `[${tx.tx_date}] "${tx.title}" (${tx.amount.toLocaleString()}원) 내역을 삭제할까요?`
    );
    if (!confirmed) return;

    const { error } = await supabase.from('ledger_transactions').delete().eq('id', tx.id);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    setTransactions((prev) => prev.filter((r) => r.id !== tx.id));
    setToastMsg(`"${tx.title}" 거래가 삭제되었습니다.`);
  };

  // 가계부 탭 상단 미니 요약 (수입 / 순지출 / 수지)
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
          <div className="justify-self-end text-xs font-bold text-slate-500">
            {isMetaLoading
              ? '로딩 중...'
              : `계좌 ${accounts.length} · 카테고리 ${categories.length}`}
          </div>
        </header>

        {/* 컨트롤 바: [입력/편집/제거] --- [< 2026년 12월 >] --- [가계부/월간 통계/연간 통계] */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          {/* 좌측: CRUD 버튼 (가계부 탭에서만 활성화) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isLedgerTab || !isPeriodReady}
              onClick={() => {
                setActionMode('view');
                setEditingCell(null);
                setModalTargetTx(null);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 입력
            </button>

            <button
              type="button"
              disabled={!isLedgerTab || !isPeriodReady}
              onClick={() => {
                setEditingCell(null);
                setActionMode((prev) => (prev === 'edit' ? 'view' : 'edit'));
              }}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold rounded-xl border transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
                actionMode === 'edit'
                  ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>

            <button
              type="button"
              disabled={!isLedgerTab || !isPeriodReady}
              onClick={() => {
                setEditingCell(null);
                setActionMode((prev) => (prev === 'delete' ? 'view' : 'delete'));
              }}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold rounded-xl border transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
                actionMode === 'delete'
                  ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" /> 제거
            </button>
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
                onClick={() => handleTabChange(tab.key)}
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

        {/* 모드 안내 배너 & 상태/에러 메시지 */}
        {isLedgerTab && actionMode !== 'view' && (
          <div
            className={`mb-3 px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-between ${
              actionMode === 'edit'
                ? 'bg-amber-50 border border-amber-200 text-amber-800'
                : 'bg-rose-50 border border-rose-200 text-rose-800'
            }`}
          >
            <span>
              {actionMode === 'edit'
                ? '편집 모드: 수정할 셀을 클릭해 값을 변경하세요. (계좌·외화·이체 수정은 우측 상세 버튼을 클릭)'
                : '제거 모드: 삭제할 거래 행을 클릭하면 확인 후 즉시 삭제됩니다.'}
            </span>
            <button
              type="button"
              onClick={() => {
                setActionMode('view');
                setEditingCell(null);
              }}
              className="underline cursor-pointer"
            >
              모드 종료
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
          {(isDataLoading || !isPeriodReady) && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] z-10 rounded-2xl flex items-center justify-center gap-2 text-sm font-extrabold text-[#1b4d5c]">
              <Loader2 className="w-5 h-5 animate-spin" /> 데이터를 불러오는 중...
            </div>
          )}

          {activeTab === 'ledger' ? (
            <div className="bg-white rounded-2xl border border-[#e3ddd2] shadow-sm overflow-hidden">
              {/* 월간 빠른 합계 바 */}
              <div className="bg-[#faf8f4] border-b border-[#e8e2d7] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
                <span className="text-slate-500">총 {transactions.length}건</span>
                <div className="flex flex-wrap items-center gap-4">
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
                </div>
              </div>

              {/* 가계부 원장 테이블 */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[920px] text-sm">
                  <thead>
                    <tr className="bg-[#1b4d5c] text-white text-left text-xs uppercase tracking-wider">
                      <th className="px-4 py-3.5 font-extrabold w-32">거래일</th>
                      <th className="px-3 py-3.5 font-extrabold w-24 text-center">타입</th>
                      <th className="px-4 py-3.5 font-extrabold w-36 text-right">금액</th>
                      <th className="px-4 py-3.5 font-extrabold w-48">카테고리</th>
                      <th className="px-4 py-3.5 font-extrabold w-40">거래처</th>
                      <th className="px-4 py-3.5 font-extrabold">내용</th>
                      <th className="px-4 py-3.5 font-extrabold w-52">메모</th>
                      {actionMode === 'edit' && (
                        <th className="px-3 py-3.5 font-extrabold w-16 text-center">상세</th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {transactions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={actionMode === 'edit' ? 8 : 7}
                          className="py-16 text-center text-slate-400 font-bold"
                        >
                          {periodLabel}에 등록된 거래 내역이 없습니다. 좌측 상단 [입력] 버튼으로 추가해 보세요.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => {
                        const typeMeta = TX_TYPE_META[tx.tx_type];
                        const isEditing = (col: EditableColumn) =>
                          editingCell?.id === tx.id && editingCell.col === col;

                        const cellHoverClass =
                          actionMode === 'edit' ? 'cursor-pointer hover:bg-amber-50/70' : '';

                        const rowCategories = categories.filter((c) => {
                          if (!c.is_active && c.id !== tx.category_id) return false;
                          if (tx.tx_type === 'EXPENSE' || tx.tx_type === 'REFUND') {
                            return c.tx_type === 'EXPENSE';
                          }
                          if (tx.tx_type === 'INCOME') return c.tx_type === 'INCOME';
                          return true;
                        });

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
                            onClick={() => actionMode === 'delete' && handleDeleteRow(tx)}
                            className={`transition-colors ${
                              actionMode === 'delete'
                                ? 'cursor-pointer hover:bg-rose-50'
                                : 'hover:bg-[#faf8f4]'
                            }`}
                          >
                            {/* 1. 거래일 */}
                            <td
                              onClick={() => startCellEdit(tx, 'tx_date')}
                              className={`px-4 py-3 font-mono text-xs font-bold text-slate-700 whitespace-nowrap ${cellHoverClass}`}
                            >
                              {isEditing('tx_date') ? (
                                <input
                                  type="date"
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'tx_date')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitCellEdit(tx, 'tx_date');
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-full border border-amber-400 rounded px-1.5 py-1 bg-white text-xs"
                                />
                              ) : (
                                tx.tx_date
                              )}
                            </td>

                            {/* 2. 타입 */}
                            <td
                              onClick={() => startCellEdit(tx, 'tx_type')}
                              className={`px-3 py-3 text-center whitespace-nowrap ${cellHoverClass}`}
                            >
                              {isEditing('tx_type') ? (
                                <select
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'tx_type')}
                                  className="w-full border border-amber-400 rounded px-1 py-1 bg-white text-xs font-bold"
                                >
                                  {(Object.keys(TX_TYPE_META) as TxType[]).map((t) => (
                                    <option key={t} value={t}>
                                      {TX_TYPE_META[t].label}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span
                                  className={`inline-block px-2.5 py-0.5 text-[11px] font-extrabold rounded-full border ${typeMeta.badgeClass}`}
                                >
                                  {typeMeta.label}
                                </span>
                              )}
                            </td>

                            {/* 3. 금액 */}
                            <td
                              onClick={() => startCellEdit(tx, 'amount')}
                              className={`px-4 py-3 text-right font-extrabold whitespace-nowrap ${cellHoverClass} ${
                                tx.tx_type === 'INCOME' || tx.tx_type === 'REFUND'
                                  ? 'text-emerald-700'
                                  : tx.tx_type === 'EXPENSE'
                                  ? 'text-rose-600'
                                  : 'text-slate-700'
                              }`}
                            >
                              {isEditing('amount') ? (
                                <input
                                  type="number"
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'amount')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitCellEdit(tx, 'amount');
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-full border border-amber-400 rounded px-2 py-1 bg-white text-right text-xs text-slate-900"
                                />
                              ) : (
                                <>
                                  {tx.tx_type === 'EXPENSE'
                                    ? '-'
                                    : tx.tx_type === 'INCOME'
                                    ? '+'
                                    : ''}
                                  {tx.amount.toLocaleString()}원
                                </>
                              )}
                            </td>

                            {/* 4. 카테고리 (이체 시 출금→입금 계좌 표시) */}
                            <td
                              onClick={() => startCellEdit(tx, 'category_id')}
                              className={`px-4 py-3 text-xs font-bold text-slate-700 ${cellHoverClass}`}
                            >
                              {isEditing('category_id') ? (
                                <select
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'category_id')}
                                  className="w-full border border-amber-400 rounded px-1.5 py-1 bg-white text-xs"
                                >
                                  {(tx.tx_type === 'REFUND' || tx.tx_type === 'ADJUSTMENT') && (
                                    <option value="">미지정</option>
                                  )}
                                  {rowCategories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {formatCategoryPath(c.id, categoryMap)}
                                    </option>
                                  ))}
                                </select>
                              ) : transferLabel ? (
                                <span className="text-indigo-600 font-bold">{transferLabel}</span>
                              ) : (
                                formatCategoryPath(tx.category_id, categoryMap)
                              )}
                            </td>

                            {/* 5. 거래처 */}
                            <td
                              onClick={() => startCellEdit(tx, 'merchant')}
                              className={`px-4 py-3 text-xs font-semibold text-slate-600 ${cellHoverClass}`}
                            >
                              {isEditing('merchant') ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'merchant')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitCellEdit(tx, 'merchant');
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-full border border-amber-400 rounded px-2 py-1 bg-white text-xs"
                                />
                              ) : (
                                tx.merchant || <span className="text-slate-300">-</span>
                              )}
                            </td>

                            {/* 6. 내용 */}
                            <td
                              onClick={() => startCellEdit(tx, 'title')}
                              className={`px-4 py-3 font-bold text-slate-900 ${cellHoverClass}`}
                            >
                              {isEditing('title') ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'title')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitCellEdit(tx, 'title');
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-full border border-amber-400 rounded px-2 py-1 bg-white text-xs"
                                />
                              ) : (
                                <div>
                                  <span>{tx.title}</span>
                                  {tx.tags && tx.tags.length > 0 && (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {tx.tags.map((tag) => (
                                        <span
                                          key={tag}
                                          className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded"
                                        >
                                          #{tag}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* 7. 메모 */}
                            <td
                              onClick={() => startCellEdit(tx, 'memo')}
                              className={`px-4 py-3 text-xs text-slate-500 ${cellHoverClass}`}
                            >
                              {isEditing('memo') ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  onBlur={() => commitCellEdit(tx, 'memo')}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitCellEdit(tx, 'memo');
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-full border border-amber-400 rounded px-2 py-1 bg-white text-xs"
                                />
                              ) : (
                                tx.memo || <span className="text-slate-300">-</span>
                              )}
                            </td>

                            {/* 편집 모드 시 상세 수정 모달 호출 버튼 */}
                            {actionMode === 'edit' && (
                              <td className="px-3 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setModalTargetTx(tx);
                                    setModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#1b4d5c] hover:text-white text-slate-600 transition-colors cursor-pointer"
                                  title="계좌·외화·태그 등 상세 수정"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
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

      {/* 거래 입력 / 상세 수정 팝업 모달 */}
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
            setModalOpen(false);
            setModalTargetTx(null);
            setToastMsg(
              modalTargetTx ? '거래 상세 정보가 수정되었습니다.' : '새 거래가 등록되었습니다.'
            );
            fetchTransactions();
          }}
        />
      )}
    </main>
  );
}