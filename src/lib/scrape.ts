import * as cheerio from "cheerio";
import type { ScrapedBrandData, ScrapedColorEntry, ScrapedReview } from "@/types/generation";

// ── Public API ──────────────────────────────────────────────

export async function scrapeBrand(
  brandName: string,
  url?: string
): Promise<ScrapedBrandData> {
  const candidateUrls = url ? [url] : buildCandidateUrls(brandName);

  for (const candidate of candidateUrls) {
    try {
      const result = await attemptScrape(brandName, candidate);
      if (result) return result;
    } catch {
      continue;
    }
  }

  return fallbackData(brandName);
}

function buildCandidateUrls(brandName: string): string[] {
  const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const slugDashed = brandName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+$/, "");
  return [
    `https://www.${slug}.com`,
    `https://${slug}.com`,
    `https://www.${slugDashed}.com`,
  ];
}

async function attemptScrape(
  brandName: string,
  url: string
): Promise<ScrapedBrandData | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });

    if (!res.ok) return null;

    const html = await res.text();
    const $ = cheerio.load(html);

    const colorResult = extractColors($, html);
    const imageResult = extractImages($, url);

    return {
      url,
      name: extractBrandName($, brandName),
      description: extractDescription($),
      ogImage: extractOgImage($, url),
      images: imageResult.all,
      heroImages: imageResult.hero,
      productImages: imageResult.product,
      colors: colorResult.flat,
      colorPalette: colorResult.palette,
      productNames: extractProductNames($),
      metaDescription:
        $('meta[name="description"]').attr("content")?.trim() ?? "",
      rawTextSnippets: extractTextSnippets($),
      reviews: extractReviews($),
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ── Brand name / description (unchanged) ─────────────────────

function extractBrandName($: cheerio.CheerioAPI, fallback: string): string {
  const ogSiteName = $('meta[property="og:site_name"]')
    .attr("content")
    ?.trim();
  if (ogSiteName) return ogSiteName;

  const title = $("title").text().trim();
  if (title) {
    const cleaned = title.split(/[|\-–—]/)[0]?.trim();
    if (cleaned && cleaned.length < 60) return cleaned;
  }

  return fallback;
}

function extractDescription($: cheerio.CheerioAPI): string {
  return (
    $('meta[property="og:description"]').attr("content")?.trim() ??
    $('meta[name="description"]').attr("content")?.trim() ??
    ""
  );
}

function extractOgImage(
  $: cheerio.CheerioAPI,
  baseUrl: string
): string | null {
  const ogImg = $('meta[property="og:image"]').attr("content")?.trim();
  if (!ogImg) return null;
  return resolveUrl(ogImg, baseUrl);
}

// ═══════════════════════════════════════════════════════════════
// COLOR EXTRACTION
// ═══════════════════════════════════════════════════════════════

interface ColorResult {
  flat: string[];
  palette: ScrapedColorEntry[];
}

function extractColors($: cheerio.CheerioAPI, html: string): ColorResult {
  const freq = new Map<string, number>();

  const styleBlocks = $("style")
    .map((_, el) => $(el).text())
    .get()
    .join("\n");

  const inlineStyles = (html.match(/style="[^"]*"/g) ?? []).join(" ");
  const allCss = styleBlocks + "\n" + inlineStyles;

  extractCssCustomProperties(allCss, freq);
  extractThemeMetadata($, freq);
  extractHexColors(allCss, freq);
  extractRgbColors(allCss, freq);
  extractHslColors(allCss, freq);
  extractShopifyColors($, freq);

  const ranked = rankAndAssignRoles(freq);

  return {
    flat: ranked.map((c) => c.hex),
    palette: ranked,
  };
}

function extractCssCustomProperties(
  css: string,
  freq: Map<string, number>
): void {
  const varPattern =
    /--([\w-]*(?:brand|primary|secondary|accent|main|color|bg|background|text|link|cta|button|heading|border|highlight)[\w-]*):\s*([^;}\n]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = varPattern.exec(css)) !== null) {
    const value = match[2].trim();
    const hex = cssValueToHex(value);
    if (hex) {
      addColor(freq, hex, 5);
    }
  }

  const allVarPattern = /--[\w-]+:\s*(#[0-9a-fA-F]{3,8})\b/g;
  while ((match = allVarPattern.exec(css)) !== null) {
    const hex = normalizeHex(match[1]);
    if (hex) addColor(freq, hex, 3);
  }
}

function extractThemeMetadata(
  $: cheerio.CheerioAPI,
  freq: Map<string, number>
): void {
  const metaSelectors = [
    'meta[name="theme-color"]',
    'meta[name="msapplication-TileColor"]',
    'meta[name="msapplication-navbutton-color"]',
    'meta[name="apple-mobile-web-app-status-bar-style"]',
  ];

  for (const sel of metaSelectors) {
    const val = $(sel).attr("content")?.trim();
    const hex = val ? cssValueToHex(val) : null;
    if (hex) addColor(freq, hex, 4);
  }
}

function extractHexColors(css: string, freq: Map<string, number>): void {
  const hexPattern = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?=[;\s,"')}\]:])/g;
  let match: RegExpExecArray | null;

  while ((match = hexPattern.exec(css)) !== null) {
    const hex = normalizeHex(match[0]);
    if (hex) addColor(freq, hex, 1);
  }
}

function extractRgbColors(css: string, freq: Map<string, number>): void {
  const rgbPattern =
    /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)/gi;
  let match: RegExpExecArray | null;

  while ((match = rgbPattern.exec(css)) !== null) {
    const r = clamp(parseInt(match[1], 10), 0, 255);
    const g = clamp(parseInt(match[2], 10), 0, 255);
    const b = clamp(parseInt(match[3], 10), 0, 255);
    const hex = rgbToHex(r, g, b);
    addColor(freq, hex, 1);
  }
}

function extractHslColors(css: string, freq: Map<string, number>): void {
  const hslPattern =
    /hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%(?:\s*,\s*[\d.]+)?\s*\)/gi;
  let match: RegExpExecArray | null;

  while ((match = hslPattern.exec(css)) !== null) {
    const h = parseFloat(match[1]);
    const s = parseFloat(match[2]) / 100;
    const l = parseFloat(match[3]) / 100;
    const { r, g, b } = hslToRgb(h, s, l);
    const hex = rgbToHex(r, g, b);
    addColor(freq, hex, 1);
  }
}

