import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RupiahInput } from '@/components/RupiahInput';
import { validateTripFields } from './travelUtils';
import type { Trip, TripDestination, TripDestinationDraft, TripSaveValues } from './types';

interface TripFormDialogProps {
  open: boolean;
  trip?: Trip | null;
  destinations?: TripDestination[];
  onOpenChange: (open: boolean) => void;
  onSave: (values: TripSaveValues) => Promise<void>;
}

type DestinationRow = TripDestinationDraft & { key: string };

const rowKey = () => Math.random().toString(36).slice(2);

const newRow = (startDate = '', endDate = '', name = ''): DestinationRow => ({
  key: rowKey(),
  name,
  start_date: startDate,
  end_date: endDate,
});

const clampRows = (rows: DestinationRow[], startDate: string, endDate: string): DestinationRow[] => {
  if (!startDate || !endDate) return rows;
  return rows.map((row) => {
    const nextStart = !row.start_date || row.start_date < startDate ? startDate : row.start_date;
    const nextEnd = !row.end_date || row.end_date > endDate ? endDate : row.end_date;
    return { ...row, start_date: nextStart, end_date: nextEnd < nextStart ? nextStart : nextEnd };
  });
};

const TripFormDialog = ({ open, trip, destinations, onOpenChange, onSave }: TripFormDialogProps) => {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [destinationRows, setDestinationRows] = useState<DestinationRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    const nextStart = trip?.start_date ?? '';
    const nextEnd = trip?.end_date ?? '';
    const existing = destinations?.length
      ? destinations.map((destination) => newRow(destination.start_date, destination.end_date, destination.name))
      : trip
        ? [newRow(nextStart, nextEnd, trip.destination)]
        : [newRow('', '')];
    setDestinationRows(existing.map((destination, index) => ({
      ...destination,
      id: destinations?.[index]?.id,
    })));
    setName(trip?.name ?? '');
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setDescription(trip?.description ?? '');
    setBudget(trip?.budget == null ? '' : String(trip.budget));
    setErrorMessage('');
  }, [open, trip, destinations]);

  const updateDestination = (key: string, patch: Partial<TripDestinationDraft>) => {
    setDestinationRows((rows) => rows.map((row) => row.key === key ? { ...row, ...patch } : row));
  };

  const addDestination = () => {
    const last = destinationRows[destinationRows.length - 1];
    const nextStart = last?.end_date || startDate;
    const nextEnd = endDate || nextStart;
    setDestinationRows((rows) => [...rows, newRow(nextStart, nextEnd)]);
  };

  const removeDestination = (key: string) => {
    setDestinationRows((rows) => rows.length === 1 ? rows : rows.filter((row) => row.key !== key));
  };

  const changeStartDate = (value: string) => {
    setStartDate(value);
    setDestinationRows((rows) => clampRows(rows, value, endDate));
  };

  const changeEndDate = (value: string) => {
    setEndDate(value);
    setDestinationRows((rows) => clampRows(rows, startDate, value));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateTripFields({ name, startDate, endDate, budget, destinations: destinationRows });
    if (validation) {
      setErrorMessage(validation);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        start_date: startDate,
        end_date: endDate,
        description: description.trim(),
        budget: budget.trim() ? Number(budget) : null,
        destinations: destinationRows.map((row) => ({
          id: row.id,
          name: row.name.trim(),
          start_date: row.start_date,
          end_date: row.end_date,
        })),
      });
      onOpenChange(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save this trip.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{trip ? 'Edit trip' : 'Plan a trip'}</DialogTitle>
          <DialogDescription>Keep dates, destinations, plans, and bookings together.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="trip-name">Trip name</Label>
            <Input id="trip-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="trip-start">Start date</Label>
              <Input id="trip-start" type="date" value={startDate} onChange={(event) => changeStartDate(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="trip-end">End date</Label>
              <Input id="trip-end" type="date" value={endDate} onChange={(event) => changeEndDate(event.target.value)} required />
            </div>
          </div>

          <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Label>Destinations</Label>
                <p className="text-xs text-muted-foreground">Add every place you will stay. Overlapping dates are allowed for travel days.</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addDestination}><Plus className="mr-1 h-4 w-4" /> Add destination</Button>
            </div>
            <div className="space-y-3">
              {destinationRows.map((destination, index) => (
                <div key={destination.key} className="space-y-3 rounded-md bg-muted/30 p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Label htmlFor={`trip-destination-${destination.key}`}>Destination {index + 1}</Label>
                      <Input
                        id={`trip-destination-${destination.key}`}
                        value={destination.name}
                        placeholder="e.g. Bali"
                        onChange={(event) => updateDestination(destination.key, { name: event.target.value })}
                        required
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mt-7"
                      aria-label={`Remove destination ${index + 1}`}
                      disabled={destinationRows.length === 1}
                      onClick={() => removeDestination(destination.key)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor={`trip-destination-start-${destination.key}`}>From</Label>
                      <Input
                        id={`trip-destination-start-${destination.key}`}
                        type="date"
                        min={startDate || undefined}
                        max={endDate || undefined}
                        value={destination.start_date}
                        onChange={(event) => updateDestination(destination.key, { start_date: event.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`trip-destination-end-${destination.key}`}>To</Label>
                      <Input
                        id={`trip-destination-end-${destination.key}`}
                        type="date"
                        min={destination.start_date || startDate || undefined}
                        max={endDate || undefined}
                        value={destination.end_date}
                        onChange={(event) => updateDestination(destination.key, { end_date: event.target.value })}
                        required
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="trip-budget">Budget (IDR, optional)</Label>
            <RupiahInput id="trip-budget" value={budget} onValueChange={(next) => setBudget(next === null ? '' : String(next))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trip-description">Notes</Label>
            <Input id="trip-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>
          {errorMessage && <p role="alert" className="text-sm text-destructive">{errorMessage}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : trip ? 'Save changes' : 'Create trip'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default TripFormDialog;
