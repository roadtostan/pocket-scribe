import { supabase } from '@/integrations/supabase/client';
import type {
  AvailableExpense,
  LinkedExpense,
  Trip,
  TripBooking,
  TripBookingItem,
  TripDay,
  TripDestination,
  TripItem,
  TripPreparation,
  TripSaveValues,
  TripTransactionLink,
  TripWorkspaceData,
  SuggestedTrip,
  SuggestedTripItem,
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

  const [daysResult, bookingsResult, preparationsResult, linksResult, booksResult, destinationsResult] = await Promise.all([
    supabase.from('trip_days').select('*').eq('trip_id', tripId).order('date'),
    supabase.from('trip_bookings').select('*').eq('trip_id', tripId).order('booking_date'),
    supabase.from('trip_preparations').select('*').eq('trip_id', tripId).order('sort_order'),
    supabase.from('trip_transactions').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
    supabase.from('books').select('id').eq('user_id', userId),
    supabase.from('trip_destinations').select('*').eq('trip_id', tripId).order('start_date').order('sort_order'),
  ]);
  throwIfError(daysResult.error);
  throwIfError(bookingsResult.error);
  throwIfError(preparationsResult.error);
  throwIfError(linksResult.error);
  throwIfError(booksResult.error);
  throwIfError(destinationsResult.error);

  const destinations = (destinationsResult.data ?? []) as TripDestination[];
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

  return { trip, destinations, days, items, bookings, bookingItems, preparations, links, expenses, ownedBookIds };
}

export async function loadTripDestinations(tripId: string): Promise<TripDestination[]> {
  const { data, error } = await supabase
    .from('trip_destinations')
    .select('*')
    .eq('trip_id', tripId)
    .order('start_date')
    .order('sort_order');
  throwIfError(error);
  return (data ?? []) as TripDestination[];
}

export async function loadDestinationsForTrips(tripIds: string[]): Promise<Map<string, TripDestination[]>> {
  const grouped = new Map<string, TripDestination[]>();
  if (!tripIds.length) return grouped;
  const { data, error } = await supabase
    .from('trip_destinations')
    .select('*')
    .in('trip_id', tripIds)
    .order('start_date')
    .order('sort_order');
  throwIfError(error);
  for (const destination of (data ?? []) as TripDestination[]) {
    grouped.set(destination.trip_id, [...(grouped.get(destination.trip_id) ?? []), destination]);
  }
  return grouped;
}

