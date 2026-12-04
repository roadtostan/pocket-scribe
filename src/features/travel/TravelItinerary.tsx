import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import { CalendarDays, Clock3, GripVertical, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { activityCategories, type Trip, type TripDay, type TripItem } from './types';

export interface ActivityDraft {
  name: string;
  category: string;
  date: string;
  location: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  start_time: string;
  end_time: string;
  sort_order: number;
  notes: string;
}

interface TravelItineraryProps {
  trip: Trip;
  days: TripDay[];
  items: TripItem[];
  onSaveItem: (draft: ActivityDraft, item?: TripItem) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onReorder: (dayId: string, itemIds: string[]) => Promise<void>;
  createDate?: string | null;
  editItem?: TripItem | null;
  onExternalActionHandled?: () => void;
}

const emptyDraft = (date: string): ActivityDraft => ({
  name: '', category: 'sightseeing', date, location: '', address: '', latitude: null, longitude: null,
  start_time: '', end_time: '', sort_order: 0, notes: '',
});

const TravelItinerary = ({ trip, days, items, onSaveItem, onDeleteItem, onReorder, createDate, editItem, onExternalActionHandled }: TravelItineraryProps) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TripItem | null>(null);
  const [draft, setDraft] = useState<ActivityDraft>(emptyDraft(trip.start_date));
  const [deleteTarget, setDeleteTarget] = useState<TripItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const dayDate = useMemo(() => new Map(days.map((day) => [day.id, day.date])), [days]);
  const groups = useMemo(() => {
    const grouped = new Map<string, { day: TripDay; items: TripItem[] }>();
    for (const day of days) grouped.set(day.id, { day, items: [] });
    for (const item of items) {
      const group = grouped.get(item.trip_day_id);
      if (group) group.items.push(item);
    }
    return [...grouped.values()]
      .filter((group) => group.items.length)
      .sort((a, b) => a.day.date.localeCompare(b.day.date))
      .map((group) => ({ ...group, items: group.items.sort((a, b) => a.sort_order - b.sort_order) }));
  }, [days, items]);

  const openNew = useCallback((date = trip.start_date) => {
    setEditingItem(null);
    setDraft(emptyDraft(date));
    setErrorMessage('');
    setDialogOpen(true);
  }, [trip.start_date]);

  const openEdit = useCallback((item: TripItem) => {
    setEditingItem(item);
    setDraft({
      name: item.name,
      category: item.category,
      date: dayDate.get(item.trip_day_id) ?? trip.start_date,
      location: item.location ?? '',
      address: item.address ?? '',
      latitude: item.latitude,
      longitude: item.longitude,
      start_time: item.start_time?.slice(0, 5) ?? '',
      end_time: item.end_time?.slice(0, 5) ?? '',
      sort_order: item.sort_order,
      notes: item.notes ?? '',
    });
    setErrorMessage('');
    setDialogOpen(true);
  }, [dayDate, trip.start_date]);

  useEffect(() => {
    if (!createDate) return;
    setEditingItem(null);
    setDraft(emptyDraft(createDate));
    setErrorMessage('');
    setDialogOpen(true);
    onExternalActionHandled?.();
  }, [createDate, onExternalActionHandled, openNew]);

  useEffect(() => {
    if (!editItem) return;
    openEdit(editItem);
    onExternalActionHandled?.();
  }, [editItem, onExternalActionHandled, openEdit]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim()) return setErrorMessage('Activity name is required.');
    if (draft.date < trip.start_date || draft.date > trip.end_date) return setErrorMessage('Activity date must be within the trip dates.');
    if (draft.start_time && draft.end_time && draft.end_time < draft.start_time) return setErrorMessage('End time must not be earlier than start time.');
    const hasLat = String(draft.latitude ?? '').trim() !== '';
    const hasLng = String(draft.longitude ?? '').trim() !== '';
    if (hasLat !== hasLng) return setErrorMessage('Enter both coordinates, or leave both blank.');
    if (hasLat && (Number(draft.latitude) < -90 || Number(draft.latitude) > 90)) return setErrorMessage('Latitude must be between −90 and 90.');
    if (hasLng && (Number(draft.longitude) < -180 || Number(draft.longitude) > 180)) return setErrorMessage('Longitude must be between −180 and 180.');
    setSaving(true);
    try {
      await onSaveItem({
        ...draft,
        name: draft.name.trim(),
        location: draft.location.trim(),
        address: draft.address.trim(),
        notes: draft.notes.trim(),
        latitude: hasLat ? Number(draft.latitude) : null,
        longitude: hasLng ? Number(draft.longitude) : null,
      }, editingItem ?? undefined);
      setDialogOpen(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save this activity.');
    } finally {
      setSaving(false);
    }
  };

  const reorder = async (result: DropResult) => {
    if (!result.destination || result.destination.droppableId !== result.source.droppableId) return;
    const group = groups.find((candidate) => candidate.day.id === result.source.droppableId);
    if (!group || result.destination.index === result.source.index) return;
    const next = [...group.items];
    const [moved] = next.splice(result.source.index, 1);
    if (!moved) return;
    next.splice(result.destination.index, 0, moved);
    await onReorder(group.day.id, next.map((item) => item.id));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Itinerary</h2>
          <p className="text-sm text-muted-foreground">{items.length} planned activities</p>
        </div>
        <Button onClick={() => openNew()}><Plus className="mr-2 h-4 w-4" /> Add activity</Button>
      </div>

      {groups.length ? (
        <DragDropContext onDragEnd={reorder}>
          <div className="divide-y rounded-md border">
            {groups.map(({ day, items: dayItems }) => (
              <section key={day.id} className="p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">{format(parseISO(day.date), 'EEEE, d MMMM yyyy')}</h3>
                  <Button variant="ghost" size="sm" onClick={() => openNew(day.date)}><Plus className="mr-1 h-4 w-4" /> Add</Button>
                </div>
                <Droppable droppableId={day.id}>
                  {(provided) => (
                    <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-2">
                      {dayItems.map((item, index) => (
                        <Draggable key={item.id} draggableId={item.id} index={index}>
                          {(dragProvided) => (
                            <div ref={dragProvided.innerRef} {...dragProvided.draggableProps} className="flex items-start gap-2 rounded-md border bg-background p-3">
                              <span {...dragProvided.dragHandleProps} className="mt-0.5 cursor-grab text-muted-foreground" aria-label="Reorder activity"><GripVertical className="h-4 w-4" /></span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <span className="font-medium">{item.name}</span>
                                  <span className="text-xs capitalize text-muted-foreground">{item.category}</span>
                                </div>
                                {(item.start_time || item.location || item.address) && (
                                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                    {item.start_time && <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />{item.start_time.slice(0, 5)}{item.end_time ? `–${item.end_time.slice(0, 5)}` : ''}</span>}
                                    {(item.location || item.address) && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{item.location || item.address}</span>}
                                  </div>
                                )}
                                {item.notes && <p className="mt-2 text-sm text-muted-foreground">{item.notes}</p>}
                              </div>
                              <Button variant="ghost" size="icon" aria-label={`Edit ${item.name}`} onClick={() => openEdit(item)}><Pencil className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" aria-label={`Delete ${item.name}`} onClick={() => setDeleteTarget(item)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </section>
            ))}
          </div>
        </DragDropContext>
      ) : (
        <div className="rounded-md border border-dashed p-8 text-center">
          <CalendarDays className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
          <p className="font-medium">No activities planned</p>
          <p className="mt-1 text-sm text-muted-foreground">{trip.destination} is ready for its first stop.</p>
          <Button className="mt-4" onClick={() => openNew()}><Plus className="mr-2 h-4 w-4" /> Add activity</Button>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit activity' : 'Add activity'}</DialogTitle>
            <DialogDescription>Plans can be changed as your trip comes together.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-2">
                <Label htmlFor="activity-name">Activity</Label>
                <Input id="activity-name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-category">Category</Label>
                <Select value={draft.category} onValueChange={(category) => setDraft({ ...draft, category })}>
                  <SelectTrigger id="activity-category"><SelectValue /></SelectTrigger>
                  <SelectContent>{activityCategories.map((category) => <SelectItem key={category} value={category} className="capitalize">{category}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-date">Date</Label>
                <Input id="activity-date" type="date" min={trip.start_date} max={trip.end_date} value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-start">Start time</Label>
                <Input id="activity-start" type="time" value={draft.start_time} onChange={(event) => setDraft({ ...draft, start_time: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-end">End time</Label>
                <Input id="activity-end" type="time" value={draft.end_time} onChange={(event) => setDraft({ ...draft, end_time: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-location">Place</Label>
                <Input id="activity-location" value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-address">Address</Label>
                <Input id="activity-address" value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-latitude">Latitude (optional)</Label>
                <Input id="activity-latitude" type="number" min="-90" max="90" step="any" value={draft.latitude ?? ''} onChange={(event) => setDraft({ ...draft, latitude: event.target.value === '' ? null : Number(event.target.value) })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-longitude">Longitude (optional)</Label>
                <Input id="activity-longitude" type="number" min="-180" max="180" step="any" value={draft.longitude ?? ''} onChange={(event) => setDraft({ ...draft, longitude: event.target.value === '' ? null : Number(event.target.value) })} />
              </div>
              <div className="col-span-2 space-y-2">
                <Label htmlFor="activity-notes">Notes</Label>
                <Input id="activity-notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
              </div>
            </div>
            {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
            <DialogFooter><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save activity'}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this activity?</AlertDialogTitle><AlertDialogDescription>This removes it from the trip calendar and map.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep activity</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteTarget) void onDeleteItem(deleteTarget.id); setDeleteTarget(null); }}>Delete activity</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TravelItinerary;