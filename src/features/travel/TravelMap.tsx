import { useEffect, useMemo, useState } from 'react';
import L, { type LatLngTuple } from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { ExternalLink, Pencil } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Trip, TripDay, TripItem } from './types';
import { useOsrmRoutes } from './useOsrmRoutes';
import './travel-map.css';
import 'leaflet/dist/leaflet.css';

interface TravelMapProps {
  trip: Trip;
  days: TripDay[];
  items: TripItem[];
  onEditItem: (item: TripItem) => void;
}

const MapBounds = ({ points, selectedPoint }: { points: LatLngTuple[]; selectedPoint?: LatLngTuple }) => {
  const map = useMap();
  useEffect(() => {
    if (selectedPoint) map.setView(selectedPoint, Math.max(map.getZoom(), 12), { animate: true });
    else if (points.length > 1) map.fitBounds(points, { padding: [24, 24] });
    else if (points.length === 1) map.setView(points[0], 12);
  }, [map, points, selectedPoint]);
  return null;
};

const TravelMap = ({ trip, days, items, onEditItem }: TravelMapProps) => {
  const [filterDate, setFilterDate] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dayDate = useMemo(() => new Map(days.map((day) => [day.id, day.date])), [days]);
  const stops = useMemo(() => items
    .filter((item) => item.latitude !== null && item.longitude !== null)
    .filter((item) => !filterDate || dayDate.get(item.trip_day_id) === filterDate)
    .sort((a, b) => (dayDate.get(a.trip_day_id) ?? '').localeCompare(dayDate.get(b.trip_day_id) ?? '') || a.sort_order - b.sort_order), [dayDate, filterDate, items]);
  const points = useMemo<LatLngTuple[]>(() => stops.flatMap((item) => item.latitude !== null && item.longitude !== null ? [[item.latitude, item.longitude] as LatLngTuple] : []), [stops]);
  const routeGroups = useMemo(() => {
    const grouped = new Map<string, LatLngTuple[]>();
    for (const stop of stops) {
      if (stop.latitude === null || stop.longitude === null) continue;
      const key = filterDate ? 'filtered' : dayDate.get(stop.trip_day_id) ?? 'unscheduled';
      const group = grouped.get(key) ?? [];
      group.push([stop.latitude, stop.longitude]);
      grouped.set(key, group);
    }
    return [...grouped.entries()].map(([key, groupPoints]) => ({ key, points: groupPoints }));
  }, [dayDate, filterDate, stops]);
  const { routes, loading: routeLoading, hasFallback, routeMode } = useOsrmRoutes(routeGroups);
  const selectedStop = stops.find((item) => item.id === selectedId);
  const selectedPoint: LatLngTuple | undefined = selectedStop?.latitude !== null && selectedStop?.longitude !== null && selectedStop
    ? [selectedStop.latitude, selectedStop.longitude] as LatLngTuple
    : undefined;
  const tileUrl = import.meta.env.VITE_TRAVEL_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  const directionsUrl = stops.length
    ? `https://www.google.com/maps/dir/${stops.map((item) => `${item.latitude},${item.longitude}`).join('/')}`
    : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Map & route</h2>
          <p className="text-sm text-muted-foreground">
            {stops.length} mapped stops in itinerary order
            {routeLoading && <span className="ml-2 text-xs">· calculating route…</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input aria-label="Filter map by date" type="date" min={trip.start_date} max={trip.end_date} value={filterDate} onChange={(event) => setFilterDate(event.target.value)} className="w-40" />
          {filterDate && <Button variant="outline" size="sm" onClick={() => setFilterDate('')}>All days</Button>}
          {directionsUrl && <Button asChild variant="outline" size="sm"><a href={directionsUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" /> Directions</a></Button>}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(220px,0.75fr)_minmax(0,1.5fr)]">
        <div className="max-h-[460px] divide-y overflow-y-auto rounded-md border">
      {stops.length ? stops.map((item, index) => (
            <div key={item.id} className={`flex items-start gap-3 p-3 ${selectedId === item.id ? 'bg-muted/70' : ''}`}>
              <Button variant={selectedId === item.id ? 'secondary' : 'outline'} size="icon" className="h-8 w-8 shrink-0" aria-label={`Highlight stop ${index + 1}`} onClick={() => setSelectedId(item.id)}>{index + 1}</Button>
              <Button variant="ghost" onClick={() => setSelectedId(item.id)} className="h-auto min-w-0 flex-1 justify-start px-0 py-0 text-left">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="block truncate text-xs capitalize text-muted-foreground">{item.location || item.address || item.category}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{dayDate.get(item.trip_day_id) ? format(parseISO(dayDate.get(item.trip_day_id) as string), 'EEE, d MMM') : ''}</span>
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Edit ${item.name}`} onClick={() => onEditItem(item)}><Pencil className="h-4 w-4" /></Button>
            </div>
          )) : (
            <div className="p-5 text-sm text-muted-foreground">No activities with map coordinates{filterDate ? ' on this date' : ''}.</div>
          )}
        </div>

        <div className="h-[320px] overflow-hidden rounded-md border sm:h-[420px]">
          <MapContainer center={points[0] ?? [0, 0]} zoom={points.length ? 11 : 2} scrollWheelZoom className="h-full w-full">
            <TileLayer url={tileUrl} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
            <MapBounds points={points} selectedPoint={selectedPoint} />
            {routeGroups.map((group) => {
              if (group.points.length < 2) return null;
              const route = routes.get(group.key);
              const positions = route?.positions ?? group.points;
              const isOsrmRoute = route?.mode === 'osrm';
              return (
                <Polyline
                  key={group.key}
                  positions={positions}
                  pathOptions={{
                    color: 'hsl(var(--primary))',
                    weight: 3,
                    opacity: isOsrmRoute ? 0.8 : 0.55,
                    dashArray: isOsrmRoute ? undefined : '6 8',
                  }}
                />
              );
            })}
            {stops.map((item, index) => {
              if (item.latitude === null || item.longitude === null) return null;
              const icon = L.divIcon({
                html: `<span>${index + 1}</span>`,
                className: `travel-map-marker${selectedId === item.id ? ' is-active' : ''}`,
                iconSize: [30, 30],
                iconAnchor: [15, 15],
              });
              return (
                <Marker key={item.id} position={[item.latitude, item.longitude]} icon={icon} eventHandlers={{ click: () => setSelectedId(item.id) }}>
                  <Popup>
                    <strong>{item.name}</strong>
                    <br />
                    {item.location || item.address || item.category}
                    <br />
                    <Button className="mt-1 h-auto px-0 py-0 text-primary underline" variant="link" size="sm" type="button" onClick={() => onEditItem(item)}>Edit activity</Button>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Map tiles use OpenStreetMap unless a tile URL is configured for this app. Routes are calculated per day with OSRM{' '}
        {routeMode === 'osrm' ? 'when available' : '(disabled)'}; dashed lines are straight-line fallbacks.
        {hasFallback && routeMode === 'osrm' && ' The routing service did not respond for some days.'}
      </p>
    </div>
  );
};

export default TravelMap;