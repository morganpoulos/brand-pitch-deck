import type { RecommendationBrief } from "@/types/generation";
import { callOpenAIText, isOpenAIConfigured } from "./openai";
import { smsPrompt } from "./prompts";

export async function generateSms(
  pitchedBrandName: string,
  matchedBrandName: string,
  brief: RecommendationBrief,
  template: string,
  opts?: { firstName?: string; personaName?: string }
): Promise<string> {
  const firstName = opts?.firstName ?? "Sarah";
  const personaName = opts?.personaName ?? "Lena";

  if (!isOpenAIConfigured()) {
    return staticFallback(template, pitchedBrandName, matchedBrandName, firstName, personaName);
  }

  try {
    const { system, user } = smsPrompt(brief, matchedBrandName, pitchedBrandName, template);
    let sms = await callOpenAIText({ system, user, temperature: 0.7 });

    sms = sms
      .replace(/```[\s\S]*?```/g, "")
      .replace(/^["']|["']$/g, "")
      .trim();

    if (sms.length < 20) {
      return staticFallback(template, pitchedBrandName, matchedBrandName, firstName, personaName);
    }

    return fillPlaceholders(sms, pitchedBrandName, matchedBrandName, firstName, personaName);
  } catch (err) {
    console.error("SMS generation failed, using static fallback:", err);
    return staticFallback(template, pitchedBrandName, matchedBrandName, firstName, personaName);
  }
}

function fillPlaceholders(
  text: string,
  pitchedBrandName: string,
  matchedBrandName: string,
  firstName: string,
  personaName: string
): string {
  return text
    .replace(/\{\{first_name\}\}/g, firstName)
    .replace(/\{\{persona_name\}\}/g, personaName)
    .replace(/\{\{pitchedBrand\}\}/g, pitchedBrandName)
    .replace(/\{\{matchedBrand\}\}/g, matchedBrandName)
    .trim();
}

function staticFallback(
  template: string,
  pitchedBrandName: string,
  matchedBrandName: string,
  firstName: string,
  personaName: string
): string {
  return fillPlaceholders(template, pitchedBrandName, matchedBrandName, firstName, personaName);
}
