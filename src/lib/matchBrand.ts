import type { BrandMatchResult } from "@/types/generation";

interface BrandProfile {
  name: string;
  keywords: string[];
  categories: string[];
}

const BRAND_BANK: BrandProfile[] = [
  {
    name: "primal queen",
    keywords: [
      "health",
      "wellness",
      "ancestral",
      "primal",
      "supplements",
      "holistic",
      "nutrition",
      "fitness",
      "organic",
      "natural",
      "detox",
      "gut",
      "paleo",
      "keto",
      "biohacking",
      "functional",
      "adaptogens",
    ],
    categories: ["health", "wellness", "supplements", "nutrition"],
  },
  {
    name: "jones road",
    keywords: [
      "beauty",
      "makeup",
      "skincare",
      "clean",
      "cosmetics",
      "foundation",
      "lipstick",
      "complexion",
      "glow",
      "natural beauty",
      "aging",
      "mature",
      "luxury",
      "premium",
      "routine",
      "serum",
    ],
    categories: ["beauty", "cosmetics", "skincare", "personal care"],
  },
  {
    name: "common hype",
    keywords: [
      "fashion",
      "streetwear",
      "apparel",
      "clothing",
      "sneakers",
      "style",
      "trendy",
      "drops",
      "limited",
      "hype",
      "culture",
      "urban",
      "lifestyle",
      "merch",
      "accessories",
      "athleisure",
    ],
    categories: ["fashion", "apparel", "streetwear", "lifestyle"],
  },
  {
    name: "frost buddy",
    keywords: [
      "drinkware",
      "insulated",
      "cooler",
      "tumbler",
      "can cooler",
      "beverage",
      "cold",
      "beer",
      "outdoor",
      "tailgate",
      "camping",
      "adventure",
      "hydration",
      "stainless steel",
      "koozie",
      "bottle",
    ],
    categories: ["drinkware", "outdoor", "lifestyle", "accessories"],
  },
];

function normalize(input: string): string {
  return input.toLowerCase().trim();
}

function scoreMatch(input: string, profile: BrandProfile): number {
  const normalized = normalize(input);
  const tokens = normalized.split(/\s+/);

  let score = 0;

  for (const token of tokens) {
    for (const keyword of profile.keywords) {
      if (keyword.includes(token) || token.includes(keyword)) {
        score += 2;
      }
    }
    for (const category of profile.categories) {
      if (category.includes(token) || token.includes(category)) {
        score += 3;
      }
    }
  }

  if (normalized.includes(normalize(profile.name))) {
    score += 10;
  }

  return score;
}

export function matchBrand(pitchedBrand: string): BrandMatchResult {
  let bestMatch = BRAND_BANK[0];
  let bestScore = -1;

  for (const profile of BRAND_BANK) {
    const score = scoreMatch(pitchedBrand, profile);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = profile;
    }
  }

  return {
    pitchedBrand: pitchedBrand.trim(),
    matchedBrand: bestMatch.name,
  };
}