function extractShopifyColors($: cheerio.CheerioAPI, freq: Map<string, number>): void {
  $("script").each((_, el) => {
    const text = $(el).text();
    if (!text.includes("Shopify") && !text.includes("theme")) return;

    const hexMatches = text.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
    for (const h of hexMatches.slice(0, 10)) {
      const hex = normalizeHex(h);
      if (hex) addColor(freq, hex, 2);
    }
  });
}

function addColor(freq: Map<string, number>, hex: string, weight: number): void {
  if (!isValidHex(hex)) return;
  freq.set(hex, (freq.get(hex) ?? 0) + weight);
}

function rankAndAssignRoles(freq: Map<string, number>): ScrapedColorEntry[] {
  const entries = Array.from(freq.entries())
    .map(([hex, count]) => ({ hex, count, ...hexToHSL(hex) }))
    .filter((c) => !isUtilityGray(c));

  entries.sort((a, b) => b.count - a.count);

  const result: ScrapedColorEntry[] = [];
  const used = new Set<string>();

  const chromatic = entries.filter((c) => c.saturation > 0.08);
  const neutrals = entries.filter((c) => c.saturation <= 0.08);

  if (chromatic.length > 0) {
    result.push({
      hex: chromatic[0].hex,
      role: "primary",
      frequency: chromatic[0].count,
    });
    used.add(chromatic[0].hex);
  }

  if (chromatic.length > 1) {
    result.push({
      hex: chromatic[1].hex,
      role: "secondary",
      frequency: chromatic[1].count,
    });
    used.add(chromatic[1].hex);
  }

  const accentCandidate = chromatic
    .filter((c) => !used.has(c.hex))
    .sort((a, b) => b.saturation - a.saturation)[0];
  if (accentCandidate) {
    result.push({
      hex: accentCandidate.hex,
      role: "accent",
      frequency: accentCandidate.count,
    });
    used.add(accentCandidate.hex);
  }

  const bgCandidate = neutrals
    .filter((c) => !used.has(c.hex))
    .sort((a, b) => b.lightness - a.lightness)[0];
  if (bgCandidate) {
    result.push({
      hex: bgCandidate.hex,
      role: "background",
      frequency: bgCandidate.count,
    });
    used.add(bgCandidate.hex);
  }

  const textCandidate = neutrals
    .filter((c) => !used.has(c.hex))
    .sort((a, b) => a.lightness - b.lightness)[0];
  if (textCandidate) {
    result.push({
      hex: textCandidate.hex,
      role: "text",
      frequency: textCandidate.count,
    });
    used.add(textCandidate.hex);
  }

  for (const entry of entries) {
    if (result.length >= 10) break;
    if (used.has(entry.hex)) continue;
    result.push({ hex: entry.hex, role: "other", frequency: entry.count });
    used.add(entry.hex);
  }

  return result;
}

