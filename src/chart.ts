import {
  Body,
  Ecliptic,
  EclipticGeoMoon,
  GeoVector,
  MakeTime,
  SiderealTime,
  SunPosition,
  e_tilt,
} from "astronomy-engine";

/**
 * Tropical, geocentric, apparent ecliptic longitudes of date.
 * 0° is the March equinox of date. The ascendant uses Greenwich apparent
 * sidereal time and the true obliquity, so the horizon matches that same equinox.
 */

export const BODIES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"] as const;
export type BodyName = (typeof BODIES)[number];

export type Placement = {
  lon: number;
  retrograde: boolean;
};

export type NatalChart = {
  planets: Record<BodyName, Placement>;
  ascendant: number;
  midheaven: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DEG = Math.PI / 180;

export function wrap360(degrees: number): number {
  const wrapped = degrees % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

function sind(degrees: number): number {
  return Math.sin(degrees * DEG);
}

function cosd(degrees: number): number {
  return Math.cos(degrees * DEG);
}

function engineBody(body: Exclude<BodyName, "Sun" | "Moon">): Body {
  switch (body) {
    case "Mercury":
      return Body.Mercury;
    case "Venus":
      return Body.Venus;
    case "Mars":
      return Body.Mars;
    case "Jupiter":
      return Body.Jupiter;
    case "Saturn":
      return Body.Saturn;
    default: {
      const unexpected: never = body;
      throw new Error(`Unknown body ${String(unexpected)}`);
    }
  }
}

export function tropicalLongitude(body: BodyName, date: Date): number {
  switch (body) {
    case "Sun":
      return wrap360(SunPosition(date).elon);
    case "Moon":
      return wrap360(EclipticGeoMoon(date).lon);
    case "Mercury":
    case "Venus":
    case "Mars":
    case "Jupiter":
    case "Saturn": {
      const equatorial = GeoVector(engineBody(body), date, true);
      return wrap360(Ecliptic(equatorial).elon);
    }
    default: {
      const unexpected: never = body;
      throw new Error(`Unknown body ${String(unexpected)}`);
    }
  }
}

export function isRetrograde(body: BodyName, date: Date): boolean {
  if (body === "Sun" || body === "Moon") return false;
  const before = tropicalLongitude(body, new Date(date.getTime() - DAY_MS));
  const after = tropicalLongitude(body, new Date(date.getTime() + DAY_MS));
  let delta = after - before;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta < 0;
}

export function trueObliquity(date: Date): number {
  return e_tilt(MakeTime(date)).tobl;
}

/** Right ascension of the local meridian, in degrees, from apparent sidereal time. */
export function ramcDegrees(date: Date, longitudeEast: number): number {
  const gastHours = SiderealTime(date);
  let localHours = gastHours + longitudeEast / 15;
  localHours = ((localHours % 24) + 24) % 24;
  return localHours * 15;
}

export function midheavenLongitude(ramcDeg: number, obliquityDeg: number): number {
  return wrap360(Math.atan2(sind(ramcDeg), cosd(ramcDeg) * cosd(obliquityDeg)) / DEG);
}

export function ascendantLongitude(ramcDeg: number, latitudeDeg: number, obliquityDeg: number): number {
  const y = cosd(ramcDeg);
  const x = -(sind(ramcDeg) * cosd(obliquityDeg) + Math.tan(latitudeDeg * DEG) * sind(obliquityDeg));
  return wrap360(Math.atan2(y, x) / DEG);
}

export function castChart(date: Date, latitude: number, longitudeEast: number): NatalChart {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("That date did not make sense.");
  }
  if (!Number.isFinite(latitude) || latitude < -89.5 || latitude > 89.5) {
    throw new RangeError("The horizon gives out this close to a pole. Use a latitude between -89.5 and 89.5.");
  }
  if (!Number.isFinite(longitudeEast) || longitudeEast < -180 || longitudeEast > 180) {
    throw new RangeError("Longitude needs to be a number from -180 to 180.");
  }

  const planets = {} as Record<BodyName, Placement>;
  for (const body of BODIES) {
    planets[body] = {
      lon: tropicalLongitude(body, date),
      retrograde: isRetrograde(body, date),
    };
  }

  const ramc = ramcDegrees(date, longitudeEast);
  const obliquity = trueObliquity(date);
  return {
    planets,
    ascendant: ascendantLongitude(ramc, latitude, obliquity),
    midheaven: midheavenLongitude(ramc, obliquity),
  };
}
