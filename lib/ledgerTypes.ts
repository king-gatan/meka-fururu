export type TxType = 'EXPENSE' | 'INCOME' | 'TRANSFER' | 'REFUND' | 'ADJUSTMENT';

export type SourceTable =
  | 'boardgame_collection'
  | 'restaurant_log'
  | 'gatan_plan_expenses'
  | 'game';

export type LedgerAccount = {
  id: string;
  name: string;
  account_group: 'ASSET' | 'DEBT';
  account_type: string;
  institution: string | null;
  currency: string;
  is_active: boolean;
  sort_order: number;
};

export type LedgerCategory = {
  id: string;
  parent_id: string | null;
  tx_type: 'EXPENSE' | 'INCOME';
  name: string;
  category_nature: 'FIXED' | 'VARIABLE' | 'IRREGULAR' | null;
  sort_order: number;
  is_active: boolean;
};

export type LedgerTransaction = {
  id: string;
  tx_date: string;
  settled_date: string | null;
  tx_type: TxType;
  amount: number;
  currency: string;
  original_amount: number | null;
  exchange_rate: number | null;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  merchant: string | null;
  title: string;
  installment_months: number;
  installment_seq: number | null;
  parent_tx_id: string | null;
  group_id: string | null;
  is_tax_deductible: boolean;
  tags: string[];
  source_table: SourceTable | null;
  source_id: string | null;
  extra_meta: Record<string, unknown>;
  memo: string | null;
};

export const TX_TYPE_META: Record<
  TxType,
  { label: string; badgeClass: string; sign: string }
> = {
  EXPENSE: {
    label: '지출',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    sign: '-',
  },
  INCOME: {
    label: '수입',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    sign: '+',
  },
  TRANSFER: {
    label: '이체',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    sign: '↔',
  },
  REFUND: {
    label: '환불/정산',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    sign: '+',
  },
  ADJUSTMENT: {
    label: '잔액보정',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    sign: '±',
  },
};

export const SOURCE_TABLE_OPTIONS: Array<{ value: SourceTable; label: string }> = [
  { value: 'boardgame_collection', label: '보드게임 컬렉션 (boardgame_collection)' },
  { value: 'restaurant_log', label: '식당 방문 기록 (restaurant_log)' },
  { value: 'gatan_plan_expenses', label: '모임 정산 내역 (gatan_plan_expenses)' },
  { value: 'game', label: 'PC/콘솔 게임 (game)' },
];

export function formatCategoryPath(
  categoryId: string | null,
  categoryMap: Map<string, LedgerCategory>
): string {
  if (!categoryId) return '-';
  const cat = categoryMap.get(categoryId);
  if (!cat) return '-';
  if (cat.parent_id) {
    const parent = categoryMap.get(cat.parent_id);
    if (parent) return `${parent.name} > ${cat.name}`;
  }
  return cat.name;
}

export function getMonthDateRange(year: number, month: number) {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function getYearDateRange(year: number) {
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}