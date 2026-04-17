import type { ResearchResult, ScrapedBrandData } from "@/types/generation";
import { scrapeBrand } from "./scrape";

const KNOWN_BRANDS: Record<string, ResearchResult> = {
  "primal queen": {
    brandName: "Primal Queen",
    category: "Health & Wellness",
    tone: "empowering, ancestral, science-backed",
    audienceDescription:
      "Health-conscious women aged 28–50 who prioritize holistic wellness, ancestral nutrition, and clean supplementation.",
    productTypes: ["supplements", "wellness programs", "nutritional guides"],
    positioning:
      "Premium ancestral wellness brand targeting women who want to optimize health through natural, science-backed protocols.",
  },
  "jones road": {
    brandName: "Jones Road",
    category: "Clean Beauty",
    tone: "premium, approachable, confident",
    audienceDescription:
      "Women aged 35–65 who value clean beauty, minimal routines, and high-quality ingredients over trendy hype.",
    productTypes: ["makeup", "skincare", "complexion products"],
    positioning:
      "Clean luxury beauty brand focused on enhancing natural beauty with simple, effective products for mature consumers.",
  },
  "common hype": {
    brandName: "Common Hype",
    category: "Streetwear & Lifestyle",
    tone: "bold, youthful, culture-driven",
    audienceDescription:
      "Trend-forward consumers aged 18–35 who follow streetwear culture, limited drops, and brand collaborations.",
    productTypes: ["apparel", "sneakers", "accessories", "limited drops"],
    positioning:
      "Culture-driven streetwear brand that capitalizes on hype cycles, exclusivity, and community-driven engagement.",
  },
  "frost buddy": {
    brandName: "Frost Buddy",
    category: "Drinkware & Outdoor Lifestyle",
    tone: "fun, practical, adventure-ready",
    audienceDescription:
      "Active adults aged 25–55 who enjoy outdoor activities, tailgating, camping, and want their drinks to stay cold without hassle.",
    productTypes: ["universal can coolers", "tumblers", "insulated drinkware", "accessories"],
    positioning:
      "Innovative universal drinkware brand known for versatile can coolers and insulated products that fit any drink, built for people who live actively and refuse to compromise on convenience.",
  },
};

/**
 * Looks up a matched (source) brand from the internal brand bank.
 * Synchronous — these are always our own known brands.
 */
export function researchMatchedBrand(brandName: string): ResearchResult {
  const key = brandName.toLowerCase().trim();
  return KNOWN_BRANDS[key] ?? generateFallbackResearch(brandName);
}

/**
 * Researches the pitched (target) brand by scraping its website
 * and enriching with scraped data. Returns scraped data alongside
 * the research result.
 */
export async function researchPitchedBrand(
  brandName: string,
  brandUrl?: string
): Promise<{ research: ResearchResult; scraped: ScrapedBrandData }> {
  const scraped = await scrapeBrand(brandName, brandUrl);

  const knownKey = brandName.toLowerCase().trim();
  const knownBrand = KNOWN_BRANDS[knownKey];

  if (knownBrand) {
    return {
      research: { ...knownBrand, scrapedData: scraped },
      scraped,
    };
  }

  const research: ResearchResult = {
    brandName: scraped.name || brandName,
    category: inferCategory(scraped),
    tone: inferTone(scraped),
    audienceDescription: scraped.description || scraped.metaDescription ||
      `Consumers interested in ${scraped.name} products and lifestyle.`,
    productTypes: scraped.productNames.length > 0
      ? scraped.productNames.slice(0, 5)
      : ["consumer products"],
    positioning: scraped.description || scraped.metaDescription ||
      `${scraped.name} is a consumer brand looking to reach new audiences through targeted partnerships.`,
    scrapedData: scraped,
  };

  return { research, scraped };
}

function inferCategory(scraped: ScrapedBrandData): string {
  const text = `${scraped.description} ${scraped.metaDescription} ${scraped.rawTextSnippets.join(" ")}`.toLowerCase();

  const categories: [string, string[]][] = [
    ["Clean Beauty", ["beauty", "skincare", "makeup", "cosmetic", "complexion", "serum"]],
    ["Health & Wellness", ["health", "wellness", "supplement", "vitamin", "nutrition", "fitness", "probiotic"]],
    ["Haircare", ["hair", "shampoo", "conditioner", "scalp", "styling"]],
    ["Fashion & Apparel", ["fashion", "clothing", "apparel", "wear", "outfit", "dress"]],
    ["Streetwear & Lifestyle", ["streetwear", "sneaker", "hype", "drop", "culture"]],
    ["Food & Beverage", ["food", "drink", "beverage", "snack", "coffee", "tea", "organic"]],
    ["Home & Living", ["home", "decor", "furniture", "candle", "living", "kitchen"]],
    ["Fitness & Sport", ["fitness", "workout", "gym", "athletic", "sport", "training"]],
  ];

  for (const [category, keywords] of categories) {
    const hits = keywords.filter((kw) => text.includes(kw)).length;
    if (hits >= 2) return category;
  }

  return "Consumer Brand";
}

function inferTone(scraped: ScrapedBrandData): string {
  const text = `${scraped.description} ${scraped.metaDescription} ${scraped.rawTextSnippets.join(" ")}`.toLowerCase();

  const tones: string[] = [];

  if (/premium|luxury|elevated|fine|artisan/.test(text)) tones.push("premium");
  if (/clean|natural|organic|pure|free.from/.test(text)) tones.push("clean");
  if (/bold|fierce|edgy|disrupt|rebel/.test(text)) tones.push("bold");
  if (/simple|minimal|effortless|easy|no.fuss/.test(text)) tones.push("approachable");
  if (/science|research|clinical|proven|backed/.test(text)) tones.push("science-backed");
  if (/sustainable|eco|planet|earth|green/.test(text)) tones.push("sustainable");
  if (/playful|fun|vibrant|colorful|joy/.test(text)) tones.push("playful");
  if (/confident|empower|strong|self/.test(text)) tones.push("empowering");

  return tones.length > 0 ? tones.slice(0, 3).join(", ") : "modern, direct-to-consumer";
}

function generateFallbackResearch(brandName: string): ResearchResult {
  return {
    brandName,
    category: "Consumer Brand",
    tone: "modern, direct-to-consumer",
    audienceDescription: `Consumers interested in ${brandName} products and lifestyle.`,
    productTypes: ["consumer products"],
    positioning: `${brandName} is a consumer brand looking to reach new audiences through targeted partnerships.`,
  };
}
