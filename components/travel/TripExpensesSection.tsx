'use client';

import { useState, useMemo } from 'react';
import {
  Plus,
  Receipt,
  Pencil,
  Trash2,
  Save,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type TripSummaryItem,
  type TripSpotItem,
  type TripExpenseItem,
  type ExpenseCategory,
  type PaymentMethod,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_META,
  PAYMENT_METHODS,
  COMMON_CURRENCIES,
  formatKrw,
  makeSafeDeletedAt,
} from '@/lib/travelTypes';

type Props = {
  trip: TripSummaryItem;
  spots: TripSpotItem[];
  expenses: TripExpenseItem[];
  onChanged: (msg: string) => void;
};

export default function TripExpensesSection({
  trip,
  spots,
  expenses,
  onChanged,
}: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TripExpenseItem | null>(
    null
  );

  const spotNameMap = useMemo(
    () => new Map(spots.map((s) => [s.id, s.name])),
    [spots]
  );

  // 총합 · 사전결제 합계 · 카테고리별 집계 · 일자별 집계
  const stats = useMemo(() => {
    let totalKrw = 0;
    let preTripKrw = 0;
    const catMap = new Map<ExpenseCategory, number>();
    const dailyMap = new Map<
      string,
      { total: number; count: number; isPreTrip: boolean }
    >();

    expenses.forEach((ex) => {
      totalKrw += ex.amount_krw;
      const isPreTrip = ex.expense_date < trip.start_date;
      if (isPreTrip) preTripKrw += ex.amount_krw;

      catMap.set(ex.category, (catMap.get(ex.category) || 0) + ex.amount_krw);

      const cur = dailyMap.get(ex.expense_date) || {
        total: 0,
        count: 0,
        isPreTrip,
      };
      cur.total += ex.amount_krw;
      cur.count += 1;
      dailyMap.set(ex.expense_date, cur);
    });

    const dailyAvgKrw = Math.round(totalKrw / Math.max(1, trip.days));

    const categoryRows = Array.from(catMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: totalKrw > 0 ? Math.round((amount / totalKrw) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const dailyRows = Array.from(dailyMap.entries())
      .map(([date, info]) => ({ date, ...info }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return { totalKrw, preTripKrw, dailyAvgKrw, categoryRows, dailyRows };
  }, [expenses, trip.start_date, trip.days]);

  return (
    <div className="space-y-4">
      {/* 상단 요약 + 지출 추가 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl bg-[#0f2942] text-white font-black">
            총 지출 {formatKrw(stats.totalKrw)}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-extrabold">
            일평균 {formatKrw(stats.dailyAvgKrw)}
          </span>
          {stats.preTripKrw > 0 && (
            <span className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold">
              사전 결제 {formatKrw(stats.preTripKrw)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0f2942] hover:bg-[#164e78] text-white text-xs font-extrabold shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> 지출 추가
        </button>
      </div>

      {/* 카테고리별 & 일자별 집계 2단 카드 */}
      {expenses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* 카테고리별 비중 */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-black text-slate-700">
              항목별 지출 비중
            </div>
            <div className="space-y-2">
              {stats.categoryRows.map((row) => {
                const meta = EXPENSE_CATEGORY_META[row.category];
                return (
                  <div key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-extrabold border ${meta.badgeClass}`}
                      >
                        {row.category}
                      </span>
                      <span className="font-mono font-bold text-slate-700">
                        {formatKrw(row.amount)} ({row.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${meta.barClass}`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 일자별 지출 합계 (사전 결제 구분) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-black text-slate-700">
              일자별 지출 합계 ({stats.dailyRows.length}일)
            </div>
            <div className="max-h-[180px] overflow-y-auto divide-y divide-slate-100 text-xs">
              {stats.dailyRows.map((d) => (
                <div
                  key={d.date}
                  className="py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-700">
                      {d.date}
                    </span>
                    {d.isPreTrip && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">
                        사전결제
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400">
                      ({d.count}건)
                    </span>
                  </div>
                  <span className="font-mono font-extrabold text-[#0f2942]">
                    {formatKrw(d.total)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 지출 상세 테이블 */}
      {expenses.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl py-12 text-center space-y-2">
          <Receipt className="w-7 h-7 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-400">
            아직 등록된 여행 지출 내역이 없습니다.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-extrabold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 첫 지출 기록하기
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[640px]">
              <thead>
                <tr className="bg-[#f0f6fc] text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-3 text-center font-extrabold w-28">
                    지출일
                  </th>
                  <th className="py-2.5 px-2.5 text-center font-extrabold w-24">
                    항목
                  </th>
                  <th className="py-2.5 px-3 text-left font-extrabold">
                    지출 내역
                  </th>
                  <th className="py-2.5 px-3 text-right font-extrabold w-36">
                    금액 (KRW)
                  </th>
                  <th className="py-2.5 px-2.5 text-center font-extrabold w-20">
                    결제
                  </th>
                  <th className="py-2.5 px-2 text-center font-extrabold w-12">
                    편집
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((ex) => {
                  const isPre = ex.expense_date < trip.start_date;
                  const linkedSpotName = ex.spot_id
                    ? spotNameMap.get(ex.spot_id)
                    : null;

                  return (
                    <tr key={ex.id} className="hover:bg-sky-50/40">
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-600 whitespace-nowrap">
                        <div>{ex.expense_date}</div>
                        {isPre && (
                          <span className="font-sans text-[9px] font-extrabold text-indigo-600">
                            사전결제
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            EXPENSE_CATEGORY_META[ex.category].badgeClass
                          }`}
                        >
                          {ex.category}
                        </span>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="font-extrabold text-slate-900">
                          {ex.title}
                        </div>
                        {(linkedSpotName || ex.memo?.trim()) && (
                          <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-1.5">
                            {linkedSpotName && (
                              <span className="text-[#0284c7] font-bold">
                                @{linkedSpotName}
                              </span>
                            )}
                            {ex.memo?.trim() && <span>{ex.memo}</span>}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        <div className="font-black text-[#0f2942]">
                          {formatKrw(ex.amount_krw)}
                        </div>
                        {ex.currency !== 'KRW' && ex.original_amount !== null && (
                          <div className="text-[10px] font-bold text-slate-400">
                            {ex.original_amount.toLocaleString('ko-KR')}{' '}
                            {ex.currency}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 text-center text-slate-500 font-bold whitespace-nowrap">
                        {ex.payment_method || '-'}
                      </td>

                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(ex);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#0f2942] hover:bg-[#0f2942] hover:text-white text-slate-500 cursor-pointer transition-colors"
                          title="지출 편집"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 지출 추가 / 편집 서브 모달 */}
      {formOpen && (
        <ExpenseFormModal
          trip={trip}
          spots={spots}
          initialExpense={editingExpense}
          onClose={() => {
            setFormOpen(false);
            setEditingExpense(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingExpense(null);
            onChanged(msg);
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 여행 지출 UPSERT / 삭제 모달
 * ========================================================= */
function ExpenseFormModal({
  trip,
  spots,
  initialExpense,
  onClose,
  onSaved,
}: {
  trip: TripSummaryItem;
  spots: TripSpotItem[];
  initialExpense: TripExpenseItem | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(initialExpense);

  const [expenseDate, setExpenseDate] = useState(
    initialExpense?.expense_date || trip.start_date
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    initialExpense?.category || '식비'
  );
  const [title, setTitle] = useState(initialExpense?.title || '');
  const [amountKrw, setAmountKrw] = useState(
    initialExpense ? String(initialExpense.amount_krw) : ''
  );
  const [currency, setCurrency] = useState(initialExpense?.currency || 'KRW');
  const [originalAmount, setOriginalAmount] = useState(
    initialExpense?.original_amount !== null &&
      initialExpense?.original_amount !== undefined
      ? String(initialExpense.original_amount)
      : ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(
    initialExpense?.payment_method || '카드'
  );
  const [spotId, setSpotId] = useState(initialExpense?.spot_id || '');
  const [memo, setMemo] = useState(initialExpense?.memo || '');

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('지출 내역을 입력하세요.');
    if (!expenseDate) return setErrorMsg('지출일을 선택하세요.');

    const parsedKrw = parseInt(amountKrw.replace(/,/g, ''), 10);
    if (Number.isNaN(parsedKrw) || parsedKrw < 0) {
      return setErrorMsg('원화 기준 금액(KRW)을 0 이상으로 입력하세요.');
    }

    const cleanCurrency = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(cleanCurrency)) {
      return setErrorMsg('통화 코드는 영문 대문자 3자리여야 합니다. (예: KRW, JPY, USD)');
    }

    const parsedOrig =
      cleanCurrency !== 'KRW' && originalAmount.trim() !== ''
        ? Number(originalAmount)
        : null;
    if (parsedOrig !== null && (Number.isNaN(parsedOrig) || parsedOrig < 0)) {
      return setErrorMsg('현지 통화 결제액은 0 이상의 숫자로 입력하세요.');
    }

    const payload = {
      trip_id: trip.id,
      spot_id: spotId || null,
      expense_date: expenseDate,
      category,
      title: trimmedTitle,
      amount_krw: parsedKrw,
      currency: cleanCurrency,
      original_amount: parsedOrig,
      payment_method: paymentMethod || null,
      memo: memo.trim() || null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('trip_expenses')
          .update(payload)
          .eq('id', initialExpense!.id)
      : await supabase.from('trip_expenses').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`지출 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit ? `"${trimmedTitle}" 지출이 수정되었습니다.` : `"${trimmedTitle}" 지출이 등록되었습니다.`
    );
  };

  const handleDelete = async () => {
    if (!initialExpense) return;
    if (!window.confirm(`"${initialExpense.title}" 지출 내역을 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    const { error } = await supabase
      .from('trip_expenses')
      .update({ deleted_at: makeSafeDeletedAt(initialExpense.created_at) })
      .eq('id', initialExpense.id);
    setIsDeleting(false);

    if (error) {
      setErrorMsg(`지출 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialExpense.title}" 지출이 삭제되었습니다.`);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="bg-[#0f2942] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <h3 className="text-sm sm:text-base font-extrabold">
            {isEdit ? '여행 지출 편집' : '여행 지출 추가'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-3.5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-5">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                지출일 (사전결제 가능) *
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                지출 항목 *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full border border-slate-300 rounded-xl px-2 py-2 text-xs font-bold bg-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                결제 수단
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod | '')
                }
                className="w-full border border-slate-300 rounded-xl px-2 py-2 text-xs font-bold bg-white"
              >
                <option value="">미지정</option>
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-12">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                지출 내역 (title) *
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 왕복 항공권, 이치란 라멘, 패스권"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold focus:border-[#0284c7] outline-none"
              />
            </div>

            {/* 금액 (KRW) + 외화 선택 */}
            <div className="col-span-5">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                원화 금액 (KRW) *
              </label>
              <input
                type="number"
                min={0}
                value={amountKrw}
                onChange={(e) => setAmountKrw(e.target.value)}
                placeholder="예: 350000"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-black"
              />
            </div>

            <div className="col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                결제 통화
              </label>
              <input
                type="text"
                list="trip-currency-list"
                maxLength={3}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono font-extrabold text-center uppercase"
              />
              <datalist id="trip-currency-list">
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                현지 금액 (외화 시)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                disabled={currency.trim().toUpperCase() === 'KRW'}
                value={currency.trim().toUpperCase() === 'KRW' ? '' : originalAmount}
                onChange={(e) => setOriginalAmount(e.target.value)}
                placeholder="예: 1200"
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono disabled:bg-slate-100"
              />
            </div>

            {/* 방문 스팟 연결 */}
            <div className="col-span-12">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                연결할 방문 스팟 (선택)
              </label>
              <select
                value={spotId}
                onChange={(e) => setSpotId(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-semibold bg-white"
              >
                <option value="">연결 안 함</option>
                {spots.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.visit_date}] ({s.spot_type}) {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              메모 (정산 · 더치페이 · 환율)
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="예: 100엔=910원 기준, 2인 더치페이"
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-extrabold text-white bg-[#0f2942] hover:bg-[#164e78] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}