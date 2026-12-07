<script lang="ts">
  import { onMount, onDestroy, type Component } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { browser } from "$app/env";
  import type { MarketStatus } from "#lib/utils/marketStatus";
  import attractions from "../../../data/attractions.json";
  import { fly } from "svelte/transition";
  import { buildAttractionPopup } from "#lib/utils/attractionPopup";
  import type { Attraction, Locale, Market } from "#shared/types";
  import {
    boundingBox,
    findNearestMarket,
    locationErrorMessage,
  } from "#lib/utils/findMe";
  import {
    buildPopup,
    buildUserPopup,
    type NearestMarket,
  } from "#lib/utils/popup";
  import { mapStore, selectedMarket, userPosition } from "#lib/mapStore";
  import { interpolate, messages } from "#lib/i18n/messages";
  import { attractionText } from "#lib/i18n/attractions";
  let {
    markets,
    statusByMarket,
    locale,
  }: {
    markets: Market[];
    statusByMarket: Map<string, MarketStatus>;
    locale: Locale;
  } = $props();

  const dict = $derived(messages(locale));

  // Miniatures of the four market badge styles shown in the legend.
  const legendMarkers: { status: MarketStatus; dot: string }[] = [
    { status: "open", dot: "bg-snow border-pine" },
    {
      status: "upcoming",
      dot: "border-gold bg-[color-mix(in_oklab,var(--color-gold-light)_55%,var(--color-snow))]",
    },
    { status: "closed", dot: "border-stone-400 opacity-60" },
    { status: "unknown", dot: "border-gold border-dashed" },
  ];

  let mapElement: HTMLDivElement;
  let map: L.Map;
  let L: typeof import("leaflet");
  let markers: SvelteMap<string, L.Marker>;
  let popupMarkets: Map<L.Popup, string>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let markerClusterGroup: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let attractionClusterGroup: any;

  let openPopupName: string | null = null;
  let pendingPopupClear: ReturnType<typeof setTimeout> | null = null;
  let unsubscribeSelected: (() => void) | null = null;
  let userMarker: L.Marker;
  let userLocationIcon: L.DivIcon;
  let userNearest: { id: string; distanceMeters: number } | null = null;
  let showClosed = $state(false);

  let treeIcons: Record<MarketStatus, L.DivIcon>;
  let markersReady = $state(false);
  let mapReady = $state(false);
  let legendOpen = $state(false);
  let DevDateSelector: Component | null = $state(null);
  let tileLayerCleanup: (() => void) | undefined;
  const attractionMarkers = new SvelteMap<string, L.Marker>();
  const marketsById = $derived(new Map(markets.map((m) => [m.id, m])));
  function nearestForPopup(): NearestMarket | null {
    if (!userNearest) return null;
    const market = marketsById.get(userNearest.id);
    return market
      ? { name: market.name, distanceMeters: userNearest.distanceMeters }
      : null;
  }

  // Cluster bubbles are interactive divs with no text alternative, so
  // keyboard and screen-reader users meet a focusable "button" with no
  // name. markercluster rebuilds their DOM on every recluster, hence the
  // relabel must re-run after each animationend and on locale switch, not
  // just once at creation.
  function labelClusters() {
    if (!mapElement || !markerClusterGroup) return;

    mapElement.querySelectorAll(".marker-cluster").forEach((clusterEl) => {
      const countSpan = clusterEl.querySelector("span");
      const count = countSpan?.textContent?.trim() ?? "0";
      
      const label = interpolate(dict.clusterLabel, { count });
      clusterEl.setAttribute("aria-label", label);
      clusterEl.setAttribute("title", label);
    });
  }
  $effect(() => {
    if (!markersReady) return;
    void locale;
    labelClusters();
  });

  onMount(() => {
    let cancelled = false;
    let firstFrame = 0;
    let secondFrame = 0;

    const initializeMap = async () => {
      if (!browser) return;
      if (import.meta.env.DEV) {
        const module = await import("#lib/components/DevDateSelector.svelte");
        if (!cancelled) DevDateSelector = module.default;
      }
      const leaflet = await import("leaflet");
      await import("leaflet.markercluster");
      L = leaflet.default || leaflet;
      // SvelteMap needs to be imported if it is from svelte
      const makeTreeIcon = (
        html: string,
        size: number,
        className: string,
      ): L.DivIcon =>
        L.divIcon({
          html,
          className,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          popupAnchor: [0, -size / 2],
        });

      // Status hierarchy: open is the only full-colour marker - the original
      // SVG tree on a light badge with a pine ring and pulse halo, so it
      // pops off the basemap. Upcoming glows softly (gold-tinted badge),
      // closed recedes (smaller, faded), unknown stays tentative (dashed
      // ring). Non-open statuses share a single-ink silhouette (.tree-glyph
      // masks the SVG with currentColor), so each can recolor it.
      treeIcons = {
        open: makeTreeIcon(
          `<div class="relative w-10 h-10">
            <span class="absolute inset-0 rounded-full bg-pulse/50 marker-pulse"></span>
            <span class="map-marker map-marker--open absolute inset-0 rounded-full border-2 border-pine flex items-center justify-center">
              <img src="/icons/christmas-tree-raw.svg" class="w-6 h-6" alt="" />
            </span>
          </div>`,
          40,
          "custom-tree-icon-open",
        ),
        upcoming: makeTreeIcon(
          `<div class="map-marker map-marker--upcoming relative w-8 h-8 rounded-full border-2 border-gold flex items-center justify-center">
            <span class="tree-glyph w-5 h-5 text-gold-dark"></span>
          </div>`,
          32,
          "custom-tree-icon-upcoming",
        ),
        closed: makeTreeIcon(
          `<div class="map-marker relative w-7 h-7 rounded-full border-2 border-stone-400 flex items-center justify-center opacity-60">
            <span class="tree-glyph w-4 h-4 text-stone-400"></span>
          </div>`,
          28,
          "custom-tree-icon-closed",
        ),
        unknown: makeTreeIcon(
          `<div class="map-marker relative w-8 h-8 rounded-full border-2 border-dashed border-gold flex items-center justify-center">
            <span class="tree-glyph w-5 h-5 text-gold-dark"></span>
          </div>`,
          32,
          "custom-tree-icon-unknown",
        ),
      };
      const attractionIcon = makeTreeIcon(
        `<div class="map-marker relative w-8 h-8 rounded-full border-2 border-berry bg-white flex items-center justify-center">
          <img src="/icons/attraction-raw.svg" class="w-4 h-4 text-berry" />
        </div>`,
        32,
        "custom-attraction-icon",
      );
      userLocationIcon = L.divIcon({
        html: `<div class="relative w-8 h-8">
          <span class="absolute inset-0 rounded-full bg-locator/50 marker-pulse"></span>
          <span class="map-marker absolute inset-0 rounded-full border-2 border-locator bg-white flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="currentColor" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5 text-locator"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
          </span>
        </div>`,
        className: "custom-user-icon",
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      map = L.map(mapElement, { zoomControl: false, maxZoom: 19 }).setView(
        [52.52, 13.4],
        12,
      );
      L.control.zoom({ position: "bottomleft" }).addTo(map);

      // OpenStreetMap tiles in both themes; night mode darkens them with a CSS
      // filter on the tile pane (see app.css) so markers, popups and controls
      // keep their real colours and only one basemap is ever fetched.
      const addTiles = () => {
        if (cancelled) return;
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          updateWhenIdle: true,
          keepBuffer: 1,
        }).addTo(map);
      };

      if (document.readyState === "complete") {
        const timer = window.setTimeout(addTiles, 0);
        tileLayerCleanup = () => window.clearTimeout(timer);
      } else {
        const onLoad = () => window.setTimeout(addTiles, 0);
        window.addEventListener("load", onLoad, { once: true });
        tileLayerCleanup = () => window.removeEventListener("load", onLoad);
      }

      markers = new SvelteMap<string, L.Marker>();
      popupMarkets = new SvelteMap<L.Popup, string>();
      markerClusterGroup = L.markerClusterGroup({
        maxClusterRadius: 50,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
      });
      attractionClusterGroup = L.markerClusterGroup({
        maxClusterRadius: 50,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
      });
      markerClusterGroup.on("animationend", () => labelClusters());
      markets.forEach((market: Market) => {
        const status: MarketStatus = statusByMarket.get(market.id) ?? "unknown";
        
        if (market.coordinates_approximate) {
          // Add approximate marker with dashed border
          const marker = L.marker(
            [market.coordinates.lat, market.coordinates.lng],
            { icon: treeIcons.unknown },
          ).bindPopup(
            () => `<div class="text-sm text-pine"><strong>${dict.approximate}</strong><p class="mt-1 text-xs">${dict.approximateLocationMessage}</p></div>`,
            { maxWidth: 340, minWidth: 280, autoPanPaddingTopLeft: L.point(20, 100), autoPanPadding: L.point(20, 60) },
          );
          const popup = marker.getPopup();
          if (popup) popupMarkets.set(popup, market.id);
          markers.set(market.id, marker);
          markerClusterGroup.addLayer(marker);
          return;
        }
        
        const marker = L.marker(
          [market.coordinates.lat, market.coordinates.lng],
          { icon: treeIcons[status] },
        ).bindPopup(
          () =>
            buildPopup(
              marketsById.get(market.id) ?? market,
              statusByMarket.get(market.id) ?? "unknown",
              locale,
              attractions as Attraction[],
            ),
          { maxWidth: 340, minWidth: 280, autoPanPaddingTopLeft: L.point(20, 100), autoPanPadding: L.point(20, 60) },
        );
        const popup = marker.getPopup();
        if (popup) popupMarkets.set(popup, market.id);
        markers.set(market.id, marker);
        markerClusterGroup.addLayer(marker);
      });
      map.addLayer(markerClusterGroup);
      if (__ENABLE_GYG_ATTRACTIONS__) {
        attractions.forEach((attraction: Attraction) => {
          const marker = L.marker(
            [attraction.coordinates.lat, attraction.coordinates.lng],
            {
              icon: attractionIcon,
              title: attractionText(attraction, locale).name,
              alt: attractionText(attraction, locale).name,
            },
          ).bindPopup(() => buildAttractionPopup(attraction, locale), {
            maxWidth: 340,
            minWidth: 280,
            autoPanPaddingTopLeft: L.point(20, 100),
            autoPanPadding: L.point(20, 60),
          });
          attractionClusterGroup.addLayer(marker);
          attractionMarkers.set(attraction.id, marker);
        });
        map.addLayer(attractionClusterGroup);
      }

      markersReady = true;

      // Leaflet closes the previous popup when another one opens, so
      // popupclose also fires while switching markers. The clear is deferred
      // so a popupopen in the same tick cancels it, leaving #market=<new name>.
      map.on("popupopen", (event) => {
        if (pendingPopupClear !== null) {
          clearTimeout(pendingPopupClear);
          pendingPopupClear = null;
        }
        const name = popupMarkets.get(event.popup) ?? null;
        openPopupName = name;
        if (name !== null) selectedMarket.set(name);
      });
      map.on("popupclose", (event) => {
        if ((popupMarkets.get(event.popup) ?? null) !== openPopupName) return;
        openPopupName = null;
        if (pendingPopupClear !== null) clearTimeout(pendingPopupClear);
        pendingPopupClear = setTimeout(() => {
          pendingPopupClear = null;
          if (openPopupName === null) selectedMarket.set(null);
        }, 0);
      });

      unsubscribeSelected = selectedMarket.subscribe((name) => {
        if (name !== null && markers.has(name)) {
          const marker = markers.get(name);
          if (marker && map && !marker.isPopupOpen()) {
            markerClusterGroup.zoomToShowLayer(marker, () => {
              const zoom = Math.max(map.getZoom(), 15);
              map.setView(marker.getLatLng(), zoom);
              // Wait for moveend event before opening popup to avoid clipping
              map.once("moveend", () => {
                marker.openPopup();
              });
            });
          }
        } else if (name === null) {
          map.closePopup();
        }
      });
      
      // Hide zoom buttons on touch devices
      if (window.matchMedia("(pointer: coarse)").matches) {
        const zoomControl = document.querySelector(".leaflet-control-zoom");
        if (zoomControl) {
          (zoomControl as HTMLElement).style.display = "none";
        }
      }

      mapReady = true;
      mapStore.set(map);
    };

    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        if (!cancelled) void initializeMap();
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      tileLayerCleanup?.();
    };
  });
  $effect(() => {
    if (!markersReady) return;
    for (const market of markets) {
      const marker = markers.get(market.id);
      if (!marker) continue;
      const status: MarketStatus = statusByMarket.get(market.id) ?? "unknown";
      marker.setIcon(treeIcons[status]);
      const name = marketsById.get(market.id)?.name ?? market.name;
      marker.getElement()?.setAttribute("aria-label", name);
      marker.getElement()?.setAttribute("title", name);
      
      // Handle visibility based on showClosed state
      if (!showClosed && status === "closed") {
        marker.setOpacity(0);
        const el = marker.getElement();
        if (el) el.style.pointerEvents = "none";
      } else {
        marker.setOpacity(1);
        const el = marker.getElement();
        if (el) el.style.pointerEvents = "auto";
      }
      
      const popup = marker.getPopup();
      if (popup?.isOpen()) {
        popup.setContent(buildPopup(market, status, locale, attractions as Attraction[]));
        popup.update();
      }
    }
    
    // Update open market count
    openMarketCount = markets.filter(
      (market) => statusByMarket.get(market.id) === "open"
    ).length;
  });

  // Marker options carry title/alt, so re-running the icon rebuilds them when
  // the locale flips under an existing pin.
  $effect(() => {
    if (userMarker) {
      userMarker.options.title = dict.youAreHere;
      userMarker.options.alt = dict.youAreHere;
      if (userLocationIcon) userMarker.setIcon(userLocationIcon);
    }
  });

  // Same relabel pass for the attraction pins, whose copy is locale-switched
  // through attractionText rather than the market data objects.
  $effect(() => {
    if (!markersReady) return;
    for (const attraction of attractions as Attraction[]) {
      const name = attractionText(attraction, locale).name;
      const el = attractionMarkers.get(attraction.id)?.getElement();
      el?.setAttribute("aria-label", name);
      el?.setAttribute("title", name);
    }
  });

  onDestroy(() => {
    unsubscribeSelected?.();
    if (pendingPopupClear !== null) clearTimeout(pendingPopupClear);
    if (map) {
      map.remove();
      mapStore.set(null);
    }
  });

  let isLoadingLocation = $state(false);
  // Kept as a code+message pair, not rendered text: the notice must follow
  // the locale when it changes while visible.
  let locationNotice = $state<{ code: number; message: string } | null>(null);

  function ensureUserMarker(map: L.Map, userLatLng: L.LatLng) {
    if (userMarker) {
      userMarker.setLatLng(userLatLng);
      return;
    }
    userMarker = L.marker(userLatLng, {
      ...(userLocationIcon ? { icon: userLocationIcon } : {}),
      title: dict.youAreHere,
      alt: dict.youAreHere,
    })
      .addTo(map)
      .bindPopup(() => buildUserPopup(nearestForPopup(), locale), {
        className: "user-location-popup",
        minWidth: 200,
        maxWidth: 260,
        autoPanPaddingTopLeft: L.point(20, 100),
        autoPanPadding: L.point(20, 60),
      });
  }

  function findMe() {
    if (!navigator.geolocation || !map) {
      locationNotice = { code: 0, message: "" };
      return;
    }
    isLoadingLocation = true;
    locationNotice = null;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const user = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const userLatLng = L.latLng(user.lat, user.lng);
        ensureUserMarker(map, userLatLng);

        const nearest = findNearestMarket(user, markets);
        userNearest = nearest
          ? { id: nearest.market.id, distanceMeters: nearest.distanceMeters }
          : null;
        userPosition.set(user);
        // The popup content is built lazily on open; refresh it if it is
        // already showing while the user re-runs find-me.
        if (userMarker.isPopupOpen()) userMarker.getPopup()?.update();

        // Zoom to fit both user and nearest market
        if (nearest) {
          const marketMarker = markers.get(nearest.market.id);
          if (marketMarker) {
            markerClusterGroup.zoomToShowLayer(marketMarker, () => {
              const box = boundingBox([user, nearest.market.coordinates]);
              if (box) {
                map.fitBounds(
                  L.latLngBounds(
                    L.latLng(box.south, box.west),
                    L.latLng(box.north, box.east),
                  ),
                  { padding: [100, 100] },
                );
              }
              // Wait for moveend before opening popup to avoid clipping
              map.once("moveend", () => {
                marketMarker.openPopup();
              });
            });
          }
        } else {
          map.setView(userLatLng, 15);
        }

        isLoadingLocation = false;
      },
      (error: GeolocationPositionError) => {
        isLoadingLocation = false;
        locationNotice = { code: error.code, message: error.message };
      },
    );
  }
