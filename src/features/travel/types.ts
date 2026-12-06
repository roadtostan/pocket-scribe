export interface Trip {
  id: string;
  user_id: string;
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
  description: string | null;
  budget: number | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TripDay {
  id: string;
  trip_id: string;
  date: string;
  notes: string | null;
}

export interface TripDestination {
  id: string;
  trip_id: string;
  name: string;
  start_date: string;
  end_date: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TripDestinationDraft {
  id?: string;
  name: string;
  start_date: string;
  end_date: string;
}

export interface TripSaveValues {
  name: string;
  start_date: string;
  end_date: string;
  description: string;
  budget: number | null;
  destinations: TripDestinationDraft[];
}

export interface TripItem {
  id: string;
  trip_day_id: string;
  name: string;
  category: string;
  location: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  start_time: string | null;
  end_time: string | null;
  end_date: string | null;
  sort_order: number;
  notes: string | null;
}

export interface TripBooking {
  id: string;
  trip_id: string;
  name: string;
  category: string;
  supplier: string | null;
  booking_date: string | null;
  total_price: number;
  expected_deposit_amount: number | null;
  payment_arrangement: 'full' | 'split';
  notes: string | null;
  reference_number: string | null;
  receipt_url: string | null;
}

export interface TripBookingItem {
  id: string;
  booking_id: string;
  trip_item_id: string;
}

export interface TripPreparation {
  id: string;
  trip_id: string;
  title: string;
  due_date: string | null;
  is_complete: boolean;
  notes: string | null;
  sort_order: number;
}

export interface TripTransactionLink {
  id: string;
  trip_id: string;
  transaction_id: string;
  booking_id: string | null;
  trip_item_id: string | null;
  payment_stage: 'direct' | 'deposit' | 'balance' | null;
}

export interface LinkedExpense extends TripTransactionLink {
  amount: number;
  date: string;
  description: string;
  category_id: string;
  category_name: string;
}

export interface AvailableExpense {
  id: string;
  amount: number;
  date: string;
  description: string;
  category_id: string;
  category_name: string;
}

export interface SuggestedTrip {
  id: string;
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
}

export interface SuggestedTripItem {
  id: string;
  name: string;
  category: string;
  start_time: string | null;
}

export interface TripWorkspaceData {
  trip: Trip;
  destinations: TripDestination[];
  days: TripDay[];
  items: TripItem[];
  bookings: TripBooking[];
  bookingItems: TripBookingItem[];
  preparations: TripPreparation[];
  links: TripTransactionLink[];
  expenses: LinkedExpense[];
  ownedBookIds: string[];
}

export const activityCategories = [
  'transportation',
  'accommodation',
  'food',
  'sightseeing',
  'shopping',
  'other',
] as const;

export const bookingCategories = [
  'hotel',
  'flight',
  'train',
  'bus',
  'car rental',
  'motorcycle rental',
  'attraction ticket',
  'other',
] as const;