import { useEffect, useRef, useState } from 'react';
import { Link2, Loader2, Plane } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { findTripsForDate, loadTripItemsForDate } from './travelService';
import { formatTripDates } from './travelUtils';
import type { SuggestedTrip, SuggestedTripItem } from './types';

export interface TripLinkSelection {
  tripId: string;
  itemId: string | null;
}

interface TravelLinkSuggestionProps {
  userId?: string;
  date: string;
  enabled: boolean;
  selection: TripLinkSelection | null;
  onSelectionChange: (selection: TripLinkSelection | null) => void;
  /** Pre-selected trip from a duplicate/deep link; applied once on mount. */
  initialSelection?: TripLinkSelection | null;
}

const TravelLinkSuggestion = ({
  userId,
  date,
  enabled,
  selection,
  onSelectionChange,
  initialSelection,
}: TravelLinkSuggestionProps) => {
  const [trips, setTrips] = useState<SuggestedTrip[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [items, setItems] = useState<SuggestedTripItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const changeRef = useRef(onSelectionChange);
  const pendingInitialSelection = useRef(initialSelection ?? null);

  useEffect(() => {
    changeRef.current = onSelectionChange;
  }, [onSelectionChange]);

  // A new date or transaction type invalidates the previous choice.
  // On first mount, restore a selection supplied by a duplicate/deep link.
  useEffect(() => {
    if (pendingInitialSelection.current && enabled) {
      changeRef.current(pendingInitialSelection.current);
      pendingInitialSelection.current = null;
      return;
    }
    pendingInitialSelection.current = null;
    changeRef.current(null);
    setItems([]);
  }, [date, userId, enabled]);

  useEffect(() => {
    if (!enabled || !userId) {
      setTrips([]);
      setLoading(false);
      setErrorMessage('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMessage('');
    findTripsForDate(userId, date)
      .then((result) => {
        if (!cancelled) setTrips(result);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setTrips([]);
          setErrorMessage(error instanceof Error ? error.message : 'Could not check trips for this date.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, userId, date]);

  const selectedTripId = selection?.tripId ?? null;

  useEffect(() => {
    if (!enabled || !selectedTripId) {
      setItems([]);
      setItemsLoading(false);
      return;
    }

    let cancelled = false;
    setItemsLoading(true);
    loadTripItemsForDate(selectedTripId, date)
      .then((result) => {
        if (!cancelled) setItems(result);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setItemsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, selectedTripId, date]);

  if (!enabled) return null;

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Checking whether this date falls within a trip…
      </div>
    );
  }

  if (!trips.length) {
    if (!errorMessage) return null;
    return (
      <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
        Could not check trips for this date. You can still link this expense later from the trip.
      </div>
    );
  }

  const selectedTrip = trips.find((trip) => trip.id === selectedTripId) ?? trips[0];

  const handleModeChange = (mode: string) => {
    if (mode === 'trip') {
      changeRef.current({ tripId: selectedTrip.id, itemId: null });
    } else {
      changeRef.current(null);
    }
  };

  const handleTripChange = (tripId: string) => {
    changeRef.current({ tripId, itemId: null });
  };

  const handleItemChange = (itemId: string) => {
    if (!selectedTripId) return;
    changeRef.current({ tripId: selectedTripId, itemId: itemId === 'none' ? null : itemId });
  };

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-4">
      <div className="flex items-start gap-2">
        <Plane className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium">This date falls within a trip</p>
          <p className="text-xs text-muted-foreground">
            Keep this as a personal expense, or link it to {trips.length > 1 ? 'one of your trips' : selectedTrip.name}.
            The expense is saved once either way.
          </p>
        </div>
      </div>

      <RadioGroup
        value={selection ? 'trip' : 'personal'}
        onValueChange={handleModeChange}
        className="gap-2 sm:grid sm:grid-cols-2"
      >
        <div className="flex items-center gap-2 rounded-sm border bg-background px-3 py-2">
          <RadioGroupItem value="personal" id="trip-link-personal" />
          <Label htmlFor="trip-link-personal" className="cursor-pointer text-sm font-normal">
            Personal expense
          </Label>
        </div>
        <div className="flex items-center gap-2 rounded-sm border bg-background px-3 py-2">
          <RadioGroupItem value="trip" id="trip-link-trip" />
          <Label htmlFor="trip-link-trip" className="cursor-pointer text-sm font-normal">
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Link to a trip
            </span>
          </Label>
        </div>
      </RadioGroup>

      {selection && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Trip</Label>
            <Select value={selection.tripId} onValueChange={handleTripChange}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a trip" />
              </SelectTrigger>
              <SelectContent>
                {trips.map((trip) => (
                  <SelectItem key={trip.id} value={trip.id}>
                    {trip.name} · {formatTripDates(trip.start_date, trip.end_date)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Activity (optional)</Label>
            <Select
              value={selection.itemId ?? 'none'}
              onValueChange={handleItemChange}
              disabled={itemsLoading}
            >
              <SelectTrigger>
                <SelectValue placeholder={itemsLoading ? 'Loading activities…' : 'No specific activity'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No specific activity</SelectItem>
                {items.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.start_time ? `${item.start_time.slice(0, 5)} · ` : ''}
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
};

export default TravelLinkSuggestion;
