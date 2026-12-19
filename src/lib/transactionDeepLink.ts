/** Query-param contract for `/add-transaction` deep links and duplicate flows. */

export type TransactionInitialValues = {
  type?: 'expense' | 'income' | 'transfer';
  date?: string;
  amount?: string;
  accountId?: string;
  toAccountId?: string;
  categoryId?: string;
  memberId?: string;
  description?: string;
  tripId?: string;
  tripItemId?: string | null;
};

const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function buildTransactionPath(values: TransactionInitialValues = {}): string {
  const params = new URLSearchParams();
  const add = (key: string, value: string | null | undefined) => {
    if (value) params.set(key, value);
  };

  add('type', values.type);
  add('date', values.date);
  add('amount', values.amount);
  add('accountId', values.accountId);
  add('toAccountId', values.toAccountId);
  add('categoryId', values.categoryId);
  add('memberId', values.memberId);
  add('description', values.description);
  add('tripId', values.tripId);
  add('tripItemId', values.tripItemId);

  const query = params.toString();
  return query ? `/add-transaction?${query}` : '/add-transaction';
}

export function parseTransactionParams(params: URLSearchParams): TransactionInitialValues {
  const type = params.get('type');
  const date = params.get('date');

  return {
    type: TRANSACTION_TYPES.includes(type as (typeof TRANSACTION_TYPES)[number])
      ? (type as TransactionInitialValues['type'])
      : undefined,
    date: date && DATE_PATTERN.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined,
    amount: params.get('amount')?.replace(/\D/g, '') || undefined,
    accountId: params.get('accountId') || undefined,
    toAccountId: params.get('toAccountId') || undefined,
    categoryId: params.get('categoryId') || undefined,
    memberId: params.get('memberId') || undefined,
    description: params.get('description') || undefined,
    tripId: params.get('tripId') || undefined,
    tripItemId: params.get('tripItemId') || undefined,
  };
}
