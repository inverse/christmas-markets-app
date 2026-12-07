<script lang="ts">
  import { messages, interpolate } from "#lib/i18n/messages";
  import { attractionText } from "#lib/i18n/attractions";
  import { gygAffiliateUrl } from "#lib/constants/getyourguide";
  import { formatDistance } from "#lib/utils/findMe";
  import type { NearbyAttraction } from "#lib/utils/nearbyAttractions";
  import type { Market, Locale } from "#shared/types";

  let {
    data,
  }: {
    data: {
      market: Market;
      nearbyMarkets: Market[];
      tours: NearbyAttraction[];
      locale: Locale;
      year: string;
      origin: string;
      localePath: string;
    };
  } = $props();

  const dict = $derived(messages(data.locale));
  const title = $derived(interpolate(dict.title, { year: data.year }));
  const pageTitle = `${data.market.name} - ${title}`;
  const description = data.market.description.substring(0, 160);
  const marketUrl = `${data.origin}${data.localePath === "/" ? "" : data.localePath}/market/${encodeURIComponent(data.market.id)}`;
</script>

<svelte:head>
  <title>{pageTitle}</title>
  <meta name="description" content={description} />
  <meta property="og:title" content={data.market.name} />
  <meta property="og:description" content={description} />
  <meta property="og:image" content={data.market.image_url} />
  <meta
    property="og:url"
    content={`${data.origin}${data.localePath === "/" ? "" : data.localePath}/market/${encodeURIComponent(data.market.id)}`}
  />
  <meta property="og:type" content="website" />

  <link
    rel="canonical"
    href={`${data.origin}${data.localePath === "/" ? "" : data.localePath}/market/${encodeURIComponent(data.market.id)}`}
  />

  <!-- hreflang for language alternates -->
  <link
    rel="alternate"
    hreflang="en"
    href={`${data.origin}/market/${encodeURIComponent(data.market.id)}`}
  />
  <link
    rel="alternate"
    hreflang="de"
    href={`${data.origin}/de/market/${encodeURIComponent(data.market.id)}`}
  />
  <link rel="alternate" hreflang="x-default" href={`${data.origin}/market/${encodeURIComponent(data.market.id)}`} />

  <!-- JSON-LD: Event -->
  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
  {@html `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Event",
    name: data.market.name,
    description: data.market.description,
    image: data.market.image_url,
    url: marketUrl,
    ...(data.market.dates?.type === "range"
      ? {
          startDate: data.market.dates.start_date,
          endDate: data.market.dates.end_date,
        }
      : {
          startDate: data.market.dates?.dates?.[0] || new Date().toISOString().split("T")[0],
        }),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: data.market.name,
      address: {
        "@type": "PostalAddress",
        streetAddress: data.market.address,
        addressLocality: "Berlin",
        addressCountry: "DE",
      },
    },
    ...(data.market.admission?.toLowerCase() === "free"
      ? {
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "EUR",
            availability: "https://schema.org/InStock",
          },
        }
      : {}),
  }).replaceAll("<", "\\u003c")}</script>`}
</svelte:head>

