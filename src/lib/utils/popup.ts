import { statusInfo, type MarketStatus } from "./marketStatus";
import type { Attraction, Locale, Market } from "#shared/types";
import { messages } from "#lib/i18n/messages";
import { formatDistance } from "./findMe";
import { nearbyAttractions } from "./nearbyAttractions";
import { gygAffiliateUrl } from "#lib/constants/getyourguide";
import { attractionText } from "#lib/i18n/attractions";

export function escapeHtml(value: string | undefined | null): string {
  if (!value) return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** One labeled info line: fixed-width icon column + evenly spaced content. */
function row(icon: string, label: string, content: string): string {
  return `<div class="flex items-start gap-3 text-[13px] leading-relaxed text-stone-700">
					<i class="fa-solid ${icon} mt-1 w-4 shrink-0 text-center text-[13px] leading-none text-stone-500" aria-hidden="true"></i>
					<span class="min-w-0 flex-1"><span class="mr-1.5 font-semibold text-stone-600">${label}:</span>${content}</span>
				</div>`;
}

export function buildPopup(
  market: Market,
  status: MarketStatus,
  locale: Locale,
  attractions?: Attraction[],
): string {
  const dict = messages(locale);
  const meta = statusInfo(status);
  const name = escapeHtml(market.name);
  const address = escapeHtml(market.address);
  const url = escapeHtml(market.url);
  const dates = escapeHtml(market.dates.raw || dict.checkSite);
  const description = market.description
    ? `<div class="border-b border-gold/20 pb-3 text-[13px] leading-relaxed text-stone-800">${escapeHtml(market.description)}</div>`
    : "";

  // Transit section: format "🚆 Stop · Lines"
  const transitSection = market.transit?.length
    ? `<div class="flex items-start gap-3 text-[13px] leading-relaxed text-stone-700">
        <i class="fa-solid fa-train mt-1 w-4 shrink-0 text-center text-[13px] leading-none text-stone-500" aria-hidden="true"></i>
        <span class="min-w-0 flex-1"><span class="mr-1.5 font-semibold text-stone-600">${dict.transit}:</span>${market.transit
          .map(
            (stop) =>
              `${stop.distance_km ? `${formatDistance(stop.distance_km * 1000)} ` : ""}${escapeHtml(stop.stop)} · ${stop.lines.map((l) => escapeHtml(l)).join(" ")}`,
          )
          .join("<br />")}</span>
      </div>`
    : "";

  // Tags as colored chips
  const tagColors: Record<string, string> = {
    kids: "bg-blue-100 text-blue-900",
    food: "bg-amber-100 text-amber-900",
    ice: "bg-cyan-100 text-cyan-900",
    medieval: "bg-purple-100 text-purple-900",
    crafts: "bg-pink-100 text-pink-900",
    lights: "bg-yellow-100 text-yellow-900",
  };
  const tagsHtml = market.tags?.length
    ? `<div class="flex flex-wrap gap-2">
        ${market.tags
          .map(
            (tag) =>
              `<span class="inline-block px-2.5 py-1 text-[11px] font-semibold rounded-full ${tagColors[tag] || "bg-stone-200 text-stone-800"}">${escapeHtml(dict.tagLabels[tag])}</span>`,
          )
          .join("")}
      </div>`
    : "";

  // Opening times with clamping and More link
  let openingTimesHtml = market.opening_times
    ? escapeHtml(market.opening_times)
    : `<span class="italic text-stone-500">${dict.openingTimesToBeAnnounced}</span>`;
  if (market.opening_times && market.opening_times.length > 200) {
    const truncated = escapeHtml(market.opening_times.slice(0, 150));
    openingTimesHtml = `${truncated}… <a href="${url}" target="_blank" rel="noopener" class="font-medium text-ink-brand underline decoration-gold underline-offset-2 hover:text-pine">${dict.viewDetails}</a>`;
  }

  const admission = market.admission
    ? row(
        "fa-euro-sign",
        dict.admission,
        `<strong class="text-ink-brand">${escapeHtml(market.admission)}</strong>`,
      )
    : "";
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${market.coordinates.lat},${market.coordinates.lng}`)}`;

  // Nearby experiences
  const nearbySection = attractions
    ? (() => {
        const nearby = nearbyAttractions(market, attractions, { limit: 2, maxKm: 1.5 });
        if (nearby.length === 0) return "";
        return `<div class="border-t border-gold/20 pt-3">
          <h4 class="mb-2 text-[13px] font-semibold text-stone-600">${dict.nearbyExperiences}</h4>
          <div class="space-y-2">
            ${nearby
              .map((attraction) => {
                const copy = attractionText(attraction, locale);
                const attractionName = escapeHtml(copy.name);
                const attractionUrl = escapeHtml(gygAffiliateUrl(attraction.url, "market-popup"));
                const distance = formatDistance(attraction.distanceMeters);
                return `<div class="rounded-lg border border-gold/30 bg-cream p-2.5 overflow-hidden">
                  <div class="text-[11px] font-semibold text-ink-brand line-clamp-1">${attractionName}</div>
                  <div class="text-[10px] text-stone-600 mt-0.5">${distance}</div>
                  <a href="${attractionUrl}" target="_blank" rel="noopener nofollow sponsored" class="mt-1.5 block text-center text-xs font-bold py-1.5 rounded bg-gold !text-pine-dark transition hover:bg-gold-light"><i class="fa-solid fa-ticket mr-1" aria-hidden="true"></i>See tickets &amp; times</a>
                </div>`;
              })
              .join("")}
          </div>
        </div>`;
      })()
    : "";

  return `<div class="max-h-[80vh] overflow-y-auto rounded-2xl border-4 border-gold bg-surface font-sans shadow-2xl">
    <div class="relative h-80">
      <img src="${escapeHtml(market.image_url)}" alt="${name}" loading="lazy" class="h-full w-full object-cover" />
      ${market.image_credit ? `<div class="absolute bottom-1 left-2 text-[8px] font-semibold text-white drop-shadow">${escapeHtml(market.image_credit)}</div>` : ""}
      <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
      <div class="absolute top-3 left-3 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${meta.chip}">
        ${dict.status[status]}
      </div>
      <h3 class="absolute bottom-3 left-3 right-10 text-white font-display text-lg font-bold leading-tight drop-shadow line-clamp-2">${name}</h3>
    </div>
    <div class="space-y-3 p-4">
      ${description}
      ${transitSection}
      ${tagsHtml}
      ${row("fa-location-dot", dict.address, `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(market.address)}" target="_blank" rel="noopener" class="font-medium text-ink-brand underline decoration-gold underline-offset-2 hover:text-pine">${address}</a>`)}
      ${row("fa-calendar-days", dict.date, `<strong class="text-ink-brand">${dates}</strong>`)}
      ${row("fa-clock", dict.hours, `<strong>${openingTimesHtml}</strong>`)}
      ${admission}
      <div class="grid grid-cols-2 gap-2">
        <a href="${directionsUrl}" target="_blank" rel="noopener" class="block text-center text-sm font-semibold py-2.5 rounded-full bg-pine !text-white transition hover:bg-pine-dark">${dict.directions}</a>
        <a href="${url}" target="_blank" rel="noopener" class="block text-center text-sm font-semibold py-2.5 rounded-full bg-gold !text-pine-dark transition hover:bg-gold-light">${dict.viewDetails}</a>
      </div>
      ${nearbySection}
    </div>
  </div>`;
}

export interface NearestMarket {
  name: string;
  distanceMeters: number;
}

/** Compact "you are here" card for the blue star marker: same chrome language
    as the market popups, with the locator accent and no photo header. */
export function buildUserPopup(
  nearest: NearestMarket | null,
  locale: Locale,
): string {
  const dict = messages(locale);
  const nearestLine = nearest
    ? `${dict.nearestMarket} <span class="font-semibold text-ink-brand">${escapeHtml(nearest.name)}</span> &middot; ${formatDistance(nearest.distanceMeters)}`
    : dict.noMarketData;

  return `<div class="rounded-2xl border-2 border-locator/70 bg-surface font-sans shadow-2xl ring-4 ring-locator/15">
				<div class="flex items-center gap-3 py-3 pl-4 pr-11">
					<span class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border-2 border-locator bg-locator/10">
						<svg viewBox="0 0 24 24" fill="currentColor" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 text-locator" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87-1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
					</span>
					<div class="min-w-0">
						<h3 class="font-display text-base font-bold leading-tight text-ink-brand">${dict.youAreHere}</h3>
						<p class="mt-1 text-[12px] leading-snug text-stone-600">${nearestLine}</p>
					</div>
				</div>
			</div>`;
}
