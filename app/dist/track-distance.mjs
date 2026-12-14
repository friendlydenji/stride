const RAD = Math.PI / 180;
const EARTH_METRES = 6371000;

export function hasCoordinates(point) {
  return Number.isFinite(point.lat) && Number.isFinite(point.lon);
}

export function trackDistance(a, b) {
  if (hasCoordinates(a) && hasCoordinates(b)) {
    const lat = (b.lat - a.lat) * RAD;
    const lon = (b.lon - a.lon) * RAD;
    const chord = Math.sin(lat / 2) ** 2 +
      Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(lon / 2) ** 2;
    return 2 * EARTH_METRES * Math.asin(Math.min(1, Math.sqrt(chord)));
  }
  if (Number.isFinite(a.distance) && Number.isFinite(b.distance)) {
    return Math.max(0, b.distance - a.distance);
  }
  return 0;
}
