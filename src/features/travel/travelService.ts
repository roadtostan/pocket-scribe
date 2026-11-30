import { supabase } from '@/integrations/supabase/client';
import type {
  AvailableExpense,
  LinkedExpense,
  Trip,
  TripBooking,
  TripBookingItem,
  TripDay,
  TripItem,
  TripPreparation,
  TripTransactionLink,
  TripWorkspaceData,
} from './types';

const throwIfError = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export async function loadTripWorkspace(tripId: string, userId: string): Promise<TripWorkspaceData> {
  const { data: tripData, error: tripError } = await supabase
    .from('trips')
    .select('*')
    .eq('id', tripId)
    .single();
  throwIfError(tripError);
  if (!tripData || tripData.user_id !== userId) throw new Error('Trip not found.');
  const trip = tripData as Trip;

  const [daysResult, bookingsResult, preparationsResult, linksResult, booksResult] = await Promise.all([
    supabase.from('trip_days').select('*').eq('trip_id', tripId).order('date'),
    supabase.from('trip_bookings').select('*').eq('trip_id', tripId).order('booking_date'),
    supabase.from('trip_preparations').select('*').eq('trip_id', tripId).order('sort_order'),
    supabase.from('trip_transactions').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
    supabase.from('books').select('id').eq('user_id', userId),
  ]);
  throwIfError(daysResult.error);
  throwIfError(bookingsResult.error);
  throwIfError(preparationsResult.error);
  throwIfError(linksResult.error);
  throwIfError(booksResult.error);

  const days = (daysResult.data ?? []) as TripDay[];
  const bookings = (bookingsResult.data ?? []) as TripBooking[];
  const preparations = (preparationsResult.data ?? []) as TripPreparation[];
  const links = (linksResult.data ?? []) as TripTransactionLink[];
  const ownedBookIds = (booksResult.data ?? []).map((book) => book.id);
  const dayIds = days.map((day) => day.id);
  const items: TripItem[] = [];
  const bookingItems: TripBookingItem[] = [];

  if (dayIds.length) {
    const { data, error } = await supabase.from('trip_items').select('*').in('trip_day_id', dayIds).order('sort_order');
    throwIfError(error);
    items.push(...((data ?? []) as TripItem[]));
  }

  const bookingIds = bookings.map((booking) => booking.id);
  if (bookingIds.length) {
    const { data, error } = await supabase.from('trip_booking_items').select('*').in('booking_id', bookingIds);
    throwIfError(error);
    bookingItems.push(...((data ?? []) as TripBookingItem[]));
  }

  const linkedTransactionIds = [...new Set(links.map((link) => link.transaction_id))];
  const linkedRows: Array<{
    id: string;
    amount: number;
    type: string;
    category_id: string;
    date: string;
    description: string | null;
    book_id: string;
  }> = [];
  if (linkedTransactionIds.length && ownedBookIds.length) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, amount, type, category_id, date, description, book_id')
      .in('id', linkedTransactionIds)
      .in('book_id', ownedBookIds)
      .eq('type', 'expense');
    throwIfError(error);
    linkedRows.push(...(data ?? []));
  }

  const categoryIds = [...new Set(linkedRows.map((row) => row.category_id))];
  const categoryNames = new Map<string, string>();
  if (categoryIds.length) {
    const { data, error } = await supabase.from('categories').select('id, name').in('id', categoryIds);
    throwIfError(error);
    for (const category of data ?? []) categoryNames.set(category.id, category.name);
  }

  const linkedById = new Map(linkedRows.map((row) => [row.id, row]));
  const expenses: LinkedExpense[] = links.flatMap((link) => {
    const expense = linkedById.get(link.transaction_id);
    if (!expense || expense.type !== 'expense') return [];
    return [{
      ...link,
      amount: Number(expense.amount),
      date: expense.date,
      description: expense.description ?? '',
      category_id: expense.category_id,
      category_name: categoryNames.get(expense.category_id) ?? 'Expense',
    }];
  });

  return { trip, days, items, bookings, bookingItems, preparations, links, expenses, ownedBookIds };
}

export async function loadAvailableExpenses(userId: string): Promise<AvailableExpense[]> {
  const { data: books, error: booksError } = await supabase.from('books').select('id').eq('user_id', userId);
  throwIfError(booksError);
  const bookIds = (books ?? []).map((book) => book.id);
  if (!bookIds.length) return [];

  const rows: Array<{ id: string; amount: number; category_id: string; date: string; description: string | null }> = [];
  let start = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, amount, category_id, date, description')
      .in('book_id', bookIds)
      .eq('type', 'expense')
      .order('date', { ascending: false })
      .range(start, start + pageSize - 1);
    throwIfError(error);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
    start += pageSize;
  }

  const { data: links, error: linksError } = await supabase.from('trip_transactions').select('transaction_id');
  throwIfError(linksError);
  const alreadyLinked = new Set((links ?? []).map((link) => link.transaction_id));
  const availableRows = rows.filter((row) => !alreadyLinked.has(row.id));
  const categoryIds = [...new Set(availableRows.map((row) => row.category_id))];
  const categoryNames = new Map<string, string>();
  if (categoryIds.length) {
    const { data, error } = await supabase.from('categories').select('id, name').in('id', categoryIds);
    throwIfError(error);
    for (const category of data ?? []) categoryNames.set(category.id, category.name);
  }

  return availableRows.map((row) => ({
    id: row.id,
    amount: Number(row.amount),
    date: row.date,
    description: row.description ?? '',
    category_id: row.category_id,
    category_name: categoryNames.get(row.category_id) ?? 'Expense',
  }));
}

export async function getOrCreateTripDay(tripId: string, date: string, days: TripDay[]): Promise<TripDay> {
  const existing = days.find((day) => day.date === date);
  if (existing) return existing;
  const { data, error } = await supabase
    .from('trip_days')
    .upsert({ trip_id: tripId, date }, { onConflict: 'trip_id,date' })
    .select('*')
    .single();
  throwIfError(error);
  if (!data) throw new Error('Could not create the itinerary day.');
  return data as TripDay;
}