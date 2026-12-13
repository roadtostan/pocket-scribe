import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import L, { type LatLngTuple } from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Check, ChevronDown, Copy, Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

interface OpenMeteoResult {
  name?: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  admin1?: string;
  admin2?: string;
}

interface OpenMeteoResponse {
  results?: OpenMeteoResult[];
}

const geocodeCache = new Map<string, GeocodeResult[]>();
// Photon (photon.komoot.io) now fails from the hosted origin, so Nominatim is
// the default geocoder. A custom URL still overrides it and is treated as a
// Nominatim-compatible endpoint. Open-Meteo is the fallback because it also
// allows direct browser (CORS) requests without an API key.
const nominatimBaseUrl = (import.meta.env.VITE_TRAVEL_GEOCODE_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, '');
const openMeteoUrl = 'https://geocoding-api.open-meteo.com/v1/search';
const NOMINATIM_MIN_INTERVAL_MS = 1100;

let lastNominatimRequestAt = 0;

const isAbortError = (error: unknown): boolean =>
  (error instanceof DOMException && error.name === 'AbortError') ||
  (error instanceof Error && error.name === 'AbortError');

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function throttleNominatim(signal: AbortSignal): Promise<void> {
  const elapsed = Date.now() - lastNominatimRequestAt;
  if (elapsed < NOMINATIM_MIN_INTERVAL_MS) {
    await wait(NOMINATIM_MIN_INTERVAL_MS - elapsed);
  }
  if (signal.aborted) throw new DOMException('The search was cancelled.', 'AbortError');
  lastNominatimRequestAt = Date.now();
}

async function searchNominatim(
  query: string,
  signal: AbortSignal,
  bias?: GeocodeBias,
): Promise<GeocodeResult[]> {
  await throttleNominatim(signal);
  const base = nominatimBaseUrl.endsWith('/') ? nominatimBaseUrl : `${nominatimBaseUrl}/`;
  const url = new URL('search', base);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '5');
  url.searchParams.set('accept-language', 'en');
  url.searchParams.set('q', query.trim());
  if (bias) {
    // Prefer results near the destination without excluding other matches.
    const delta = 0.75;
    url.searchParams.set('viewbox', [
      bias.longitude - delta,
      bias.latitude + delta,
      bias.longitude + delta,
      bias.latitude - delta,
    ].join(','));
    url.searchParams.set('bounded', '0');
  }
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  return await response.json() as GeocodeResult[];
}

function openMeteoLabel(result: OpenMeteoResult): string {
  const parts = [result.name, result.admin2, result.admin1, result.country]
    .flatMap((part) => part?.trim() ? [part.trim()] : []);
  return [...new Set(parts)].join(', ');
}

async function searchOpenMeteo(
  query: string,
  signal: AbortSignal,
  bias?: GeocodeBias,
): Promise<GeocodeResult[]> {
  const url = new URL(openMeteoUrl);
  url.searchParams.set('name', query.trim());
  url.searchParams.set('count', '5');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  const data = await response.json() as OpenMeteoResponse;
  const results = (data.results ?? []).flatMap((result) => {
    if (typeof result.latitude !== 'number' || typeof result.longitude !== 'number') return [];
    const label = openMeteoLabel(result);
    if (!label) return [];
    return [{ display_name: label, lat: String(result.latitude), lon: String(result.longitude) }];
  });
  if (bias && results.length > 1) {
    const distance = (result: GeocodeResult) => {
      const latitudeDelta = Number(result.lat) - bias.latitude;
      const longitudeDelta = Number(result.lon) - bias.longitude;
      return latitudeDelta * latitudeDelta + longitudeDelta * longitudeDelta;
    };
    results.sort((a, b) => distance(a) - distance(b));
  }
  return results;
}

