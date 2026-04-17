import type {
  ResearchResult,
  RecommendationBrief,
  ScrapedBrandData,
} from "@/types/generation";
import { callOpenAI, isOpenAIConfigured } from "./openai";
import { recBriefPrompt } from "./prompts";

/**
 * Stage 0: Generate the recommendation brief via OpenAI.
 * This is the strategic foundation — its output feeds into all
 * downstream landing page stages.
 *
 * Falls back to deterministic generation if OpenAI is not configured.
 */
export async function generateBrief(
  scraped: ScrapedBrandData,
  matchedResearch: ResearchResult
): Promise<RecommendationBrief> {
  if (!isOpenAIConfigured()) {
    console.warn("OpenAI not configured — using deterministic brief fallback");
    return buildFallbackBrief(scraped, matchedResearch);
  }

  try {
    const { system, user } = recBriefPrompt(scraped, matchedResearch);
    return await callOpenAI<RecommendationBrief>({ system, user });
  } catch (err) {
    console.error("Brief generation failed, using fallback:", err);
    return buildFallbackBrief(scraped, matchedResearch);
  }
}

function buildFallbackBrief(
  scraped: ScrapedBrandData,
  matched: ResearchResult
): RecommendationBrief {
  const pitchedName = scraped.name;
  const matchedName = matched.brandName;

  return {
    core_emotional_payoff: `To feel like every part of their routine reflects the same standard of quality they already hold for ${matchedName}.`,
    angle_name: "Natural Next Step",
    angle_explanation: `${matchedName} customers have already shown they value quality and intentionality. ${pitchedName} extends that same feeling into a new part of their life — seamlessly and naturally.`,
    desire_extension: `The confidence and satisfaction from ${matchedName} now carries into ${pitchedName}'s category, creating a more complete version of the life they're already building.`,
    primary_tension: `Their ${matched.category.toLowerCase()} is curated, but adjacent areas of their routine still feel generic or unconsidered.`,
    customer_problems: [
      `Spent years trying ${matched.category.toLowerCase()} products that over-promise and under-deliver`,
      `Found ${matchedName} but adjacent areas of their routine still feel neglected or generic`,
      `Wants the same intentional quality in every product they use, but doesn't know where to start`,
    ],
    psychological_root: `They've proven they refuse to settle — their ${matchedName} purchase shows they've rejected the mainstream — but they're still dealing with gaps in other parts of their routine that don't meet the standard they've set.`,
    how_target_solves: `${pitchedName} fills the gap with the same philosophy ${matchedName} embodies — quality, simplicity, and intention — applied to a new part of their life. No learning curve, no compromise.`,
    core_messaging: [
      `You've already raised the bar with ${matchedName}. ${pitchedName} meets you there.`,
      `Same standards, new category — it just fits.`,
      `For people who already know what quality feels like.`,
    ],
    copy_hooks: [
      `If you love ${matchedName}, you'll love this.`,
      `The missing piece in your routine.`,
      `Curated for people like you.`,
    ],
    benefit_driven_ctas: [
      `Explore ${pitchedName}`,
      `See why ${matchedName} fans love this`,
      `Shop ${pitchedName}`,
    ],
    target_audience_insights: `Values quality over quantity, has already demonstrated willingness to invest in better products, rejects generic options in favor of curated experiences.`,
    key_differentiators: `${pitchedName} shares the same philosophy as ${matchedName} — quality, intentionality, and a rejection of the generic — applied to a new category.`,
    emotional_appeal: "recognition and alignment",
    identity_of_the_buyer: `Someone who curates every part of their life with the same care and intentionality they bring to their ${matched.category.toLowerCase()}.`,
    objection_handling: [
      `Your ${matchedName} purchase already shows you value quality — ${pitchedName} simply extends that standard.`,
      `This isn't another brand to try. It's the brand that fits what you already care about.`,
    ],
    litmus_test: `If this is working, the subscriber should feel like ${pitchedName} was always the obvious next step.`,
  };
}
