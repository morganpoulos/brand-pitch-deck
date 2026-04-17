import { NextRequest, NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";

import { matchBrand } from "@/lib/matchBrand";
import { researchMatchedBrand, researchPitchedBrand } from "@/lib/research";
import { generateBrief } from "@/lib/generateBrief";
import { generateLanding } from "@/lib/generateLanding";
import { generateSms } from "@/lib/generateSms";
import { validateSms, validateLanding } from "@/lib/validate";
import type { FinalResult } from "@/types/generation";

function loadTemplate(filename: string): string {
  const filepath = join(process.cwd(), "templates", filename);
  return readFileSync(filepath, "utf-8");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pitchedBrand, pitchedBrandUrl } = body as {
      pitchedBrand?: string;
      pitchedBrandUrl?: string;
    };

    if (!pitchedBrand || pitchedBrand.trim().length === 0) {
      return NextResponse.json(
        { error: "pitchedBrand is required." },
        { status: 400 }
      );
    }

    // 1. Scrape + research the pitched brand
    const { research: pitchedResearch, scraped } = await researchPitchedBrand(
      pitchedBrand.trim(),
      pitchedBrandUrl?.trim() || undefined
    );

    // 2. Match to internal brand bank + lookup matched brand
    const brandMatch = matchBrand(pitchedBrand);
    const matchedResearch = researchMatchedBrand(brandMatch.matchedBrand);

    // 3. Stage 0: Generate recommendation brief
    const brief = await generateBrief(scraped, matchedResearch);

    // 4. Stages 1-3: Generate landing page
    const landingTemplate = loadTemplate("landing_v1.html");
    const landingHtml = await generateLanding(
      pitchedResearch,
      matchedResearch,
      brief,
      scraped,
      landingTemplate
    );

    // 5. Generate SMS (brief-driven)
    const smsTemplate = loadTemplate("sms_v1.txt");
    const smsText = await generateSms(
      pitchedResearch.brandName,
      matchedResearch.brandName,
      brief,
      smsTemplate
    );

    // 6. Validate
    const smsErrors = validateSms(smsText);
    const landingErrors = validateLanding(landingHtml);

    if (smsErrors.length > 0 || landingErrors.length > 0) {
      console.warn("Validation warnings:", { smsErrors, landingErrors });
    }

    const result: FinalResult = {
      matchedBrand: brandMatch.matchedBrand,
      pitchedBrandUrl: scraped.url || pitchedBrandUrl?.trim() || "#",
      research: {
        pitchedBrand: pitchedResearch,
        matchedBrand: matchedResearch,
      },
      brief,
      landingHtml,
      smsText,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error("Pipeline error:", err);
    return NextResponse.json(
      { error: "Internal server error." },
      { status: 500 }
    );
  }
}
