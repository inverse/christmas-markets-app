import type * as cheerio from "cheerio";
import type { MarketTag, TransitStop } from "../../src/shared/types.ts";

// Postcode ranges to Berlin districts (Bezirke)
const POSTCODE_DISTRICTS: [number, number, string][] = [
  [10115, 10119, "Mitte"],
  [10551, 10559, "Tiergarten"],
  [10245, 10249, "Friedrichshain"],
  [10179, 10199, "Kreuzberg"],
  [10781, 10789, "Schöneberg"],
  [10961, 10969, "Neukölln"],
  [10405, 10439, "Prenzlauer Berg"],
  [13187, 13189, "Pankow"],
  [13156, 13159, "Reinickendorf"],
  [13347, 13349, "Wedding"],
  [13405, 13409, "Spandau"],
  [14195, 14199, "Steglitz-Zehlendorf"],
  [12161, 12169, "Tempelhof-Schöneberg"],
  [12277, 12279, "Köpenick"],
  [12277, 12279, "Lichtenberg"],
  [13051, 13059, "Marzahn-Hellersdorf"],
];

/**
 * Parse postcode (5-digit German format) to find the district.
 * Returns "Bezirk Name" or null if not found.
 */
export function districtFromPostcode(postcode: string): string | null {
  const pc = parseInt(postcode, 10);
  if (isNaN(pc)) return null;

  for (const [min, max, district] of POSTCODE_DISTRICTS) {
    if (pc >= min && pc <= max) {
      return district;
    }
  }
  return null;
}

/**
 * Extract district from "Christmas Markets in {District}" link on the page.
 */
export function districtFromPageLink($: cheerio.CheerioAPI): string | null {
  // Look for a link matching "Christmas Markets in <District>"
  const link = $('a[href*="/christmas-markets"]').filter((_, el) => {
    const text = $(el).text();
    return /Christmas Markets in|Weihnachtsmärkte in/.test(text);
  });

  if (link.length) {
    const text = link.first().text();
    // Extract "District" from "Christmas Markets in District"
    const match = text.match(/(?:Christmas Markets|Weihnachtsmärkte) in (.+)/i);
    if (match) {
      return match[1].trim();
    }
  }

  return null;
}

/**
 * Parse "closed on 22 November and 24 December" or "geschlossen am 24.12."
 * into ISO dates. Returns array of YYYY-MM-DD strings.
 *
 * shortcut: naive regex-based parsing; doesn't handle complex grammar.
 * Upgrade if dates exceed 2 per statement or non-numeric formats appear.
 */
