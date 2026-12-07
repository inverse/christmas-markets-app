import type { Dates } from "./dateParser";

type WithoutRaw<T> = T extends { raw: string } ? Omit<T, "raw"> : never;

export type Locale = "en" | "de";

/** Keyword-derived market features; labels live in messages.tagLabels. */
export type MarketTag = "kids" | "food" | "ice" | "medieval" | "crafts" | "lights";

export interface TransitStop {
  /** Stop name as published, e.g. "S+U Alexanderplatz". */
  stop: string;
  distance_km?: number;
  /** Line ids, e.g. ["S3", "U2", "M4"]. */
  lines: string[];
}

/** Locale-independent extras scraped from the source page; all optional. */
export interface MarketExtras {
  /** ISO YYYY-MM-DD days inside the season when the market is shut. */
  closed_dates?: string[];
  /** Weekdays (0 = Sunday) the market is shut every week. */
  closed_weekdays?: number[];
  transit?: TransitStop[];
  /** Photo copyright line, e.g. "© dpa". */
  image_credit?: string;
  tags?: MarketTag[];
  /** Berlin district (Bezirk), e.g. "Mitte". */
  district?: string;
  free_entry?: boolean;
}

export type MarketBase = MarketExtras & {
  id: string;
  dates: WithoutRaw<Dates>;
  image_url: string;
  coordinates: { lat: number; lng: number };
  coordinates_approximate?: boolean;
};

export interface MarketLocale {
  name: string;
  address: string;
  dates_raw: string;
  url: string;
  opening_times: string | null;
  admission: string | null;
  description: string;
}

export interface Market
  extends Omit<MarketLocale, "dates_raw">,
    MarketExtras {
  id: string;
  dates: Dates;
  image_url: string;
  coordinates: { lat: number; lng: number };
  coordinates_approximate?: boolean;
}

export interface Attraction {
  id: string;
  name: string;
  coordinates: { lat: number; lng: number };
  image_url: string;
  description: string;
  url: string;
}
