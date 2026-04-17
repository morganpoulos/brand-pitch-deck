import type {
  LandingPayload,
  ResearchResult,
  RecommendationBrief,
  ScrapedBrandData,
  ContentPlan,
  LandingCopy,
  AssetManifest,
} from "@/types/generation";
import { callOpenAI, callOpenAIText, isOpenAIConfigured } from "./openai";
import {
  contentGenerationPrompt,
  copywriterPrompt,
  assetManifestPrompt,
  htmlGeneratorPrompt,
} from "./prompts";

// ── Public API ──────────────────────────────────────────────

export async function generateLanding(
  pitchedResearch: ResearchResult,
  matchedResearch: ResearchResult,
  brief: RecommendationBrief,
  scraped: ScrapedBrandData,
  template: string
): Promise<string> {
  if (!isOpenAIConfigured()) {
    console.warn("OpenAI not configured — using deterministic landing fallback");
    const payload = buildFallbackPayload(pitchedResearch, matchedResearch, brief, scraped);
    return renderTemplate(template, payload);
  }

  try {
    const contentPlan = await runStage1(scraped, matchedResearch, brief);
    const manifest = await runStage3(scraped, matchedResearch, brief, template);
    const copy = await runStage2(brief, manifest, template, contentPlan, scraped, matchedResearch);

    const html = await runStage4(
      template, manifest, copy, scraped, brief,
      matchedResearch.brandName, pitchedResearch.brandName,
      manifest.branding
    );

    return cleanHtmlOutput(html);
  } catch (err) {
    console.error("Landing pipeline failed, using template fallback:", err);
    const payload = buildFallbackPayload(pitchedResearch, matchedResearch, brief, scraped);
    return renderTemplate(template, payload);
  }
}

// ── Stage 1: Content Generation ─────────────────────────────

async function runStage1(
  scraped: ScrapedBrandData,
  matched: ResearchResult,
  brief: RecommendationBrief
): Promise<ContentPlan> {
  const { system, user } = contentGenerationPrompt(scraped, matched, brief);
  return callOpenAI<ContentPlan>({ system, user, temperature: 0.7 });
}

// ── Stage 2: Copywriting ────────────────────────────────────

async function runStage2(
  brief: RecommendationBrief,
  manifest: AssetManifest,
  templateHtml: string,
  contentPlan: ContentPlan,
  scraped: ScrapedBrandData,
  matched: ResearchResult
): Promise<LandingCopy> {
  const manifestJson = JSON.stringify(manifest, null, 2);
  const { system, user } = copywriterPrompt(
    brief, manifestJson, templateHtml, contentPlan, scraped, matched
  );
  return callOpenAI<LandingCopy>({ system, user, temperature: 0.7 });
}

// ── Stage 3: Asset Manifest ──────────────────────────────────

async function runStage3(
  scraped: ScrapedBrandData,
  matched: ResearchResult,
  brief: RecommendationBrief,
  templateHtml: string
): Promise<AssetManifest> {
  const { system, user } = assetManifestPrompt(scraped, matched, brief, templateHtml);
  return callOpenAI<AssetManifest>({ system, user, temperature: 0.4 });
}

// ── Stage 4: HTML Generation ─────────────────────────────────

const GIMME_PERSONA = {
  name: "Lena",
  avatarUrl: "https://go.gimmeshopping.com/static/persona-lena.png",
};

async function runStage4(
  templateHtml: string,
  manifest: AssetManifest,
  copy: LandingCopy,
  scraped: ScrapedBrandData,
  brief: RecommendationBrief,
  matchedBrandName: string,
  pitchedBrandName: string,
  branding?: { persona_name?: string; persona_avatar_url?: string }
): Promise<string> {
  const shopId = "00000000-0000-0000-0000-000000000000";
  const productUrl = manifest.hero?.product_url || scraped.url || "#";

  const { system, user } = htmlGeneratorPrompt({
    templateHtml,
    assetManifestJson: JSON.stringify(manifest, null, 2),
    copyJson: JSON.stringify(copy, null, 2),
    briefJson: JSON.stringify(brief, null, 2),
    matchedBrandName,
    pitchedBrandName,
    shopId,
    productUrl,
    personaName: branding?.persona_name || GIMME_PERSONA.name,
    personaAvatarUrl: branding?.persona_avatar_url || GIMME_PERSONA.avatarUrl,
  });

  return callOpenAIText({ system, user, temperature: 0.3 });
}