function isUtilityGray(c: {
  saturation: number;
  lightness: number;
}): boolean {
  return c.saturation < 0.02 && c.lightness > 0.2 && c.lightness < 0.93;
}

// ── Color conversion helpers ─────────────────────────────────

function cssValueToHex(value: string): string | null {
  const trimmed = value.trim().toLowerCase();

  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return normalizeHex(trimmed);

  const rgbMatch = trimmed.match(
    /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/
  );
  if (rgbMatch) {
    return rgbToHex(
      clamp(parseInt(rgbMatch[1], 10), 0, 255),
      clamp(parseInt(rgbMatch[2], 10), 0, 255),
      clamp(parseInt(rgbMatch[3], 10), 0, 255)
    );
  }

  const hslMatch = trimmed.match(
    /hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/
  );
  if (hslMatch) {
    const { r, g, b } = hslToRgb(
      parseFloat(hslMatch[1]),
      parseFloat(hslMatch[2]) / 100,
      parseFloat(hslMatch[3]) / 100
    );
    return rgbToHex(r, g, b);
  }

  return null;
}

function normalizeHex(hex: string): string | null {
  const h = hex.replace("#", "").toLowerCase();
  if (h.length === 3) return "#" + h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length === 6) return "#" + h;
  if (h.length === 8) return "#" + h.slice(0, 6);
  return null;
}

function isValidHex(hex: string | null): hex is string {
  return hex !== null && /^#[0-9a-f]{6}$/.test(hex);
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    r.toString(16).padStart(2, "0") +
    g.toString(16).padStart(2, "0") +
    b.toString(16).padStart(2, "0")
  );
}

function hslToRgb(
  h: number,
  s: number,
  l: number
): { r: number; g: number; b: number } {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function hexToHSL(hex: string): {
  hue: number;
  saturation: number;
  lightness: number;
} {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) return { hue: 0, saturation: 0, lightness: l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;

  return { hue: h * 360, saturation: s, lightness: l };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

// ═══════════════════════════════════════════════════════════════
// IMAGE EXTRACTION
// ═══════════════════════════════════════════════════════════════

interface ImageCandidate {
  url: string;
  score: number;
  category: "hero" | "product" | "general";
}

interface ImageResult {
  all: string[];
  hero: string[];
  product: string[];
}

function extractImages(
  $: cheerio.CheerioAPI,
  baseUrl: string
): ImageResult {
  const candidates: ImageCandidate[] = [];
  const seenNormalized = new Set<string>();

  function addCandidate(
    rawUrl: string,
    score: number,
    category: ImageCandidate["category"]
  ): void {
    const resolved = resolveUrl(rawUrl, baseUrl);
    const normalized = normalizeImageUrl(resolved);
    if (seenNormalized.has(normalized)) return;
    if (isExcludedImage(resolved)) return;
    seenNormalized.add(normalized);
    candidates.push({ url: resolved, score, category });
  }

  collectOgImages($, baseUrl, addCandidate);
  collectJsonLdImages($, addCandidate);
  collectImgTags($, addCandidate);
  collectPictureElements($, baseUrl, addCandidate);
  collectBackgroundImages($, baseUrl, addCandidate);

  candidates.sort((a, b) => b.score - a.score);

  const all: string[] = [];
  const hero: string[] = [];
  const product: string[] = [];
  const finalSeen = new Set<string>();

  for (const c of candidates) {
    if (all.length >= 8) break;
    if (finalSeen.has(c.url)) continue;
    finalSeen.add(c.url);
    all.push(c.url);
    if (c.category === "hero" && hero.length < 3) hero.push(c.url);
    if (c.category === "product" && product.length < 5) product.push(c.url);
  }

  return { all, hero, product };
}

type AddCandidateFn = (
  url: string,
  score: number,
  category: ImageCandidate["category"]
) => void;

function collectOgImages(
  $: cheerio.CheerioAPI,
  baseUrl: string,
  add: AddCandidateFn
): void {
  $('meta[property="og:image"]').each((_, el) => {
    const src = $(el).attr("content")?.trim();
    if (src) add(resolveUrl(src, baseUrl), 20, "hero");
  });
}

function collectJsonLdImages(
  $: cheerio.CheerioAPI,
  add: AddCandidateFn
): void {
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item["@type"] === "Product") {
          const imgs = Array.isArray(item.image)
            ? item.image
            : item.image
              ? [item.image]
              : [];
          for (const img of imgs.slice(0, 4)) {
            const url = typeof img === "string" ? img : img?.url;
            if (url) add(url, 15, "product");
          }
        }
        if (item["@type"] === "Organization" && item.logo) {
          const url =
            typeof item.logo === "string" ? item.logo : item.logo?.url;
          if (url) add(url, 5, "general");
        }
      }
    } catch {
      // malformed JSON-LD
    }
  });
}

