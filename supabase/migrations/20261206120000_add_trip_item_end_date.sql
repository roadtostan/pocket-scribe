-- Activities can span multiple days. `trip_day_id` still points at the start day;
-- `end_date` is null for single-day activities and set to the final day otherwise.
ALTER TABLE public.trip_items
  ADD COLUMN IF NOT EXISTS end_date date;

-- The old check rejected overnight activities (end_time < start_time).
ALTER TABLE public.trip_items
  DROP CONSTRAINT IF EXISTS trip_items_valid_times;

-- Earlier end times are only valid when the activity ends on a later date.
ALTER TABLE public.trip_items
  ADD CONSTRAINT trip_items_valid_times
  CHECK (end_time IS NULL OR start_time IS NULL OR end_time >= start_time OR end_date IS NOT NULL);

CREATE OR REPLACE FUNCTION public.travel_validate_item_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  start_date date;
  trip_start date;
  trip_end date;
BEGIN
  SELECT d.date, t.start_date, t.end_date
    INTO start_date, trip_start, trip_end
  FROM public.trip_days d
  JOIN public.trips t ON t.id = d.trip_id
  WHERE d.id = NEW.trip_day_id;

  IF start_date IS NULL THEN
    RAISE EXCEPTION 'Itinerary day not found';
  END IF;

  IF NEW.end_date IS NOT NULL AND NEW.end_date < start_date THEN
    RAISE EXCEPTION 'Activity end date must be on or after its start date';
  END IF;

  IF NEW.end_date IS NOT NULL AND (NEW.end_date < trip_start OR NEW.end_date > trip_end) THEN
    RAISE EXCEPTION 'Activity end date must fall within the trip date range';
  END IF;

  IF (NEW.end_date IS NULL OR NEW.end_date = start_date)
    AND NEW.start_time IS NOT NULL
    AND NEW.end_time IS NOT NULL
    AND NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'Activity end time must be later than start time on the same day';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trip_items_validate_dates ON public.trip_items;
CREATE TRIGGER trip_items_validate_dates
  BEFORE INSERT OR UPDATE OF trip_day_id, end_date, start_time, end_time ON public.trip_items
  FOR EACH ROW EXECUTE FUNCTION public.travel_validate_item_dates();

CREATE INDEX IF NOT EXISTS trip_items_end_date_idx ON public.trip_items (end_date)
  WHERE end_date IS NOT NULL;

-- Keep trip date changes from excluding a multi-day activity's end date.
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
      OR EXISTS (
        SELECT 1 FROM public.trip_items i
        JOIN public.trip_days d ON d.id = i.trip_day_id
        WHERE d.trip_id = NEW.id
          AND i.end_date IS NOT NULL
          AND (i.end_date < NEW.start_date OR i.end_date > NEW.end_date)
      )
    ) THEN
    RAISE EXCEPTION 'Trip dates cannot exclude existing itinerary days, activities, or destinations';
  END IF;
  RETURN NEW;
END;
$$;