function cleanHtmlOutput(html: string): string {
  let cleaned = html.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:html)?\n?/, "").replace(/\n?```$/, "");
  }
  return cleaned;
}

// ── Deterministic fallback ──────────────────────────────────

function buildFallbackPayload(
  pitched: ResearchResult,
  matched: ResearchResult,
  brief: RecommendationBrief,
  scraped: ScrapedBrandData
): LandingPayload {
  const colors = pickColors(pitched, scraped);
  const pitchedCat = simplifyCategory(pitched.category);

  return {
    shopId: "00000000-0000-0000-0000-000000000000",
    pageTitle: `${brief.angle_name} | Lena from Gimme`,
    pitchedBrand: pitched.brandName,
    matchedBrand: matched.brandName,
    pitchedBrandUrl: scraped.url || "#",

    headline: `Turn Your ${matched.brandName} Win Into a ${pitchedCat}-Strong Routine`,
    dek: brief.angle_explanation.split(".").slice(0, 2).join(".") + ".",

    desireExtensionTitle: `Your ${matched.brandName} upgrade was a power move.`,
    desireExtensionBody: brief.psychological_root
      ? `${brief.psychological_root} — and your ${matched.brandName} purchase already proves you're past that. ${brief.desire_extension}`
      : `You've already handled the hardest part. ${brief.desire_extension}`,

    connectionHeadline: "Here's why I pulled this for you.",
    connectionBody: brief.how_target_solves
      || `Your ${matched.brandName} purchase tells me something: you don't settle. ${pitched.brandName} brings that same standard to your ${pitchedCat.toLowerCase()} routine — same philosophy, same intentionality.`,
    connectionHighlight: brief.psychological_root
      ? `${brief.psychological_root} — and ${pitched.brandName} is built for exactly that.`
      : `You set the standard with ${matched.brandName}. ${pitched.brandName} brings it to the rest of your routine.`,

    sectionLabel: `✨ ${pitchedCat}`,
    bestForLabel: `🏆 Lena's Top Pick`,
    heroImageUrl: scraped.ogImage || scraped.heroImages?.[0] || scraped.images[0] || fallbackHeroImage(pitched.brandName, colors),
    heroImageAlt: `${pitched.brandName} products`,
    starRating: "4.8",
    starRatingLabel: "(Loved by thousands)",
    brandDescription: brief.how_target_solves || brief.core_messaging[0] || brief.angle_explanation,
    featureBullets: pitched.productTypes.slice(0, 3).map((p) => p),
    lenasNote: brief.how_target_solves
      ? `You've already shown you're done settling — ${matched.brandName} proved that. ${pitched.brandName} solves the next piece.`
      : `You've already raised the bar with ${matched.brandName} — ${pitched.brandName} brings that same standard to your ${pitchedCat.toLowerCase()} routine.`,
    trustSignals: ["Free shipping", "30-day guarantee"],
    ctaText: brief.benefit_driven_ctas[0] || `Explore ${pitched.brandName}`,

    testimonials: scraped.reviews?.slice(0, 3).map((r) => ({
      quote: r.body,
      author: r.author,
    })) || [],

    startHereTitle: `Ready to try ${pitched.brandName}?`,
    startHereDescription: brief.litmus_test,
    finalCtaText: brief.benefit_driven_ctas[1] || `Start With ${pitched.brandName}`,

    stickyCtaText: brief.benefit_driven_ctas[0] || `See Lena's pick`,

    ...colors,
  };
}

// ── Colors ──────────────────────────────────────────────────

interface BrandColors {
  brandColor: string;
  brandColorLight: string;
  accentColor: string;
}

function pickColors(pitched: ResearchResult, scraped: ScrapedBrandData): BrandColors {
  if (scraped.colors.length >= 2) {
    return {
      brandColor: scraped.colors[0],
      brandColorLight: lightenHex(scraped.colors[0], 200),
      accentColor: scraped.colors[1],
    };
  }

  const cat = pitched.category.toLowerCase();
  if (cat.includes("beauty")) return { brandColor: "#1a1a1a", brandColorLight: "#f5f5f5", accentColor: "#fdb600" };
  if (cat.includes("health")) return { brandColor: "#5e9c2b", brandColorLight: "#f3f8ec", accentColor: "#fdb600" };
  if (cat.includes("fashion") || cat.includes("street")) return { brandColor: "#1a1a2e", brandColorLight: "#f0f0f5", accentColor: "#e94560" };

  return { brandColor: "#1a1a1a", brandColorLight: "#f5f5f5", accentColor: "#fdb600" };
}

