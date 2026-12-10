export type City = {
  city: string;
  region: string;
  lat: number;
  lon: number;
  tz: string;
};

export const CITIES: readonly City[] = [
  { city: "Perth", region: "Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
  { city: "Adelaide", region: "Australia", lat: -34.9285, lon: 138.6007, tz: "Australia/Adelaide" },
  { city: "Darwin", region: "Australia", lat: -12.4634, lon: 130.8456, tz: "Australia/Darwin" },
  { city: "Melbourne", region: "Australia", lat: -37.8136, lon: 144.9631, tz: "Australia/Melbourne" },
  { city: "Hobart", region: "Australia", lat: -42.8821, lon: 147.3272, tz: "Australia/Hobart" },
  { city: "Canberra", region: "Australia", lat: -35.2809, lon: 149.13, tz: "Australia/Sydney" },
  { city: "Sydney", region: "Australia", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney" },
  { city: "Brisbane", region: "Australia", lat: -27.4698, lon: 153.0251, tz: "Australia/Brisbane" },
  { city: "Auckland", region: "New Zealand", lat: -36.8509, lon: 174.7645, tz: "Pacific/Auckland" },
  { city: "Wellington", region: "New Zealand", lat: -41.2866, lon: 174.7756, tz: "Pacific/Auckland" },
  { city: "Christchurch", region: "New Zealand", lat: -43.5321, lon: 172.6362, tz: "Pacific/Auckland" },
  { city: "Honolulu", region: "United States", lat: 21.3069, lon: -157.8583, tz: "Pacific/Honolulu" },
  { city: "Suva", region: "Fiji", lat: -18.1416, lon: 178.4419, tz: "Pacific/Fiji" },
  { city: "Tokyo", region: "Japan", lat: 35.6762, lon: 139.6503, tz: "Asia/Tokyo" },
  { city: "Osaka", region: "Japan", lat: 34.6937, lon: 135.5023, tz: "Asia/Tokyo" },
  { city: "Seoul", region: "South Korea", lat: 37.5665, lon: 126.978, tz: "Asia/Seoul" },
  { city: "Beijing", region: "China", lat: 39.9042, lon: 116.4074, tz: "Asia/Shanghai" },
  { city: "Shanghai", region: "China", lat: 31.2304, lon: 121.4737, tz: "Asia/Shanghai" },
  { city: "Hong Kong", region: "China", lat: 22.3193, lon: 114.1694, tz: "Asia/Hong_Kong" },
  { city: "Taipei", region: "Taiwan", lat: 25.033, lon: 121.5654, tz: "Asia/Taipei" },
  { city: "Singapore", region: "Singapore", lat: 1.3521, lon: 103.8198, tz: "Asia/Singapore" },
  { city: "Bangkok", region: "Thailand", lat: 13.7563, lon: 100.5018, tz: "Asia/Bangkok" },
  { city: "Jakarta", region: "Indonesia", lat: -6.2088, lon: 106.8456, tz: "Asia/Jakarta" },
  { city: "Manila", region: "Philippines", lat: 14.5995, lon: 120.9842, tz: "Asia/Manila" },
  { city: "Hanoi", region: "Vietnam", lat: 21.0278, lon: 105.8342, tz: "Asia/Ho_Chi_Minh" },
  { city: "Ho Chi Minh City", region: "Vietnam", lat: 10.8231, lon: 106.6297, tz: "Asia/Ho_Chi_Minh" },
  { city: "Kuala Lumpur", region: "Malaysia", lat: 3.139, lon: 101.6869, tz: "Asia/Kuala_Lumpur" },
  { city: "Mumbai", region: "India", lat: 19.076, lon: 72.8777, tz: "Asia/Kolkata" },
  { city: "Delhi", region: "India", lat: 28.6139, lon: 77.209, tz: "Asia/Kolkata" },
  { city: "Bengaluru", region: "India", lat: 12.9716, lon: 77.5946, tz: "Asia/Kolkata" },
  { city: "Kolkata", region: "India", lat: 22.5726, lon: 88.3639, tz: "Asia/Kolkata" },
  { city: "Kathmandu", region: "Nepal", lat: 27.7172, lon: 85.324, tz: "Asia/Kathmandu" },
  { city: "Colombo", region: "Sri Lanka", lat: 6.9271, lon: 79.8612, tz: "Asia/Colombo" },
  { city: "Dhaka", region: "Bangladesh", lat: 23.8103, lon: 90.4125, tz: "Asia/Dhaka" },
  { city: "Karachi", region: "Pakistan", lat: 24.8607, lon: 67.0011, tz: "Asia/Karachi" },
  { city: "Dubai", region: "United Arab Emirates", lat: 25.2048, lon: 55.2708, tz: "Asia/Dubai" },
  { city: "Doha", region: "Qatar", lat: 25.2854, lon: 51.531, tz: "Asia/Qatar" },
  { city: "Riyadh", region: "Saudi Arabia", lat: 24.7136, lon: 46.6753, tz: "Asia/Riyadh" },
  { city: "Tel Aviv", region: "Israel", lat: 32.0853, lon: 34.7818, tz: "Asia/Jerusalem" },
  { city: "Istanbul", region: "Türkiye", lat: 41.0082, lon: 28.9784, tz: "Europe/Istanbul" },
  { city: "Tehran", region: "Iran", lat: 35.6892, lon: 51.389, tz: "Asia/Tehran" },
  { city: "Almaty", region: "Kazakhstan", lat: 43.222, lon: 76.8512, tz: "Asia/Almaty" },
  { city: "London", region: "United Kingdom", lat: 51.5072, lon: -0.1276, tz: "Europe/London" },
  { city: "Edinburgh", region: "United Kingdom", lat: 55.9533, lon: -3.1883, tz: "Europe/London" },
  { city: "Dublin", region: "Ireland", lat: 53.3498, lon: -6.2603, tz: "Europe/Dublin" },
  { city: "Lisbon", region: "Portugal", lat: 38.7223, lon: -9.1393, tz: "Europe/Lisbon" },
  { city: "Madrid", region: "Spain", lat: 40.4168, lon: -3.7038, tz: "Europe/Madrid" },
  { city: "Barcelona", region: "Spain", lat: 41.3874, lon: 2.1686, tz: "Europe/Madrid" },
  { city: "Paris", region: "France", lat: 48.8566, lon: 2.3522, tz: "Europe/Paris" },
  { city: "Lyon", region: "France", lat: 45.764, lon: 4.8357, tz: "Europe/Paris" },
  { city: "Brussels", region: "Belgium", lat: 50.8503, lon: 4.3517, tz: "Europe/Brussels" },
  { city: "Amsterdam", region: "Netherlands", lat: 52.3676, lon: 4.9041, tz: "Europe/Amsterdam" },
  { city: "Berlin", region: "Germany", lat: 52.52, lon: 13.405, tz: "Europe/Berlin" },
  { city: "Munich", region: "Germany", lat: 48.1351, lon: 11.582, tz: "Europe/Berlin" },
  { city: "Rome", region: "Italy", lat: 41.9028, lon: 12.4964, tz: "Europe/Rome" },
  { city: "Milan", region: "Italy", lat: 45.4642, lon: 9.19, tz: "Europe/Rome" },
  { city: "Zürich", region: "Switzerland", lat: 47.3769, lon: 8.5417, tz: "Europe/Zurich" },
  { city: "Vienna", region: "Austria", lat: 48.2082, lon: 16.3738, tz: "Europe/Vienna" },
  { city: "Prague", region: "Czechia", lat: 50.0755, lon: 14.4378, tz: "Europe/Prague" },
  { city: "Warsaw", region: "Poland", lat: 52.2297, lon: 21.0122, tz: "Europe/Warsaw" },
  { city: "Budapest", region: "Hungary", lat: 47.4979, lon: 19.0402, tz: "Europe/Budapest" },
  { city: "Athens", region: "Greece", lat: 37.9838, lon: 23.7275, tz: "Europe/Athens" },
  { city: "Stockholm", region: "Sweden", lat: 59.3293, lon: 18.0686, tz: "Europe/Stockholm" },
  { city: "Oslo", region: "Norway", lat: 59.9139, lon: 10.7522, tz: "Europe/Oslo" },
  { city: "Copenhagen", region: "Denmark", lat: 55.6761, lon: 12.5683, tz: "Europe/Copenhagen" },
  { city: "Helsinki", region: "Finland", lat: 60.1699, lon: 24.9384, tz: "Europe/Helsinki" },
  { city: "Reykjavík", region: "Iceland", lat: 64.1466, lon: -21.9426, tz: "Atlantic/Reykjavik" },
  { city: "Moscow", region: "Russia", lat: 55.7558, lon: 37.6173, tz: "Europe/Moscow" },
  { city: "Cairo", region: "Egypt", lat: 30.0444, lon: 31.2357, tz: "Africa/Cairo" },
  { city: "Lagos", region: "Nigeria", lat: 6.5244, lon: 3.3792, tz: "Africa/Lagos" },
  { city: "Nairobi", region: "Kenya", lat: -1.2921, lon: 36.8219, tz: "Africa/Nairobi" },
  { city: "Johannesburg", region: "South Africa", lat: -26.2041, lon: 28.0473, tz: "Africa/Johannesburg" },
  { city: "Cape Town", region: "South Africa", lat: -33.9249, lon: 18.4241, tz: "Africa/Johannesburg" },
  { city: "Casablanca", region: "Morocco", lat: 33.5731, lon: -7.5898, tz: "Africa/Casablanca" },
  { city: "Accra", region: "Ghana", lat: 5.6037, lon: -0.187, tz: "Africa/Accra" },
  { city: "Addis Ababa", region: "Ethiopia", lat: 9.032, lon: 38.7469, tz: "Africa/Addis_Ababa" },
  { city: "New York", region: "United States", lat: 40.7128, lon: -74.006, tz: "America/New_York" },
  { city: "Boston", region: "United States", lat: 42.3601, lon: -71.0589, tz: "America/New_York" },
  { city: "Washington DC", region: "United States", lat: 38.9072, lon: -77.0369, tz: "America/New_York" },
  { city: "Miami", region: "United States", lat: 25.7617, lon: -80.1918, tz: "America/New_York" },
  { city: "Chicago", region: "United States", lat: 41.8781, lon: -87.6298, tz: "America/Chicago" },
  { city: "Dallas", region: "United States", lat: 32.7767, lon: -96.797, tz: "America/Chicago" },
  { city: "Denver", region: "United States", lat: 39.7392, lon: -104.9903, tz: "America/Denver" },
  { city: "Phoenix", region: "United States", lat: 33.4484, lon: -112.074, tz: "America/Phoenix" },
  { city: "Los Angeles", region: "United States", lat: 34.0522, lon: -118.2437, tz: "America/Los_Angeles" },
  { city: "San Francisco", region: "United States", lat: 37.7749, lon: -122.4194, tz: "America/Los_Angeles" },
  { city: "Seattle", region: "United States", lat: 47.6062, lon: -122.3321, tz: "America/Los_Angeles" },
  { city: "Anchorage", region: "United States", lat: 61.2181, lon: -149.9003, tz: "America/Anchorage" },
  { city: "Toronto", region: "Canada", lat: 43.6532, lon: -79.3832, tz: "America/Toronto" },
  { city: "Montréal", region: "Canada", lat: 45.5017, lon: -73.5673, tz: "America/Toronto" },
  { city: "Vancouver", region: "Canada", lat: 49.2827, lon: -123.1207, tz: "America/Vancouver" },
  { city: "Mexico City", region: "Mexico", lat: 19.4326, lon: -99.1332, tz: "America/Mexico_City" },
  { city: "Havana", region: "Cuba", lat: 23.1136, lon: -82.3666, tz: "America/Havana" },
  { city: "Bogotá", region: "Colombia", lat: 4.711, lon: -74.0721, tz: "America/Bogota" },
  { city: "Lima", region: "Peru", lat: -12.0464, lon: -77.0428, tz: "America/Lima" },
  { city: "Santiago", region: "Chile", lat: -33.4489, lon: -70.6693, tz: "America/Santiago" },
  { city: "Buenos Aires", region: "Argentina", lat: -34.6037, lon: -58.3816, tz: "America/Argentina/Buenos_Aires" },
  { city: "São Paulo", region: "Brazil", lat: -23.5558, lon: -46.6396, tz: "America/Sao_Paulo" },
  { city: "Rio de Janeiro", region: "Brazil", lat: -22.9068, lon: -43.1729, tz: "America/Sao_Paulo" },
  { city: "Caracas", region: "Venezuela", lat: 10.4806, lon: -66.9036, tz: "America/Caracas" },
];

const SUGGESTED = ["Perth", "Melbourne", "Sydney", "Auckland", "Tokyo", "London", "New York", "Los Angeles"];

export function cityLabel(city: City): string {
  return `${city.city}, ${city.region}`;
}

export function suggestedCities(): readonly City[] {
  return SUGGESTED.map((name) => {
    const city = CITIES.find((item) => item.city === name);
    if (!city) throw new Error(`Missing suggested city ${name}`);
    return city;
  });
}

export function searchCities(query: string, limit = 8): City[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...suggestedCities()];
  const hits: { city: City; rank: number }[] = [];
  for (const city of CITIES) {
    const name = city.city.toLowerCase();
    const label = `${name}, ${city.region.toLowerCase()}`;
    if (name.startsWith(needle)) hits.push({ city, rank: 0 });
    else if (label.includes(needle)) hits.push({ city, rank: 1 });
  }
  hits.sort(
    (a, b) => a.rank - b.rank || a.city.city.localeCompare(b.city.city) || a.city.region.localeCompare(b.city.region),
  );
  return hits.slice(0, limit).map((hit) => hit.city);
}