export async function saveTripWithDestinations({
  tripId,
  userId,
  values,
}: {
  tripId?: string;
  userId: string;
  values: TripSaveValues;
}): Promise<Trip> {
  const destinations = values.destinations
    .map((destination) => ({ ...destination, name: destination.name.trim() }))
    .filter((destination) => destination.name);
  if (!destinations.length) throw new Error('Add at least one destination.');

  const sortedDestinations = [...destinations].sort((a, b) =>
    a.start_date.localeCompare(b.start_date) || a.end_date.localeCompare(b.end_date) || a.name.localeCompare(b.name));
  const tripPayload = {
    name: values.name.trim(),
    destination: sortedDestinations.map((destination) => destination.name).join(' → '),
    start_date: values.start_date,
    end_date: values.end_date,
    description: values.description.trim(),
    budget: values.budget,
  };

  let trip: Trip;
  let created = false;
  let previousDates: { start_date: string; end_date: string } | null = null;
  let existingDestinations: TripDestination[] = [];
  if (tripId) {
    const [tripResult, destinationResult] = await Promise.all([
      supabase.from('trips').select('start_date, end_date').eq('id', tripId).single(),
      supabase.from('trip_destinations').select('*').eq('trip_id', tripId),
    ]);
    throwIfError(tripResult.error);
    throwIfError(destinationResult.error);
    if (!tripResult.data) throw new Error('Could not find this trip.');
    previousDates = tripResult.data;
    existingDestinations = (destinationResult.data ?? []) as TripDestination[];

    const allStarts = [values.start_date, ...existingDestinations.map((destination) => destination.start_date), ...sortedDestinations.map((destination) => destination.start_date)];
    const allEnds = [values.end_date, ...existingDestinations.map((destination) => destination.end_date), ...sortedDestinations.map((destination) => destination.end_date)];
    const unionStart = allStarts.reduce((earliest, date) => date < earliest ? date : earliest, values.start_date);
    const unionEnd = allEnds.reduce((latest, date) => date > latest ? date : latest, values.end_date);

    const { data, error } = await supabase
      .from('trips')
      .update({ ...tripPayload, start_date: unionStart, end_date: unionEnd })
      .eq('id', tripId)
      .select('*')
      .single();
    throwIfError(error);
    if (!data) throw new Error('Could not update this trip.');
    trip = data as Trip;
  } else {
    const { data, error } = await supabase.from('trips').insert({ ...tripPayload, user_id: userId }).select('*').single();
    throwIfError(error);
    if (!data) throw new Error('Could not create this trip.');
    trip = data as Trip;
    created = true;
  }

  try {
    const keptIds = new Set(sortedDestinations.flatMap((destination) => destination.id ? [destination.id] : []));
    const removedIds = existingDestinations
      .map((destination) => destination.id)
      .filter((id) => !keptIds.has(id));
    if (removedIds.length) {
      const { error } = await supabase.from('trip_destinations').delete().in('id', removedIds);
      throwIfError(error);
    }

    const existingRows = sortedDestinations.flatMap((destination, index) =>
      destination.id
        ? [{
            id: destination.id,
            trip_id: trip.id,
            name: destination.name,
            start_date: destination.start_date,
            end_date: destination.end_date,
            sort_order: index,
          }]
        : []);

    const newRows = sortedDestinations.flatMap((destination, index) =>
      destination.id
        ? []
        : [{
            trip_id: trip.id,
            name: destination.name,
            start_date: destination.start_date,
            end_date: destination.end_date,
            sort_order: index,
          }]);

    // Update and insert separately so new rows let Postgres generate their uuid.
    // Sending a mixed upsert makes PostgREST include `id: null` for new rows,
    // which violates the primary key constraint.
    if (existingRows.length) {
      const { error } = await supabase.from('trip_destinations').upsert(existingRows, { onConflict: 'id' });
      throwIfError(error);
    }
    if (newRows.length) {
      const { error } = await supabase.from('trip_destinations').insert(newRows);
      throwIfError(error);
    }

    if (trip.start_date !== values.start_date || trip.end_date !== values.end_date) {
      const { data, error: finalDateError } = await supabase
        .from('trips')
        .update({ start_date: values.start_date, end_date: values.end_date })
        .eq('id', trip.id)
        .select('*')
        .single();
      throwIfError(finalDateError);
      if (!data) throw new Error('Could not update the trip dates.');
      trip = data as Trip;
    }
  } catch (error) {
    if (created) {
      await supabase.from('trips').delete().eq('id', trip.id);
    } else if (previousDates) {
      await supabase.from('trips').update(previousDates).eq('id', trip.id);
    }
    throw error;
  }

  return trip;
}

export async function unlinkTripExpense(linkId: string) {
  const { error } = await supabase.from('trip_transactions').delete().eq('id', linkId);
  throwIfError(error);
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

export async function findTripsForDate(userId: string, date: string): Promise<SuggestedTrip[]> {
  const { data, error } = await supabase
    .from('trips')
    .select('id, name, destination, start_date, end_date')
    .eq('user_id', userId)
    .is('archived_at', null)
    .lte('start_date', date)
    .gte('end_date', date)
    .order('start_date');
  throwIfError(error);
  return (data ?? []) as SuggestedTrip[];
}

export async function loadTripItemsForDate(tripId: string, date: string): Promise<SuggestedTripItem[]> {
  const { data: days, error: daysError } = await supabase
    .from('trip_days')
    .select('id')
    .eq('trip_id', tripId)
    .eq('date', date);
  throwIfError(daysError);
  const dayIds = (days ?? []).map((day) => day.id);
  if (!dayIds.length) return [];

  const { data, error } = await supabase
    .from('trip_items')
    .select('id, name, category, start_time')
    .in('trip_day_id', dayIds)
    .order('sort_order');
  throwIfError(error);
  return (data ?? []) as SuggestedTripItem[];
}

export async function linkTransactionToTrip({
  tripId,
  transactionId,
  tripItemId,
}: {
  tripId: string;
  transactionId: string;
  tripItemId?: string | null;
}) {
  const { error } = await supabase.from('trip_transactions').insert({
    trip_id: tripId,
    transaction_id: transactionId,
    trip_item_id: tripItemId ?? null,
  });
  throwIfError(error);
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