function lightenHex(hex: string, amount = 80): string {
  const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + amount);
  const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + amount);
  const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function fallbackHeroImage(brandName: string, colors: { brandColor?: string; accentColor?: string }): string {
  const bg = (colors.brandColor ?? "#000000").replace("#", "");
  const fg = (colors.accentColor ?? "#ffffff").replace("#", "");
  return `https://placehold.co/1400x700/${bg}/${fg}?text=${encodeURIComponent(brandName)}`;
}

// ── Template renderer ───────────────────────────────────────

function renderTemplate(template: string, p: LandingPayload): string {
  const featureBulletsHtml = p.featureBullets
    .map((b) => `        <li><span class="feature-check">✓</span> ${b}</li>`)
    .join("\n");

  const trustSignalsHtml = p.trustSignals
    .map((s) => {
      const icon = s.toLowerCase().includes("ship") ? "🚚" : "✅";
      return `        <span class="trust-item"><span class="trust-icon">${icon}</span> ${s}</span>`;
    })
    .join("\n");

  const testimonialsHtml = p.testimonials.length > 0
    ? p.testimonials
        .map((t) =>
          `      <div class="testimonial-card">\n        <p class="testimonial-quote">"${t.quote}"</p>\n        <span class="testimonial-author">— ${t.author}</span>\n      </div>`
        )
        .join("\n")
    : "";

  return template
    .replace(/\{\{shopId\}\}/g, p.shopId)
    .replace(/\{\{pageTitle\}\}/g, p.pageTitle)
    .replace(/\{\{pitchedBrand\}\}/g, p.pitchedBrand)
    .replace(/\{\{matchedBrand\}\}/g, p.matchedBrand)
    .replace(/\{\{pitchedBrandUrl\}\}/g, p.pitchedBrandUrl)
    .replace(/\{\{headline\}\}/g, p.headline)
    .replace(/\{\{dek\}\}/g, p.dek)
    .replace(/\{\{desireExtensionTitle\}\}/g, p.desireExtensionTitle)
    .replace(/\{\{desireExtensionBody\}\}/g, p.desireExtensionBody)
    .replace(/\{\{connectionHeadline\}\}/g, p.connectionHeadline)
    .replace(/\{\{connectionBody\}\}/g, p.connectionBody)
    .replace(/\{\{connectionHighlight\}\}/g, p.connectionHighlight)
    .replace(/\{\{sectionLabel\}\}/g, p.sectionLabel)
    .replace(/\{\{bestForLabel\}\}/g, p.bestForLabel)
    .replace(/\{\{heroImageUrl\}\}/g, p.heroImageUrl)
    .replace(/\{\{heroImageAlt\}\}/g, p.heroImageAlt)
    .replace(/\{\{starRating\}\}/g, p.starRating)
    .replace(/\{\{starRatingLabel\}\}/g, p.starRatingLabel)
    .replace(/\{\{brandDescription\}\}/g, p.brandDescription)
    .replace(/\{\{featureBulletsHtml\}\}/g, featureBulletsHtml)
    .replace(/\{\{lenasNote\}\}/g, p.lenasNote)
    .replace(/\{\{trustSignalsHtml\}\}/g, trustSignalsHtml)
    .replace(/\{\{testimonialsHtml\}\}/g, testimonialsHtml)
    .replace(/\{\{ctaText\}\}/g, p.ctaText)
    .replace(/\{\{startHereTitle\}\}/g, p.startHereTitle)
    .replace(/\{\{startHereDescription\}\}/g, p.startHereDescription)
    .replace(/\{\{finalCtaText\}\}/g, p.finalCtaText)
    .replace(/\{\{stickyCtaText\}\}/g, p.stickyCtaText)
    .replace(/\{\{brandColor\}\}/g, p.brandColor)
    .replace(/\{\{brandColorLight\}\}/g, p.brandColorLight)
    .replace(/\{\{accentColor\}\}/g, p.accentColor);
}

// ── Utilities ───────────────────────────────────────────────

function simplifyCategory(category: string): string {
  return category
    .replace(/&/g, "and")
    .split(/[,/]/)
    .map((s) => s.trim())
    .filter(Boolean)[0] ?? category;
}
