import { format, parseISO } from 'date-fns';
import { formatCurrency } from '@/lib/formatCurrency';
import type { Trip, TripBooking } from './types';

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
  destination: string;
  startDate: string;
  endDate: string;
  budget: string;
}): string | null {
  if (!values.name.trim()) return 'Enter a trip name.';
  if (!values.destination.trim()) return 'Enter a destination.';
  if (!values.startDate || !values.endDate) return 'Choose both travel dates.';
  if (values.endDate < values.startDate) return 'The end date must be on or after the start date.';
  if (values.budget.trim() && (!Number.isFinite(Number(values.budget)) || Number(values.budget) < 0)) {
    return 'Budget must be zero or more.';
  }
  return null;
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