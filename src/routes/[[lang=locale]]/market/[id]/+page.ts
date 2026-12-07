import type { PageLoad } from "./$types";
import { loadMarkets } from "#lib/data/markets";
import { localeFromParam } from "#lib/i18n/locale";
import attractions from "../../../../../data/attractions.json";
import { nearbyAttractions } from "#lib/utils/nearbyAttractions";
import { haversineDistance } from "#lib/utils/findMe";

export const prerender = true;

export async function entries() {
  const en = await loadMarkets("en");
  return en.flatMap((market) => [
    { lang: undefined, id: market.id }, // English (default)
    { lang: "de", id: market.id }, // German
  ]);
}

export const load: PageLoad = async ({ params }) => {
  const locale = localeFromParam(params.lang);
  const markets = await loadMarkets(locale);
  const market = markets.find((m) => m.id === params.id);

  if (!market) {
    throw new Error(`Market not found: ${params.id}`);
  }

  // Get nearby markets (3-5 closest, within 2km)
  const nearbyMarkets = markets
    .filter((m) => m.id !== market.id)
    .map((m) => ({
      market: m,
      distance: haversineDistance(market.coordinates, m.coordinates),
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5)
    .filter((m) => m.distance <= 2000)
    .map((m) => m.market);

  // Get nearby tours (up to 3 within 2km)
  const tours = nearbyAttractions(market, attractions, { limit: 3, maxKm: 2 });

  const year = new Date(
    market.dates.type === "range"
      ? market.dates.start_date
      : market.dates.dates?.[0] || new Date(),
  )
    .getFullYear()
    .toString();

  return { market, nearbyMarkets, tours, locale, year };
};