export function parseClosedDates(text: string, year: string): string[] {
  const result: string[] = [];

  // Pattern: "closed on" or "geschlossen am"
  const closedPattern =
    /(?:closed on|geschlossen am)\s+([^.;:]+?)(?:[.;:]|$)/gi;
  let match;

  const months: Record<string, number> = {
    january: 1,
    februar: 2,
    february: 2,
    märz: 3,
    march: 3,
    april: 4,
    mai: 5,
    may: 5,
    juni: 6,
    june: 6,
    juli: 7,
    july: 7,
    august: 8,
    september: 9,
    oktober: 10,
    october: 10,
    november: 11,
    dezember: 12,
    december: 12,
  };

  while ((match = closedPattern.exec(text)) !== null) {
    const dateStr = match[1].trim();

    // Try "DD.MM" or "DD.MM.YYYY" format (German)
    const germanDate = dateStr.match(/(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?/);
    if (germanDate) {
      const day = germanDate[1].padStart(2, "0");
      const month = germanDate[2].padStart(2, "0");
      const y = germanDate[3] || year;
      result.push(`${y}-${month}-${day}`);
      continue;
    }

    // Try "day month" or "day month year" (English/German)
    const dayMonthMatch = dateStr.match(
      /(\d{1,2})\s+([a-zäöü]+)(?:\s+(\d{4}))?/i,
    );
    if (dayMonthMatch) {
      const day = dayMonthMatch[1].padStart(2, "0");
      const monthName = dayMonthMatch[2].toLowerCase();
      const monthNum = months[monthName];
      if (monthNum) {
        const month = String(monthNum).padStart(2, "0");
        const y = dayMonthMatch[3] || year;
        result.push(`${y}-${month}-${day}`);
      }
      continue;
    }

    // Try "month day" or "month day, year" (English only)
    const monthDayMatch = dateStr.match(
      /([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?/i,
    );
    if (monthDayMatch) {
      const monthName = monthDayMatch[1].toLowerCase();
      const monthNum = months[monthName];
      if (monthNum) {
        const day = monthDayMatch[2].padStart(2, "0");
        const month = String(monthNum).padStart(2, "0");
        const y = monthDayMatch[3] || year;
        result.push(`${y}-${month}-${day}`);
      }
    }
  }

  return [...new Set(result)]; // Remove duplicates
}

/**
 * Parse "closed on Mondays" or "montags geschlossen"
 * into weekday numbers (0 = Sunday, 1 = Monday, ..., 6 = Saturday).
 */
export function parseClosedWeekdays(text: string): number[] {
  const days: Record<string, number> = {
    sunday: 0,
    sonntag: 0,
    monday: 1,
    montag: 1,
    tuesday: 2,
    dienstag: 2,
    wednesday: 3,
    mittwoch: 3,
    thursday: 4,
    donnerstag: 4,
    friday: 5,
    freitag: 5,
    saturday: 6,
    samstag: 6,
  };

  const result: number[] = [];
  const pattern = /(?:closed|open)\s+on\s+([a-z\s,and&öäüß]+?)(?:[.;:]|$)/gi;
  let match;

  // Also look for German pattern: "montags" (day + 's' means "on Mondays")

  while ((match = pattern.exec(text)) !== null) {
    const dayList = match[1].split(/[,&\s]+/);
    for (const dayName of dayList) {
      const normalized = dayName.trim().toLowerCase();
      if (normalized in days && !match[0].includes("open")) {
        const dayNum = days[normalized];
        if (!result.includes(dayNum)) {
          result.push(dayNum);
        }
      }
    }
  }

  // Check for German "montags geschlossen" pattern
  const germanMatch = text.match(
    /(montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)(?:\s+geschlossen)?/gi,
  );
  if (germanMatch) {
    for (const dayForm of germanMatch) {
      const baseDay = dayForm
        .replace(/s(?:\s+geschlossen)?/i, "")
        .toLowerCase();
      if (baseDay in days) {
        const dayNum = days[baseDay];
        if (!result.includes(dayNum)) {
          result.push(dayNum);
        }
      }
    }
  }

  return result.sort((a, b) => a - b);
}

/**
 * Scrape public transit stops from the page.
 * Looks for "Public transportation" block with stop names and line numbers.
 */
export function scrapeTransitStops($: cheerio.CheerioAPI): TransitStop[] {
  const result: TransitStop[] = [];

  // Look for a section with "Public transportation" or "Öffentliche Verkehrsmittel"
  const sections = $("h2, h3, strong, dt");
  let transitSection: cheerio.Cheerio<cheerio.Element> | null = null;

  sections.each((_, el) => {
    if (
      /Public\s+(?:transportation|transport)|Öffentliche\s+Verkehrsmittel/i.test(
        $(el).text(),
      )
    ) {
      transitSection = $(el);
    }
  });

  if (!transitSection) return result;

  // Get the content after the header until the next section
  let content = transitSection.next();
  let depth = 0;
  while (content.length && depth < 10) {
    const tagName = content.prop("tagName")?.toLowerCase();
    if (["h1", "h2", "h3", "h4", "h5", "h6"].includes(tagName || "")) {
      break;
    }

    const text = content.text().trim();
    if (text) {
      // Parse lines like "S+U Alexanderplatz 0.1 km · [S3, S5, U2]"
      // or just "S+U Alexanderplatz · S3, S5, U2"
      const lineMatch = text.match(
        /^([^·\n]+?)\s*(?:(\d+\.?\d*)\s*km)?\s*·?\s*(.+)$/,
      );
      if (lineMatch) {
        const stop = lineMatch[1].trim();
        const distance = lineMatch[2] ? parseFloat(lineMatch[2]) : undefined;
        const linesStr = lineMatch[3];

        // Extract line codes like "S3", "U2", "M4"
        const lines = (linesStr.match(/[A-Z]\d+/g) || []).filter(
          (l, i, arr) => arr.indexOf(l) === i,
        );

        if (stop && lines.length > 0) {
          result.push({
            stop,
            lines,
            ...(distance && { distance_km: distance }),
          });
        }
      }
    }

    content = content.next();
    depth++;
  }

  return result;
}

/**
 * Scrape image copyright/credit text.
 * Looks for text in `.image__copyright` or similar elements.
 */
export function scrapeImageCredit($: cheerio.CheerioAPI): string | null {
  // Look for copyright in common places
  const sources = [
    $(".image__copyright").text(),
    $("[class*='copyright']").text(),
    $("img").attr("alt") || "",
  ];

  for (const source of sources) {
    const text = source.trim();
    if (text && !text.startsWith("http")) {
      return text;
    }
  }

  return null;
}

/**
 * Derive market tags from keywords in description and body text.
 * Looks for: kids, medieval, craft/crafts, flea, ice, light/lights
 */
export function deriveMarketTags(
  description: string,
  bodyText: string,
): MarketTag[] {
  const text = `${description} ${bodyText}`.toLowerCase();
  const tags = new Set<MarketTag>();

  if (/\b(?:kids?|children|family)\b/.test(text)) {
    tags.add("kids");
  }
  if (/\bmediev(?:al|er)\b/.test(text)) {
    tags.add("medieval");
  }
  if (/\b(?:crafts?|handmade|artisan)\b/.test(text)) {
    tags.add("crafts");
  }
  if (/\b(?:flea|fleamarket|second.?hand)\b/.test(text)) {
    tags.add("flea");
  }
  if (/\b(?:ice|skating|schlittschuh)\b/.test(text)) {
    tags.add("ice");
  }
  if (/\b(?:light|lights|illumination|beleuchtet)\b/.test(text)) {
    tags.add("lights");
  }
  // "food" should come from admission check or explicit mention
  if (/\b(?:food|cuisine|restaurant|culinary)\b/.test(text)) {
    tags.add("food");
  }

  return Array.from(tags) as MarketTag[];
}

/**
 * Check if admission is free.
 * Looks for "Free" or "Kostenlos" (case-insensitive) in the admission text.
 */
export function isFreeEntry(admission: string | null): boolean {
  if (!admission) return false;
  return /\b(?:free|kostenlos)\b/i.test(admission);
}
