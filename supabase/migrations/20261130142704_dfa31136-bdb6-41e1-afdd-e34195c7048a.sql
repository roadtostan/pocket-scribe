CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  destination text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  description text,
  budget numeric(14,2),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trips_valid_dates CHECK (end_date >= start_date),
  CONSTRAINT trips_nonnegative_budget CHECK (budget IS NULL OR budget >= 0)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated;
GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage their trips" ON public.trips FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.trip_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  date date NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_days_unique_date UNIQUE (trip_id, date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_days TO authenticated;
GRANT ALL ON public.trip_days TO service_role;
ALTER TABLE public.trip_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage their days" ON public.trip_days FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_days.trip_id AND t.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_days.trip_id AND t.user_id = auth.uid()));

CREATE TABLE public.trip_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_day_id uuid NOT NULL REFERENCES public.trip_days(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'sightseeing',
  location text,
  address text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  start_time time,
  end_time time,
  sort_order integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_items_valid_latitude CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT trip_items_valid_longitude CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  CONSTRAINT trip_items_coordinates_together CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT trip_items_valid_times CHECK (end_time IS NULL OR start_time IS NULL OR end_time >= start_time)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_items TO authenticated;
GRANT ALL ON public.trip_items TO service_role;
ALTER TABLE public.trip_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage their itinerary" ON public.trip_items FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trip_days d JOIN public.trips t ON t.id = d.trip_id WHERE d.id = trip_items.trip_day_id AND t.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.trip_days d JOIN public.trips t ON t.id = d.trip_id WHERE d.id = trip_items.trip_day_id AND t.user_id = auth.uid()));

CREATE TABLE public.trip_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'other',
  supplier text,
  booking_date date,
  total_price numeric(14,2) NOT NULL DEFAULT 0,
  expected_deposit_amount numeric(14,2),
  payment_arrangement text NOT NULL DEFAULT 'full',
  notes text,
  reference_number text,
  receipt_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_bookings_nonnegative_total CHECK (total_price >= 0),
  CONSTRAINT trip_bookings_valid_deposit CHECK (expected_deposit_amount IS NULL OR (expected_deposit_amount >= 0 AND expected_deposit_amount <= total_price)),
  CONSTRAINT trip_bookings_valid_payment_arrangement CHECK (payment_arrangement IN ('full', 'split')),
  CONSTRAINT trip_bookings_id_trip_unique UNIQUE (id, trip_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_bookings TO authenticated;
GRANT ALL ON public.trip_bookings TO service_role;
ALTER TABLE public.trip_bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage bookings" ON public.trip_bookings FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_bookings.trip_id AND t.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_bookings.trip_id AND t.user_id = auth.uid()));

CREATE TABLE public.trip_booking_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.trip_bookings(id) ON DELETE CASCADE,
  trip_item_id uuid NOT NULL REFERENCES public.trip_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_booking_items_unique UNIQUE (booking_id, trip_item_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_booking_items TO authenticated;
GRANT ALL ON public.trip_booking_items TO service_role;
ALTER TABLE public.trip_booking_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage booking itinerary links" ON public.trip_booking_items FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trip_bookings b JOIN public.trips t ON t.id = b.trip_id JOIN public.trip_items i ON i.id = trip_booking_items.trip_item_id JOIN public.trip_days d ON d.id = i.trip_day_id AND d.trip_id = b.trip_id WHERE b.id = trip_booking_items.booking_id AND t.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.trip_bookings b JOIN public.trips t ON t.id = b.trip_id JOIN public.trip_items i ON i.id = trip_booking_items.trip_item_id JOIN public.trip_days d ON d.id = i.trip_day_id AND d.trip_id = b.trip_id WHERE b.id = trip_booking_items.booking_id AND t.user_id = auth.uid()));

CREATE TABLE public.trip_preparations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  title text NOT NULL,
  due_date date,
  is_complete boolean NOT NULL DEFAULT false,
  notes text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_preparations TO authenticated;
GRANT ALL ON public.trip_preparations TO service_role;
ALTER TABLE public.trip_preparations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage preparations" ON public.trip_preparations FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_preparations.trip_id AND t.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_preparations.trip_id AND t.user_id = auth.uid()));

CREATE TABLE public.trip_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  transaction_id uuid NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.trip_bookings(id) ON DELETE SET NULL,
  trip_item_id uuid REFERENCES public.trip_items(id) ON DELETE SET NULL,
  payment_stage text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_transactions_single_trip UNIQUE (transaction_id),
  CONSTRAINT trip_transactions_valid_payment_stage CHECK (payment_stage IS NULL OR payment_stage IN ('direct', 'deposit', 'balance'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_transactions TO authenticated;
GRANT ALL ON public.trip_transactions TO service_role;
ALTER TABLE public.trip_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trip owners manage expense links" ON public.trip_transactions FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_transactions.trip_id AND t.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_transactions.trip_id AND t.user_id = auth.uid()));

CREATE INDEX trips_owner_dates_idx ON public.trips (user_id, start_date, end_date);
CREATE INDEX trip_days_trip_date_idx ON public.trip_days (trip_id, date);
CREATE INDEX trip_items_day_order_idx ON public.trip_items (trip_day_id, sort_order);
CREATE INDEX trip_bookings_trip_idx ON public.trip_bookings (trip_id);
CREATE INDEX trip_preparations_trip_idx ON public.trip_preparations (trip_id, sort_order);
CREATE INDEX trip_transactions_trip_idx ON public.trip_transactions (trip_id);
CREATE INDEX trip_transactions_booking_idx ON public.trip_transactions (booking_id);

CREATE OR REPLACE FUNCTION public.travel_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.travel_validate_day_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  trip_start date;
  trip_end date;
BEGIN
  SELECT start_date, end_date INTO trip_start, trip_end FROM public.trips WHERE id = NEW.trip_id;
  IF trip_start IS NULL OR NEW.date < trip_start OR NEW.date > trip_end THEN
    RAISE EXCEPTION 'Trip day must fall within the trip date range';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.travel_validate_trip_date_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.start_date, NEW.end_date) IS DISTINCT FROM (OLD.start_date, OLD.end_date)
    AND EXISTS (SELECT 1 FROM public.trip_days d WHERE d.trip_id = NEW.id AND (d.date < NEW.start_date OR d.date > NEW.end_date)) THEN
    RAISE EXCEPTION 'Trip dates cannot exclude existing itinerary days';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.travel_validate_booking_item_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  booking_trip uuid;
  item_trip uuid;
BEGIN
  SELECT trip_id INTO booking_trip FROM public.trip_bookings WHERE id = NEW.booking_id;
  SELECT d.trip_id INTO item_trip FROM public.trip_items i JOIN public.trip_days d ON d.id = i.trip_day_id WHERE i.id = NEW.trip_item_id;
  IF booking_trip IS NULL OR item_trip IS NULL OR booking_trip <> item_trip THEN
    RAISE EXCEPTION 'Booking and itinerary activity must belong to the same trip';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.travel_validate_transaction_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  trip_owner uuid;
  linked_book_owner uuid;
  linked_type text;
  booking_trip uuid;
  item_trip uuid;
BEGIN
  SELECT user_id INTO trip_owner FROM public.trips WHERE id = NEW.trip_id;
  IF trip_owner IS NULL OR trip_owner <> auth.uid() THEN
    RAISE EXCEPTION 'Trip must belong to the signed-in user';
  END IF;

  SELECT tx.type, b.user_id INTO linked_type, linked_book_owner
  FROM public.transactions tx
  JOIN public.books b ON b.id = tx.book_id
  WHERE tx.id = NEW.transaction_id;
  IF linked_type IS DISTINCT FROM 'expense' OR linked_book_owner IS DISTINCT FROM trip_owner THEN
    RAISE EXCEPTION 'Only expenses from a finance book owned by the trip owner can be linked';
  END IF;

  IF NEW.booking_id IS NOT NULL THEN
    SELECT trip_id INTO booking_trip FROM public.trip_bookings WHERE id = NEW.booking_id;
    IF booking_trip IS DISTINCT FROM NEW.trip_id THEN
      RAISE EXCEPTION 'Booking must belong to the same trip';
    END IF;
  END IF;

  IF NEW.trip_item_id IS NOT NULL THEN
    SELECT d.trip_id INTO item_trip FROM public.trip_items i JOIN public.trip_days d ON d.id = i.trip_day_id WHERE i.id = NEW.trip_item_id;
    IF item_trip IS DISTINCT FROM NEW.trip_id THEN
      RAISE EXCEPTION 'Itinerary activity must belong to the same trip';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trips_validate_dates_before_update BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.travel_validate_trip_date_changes();
CREATE TRIGGER trip_days_validate_date BEFORE INSERT OR UPDATE OF trip_id, date ON public.trip_days FOR EACH ROW EXECUTE FUNCTION public.travel_validate_day_date();
CREATE TRIGGER trip_booking_items_validate_link BEFORE INSERT OR UPDATE ON public.trip_booking_items FOR EACH ROW EXECUTE FUNCTION public.travel_validate_booking_item_link();
CREATE TRIGGER trip_transactions_validate_link BEFORE INSERT OR UPDATE ON public.trip_transactions FOR EACH ROW EXECUTE FUNCTION public.travel_validate_transaction_link();

CREATE TRIGGER trips_set_updated_at BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
CREATE TRIGGER trip_days_set_updated_at BEFORE UPDATE ON public.trip_days FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
CREATE TRIGGER trip_items_set_updated_at BEFORE UPDATE ON public.trip_items FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
CREATE TRIGGER trip_bookings_set_updated_at BEFORE UPDATE ON public.trip_bookings FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
CREATE TRIGGER trip_booking_items_set_updated_at BEFORE UPDATE ON public.trip_booking_items FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
CREATE TRIGGER trip_preparations_set_updated_at BEFORE UPDATE ON public.trip_preparations FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
CREATE TRIGGER trip_transactions_set_updated_at BEFORE UPDATE ON public.trip_transactions FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();