</script>

<div
  bind:this={mapElement}
  class="relative h-dvh w-full bg-cream"
  aria-busy={!mapReady}
>
  <button
    onclick={findMe}
    disabled={isLoadingLocation || !mapReady}
    title={dict.findMyLocation}
    class="absolute top-4 right-4 z-[1000] flex items-center justify-center w-11 h-11 bg-snow text-pine rounded-full shadow-lg border-2 border-gold hover:bg-gold-light/40 transition disabled:opacity-50"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="w-5 h-5 {isLoadingLocation ? 'animate-spin' : ''}"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  </button>
  <!-- Floating open markets filter button at top-center -->

  <!-- Bottom-right controls above Leaflet attribution: legend chip, plus
       dev-only date simulator stacked below it. In prod the legend sits at the
       bottom of the stack. -->
  <div
    class="pointer-events-none absolute bottom-8 right-4 z-[1000] flex flex-col items-end gap-2 [&>*]:pointer-events-auto"
  >
    {#if legendOpen}
      <div
        class="rounded-xl border border-pine/30 bg-surface p-3 shadow-lg"
        transition:fly={{ y: 8, duration: 150 }}
      >
        <ul class="space-y-1.5">
          {#each legendMarkers as marker (marker.status)}
            <li
              class="flex items-center gap-2 text-xs font-medium text-stone-700"
            >
              <span
                class="h-3.5 w-3.5 flex-shrink-0 rounded-full border {marker.dot}"
                aria-hidden="true"
              ></span>
              {dict.status[marker.status]}
            </li>
          {/each}
          {#if __ENABLE_GYG_ATTRACTIONS__}
            <li
              class="flex items-center gap-2 text-xs font-medium text-stone-700"
            >
              <span
                class="h-3.5 w-3.5 flex-shrink-0 rounded-full border-2 border-berry bg-white"
                aria-hidden="true"
              ></span>
              {dict.toursHeading}
            </li>
          {/if}
        </ul>
      </div>
    {/if}
    <button
      onclick={() => (legendOpen = !legendOpen)}
      aria-expanded={legendOpen}
      aria-label={dict.mapLegend}
      title={dict.mapLegend}
      class="flex h-11 w-11 items-center justify-center rounded-full border-2 border-gold bg-snow text-pine shadow-lg transition hover:bg-gold-light/40"
    >
      <i class="fa-solid fa-map" aria-hidden="true"></i>
    </button>
    {#if browser && DevDateSelector}
      <DevDateSelector />
    {/if}
  </div>

  {#if locationNotice}
    <div
      role="status"
      class="absolute bottom-6 left-1/2 z-[1000] flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg bg-pine-dark/90 px-4 py-2.5 text-sm text-snow shadow-lg"
    >
      <span class="flex-1">
        {locationErrorMessage(
          locationNotice.code,
          locationNotice.message,
          locale,
        )}
      </span>
      <button
        onclick={() => (locationNotice = null)}
        aria-label={dict.dismiss}
        class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
      >
        &times;
      </button>
    </div>
  {/if}
</div>

<style>
  :global(.leaflet-container) {
    height: 100%;
    width: 100%;
  }
</style>
