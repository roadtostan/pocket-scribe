import { useMemo, useState } from 'react';
import { addDays, addMonths, addWeeks, endOfMonth, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { getActivityCategoryStyle, getDestinationLabel } from './travelUtils';
import { activityCategories, type Trip, type TripDay, type TripDestination, type TripItem } from './types';

type CalendarMode = 'month' | 'week' | 'day';

interface TravelCalendarProps {
  trip: Trip;
  destinations: TripDestination[];
  days: TripDay[];
  items: TripItem[];
  onAddItem: (date: string) => void;
  onEditItem: (item: TripItem) => void;
}

const TravelCalendar = ({ trip, destinations, days, items, onAddItem, onEditItem }: TravelCalendarProps) => {
  const [mode, setMode] = useState<CalendarMode>('month');
  const [focusDate, setFocusDate] = useState(() => parseISO(trip.start_date));
  const datesByDay = useMemo(() => new Map(days.map((day) => [day.id, day.date])), [days]);
  const itemsByDate = useMemo(() => {
    const grouped = new Map<string, TripItem[]>();
    for (const item of items) {
      const start = datesByDay.get(item.trip_day_id);
      if (!start) continue;
      const end = item.end_date && item.end_date > start ? item.end_date : start;
      let cursor = start;
      while (cursor <= end) {
        grouped.set(cursor, [...(grouped.get(cursor) ?? []), item]);
        cursor = format(addDays(parseISO(cursor), 1), 'yyyy-MM-dd');
      }
    }
    return grouped;
  }, [datesByDay, items]);

  const visibleDates = useMemo(() => {
    if (mode === 'day') return [focusDate];
    if (mode === 'week') {
      const first = startOfWeek(focusDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, index) => addDays(first, index));
    }
    const first = startOfWeek(startOfMonth(focusDate), { weekStartsOn: 1 });
    const last = startOfWeek(endOfMonth(focusDate), { weekStartsOn: 1 });
    const length = Math.round((last.getTime() - first.getTime()) / 86400000) + 7;
    return Array.from({ length }, (_, index) => addDays(first, index));
  }, [focusDate, mode]);

  const moveFocus = (direction: -1 | 1) => {
    setFocusDate((current) => mode === 'month' ? addMonths(current, direction) : mode === 'week' ? addWeeks(current, direction) : addDays(current, direction));
  };

  const heading = mode === 'day'
    ? format(focusDate, 'EEEE, d MMMM yyyy')
    : mode === 'week'
      ? `${format(visibleDates[0], 'd MMM')} – ${format(visibleDates[6], 'd MMM yyyy')}`
      : format(focusDate, 'MMMM yyyy');
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous period" onClick={() => moveFocus(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" aria-label="Next period" onClick={() => moveFocus(1)}><ChevronRight className="h-4 w-4" /></Button>
          <h2 className="ml-1 text-sm font-semibold">{heading}</h2>
        </div>
        <div className="flex items-center gap-1 rounded-md border p-1">
          {(['month', 'week', 'day'] as const).map((value) => (
            <Button key={value} size="sm" variant={mode === value ? 'secondary' : 'ghost'} onClick={() => setMode(value)} className="capitalize">{value}</Button>
          ))}
        </div>
      </div>

      {mode !== 'day' && <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">{dayNames.map((day) => <span key={day} className="py-2">{day}</span>)}</div>}
      <div className={mode === 'day' ? 'grid gap-3' : 'grid grid-cols-7 overflow-hidden rounded-md border'}>
        {visibleDates.map((date) => {
          const key = format(date, 'yyyy-MM-dd');
          const dayItems = [...(itemsByDate.get(key) ?? [])].sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? '') || a.sort_order - b.sort_order);
          const inTrip = key >= trip.start_date && key <= trip.end_date;
          const inMonth = isSameMonth(date, focusDate);
          const destinationLabel = inTrip ? getDestinationLabel(destinations, key) : '';
          return (
            <div key={key} className={mode === 'day' ? 'rounded-md border' : `min-h-24 border-b border-r p-1.5 ${!inMonth ? 'bg-muted/30 text-muted-foreground' : ''} ${!inTrip ? 'opacity-70' : ''}`}>
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className={`text-xs ${inTrip ? 'font-semibold text-foreground' : ''}`}>{mode === 'day' ? format(date, 'd MMMM') : format(date, 'd')}</span>
                {inTrip && <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Add activity on ${key}`} onClick={() => onAddItem(key)}>+</Button>}
              </div>
              {destinationLabel && (
                <p className={mode === 'day' ? 'mb-2 text-xs text-muted-foreground' : 'mb-1 truncate text-[10px] uppercase tracking-wide text-muted-foreground'} title={destinationLabel}>
                  {destinationLabel}
                </p>
              )}
              <div className={mode === 'day' ? 'divide-y' : 'space-y-1'}>
                {dayItems.map((item) => {
                  const style = getActivityCategoryStyle(item.category);
                  return (
                    <Button
                      key={item.id}
                      variant="ghost"
                      onClick={() => onEditItem(item)}
                      title={item.category}
                      className={cn(
                        'block h-auto w-full justify-start truncate rounded-sm border-l-2 px-1.5 py-1 text-left text-xs text-foreground hover:opacity-80',
                        style.surface,
                        style.border,
                      )}
                    >
                      {(() => {
                        const startDate = datesByDay.get(item.trip_day_id);
                        const isStart = startDate === key;
                        const continues = Boolean(item.end_date && item.end_date > key);
                        return `${!isStart ? '↳ ' : ''}${isStart && item.start_time ? `${item.start_time.slice(0, 5)} · ` : ''}${item.name}${continues ? ' →' : ''}`;
                      })()}
                    </Button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {activityCategories.map((category) => {
          const style = getActivityCategoryStyle(category);
          return (
            <span key={category} className="inline-flex items-center gap-1">
              <span className={cn('h-2 w-2 rounded-full', style.dot)} aria-hidden="true" />
              <span className="capitalize">{category}</span>
            </span>
          );
        })}
      </div>
      {mode === 'month' && <p className="text-xs text-muted-foreground">{trip.destination} · {formatTripDatesSafe(trip.start_date, trip.end_date)}</p>}
      {mode === 'week' && <Card className="rounded-md p-3 text-xs text-muted-foreground">Choose a date in the trip range to add a planned activity.</Card>}
    </div>
  );
};

function formatTripDatesSafe(start: string, end: string) {
  return `${format(parseISO(start), 'd MMM')} – ${format(parseISO(end), 'd MMM yyyy')}`;
}

export default TravelCalendar;