<main class="min-h-dvh bg-snow">
  <!-- Header with image -->
  <div class="relative h-64 overflow-hidden bg-stone-200 md:h-80">
    <img
      src={data.market.image_url}
      alt={data.market.name}
      class="h-full w-full object-cover"
    />
    {#if data.market.image_credit}
      <div class="absolute right-2 bottom-2 bg-black/60 px-2 py-1 text-[10px] text-white/80">
        {data.market.image_credit}
      </div>
    {/if}
  </div>

  <div class="mx-auto max-w-2xl px-4 py-6">
    <!-- Back button -->
    <a
      href={`${data.localePath === "/" ? "" : data.localePath}`}
      class="mb-4 inline-flex items-center gap-1 text-sm font-medium text-pine hover:text-pine-dark"
    >
      <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
      </svg>
      Back
    </a>

    <!-- Market title -->
    <h1 class="text-3xl font-bold text-ink-brand md:text-4xl">{data.market.name}</h1>

    <!-- Tags and free entry -->
    {#if data.market.tags || data.market.free_entry}
      <div class="mt-3 flex flex-wrap gap-2">
        {#each data.market.tags || [] as tag}
          <span class="inline-block rounded-full bg-gold/20 px-3 py-1 text-sm font-medium text-pine-dark">
            {dict.tagLabels[tag]}
          </span>
        {/each}
        {#if data.market.free_entry}
          <span class="inline-block rounded-full bg-green-100/60 px-3 py-1 text-sm font-medium text-green-800">
            {dict.freeEntry}
          </span>
        {/if}
      </div>
    {/if}

    <!-- Description -->
    <p class="mt-6 text-lg text-stone-700">
      {data.market.description}
    </p>

    <!-- Key information grid -->
    <div class="mt-8 grid gap-6 md:grid-cols-2">
      <!-- Date/Hours -->
      {#if data.market.dates}
        <div>
          <h3 class="text-sm font-semibold uppercase tracking-wide text-stone-500">
            {dict.date}
          </h3>
          <p class="mt-1 text-base text-stone-900">
            {data.market.dates.raw || (data.market.dates.type === "range"
              ? `${data.market.dates.start_date} – ${data.market.dates.end_date}`
              : data.market.dates.dates?.join(", ") || "—")}
          </p>
        </div>
      {/if}

      <!-- Hours -->
      {#if data.market.opening_times}
        <div>
          <h3 class="text-sm font-semibold uppercase tracking-wide text-stone-500">
            {dict.hours}
          </h3>
          <p class="mt-1 text-base text-stone-900">
            {data.market.opening_times}
          </p>
        </div>
      {/if}

      <!-- Admission -->
      {#if data.market.admission}
        <div>
          <h3 class="text-sm font-semibold uppercase tracking-wide text-stone-500">
            {dict.admission}
          </h3>
          <p class="mt-1 text-base text-stone-900">
            {data.market.admission}
          </p>
        </div>
      {/if}

      <!-- Address -->
      {#if data.market.address}
        <div>
          <h3 class="text-sm font-semibold uppercase tracking-wide text-stone-500">
            {dict.address}
          </h3>
          <p class="mt-1 text-base text-stone-900">
            {data.market.address}
          </p>
        </div>
      {/if}
    </div>

    <!-- Transit info -->
    {#if data.market.transit && data.market.transit.length > 0}
      <div class="mt-8">
        <h3 class="text-lg font-bold text-ink-brand">{dict.transit}</h3>
        <ul class="mt-3 space-y-2">
          {#each data.market.transit as stop}
            <li class="flex items-start gap-3">
              <span class="mt-0.5 inline-block h-2 w-2 flex-shrink-0 rounded-full bg-pine"></span>
              <div>
                <p class="font-medium text-stone-900">{stop.stop}</p>
                <p class="text-sm text-stone-600">
                  {stop.lines.join(", ")}
                  {#if stop.distance_km}
                    · {stop.distance_km.toFixed(1)} km
                  {/if}
                </p>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <!-- Action buttons -->
    <div class="mt-8 flex flex-col gap-3 sm:flex-row">
      {#if data.market.url}
        <a
          href={data.market.url}
          target="_blank"
          rel="noopener nofollow"
          class="flex-1 rounded-lg bg-pine px-4 py-3 text-center font-semibold text-white transition hover:bg-pine-dark"
        >
          {dict.viewDetails}
        </a>
      {/if}
      <button
        onclick={() => {
          const url = `https://maps.google.com/?q=${encodeURIComponent(data.market.address)}`;
          window.open(url, "_blank");
        }}
        class="flex-1 rounded-lg border-2 border-pine px-4 py-3 text-center font-semibold text-pine transition hover:bg-stone-50"
      >
        {dict.directions}
      </button>
    </div>

    <!-- Tours section -->
    {#if data.tours.length > 0}
      <div class="mt-12">
        <h3 class="text-2xl font-bold text-ink-brand">{dict.nearbyExperiences}</h3>
        <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {#each data.tours as tour}
            {@const copy = attractionText(tour, data.locale)}
            <a
              href={gygAffiliateUrl(tour.url, "market-page")}
              target="_blank"
              rel="noopener nofollow sponsored"
              class="group relative block overflow-hidden rounded-xl border border-stone-200 shadow-xs transition hover:border-gold hover:shadow-md"
              title={copy.name}
            >
              <img
                src={tour.image_url}
                alt=""
                loading="lazy"
                class="h-32 w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div class="bg-white p-3">
                <h4 class="font-semibold text-stone-900 line-clamp-2 group-hover:text-pine">
                  {copy.name}
                </h4>
                <p class="mt-1 text-xs text-stone-600 line-clamp-2">
                  {copy.description}
                </p>
                <div class="mt-2 flex items-center justify-between">
                  <span class="text-[10px] font-medium text-stone-500">
                    {formatDistance(Math.round(tour.distanceMeters))}
                  </span>
                  <span class="text-[10px] font-bold uppercase tracking-wide text-gold">
                    {dict.tickets}
                  </span>
                </div>
              </div>
            </a>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Nearby markets section -->
    {#if data.nearbyMarkets.length > 0}
      <div class="mt-12">
        <h3 class="text-2xl font-bold text-ink-brand">{dict.nearbyMarkets}</h3>
        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          {#each data.nearbyMarkets as market}
            <a
              href={`${data.localePath === "/" ? "" : data.localePath}/market/${encodeURIComponent(market.id)}`}
              class="group block overflow-hidden rounded-lg border border-stone-200 transition hover:border-pine hover:shadow-md"
            >
              <img
                src={market.image_url}
                alt={market.name}
                class="h-32 w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div class="bg-white p-4">
                <h4 class="font-semibold text-stone-900 group-hover:text-pine">
                  {market.name}
                </h4>
                <p class="mt-1 text-xs text-stone-600">
                  {market.address}
                </p>
              </div>
            </a>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</main>
