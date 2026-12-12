/**
 * City-level place rounding before any upload (PHASE-4-SPEC.md section 3.2, P1 locked).
 * 1. A place chosen from the city list: that city's label and centroid, rounded to 1 decimal.
 * 2. Typed coordinates: the nearest built-in city within 75 km, else a 0.1° grid point
 *    labelled "Near {lat}°, {lon}°" from the rounded values (never the typed precision).
 */
import { CITIES, cityLabel, type City } from "../places";

export type SharedPlace = { label: string; lat: number; lon: number };

export const NEAREST_CITY_KM = 75;

/** Round to 1 decimal place without returning -0. */
export function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function nearestCity(lat: number, lon: number, withinKm = NEAREST_CITY_KM): City | null {
  let best: City | null = null;
  let bestKm = Infinity;
  for (const city of CITIES) {
    const km = distanceKm(lat, lon, city.lat, city.lon);
    if (km < bestKm) {
      best = city;
      bestKm = km;
    }
  }
  return best && bestKm <= withinKm ? best : null;
}

function cityPlace(city: City): SharedPlace {
  return { label: cityLabel(city), lat: round1(city.lat), lon: round1(city.lon) };
}

function gridLabel(lat: number, lon: number): string {
  return "Near " + lat.toFixed(1) + "°, " + lon.toFixed(1) + "°";
}

export function roundPlace(place: { label: string; lat: number; lon: number }): SharedPlace {
  const listed = CITIES.find((city) => cityLabel(city) === place.label && distanceKm(place.lat, place.lon, city.lat, city.lon) < 1);
  if (listed) return cityPlace(listed);
  const near = nearestCity(place.lat, place.lon);
  if (near) return cityPlace(near);
  const lat = round1(Math.max(-89.5, Math.min(89.5, place.lat)));
  let lon = round1(((((place.lon + 180) % 360) + 360) % 360) - 180);
  if (lon < -180) lon = -180;
  return { label: gridLabel(lat, lon), lat, lon };
}
