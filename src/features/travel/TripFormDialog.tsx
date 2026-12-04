import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { validateTripFields } from './travelUtils';
import type { Trip } from './types';

interface TripFormDialogProps {
  open: boolean;
  trip?: Trip | null;
  onOpenChange: (open: boolean) => void;
  onSave: (values: { name: string; destination: string; start_date: string; end_date: string; description: string; budget: number | null }) => Promise<void>;
}

const TripFormDialog = ({ open, trip, onOpenChange, onSave }: TripFormDialogProps) => {
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(trip?.name ?? '');
    setDestination(trip?.destination ?? '');
    setStartDate(trip?.start_date ?? '');
    setEndDate(trip?.end_date ?? '');
    setDescription(trip?.description ?? '');
    setBudget(trip?.budget == null ? '' : String(trip.budget));
    setErrorMessage('');
  }, [open, trip]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateTripFields({ name, destination, startDate, endDate, budget });
    if (validation) {
      setErrorMessage(validation);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        destination: destination.trim(),
        start_date: startDate,
        end_date: endDate,
        description: description.trim(),
        budget: budget.trim() ? Number(budget) : null,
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
          <DialogDescription>Keep dates, plans, and bookings together.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="trip-name">Trip name</Label>
            <Input id="trip-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trip-destination">Destination</Label>
            <Input id="trip-destination" value={destination} onChange={(event) => setDestination(event.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="trip-start">Start date</Label>
              <Input id="trip-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="trip-end">End date</Label>
              <Input id="trip-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trip-budget">Budget (IDR, optional)</Label>
            <Input id="trip-budget" type="number" min="0" step="1" inputMode="numeric" value={budget} onChange={(event) => setBudget(event.target.value)} />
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