export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function formatKm(km: number): string {
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

// Under 1 km in metres (rounded to 10 m), otherwise in km.
export function formatDistance(km: number): string {
  return km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : formatKm(km);
}

export type NearestPlace = { name: string; km: number };

// The closest facility to a point, for "Near <place>" lines. Pending places are left out.
export function nearestFacility(
  facilities: { name: string; latitude: number; longitude: number; approval_status?: string }[],
  lat: number,
  lng: number,
): NearestPlace | null {
  let best: NearestPlace | null = null;
  for (const f of facilities) {
    if (f.approval_status === "pending") continue;
    const km = distanceKm(lat, lng, f.latitude, f.longitude);
    if (!best || km < best.km) best = { name: f.name, km };
  }
  return best;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
