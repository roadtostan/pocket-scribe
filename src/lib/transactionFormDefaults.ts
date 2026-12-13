export type LastUsedTransactionDefaults = {
  accountId?: string;
  memberId?: string;
};

const storageKey = (bookId: string) => `pocket-scribe:last-used:${bookId}`;

export const loadLastUsedDefaults = (bookId: string): LastUsedTransactionDefaults => {
  try {
    const raw = localStorage.getItem(storageKey(bookId));
    if (!raw) return {};

    const parsed = JSON.parse(raw) as LastUsedTransactionDefaults;

    return {
      accountId: typeof parsed.accountId === 'string' ? parsed.accountId : undefined,
      memberId: typeof parsed.memberId === 'string' ? parsed.memberId : undefined,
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
    localStorage.setItem(storageKey(bookId), JSON.stringify(defaults));
  } catch {
    // localStorage can be unavailable (private mode, quota); defaults are optional.
  }
};
