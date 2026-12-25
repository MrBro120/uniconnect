// Free Google Maps links (no API key needed). They open the Google Maps app or website.
export function navigateLink(lat: number | null | undefined, lng: number | null | undefined, text: string | null | undefined) {
  const dest = lat != null && lng != null ? `${lat},${lng}` : encodeURIComponent(text ?? '')
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`
}
export function viewLink(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
