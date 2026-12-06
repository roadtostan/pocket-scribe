import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Archive, CalendarDays, ClipboardList, Map, Pencil, Plane, WalletCards } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { loadTripWorkspace, getOrCreateTripDay, saveTripWithDestinations, unlinkTripExpense } from './travelService';
import TripFormDialog from './TripFormDialog';
import TravelBookings, { type BookingDraft, type ExpenseLinkDraft } from './TravelBookings';
import TravelCalendar from './TravelCalendar';
import TravelItinerary, { type ActivityDraft } from './TravelItinerary';
import TravelMap from './TravelMap';
import TravelOverview from './TravelOverview';
import TravelPreparation from './TravelPreparation';
import { formatTripDates } from './travelUtils';
import type { Trip, TripItem, TripPreparation, TripSaveValues, TripWorkspaceData } from './types';

interface TripWorkspaceProps {
  tripId: string;
  userId: string;
  onBack: () => void;
  onTripUpdated: () => void;
}

const TripWorkspace = ({ tripId, userId, onBack, onTripUpdated }: TripWorkspaceProps) => {
  const [workspace, setWorkspace] = useState<TripWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [editTripOpen, setEditTripOpen] = useState(false);
  const [activityCreateDate, setActivityCreateDate] = useState<string | null>(null);
  const [activityToEdit, setActivityToEdit] = useState<TripItem | null>(null);

  const reload = useCallback(async () => {
    setErrorMessage('');
    try {
      const data = await loadTripWorkspace(tripId, userId);
      setWorkspace(data);
    } catch (error) {
      setWorkspace(null);
      setErrorMessage(error instanceof Error ? error.message : 'Could not load this trip.');
    } finally {
      setLoading(false);
    }
  }, [tripId, userId]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  const saveTrip = async (values: TripSaveValues) => {
    await saveTripWithDestinations({ tripId, userId, values });
    toast.success('Trip updated.');
    await reload();
    onTripUpdated();
  };

  const toggleArchive = async () => {
    if (!workspace) return;
    const archived = workspace.trip.archived_at !== null;
    const { error } = await supabase.from('trips').update({ archived_at: archived ? null : new Date().toISOString() }).eq('id', tripId);
    if (error) return toast.error('Could not update the trip archive.');
    toast.success(archived ? 'Trip restored.' : 'Trip archived.');
    await reload();
    onTripUpdated();
  };

  const saveActivity = async (draft: ActivityDraft, item?: TripItem) => {
    if (!workspace) throw new Error('Trip is not ready.');
    const day = await getOrCreateTripDay(tripId, draft.date, workspace.days);
    const payload = {
      trip_day_id: day.id,
      name: draft.name,
      category: draft.category,
      location: draft.location || null,
      address: null,
      latitude: draft.latitude,
      longitude: draft.longitude,
      start_time: draft.start_time || null,
      end_time: draft.end_time || null,
      end_date: draft.end_date && draft.end_date > draft.date ? draft.end_date : null,
      sort_order: item?.sort_order ?? workspace.items.length,
      notes: draft.notes || null,
    };
    const result = item
      ? await supabase.from('trip_items').update(payload).eq('id', item.id)
      : await supabase.from('trip_items').insert(payload);
    if (result.error) throw result.error;
    toast.success(item ? 'Activity updated.' : 'Activity added.');
    await reload();
  };

  const deleteActivity = async (itemId: string) => {
    const { error } = await supabase.from('trip_items').delete().eq('id', itemId);
    if (error) {
      toast.error('Could not delete the activity.');
      return;
    }
    toast.success('Activity deleted.');
    await reload();
  };

  const reorderActivities = async (dayId: string, itemIds: string[]) => {
    try {
      const results = await Promise.all(itemIds.map((id, sort_order) => supabase.from('trip_items').update({ sort_order }).eq('id', id).eq('trip_day_id', dayId)));
      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;
      await reload();
    } catch {
      toast.error('Could not reorder activities.');
      await reload();
    }
  };

  const moveActivity = async (itemId: string, sourceDayId: string, targetDayId: string, targetIndex: number) => {
    if (!workspace) return;
    try {
      const sourceItems = workspace.items
        .filter((item) => item.trip_day_id === sourceDayId)
        .sort((a, b) => a.sort_order - b.sort_order);
      const targetItems = workspace.items
        .filter((item) => item.trip_day_id === targetDayId)
        .sort((a, b) => a.sort_order - b.sort_order);
      const moved = sourceItems.find((item) => item.id === itemId);
      if (!moved) throw new Error('Activity not found.');
      const targetDay = workspace.days.find((day) => day.id === targetDayId);
      const targetDate = targetDay?.date ?? '';
      const nextSource = sourceItems.filter((item) => item.id !== itemId);
      const nextTarget = targetItems.filter((item) => item.id !== itemId);
      nextTarget.splice(Math.max(0, Math.min(targetIndex, nextTarget.length)), 0, moved);
      // Dropping a multi-day activity on or after its end date makes it single-day.
      const keepsEndDate = Boolean(moved.end_date && targetDate && moved.end_date > targetDate);
      const movedEndDate = keepsEndDate ? moved.end_date : null;
      const movedEndTime = movedEndDate || !moved.start_time || !moved.end_time || moved.end_time > moved.start_time
        ? moved.end_time
        : null;

      const results = await Promise.all([
        ...nextSource.map((item, index) => supabase
          .from('trip_items')
          .update({ sort_order: index })
          .eq('id', item.id)
          .eq('trip_day_id', sourceDayId)),
        ...nextTarget.map((item, index) => supabase
          .from('trip_items')
          .update({
            sort_order: index,
            trip_day_id: targetDayId,
            ...(item.id === itemId ? { end_date: movedEndDate, end_time: movedEndTime } : {}),
          })
          .eq('id', item.id)),
      ]);
      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;
      toast.success('Activity moved.');
      await reload();
    } catch {
      toast.error('Could not move the activity.');
      await reload();
    }
  };

  const saveBooking = async (draft: BookingDraft, itemIds: string[], booking?: TripWorkspaceData['bookings'][number]) => {
    if (!workspace) throw new Error('Trip is not ready.');
    const payload = {
      trip_id: tripId,
      name: draft.name,
      category: draft.category,
      supplier: draft.supplier || null,
      booking_date: draft.booking_date || null,
      total_price: draft.total_price,
      expected_deposit_amount: draft.expected_deposit_amount,
      payment_arrangement: draft.payment_arrangement,
      notes: draft.notes || null,
      reference_number: draft.reference_number || null,
      receipt_url: draft.receipt_url || null,
    };
    let bookingId = booking?.id;
    if (bookingId) {
      const { error } = await supabase.from('trip_bookings').update(payload).eq('id', bookingId);
      if (error) throw error;
      const { error: deleteLinksError } = await supabase.from('trip_booking_items').delete().eq('booking_id', bookingId);
      if (deleteLinksError) throw deleteLinksError;
    } else {
      const { data, error } = await supabase.from('trip_bookings').insert(payload).select('id').single();
      if (error) throw error;
      bookingId = data.id;
    }
    if (itemIds.length && bookingId) {
      const { error } = await supabase.from('trip_booking_items').insert(itemIds.map((trip_item_id) => ({ booking_id: bookingId, trip_item_id })));
      if (error) throw error;
    }
    toast.success(booking ? 'Booking updated.' : 'Booking added.');
    await reload();
  };

  const deleteBooking = async (bookingId: string) => {
    const { error } = await supabase.from('trip_bookings').delete().eq('id', bookingId);
    if (error) {
      toast.error('Could not delete the booking.');
      return;
    }
    toast.success('Booking deleted.');
    await reload();
  };

  const linkExpense = async (draft: ExpenseLinkDraft) => {
    const { error } = await supabase.from('trip_transactions').insert({ trip_id: tripId, ...draft });
    if (error) throw error;
    await reload();
  };

  const unlinkExpense = async (linkId: string) => {
    await unlinkTripExpense(linkId);
    toast.success('Expense unlinked. The financial transaction is unchanged.');
    await reload();
  };

  const savePreparation = async (draft: { title: string; due_date: string; notes: string }, task?: TripPreparation) => {
    const payload = { title: draft.title, due_date: draft.due_date || null, notes: draft.notes || null };
    const result = task
      ? await supabase.from('trip_preparations').update(payload).eq('id', task.id)
      : await supabase.from('trip_preparations').insert({ trip_id: tripId, ...payload, sort_order: workspace?.preparations.length ?? 0 });
    if (result.error) throw result.error;
    toast.success(task ? 'Preparation item updated.' : 'Preparation item added.');
    await reload();
  };

  const togglePreparation = async (task: TripPreparation) => {
    const { error } = await supabase.from('trip_preparations').update({ is_complete: !task.is_complete }).eq('id', task.id);
    if (error) {
      toast.error('Could not update this preparation item.');
      return;
    }
    await reload();
  };

  const deletePreparation = async (taskId: string) => {
    const { error } = await supabase.from('trip_preparations').delete().eq('id', taskId);
    if (error) {
      toast.error('Could not delete this preparation item.');
      return;
    }
    await reload();
  };

  const openActivityEditor = (item: TripItem) => {
    setActivityToEdit(item);
    setActivityCreateDate(null);
    setActiveTab('itinerary');
  };

  const openActivityCreator = (date: string) => {
    setActivityToEdit(null);
    setActivityCreateDate(date);
    setActiveTab('itinerary');
  };

  const handleExternalActivity = useCallback(() => {
    setActivityCreateDate(null);
    setActivityToEdit(null);
  }, []);

  if (loading) {
    return <div className="space-y-4 p-4" aria-label="Loading trip"><div className="skeleton-shimmer h-8 w-40" /><div className="skeleton-shimmer h-24 w-full" /><div className="skeleton-shimmer h-72 w-full" /></div>;
  }

  if (errorMessage || !workspace) {
    return <div className="space-y-4 p-4"><Button variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Trips</Button><p role="alert" className="text-sm text-destructive">{errorMessage || 'Trip unavailable.'}</p></div>;
  }

  const { trip, destinations, days, items, bookings, bookingItems, preparations, expenses, ownedBookIds } = workspace;
  const sortedItems = [...items].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="space-y-5 px-4 pt-4 sm:px-6">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> All trips</Button>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Edit trip" onClick={() => setEditTripOpen(true)}><Pencil className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" aria-label={trip.archived_at ? 'Restore trip' : 'Archive trip'} onClick={() => void toggleArchive()}><Archive className="h-4 w-4" /></Button>
          </div>
        </div>
        <div>
          <h1 className="break-words text-2xl font-semibold">{trip.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{trip.destination} · {formatTripDates(trip.start_date, trip.end_date)}</p>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="overflow-x-auto border-b">
          <TabsList className="h-auto min-w-full justify-start gap-1 rounded-none bg-transparent p-0">
            <TabsTrigger value="overview" className="gap-2 rounded-none border-b-2 border-transparent py-3 data-[state=active]:border-primary"><Plane className="h-4 w-4" /> Overview</TabsTrigger>
            <TabsTrigger value="calendar" className="gap-2 rounded-none border-b-2 border-transparent py-3 data-[state=active]:border-primary"><CalendarDays className="h-4 w-4" /> Calendar</TabsTrigger>
            <TabsTrigger value="itinerary" className="gap-2 rounded-none border-b-2 border-transparent py-3 data-[state=active]:border-primary"><ClipboardList className="h-4 w-4" /> Itinerary</TabsTrigger>
            <TabsTrigger value="map" className="gap-2 rounded-none border-b-2 border-transparent py-3 data-[state=active]:border-primary"><Map className="h-4 w-4" /> Maps</TabsTrigger>
            <TabsTrigger value="bookings" className="gap-2 rounded-none border-b-2 border-transparent py-3 data-[state=active]:border-primary"><WalletCards className="h-4 w-4" /> Bookings & prep</TabsTrigger>
          </TabsList>
        </div>
        <div className="py-5">
          <TabsContent value="overview" className="mt-0"><TravelOverview trip={trip} destinations={destinations} days={days} items={sortedItems} bookings={bookings} expenses={expenses} onEditItem={openActivityEditor} /></TabsContent>
          <TabsContent value="calendar" className="mt-0"><TravelCalendar trip={trip} destinations={destinations} days={days} items={sortedItems} onAddItem={openActivityCreator} onEditItem={openActivityEditor} /></TabsContent>
          <TabsContent value="itinerary" className="mt-0"><TravelItinerary trip={trip} destinations={destinations} days={days} items={sortedItems} onSaveItem={saveActivity} onDeleteItem={deleteActivity} onReorder={reorderActivities} onMoveItem={moveActivity} createDate={activityCreateDate} editItem={activityToEdit} onExternalActionHandled={handleExternalActivity} /></TabsContent>
          <TabsContent value="map" className="mt-0"><TravelMap trip={trip} days={days} items={sortedItems} onEditItem={openActivityEditor} /></TabsContent>
          <TabsContent value="bookings" className="mt-0 space-y-8">
            <TravelBookings trip={trip} bookings={bookings} bookingItems={bookingItems} items={sortedItems} expenses={expenses} ownedBookIds={ownedBookIds} userId={userId} onSaveBooking={saveBooking} onDeleteBooking={deleteBooking} onLinkExpense={linkExpense} onUnlinkExpense={unlinkExpense} />
            <div className="border-t pt-8"><TravelPreparation tasks={preparations} onSave={savePreparation} onToggle={togglePreparation} onDelete={deletePreparation} /></div>
          </TabsContent>
        </div>
      </Tabs>
      <TripFormDialog open={editTripOpen} trip={trip as Trip} destinations={destinations} onOpenChange={setEditTripOpen} onSave={saveTrip} />
    </div>
  );
};

export default TripWorkspace;