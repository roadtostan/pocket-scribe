import { format, parseISO } from 'date-fns';
import { formatCurrency } from '@/lib/formatCurrency';
import type { Trip, TripBooking, TripDay, TripDestination, TripDestinationDraft, TripItem } from './types';

export type TripStatus = 'upcoming' | 'ongoing' | 'completed';

export function getTripStatus(trip: Pick<Trip, 'start_date' | 'end_date'>, today = new Date()): TripStatus {
  const todayKey = format(today, 'yyyy-MM-dd');
  if (todayKey < trip.start_date) return 'upcoming';
  if (todayKey > trip.end_date) return 'completed';
  return 'ongoing';
}

export function formatTripDates(startDate: string, endDate: string): string {
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (startDate === endDate) return format(start, 'd MMM yyyy');
  return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
}

export function validateTripFields(values: {
  name: string;
  startDate: string;
  endDate: string;
  budget: string;
  destinations: TripDestinationDraft[];
}): string | null {
  if (!values.name.trim()) return 'Enter a trip name.';
  if (!values.startDate || !values.endDate) return 'Choose both travel dates.';
  if (values.endDate < values.startDate) return 'The end date must be on or after the start date.';
  if (values.budget.trim() && (!Number.isFinite(Number(values.budget)) || Number(values.budget) < 0)) {
    return 'Budget must be zero or more.';
  }
  if (!values.destinations.length) return 'Add at least one destination.';
  for (const [index, destination] of values.destinations.entries()) {
    if (!destination.name.trim()) return `Enter a name for destination ${index + 1}.`;
    if (!destination.start_date || !destination.end_date) return `Choose dates for destination ${index + 1}.`;
    if (destination.end_date < destination.start_date) return `Destination ${index + 1}: the end date must be on or after the start date.`;
    if (destination.start_date < values.startDate || destination.end_date > values.endDate) {
      return `Destination ${index + 1} must stay within the trip dates.`;
    }
  }
  return null;
}

export function getDestinationsForDate(
  destinations: Array<Pick<TripDestination, 'name' | 'start_date' | 'end_date' | 'sort_order'>>,
  date: string,
) {
  return destinations
    .filter((destination) => date >= destination.start_date && date <= destination.end_date)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.sort_order - b.sort_order);
}

export function getDestinationLabel(
  destinations: Array<Pick<TripDestination, 'name' | 'start_date' | 'end_date' | 'sort_order'>>,
  date: string,
): string {
  return getDestinationsForDate(destinations, date).map((destination) => destination.name).join(' → ');
}

export function formatActivityDateRange(startDate: string, endDate: string): string {
  if (!startDate) return 'Choose dates';
  const end = endDate || startDate;
  if (end === startDate) return format(parseISO(startDate), 'd MMM yyyy');
  const start = parseISO(startDate);
  const finish = parseISO(end);
  if (format(start, 'yyyy-MM') === format(finish, 'yyyy-MM')) return `${format(start, 'd')}–${format(finish, 'd MMM yyyy')}`;
  if (format(start, 'yyyy') === format(finish, 'yyyy')) return `${format(start, 'd MMM')} – ${format(finish, 'd MMM yyyy')}`;
  return `${format(start, 'd MMM yyyy')} – ${format(finish, 'd MMM yyyy')}`;
}

export function formatActivitySchedule(
  startDate: string,
  startTime: string | null,
  endDate: string | null,
  endTime: string | null,
): string {
  const multiDay = Boolean(endDate && endDate !== startDate);
  if (!startTime && !endTime) {
    return multiDay ? `${format(parseISO(startDate), 'd MMM')} – ${format(parseISO(endDate as string), 'd MMM')}` : '';
  }
  if (!multiDay) {
    if (startTime && !endTime) return `From ${startTime}`;
    if (!startTime && endTime) return `Until ${endTime}`;
    return `${startTime}–${endTime}`;
  }
  const startLabel = startTime ? `${format(parseISO(startDate), 'd MMM')} ${startTime}` : format(parseISO(startDate), 'd MMM');
  const endLabel = endTime ? `${format(parseISO(endDate as string), 'd MMM')} ${endTime}` : format(parseISO(endDate as string), 'd MMM');
  return `${startLabel} → ${endLabel}`;
}