function collectImgTags(
  $: cheerio.CheerioAPI,
  add: AddCandidateFn
): void {
  $("img").each((_, el) => {
    const $el = $(el);
    const src =
      getBestSrc($el) ??
      $el.attr("src")?.trim();
    if (!src) return;

    let score = 0;
    const category = classifyImageElement($el);

    const w = parseInt($el.attr("width") ?? "0", 10);
    const h = parseInt($el.attr("height") ?? "0", 10);

    if (w > 0 && h > 0) {
      if (w < 50 || h < 50) return;
      const area = w * h;
      if (area >= 500_000) score += 12;
      else if (area >= 100_000) score += 8;
      else if (area >= 10_000) score += 4;
      else score += 1;

      const ratio = w / h;
      if (ratio >= 0.5 && ratio <= 2.0) score += 3;
    } else {
      score += 2;
    }

    score += positionScore($el);
    score += semanticScore(src, $el.attr("alt") ?? "");

    if (category === "hero") score += 5;
    if (category === "product") score += 3;

    add(src, score, category);
  });
}

function collectPictureElements(
  $: cheerio.CheerioAPI,
  baseUrl: string,
  add: AddCandidateFn
): void {
  $("picture").each((_, el) => {
    const $pic = $(el);
    let bestSrc: string | null = null;
    let bestW = 0;

    $pic.find("source").each((__, srcEl) => {
      const srcset = $(srcEl).attr("srcset");
      if (!srcset) return;
      const parsed = parseSrcset(srcset);
      for (const entry of parsed) {
        if (entry.width > bestW) {
          bestW = entry.width;
          bestSrc = entry.url;
        }
      }
    });

    if (!bestSrc) {
      bestSrc = $pic.find("img").attr("src")?.trim() ?? null;
    }

    if (bestSrc) {
      add(resolveUrl(bestSrc, baseUrl), 10, "hero");
    }
  });
}

function collectBackgroundImages(
  $: cheerio.CheerioAPI,
  baseUrl: string,
  add: AddCandidateFn
): void {
  const bgPattern = /background(?:-image)?\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;

  const styleBlocks = $("style")
    .map((_, el) => $(el).text())
    .get()
    .join("\n");

  let match: RegExpExecArray | null;
  while ((match = bgPattern.exec(styleBlocks)) !== null) {
    const url = match[1].trim();
    if (url && !url.startsWith("data:")) {
      add(resolveUrl(url, baseUrl), 8, "hero");
    }
  }

  $("[style]").each((_, el) => {
    const style = $(el).attr("style") ?? "";
    const inlineMatch = bgPattern.exec(style);
    bgPattern.lastIndex = 0;
    if (inlineMatch) {
      const url = inlineMatch[1].trim();
      if (url && !url.startsWith("data:")) {
        add(resolveUrl(url, baseUrl), 7, "hero");
      }
    }
  });
}

// ── Image helper functions ───────────────────────────────────

function getBestSrc(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $el: cheerio.Cheerio<any>
): string | null {
  for (const attr of ["data-src", "data-lazy-src", "data-original"]) {
    const val = $el.attr(attr)?.trim();
    if (val && !val.startsWith("data:")) return val;
  }

  const srcset = $el.attr("srcset") ?? $el.attr("data-srcset");
  if (srcset) {
    const entries = parseSrcset(srcset);
    if (entries.length > 0) {
      entries.sort((a, b) => b.width - a.width);
      return entries[0].url;
    }
  }

  return null;
}

