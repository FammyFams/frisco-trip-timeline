/**
 * Google Maps search link. With a place ID, Maps opens that exact place and the
 * query is only a fallback; without one, it searches the query.
 */
export function googleMapsUrl({ query, placeId }: { query: string; placeId?: string }) {
  const params = new URLSearchParams({ api: '1', query });
  if (placeId) params.set('query_place_id', placeId);
  return `https://www.google.com/maps/search/?${params}`;
}
