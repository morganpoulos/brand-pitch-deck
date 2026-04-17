export interface BrandMatchResult {
  pitchedBrand: string;
  matchedBrand: string;
}

// ── Scraping ────────────────────────────────────────────────

export interface ScrapedReview {
  body: string;
  author: string;
  rating?: number;
}

export interface ScrapedColorEntry {
  hex: string;
  role: string;
  frequency: number;
}

export interface ScrapedBrandData {
  url: string;
  name: string;
  description: string;
  ogImage: string | null;
  images: string[];
  heroImages: string[];
  productImages: string[];
  colors: string[];
  colorPalette: ScrapedColorEntry[];
  productNames: string[];
  metaDescription: string;
  rawTextSnippets: string[];
  reviews: ScrapedReview[];
}

// ── Research ────────────────────────────────────────────────

export interface ResearchResult {
  brandName: string;
  category: string;
  tone: string;
  audienceDescription: string;
  productTypes: string[];
  positioning: string;
  scrapedData?: ScrapedBrandData;
}

// ── Recommendation Brief (Stage 0 — OpenAI) ────────────────

export interface RecommendationBrief {
  core_emotional_payoff: string;
  angle_name: string;
  angle_explanation: string;
  desire_extension: string;
  primary_tension: string;
  customer_problems: string[];
  psychological_root: string;
  how_target_solves: string;
  core_messaging: string[];
  copy_hooks: string[];
  benefit_driven_ctas: string[];
  target_audience_insights: string;
  key_differentiators: string;
  emotional_appeal: string;
  identity_of_the_buyer: string;
  objection_handling: string[];
  litmus_test: string;
}

// ── Content Plan (Stage 1 — OpenAI) ─────────────────────────

export interface ContentPlan {
  positioning_strategy: string;
  hero_angle: string;
  pain_points: string[];
  shared_values: { emoji: string; label: string }[];
  reason_angles: { title_angle: string; description_angle: string }[];
  comparison_attributes: string[];
  faq_topics: string[];
  offer_angle: string;
  final_cta_angle: string;
}

// ── Landing Copy (Stage 2 — OpenAI) ─────────────────────────

export interface LandingCopy {
  headline: string;
  dek: string;
  desire_extension_title: string;
  desire_extension_body: string;

  connection_headline: string;
  connection_body: string;
  connection_highlight: string;

  section_label: string;
  best_for_label: string;
  brand_description: string;
  feature_bullets: string[];
  lenas_note: string;
  trust_signals: string[];

  testimonials: { quote: string; author: string }[];

  start_here_title: string;
  start_here_description: string;
  cta_text: string;
  final_cta_text: string;
  sticky_cta_text: string;
}

// ── Asset Manifest (Stage 3 — OpenAI) ───────────────────────

export interface AssetManifestTheme {
  page_background_color: string;
  primary_text_color: string;
  secondary_text_color: string;
  cta_background_color: string;
  cta_text_color: string;
  accent_colors: string[];
}

export interface AssetManifestBranding {
  persona_name: string;
  persona_avatar_url: string;
  gimme_logo_url: string;
}

export interface AssetManifestHero {
  image_url: string;
  image_alt: string;
  product_url: string;
}

export interface AssetManifestProduct {
  image_url: string;
  image_alt: string;
  product_url: string;
  price?: string;
}

export interface AssetManifestSection {
  section_id: string;
  image_url?: string;
  image_alt?: string;
  product_url?: string;
}

export interface AssetManifest {
  theme: AssetManifestTheme;
  branding: AssetManifestBranding;
  hero: AssetManifestHero;
  products?: AssetManifestProduct[];
  sections?: AssetManifestSection[];
  shared_values: { emoji: string; label: string; gradientFrom: string; gradientTo: string }[];
  pitched_brand_category: string;
}

// ── Landing page sub-types ──────────────────────────────────

export interface SharedValue {
  emoji: string;
  label: string;
  gradientFrom: string;
  gradientTo: string;
}

export interface ReasonCard {
  title: string;
  description: string;
}

export interface ComparisonRow {
  attribute: string;
  pitchedBrand: string;
  typical: string;
}

export interface Testimonial {
  quote: string;
  author: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface LandingPayload {
  shopId: string;
  pageTitle: string;
  pitchedBrand: string;
  matchedBrand: string;
  pitchedBrandUrl: string;

  headline: string;
  dek: string;

  desireExtensionTitle: string;
  desireExtensionBody: string;

  connectionHeadline: string;
  connectionBody: string;
  connectionHighlight: string;

  sectionLabel: string;
  bestForLabel: string;
  heroImageUrl: string;
  heroImageAlt: string;
  starRating: string;
  starRatingLabel: string;
  brandDescription: string;
  featureBullets: string[];
  lenasNote: string;
  trustSignals: string[];
  ctaText: string;

  testimonials: { quote: string; author: string }[];

  startHereTitle: string;
  startHereDescription: string;
  finalCtaText: string;

  stickyCtaText: string;

  brandColor: string;
  brandColorLight: string;
  accentColor: string;
}

// ── Pipeline result ─────────────────────────────────────────

export interface FinalResult {
  matchedBrand: string;
  pitchedBrandUrl: string;
  research: {
    pitchedBrand: ResearchResult;
    matchedBrand: ResearchResult;
  };
  brief: RecommendationBrief;
  landingHtml: string;
  smsText: string;
}
