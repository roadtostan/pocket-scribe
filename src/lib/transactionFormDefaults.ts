export type LastUsedTransactionDefaults = {
  accountId?: string;
  memberId?: string;
  categoryIds?: Partial<Record<'income' | 'expense', string>>;
};

const storageKey = (bookId: string) => `pocket-scribe:last-used:${bookId}`;

const readCategoryIds = (
  value: unknown,
): Partial<Record<'income' | 'expense', string>> => {
  if (!value || typeof value !== 'object') return {};

  const raw = value as Record<string, unknown>;
  const categoryIds: Partial<Record<'income' | 'expense', string>> = {};
  if (typeof raw.income === 'string') categoryIds.income = raw.income;
  if (typeof raw.expense === 'string') categoryIds.expense = raw.expense;
  return categoryIds;
};

export const loadLastUsedDefaults = (bookId: string): LastUsedTransactionDefaults => {
  try {
    const raw = localStorage.getItem(storageKey(bookId));
    if (!raw) return {};

    const parsed = JSON.parse(raw) as LastUsedTransactionDefaults;

    return {
      accountId: typeof parsed.accountId === 'string' ? parsed.accountId : undefined,
      memberId: typeof parsed.memberId === 'string' ? parsed.memberId : undefined,
      categoryIds: readCategoryIds(parsed.categoryIds),
    };
  } catch {
    return {};
  }
};

export const saveLastUsedDefaults = (
  bookId: string,
  defaults: LastUsedTransactionDefaults
) => {
  try {
    const current = loadLastUsedDefaults(bookId);
    const next: LastUsedTransactionDefaults = { ...current, ...defaults };

    // Merge per-type categories so saving an expense default does not erase the
    // income default (and a transfer submit does not erase either of them).
    if (defaults.categoryIds || current.categoryIds) {
      next.categoryIds = { ...current.categoryIds, ...defaults.categoryIds };
    }

    localStorage.setItem(storageKey(bookId), JSON.stringify(next));
  } catch {
    // localStorage can be unavailable (private mode, quota); defaults are optional.
  }
};
