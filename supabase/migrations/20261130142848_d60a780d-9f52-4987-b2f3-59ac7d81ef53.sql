CREATE INDEX IF NOT EXISTS trip_booking_items_trip_item_idx ON public.trip_booking_items (trip_item_id);
CREATE INDEX IF NOT EXISTS trip_transactions_trip_item_idx ON public.trip_transactions (trip_item_id);

DROP POLICY IF EXISTS "Trip owners manage their trips" ON public.trips;
CREATE POLICY "Trip owners manage their trips" ON public.trips FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Trip owners manage their days" ON public.trip_days;
CREATE POLICY "Trip owners manage their days" ON public.trip_days FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_days.trip_id AND t.user_id = (SELECT auth.uid()))) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_days.trip_id AND t.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Trip owners manage their itinerary" ON public.trip_items;
CREATE POLICY "Trip owners manage their itinerary" ON public.trip_items FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trip_days d JOIN public.trips t ON t.id = d.trip_id WHERE d.id = trip_items.trip_day_id AND t.user_id = (SELECT auth.uid()))) WITH CHECK (EXISTS (SELECT 1 FROM public.trip_days d JOIN public.trips t ON t.id = d.trip_id WHERE d.id = trip_items.trip_day_id AND t.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Trip owners manage bookings" ON public.trip_bookings;
CREATE POLICY "Trip owners manage bookings" ON public.trip_bookings FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_bookings.trip_id AND t.user_id = (SELECT auth.uid()))) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_bookings.trip_id AND t.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Trip owners manage booking itinerary links" ON public.trip_booking_items;
CREATE POLICY "Trip owners manage booking itinerary links" ON public.trip_booking_items FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trip_bookings b JOIN public.trips t ON t.id = b.trip_id JOIN public.trip_items i ON i.id = trip_booking_items.trip_item_id JOIN public.trip_days d ON d.id = i.trip_day_id AND d.trip_id = b.trip_id WHERE b.id = trip_booking_items.booking_id AND t.user_id = (SELECT auth.uid()))) WITH CHECK (EXISTS (SELECT 1 FROM public.trip_bookings b JOIN public.trips t ON t.id = b.trip_id JOIN public.trip_items i ON i.id = trip_booking_items.trip_item_id JOIN public.trip_days d ON d.id = i.trip_day_id AND d.trip_id = b.trip_id WHERE b.id = trip_booking_items.booking_id AND t.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Trip owners manage preparations" ON public.trip_preparations;
CREATE POLICY "Trip owners manage preparations" ON public.trip_preparations FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_preparations.trip_id AND t.user_id = (SELECT auth.uid()))) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_preparations.trip_id AND t.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Trip owners manage expense links" ON public.trip_transactions;
CREATE POLICY "Trip owners manage expense links" ON public.trip_transactions FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_transactions.trip_id AND t.user_id = (SELECT auth.uid()))) WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_transactions.trip_id AND t.user_id = (SELECT auth.uid())));