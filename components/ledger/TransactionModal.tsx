'use client';

import { useState, useMemo } from 'react';
import { X, Plus, Minus, Sparkles, Loader2, AlertCircle, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type LedgerAccount,
  type LedgerCategory,
  type LedgerTransaction,
  type TxType,
  type SourceTable,
  TX_TYPE_META,
  SOURCE_TABLE_OPTIONS,
  formatCategoryPath,
} from '@/lib/ledgerTypes';

type Props = {
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  defaultDate: string;
  initialTx?: LedgerTransaction | null;
  onClose: () => void;
  onSaved: () => void;
  onDeleted?: () => void;
};

export default function TransactionModal({
  accounts,
  categories,
  defaultDate,
  initialTx,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const isEdit = Boolean(initialTx);

  // 기본 필드 상태
  const [txDate, setTxDate] = useState(initialTx?.tx_date || defaultDate);
  const [txType, setTxType] = useState<TxType>(initialTx?.tx_type || 'EXPENSE');
  const [amount, setAmount] = useState(initialTx ? String(initialTx.amount) : '');
  const [accountId, setAccountId] = useState(
    initialTx?.account_id || accounts.find((a) => a.is_active)?.id || accounts[0]?.id || ''
  );
  const [toAccountId, setToAccountId] = useState(initialTx?.to_account_id || '');
  const [categoryId, setCategoryId] = useState(initialTx?.category_id || '');
  const [merchant, setMerchant] = useState(initialTx?.merchant || '');
  const [title, setTitle] = useState(initialTx?.title || '');
  const [tagsText, setTagsText] = useState((initialTx?.tags || []).join(', '));
  const [memo, setMemo] = useState(initialTx?.memo || '');

  // 확장(+) 선택 필드 상태
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      initialTx &&
        (initialTx.group_id ||
          initialTx.source_table ||
          initialTx.currency !== 'KRW' ||
          initialTx.settled_date ||
          initialTx.installment_months > 1 ||
          initialTx.parent_tx_id)
    )
  );
  const [settledDate, setSettledDate] = useState(initialTx?.settled_date || '');
  const [installmentMonths, setInstallmentMonths] = useState(
    String(initialTx?.installment_months ?? 1)
  );
  const [installmentSeq, setInstallmentSeq] = useState(
    initialTx?.installment_seq ? String(initialTx.installment_seq) : ''
  );
  const [parentTxId, setParentTxId] = useState(initialTx?.parent_tx_id || '');
  const [groupId, setGroupId] = useState(initialTx?.group_id || '');
  const [isTaxDeductible, setIsTaxDeductible] = useState(
    initialTx?.is_tax_deductible ?? true
  );
  const [sourceTable, setSourceTable] = useState<string>(initialTx?.source_table || '');
  const [sourceId, setSourceId] = useState(initialTx?.source_id || '');
  const [currency, setCurrency] = useState((initialTx?.currency || 'KRW').trim());
  const [originalAmount, setOriginalAmount] = useState(
    initialTx?.original_amount != null ? String(initialTx.original_amount) : ''
  );
  const [exchangeRate, setExchangeRate] = useState(
    initialTx?.exchange_rate != null ? String(initialTx.exchange_rate) : ''
  );
  const [extraMetaText, setExtraMetaText] = useState(
    initialTx?.extra_meta && Object.keys(initialTx.extra_meta).length > 0
      ? JSON.stringify(initialTx.extra_meta, null, 2)
      : ''
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const categoryMap = useMemo(() => {
    const m = new Map<string, LedgerCategory>();
    categories.forEach((c) => m.set(c.id, c));
    return m;
  }, [categories]);

  // 거래 타입에 맞는 카테고리 목록 필터링
  const filteredCategories = useMemo(() => {
    if (txType === 'TRANSFER') return [];
    return categories
      .filter((c) => {
        if (!c.is_active && c.id !== categoryId) return false;
        if (txType === 'EXPENSE' || txType === 'REFUND') return c.tx_type === 'EXPENSE';
        if (txType === 'INCOME') return c.tx_type === 'INCOME';
        return true; // ADJUSTMENT는 전체 허용
      })
      .sort((a, b) =>
        formatCategoryPath(a.id, categoryMap).localeCompare(
          formatCategoryPath(b.id, categoryMap),
          'ko'
        )
      );
  }, [categories, categoryMap, txType, categoryId]);

  const handleTxTypeChange = (nextType: TxType) => {
    setTxType(nextType);
    setErrorMsg('');
    if (nextType === 'TRANSFER') {
      setCategoryId('');
    } else {
      setToAccountId('');
      // 기존 카테고리가 새 타입과 맞지 않으면 초기화
      if (categoryId) {
        const currentCat = categoryMap.get(categoryId);
        if (
          currentCat &&
          ((nextType === 'INCOME' && currentCat.tx_type !== 'INCOME') ||
            ((nextType === 'EXPENSE' || nextType === 'REFUND') &&
              currentCat.tx_type !== 'EXPENSE'))
        ) {
          setCategoryId('');
        }
      }
    }
  };

  const handleDelete = async () => {
    if (!isEdit || !initialTx) return;
    const confirmed = window.confirm(
      `[${initialTx.tx_date}] "${initialTx.title}" (${initialTx.amount.toLocaleString()}원) 내역을 삭제할까요?`
    );
    if (!confirmed) return;

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('ledger_transactions')
      .delete()
      .eq('id', initialTx.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    if (onDeleted) onDeleted();
    else onSaved();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // 1. DB 제약조건 사전 검증
    if (!txDate) return setErrorMsg('거래일(tx_date)을 입력하세요.');
    if (!title.trim()) return setErrorMsg('내용(title)을 입력하세요.');
    if (!accountId) return setErrorMsg('계좌(account_id)를 선택하세요.');

    const parsedAmount = parseInt(amount.replace(/,/g, ''), 10);
    if (Number.isNaN(parsedAmount)) return setErrorMsg('유효한 금액을 입력하세요.');
    if (txType === 'ADJUSTMENT' && parsedAmount === 0) {
      return setErrorMsg('잔액보정(ADJUSTMENT) 금액은 0이 될 수 없습니다.');
    }
    if (txType !== 'ADJUSTMENT' && parsedAmount <= 0) {
      return setErrorMsg('금액은 0보다 큰 양수여야 합니다.');
    }

    if (txType === 'TRANSFER') {
      if (!toAccountId) return setErrorMsg('이체(TRANSFER) 시 입금 계좌를 선택해야 합니다.');
      if (accountId === toAccountId) {
        return setErrorMsg('출금 계좌와 입금 계좌는 서로 달라야 합니다.');
      }
    }
    if ((txType === 'EXPENSE' || txType === 'INCOME') && !categoryId) {
      return setErrorMsg(`${TX_TYPE_META[txType].label} 거래는 카테고리가 필수입니다.`);
    }

    const cleanCurrency = (currency.trim() || 'KRW').toUpperCase();
    if (cleanCurrency.length !== 3) {
      return setErrorMsg('통화 코드는 3자리 영문(예: KRW, USD, JPY)이어야 합니다.');
    }
    const parsedOrigAmount = originalAmount.trim() ? Number(originalAmount) : null;
    if (cleanCurrency !== 'KRW' && (parsedOrigAmount === null || Number.isNaN(parsedOrigAmount))) {
      return setErrorMsg('외화 결제 시 원금액(original_amount)을 입력해야 합니다.');
    }

    const parsedInstMonths = Math.max(1, parseInt(installmentMonths, 10) || 1);
    const parsedInstSeq = installmentSeq.trim() ? parseInt(installmentSeq, 10) : null;
    if (parsedInstSeq !== null && (parsedInstSeq < 1 || parsedInstSeq > parsedInstMonths)) {
      return setErrorMsg('할부 회차는 1 이상 총 할부 개월수 이하여야 합니다.');
    }

    const hasSourceTable = Boolean(sourceTable.trim());
    const hasSourceId = Boolean(sourceId.trim());
    if (hasSourceTable !== hasSourceId) {
      return setErrorMsg(
        '외부 테이블 연동 시 source_table과 source_id를 모두 입력하거나 모두 비워야 합니다.'
      );
    }

    let parsedExtraMeta: Record<string, unknown> = {};
    if (extraMetaText.trim()) {
      try {
        parsedExtraMeta = JSON.parse(extraMetaText);
      } catch {
        return setErrorMsg('추가 메타(extra_meta)가 올바른 JSON 형식이 아닙니다.');
      }
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      tx_date: txDate,
      settled_date: settledDate || null,
      tx_type: txType,
      amount: parsedAmount,
      currency: cleanCurrency,
      original_amount: parsedOrigAmount,
      exchange_rate: exchangeRate.trim() ? Number(exchangeRate) : null,
      account_id: accountId,
      to_account_id: txType === 'TRANSFER' ? toAccountId : null,
      category_id: txType === 'TRANSFER' ? null : categoryId || null,
      merchant: merchant.trim() || null,
      title: title.trim(),
      installment_months: parsedInstMonths,
      installment_seq: parsedInstSeq,
      parent_tx_id: parentTxId.trim() || null,
      group_id: groupId.trim() || null,
      is_tax_deductible: isTaxDeductible,
      tags,
      source_table: hasSourceTable ? (sourceTable as SourceTable) : null,
      source_id: hasSourceId ? sourceId.trim() : null,
      extra_meta: parsedExtraMeta,
      memo: memo.trim() || null,
    };

    setIsSaving(true);
    const { error } =
      isEdit && initialTx
        ? await supabase.from('ledger_transactions').update(payload).eq('id', initialTx.id)
        : await supabase.from('ledger_transactions').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`저장 실패: ${error.message}`);
      return;
    }

    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-lg font-extrabold">
            {isEdit ? '가계부 거래 편집' : '가계부 거래 입력'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 폼 본문 */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 거래 타입 선택 버튼 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
              거래 타입 (tx_type) *
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {(Object.keys(TX_TYPE_META) as TxType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTxTypeChange(t)}
                  className={`py-2 text-xs font-extrabold rounded-lg border transition-all cursor-pointer ${
                    txType === t
                      ? 'bg-[#1b4d5c] text-white border-[#1b4d5c] shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {TX_TYPE_META[t].label}
                </button>
              ))}
            </div>
          </div>

          {/* 2열 기본 입력 필드 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                거래일 (tx_date) *
              </label>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                금액 원화 (amount) *
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={txType === 'ADJUSTMENT' ? '양수 또는 음수 입력' : '예: 12500'}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-right focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                {txType === 'TRANSFER' ? '출금 계좌 (account_id) *' : '계좌/카드 (account_id) *'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white focus:border-[#1b4d5c] outline-none"
              >
                <option value="">계좌 선택</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.account_type}){!acc.is_active ? ' [비활성]' : ''}
                  </option>
                ))}
              </select>
            </div>

            {txType === 'TRANSFER' ? (
              <div>
                <label className="block text-xs font-extrabold text-indigo-700 mb-1">
                  입금 계좌 (to_account_id) *
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  required
                  className="w-full border-2 border-indigo-300 rounded-lg px-3 py-2 text-sm font-semibold bg-indigo-50/40 focus:border-indigo-500 outline-none"
                >
                  <option value="">입금 계좌 선택</option>
                  {accounts
                    .filter((acc) => acc.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.account_type})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  카테고리 (category_id)
                  {txType === 'EXPENSE' || txType === 'INCOME' ? ' *' : ' (선택)'}
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required={txType === 'EXPENSE' || txType === 'INCOME'}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white focus:border-[#1b4d5c] outline-none"
                >
                  <option value="">카테고리 선택</option>
                  {filteredCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {formatCategoryPath(cat.id, categoryMap)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                거래처 (merchant)
              </label>
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="예: 쿠팡, 코리아보드게임즈"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                내용/적요 (title) *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 점심 식사, 보드게임 슬리브 구매"
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold focus:border-[#1b4d5c] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                태그 (tags, 쉼표 구분)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="예: 더치페이, 모임, 선물"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-[#1b4d5c] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                메모 (memo)
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="추가 메모"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-[#1b4d5c] outline-none"
              />
            </div>
          </div>

          {/* 확장(+) 선택 입력 영역 토글 */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-extrabold text-[#1b4d5c] hover:text-[#123742] bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-colors cursor-pointer"
            >
              {showAdvanced ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              선택 / 상세 항목 {showAdvanced ? '접기' : '펼치기'} (외화·할부·그룹·외부연동)
            </button>
          </div>

          {showAdvanced && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
              {/* 외화 정보 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    결제 통화 (currency)
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    placeholder="KRW"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    외화 원금액 (original_amount)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={originalAmount}
                    onChange={(e) => setOriginalAmount(e.target.value)}
                    placeholder="외화 결제 시 필수"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    적용 환율 (exchange_rate)
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(e.target.value)}
                    placeholder="예: 1420.5"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* 결제일 & 할부 & 공제 여부 */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    실제 결제일 (settled_date)
                  </label>
                  <input
                    type="date"
                    min="1900-01-01"
                    max="9999-12-31"
                    value={settledDate}
                    onChange={(e) => setSettledDate(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    할부 개월 (installment_months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={installmentMonths}
                    onChange={(e) => setInstallmentMonths(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    할부 회차 (installment_seq)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={installmentSeq}
                    onChange={(e) => setInstallmentSeq(e.target.value)}
                    placeholder="분할 기록 시"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTaxDeductible}
                    onChange={(e) => setIsTaxDeductible(e.target.checked)}
                    className="w-4 h-4 accent-[#1b4d5c]"
                  />
                  연말정산 공제 대상
                </label>
              </div>

              {/* 그룹 키 & 부모 거래 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    분할 영수증 그룹 키 (group_id)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={groupId}
                      onChange={(e) => setGroupId(e.target.value)}
                      placeholder="UUID"
                      className="flex-1 border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setGroupId(crypto.randomUUID())}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" /> 생성
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    원본 거래 ID (parent_tx_id)
                  </label>
                  <input
                    type="text"
                    value={parentTxId}
                    onChange={(e) => setParentTxId(e.target.value)}
                    placeholder="환불/할부 원본 거래 UUID"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              {/* 외부 DB 테이블 연동 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    연동 테이블 (source_table)
                  </label>
                  <select
                    value={sourceTable}
                    onChange={(e) => setSourceTable(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <option value="">연동 안 함</option>
                    {SOURCE_TABLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    연동 레코드 ID (source_id)
                  </label>
                  <input
                    type="text"
                    value={sourceId}
                    onChange={(e) => setSourceId(e.target.value)}
                    placeholder="연동 테이블 행 UUID"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              {/* extra_meta JSON */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  추가 메타 JSON (extra_meta)
                </label>
                <textarea
                  rows={2}
                  value={extraMetaText}
                  onChange={(e) => setExtraMetaText(e.target.value)}
                  placeholder='{"receipt_url": "..."}'
                  className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
          )}

          {/* 하단 버튼 (편집 모드 좌측 하단에 삭제 버튼 배치) */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 rounded-xl cursor-pointer transition-colors"
                >
                  {isDeleting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving || isDeleting}
                className="px-4 py-2 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="flex items-center gap-1.5 px-5 py-2 text-sm font-bold text-white bg-[#1b4d5c] hover:bg-[#133844] disabled:opacity-50 rounded-xl cursor-pointer shadow-sm"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {isEdit ? '수정 저장' : '거래 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}