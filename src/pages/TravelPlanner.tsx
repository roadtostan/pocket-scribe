import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, CalendarDays, MapPin, Pencil, Plane, Plus, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import Layout from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFinance } from '@/context/FinanceContext';
import { supabase } from '@/integrations/supabase/client';
import TripFormDialog from '@/features/travel/TripFormDialog';
import TripWorkspace from '@/features/travel/TripWorkspace';
import { loadDestinationsForTrips, saveTripWithDestinations } from '@/features/travel/travelService';
import { formatCurrency, formatTripDates, getTripStatus } from '@/features/travel/travelUtils';
import type { Trip, TripDestination, TripSaveValues } from '@/features/travel/types';

type TripFilter = 'all' | 'upcoming' | 'ongoing' | 'completed' | 'archived';

const TravelPlanner = () => {
  const { tripId } = useParams<{ tripId?: string }>();
  const navigate = useNavigate();
  const { user } = useFinance();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [destinationsByTrip, setDestinationsByTrip] = useState<Map<string, TripDestination[]>>(new Map());
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TripFilter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Trip | null>(null);

  const loadTrips = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase.from('trips').select('*').eq('user_id', user.id).order('start_date', { ascending: true });
    if (error) {
      toast.error('Could not load your trips.');
      setTrips([]);
      setDestinationsByTrip(new Map());
    } else {
      const nextTrips = (data ?? []) as Trip[];
      setTrips(nextTrips);
      try {
        setDestinationsByTrip(await loadDestinationsForTrips(nextTrips.map((trip) => trip.id)));
      } catch {
        setDestinationsByTrip(new Map());
      }
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { void loadTrips(); }, [loadTrips]);

  const visibleTrips = useMemo(() => trips.filter((trip) => {
    const archived = trip.archived_at !== null;
    if (filter === 'archived') return archived;
    if (archived) return false;
    if (filter === 'all') return true;
    return getTripStatus(trip) === filter;
  }), [filter, trips]);

  const saveTrip = async (values: TripSaveValues) => {
    if (!user) throw new Error('Sign in to save a trip.');
    const savedTrip = await saveTripWithDestinations({
      tripId: editingTrip?.id,
      userId: user.id,
      values,
    });
    toast.success(editingTrip ? 'Trip updated.' : 'Trip created.');
    await loadTrips();
    if (!editingTrip) navigate(`/travel/${savedTrip.id}`);
  };

  const archiveTrip = async (trip: Trip) => {
    const archived = trip.archived_at !== null;
    const { error } = await supabase.from('trips').update({ archived_at: archived ? null : new Date().toISOString() }).eq('id', trip.id);
    if (error) return toast.error('Could not update the trip archive.');
    toast.success(archived ? 'Trip restored.' : 'Trip archived.');
    await loadTrips();
  };

  const deleteTrip = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('trips').delete().eq('id', deleteTarget.id);
    if (error) toast.error('Could not delete this trip.');
    else {
      toast.success('Trip deleted. Financial transactions were kept.');
      await loadTrips();
    }
    setDeleteTarget(null);
  };

  return (
    <Layout>
      <div className="pb-20">
        {tripId && user ? (
          <TripWorkspace key={tripId} tripId={tripId} userId={user.id} onBack={() => navigate('/travel')} onTripUpdated={() => void loadTrips()} />
        ) : (
          <div className="space-y-5 px-4 pt-5 sm:px-6">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-sm text-muted-foreground">Pocket Scribe · Travel</p><h1 className="mt-1 text-2xl font-semibold">Your trips</h1></div>
              <Button onClick={() => { setEditingTrip(null); setDialogOpen(true); }}><Plus className="mr-2 h-4 w-4" /> Plan a trip</Button>
            </header>

            <div className="overflow-x-auto border-b">
              <Tabs value={filter} onValueChange={(value) => setFilter(value as TripFilter)}>
                <TabsList className="h-auto min-w-full justify-start rounded-none bg-transparent p-0">
                  {(['all', 'upcoming', 'ongoing', 'completed', 'archived'] as const).map((value) => <TabsTrigger key={value} value={value} className="rounded-none border-b-2 border-transparent py-3 capitalize data-[state=active]:border-primary">{value}</TabsTrigger>)}
                </TabsList>
              </Tabs>
            </div>

            {loading ? (
              <div className="space-y-3" aria-label="Loading trips"><div className="skeleton-shimmer h-28 w-full" /><div className="skeleton-shimmer h-28 w-full" /></div>
            ) : visibleTrips.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {visibleTrips.map((trip) => (
                  <Card key={trip.id} className="rounded-md">
                    <CardContent className="space-y-4 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h2 className="break-words font-semibold">{trip.name}</h2>
                          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" />{trip.destination}</p>
                        </div>
                        <span className="rounded-sm bg-muted px-2 py-1 text-xs capitalize text-muted-foreground">{trip.archived_at ? 'archived' : getTripStatus(trip)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" />{formatTripDates(trip.start_date, trip.end_date)}</span>
                        {trip.budget !== null && <span>{formatCurrency(Number(trip.budget))} budget</span>}
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t pt-3">
                        <Button variant="outline" size="sm" onClick={() => navigate(`/travel/${trip.id}`)}><Plane className="mr-2 h-4 w-4" /> Open trip</Button>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon" aria-label={`Edit ${trip.name}`} onClick={() => {setEditingTrip(trip); setDialogOpen(true);}}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={trip.archived_at ? `Restore ${trip.name}` : `Archive ${trip.name}`} onClick={() => void archiveTrip(trip)}><Archive className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={`Delete ${trip.name}`} onClick={() => setDeleteTarget(trip)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed px-5 py-12 text-center">
                <Plane className="mx-auto mb-3 h-7 w-7 text-muted-foreground" />
                <p className="font-medium">{filter === 'all' ? 'No trips planned yet' : `No ${filter} trips`}</p>
                <p className="mt-1 text-sm text-muted-foreground">{filter === 'all' ? 'Your travel plans will be kept here.' : 'Try another trip view.'}</p>
                {filter === 'all' && <Button className="mt-4" onClick={() => {setEditingTrip(null); setDialogOpen(true);}}><Plus className="mr-2 h-4 w-4" /> Plan a trip</Button>}
              </div>
            )}
          </div>
        )}
      </div>

      <TripFormDialog
        open={dialogOpen}
        trip={editingTrip}
        destinations={editingTrip ? destinationsByTrip.get(editingTrip.id) ?? [] : []}
        onOpenChange={(open) => {setDialogOpen(open); if (!open) setEditingTrip(null);}}
        onSave={saveTrip}
      />
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this trip?</AlertDialogTitle><AlertDialogDescription>This removes its itinerary, bookings, and checklist. Linked financial transactions remain in your finance history.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep trip</AlertDialogCancel><AlertDialogAction onClick={() => void deleteTrip()}>Delete trip</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
};

export default TravelPlanner;