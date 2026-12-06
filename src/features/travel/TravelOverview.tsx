import { CalendarDays, CircleDollarSign, Clock3, CreditCard, MapPin, WalletCards } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { formatCurrency, formatTripDates, getDestinationsForDate, getTripStatus, summarizeBookings } from './travelUtils';
import type { Trip, TripBooking, TripDay, TripDestination, TripItem, LinkedExpense } from './types';
import TravelFinanceChart from './TravelFinanceChart';

interface TravelOverviewProps {
  trip: Trip;
  destinations: TripDestination[];
  days: TripDay[];
  items: TripItem[];
  bookings: TripBooking[];
  expenses: LinkedExpense[];
  onEditItem: (item: TripItem) => void;
}

const TravelOverview = ({ trip, destinations, days, items, bookings, expenses, onEditItem }: TravelOverviewProps) => {
  const bookingSummary = summarizeBookings(bookings, expenses);
  const actualSpent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const status = getTripStatus(trip);
  const dateByDay = new Map(days.map((day) => [day.id, day.date]));
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const upcoming = items
    .filter((item) => (dateByDay.get(item.trip_day_id) ?? '') >= todayKey)
    .sort((a, b) => {
      const dateA = dateByDay.get(a.trip_day_id) ?? '';
      const dateB = dateByDay.get(b.trip_day_id) ?? '';
      return dateA.localeCompare(dateB) || (a.start_time ?? '').localeCompare(b.start_time ?? '');
    })
    .slice(0, 4);

  const cards = [
    { label: 'Trip dates', value: formatTripDates(trip.start_date, trip.end_date), icon: CalendarDays },
    { label: 'Activities', value: String(items.length), icon: Clock3 },
    { label: 'Booking commitments', value: formatCurrency(bookingSummary.commitment), icon: WalletCards },
    { label: 'Paid on bookings', value: formatCurrency(bookingSummary.paid), icon: CreditCard },
    { label: 'Outstanding bookings', value: formatCurrency(bookingSummary.outstanding), icon: WalletCards },
    { label: 'Actual trip expenses', value: formatCurrency(actualSpent), icon: CircleDollarSign },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="rounded-md">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between text-muted-foreground">
                <span className="text-xs">{label}</span>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="break-words text-sm font-semibold text-foreground">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <TravelFinanceChart
        budget={trip.budget === null ? null : Number(trip.budget)}
        commitment={bookingSummary.commitment}
        actualSpent={actualSpent}
        bookingPaid={bookingSummary.paid}
        outstanding={bookingSummary.outstanding}
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Trip details</h2>
            <p className="mt-1 text-sm text-muted-foreground">{trip.description || 'No trip notes yet.'}</p>
          </div>
          {destinations.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">Destinations</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {destinations.map((destination) => {
                  const startDay = differenceInCalendarDays(parseISO(destination.start_date), parseISO(trip.start_date)) + 1;
                  const endDay = differenceInCalendarDays(parseISO(destination.end_date), parseISO(trip.start_date)) + 1;
                  const dayLabel = startDay === endDay ? `Day ${startDay}` : `Day ${startDay}–${endDay}`;
                  return (
                    <div key={destination.id} className="rounded-md border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="break-words font-medium">{destination.name}</p>
                        <span className="text-xs text-muted-foreground">{dayLabel}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{formatTripDates(destination.start_date, destination.end_date)}</p>
                      {getDestinationsForDate(destinations, destination.start_date).length > 1 && (
                        <p className="mt-1 text-xs text-muted-foreground">Shares a travel day with another destination.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="inline-flex items-center gap-1 rounded-sm bg-muted px-2.5 py-1.5 capitalize">
              <MapPin className="h-4 w-4" /> {trip.destination}
            </span>
            <span className="rounded-sm bg-muted px-2.5 py-1.5 capitalize">{status}</span>
            {trip.budget !== null && <span className="rounded-sm bg-muted px-2.5 py-1.5">Budget {formatCurrency(Number(trip.budget))}</span>}
          </div>
          {trip.budget !== null && (
            <p className="text-sm text-muted-foreground">
              Remaining budget: <span className="font-medium text-foreground">{formatCurrency(Number(trip.budget) - actualSpent)}</span>
            </p>
          )}
          <div className="border-t pt-4 text-sm text-muted-foreground">
            Booking commitments are planned costs. Actual trip expenses come only from linked expense transactions.
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Daily plan</h2>
              <p className="text-sm text-muted-foreground">{items.length} planned activities</p>
            </div>
          </div>
          {upcoming.length ? (
            <div className="divide-y rounded-md border">
              {upcoming.map((item) => {
                const startDate = dateByDay.get(item.trip_day_id) ?? '';
                const endDate = item.end_date && item.end_date !== startDate ? item.end_date : '';
                return (
                  <button key={item.id} type="button" onClick={() => onEditItem(item)} className="flex w-full items-start gap-3 p-3 text-left hover:bg-muted/50">
                    <span className="min-w-12 text-xs text-muted-foreground">{item.start_time?.slice(0, 5) || 'Any time'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {startDate ? format(parseISO(startDate), 'EEE, d MMM') : ''}
                        {item.start_time ? ` · ${item.start_time.slice(0, 5)}` : ''}
                        {endDate ? ` → ${format(parseISO(endDate), 'EEE, d MMM')}${item.end_time ? ` ${item.end_time.slice(0, 5)}` : ''}` : ''}
                        {' · '}<span className="capitalize">{item.category}</span>
                        {item.location ? ` · ${item.location}` : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Your itinerary is ready for its first activity.</div>
          )}
        </section>
      </div>
    </div>
  );
};

export default TravelOverview;