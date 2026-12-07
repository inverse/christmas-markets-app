import { describe, expect, it } from "vitest";
import type { Attraction, Market } from "#shared/types";
import { nearbyAttractions } from "./nearbyAttractions";

function makeMarket(lat: number, lng: number): Market {
  return {
    id: "test-market",
    name: "Test Market",
    address: "Test Address",
    url: "https://example.com",
    image_url: "https://example.com/image.jpg",
    dates: { type: "range", start_date: "2026-11-01", end_date: "2026-12-31", raw: "" },
    opening_times: "10:00 - 18:00",
    admission: null,
    description: "Test market",
    coordinates: { lat, lng },
  };
}

function makeAttraction(id: string, lat: number, lng: number): Attraction {
  return {
    id,
    name: `Attraction ${id}`,
    image_url: "https://example.com/image.jpg",
    description: "Test attraction",
    url: "https://example.com",
    coordinates: { lat, lng },
  };
}

describe("nearbyAttractions", () => {
  it("returns empty array when no attractions are within distance", () => {
    const market = makeMarket(52.5, 13.4);
    const attractions = [makeAttraction("far", 60, 20)];
    const result = nearbyAttractions(market, attractions, { maxKm: 1 });
    expect(result).toHaveLength(0);
  });

  it("filters attractions by maxKm distance", () => {
    const market = makeMarket(52.5, 13.4);
    // These rough lat/lng offsets approximate distances
    // ~0.01 degree at this latitude ≈ 1 km
    const nearby = makeAttraction("nearby", 52.51, 13.4);
    const far = makeAttraction("far", 52.6, 13.4);
    const attractions = [nearby, far];

    const result = nearbyAttractions(market, attractions, { maxKm: 1.5 });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("nearby");
  });

  it("sorts by distance ascending", () => {
    const market = makeMarket(52.5, 13.4);
    // Create attractions at different distances
    const close = makeAttraction("close", 52.501, 13.4);
    const medium = makeAttraction("medium", 52.502, 13.4);
    const far = makeAttraction("far", 52.503, 13.4);
    const attractions = [far, close, medium];

    const result = nearbyAttractions(market, attractions, { maxKm: 20, limit: 10 });
    expect(result.map((a) => a.id)).toEqual(["close", "medium", "far"]);
  });

  it("respects the limit option", () => {
    const market = makeMarket(52.5, 13.4);
    const attractions = [
      makeAttraction("a1", 52.501, 13.4),
      makeAttraction("a2", 52.502, 13.4),
      makeAttraction("a3", 52.503, 13.4),
    ];

    const result = nearbyAttractions(market, attractions, { limit: 2 });
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("a1");
    expect(result[1].id).toBe("a2");
  });

  it("includes distanceMeters in the result", () => {
    const market = makeMarket(52.5, 13.4);
    const attraction = makeAttraction("test", 52.501, 13.4);

    const result = nearbyAttractions(market, [attraction], { maxKm: 2 });
    expect(result[0]).toHaveProperty("distanceMeters");
    expect(typeof result[0].distanceMeters).toBe("number");
    expect(result[0].distanceMeters).toBeGreaterThan(0);
  });

  it("uses default limit of 2", () => {
    const market = makeMarket(52.5, 13.4);
    const attractions = [
      makeAttraction("a1", 52.501, 13.4),
      makeAttraction("a2", 52.502, 13.4),
      makeAttraction("a3", 52.503, 13.4),
    ];

    const result = nearbyAttractions(market, attractions, { maxKm: 2 });
    expect(result).toHaveLength(2);
  });

  it("uses default maxKm of 1.5", () => {
    const market = makeMarket(52.5, 13.4);
    // Create attractions at different distances
    // ~0.01 degree ≈ 1 km, so 0.015 degree ≈ 1.5 km
    const withinDefault = makeAttraction("close", 52.5075, 13.4);
    const outsideDefault = makeAttraction("far", 52.516, 13.4);
    const attractions = [withinDefault, outsideDefault];

    const result = nearbyAttractions(market, attractions);
    expect(result.length).toBeLessThanOrEqual(1);
  });
});
