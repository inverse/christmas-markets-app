<script lang="ts">
  import { page } from "$app/state";
  import Map from "#lib/components/Map.svelte";
  import MarketList from "#lib/components/MarketList.svelte";
  import WelcomeModal from "#lib/components/WelcomeModal.svelte";
  import AboutModal from "#lib/components/AboutModal.svelte";
  import InstallPrompt from "#lib/components/InstallPrompt.svelte";
  import { onMount } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import {
    menuOpen,
    openMenu,
    closeMenu,
    aboutOpen,
    welcomeOpen,
    openAbout,
    closeAbout,
    openWelcome,
    closeWelcome,
  } from "#lib/mapStore";
  import { initMarkets } from "#lib/mapStore";
  import { simulatedDate } from "#lib/utils/date";
  import {
    getEarliestDate,
    isMarketOpenOnDate,
    isValidIsoDate,
    nextMarketDate,
    seasonRange,
    toIsoDate,
    type MarketStatus,
  } from "#lib/utils/marketStatus";
  import { messages, interpolate } from "#lib/i18n/messages";

  let { data } = $props();
  let markets = $derived(data.markets);
  $effect(() => initMarkets(data.markets));
  let now = $derived($simulatedDate || new Date());
  let today = $derived(toIsoDate(now));

  // Optional ?date=YYYY-MM-DD; absent or invalid means "today" (normal view).
  function dateFromSearch(search: string): string | null {
    const date = new URLSearchParams(search).get("date");
    return date && isValidIsoDate(date) ? date : null;
  }
  let planDate = $state<string | null>(dateFromSearch(page.url.search));
  let statusDay = $derived(planDate ?? today);

  function statusesOn(day: string) {
    const statuses = new SvelteMap<string, MarketStatus>();
    for (const market of markets) {
      statuses.set(
        market.id,
        isMarketOpenOnDate(
          market.dates,
          day,
          market.closed_dates,
          market.closed_weekdays,
        ).status,
      );
    }
    return statuses;
  }

  const statusByMarket = $derived(statusesOn(statusDay));
  // The welcome modal describes the real present, never the planned day.
  const todayStatuses = $derived(
    planDate ? [...statusesOn(today).values()] : [...statusByMarket.values()],
  );

  const earliestDates = $derived.by(() => {
    const dates = new SvelteMap<string, Date>();
    for (const market of markets) {
      dates.set(market.id, getEarliestDate(market.dates));
    }
    return dates;
  });

  const season = $derived(seasonRange(markets));
  const nextDate = $derived(
    planDate ? nextMarketDate(markets, planDate) : null,
  );

  // Writes the plan date into the current history entry, keeping its hash and
  // history.state (SvelteKit's replaceState would drop the #menu view marker).
  function syncUrl() {
    const query = planDate ? `?date=${planDate}` : "";
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${query}${window.location.hash}`,
    );
  }

  function selectDate(date: string | null) {
    planDate = date;
    syncUrl();
  }

  // Adopts the date already in the entry we landed on; the URL is the source
  // of truth, so no history write happens here.
  function restoreDateFromUrl() {
    planDate = dateFromSearch(window.location.search);
  }

  const anyMarketOpen = $derived(todayStatuses.some((s) => s === "open"));
  const allMarketsClosed = $derived(
    todayStatuses.every((s) => s === "closed" || s === "unknown"),
  );

  const daysUntilFirst = $derived.by(() => {
    let earliest = Infinity;
    for (const market of markets) {
      const dates = market.dates;
      if (!dates) continue;
      if (dates.type === "range" && dates.start_date) {
        const t = new Date(dates.start_date).getTime();
        if (t >= now.getTime() && t < earliest) earliest = t;
      } else if (dates.type === "dates" && Array.isArray(dates.dates)) {
        for (const d of dates.dates) {
          const t = new Date(d).getTime();
          if (t >= now.getTime() && t < earliest) earliest = t;
        }
      }
    }
    if (earliest === Infinity) return undefined;
    const diffTime = earliest - now.getTime();
    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return days > 0 ? days : undefined;
  });

  onMount(() => {
    const hasSeen = localStorage.getItem("hasSeenWelcome");
    if (hasSeen) return;
    localStorage.setItem("hasSeenWelcome", "true");
    // A shared market link is more relevant than the intro, so don't stomp it.
    if (window.location.hash === "") openWelcome();
  });

  const jsonLd = $derived.by(() => {
    const dict = messages(data.locale);
    const origin = data.origin;
    const localePath = data.localePath;
    const year = data.year;
    const title = interpolate(dict.title, { year });
    const description = interpolate(dict.description, { year });
    const itemListElement = markets.map((market, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: market.name,
      url: `${origin}${localePath === "/" ? "" : localePath}/market/${encodeURIComponent(market.id)}`,
    }));
    return {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description: description,
      url: `${origin}${localePath}`,
      inLanguage: data.locale === "de" ? "de-DE" : "en-GB",
      mainEntity: {
        "@type": "ItemList",
        name: dict.menuTitle,
        numberOfItems: markets.length,
        itemListElement,
      },
    };
  });
</script>

<svelte:head>
  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
  {@html `<script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll("<", "\\u003c")}</` +
    `script>`}
  <title>{interpolate(messages(data.locale).title, { year: data.year })}</title>
  <meta name="description" content={interpolate(messages(data.locale).description, { year: data.year })} />
</svelte:head>

<!-- Back/forward lands on an entry whose ?date may differ from memory; adopt it. -->
<svelte:window onpopstate={restoreDateFromUrl} />
<main class="h-dvh w-screen relative">
  {#if $welcomeOpen}
    <WelcomeModal
      locale={data.locale}
      daysUntilFirstMarket={daysUntilFirst}
      marketCount={markets.length}
      {anyMarketOpen}
      {allMarketsClosed}
      onClose={closeWelcome}
      onShowOpenMarkets={() => {
        openMenu();
      }}
    />
  {/if}

  {#if $aboutOpen}
    <AboutModal onClose={closeAbout} locale={data.locale} />
  {/if}

  <Map {markets} {statusByMarket} locale={data.locale} />

  <button
    onclick={openMenu}
    aria-expanded={$menuOpen}
    class="font-sans site-menu-button absolute top-4 left-4 z-[500] flex items-center gap-2 bg-pine text-snow pl-3 pr-4 py-2.5 rounded-full shadow-lg border border-gold/60 hover:bg-pine-dark transition"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      class="w-5 h-5"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
    <span class="font-sans font-semibold">{messages(data.locale).menu}</span>
  </button>
  {#if $menuOpen}
    <MarketList
      locale={data.locale}
      {markets}
      {statusByMarket}
      {earliestDates}
      {planDate}
      {nextDate}
      {season}
      onSetDate={selectDate}
      onClose={closeMenu}
      onShowWelcome={openWelcome}
      onShowAbout={openAbout}
    />
  {/if}

  <InstallPrompt
    locale={data.locale}
    menuOpen={$menuOpen}
    welcomeOpen={$welcomeOpen}
    aboutOpen={$aboutOpen}
  />
</main>
