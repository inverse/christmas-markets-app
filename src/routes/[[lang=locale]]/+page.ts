import type { PageLoad } from "./$types";
import { loadMarkets } from "#lib/data/markets";
import { localeFromParam } from "#lib/i18n/locale";

export const load: PageLoad = async ({ params }) => {
  const locale = localeFromParam(params.lang);
  const markets = await loadMarkets(locale);
  const year = markets.length > 0
    ? new Date(markets[0].dates.type === "range" ? markets[0].dates.start_date : markets[0].dates.dates?.[0] || new Date()).getFullYear().toString()
    : new Date().getFullYear().toString();
  return { locale, markets, year };
};
