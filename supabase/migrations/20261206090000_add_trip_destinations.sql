CREATE TABLE public.trip_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_destinations_valid_dates CHECK (end_date >= start_date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_destinations TO authenticated;
GRANT ALL ON public.trip_destinations TO service_role;
ALTER TABLE public.trip_destinations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trip owners manage their destinations"
  ON public.trip_destinations
  FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_destinations.trip_id AND t.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_destinations.trip_id AND t.user_id = auth.uid()));

CREATE INDEX trip_destinations_trip_order_idx ON public.trip_destinations (trip_id, sort_order);
CREATE INDEX trip_destinations_trip_dates_idx ON public.trip_destinations (trip_id, start_date, end_date);

-- Existing trips keep working as a single destination covering the full trip.
INSERT INTO public.trip_destinations (trip_id, name, start_date, end_date, sort_order)
SELECT t.id, t.destination, t.start_date, t.end_date, 0
FROM public.trips t
WHERE NOT EXISTS (
  SELECT 1 FROM public.trip_destinations d WHERE d.trip_id = t.id
);

CREATE OR REPLACE FUNCTION public.travel_validate_destination_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  trip_start date;
  trip_end date;
BEGIN
  SELECT start_date, end_date INTO trip_start, trip_end FROM public.trips WHERE id = NEW.trip_id;
  IF trip_start IS NULL OR NEW.start_date < trip_start OR NEW.end_date > trip_end OR NEW.end_date < NEW.start_date THEN
    RAISE EXCEPTION 'Destination dates must fall within the trip date range';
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
    AND (
      EXISTS (SELECT 1 FROM public.trip_days d WHERE d.trip_id = NEW.id AND (d.date < NEW.start_date OR d.date > NEW.end_date))
      OR EXISTS (
        SELECT 1 FROM public.trip_destinations d
        WHERE d.trip_id = NEW.id
          AND (d.start_date < NEW.start_date OR d.end_date > NEW.end_date)
      )
    ) THEN
    RAISE EXCEPTION 'Trip dates cannot exclude existing itinerary days or destinations';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trip_destinations_validate_dates
  BEFORE INSERT OR UPDATE OF trip_id, start_date, end_date ON public.trip_destinations
  FOR EACH ROW EXECUTE FUNCTION public.travel_validate_destination_dates();

CREATE TRIGGER trip_destinations_set_updated_at
  BEFORE UPDATE ON public.trip_destinations
  FOR EACH ROW EXECUTE FUNCTION public.travel_set_updated_at();