function parseSrcset(srcset: string): { url: string; width: number }[] {
  const entries: { url: string; width: number }[] = [];
  const parts = srcset.split(",");

  for (const part of parts) {
    const tokens = part.trim().split(/\s+/);
    if (tokens.length < 1) continue;
    const url = tokens[0];
    if (!url) continue;

    let width = 0;
    for (let i = 1; i < tokens.length; i++) {
      const wMatch = tokens[i].match(/^(\d+)w$/);
      if (wMatch) {
        width = parseInt(wMatch[1], 10);
        break;
      }
      const xMatch = tokens[i].match(/^([\d.]+)x$/);
      if (xMatch) {
        width = Math.round(parseFloat(xMatch[1]) * 1000);
        break;
      }
    }

    entries.push({ url, width });
  }

  return entries;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function classifyImageElement(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $el: cheerio.Cheerio<any>
): ImageCandidate["category"] {
  const cls = ($el.attr("class") ?? "").toLowerCase();
  const alt = ($el.attr("alt") ?? "").toLowerCase();
  const src = ($el.attr("src") ?? "").toLowerCase();

  if (
    /hero|banner|header-img|jumbotron|splash|featured-image/i.test(
      cls + " " + alt + " " + src
    )
  )
    return "hero";
  if (
    /product|item|sku|variant|collection/i.test(cls + " " + alt + " " + src)
  )
    return "product";

  return "general";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function positionScore($el: cheerio.Cheerio<any>): number {
  let score = 0;

  const parents = $el.parents().toArray();
  for (const p of parents.slice(0, 6)) {
    const tag = (p as { tagName?: string }).tagName?.toLowerCase() ?? "";
    const cls =
      ("attribs" in p ? (p as { attribs: Record<string, string> }).attribs?.class : "") ?? "";
    const combined = tag + " " + cls.toLowerCase();

    if (/header|hero|banner|jumbotron|splash/.test(combined)) {
      score += 6;
      break;
    }
    if (/main|article|section/.test(tag)) {
      score += 2;
      break;
    }
    if (/footer|nav|sidebar/.test(combined)) {
      score -= 3;
      break;
    }
  }

  return score;
}

function semanticScore(src: string, alt: string): number {
  let score = 0;
  const combined = (src + " " + alt).toLowerCase();

  if (/\/products?\//i.test(src)) score += 4;
  if (/\/collections?\//i.test(src)) score += 3;
  if (/\/hero|\/banner|\/featured/i.test(src)) score += 5;

  if (/product|collection|bestseller/i.test(alt)) score += 3;
  if (/hero|banner|featured/i.test(alt)) score += 4;

  if (/icon|logo|badge|payment|flag|avatar|sprite|arrow|caret/i.test(combined))
    score -= 8;

  return score;
}

function isExcludedImage(url: string): boolean {
  const lower = url.toLowerCase();
  if (/^data:/.test(lower)) return true;
  if (/\.svg(\?|$)/.test(lower)) return true;
  if (/spacer|pixel|tracking|1x1|blank\.|shim\./i.test(lower)) return true;
  if (/\/payments?\//i.test(lower)) return true;
  if (/trustpilot|bbb\.org|mcafee|norton/i.test(lower)) return true;
  return false;
}

function normalizeImageUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.origin + u.pathname;
  } catch {
    return url;
  }
}

// ── Review extraction ────────────────────────────────────────

function extractReviews($: cheerio.CheerioAPI): ScrapedReview[] {
  const reviews: ScrapedReview[] = [];
  const seenBodies = new Set<string>();

  function addReview(body: string, author: string, rating?: number): void {
    const cleaned = body.trim().replace(/\s+/g, " ");
    if (cleaned.length < 15 || cleaned.length > 500) return;
    const key = cleaned.toLowerCase().slice(0, 80);
    if (seenBodies.has(key)) return;
    seenBodies.add(key);
    reviews.push({
      body: cleaned.slice(0, 300),
      author: author.trim() || "Customer",
      rating,
    });
  }

  // Source 1: JSON-LD structured data (highest quality)
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        const reviewList = item.review ?? item.reviews ?? [];
        const arr = Array.isArray(reviewList) ? reviewList : [reviewList];
        for (const r of arr) {
          if (reviews.length >= 10) return;
          const body =
            typeof r.reviewBody === "string"
              ? r.reviewBody
              : r.description ?? r.text ?? "";
          const author =
            typeof r.author === "string"
              ? r.author
              : r.author?.name ?? "";
          const rating =
            typeof r.reviewRating?.ratingValue === "number"
              ? r.reviewRating.ratingValue
              : r.reviewRating?.ratingValue
                ? parseFloat(r.reviewRating.ratingValue)
                : undefined;
          if (body) addReview(body, author, rating);
        }
      }
    } catch {
      // malformed JSON-LD
    }
  });

  if (reviews.length >= 3) return reviews.slice(0, 10);

  // Source 2: Common review DOM selectors
  const reviewSelectors = [
    ".review",
    "[class*=review-card]",
    "[class*=review-item]",
    "[class*=testimonial]",
    ".customer-quote",
    "[class*=ugc-card]",
    ".yotpo-review",
    ".jdgm-rev",
    ".stamped-review",
    ".spr-review",
    ".loox-review",
  ];

  for (const sel of reviewSelectors) {
    if (reviews.length >= 10) break;
    $(sel).each((_, el) => {
      if (reviews.length >= 10) return false;
      const $el = $(el);

      const bodyEl = $el.find(
        "[class*=review-body], [class*=review-content], [class*=review-text], p, .text, .content, .body"
      ).first();
      const body = bodyEl.length ? bodyEl.text().trim() : $el.text().trim();

      const authorEl = $el.find(
        "[class*=review-author], [class*=reviewer], .author, .name, .who, cite"
      ).first();
      const author = authorEl.length ? authorEl.text().trim() : "";

      const ratingEl = $el.find("[class*=rating], [data-rating]");
      let rating: number | undefined;
      if (ratingEl.length) {
        const rVal = ratingEl.attr("data-rating") ?? ratingEl.attr("aria-label");
        if (rVal) {
          const parsed = parseFloat(rVal);
          if (!isNaN(parsed) && parsed > 0 && parsed <= 5) rating = parsed;
        }
      }

      if (body) addReview(body, author, rating);
    });
  }

  return reviews.slice(0, 10);
}

