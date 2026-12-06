import { useEffect, useMemo, useState } from 'react';
import L, { type LatLngTuple } from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { MapPin, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import './travel-map.css';
import 'leaflet/dist/leaflet.css';

interface ActivityLocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  destination?: string;
  onChange: (latitude: number, longitude: number) => void;
  onSelectPlace?: (label: string) => void;
  onClear: () => void;
}

interface GeocodeResult {
  display_name: string;
  lat: string;
  lon: string;
}

interface GeocodeBias {
  latitude: number;
  longitude: number;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    city?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

const geocodeCache = new Map<string, GeocodeResult[]>();
// A custom URL keeps the old Nominatim-compatible behaviour. Without one we
// default to Photon, which allows direct browser requests (CORS) without a key.
const customGeocodeUrl = import.meta.env.VITE_TRAVEL_GEOCODE_URL;
const photonUrl = 'https://photon.komoot.io/api/';

function photonLabel(feature: PhotonFeature): string {
  const properties = feature.properties ?? {};
  const street = [properties.street, properties.housenumber].filter(Boolean).join(' ');
  const parts = [
    properties.name,
    street,
    properties.district,
    properties.city,
    properties.state,
    properties.postcode,
    properties.country,
  ].flatMap((part) => part?.trim() ? [part.trim()] : []);
  return [...new Set(parts)].join(', ');
}

async function searchPhoton(query: string, signal: AbortSignal, bias?: GeocodeBias): Promise<GeocodeResult[]> {
  const url = new URL(photonUrl);
  url.searchParams.set('q', query.trim());
  url.searchParams.set('limit', '5');
  url.searchParams.set('lang', 'en');
  if (bias) {
    url.searchParams.set('lat', String(bias.latitude));
    url.searchParams.set('lon', String(bias.longitude));
    url.searchParams.set('zoom', '9');
  }
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  const data = await response.json() as { features?: PhotonFeature[] };
  return (data.features ?? []).flatMap((feature) => {
    const coordinates = feature.geometry?.coordinates;
    if (!coordinates || coordinates.length < 2) return [];
    return [{
      display_name: photonLabel(feature),
      lat: String(coordinates[1]),
      lon: String(coordinates[0]),
    }];
  }).filter((result) => result.display_name);
}

async function searchNominatim(query: string, signal: AbortSignal, baseUrl: string): Promise<GeocodeResult[]> {
  const url = new URL('/search', baseUrl);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '5');
  url.searchParams.set('accept-language', 'en');
  url.searchParams.set('q', query.trim());
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  return await response.json() as GeocodeResult[];
}

async function searchPlaces(query: string, signal: AbortSignal, bias?: GeocodeBias): Promise<GeocodeResult[]> {
  const key = query.trim().toLowerCase();
  if (!key) return [];
  const cacheKey = bias ? `${key}@${bias.latitude.toFixed(2)},${bias.longitude.toFixed(2)}` : key;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;
  const results = customGeocodeUrl
    ? await searchNominatim(query, signal, customGeocodeUrl)
    : await searchPhoton(query, signal, bias);
  geocodeCache.set(cacheKey, results);
  return results;
}

