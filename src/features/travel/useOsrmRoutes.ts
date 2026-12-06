import { useEffect, useState } from 'react';
import type { LatLngTuple } from 'leaflet';

export interface RouteGroup {
  key: string;
  points: LatLngTuple[];
}

interface RouteResult {
  positions: LatLngTuple[];
  mode: 'osrm' | 'straight';
}

const OSRM_BASE_URL = (import.meta.env.VITE_TRAVEL_OSRM_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
const OSRM_PROFILE = import.meta.env.VITE_TRAVEL_OSRM_PROFILE || 'driving';
const ROUTE_MODE = import.meta.env.VITE_TRAVEL_ROUTE_MODE === 'straight' ? 'straight' : 'osrm';
const CACHE_LIMIT = 60;

const routeCache = new Map<string, LatLngTuple[]>();

const cacheKeyFor = (points: LatLngTuple[]) =>
  `${OSRM_PROFILE}|${points.map(([lat, lng]) => `${lat.toFixed(6)},${lng.toFixed(6)}`).join(';')}`;

const rememberRoute = (key: string, positions: LatLngTuple[]) => {
  if (routeCache.size >= CACHE_LIMIT) {
    const oldest = routeCache.keys().next().value;
    if (oldest) routeCache.delete(oldest);
  }
  routeCache.set(key, positions);
};

const fetchOsrmRoute = async (points: LatLngTuple[], signal: AbortSignal): Promise<LatLngTuple[]> => {
  const coordinates = points.map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(';');
  const url = `${OSRM_BASE_URL}/route/v1/${OSRM_PROFILE}/${coordinates}?overview=full&geometries=geojson&steps=false`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`OSRM request failed with status ${response.status}`);
  const payload = await response.json();
  const coordinatesResult = payload?.routes?.[0]?.geometry?.coordinates;
  if (!Array.isArray(coordinatesResult) || coordinatesResult.length < 2) {
    throw new Error('OSRM did not return a route.');
  }
  return coordinatesResult.map(([lng, lat]: [number, number]) => [lat, lng] as LatLngTuple);
};

/**
 * Resolves driving/walking geometry for each itinerary group through OSRM.
 * Groups without a route fall back to a straight line so the map stays usable.
 */
export function useOsrmRoutes(groups: RouteGroup[]) {
  const [routes, setRoutes] = useState<Map<string, RouteResult>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const routeableGroups = groups.filter((group) => group.points.length > 1);

    if (ROUTE_MODE !== 'osrm' || !routeableGroups.length) {
      setRoutes(new Map());
      setLoading(false);
      return () => controller.abort();
    }

    const cached = new Map<string, RouteResult>();
    const pending: Array<{ group: RouteGroup; cacheKey: string }> = [];

    for (const group of routeableGroups) {
      const cacheKey = cacheKeyFor(group.points);
      const positions = routeCache.get(cacheKey);
      if (positions) cached.set(group.key, { positions, mode: 'osrm' });
      else pending.push({ group, cacheKey });
    }

    setRoutes(new Map(cached));
    setLoading(pending.length > 0);

    if (!pending.length) return () => controller.abort();

    void Promise.all(
      pending.map(async ({ group, cacheKey }) => {
        try {
          const positions = await fetchOsrmRoute(group.points, controller.signal);
          rememberRoute(cacheKey, positions);
          return { key: group.key, result: { positions, mode: 'osrm' } as RouteResult };
        } catch {
          if (controller.signal.aborted) return null;
          return { key: group.key, result: { positions: group.points, mode: 'straight' } as RouteResult };
        }
      }),
    ).then((results) => {
      if (controller.signal.aborted) return;
      const next = new Map(cached);
      for (const entry of results) {
        if (entry) next.set(entry.key, entry.result);
      }
      setRoutes(next);
      setLoading(false);
    });

    return () => controller.abort();
  }, [groups]);

  const hasFallback = [...routes.values()].some((route) => route.mode === 'straight');

  return { routes, loading, hasFallback, routeMode: ROUTE_MODE };
}