// ── Product names & text ─────────────────────────────────────

function extractProductNames($: cheerio.CheerioAPI): string[] {
  const names: string[] = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item["@type"] === "Product" && item.name) {
          names.push(item.name);
        }
        if (
          item["@type"] === "ItemList" &&
          Array.isArray(item.itemListElement)
        ) {
          for (const li of item.itemListElement) {
            if (li.name) names.push(li.name);
            if (li.item?.name) names.push(li.item.name);
          }
        }
      }
    } catch {
      // malformed JSON-LD
    }
  });

  if (names.length === 0) {
    $(
      "h2, h3, .product-title, .product-name, [class*='product'] h3, [class*='product'] h2"
    ).each((_, el) => {
      if (names.length >= 8) return false;
      const text = $(el).text().trim();
      if (text.length > 3 && text.length < 80) names.push(text);
    });
  }

  return [...new Set(names)].slice(0, 8);
}

function extractTextSnippets($: cheerio.CheerioAPI): string[] {
  const snippets: string[] = [];

  $(
    "h1, h2, [class*='hero'] p, [class*='banner'] p, .dek, .subtitle"
  ).each((_, el) => {
    if (snippets.length >= 6) return false;
    const text = $(el).text().trim();
    if (text.length > 10 && text.length < 300) snippets.push(text);
  });

  return snippets;
}

// ── URL helpers ──────────────────────────────────────────────

function resolveUrl(src: string, base: string): string {
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  if (src.startsWith("//")) return "https:" + src;
  try {
    return new URL(src, base).href;
  } catch {
    return src;
  }
}

// ── Fallback ─────────────────────────────────────────────────

function fallbackData(brandName: string): ScrapedBrandData {
  return {
    url: "",
    name: brandName,
    description: "",
    ogImage: null,
    images: [],
    heroImages: [],
    productImages: [],
    colors: [],
    colorPalette: [],
    productNames: [],
    metaDescription: "",
    rawTextSnippets: [],
    reviews: [],
  };
}