const MapClickHandler = ({ onChange }: { onChange: (latitude: number, longitude: number) => void }) => {
  useMapEvents({
    click(event) {
      onChange(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
};

const MapFocus = ({ center, zoom }: { center: LatLngTuple; zoom: number }) => {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    map.setView(center, zoom, { animate: true });
  }, [center, map, zoom]);
  return null;
};

const ActivityLocationPicker = ({ latitude, longitude, destination, onChange, onSelectPlace, onClear }: ActivityLocationPickerProps) => {
  const pin = useMemo<LatLngTuple | null>(
    () => latitude !== null && longitude !== null ? [latitude, longitude] : null,
    [latitude, longitude],
  );
  const hasPin = pin !== null;
  const initialCenter = useMemo<LatLngTuple>(() => pin ?? [20, 0], [pin]);
  const [center, setCenter] = useState<LatLngTuple>(initialCenter);
  const [zoom, setZoom] = useState(pin ? 13 : 2);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [destinationCenter, setDestinationCenter] = useState<LatLngTuple | null>(null);
  const markerIcon = useMemo(() => L.divIcon({
    className: 'travel-location-pin',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  }), []);
  const tileUrl = import.meta.env.VITE_TRAVEL_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  useEffect(() => {
    if (!destination?.trim()) {
      setDestinationCenter(null);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    searchPlaces(destination, controller.signal)
      .then((matches) => {
        const first = matches[0];
        if (!cancelled && first) setDestinationCenter([Number(first.lat), Number(first.lon)]);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [destination]);

  useEffect(() => {
    if (pin) {
      setCenter(pin);
      setZoom(13);
      return;
    }
    if (destinationCenter) {
      setCenter(destinationCenter);
      setZoom(11);
    }
  }, [destinationCenter, pin]);

  const submitSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchError('');
    const controller = new AbortController();
    try {
      const bias = destinationCenter ? { latitude: destinationCenter[0], longitude: destinationCenter[1] } : undefined;
      const matches = await searchPlaces(query, controller.signal, bias);
      setResults(matches);
      if (!matches.length) setSearchError('No places found. Try a more specific name.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setSearchError(error instanceof Error ? error.message : 'Could not search places.');
    } finally {
      setSearching(false);
    }
  };

  const chooseResult = (result: GeocodeResult) => {
    const next: LatLngTuple = [Number(result.lat), Number(result.lon)];
    setCenter(next);
    setZoom(13);
    onChange(next[0], next[1]);
    onSelectPlace?.(result.display_name);
    setQuery(result.display_name);
    setResults([]);
    setSearchError('');
  };

  const changePin = (nextLatitude: number, nextLongitude: number) => {
    onChange(nextLatitude, nextLongitude);
    setCenter([nextLatitude, nextLongitude]);
    setZoom(13);
  };

  return (
    <div className="space-y-3 rounded-md border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Pin location</p>
          <p className="text-xs text-muted-foreground">Search a place to fill the location field, or click the map and drag the pin.</p>
        </div>
        {hasPin && (
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            <X className="mr-1 h-4 w-4" /> Clear pin
          </Button>
        )}
      </div>

      <div className="flex gap-2">
        <Input
          aria-label="Search for a place"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void submitSearch();
            }
          }}
          placeholder="Search a place or address"
        />
        <Button type="button" variant="outline" size="icon" aria-label="Search places" disabled={searching || !query.trim()} onClick={() => void submitSearch()}>
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </Button>
      </div>
      {searching && <p className="text-xs text-muted-foreground">Searching{destination ? ` near ${destination}` : ''}…</p>}
      {searchError && <p role="alert" className="text-xs text-destructive">{searchError}</p>}
      {results.length > 0 && (
        <div className="max-h-36 divide-y overflow-y-auto rounded-md border bg-background">
          {results.map((result) => (
            <button
              key={`${result.lat},${result.lon}`}
              type="button"
              className="block w-full px-3 py-2 text-left text-xs hover:bg-muted"
              onClick={() => chooseResult(result)}
            >
              {result.display_name}
            </button>
          ))}
        </div>
      )}

      <div className="h-[220px] overflow-hidden rounded-md border">
        <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="h-full w-full">
          <TileLayer url={tileUrl} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
          <MapFocus center={center} zoom={zoom} />
          <MapClickHandler onChange={changePin} />
          {pin && (
            <Marker
              position={pin}
              icon={markerIcon}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const point = (event.target as L.Marker).getLatLng();
                  changePin(point.lat, point.lng);
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5" />
        {pin ? `${pin[0].toFixed(6)}, ${pin[1].toFixed(6)}` : 'No coordinates selected yet.'}
      </p>
    </div>
  );
};

export default ActivityLocationPicker;