export function formatActivityDuration(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
): string {
  if (!startTime || !endTime) return '';
  const start = parseISO(`${startDate}T${startTime}`);
  const end = parseISO(`${endDate || startDate}T${endTime}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
  if (minutes <= 0) return '';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainder = minutes % 60;
  if (days) return `${days}d${hours ? ` ${hours}h` : ''}`;
  if (!hours) return `${remainder}m`;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

export const activityCategoryStyles: Record<string, { surface: string; border: string; dot: string }> = {
  transportation: { surface: 'bg-sky-500/10', border: 'border-sky-500/30', dot: 'bg-sky-500' },
  accommodation: { surface: 'bg-violet-500/10', border: 'border-violet-500/30', dot: 'bg-violet-500' },
  food: { surface: 'bg-amber-500/10', border: 'border-amber-500/30', dot: 'bg-amber-500' },
  sightseeing: { surface: 'bg-emerald-500/10', border: 'border-emerald-500/30', dot: 'bg-emerald-500' },
  shopping: { surface: 'bg-pink-500/10', border: 'border-pink-500/30', dot: 'bg-pink-500' },
  other: { surface: 'bg-muted', border: 'border-border', dot: 'bg-muted-foreground' },
};

export function getActivityCategoryStyle(category: string) {
  return activityCategoryStyles[category] ?? activityCategoryStyles.other;
}

export function validateBookingAmounts(totalPrice: number, depositAmount: number | null): string | null {
  if (!Number.isFinite(totalPrice) || totalPrice < 0) return 'Booking total must be zero or more.';
  if (depositAmount !== null && (!Number.isFinite(depositAmount) || depositAmount < 0 || depositAmount > totalPrice)) {
    return 'Deposit must be zero or less than the booking total.';
  }
  return null;
}

export function summarizeBookingPayments(totalPrice: number, paymentAmounts: number[]) {
  const paid = paymentAmounts.reduce((sum, amount) => sum + Math.max(0, amount), 0);
  return {
    paid,
    remaining: Math.max(0, totalPrice - paid),
    isPaid: paid >= totalPrice,
    isOverpaid: paid > totalPrice,
  };
}

export type BookingPaymentStatus = 'unpaid' | 'partial' | 'deposit-paid' | 'paid' | 'overpaid';

export function getBookingPaymentStatus(
  booking: Pick<TripBooking, 'total_price' | 'payment_arrangement' | 'expected_deposit_amount'>,
  paid: number,
): BookingPaymentStatus {
  const total = Number(booking.total_price);
  if (paid > total) return 'overpaid';
  if (paid >= total) return 'paid';
  if (paid <= 0) return 'unpaid';
  const deposit = booking.expected_deposit_amount === null ? null : Number(booking.expected_deposit_amount);
  if (booking.payment_arrangement === 'split' && deposit !== null && deposit > 0 && paid >= deposit) return 'deposit-paid';
  return 'partial';
}

export function compareTripItemsBySchedule(
  a: TripItem,
  b: TripItem,
  dateByDay: Map<string, string>,
): number {
  const dateCompare = (dateByDay.get(a.trip_day_id) ?? '9999-12-31').localeCompare(dateByDay.get(b.trip_day_id) ?? '9999-12-31');
  if (dateCompare) return dateCompare;
  // Activities without a start time go after timed activities on the same day.
  const timeCompare = (a.start_time ?? '99:99:99').localeCompare(b.start_time ?? '99:99:99');
  if (timeCompare) return timeCompare;
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

export function sortTripItemsBySchedule(items: TripItem[], days: TripDay[]): TripItem[] {
  const dateByDay = new Map(days.map((day) => [day.id, day.date]));
  return [...items].sort((a, b) => compareTripItemsBySchedule(a, b, dateByDay));
}

export function summarizeBookings(bookings: TripBooking[], expenses: Array<{ booking_id: string | null; amount: number }>) {
  const commitment = bookings.reduce((sum, booking) => sum + Number(booking.total_price || 0), 0);
  const payments = expenses.filter((expense) => expense.booking_id !== null);
  const paid = payments.reduce((sum, expense) => sum + expense.amount, 0);
  const outstanding = bookings.reduce((sum, booking) => {
    const bookingPaid = payments
      .filter((payment) => payment.booking_id === booking.id)
      .reduce((bookingSum, payment) => bookingSum + payment.amount, 0);
    return sum + Math.max(0, Number(booking.total_price) - bookingPaid);
  }, 0);
  return { commitment, paid, outstanding };
}

export { formatCurrency };