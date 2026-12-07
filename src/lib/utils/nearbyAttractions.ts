import { haversineDistance } from "./findMe";
import type { Attraction, Market } from "#shared/types";

export interface NearbyAttractionsOptions {
  limit?: number;
  maxKm?: number;
}

export interface NearbyAttraction extends Attraction {
  distanceMeters: number;
}

/**
 * Find attractions within a given distance of a market, sorted by distance.
 * Attractions are from data/attractions.json at build time.
 */
export function nearbyAttractions(
  market: Market,
  attractions: Attraction[],
  options: NearbyAttractionsOptions = {},
): NearbyAttraction[] {
  const { limit = 2, maxKm = 1.5 } = options;
  const maxMeters = maxKm * 1000;

  const nearby: NearbyAttraction[] = [];
  for (const attraction of attractions) {
    const distanceMeters = haversineDistance(market.coordinates, attraction.coordinates);
    if (distanceMeters <= maxMeters) {
      nearby.push({ ...attraction, distanceMeters });
    }
  }

  // Sort by distance and limit
  return nearby.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, limit);
}