async function searchPlaces(query: string, signal: AbortSignal, bias?: GeocodeBias): Promise<GeocodeResult[]> {
  const key = query.trim().toLowerCase();
  if (!key) return [];
  const cacheKey = bias ? `${key}@${bias.latitude.toFixed(2)},${bias.longitude.toFixed(2)}` : key;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  let lastError: unknown = null;
  let results: GeocodeResult[] = [];

  try {
    results = await searchNominatim(query, signal, bias);
  } catch (error) {
    if (isAbortError(error)) throw error;
    lastError = error;
  }

  if (!results.length && !signal.aborted) {
    try {
      results = await searchOpenMeteo(query, signal, bias);
    } catch (error) {
      if (isAbortError(error)) throw error;
      if (lastError === null) lastError = error;
    }
  }

  if (!results.length && lastError) {
    throw lastError instanceof Error ? lastError : new Error('Could not search places.');
  }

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

const MapFocus = ({ center, zoom, nonce }: { center: LatLngTuple; zoom: number; nonce: number }) => {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    map.setView(center, zoom, { animate: true });
  }, [center, map, nonce, zoom]);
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
  const [focusNonce, setFocusNonce] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [destinationCenter, setDestinationCenter] = useState<LatLngTuple | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLat, setManualLat] = useState(latitude !== null ? latitude.toFixed(6) : '');
  const [manualLng, setManualLng] = useState(longitude !== null ? longitude.toFixed(6) : '');
  const [manualError, setManualError] = useState('');
  const [copied, setCopied] = useState(false);
  const searchControllerRef = useRef<AbortController | null>(null);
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

  useEffect(() => {
    setManualLat(latitude !== null ? latitude.toFixed(6) : '');
    setManualLng(longitude !== null ? longitude.toFixed(6) : '');
    setManualError('');
  }, [latitude, longitude]);

  useEffect(() => {
    setActiveIndex(results.length ? 0 : -1);
  }, [results]);

  useEffect(() => () => searchControllerRef.current?.abort(), []);

  const submitSearch = async () => {
    if (searching || !query.trim()) return;
    searchControllerRef.current?.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;
    setSearching(true);
    setSearchError('');
    setResults([]);
    setActiveIndex(-1);
    try {
      const bias = destinationCenter ? { latitude: destinationCenter[0], longitude: destinationCenter[1] } : undefined;
      const matches = await searchPlaces(query, controller.signal, bias);
      if (controller.signal.aborted) return;
      setResults(matches);
      if (!matches.length) setSearchError('No places found. Try a more specific name.');
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) return;
      const message = error instanceof Error && !(error instanceof TypeError)
        ? error.message
        : 'Location search is unavailable right now. Please try again.';
      setSearchError(message);
    } finally {
      if (searchControllerRef.current === controller) {
        searchControllerRef.current = null;
        setSearching(false);
      }
    }
  };

  const clearSearch = () => {
    searchControllerRef.current?.abort();
    searchControllerRef.current = null;
    setQuery('');
    setResults([]);
    setSearchError('');
    setActiveIndex(-1);
    setSearching(false);
  };

  const chooseResult = (result: GeocodeResult) => {
    const next: LatLngTuple = [Number(result.lat), Number(result.lon)];
    setCenter(next);
    setZoom(13);
    onChange(next[0], next[1]);
    onSelectPlace?.(result.display_name);
    setQuery(result.display_name);
    setResults([]);
    setActiveIndex(-1);
    setSearchError('');
  };

  const changePin = (nextLatitude: number, nextLongitude: number) => {
    onChange(nextLatitude, nextLongitude);
    setCenter([nextLatitude, nextLongitude]);
    setZoom(13);
  };

  const applyManualCoordinates = () => {
    const latitudeText = manualLat.trim().replace(',', '.');
    const longitudeText = manualLng.trim().replace(',', '.');
    if (!latitudeText || !longitudeText) {
      setManualError('Enter both latitude and longitude.');
      return;
    }
    const nextLatitude = Number(latitudeText);
    const nextLongitude = Number(longitudeText);
    if (!Number.isFinite(nextLatitude) || nextLatitude < -90 || nextLatitude > 90) {
      setManualError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(nextLongitude) || nextLongitude < -180 || nextLongitude > 180) {
      setManualError('Longitude must be between -180 and 180.');
      return;
    }
    setManualError('');
    setManualLat(nextLatitude.toFixed(6));
    setManualLng(nextLongitude.toFixed(6));
    changePin(nextLatitude, nextLongitude);
  };

  const copyCoordinates = async () => {
    if (!pin) return;
    try {
      await navigator.clipboard.writeText(`${pin[0].toFixed(6)}, ${pin[1].toFixed(6)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const activeResult = activeIndex >= 0 ? results[activeIndex] : undefined;
      if (activeResult) chooseResult(activeResult);
      else void submitSearch();
      return;
    }
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault();
      setActiveIndex((current) => Math.min(current + 1, results.length - 1));
      return;
    }
    if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === 'Escape' && results.length) {
      setResults([]);
      setActiveIndex(-1);
    }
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
          onChange={(event) => {
            setQuery(event.target.value);
            if (results.length) {
              setResults([]);
              setActiveIndex(-1);
            }
            if (searchError) setSearchError('');
          }}
          onKeyDown={handleSearchKeyDown}
          placeholder="Search a place or address"
        />
        {query && (
          <Button type="button" variant="ghost" size="icon" aria-label="Clear search" onClick={clearSearch}>
            <X className="h-4 w-4" />
          </Button>
        )}
        <Button type="button" variant="outline" size="icon" aria-label="Search places" disabled={searching || !query.trim()} onClick={() => void submitSearch()}>
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </Button>
      </div>
      {searching && <p className="text-xs text-muted-foreground">Searching{destination ? ` near ${destination}` : ''}…</p>}
      {searchError && <p role="alert" className="text-xs text-destructive">{searchError}</p>}
      {results.length > 0 && (
        <div role="listbox" aria-label="Place search results" className="max-h-36 divide-y overflow-y-auto rounded-md border bg-background">
          {results.map((result, index) => (
            <button
              key={`${result.lat},${result.lon}`}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={`block w-full px-3 py-2 text-left text-xs ${index === activeIndex ? 'bg-muted' : 'hover:bg-muted'}`}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => chooseResult(result)}
            >
              {result.display_name}
            </button>
          ))}
        </div>
      )}

      <div className="relative h-[220px] overflow-hidden rounded-md border sm:h-[260px]">
        <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="h-full w-full">
          <TileLayer url={tileUrl} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
          <MapFocus center={center} zoom={zoom} nonce={focusNonce} />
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
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="absolute right-2 top-2 z-[1000] h-8 w-8 bg-background/90 shadow-sm"
          aria-label="Recenter map"
          title="Recenter map"
          onClick={() => setFocusNonce((current) => current + 1)}
        >
          <LocateFixed className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" />
          {pin ? `${pin[0].toFixed(6)}, ${pin[1].toFixed(6)}` : 'No coordinates selected yet.'}
        </p>
        {pin && (
          <Button type="button" variant="ghost" size="sm" onClick={() => void copyCoordinates()}>
            {copied ? <Check className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        )}
      </div>

      <Collapsible open={manualOpen} onOpenChange={setManualOpen}>
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="w-full justify-between text-muted-foreground">
            <span className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Enter coordinates manually
            </span>
            <ChevronDown className={`h-4 w-4 transition-transform ${manualOpen ? 'rotate-180' : ''}`} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="manual-latitude" className="text-xs font-normal text-muted-foreground">Latitude</Label>
              <Input
                id="manual-latitude"
                inputMode="decimal"
                value={manualLat}
                placeholder="-6.200000"
                onChange={(event) => {
                  setManualLat(event.target.value);
                  setManualError('');
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="manual-longitude" className="text-xs font-normal text-muted-foreground">Longitude</Label>
              <Input
                id="manual-longitude"
                inputMode="decimal"
                value={manualLng}
                placeholder="106.816666"
                onChange={(event) => {
                  setManualLng(event.target.value);
                  setManualError('');
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Paste coordinates from any map app.</p>
            <Button type="button" size="sm" onClick={applyManualCoordinates}>Apply coordinates</Button>
          </div>
          {manualError && <p role="alert" className="text-xs text-destructive">{manualError}</p>}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};

export default ActivityLocationPicker;
